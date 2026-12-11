/**
 * lib/rom-mods.js romMap (the ROM map on the Build ROM page and the league's Mods (ROM) tab): mods' code from 1 MB in
 * build order, high data after it in name order, the 2 MB code limit, missed frames; and lib/roster-jerseys.js
 * cartPcPalette (the PC sprite on a cartridge: eyes and outlines black as the ROM's fixed slots draw them).
 *
 *   node test/rom-map.js
 */
const assert = require('assert');
const M = require('../lib/rom-mods.js');
const R = require('../lib/roster-jerseys.js');

const data = { mods: [
  { name: 'a', title: 'A', cost: { lowBytes: 10, codeBytes: 1000, highBytes: 0, missedPct: [8, 8, 8], missedStockPct: [6, 6, 6], lines: 2 } },
  { name: 'b', title: 'B', cost: { lowBytes: -4, codeBytes: 500, highBytes: 300000, missedPct: [5, 5, 5], missedStockPct: [6, 6, 6], lines: -1 } },
  { name: 'c', title: 'C' },
  { name: 'h', title: 'Hidden', hidden: true, cost: { codeBytes: 99 } }
] };
const r = M.romMap(data, ['a', 'b', 'c', 'h']);
assert.deepStrictEqual(r.parts.map((p) => [p.kind, p.mod, p.at, p.bytes]), [
  ['stock', '', 0, 0x100000], ['code', 'a', 0x100000, 1000], ['code', 'b', 0x100000 + 1000, 500], ['high', 'b', 0x100000 + 1500, 300000]
]);
assert.strictEqual(r.codeEnd, 0x100000 + 1500);
assert.strictEqual(r.end, 0x100000 + 1500 + 300000);
assert.strictEqual(r.low, 6);
assert.deepStrictEqual(r.unmeasured, ['c'], 'a mod with no cost is named, a hidden one left out');
assert.strictEqual(r.frames.stock, 6);
assert.strictEqual(r.frames.guess, 6 + 2 - 1, 'missed frames: the stock ROM plus each mod\'s change');
assert.deepStrictEqual(r.limits, { code: 0x200000, pcs: 0x300000, rom: 0x400000 });

// the real list: every measured mod has its bytes
const real = require('../lib/rom-mods.json');
const all = M.romMap(real, real.mods.filter((m) => !m.hidden).map((m) => m.name));
assert.ok(all.parts.length > 10 && all.end > 0x100000);

// the PC sprite on a cartridge: eyes and outlines (0x8B, 0x8C, 0x0F ...) black, the boot its own colour, skin rounded half up
const pal = Array.from({ length: 256 }, () => [100, 120, 140]);
pal[0x00] = [0, 0, 0]; pal[0x08] = [30, 30, 60]; pal[0x85] = [230, 180, 140]; pal[0x86] = [200, 150, 110]; pal[0x87] = [150, 100, 70]; pal[0x88] = [120, 80, 50];
pal[0x8B] = [90, 50, 30]; pal[0x90] = [0, 24, 202];
const cart = R.cartPcPalette(pal);
assert.deepStrictEqual(cart[0x8B], [0, 0, 0], 'the eyes are black on the cartridge');
assert.deepStrictEqual(cart[0x85], R.genRgb(R.genOf([216, 180, 144])), 'skin rounded half up to the 3-bit levels');
assert.deepStrictEqual(cart[0x90], R.genRgb(R.genOf([0, 24, 202])), 'a jersey colour: its nearest Genesis colour');
assert.deepStrictEqual(cart[0x1C], cart[0x08], 'the boot\'s dark blue is the boot slot');
// a league's saved ROM presets (rosters.ini rom_preset_<id>) and its default set-up (rom_mods / rom_size / rom_settings)
const ini = 'name = X\nrom_preset = lg:big\nrom_mods = season fight\nrom_size = 10\nrom_settings = FIGHT_STYLE=hybrid\nrom_preset_big = Big one | 10 | season fight organ | FIGHT_STYLE=92\n';
assert.deepStrictEqual(M.leaguePresets(ini), [{ id: 'big', title: 'Big one', mb: 10, mods: ['season', 'fight', 'organ'], settings: { FIGHT_STYLE: '92' } }]);
assert.deepStrictEqual(M.leagueDefault(ini), { preset: 'lg:big', mods: ['season', 'fight'], mb: 10, settings: { FIGHT_STYLE: 'hybrid' } });
assert.strictEqual(M.leaguePreset({ title: 'A|B', mb: 4, mods: ['x'], settings: { K: '' } }), 'A/B | 4 | x | ');
assert.strictEqual(M.presetId('Option B (10 MB)!'), 'option_b_10_mb');
assert.strictEqual(M.leagueDefault('name = X\n'), null);
console.log('rom-map: ok');
