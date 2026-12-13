/** lib/crest-engine.js: the face-off crest engine, a copy of NHL94Genesis mods/pcsprites/crest-engine.js (the ROM build's). */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const E = require('../lib/crest-engine');
// a 40 x 32 logo: a red disc with a white square in it, on clear
const W = 40, H = 32, data = new Uint8Array(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const o = (y * W + x) * 4, d = Math.hypot(x - 20, y - 16);
  if (d < 15) { data[o] = 200; data[o + 3] = 255; }
  if (Math.abs(x - 20) < 5 && Math.abs(y - 16) < 5) { data[o] = data[o + 1] = data[o + 2] = 255; }
}
const pal = [[216, 0, 0], [252, 252, 252], [0, 0, 0]], under = [0, 0, 144], S = E.samples({ width: W, height: H, data });
for (const m of ['M6', 'M3', 'M1', 'M4', 'M5', 'M7', 'now']) {
  const r = E.render(null, { samples: S, method: m, pal, under });
  const n = r.idx.filter((v) => v >= 0).length;
  assert.ok(n > 30 && n < 140, m + ': the crest covers part of the cell (' + n + ')');
  assert.ok([...r.idx].every((v) => v < pal.length), m + ': only the jersey colours without rink');
}
const full = E.render(null, { samples: S, method: 'full', pal, under });
assert.ok(full.rgba.some((v, i) => i % 4 === 3 && v === 255), 'full colour draws');
// a logo colour the jersey can't show (orange on a blue/white jersey) takes the rink's orange
const o = new Uint8Array(W * H * 4); for (let q = 0; q < W * H; q++) { o[q * 4] = 252; o[q * 4 + 1] = 144; o[q * 4 + 2] = 0; o[q * 4 + 3] = 255; }
const rk = E.render(null, { samples: E.samples({ width: W, height: H, data: o }), method: 'M6', pal: [[0, 0, 144], [252, 252, 252]], under: [0, 0, 144], rink: true });
assert.ok(rk.rinkUsed.length === 1, 'one rink colour for the orange: ' + JSON.stringify(rk.rinkUsed));
const orig = path.join(__dirname, '..', '..', 'NHL94Genesis', 'mods', 'pcsprites', 'crest-engine.js');
if (fs.existsSync(orig)) assert.strictEqual(fs.readFileSync(path.join(__dirname, '..', 'lib', 'crest-engine.js'), 'utf8'), fs.readFileSync(orig, 'utf8'), 'lib/crest-engine.js is NHL94Genesis mods/pcsprites/crest-engine.js');
console.log('crest-engine: methods, full colour, rink fallback' + (fs.existsSync(orig) ? ', same as the ROM build\'s' : '') + ' ok');
// the face-off close-up's jersey map: a copy of NHL94Genesis's (lib/faceoff94.js draws the ROM's own frames under it)
const fm = path.join(__dirname, '..', '..', 'NHL94Genesis', 'mods', 'pcsprites', 'tools', 'faceoff-map.json');
const mine = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'lib', 'faceoff-map.json'), 'utf8'));
assert.ok([1, 2, 3, 4, 5, 6].every((f) => mine.frames[f].length > 400), 'faceoff-map.json: frames 1-6');
if (fs.existsSync(fm)) assert.deepStrictEqual(mine, JSON.parse(fs.readFileSync(fm, 'utf8')), 'lib/faceoff-map.json is NHL94Genesis mods/pcsprites/tools/faceoff-map.json');
const rom = path.join(__dirname, '..', 'roms', 'nhl94.bin');
if (fs.existsSync(rom)) {
  const fr = require('../lib/faceoff94').frames(fs.readFileSync(rom)), at = new Set(fr[1].map(([x, y]) => x + ',' + y));
  assert.ok(mine.frames[1].every(([x, y]) => at.has(x + ',' + y)), 'every map pixel is a pixel of the ROM\'s frame 1');
}
console.log('crest-engine: face-off map' + (fs.existsSync(rom) ? ' on the ROM\'s frames' : '') + ' ok');
