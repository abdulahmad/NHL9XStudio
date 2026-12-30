/**
 * Abdul's pixel edits to NHL 95 PC's own player pictures (the sprite editor, 2026-12-20: the stray white pixels in the anthem
 * skaters' ice shadow, a black eye on 382). A copy of NHL94Genesis mods/pcsprites/tools/pcs-review.json, set PC95, which the
 * ROM's PC sprites mod applies to everything it makes from NHL 95 PC's pictures (common.py _pc95_edits). Abdul 2026-12-23:
 * anything for NHL 94 Deluxe uses his edited sprites, not EA's originals: Studio's PC sprite pictures (League jerseys, the
 * Jersey library, the cartridge jerseys picker) draw them through edited(bank).
 * Keys: the picture's number counted from 0 (PC:369, the anthem skater = the bank's renderFrame(370)); "x,y": a PC colour number,
 * or null = see-through (255). Only these few pixels: no picture of the game's is kept here.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NhlPc95SpriteEdits = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EDITS = {"369": {"9,31": null, "16,31": null, "11,32": null}, "370": {"9,30": null, "11,31": null}, "371": {"9,30": null, "11,31": null}, "380": {"9,31": null, "16,31": null, "11,32": null}, "381": {"9,31": null, "16,31": null, "11,32": null}, "382": {"9,4": 140}};
  /** frame f (a bank's renderFrame(n + 1)) with picture n's edits, a copy; f itself when it has none */
  function apply(f, n) {
    const e = EDITS[n]; if (!f || !e || !f.pixels) return f;
    const px = Uint8Array.from(f.pixels);
    for (const [k, v] of Object.entries(e)) { const [x, y] = k.split(',').map(Number); if (x < f.width && y < f.height) px[y * f.width + x] = v == null ? 255 : v; }
    return Object.assign({}, f, { pixels: px });
  }
  /** a sprite bank whose renderFrame gives the edited pictures (once each); the same bank twice is wrapped once */
  function edited(bank) {
    if (!bank || bank.pc95Edited) return bank;
    const done = new Map();
    return Object.assign(Object.create(bank), {
      pc95Edited: true,
      renderFrame(k) { if (!done.has(k)) done.set(k, apply(bank.renderFrame(k), k - 1)); return done.get(k); }
    });
  }
  return { EDITS, apply, edited };
}));
