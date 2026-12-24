// lib/pc95-sprite-edits.js: Abdul's edits to NHL 95 PC's pictures (a copy of NHL94Genesis mods/pcsprites/tools/pcs-review.json
// set PC95; compared with it when that repo is beside this one), applied on a copy, once per frame through edited(bank).
const fs = require('fs'), path = require('path'), assert = require('assert');
const E = require('../lib/pc95-sprite-edits.js');
const f = { width: 20, height: 36, pixels: new Uint8Array(720).fill(1) };
const g = E.apply(f, 369);
assert.strictEqual(g.pixels[31 * 20 + 9], 255, '369 (9,31): see-through');
assert.strictEqual(f.pixels[31 * 20 + 9], 1, 'the bank\'s own frame untouched');
assert.strictEqual(E.apply(f, 368), f, 'no edits: the same frame');
assert.strictEqual(E.apply({ width: 20, height: 36, pixels: new Uint8Array(720) }, 382).pixels[4 * 20 + 9], 140, '382 (9,4): black');
let calls = 0; const bank = { numFrames: 400, renderFrame: (k) => { calls++; return k === 370 ? f : null; } };
const b = E.edited(bank);
assert.strictEqual(b.numFrames, 400); assert.strictEqual(b.renderFrame(370).pixels[31 * 20 + 9], 255); b.renderFrame(370);
assert.strictEqual(calls, 1, 'once per frame'); assert.strictEqual(E.edited(b), b, 'wrapped once');
const src = path.join(__dirname, '..', '..', 'NHL94Genesis', 'mods', 'pcsprites', 'tools', 'pcs-review.json');
if (fs.existsSync(src)) {
  const pc = JSON.parse(fs.readFileSync(src, 'utf8')).sets.PC95 || {};
  assert.deepStrictEqual(E.EDITS, Object.fromEntries(Object.entries(pc).map(([k, v]) => [k, v.edits || {}])), 'same as NHL94Genesis pcs-review.json PC95');
  console.log('pc95-sprite-edits: same as NHL94Genesis');
}
console.log('pc95-sprite-edits: ok');
