// lib/pcs-fit.js (the PC-style jerseys mod's fit, in JavaScript) against the mod's own Python on a made-up league:
// test/fixtures/pcs-fit/expected.json was made by the PC sprites scripts (group3 agglo, purify v3.3, helmfix, err).
// lib/pcs-room.js against the option B build's measured layout (2 base templates, pool at $240000).
const assert = require('assert'), fs = require('fs'), path = require('path');
const F = require('../lib/pcs-fit.js'), R = require('../lib/pcs-room.js');
const dir = path.join(__dirname, 'fixtures', 'pcs-fit');
const want = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8'));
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
// picking
const cols = js.map((_, j) => j);
const best = F.bestSets(E, ts.map((_, i) => i), 2, cols, 3);
assert.ok(best.length && best[0].s[0] <= best[best.length - 1].s[0]);
assert.strictEqual(F.greedy(E, best[0].set, 2, cols).length, 2);
// room: option B's mods, 2026-27 Current (132 jerseys, 37 teams) -> 2 base templates, pool at $240000, about 51 KB left
const r = R.room({ mods: R.OPTION_B, jerseys: 132, teams: 37, mb: 10 });
assert.strictEqual(r.base, 2); assert.strictEqual(r.poolAt, 0x240000); assert.strictEqual(r.ssf2, 12);
assert.ok(Math.abs(r.free - 52560) < 1024, 'free ' + r.free);
assert.strictEqual(R.room({ mods: [], jerseys: 132, teams: 37, mb: 4 }).ssf2, 0);
console.log('pcs-fit: ' + js.length + ' jerseys, ' + ts.length + ' templates, the Python\'s numbers; room ok');
