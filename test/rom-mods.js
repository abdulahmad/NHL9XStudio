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
assert.strictEqual(M.command(['b', 'a'], { X: '' }), 'npm run build -- --mods a,b');
assert.strictEqual(M.command(['b', 'a'], { X: 'turned' }), 'npm run mods -- a b --set X=turned');
// settings: the expansion mod's Centre ice crest, first choice the default
const ex = D.mods.find((m) => m.name === 'expansion');
assert.ok(ex.settings && ex.settings[0].env === 'LEAGUE_CREST' && ex.settings[0].choices[0].value === '' && ex.settings[0].choices.some((c) => c.value === 'turned'));
assert.deepStrictEqual(M.settingsOf(D, ['expansion'], {}).map((st) => [st.env, st.value]), [['LEAGUE_CREST', '']]);
assert.deepStrictEqual(M.settingsOf(D, ['expansion'], { LEAGUE_CREST: 'turned' }).map((st) => st.value), ['turned']);
assert.deepStrictEqual(M.settingsOf(D, ['expansion'], { LEAGUE_CREST: 'nonsense' }).map((st) => st.value), ['']);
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
assert.deepStrictEqual(Object.keys(WEB).sort(), ['ARENA', 'RINK_ROWS', 'arenaMaps', 'redraw']);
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
console.log('rom-mods: list, presets, rules and rink drawing ok');
