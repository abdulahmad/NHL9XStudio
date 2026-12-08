/* lib/romleague.wasm + lib/romleague-run.js: the native port's league maker, built as WebAssembly, run in memory.
 * Without a ROM it checks the runner and the maker's own refusal; with roms/nhl94.bin it makes every built-in league
 * and, when the native port's build/romleague is next to this checkout, compares the folder with the port's (the same
 * CSV bytes, the same PNG pixels and palettes). */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const R = require('../lib/romleague-run');
const NP = require('../lib/photoderive');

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
  for (const [k, b] of Object.entries(native)) {
    const w = Buffer.from(made.cartridge[k]);
    if (!k.endsWith('.png')) { assert.ok(w.equals(b), k); continue; }
    const a = NP.readPng(b), c = NP.readPng(w);
    assert.ok(a.w === c.w && a.h === c.h && Buffer.from(a.rgba).equals(Buffer.from(c.rgba)), k + ': the same pixels');
  }
  console.log('romleague-wasm: ok (' + Object.keys(native).length + ' files as the native port makes them)');
} finally { fs.rmSync(dir, { recursive: true, force: true }); }
