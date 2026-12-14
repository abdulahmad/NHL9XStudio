/**
 * NHL 94 Realistic organ ROM mod in the sound test (lib/audio/nhl94-organ.js):
 *   - the streams and patch table match the mod's own build script (NHL94Genesis mods/organ/organEcho.js), run on the
 *     same cartridge streams, when an NHL94Genesis checkout sits next to this repo (or NHL94G_DIR);
 *   - romWithOrgan points every song $30-$7A at its new stream, replaces only patch 11, and keeps $78-$7A playable;
 *   - every organ tune runs on the retail 68k + Z80 drivers from the organ image;
 *   - noteCheck finds the known dropped bass note of song $30 (a 6-note chord at 9.3 s).
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const O = require('../lib/audio/nhl94-organ');
const Chain = require('../lib/audio/nhl92-sound-chain');
const H94 = require('../lib/audio/nhl94-68k-harness');

const START = 0x1a264, END = 0x4b5c0, TABLE = 0x2c648;
const slice = fs.readFileSync(path.join(__dirname, '..', 'data', 'fixtures', 'nhl94-sound-slice.bin'));
const rom = new Uint8Array(END);
rom.set(slice, START);
const be32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const hex2 = (n) => n.toString(16).toUpperCase();

const img = O.romWithOrgan(rom);

// --- the table, the patch and the copies -------------------------------------------------------------
for (let id = 0x30; id <= 0x7a; id++) {
  const at = be32(img.rom, TABLE + 4 * id);
  assert.strictEqual(at, img.songs[id].address, 'song $' + hex2(id) + ' table entry');
  assert.ok(at >= END, 'song $' + hex2(id) + ' stream is past the cartridge image');
  assert.deepStrictEqual(Array.from(img.rom.subarray(at, at + img.songs[id].bytes.length)), Array.from(img.songs[id].bytes));
}
const P11 = TABLE - 1024 + 11 * 32;
for (let i = 0; i < 1024; i++) {
  if (i >= 11 * 32 && i < 11 * 32 + 30) assert.strictEqual(img.rom[TABLE - 1024 + i], parseInt(O.HAMMOND.substr((i - 11 * 32) * 2, 2), 16), 'Hammond byte ' + (i - 11 * 32));
  else assert.strictEqual(img.rom[TABLE - 1024 + i], rom[TABLE - 1024 + i], 'patch table byte ' + i + ' unchanged');
}
assert.strictEqual(img.rom[P11 + 30], rom[P11 + 30], 'patch 11 bend scale kept');
for (let id = 0x78; id <= 0x7a; id++) {
  const src = O.streamBytes(rom, be32(rom, TABLE + 4 * id));
  const b = img.songs[id].bytes;
  assert.strictEqual(b.length, src.length, 'song $' + hex2(id) + ' copy length');
  const e = b.length - 7;
  const loops = b[e] === 0 && (b[e + 1] & 0x80) === 0;
  const body = loops ? e + 1 : b.length;
  assert.deepStrictEqual(Array.from(b.subarray(0, body)), Array.from(src.subarray(0, body)), 'song $' + hex2(id) + ' copy');
  if (loops) assert.strictEqual(be32(b, e + 1) - img.songs[id].address, be32(src, e + 1) - be32(rom, TABLE + 4 * id), 'song $' + hex2(id) + ' loop moved with the copy');
}
console.log('nhl94-organ: table, Hammond patch 11 and the $78-$7A copies OK');

// --- byte for byte against the mod's own script ---------------------------------------------------------
const gdir = process.env.NHL94G_DIR || path.join(__dirname, '..', '..', 'NHL94Genesis');
const script = path.join(gdir, 'mods', 'organ', 'organEcho.js');
if (fs.existsSync(script)) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'organ-'));
  const snd = path.join(tmp, 'Extracted', 'NHL94', 'Sound');
  fs.mkdirSync(snd, { recursive: true });
  fs.mkdirSync(path.join(tmp, 'mods', 'organ'), { recursive: true });
  fs.copyFileSync(script, path.join(tmp, 'mods', 'organ', 'organEcho.js'));
  fs.writeFileSync(path.join(snd, 'fm_instrument_patches.bin'), rom.subarray(TABLE - 1024, TABLE));
  const name = (id) => 'fmtune_id_' + hex2(id) + '_cmdstream.bin';
  for (let id = 0x30; id <= 0x77; id++) fs.writeFileSync(path.join(snd, name(id)), O.streamBytes(rom, be32(rom, TABLE + 4 * id)));
  execFileSync(process.execPath, [path.join(tmp, 'mods', 'organ', 'organEcho.js')], { stdio: 'pipe' });
  const out = path.join(snd, 'organ');
  assert.deepStrictEqual(Array.from(fs.readFileSync(path.join(out, 'fm_instrument_patches.bin'))), Array.from(img.rom.subarray(TABLE - 1024, TABLE)), 'patch table = organEcho.js');
  for (let id = 0x30; id <= 0x77; id++) assert.deepStrictEqual(Array.from(fs.readFileSync(path.join(out, name(id)))), Array.from(img.songs[id].bytes), 'song $' + hex2(id) + ' = organEcho.js');
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('nhl94-organ: all 72 tunes and the patch table byte for byte = ' + path.relative(path.join(__dirname, '..'), script) + ' OK');
} else console.log('nhl94-organ: no NHL94Genesis checkout (NHL94G_DIR): skipped the byte check against organEcho.js');

// --- the organ image plays on the retail drivers -------------------------------------------------------
const runSong = (image, id, frames) => {
  const c = Chain.create({ rom: image, driver: H94, keepLogs: true });
  c.step(null);
  c.step([{ song: id }]);
  for (let f = 0; f < frames; f++) c.step(null);
  assert.deepStrictEqual(c.unheldWrites, [], 'song $' + hex2(id) + ': 68k wrote Z80 RAM without the bus');
  return c;
};
for (let id = 0x30; id <= 0x77; id++) {
  const c = runSong(img.rom, id, 60);
  assert.ok(c.z.ym.some((w) => w.reg === 0x28 && (w.value & 0xf0)), 'song $' + hex2(id) + ' keys a note on in 1 s');
}
// $78-$7A use no patch 11: their copies play exactly as the cartridge's (the same YM2612 writes)
for (let id = 0x78; id <= 0x7a; id++) assert.strictEqual(Chain.ymLogText(runSong(img.rom, id, 400)), Chain.ymLogText(runSong(rom, id, 400)), 'song $' + hex2(id) + ' copy plays as the cartridge');
console.log('nhl94-organ: songs $30-$7A play from the organ image on the retail 68k + Z80 drivers OK');

// --- the note check ---------------------------------------------------------------------------------------
const chk = O.noteCheck({ Chain, driver: H94, stock: rom, organ: img.rom, id: 0x30, frames: 600 });
while (!chk.step(100));
const r = chk.result();
assert.strictEqual(r.frames, 600);
const sp = r.spans.find((s) => s.from >= 550 && s.from <= 565);
assert.ok(sp, 'song $30: the 6-note chord near frame 558 loses a different note with the mod');
assert.ok(sp.stock.includes(27) && !sp.organ.includes(27), 'song $30: bass note 27 holds a voice on the cartridge, not with the mod');
const quiet = O.noteCheck({ Chain, driver: H94, stock: rom, organ: rom, id: 0x30, frames: 300 });
while (!quiet.step(100));
assert.deepStrictEqual(quiet.result().spans, [], 'the same image twice: no differences');
console.log('nhl94-organ: note check finds song $30\'s dropped bass note at frame ' + sp.from + ' OK');
