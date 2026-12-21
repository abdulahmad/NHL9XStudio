// lib/pcs-fit.js (the PC-style jerseys mod's fit, in JavaScript) against the mod's own Python on a made-up league:
// test/fixtures/pcs-fit/expected.json was made by the PC sprites scripts (group3 agglo, purify v3.3, helmfix, err).
// lib/pcs-room.js against the option B build's measured layout (2 base templates, pool at $240000).
const assert = require('assert'), fs = require('fs'), path = require('path');
const F = require('../lib/pcs-fit.js'), R = require('../lib/pcs-room.js');
const dir = path.join(__dirname, 'fixtures', 'pcs-fit');
const want = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8'));
// (expected.json was made when the ROM's tdef.json gave yoke line 1 the medium: PCS_YOKE1=medium, here setYoke1)
F.setYoke1('medium');
const js = F.jerseys(fs.readFileSync(path.join(dir, 'pcjerseys.csv'), 'utf8'));
assert.deepStrictEqual(js.map((j) => j.name), want.names);
assert.deepStrictEqual(js.map((j) => j.lvl), want.levels);
assert.deepStrictEqual(js.map((j) => (j.sup.startsWith('split') ? 'split' : j.sup)), want.sup);
const ts = F.templates(js);
assert.deepStrictEqual(ts.map((t) => t.members), want.templates.map((t) => t.members));
assert.deepStrictEqual(ts.map((t) => t.lv), want.templates.map((t) => t.lv));
assert.deepStrictEqual(ts.map((t) => t.P), want.templates.map((t) => t.P));
assert.deepStrictEqual(ts.map((t) => t.generic), want.templates.map((t) => t.generic));
const E = F.fitMatrix(js, ts);
E.forEach((row, t) => row.forEach((e, j) => assert.ok(Math.abs(e - want.E[t][j]) < 1e-4, `E ${t} ${js[j].name}: ${e} vs ${want.E[t][j]}`)));
// yoke line 1 light (Abdul 2026-12-21, the ROM's default): a jersey's own look takes its yoke family's light shade at 0xA2
{
  const j0 = js.find((j) => j.lay.some(([p]) => p.split('.')[0] === 'yolk1'));
  const med = F.own(j0)[0xA2];
  F.setYoke1('light'); const j1 = F.jerseys(fs.readFileSync(path.join(dir, 'pcjerseys.csv'), 'utf8')).find((j) => j.name === j0.name);
  const lit = F.own(j1)[0xA2]; F.setYoke1('medium');
  assert.ok(F.lab(lit)[0] > F.lab(med)[0], 'yoke line 1 lighter with setYoke1 light: ' + lit + ' vs ' + med);
}
// the yoke rule (fallback2.py yoke_pen, 2026-12-14): body 0xA6 white, yoke lines A2/A3 blue, edge A1 blue
{
  const wh = [240, 240, 240], bl = [20, 40, 160], rd = [200, 20, 20], lb = [30, 50, 170];
  const jy = { 0xA6: wh, 0xA2: bl, 0xA3: bl, 0xA1: bl }, plain = { 0xA6: wh, 0xA2: wh, 0xA3: wh, 0xA1: wh };
  const Y = F.YOKE_RULE, pen = F.yokePen;
  assert.strictEqual(pen(jy, { 0xA6: wh, 0xA2: bl, 0xA3: bl, 0xA1: bl }), 0, 'right colour');
  assert.strictEqual(pen(jy, { 0xA6: wh, 0xA2: lb, 0xA3: bl, 0xA1: bl }), 0, 'near enough');
  assert.strictEqual(pen(jy, { 0xA6: wh, 0xA2: bl, 0xA3: bl, 0xA1: wh }), Y.EDGE, 'outer edge lost');
  assert.strictEqual(pen(jy, { 0xA6: wh, 0xA2: wh, 0xA3: wh, 0xA1: bl }), Y.LOST, 'no yoke');
  assert.strictEqual(pen(jy, { 0xA6: wh, 0xA2: bl, 0xA3: wh, 0xA1: bl }), Y.WRONG, 'top line only');
  assert.strictEqual(pen(jy, { 0xA6: wh, 0xA2: rd, 0xA3: rd, 0xA1: rd }), Y.WRONG, 'wrong colour');
  assert.strictEqual(pen(plain, { 0xA6: wh, 0xA2: wh, 0xA3: wh, 0xA1: wh }), 0, 'none on a plain jersey');
  assert.strictEqual(pen(plain, { 0xA6: wh, 0xA2: rd, 0xA3: wh, 0xA1: wh }), Y.WRONG, 'a yoke line a plain jersey lacks');
  const M = F.fitMatrices(js, ts);
  M.E.forEach((row, t) => row.forEach((e, j) => { assert.strictEqual(e, E[t][j]); assert.ok(M.EY[t][j] >= e); }));
}
// picking
const cols = js.map((_, j) => j);
const best = F.bestSets(E, ts.map((_, i) => i), 2, cols, 3);
assert.ok(best.length && best[0].s[0] <= best[best.length - 1].s[0]);
assert.strictEqual(F.greedy(E, best[0].set, 2, cols).length, 2);
// room, as the NHL94Genesis builds measured it (#458 lowFill, 2026-12-12): Recommended current with the 2026-27 league (132
// jerseys, 37 teams) -> 6 base templates (#480: indexed face-off tables, tables in the pool's alignment gap), pool at $140000; Recommended 93/94 (56 jerseys, 28 teams) -> 6, pool at $140000 (#482: packpics)
const M = require('../lib/rom-mods.json');
const sizes = {}; for (const m of M.mods) if (m.cost) sizes[m.name] = { code: (m.cost.lowBytes || 0) + (m.cost.codeBytes || 0), high: m.cost.highBytes || 0 };
// (one Recommended since 2026-12-14: the 1993-94 build = it with the cartridge's rosters' extras, the current one = it with the
// Current set's format.ini rule mods, as the ROM build ticks them)
const rec = M.presets.find((p) => p.name === 'recommended');
const pm = (n) => n === 'recommended-classic' ? rec.mods.concat(rec.whenLeague.cartridge) : rec.mods.concat(['rink-modern', 'nose4webfodots', 'nose4webhybridicing', 'nose4webovertime']);
const r = R.room({ mods: pm('recommended-current').concat('expansion'), jerseys: 132, teams: 37, mb: 10, sizes });
assert.strictEqual(r.base, 6, 'current base ' + r.base); assert.strictEqual(r.poolAt, 0x140000, 'current pool $' + r.poolAt.toString(16)); assert.strictEqual(r.ssf2, 12);
const c = R.room({ mods: pm('recommended-classic'), jerseys: 56, teams: 28, mb: 7, sizes });
assert.strictEqual(c.base, 6, '93/94 base ' + c.base); assert.strictEqual(c.poolAt, 0x140000, '93/94 pool $' + c.poolAt.toString(16));
// the 4 MB file's own data (#461, #465): 7 base templates for both (pcs:data --base4 7; Current's ROM ends at $3D49F8)
assert.strictEqual(R.room({ mods: pm('recommended-classic'), jerseys: 56, teams: 28, mb: 4, sizes }).base, 7);
const r4 = R.room({ mods: pm('recommended-current').concat('expansion'), jerseys: 132, teams: 37, mb: 4, sizes });
assert.strictEqual(r4.base, 7, 'current 4 MB base ' + r4.base); assert.ok(r4.free > 0);
assert.strictEqual(R.room({ mods: [], jerseys: 132, teams: 37, mb: 4 }).ssf2, 0);
console.log('pcs-fit: ' + js.length + ' jerseys, ' + ts.length + ' templates, the Python\'s numbers; room ok');
