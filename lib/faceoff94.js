/**
 * NHL 94 Genesis's face-off close-up (FaceOff.anim) read from the retail ROM: the pixels of frames 1-10 with their stock
 * colour numbers, as NHL94Genesis mods/pcsprites/tools/fo7.py reads them (DecompressBytecode, the frame table, piece
 * flips). The ROM is the user's own: nothing of it is in the Studio.
 *   NhlFaceOff94.frames(romData) -> { 1: [[x, y, v], ...], ... 10 }   (x, y: from the frame's origin; v: 1-15)
 * Frames 1-3 are the front (left-handed) player, 4-6 the back (right-handed), 7-10 the referee.
 * lib/faceoff-map.json (a copy of NHL94Genesis mods/pcsprites/tools/faceoff-map.json) gives the jersey pixels' NHL 95 PC
 * colour numbers for frames 1-6, at the same x, y.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NhlFaceOff94 = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const AT = 0xA78AE, LEN = 4212;          // FaceOff.anim in the retail ROM
  const w16 = (b, a) => (b[a] << 8) | b[a + 1], s16 = (b, a) => { const v = w16(b, a); return v & 0x8000 ? v - 0x10000 : v; };
  /** decompress94.asm DecompressBytecode */
  function unpack(R, src) {
    const ring = new Uint8Array(256), out = []; let i = 0;
    const put = (b) => { ring[i] = b; i = (i + 1) & 255; if (i === 0) for (const x of ring) out.push(x); };
    const run = (c, d, rev) => { let f = (i - d) & 255; for (let k = 0; k <= c; k++) { put(ring[f]); f = (f + (rev ? -1 : 1)) & 255; } };
    for (;;) {
      const op = R[src++], h = op >> 4;
      if (h < 2) { for (let k = 0; k <= (op & 31); k++) put(R[src++]); }
      else if (h === 2) { for (let k = 0; k <= (op & 15); k++) put(0); }
      else if (h === 3) { const b = R[src++]; for (let k = 0; k < (op & 15) + 3; k++) put(b); }
      else if (h < 8) run((op & 7) + 1, ((op >> 3) & 7) + 1);
      else if (h === 8) run((op & 15) + 2, R[src++]);
      else if (h === 9 || h === 15) { run((((op << 1) | (R[src] >> 7)) & 31) + 2, (R[src] & 127) + 1, h === 15); src++; }
      else if (h === 10) { run(((((op << 8) | R[src]) >> 6) & 63) + 2, (R[src] & 63) + 1); src++; }
      else if (h === 11) { run(((((op << 8) | R[src]) >> 5) & 127) + 2, (R[src] & 31) + 1); src++; }
      else if (h === 12 || h === 13) run((op & 3) + 1, ((op >> 2) & 7) + 1, true);
      else {
        const c = (op & 15) + 2, d = R[src++];
        if (d) run(c, d, true);
        else { for (let k = 0; k < i; k++) out.push(ring[k]); return Uint8Array.from(out); }
      }
    }
  }
  function frames(rom) {
    const A = rom.subarray(AT, AT + LEN), nt = w16(A, 8) & 0x7FFF;
    const TB = (w16(A, 8) & 0x8000 ? unpack(A, 10) : A.subarray(10)).subarray(0, nt * 32);
    if (TB.length !== 179 * 32) throw new Error('FaceOff.anim: not the cartridge\'s 179 tiles');
    const ft = (A[4] << 24 | A[5] << 16 | A[6] << 8 | A[7]) >>> 0, px = (t, x, y) => { const b = TB[t * 32 + y * 4 + (x >> 1)]; return x & 1 ? b & 15 : b >> 4; };
    const out = {};
    for (let f = 1; f <= 10; f++) {
      const o = w16(A, ft + 2 * f), e = w16(A, ft + 2 * f + 2), got = new Map();
      for (let k = 0; k < (e - o) / 8; k++) {
        const a = ft + o + 8 * k, x0 = s16(A, a), y0 = s16(A, a + 2), t = w16(A, a + 4), fl = w16(A, a + 6);
        const wd = ((fl >> 2) & 3) + 1, ht = (fl & 3) + 1;
        for (let cx = 0; cx < wd; cx++) for (let cy = 0; cy < ht; cy++) {
          const tn = (t & 0x7FF) + cx * ht + cy;
          for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
            const v = px(tn, x, y); if (!v) continue;
            let sx = cx * 8 + x, sy = cy * 8 + y;
            if (fl & 0x800) sx = wd * 8 - 1 - sx;
            if (fl & 0x1000) sy = ht * 8 - 1 - sy;
            got.set((x0 + sx) + ',' + (y0 + sy), [x0 + sx, y0 + sy, v]);
          }
        }
      }
      out[f] = [...got.values()];
    }
    return out;
  }
  return { frames, AT, LEN };
}));
