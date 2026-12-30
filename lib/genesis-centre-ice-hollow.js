/**
 * Embedded hollow red-line sources (e.g. Chicago): detect bands, orient, register X, compose halves + sliver.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlGenesisCentreIceHollow = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GAME_TOP = 45;
  const GAME_HOLLOW_Y0 = 47;
  const GAME_HOLLOW_Y1 = 48;
  const GAME_BOT = 50;
  const OUR_LINE_ROWS = new Set([45, 46, 49, 50]);

  function isSourceLineRed(r, g, b) {
    if (r < 100) return false;
    if (g > r * 0.92 && b > r * 0.92) return false;
    return r - Math.max(g, b) > 35;
  }

  function rotateRgba(rgba, w, h, quarterCcw) {
    const q = ((quarterCcw % 4) + 4) % 4;
    if (q === 0) return { rgba: rgba, w, h };
    let nw = w; let nh = h;
    if (q === 1 || q === 3) { nw = h; nh = w; }
    const out = new Uint8ClampedArray(nw * nh * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      let nx; let ny;
      if (q === 1) { nx = y; ny = w - 1 - x; }
      else if (q === 2) { nx = w - 1 - x; ny = h - 1 - y; }
      else { nx = h - 1 - y; ny = x; }
      const di = (ny * nw + nx) * 4;
      out[di] = rgba[si]; out[di + 1] = rgba[si + 1]; out[di + 2] = rgba[si + 2]; out[di + 3] = rgba[si + 3];
    }
    return { rgba: out, w: nw, h: nh };
  }

  function profileRows(rgba, w, h) {
    const p = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      let n = 0; let s = 0;
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        if (isSourceLineRed(rgba[o], rgba[o + 1], rgba[o + 2])) { s += 1; n++; }
      }
      p[y] = n ? s / w : 0;
    }
    return p;
  }

  function profileCols(rgba, w, h) {
    const p = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let y = 0; y < h; y++) {
        const o = (y * w + x) * 4;
        if (isSourceLineRed(rgba[o], rgba[o + 1], rgba[o + 2])) s++;
      }
      p[x] = s / h;
    }
    return p;
  }

  /** Find two thin high-red bands with a wider gap (hollow centre line in source). */
  function findBandPair(profile, minThick, maxThick, minGap) {
    const n = profile.length;
    const thr = 0.08;
    const runs = [];
    let i = 0;
    while (i < n) {
      if (profile[i] < thr) { i++; continue; }
      const y0 = i;
      while (i < n && profile[i] >= thr) i++;
      const y1 = i - 1;
      const thick = y1 - y0 + 1;
      if (thick >= minThick && thick <= maxThick) runs.push({ y0, y1, strength: profile.slice(y0, y1 + 1).reduce((a, b) => a + b, 0) });
    }
  for (let a = 0; a < runs.length; a++) for (let b = a + 1; b < runs.length; b++) {
      const gap = runs[b].y0 - runs[a].y1 - 1;
      if (gap >= minGap) {
        const score = runs[a].strength + runs[b].strength + gap * 0.002;
        return { band1: runs[a], band2: runs[b], gap0: runs[a].y1 + 1, gap1: runs[b].y0 - 1, score };
      }
    }
    return null;
  }

  function detectBands(rgba, w, h) {
    const hr = findBandPair(profileRows(rgba, w, h), 2, 8, 8);
    const vc = findBandPair(profileCols(rgba, w, h), 2, 8, 8);
    if (!hr && !vc) return null;
    if (!hr) return { orientation: 'vertical', pair: vc, w, h };
    if (!vc) return { orientation: 'horizontal', pair: hr, w, h };
    return hr.pair.score >= vc.pair.score
      ? { orientation: 'horizontal', pair: hr, w, h }
      : { orientation: 'vertical', pair: vc, w, h };
  }

  function orientLeaf(leaf, rotateMode, detected) {
    let quarter = 0;
    const mode = rotateMode || 'auto';
    if (mode === 'auto') {
      if (detected && detected.orientation === 'vertical') quarter = 1;
    } else if (mode === '90ccw') quarter = 1;
    else if (mode === '90cw') quarter = 3;
    else if (mode === '180') quarter = 2;
    const r = rotateRgba(leaf.rgba, leaf.w, leaf.h, quarter);
    let pair = detected ? detected.pair : null;
    if (detected && detected.orientation === 'vertical' && quarter === 1) {
      const pr = profileRows(r.rgba, r.w, r.h);
      pair = findBandPair(pr, 2, 8, 8);
    }
    if (!pair && quarter) {
      pair = findBandPair(profileRows(r.rgba, r.w, r.h), 2, 8, 8);
    }
    return { rgba: r.rgba, w: r.w, h: r.h, pair, quarter };
  }

  function artBounds(rgba, w, h, pair) {
    let minx = w; let miny = h; let maxx = 0; let maxy = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const r = rgba[o]; const g = rgba[o + 1]; const b = rgba[o + 2]; const a = rgba[o + 3];
      if (a < 16) continue;
      if (isSourceLineRed(r, g, b)) continue;
      if (pair && y >= pair.band1.y0 && y <= pair.band2.y1) {
        if (y > pair.band1.y1 && y < pair.band2.y0) continue;
      }
      if (x < minx) minx = x; if (x > maxx) maxx = x; if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
    if (maxx < minx) return { minx: 0, miny: 0, maxx: w - 1, maxy: h - 1 };
    return { minx, miny, maxx, maxy };
  }

  function sampleBilinear(rgba, w, h, fx, fy) {
    const x = Math.max(0, Math.min(w - 1.001, fx));
    const y = Math.max(0, Math.min(h - 1.001, fy));
    const x0 = Math.floor(x); const y0 = Math.floor(y);
    const x1 = Math.min(w - 1, x0 + 1); const y1 = Math.min(h - 1, y0 + 1);
    const tx = x - x0; const ty = y - y0;
    const o00 = (y0 * w + x0) * 4; const o10 = (y0 * w + x1) * 4; const o01 = (y1 * w + x0) * 4; const o11 = (y1 * w + x1) * 4;
    const out = [0, 0, 0, 0];
    for (let c = 0; c < 4; c++) {
      out[c] = rgba[o00 + c] * (1 - tx) * (1 - ty) + rgba[o10 + c] * tx * (1 - ty) +
        rgba[o01 + c] * (1 - tx) * ty + rgba[o11 + c] * tx * ty;
    }
    return out;
  }

  function registration(gameBb, srcBb, layout, srcW) {
    const sw = srcW != null ? srcW : (srcBb.maxx - srcBb.minx + 1);
    const sh = srcBb.maxy - srcBb.miny + 1;
    const dw = gameBb.maxx - gameBb.minx + 1;
    const dh = gameBb.maxy - gameBb.miny + 1;
    let sx = dw / sw;
    let sy = dh / sh;
    if (layout !== 'team') {
      const u = Math.min(sx, sy);
      sx = u; sy = u;
    }
    const srcCx = srcW != null ? (srcW - 1) * 0.5 : (srcBb.minx + srcBb.maxx) * 0.5;
    const gameCx = (gameBb.minx + gameBb.maxx) * 0.5;
    const ox = gameCx - srcCx * sx;
    const oy = gameBb.miny - srcBb.miny * sy;
    const mappedCx = srcCx * sx + ox;
    const xResidual = Math.abs(mappedCx - gameCx);
    return { sx, sy, ox, oy, xResidual };
  }

  /**
   * @param {object} ctx helpers: W, H, mask, maskBoundsFor, ICE_RGB, wordsToRgb
   */
  function composeEmbeddedHollow(leaf, words, opts, ctx) {
    const detected = detectBands(leaf.rgba, leaf.w, leaf.h);
    if (!detected || !detected.pair) return null;
    const oriented = orientLeaf(leaf, opts.sourceRotate, detected);
    if (!oriented.pair) return null;
    const { rgba, w, h, pair } = oriented;
    const band1 = pair.band1; const band2 = pair.band2;
    const gap0 = pair.gap0; const gap1 = pair.gap1;
    const M = opts.drawMask || ctx.mask();
    const gameBb = ctx.maskBoundsFor(M);
    const srcBb = artBounds(rgba, w, h, pair);
    const layout = opts.layout === 'team' ? 'team' : 'rink';
    const { sx, sy, ox, oy, xResidual } = registration(gameBb, srcBb, layout, w);

    const lineMidSrc = (band1.y0 + band2.y1) * 0.5;
    const lineTopSrc = band1.y0;
    const lineBotSrc = band2.y1;
    const pal = ctx.wordsToRgb(words);
    const rgb = ctx.DATA.base.slice();

    function mapSrc(gx, gy, zone) {
      const srcX = (gx - ox) / sx;
      let srcY;
      if (zone === 'sliver') {
        const t = (gy - GAME_HOLLOW_Y0) / Math.max(1, GAME_HOLLOW_Y1 - GAME_HOLLOW_Y0);
        srcY = gap0 + t * Math.max(0, gap1 - gap0);
      } else if (zone === 'top') {
        const t = (gy - gameBb.miny) / Math.max(1, GAME_TOP - 1 - gameBb.miny);
        srcY = srcBb.miny + t * Math.max(1, lineTopSrc - 1 - srcBb.miny);
      } else {
        const t = (gy - (GAME_BOT + 1)) / Math.max(1, gameBb.maxy - GAME_BOT);
        srcY = lineBotSrc + 1 + t * Math.max(1, srcBb.maxy - lineBotSrc);
      }
      return { srcX, srcY };
    }

    function pickSlot(r, g, b) {
      let best = 1; let bd = 1e18;
      for (let s = 1; s < 16; s++) {
        const c = pal[s];
        const d = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2;
        if (d < bd) { bd = d; best = s; }
      }
      return pal[best];
    }

    for (let gy = gameBb.miny; gy <= gameBb.maxy; gy++) for (let gx = gameBb.minx; gx <= gameBb.maxx; gx++) {
      const i = gy * ctx.W + gx;
      if (!M[i]) continue;
      if (OUR_LINE_ROWS.has(gy)) continue;
      let zone = 'top';
      if (gy >= GAME_HOLLOW_Y0 && gy <= GAME_HOLLOW_Y1) zone = 'sliver';
      else if (gy > GAME_BOT) zone = 'bottom';
      else if (gy >= GAME_TOP) continue;

      const { srcX, srcY } = mapSrc(gx, gy, zone);
      const s = sampleBilinear(rgba, w, h, srcX, srcY);
      if (s[3] < 16 || isSourceLineRed(s[0], s[1], s[2])) {
        const o = i * 3;
        rgb[o] = ctx.ICE_RGB[0]; rgb[o + 1] = ctx.ICE_RGB[1]; rgb[o + 2] = ctx.ICE_RGB[2];
        continue;
      }
      const c = pickSlot(s[0], s[1], s[2]);
      const o = i * 3;
      rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2];
    }

    return {
      rgb,
      report: {
        detected: true,
        orientation: detected.orientation,
        quarter: oriented.quarter,
        xResidual,
        bands: { band1: band1.y0, band2: band2.y1, gap0, gap1 }
      }
    };
  }

  function analyzeLeaf(leaf, rotateMode) {
    const det = detectBands(leaf.rgba, leaf.w, leaf.h);
    if (!det || !det.pair) return { detected: false };
    const oriented = orientLeaf(leaf, rotateMode || 'auto', det);
    return {
      detected: !!oriented.pair,
      orientation: det.orientation,
      suggestedRotate: det.orientation === 'vertical' ? '90ccw' : '0',
      quarter: oriented.quarter,
      bands: oriented.pair ? { gap0: oriented.pair.gap0, gap1: oriented.pair.gap1 } : null
    };
  }

  return {
    isSourceLineRed,
    rotateRgba,
    detectBands,
    orientLeaf,
    analyzeLeaf,
    composeEmbeddedHollow,
    OUR_LINE_ROWS
  };
}));