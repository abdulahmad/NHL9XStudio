/**
 * Genesis centre ice, automatic conversion (Abdul's notes 2026-12-10, docs/centre-ice-handoff/HANDOFF.md).
 *
 * Takes a team's native centre-ice art (art/ice/rgba/TEAM.png: the logo with its ring, 116x94; art/ice/text/TEAM.png:
 * the arena text, same frame) and makes the cartridge's 128x96 centre ice in ONE palette line (team-lock: the home
 * jersey's palette row; rink-lock: the rink's), the way the handoff's rules say:
 *   - colours by CIE76 Lab distance with a hue check (45 degrees): a coloured pixel takes the nearest palette colour of its
 *     own hue when one is within reach, neutrals stay neutral (text option (d) + hue 45, the handoff's default);
 *   - the handoff's best builds are the quality bar (docs/centre-ice-handoff/review/*_best.png, Abdul 2026-12-11): logo ordered
 *     dither (M4, a small Bayer offset), letters solid from half coverage, and every anti-aliased edge fades ONLY into the
 *     actual ice (fringe(): never white or another colour over blue ice); the logo's ring 96 x 76; jersey slots 1-14;
 *   - the logo's own ring redrawn as a clean anti-aliased ellipse (8x8 supersampled), not dithered;
 *   - the red line drawn LAST over everything, by the team's line type (hollow / solid / patterned / none), so the colour
 *     reduction can never lose it (Vancouver) and a hollow line stays hollow (Dallas);
 *   - the ice is the rink's own colour: cyan $EE8 (144,255,255) or, with the ice-white mod, $EEC (206,255,255);
 *   - ice fallback (option): an opaque near-white with no light neutral in the palette becomes ice (San Jose's outline);
 *   - score: area-weighted mean dE against the source over the same ice; auto() builds team-lock and rink-lock (rink +5: jersey colours preferred), each
 *     with and without the ice fallback (+1 dE), and ranks the ones within the 113-tile budget.
 * Works in node and the browser (needs NhlGenesisCentreIce for the rink base and the tile count).
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./genesis-centre-ice') : root.NhlGenesisCentreIce, node ? require('./genesis-centre-ice-v2') : root.NhlGenesisCentreIceV2);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlGenesisCentreIceAuto = api;
}(typeof self !== 'undefined' ? self : this, function (C, V) {
  'use strict';
  const W = 128, H = 96;
  const ICE = { cyan: [144, 255, 255], white: [206, 255, 255] };
  const RED = [206, 87, 116];
  const RINK_PENALTY = 5;
  // the game's centre circle (outer edge of the stock blue ring, measured on the rink base) and its line rows
  const GAME = { cx: 63.5, cy: 47.5, rx: 43, ry: 34, t: 2.5 };
  // where the logo's ring goes: 96x76 about the circle's centre, the size of the handoff's best builds (its axis_scales(96, 76))
  const RING = { cx: 63.5, cy: 47.5, rx: 48, ry: 38 };
  const LINE_TOP = 45, LINE_BOT = 50, RAILS = [45, 46, 49, 50];
  // per-team line type (handoff (b), Abdul's Dec 10 descriptions): anything else = hollow
  const LINE_TYPE = {
    EDM: 'solid', NYR: 'solid', OTT: 'solid', FLA: 'solid',
    DET: 'patterned', LAK: 'patterned', NYI: 'patterned', MTL: 'patterned', NSH: 'patterned', SJS: 'patterned', VAN: 'patterned'
  };
  // team palette slots a centre-ice pixel may take: 1-14 (skin 6/7 and stick 14 give the tans, Florida's panther); not 15, the
  // shared steel blue that washed blues and blacks out (Philadelphia, San Jose); the hue check keeps neutrals neutral
  const TEAM_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const RINK_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

  function lab(c) {
    const l = c.map((v) => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; });
    const x = [(0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.9505, 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2], (0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.089];
    const f = x.map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
    return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
  }
  const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const chroma = (L) => Math.hypot(L[1], L[2]);
  const hueOf = (L) => Math.atan2(L[2], L[1]) * 180 / Math.PI;
  const hueGap = (a, b) => { const d = Math.abs(hueOf(a) - hueOf(b)) % 360; return Math.min(d, 360 - d); };

  /** the palette a build may use: [{ slot, rgb, lab, ice }] (slot 0 = the ice, index 0 shows the rink's ice) */
  function paletteOf(words, slots, ice) {
    const rgb = C.wordsToRgb(words), out = [];
    for (const s of slots) { const c = rgb[s]; if (!out.some((p) => p.rgb.join() === c.join())) out.push({ slot: s, rgb: c, lab: lab(c), ice: false }); }
    out.push({ slot: 0, rgb: ice.slice(), lab: lab(ice), ice: true });
    return out;
  }
  /**
   * the palette colour for a Lab colour: nearest by dE, with the hue check: a coloured source (chroma 15+) takes the
   * nearest colour within 45 degrees of its hue if that is within 25 dE of the nearest overall; a neutral one (chroma
   * under 10) takes the nearest neutral if within 25. The ice only where allowed (AA fringe, or the ice fallback).
   */
  function pick(L, pal, allowIce, hue) {
    hue = hue == null ? 45 : hue;
    let best = null, bd = Infinity;
    for (const p of pal) { if (p.ice && !allowIce) continue; const d = dE(L, p.lab); if (d < bd) { bd = d; best = p; } }
    const c = chroma(L);
    let alt = null, ad = Infinity;
    for (const p of pal) {
      if (p.ice && !allowIce) continue;
      const pc = chroma(p.lab);
      // (and of about its lightness: a near-black never turns a mid steel blue for its faint blue tint)
      const ok = (c >= 15 ? pc >= 10 && hueGap(L, p.lab) <= hue : c < 10 ? pc < 10 : true) && Math.abs(p.lab[0] - L[0]) <= 22;
      if (!ok) continue;
      const d = dE(L, p.lab); if (d < ad) { ad = d; alt = p; }
    }
    return alt && ad <= bd + 25 ? alt : best;
  }

  /**
   * an anti-aliased edge pixel: never a third colour from elsewhere in the palette (white halos over blue ice). It takes the
   * solid colour, the ice, or a palette colour lying on the way between them (within 6 dE of that segment in Lab), whichever
   * is nearest the blend: edges always fade toward the actual ice.
   */
  function fringe(Lb, solid, pal) {
    const ice = pal[pal.length - 1], a = solid.lab, b = ice.lab, ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1;
    let best = solid, bd = dE(Lb, solid.lab);
    for (const p of pal) {
      if (p === solid) continue;
      if (!p.ice) {
        const t = ((p.lab[0] - a[0]) * ab[0] + (p.lab[1] - a[1]) * ab[1] + (p.lab[2] - a[2]) * ab[2]) / n2;
        if (t <= 0.05 || t >= 0.95) continue;
        if (dE(p.lab, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]) > 6) continue;
      }
      const d = dE(Lb, p.lab); if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /** the logo's own ring, if it has one: { cx, cy, rx, ry, t, rgb } in its frame (outermost opaque ellipse) */
  function findRing(img) {
    const { w, h, rgba } = img, A = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : rgba[(y * w + x) * 4 + 3] / 255);
    const kw = w / 116; // (thicknesses measured on the 116-wide picture; the big one is 164)
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (A(x, y) >= 0.5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0 + 1) / 2, ry = (y1 - y0 + 1) / 2;
    let hit = 0; const ts = [], cols = [];
    for (let i = 0; i < 64; i++) {
      const a = i * Math.PI / 32, ux = Math.cos(a), uy = Math.sin(a);
      const px = Math.round(cx + ux * (rx - 0.7)), py = Math.round(cy + uy * (ry - 0.7));
      if (A(px, py) < 0.5) continue;
      hit++;
      let t = 0; while (t < 10 * kw && A(Math.round(cx + ux * (rx - 0.7 - t)), Math.round(cy + uy * (ry - 0.7 - t))) >= 0.5) t++;
      ts.push(t);
      // (its colour from the middle of the band, fully opaque pixels only: the outer edge is anti-aliased)
      const mx = Math.round(cx + ux * (rx - 0.7 - t / 2)), my = Math.round(cy + uy * (ry - 0.7 - t / 2)), o = (my * w + mx) * 4;
      if (rgba[o + 3] >= 240) cols.push([rgba[o], rgba[o + 1], rgba[o + 2]]);
    }
    if (!cols.length) return null;
    if (hit < 48) return null;
    ts.sort((a, b) => a - b); const t = Math.max(1, ts[ts.length >> 1]);
    // (a thin ring (1-2 px) is faded by its own anti-aliasing at native size: its colour is its strongest quarter, the
    // pixels farthest from the ice; a thick one its median)
    const far = (c) => Math.hypot(c[0] - 144, c[1] - 255, c[2] - 255);
    const ord = cols.slice().sort((a, b) => far(b) - far(a));
    const set = t <= 2 * kw ? ord.slice(0, Math.max(1, ord.length >> 2)) : ord;
    const med = [0, 1, 2].map((k) => set.map((c) => c[k]).sort((a, b) => a - b)[set.length >> 1]);
    // (6 px or more: no ring but a logo that fills its circle (Boston's, Buffalo's): placed by it, not redrawn)
    return { cx, cy, rx, ry, t, rgb: med, filled: t >= 6 * kw };
  }
  /** img with its ring band (to t + 1 px in) cleared */
  /**
   * the league's pictures have the arena's red line cut out of the logo (a clear band, so the game's own line shows): on the
   * cartridge the line can't always be drawn over a logo (a jersey with no red), so close the band again, each column from the
   * logo just above and below it (straight blend), only a gap of at most 10 px (14 on the big picture) with logo on both sides, near row cy.
   */
  function fillLineGap(img, cy) {
    const { w, h } = img, d = Uint8ClampedArray.from(img.rgba), kw = w / 116, gap = Math.round(10 * kw), win = Math.round(8 * kw);
    const A = (x, y) => d[(y * w + x) * 4 + 3];
    let n = 0;
    for (let x = 0; x < w; x++) {
      for (let y0 = Math.max(1, Math.round(cy) - win); y0 <= Math.min(h - 2, Math.round(cy) + win); y0++) {
        if (A(x, y0) >= 128 || A(x, y0 - 1) < 128) continue;
        let y1 = y0; while (y1 < h && A(x, y1) < 128 && y1 - y0 <= gap) y1++;
        if (y1 >= h || y1 - y0 > gap || A(x, y1) < 128) continue;
        // (the cut's own anti-aliased rows (alpha 128-249) are part of the gap too: blend from the solid rows beyond them)
        let ya = y0 - 1, yb = y1;
        if (A(x, ya) < 250 && ya > 0 && A(x, ya - 1) >= 250) ya--;
        if (A(x, yb) < 250 && yb < h - 1 && A(x, yb + 1) >= 250) yb++;
        const a = ya * w + x, b = yb * w + x;
        for (let y = ya + 1; y < yb; y++) {
          const t = (y - ya) / (yb - ya), o = (y * w + x) * 4;
          for (let k = 0; k < 3; k++) d[o + k] = Math.round(d[a * 4 + k] * (1 - t) + d[b * 4 + k] * t);
          d[o + 3] = Math.round(d[a * 4 + 3] * (1 - t) + d[b * 4 + 3] * t);
          n++;
        }
        y0 = yb;
      }
    }
    return n ? { w, h, rgba: d } : img;
  }
  function withoutRing(img, ring) {
    const out = { w: img.w, h: img.h, rgba: Uint8ClampedArray.from(img.rgba) };
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const nx = (x - ring.cx) / ring.rx, ny = (y - ring.cy) / ring.ry, r = Math.hypot(nx, ny);
      if (r >= 1 - (ring.t + 1.2) / Math.min(ring.rx, ring.ry)) out.rgba[(y * img.w + x) * 4 + 3] = 0;
    }
    return out;
  }
  /** a source picture resampled into the 128x96 frame: { c: Float32 rgb (straight), a: Float32 alpha } (4x4 samples) */
  function resample(img, map) {
    const c = new Float32Array(W * H * 3), a = new Float32Array(W * H);
    if (!img) return { c, a };
    const { w, h, rgba } = img;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0, al = 0;
      for (let sy = 0; sy < 4; sy++) for (let sx = 0; sx < 4; sx++) {
        const u = Math.floor(map.sx(x + (sx + 0.5) / 4)), v = Math.floor(map.sy(y + (sy + 0.5) / 4));
        if (u < 0 || v < 0 || u >= w || v >= h) continue;
        const o = (v * w + u) * 4, aa = rgba[o + 3] / 255;
        r += rgba[o] * aa; g += rgba[o + 1] * aa; b += rgba[o + 2] * aa; al += aa;
      }
      const i = y * W + x; a[i] = al / 16;
      if (al > 0) { c[i * 3] = r / al; c[i * 3 + 1] = g / al; c[i * 3 + 2] = b / al; }
    }
    return { c, a };
  }
  const over = (c, a, bg) => [0, 1, 2].map((k) => c[k] * a + bg[k] * (1 - a));
  const inGame = (x, y, pad) => Math.hypot((x + 0.5 - GAME.cx) / (GAME.rx + (pad || 0)), (y + 0.5 - GAME.cy) / (GAME.ry + (pad || 0))) <= 1;
  const inRing = (x, y, pad) => Math.hypot((x + 0.5 - RING.cx) / (RING.rx + (pad || 0)), (y + 0.5 - RING.cy) / (RING.ry + (pad || 0))) <= 1;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  /**
   * one build. opts: logo, text ({ w, h, rgba }), words (the jersey row, 16), lock 'team' | 'rink', ice 'cyan' | 'white',
   * line 'hollow' | 'solid' | 'patterned' | 'none', iceFallback, textAlgo 'fs' | 'nearest', logoAlgo 'nearest' (default) | 'ordered',
   * hue (45). Returns { rgb, lock, ice, iceFallback, dE, tiles, ring }.
   */
  function build(opts) {
    const iceRgb = ICE[opts.ice === 'white' ? 'white' : 'cyan'];
    const words = opts.lock === 'rink' ? C.DATA.rinkWords : opts.words;
    const pal = paletteOf(words, opts.lock === 'rink' ? RINK_SLOTS : TEAM_SLOTS, iceRgb);
    const hue = opts.hue == null ? 45 : opts.hue;
    const ring = opts.logo ? findRing(opts.logo) : null;
    // (the logo's ring onto the game's circle, per axis; no ring: the native frame's circle, about 1:1)
    const k0 = opts.logo ? opts.logo.w / 116 : 1, sr = ring || { cx: 57.5 * k0, cy: 46.5 * k0, rx: 41 * k0, ry: 33 * k0 };
    const sc = opts.scale || 1, kx = sr.rx / RING.rx / sc, ky = sr.ry / RING.ry / sc;
    const map = { sx: (x) => sr.cx + 0.5 + (x - RING.cx) * kx, sy: (y) => sr.cy + 0.5 + (y - RING.cy) * ky };
    const src = opts.fillGap === false ? opts.logo : fillLineGap(opts.logo, map.sy((LINE_TOP + LINE_BOT + 1) / 2) - 0.5);
    const logo = resample(ring && !ring.filled ? withoutRing(src, ring) : src, map), text = resample(opts.text, map);
    const base = C.DATA.base, rgb = Uint8Array.from(base);
    const put = (i, c) => { rgb[i * 3] = c[0]; rgb[i * 3 + 1] = c[1]; rgb[i * 3 + 2] = c[2]; };
    const isIceish = (i) => { const r = base[i * 3], g = base[i * 3 + 1], b = base[i * 3 + 2]; return g === 255 && b === 255; };
    // 1. the circle's inside (and, with a ring of its own, the stock ring) to this ice
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (inGame(x, y, ring ? 1 : -GAME.t) || (ring && inRing(x, y, 0))) put(i, iceRgb);
      else if (isIceish(i)) put(i, iceRgb);
    }
    // 2. the logo (handoff M4): each pixel's own colour (not blended with the ice) to the palette, ordered dither between
    // the two nearest where it sits between them; its anti-aliased edge fades toward the ice only (fringe)
    const allowIceOpaque = !!opts.iceFallback;
    const iceP = pal[pal.length - 1];
    const solidFor = (L) => {
      // (ice fallback: an opaque near-white with no light neutral in the palette becomes ice)
      if (allowIceOpaque && L[0] >= 85 && chroma(L) < 12 && !pal.some((p) => !p.ice && p.lab[0] >= 80 && chroma(p.lab) < 10)) return iceP;
      return pick(L, pal, false, hue);
    };
    const ordered = opts.logoAlgo !== 'nearest';
    // (M4 ordered dither: a 4x4 Bayer offset (+-10 per channel) before the palette pick, so only colours near the boundary
    // between two palette colours dither; flat fills stay flat)
    const SPREAD = opts.spread == null ? 20 : opts.spread;
    const ditherC = (c, x, y) => {
      if (!ordered) return c;
      const o = ((BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 - 0.5) * SPREAD;
      return [c[0] + o, c[1] + o, c[2] + o].map((v) => Math.max(0, Math.min(255, v)));
    };
    const place = (i, x, y, c, a, under) => {
      const p = solidFor(lab(ditherC(c, x, y)));
      if (a >= 0.88 || p.ice) { put(i, p.rgb); return; }
      // (edge: toward the ice only; over a non-ice underneath (text over logo) solid from half coverage)
      const ice = under[1] === 255 && under[2] === 255;
      if (!ice) { if (a >= 0.5) put(i, p.rgb); return; }
      put(i, fringe(lab(over(p.rgb, a, iceRgb)), p, pal).rgb);
    };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, a = logo.a[i]; if (a < 0.2) continue;
      place(i, x, y, [logo.c[i * 3], logo.c[i * 3 + 1], logo.c[i * 3 + 2]], a, iceRgb);
    }
    // 3. the ring: a clean anti-aliased ellipse on the game's circle in the ring's colour (8x8 supersampled), its edge toward the ice
    if (ring && !ring.filled) {
      const rp = pick(lab(ring.rgb), pal, false, hue), t = Math.max(2, ring.t / kx);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let n = 0;
        for (let sy = 0; sy < 8; sy++) for (let sx = 0; sx < 8; sx++) {
          const px = x + (sx + 0.5) / 8, py = y + (sy + 0.5) / 8;
          const r = Math.hypot((px - RING.cx) / RING.rx, (py - RING.cy) / RING.ry), ri = Math.hypot((px - RING.cx) / (RING.rx - t), (py - RING.cy) / (RING.ry - t));
          if (r <= 1 && ri > 1) n++;
        }
        if (n < 10) continue;
        const i = y * W + x, cov = n / 64, under = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
        if (cov >= 0.5) { put(i, rp.rgb); continue; }
        if (under[1] === 255 && under[2] === 255) put(i, fringe(lab(over(rp.rgb, cov, iceRgb)), rp, pal).rgb);
      }
    }
    // 4. the text (handoff (d), supersampled and bold): each letter in its own colour, solid from half coverage, the
    // edge between toward the ice (never a lighter or other colour), the faint rest of the edge toward the ice
    // (split palettes, Abdul 2026-12-11: a logo that is not a full circle (no ring of its own) and shares no 8x8 cell with the
    // text may have its text in the other palette: textLock 'team' | 'rink'; textCells = the text's cells, for toRom)
    const textLock = opts.textLock || opts.lock;
    const tpal = textLock === opts.lock ? pal : paletteOf(textLock === 'rink' ? C.DATA.rinkWords : opts.words, textLock === 'rink' ? RINK_SLOTS : TEAM_SLOTS, iceRgb);
    const textCells = new Set();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, a = text.a[i]; if (a < 0.15) continue;
      const under = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
      const c = [text.c[i * 3], text.c[i * 3 + 1], text.c[i * 3 + 2]], p = pick(lab(c), tpal, false, hue);
      if (opts.textAlgo === 'nearest' || a >= (opts.textSolid == null ? 0.5 : opts.textSolid)) { put(i, p.rgb); textCells.add((x >> 3) + (y >> 3) * 16); continue; }
      if (under[1] === 255 && under[2] === 255) { put(i, fringe(lab(over(p.rgb, a, iceRgb)), p, tpal).rgb); textCells.add((x >> 3) + (y >> 3) * 16); }
    }
    // 5. the red line, last: across the circle (and its ring) by the team's line type
    const line = opts.line || 'hollow';
    const red0 = pick(lab(RED), pal, false, hue);
    // (a jersey with no red: the line stops at the logo (Abdul's A1); the rink's own line tiles carry it over the ice: auto())
    if (line !== 'none' && (opts.lock === 'rink' || reddish(red0.rgb))) {
      const red = red0;
      for (let y = LINE_TOP; y <= LINE_BOT; y++) {
        if (line === 'hollow' && !RAILS.includes(y)) continue;
        for (let x = 0; x < W; x++) {
          if (!inGame(x, y, 1.5) && !(ring && inRing(x, y, 1))) continue;
          const i = y * W + x, inText = textLock !== opts.lock && textCells.has((x >> 3) + (y >> 3) * 16);
          // (a split build: the line in a text cell is in the text's palette, or left out if that has no red)
          const P = inText ? tpal : pal, rd = inText ? pick(lab(RED), tpal, false, hue) : red;
          if (inText && textLock !== 'rink' && !reddish(rd.rgb)) continue;
          if (line === 'solid' || line === 'hollow') { put(i, rd.rgb); continue; }
          // (hollow: two red rails, rows 45-46 and 49-50, the inside open; patterned: the rink's own line pattern continued (8 px))
          const s = (y * W + 8 + (x & 7)) * 3, sc = [base[s], base[s + 1], base[s + 2]];
          if (sc[1] === 255 && sc[2] === 255) { if (line === 'patterned') put(i, iceRgb); continue; }
          put(i, pick(lab(sc), P, false, hue).rgb);
        }
      }
    }
    // 6. the score (scoreOf): mean dE against the source (logo + ring + text) over the same ice, and the red line
    const full = resample(opts.logo, map);
    // (what each pixel should be, for the per-tile line borrow: the source over the ice, the red line, else as drawn)
    const tgt = new Float32Array(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      const x = i % W, y = (i / W) | 0, la = full.a[i], ta = text.a[i];
      let c = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
      if (line !== 'none' && y >= LINE_TOP && y <= LINE_BOT && (inGame(x, y, 1.5) || (ring && inRing(x, y, 1))) && (line !== 'hollow' || RAILS.includes(y))) c = line === 'patterned' ? c : RED;
      else if (ta >= 0.12) c = over([text.c[i * 3], text.c[i * 3 + 1], text.c[i * 3 + 2]], ta, iceRgb);
      else if (la >= 0.12) c = over([full.c[i * 3], full.c[i * 3 + 1], full.c[i * 3 + 2]], la, iceRgb);
      tgt[i * 3] = c[0]; tgt[i * 3 + 1] = c[1]; tgt[i * 3 + 2] = c[2];
    }
    const tiles = C.analyze(rgb).unique;
    // (the logo's cells, to check a split build: the logo and its ring must not share a cell with the text)
    const logoCells = new Set();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (logo.a[y * W + x] >= 0.2) logoCells.add((x >> 3) + (y >> 3) * 16);
    // (a full-circle logo (Abdul): it fills its circle out to the ring (Boston, Buffalo, Rangers, San Jose): the band just inside
    // the ring mostly covered; a thin ring round an open logo (Philadelphia, Dallas) is not)
    let bandHit = 0, bandN = 0;
    for (let k = 0; k < 96; k++) for (const f of [0.8, 0.86, 0.92]) {
      const an = k * Math.PI / 48, x = Math.floor(RING.cx + Math.cos(an) * RING.rx * f), y = Math.floor(RING.cy + Math.sin(an) * RING.ry * f);
      if (y >= LINE_TOP - 1 && y <= LINE_BOT + 1) continue;
      bandN++; if (logo.a[y * W + x] >= 0.5) bandHit++;
    }
    const fullCircle = !!ring && bandHit >= bandN * 0.6;
    const split = textLock !== opts.lock, splitOk = !split || (!fullCircle && ![...textCells].some((k) => logoCells.has(k)));
    return { rgb, tgt, scale: sc, lock: opts.lock, textLock, textCells: [...textCells], splitOk, ice: opts.ice === 'white' ? 'white' : 'cyan', iceFallback: !!opts.iceFallback, line, dE: scoreOf(rgb, { tgt }), tiles, ring: !!ring, fullCircle };
  }

  /** mean dE of a picture against a build's targets (tgt: the source over the ice, the red line), every pixel that differs from the plain rink in either */
  function scoreOf(rgb, ref) {
    let sum = 0, n = 0;
    for (let i = 0; i < W * H; i++) {
      const t = [ref.tgt[i * 3], ref.tgt[i * 3 + 1], ref.tgt[i * 3 + 2]], b = [C.DATA.base[i * 3], C.DATA.base[i * 3 + 1], C.DATA.base[i * 3 + 2]];
      if (t[0] === b[0] && t[1] === b[1] && t[2] === b[2] && rgb[i * 3] === b[0] && rgb[i * 3 + 1] === b[1]) continue;
      // (ice wanted and ice drawn, either ice: not part of the picture)
      if (t[1] === 255 && t[2] === 255 && (t[0] === 144 || t[0] === 206) && rgb[i * 3 + 1] === 255 && rgb[i * 3 + 2] === 255 && rgb[i * 3] === t[0]) continue;
      sum += dE(lab(t), lab([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]])); n++;
    }
    return n ? sum / n : 0;
  }
  /**
   * a team build whose palette has no red: the tiles the red line crosses take the rink's palette (and the rink build's
   * pixels) where that is closer to the source with the red line (the handoff's "borrow rink" for the line)
   */
  // (noRed: the jersey has no red, so every line tile the rink draws red is borrowed: the line is never lost or recoloured)
  function reddish(c) { return c[0] > c[1] + 60 && c[0] > c[2] + 40; }
  function borrowLine(team, rink, noRed) {
    const rgb = Uint8Array.from(team.rgb); let n = 0; const cells = [];
    const tErr = (b, tx, ty) => { let e = 0; for (let y = ty * 8; y < ty * 8 + 8; y++) for (let x = tx * 8; x < tx * 8 + 8; x++) { const i = y * W + x; e += dE(lab([team.tgt[i * 3], team.tgt[i * 3 + 1], team.tgt[i * 3 + 2]]), lab([b[i * 3], b[i * 3 + 1], b[i * 3 + 2]])); } return e; };
    for (const ty of [Math.floor(LINE_TOP / 8), Math.floor(LINE_BOT / 8)].filter((v, i, a) => a.indexOf(v) === i)) for (let tx = 0; tx < 16; tx++) {
      const redIn = (b) => { for (let y = LINE_TOP; y <= LINE_BOT; y++) for (let x = tx * 8; x < tx * 8 + 8; x++) { const i = (y * W + x) * 3; if (b[i] > b[i + 1] + 60 && b[i] > b[i + 2] + 40) return true; } return false; };
      // (only a tile with nothing of the logo or text off the line's rows: a borrowed tile is all the rink's colours, and a
      // logo half in them is a pale band through the crest; a jersey with no red: the line stops at the logo, Abdul's A1)
      let clear = true;
      for (let y = ty * 8; y < ty * 8 + 8 && clear; y++) if (y < LINE_TOP || y > LINE_BOT) for (let x = tx * 8; x < tx * 8 + 8; x++) { const i = (y * W + x) * 3; if (rink.rgb[i] !== team.rgb[i] || rink.rgb[i + 1] !== team.rgb[i + 1] || rink.rgb[i + 2] !== team.rgb[i + 2]) { clear = false; break; } }
      if (clear && ((noRed && redIn(rink.rgb) && !redIn(team.rgb)) || tErr(rink.rgb, tx, ty) + 1 < tErr(team.rgb, tx, ty))) {
        n++; cells.push(tx + ty * 16); for (let y = ty * 8; y < ty * 8 + 8; y++) for (let x = tx * 8; x < tx * 8 + 8; x++) { const i = (y * W + x) * 3; rgb[i] = rink.rgb[i]; rgb[i + 1] = rink.rgb[i + 1]; rgb[i + 2] = rink.rgb[i + 2]; }
      }
    }
    if (!n) return null;
    return Object.assign({}, team, { rgb, borrowed: n, rinkCells: cells, dE: scoreOf(rgb, team), tiles: C.analyze(rgb).unique });
  }
  /**
   * every build for a jersey, best first: team-lock and rink-lock, each without and with the ice fallback (+1 dE). Builds
   * over the 113-tile budget go last. opts as build(), minus lock / iceFallback.
   */
  /**
   * the handoff's v2 pipeline (lib/genesis-centre-ice-v2.js, Grok's reference ported one for one): needs the big art
   * (164 x 130). Team-lock and rink-lock builds, each through the reference's ladder (text mirror, then 1% scale steps),
   * scored by the reference's dE (de_pick.py) with the rink penalty (Abdul 2026-12-11: prefer the jersey's colours).
   */
  function autoV2(opts) {
    const budget = (C.DATA.tileBudget && C.DATA.tileBudget.total) || 113;
    const prof = V.profileFor(opts.team, opts.logo, opts.text), src = V.sources(prof, opts.logo, opts.text);
    const ice = opts.ice === 'white' ? V.ICE_WHITE : V.ICE_CYAN, out = [];
    for (const lock of ['team', 'rink']) {
      const o = { prof, src, words: opts.words, mode: 'team', lock, ice };
      const r = prof.measured || opts.ladder ? V.ladder(o, budget) : V.build(Object.assign(o, { sym: prof.sym[opts.jersey || 'home'] }));
      const dE = V.dEOf(r.rgb, V.sourceView(src, r.scale, ice));
      const b = { rgb: r.rgb, tgt: null, scale: r.scale, sym: r.sym, lock, textLock: lock, textCells: [], splitOk: true, ice: r.ice, iceFallback: false, line: prof.line, dE, tiles: r.tiles, ring: true, fullCircle: true, engine: 'v2', measured: !!prof.measured };
      if (lock === 'team' && opts.words) { const p = packTiles(toRom(b, opts.words)); b.tiles = Math.max(b.tiles, p.total); b.packFits = p.fits; }
      b.fits = b.tiles <= budget && b.packFits !== false;
      b.score = dE + (lock === 'rink' ? RINK_PENALTY : 0);
      out.push(b);
    }
    return out.sort((a, b) => (b.fits - a.fits) || a.score - b.score);
  }
  /** the cartridge's "Realistic" (logo alone in the game's circle, stock ring and line kept, home palette): one build as auto()'s */
  function realistic(opts) {
    const budget = (C.DATA.tileBudget && C.DATA.tileBudget.total) || 113;
    const prof = V.profileFor(opts.team, opts.logo, opts.text), src = V.sources(prof, opts.logo, opts.text);
    const r = V.build({ prof, src, words: opts.words, mode: 'realistic', ice: opts.ice === 'white' ? V.ICE_WHITE : V.ICE_CYAN });
    const b = { rgb: r.rgb, scale: 1, lock: 'team', textLock: 'team', textCells: [], splitOk: true, ice: r.ice, iceFallback: false, line: prof.line, dE: 0, tiles: r.tiles, ring: false, fullCircle: false, engine: 'v2', kind: 'realistic' };
    const p = packTiles(toRom(b, opts.words)); b.tiles = Math.max(b.tiles, p.total); b.fits = b.tiles <= budget && p.fits; b.score = 0;
    return b;
  }
  function auto(opts) {
    if (V && opts.engine !== 'v1' && opts.logo && opts.text && opts.logo.w === 164 && opts.logo.h === 130 && opts.text.w === 164 && opts.text.h === 130) return autoV2(opts);
    const budget = (C.DATA.tileBudget && C.DATA.tileBudget.total) || 113;
    // (a team build's count as the ROM packer will pack it (its cells as toRom writes them), which can be a tile or two more)
    const packed = (b) => { const r = (b.lock === 'team' || b.lock === 'team+line') && opts.words ? toRom(b, opts.words) : null; if (r) { const p = packTiles(r); b.tiles = Math.max(b.tiles, p.total); b.packFits = p.fits; } return b; };
    const fitsOf = (b) => b.tiles <= budget && b.packFits !== false;
    const out = [];
    for (const lock of ['team', 'rink']) for (const iceFallback of [false, true]) {
      // (over the budget: the handoff's ladder, scaled down in 3% steps to 79%)
      let b = packed(build(Object.assign({}, opts, { lock, iceFallback })));
      for (const scale of [0.97, 0.94, 0.91, 0.88, 0.85, 0.82, 0.79]) { if (fitsOf(b)) break; b = packed(build(Object.assign({}, opts, { lock, iceFallback, scale }))); }
      // (Abdul 2026-12-11: prefer the jersey's colours: a rink palette build wins only when it is 5+ dE closer)
      b.score = b.dE + (iceFallback ? 1 : 0) + (lock === 'rink' ? RINK_PENALTY : 0); b.fits = fitsOf(b);
      out.push(b);
    }
    // (team builds with the line's tiles borrowed from the rink, where the team palette has no red: then the plain team
    // build, whose line is in other colours, ranks after it)
    // (the same test as the build's own line: the nearest-by-hue colour to the rink's red is not red)
    const noRed = !reddish(pick(lab(RED), paletteOf(opts.words, TEAM_SLOTS, ICE.cyan), false, opts.hue == null ? 45 : opts.hue).rgb);
    for (const iceFallback of [false, true]) {
      const t = out.find((b) => b.lock === 'team' && b.iceFallback === iceFallback);
      let r = out.find((b) => b.lock === 'rink' && b.iceFallback === iceFallback);
      // (the rink build at the team build's size, so its line tiles line up)
      if (t && r && (r.scale || 1) !== (t.scale || 1)) r = build(Object.assign({}, opts, { lock: 'rink', iceFallback, scale: t.scale }));
      const b = t && r && borrowLine(t, r, noRed);
      if (b) {
        b.lock = 'team+line'; packed(b); b.score = b.dE + (iceFallback ? 1 : 0); b.fits = fitsOf(b); out.push(b);
        if (noRed) t.score = Math.max(t.score, b.score + 0.01);
      }
    }
    // (split palettes, Abdul 2026-12-11: a logo with no ring of its own whose cells the text never shares may have its text in
    // the other palette; scored with the rink penalty in proportion to the cells in the rink's palette)
    for (const [lock, textLock] of [['team', 'rink'], ['rink', 'team']]) {
      const same = out.find((b) => b.lock === lock && !b.iceFallback);
      if (!same || same.fullCircle) continue;
      const b = packed(build(Object.assign({}, opts, { lock, textLock, iceFallback: false, scale: same.scale })));
      if (!b.splitOk) continue;
      const tc = b.textCells.length, all = Math.max(1, C.analyze(b.rgb).unique);
      b.score = b.dE + RINK_PENALTY * (lock === 'rink' ? 1 - tc / all : tc / all);
      // (a rink-palette logo is not packed for the cartridge (its tiles would need the rink's line everywhere): previews only)
      b.fits = fitsOf(b) && lock === 'team';
      out.push(b);
    }
    // (an ice-fallback build that changes nothing is the plain one)
    const uniq = out.filter((b, i) => !b.iceFallback || out.findIndex((x) => x.lock === b.lock && x.textLock === b.textLock && !x.iceFallback && x.rgb.every((v, k) => v === b.rgb[k])) < 0);
    return uniq.sort((a, b) => (b.fits - a.fits) || a.score - b.score);
  }

  /**
   * a team-palette build as the ROM loader's picture (art/ice/full/TEAM.png, NHL94Genesis docs/CENTRE_ICE_ROM.md): 128x96
   * indexes into the home jersey's 16 colours, every cell the stock rink shows unchanged left all 0 (the loader skips it and
   * the rink shows), the ice as 0 (line 2's colour 0 is clear: the ice shows through). Other colours of a changed cell (the
   * rink's own ring or line beside the crest) take the nearest jersey colour; approx counts them. null for rink builds.
   */
  function toRom(b, words) {
    if (!b || (b.lock !== 'team' && b.lock !== 'team+line')) return null;
    const base = C.DATA.base, rgb = b.rgb, pal = C.wordsToRgb(words), rpal = C.wordsToRgb(C.DATA.rinkWords), ice = ICE[b.ice === 'white' ? 'white' : 'cyan'];
    // (v2 builds may use slot 15 too: the reference's pick_slots skips only 0)
    const teamC = (b.engine === 'v2' ? RINK_SLOTS : TEAM_SLOTS).map((k) => ({ k, rgb: pal[k], lab: lab(pal[k]) }));
    // (team+line: the borrowed line cells are the rink's line 0, colours 16-31: romleague keeps them on line 0)
    const rinkC = RINK_SLOTS.map((k) => ({ k: 16 + k, rgb: rpal[k], lab: lab(rpal[k]) }));
    const rinkCells = new Set((b.rinkCells || []).concat(b.textLock === 'rink' && b.lock !== 'rink' ? b.textCells || [] : []));
    const out = new Uint8Array(W * H);
    let approx = 0, cells = 0, blank = 0;
    for (let cy = 0; cy < H / 8; cy++) for (let cx = 0; cx < W / 8; cx++) {
      let same = true;
      for (let y = 0; y < 8 && same; y++) for (let x = 0; x < 8; x++) { const i = ((cy * 8 + y) * W + cx * 8 + x) * 3; if (rgb[i] !== base[i] || rgb[i + 1] !== base[i + 1] || rgb[i + 2] !== base[i + 2]) { same = false; break; } }
      if (same) continue;
      cells++;
      // (a changed cell that is all ice (the stock ring cleared inside a bigger logo ring): all 16, the rink line's colour 0, so
      // the packer sees a changed cell and gives it a blank tile; all 0 would be skipped and the stock ring would show)
      let allIce = true;
      for (let y = 0; y < 8 && allIce; y++) for (let x = 0; x < 8; x++) { const j = ((cy * 8 + y) * W + cx * 8 + x) * 3; if (rgb[j] !== ice[0] || rgb[j + 1] !== ice[1] || rgb[j + 2] !== ice[2]) { allIce = false; break; } }
      if (allIce) { blank++; for (let y = 0; y < 8; y++) out.fill(16, (cy * 8 + y) * W + cx * 8, (cy * 8 + y) * W + cx * 8 + 8); continue; }
      const cand = rinkCells.has(cx + cy * 16) ? rinkC : teamC;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const j = (cy * 8 + y) * W + cx * 8 + x, c = [rgb[j * 3], rgb[j * 3 + 1], rgb[j * 3 + 2]];
        if (c[0] === ice[0] && c[1] === ice[1] && c[2] === ice[2]) continue;
        let hit = cand.find((p) => p.rgb[0] === c[0] && p.rgb[1] === c[1] && p.rgb[2] === c[2]);
        if (!hit) { const L = lab(c); hit = cand.reduce((m, p) => (dE(L, p.lab) < dE(L, m.lab) ? p : m)); approx++; }
        out[j] = hit.k;
      }
    }
    return { w: W, h: H, indices: out, palette: rinkCells.size || blank ? pal.concat(rpal) : pal, approx, cells, blank };
  }

  /** the tiles the ROM packer (port native/art.c art_ice_make_full) needs for a toRom picture: every cell with a colour, one
   * tile per distinct 8x8 (colour & 15, line) up to flips; a cell all 16 is the shared blank tile */
  function packTiles(r) {
    const home = new Set(), rink = new Set();
    for (let cy = 0; cy < H / 8; cy++) for (let cx = 0; cx < W / 8; cx++) {
      const v = []; let any = false, blank = true;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const c = r.indices[(cy * 8 + y) * W + cx * 8 + x]; if (c) any = true; if (c !== 16) blank = false; v.push(c); }
      if (!any) continue;
      // (the blank tile on the home line is the same tile as an all-0 home cell)
      const hi = !blank && v.some((c) => c >= 16), t = blank ? v.map(() => 0) : v.map((c) => c & 15), set = hi ? rink : home, keys = [];
      for (let f = 0; f < 4; f++) { const m = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) m.push(t[((f & 2) ? 7 - y : y) * 8 + ((f & 1) ? 7 - x : x)]); keys.push(m.join('')); }
      if (!keys.some((k) => set.has(k))) set.add(keys[0]);
    }
    // (with rink-line cells the $7C0 pool (32) is theirs alone: the home tiles get the main band + $6F0, 65 + 16)
    return { home: home.size, rink: rink.size, total: home.size + rink.size, fits: rink.size ? home.size <= 81 && rink.size <= 32 : home.size <= 113 };
  }

  /**
   * the crest is rendered once, for one jersey (Abdul 2026-12-11: no re-render per jersey); worn with another jersey, line 2
   * holds that jersey's colours, so each colour index the crest uses is pointed at the nearest colour of the jersey worn (the
   * hue check, its lightness kept). Returns map[16] (map[k] = the slot to draw index k with; 0 stays 0) and the mean dE of the
   * used colours. The ROM loader applies it to the tiles' pixels as it sends them (as it does for the PC sprites' slots).
   */
  function jerseyMap(r, fromWords, toWords) {
    const from = C.wordsToRgb(fromWords), pal = paletteOf(toWords, RINK_SLOTS, ICE.cyan).filter((p) => !p.ice);
    const used = new Set(); for (const v of r.indices) if (v && v < 16) used.add(v);
    const map = Array.from({ length: 16 }, (_, k) => k);
    let sum = 0;
    for (const k of used) { const L = lab(from[k]), p = pick(L, pal, false, 45); map[k] = p.slot; sum += dE(L, p.lab); }
    return { map, dE: used.size ? sum / used.size : 0 };
  }
  /** a toRom picture's indices through a jersey map */
  const remap = (r, map) => Object.assign({}, r, { indices: r.indices.map((v) => (v && v < 16 ? map[v] : v)) });

  /**
   * render styles (Abdul 2026-12-11: a recommended one, the others to look at and pick): options for build() / auto()
   */
  const STYLES = [
    { id: 'recommended', title: 'Recommended (the handoff reference: in-palette anti-aliasing)', opts: {} },
    { id: 'v1', title: '1.100 converter (ordered dither, solid letters)', opts: { engine: 'v1' } },
    { id: 'flat', title: '1.100, flat (no dither: nearest colour)', opts: { engine: 'v1', logoAlgo: 'nearest' } },
    { id: 'dither', title: '1.100, stronger dither', opts: { engine: 'v1', spread: 36 } },
    { id: 'bold', title: '1.100, bold letters', opts: { engine: 'v1', textSolid: 0.34 } },
    { id: 'thin', title: '1.100, thin letters', opts: { engine: 'v1', textSolid: 0.66 } }
  ];
  const styleOpts = (id) => (STYLES.find((x) => x.id === id) || STYLES[0]).opts;

  return { STYLES, styleOpts, build, auto, autoV2, realistic, toRom, packTiles, jerseyMap, remap, findRing, pick, paletteOf, lab, dE, ICE, LINE_TYPE, TEAM_SLOTS, RINK_SLOTS, GAME, lineType: (t) => LINE_TYPE[t] || 'hollow' };
}));
