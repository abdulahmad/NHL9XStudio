/**
 * The player photo maker in the browser: lib/photoderive.js is the native port's tools/photos/photoderive.js, copied
 * whole (test/league.js runs the port's own test on the copy). It is a Node module; its steps are plain maths, so here it is
 * loaded with stand-ins for the Node modules it names (used only by its file and command-line parts), and its pictures are
 * written with the Studio's PNG writers: the same pixels.
 *
 *   window.NhlPhotoDerive.derive({ width, height, rgba }, crop, seed) -> { full, colour, grey, cart } PNG bytes (96 x 96, then 48 x 48)
 */
(function () {
  'use strict';
  const IMG = window.NhlIndexedImage, LA = window.NhlLeagueArt;
  fetch('lib/photoderive.js').then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((src) => {
    const module = { exports: {} };
    const require = () => ({});
    // eslint-disable-next-line no-new-func
    new Function('module', 'exports', 'require', src.replace(/^#!.*\n/, ''))(module, module.exports, require);
    const P = module.exports;
    const rgbToRgba = (rgb, n) => { const o = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { o[4 * i] = rgb[3 * i]; o[4 * i + 1] = rgb[3 * i + 1]; o[4 * i + 2] = rgb[3 * i + 2]; o[4 * i + 3] = 255; } return o; };
    window.NhlPhotoDerive = {
      FULL: P.FULL, CARD: P.CARD,
      /** seed: the player's id (P8479979 -> 8479979: seedOf(name)), the studio backdrop's clouds and tint, as the sets' photos */
      seedOf: (name) => P.seedOf(name),
      derive(pic, crop, seed) {
        const full = P.importPicture({ w: pic.width, h: pic.height, rgba: pic.rgba }, crop, seed);
        const c = P.down(full, P.FULL), col = P.colour(c), grey = P.grey(c), cart = P.cart(full, P.FULL, seed | 0);
        return {
          full: LA.encodePngRgba(P.FULL, P.FULL, rgbToRgba(full, P.FULL)),
          full48: LA.encodePngRgba(P.CARD, P.CARD, rgbToRgba(Uint8Array.from(c, (v) => Math.max(0, Math.min(255, Math.round(v)))), P.CARD)),
          colour: LA.encodePngRgba(P.CARD, P.CARD, rgbToRgba(col, P.CARD)),
          grey: IMG.encodePng8(P.CARD, P.CARD, grey, P.PAL),
          cart: LA.encodePngRgba(P.CARD, P.CARD, rgbToRgba(cart, P.CARD))
        };
      }
    };
    document.dispatchEvent(new Event('photoderive:ready'));
  }).catch(() => { /* (no lib/: the Photo… buttons stay off) */ });
}());
