/** Bundled NHL 95 PC sprites for the League editor Mods (ROM) tab (public/pcs-preview-sprites.js). */
const assert = require('assert');
const path = require('path');
const pc95 = require('../lib/pc95');

const POSES = [369, 605];
const js = path.join(__dirname, '..', 'public', 'pcs-preview-sprites.js');
const g = globalThis;
require(js);
assert.ok(g.NhlPcsPreviewSprites && g.NhlPcsPreviewSprites.bundle && g.NhlPcsPreviewSprites.bundle.length, 'bundle present');
const bank = pc95.openSpriteBundle(g.NhlPcsPreviewSprites.bundle, 'nhl95pc');
for (const n of POSES) {
  const f = bank.renderFrame(n);
  assert.ok(f && f.width > 8, 'frame ' + n + ' decodes for jersey previews');
}
console.log('pcs-preview-sprites: ok');