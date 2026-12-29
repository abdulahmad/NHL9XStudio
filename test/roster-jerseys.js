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
assert.ok(/^px\.96=B20000 px\.97=DE0000 px\.98=FF0000 px\.C2=- px\.D4=010203 gen\.10=000E$/.test(f), f);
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

// PC <-> Genesis (uniforms.py's rules), seasons, one entry per jersey across sets
assert.strictEqual(R.q([200, 30, 45]), 0x20A); assert.strictEqual(R.q([253, 202, 19]), 0x0CE); assert.strictEqual(R.q([52, 52, 184]), 0xA22);
{
  const pc = R.cloneColours(set.jerseys[0]).pc, gen = set.jerseys[0].gen.slice();
  R.paintPart(pc, 'body', [200, 30, 45]); R.paintPart(pc, 'yoke', [20, 30, 120]); R.paintPart(pc, 'pants', [0, 0, 0]);
  for (const p of ['sA', 'sC', 'wA', 'wC', 'kA']) R.paintPart(pc, p, [255, 255, 255]);
  for (const p of ['sB', 'wB', 'kB']) R.paintPart(pc, p, [0, 0, 0]);
  // zone by zone (Abdul 2026-12-21): body 11-13 its own shades, 10 the yoke (the cartridge's shoulder band), 8-9 the stripe
  // colour painted most (white: five parts to black's three), pants 3-5; never the sleeve's middle stripe on the yoke
  const g = R.pcToGen(pc, gen);
  const w = (v) => R.genOf(pc[v - R.FIRST]);
  assert.deepStrictEqual([g[11], g[12], g[13]], [w(0xA6), w(0xA5), w(0xA7)], 'body: medium, light, dark');
  assert.strictEqual(g[10], w(0xA2), 'yoke on 10'); assert.notStrictEqual(g[10], g[12]);
  assert.deepStrictEqual([g[8], g[9]], [w(0x9A), 0xEEE], 'stripe 1: the white stripes');
  assert.deepStrictEqual([g[3], g[4], g[5]], [0, w(0xB1), w(0xB4)], 'pants: outline black, shade, pants');
  // with the ROM mod's colours (lib/pcs-fit.js): every slot a colour the mod gives the zone
  {
    const F = require('../lib/pcs-fit.js'), look = R.modLook(pc, F), gf = R.pcToGen(pc, gen, { fit: F });
    assert.deepStrictEqual([gf[11], gf[12], gf[13], gf[10], gf[9], gf[5]], [0xA6, 0xA5, 0xA7, 0xA2, 0x99, 0xB4].map((v) => R.genOf(look[v])));
    assert.strictEqual(gf[9], 0xEEE);
  }
  for (const n of [0, 1, 2, 6, 7, 14, 15]) assert.strictEqual(g[n], gen[n], 'kept ' + n);
  const back = R.genToPc(g, pc);
  assert.deepStrictEqual(R.partColour(back, 'body'), R.shade(R.genRgb(g[12]), 1), 'in the PC shades');
  assert.deepStrictEqual(R.partColour(back, 'sC'), [255, 255, 255]);
  for (const v of R.CREST.flat()) assert.deepStrictEqual(back[v - R.FIRST], pc[v - R.FIRST], 'crest kept');
}
assert.strictEqual(R.seasonsLabel(['2025-26']), '2025-26');
assert.strictEqual(R.seasonsLabel(['2026-27', '2025-26', '2025-26']), '2025-26 to 2026-27');
assert.strictEqual(R.seasonsLabel(['2024-25', '2026-27']), '2024-25, 2026-27');
assert.strictEqual(R.setName('26-27 Opening Night (2026-27)', '2026-27'), '2026-27 Opening Night');
assert.strictEqual(R.setName('2025-26 Trade Deadline', '2025-26'), '2025-26 Trade Deadline');
assert.strictEqual(R.setName('Current', '2026-27'), '2026-27 Current');
{
  const other = R.openSet(Object.assign({}, files, { 'rosters.ini': '# 2025-26 Other\nname = Other\n' }));
  other.jerseys[2].jersey = 'alt2'; other.jerseys[4].pc[0][0] ^= 1; // AAA alt1 worn as alt2 there; BBB away different
  const es = R.groupJerseys([set, other]);
  assert.strictEqual(es.length, 7, 'six jerseys, BBB away twice (its colours differ)');
  const home = es.find((e) => e.team === 'AAA' && e.label.startsWith('Home'));
  assert.strictEqual(home.label, 'Home (2025-26 to 2026-27)'); assert.strictEqual(home.members.length, 2);
  const retro = es.find((e) => e.name === 'Retro');
  assert.strictEqual(retro.label, 'Retro · Alt 1 (2026-27), Alt 2 (2025-26)');
  assert.strictEqual(es.filter((e) => e.team === 'BBB' && /^Away/.test(e.label)).map((e) => e.label).sort().join('|'), 'Away (2025-26)|Away (2026-27)');
  // one jersey set per season: another set of the same season shares each jersey slot, even with other colours
  const deadline = R.openSet(Object.assign({}, files, { 'rosters.ini': '# 2026-27 Deadline\nname = Deadline\n' }));
  deadline.jerseys[0].pc[0][0] ^= 1;
  const es2 = R.groupJerseys([set, deadline]);
  assert.strictEqual(es2.length, set.jerseys.length, 'each 2026-27 jersey once');
  assert.ok(es2.every((e) => e.members.length === 2 && e.label.endsWith('(2026-27)')));
  // the built-in seasons: the cartridge's and 1993-94's share a jersey worn alike; the Sega CD's (alone) keeps its own
  const mk = (season, alone) => Object.assign(R.openSet(files), { season, alone });
  const es3 = R.groupJerseys([mk('1992-93-cart'), mk('1992-93-segacd', true), mk('1993-94')]);
  assert.strictEqual(es3.length, 2 * set.jerseys.length);
  assert.strictEqual(es3.find((e) => e.team === 'AAA' && e.label.startsWith('Home') && e.members.length === 2).label, 'Home (1992-93 Cartridge to 1993-94)');
  assert.strictEqual(es3.find((e) => e.team === 'AAA' && e.label.startsWith('Home') && e.members.length === 1).label, 'Home (1992-93 Sega CD)');
  // the Sega CD's jersey the same as the cartridge's: one entry; split off one jersey only (alone: a set of its keys)
  const es4 = R.groupJerseys([mk('1992-93-cart'), mk('1992-93-segacd', new Set(['AAA away'])), mk('1993-94')]);
  assert.strictEqual(es4.find((e) => e.team === 'AAA' && e.label.startsWith('Home')).label, 'Home (1992-93 to 1993-94)');
  assert.deepStrictEqual(es4.filter((e) => e.team === 'AAA' && e.label.startsWith('Away')).map((e) => e.label).sort(), ['Away (1992-93 Cartridge to 1993-94)', 'Away (1992-93 Sega CD)']);
}
console.log('roster-jerseys: PC <-> Genesis, seasons, entries ok');

// the palette and shading (League jerseys' Palette and Shading)
{
  const pc = set.jerseys[0].pc.map((c) => c.slice());
  // a jersey styled flat, 95 PC or Genesis steps reads back as that style, each zone its colour
  for (const style of [{ mode: 'flat', depth: 1 }, { mode: 'pc', depth: 1 }, { mode: 'gen', depth: 1 }]) {
    const info = R.shading(pc), p = pc.map((c) => c.slice());
    R.restyle(p, info, style);
    const back = R.shading(p, info.zones);
    assert.strictEqual(back.hand, false, style.mode);
    assert.strictEqual(back.style.mode, style.mode, style.mode + ' reads back');
  }
  // whites stay white, darks stay dark: the part's colour is its lightest shade, in every style
  for (const mode of ['pc', 'gen']) {
    assert.deepStrictEqual(R.shadeAs([255, 255, 255], 1, { mode }), [255, 255, 255]);
    assert.deepStrictEqual(R.shadeAs([0, 0, 0], 1, { mode }), [0, 0, 0], mode + ': black stays black');
    assert.deepStrictEqual(R.shadeAs([0, 0, 0], 0.7, { mode }), [0, 0, 0]);
  }
  assert.deepStrictEqual(R.shadeAs([255, 255, 255], 0.7, { mode: 'gen' }), [182, 182, 182], 'two Genesis steps');
  assert.deepStrictEqual(R.shadeAs([255, 255, 255], 0.87, { mode: 'gen' }), [219, 219, 219], 'one Genesis step');
  // recolouring a palette entry changes every zone painted with it
  const info = R.shading(pc), pal = R.palette(pc, info), top = pal[0];
  R.recolour(pc, info, top, [0, 255, 0], { mode: 'flat' });
  for (const v of top.nums) assert.strictEqual(R.hex6(pc[v - R.FIRST]), '00FF00');
  assert.ok(R.palette(pc).some((p) => p.hex === '00FF00' && p.nums.length >= top.nums.length));
}
console.log('roster-jerseys: palette and shading ok');

// painting flat (Abdul 2026-12-09): a zone's flat colour is its medium shade, its light one when that has a channel at 255,
// its dark one when that has a channel at 0; a colour painted flat comes back as the same flat colour
{
  const body = R.ZONES.find((z) => z.id === 'body'), pants = R.ZONES.find((z) => z.id === 'pants');
  const pc = Array.from({ length: R.COUNT }, () => [0, 0, 0]);
  const put = (z, cols) => z.members.forEach(([v], i) => { pc[v - R.FIRST] = cols[i]; });
  put(body, [[230, 40, 60], [210, 36, 54], [200, 34, 52], [160, 28, 42]]);
  assert.deepStrictEqual(R.zoneFlatColour(pc, body), { rgb: [200, 34, 52], k: 0.87 }, 'medium');
  put(body, [[255, 255, 255], [230, 230, 230], [222, 222, 222], [178, 178, 178]]);
  assert.strictEqual(R.zoneFlatColour(pc, body).k, 1, 'a 255 channel: the light shade');
  put(body, [[0, 50, 110], [0, 45, 99], [0, 44, 96], [0, 35, 77]]);
  // (a channel at 0 is dead (Abdul 2026-12-10): it never clips, so a navy with no red is its medium shade)
  assert.deepStrictEqual(R.zoneFlatColour(pc, body), { rgb: [0, 44, 96], k: 0.87 }, 'a 0 channel is dead: the medium shade');
  put(body, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]);
  assert.strictEqual(R.zoneFlatColour(pc, body).k, 0.7, 'black: the dark shade');
  put(pants, [[90, 90, 200], [70, 70, 150]]);
  // (the pants are the jersey's medium and dark, as EA paints them (Abdul 2026-12-29))
  assert.strictEqual(R.zoneFlatColour(pc, pants).k, 0.87, 'two shades: the medium one');
  for (const style of [{ mode: 'pc', depth: 1 }, { mode: 'pc', depth: 1.3 }, { mode: 'gen', depth: 1 }, { mode: 'flat' }, { mode: 'mod' }])
    for (const c of [[200, 16, 46], [0, 38, 84], [255, 255, 255], [0, 0, 0], [255, 184, 28], [120, 120, 120]])
      for (const z of R.ZONES) {
        R.paintFlat(pc, z, c, style);
        // (a shade made past 255 or 0 is cut there and reads back as the light or dark one: the editor keeps what it painted)
        if ((!c.includes(255) && z.members.some(([v]) => pc[v - R.FIRST].includes(255))) || (!c.includes(0) && z.members.some(([v]) => pc[v - R.FIRST].includes(0)))) continue;
        if (z.members.length === 1 && !(style.mode === 'pc' && style.depth === 1)) continue;   // (a one-shade zone reads back as 95 PC shades it)
        const back = R.zoneFlatColour(pc, z);
        // (a one-shade zone keeps one number: its colour comes back within 1 a channel; the editor keeps what was painted)
        assert.ok(back.rgb.every((x, n) => Math.abs(x - c[n]) <= (z.members.length === 1 ? 1 : 0)), z.id + ' ' + c + ' ' + style.mode + ': painted flat, read back flat: ' + back.rgb);
      }
  // a white yoke line drawn at its shade (medium) reads back white; the sprite mod's steps: medium, one step (36) up and down
  const y3 = R.ZONES.find((z) => z.id === 'yoke.A1'); pc[0xA1 - R.FIRST] = [222, 222, 222];
  assert.strictEqual(R.hex6(R.zoneFlatColour(pc, y3).rgb), 'FFFFFF', 'yoke line 3 (medium) of white reads white');
  for (const id of ['yoke.A2', 'yoke.A3', 'yoke.A1']) R.paintFlat(pc, R.ZONES.find((z) => z.id === id), [255, 255, 255], { mode: 'pc', depth: 1 });
  assert.deepStrictEqual([0xA2, 0xA3, 0xA1].map((v) => R.hex6(pc[v - R.FIRST])), ['FFFFFF', 'DEDEDE', 'DEDEDE'], 'yoke lines 1-3 white: light, medium, medium (line 3 at the medium: Abdul 2026-12-21)');
  assert.deepStrictEqual(R.shadeFrom([216, 216, 216], 0.87, 1, { mode: 'mod' }), [252, 252, 252]);
  assert.deepStrictEqual(R.shadeFrom([180, 0, 0], 0.87, 0.7, { mode: 'mod' }), [144, 0, 0]);
  const fp = R.flatPc(pc);
  for (const z of R.ZONES) assert.ok(z.members.every(([v]) => R.hex6(fp[v - R.FIRST]) === R.hex6(fp[z.members[0][0] - R.FIRST])), 'flat: one colour a zone');
}
console.log('roster-jerseys: painting flat ok');

// design apart from shading (Abdul 2026-12-10): Anaheim's home arm stripes are angled, so stripe C's light number is
// white and its medium and dark bronze. Flat keeps both designs; painting one leaves the other; restyling keeps them.
{
  const row = require('fs').readFileSync(require('path').join(__dirname, '..', 'leagues', 'current', 'pcjerseys.csv'), 'utf8')
    .split('\n').find((l) => l.startsWith('ANA,home,'));
  const pc = row.split(',')[3].trim().split(' ').map(R.parseHex6);
  const zs = R.zonesFor(pc), sC = zs.filter((z) => z.id.split('~')[0] === 'sC');
  assert.deepStrictEqual(sC.map((z) => z.members.map(([v]) => v)), [[0x93], [0x94, 0x95]], 'stripe C: white light number, bronze medium + dark');
  const fp = R.flatPc(pc);
  assert.notStrictEqual(R.hex6(fp[0x93 - R.FIRST]), R.hex6(fp[0x94 - R.FIRST]), 'flat keeps the angled stripe');
  assert.strictEqual(R.hex6(fp[0x94 - R.FIRST]), R.hex6(fp[0x95 - R.FIRST]), 'one design: one flat colour');
  const p2 = pc.map((c) => c.slice());
  R.paintFlat(p2, sC[1], [0, 120, 120], { mode: 'pc', depth: 1 });
  assert.strictEqual(R.hex6(p2[0x93 - R.FIRST]), R.hex6(pc[0x93 - R.FIRST]), 'painting the bronze leaves the white');
  const info = R.shading(pc), p3 = pc.map((c) => c.slice());
  R.restyle(p3, info, { mode: 'pc', depth: 1 });
  assert.ok(R.lum(p3[0x93 - R.FIRST]) > 200 && R.lum(p3[0x94 - R.FIRST]) < 140, 'restyled: still white over bronze');
  const pal = R.palette(pc, info);
  assert.ok(pal.find((e) => e.nums.includes(0x93)) !== pal.find((e) => e.nums.includes(0x94)), 'palette: the white and the bronze are two colours');
  // a plain jersey (one design a zone) keeps the fixed zones
  assert.strictEqual(R.zonesFor(Array.from({ length: R.COUNT }, () => [200, 30, 40])), R.ZONES);
}
console.log('roster-jerseys: designs apart from shading ok');

// the clip rule (Abdul 2026-12-10): the colour painted is the medium; light one step up, dark one step down; a step past the
// top makes it the light, below 0 (black) the dark; a channel at 0 is dead and stays 0
{
  const L = (r, g, b) => [r, g, b].map((x) => x * 36), body = R.ZONES.find((z) => z.id === 'body');
  for (const mode of ['mod', 'gen']) {
    const st = { mode, depth: 1 };
    assert.strictEqual(R.clipAnchor(L(6, 6, 7), st), 1, mode + ': 6,6,7 clips going up: it is the light shade');
    assert.strictEqual(R.clipAnchor(L(0, 0, 7), st), 1, mode + ': 0,0,7 blue: the 7 clips');
    assert.strictEqual(R.clipAnchor(L(1, 1, 5), st), 0.87, mode + ': 1,1,5: the medium shade');
    assert.strictEqual(R.clipAnchor([0, 0, 0], st), 0.7, mode + ': black: the dark shade');
    const pc = Array.from({ length: R.COUNT }, () => [0, 0, 0]);
    R.paintFlat(pc, body, L(0, 0, 7), st);
    const lv = (v) => pc[v - R.FIRST].map((x) => Math.round(x / 36));
    assert.deepStrictEqual([lv(0xA5), lv(0xA6), lv(0xA7)], [[0, 0, 7], [0, 0, 6], [0, 0, 5]], mode + ': blue 7 light, 6 medium, 5 dark, red and green dead');
    R.paintFlat(pc, body, L(6, 6, 7), st);
    assert.deepStrictEqual([lv(0xA5), lv(0xA6), lv(0xA7)], [[6, 6, 7], [5, 5, 6], [4, 4, 5]], mode + ': 6,6,7 light, then down');
  }
  assert.strictEqual(R.clipAnchor([252, 76, 2], { mode: 'pc', depth: 1 }), 1, '95 PC: an orange at 252 would pass 255 a step up');
  assert.strictEqual(R.clipAnchor([200, 34, 52], { mode: 'pc', depth: 1 }), 0.87);
}
console.log('roster-jerseys: clip rule ok');

// colour by colour (Abdul 2026-12-11): one number painted alone; families across the jersey; flat and shaded round trip
{
  const st = { mode: 'pc', depth: 1 }, pc = Array.from({ length: R.COUNT }, () => [0, 0, 0]);
  for (const v of Object.keys(R.PARTS).map(Number)) R.paintNum(pc, v, [200, 40, 60], st);
  const one = R.families(pc, st); assert.strictEqual(one.length, 1, 'one colour painted everywhere: one family');
  assert.strictEqual(one[0].hex, 'C8283C');
  R.paintNum(pc, 0x9C, [255, 255, 255], st);               // the upper arm's light number white: an angled stripe
  assert.strictEqual(R.hex6(pc[0x9D - R.FIRST]), R.hex6(R.shadeFrom([200, 40, 60], 0.87, 0.87, st)), 'the rest of the upper arm stays');
  const fams = R.families(pc, st), w = fams.find((f) => f.nums.includes(0x9C));
  assert.deepStrictEqual([w.hex, w.nums], ['FFFFFF', [0x9C]], 'the white is a family of its own');
  // flat -> shaded -> flat: the same colours
  const back = pc.map((c) => c.slice()); for (const f of fams) for (const v of f.nums) R.paintNum(back, v, f.rgb, st);
  assert.deepStrictEqual(back.map(R.hex6), pc.map(R.hex6), 'shading the flat colours again gives the same jersey');
}
console.log('roster-jerseys: colour by colour ok');

// shaded palette + exact pick/paint (never merge shades into one family; derivation only via restyleFromFlats)
{
  const row = require('fs').readFileSync(require('path').join(__dirname, '..', 'leagues', 'current', 'pcjerseys.csv'), 'utf8')
    .split('\n').find((l) => l.startsWith('ANA,home,'));
  const pc = row.split(',')[3].trim().split(' ').map(R.parseHex6);
  const info = R.shading(pc);
  const famPal = R.palette(pc, info), exact = R.paletteExact(pc, info);
  const w = exact.find((e) => e.nums.includes(0x93)), b = exact.find((e) => e.nums.includes(0x94));
  assert.ok(w && b && w.hex !== b.hex, 'exact palette: white and bronze stay separate');
  assert.ok(exact.length >= famPal.length, 'exact palette: at least as many colours as collapsed families');
  const pick = pc[0x98 - R.FIRST].slice(), pc2 = pc.map((c) => c.slice());
  pc2[0x96 - R.FIRST] = pick.slice();
  assert.deepStrictEqual(pc2[0x96 - R.FIRST], pick, 'painting the picked shade writes that exact RGB');
  const st = { mode: 'pc', depth: 1 }, body = R.ZONES.find((z) => z.id === 'body');
  const made = Array.from({ length: R.COUNT }, () => [0, 0, 0]);
  R.paintFlat(made, body, [200, 40, 60], st);
  const before = made.map((c) => c.slice()), flat = R.zoneFlatColour(before, body, st).rgb;
  const after = before.map((c) => c.slice());
  R.restyleFromFlats(after, [body], () => flat, st);
  assert.deepStrictEqual(after.map(R.hex6), before.map(R.hex6), 'flat -> shaded restyle from a zone prime reproduces its shades');
}
console.log('roster-jerseys: shaded palette pick/paint ok');
// Flat -> 95 PC -> Flat gives the flat colours back (Abdul 2026-12-28: a red C0271B came back AD2318, a shade darker)
{
  const F = { mode: 'flat', depth: 1 }, P = { mode: 'pc', depth: R.PC_DEPTH }, nums = Object.keys(R.PARTS).map(Number);
  const pc = Array.from({ length: R.COUNT }, () => [0, 0, 0]);
  nums.forEach((v, i) => { pc[v - R.FIRST] = i % 3 ? [192, 39, 27] : i % 2 ? [0, 0, 0] : [255, 255, 255]; });
  const before = pc.map(R.hex6);
  R.restyleFamilies(pc, P, F);
  assert.ok(nums.some((v) => R.hex6(pc[v - R.FIRST]) !== before[v - R.FIRST]), '95 PC shades made');
  assert.deepStrictEqual(R.families(pc, P).map((f) => f.hex).sort(), ['000000', 'C0271B', 'FFFFFF'], 'one red family, read back as painted');
  R.restyleFamilies(pc, F, P);
  assert.deepStrictEqual(pc.map(R.hex6), before, 'flat again: the colours as they were');
}
console.log('roster-jerseys: flat -> shaded -> flat ok');
// black painted flat is the dark shade, its lighter shades greys above it (Abdul 2026-12-28: black had no shading)
{
  const P = { mode: 'pc', depth: R.PC_DEPTH }, pc = Array.from({ length: R.COUNT }, () => [0, 0, 0]);
  for (const v of Object.keys(R.PARTS).map(Number)) R.paintNum(pc, v, [0, 0, 0], P);
  assert.deepStrictEqual([0xA5, 0xA6, 0xA7].map((v) => R.hex6(pc[v - R.FIRST])), ['272727', '161616', '000000'], 'body light / medium / dark');
  assert.deepStrictEqual(R.families(pc, P).map((f) => f.hex), ['000000'], 'reads back as black');
  const D1 = { mode: 'pc', depth: 1 }; R.paintNum(pc, 0xA5, [0, 0, 0], D1);
  assert.strictEqual(R.hex6(pc[0xA5 - R.FIRST]), '343434', 'depth 1: +52 at the light, as pcjerseys.py shade()');
}
console.log('roster-jerseys: black shading ok');
// even steps (Abdul 2026-12-28 "a brightness % difference"): one L* step a shade for every colour, edges at white and black;
// painted flat, read back flat; Flat -> Even -> Flat gives the same colours
{
  const E = { mode: 'even', depth: R.PC_DEPTH }, F = { mode: 'flat', depth: 1 }, nums = Object.keys(R.PARTS).map(Number);
  // (soft steps, Abdul 2026-12-29: a white's step 5.4, a dark colour's 7.9, black 10.7; black (20 a channel or under) is the
  // dark shade; a full yellow, whose step up would cut its chroma, the light)
  const want = { C0271B: 'D53E2F/C0271B/AB0400', '002060': '103475/002060/00103B', FFFFFF: 'FFFFFF/F0F0F0/E0E0E0', '101010': '434343/2A2A2A/101010', '000000': '313131/181818/000000', FFD000: 'FFD000/F0BF00/E0AD00', '808080': '919191/808080/6F6F6F', '0C2340': '1E3554/0C2340/000F2A' };
  for (const [h, w] of Object.entries(want)) {
    const c = R.parseHex6(h), pc = Array.from({ length: R.COUNT }, () => [0, 0, 0]);
    for (const v of nums) R.paintNum(pc, v, c, E);
    assert.strictEqual([0xA5, 0xA6, 0xA7].map((v) => R.hex6(pc[v - R.FIRST])).join('/'), w, h + ' even: light / medium / dark');
    assert.deepStrictEqual(R.families(pc, E).map((f) => f.hex), [h], h + ' even: reads back flat');
    assert.strictEqual(R.shading(pc).style.mode, 'even', h + ' even: the style read back');
    const q = Array.from({ length: R.COUNT }, () => [0, 0, 0]); for (const v of nums) q[v - R.FIRST] = c.slice();
    const b = q.map(R.hex6); R.restyleFamilies(q, E, F); R.restyleFamilies(q, F, E);
    assert.deepStrictEqual(q.map(R.hex6), b, h + ' Flat -> Even steps -> Flat');
  }
}
console.log('roster-jerseys: even steps ok');
{
  // All leagues' Save (public/rjed.js saveAll): a jersey's colours put into a league's files, the rest of each line kept
  const pcText = 'team,jersey,record,colours\r\nTOR,home,home,' + Array(112).fill('000000').join(' ') + '\r\nTOR,away,away,AAAAAA\r\n';
  const pc = Array.from({ length: 112 }, () => [0x12, 0x34, 0x56]);
  const out = R.putColours(pcText, 'pcjerseys.csv', [{ team: 'TOR', jersey: 'home', pc, gen: null }]);
  assert.strictEqual(out.split('\n')[1], 'TOR,home,home,' + Array(112).fill('123456').join(' ') + '\r');
  assert.strictEqual(out.split('\n')[2], 'TOR,away,away,AAAAAA\r');
  const genText = 'team,palette,colours,name\nTOR,home,' + Array(16).fill('0000').join(' ') + ',Hometown Remix\n';
  const g = R.putColours(genText, 'colours.csv', [{ team: 'TOR', jersey: 'home', pc: null, gen: Array(16).fill(0xEEE) }]);
  assert.strictEqual(g.split('\n')[1], 'TOR,home,' + Array(16).fill('0EEE').join(' ') + ',Hometown Remix');
  assert.strictEqual(R.putColours(genText, 'colours.csv', [{ team: 'TOR', jersey: 'away', gen: Array(16).fill(1) }]), genText, 'a row not there: nothing added');
}
console.log('roster-jerseys: putColours ok');
{
  // Abdul's fixed NHL 95 PC jerseys (lib/pc95-fixes.js) over a disc's records: only a 28-record file, and twice is once
  const F = require('../lib/pc95-fixes.js');
  assert.ok(F.FIX.home.length > 500 && F.FIX.away.length > 500);
  const disc = new Uint8Array(448 * 28), once = F.fixed(disc, 'home');
  assert.ok(once !== disc && disc.every((b) => b === 0), 'a copy, the file left as it is');
  assert.strictEqual(once[7 * 448 + 358], 0x94, 'LA home');
  assert.deepStrictEqual(Array.from(F.fixed(once, 'home')), Array.from(once));
  assert.deepStrictEqual(Array.from(F.fixed(new Uint8Array(448 * 26), 'home')), Array.from(new Uint8Array(448 * 26)), 'NHL 94 PC: not its records');
}
console.log('roster-jerseys: pc95-fixes ok');

// crest import (Abdul 2026-12-24): 5 x 4 pixel for pixel, see-through = body, other sizes averaged, crestRgba round trip
{
  const px = new Uint8ClampedArray(5 * 4 * 4);
  for (let i = 0; i < 20; i++) px.set([i * 12, 200 - i * 5, 40, i === 7 ? 0 : 255], i * 4);
  const cells = R.crestFromRgba(px, 5, 4, [1, 2, 3]);
  assert.deepStrictEqual(cells[0], [0, 200, 40]); assert.deepStrictEqual(cells[7], [1, 2, 3]); assert.deepStrictEqual(cells[19], [228, 105, 40]);
  const half = new Uint8ClampedArray(7 * 3 * 4); for (let i = 0; i < 21; i++) half.set([255, 0, 0, 128], i * 4);
  assert.deepStrictEqual(R.crestFromRgba(half, 7, 3, [0, 0, 255])[3], [128, 0, 127], 'half see-through blends over the body');
  const big = new Uint8ClampedArray(10 * 8 * 4);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) big.set([((y >> 1) * 5 + (x >> 1)) * 10, 0, 0, 255], (y * 10 + x) * 4);
  assert.deepStrictEqual(R.crestFromRgba(big, 10, 8).map((c) => c[0]), Array.from({ length: 20 }, (_, i) => i * 10));
  const pc = set.jerseys[0].pc.map((c) => c.slice());
  R.CREST.flat().forEach((v, i) => { pc[v - R.FIRST] = cells[i]; });
  pc[R.CREST[1][2] - R.FIRST] = pc[R.BODY - R.FIRST].slice();
  const back = R.crestRgba(pc, true);
  assert.strictEqual(back[7 * 4 + 3], 0); assert.deepStrictEqual(Array.from(back.slice(0, 4)), [0, 200, 40, 255]);
  assert.deepStrictEqual(R.crestFromRgba(back, 5, 4, pc[R.BODY - R.FIRST]).map(R.hex6), R.CREST.flat().map((v) => R.hex6(pc[v - R.FIRST])));
}
console.log('roster-jerseys: crest import ok');
