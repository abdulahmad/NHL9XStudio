// lib/crest-convert.js: the cartridge's centre ice crest from a big logo picture (Abdul 2026-12-14, the Rangers' crest)
const assert = require('assert');
const CC = require('../lib/crest-convert');
const NYR = '0EE8 0222 0000 0006 0008 000A 088C 066A 0888 0CCC 020A 0600 0622 0200 048C 0A84'.split(' ').map((w) => parseInt(w, 16));
const MIN = '0EE8 0222 0000 0000 0220 0240 088C 066A 0688 0ACC 0ACC 0220 0240 0000 048C 0A84'.split(' ').map((w) => parseInt(w, 16));
const NSH = '0EE8 0222 0000 0000 0200 0420 088C 066A 0400 0400 0400 008A 00AE 0068 048C 0A84'.split(' ').map((w) => parseInt(w, 16));
// a 384 x 256 layout (8 x the crest): a blue block with a white stripe 5 big pixels wide (under one crest pixel), a red corner
function pic(fill) {
  const w = 384, h = 256, rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fill(x, y); if (c) rgba.set([...c, 255], (y * w + x) * 4); }
  return { w, h, rgba };
}
const blue = [2, 50, 162], white = [254, 254, 254], red = [202, 18, 46], green = [22, 70, 54];
const nyr = CC.convert(pic((x, y) => (x < 40 || x >= 344 || y < 16 || y >= 240 ? null : x >= 180 && x < 185 ? white : x > 280 && y < 60 ? red : blue)), NYR, { box: true });
const at = (r, x, y) => r.indices[y * 48 + x];
assert.strictEqual(at(nyr, 0, 10), 0, 'outside the logo: the ice');
const b = at(nyr, 10, 10), s = at(nyr, 22, 10);
assert.ok(b && s && b !== s, 'the thin white stripe is kept (a ridge of its colour), not melted into the blue');
assert.ok([11, 12, 13].includes(b), 'blue takes a jersey blue (' + b + ')');
assert.strictEqual(at(nyr, 40, 4), 10, 'red takes the jersey red');
assert.notStrictEqual(at(nyr, 40, 4), b);
// a coloured logo colour keeps a coloured jersey colour (the Wild's green: not its dark grey 1)
const min = CC.convert(pic((x, y) => (x > 40 && x < 340 && y > 20 && y < 230 ? green : null)), MIN, { box: true });
assert.ok([4, 5, 11, 12].includes(at(min, 24, 16)) && ![1, 2, 3].includes(at(min, 24, 16)), 'green stays green (' + at(min, 24, 16) + ')');
// white with no white-ish jersey colour: the ice shows; never the skin colours 6, 7, 14
const nsh = CC.convert(pic((x, y) => (x > 40 && x < 340 && y > 20 && y < 230 ? (x < 190 ? white : [6, 30, 66]) : null)), NSH, { box: true });
assert.strictEqual(at(nsh, 12, 16), 0, 'white on the Predators (no white in the jersey): the ice');
assert.ok(![6, 7, 14].includes(at(nsh, 36, 16)));
// any picture (not the layout): fitted with a 1 px margin
const any = CC.convert({ w: 100, h: 100, rgba: pic(() => blue).rgba.slice(0, 100 * 100 * 4) }, NYR);
assert.strictEqual(at(any, 24, 0), 0); assert.ok(at(any, 24, 16));
console.log('crest-convert: ok');
