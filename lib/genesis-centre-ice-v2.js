/**
 * Genesis centre ice, the handoff's v2 pipeline ported one for one (Abdul 2026-12-11: "Claude can replicate every step 1:1").
 *
 * Source of truth: docs/centre-ice-handoff/tooling/reference/ (Geoff's scripts; REFERENCE.md maps them). This file follows
 * <team>_build.py, <team>_text.py and <team>_run2.py of the v2 one-palette-lock teams (BOS BUF FLA NYR SJS VAN VGK) with the
 * shared libraries they import (chi/chi_lib.py, v12/lib12.py + methods12.py, aa/aa_lib.py, v15/lib15.py, opt3.py, snap.py):
 *   - the 164x130 big art (art/ice/big) mapped onto the 128x96 frame per axis: team mode = the logo's ring at 96 x 76 (x the
 *     ladder's scale), stock circle erased, its own ring redrawn anti-aliased; rink mode = 86 x 68, the game's circle size;
 *   - 8x8 supersampled bilinear, premultiplied, in linear light; 8x8 area average with a slight unsharp (lib12 shrink);
 *   - the logo's colours: the 8 most used jersey slots (pick_slots, hue-aware nearest_slot), each pixel the nearest of them or
 *     the ice in OKLab on the source composited over the ice (m4n: flat areas are not dithered; opaque never becomes ice);
 *   - the ring: an 8x8 supersampled ellipse in the slot nearest the source ring's colour, its edge in-palette anti-aliased
 *     (aa_pixel: a shade on the OKLab path from what is under it to the ring, within 0.16);
 *   - the text: 16x bicubic coverage with gain 4 round 0.5, two classes (the team's "grey" and "orange"), each pixel an
 *     in-palette shade between the ice and the class colour (orange shades within 45 degrees of its hue); force-mirrored
 *     (symmetrise_cov) only where the ladder needs tiles;
 *   - the red line: the stock hollow pattern (red-line-repeat.png, rows 45 46 49 50, shift 3) in the jersey's nearest
 *     colours (the rink's own in a rink-palette build), then the ring's pixels on the rails red (line over the circle);
 *     the Rangers' solid line with ice squares;
 *   - one palette per build: team-lock (every element from the jersey's line) or rink-lock (every element from the rink's).
 * Per-team settings (the logo's inner ring edge, the text classes and key colours, the ring's thickness, the line, the
 * ladder's scale and text mirror) are PROFILES below, copied from the reference; other teams get them measured (profileFor).
 * Works in node and the browser (needs NhlGenesisCentreIce for the rink base, its mask and palettes).
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./genesis-centre-ice') : root.NhlGenesisCentreIce);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlGenesisCentreIceV2 = api;
}(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const W = 128, H = 96, N = W * H;
  const ICE_CYAN = [144, 255, 255], ICE_WHITE = [206, 255, 255];
  // (chi_lib: the source circle in the 164x130 big art, outer edge of its ring, measured)
  const SO = { L: 22.98, R: 141.12, T: 17.71, B: 112.15 };
  const SCX = (SO.L + SO.R) / 2, SCY = (SO.T + SO.B) / 2, SOW = SO.R - SO.L, SOH = SO.B - SO.T;
  const SW = 164, SH = 130;
  const axisScales = (tw, th) => [tw / SOW, th / SOH];
  const LINE_ROWS = [45, 46, 49, 50];
  // (opt3: red-line-repeat.png as names, rows 0-5 = canvas rows 45-50; g/p the light dashes, L/D the reds, . the ice)
  const REPN = [
    'gpgpgpgp', 'LLLDLDLD', '........', '........', 'LLLDLDLD', 'gpgpgpgp'
  ];
  const REP_SH = 3;
  const A1_WANT = { g: [206, 206, 206], p: [206, 144, 144], L: [206, 144, 144], D: [172, 116, 116] };
  const A1_RINK = { g: [206, 206, 206], p: [206, 172, 172], L: [255, 144, 144], D: [206, 87, 116] };
  const RING_BLUES = [[116, 144, 206], [144, 172, 255], [144, 206, 255]];

  // ---------------- colour maths (lib12 / aa_lib)
  const s2l1 = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const l2s1 = (l) => { l = l < 0 ? 0 : l > 1 ? 1 : l; return (l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055) * 255; };
  function linLab(r, g, b) {
    const L_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const M_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const S_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * L_ + 0.7936177850 * M_ - 0.0040720468 * S_,
      1.9779984951 * L_ - 2.4285922050 * M_ + 0.4505937099 * S_,
      0.0259040371 * L_ + 0.7827717662 * M_ - 0.8086757660 * S_];
  }
  const oklab = (c) => linLab(s2l1(c[0]), s2l1(c[1]), s2l1(c[2]));
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  function lch(c) { const o = oklab(c); return [o[0], Math.hypot(o[1], o[2]), ((Math.atan2(o[2], o[1]) * 180 / Math.PI) % 360 + 360) % 360]; }
  const hdiff = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
  const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  const key = (c) => c[0] + ',' + c[1] + ',' + c[2];
  const cols = (words) => C.wordsToRgb(words).map((c) => c.slice());
  /** <team>_pal.py hue_dist: OKLab dE plus a hue-angle penalty scaled by the smaller chroma */
  function hueDist(c1, c2) {
    const o1 = oklab(c1), o2 = oklab(c2), dE = Math.sqrt(d2(o1, o2));
    const [, C1, h1] = lch(c1), [, C2, h2] = lch(c2);
    return dE + 0.9 * Math.min(C1, C2) * (hdiff(h1, h2) * Math.PI / 180);
  }
  /** <team>_pal.py nearest_slot: [distance, slot, rgb]; a neutral source stays neutral */
  function nearestSlot(words, c, exclude) {
    exclude = exclude || [0];
    const pal = cols(words), neutral = lch(c)[1] < 0.03;
    let best = null;
    pal.forEach((q, s) => {
      if (exclude.includes(s)) return;
      let d = hueDist(c, q);
      if (neutral) d += 6.0 * Math.max(0, lch(q)[1] - 0.02);
      if (!best || d < best[0]) best = [d, s, q];
    });
    return best;
  }
  /** aa_lib blend: linear-light mix */
  const blend = (a, b, t) => [0, 1, 2].map((k) => l2s1((1 - t) * s2l1(a[k]) + t * s2l1(b[k])));
  function tupleSort(list) {
    const seen = new Map();
    for (const c of list) { const t = c.map((v) => Math.trunc(v)); seen.set(key(t), t); }
    return [...seen.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  }
  /** <team>_build.py aa_pixel (limit 0.16): an in-palette shade for coverage cov of circ over under */
  function aaPixel(under, circ, pal, cov, lim) {
    if (cov >= 0.9) return circ.slice();
    lim = lim == null ? 0.16 : lim;
    const tgt = blend(under, circ, cov), cand = tupleSort(pal.concat([under, circ]));
    const A = oklab(under), Bc = oklab(circ), T = oklab(tgt), seg = [Bc[0] - A[0], Bc[1] - A[1], Bc[2] - A[2]];
    const sl = seg[0] * seg[0] + seg[1] * seg[1] + seg[2] * seg[2];
    let best = null;
    for (const c of cand) {
      const o = oklab(c);
      let t = sl > 0 ? ((o[0] - A[0]) * seg[0] + (o[1] - A[1]) * seg[1] + (o[2] - A[2]) * seg[2]) / sl : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const p = [A[0] + t * seg[0], A[1] + t * seg[1], A[2] + t * seg[2]];
      if (Math.sqrt(d2(p, o)) > lim) continue;
      const d = Math.sqrt(d2(o, T));
      if (!best || d < best[0]) best = [d, c];
    }
    return best[1].slice();
  }

  // ---------------- sampling (scipy map_coordinates / gaussian_filter as the reference uses them)
  /** bilinear (order 1, mode 'constant'): 0 outside [0, n-1] */
  function bilinear(img, w, h, ch, y, x, out, o) {
    if (!(y >= 0 && y <= h - 1 && x >= 0 && x <= w - 1)) { for (let k = 0; k < ch; k++) out[o + k] = 0; return; }
    let y0 = Math.floor(y), x0 = Math.floor(x);
    if (y0 > h - 2) y0 = Math.max(0, h - 2); if (x0 > w - 2) x0 = Math.max(0, w - 2);
    const fy = y - y0, fx = x - x0;
    for (let k = 0; k < ch; k++) {
      const a = img[(y0 * w + x0) * ch + k], b = img[(y0 * w + x0 + 1) * ch + k], c = img[((y0 + 1) * w + x0) * ch + k], d = img[((y0 + 1) * w + x0 + 1) * ch + k];
      out[o + k] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    }
  }
  /** cubic B-spline coefficients (scipy spline_filter, order 3, mirror boundary), rows then columns */
  function splineFilter(img, w, h) {
    const z = Math.sqrt(3) - 2, out = Float64Array.from(img), lambda = (1 - z) * (1 - 1 / z);
    const run = (get, set, n) => {
      if (n < 2) return;
      const c = new Float64Array(n);
      for (let i = 0; i < n; i++) c[i] = get(i) * lambda;
      // (causal init, mirror: sum z^k c[k] over a horizon, then the mirrored tail)
      let zn = z, sum = c[0];
      const horizon = Math.min(n, Math.ceil(Math.log(1e-15) / Math.log(Math.abs(z))) + 1);
      if (horizon < n) { for (let i = 1; i < horizon; i++) { sum += zn * c[i]; zn *= z; } }
      else {
        const iz = 1 / z; let z2n = Math.pow(z, n - 1); sum = c[0] + z2n * c[n - 1]; z2n *= z2n * iz;
        for (let i = 1; i < n - 1; i++) { sum += (zn + z2n) * c[i]; zn *= z; z2n *= iz; }
        sum /= (1 - Math.pow(z, 2 * (n - 1)));
      }
      c[0] = sum;
      for (let i = 1; i < n; i++) c[i] += z * c[i - 1];
      c[n - 1] = (z / (z * z - 1)) * (z * c[n - 2] + c[n - 1]);
      for (let i = n - 2; i >= 0; i--) c[i] = z * (c[i + 1] - c[i]);
      for (let i = 0; i < n; i++) set(i, c[i]);
    };
    for (let y = 0; y < h; y++) run((i) => out[y * w + i], (i, v) => { out[y * w + i] = v; }, w);
    for (let x = 0; x < w; x++) run((i) => out[i * w + x], (i, v) => { out[i * w + x] = v; }, h);
    return out;
  }
  const mirrorIdx = (i, n) => { if (n === 1) return 0; const p = 2 * (n - 1); i = ((i % p) + p) % p; return i > n - 1 ? p - i : i; };
  function bspline3(t) { t = Math.abs(t); if (t < 1) return (4 - 6 * t * t + 3 * t * t * t) / 6; if (t < 2) { const u = 2 - t; return u * u * u / 6; } return 0; }
  /** bicubic (order 3, mode 'constant') on spline coefficients: 0 outside [0, n-1] */
  function bicubic(coef, w, h, y, x) {
    if (!(y >= 0 && y <= h - 1 && x >= 0 && x <= w - 1)) return 0;
    const y0 = Math.floor(y) - 1, x0 = Math.floor(x) - 1;
    let s = 0;
    for (let j = 0; j < 4; j++) {
      const wy = bspline3(y - (y0 + j)); if (!wy) continue;
      const yy = mirrorIdx(y0 + j, h);
      for (let i = 0; i < 4; i++) { const wx = bspline3(x - (x0 + i)); if (wx) s += wy * wx * coef[yy * w + mirrorIdx(x0 + i, w)]; }
    }
    return s;
  }
  function gaussKernel(sigma) {
    const r = Math.floor(4 * sigma + 0.5), k = [];
    let s = 0;
    for (let i = -r; i <= r; i++) { const v = Math.exp(-0.5 / (sigma * sigma) * i * i); k.push(v); s += v; }
    return { r, k: k.map((v) => v / s) };
  }
  const reflectIdx = (i, n) => { const p = 2 * n; i = ((i % p) + p) % p; return i >= n ? p - 1 - i : i; };
  /** scipy gaussian_filter, mode 'reflect', axis 0 then axis 1 */
  function gauss(img, w, h, sigma) {
    const { r, k } = gaussKernel(sigma), t = new Float64Array(w * h), out = new Float64Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = -r; j <= r; j++) s += k[j + r] * img[reflectIdx(y + j, h) * w + x]; t[y * w + x] = s; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = -r; j <= r; j++) s += k[j + r] * t[y * w + reflectIdx(x + j, w)]; out[y * w + x] = s; }
    return out;
  }

  /** chi_lib sample_src + lib12 shrink: the source onto the 128x96 frame (8x8, linear light, unsharp); { A, C, Cs } */
  function sampleSrc(src, sx, sy, su, opts) {
    opts = opts || {};
    const n = 8, scx = opts.scx == null ? SCX : opts.scx, scy = opts.scy == null ? SCY : opts.scy;
    const Pm = new Float64Array(SW * SH * 3), a = src.a;
    for (let i = 0; i < SW * SH; i++) for (let k = 0; k < 3; k++) Pm[i * 3 + k] = s2l1(src.rgb[i * 3 + k]) * a[i];
    const A = new Float64Array(N), P = new Float64Array(N * 3), tmp = new Float64Array(3), ta = new Float64Array(1);
    for (let Y = 0; Y < H * n; Y++) {
      const cy = (Y + 0.5) / n, sY = scy + (cy - 48) / (sy * su) - 0.5;
      for (let X = 0; X < W * n; X++) {
        const cx = (X + 0.5) / n, sX = scx + (cx - 64) / (sx * su) - 0.5, i = ((Y / n) | 0) * W + ((X / n) | 0);
        if (opts.topOnly && Y >= 384) continue;
        bilinear(Pm, SW, SH, 3, sY, sX, tmp, 0); bilinear(a, SW, SH, 1, sY, sX, ta, 0);
        A[i] += ta[0]; P[i * 3] += tmp[0]; P[i * 3 + 1] += tmp[1]; P[i * 3 + 2] += tmp[2];
      }
    }
    for (let i = 0; i < N; i++) { A[i] /= 64; P[i * 3] /= 64; P[i * 3 + 1] /= 64; P[i * 3 + 2] /= 64; }
    return shrink(A, P);
  }
  function shrink(A0, P0, sigma, amt) {
    sigma = sigma == null ? 0.8 : sigma; amt = amt == null ? 0.5 : amt;
    const A = Float64Array.from(A0), P = Float64Array.from(P0);
    if (amt) {
      const Ab = gauss(A0, W, H, sigma);
      for (let i = 0; i < N; i++) A[i] = Math.min(1, Math.max(0, A0[i] + amt * (A0[i] - Ab[i])));
      for (let k = 0; k < 3; k++) {
        const ch = new Float64Array(N); for (let i = 0; i < N; i++) ch[i] = P0[i * 3 + k];
        const b = gauss(ch, W, H, sigma);
        for (let i = 0; i < N; i++) P[i * 3 + k] = Math.min(Math.max(0, ch[i] + amt * (ch[i] - b[i])), A[i]);
      }
    }
    const Cl = new Float64Array(N * 3), Cs = new Float64Array(N * 3);
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const v = Math.min(1, Math.max(0, P[i * 3 + k] / Math.max(A[i], 1e-4))); Cl[i * 3 + k] = v; Cs[i * 3 + k] = l2s1(v); }
    return { A, C: Cl, Cs };
  }

  // ---------------- the logo (methods12 m4 / <team>_build.py m4n, pick_slots)
  /** lib12 nearest: index of the nearest palette colour in OKLab (squared), and that distance */
  function nearestLab(palLab, t) { let bi = 0, bd = Infinity; for (let i = 0; i < palLab.length; i++) { const d = d2(palLab[i], t); if (d < bd) { bd = d; bi = i; } } return [bi, bd]; }
  const BAY = [[0, 2], [3, 1]];
  /** m4n: ordered 2x2 dither, flat areas (squared OKLab <= tol) undithered, opaque pixels never the ice; { res, op } */
  function m4n(p, pal, ice, tol) {
    tol = tol == null ? 30 : tol;
    const pe = pal.concat([ice]), peLab = pe.map(oklab), iceLin = ice.map(s2l1), res = new Uint8Array(N * 3), op = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      const x = i % W, y = (i / W) | 0, A = p.A[i];
      const T = [0, 1, 2].map((k) => l2s1(A * p.C[i * 3 + k] + (1 - A) * iceLin[k]));
      const [i0, d0] = nearestLab(peLab, oklab(T));
      let idx = i0;
      if (!(d0 <= tol)) {
        const off = ((BAY[y % 2][x % 2] + 0.5) / 4 - 0.5) * 64;
        idx = nearestLab(peLab, oklab(T.map((v) => Math.min(255, Math.max(0, v + off)))))[0];
      }
      if (A > 0.5 && idx === pe.length - 1) {
        let bi = 0, bd = Infinity;
        for (let j = 0; j < pe.length - 1; j++) { const d = d2(T, pe[j]); if (d < bd) { bd = d; bi = j; } }
        idx = bi;
      }
      res.set(pe[idx], i * 3);
      op[i] = A > 0.02 && idx !== pe.length - 1 ? 1 : 0;
    }
    return { res, op };
  }
  /** pick_slots: the jersey slots the logo uses most (nearest hue-aware slot of each opaque source pixel), at most cap */
  function pickSlots(words, a, rgb, cap, minShare) {
    cap = cap || 8; minShare = minShare == null ? 0.02 : minShare;
    const cl = cols(words), counts = new Map();
    for (let i = 0; i < a.length; i++) if (a[i] > 0.5) {
      const k = [rgb[i * 3] >> 3 << 3, rgb[i * 3 + 1] >> 3 << 3, rgb[i * 3 + 2] >> 3 << 3], s = key(k);
      counts.set(s, (counts.get(s) || 0) + 1);
    }
    const keys = [...counts.keys()].map((s) => s.split(',').map(Number)).sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
    const use = new Map(), memo = new Map();
    for (const k of keys) {
      const n = counts.get(key(k));
      let s0 = memo.get(key(k));
      if (s0 == null) { const q = nearestSlot(words, [k[0] + 4, k[1] + 4, k[2] + 4])[2]; s0 = cl.findIndex((c, i) => i !== 0 && same(c, q)); memo.set(key(k), s0); }
      use.set(s0, (use.get(s0) || 0) + n);
    }
    let tot = 0; for (const v of use.values()) tot += v;
    const order = [...use.entries()].map((e, i) => [e[0], e[1], i]).sort((p, q) => q[1] - p[1] || p[2] - q[2]);
    return order.filter((e) => e[1] / tot >= minShare).slice(0, cap).map((e) => e[0]).sort((p, q) => p - q);
  }

  // ---------------- the text (<team>_text.py cov_adj kind 'd', snap.py symmetrise_cov, <team>_build.py _quant2)
  function textCov(coef, sx, sy, n, gain) {
    n = n || 16; gain = gain == null ? 4 : gain;
    const out = new Float64Array(N);
    for (let Y = 0; Y < H * n; Y++) {
      const y = SCY + ((Y + 0.5) / n - 48) / sy - 0.5;
      for (let X = 0; X < W * n; X++) {
        const x = SCX + ((X + 0.5) / n - 64) / sx - 0.5;
        let v = bicubic(coef, SW, SH, y, x);
        v = (v - 0.5) * gain + 0.5; v = v < 0 ? 0 : v > 1 ? 1 : v;
        out[((Y / n) | 0) * W + ((X / n) | 0)] += v;
      }
    }
    for (let i = 0; i < N; i++) out[i] /= n * n;
    return out;
  }
  function symmetriseCov(a0, theta, sigma, minCov) {
    theta = theta == null ? 0.85 : theta; sigma = sigma == null ? 4 : sigma; minCov = minCov == null ? 0.05 : minCov;
    let a = Float64Array.from(a0);
    for (const op of ['LR', 'UD', 'R180']) {
      const m = new Float64Array(N);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const yy = op === 'LR' ? y : H - 1 - y, xx = op === 'UD' ? x : W - 1 - x;
        m[y * W + x] = a[yy * W + xx];
      }
      const mn = new Float64Array(N), mx = new Float64Array(N);
      for (let i = 0; i < N; i++) { mn[i] = Math.min(a[i], m[i]); mx[i] = Math.max(a[i], m[i]); }
      const num = gauss(mn, W, H, sigma), den = gauss(mx, W, H, sigma), next = Float64Array.from(a);
      for (let i = 0; i < N; i++) {
        const sim = den[i] > 1e-4 ? num[i] / Math.max(den[i], 1e-4) : 0;
        if (mx[i] > minCov && sim >= theta && Math.abs(a[i] - m[i]) > 1e-6) next[i] = (a[i] + m[i]) / 2;
      }
      a = next;
    }
    return a;
  }
  function hueOk(c, T, lim) { const [, C1, h1] = lch(T), [, C2, h2] = lch(c); if (C2 < 0.04) return false; return hdiff(h1, h2) <= lim; }
  /** _quant2: { res, dr, orange } */
  function quant2(cg, co, Tg, Pg, To, Po, ice, hueAA) {
    hueAA = hueAA == null ? 45 : hueAA;
    const res = new Uint8Array(N * 3), dr = new Uint8Array(N), orange = new Uint8Array(N);
    const PoH = hueAA > 0 ? Po.filter((q) => same(q, ice) || same(q, To) || hueOk(q, To, hueAA)) : Po;
    for (let i = 0; i < N; i++) {
      if (!(cg[i] > 0.08 || co[i] > 0.08)) continue;
      const isO = co[i] >= cg[i], c = isO ? co[i] : cg[i], T = isO ? To : Tg, Pl = isO ? PoH : Pg;
      const col = aaPixel(ice, T, Pl, c);
      if (!same(col, ice)) { res.set(col, i * 3); dr[i] = 1; orange[i] = isO ? 1 : 0; }
    }
    return { res, dr, orange };
  }

  // ---------------- the frame (v2lib / lib15 / chi_pal)
  let FRAME = null;
  function frame() {
    if (FRAME) return FRAME;
    const base = C.DATA.base, ring = new Uint8Array(N), dot = new Uint8Array(N), M = C.mask();
    for (let i = 0; i < N; i++) ring[i] = RING_BLUES.some((c) => base[i * 3] === c[0] && base[i * 3 + 1] === c[1] && base[i * 3 + 2] === c[2]) ? 1 : 0;
    const setDot = (y, x0, x1) => { for (let x = x0; x < x1; x++) dot[y * W + x] = 1; };
    setDot(46, 63, 65); setDot(47, 62, 66); setDot(48, 62, 66); setDot(49, 63, 65);
    const lineTiles = new Set(); for (let tx = 2; tx < 14; tx++) for (const ty of [5, 6]) lineTiles.add(tx + ty * 16);
    FRAME = { base, ring, dot, M, lineTiles };
    return FRAME;
  }
  /** aa_lib ring_cov: an 8x8 supersampled elliptic band about (64, 48) */
  function ringCov(outer, inner) {
    const n = 8, out = new Float64Array(N);
    for (let Y = 0; Y < H * n; Y++) {
      const y = (Y + 0.5) / n - 48;
      for (let X = 0; X < W * n; X++) {
        const x = (X + 0.5) / n - 64;
        const inO = (x / outer[0]) ** 2 + (y / outer[1]) ** 2 <= 1, inI = (x / inner[0]) ** 2 + (y / inner[1]) ** 2 < 1;
        if (inO && !inI) out[((Y / n) | 0) * W + ((X / n) | 0)] += 1 / 64;
      }
    }
    return out;
  }
  const tilesOf = (mask) => { const s = new Set(); for (let i = 0; i < N; i++) if (mask[i]) s.add(((i % W) >> 3) + (((i / W) | 0) >> 3) * 16); return s; };
  /** lib15 analyse: tiles drawn (differing from the stock rink, or forced), all-ice ones left out, flips counted once */
  function analyse(out, forced, ice) {
    const { base } = frame(), keep = [];
    for (let ty = 0; ty < 12; ty++) for (let tx = 0; tx < 16; tx++) {
      let diff = forced.has(tx + ty * 16), allIce = true;
      for (let y = ty * 8; y < ty * 8 + 8; y++) for (let x = tx * 8; x < tx * 8 + 8; x++) {
        const i = (y * W + x) * 3;
        if (out[i] !== base[i] || out[i + 1] !== base[i + 1] || out[i + 2] !== base[i + 2]) diff = true;
        if (out[i] !== ice[0] || out[i + 1] !== ice[1] || out[i + 2] !== ice[2]) allIce = false;
      }
      if (diff && !allIce) keep.push([tx, ty]);
    }
    const seen = new Set();
    for (const [tx, ty] of keep) {
      const vs = [];
      for (let f = 0; f < 4; f++) {
        const parts = [];
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
          const yy = (f & 1) ? 7 - y : y, xx = (f & 2) ? 7 - x : x, i = ((ty * 8 + yy) * W + tx * 8 + xx) * 3;
          parts.push(out[i], out[i + 1], out[i + 2]);
        }
        vs.push(parts.join(','));
      }
      vs.sort(); seen.add(vs[0]);
    }
    return { positions: keep.length, unique: seen.size, keep };
  }

  // ---------------- per-team settings (copied from the reference's <team>_build.py / _run2.py / sheets_v2.py)
  // ei: inner edge of the logo's own ring in the big art (logo = inside ei x 1.06); ring: the redrawn ring's inner radii in
  // team mode (outer 48 x 38) and rink mode (outer 43 x 34); key: the source colours each element is matched by; classes: the
  // text split; line: 'hollow' (stock pattern + rails over the ring) or 'nyr' (solid with ice squares); scale and sym: the
  // ladder (whole team composition scaled; text force-mirrored per jersey); filled: big art with the line gap rebuilt from
  // the thefaceoff photo (shared/rec.py), art/ice/big/filled
  const all = (v) => ({ home: v, away: v, alt1: v, alt2: v, alt3: v, rink: v });
  const PROFILES = {
    BOS: { ei: [52.07, 40.5], ringTeam: [42.3, 32.6], ringRink: [38.4, 29.2], scaleRing: false, key: { logo: [248, 184, 56], ring: [72, 72, 72], grey: [104, 184, 104], orange: [232, 184, 72] },
      classes: (r, g, b) => [g > r + 30 && g > b + 30, r - b > 60 && r > g + 20], line: 'hollow', scale: 1, sym: all(false), filled: true, def: 'rink' },
    BUF: { ei: [56.3, 45.0], ringTeam: [45.75, 36.2], ringRink: [41.0, 32.4], scaleRing: false, key: { logo: [40, 72, 136], ring: [248, 184, 72], grey: [72, 72, 72], orange: [232, 72, 72] },
      classes: (r, g, b) => { const red = r - b > 60 && r > g + 60; return [!red, red]; }, outsideToGrey: true, line: 'hollow', scale: 1, sym: Object.assign(all(false), { away: true }), filled: true, def: 'team' },
    FLA: { ei: [57.3, 45.8], ringTeam: [46.5, 36.8], ringRink: [41.7, 33.0], scaleRing: true, key: { logo: [56, 64, 88], ring: [89, 78, 104], grey: [56, 72, 104], orange: [216, 96, 56] },
      classes: (r) => [!(r > 150), r > 150], line: 'hollow', scale: 0.94, sym: all(true), filled: true, def: 'team' },
    NYR: { ei: [56.7, 45.3], ringTeam: [46.07, 36.45], ringRink: [41.27, 32.6], scaleRing: true, key: { logo: [45, 84, 135], ring: [155, 175, 186], grey: [45, 84, 135], orange: [220, 60, 70] },
      classes: () => [false, false], line: 'nyr', scale: 1, sym: all(false), filled: false, def: 'team' },
    SJS: { ei: [55.0, 44.0], ringTeam: [45.85, 36.3], ringRink: [41.05, 32.5], scaleRing: true, key: { logo: [100, 185, 192], ring: [55, 136, 150], grey: [79, 79, 79], orange: [66, 174, 228] },
      classes: (r, g, b) => [!(b > r + 60), b > r + 60], line: 'hollow', scale: 0.94, sym: all(true), filled: true, def: { alt1: 'rink' } },
    VAN: { ei: [54.5, 43.6], ringTeam: [45.6, 36.1], ringRink: [40.8, 32.3], scaleRing: true, key: { logo: [60, 70, 110], ring: [157, 167, 186], grey: [150, 150, 150], orange: [218, 87, 81] },
      classes: () => [false, true], line: 'hollow', scale: 0.97, sym: all(true), filled: true, def: 'team' },
    VGK: { ei: [55.5, 44.4], ringTeam: [46.1, 36.5], ringRink: [41.3, 32.6], scaleRing: true, key: { logo: [150, 100, 70], ring: [223, 187, 119], grey: [150, 150, 150], orange: [224, 97, 144] },
      classes: () => [false, true], line: 'hollow', scale: 0.97, sym: all(false), filled: true, def: 'team' }
  };

  /** the source layers a profile needs: { logo: {rgb, a}, la (cut to the logo), tg, to (text classes), text: {rgb, a} } */
  function sources(prof, logoImg, textImg) {
    const toLayer = (img) => {
      if (img.w !== SW || img.h !== SH) throw new Error('big art must be ' + SW + 'x' + SH);
      const rgb = new Float64Array(SW * SH * 3), a = new Float64Array(SW * SH), src = img.rgba || img.data;
      for (let i = 0; i < SW * SH; i++) { rgb[i * 3] = src[i * 4]; rgb[i * 3 + 1] = src[i * 4 + 1]; rgb[i * 3 + 2] = src[i * 4 + 2]; a[i] = src[i * 4 + 3] / 255; }
      return { rgb, a };
    };
    const logo = toLayer(logoImg), text = toLayer(textImg);
    const la = new Float64Array(SW * SH), tg = new Float64Array(SW * SH), to = new Float64Array(SW * SH);
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      const i = y * SW + x, ei2 = ((x + 0.5 - SCX) / prof.ei[0]) ** 2 + ((y + 0.5 - SCY) / prof.ei[1]) ** 2;
      la[i] = ei2 <= 1.06 ? logo.a[i] : 0;
      const [g, o] = prof.classes(text.rgb[i * 3], text.rgb[i * 3 + 1], text.rgb[i * 3 + 2]);
      tg[i] = g ? text.a[i] : 0; to[i] = o ? text.a[i] : 0;
      if (prof.outsideToGrey) {
        const eo2 = ((x + 0.5 - SCX) / 59.07) ** 2 + ((y + 0.5 - SCY) / 47.22) ** 2;
        if (eo2 > 1.04 && logo.a[i] > 0.15) tg[i] = Math.max(tg[i], logo.a[i]);
      }
    }
    return { logo, la, text, tgCoef: splineFilter(tg, SW, SH), toCoef: splineFilter(to, SW, SH) };
  }

  // ---------------- the builds
  function a1Colours(words, isRink) {
    if (isRink) return A1_RINK;
    const out = {}; for (const n of Object.keys(A1_WANT)) out[n] = nearestSlot(words, A1_WANT[n])[2];
    return out;
  }
  const NYR_NAME = { '206,206,206': 'g', '206,172,172': 'p', '255,144,144': 'L', '206,87,116': 'D' };
  function drawLine(prof, out, mask, A1c, ice) {
    const { base } = frame();
    const put = (i, c) => { out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2]; };
    if (prof.line !== 'nyr') {
      for (const [y, ry] of [[45, 0], [46, 1], [49, 4], [50, 5]]) for (let x = 0; x < W; x++) if (mask[y * W + x]) {
        const n = REPN[ry][(x + REP_SH) % 8]; put(y * W + x, n === '.' ? ice : A1c[n]);
      }
      return;
    }
    // (the Rangers: the stock line's pixels from the nearest whole period, ice squares at x%8 in 7,0 on rows 47-48)
    const stock = (y, x) => {
      for (let k = 0; k < 12; k++) for (const xx of (k ? [x - 8 * k, x + 8 * k] : [x])) {
        if (xx < 0 || xx >= W) continue;
        const i = (y * W + xx) * 3, n = NYR_NAME[base[i] + ',' + base[i + 1] + ',' + base[i + 2]];
        if (n) return n;
      }
      return null;
    };
    for (const [y, ry] of [[45, 45], [46, 46], [47, 46], [48, 49], [49, 49], [50, 50]]) for (let x = 0; x < W; x++) if (mask[ry * W + x]) {
      if ((y === 47 || y === 48) && (x % 8 === 7 || x % 8 === 0)) { put(y * W + x, ice); continue; }
      const n = stock(y, x); put(y * W + x, n ? A1c[n] : ice);
    }
  }
  /** fix_text_aa + the solid-colour conflict fix of _run2.build (one palette: text shades outside it to its nearest) */
  function fixText(out, Top, pal, words, ice) {
    const set = new Set(pal.map(key)), { base } = frame();
    for (let i = 0; i < N; i++) if (Top[i]) {
      const c = [out[i * 3], out[i * 3 + 1], out[i * 3 + 2]];
      if (set.has(key(c))) continue;
      const o = oklab(c); let best = null;
      for (const q of pal) { const d = d2(oklab(q), o); if (!best || d < best[0]) best = [d, q]; }
      out.set(best[1], i * 3);
    }
    void base; void words; void ice;
  }
  /**
   * one build. opts: { team, words (the jersey's 16), mode: 'team' | 'rink', lock: 'team' | 'rink', src (sources()),
   * prof, sym, scale, ice }. Returns { rgb, tiles, positions, lock, mode, slots, ... }
   */
  /**
   * mode 'realistic' (Abdul 2026-12-11, the cartridge's "Realistic"): the reference's rink mode (logo at the game's circle
   * size, 86 x 68, the stock ring redrawn anti-aliased at 43 x 34) in the home jersey's palette, with no arena text.
   */
  function build(opts) {
    const prof = opts.prof, src = opts.src, ice = opts.ice || ICE_CYAN, F = frame();
    const rinkW = C.DATA.rinkWords, real = opts.mode === 'realistic', isRink = !real && (opts.mode === 'rink' || opts.lock === 'rink');
    const rinkGeo = real || opts.mode === 'rink';
    const words = isRink ? rinkW : opts.words, pal = cols(words);
    const scale = rinkGeo ? 1 : (opts.scale == null ? prof.scale : opts.scale);
    const [sx, sy] = rinkGeo ? axisScales(86, 68) : axisScales(96 * scale, 76 * scale);
    // logo
    const slots = pickSlots(words, src.la, src.logo.rgb);
    const p = sampleSrc({ rgb: src.logo.rgb, a: src.la }, sx, sy, 1);
    const L = m4n(p, slots.map((s) => pal[s]), ice);
    // text
    const Tg = nearestSlot(words, prof.key.grey)[2], To = nearestSlot(words, prof.key.orange)[2];
    let cg = textCov(src.tgCoef, sx, sy), co = textCov(src.toCoef, sx, sy);
    if (opts.sym) { cg = symmetriseCov(cg); co = symmetriseCov(co); }
    const T = quant2(cg, co, Tg, pal, To, pal, ice);
    if (real) T.dr.fill(0);   // (no arena text)
    // compose
    const out = Uint8Array.from(F.base);
    const put = (i, c) => { out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2]; };
    const ln = new Uint8Array(N);
    let forced;
    if (rinkGeo) {
      for (let i = 0; i < N; i++) if (F.M[i] || F.ring[i]) put(i, ice);
      for (let i = 0; i < N; i++) if (L.op[i]) out.set(L.res.subarray(i * 3, i * 3 + 3), i * 3);
      for (const y of LINE_ROWS) for (let x = 0; x < W; x++) if (F.M[y * W + x]) ln[y * W + x] = 1;
      forced = new Set([...tilesOf(F.M), ...tilesOf(F.ring), ...tilesOf(L.op)]);
    } else {
      const D = new Set([...tilesOf(L.op), ...F.lineTiles]);
      for (let i = 0; i < N; i++) if (F.ring[i] || D.has(((i % W) >> 3) + (((i / W) | 0) >> 3) * 16)) put(i, ice);
      for (let i = 0; i < N; i++) if (L.op[i]) out.set(L.res.subarray(i * 3, i * 3 + 3), i * 3);
      for (const y of LINE_ROWS) for (let x = 16; x < 112; x++) ln[y * W + x] = 1;
      forced = D;
    }
    const A1c = a1Colours(words, isRink);
    drawLine(prof, out, ln, A1c, ice);
    const dotc = isRink ? pal[11] : nearestSlot(words, [87, 144, 172])[2];
    for (let i = 0; i < N; i++) if (F.dot[i]) put(i, dotc);
    const ringc = nearestSlot(words, prof.key.ring)[2];
    let rc;
    if (rinkGeo) {
      out.set(T.res.filter(() => false)); // (no-op: keeps the order below readable)
      for (let i = 0; i < N; i++) if (T.dr[i]) out.set(T.res.subarray(i * 3, i * 3 + 3), i * 3);
      fixText(out, T.dr, pal, words, ice);
      // aa_rink_ring: the stock blue ring off (the dot kept), the source ring anti-aliased at the game's size
      for (let i = 0; i < N; i++) if (!F.dot[i] && RING_BLUES.some((c) => out[i * 3] === c[0] && out[i * 3 + 1] === c[1] && out[i * 3 + 2] === c[2])) put(i, ice);
      rc = ringCov([43, 34], prof.ringRink);
      for (let i = 0; i < N; i++) {
        if (!(rc[i] > 0.03) || T.dr[i]) continue;
        put(i, aaPixel([out[i * 3], out[i * 3 + 1], out[i * 3 + 2]], ringc, pal, rc[i]));
      }
    } else {
      const k = prof.scaleRing ? scale : 1;
      rc = ringCov([48 * k, 38 * k], [prof.ringTeam[0] * k, prof.ringTeam[1] * k]);
      for (let i = 0; i < N; i++) {
        if (!(rc[i] > 0.03) || T.dr[i] || F.dot[i]) continue;
        const y = (i / W) | 0;
        if (prof.line === 'nyr' && y >= 45 && y <= 50 && ln[i]) continue;
        put(i, aaPixel([out[i * 3], out[i * 3 + 1], out[i * 3 + 2]], ringc, pal, rc[i]));
      }
      for (let i = 0; i < N; i++) if (T.dr[i]) out.set(T.res.subarray(i * 3, i * 3 + 3), i * 3);
      fixText(out, T.dr, pal, words, ice);
    }
    // line over the circle: the ring's pixels on the rails red
    if (prof.line !== 'nyr') for (const y of LINE_ROWS) for (let x = 0; x < W; x++) if (rc[y * W + x] > 0.5) put(y * W + x, A1c.D);
    const a = analyse(out, forced, ice);
    return { rgb: out, tiles: a.unique, positions: a.positions, mode: opts.mode, lock: isRink ? 'rink' : 'team', scale, sym: !!opts.sym, slots, Tg, To, ringc, dotc, A1c, ice: same(ice, ICE_WHITE) ? 'white' : 'cyan', textMask: T.dr, logoMask: L.op };
  }


  // ---------------- teams without a reference profile: the same settings measured from the big art
  /** profileFor(team, logoImg, textImg): PROFILES[team], else measured: the ring's colour (median of the band just inside the
   * outer edge), its inner edge (walking in until the colour changes), the text split in two colour classes (k-means in OKLab;
   * the more neutral one is "grey"), everything else as the reference's defaults (hollow line, line over the circle) */
  function profileFor(team, logoImg, textImg) {
    if (PROFILES[team]) return PROFILES[team];
    const d = logoImg.rgba || logoImg.data, px = [];
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
      const e = Math.sqrt(((x + 0.5 - SCX) / 59.07) ** 2 + ((y + 0.5 - SCY) / 47.22) ** 2), i = (y * SW + x) * 4;
      if (e > 0.975 && e < 0.995 && d[i + 3] > 200 && Math.abs(y + 0.5 - SCY) > 8) px.push([d[i], d[i + 1], d[i + 2]]);
    }
    const med = (k) => px.map((q) => q[k]).sort((a, b) => a - b)[px.length >> 1];
    const hasRing = px.length > 150;
    const ring = hasRing ? [med(0), med(1), med(2)] : [99, 124, 217];
    let f = 0.963;
    if (hasRing) {
      const fr = [];
      for (let k = 0; k < 72; k++) {
        const an = k * Math.PI / 36; if (Math.abs(Math.sin(an)) < 0.3) continue;
        let g = 1;
        for (; g > 0.7; g -= 0.002) {
          const x = Math.floor(SCX + Math.cos(an) * 59.07 * g), y = Math.floor(SCY + Math.sin(an) * 47.22 * g), i = (y * SW + x) * 4;
          if (d[i + 3] < 128 || Math.abs(d[i] - ring[0]) + Math.abs(d[i + 1] - ring[1]) + Math.abs(d[i + 2] - ring[2]) > 90) break;
        }
        fr.push(g);
      }
      fr.sort((a, b) => a - b); f = Math.min(0.97, fr[fr.length >> 1]) - 0.01;
    }
    const ei = [59.07 * f, 47.22 * f];
    // text classes
    const t = textImg.rgba || textImg.data, tp = [];
    for (let i = 0; i < SW * SH; i++) if (t[i * 4 + 3] > 128) tp.push([t[i * 4], t[i * 4 + 1], t[i * 4 + 2]]);
    const labs = tp.map(oklab);
    let cA = null, cB = null, assign = [];
    if (labs.length) {
      // (seeds: the least and the most chromatic pixel)
      const ch = labs.map((o) => Math.hypot(o[1], o[2]));
      cA = labs[ch.indexOf(Math.min(...ch))].slice(); cB = labs[ch.indexOf(Math.max(...ch))].slice();
      for (let it = 0; it < 12; it++) {
        assign = labs.map((o) => (d2(o, cA) <= d2(o, cB) ? 0 : 1));
        const mean = (k) => { const m = [0, 0, 0]; let n = 0; labs.forEach((o, i) => { if (assign[i] === k) { m[0] += o[0]; m[1] += o[1]; m[2] += o[2]; n++; } }); return n ? m.map((v) => v / n) : null; };
        cA = mean(0) || cA; cB = mean(1) || cB;
      }
    }
    const meanRgb = (k) => { const m = [0, 0, 0]; let n = 0; tp.forEach((q, i) => { if (assign[i] === k) { m[0] += q[0]; m[1] += q[1]; m[2] += q[2]; n++; } }); return n ? m.map((v) => Math.round(v / n)) : null; };
    const two = cA && cB && Math.sqrt(d2(cA, cB)) > 0.08 && meanRgb(0) && meanRgb(1);
    let classes, key;
    if (two) {
      const chA = Math.hypot(cA[1], cA[2]), chB = Math.hypot(cB[1], cB[2]), greyIsA = chA <= chB;
      const cg = greyIsA ? cA : cB, co = greyIsA ? cB : cA;
      classes = (r, g, b) => { const o = oklab([r, g, b]), isG = d2(o, cg) <= d2(o, co); return [isG, !isG]; };
      key = { grey: meanRgb(greyIsA ? 0 : 1), orange: meanRgb(greyIsA ? 1 : 0) };
    } else {
      const c = meanRgb(0) || meanRgb(1) || [150, 150, 150], neutral = lch(c)[1] < 0.03;
      classes = () => [neutral, !neutral];
      key = neutral ? { grey: c, orange: [218, 87, 81] } : { grey: [150, 150, 150], orange: c };
    }
    key.ring = ring; key.logo = ring;
    return { ei, ringTeam: [48 * f, 38 * f], ringRink: [43 * f, 34 * f], scaleRing: true, key, classes, line: 'hollow', scale: null, sym: null, filled: false, measured: true };
  }

  /** de_pick.py source_view + dE: the source (whole logo and text) over the ice at a build's size, and the CIE76 mean over
   * pixels at least half covered */
  function sourceView(src, scale, ice) {
    ice = ice || ICE_CYAN;
    const [sx, sy] = axisScales(96 * scale, 76 * scale), p = sampleSrc(src.logo, sx, sy, 1), pt = sampleSrc(src.text, sx, sy, 1);
    const iceL = ice.map(s2l1), rgb = new Uint8Array(N * 3), al = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 3; k++) {
        let lin = p.A[i] * p.C[i * 3 + k] + (1 - p.A[i]) * iceL[k];
        lin = pt.A[i] * pt.C[i * 3 + k] + (1 - pt.A[i]) * lin;
        rgb[i * 3 + k] = Math.round(l2s1(lin));
      }
      al[i] = 1 - (1 - p.A[i]) * (1 - pt.A[i]);
    }
    return { rgb, al };
  }
  function lab76(c) {
    const l = [0, 1, 2].map((k) => s2l1(c[k]));
    const X = (0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.9505, Y = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2], Z = (0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.089;
    const f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
  }
  function dEOf(out, view) {
    let s = 0, n = 0;
    for (let i = 0; i < N; i++) if (view.al[i] >= 0.5) { s += Math.sqrt(d2(lab76([out[i * 3], out[i * 3 + 1], out[i * 3 + 2]]), lab76([view.rgb[i * 3], view.rgb[i * 3 + 1], view.rgb[i * 3 + 2]]))); n++; }
    return n ? s / n : 0;
  }
  /** the ladder (det/ladder_chi.py, as the reference applied it to the v2 teams): the jersey's build as is; over the budget,
   * the text force-mirrored; still over, the whole team composition scaled down in 1% steps to 90% */
  function ladder(o, budget) {
    budget = budget || 113;
    let last = null;
    for (let k = 0; k <= 10; k++) {
      const scale = 1 - k / 100;
      for (const sym of [false, true]) { last = build(Object.assign({}, o, { scale, sym })); if (last.tiles <= budget) return last; }
    }
    return last;
  }

  return { profileFor, sourceView, dEOf, ladder, PROFILES, SO, SCX, SCY, axisScales, sources, build, analyse, nearestSlot, pickSlots, aaPixel, oklab, hueDist, sampleSrc, textCov, symmetriseCov, splineFilter, gauss, ringCov, m4n, ICE_CYAN, ICE_WHITE, frame };
}));
