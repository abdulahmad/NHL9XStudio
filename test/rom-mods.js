/* lib/rom-mods.js and lib/rom-mods.json: the NHL 94 source's ROM mods as the ROM mods page shows them. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const M = require('../lib/rom-mods');
const D = require('../lib/rom-mods.json');
const sync = require('../tools/sync-rom-mods');

// the list is NHL94Genesis mods/ as it is (when that checkout is next to this one)
if (fs.existsSync(path.join(sync.SRC, 'mods', 'presets.json'))) {
  assert.strictEqual(fs.readFileSync(sync.OUT, 'utf8'), sync.build(sync.SRC), 'lib/rom-mods.json is out of date: node tools/sync-rom-mods.js');
  assert.strictEqual(fs.readFileSync(sync.ART, 'utf8'), sync.artOf(sync.SRC), 'lib/rink-art.js is out of date: node tools/sync-rom-mods.js');
  assert.ok(sync.sbSame(sync.SRC), 'lib/score-box92.js or lib/score-box92-logos/ is out of date: node tools/sync-rom-mods.js');
  assert.ok(sync.credSame(sync.SRC), 'lib/rom-credits.js is out of date: node tools/sync-rom-mods.js');
}
// the build's credits run in the browser (the Credits button): its copy of tools/credits.js, with no fs or path
if (D.credits) {
  const load = require('../public/rink-art-loader.js').NhlRinkArtLoad;
  const C = load(fs.readFileSync(path.join(__dirname, '..', 'lib', 'rom-credits.js'), 'utf8'));
  const set = { data: D.credits.data, cartridge: D.credits.cartridge, mods: D.mods };
  const rec = M.resolve(D, M.presetMods(D, 'recommended-current', 'studio:current', 32)).map((m) => m.name);
  const pages = C.compute(set, rec, { modern: true });
  const text = pages.map((p) => p.lines.join(' / '));
  assert.ok(text[0].startsWith('© '), 'EA\'s copyright page first');
  assert.ok(text.some((t) => t.includes('NOSE4Web (Tickenest)')), 'the NOSE4Web fixes credit Tickenest');
  assert.ok(text.some((t) => t.startsWith('The original NHL 94')), 'EA\'s pages follow ours');
  assert.ok(!C.compute(set, [], {}).some((p) => p.lines.join(' ').includes('Tickenest')), 'no mods, no mod credits');
}
// the score box's logo making runs in the browser as the build runs it: loaded with no fs, path or png
{
  const load = require('../public/rink-art-loader.js').NhlRinkArtLoad;   // (a module's text run with a Buffer stand-in)
  const SB = load(fs.readFileSync(path.join(__dirname, '..', 'lib', 'score-box92.js'), 'utf8'));
  const orig = path.join(sync.SRC, 'mods', 'scorebox92', 'scoreBox92.js');
  const node = fs.existsSync(orig) ? require(orig) : SB;   // (beside the NHL 94 source: the build's own, under Node)
  const rgba = new Uint8Array(32 * 32 * 4); for (let i = 0; i < 32 * 32; i++) { rgba[i * 4] = (i * 7) & 255; rgba[i * 4 + 1] = 90; rgba[i * 4 + 2] = 200; rgba[i * 4 + 3] = (i % 5) ? 255 : 0; }
  const a = SB.crestShrink(rgba, 32, 32), b = node.crestShrink(rgba, 32, 32);
  assert.deepStrictEqual([...a], [...b]);
  const pal = [0, 0xEEE, 0x222, 0xE00, 0x0E0, 0x00E, 0x8AC, 0x68A, 0x444, 0x666, 0x888, 0xAAA, 0xCCC, 0x20E, 0x46A, 0x000];
  const t = SB.snapTiles(a, pal, pal, pal, 2);
  assert.strictEqual(t.tiles.length, 128); assert.strictEqual(t.attrs.length, 4);
  assert.ok(t.attrs.every((w) => (w & 0x8000) && [0, 1, 2].includes((w >> 13) & 3)));
}

// every preset builds; needs come first; conflicts are refused
assert.ok(D.presets.length >= 2 && D.presets.some((p) => p.name === 'cartridge' && !p.mods.length));
for (const p of D.presets) M.resolve(D, p.mods);
const fake = { mods: [{ name: 'a', needs: ['c'] }, { name: 'b', conflicts: ['a'] }, { name: 'c', hidden: true }], presets: [] };
assert.deepStrictEqual(M.resolve(fake, ['a']).map((m) => m.name), ['c', 'a']);
assert.throws(() => M.resolve(fake, ['a', 'b']), /cannot be built together/);
assert.throws(() => M.resolve(fake, ['z']), /no mod z/);
assert.deepStrictEqual([...M.pulled(fake, ['a']).entries()], [['c', ['a']]]);
assert.strictEqual(M.command(['b', 'a']), 'npm run build -- --mods a,b');
assert.strictEqual(M.command([]), 'npm run build:retail');
assert.strictEqual(M.command(['expansion'], {}, 'studio:current', '', ['studio:opening27']), 'npm run mods -- expansion --league studio:current --also studio:opening27');
assert.strictEqual(M.command(['b'], {}, '', '', ['studio:x']), 'npm run build -- --mods b');   // (no league: no extra rosters)
assert.strictEqual(M.command(['b', 'a'], { X: '' }), 'npm run build -- --mods a,b');
assert.strictEqual(M.command(['b', 'a'], { X: 'turned' }), 'npm run mods -- a b --set X=turned');
// settings: the expansion mod's Centre ice crest, first choice the default
const ex = D.mods.find((m) => m.name === 'expansion');
assert.ok(ex.settings && ex.settings[0].env === 'LEAGUE_CREST' && ex.settings[0].choices[0].value === '' && ex.settings[0].choices.some((c) => c.value === 'turned'));
assert.deepStrictEqual(M.settingsOf(D, ['expansion'], {}).map((st) => [st.env, st.value]).filter(([e]) => e === 'LEAGUE_CREST'), [['LEAGUE_CREST', '']]);
assert.deepStrictEqual(M.settingsOf(D, ['expansion'], { LEAGUE_CREST: 'turned' }).filter((st) => st.env === 'LEAGUE_CREST').map((st) => st.value), ['turned']);
assert.deepStrictEqual(M.settingsOf(D, ['expansion'], { LEAGUE_CREST: 'nonsense' }).filter((st) => st.env === 'LEAGUE_CREST').map((st) => st.value), ['']);
assert.deepStrictEqual(M.settingsOf(D, ['organ'], { LEAGUE_CREST: 'turned' }), []);

// a .map.jim: 2 x 1 cells, one tile, palette line 1 and flips
const jim = Buffer.alloc(10 + 32 + 128 + 4 + 4);
jim.writeUInt32BE(42, 0); jim.writeUInt32BE(170, 4); jim.writeUInt16BE(1, 8);
jim[10] = 0x12;                                       // (tile 0's first two pixels: 1, 2)
jim.writeUInt16BE(0x000E, 42 + 2 * 17); jim.writeUInt16BE(0x0E00, 42 + 2 * 18);
jim.writeUInt16BE(2, 170); jim.writeUInt16BE(1, 172); jim.writeUInt16BE(0x2000, 174); jim.writeUInt16BE(0x2800, 176);
const j = M.parseJim(jim);
assert.deepStrictEqual([j.w, j.h, j.nt, j.tiles[0][0], j.tiles[0][1]], [2, 1, 1, 1, 2]);
const r = M.rasterize(j, j.pal);
assert.deepStrictEqual([r.width, r.height], [16, 8]);
assert.deepStrictEqual([...r.rgba.subarray(0, 8)], [255, 0, 0, 255, 0, 0, 255, 255]);   // (line 1: 1 red, 2 blue)
assert.deepStrictEqual([...r.rgba.subarray(15 * 4, 16 * 4)], [255, 0, 0, 255]);      // (flipped across: the first pixel last)
assert.deepStrictEqual(M.genesisRgb(0x0EEE), [255, 255, 255]);

// the build's rink drawing (lib/rink-art.js) in the browser's stand-in Buffer draws the same bytes as under Node
const { NhlRinkArtLoad } = require('../public/rink-art-loader.js');
const artSrc = fs.readFileSync(sync.ART, 'utf8');
const WEB = NhlRinkArtLoad(artSrc), NODE = require('../lib/rink-art.js');
assert.deepStrictEqual(Object.keys(WEB).sort(), ['ARENA', 'COACH', 'COACH_LOOKS', 'RINK_ROWS', 'arenaMaps', 'coachLook', 'redraw']);
const romFile = path.join(__dirname, '..', 'roms', 'nhl94.bin');
if (fs.existsSync(romFile)) {
  const rom = fs.readFileSync(romFile), RINKS = { IceRink94: [352346, 377864], IceRink94Reverse: [741760, 767214] };   // (as public/mods.js)
  for (const mods of [['ice-white'], ['rink-solid'], ['rink-modern', 'bench-floor'], ['ice-white', 'rink-solid', 'bench-floor']]) {
    const pics = { web: {}, node: {} };
    for (const [name, [a, b]] of Object.entries(RINKS)) {
      const n = NODE.redraw(rom.subarray(a, b), name, { mods }), w = WEB.redraw(new Uint8Array(rom.subarray(a, b)), name, { mods });
      assert.ok(Buffer.from(w.jim).equals(n.jim), name + ' ' + mods + ': the same picture'); assert.strictEqual(w.note, n.note);
      pics.web[name] = w.jim; pics.node[name] = n.jim;
    }
    const aw = WEB.arenaMaps(pics.web).files, an = NODE.arenaMaps(pics.node).files;
    for (const f in an) assert.ok(Buffer.from(aw[f]).equals(an[f]), f);
  }
  console.log('rom-mods: the look mods draw the same in the browser');
} else console.log('rom-mods: look mods vs Node skipped (no roms/nhl94.bin)');
{ // the menu tree (mods/sections.json synced in): nested groups, every shown mod in one place, a family's switch first
  const M = require('../lib/rom-mods.js');
  const D = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'lib', 'rom-mods.json'), 'utf8'));
  const vis = D.mods.filter((m) => !m.hidden);
  const G = M.grouped(vis, D);
  if (D.sections && D.sections.length) {
    // (one mod list, 2026-12-11: NOSE4Web's fixes in their own groups under Fixes > NOSE4Web, at most 9 mods a page,
    // a family's switch (parent) not a row: M.page)
    const fixes = G.find((g) => g.id === 'fixes'), n4w = fixes && fixes.sub.find((g) => g.id === 'nose4web');
    assert.ok(n4w && n4w.sub.length >= 5 && n4w.mods.some((m) => m.name === 'nose4webaggression'), 'Fixes > NOSE4Web: its groups');
    const pages = []; const walkP = (g) => { pages.push(M.page(G, g.id)); g.sub.forEach(walkP); }; G.forEach(walkP);
    for (const p of pages) assert.ok(p.mods.length <= 9 && !p.mods.some((m) => m.parent), p.node.id + ': at most 9 mods, no parent rows');
    assert.ok(vis.filter((m) => !m.parent).every((m) => m.source), 'every mod has its source');
    assert.strictEqual(M.eraPreset('recommended', 'studio:current'), 'recommended-current');
    assert.strictEqual(M.eraPreset('recommended', ''), 'recommended-classic');
    assert.strictEqual(M.sizesArg(M.DEFAULT_SIZES), '');
    assert.match(M.command(['pcsprites'], {}, '', '4,32'), /--sizes 4,32$/);
    const all = []; const walk = (g) => { all.push(...g.own); g.sub.forEach(walk); }; G.forEach(walk);
    assert.strictEqual(all.length, vis.length, 'every shown mod once');
    assert.ok(!G.some((g) => g.id === 'other'), 'every mod has a section');
  }
  console.log('rom-mods: section tree ok');
}
console.log('rom-mods: list, presets, rules and rink drawing ok');
