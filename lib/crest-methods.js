/**
 * The cartridge's centre ice crest (48 x 32, the home jersey's 16 colours) drawn by one of several methods, with or without
 * the logo's colours first put back to the team's colours (Abdul 2026-12-14 10:19 PM: the anti-aliased "before" crests mostly
 * beat the pixel-art converter, but their colours are off; "not only do we need those 8 rendering options, but maybe also an
 * option which normalizes the colors back to the team colors, and then it does those 8 rendering options").
 *
 *   render(big, words, { method, normalize, ice }) -> { indices (Uint8Array 48 * 32, 0 = clear), palette (16 [r,g,b]),
 *     width, height, classes (normalize: the logo's colours and the home colour each went to) }
 *   big   = { w, h, rgba }: the crest's own layout at n x 48 x 32 (tools/league-logos.py bigs: 384 x 256)
 *   words = the home row's 16 colours.csv words
 *   method:
 *     blend    each pixel's average colour (the anti-aliasing), nearest home colour (lib/league-art.js cartridgeIce's way)
 *     M1       snap: average over the ice, nearest home colour or the ice, from 25 % cover (thin strokes kept)
 *     M3       Floyd-Steinberg error diffusion over the ice (linear light)
 *     M4       ordered 2 x 2 dither over the ice
 *     M5       majority: the home colour most of the pixel's samples take
 *     M6       point sample, small details win from 30 % of the pixel
 *     M7       drawn at 2 x then 2 x 2 majority
 *     pixel    lib/crest-convert.js (1.121.0's flat converter: logo colours, thin-stroke ridges, no blends)
 *   normalize: before drawing, each logo colour (k-means, lib/crest-convert.js logoColours) is replaced by the home colour
 *     it gets (slotsFor: hue kept, far colours never share a slot, white to the ice when the jersey has no white), so faded
 *     or off-team shades in the picture come out in the team's own colours; edges keep their cover
 * The methods are the centre ice reference methods (docs/centre-ice-handoff/tooling/reference/v12/methods12.py) as the
 * face-off crest engine (NHL94Genesis mods/pcsprites/crest-engine.js) uses them, at the centre ice crest's size.
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./crest-convert') : root.NhlCrestConvert);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlCrestMethods = api;
}(typeof self !== 'undefined' ? self : this, function (CC) {
  'use strict';
  const W = 48, H = 32;
  const METHODS = ['blend', 'M1', 'M3', 'M4', 'M5', 'M6', 'M7', 'pixel'];
  const LEVEL = [0, 52, 87, 116, 144, 172, 206, 255];
  const rgbOf = (w) => [LEVEL[(w >> 1) & 7], LEVEL[(w >> 5) & 7], LEVEL[(w >> 9) & 7]];
  const ICE = [238, 238, 238];
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const unlin = (a) => { a = Math.max(0, Math.min(1, a)); return 255 * (a <= 0.0031308 ? a * 12.92 : 1.055 * Math.pow(a, 1 / 2.4) - 0.055); };

  /** the nearest home colour by eye, as lib/league-art.js nearestIndices (red-mean distance; a grey never takes the skin
   * colours 6, 7, 14; a white the jersey has no white for is the ice); withIce: the ice (index 0) may be picked too */
  function chooser(pal, ice, withIce) {
    const hasWhite = pal.slice(1).some((c) => Math.min(c[0], c[1], c[2]) > 230);
    const dist = (r, g, b, q) => { const rm = (r + q[0]) / 2, dr = r - q[0], dg = g - q[1], db = b - q[2]; return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db; };
    return (c) => {
      const r = c[0], g = c[1], b = c[2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), grey = mx - mn < 48;
      if (!hasWhite && grey && mn > 190) return 0;
      let best = withIce ? 0 : 1, bd = withIce ? dist(r, g, b, ice) : Infinity;
      for (let k = 1; k < 16 && k < pal.length; k++) {
        if (grey && (k === 6 || k === 7 || k === 14)) continue;
        const d = dist(r, g, b, pal[k]); if (d < bd) { bd = d; best = k; }
      }
      return best;
    };
  }

  /** the logo's colours replaced by the home colours they get (alpha kept) */
  function normalized(big, words, ice) {
    const cls = CC.logoColours(big), slot = CC.slotsFor(cls, words), pal = words.map(rgbOf);
    const oks = cls.map((c) => c.o), out = new Uint8ClampedArray(big.rgba.length), n = big.w * big.h, V = big.rgba;
    const ok = (c) => { const k = c[0] << 16 | c[1] << 8 | c[2]; let v = cache.get(k); if (!v) { v = okl(c); cache.set(k, v); } return v; };
    const cache = new Map(), okl = (c) => oklab(c);
    for (let i = 0; i < n; i++) {
      const a = V[i * 4 + 3]; if (!a) continue;
      const o = ok([V[i * 4], V[i * 4 + 1], V[i * 4 + 2]]);
      let bi = 0, bd = Infinity;
      for (let k = 0; k < oks.length; k++) { const d = (oks[k][0] - o[0]) ** 2 + (oks[k][1] - o[1]) ** 2 + (oks[k][2] - o[2]) ** 2; if (d < bd) { bd = d; bi = k; } }
      const c = slot[bi] ? pal[slot[bi]] : ice;
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = a;
    }
    return { big: { w: big.w, h: big.h, rgba: out }, classes: cls.map((c, i) => ({ rgb: c.rgb, share: +c.share.toFixed(3), slot: slot[i] })) };
  }
  function oklab(c) {
    const r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }

  /** per crest pixel (block f x f of the big picture, offset ox, oy inside it, size s): cover A and colour (sRGB) */
  function block(big, x, y, f, ox = 0, oy = 0, s = f) {
    const V = big.rgba; let r = 0, g = 0, b = 0, a = 0;
    for (let yy = 0; yy < s; yy++) for (let xx = 0; xx < s; xx++) {
      const i = ((y * f + oy + yy) * big.w + x * f + ox + xx) * 4, al = V[i + 3] / 255;
      r += lin(V[i]) * al; g += lin(V[i + 1]) * al; b += lin(V[i + 2]) * al; a += al;
    }
    const A = a / (s * s);
    return { A, lin: a ? [r / a, g / a, b / a] : [0, 0, 0], rgb: a ? [unlin(r / a), unlin(g / a), unlin(b / a)] : [0, 0, 0] };
  }
  const overIce = (p, iceL) => [0, 1, 2].map((k) => p.A * p.lin[k] + (1 - p.A) * iceL[k]);

  function render(big, words, opts = {}) {
    let method = opts.method || 'blend'; const ice = opts.ice || ICE, iceL = ice.map(lin);
    const palette = words.slice(0, 16).map(rgbOf); while (palette.length < 16) palette.push([0, 0, 0]);
    if (method === 'pixel') { const r = CC.convert(big, words, { box: true }); return Object.assign(r, { method }); }
    if (big.w % W || big.h % H || big.w / W !== big.h / H) throw new Error('crest-methods: big must be n x 48 x 32');
    let classes = null;
    if (opts.normalize) { const nb = normalized(big, words, ice); big = nb.big; classes = nb.classes; }
    const f = big.w / W; if (method === 'M7' && f < 2) method = 'M5';
    const pick = chooser(palette, ice, false), pickI = chooser(palette, ice, true);
    const P = palette.map((c, k) => (k ? c : ice)), PL = P.map((c) => c.map(lin));
    const idx = new Uint8Array(W * H), px = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.push(block(big, x, y, f));
    if (method === 'blend') {
      px.forEach((p, i) => { if (p.A >= 0.5) idx[i] = pick(p.rgb.map(Math.round)); });
    } else if (method === 'M1') {
      px.forEach((p, i) => { if (p.A >= 0.25) idx[i] = pickI(overIce(p, iceL).map(unlin)); });
    } else if (method === 'M3') {
      const T = px.map((p) => overIce(p, iceL));
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (px[i].A <= 0.02) continue;
        const t = T[i].map((v) => Math.max(0, Math.min(1, v))), k = pickI(t.map(unlin)), e = t.map((v, c) => v - PL[k][c]);
        idx[i] = k;
        for (const [dx, dy, w] of [[1, 0, 7 / 16], [-1, 1, 3 / 16], [0, 1, 5 / 16], [1, 1, 1 / 16]]) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || xx >= W || yy >= H || px[yy * W + xx].A <= 0.02) continue;
          for (let c = 0; c < 3; c++) T[yy * W + xx][c] += e[c] * w;
        }
      }
    } else if (method === 'M4') {
      const BAY = [[0, 2], [3, 1]];
      px.forEach((p, i) => {
        if (p.A <= 0.02) return; const x = i % W, y = (i / W) | 0, off = ((BAY[y % 2][x % 2] + 0.5) / 4 - 0.5) * 64;
        idx[i] = pickI(overIce(p, iceL).map((v) => Math.max(0, Math.min(255, unlin(v) + off))));
      });
    } else if (method === 'M5' || method === 'M6') {
      const K = 16, V = big.rgba, cnt = new Int32Array((K + 1) * W * H), cen = new Int16Array(W * H), sk = new Map();
      const sampleIdx = (i) => { if (V[i + 3] < 128) return K; const key = V[i] << 16 | V[i + 1] << 8 | V[i + 2]; let v = sk.get(key); if (v == null) { v = pick([V[i], V[i + 1], V[i + 2]]); sk.set(key, v); } return v; };
      const area = new Int32Array(K);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let yy = 0; yy < f; yy++) for (let xx = 0; xx < f; xx++) {
        const c = sampleIdx(((y * f + yy) * big.w + x * f + xx) * 4), p = y * W + x; cnt[p * (K + 1) + c]++; if (c < K) area[c]++;
        if (yy === f >> 1 && xx === f >> 1) cen[p] = c;
      }
      const order = [...Array(K).keys()].filter((c) => area[c]).sort((a, b) => area[b] - area[a]);   // common first
      for (let p = 0; p < W * H; p++) {
        let win;
        if (method === 'M5') { win = K; for (let c = 0; c < K; c++) if (cnt[p * (K + 1) + c] > cnt[p * (K + 1) + win]) win = c; }
        else { win = cen[p]; for (const c of order) if (cnt[p * (K + 1) + c] >= 0.30 * f * f) win = c; }
        if (win < K) idx[p] = win;
      }
    } else if (method === 'M7') {
      const h = f >> 1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const cnt = new Map(); let A = 0; const m = [0, 0, 0];
        for (const [ox, oy] of [[0, 0], [h, 0], [0, h], [h, h]]) {
          const q = block(big, x, y, f, ox, oy, h), c = q.A >= 0.5 ? pick(q.rgb.map(Math.round)) : -1;
          cnt.set(c, (cnt.get(c) || 0) + 1); A += q.A / 4; const t = overIce(q, iceL); for (let k = 0; k < 3; k++) m[k] += t[k] / 4;
        }
        const top = Math.max(...cnt.values()), tied = [...cnt].filter(([, n]) => n === top).map(([c]) => c);
        let win = tied[0];
        if (tied.length > 1) { let bd = Infinity; for (const c of tied) { const q = c < 0 ? iceL : PL[c]; const d = (q[0] - m[0]) ** 2 + (q[1] - m[1]) ** 2 + (q[2] - m[2]) ** 2; if (d < bd) { bd = d; win = c; } } }
        if (win > 0) idx[y * W + x] = win;
      }
    } else throw new Error('crest-methods: no method ' + method);
    return { indices: idx, palette, width: W, height: H, classes, method, normalize: !!opts.normalize };
  }

  /** the picture cut to its logo (an SVG's padding away) */
  function cropAlpha(src) {
    const { w, h, rgba } = src; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0 || (x0 === 0 && y0 === 0 && x1 === w - 1 && y1 === h - 1)) return src;
    const ow = x1 - x0 + 1, oh = y1 - y0 + 1, out = new Uint8ClampedArray(ow * oh * 4);
    for (let y = 0; y < oh; y++) out.set(rgba.subarray ? rgba.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x1 + 1) * 4) : rgba.slice(((y + y0) * w + x0) * 4, ((y + y0) * w + x1 + 1) * 4), y * ow * 4);
    return { w: ow, h: oh, rgba: out };
  }
  /** a logo picture of any size laid out as a big crest (n x 48 x 32): aspect kept, centred, 1 crest pixel margin (as
   * tools/league-logos.py rgba_of lays the crest out); for logos with no vector original (the All-Star Game logo) */
  function layout(src, n = 8, turned = false) {
    src = cropAlpha(src);
    if (turned) src = CC.rotate(src);
    const BW = W * n, BH = H * n, k = Math.min((BW - 2 * n) / src.w, (BH - 2 * n) / src.h);
    const dw = Math.max(1, Math.round(src.w * k)), dh = Math.max(1, Math.round(src.h * k)), x0 = (BW - dw) >> 1, y0 = (BH - dh) >> 1;
    const out = new Uint8ClampedArray(BW * BH * 4), V = src.rgba;
    for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {          // (box filter over the source, premultiplied)
      const sx0 = x / k, sx1 = (x + 1) / k, sy0 = y / k, sy1 = (y + 1) / k; let r = 0, g = 0, b = 0, a = 0, wt = 0;
      for (let sy = Math.floor(sy0); sy < Math.min(src.h, Math.ceil(sy1)); sy++) for (let sx = Math.floor(sx0); sx < Math.min(src.w, Math.ceil(sx1)); sx++) {
        const w = (Math.min(sx1, sx + 1) - Math.max(sx0, sx)) * (Math.min(sy1, sy + 1) - Math.max(sy0, sy)); if (w <= 0) continue;
        const i = (sy * src.w + sx) * 4, al = V[i + 3] / 255; r += V[i] * al * w; g += V[i + 1] * al * w; b += V[i + 2] * al * w; a += al * w; wt += w;
      }
      const o = ((y + y0) * BW + x + x0) * 4; if (a) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; } out[o + 3] = wt ? Math.round(a / wt * 255) : 0;
    }
    return { w: BW, h: BH, rgba: out };
  }

  return { W, H, METHODS, ICE, render, layout, normalized };
}));
