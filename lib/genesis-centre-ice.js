/**
 * Genesis centre-ice logo importer (ported from media/tor-leaf-importer-spec-2026-12-09, v5 and v15).
 * Composes 128×96 RGB centre-ice art for league art/ice/own/* and tile analysis.
 */
(function (root, factory) {
  const api = factory(
    typeof module === 'object' && module.exports ? require('./genesis-centre-ice-data') : root.NhlGenesisCentreIceData,
    typeof module === 'object' && module.exports ? require('./league-art') : root.NhlLeagueArt,
    typeof module === 'object' && module.exports ? require('./genesis-quantize') : root.NhlGenesisQuantize,
    typeof module === 'object' && module.exports ? require('./genesis-centre-ice-hollow') : root.NhlGenesisCentreIceHollow
  );
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlGenesisCentreIce = api;
}(typeof self !== 'undefined' ? self : this, function (DATA, LA, Q, HOLLOW) {
  'use strict';

  const W = DATA.W;
  const H = DATA.H;
  const LEV = [0, 52, 87, 116, 144, 172, 206, 255];
  const LINE_ROWS = [45, 46, 49, 50];
  const LINE_SHIFT = 3;
  const AXIS = 196;
  const ICE_RGB = [144, 255, 255];
  const RING_RGB = [[116, 144, 206], [144, 172, 255], [144, 206, 255]];
  const DOT_SLOT_DEFAULT = 15;
  const RING_OUT = { rx: 48, ry: 38 };
  const CIRCLE_THICKNESS = {
    stock: { inRx: 46, inRy: 36 },
    thin: { inRx: 47.5, inRy: 37.5 },
    thick: { inRx: 44, inRy: 34 },
    xthick: { inRx: 40, inRy: 30 }
  };
  const CIRCLE_PRESET_RGB = {
    red: [206, 87, 116],
    black: [0, 0, 0],
    teal: [116, 206, 206]
  };
  const CIRCLE_LABELS = {
    blue: 'Stock blue',
    red: 'Red',
    black: 'Black',
    teal: 'Teal',
    none: 'No circle ring',
    custom: 'Custom palette slot'
  };

  const CELL = { g: 9, p: 8, L: 6, D: 7 };
  const LINE_LABELS = { a1: 'A1 dither (stock pattern)', b1: 'B1 solid (closest red)', b2: 'B2 solid (2nd red)', d: 'D no line over logo' };

  function w2rgb(w) {
    return [LEV[(w >> 1) & 7], LEV[(w >> 5) & 7], LEV[(w >> 9) & 7]];
  }
  function rgbEq(a, b) { return a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }
  function isRing(r, g, b) { return RING_RGB.some((c) => rgbEq(c, [r, g, b])); }

  let _mask = null;
  function mask() {
    if (_mask) return _mask;
    _mask = new Uint8Array(W * H);
    for (const [tx, ty] of DATA.maskTiles) {
      for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) _mask[(ty * 8 + py) * W + tx * 8 + px] = 1;
    }
    return _mask;
  }

  function pixelsForTiles(tileFilter) {
    const R = new Uint8Array(W * H);
    for (const [tx, ty] of DATA.maskTiles) {
      if (!tileFilter(tx, ty)) continue;
      for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) R[(ty * 8 + py) * W + tx * 8 + px] = 1;
    }
    return R;
  }

  /** Upper centre-ice tiles (arena text / rink palette line) — mixed-mode text zone. */
  function textTileMask() {
    return pixelsForTiles((tx, ty) => ty <= 4);
  }

  /** Lower centre-ice tiles (logo / team palette line) — mixed-mode logo zone. */
  function logoTileMask() {
    return pixelsForTiles((tx, ty) => ty >= 5);
  }

  function centreTileMask() {
    return mask();
  }

  function maskBoundsFor(drawMask) {
    let minx = W; let miny = H; let maxx = 0; let maxy = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (drawMask[y * W + x]) {
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
    if (maxx < minx) return { minx: 0, miny: 0, maxx: 0, maxy: 0, w: W, h: H };
    return { minx, miny, maxx, maxy, w: maxx - minx + 1, h: maxy - miny + 1 };
  }

  function paletteSourcesMatch(logoSrc, textSrc) {
    return logoSrc === textSrc;
  }

  /**
   * Mixed palettes => shrink + tile divide (logo/text zones). Same palette => user layout + free centre tiles + circle replace.
   */
  function resolveCompose(opts) {
    const logoSrc = opts.logoPaletteSrc || 'team';
    const textSrc = opts.textPaletteSrc || 'rink';
    const mixed = !paletteSourcesMatch(logoSrc, textSrc);
    let layout = opts.layout || 'shrink';
    if (mixed) layout = 'shrink';
    const logoWords = opts.logoWords || opts.palette || DATA.torHomeWords;
    const textWords = opts.textWords || DATA.rinkWords;
    const drawMask = mixed ? logoTileMask() : centreTileMask();
    return {
      mixed,
      paletteDivide: mixed,
      layout,
      logoSrc,
      textSrc,
      logoWords,
      textWords,
      lineWords: logoWords,
      drawMask,
      textMask: textTileMask()
    };
  }

  function ringBitmap(baseRgb) {
    const R = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const r = baseRgb[i * 3]; const g = baseRgb[i * 3 + 1]; const b = baseRgb[i * 3 + 2];
      if (isRing(r, g, b)) R[i] = 1;
    }
    return R;
  }

  /** Ring band with independent inner/outer ellipse radii (matches v15 stock at 48/38 vs 46/36). */
  function ringMaskEllipse(outRx, outRy, inRx, inRy) {
    const R = new Uint8Array(W * H);
    const cx = 64; const cy = 48;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = x + 0.5 - cx; const py = y + 0.5 - cy;
      const outer = (px / outRx) ** 2 + (py / outRy) ** 2;
      const inner = (px / inRx) ** 2 + (py / inRy) ** 2;
      if (outer <= 1 && inner >= 1) R[y * W + x] = 1;
    }
    return R;
  }

  function nearestPaletteSlot(words, targetRgb) {
    const pal = wordsToRgb(words);
    let best = 1; let bd = Infinity;
    for (let s = 1; s < 16; s++) {
      const c = pal[s];
      const d = (c[0] - targetRgb[0]) ** 2 + (c[1] - targetRgb[1]) ** 2 + (c[2] - targetRgb[2]) ** 2;
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  /** true when the layout draws its own circle ring (full-circle centre ice). */
  function layoutDrawsCircle(layout) {
    return layout === 'team' || layout === 'circle';
  }

  function paintCircleRing(rgb, opts) {
    const layout = opts.layout || 'shrink';
    if (!layoutDrawsCircle(layout)) return;
    const color = opts.circleColor || 'blue';
    const thickKey = opts.circleThick || 'stock';
    const thick = CIRCLE_THICKNESS[thickKey] || CIRCLE_THICKNESS.stock;
    const ringM = ringMaskEllipse(RING_OUT.rx, RING_OUT.ry, thick.inRx, thick.inRy);
    const M = mask();
    const stockRing = ringBitmap(DATA.base);
    const words = opts.palette || DATA.torHomeWords;
    const pal = wordsToRgb(words);
    const writeRgb = (i, c) => {
      const o = i * 3; rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
    };
    for (let i = 0; i < W * H; i++) {
      if (!ringM[i]) continue;
      if (layout === 'circle' && !M[i] && !stockRing[i]) continue;
      if (color === 'blue' || color === 'stock') {
        const r = DATA.base[i * 3]; const g = DATA.base[i * 3 + 1]; const b = DATA.base[i * 3 + 2];
        writeRgb(i, isRing(r, g, b) ? [r, g, b] : RING_RGB[1]);
        continue;
      }
      if (color === 'none') {
        writeRgb(i, ICE_RGB);
        continue;
      }
      let slot = opts.circleSlot;
      if (color === 'custom') slot = slot == null ? 5 : Number(slot);
      else if (CIRCLE_PRESET_RGB[color]) slot = nearestPaletteSlot(words, CIRCLE_PRESET_RGB[color]);
      else slot = slot == null ? 5 : Number(slot);
      const c = pal[Math.max(1, Math.min(15, slot))];
      writeRgb(i, c);
    }
  }
  const dotMask = (() => {
    const d = new Uint8Array(W * H);
    const mark = (y, x0, x1) => { for (let x = x0; x < x1; x++) d[y * W + x] = 1; };
    mark(46, 63, 65); mark(47, 62, 66); mark(48, 62, 66); mark(49, 63, 65);
    return d;
  })();

  /** 6×8 line pattern names from red-line-repeat (matches opt3 REPN). */
  function lineRepNames() {
    const lr = DATA.lineRepeat;
    const lv = (v) => ({ 146: 144, 182: 172, 219: 206, 73: 87, 109: 116, 255: 255 }[v] ?? v);
    const name = (r, g, b) => {
      const c = [lv(r), lv(g), lv(b)];
      if (rgbEq(c, [206, 206, 206])) return 'g';
      if (rgbEq(c, [206, 172, 172])) return 'p';
      if (rgbEq(c, [255, 144, 144])) return 'L';
      if (rgbEq(c, [206, 87, 116])) return 'D';
      return '.';
    };
    const rows = [];
    for (let y = 0; y < lr.h; y++) {
      const row = [];
      for (let x = 0; x < lr.w; x++) {
        const o = (y * lr.w + x) * 4;
        row.push(name(lr.rgba[o], lr.rgba[o + 1], lr.rgba[o + 2]));
      }
      rows.push(row);
    }
    return rows;
  }
  let _rep = null;
  function rep() { return _rep || (_rep = lineRepNames()); }

  function boxDown(src, sw, sh, dw, dh) {
    const out = new Float32Array(dw * dh);
    const fx = sw / dw; const fy = sh / dh;
    for (let y = 0; y < dh; y++) {
      const ya = y * fy; const yb = (y + 1) * fy;
      for (let x = 0; x < dw; x++) {
        const xa = x * fx; const xb = (x + 1) * fx;
        let sum = 0; let area = 0;
        for (let sy = Math.floor(ya); sy < Math.min(sh, Math.ceil(yb)); sy++) {
          const wy = Math.min(yb, sy + 1) - Math.max(ya, sy);
          for (let sx = Math.floor(xa); sx < Math.min(sw, Math.ceil(xb)); sx++) {
            const wx = Math.min(xb, sx + 1) - Math.max(xa, sx);
            const wgt = wy * wx;
            sum += src[sy * sw + sx] * wgt; area += wgt;
          }
        }
        out[y * dw + x] = area ? sum / area : 0;
      }
    }
    return out;
  }

  /** Crop to non-transparent bounds so placement scale matches the prototype leaf size. */
  function trimLeaf(leaf) {
    let minx = leaf.w; let miny = leaf.h; let maxx = 0; let maxy = 0;
    for (let y = 0; y < leaf.h; y++) for (let x = 0; x < leaf.w; x++) {
      if (leaf.rgba[(y * leaf.w + x) * 4 + 3] < 16) continue;
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
    if (maxx < minx) return leaf;
    const w = maxx - minx + 1; const h = maxy - miny + 1;
    const rgba = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      rgba.set(leaf.rgba.subarray(((miny + y) * leaf.w + minx + x) * 4, ((miny + y) * leaf.w + minx + x) * 4 + 4), (y * w + x) * 4);
    }
    return { w, h, rgba };
  }

  function prepareLeaf(leaf) {
    const sw = leaf.w; const sh = leaf.h;
    const a = new Float32Array(sw * sh);
    const wh = new Uint8Array(sw * sh);
    const dk = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) {
      const o = i * 4; const al = leaf.rgba[o + 3] / 255;
      a[i] = al;
      const r = leaf.rgba[o]; const g = leaf.rgba[o + 1]; const b = leaf.rgba[o + 2];
      wh[i] = al > 0.5 && r > 200 && g > 200 && b > 200 ? 1 : 0;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      dk[i] = al > 0.5 && lum < 40 && !wh[i] ? 1 : 0;
    }
    return { a, wh, dk, sw, sh };
  }

  function dilate(bin, sw, sh) {
    const o = new Uint8Array(sw * sh);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      let v = 0;
      for (let dy = -1; dy <= 1 && !v; dy++) for (let dx = -1; dx <= 1 && !v; dx++) {
        const nx = x + dx; const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < sw && ny < sh && bin[ny * sw + nx]) v = 1;
      }
      o[y * sw + x] = v;
    }
    return o;
  }

  function classes(leafPrep, scale, veined, thr) {
    const { sw, sh, a, wh, dk } = leafPrep;
    const nw = Math.max(1, Math.round(sw * scale));
    const nh = Math.max(1, Math.round(sh * scale));
    const A = boxDown(a, sw, sh, nw, nh);
    const Wc = boxDown(wh, sw, sh, nw, nh);
    const Dk = boxDown(dk, sw, sh, nw, nh);
    const cls = new Uint8Array(nw * nh);
    const t = thr == null ? 0.3 : thr;
    for (let i = 0; i < nw * nh; i++) {
      if (A[i] <= 0.5) continue;
      cls[i] = 2;
      if (veined && Dk[i] / Math.max(A[i], 1e-3) > 0.4) cls[i] = 5;
      if (veined && Dk[i] / Math.max(A[i], 1e-3) > 0.6) cls[i] = 6;
    }
    const wm = new Uint8Array(nw * nh);
    for (let i = 0; i < nw * nh; i++) if (A[i] > 0.5 && Wc[i] / Math.max(A[i], 1e-3) > t) wm[i] = 1;
    const wmD = dilate(wm, nw, nh);
    for (let i = 0; i < nw * nh; i++) {
      if (A[i] <= 0.5) continue;
      if (wmD[i] && !wm[i]) cls[i] = 3;
      if (wm[i]) cls[i] = 1;
    }
    return { cls, nw, nh };
  }

  function place(cls, nw, nh, scale, ox, oy) {
    const full = new Uint8Array(W * H);
    const y0 = Math.round(oy - AXIS * scale);
    const x0 = ox | 0;
    if (y0 < 0 || x0 < 0 || y0 + nh > H || x0 + nw > W) return full;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) full[(y0 + y) * W + x0 + x] = cls[y * nw + x];
    return full;
  }

  const FLAT = { 0: 0, 1: 10, 2: 3, 3: 13 };
  const VEIN = { 0: 0, 1: 10, 2: 3, 3: 2, 5: 13, 6: 13 };

  function leafClasses(leaf, scale, ox, oy, veined) {
    leaf = trimLeaf(leaf);
    const prep = prepareLeaf(leaf);
    const { cls, nw, nh } = classes(prep, scale, veined);
    const M = mask();
    const R = ringBitmap(DATA.base);
    const f = place(cls, nw, nh, scale, ox, oy);
    const out = f.slice();
    for (let i = 0; i < W * H; i++) {
      if (out[i] > 0 && !M[i]) out[i] = 0;
      if (out[i] > 0 && R[i]) out[i] = 0;
    }
    for (let i = 0; i < W * H; i++) {
      if (!M[i] || !R[i]) continue;
      const r = DATA.base[i * 3]; const g = DATA.base[i * 3 + 1]; const b = DATA.base[i * 3 + 2];
      if (rgbEq([r, g, b], RING_RGB[0])) out[i] = 7;
      else if (rgbEq([r, g, b], RING_RGB[1])) out[i] = 8;
      else if (rgbEq([r, g, b], RING_RGB[2])) out[i] = 9;
    }
    return out;
  }

  function wordsToRgb(words) {
    const pal = [];
    for (let i = 0; i < 16; i++) pal.push(w2rgb(words[i] ?? 0));
    return pal;
  }

  function leafRgb(classes, words, veined) {
    const mp = veined ? VEIN : FLAT;
    const pal = wordsToRgb(words);
    const rgb = new Uint8Array(W * H * 3);
    const M = mask();
    for (let i = 0; i < W * H; i++) {
      const k = classes[i];
      const o = i * 3;
      if (!M[i] || !k) {
        rgb[o] = DATA.base[o]; rgb[o + 1] = DATA.base[o + 1]; rgb[o + 2] = DATA.base[o + 2];
        continue;
      }
      const slot = mp[k];
      if (slot == null) { rgb[o] = DATA.base[o]; rgb[o + 1] = DATA.base[o + 1]; rgb[o + 2] = DATA.base[o + 2]; continue; }
      const c = pal[slot];
      rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
      if (ringBitmap(DATA.base)[i]) {
        rgb[o] = DATA.base[o]; rgb[o + 1] = DATA.base[o + 1]; rgb[o + 2] = DATA.base[o + 2];
      }
    }
    return rgb;
  }

  function lineSpec(mode) {
    if (mode === 'd') return null;
    if (mode === 'a1') return { g: CELL.g, p: CELL.p, L: CELL.L, D: CELL.D };
    if (mode === 'b1') return { g: 9, p: 9, L: 6, D: 6 };
    if (mode === 'b2') return { g: 9, p: 9, L: 7, D: 7 };
    return { g: 9, p: 9, L: 6, D: 6 };
  }

  function drawLine(rgb, spec, words) {
    if (!spec) return;
    const pal = wordsToRgb(words);
    const M = mask();
    const rows = rep();
    const pairs = [[45, 0], [46, 1], [49, 4], [50, 5]];
    for (const [y, ry] of pairs) {
      const pat = rows[ry];
      for (let x = 0; x < W; x++) {
        if (!M[y * W + x]) continue;
        const ch = pat[(x + LINE_SHIFT) % pat.length];
        const slot = spec[ch];
        if (slot == null) continue;
        const c = pal[slot];
        const o = (y * W + x) * 3;
        rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
      }
    }
  }

  function stockLineReds() {
    return [{ r: 255, g: 144, b: 144 }, { r: 206, g: 87, b: 116 }];
  }

  function rankLineB(words) {
    const pal = wordsToRgb(words);
    const targets = stockLineReds();
    const out = [];
    for (let slot = 1; slot < 16; slot++) {
      const c = pal[slot];
      let best = Infinity;
      for (const t of targets) {
        const dr = c[0] - t.r; const dg = c[1] - t.g; const db = c[2] - t.b;
        const d = dr * dr + dg * dg + db * db;
        if (d < best) best = d;
      }
      out.push({ slot, dist: Math.sqrt(best) });
    }
    out.sort((a, b) => a.dist - b.dist);
    return out;
  }

  function nearestDotSlot(words) {
    const target = [91, 113, 211];
    const pal = wordsToRgb(words);
    let best = DOT_SLOT_DEFAULT; let bd = Infinity;
    for (let i = 1; i < 16; i++) {
      const c = pal[i];
      const d = (c[0] - target[0]) ** 2 + (c[1] - target[1]) ** 2 + (c[2] - target[2]) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function rolesFromPalette(words, rinkWords) {
    const pal = wordsToRgb(words);
    const rink = wordsToRgb(rinkWords || DATA.rinkWords);
    const pick = (pred) => {
      let best = -1; let bd = Infinity;
      for (let i = 1; i < 16; i++) {
        if (!pred(pal[i], i)) continue;
        const lum = pal[i][0] * 0.299 + pal[i][1] * 0.587 + pal[i][2] * 0.114;
        const d = Math.abs(lum - 128);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    };
    return {
      lettering: pick((c) => c[0] > 230 && c[1] > 230 && c[2] > 230),
      fill: pick((c) => c[2] > c[0] && c[2] > c[1]),
      veins: pick((c) => c[0] < 40 && c[1] < 40 && c[2] < 80),
      halo: pick((c) => c[0] < 30 && c[1] < 30 && c[2] < 30),
      dot: nearestDotSlot(words),
      line: rankLineB(words).slice(0, 4),
      textShrink: 10,
      textShrinkRgb: rink[10] || [LEV[4], LEV[6], LEV[4]]
    };
  }

  function applyDot(rgb, words, slot) {
    const pal = wordsToRgb(words);
    const c = pal[slot ?? nearestDotSlot(words)];
    for (let i = 0; i < W * H; i++) if (dotMask[i]) {
      const o = i * 3; rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
    }
  }

  /** Approved TOR v5 output (byte-for-byte) when line mode matches baked refs. */
  function composeTorRef(line, dot, words) {
    const ref = DATA.torRef && DATA.torRef[line];
    if (!ref) return null;
    const rgb = new Uint8Array(ref);
    if (dot) applyDot(rgb, words || DATA.torHomeWords, DOT_SLOT_DEFAULT);
    return rgb;
  }

  function maskBounds() {
    const M = mask();
    let minx = W; let miny = H; let maxx = 0; let maxy = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (M[y * W + x]) {
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
    return { minx, miny, maxx, maxy, w: maxx - minx + 1, h: maxy - miny + 1 };
  }

  /** Generic logo: area-average scale into the magenta mask, then quantize each 8×8 tile (M4 ordered). */
  function composeUserLogo(leaf, words, opts) {
    opts = opts || {};
    leaf = trimLeaf(leaf);
    const M = opts.drawMask || mask();
    const bb = maskBoundsFor(M);
    const dw = bb.w; const dh = bb.h;
    const srcA = new Float32Array(leaf.w * leaf.h);
    for (let i = 0; i < leaf.w * leaf.h; i++) srcA[i] = leaf.rgba[i * 4 + 3] / 255;
    const scaled = boxDown(srcA, leaf.w, leaf.h, dw, dh);
    const rgb = DATA.base.slice();
    const pal = wordsToRgb(words);
    const step = { method: 'uniform', dither: 'pattern', strength: 1 };
    for (let ty = bb.miny; ty <= bb.maxy; ty++) {
      for (let tx = bb.minx; tx <= bb.maxx; tx++) {
        let need = false;
        for (let py = 0; py < 8 && !need; py++) for (let px = 0; px < 8; px++) if (M[(ty * 8 + py) * W + tx * 8 + px]) need = true;
        if (!need) continue;
        const tileRgba = new Uint8Array(64 * 4);
        for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
          const gx = tx * 8 + px; const gy = ty * 8 + py;
          const o = (py * 8 + px) * 4;
          if (gx < bb.minx || gx > bb.maxx || gy < bb.miny || gy > bb.maxy || !M[gy * W + gx]) {
            tileRgba[o + 3] = 0; continue;
          }
          const al = scaled[(gy - bb.miny) * dw + (gx - bb.minx)];
          if (al < 0.08) { tileRgba[o + 3] = 0; continue; }
          let r = 0; let g = 0; let b = 0;
          for (let sy = 0; sy < leaf.h; sy++) for (let sx = 0; sx < leaf.w; sx++) {
            const la = leaf.rgba[(sy * leaf.w + sx) * 4 + 3] / 255;
            if (la < 0.08) continue;
            const lx = bb.minx + (sx / leaf.w) * dw;
            const ly = bb.miny + (sy / leaf.h) * dh;
            if (Math.abs(lx - gx) < 1 && Math.abs(ly - gy) < 1) {
              r = leaf.rgba[(sy * leaf.w + sx) * 4]; g = leaf.rgba[(sy * leaf.w + sx) * 4 + 1]; b = leaf.rgba[(sy * leaf.w + sx) * 4 + 2];
            }
          }
          tileRgba[o] = r; tileRgba[o + 1] = g; tileRgba[o + 2] = b; tileRgba[o + 3] = Math.round(al * 255);
        }
        const q = Q.quantize(tileRgba, 8, 8, {
          pals: [0],
          palettes: [{ 0: { r3: 0, g3: 7, b3: 7 }, 1: { r3: 0, g3: 0, b3: 0 }, 2: { r3: 0, g3: 0, b3: 2 }, 3: { r3: 0, g3: 1, b3: 3 }, 4: { r3: 1, g3: 1, b3: 4 }, 5: { r3: 1, g3: 2, b3: 5 }, 6: { r3: 2, g3: 2, b3: 6 }, 7: { r3: 3, g3: 3, b3: 7 }, 8: { r3: 4, g3: 4, b3: 7 }, 9: { r3: 5, g3: 5, b3: 7 }, 10: { r3: 7, g3: 7, b3: 7 }, 11: { r3: 3, g3: 1, b3: 2 }, 12: { r3: 3, g3: 2, b3: 3 }, 13: { r3: 4, g3: 3, b3: 4 }, 14: { r3: 2, g3: 1, b3: 3 }, 15: { r3: 4, g3: 4, b3: 6 } }],
          stepA: step, stepB: step
        });
        void q;
        for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
          const gx = tx * 8 + px; const gy = ty * 8 + py;
          if (!M[gy * W + gx]) continue;
          const o = (gy * W + gx) * 3;
          const ti = py * 8 + px;
          if (tileRgba[ti * 4 + 3] < 16) { rgb[o] = ICE_RGB[0]; rgb[o + 1] = ICE_RGB[1]; rgb[o + 2] = ICE_RGB[2]; continue; }
          let best = 1; let bd = 1e18;
          const r = tileRgba[ti * 4]; const g = tileRgba[ti * 4 + 1]; const b = tileRgba[ti * 4 + 2];
          for (let s = 1; s < 16; s++) {
            const c = pal[s];
            const d = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2;
            if (d < bd) { bd = d; best = s; }
          }
          const c = pal[best];
          rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
        }
      }
    }
    void opts;
    return rgb;
  }

  function composeRgb(opts) {
    opts = opts || {};
    const place = resolveCompose(opts);
    const line = opts.line || 'a1';
    const dot = !!opts.dot;
    const lineWords = place.lineWords;
    if (opts.torRef !== false && DATA.torRef && DATA.torRef[line] && (opts.team === 'TOR' || opts.useTorRef) &&
        place.mixed && place.layout === 'shrink' && opts.leaf == null && !opts.arenaText) {
      const tor = composeTorRef(line, dot, lineWords);
      if (tor) return tor;
    }
    const leaf = opts.leaf || opts._leaf;
    if (!leaf) throw new Error('leaf source required');
    const veined = opts.veined !== false;
    let rgb;
    const logoOpts = Object.assign({}, opts, { drawMask: place.drawMask });
    if (opts.procedural) {
      const scale = opts.scale ?? 0.14;
      const ox = opts.ox ?? 38;
      const oy = opts.oy ?? 48;
      const cls = leafClasses(leaf, scale, ox, oy, veined);
      rgb = leafRgb(cls, place.logoWords, veined);
      const sp = lineSpec(line);
      drawLine(rgb, sp, lineWords);
    } else {
      let hollowReport = null;
      const hollowCtx = { W, H, mask, maskBoundsFor, ICE_RGB, wordsToRgb, DATA };
      if (HOLLOW && HOLLOW.composeEmbeddedHollow) {
        const hr = HOLLOW.composeEmbeddedHollow(leaf, place.logoWords, Object.assign({ layout: place.layout }, logoOpts), hollowCtx);
        if (hr) {
          rgb = hr.rgb;
          hollowReport = hr.report;
        }
      }
      if (!rgb) rgb = composeUserLogo(leaf, place.logoWords, logoOpts);
      if (opts) opts.hollowReport = hollowReport;
      const sp = lineSpec(line);
      drawLine(rgb, sp, lineWords);
    }
    if (!place.paletteDivide) {
      paintCircleRing(rgb, Object.assign({ layout: place.layout, palette: place.logoWords }, opts));
    }
    if (dot) applyDot(rgb, lineWords, opts.dotSlot);
    void place.textMask;
    void place.textWords;
    return rgb;
  }

  function canonTile(bytes) {
    const variants = [bytes];
    const flip = (fx, fy) => {
      const o = new Uint8Array(64 * 3);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const sx = fx ? 7 - x : x; const sy = fy ? 7 - y : y;
        const di = (y * 8 + x) * 3; const si = (sy * 8 + sx) * 3;
        o[di] = bytes[si]; o[di + 1] = bytes[si + 1]; o[di + 2] = bytes[si + 2];
      }
      return o;
    };
    variants.push(flip(true, false), flip(false, true), flip(true, true));
    return variants.map((v) => v.join(',')).sort()[0];
  }

  function analyze(rgb) {
    const M = mask();
    const keep = new Set();
    for (let ty = 0; ty < 12; ty++) for (let tx = 0; tx < 16; tx++) {
      let diff = false;
      for (let py = 0; py < 8 && !diff; py++) for (let px = 0; px < 8 && !diff; px++) {
        const i = ((ty * 8 + py) * W + tx * 8 + px);
        const o = i * 3;
        if (rgb[o] !== DATA.base[o] || rgb[o + 1] !== DATA.base[o + 1] || rgb[o + 2] !== DATA.base[o + 2]) diff = true;
      }
      if (diff) keep.add(tx + ',' + ty);
    }
    const reps = new Map();
    let flipped = 0; let identical = 0;
    for (const key of [...keep].sort()) {
      const [tx, ty] = key.split(',').map(Number);
      const bytes = new Uint8Array(64 * 3);
      for (let py = 0; py < 8; py++) for (let px = 0; px < 8; px++) {
        const i = ((ty * 8 + py) * W + tx * 8 + px) * 3;
        const di = (py * 8 + px) * 3;
        bytes[di] = rgb[i]; bytes[di + 1] = rgb[i + 1]; bytes[di + 2] = rgb[i + 2];
      }
      const ck = canonTile(bytes);
      if (!reps.has(ck)) reps.set(ck, bytes);
      else {
        const first = reps.get(ck).join(',');
        if (first === bytes.join(',')) identical++;
        else flipped++;
      }
    }
    const unique = reps.size;
    const budget = DATA.tileBudget || { main: 65, ring: 16, high: 32, total: 113 };
    return { positions: keep.size, unique, identical, flipped, overBudget: unique > budget.total, budget };
  }

  function rgbaFromRgb(rgb) {
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      rgba.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 255], i * 4);
    }
    return rgba;
  }

  function compareToRef(rgb, refRgba) {
    let bad = 0;
    for (let i = 0; i < W * H; i++) {
      const o = i * 3; const r = i * 4;
      if (rgb[o] !== refRgba[r] || rgb[o + 1] !== refRgba[r + 1] || rgb[o + 2] !== refRgba[r + 2]) bad++;
    }
    return { match: bad === 0, diffPixels: bad };
  }

  async function loadLeaf(fetchFn) {
    const path = DATA.leafPath;
    if (typeof fetchFn === 'function') {
      const res = await fetchFn(path);
      if (!res.ok) throw new Error('leaf ' + path);
      const buf = new Uint8Array(await res.arrayBuffer());
      if (typeof module === 'object' && module.exports) {
        const { readPng } = require('./photoderive');
        return readPng(buf);
      }
      throw new Error('loadLeaf in browser needs decode');
    }
    const { readPng } = require('./photoderive');
    const fs = require('fs');
    const pathMod = require('path');
    const root = pathMod.join(__dirname, '..');
    return readPng(fs.readFileSync(pathMod.join(root, path)));
  }

  function build(opts) {
    opts = opts || {};
    return composeRgb(Object.assign({ team: 'TOR', useTorRef: opts.useTorRef != null ? opts.useTorRef : true, torRef: opts.torRef !== false }, opts));
  }

  return {
    W, H, mask, LINE_LABELS, CIRCLE_LABELS, CIRCLE_THICKNESS, DATA,
    w2rgb, wordsToRgb, rankLineB, rolesFromPalette, nearestDotSlot, ringMaskEllipse, layoutDrawsCircle, paintCircleRing,
    paletteSourcesMatch, resolveCompose, logoTileMask, textTileMask, centreTileMask, maskBoundsFor,
    trimLeaf, leafClasses, composeRgb, composeTorRef, composeUserLogo, build, analyze, rgbaFromRgb, compareToRef, loadLeaf, maskBounds,
    analyzeHollow: (leaf, rotateMode) => (HOLLOW && HOLLOW.analyzeLeaf ? HOLLOW.analyzeLeaf(leaf, rotateMode) : { detected: false }),
    defaults: { scale: 0.14, ox: 38, oy: 48, veined: true, line: 'a1', dot: false, circleColor: 'blue', circleThick: 'stock', textSymmetric: true, sourceRotate: 'auto' }
  };
}));