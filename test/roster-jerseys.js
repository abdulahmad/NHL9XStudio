/** lib/roster-jerseys.js: a C port roster set (teams.csv, colours.csv, pcjerseys.csv, rosters.ini), the PC shades (the same
 *  numbers as mods/rosters-modern/pcjerseys.py shade), and the jerseyfixes.txt lines the editor exports and reads back. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const R = require('../lib/roster-jerseys');

const DIR = path.join(__dirname, 'fixtures', 'roster-set');
const files = {};
for (const n of ['teams.csv', 'colours.csv', 'pcjerseys.csv', 'rosters.ini']) files[n] = fs.readFileSync(path.join(DIR, n), 'utf8');
const set = R.openSet(files);
assert.strictEqual(set.season, '2026-27');
assert.deepStrictEqual(set.teams.map((t) => t.art), ['BOS', 'ANH']);
assert.deepStrictEqual(set.jerseys.map((j) => j.key), ['AAA home', 'AAA away', 'AAA alt1', 'BBB home', 'BBB away', 'BBB alt1'], 'matchup rows left out');
assert.strictEqual(set.jerseys[2].name, 'Retro');
assert.strictEqual(set.jerseys[1].record, 'away');
for (const j of set.jerseys) { assert.strictEqual(j.pc.length, 112); assert.strictEqual(j.gen.length, 16); }
assert.strictEqual(R.seasonOf('name = 2025-26 Opening Night'), '2025-26');
assert.strictEqual(R.seasonOf('name = 26-27 Current'), '2026-27');
assert.throws(() => R.openSet({ 'colours.csv': files['colours.csv'] }), /teams\.csv/);

// shades: pcjerseys.py shade (Python's round), checked against it
const PY = [[[200, 30, 45], 0.87, [174, 26, 39]], [[10, 20, 30], 0.85, [36, 46, 56]], [[255, 255, 255], 0.63, [161, 161, 161]],
  [[0, 0, 0], 1, [52, 52, 52]], [[52, 52, 184], 0.7, [36, 36, 129]], [[101, 77, 201], 0.83, [84, 64, 167]], [[50, 170, 90], 0.86, [43, 146, 77]]];
for (const [c, k, want] of PY) assert.deepStrictEqual(R.shade(c, k), want, 'shade ' + c + ' ' + k);
// every uniform number is in one part; the crest is 20 numbers outside them
assert.strictEqual(Object.keys(R.PARTS).length, 48);
assert.ok(R.CREST.flat().every((v) => !R.PARTS[v]) && R.CREST.flat().length === 20);
for (const [p] of R.PART_LIST) assert.ok(R.partNumbers(p).length, p);
// Genesis words
assert.deepStrictEqual(R.genRgb(0x0EEE), [255, 255, 255]);
assert.strictEqual(R.genOf([255, 255, 255]), 0x0EEE);
assert.strictEqual(R.genOf([255, 0, 0]), 0x000E);
for (let w = 0; w < 0x1000; w++) if (!(w & 0x111)) assert.strictEqual(R.genOf(R.genRgb(w)), w, 'genOf(genRgb) ' + w.toString(16));

// edits -> lines -> back
const j = set.jerseys[2], o = R.cloneColours(j), n = R.cloneColours(j);
R.paintPart(n.pc, 'sB', [255, 0, 0]);
n.pc[0xC2 - R.FIRST] = n.pc[R.BODY - R.FIRST].slice();
n.pc[0xD4 - R.FIRST] = [1, 2, 3];
n.gen[10] = R.genOf([255, 0, 0]);
assert.strictEqual(R.diffFields(o, R.cloneColours(j)), '', 'no edit, no line');
const f = R.diffFields(o, n);
assert.ok(/^px\.96=A10000 px\.97=CC0000 px\.98=FF0000 px\.C2=- px\.D4=010203 gen\.10=000E$/.test(f), f);
const out = R.exportLines([{ team: 'AAA', jersey: 'alt1', orig: o, now: n }], ['2025-26', '2026-27']);
assert.strictEqual(out.lines, 2);
assert.ok(out.text.includes('\n2025-26 AAA alt1 px.96=') && out.text.includes('\n2026-27 AAA alt1 px.96='));
const back = new Map();
const got = R.applyLines(set, out.text + '2026-27 ZZZ home px.A5=000000\n2026-27 BBB home gen.12=FF0000\n', (x) => back.get(x.key) || (back.set(x.key, R.cloneColours(x)), back.get(x.key)));
assert.strictEqual(got.applied, 2, 'the 2026-27 lines only');
assert.strictEqual(got.skipped.length, 1);
assert.strictEqual(R.diffFields(n, back.get('AAA alt1')), '', 'round trip');
assert.strictEqual(back.get('BBB home').gen[12], 0x000E, 'gen RRGGBB snaps to the nearest');

// the PC preview palette: uniform numbers the record maps to its team colours take the jersey's
const base = Array.from({ length: 256 }, (_, i) => [i, i, i]);
const map = new Uint8Array(256); map.fill(0x90, 0x90); map[0xFE] = 0x10;
const pal = R.pcPalette(base, map, n.pc);
assert.deepStrictEqual(pal[0x98], [255, 0, 0]);
assert.deepStrictEqual(pal[0xFE], [0xFE, 0xFE, 0xFE], 'a number the record keeps');
assert.deepStrictEqual(pal[0x10], [0x10, 0x10, 0x10]);
const gp = R.genPalette(Array.from({ length: 64 }, () => [9, 9, 9]), n.gen);
assert.deepStrictEqual(gp[42], [255, 0, 0]); assert.deepStrictEqual(gp[10], [9, 9, 9]);
console.log('roster-jerseys: ok');
