// lib/jersey-library.js on the bundled leagues: copies merge (exact and rounding-close), same-name jerseys are suggested,
// a merge rewrites the loser's rows with the winner's colours.
const fs = require('fs'), path = require('path'), assert = require('assert');
const J = require('../lib/jersey-library.js');
const dir = path.join(__dirname, '..', 'leagues');
const leagues = fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, 'pcjerseys.csv'))).sort().map((id) => ({
  id, name: id, files: { 'pcjerseys.csv': fs.readFileSync(path.join(dir, id, 'pcjerseys.csv'), 'latin1'), 'colours.csv': fs.readFileSync(path.join(dir, id, 'colours.csv'), 'latin1') } }));
const rowsN = leagues.reduce((s, l) => s + J.jerseysOf(l.files).length, 0);
const lib = J.build(leagues);
assert(lib.jerseys.length < rowsN, 'copies merge');
const find = (t, n) => lib.jerseys.filter((j) => j.team === t && j.name === n);
assert.strictEqual(find('PIT', 'Home').length, 1, 'PIT home: rounding-close copies are one jersey');
assert.strictEqual(find('VAN', 'Away').length, 1, 'VAN away: rounding-close copies are one jersey');
assert.strictEqual(find('ANA', 'Away').length, 2, 'ANA away: a real change stays two');
const s = lib.suggestions.find((x) => x.a.startsWith('ANA:') && find('ANA', 'Away').some((j) => j.id === x.a));
assert(s && s.n >= 1, 'ANA away suggested');
const kept = J.build(leagues, new Set([s.a + '|' + s.b]));
assert(!kept.suggestions.some((x) => x.a === s.a && x.b === s.b), 'kept apart: not suggested again');
const edits = J.mergeEdits(lib, s.b, s.a, leagues);
assert(edits.length > 0, 'merge edits');
const after = leagues.map((l) => ({ id: l.id, name: l.name, files: Object.assign({}, l.files, ...edits.filter((e) => e.league === l.id).map((e) => ({ [e.path]: e.text }))) }));
assert.strictEqual(J.build(after).jerseys.filter((j) => j.team === 'ANA' && j.name === 'Away').length, 1, 'after the merge: one ANA away');
console.log('jersey-library: ' + rowsN + ' rows -> ' + lib.jerseys.length + ' jerseys, ' + lib.suggestions.length + ' suggestions ok');
// (an era: NHL 94's seasons are not suggested against today's jerseys of the same name; between themselves they are)
const ana94 = { id: 'n94', name: '1993-94', era: 'nhl94', files: { 'pcjerseys.csv': 'team,jersey,record,colours\nANA,home,home,' + Array(112).fill('102030').join(' ') } };
const withEra = J.build(leagues.concat([ana94]));
const n94 = withEra.jerseys.find((j) => j.wears.some((w) => w.league === 'n94'));
assert(n94 && !withEra.suggestions.some((x) => x.a === n94.id || x.b === n94.id), 'NHL 94 ANA home not suggested against today\'s');
const ana94b = { id: 'n94b', name: '1993-94 b', era: 'nhl94', files: { 'pcjerseys.csv': 'team,jersey,record,colours\nANA,home,home,' + Array(112).fill('405060').join(' ') } };
assert(J.build([ana94, ana94b]).suggestions.length === 1, 'two NHL 94 seasons: suggested');
console.log('jersey-library: eras ok');
