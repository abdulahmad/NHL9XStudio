/** Embedded hollow red-line source detection and compose (Chicago-style). */
const assert = require('assert');
const H = require('../lib/genesis-centre-ice-hollow');
const G = require('../lib/genesis-centre-ice');

function fillChicagoLike() {
  const w = 720; const h = 634;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    rgba[o] = 40; rgba[o + 1] = 80; rgba[o + 2] = 180; rgba[o + 3] = 255;
  }
  const markRed = (x0, x1) => {
    for (let x = x0; x <= x1; x++) for (let y = 0; y < h; y++) {
      const o = (y * w + x) * 4;
      rgba[o] = 220; rgba[o + 1] = 60; rgba[o + 2] = 80; rgba[o + 3] = 255;
    }
  };
  markRed(305, 308);
  markRed(325, 328);
  for (let x = 309; x <= 324; x++) for (let y = 200; y < 434; y++) {
    const o = (y * w + x) * 4;
    rgba[o] = 30; rgba[o + 1] = 120; rgba[o + 2] = 200; rgba[o + 3] = 255;
  }
  return { w, h, rgba };
}

const leaf = fillChicagoLike();
const det = H.detectBands(leaf.rgba, leaf.w, leaf.h);
assert.ok(det && det.orientation === 'vertical', 'Chicago-like vertical bands');
const oriented = H.orientLeaf(leaf, 'auto', det);
assert.ok(oriented.pair, 'oriented horizontal bands after auto');
assert.strictEqual(oriented.quarter, 1, 'auto applies 90 CCW for vertical bands');

const hr = H.composeEmbeddedHollow(leaf, G.DATA.torHomeWords, { layout: 'rink', sourceRotate: 'auto', drawMask: G.logoTileMask() }, {
  W: G.W, H: G.H, mask: G.mask, maskBoundsFor: G.maskBoundsFor, ICE_RGB: [144, 255, 255], wordsToRgb: G.wordsToRgb, DATA: G.DATA
});
assert.ok(hr && hr.report.detected, 'composes embedded hollow');
assert.ok(hr.report.xResidual < 0.5, 'X residual sub-pixel, got ' + hr.report.xResidual);