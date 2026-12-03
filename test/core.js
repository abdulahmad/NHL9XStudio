// Inline parser, image and data checks (formerly the body of test.js). Run by node test.js as the 'core' group.
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { parseFrames } = require('../lib/parse-frames');
const { parseAnim, renderFrame } = require('../lib/anim');
const { holdVblanks } = require('../lib/playback');
const { parseSheet, openFrames } = require('../lib/sheet');
const { paletteParts, paletteLabel, defaultPaletteFile, matchPaletteFile } = require('../lib/labels');
const { decodeJim, decodeTileMap, decompressBytecode, picturePixelHidden } = require('../lib/jim');
const { unpack93 } = require('../lib/snespak');
const { parse93, parse94, openImage } = require('../lib/snes');
const { GAMES, revAAdjust, revBAdjust, sheetGameBanks } = require('../lib/games');
const { APP_NAME } = require('../lib/studio');
const { buildManifest } = require('../lib/manifest');
const romDetect = require('../lib/rom-detect');
const openAsset = require('../lib/open-asset');
const pc95 = require('../lib/pc95');
const audio = require('../lib/audio');

const root = path.join(__dirname, '..');
const bundledFixtures = path.join(root, 'test', 'fixtures');
const toolsRoot = process.env.EA_NHL_TOOLS_ROOT
  ? path.resolve(process.env.EA_NHL_TOOLS_ROOT)
  : fs.existsSync(path.join(bundledFixtures, 'ANIM-To-BMP', 'Sprites.anim'))
    ? bundledFixtures
    : path.join(root, '..');
const framesSrc = fs.readFileSync(path.join(root, 'data', 'frames.asm'), 'utf8');
const catalog = parseFrames(framesSrc);

function spf(name) {
  const found = catalog.spfs.find((s) => s.name === name);
  assert(found, 'missing ' + name);
  return found;
}
function spa(name) {
  const found = catalog.anims.find((s) => s.name === name);
  assert(found, 'missing ' + name);
  return found;
}
function framesOf(dir) {
  return dir.steps.map((s) => s.frame);
}

assert.strictEqual(catalog.spfs.length, 29);
assert.strictEqual(spf('SPFskatewp').start, 1);
assert.strictEqual(spf('SPFskate').start, 41);
assert.strictEqual(spf('SPFskatewp').count, 40);
assert.strictEqual(spf('SPFskatewp').stride, 5);
assert.strictEqual(spf('SPFswing').count, 48);
assert.strictEqual(spf('SPFswing').stride, 6);
assert.strictEqual(spf('SPFSiren').start, 536);
assert.strictEqual(spf('SPFarrow').start, 378);
assert.strictEqual(spf('SPFpuck').start, 387);
assert.strictEqual(spf('SPFgoal').start, 398);
assert.strictEqual(spf('SPFGoalie').start, 400);
assert.strictEqual(spf('SPFGoalie').count, 112);
assert.strictEqual(spf('SPFGoalie').stride, null, 'goalie run is not one 8-facing strip');
assert.strictEqual(spf('SPFLogos').start, 512);
assert.strictEqual(spf('SPFfight').count, 17);

const ready = spa('SPAgready');
assert.strictEqual(ready.offset, 2);
assert.strictEqual(ready.loop, false);
assert.deepStrictEqual(ready.directions.map((d) => d.steps[0].frame), [400, 403, 406, 409, 412, 415, 418, 421]);
assert.ok(ready.directions.every((d) => d.steps.length === 1 && d.steps[0].last && d.steps[0].ticks === 8));

const skate = spa('SPAskatewp');
assert.deepStrictEqual(framesOf(skate.directions[0]), [2, 3, 4, 5, 1]);
assert.deepStrictEqual(skate.directions[0].steps.map((s) => s.rawTime), [10, 10, 10, 10, -15]);
assert.deepStrictEqual(framesOf(skate.directions[7]), [37, 38, 39, 40, 36]);
assert.strictEqual(skate.uniqueDirections, 8);

const puck = spa('SPApflip');
assert.strictEqual(puck.loop, true);
assert.deepStrictEqual(framesOf(puck.directions[0]), [389, 390, 391, 392, 393, 390, 394, 388]);
assert.strictEqual(puck.directions[4].steps[0].ticks, 0x1000);
assert.strictEqual(puck.directions[4].steps[0].last, true);

const fight = spa('SPAfight');
assert.deepStrictEqual(framesOf(fight.directions[0]), [354, 355, 356, 357]);
assert.deepStrictEqual(framesOf(fight.directions[2]), framesOf(fight.directions[0]));
assert.ok(fight.directions[0].sharedWith.includes(1));
assert.ok(fight.directions[0].sharedWith.includes(2));
assert.deepStrictEqual(framesOf(fight.directions[7]), [354, 355, 356, 362]);
assert.ok(fight.directions[3].sharedWith.includes(7));

const stack = spa('SPAgstackr');
assert.deepStrictEqual(framesOf(stack.directions[0]), [440, 441]);
assert.deepStrictEqual(framesOf(stack.directions[1]), [442, 443]);
assert.deepStrictEqual(framesOf(stack.directions[2]), [442, 443]);
assert.deepStrictEqual(framesOf(stack.directions[7]), [450, 451]);

const wall = spa('SPAwallright');
assert.strictEqual(wall.directions[7].unused, true);
assert.deepStrictEqual(framesOf(wall.directions[0]), [375, 376, 377]);
assert.deepStrictEqual(framesOf(wall.directions[1]), framesOf(wall.directions[2]));

const siren = spa('SPAsiren');
assert.strictEqual(siren.loop, true);
assert.strictEqual(siren.directions[0].steps.length, 14);
assert.strictEqual(siren.directions[0].steps[0].frame, 536);
assert.strictEqual(siren.directions[0].steps[13].frame, 549);
assert.strictEqual(siren.uniqueDirections, 1);
assert.ok(siren.directions[0].sharedWith.length === 7);

const face = spa('SPAfaceoff');
assert.deepStrictEqual(framesOf(face.directions[0]), [1, 258, 257]);
assert.deepStrictEqual(framesOf(face.directions[1]), framesOf(face.directions[7]));

for (const anim of catalog.anims) {
  for (const dir of anim.directions) {
    if (dir.unused) continue;
    assert.ok(dir.steps.length > 0, anim.name + ' dir ' + dir.id + ' empty');
    assert.strictEqual(dir.steps[dir.steps.length - 1].last, true, anim.name + ' dir ' + dir.id + ' missing last marker');
    for (const step of dir.steps) {
      assert.ok(step.frame >= 1 && step.frame <= 549, anim.name + ' frame ' + step.frame);
    }
  }
}

assert.strictEqual(catalog.anims.length, 49);

function readBmpIndices(file) {
  const buf = fs.readFileSync(file);
  const pixelOffset = buf.readUInt32LE(10);
  const width = buf.readInt32LE(18);
  const height = Math.abs(buf.readInt32LE(22));
  const rowStride = Math.ceil(width / 4) * 4;
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) pixels[y * width + x] = buf[pixelOffset + y * rowStride + x];
  }
  return { width, height, pixels };
}

function compareBank(fileName) {
  const anim = parseAnim(fs.readFileSync(path.join(toolsRoot, 'ANIM-To-BMP', fileName)));
  const extracted = path.join(toolsRoot, 'ANIM-To-BMP', 'Extracted', fileName);
  // The reference BMPs are not committed: make them with the original tool the first time (they are git-ignored).
  if (!fs.existsSync(extracted)) {
    require('child_process').execFileSync(process.execPath, ['animToBmp.js', fileName], { cwd: path.join(toolsRoot, 'ANIM-To-BMP'), stdio: 'ignore' });
  }
  const bmps = fs.readdirSync(extracted).filter((f) => f.endsWith('.bmp'));
  assert.strictEqual(bmps.length, anim.numFrames, fileName + ' frame count');
  for (let n = 1; n <= anim.numFrames; n++) {
    const rendered = renderFrame(anim, n);
    const bmp = readBmpIndices(path.join(extracted, n + '.bmp'));
    assert.strictEqual(rendered.width, bmp.width, fileName + ' frame ' + n + ' width');
    assert.strictEqual(rendered.height, bmp.height, fileName + ' frame ' + n + ' height');
    assert.strictEqual(Buffer.compare(Buffer.from(rendered.pixels), Buffer.from(bmp.pixels)), 0,
      fileName + ' frame ' + n + ' pixels');
    const opaque = rendered.pixels.some((p) => p !== 0);
    assert.ok(opaque, fileName + ' frame ' + n + ' is blank');
  }
  return anim;
}

const spritesAnim = compareBank('Sprites.anim');
const puckAnim = compareBank('Puck.anim');
const zamAnim = compareBank('Zam.anim');
const crowdAnim = compareBank('Crowd.anim');
assert.strictEqual(spritesAnim.numFrames, 549);
assert.strictEqual(spf('SPFSiren').end, null);
assert.ok(spritesAnim.frames[0].sprites.length > 0);
assert.ok(Number.isFinite(spritesAnim.frames[0].hotspotX));
assert.strictEqual(spritesAnim.frames[0].canvasWidth, 16);
assert.strictEqual(spritesAnim.frames[0].canvasHeight, 32);
const frame1 = renderFrame(spritesAnim, 1);
assert.strictEqual(frame1.hotspotX, -4);
assert.strictEqual(frame1.hotspotY, -20);
assert.strictEqual(frame1.canvasWidth, frame1.width);
assert.strictEqual(frame1.canvasHeight, frame1.height);
assert.strictEqual(frame1.hotspotPxX, frame1.hotspotX - frame1.minX);
assert.strictEqual(frame1.hotspotPxY, frame1.hotspotY - frame1.minY);
for (const bank of [spritesAnim, puckAnim, zamAnim, crowdAnim]) {
  for (const meta of bank.frames) {
    assert.ok(meta.canvasWidth > 0 && meta.canvasHeight > 0, 'frame ' + meta.frame + ' canvas');
    const rendered = renderFrame(bank, meta.frame);
    assert.strictEqual(rendered.canvasWidth, rendered.width, 'frame ' + meta.frame + ' canvas width');
    assert.strictEqual(rendered.canvasHeight, rendered.height, 'frame ' + meta.frame + ' canvas height');
  }
}

assert.strictEqual(holdVblanks(10, true), 11);
assert.strictEqual(holdVblanks(15, true), 16);
assert.strictEqual(holdVblanks(2, true), 4);
assert.strictEqual(holdVblanks(4, true), 5);
assert.strictEqual(holdVblanks(0x1000, true), null);
assert.strictEqual(holdVblanks(10, false), 11);

{
  const frames96 = parseFrames(fs.readFileSync(path.join(root, 'data', 'frames96.asm'), 'utf8'));
  assert.ok(frames96.anims.length > 50, 'frames96 spa');
  assert.strictEqual(frames96.spfs.length, 0, 'frames96 has SPA only');
  for (const name of ['SPAgglover', 'SPAhook', 'SPAfight']) {
    assert.ok(frames96.anims.find((anim) => anim.name === name), 'frames96 ' + name);
  }
  const names96 = frames96.anims.map((anim) => anim.name);
  assert.deepStrictEqual(names96.slice().sort(), [...new Set(names96)].sort(), 'frames96 unique spa names');
}

for (const file of ['frames93.asm', 'frames94.asm', 'frames95.asm']) {
  const later = parseFrames(fs.readFileSync(path.join(root, 'data', file), 'utf8'));
  assert.ok(later.spfs.length > 29, file + ' spf');
  assert.ok(later.anims.length > 48, file + ' spa');
  const skating = later.anims.find((anim) => anim.name.toLowerCase() === 'spaskatewp');
  assert.ok(skating, file + ' skate');
  assert.strictEqual(skating.group, 'Skating');
  assert.ok(skating.directions[0].steps.length >= 4);
  assert.ok(skating.directions[0].steps.every((step, index, all) => index < all.length - 1 ? step.rawTime > 0 : step.rawTime < 0));
  const names = later.anims.map((anim) => anim.name);
  assert.deepStrictEqual(names.slice().sort(), [...new Set(names)].sort(), file + ' unique spa names');
  assert.ok(later.spfs.every((spf) => ['Players', 'Goalies', 'Ice', 'Other'].includes(spf.group)), file + ' spf group');
  assert.ok(later.spfs.every((spf) => spf.end == null || spf.end >= spf.start), file + ' spf order');
}
{
  const nhl94 = parseFrames(fs.readFileSync(path.join(root, 'data', 'frames94.asm'), 'utf8'));
  const glass = nhl94.spfs.find((spf) => spf.name === 'SPFbglass');
  const high = nhl94.spfs.find((spf) => spf.name === 'SPFghighr');
  const top = nhl94.spfs.find((spf) => spf.name === 'SPFslamtop');
  const bot = nhl94.spfs.find((spf) => spf.name === 'SPFslambot');
  assert.deepStrictEqual([glass.start, glass.end], [653, 657]);
  assert.deepStrictEqual([high.start, high.end], [658, 707]);
  assert.deepStrictEqual([top.start, top.end], [708, 711]);
  assert.deepStrictEqual([bot.start, bot.end], [712, 713]);
  assert.ok(bot.usedBy.some((name) => name.toLowerCase() === 'spagslambot'));
}

function be(buf, offset, value) {
  buf.writeUInt16BE(value & 0xffff, offset);
}

const rom = Buffer.alloc(0x200);
const palette = 0x00;
const base = 0x80;
for (let i = 0; i < 16; i++) be(rom, palette + i * 2, 0x000e);
rom.writeUInt32BE(0x80, base + 4); // frame table at base+0x80
const table = base + 0x80;
be(rom, table + 0, 0);
be(rom, table + 2, 16); // bounds, and frame 1's data starts past the index
be(rom, table + 4, 24); // one 8-byte sprite
const data = table + 16;
be(rom, data + 0, 0);
be(rom, data + 2, -8 & 0xffff);
be(rom, data + 4, 0);
rom[data + 6] = 0x20; // palette 1
rom[data + 7] = 0;
rom[base + 0x0a] = 0x10;
const hotlist = 0x160;
rom[hotlist + 2] = 4;
rom[hotlist + 3] = 0xfe;
const sheet = parseSheet(rom, {
  record: '94',
  boundsAt: 2,
  sprites: base,
  hotlist,
  palette
});
assert.strictEqual(sheet.numFrames, 1);
assert.strictEqual(sheet.frames[0].sprites[0].paletteIndex, 1);
assert.strictEqual(sheet.frames[0].hotspotX, 4);
assert.strictEqual(sheet.frames[0].hotspotY, -2);
const drawn = renderFrame(sheet, 1);
assert.strictEqual(drawn.sprites[0].ypos, -8);
assert.strictEqual(drawn.pixels[0], 17, 'palette 1 plus color 1');
assert.strictEqual(drawn.pixels[1], 0);

assert.strictEqual(paletteLabel('sabresh.pal'), 'Buffalo · home');
assert.strictEqual(paletteLabel('BUFh.snespal'), 'Buffalo · home');
assert.strictEqual(paletteLabel('rangersv.pal'), 'New York · away');
assert.strictEqual(paletteLabel('NYv.snespal'), 'New York · away');
assert.strictEqual(paletteLabel('islandersh.pal'), 'Long Island · home');
assert.strictEqual(paletteParts('rangersv.pal', 'nhl94').label, 'New York R · away');
assert.strictEqual(paletteParts('islandersh.pal', 'nhl94').label, 'New York I · home');
assert.strictEqual(paletteParts('NYIh.snespal', 'nhl94snes').label, 'New York I · home');
assert.strictEqual(paletteParts('NYRv.snespal', 'nhl94snes').label, 'New York R · away');
assert.strictEqual(paletteParts('FLAh.snespal', 'nhl94snes').label, 'Florida · home');
assert.strictEqual(paletteParts('ANHv.snespal', 'nhl94snes').label, 'Anaheim · away');
assert.strictEqual(paletteParts('NYRh.snespal', 'nhl95snes').label, 'New York R · home');
assert.strictEqual(paletteParts('islandersh.pal', 'nhl95').label, 'Long Island · home');
assert.strictEqual(paletteLabel('ASEh.snespal'), 'All-Star East · home');
assert.strictEqual(defaultPaletteFile(['bruinsv.pal', 'sabresv.pal', 'sabresh.pal']), 'sabresh.pal');
assert.strictEqual(defaultPaletteFile(['BUFv.snespal', 'BUFh.snespal']), 'BUFh.snespal');
assert.strictEqual(matchPaletteFile(['BUFh.snespal', 'BUFv.snespal'], 'sabresh.pal'), 'BUFh.snespal');
assert.strictEqual(matchPaletteFile(['oilersh.pal'], 'missing.pal'), '');

const snes93cat = parseFrames(fs.readFileSync(path.join(root, 'data', 'frames93snes.asm'), 'utf8'));
assert.strictEqual(snes93cat.anims.length, 59);
assert.strictEqual(snes93cat.spfs.length, 40);
const skate93 = snes93cat.anims.find((anim) => anim.name === 'SPAskatewp');
assert.deepStrictEqual(skate93.directions[0].steps.map((step) => step.frame), [2, 3, 4, 5, 1]);
assert.deepStrictEqual(skate93.directions[0].steps.map((step) => step.rawTime), [10, 10, 10, 10, -15]);
assert.strictEqual(snes93cat.spfs.find((item) => item.name === 'SPFsmallfont').group, 'Other');
assert.strictEqual(snes93cat.spfs.find((item) => item.name === 'SPFcrowd').group, 'Other');
assert.strictEqual(snes93cat.spfs.find((item) => item.name === 'SPFzamboni').group, 'Other');
assert.strictEqual(snes93cat.spfs.find((item) => item.name === 'SPFfaceoff').start, 532);
assert.strictEqual(snes93cat.spfs.find((item) => item.name === 'SPFcrowd').start, 659);
assert.strictEqual(snes93cat.spfs.find((item) => item.name === 'SPFzamboni').start, 557);

const snes94cat = parseFrames(fs.readFileSync(path.join(root, 'data', 'frames94snes.asm'), 'utf8'));
assert.strictEqual(snes94cat.anims.length, 71);
assert.strictEqual(snes94cat.spfs.length, 56);
const skate94 = snes94cat.anims.find((anim) => anim.name === 'SPAskatewp');
assert.deepStrictEqual(skate94.directions[0].steps.map((step) => step.frame), [2, 3, 4, 5, 1]);
assert.deepStrictEqual(skate94.directions[0].steps.map((step) => step.rawTime), [10, 10, 10, 10, -15]);
// SPF names and starts are the NHL94SNES disassembly's (src/data/frames94s.asm)
assert.ok(!snes94cat.spfs.some((item) => item.name === 'SPFlater'));
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFcupover').start, 225);
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFhipl').start, 233);
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFhatshadow').start, 976);
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFgoaliepoke').start, 678);
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFgokneehold').start, 694);
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFgofallback').start, 718);
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFgofallglove').start, 742);
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFgofallstick').start, 766);
assert.ok(!snes94cat.spfs.some((item) => /SPFgpoke|SPFgcover|SPFgbutterfly|SPFgsprawl/.test(item.name)));
for (const n of ['SPAgoaliepoke', 'SPAgoalieknee', 'SPAgokneehold', 'SPAgofallback', 'SPAgofallglove', 'SPAgofallstick']) {
  assert.ok(snes94cat.anims.some((anim) => anim.name === n), n);
}
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFcelebrate').start, 185);
assert.strictEqual(snes94cat.spfs.find((item) => item.name === 'SPFpump').start, 201);
assert.ok(snes94cat.anims.some((anim) => anim.name === 'SPAcelebrate'));
assert.ok(snes94cat.anims.some((anim) => anim.name === 'SPApump'));
const cel94 = snes94cat.anims.find((anim) => anim.name === 'SPAcelebrate');
assert.ok(cel94.searchTerms && /celebrate/.test(cel94.searchTerms));
assert.strictEqual(snes94cat.anims.filter((anim) => anim.name === 'SPAskatewp').length, 1);

const literal = unpack93(Buffer.from([0x02, 1, 2, 3, 0xe0, 0]), 0);
assert.deepStrictEqual([...literal], [1, 2, 3]);

const jimTiles = 1;
const jimPal = 10 + jimTiles * 32;
const jimMap = jimPal + 128;
const jim = Buffer.alloc(jimMap + 4 + 2);
jim.writeUInt32BE(jimPal, 0);
jim.writeUInt32BE(jimMap, 4);
jim.writeUInt16BE(jimTiles, 8);
jim.writeUInt16BE(1, jimMap);
jim.writeUInt16BE(1, jimMap + 2);
jim.writeUInt16BE(0, jimMap + 4);
jim[10] = 0x10;
const picture = decodeJim(jim);
const pictureFrame = picture.renderFrame(1);
assert.strictEqual(picture.numFrames, 1);
assert.strictEqual(pictureFrame.picture, true);
assert.strictEqual(pictureFrame.opaque, true);
assert.strictEqual(picture.opaque, true);
assert.strictEqual(pictureFrame.rowTransparent, true);
assert.strictEqual(picturePixelHidden(0), false);
assert.strictEqual(picturePixelHidden(16), true);
assert.strictEqual(picturePixelHidden(32), true);
assert.strictEqual(picturePixelHidden(48), true);
assert.strictEqual(picturePixelHidden(17), false);
assert.strictEqual(picturePixelHidden(255, 255), true);
const palJim = Buffer.alloc(jimMap + 4 + 2);
palJim.writeUInt32BE(jimPal, 0);
palJim.writeUInt32BE(jimMap, 4);
palJim.writeUInt16BE(jimTiles, 8);
palJim.writeUInt16BE(1, jimMap);
palJim.writeUInt16BE(1, jimMap + 2);
palJim.writeUInt16BE(0x2000, jimMap + 4);
const palDecoded = decodeJim(palJim);
const palFrame = palDecoded.renderFrame(1);
assert.strictEqual(palDecoded.opaque, true);
assert.strictEqual(palFrame.opaque, true);
assert.strictEqual(palFrame.pixels[0], 16);
assert.strictEqual(picturePixelHidden(palFrame.pixels[0]), true);
assert.strictEqual(pictureFrame.width, 8);
assert.strictEqual(pictureFrame.height, 8);
assert.strictEqual(pictureFrame.pixels[0], 1);
const notJim = Buffer.alloc(16);
notJim.writeUInt32BE(100, 0);
notJim.writeUInt32BE(200, 4);
notJim.writeUInt16BE(1, 8);
assert.throws(() => decodeJim(notJim), /not a JIM/);

const arenaSheet = Buffer.alloc(10 + 24 * 32);
arenaSheet.writeUInt16BE(24, 8);
arenaSheet[10] = 0x10;
const arenaPic = decodeJim(arenaSheet);
assert.strictEqual(arenaPic.renderFrame(1).width, 64);
assert.strictEqual(arenaPic.renderFrame(1).height, 24);
assert.strictEqual(arenaPic.renderFrame(1).pixels[0], 1);
const unpaletted = Buffer.alloc(10 + 32 + 6);
unpaletted.writeUInt32BE(0xffffffff, 0);
unpaletted.writeUInt32BE(42, 4);
unpaletted.writeUInt16BE(1, 8);
unpaletted.writeUInt16BE(1, 42);
unpaletted.writeUInt16BE(1, 44);
const donor = Buffer.alloc(128);
const fromDonor = decodeJim(unpaletted, donor);
assert.deepStrictEqual(fromDonor.combined[1], [0, 0, 0]);

const snes93rom = Buffer.alloc(160);
snes93rom.writeUInt16LE(0, 96);
snes93rom.writeUInt16LE(1, 98);
snes93rom[104] = 0x80;
const snes93anim = parse93(snes93rom, {
  sets: [{ frames: 1, pieceCount: 1, tiles: 1, pieceSize: 4, pieces: 100 }]
});
assert.strictEqual(snes93anim.numFrames, 1);
const snes93frame = snes93anim.renderFrame(1);
assert.strictEqual(snes93frame.width, 8);
assert.strictEqual(snes93frame.height, 8);
assert.strictEqual(snes93frame.pixels[0], 1);
assert.strictEqual(snes93frame.numSprites, 1);

const snes94rom = Buffer.alloc(0x80);
snes94rom.writeUInt32LE(4, 0);
snes94rom[4] = 1;
snes94rom.writeUInt16LE(32, 4 + 0x0c);
snes94rom.writeUInt16LE(0x1d, 4 + 0x10);
snes94rom[4 + 0x1d] = 0x80;
const snes94anim = parse94(snes94rom, { base: 0x808000 });
assert.strictEqual(snes94anim.numFrames, 1);
const snes94frame = snes94anim.renderFrame(1);
assert.strictEqual(snes94frame.width, 8);
assert.strictEqual(snes94frame.pixels[0], 1);

assert.strictEqual(APP_NAME, 'NHL9X Studio');

assert.strictEqual(GAMES.length, 13);
const staticManifest = buildManifest();
assert.strictEqual(staticManifest.length, 13);
assert.strictEqual(staticManifest.find((game) => game.id === 'nhl92').pixels, true);
assert.strictEqual(staticManifest.find((game) => game.id === 'nhl94').pixels, false);
// The static site has no sibling ANIM-To-BMP checkouts: every Genesis game lists its team palettes from data/pals, each a 32-byte CRAM line.
for (const id of ['nhl92', 'nhlpa93', 'nhl94', 'nhl95', 'nhl96']) {
  const game = staticManifest.find((item) => item.id === id);
  assert.ok(game.paletteFiles && game.paletteFiles.length >= 8, id + ' lists bundled team palettes');
  for (const file of game.paletteFiles) assert.strictEqual(fs.statSync(path.join(root, 'data', 'pals', game.paletteDir, file)).size, 32, id + ' ' + file);
}
assert.ok(staticManifest.find((game) => game.id === 'nhl94').paletteFiles.includes('sabresh.pal'));

const nhl92 = GAMES.find((game) => game.id === 'nhl92');
assert.ok(nhl92.banks.some((bank) => bank.id === 'FaceOff.anim'));
for (const bank of nhl92.banks) {
  if (!bank.file) continue;
  const size = fs.statSync(path.join(toolsRoot, 'ANIM-To-BMP', bank.id)).size;
  assert.strictEqual(bank.end - bank.start, size, bank.id + ' ROM span');
}
assert.ok(nhl92.images.some((image) => image.kind === 'jim'));
assert.ok(GAMES.some((game) => game.id === 'nhlpa93snes' && game.kind === 'snes93'));
const snes93game = GAMES.find((game) => game.id === 'nhlpa93snes');
assert.strictEqual(snes93game.images.length, 20);
assert.ok(snes93game.images.some((image) => image.id === 'faceoff'));
assert.ok(snes93game.images.some((image) => image.id === 'refs'));
assert.ok(snes93game.images.some((image) => image.id === 'nhlpa' && image.start === 0x60000));
assert.ok(snes93game.images.some((image) => image.id === 'playoff' && image.mapStart === 0x57880));
assert.ok(!snes93game.images.some((image) => image.id === 'scout'));
assert.ok(GAMES.some((game) => game.id === 'nhl94snes' && game.kind === 'snes94' && game.jerseyRow === 4));
const snes94images = GAMES.find((game) => game.id === 'nhl94snes').images.map((image) => image.id);
for (const id of ['title', 'titlegoalie', 'titlepuck', 'easports', 'eabackdrop', 'scout', 'ronbarr', 'stanley', 'window', 'logos', 'rink', 'center', 'letters', 'smallletters', 'faceoff', 'teamblocks', 'easn', 'refs', 'refs2', 'bigfont', 'smallfont', 'framer', 'energybar', 'playoff', 'faceoffsprites', 'zam', 'crowd', 'cards']) {
  assert.ok(snes94images.includes(id), id);
}
const snes94game = GAMES.find((game) => game.id === 'nhl94snes');
assert.ok(snes94game.images.some((image) => image.id === 'scout' && image.map === snes94game.images.find((image) => image.id === 'eabackdrop').map));
assert.strictEqual(snes94game.images.find((image) => image.id === 'title').palette, 0x9AE0D5);

const snes95game = GAMES.find((game) => game.id === 'nhl95snes');
assert.ok(snes95game && snes95game.kind === 'snes95' && snes95game.platform === 'snes' && snes95game.source === 'NHL95SNES');
assert.strictEqual(snes95game.romBytes, 0x100000);

const pa93 = GAMES.find((game) => game.id === 'nhlpa93');
const g94 = GAMES.find((game) => game.id === 'nhl94');
const g95 = GAMES.find((game) => game.id === 'nhl95');
const g96 = GAMES.find((game) => game.id === 'nhl96');
assert.strictEqual(pa93.images.length, 25);
assert.strictEqual(g94.images.length, 215);
assert.strictEqual(g95.images.length, 302);
assert.ok(g96 && g96.kind === 'sheet' && g96.sheet.record === '95');
assert.strictEqual(g96.images.length, 206);
assert.ok(GAMES.findIndex((game) => game.id === 'nhl95') < GAMES.findIndex((game) => game.id === 'nhl96'));
assert.ok(GAMES.findIndex((game) => game.id === 'nhl96') < GAMES.findIndex((game) => game.id === 'nhlpa93snes'));
assert.ok(pa93.images.some((image) => image.id === 'IceRink.map.jim' && image.kind === 'jim'));
assert.ok(pa93.images.some((image) => image.id === 'Crowd.anim' && image.kind === 'frames'));
assert.strictEqual(pa93.banks.length, sheetGameBanks(pa93.images).length);
assert.ok(pa93.banks.some((bank) => bank.id === 'Crowd.anim' && bank.kind === 'frames'));
assert.strictEqual(pa93.banks.filter((bank) => bank.kind === 'frames').length, 7);
// Selected slices match Asset-Extractor/extractAssets93.js after per-asset trim.
const EXTRACT93_SLICES = [
  { id: 'GameSetUp.map.jim', start: 0x02e1fc, end: 0x02efa6, startTrim: 0, endTrim: 4 },
  { id: 'Crowd.anim', start: 0x0748e6, end: 0x077174, startTrim: -4, endTrim: 4 },
  { id: 'FaceOff.anim', start: 0x077174, end: 0x0781e8, startTrim: -4, endTrim: 4 },
  { id: 'Zam.anim', start: 0x0781e8, end: 0x078d02, startTrim: -4, endTrim: 4 },
  { id: 'RonBarr.map.jim', start: 0x07c946, end: 0x07cf22, startTrim: 0, endTrim: 4 }
];
for (const slice of EXTRACT93_SLICES) {
  const img = pa93.images.find((image) => image.id === slice.id);
  assert.ok(img, slice.id);
  assert.strictEqual(img.start, slice.start + slice.startTrim, slice.id + ' start');
  assert.strictEqual(img.end, slice.end - slice.endTrim, slice.id + ' end');
}
// Retail NHL 95 Genesis slices in genesis-images.js (not dev extractAssets95.js 0x7216C crowd).
const EXTRACT95_RETAIL = [
  { id: 'Crowd.anim', start: 1619496, end: 1628840 },
  { id: 'FaceOff.anim', start: 1352848, end: 1360200 }
];
for (const slice of EXTRACT95_RETAIL) {
  const img = g95.images.find((image) => image.id === slice.id);
  assert.ok(img, slice.id);
  assert.strictEqual(img.start, slice.start, slice.id + ' start');
  assert.strictEqual(img.end, slice.end, slice.id + ' end');
}
const EXTRACT96_RETAIL = [
  { id: 'Crowd.anim', start: 1288854, end: 1293488 },
  { id: 'FaceOff.anim', start: 1293488, end: 1299088 },
  { id: 'Title96-1.map.jim', start: 559640, end: 586438 },
  { id: 'TeamLogoANH.map.jim', start: 1374624, end: 1378958 }
];
for (const slice of EXTRACT96_RETAIL) {
  const img = g96.images.find((image) => image.id === slice.id);
  assert.ok(img, slice.id);
  assert.strictEqual(img.start, slice.start, slice.id + ' start');
  assert.strictEqual(img.end, slice.end, slice.id + ' end');
}
assert.ok(g96.images.some((image) => image.id === 'Crowd.anim' && image.kind === 'frames'));
assert.ok(g96.banks.some((bank) => bank.id === 'Crowd.anim' && bank.kind === 'frames'));
assert.ok(g96.banks.some((bank) => bank.id === 'ArenaAnimGfx.anim' && bank.kind === 'frames'));
assert.ok(g96.banks.some((bank) => bank.id === 'CupCelebrationSpr.anim' && bank.kind === 'frames'));
assert.strictEqual(g96.banks.filter((bank) => bank.kind === 'frames').length, 4);
assert.ok(g96.images.some((image) => image.id === 'MainMenuSprites.map.jim' && image.kind === 'frames'));
assert.ok(g96.images.some((image) => image.id === 'TeamLogoANH.map.jim' && image.paletteAt === 0x1D93C8));
assert.ok(g96.images.some((image) => image.id === 'SmallLogoANH.map.jim' && image.paletteAt === 0x1D93C8));
assert.ok(g96.images.some((image) => image.id === 'PuckAnimMap.map.jim' && image.stripHeight === 56));
assert.ok(g96.images.some((image) => image.id === 'IceRink96Reverse.map.jim' && image.tilesFrom === 'IceRink96.map.jim'));
assert.ok(!g96.images.some((image) => /revframetbl/i.test(image.id)));
assert.strictEqual(g96.sheet.sprites, 0x9aa9e);
assert.strictEqual(g96.palettes, '96');
assert.strictEqual(pa93.sheet.sprites, 0x03a37c - 4);
assert.ok(g94.banks.some((bank) => bank.id === 'StanleyCup.anim'));
assert.strictEqual(g94.banks.filter((bank) => bank.kind === 'frames').length, 4);
assert.ok(g94.images.some((image) => image.id === 'TeamLogoBOS.map.jim' && image.paletteAt === 0xFF482));
assert.ok(g94.images.some((image) => image.id === 'CardMarioLemieux.map.jim' && image.paletteAt === 0xC6762));
assert.ok(g95.images.some((image) => image.id === 'CardGuyHebert.map.jim' && image.paletteAt));
assert.ok(g95.images.some((image) => image.id === 'TeamLogoANH.map.jim'));
assert.ok(g95.images.some((image) => image.id === 'Crowd.anim' && image.kind === 'frames'));
const g95Arenas = g95.images.filter((image) => /^ArenaGfx/.test(image.id));
assert.strictEqual(g95Arenas.length, 27);
for (let ai = 1; ai < g95Arenas.length; ai++) {
  assert.strictEqual(g95Arenas[ai].start, g95Arenas[ai - 1].end, g95Arenas[ai].id + ' follows previous arena slice');
}
assert.strictEqual(g95.banks.length, sheetGameBanks(g95.images).length);
assert.strictEqual(g95.banks.filter((bank) => bank.kind === 'frames').length, 2);
assert.ok(g95.banks.some((bank) => bank.id === 'FaceOff.anim' && bank.kind === 'frames'));
assert.ok(!pa93.images.some((image) => /palette|sound|scouttext/i.test(image.id)));

function inkCount(frame) {
  let n = 0;
  for (let i = 0; i < frame.pixels.length; i++) if (frame.pixels[i]) n++;
  return n;
}

const ronbarr = decodeJim(fs.readFileSync(path.join(toolsRoot, 'JIM-Tools', 'ronbarr.map.jzip')));
const ronFrame = ronbarr.renderFrame(1);
assert.strictEqual(ronFrame.width, 64);
assert.strictEqual(ronFrame.height, 72);
assert.ok(inkCount(ronFrame) > 100);

function romIf(file) {
  return file && fs.existsSync(file) ? fs.readFileSync(file) : null;
}
// An upstream disassembly's retail ROM: in its folder under any file name (found by SHA-1), or the old path.
const { findRomIn, ROMS: UPSTREAM_ROMS } = require('../lib/upstream-rom');
const upstreamRom = (dir, id, old) => romIf(findRomIn(dir, UPSTREAM_ROMS[id]) || old);
const viewer92 = romIf(path.join(root, 'roms', 'nhl92.bin'));
if (viewer92) {
  const game = GAMES.find((item) => item.id === 'nhl92');
  const spec = game.images.find((image) => image.id === 'Framer.map.jim');
  const ice = game.images.find((image) => image.id === 'IceRink.map.jim');
  const iceBytes = viewer92.subarray(ice.start, ice.end);
  const palOff = new DataView(iceBytes.buffer, iceBytes.byteOffset, iceBytes.byteLength).getUint32(0);
  const framed = decodeJim(
    viewer92.subarray(spec.start, spec.end),
    iceBytes.subarray(palOff, palOff + 128),
    { remap: spec.remap, forceDonor: true }
  );
  const frame = framed.renderFrame(1);
  assert.strictEqual(frame.width, 24);
  assert.strictEqual(frame.height, 24);
  assert.ok(framed.combined[0][1] > 200 && framed.combined[0][2] > 200);
  assert.ok(frame.pixels.some((pixel) => (pixel & 15) === 3));
  assert.ok(!frame.pixels.some((pixel) => (pixel & 15) === 1));
}
const retail92 = romIf(path.join(toolsRoot, 'NHL92FMTunes-To-MIDI', 'nhl92retail.bin'))
  || romIf('/tmp/nhl92retail.bin')
  || romIf(path.join(root, 'roms', 'nhl92.bin'));
if (retail92) {
  const sliced = parseAnim(retail92.subarray(0x3D5EE, 0x7216C));
  assert.strictEqual(sliced.numFrames, spritesAnim.numFrames);
  const title = decodeJim(retail92.subarray(0x25642, 0x2ADF0));
  const titleFrame = title.renderFrame(1);
  assert.strictEqual(titleFrame.width, 256);
  assert.strictEqual(title.opaque, true);
  assert.strictEqual(titleFrame.opaque, true);
  assert.ok(titleFrame.pixels.some((p) => picturePixelHidden(p)), 'Title1 ice uses pal 1+ color 0');
  const refs = decodeJim(retail92.subarray(0x3A3DC, 0x3D5EE));
  assert.strictEqual(refs.renderFrame(1).height, 2160);
}
const genesis93 =
  romIf('/tmp/disasm/NHLPA93Genesis/output/retail/nhl93.bin')
  || upstreamRom('/tmp/disasm/NHLPA93Genesis', 'nhlpa93', null)
  || romIf(path.join(root, 'roms', 'nhlpa93.bin'));
if (genesis93) {
  const sheet = parseSheet(genesis93, pa93.sheet);
  assert.ok(sheet.numFrames > 100);
  assert.ok(renderFrame(sheet, 1).pixels.some((pixel) => pixel));
  const ice = pa93.images.find((image) => image.id === 'IceRink.map.jim');
  const rink = decodeJim(genesis93.subarray(ice.start, ice.end));
  assert.ok(rink.renderFrame(1).width > 64);
  assert.ok(inkCount(rink.renderFrame(1)) > 100);
  const crowdSpec = pa93.images.find((image) => image.id === 'Crowd.anim');
  const crowd = openFrames(genesis93.subarray(crowdSpec.start, crowdSpec.end), { decompressBytecode });
  assert.ok(crowd.numFrames >= 2);
  assert.ok(inkCount(crowd.renderFrame(1)) > 100);
  const zamSpec = pa93.images.find((image) => image.id === 'Zam.anim');
  const zam = openFrames(genesis93.subarray(zamSpec.start, zamSpec.end), { decompressBytecode });
  assert.ok(zam.numFrames >= 1);
  assert.ok(inkCount(zam.renderFrame(1)) > 20);
}
const genesis94 = upstreamRom('/tmp/disasm/NHL94Genesis', 'nhl94', '/tmp/disasm/NHL94Genesis/lst/nhl94.bin');
if (genesis94) {
  const boston = g94.images.find((image) => image.id === 'TeamLogoBOS.map.jim');
  const logo = decodeJim(
    genesis94.subarray(boston.start, boston.end),
    genesis94.subarray(boston.paletteAt, boston.paletteAt + 32)
  );
  assert.ok(logo.combined.some((color) => color[0] > 180 && color[1] > 140 && color[2] < 80));
  const titleSpec = g94.images.find((image) => image.id === 'Title94-1.map.jim');
  const title = decodeJim(genesis94.subarray(titleSpec.start, titleSpec.end));
  assert.ok(title.renderFrame(1).width >= 64);
  assert.ok(inkCount(title.renderFrame(1)) > 100);
  const card = g94.images.find((image) => image.id === 'CardMarioLemieux.map.jim');
  const portrait = decodeJim(
    genesis94.subarray(card.start, card.end),
    genesis94.subarray(card.paletteAt, card.paletteAt + 128)
  );
  const face = portrait.renderFrame(1);
  assert.strictEqual(face.width, 48);
  assert.strictEqual(face.height, 48);
  assert.ok(inkCount(face) > 50);
  assert.deepStrictEqual(portrait.combined[6], [0, 0, 0]);
  assert.deepStrictEqual(portrait.combined[5], [255, 255, 255]);
  const crowdSpec = g94.images.find((image) => image.id === 'Crowd.anim');
  const crowd = openFrames(genesis94.subarray(crowdSpec.start, crowdSpec.end), { decompressBytecode });
  assert.ok(crowd.numFrames >= 2);
  assert.ok(inkCount(crowd.renderFrame(1)) > 100);
}
const genesis95 = upstreamRom('/tmp/disasm/NHL95Genesis', 'nhl95', '/tmp/disasm/NHL95Genesis/lst/nhl95.bin');
if (genesis95) {
  const logo = g95.images.find((image) => image.id === 'TeamLogoANH.map.jim');
  const drawn = decodeJim(genesis95.subarray(logo.start, logo.end));
  assert.ok(inkCount(drawn.renderFrame(1)) > 20);
  const card = g95.images.find((image) => image.group === 'Players' && image.paletteAt);
  const portrait = decodeJim(
    genesis95.subarray(card.start, card.end),
    genesis95.subarray(card.paletteAt, card.paletteAt + 128)
  );
  assert.ok(inkCount(portrait.renderFrame(1)) > 20);
  assert.deepStrictEqual(portrait.combined[6], [0, 0, 0]);
  const crowdSpec = g95.images.find((image) => image.id === 'Crowd.anim');
  const crowd = openFrames(
    genesis95.subarray(crowdSpec.start, crowdSpec.end),
    { decompressBytecode },
    null,
    { record: '95' }
  );
  assert.ok(crowd.numFrames >= 10);
  assert.ok(inkCount(crowd.renderFrame(1)) > 50);
  const faceSpec = g95.images.find((image) => image.id === 'FaceOff.anim');
  const face = openFrames(
    genesis95.subarray(faceSpec.start, faceSpec.end),
    { decompressBytecode },
    null,
    { record: '95' }
  );
  assert.ok(face.numFrames >= 2);
  assert.ok(inkCount(face.renderFrame(1)) > 20);
  g95Arenas.forEach((spec) => {
    assert.strictEqual(spec.end - spec.start, genesis95.subarray(spec.start, spec.end).length, spec.id + ' byte length');
    const pal = genesis95.subarray(spec.paletteAt, spec.paletteAt + 128);
    const arena = decodeJim(genesis95.subarray(spec.start, spec.end), pal);
    const frame = arena.renderFrame(1);
    assert.ok(frame.width >= 32 && frame.height >= 16, spec.id + ' decodes to a frame');
    assert.ok(inkCount(frame) > 80, spec.id + ' has rink art pixels');
  });
}
const genesis96 = upstreamRom('/tmp/disasm/NHL96Genesis', 'nhl96', '/tmp/disasm/NHL96Genesis/lst/nhl96.bin')
  || upstreamRom(path.join(root, '..', 'nhl96genesis'), 'nhl96')
  || upstreamRom(path.join(root, '..', 'EA-NHL-Disassembly-Project', 'NHL96-Genesis'), 'nhl96');
if (genesis96) {
  const logo = g96.images.find((image) => image.id === 'TeamLogoANH.map.jim');
  const drawn = decodeJim(
    genesis96.subarray(logo.start, logo.end),
    genesis96.subarray(logo.paletteAt, logo.paletteAt + 128)
  );
  assert.ok(inkCount(drawn.renderFrame(1)) > 20);
  const unstamped = decodeJim(genesis96.subarray(logo.start, logo.end));
  assert.notDeepStrictEqual(drawn.combined.slice(0, 16), unstamped.combined.slice(0, 16), 'TeamLogoPalettes overrides the dummy JIM palette');
  const crowdSpec = g96.images.find((image) => image.id === 'Crowd.anim');
  const crowd = openFrames(
    genesis96.subarray(crowdSpec.start, crowdSpec.end),
    { decompressBytecode },
    null,
    { record: '95' }
  );
  assert.ok(crowd.numFrames >= 2);
  assert.ok(inkCount(crowd.renderFrame(1)) > 50);
  const faceSpec = g96.images.find((image) => image.id === 'FaceOff.anim');
  const face = openFrames(
    genesis96.subarray(faceSpec.start, faceSpec.end),
    { decompressBytecode },
    null,
    { record: '95' }
  );
  assert.ok(face.numFrames >= 2);
  assert.ok(inkCount(face.renderFrame(1)) > 20);
  const menuSpec = g96.images.find((image) => image.id === 'MainMenuSprites.map.jim');
  const menu = openFrames(
    genesis96.subarray(menuSpec.start, menuSpec.end),
    { decompressBytecode },
    null,
    { record: '95' }
  );
  assert.ok(menu.numFrames >= 1, '96 SetSframe menus store the chrome in frame 0');
  assert.ok(inkCount(menu.renderFrame(1)) > 10);
  const puckSpec = g96.images.find((image) => image.id === 'PuckAnimMap.map.jim');
  const puck = decodeJim(
    genesis96.subarray(puckSpec.start, puckSpec.end),
    null,
    { stripHeight: puckSpec.stripHeight }
  );
  assert.strictEqual(puck.numFrames, 8);
  assert.strictEqual(puck.renderFrame(1).width, 56);
  assert.strictEqual(puck.renderFrame(1).height, 56);
  const revSpec = g96.images.find((image) => image.id === 'IceRink96Reverse.map.jim');
  const iceSpec = g96.images.find((image) => image.id === 'IceRink96.map.jim');
  const rev = decodeTileMap(
    genesis96.subarray(revSpec.start, revSpec.end),
    genesis96.subarray(iceSpec.start, iceSpec.end)
  );
  assert.ok(rev.renderFrame(1).width >= 320);
  assert.ok(inkCount(rev.renderFrame(1)) > 100);
  const arenaSpec = g96.images.find((image) => image.id === 'ArenaAnimGfx.anim');
  const arena = openFrames(
    genesis96.subarray(arenaSpec.start, arenaSpec.end),
    { decompressBytecode },
    null,
    { record: '95' }
  );
  assert.ok(arena.numFrames >= 2);
  assert.ok(inkCount(arena.renderFrame(1)) > 10);
}
const revA93 = romIf(path.join(toolsRoot, 'JIM-Tools', 'nhlpa93retailRevA.bin'));
if (revA93) {
  assert.strictEqual(revA93.slice(0x118, 0x120).toString('ascii'), '1992.OCT');
  const adjusted = revAAdjust(pa93, '1992.OCT');
  assert.strictEqual(adjusted.sheet.sprites, pa93.sheet.sprites + 0x2E);
  assert.strictEqual(adjusted.sheet.hotlist, pa93.sheet.hotlist + 0x2E);
  assert.strictEqual(adjusted.images[0].start, pa93.images[0].start + 0x2E);
  assert.strictEqual(revAAdjust(pa93, '1992.JUL').sheet.sprites, pa93.sheet.sprites);
  const sheet = parseSheet(revA93, adjusted.sheet);
  assert.ok(sheet.numFrames > 100);
  assert.ok(renderFrame(sheet, 1).pixels.some((pixel) => pixel));
  const ice = adjusted.images.find((image) => image.id === 'IceRink.map.jim');
  const rink = decodeJim(revA93.subarray(ice.start, ice.end));
  assert.ok(rink.renderFrame(1).width > 64);
  assert.ok(inkCount(rink.renderFrame(1)) > 100);
  const crowdSpec = adjusted.images.find((image) => image.id === 'Crowd.anim');
  const crowd = openFrames(revA93.subarray(crowdSpec.start, crowdSpec.end), { decompressBytecode });
  assert.ok(crowd.numFrames >= 2);
  assert.ok(inkCount(crowd.renderFrame(1)) > 100);
}
const revB93 = romIf(path.join(toolsRoot, 'JIM-Tools', 'nhlpa93retailRevB.bin')) || romIf(path.join(root, 'roms', 'nhlpa93retailRevB.bin'));
if (revB93) {
  assert.strictEqual(revB93.slice(0x118, 0x120).toString('ascii'), '1993.FEB');
  const adjusted = revBAdjust(pa93, '1993.FEB');
  assert.strictEqual(adjusted.sheet.sprites, 0x3A502);
  assert.strictEqual(revBAdjust(pa93, '1992.OCT').sheet.sprites, pa93.sheet.sprites);
  assert.ok(!adjusted.images.some((image) => image.id === 'EASN.anim' || image.id === 'EASN2.map.jim'));
  const sheet = parseSheet(revB93, adjusted.sheet);
  assert.ok(sheet.numFrames > 600);
  assert.ok(renderFrame(sheet, 1).pixels.some((pixel) => pixel));
  for (const id of ['EASportsBG.map.jim', 'IceRink.map.jim', 'EASports.map.jim', 'EASportsSplash.map.jim']) {
    const spec = adjusted.images.find((image) => image.id === id);
    const pic = decodeJim(revB93.subarray(spec.start, spec.end));
    assert.ok(pic.renderFrame(1).width > 32, id);
    assert.ok(inkCount(pic.renderFrame(1)) > 100, id);
  }
  for (const id of ['Crowd.anim', 'FaceOff.anim', 'Zam.anim']) {
    const spec = adjusted.images.find((image) => image.id === id);
    const bank = openFrames(revB93.subarray(spec.start, spec.end), { decompressBytecode }, null, { tableBias: -1 });
    assert.ok(bank.numFrames >= 2, id);
  }
}
const retail93 = upstreamRom('/tmp/snes/93', 'nhlpa93snes', '/tmp/snes/93/lst/nhlpa93snes.bin');
if (retail93) {
  const drawn = parse93(retail93, GAMES.find((game) => game.id === 'nhlpa93snes').snes);
  assert.strictEqual(drawn.numFrames, 720);
  const first = drawn.renderFrame(1);
  assert.strictEqual(first.hotspotX, -4);
  assert.strictEqual(first.hotspotY, -20);
  assert.ok(first.pixels.some((pixel) => pixel));
  const snesGame = GAMES.find((game) => game.id === 'nhlpa93snes');
  const title = openImage(retail93, snesGame.images[0], null, null);
  assert.strictEqual(title.renderFrame(1).width, 256);
  const face = openImage(retail93, snesGame.images.find((image) => image.id === 'faceoff'), null, null);
  assert.strictEqual(face.renderFrame(1).width, 96);
  assert.strictEqual(face.renderFrame(1).height, 80);
  const framer = openImage(retail93, snesGame.images.find((image) => image.id === 'framer'), null, null);
  assert.strictEqual(framer.renderFrame(1).width, 24);
  assert.strictEqual(framer.renderFrame(1).height, 24);
  assert.ok(framer.renderFrame(1).pixels.some((pixel) => (pixel & 15) === 4));
  const easn = openImage(retail93, snesGame.images.find((image) => image.id === 'easnbg'), null, null);
  assert.strictEqual(easn.renderFrame(1).width, 256);
  assert.strictEqual(easn.renderFrame(1).height, 128);
  assert.strictEqual(easn.renderFrame(1).colors[13][0], 0);
  assert.ok(easn.renderFrame(1).colors[13][2] > 150);
  const refs = openImage(retail93, snesGame.images.find((image) => image.id === 'refs'), null, null);
  assert.strictEqual(refs.numFrames, 7);
  assert.strictEqual(refs.renderFrame(1).width, 56);
  assert.strictEqual(refs.renderFrame(1).height, 64);
  const refs2 = openImage(retail93, snesGame.images.find((image) => image.id === 'refs2'), null, null);
  assert.strictEqual(refs2.numFrames, 17);
  assert.strictEqual(refs2.renderFrame(1).width, 56);
  assert.strictEqual(refs2.renderFrame(1).height, 64);
  const bigfont = openImage(retail93, snesGame.images.find((image) => image.id === 'bigfont'), null, null);
  assert.strictEqual(bigfont.renderFrame(1).width, 608);
  assert.strictEqual(bigfont.renderFrame(1).height, 16);
  const blocks = openImage(retail93, snesGame.images.find((image) => image.id === 'teamblocks'), null, null);
  assert.strictEqual(blocks.numFrames, 26);
  assert.strictEqual(blocks.renderFrame(1).width, 72);
  const playoff = openImage(retail93, snesGame.images.find((image) => image.id === 'playoff'), null, null);
  assert.strictEqual(playoff.renderFrame(1).width, 96);
  assert.strictEqual(playoff.renderFrame(1).height, 184);
  assert.ok(inkCount(playoff.renderFrame(1)) > 20);
  const nhlpa = openImage(retail93, snesGame.images.find((image) => image.id === 'nhlpa'), null, null);
  assert.strictEqual(nhlpa.renderFrame(1).width, 128);
  assert.strictEqual(nhlpa.renderFrame(1).height, 80);
  assert.ok(inkCount(nhlpa.renderFrame(1)) > 100);
  const scout93 = openImage(retail93, snesGame.images.find((image) => image.id === 'easnbg'), null, null);
  assert.strictEqual(scout93.renderFrame(1).width, 256);
  assert.strictEqual(scout93.renderFrame(1).height, 128);
}
const retail94 = upstreamRom('/tmp/snes/94', 'nhl94snes', '/tmp/snes/94/lst/nhl94snes.sfc');
if (retail94) {
  const game = GAMES.find((item) => item.id === 'nhl94snes');
  const drawn = parse94(retail94, game.snes);
  assert.strictEqual(drawn.numFrames, 976);
  assert.ok(drawn.renderFrame(2).pixels.some((pixel) => pixel));
  const rink = openImage(retail94, game.images.find((image) => image.id === 'rink'), game.snes, null);
  assert.strictEqual(rink.renderFrame(1).width, 384);
  assert.strictEqual(rink.renderFrame(1).height, 904);
  const logos = openImage(retail94, game.images.find((image) => image.id === 'logos'), game.snes, null);
  assert.strictEqual(logos.numFrames, 30);
  const bruins = logos.renderFrame(1);
  assert.ok(bruins.pixels.some((pixel) => pixel));
  assert.ok(bruins.colors.some((rgb) => rgb[0] !== rgb[1] || rgb[1] !== rgb[2]));
  const title = openImage(retail94, game.images.find((image) => image.id === 'title'), game.snes, null);
  assert.strictEqual(title.numFrames, 13);
  assert.ok(title.renderFrame(1).pixels.some((pixel) => pixel));
  const titleGold = title.renderFrame(1).colors[15];
  assert.ok(titleGold[0] > 140 && titleGold[1] > 40 && titleGold[1] < 120 && titleGold[2] < 40, 'TitleSpritePalette gold, not greyscale');
  const titleShield = title.renderFrame(10);
  assert.ok(titleShield.colors[17][0] > 120 && titleShield.colors[17][1] < 40 && titleShield.colors[17][2] < 40, 'NHL shield uses TitleSpritePalette red');
  const easports = openImage(retail94, game.images.find((image) => image.id === 'easports'), game.snes, null);
  assert.strictEqual(easports.renderFrame(1).width, 256);
  assert.strictEqual(easports.renderFrame(1).height, 224);
  const letters = openImage(retail94, game.images.find((image) => image.id === 'letters'), game.snes, null);
  assert.strictEqual(letters.numFrames, 26);
  const small = openImage(retail94, game.images.find((image) => image.id === 'smallletters'), game.snes, null);
  const cards = openImage(retail94, game.images.find((image) => image.id === 'cards'), game.snes, null);
  assert.strictEqual(cards.numFrames, 160);
  const card = cards.renderFrame(9);
  assert.strictEqual(card.width, 48);
  assert.strictEqual(card.height, 48);
  assert.ok(inkCount(card) > 200);
  const goalie = openImage(retail94, game.images.find((image) => image.id === 'titlegoalie'), game.snes, null);
  assert.strictEqual(goalie.renderFrame(1).width, 256);
  assert.strictEqual(goalie.renderFrame(1).height, 224);
  assert.ok(inkCount(goalie.renderFrame(1)) > 200);
  const ron = openImage(retail94, game.images.find((image) => image.id === 'ronbarr'), game.snes, null);
  assert.strictEqual(ron.renderFrame(1).width, 256);
  assert.ok(inkCount(ron.renderFrame(1)) > 200);
  const backdrop = openImage(retail94, game.images.find((image) => image.id === 'eabackdrop'), game.snes, null);
  assert.strictEqual(backdrop.renderFrame(1).height, 224);
  assert.ok(inkCount(backdrop.renderFrame(1)) > 200);
  const scout94 = openImage(retail94, game.images.find((image) => image.id === 'scout'), game.snes, null);
  assert.strictEqual(scout94.renderFrame(1).width, backdrop.renderFrame(1).width);
  assert.strictEqual(scout94.renderFrame(1).height, backdrop.renderFrame(1).height);
  assert.ok(inkCount(scout94.renderFrame(1)) > 200);
  const puck = openImage(retail94, game.images.find((image) => image.id === 'titlepuck'), game.snes, null);
  assert.strictEqual(puck.renderFrame(1).width, 256);
  assert.strictEqual(puck.renderFrame(1).height, 224);
  assert.ok(inkCount(puck.renderFrame(1)) > 200);
  const stanley = openImage(retail94, game.images.find((image) => image.id === 'stanley'), game.snes, null);
  assert.strictEqual(stanley.renderFrame(1).width, 48);
  assert.strictEqual(stanley.renderFrame(1).height, 104);
  assert.ok(inkCount(stanley.renderFrame(1)) > 200);
  const windowFrame = openImage(retail94, game.images.find((image) => image.id === 'window'), game.snes, null);
  assert.strictEqual(windowFrame.renderFrame(1).width, 240);
  assert.strictEqual(windowFrame.renderFrame(1).height, 96);
  const smallFont = openImage(retail94, game.images.find((image) => image.id === 'smallfont'), game.snes, null);
  assert.strictEqual(smallFont.renderFrame(1).width, 256);
  assert.ok(inkCount(smallFont.renderFrame(1)) > 200);
  const bigFont = openImage(retail94, game.images.find((image) => image.id === 'bigfont'), game.snes, null);
  assert.strictEqual(bigFont.renderFrame(1).width, 608);
  assert.ok(inkCount(bigFont.renderFrame(1)) > 50);
  // The pictures that use the game's own unpacked maps (the same maps as NHLPA 93).
  const faceoff94 = openImage(retail94, game.images.find((image) => image.id === 'faceoff'), game.snes, null);
  assert.strictEqual(faceoff94.renderFrame(1).width, 96);
  assert.strictEqual(faceoff94.renderFrame(1).height, 80);
  assert.ok(inkCount(faceoff94.renderFrame(1)) > 200);
  assert.strictEqual(openImage(retail94, game.images.find((image) => image.id === 'refs'), game.snes, null).numFrames, 7);
  assert.strictEqual(openImage(retail94, game.images.find((image) => image.id === 'refs2'), game.snes, null).numFrames, 17);
  assert.strictEqual(openImage(retail94, game.images.find((image) => image.id === 'easn'), game.snes, null).renderFrame(1).width, 56);
  assert.strictEqual(small.numFrames, 37);
  const center = openImage(retail94, game.images.find((image) => image.id === 'center'), game.snes, null);
  assert.strictEqual(center.numFrames, 28);
  const shield = center.renderFrame(27);
  assert.strictEqual(shield.width, 48);
  assert.strictEqual(shield.height, 32);
  assert.ok(shield.pixels.some((pixel) => pixel));
  const framer94 = openImage(retail94, game.images.find((image) => image.id === 'framer'), game.snes, null);
  assert.strictEqual(framer94.renderFrame(1).width, 24);
  assert.strictEqual(framer94.renderFrame(1).height, 24);
  const playoff94 = openImage(retail94, game.images.find((image) => image.id === 'playoff'), game.snes, null);
  assert.strictEqual(playoff94.renderFrame(1).width, 96);
  assert.strictEqual(playoff94.renderFrame(1).height, 184);
  assert.ok(inkCount(playoff94.renderFrame(1)) > 50);
  const crowdSheet = parse94(retail94, game.snes);
  const crowdFrame = crowdSheet.renderFrame(659);
  assert.ok(inkCount(crowdFrame) > 0);
}

function spitHeader(type, width, height, xOffset, yOffset, xPos, yPos) {
  const header = Buffer.alloc(16);
  header[0] = type;
  header.writeInt16LE(width, 4);
  header.writeInt16LE(height, 6);
  header.writeInt16LE(xOffset, 8);
  header.writeInt16LE(yOffset, 10);
  header.writeInt16LE(xPos, 12);
  header.writeInt16LE(yPos, 14);
  return header;
}

const rleSpit = Buffer.concat([
  spitHeader(0, 4, 1, 0, 0, 5, 6),
  Buffer.from([3, 9, 0xFF, 8, 0])
]);
const rle = pc95.decodeSpit(rleSpit);
assert.deepStrictEqual(Array.from(rle.pixels), [9, 9, 9, 8]);
assert.strictEqual(rle.type, 0);
assert.strictEqual(rle.xPos, 5);
assert.strictEqual(rle.yPos, 6);

const rawSpit = Buffer.concat([
  spitHeader(123, 2, 2, -1, 16, 0, 0),
  Buffer.from([1, 2, 3, 4])
]);
const raw = pc95.decodeSpit(rawSpit);
assert.deepStrictEqual(Array.from(raw.pixels), [1, 2, 3, 4]);
assert.strictEqual(raw.type, 123);
assert.strictEqual(raw.xOffset, -1);
assert.strictEqual(raw.yOffset, 16);
const spitPic = pc95.openImage(rawSpit);
const spitFrame = spitPic.renderFrame(1);
assert.strictEqual(spitFrame.xOffset, -1);
assert.strictEqual(spitFrame.yOffset, 16);
assert.strictEqual(spitFrame.xPos, 0);
assert.strictEqual(spitFrame.type, 123);
assert.strictEqual(spitFrame.hotspotX, -1);
assert.strictEqual(spitFrame.hotspotY, 16);
const viewerJs = fs.readFileSync(path.join(__dirname, '../public/viewer.js'), 'utf8');
assert.ok(viewerJs.includes("['Offset'") && viewerJs.includes("['Position'") && viewerJs.includes("['Type'"),
  'Images inspector lists SPIT/QPP offset, position, and type');

const shortPack = Buffer.from([
  0x10, 0xFB, 0x00, 0x00, 0x06,
  0x03, 0x02, 0x61, 0x62, 0x63,
  0xFC
]);
assert.strictEqual(Buffer.from(pc95.decompressRefPack(shortPack)).toString('ascii'), 'abcabc');
const qppPack = Buffer.from(shortPack);
qppPack[0] = 0x30;
assert.ok(pc95.isEaHuffPack(qppPack));
assert.ok(!pc95.isRefPack(qppPack));
const arenaQpp = path.join(root, 'EA-NHL-Tools', 'Sprite-Viewer', 'pc94', 'ARENA.QPP');
if (fs.existsSync(arenaQpp)) {
  const arenaOpened = pc95.openBytes(fs.readFileSync(arenaQpp));
  assert.ok(arenaOpened && arenaOpened.shapes.length >= 1);
  assert.ok(arenaOpened.palette);
  const cflag = path.join(root, 'EA-NHL-Tools', 'Sprite-Viewer', 'pc94', 'CFLAG.QPP');
  const cflagOpened = pc95.openBytes(fs.readFileSync(cflag));
  assert.ok(cflagOpened && cflagOpened.shapes.length >= 1);
  const pc94Listed = pc95.catalogDirectory(path.join(root, 'EA-NHL-Tools', 'Sprite-Viewer', 'pc94'));
  assert.ok(pc94Listed.images.length >= 10, 'pc94 QPP pictures in catalog');
}

const romDetectBuf94 = Buffer.alloc(0x100000, 0);
romDetectBuf94.write('SEGA', 0x100);
assert.strictEqual(romDetect.detect('NHL94.bin', romDetectBuf94).id, 'nhl94');
const romDetectBuf93 = Buffer.alloc(0x80000, 0);
romDetectBuf93.write('SEGA', 0x100);
assert.strictEqual(romDetect.detect('NHLPA93.bin', romDetectBuf93).id, 'nhlpa93');
assert.strictEqual(romDetect.detect('NHL94.sfc', Buffer.alloc(0x100000, 0)).id, 'nhl94snes');
assert.strictEqual(romDetect.detect('NHL95.sfc', Buffer.alloc(0x100000, 0)).id, 'nhl95snes');
assert.strictEqual(romDetect.detect('nhl95snes.sfc', Buffer.alloc(0x100000, 0)).id, 'nhl95snes');
const romDetectBuf95 = Buffer.alloc(0x200000, 0);
romDetectBuf95.write('SEGA', 0x100);
romDetectBuf95.write('1994.JUL', 0x118);
assert.strictEqual(romDetect.detect('nhl95.bin', romDetectBuf95).id, 'nhl95');
assert.strictEqual(romDetect.detect('game.bin', romDetectBuf95).id, 'nhl95');
const romDetectBuf96 = Buffer.alloc(0x200000, 0);
romDetectBuf96.write('SEGA', 0x100);
romDetectBuf96.write('1995.JUL', 0x118);
assert.strictEqual(romDetect.detect('nhl96.bin', romDetectBuf96).id, 'nhl96');
assert.strictEqual(romDetect.detect('game.bin', romDetectBuf96).id, 'nhl96');

const sizedPack = Buffer.from([
  0x11, 0xFB, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x04,
  0xE0, 0x41, 0x42, 0x43, 0x44,
  0xFC
]);
assert.strictEqual(Buffer.from(pc95.decompressRefPack(sizedPack)).toString('ascii'), 'ABCD');

const mediumPack = Buffer.from([
  0x10, 0xFB, 0x00, 0x00, 0x08,
  0xE0, 0x61, 0x62, 0x63, 0x64,
  0x80, 0x00, 0x03,
  0xFC
]);
assert.strictEqual(Buffer.from(pc95.decompressRefPack(mediumPack)).toString('ascii'), 'abcdabcd');

const longPack = Buffer.from([
  0x10, 0xFB, 0x00, 0x00, 0x06,
  0xC1, 0x00, 0x00, 0x00, 0x5A,
  0xFC
]);
assert.strictEqual(Buffer.from(pc95.decompressRefPack(longPack)).toString('ascii'), 'ZZZZZZ');

function shapeBank(tag, spit) {
  const bank = Buffer.alloc(24 + spit.length);
  bank.write('SHPP', 0);
  bank.writeUInt32LE(bank.length, 4);
  bank.writeUInt32LE(1, 8);
  bank.write('DIR ', 12);
  bank.write(tag, 16);
  bank.writeUInt32LE(24, 20);
  spit.copy(bank, 24);
  return bank;
}

/** NHL 94 PC gfxpak-style .PPV (SPIT blob directory, not SHPI). */
function gfxPakBank(startTag, count, spit) {
  const blobs = [];
  for (let i = 0; i < count; i++) blobs.push(Buffer.from(spit));
  const data = Buffer.concat(blobs);
  const offsets = [];
  let pos = 0;
  for (const blob of blobs) {
    offsets.push(pos);
    pos += blob.length;
  }
  const header = 6 + count * 4 + count * 4;
  const out = Buffer.alloc(header + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, header + data.length + 9000, true);
  view.setUint16(4, count, true);
  let p = 6;
  for (let i = 0; i < count; i++) {
    out.write(String(startTag + i).padStart(4, '0'), p, 4, 'ascii');
    p += 4;
  }
  for (const off of offsets) {
    view.setUint32(p, off, true);
    p += 4;
  }
  data.copy(out, p);
  return out;
}

const packedBank = Buffer.concat([
  Buffer.from([0x10, 0xFB, 0x00, 0x00, 0x2C, 0xEA]),
  shapeBank('0000', rawSpit),
  Buffer.from([0xFC])
]);
assert.strictEqual(shapeBank('0000', rawSpit).length, 0x2C);
const shpiBank = Buffer.from(shapeBank('0000', rawSpit));
shpiBank.write('SHPI', 0);
const shpiShapes = pc95.openBytes(shpiBank);
assert.strictEqual(shpiShapes.shapes.length, 1);
assert.strictEqual(shpiShapes.shapes[0].tag, '0000');
assert.deepStrictEqual(Array.from(shpiShapes.shapes[0].pixels), [1, 2, 3, 4]);

const packedShapes = pc95.openBytes(packedBank);
assert.strictEqual(packedShapes.shapes.length, 1);
assert.strictEqual(packedShapes.shapes[0].tag, '0000');
assert.deepStrictEqual(Array.from(packedShapes.shapes[0].pixels), [1, 2, 3, 4]);

const spriteBundle = pc95.encodeBundle([
  { name: 'sprites/000', data: rawSpit },
  { name: 'players.ppv', data: shapeBank('0005', rawSpit) }
]);
const spriteAnim = pc95.openSpriteBundle(spriteBundle);
assert.strictEqual(spriteAnim.numFrames, 1134);
assert.deepStrictEqual(Array.from(spriteAnim.renderFrame(1).pixels), [1, 2, 3, 4]);
assert.strictEqual(spriteAnim.renderFrame(1).minX, 1);
assert.strictEqual(spriteAnim.renderFrame(1).minY, -16);
assert.strictEqual(spriteAnim.renderFrame(1).hotspotX, -4);
assert.strictEqual(spriteAnim.renderFrame(1).hotspotY, -20);
assert.strictEqual(spriteAnim.renderFrame(1).transparent, 255);
assert.strictEqual(spriteAnim.renderFrame(1).dynamic, true);
assert.strictEqual(spriteAnim.renderFrame(6).tag, '0005');
assert.strictEqual(spriteAnim.renderFrame(2).width, 0);

const numbered = [];
for (let i = 0; i < 200; i++) numbered.push({ tag: String(i).padStart(4, '0') });
assert.strictEqual(pc95.isSpriteBank({ shapes: numbered }, 'bank.ppv'), false);
assert.strictEqual(pc95.isSpriteBank({ shapes: numbered.slice(0, 50) }, '000_049.PPV'), true);
assert.strictEqual(pc95.isSpriteBank({ shapes: numbered.slice(0, 50) }, '10001049.PPV'), true);
assert.strictEqual(pc95.isRinkBank({ shapes: numbered.slice(0, 50) }, 'F000_049.PPV'), true);
assert.strictEqual(pc95.isRinkBank({ shapes: numbered.slice(0, 105) }, 'F000_149.PPV'), true);
assert.strictEqual(pc95.isSpriteBank({ shapes: numbered.slice(0, 105) }, 'F000_149.PPV'), false);
assert.strictEqual(pc95.isSpriteBank({ shapes: [] }, 'sprites.ppv'), true);
assert.strictEqual(pc95.isSpriteBank({ shapes: [{ tag: 'dbox' }] }, 'PLAYER.QPP'), false, 'PLAYER.QPP is a picture');

const playerSheet = pc95.encodeBundle([
  { name: '000_049.PPV', data: shapeBank('0000', rawSpit) },
  { name: '050_099.PPV', data: shapeBank('0000', rawSpit) },
  { name: '11001149.PPV', data: shapeBank('1100', rawSpit) }
]);
const sheets = pc95.openSpriteBundle(playerSheet);
assert.strictEqual(sheets.numFrames, 1134);
assert.strictEqual(sheets.renderFrame(1).tag, '0000');
assert.strictEqual(sheets.renderFrame(51).tag, '0000');
assert.strictEqual(sheets.renderFrame(51).index, 50);
assert.strictEqual(sheets.renderFrame(1101).tag, '1100');
assert.strictEqual(sheets.renderFrame(2).width, 0);

const wide = Buffer.from(rawSpit);
wide[16] = 9;
const crowd = pc95.encodeBundle([
  { name: 'F000_149.PPV', data: shapeBank('0000', wide) },
  { name: 'F000_049.PPV', data: shapeBank('0000', rawSpit) },
  { name: 'F050_099.PPV', data: shapeBank('F050', rawSpit) }
]);
const crowdAnimPc = pc95.openSpriteBundle(crowd);
assert.strictEqual(crowdAnimPc.numFrames, 51);
assert.strictEqual(crowdAnimPc.renderFrame(1).tag, '0000');
assert.strictEqual(crowdAnimPc.renderFrame(1).dynamic, false);
assert.strictEqual(crowdAnimPc.renderFrame(1).hotspotX, 0);
assert.deepStrictEqual(Array.from(crowdAnimPc.renderFrame(1).pixels), [1, 2, 3, 4]);
assert.strictEqual(crowdAnimPc.renderFrame(51).tag, 'F050');
assert.strictEqual(crowdAnimPc.renderFrame(51).index, 50);

const team = Buffer.alloc(448);
team[0] = 10;
team[1] = 20;
team[2] = 30;
team[336] = 128;
const rink = [];
for (let i = 0; i < 128; i++) rink.push([i, 0, 1]);
const teamColors = pc95.buildTeamPalette(team, rink);
const jerseyAct = fs.readFileSync(path.join(toolsRoot, 'PAL-To-ACT', 'createjerseyShadowfixed.act'));
const rinkAct = fs.readFileSync(path.join(toolsRoot, 'PAL-To-ACT', 'rinkpal.act'));
function actAt(buf, index) {
  return [buf[index * 3], buf[index * 3 + 1], buf[index * 3 + 2]];
}
assert.deepStrictEqual(teamColors[0], actAt(jerseyAct, 0));
assert.deepStrictEqual(teamColors[143], actAt(jerseyAct, 143));
assert.deepStrictEqual(teamColors[144], [40, 80, 120]);
assert.deepStrictEqual(teamColors.game[128], [40, 80, 120]);
assert.deepStrictEqual(teamColors.game[0], actAt(rinkAct, 0));
assert.deepStrictEqual(teamColors.game[251], actAt(rinkAct, 251));
assert.deepStrictEqual(teamColors.game[255], actAt(rinkAct, 255));
assert.strictEqual(pc95.hotspotFor(0).x, -4);
assert.strictEqual(pc95.hotspotFor(0).y, -20);
assert.strictEqual(pc95.frameIsDynamic(1), true);
assert.strictEqual(pc95.frameIsDynamic(394), false);
assert.strictEqual(pc95.frameIsDynamic(406), false);
assert.strictEqual(pc95.frameIsDynamic(407), true);
assert.strictEqual(pc95.frameIsDynamic(650), false);

const pcCatalog = parseFrames(fs.readFileSync(path.join(root, 'data', 'frames95pc.asm'), 'utf8'));
assert.strictEqual(pcCatalog.anims.length, 119);
const pcReady = pcCatalog.anims.find((anim) => anim.name.toLowerCase() === 'spagready');
assert.ok(pcReady.loop);
assert.strictEqual(pcReady.directions[0].steps[0].frame, 407);
const pcSkate = pcCatalog.anims.find((anim) => anim.name.toLowerCase() === 'spaskatewp');
assert.strictEqual(pcSkate.directions[0].steps[0].frame, 2);
assert.strictEqual(pcCatalog.anims[pcCatalog.anims.length - 1].name.toLowerCase(), 'sparefhistick');
assert.ok(!pcCatalog.spfs.some((spf) => spf.name.toLowerCase() === 'spflimit'));
let cursor = 1;
for (const spf of pcCatalog.spfs) {
  assert.strictEqual(spf.start, cursor, spf.name);
  cursor = spf.end + 1;
}
assert.strictEqual(cursor, 1135);
assert.strictEqual(pcCatalog.spfs[0].name, 'SPFskatewp');
assert.strictEqual(pcCatalog.spfs[0].end, 40);
assert.strictEqual(pcCatalog.spfs.find((spf) => spf.name === 'SPFHold').end, 352);
assert.strictEqual(pcCatalog.spfs.find((spf) => spf.name === 'SPFref95').start, 1129);
assert.strictEqual(pcCatalog.spfs.find((spf) => spf.name === 'SPFbenchcheck').group, 'Players');
assert.strictEqual(pcCatalog.spfs.find((spf) => spf.name === 'SPFref').group, 'Other');
assert.ok(pcCatalog.spfs.find((spf) => spf.name === 'SPFskate').blurb.includes('stick raised'));

assert.ok(GAMES.findIndex((game) => game.id === 'nhl94pc') < GAMES.findIndex((game) => game.id === 'nhl95pc'), '94 PC before 95 PC');
assert.ok(GAMES.findIndex((game) => game.id === 'nhl95pc') < GAMES.findIndex((game) => game.id === 'nhl96pc'), '95 PC before 96 PC');
const pcGame = GAMES.find((game) => game.id === 'nhl95pc');
assert.strictEqual(pcGame.kind, 'pc95');
assert.strictEqual(pcGame.paletteKind, 'pc');
assert.strictEqual(pcGame.jerseyRow, 9);
const pc94Game = GAMES.find((game) => game.id === 'nhl94pc');
assert.strictEqual(pc94Game.kind, 'pc94');
assert.strictEqual(pc94Game.frames, 'frames94pc.asm');
const pc94Catalog = parseFrames(fs.readFileSync(path.join(root, 'data', 'frames94pc.asm'), 'utf8'));
assert.strictEqual(pc94Catalog.spfs[0].name, 'SPFskatewp');
assert.strictEqual(pc94Catalog.spfs.find((spf) => spf.name === 'SPFHold').end, 352);
assert.ok(pc94Catalog.spfs.some((spf) => spf.name === 'SPFref'));
assert.ok(pc94Catalog.spfs.some((spf) => spf.name === 'SPFfaceoff'));
assert.ok(!pc94Catalog.spfs.some((spf) => spf.name === 'SPFbenchcheck'));
let pc94cursor = 1;
for (const spf of pc94Catalog.spfs) {
  assert.strictEqual(spf.start, pc94cursor, spf.name);
  pc94cursor = spf.end + 1;
}
assert.strictEqual(pc94cursor, 877);
assert.strictEqual(pc94Catalog.anims.length, 95);
assert.strictEqual(new Set(pc94Catalog.anims.map((a) => a.name)).size, 95);
assert.strictEqual(pc94Catalog.anims[0].name, 'SPAgready');
assert.ok(pc94Catalog.anims.find((a) => a.name === 'SPAgready').loop);
assert.strictEqual(pc94Catalog.anims.find((a) => a.name === 'SPAgready').directions[0].steps[0].frame, 407);
assert.strictEqual(pc94Catalog.anims.find((a) => a.name === 'SPAskate').directions[0].steps[0].frame, 42);
assert.ok(!pc94Catalog.anims.some((a) => a.name === 'SPAgoalie95'));
assert.strictEqual(pc95.frameIsDynamic(1, 'nhl94pc'), true);
assert.strictEqual(pc95.frameIsDynamic(394, 'nhl94pc'), false);
assert.strictEqual(pc95.frameIsDynamic(407, 'nhl94pc'), true);
assert.strictEqual(pc95.frameIsDynamic(650, 'nhl94pc'), false);
assert.strictEqual(pc95.frameIsDynamic(873, 'nhl94pc'), true);
const pc94empty = pc95.openSpriteBundle(Buffer.alloc(0), 'nhl94pc');
assert.strictEqual(pc94empty.numFrames, 876);
assert.strictEqual(pc95.playerFrameCount('nhl94pc'), 876);

const pc96Game = GAMES.find((game) => game.id === 'nhl96pc');
assert.ok(pc96Game);
assert.strictEqual(pc96Game.kind, 'pc96');
assert.strictEqual(pc96Game.platform, 'pc');
assert.strictEqual(pc96Game.frames, 'frames96pc.asm');
assert.strictEqual(pc96Game.source, 'NHL96PC');
const pc96Catalog = parseFrames(fs.readFileSync(path.join(root, 'data', 'frames96pc.asm'), 'utf8'));
assert.ok(pc96Catalog.spfs.length >= 1);
assert.ok(pc96Catalog.anims.length >= 200, '96 PC unk_117A9C SPA table');
assert.ok(pc96Catalog.anims.some((anim) => anim.name === 'SPAskate'));
const spa0009 = pc96Catalog.anims.find((anim) => anim.name === 'SPAskate');
assert.strictEqual(spa0009.directions.length, 8);
assert.strictEqual(spa0009.directions[0].steps[0].frame, 17);
assert.strictEqual(spa0009.uniqueDirections, 8);
assert.strictEqual(pc95.playerFrameCount('nhl96pc'), 3680);
assert.strictEqual(pc95.isSpriteBank({ shapes: [{ tag: 'dbox' }] }, 'ANA.FSH'), false, '96 PC FSH is a picture');
assert.strictEqual(pc95.isSpriteBank({ shapes: [{ tag: '0000' }] }, 'total.ref'), true, 'GAMEART total.ref is the 96 PC player sheet');
assert.strictEqual(pc95.isSpriteBank({ shapes: [{ tag: '0000' }] }, 'fight.ref'), true);
assert.strictEqual(pc95.isSpriteBank({ shapes: [{ tag: '0000' }] }, 'cup.ref'), true);
assert.strictEqual(pc95.isSpriteBank({ shapes: [{ tag: '0000' }] }, 'oldshp.qfs'), true, 'oldshp.qfs is a fallback sheet');
assert.strictEqual(pc95.pcYearOf(['ANA.FSH', 'MENU1.ASF']), 96);
const pc96Files = JSON.parse(fs.readFileSync(path.join(root, 'data', 'pc96-files.json'), 'utf8'));
assert.strictEqual(pc96Files.gameId, 'nhl96pc');
assert.strictEqual(pc96Files.exeSha1, '426fb8c0c80088c6a2c56a9dac50509cb9c24540');
assert.ok(pc96Files.pictures.includes('ANA.FSH'));
assert.ok(pc96Files.pictures.includes('ICE.FSH'));
assert.ok(pc96Files.pictures.includes('SETLOGO.REF'));
assert.ok(!pc96Files.pictures.includes('MIN.FSH'));
assert.ok(pc96Files.songs.includes('MENU1.ASF'));
assert.ok(pc96Files.viv.includes('GAMEART.VIV'));
assert.ok(pc96Files.banks.includes('FRONT1.BNK'));
assert.strictEqual(pc96Files.pictures.length, 181);
assert.strictEqual(pc96Files.songs.length, 65);
const pc96Asf = require('../lib/audio/pc96-asf');
const asfPcm = Buffer.from([0x00, 0x40, 0x7f, 0x80, 0xc0]);
const asfBytes = pc96Asf.encodePcm8(asfPcm, 22050);
assert.ok(pc96Asf.isAsf(asfBytes));
const asfParsed = pc96Asf.parse(asfBytes);
assert.strictEqual(asfParsed.kind, '1sn');
assert.strictEqual(asfParsed.codec, 0);
assert.strictEqual(asfParsed.playable, true);
assert.strictEqual(asfParsed.rate, 22050);
assert.deepStrictEqual(Array.from(asfParsed.pcm), [0x00, 0x40, 0x7f, 0x80, 0xc0]);
const bigf = pc95.encodeBigf([{ name: 'ice.fsh', data: shpiBank }]);
const bigfFiles = pc95.parseBigf(bigf);
assert.ok(bigfFiles);
assert.strictEqual(bigfFiles[0].name, 'ice.fsh');
const pc96Dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pc96-'));
fs.writeFileSync(path.join(pc96Dir, 'ANA.FSH'), shpiBank);
fs.writeFileSync(path.join(pc96Dir, 'ICE.FSH'), shpiBank);
fs.writeFileSync(path.join(pc96Dir, 'MENU1.ASF'), Buffer.from(asfBytes));
fs.writeFileSync(path.join(pc96Dir, 'GAMEART.VIV'), bigf);
const listed96 = pc95.catalogDirectory(pc96Dir);
assert.ok(listed96.images.some((image) => /ANA\.FSH/i.test(image.id) && image.group === 'DATA' && (image.shapeTags || []).length));
assert.ok(!listed96.images.some((image) => /#/.test(image.id)), '96 PC left-nav is one item per FSH, not per SHPI tag');
assert.ok(listed96.images.some((image) => /ice/i.test(image.id)));
assert.ok(listed96.images.some((image) => /ice\.fsh/i.test(image.id) && /GAMEART/i.test(image.id) && /GAMEART/i.test(image.pack || '')));
assert.ok(listed96.audio.songs.some((s) => s.stem === 'MENU1' && s.asf));
assert.ok(pc95.installReady(listed96));
assert.strictEqual(listed96.spriteFiles.length, 0);
assert.strictEqual(openAsset.pcGameIdOf({ ext: 'fsh' }), 'nhl96pc');
assert.strictEqual(openAsset.classify('ANA.FSH', shpiBank).kind, 'pc');
const decoded96 = openAsset.decodeLoose(openAsset.classify('ANA.FSH', shpiBank), { pc95: pc95 });
assert.ok(decoded96);
assert.strictEqual(decoded96.mode, 'image');
assert.strictEqual(decoded96.gameId, 'nhl96pc');
assert.ok(decoded96.parsed.numFrames >= 1);

const c0fb = pc95.encodeC0fb([{ name: 'ice.fsh', data: shpiBank }, { name: 'ANA.FSH', data: shpiBank }]);
assert.strictEqual(pc95.locatebigKind(c0fb), 1);
const c0fbFiles = pc95.parseUnit(c0fb);
assert.ok(c0fbFiles);
assert.strictEqual(c0fbFiles.length, 2);
assert.strictEqual(c0fbFiles[0].name, 'ice.fsh');
assert.ok(!pc95.parseBigf(c0fb), 'C0 FB is not BIGF');
const pc96C0 = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pc96-c0-'));
fs.writeFileSync(path.join(pc96C0, 'GAMEART.VIV'), c0fb);
fs.writeFileSync(path.join(pc96C0, 'MENU1.ASF'), Buffer.from(asfBytes));
const listedC0 = pc95.catalogDirectory(pc96C0);
assert.ok(listedC0.images.some((image) => /ice\.fsh/i.test(image.id) && /GAMEART/i.test(image.id)));
assert.ok(listedC0.images.some((image) => /ANA\.FSH/i.test(image.id) && /GAMEART/i.test(image.id)));
assert.ok(!listedC0.audio.extra.some((rel) => /\.viv$/i.test(rel)), '96 art VIV is not speech');
assert.ok(pc95.installReady(listedC0));
const innerIce = pc95.readPacked('GAMEART.VIV/ice.fsh', (rel) => fs.readFileSync(path.join(pc96C0, rel)));
assert.ok(innerIce);
assert.deepStrictEqual(Array.from(innerIce.subarray(0, 4)), Array.from(shpiBank.subarray(0, 4)));
assert.strictEqual(pc95.pcYearOf(['GAMEART.VIV']), 96);
assert.strictEqual(pc95.pcYearOf(['XBRUCE2.VIV']), 95);

const eacsBytes = pc96Asf.encodeEacsPcm8(asfPcm, 22050);
assert.ok(pc96Asf.isAsf(eacsBytes));
const eacsParsed = pc96Asf.parse(eacsBytes);
assert.strictEqual(eacsParsed.kind, 'eacs');
assert.strictEqual(eacsParsed.codec, 0);
assert.strictEqual(eacsParsed.playable, true);
assert.strictEqual(eacsParsed.rate, 22050);
assert.deepStrictEqual(Array.from(eacsParsed.pcm), [0x00, 0x40, 0x7f, 0x80, 0xc0]);
const voiceSlot = pc96Asf.encodeEacsPcm8(asfPcm, 22050, { voice: 7 });
const voiceParsed = pc96Asf.parse(voiceSlot);
assert.strictEqual(voiceParsed.voice, 7);
assert.strictEqual(voiceParsed.compressed, 0);
assert.strictEqual(voiceParsed.playable, true, 'EACS+0x0B is the voice slot, not a codec');
assert.deepStrictEqual(Array.from(voiceParsed.pcm), [0x00, 0x40, 0x7f, 0x80, 0xc0]);
const adpcmSrc = [];
for (let i = 0; i < 64; i++) adpcmSrc.push(i < 32 ? 12000 : -8000);
const adpcmBytes = pc96Asf.encodeEacsAdpcm(adpcmSrc, 22050, { voice: 3 });
const adpcmParsed = pc96Asf.parse(adpcmBytes);
assert.strictEqual(adpcmParsed.compressed, 2);
assert.strictEqual(adpcmParsed.voice, 3);
assert.strictEqual(adpcmParsed.playable, true, 'EACS+0x0A==2 is EA IMA ADPCM');
assert.strictEqual(adpcmParsed.bytesPerSample, 2);
assert.strictEqual(adpcmBytes[16], 2, 'EACS+8 is bits (2=16-bit), sub_C1051 flag 8');
assert.strictEqual(adpcmBytes[17], 1, 'EACS+9 is channels (1=mono)');
assert.strictEqual(adpcmParsed.channels, 1, '16-bit mono music is not stereo');
const adpcmFloat = pc96Asf.toPlaybackFloat32(adpcmParsed, 1);
assert.strictEqual(adpcmFloat.length, adpcmSrc.length);
const adpcmPeak = Math.max.apply(null, Array.from(adpcmFloat).map((s) => Math.abs(s)));
assert.ok(adpcmPeak > 0.2, 'ADPCM decoder produces audible PCM, peak ' + adpcmPeak);
const roundtrip = pc96Asf.decodeAdpcmMono(pc96Asf.encodeAdpcmMono(adpcmSrc));
assert.strictEqual(roundtrip.length, adpcmSrc.length * 2);
const zeroAdpcm = pc96Asf.parse(pc96Asf.encodeEacsAdpcm([0, 0, 0, 0], 22050));
assert.ok(Array.from(zeroAdpcm.pcm).every((b) => b === 0), 'silent ADPCM decodes to zero');
const stereoSrc = [1000, -1000, 2000, -2000, 500, -500, 0, 0];
const stereoBytes = Buffer.from(pc96Asf.encodeEacsAdpcm(stereoSrc, 22050, { channels: 2, voice: 1 }));
const stereoParsed = pc96Asf.parse(stereoBytes);
assert.strictEqual(stereoBytes[16], 2, 'EACS+8 is bits');
assert.strictEqual(stereoBytes[17], 2, 'EACS+9==2 is stereo (sub_C1051 flag 4)');
assert.strictEqual(stereoParsed.channels, 2);
assert.strictEqual(stereoParsed.playable, true);
const stereoMono = pc96Asf.toPlaybackFloat32(stereoParsed, 1);
assert.strictEqual(stereoMono.length, stereoSrc.length / 2);
assert.strictEqual(stereoBytes.readUInt32LE(0x28), stereoSrc.length / 2, '1SNh IMA block dwOutSize is stereo frames');
const stereoHdr = pc96Asf.parseAsfChunkHeader(stereoBytes.subarray(0x28), true);
assert.ok(stereoHdr && stereoHdr.bytes === 0x14, 'music 1SNh payload starts with 20-byte EA IMA header');
const stereoBody = stereoBytes.subarray(0x28 + 0x14, stereoBytes.length);
const stereoClean = pc96Asf.decodeAdpcmStereo(stereoBody, stereoSrc.length / 2);
assert.deepStrictEqual(Array.from(stereoParsed.pcm), Array.from(stereoClean), 'header is skipped, not decoded as ADPCM');
const stereoNaive = pc96Asf.decodeAdpcmStereo(stereoBytes.subarray(0x28));
assert.notDeepEqual(Array.from(stereoNaive.subarray(0, 16)), Array.from(stereoClean.subarray(0, 16)), 'decoding the IMA header as samples corrupts the start');
const padSrc = [];
for (let i = 0; i < 32; i++) padSrc.push(i & 1 ? 4000 : -4000);
const padClean = Buffer.from(pc96Asf.encodeEacsAdpcm(padSrc, 22050));
const padJunk = Buffer.alloc(padClean.length + 16, 0xff);
padClean.copy(padJunk, 0);
const padParsed = pc96Asf.parse(padJunk);
assert.strictEqual(padParsed.pcm.length, padSrc.length * 2, '1SNh size-0x28 does not decode trailing padding');
const firstHalf = Buffer.from(pc96Asf.encodeAdpcmMono(padSrc.slice(0, 16)));
const secondHalf = Buffer.from(pc96Asf.encodeAdpcmMono(padSrc.slice(16)));
const snd = Buffer.alloc(8 + secondHalf.length);
snd.write('1SNd', 0);
snd.writeUInt32LE(8 + secondHalf.length, 4);
secondHalf.copy(snd, 8);
const splitHead = Buffer.from(pc96Asf.encodeEacsAdpcm(padSrc.slice(0, 16), 22050));
const splitAsf = Buffer.concat([splitHead, snd]);
splitAsf.writeUInt32LE(splitHead.length, 4);
const splitParsed = pc96Asf.parse(splitAsf);
assert.strictEqual(splitParsed.pcm.length, padSrc.length * 2, '1SNh payload then 1SNd size-8');
const sndHdr = Buffer.alloc(0x14 + secondHalf.length);
sndHdr.writeUInt32LE(16, 0);
secondHalf.copy(sndHdr, 0x14);
const sndBlock = Buffer.alloc(8 + sndHdr.length);
sndBlock.write('1SNd', 0);
sndBlock.writeUInt32LE(8 + sndHdr.length, 4);
sndHdr.copy(sndBlock, 8);
const splitHead2 = Buffer.from(pc96Asf.encodeEacsAdpcm(padSrc.slice(0, 16), 22050));
const splitReset = Buffer.concat([splitHead2, sndBlock]);
splitReset.writeUInt32LE(splitHead2.length, 4);
const splitResetParsed = pc96Asf.parse(splitReset);
assert.strictEqual(splitResetParsed.pcm.length, padSrc.length * 2, 'each 1SNd reloads IMA state from its 20-byte header');
const loopTail = Buffer.alloc(12);
loopTail.write('1SNl', 0);
loopTail.writeUInt32LE(12, 4);
loopTail.writeUInt32LE(8, 8);
const loopAsf = Buffer.concat([Buffer.from(stereoBytes), loopTail]);
const loopParsed = pc96Asf.parse(loopAsf);
assert.strictEqual(loopParsed.loop, true, '1SNl marks a loop');
assert.strictEqual(loopParsed.loopStart, 8, '1SNl+8 is the loop jump in samples');
assert.strictEqual(loopParsed.pcm.length, stereoParsed.pcm.length, '1SNl is not decoded as audio');

const qda = Buffer.alloc(4 * 26 + 26 * 4);
for (let i = 0; i < 26; i++) {
  const rec = 4 * 26 + i * 4;
  qda.writeUInt32LE(rec, i * 4);
  qda[rec] = 1;
  qda[rec + 1] = 10 + i;
  qda[rec + 2] = 20;
  qda[rec + 3] = 30;
}
assert.ok(pc95.looksLikeQda(qda));
const qdaPal = pc95.paletteFromQda(qda, 0, rink);
assert.ok(qdaPal);
assert.deepStrictEqual(qdaPal[128], [40, 80, 120]);
const pc96Qda = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pc96-qda-'));
fs.writeFileSync(path.join(pc96Qda, 'ANA.FSH'), shpiBank);
fs.writeFileSync(path.join(pc96Qda, 'teampal.qda'), qda);
fs.writeFileSync(path.join(pc96Qda, 'MENU1.ASF'), Buffer.from(asfBytes));
const listedQda = pc95.catalogDirectory(pc96Qda);
assert.ok(listedQda.paletteNames.includes('anah.pal'));
assert.ok(listedQda.paletteNames.includes('dalh.pal'));
assert.ok(!listedQda.paletteNames.includes('minh.pal'));
assert.ok(listedQda.hasHome);
assert.strictEqual(listedQda.awayFile.toLowerCase(), 'teampal.qda');
const qdaColors = pc95.teamPaletteColors('anah.pal', qda, rink);
assert.ok(qdaColors);
assert.deepStrictEqual(qdaColors[128], [40, 80, 120]);
const bosQda = pc95.teamPaletteColors('bosh.pal', qda, rink);
assert.ok(bosQda);
assert.deepStrictEqual(bosQda[128], [44, 80, 120], '96 QDA uses TEAMS_96 order, not 94/95');

function paletteShape(type, count, fill, extra) {
  const elem = type === 0x24 ? 2 : 3;
  const buf = Buffer.alloc(16 + count * elem + (extra || 0));
  buf[0] = type;
  buf.writeUInt16LE(count, 2);
  buf.writeUInt16LE(1, 6);
  for (let i = 0; i < count; i++) {
    if (type === 0x24) buf.writeUInt16LE(fill, 16 + i * 2);
    else {
      buf[16 + i * 3] = fill[0];
      buf[16 + i * 3 + 1] = fill[1];
      buf[16 + i * 3 + 2] = fill[2];
    }
  }
  if (extra) buf.fill(0xff, 16 + count * elem);
  return buf;
}
const pal22 = paletteShape(0x22, 32, [10, 20, 30], 90);
const pal22Colors = pc95.decodeEaPalette(pal22);
assert.deepStrictEqual(pal22Colors[0], [40, 80, 120], 'type 0x22 uses declared count, not trailing garbage');
const pal24 = paletteShape(0x24, 4, (31 << 10) | (31 << 5));
const pal24Colors = pc95.decodeEaPalette(pal24);
assert.deepStrictEqual(pal24Colors[0], [248, 248, 0]);
const palTagBank = Buffer.from(shapeBank('0000', pal22));
palTagBank.write('SHPI', 0);
const palOpened = pc95.parseShapeBank(palTagBank);
assert.ok(!palOpened.palette, 'type 0x22 without a pal* / ! tag is not a palette');
const taggedPalBank = Buffer.from(shapeBank('!pal', pal22));
taggedPalBank.write('SHPI', 0);
const taggedPalOpened = pc95.parseShapeBank(taggedPalBank);
assert.ok(taggedPalOpened.palette, '!pal tag is a palette');
assert.strictEqual(taggedPalOpened.shapes.length, 0);
assert.deepStrictEqual(taggedPalOpened.palette[0], [40, 80, 120]);
assert.strictEqual(pc95.PAL_DONOR_96.ICE, 'RINKPAL');
assert.ok(pc95.isPaletteTag('!pal'));
assert.ok(pc95.isPaletteTag('!anh'));
assert.ok(!pc95.isPaletteTag('0000'));
assert.ok(!pc95.isPaletteTag('a000'));
const pc96PalDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pc96-pal-'));
fs.writeFileSync(path.join(pc96PalDir, 'ANA.FSH'), shpiBank);
fs.writeFileSync(path.join(pc96PalDir, 'ICE.FSH'), shpiBank);
fs.writeFileSync(path.join(pc96PalDir, 'PAL.FSH'), palTagBank);
fs.writeFileSync(path.join(pc96PalDir, 'rinkpal.qfs'), palTagBank);
const listedPal = pc95.catalogDirectory(pc96PalDir);
assert.match(listedPal.rinkFile, /rinkpal/i, 'EXE loads rinkpal.qfs, not PAL.FSH');
const iceImg = listedPal.images.find((image) => /^ICE\.FSH/i.test(String(image.id).split('#')[0]));
assert.ok(iceImg && /rinkpal/i.test(iceImg.palette), 'ICE.FSH borrows rinkpal');

function shapeBankMany(entries) {
  const header = 16 + entries.length * 8;
  let size = header;
  for (const entry of entries) size += entry.data.length;
  const bank = Buffer.alloc(size);
  bank.write('SHPI', 0);
  bank.writeUInt32LE(size, 4);
  bank.writeUInt32LE(entries.length, 8);
  bank.write('G354', 12);
  let off = header;
  for (let i = 0; i < entries.length; i++) {
    const tag = String(entries[i].tag || '').slice(0, 4).padEnd(4, '\0');
    bank.write(tag, 16 + i * 8, 4, 'ascii');
    bank.writeUInt32LE(off, 20 + i * 8);
    entries[i].data.copy(bank, off);
    off += entries[i].data.length;
  }
  return bank;
}
function rgbPal(tag, rgb) {
  return { tag: tag, data: paletteShape(0x22, 32, rgb) };
}
function rawPic(pixels) {
  return Buffer.concat([spitHeader(123, 2, 2, 0, 0, 0, 0), Buffer.from(pixels)]);
}
const wrongPal = paletteShape(0x22, 32, [60, 0, 0]);
const bannerPal = paletteShape(0x22, 32, [50, 40, 0]);
const newpalQfs = shapeBankMany([
  rgbPal('!anh', [0, 50, 0]),
  rgbPal('!bsh', [0, 0, 50])
]);
const iceLogoFsh = shapeBankMany([
  { tag: '!pal', data: wrongPal },
  { tag: 'icel', data: rawPic([0, 0, 0, 0]) }
]);
const awardsBos = shapeBankMany([
  { tag: '!pal', data: wrongPal },
  { tag: 'BOS', data: rawPic([0, 0, 0, 0]) }
]);
const calnd00 = shapeBankMany([
  { tag: '!pal', data: paletteShape(0x22, 32, [30, 50, 90]) },
  { tag: 'bkgd', data: rawPic([1, 1, 1, 1]) }
]);
const calbutt = shapeBankMany([
  { tag: '!pal', data: paletteShape(0x22, 32, [10, 10, 10]) },
  { tag: 'DK00', data: rawPic([0, 0, 0, 0]) },
  { tag: 'LFDK', data: rawPic([0, 0, 0, 0]) }
]);
const pntFsh = shapeBankMany([
  rgbPal('!lgo', [15, 35, 70])
]);
const introFsh = shapeBankMany([
  rgbPal('!pl0', [10, 20, 40]),
  rgbPal('!pl1', [40, 10, 0]),
  { tag: 'bkgd', data: rawPic([0, 0, 0, 0]) },
  { tag: 'nhll', data: rawPic([0, 0, 0, 0]) },
  { tag: 'nhlp', data: rawPic([0, 0, 0, 0]) }
]);
const bannerFsh = shapeBankMany([
  { tag: '!pal', data: bannerPal },
  { tag: 'a000', data: rawPic([0, 0, 0, 0]) }
]);
const oldshp = shapeBankMany([
  { tag: '0000', data: rawPic([1, 2, 3, 4]) },
  { tag: '0001', data: rawPic([5, 6, 7, 8]) }
]);
const pc96Tree = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pc96-tree-'));
fs.mkdirSync(path.join(pc96Tree, 'DATA'));
fs.mkdirSync(path.join(pc96Tree, 'GERMAN'));
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'newpal.qfs'), newpalQfs);
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'rinkpal.qfs'), taggedPalBank);
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'oldshp.qfs'), oldshp);
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'ICELOGO.VIV'), pc95.encodeC0fb([{ name: 'ANA.FSH', data: iceLogoFsh }]));
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'AWARDS.VIV'), pc95.encodeC0fb([{ name: 'BOS.FSH', data: awardsBos }]));
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'CALENDAR.VIV'), pc95.encodeC0fb([
  { name: 'CALND00.FSH', data: calnd00 },
  { name: 'CALBUTT.FSH', data: calbutt }
]));
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'PNT.FSH'), pntFsh);
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'BASEFILE.VIV'), pc95.encodeC0fb([{ name: 'intro.fsh', data: introFsh }]));
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'INTRO.VIV'), pc95.encodeC0fb([{ name: 'intro.fsh', data: introFsh }]));
const totalRef = shapeBankMany([
  { tag: '0000', data: rawPic([1, 2, 3, 4]) },
  { tag: '0001', data: rawPic([5, 6, 7, 8]) }
]);
const fightRef = shapeBankMany([
  { tag: '0000', data: rawPic([9, 10, 11, 12]) }
]);
const cupRef = shapeBankMany([
  { tag: '0000', data: rawPic([13, 14, 15, 16]) }
]);
const setlogoRef = shapeBankMany([
  { tag: 'LANA', data: rawPic([0, 0, 0, 0]) },
  { tag: 'LBOS', data: rawPic([0, 0, 0, 0]) },
  { tag: 'LPIT', data: rawPic([0, 0, 0, 0]) }
]);
fs.writeFileSync(path.join(pc96Tree, 'GERMAN', 'GAMEART.VIV'), pc95.encodeC0fb([
  { name: 'ice.fsh', data: shpiBank },
  { name: 'total.ref', data: shapeBankMany([{ tag: '0000', data: rawPic([99, 99, 99, 99]) }]) }
]));
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'GAMEART.VIV'), pc95.encodeC0fb([
  { name: 'a0000000.fsh', data: bannerFsh },
  { name: 'h0000000.fsh', data: bannerFsh },
  { name: 'total.ref', data: totalRef },
  { name: 'fight.ref', data: fightRef },
  { name: 'cup.ref', data: cupRef },
  { name: 'newpal.qfs', data: newpalQfs },
  { name: 'setlogo.ref', data: setlogoRef }
]));
const arenaIce = shapeBankMany([
  { tag: '!pal', data: wrongPal },
  { tag: 'ice', data: rawPic([4, 4, 4, 4]) }
]);
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'ARENAART.VIV'), pc95.encodeC0fb([
  { name: 'board.fsh', data: arenaIce }
]));
fs.writeFileSync(path.join(pc96Tree, 'DATA', 'MENU1.ASF'), Buffer.from(asfBytes));
const listedTree = pc95.catalogDirectory(pc96Tree);
assert.ok(listedTree.spriteFiles.every((rel) => !/oldshp/i.test(rel)), 'refs replace oldshp as the player sheet');
assert.ok(listedTree.spriteFiles.some((rel) => /total\.ref$/i.test(rel) && /DATA/i.test(rel)));
assert.ok(!listedTree.spriteFiles.some((rel) => /GERMAN/i.test(rel)), 'DATA total.ref wins over GERMAN');
assert.ok(listedTree.spriteFiles.some((rel) => /fight\.ref$/i.test(rel)));
assert.ok(listedTree.spriteFiles.some((rel) => /cup\.ref$/i.test(rel)));
assert.ok(/newpal/i.test(listedTree.homeFile) && /GAMEART\.VIV/i.test(listedTree.homeFile), 'jersey pals are GAMEART.VIV/newpal.qfs');
assert.ok(/newpal/i.test(listedTree.awayFile));
const jersey = pc95.teamPaletteColors('anah.pal', pc95.readPacked(listedTree.homeFile, (p) => fs.readFileSync(path.join(pc96Tree, p))));
assert.ok(jersey);
assert.deepStrictEqual(jersey[0], [0, 200, 0]);
const pc96Parts = pc95.spriteBankFiles(listedTree, 'sprites').map((rel) => ({
  name: rel,
  data: pc95.readPacked(rel, (p) => fs.readFileSync(path.join(pc96Tree, p)))
})).filter((part) => part.data);
const pc96Sheet = pc95.openSpriteBundle(pc95.encodeBundle(pc96Parts), 'nhl96pc');
assert.ok(pc96Sheet.numFrames >= 2);
assert.deepStrictEqual(Array.from(pc96Sheet.renderFrame(1).pixels), [1, 2, 3, 4]);
assert.deepStrictEqual(Array.from(pc96Sheet.renderFrame(3).pixels), [9, 10, 11, 12], 'fight.ref follows total.ref');
assert.strictEqual(pc96Sheet.numFrames, 3, '96 PC player sheet is total+fight, not 3680 empty frames');
const fightSheet = pc95.buildSpriteBank(
  pc95.spriteBankFiles(listedTree, 'fight').map((rel) => ({
    name: rel,
    data: pc95.readPacked(rel, (p) => fs.readFileSync(path.join(pc96Tree, p)))
  })).filter((part) => part.data),
  'players',
  'nhl96pc'
);
assert.deepStrictEqual(Array.from(fightSheet.renderFrame(1).pixels), [9, 10, 11, 12]);
const cupSheet = pc95.buildSpriteBank(
  pc95.spriteBankFiles(listedTree, 'cup').map((rel) => ({
    name: rel,
    data: pc95.readPacked(rel, (p) => fs.readFileSync(path.join(pc96Tree, p)))
  })).filter((part) => part.data),
  'players',
  'nhl96pc'
);
assert.deepStrictEqual(Array.from(cupSheet.renderFrame(1).pixels), [13, 14, 15, 16]);
const folders = new Set(listedTree.images.map((image) => image.group));
assert.ok(folders.has('DATA') && folders.has('GERMAN'));
assert.ok(listedTree.images.every((image) => image.group === 'DATA' || image.group === 'GERMAN'));
assert.ok(listedTree.images.some((image) => image.pack === 'ICELOGO.VIV' && (image.shapeTags || []).includes('icel')));
assert.ok(listedTree.images.some((image) => image.pack === 'CALENDAR.VIV' && (image.shapeTags || []).includes('bkgd')));
assert.ok(listedTree.images.some((image) => image.pack === 'CALENDAR.VIV' && (image.shapeTags || []).includes('DK00')));
assert.ok(listedTree.images.some((image) => image.pack === 'GAMEART.VIV' && image.folder === 'GERMAN'));
assert.ok(listedTree.images.some((image) => (image.shapeTags || []).includes('a000') && /a0000000/i.test(image.id)));
const nhlpa = listedTree.images.find((image) => /BASEFILE/i.test(image.id) && (image.shapeTags || []).includes('nhlp'));
assert.ok(nhlpa);
assert.match(nhlpa.label, /intro/i);
const introOther = listedTree.images.find((image) => /BASEFILE/i.test(image.id) && (image.shapeTags || []).includes('bkgd'));
assert.ok(introOther);
assert.strictEqual(introOther.id, nhlpa.id, 'intro.fsh tags share one left-nav item');
const introVivNhlp = listedTree.images.find((image) => /INTRO\.VIV/i.test(image.id) && (image.shapeTags || []).includes('nhlp'));
assert.ok(introVivNhlp);
assert.notStrictEqual(introVivNhlp.paletteTag, '!pl1');
const iceLogo = listedTree.images.find((image) => image.pack === 'ICELOGO.VIV' && (image.shapeTags || []).includes('icel'));
assert.ok(iceLogo);
assert.ok(!/newpal/i.test(iceLogo.palette || ''), 'ICELOGO keeps in-file !pal');
const awardsLogo = listedTree.images.find((image) => image.pack === 'AWARDS.VIV' && (image.shapeTags || []).includes('BOS'));
assert.ok(awardsLogo && /newpal/i.test(awardsLogo.palette));
assert.strictEqual(awardsLogo.paletteTag, '!bsh');
const calBg = listedTree.images.find((image) => image.pack === 'CALENDAR.VIV' && (image.shapeTags || []).includes('bkgd'));
assert.ok(calBg);
assert.ok(!/newpal/i.test(calBg.palette || ''), 'CALNDxx month background uses in-file !pal');
const calDk = listedTree.images.find((image) => image.pack === 'CALENDAR.VIV' && (image.shapeTags || []).includes('DK00'));
assert.ok(calDk);
assert.ok(!/newpal/i.test(calDk.palette || ''), 'CALBUTT.FSH DK tags are chrome, not newpal');
const bannerImg = listedTree.images.find((image) => (image.shapeTags || []).includes('a000'));
assert.ok(bannerImg);
assert.ok(!/newpal/i.test(bannerImg.palette || ''), 'banners keep in-file pal');
function readTree(rel) {
  const packed = pc95.splitVivPath(rel);
  if (packed) return pc95.readPacked(rel, (name) => fs.readFileSync(path.join(pc96Tree, name)));
  return fs.readFileSync(path.join(pc96Tree, rel));
}
function color0(image, tag) {
  const bytes = readTree(image.files[0]);
  const donor = image.palette ? fs.readFileSync(path.join(pc96Tree, image.palette)) : null;
  const opened = pc95.openImageParts([{ name: image.files[0], data: bytes }], donor, {
    shapeTag: tag || image.shapeTag || '',
    paletteTag: image.paletteTag,
    rel: image.files[0]
  });
  return opened.renderFrame(1).colors[0];
}
assert.deepStrictEqual(color0(iceLogo, 'icel'), [240, 0, 0], 'ICELOGO uses in-file !pal, not newpal');
assert.deepStrictEqual(color0(awardsLogo, 'BOS'), [0, 0, 200], 'AWARDS team logo uses newpal !bsh');
assert.notDeepStrictEqual(color0(calBg, 'bkgd'), [0, 200, 0], 'calendar BG does not take newpal');
assert.deepStrictEqual(color0(nhlpa, 'nhlp'), [160, 40, 0], 'BASEFILE intro nhlp uses !pl1');
assert.deepStrictEqual(color0(introOther, 'bkgd'), [40, 80, 160], 'BASEFILE intro bkgd uses !pl0');
assert.deepStrictEqual(color0(bannerImg, 'a000'), [200, 160, 0], 'banner uses in-file !pal');
const setlogo = listedTree.images.find((image) => /setlogo\.ref$/i.test(image.id));
assert.ok(setlogo);
assert.strictEqual(setlogo.label, 'setlogo.ref');
assert.deepStrictEqual(setlogo.shapeTags.slice().sort(), ['LANA', 'LBOS', 'LPIT']);
assert.ok(listedTree.images.filter((image) => /setlogo/i.test(image.id)).length === 1, 'setlogo.ref is one left-nav item');
assert.match(String(setlogo.palette || ''), /PNT/i, 'calendar cell logos are SETLOGO.REF with PNT.FSH');
assert.strictEqual(setlogo.paletteTag, '!lgo');
assert.deepStrictEqual(color0(setlogo, 'LPIT'), [15, 35, 70], 'SETLOGO uses PNT.FSH !lgo, not newpal');
const arenaBoard = listedTree.images.find((image) => /ARENAART/i.test(image.pack || '') && /board/i.test(image.id));
assert.ok(arenaBoard && /rinkpal/i.test(arenaBoard.palette || ''), 'ARENAART borrows rinkpal.qfs');
assert.deepStrictEqual(color0(arenaBoard, 'ice'), [40, 80, 120], 'ARENAART uses rinkpal, not in-file !pal');
const packedPic = pc95.encodeRefPack(rawPic([7, 8, 9, 10]));
assert.ok(pc95.isRefPack(packedPic));
assert.deepStrictEqual(Array.from(pc95.decompressRefPack(packedPic)), Array.from(rawPic([7, 8, 9, 10])));
const packedRef = shapeBankMany([{ tag: '0000', data: Buffer.from(packedPic) }]);
const packedOpened = pc95.openBytes(packedRef);
assert.ok(packedOpened && packedOpened.shapes.length === 1);
assert.deepStrictEqual(Array.from(packedOpened.shapes[0].pixels), [7, 8, 9, 10]);
const packedRefBank = pc95.buildSpriteBank([{ name: 'DATA/GAMEART.VIV/total.ref', data: packedRef }], 'players', 'nhl96pc');
assert.strictEqual(packedRefBank.numFrames, 1, '96 PC REF bank grows from decoded shapes');
assert.deepStrictEqual(Array.from(packedRefBank.renderFrame(1).pixels), [7, 8, 9, 10]);
const packedRaw = Buffer.concat([
  spitHeader(0x7F, 2, 2, 0, 0, 0, 0),
  Buffer.from(pc95.encodeRefPack(Buffer.from([11, 12, 13, 14])))
]);
const packedRawOpened = pc95.decodeShape(packedRaw);
assert.deepStrictEqual(Array.from(packedRawOpened.pixels), [11, 12, 13, 14], '10 FB after the 16-byte header is raw pixels, not SPIT RLE');
const copyRef = Buffer.concat([
  Buffer.from('Copyright Electronic Arts\0'),
  pc95.encodeRefPack(shapeBankMany([{ tag: '0000', data: rawPic([21, 22, 23, 24]) }]))
]);
const copyOpened = pc95.openBytes(copyRef);
assert.ok(copyOpened && copyOpened.shapes.length === 1);
assert.deepStrictEqual(Array.from(copyOpened.shapes[0].pixels), [21, 22, 23, 24], 'sub_AF85C skips Copyright before 10 FB');
assert.ok(viewerJs.includes("['SHPI tags'"));
assert.ok(viewerJs.includes('item.step.tag'));
assert.ok(viewerJs.includes('imagePackAuto'));
assert.ok(!/if \(sel && sel\.pack\) state\.openGroups\.add\(packKeyOf\(sel\)\);/.test(viewerJs));

const iso9660 = require('../lib/iso9660');
const iso96 = iso9660.encode([
  { name: 'GAMEART.VIV', data: c0fb },
  { name: 'MENU1.ASF', data: asfBytes },
  { name: 'ANA.FSH', data: shpiBank }
]);
assert.ok(iso9660.isIso(iso96));
assert.strictEqual(openAsset.classify('nhl96.iso', iso96).kind, 'iso');
const opened96 = iso9660.open(iso96);
assert.ok(opened96);
assert.ok(opened96.names().some((name) => /GAMEART\.VIV$/i.test(name)));
assert.strictEqual(pc95.pcYearOf(opened96.names()), 96);
assert.ok(opened96.has('ana.fsh'));
assert.deepStrictEqual(Array.from(opened96.read('ANA.FSH').subarray(0, 4)), Array.from(shpiBank.subarray(0, 4)));
const listedIso96 = pc95.catalogFromPaths(opened96.names(), (rel) => opened96.read(rel));
assert.ok(listedIso96.images.some((image) => /ANA\.FSH/i.test(image.id)));
assert.ok(listedIso96.audio.songs.some((s) => s.stem === 'MENU1' && s.asf));
const iso95 = iso9660.encode([
  { name: 'HOMEPALS.BIN', data: Buffer.alloc(448) },
  { name: '000_049.PPV', data: shpiBank },
  { name: 'ADTITLE.KMS', data: Buffer.from('kms') }
]);
const opened95 = iso9660.open(iso95);
assert.ok(opened95);
assert.strictEqual(pc95.pcYearOf(opened95.names()), 95);
assert.ok(opened95.has('000_049.PPV'));
assert.ok(opened95.read('adtitle.kms'));

const gfx94 = gfxPakBank(0, 3, rawSpit);
assert.ok(pc95.isGfxPakPack(gfx94));
const gfx94opened = pc95.openBytes(gfx94);
assert.strictEqual(gfx94opened.shapes.length, 3);
assert.strictEqual(gfx94opened.shapes[1].tag, '0001');
assert.deepStrictEqual(Array.from(gfx94opened.shapes[0].pixels), [1, 2, 3, 4]);
const gfx94sheet = pc95.openSpriteBundle(gfxPakBank(0, 2, rawSpit), 'nhl94pc');
assert.deepStrictEqual(Array.from(gfx94sheet.renderFrame(1).pixels), [1, 2, 3, 4]);
assert.deepStrictEqual(Array.from(gfx94sheet.renderFrame(2).pixels), [1, 2, 3, 4]);
const retail94Dirs = [
  process.env.NHL_PC94_DIR,
  path.join(root, 'pc94'),
  path.join(root, 'EA-NHL-Tools', 'Sprite-Viewer', 'pc94'),
  '/tmp/nhl94pc-src/lst/game'
].filter((dir) => dir && fs.existsSync(path.join(dir, '000_049.PPV')));
if (retail94Dirs.length) {
  const retailOpened = pc95.openBytes(fs.readFileSync(path.join(retail94Dirs[0], '000_049.PPV')));
  assert.strictEqual(retailOpened.shapes.length, 50);
  assert.strictEqual(retailOpened.shapes[0].width, 16);
  assert.strictEqual(retailOpened.shapes[0].height, 32);
}
assert.strictEqual(pc95.playerFrameCount('nhl95pc'), 1134);
assert.strictEqual(pc95.playerFrameCount('nhl96pc'), 3680);
assert.strictEqual(defaultPaletteFile(['bosh.pal', 'bufh.pal', 'bufv.pal']), 'bufh.pal');

const pcDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pc95-'));
fs.mkdirSync(path.join(pcDir, 'sprites'));
fs.writeFileSync(path.join(pcDir, 'sprites', '000'), rawSpit);
fs.writeFileSync(path.join(pcDir, 'LOGO.QFS'), packedBank);
fs.writeFileSync(path.join(pcDir, '000_049.PPV'), shapeBank('0000', rawSpit));
fs.writeFileSync(path.join(pcDir, '050_099.PPV'), shapeBank('0055', rawSpit));
fs.writeFileSync(path.join(pcDir, 'F000_049.PPV'), shapeBank('0000', rawSpit));
fs.writeFileSync(path.join(pcDir, 'F050_099.PPV'), shapeBank('0050', rawSpit));
fs.writeFileSync(path.join(pcDir, 'CREDIT00.QFS'), packedBank);
fs.writeFileSync(path.join(pcDir, 'CREDIT01.QFS'), shapeBank('0001', rawSpit));
fs.writeFileSync(path.join(pcDir, 'JERBUFH.QFS'), packedBank);
const home = Buffer.alloc(28 * 448);
home.set(team, 448);
fs.writeFileSync(path.join(pcDir, 'HOMEPALS.BIN'), home);
const listed = pc95.catalogDirectory(pcDir);
assert.deepStrictEqual(listed.spriteFiles, ['000_049.PPV', 'sprites/000', '050_099.PPV']);
assert.deepStrictEqual(listed.rinkFiles, ['F000_049.PPV', 'F050_099.PPV']);
const credits = listed.images.find((image) => image.label === 'Credits');
assert.ok(credits);
assert.deepStrictEqual(credits.files, ['CREDIT00.QFS', 'CREDIT01.QFS']);
assert.strictEqual(credits.palette, '');
const buffalo = listed.images.find((image) => image.id === 'JERBUFH.QFS');
assert.strictEqual(buffalo.label, 'Buffalo home jersey');
assert.strictEqual(buffalo.group, 'Jerseys');
assert.ok(listed.images.some((image) => image.id === 'LOGO.QFS'));
const joined = pc95.openImageParts([
  { name: 'CREDIT00.QFS', data: fs.readFileSync(path.join(pcDir, 'CREDIT00.QFS')) },
  { name: 'CREDIT01.QFS', data: fs.readFileSync(path.join(pcDir, 'CREDIT01.QFS')) }
]);
assert.strictEqual(joined.numFrames, 2);
if (fs.existsSync('/tmp/nhl95all/EMBBOS.QFS')) {
  const live = pc95.catalogDirectory('/tmp/nhl95all');
  const bos = live.images.find((image) => /EMBBOS/i.test(image.id));
  assert.ok(bos && /EMBPAL\.QFS$/i.test(bos.palette));
  const goal = live.images.find((image) => /GOAL\.PPV$/i.test(image.id));
  assert.strictEqual(goal.group, 'Jumbotron');
  const titles = live.images.find((image) => /CTTITLE\.QFS$/i.test(image.id));
  assert.ok(titles && /CTBKGD\.QFS$/i.test(titles.palette));
  const bar = live.images.find((image) => /PSTATBAR\.QFS$/i.test(image.id));
  assert.ok(bar && /PREZ2\.QFS$/i.test(bar.palette));
  const desk = live.images.find((image) => /EADESK0/i.test(image.id));
  const parts = desk.files.map((rel) => ({
    name: rel,
    data: fs.readFileSync(path.join('/tmp/nhl95all', rel))
  }));
  const opened = pc95.openImageParts(parts);
  assert.ok(opened.numFrames >= 3);
  assert.notDeepStrictEqual(opened.renderFrame(1).colors[1], opened.renderFrame(2).colors[1]);
}
assert.strictEqual(joined.renderFrame(2).tag, '0001');
assert.strictEqual(listed.hasHome, true);
assert.ok(listed.paletteNames.includes('bufh.pal'));
assert.ok(!listed.paletteNames.includes('bufv.pal'));

console.log('catalog', catalog.spfs.length, 'SPF groups,', catalog.anims.length, 'SPA animations');
console.log('banks', {
  sprites: spritesAnim.numFrames,
  puck: puckAnim.numFrames,
  zam: zamAnim.numFrames,
  crowd: crowdAnim.numFrames
});
console.log('parse-frames and small ANIM banks match ANIM-To-BMP');

const nhl92Audio = audio.genesis.buildCatalog('nhl92');
assert.ok(nhl92Audio);
assert.strictEqual(nhl92Audio.playback, true);
assert.strictEqual(nhl92Audio.entries.filter((e) => e.type === 'fm-song').length, 6);
assert.strictEqual(nhl92Audio.entries.filter((e) => e.type === 'fm-sfx').length, 17);
const fmtune0 = nhl92Audio.entries.find((e) => e.id === 'fmtune-0');
assert.ok(fmtune0 && fmtune0.playable);
const { loadMerged } = require('../lib/audio/parse-sound-asm');
const disasm93 = '/tmp/NHLPA93Genesis';
const disasm94 = '/tmp/NHL94Genesis';
if (fs.existsSync(path.join(disasm93, 'src/sound93.asm'))) {
  const merged93 = loadMerged(
    'nhlpa93',
    path.join(disasm93, 'src/sound93.asm'),
    path.join(disasm93, 'tools/extractAssets93.js')
  );
  assert.strictEqual(merged93.streams.length, 56);
}
if (fs.existsSync(path.join(disasm94, 'src/sound94.asm'))) {
  const merged94 = loadMerged(
    'nhl94',
    path.join(disasm94, 'src/sound94.asm'),
    path.join(disasm94, 'tools/extractAssets94.js')
  );
  assert.strictEqual(merged94.streams.length, 123);
}

const nhlpa93Audio = audio.genesis.buildCatalog('nhlpa93');
assert.strictEqual(nhlpa93Audio.playback, true);
assert.strictEqual(nhlpa93Audio.streamDriver, 'event-93');
assert.strictEqual(nhlpa93Audio.entries.filter((e) => e.type === 'fm-stream').length, 56);

const nhl94Audio = audio.genesis.buildCatalog('nhl94');
assert.strictEqual(nhl94Audio.playback, true);
assert.strictEqual(nhl94Audio.streamDriver, 'event-94');
assert.strictEqual(nhl94Audio.entries.filter((e) => e.type === 'fm-stream').length, 123);
assert.ok(nhl94Audio.entries.some((e) => e.group === 'Music — Team'));
assert.ok(nhl94Audio.entries.some((e) => e.group === 'Music — Shared'));
const nhl96Audio = audio.loadCatalog('nhl96');
assert.strictEqual(nhl96Audio.gameId, 'nhl96');
assert.strictEqual(nhl96Audio.playback, true);
assert.ok(nhl96Audio.entries.some((e) => e.id === 'hockey-snd' && e.start === 0x24486 && e.end === 0x88a18));
assert.ok(nhl96Audio.entries.filter((e) => e.type === 'sfx').length >= 40);
const harness95 = require('../lib/audio/nhl95-68k-harness');
assert.strictEqual(harness95.ADDR.SoundCmd, 0x676d8);
assert.strictEqual(harness95.nhl96.ADDR.SoundCmd, 0x8839e);
assert.strictEqual(harness95.nhl96.SEGMENT[0], 0x24486);
assert.strictEqual(harness95.nhl96.ADDR.SoundBanks, 0x27026);
assert.ok(fs.existsSync(path.join(root, 'data', 'fixtures', 'nhl96-sound-slice.bin')));
assert.strictEqual(fs.statSync(path.join(root, 'data', 'fixtures', 'nhl96-sound-slice.bin')).size, 0x88a18 - 0x24486);
const catalogPath = audio.catalogPath('nhl92');
assert.ok(fs.existsSync(catalogPath));
const onDisk = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
assert.strictEqual(onDisk.entries.length, nhl92Audio.entries.length);
assert.ok(onDisk.previewMeta && onDisk.previewMeta.fmtuneTable === 0x10294);

const { scanGenesisAudio } = require('../lib/audio/genesis-scan');
const audioRom = retail92
  || romIf(path.join(root, 'EA-NHL-Tools', 'NHL92FMTunes-To-MIDI', 'nhl92retail.bin'));
const previewRender = require('../lib/audio/preview-render');
const nhl92Z80 = require('../lib/audio/nhl92-z80');
const z80Machine = require('../lib/audio/z80-machine');
const soundSystem = require('../lib/audio/nhl92-sound-system');
const soundFixture = require('../lib/audio/nhl92-sound-fixture');

const fixtureRom = soundFixture.resolveRom(null);
assert.ok(fixtureRom && fixtureRom.length >= 0x11800, 'bundled sound fixture should load in Node');

if (audioRom) {
  const rom = audioRom;
  const blob = nhl92Z80.extractProgram(rom);
  assert.ok(blob);
  assert.strictEqual(blob[0], 0xc3);
  const machine = z80Machine.create();
  machine.loadProgram(blob, 0);
  const boot = machine.runInstructions(3000);
  assert.ok(boot.instructions > 200, 'NHL Z80 program should run many instructions');
  const sys = soundSystem.create(rom);
  sys.initialZ80();
  sys.initTune(1);
  const tick = sys.tick();
  assert.ok(tick.snapshot.instructions > 0);
  const scan = scanGenesisAudio(rom, audio.genesis.gameMeta('nhl92'));
  assert.ok(scan.fmtune && scan.fmtune.fmtuneTable === 0x10294);
  assert.ok(scan.fmtune.fmtuneTracks >= 5);
  const title = nhl92Audio.entries.find((e) => e.id === 'fmtune-0');
  const schedule = audio.genesis.previewEntry(rom, title, audio.genesis.previewMetaFromGame(audio.genesis.gameMeta('nhl92')));
  assert.ok(schedule && schedule.events.length > 4, 'title track should emit notes');
  assert.ok(schedule.duration > 0.5);
  const titleTrack = nhl92Audio.entries.find((e) => e.id === 'fmtune-1');
  const titleSched = audio.genesis.previewEntry(rom, titleTrack, audio.genesis.previewMetaFromGame(audio.genesis.gameMeta('nhl92')));
  assert.ok(titleSched && titleSched.events.length > 80, 'NHL 92 title should parse many notes');
  assert.ok(titleSched.events.every((e) => e.midi >= 20), 'title notes should be in audible range');
  const poTrack = nhl92Audio.entries.find((e) => e.id === 'fmtune-4');
  const t0 = Date.now();
  const poSched = audio.genesis.previewEntry(rom, poTrack, audio.genesis.previewMetaFromGame(audio.genesis.gameMeta('nhl92')));
  assert.ok(Date.now() - t0 < 3000, 'SngPO preview should not hang');
  assert.ok(poSched && poSched.events.length > 10, 'SngPO should emit notes');
  const titleRender = previewRender.renderSchedule(titleSched);
  assert.ok(previewRender.rms(titleRender.samples) > 0.01, 'title preview PCM should have energy');
}
const genesis93Rom = genesis93 || romIf(path.join(disasm93, 'output/retail/nhl93.bin'));
if (genesis93Rom) {
  const entry = nhlpa93Audio.entries.find((e) => e.id === 'snd-30') || nhlpa93Audio.entries.find((e) => e.type === 'fm-stream' && e.group === 'Music');
  const schedule93 = audio.genesis.previewEntry(
    genesis93Rom,
    entry,
    audio.genesis.previewMetaFromGame(audio.genesis.gameMeta('nhlpa93'))
  );
  assert.ok(schedule93 && schedule93.events.length > 0, '93G stream preview should emit notes');
  // Rev A and Rev B keep the same sound data at other offsets: every catalog stream must preview exactly as in retail.
  const meta93 = audio.genesis.previewMetaFromGame(audio.genesis.gameMeta('nhlpa93'));
  for (const revFile of ['nhlpa93retailRevA.bin', 'nhlpa93retailRevB.bin']) {
    const rev = romIf(path.join(toolsRoot, 'JIM-Tools', revFile)) || romIf(path.join(root, 'roms', revFile));
    if (!rev) continue;
    for (const e of nhlpa93Audio.entries.filter((x) => x.type === 'fm-stream' && x.playable)) {
      assert.deepStrictEqual(audio.genesis.previewEntry(rev, e, meta93), audio.genesis.previewEntry(genesis93Rom, e, meta93), revFile + ' ' + e.id);
    }
  }
}
const genesis94Rom = genesis94 || upstreamRom(disasm94, 'nhl94', path.join(disasm94, 'lst/nhl94.bin'));
if (genesis94Rom) {
  const teamSong = nhl94Audio.entries.find((e) => e.group === 'Music — Team');
  const schedule94 = audio.genesis.previewEntry(
    genesis94Rom,
    teamSong,
    audio.genesis.previewMetaFromGame(audio.genesis.gameMeta('nhl94'))
  );
  assert.ok(schedule94 && schedule94.events.length > 0, '94G team song preview should emit notes');
}


// Revision detection for the picker: NHLPA 93 by header date, NHL 92 by the credit line only Rev A spells 'Henson'.
{
  const Revisions = require('../lib/revisions');
  const body = (name) => { const b = Buffer.alloc(0x80000); b.write('Mark Hughes and Scooter ' + name + 'son', 0x1000); return b; };
  assert.strictEqual(Revisions.fromRom('nhl92', body('Han')), '0');
  assert.strictEqual(Revisions.fromRom('nhl92', body('Hen')), 'a');
  const pa = Buffer.alloc(0x80000); pa.write('1993.FEB', 0x118);
  assert.strictEqual(Revisions.fromRom('nhlpa93', pa), 'b');
  assert.strictEqual(Revisions.fromRom('nhl94', pa), '');
}
