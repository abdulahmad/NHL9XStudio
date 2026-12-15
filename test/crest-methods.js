// lib/crest-methods.js: the cartridge's centre ice crest by a picked method, with or without the team-colour step
// (Abdul 2026-12-14 10:19 PM)
const assert = require('assert');
const CM = require('../lib/crest-methods');
const NYR = '0EE8 0222 0000 0006 0008 000A 088C 066A 0888 0CCC 020A 0600 0622 0200 048C 0A84'.split(' ').map((w) => parseInt(w, 16));
function pic(fill) {
  const w = 384, h = 256, rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fill(x, y); if (c) rgba.set([...c, 255], (y * w + x) * 4); }
  return { w, h, rgba };
}
// a faded blue (a photo's) block with a red corner
const big = pic((x, y) => (x < 40 || x >= 344 || y < 16 || y >= 240 ? null : x > 280 && y < 60 ? [190, 70, 90] : [70, 100, 170]));
const at = (r, x, y) => r.indices[y * 48 + x];
for (const m of CM.METHODS) for (const normalize of [false, true]) {
  const r = CM.render(big, NYR, { method: m, normalize });
  assert.strictEqual(r.indices.length, 48 * 32);
  assert.strictEqual(at(r, 0, 10), 0, m + ': outside the logo is the ice');
  assert.ok(at(r, 20, 16) > 0, m + ': inside the logo is drawn');
}
const plain = CM.render(big, NYR, { method: 'blend' }), norm = CM.render(big, NYR, { method: 'blend', normalize: true });
assert.strictEqual(at(norm, 40, 4), 10, 'team colours: the faded red becomes the jersey red');
assert.ok([11, 12, 13, 3, 4, 5].includes(at(norm, 20, 16)), 'team colours: the faded blue becomes a jersey blue (' + at(norm, 20, 16) + ')');
assert.ok(norm.classes && norm.classes.length >= 2, 'the logo colours and where they went are listed');
// the layout of any picture: cut to the logo, fitted with a margin
const small = { w: 100, h: 50, rgba: new Uint8ClampedArray(100 * 50 * 4) };
for (let y = 10; y < 40; y++) for (let x = 20; x < 80; x++) small.rgba.set([255, 0, 0, 255], (y * 100 + x) * 4);
const lay = CM.layout(small, 8);
assert.deepStrictEqual([lay.w, lay.h], [384, 256]);
assert.ok(plain && CM.render(lay, NYR, { method: 'M6' }).indices.some((v) => v), 'a laid-out picture draws');
console.log('crest-methods ok');
