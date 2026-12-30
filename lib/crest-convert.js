/**
 * The cartridge's centre ice crest (art/ice/TEAM.png, art/ice/turned/TEAM.png: 48 x 32, the home jersey's 16 colours) made
 * from a big picture of the team's logo (Abdul 2026-12-14: "the default centre ice rangers pick isn't great, we need to fine
 * tune this algorithm": the Rangers' shield came out as navy dots on grey, its letters and shape lost).
 *
 * The old way (lib/league-art.js cartridgeIce) took each pixel of a 48 x 32 picture of the logo, already a blur of its
 * colours, to the nearest home colour by RGB: blends between two logo colours became a third colour (grey), and the white
 * letters on blue melted into the blue. This one works from the logo at 10 x that size:
 *   1. the logo's own colours: k-means in OKLab over its opaque pixels (small or near ones merged), each pixel of the big
 *      picture one of them (or clear)
 *   2. each logo colour gets a home colour (slots 1-14): nearest by OKLab + hue (genesis-centre-ice-v2 hueDist); two logo
 *      colours that differ a lot never share one when another near colour is free, and a lighter logo colour never gets a
 *      darker home colour than a darker one (letters keep their contrast)
 *   3. each crest pixel = the logo colour covering most of it, except where a thin stroke (a letter, an outline) of a
 *      contrasting colour runs through it: then the stroke (ridge of its coverage across the pixel row or column)
 *   4. a pixel less than half covered by the logo stays clear (the ice)
 * No dithering: every pixel one flat colour (Abdul: rough dither is worse than flat).
 *
 *   convert({ w, h, rgba }, words, { box, turned }) -> { indices, palette, width: 48, height: 32, classes }
 *     box: src is the crest's own layout at n x (48 x 32) (tools/league-logos.py bigs); else any logo picture, fitted
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./genesis-centre-ice-v2') : root.NhlGenesisCentreIceV2);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlCrestConvert = api;
}(typeof self !== 'undefined' ? self : this, function (V) {
  'use strict';
  const W = 48, H = 32, SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const LEVEL = [0, 52, 87, 116, 144, 172, 206, 255];          // (as lib/league-art.js genesisRgb: the native port's levels)
  const rgbOf = (w) => [LEVEL[(w >> 1) & 7], LEVEL[(w >> 5) & 7], LEVEL[(w >> 9) & 7]];
  const ok = (c) => V.oklab(c);
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

  /** fit (aspect kept, centred) into W x H at scale S: returns the big picture's box per crest pixel */
  function rotate(src) {   // 90 degrees clockwise (the arena's turned logo, as art/logos/turned)
    const { w, h, rgba } = src, out = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = (x * h + (h - 1 - y)) * 4; out.set(rgba.subarray ? rgba.subarray(i, i + 4) : rgba.slice(i, i + 4), j); }
    return { w: h, h: w, rgba: out };
  }

  /** 1. the logo's colours: weighted k-means in OKLab (k up to 8), near ones (dE < .05) and small ones (< .6 %) merged away */
  function logoColours(src) {
    const { w, h, rgba } = src, hist = new Map();
    for (let i = 0; i < w * h; i++) {
      if (rgba[i * 4 + 3] < 128) continue;
      const k = (rgba[i * 4] >> 2) << 12 | (rgba[i * 4 + 1] >> 2) << 6 | (rgba[i * 4 + 2] >> 2);
      hist.set(k, (hist.get(k) || 0) + 1);
    }
    const pts = [...hist].map(([k, n]) => { const c = [(k >> 12 & 63) * 4 + 2, (k >> 6 & 63) * 4 + 2, (k & 63) * 4 + 2]; return { c, o: ok(c), n }; });
    const total = pts.reduce((s, p) => s + p.n, 0) || 1;
    // (seeds: the most common colour, then farthest-first among common ones)
    pts.sort((a, b) => b.n - a.n);
    const cent = [pts[0].o.slice()];
    while (cent.length < 8) {
      let best = null, bd = 0;
      for (const p of pts) { if (p.n / total < 0.002) continue; const d = Math.min(...cent.map((c) => d2(c, p.o))) * Math.sqrt(p.n); if (d > bd) { bd = d; best = p; } }
      if (!best || Math.min(...cent.map((c) => d2(c, best.o))) < 0.06 ** 2) break;
      cent.push(best.o.slice());
    }
    let asg = [];
    for (let it = 0; it < 12; it++) {
      asg = pts.map((p) => { let bi = 0, bd = Infinity; cent.forEach((c, i) => { const d = d2(c, p.o); if (d < bd) { bd = d; bi = i; } }); return bi; });
      const sum = cent.map(() => [0, 0, 0, 0]);
      pts.forEach((p, j) => { const s = sum[asg[j]]; s[0] += p.o[0] * p.n; s[1] += p.o[1] * p.n; s[2] += p.o[2] * p.n; s[3] += p.n; });
      sum.forEach((s, i) => { if (s[3]) cent[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
    }
    // (a class's colour: the most common real colour in it, so a logo's flat colours stay exact)
    let cls = cent.map((o, i) => { const mine = pts.filter((p, j) => asg[j] === i); const n = mine.reduce((s, p) => s + p.n, 0); return mine.length ? { o: mine[0].o, rgb: mine[0].c, n, share: n / total } : null; }).filter(Boolean);
    for (;;) {   // merge: near pairs, then tiny classes into their nearest
      let pair = null;
      for (let a = 0; a < cls.length; a++) for (let b = a + 1; b < cls.length; b++) if (d2(cls[a].o, cls[b].o) < 0.05 ** 2) pair = [a, b];
      const tiny = cls.length > 1 ? cls.findIndex((c) => c.share < 0.006) : -1;
      if (!pair && tiny < 0) break;
      if (!pair) { let bi = -1, bd = Infinity; cls.forEach((c, i) => { if (i !== tiny) { const d = d2(c.o, cls[tiny].o); if (d < bd) { bd = d; bi = i; } } }); pair = [bi, tiny]; }
      const [a, b] = pair[0] < pair[1] ? pair : [pair[1], pair[0]], big = cls[a].n >= cls[b].n ? cls[a] : cls[b];
      const m = { o: big.o, rgb: big.rgb, n: cls[a].n + cls[b].n, share: (cls[a].n + cls[b].n) / total };
      cls = cls.filter((x, i) => i !== a && i !== b).concat([m]);
    }
    // (anti-aliasing in the picture: a small colour lying on the line between two bigger ones is their blend, not a colour of
    // the logo; its pixels go to the nearer of the two)
    const segD = (p, a, b) => { const ab = [0, 1, 2].map((k) => b[k] - a[k]), ap = [0, 1, 2].map((k) => p[k] - a[k]), L = d2(ab, [0, 0, 0]) || 1e-9;
      const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L)); return { d: Math.sqrt(d2(p, [0, 1, 2].map((k) => a[k] + t * ab[k]))), t }; };
    cls.sort((a, b) => b.n - a.n);
    for (let changed = true; changed;) {
      changed = false;
      for (let i = cls.length - 1; i >= 0 && !changed; i--) {
        const c = cls[i]; if (c.share > 0.06) continue;
        for (let a = 0; a < cls.length && !changed; a++) for (let b = a + 1; b < cls.length && !changed; b++) {
          if (a === i || b === i || cls[a].n < c.n * 1.5 || cls[b].n < c.n * 1.5) continue;
          const r = segD(c.o, cls[a].o, cls[b].o); if (r.d > 0.035 || r.t < 0.08 || r.t > 0.92) continue;
          const to = r.t < 0.5 ? cls[a] : cls[b]; to.n += c.n; to.share += c.share; to.blendOf = (to.blendOf || 0) + 1;
          cls.splice(i, 1); changed = true;
        }
      }
    }
    return cls.sort((a, b) => b.n - a.n);
  }
  /** the logo alone: tiny parts away from it (a (R) mark, specks) cleared, then cropped to what is left */
  function cropLogo(src) {
    const { w, h, rgba } = src, seen = new Int32Array(w * h).fill(-1), comps = [];
    for (let i = 0; i < w * h; i++) {
      if (seen[i] >= 0 || rgba[i * 4 + 3] < 128) continue;
      const id = comps.length, st = [i]; seen[i] = id; let n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
      while (st.length) { const p = st.pop(), x = p % w, y = (p / w) | 0; n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < w * h && Math.abs((q % w) - x) <= 1 && seen[q] < 0 && rgba[q * 4 + 3] >= 128) { seen[q] = id; st.push(q); } }
      comps.push({ n, x0, y0, x1, y1 });
    }
    const total = comps.reduce((s, c) => s + c.n, 0) || 1, keep = comps.map((c) => c.n / total >= 0.01);
    let X0 = w, Y0 = h, X1 = -1, Y1 = -1; comps.forEach((c, i) => { if (keep[i]) { X0 = Math.min(X0, c.x0); Y0 = Math.min(Y0, c.y0); X1 = Math.max(X1, c.x1); Y1 = Math.max(Y1, c.y1); } });
    if (X1 < 0) return src;
    const ow = X1 - X0 + 1, oh = Y1 - Y0 + 1, out = new Uint8ClampedArray(ow * oh * 4);
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const i = (Y0 + y) * w + X0 + x; if (rgba[i * 4 + 3] >= 128 && !keep[seen[i]]) continue; out.set(rgba.slice(i * 4, i * 4 + 4), (y * ow + x) * 4); }
    return { w: ow, h: oh, rgba: out };
  }

  /** 2. a home colour for each logo colour */
  function slotsFor(cls, words) {
    const pal = words.map(rgbOf), L = (c) => ok(c)[0];
    const Cof = (o) => Math.hypot(o[1], o[2]);
    // (hueDist, a neutral logo colour kept neutral (v2's rule), and a coloured one kept coloured: chroma lost costs twice,
    // so the Wild's green takes the jersey's green, not its dark grey)
    const cost = cls.map((c) => SLOTS.map((s) => { const q = ok(pal[s]); let d = V.hueDist(c.rgb, pal[s]); if (Cof(c.o) < 0.03) d += 6 * Math.max(0, Cof(q) - 0.02); else d += 2 * Math.max(0, Cof(c.o) - Cof(q) - 0.02); return d; }));
    // (a neutral logo colour never takes the skin colours every jersey carries (6, 7, 14), as cartridgeIce had it)
    cls.forEach((c, i) => { if (Cof(c.o) < 0.03) [6, 7, 14].forEach((s) => { cost[i][SLOTS.indexOf(s)] = Infinity; }); });
    const pick = cls.map((c, i) => SLOTS[cost[i].indexOf(Math.min(...cost[i]))]);
    // (white with no white-ish colour in the jersey (light and neutral): the ice shows through, nearly white itself)
    const whiteish = SLOTS.some((s) => { const q = ok(pal[s]); return q[0] > 0.8 && Cof(q) < 0.05; });
    cls.forEach((c, i) => { if (c.o[0] > 0.9 && Cof(c.o) < 0.03 && !whiteish) pick[i] = 0; });
    // (two logo colours far apart (dE > .15) on one home colour: the smaller one moves to its next best free colour, while
    // that is not much worse (cost < .30), and the light/dark order of the two is kept)
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < cls.length; i++) for (let j = 0; j < cls.length; j++) {
      if (i === j || !pick[i] || pick[i] !== pick[j] || Math.sqrt(d2(cls[i].o, cls[j].o)) < 0.15) continue;
      const mv = cls[i].n <= cls[j].n ? i : j, other = mv === i ? j : i, lighter = cls[mv].o[0] > cls[other].o[0];
      const opts = SLOTS.map((s, k) => ({ s, d: cost[mv][k] })).filter((x) => !pick.includes(x.s) && x.d < 0.30 && (lighter ? L(pal[x.s]) > L(pal[pick[other]]) : L(pal[x.s]) < L(pal[pick[other]]))).sort((a, b) => a.d - b.d);
      if (opts.length) pick[mv] = opts[0].s;
    }
    return pick;
  }

  /** 3 + 4. the crest */
  function convert(src, words, opts = {}) {
    // (opts.box: src is already the crest's layout at a whole multiple of 48 x 32 (tools/league-logos.py bigs): kept as laid
    // out; else the logo is cropped (specks and marks away) and fitted, aspect kept, centred)
    const box = opts.box && src.w % W === 0 && src.h % H === 0 && src.w / W === src.h / H;
    if (!box) { src = cropLogo(src); if (opts.turned) src = rotate(src); }
    const cls = logoColours(src), slot = slotsFor(cls, words), K = cls.length;
    const { w: sw, h: sh, rgba } = src;
    // (each big pixel's class, -1 clear)
    const lab = new Int8Array(sw * sh).fill(-1);
    for (let i = 0; i < sw * sh; i++) {
      if (rgba[i * 4 + 3] < 128) continue;
      const o = ok([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]);
      let bi = 0, bd = Infinity; cls.forEach((c, k) => { const d = d2(c.o, o); if (d < bd) { bd = d; bi = k; } }); lab[i] = bi;
    }
    // (a fitted logo keeps a 1 px margin, as tools/league-logos.py rgba_of lays the crest out)
    const k = box ? W / sw : Math.min((W - 2) / sw, (H - 2) / sh), fw = sw * k, fh = sh * k, x0 = (W - fw) / 2, y0 = (H - fh) / 2;
    // (coverage of each class in each crest pixel)
    const cov = new Float32Array(W * H * (K + 1));
    const area = new Float32Array(W * H);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const X = Math.floor(x0 + (x + 0.5) * k), Y = Math.floor(y0 + (y + 0.5) * k); if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const c = lab[y * sw + x]; cov[(Y * W + X) * (K + 1) + (c < 0 ? K : c)]++; area[Y * W + X]++;
    }
    for (let p = 0; p < W * H; p++) if (area[p]) for (let c = 0; c <= K; c++) cov[p * (K + 1) + c] /= area[p];
    const C = (x, y, c) => (x < 0 || y < 0 || x >= W || y >= H ? (c === K ? 1 : 0) : cov[(y * W + x) * (K + 1) + c]);
    const indices = new Uint8Array(W * H), which = new Int8Array(W * H).fill(-1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x; if (!area[p] || C(x, y, K) > 0.5) continue;
      let maj = 0; for (let c = 1; c < K; c++) if (C(x, y, c) > C(x, y, maj)) maj = c;
      let pick = maj, best = 0;
      for (let c = 0; c < K; c++) {
        if (c === maj) continue;
        const v = C(x, y, c); if (v < (opts.minCov != null ? opts.minCov : 0.35)) continue;
        const ridge = Math.max(v - (C(x - 1, y, c) + C(x + 1, y, c)) / 2, v - (C(x, y - 1, c) + C(x, y + 1, c)) / 2);
        const contrast = Math.abs(cls[c].o[0] - cls[maj].o[0]) + 0.5 * Math.hypot(cls[c].o[1] - cls[maj].o[1], cls[c].o[2] - cls[maj].o[2]);
        const score = ridge * contrast;
        if (ridge > (opts.ridge != null ? opts.ridge : 0.25) && contrast > 0.15 && score > best) { best = score; pick = c; }
      }
      which[p] = pick; indices[p] = slot[pick];
    }
    const palette = words.slice(0, 16).map(rgbOf); while (palette.length < 16) palette.push([0, 0, 0]);
    return { indices, palette, width: W, height: H, classes: cls.map((c, i) => ({ rgb: c.rgb, share: +c.share.toFixed(3), slot: slot[i] })), which };
  }

  return { W, H, convert, logoColours, slotsFor, rotate };
}));
