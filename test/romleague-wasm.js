/* lib/romleague.wasm + lib/romleague-run.js: the native port's league maker, built as WebAssembly, run in memory.
 * Without a ROM it checks the runner and the maker's own refusal; with roms/nhl94.bin it makes every built-in league
 * and, when the native port's build/romleague is next to this checkout, compares the folder with the port's (the same
 * bytes), then builds that league into a ROM as the mod builder does and opens it again. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const R = require('../lib/romleague-run');

const ROOT = path.join(__dirname, '..');
const wasm = fs.readFileSync(path.join(ROOT, 'lib', 'romleague.wasm'));
assert.match(fs.readFileSync(path.join(ROOT, 'lib', 'romleague.wasm.txt'), 'utf8'), /^NHL94Genesis-C-Port [0-9a-f]{40} /, 'lib/romleague.wasm.txt names the port commit');

// not a game: the maker says so and writes nothing
{
  const r = R.run(wasm, { rom: new Uint8Array(4096), what: 'cartridge' });
  assert.notStrictEqual(r.code, 0);
  assert.match(r.out, /cannot load \/w\/rom\.bin/);
  assert.deepStrictEqual(Object.keys(r.files), []);
}

const rom = path.join(ROOT, 'roms', 'nhl94.bin');
if (!fs.existsSync(rom)) { console.log('romleague-wasm: ok (no roms/nhl94.bin: leagues not made)'); return; }
const bytes = fs.readFileSync(rom);
const made = {};
for (const what of ['cartridge', 'sega-cd', '1993-94-opening', '1993-94-deadline']) {
  const r = R.run(wasm, { rom: bytes, what });
  assert.strictEqual(r.code, 0, what + ': ' + r.out);
  for (const f of ['rosters.ini', 'teams.csv', 'players.csv', 'goalies.csv', 'lines.csv', 'colours.csv']) assert.ok(r.files[f], what + ' has ' + f);
  made[what] = r.files;
}
assert.strictEqual(new TextDecoder('latin1').decode(made.cartridge['teams.csv']).trim().split('\n').length, 1 + 28, 'the cartridge: 26 teams + 2 All-Star');

// the same folder as the native port's
const port = [process.env.NHL_PORT_DIR, path.join(ROOT, '..', 'NHL94Genesis-C-Port')].filter(Boolean).find((d) => fs.existsSync(path.join(d, 'build', 'romleague')));
if (!port) { console.log('romleague-wasm: ok (no native build/romleague to compare with)'); return; }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'romleague-'));
try {
  execFileSync(path.join(port, 'build', 'romleague'), ['--export', rom, 'cartridge', path.join(dir, 'out')], { cwd: port, stdio: 'pipe' });
  const native = {};
  (function walk(rel) {
    for (const e of fs.readdirSync(path.join(dir, 'out', rel), { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(r); else native[r] = fs.readFileSync(path.join(dir, 'out', r));
    }
  })('');
  assert.deepStrictEqual(Object.keys(made.cartridge).sort(), Object.keys(native).sort(), 'the same files');
  for (const [k, b] of Object.entries(native)) assert.ok(Buffer.from(made.cartridge[k]).equals(b), k + ': the same bytes');
  // a ROM built with a league (the port's romleague: league.bin at $100000, its directory at the end; the league
  // folder's own files after it, as NHL94Genesis's expansion mod lays them) opens again as that league
  const set = path.join(dir, 'set'), lg = path.join(dir, 'lg');
  for (const [k, b] of Object.entries(made.cartridge)) { fs.mkdirSync(path.dirname(path.join(set, k)), { recursive: true }); fs.writeFileSync(path.join(set, k), b); }
  fs.mkdirSync(lg);
  execFileSync(path.join(port, 'build', 'romleague'), [rom, set, lg], { cwd: port, stdio: 'pipe' });
  const texts = Object.keys(made.cartridge).filter((k) => /^(rosters\.ini|[a-z-]+\.csv)$/.test(k)).sort();
  const zip = Buffer.from(require('../lib/zip-store').zipStore(texts.map((k) => ({ name: k, data: made.cartridge[k] }))));
  const head = Buffer.alloc(22); head.write('NHL94LEAGUEFILES', 0, 'latin1'); head.writeUInt16BE(1, 16); head.writeUInt32BE(zip.length, 18);
  let built = Buffer.concat([bytes.subarray(0, 0x100000), fs.readFileSync(path.join(lg, 'league.bin')), Buffer.alloc(4096), head, zip]);
  built = Buffer.concat([built, Buffer.alloc((0x20000 - built.length % 0x20000) % 0x20000)]);
  const back = R.run(wasm, { rom: bytes, what: 'other', other: built });
  assert.strictEqual(back.code, 0, back.out);
  assert.match(back.out, /of the league's own files/);
  for (const k of texts) assert.ok(Buffer.from(back.files[k]).equals(Buffer.from(made.cartridge[k])), k + ': back word for word');
  for (const t of ['ANH', 'BOS', 'ASE']) for (const a of ['logos', 'ice', 'banners']) assert.ok(back.files['art/' + a + '/' + t + '.png'], 'art/' + a + '/' + t + '.png');
  console.log('romleague-wasm: a ROM built with the cartridge\'s league opens again as it (' + texts.length + ' files word for word)');
  console.log('romleague-wasm: ok (' + Object.keys(native).length + ' files as the native port makes them)');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
