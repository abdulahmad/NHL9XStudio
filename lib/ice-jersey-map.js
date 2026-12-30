// ice-jersey-map.js: centre ice per jersey (Abdul 2026-12-13, the Generated art page). A team has ONE centre ice design, drawn
// for its home jersey (art/ice/TEAM.png, art/ice/full or art/ice/realistic: indexed, 0-15 the home jersey's colours in
// colours.csv order, 16-31 the rink's line 0). With another jersey on (an alternate, or away picked for the home side) the
// cartridge draws the same tiles in that jersey's colours: each home colour k becomes one of the jersey's 16. Which one is the
// "map" (16 entries, k -> the jersey's colour number in its colours.csv row). No new designs: only the colours move.
//
// Kinds of map:
//   auto   nearest colour: each home colour -> the jersey colour closest to it (colours 1-14; 0 and 15 stay). What the ROM build
//          does with no pick (NHL94Genesis mods/pcsprites/tools/lut7.py: the same Lab distance, a tie keeps the same number)
//   slot   same places: home colour k -> the jersey's colour k (the stripe stays the stripe, the trim the trim)
//   light  by lightness: the crest's colours, dark to light, spread over the jersey's, dark to light
//   edit   by hand (the picker's colour by colour editor, or an imported picture)
// The league keeps the picks in art/ice/jersey/maps.csv (team,jersey,method,map; map = 16 hex digits). No row = auto. The ROM
// build (NHL94Genesis mods/pcsprites/pcsprites.js: pcsilut.bin) and the native port (mods/pcsprites/pcsprites.c) read it.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NhlIceJerseyMap = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PATH = 'art/ice/jersey/maps.csv';
  const gen = (w) => [(w & 15) >> 1, (w >> 4 & 15) >> 1, (w >> 8 & 15) >> 1].map((v) => v * 36);
  function lab(c) {          // (lut7.py's: sRGB -> XYZ (D65) -> Lab)
    const f = (u) => { u /= 255; return u > 0.04045 ? Math.pow((u + 0.055) / 1.055, 2.4) : u / 12.92; };
    const r = f(c[0]), g = f(c[1]), b = f(c[2]);
    const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089;
    const h = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * h(Y) - 16, 500 * (h(X) - h(Y)), 200 * (h(Y) - h(Z))];
  }
  const dist = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  const ident = () => Array.from({ length: 16 }, (_, k) => k);
  const SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

  /** home, jersey: 16 Genesis words each -> map */
  function auto(home, jersey) {
    const H = home.map(gen), J = jersey.map(gen), m = ident();
    for (const k of SLOTS) {
      let best = k, bd = Infinity;
      for (const q of SLOTS) { const d = dist(H[k], J[q]); if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && q === k)) { bd = d; best = q; } }
      m[k] = best;
    }
    return m;
  }
  const slot = () => ident();
  /** used: the home colours the picture has (1-14) */
  function light(home, jersey, used) {
    const H = home.map(gen), J = jersey.map(gen), m = ident(), L = (c) => lab(c)[0];
    const u = SLOTS.filter((k) => used.has(k)).sort((a, b) => L(H[a]) - L(H[b]) || a - b);
    const seen = new Set(), c = [];
    for (const q of SLOTS) { const key = J[q].join(','); if (!seen.has(key)) { seen.add(key); c.push(q); } }
    c.sort((a, b) => L(J[a]) - L(J[b]) || a - b);
    u.forEach((k, i) => { m[k] = c[u.length > 1 ? Math.round(i * (c.length - 1) / (u.length - 1)) : c.length >> 1]; });
    return m;
  }
  /** the map of a kind (edit: the stored one) */
  function of(kind, home, jersey, used, stored) {
    if (kind === 'slot') return slot();
    if (kind === 'light') return light(home, jersey, used || new Set(SLOTS));
    if (kind === 'edit' && stored) return stored.slice();
    return auto(home, jersey);
  }
  /** how far the map's colours are from the drawn ones (the used colours' mean Lab distance) */
  function dE(map, home, jersey, used) {
    const H = home.map(gen), J = jersey.map(gen), u = SLOTS.filter((k) => !used || used.has(k));
    return u.length ? u.reduce((s, k) => s + dist(H[k], J[map[k]]), 0) / u.length : 0;
  }
  /** picture { w, h, idx } (indexed as the build reads it) + map + jersey words -> RGBA (ice under 0 and 16) */
  function paint(pic, map, jersey, rink, ice) {
    const J = jersey.map(gen), out = new Uint8ClampedArray(pic.w * pic.h * 4);
    for (let i = 0; i < pic.w * pic.h; i++) {
      const v = pic.idx[i];
      const c = v === 0 || v === 16 ? ice : v < 16 ? J[map[v]] : (rink[v - 17] || ice);
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
    }
    return out;
  }
  /** the home colours a picture uses (1-14) */
  function usedOf(pic) { const s = new Set(); for (const v of pic.idx) if (v >= 1 && v <= 14) s.add(v); return s; }
  /** an imported picture (RGBA, the same size) -> the map that best explains it: for each home colour, the jersey colour
   *  nearest to the picture's most common colour over that colour's pixels */
  function fromPicture(pic, rgba, jersey) {
    const J = jersey.map(gen), m = ident(), votes = new Map();
    for (let i = 0; i < pic.w * pic.h; i++) {
      const v = pic.idx[i]; if (v < 1 || v > 14 || !rgba[i * 4 + 3]) continue;
      const key = v + ':' + rgba[i * 4] + ',' + rgba[i * 4 + 1] + ',' + rgba[i * 4 + 2];
      votes.set(key, (votes.get(key) || 0) + 1);
    }
    const top = new Map();
    for (const [key, n] of votes) { const [v, c] = key.split(':'); if (!top.has(v) || top.get(v)[1] < n) top.set(v, [c.split(',').map(Number), n]); }
    for (const [v, [c]] of top) { let best = 1, bd = Infinity; for (const q of SLOTS) { const d = dist(c, J[q]); if (d < bd) { bd = d; best = q; } } m[Number(v)] = best; }
    return m;
  }
  /** an 8-bit indexed PNG (colour type 3, as the league keeps art/ice) -> { w, h, idx } (null: another kind) */
  async function decode(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let o = 8, w = 0, h = 0, depth = 0, type = 0; const idat = [];
    while (o + 8 <= b.length) {
      const n = dv.getUint32(o), t = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
      if (t === 'IHDR') { w = dv.getUint32(o + 8); h = dv.getUint32(o + 12); depth = b[o + 16]; type = b[o + 17]; }
      if (t === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + n));
      o += 12 + n;
    }
    if (type !== 3 || depth !== 8 || !w) return null;
    const r = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const idx = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const f = r[y * (w + 1)], row = r.subarray(y * (w + 1) + 1, (y + 1) * (w + 1));
      for (let x = 0; x < w; x++) {
        const a = x ? idx[y * w + x - 1] : 0, up = y ? idx[(y - 1) * w + x] : 0, c = x && y ? idx[(y - 1) * w + x - 1] : 0;
        const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
        const pred = f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) : 0;
        idx[y * w + x] = (row[x] + pred) & 255;
      }
    }
    return { w, h, idx };
  }
  // ---- maps.csv ----
  function parse(text) {
    const out = new Map(), lines = String(text || '').replace(/\r/g, '').split('\n').filter((l) => l.trim());
    const h = (lines.shift() || '').split(',').map((s) => s.trim());
    for (const l of lines) {
      const c = l.split(','), r = {}; h.forEach((k, i) => { r[k] = (c[i] || '').trim(); });
      if (!r.team || !r.jersey || !/^[0-9a-fA-F]{16}$/.test(r.map || '')) continue;
      out.set(r.team + ' ' + r.jersey, { team: r.team, jersey: r.jersey, method: r.method || 'edit', map: [...r.map].map((d) => parseInt(d, 16)) });
    }
    return out;
  }
  function format(rows) {
    const list = [...rows.values()].sort((a, b) => (a.team + ' ' + a.jersey).localeCompare(b.team + ' ' + b.jersey));
    return 'team,jersey,method,map\n' + list.map((r) => [r.team, r.jersey, r.method, r.map.map((v) => v.toString(16).toUpperCase()).join('')].join(',')).join('\n') + '\n';
  }
  return { PATH, gen, lab, dist, auto, slot, light, of, dE, paint, usedOf, fromPicture, decode, parse, format, SLOTS };
}));
