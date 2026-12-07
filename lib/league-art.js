/**
 * League art made from one picture (the League editor's Centre ice tab): pictures scaled to the game's sizes and the
 * cartridge's centre ice put in the home team's 16 colours. Works on plain RGBA pixel arrays, so the browser (a canvas
 * reads the picture) and Node (the tests) share it.
 *
 *   fitRgba(src, sw, sh, dw, dh, { keepAspect })  area-average scale: a picture into a dw x dh box (centred, clear round it)
 *   genesisRgb(word)                               a Genesis colour word as the native port shows it: [r, g, b]
 *   nearestIndices(rgba, n, pal)                   each pixel's place in a 16-colour palette (0 where clear)
 *   crestFromLogo(rgba, w, h)                      the team's logo at 48 x 32, the size of the cartridge's centre ice
 *   cartridgeIce(crest, homeWords)                 that logo in the team's home colours: { indices, palette }
 *   realisticFromArena(rgba, w, h)                 an arena's centre ice (square, top down) at 116 x 94, the ice made clear
 *   encodePngRgba(w, h, rgba)                      a truecolour PNG with alpha
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./indexed-image') : root.NhlIndexedImage);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlLeagueArt = api;
}(typeof self !== 'undefined' ? self : this, function (IMG) {
  'use strict';

  const CREST_W = 48, CREST_H = 32;          // the cartridge's centre ice (art/ice/ABBR.png, art/logos/crest/ABBR.png)
  const REAL_W = 116, REAL_H = 94;           // Centre ice logo: Realistic (art/ice/rgba, art/ice/text): its faceoff ring 84 x 68
  const LEVEL = [0, 52, 87, 116, 144, 172, 206, 255];   // a Genesis colour's 8 levels as the native port shows them

  const genesisRgb = (w) => [LEVEL[(w >> 1) & 7], LEVEL[(w >> 5) & 7], LEVEL[(w >> 9) & 7]];

  /** scale src (sw x sh RGBA) into a dw x dh box by area averaging (premultiplied, so a clear edge adds no dark); keepAspect:
   * fitted whole and centred, clear round it; else stretched to the box */
  function fitRgba(src, sw, sh, dw, dh, opts = {}) {
    let w = dw, h = dh, x0 = 0, y0 = 0;
    if (opts.keepAspect) {
      const k = Math.min(dw / sw, dh / sh);
      w = Math.max(1, Math.round(sw * k)); h = Math.max(1, Math.round(sh * k));
      x0 = Math.floor((dw - w) / 2); y0 = Math.floor((dh - h) / 2);
    }
    const out = new Uint8ClampedArray(dw * dh * 4);
    const fx = sw / w, fy = sh / h;
    for (let y = 0; y < h; y++) {
      const ya = y * fy, yb = (y + 1) * fy;
      for (let x = 0; x < w; x++) {
        const xa = x * fx, xb = (x + 1) * fx;
        let r = 0, g = 0, b = 0, a = 0, area = 0;
        for (let sy = Math.floor(ya); sy < Math.min(sh, Math.ceil(yb)); sy++) {
          const wy = Math.min(yb, sy + 1) - Math.max(ya, sy);
          for (let sx = Math.floor(xa); sx < Math.min(sw, Math.ceil(xb)); sx++) {
            const wgt = wy * (Math.min(xb, sx + 1) - Math.max(xa, sx));
            if (wgt <= 0) continue;
            const o = (sy * sw + sx) * 4, al = src[o + 3] / 255;
            r += src[o] * al * wgt; g += src[o + 1] * al * wgt; b += src[o + 2] * al * wgt; a += al * wgt; area += wgt;
          }
        }
        const o = ((y + y0) * dw + x + x0) * 4;
        if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; }
        out[o + 3] = area ? Math.round(a / area * 255) : 0;
      }
    }
    return out;
  }

  /** each of n pixels' place in pal (16 [r,g,b]; 0 is the ice, never picked), by eye (the red-mean distance: a navy goes to
   * the team's blue, not a grey as dark). A grey or white pixel never takes the players' skin (6, 7, 14); a white the colours
   * have no white for is the ice (0); a pixel under half clear is 0 */
  function nearestIndices(rgba, n, pal) {
    const out = new Uint8Array(n);
    const hasWhite = pal.slice(1).some((c) => Math.min(c[0], c[1], c[2]) > 230);
    for (let i = 0; i < n; i++) {
      const o = i * 4, r = rgba[o], g = rgba[o + 1], b = rgba[o + 2];
      if (rgba[o + 3] < 128) continue;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), grey = mx - mn < 48;
      if (!hasWhite && grey && mn > 190) continue;
      let best = 1, bd = Infinity;
      for (let k = 1; k < 16 && k < pal.length; k++) {
        if (grey && (k === 6 || k === 7 || k === 14)) continue;
        const q = pal[k], rm = (r + q[0]) / 2, dr = r - q[0], dg = g - q[1], db = b - q[2];
        const d = (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
        if (d < bd) { bd = d; best = k; }
      }
      out[i] = best;
    }
    return out;
  }

  /** the team's logo fitted whole into 48 x 32 (clear round it) */
  const crestFromLogo = (rgba, w, h) => fitRgba(rgba, w, h, CREST_W, CREST_H, { keepAspect: true });

  /** the cartridge's centre ice from the 48 x 32 logo: its pixels in the home palette's colours (homeWords: colours.csv's 16) */
  function cartridgeIce(crest, homeWords) {
    const palette = homeWords.slice(0, 16).map(genesisRgb);
    while (palette.length < 16) palette.push([0, 0, 0]);
    return { indices: nearestIndices(crest, CREST_W * CREST_H, palette), palette, width: CREST_W, height: CREST_H };
  }

  /** an arena's centre ice (a square picture, top down, the red line up and down) at the game's 116 x 94, the ice made clear:
   * a light grey or white pixel (the ice) goes clear, a near one half clear, so the game's own ice shows round the paint */
  function realisticFromArena(rgba, w, h) {
    const out = fitRgba(rgba, w, h, REAL_W, REAL_H);
    for (let i = 0; i < REAL_W * REAL_H; i++) {
      const o = i * 4, mx = Math.max(out[o], out[o + 1], out[o + 2]), mn = Math.min(out[o], out[o + 1], out[o + 2]);
      if (mx - mn >= 40) continue;
      if (mn > 215) out[o + 3] = 0;
      else if (mn > 190) out[o + 3] = Math.min(out[o + 3], Math.round((215 - mn) / 25 * 255));
    }
    return out;
  }

  /** a colour-type 6 PNG (RGBA, 8 bits), stored zlib */
  function encodePngRgba(w, h, rgba) {
    const raw = new Uint8Array((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) raw.set(rgba.subarray ? rgba.subarray(y * w * 4, (y + 1) * w * 4) : rgba.slice(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
    const chunk = (type, data) => {
      const body = new Uint8Array(4 + data.length); for (let i = 0; i < 4; i++) body[i] = type.charCodeAt(i); body.set(data, 4);
      const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
      dv.setUint32(0, data.length); out.set(body, 4); dv.setUint32(8 + data.length, IMG.crc32(body)); return out;
    };
    const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer); dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = 8; ihdr[9] = 6;
    const parts = [Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', ihdr), chunk('IDAT', IMG.zlibStore(raw)), chunk('IEND', new Uint8Array(0))];
    const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
  const encodePng8 = (ice) => IMG.encodePng8(ice.width, ice.height, ice.indices, ice.palette);

  return { CREST_W, CREST_H, REAL_W, REAL_H, genesisRgb, fitRgba, nearestIndices, crestFromLogo, cartridgeIce, realisticFromArena, encodePngRgba, encodePng8 };
}));
