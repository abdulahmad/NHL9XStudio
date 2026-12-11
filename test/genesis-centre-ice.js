/** lib/genesis-centre-ice.js: TOR v5 byte-for-byte parity and tile budget. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readPng } = require('../lib/photoderive');
const G = require('../lib/genesis-centre-ice');
const REF = path.join(__dirname, '..', 'data', 'genesis-centre-ice', 'refs');

for (const line of ['a1', 'b1', 'b2', 'd']) {
  const rgb = G.build({ team: 'TOR', line, dot: false });
  const ref = readPng(fs.readFileSync(path.join(REF, 'v5_' + line + '_veined_128x96.png')));
  const cmp = G.compareToRef(rgb, ref.rgba);
  assert.strictEqual(cmp.match, true, line + ' matches v5 (' + cmp.diffPixels + ' diff px)');
}
const dotted = G.build({ team: 'TOR', line: 'a1', dot: true });
const plain = G.build({ team: 'TOR', line: 'a1', dot: false });
let dotPx = 0;
for (let i = 0; i < G.W * G.H; i++) {
  const o = i * 3;
  if (dotted[o] !== plain[o] || dotted[o + 1] !== plain[o + 1] || dotted[o + 2] !== plain[o + 2]) dotPx++;
}
assert.strictEqual(dotPx, 12, 'stock dot changes 12 pixels');

const a = G.analyze(plain);
assert.ok(a.unique <= G.DATA.tileBudget.total, 'TOR v5 within tile budget');

const thick = G.ringMaskEllipse(48, 38, 44, 34);
const stock = G.ringMaskEllipse(48, 38, 46, 36);
let thickMore = 0;
for (let i = 0; i < thick.length; i++) if (thick[i] && !stock[i]) thickMore++;
assert.ok(thickMore > 0, 'thick ring mask is wider than stock');

const leaf = { w: 4, h: 4, rgba: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255]) };
const full = G.composeRgb({ team: 'XXX', leaf, layout: 'team', logoPaletteSrc: 'team', textPaletteSrc: 'team', circleColor: 'red', palette: G.DATA.torHomeWords, line: 'd', dot: false, torRef: false, useTorRef: false });
const mixed = G.composeRgb({ team: 'XXX', leaf, layout: 'team', logoPaletteSrc: 'team', textPaletteSrc: 'rink', circleColor: 'red', palette: G.DATA.torHomeWords, line: 'd', dot: false, torRef: false, useTorRef: false });
const shrink = G.composeRgb({ team: 'XXX', leaf, layout: 'shrink', logoPaletteSrc: 'team', textPaletteSrc: 'team', circleColor: 'red', palette: G.DATA.torHomeWords, line: 'd', dot: false, torRef: false, useTorRef: false });
let ringPx = 0;
for (let i = 0; i < G.W * G.H; i++) if (full[i * 3] !== shrink[i * 3] || full[i * 3 + 1] !== shrink[i * 3 + 1]) ringPx++;
assert.ok(ringPx > 0, 'same-palette full layout paints ring differently than shrink');

let mixedVsFull = 0;
for (let i = 0; i < G.W * G.H; i++) if (full[i * 3] !== mixed[i * 3] || full[i * 3 + 1] !== mixed[i * 3 + 1]) mixedVsFull++;
assert.ok(mixedVsFull > 0, 'mixed palettes force tile-divide shrink (no free full-circle ring)');

require('./genesis-centre-ice-hollow');