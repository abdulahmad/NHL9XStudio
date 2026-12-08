/** lib/league-fix.js (the League editor's Fix buttons; a copy of NHL94Genesis tools/league/fix.js): each way people and
 *  spreadsheets break a league's files is found, mended, and the rules then pass; nothing else in the files changes. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const FX = require('../lib/league-fix');
const { checkLeague } = require('../lib/league-rules');
const { makeLeague } = require('./league-sample');

const errors = (f) => checkLeague(f, { cartridge: true }).filter((r) => r.level === 'error');
const base = makeLeague();
base['pictures.csv'] = 'team,number,picture\nTA,2,NoPicSkater1\n';
base['schedule.csv'] = 'date,away,home\n2026-10-07,TA,TB\n2026-10-08,TB,TA\n' + [9, 10].map((d) => Array.from({ length: 8 }, (_, k) => { const x = 'T' + String.fromCharCode(67 + 2 * k), y = 'T' + String.fromCharCode(68 + 2 * k); return '2026-10-' + String(d).padStart(2, '0') + ',' + (d === 9 ? x + ',' + y : y + ',' + x) + '\n'; }).join('')).join('');   // (every playoff team plays)
base['pcsprites-templates.csv'] = 'template,bank,jerseys\nTA away,0,TA away\nTB home,8,TB home\n';
base['pcsprites.csv'] = 'team,jersey,base_template,ssf2_template\nTC,home,TA away,TB home\n';
assert.deepStrictEqual(errors(base), [], 'the sample league keeps every rule');
assert.deepStrictEqual(FX.findFixes(base), [], 'nothing to fix in it');

const line = (f, k, re, to) => { f[k] = f[k].replace(re, to); };
const CASES = {
  names: (f) => { f['Teams.CSV'] = f['teams.csv']; delete f['teams.csv']; f['colors.csv'] = f['colours.csv']; delete f['colours.csv']; },
  delimiter: (f) => { f['players.csv'] = f['players.csv'].replace(/,/g, ';'); },
  bom: (f) => { f['teams.csv'] = 'ï»¿' + f['teams.csv']; },
  ascii: (f) => line(f, 'players.csv', 'Player TA 0', 'Pl\u00C3\u00A9yer TA \u00E2\u0080\u0099O'),   // (UTF-8 é and a curly quote, read a byte at a time)
  blank: (f) => { f['players.csv'] += ',,,,\n'; },
  twice: (f) => { const l = f['colours.csv'].split('\n'); l.splice(2, 0, l[1]); f['colours.csv'] = l.join('\n'); },
  teams: (f) => { line(f, 'teams.csv', /^TA,/m, 'TZ,'); line(f, 'players.csv', /^TB,/m, 'tb,'); line(f, 'pcsprites-templates.csv', 'TA away,0,TA away', 'TA away,0,TA away'); },
  orphans: (f) => { f['colours.csv'] += 'XX,home,' + Array(16).fill('0000').join(' ') + '\n'; },
  zeros: (f) => line(f, 'colours.csv', /^(TA,home,)0EEE 0666 0000/m, '$1EEE 666 0'),
  genesis: (f) => line(f, 'colours.csv', /^(TA,home,)0EEE/m, '$10EE9'),
  dates: (f) => { f['schedule.csv'] = f['schedule.csv'].replace('2026-10-07', '10/7/2026').replace('2026-10-08', '46303'); },
  ratings: (f) => line(f, 'players.csv', /^(TA,F,2,Player TA 0,)\d+/m, '$116'),
  long: (f) => line(f, 'players.csv', 'Player TA 0', 'Maximilian Alexanderson-Smithers'),
  lines: (f) => line(f, 'players.csv', /^TA,F,5,/m, 'TA,F,77,'),
  pictures: (f) => { f['pictures.csv'] += 'TA,3,P1234567\n'; },
  pcspicks: (f) => { f['pcsprites.csv'] += 'TD,away,TB home,\n'; },
};
assert.deepStrictEqual(Object.keys(CASES).sort(), FX.FIXES.slice().sort(), 'a case for every fix');
for (const [id, breakIt] of Object.entries(CASES)) {
  const f = Object.assign({}, base);
  breakIt(f);
  const found = FX.findFixes(f);
  assert.ok(found.some((x) => x.id === id), id + ': found (' + found.map((x) => x.id) + ')');
  const { files, done } = FX.fixLeague(f, [id]);
  assert.ok(done.some((d) => d.id === id), id + ': made');
  assert.deepStrictEqual(errors(files).map((e) => e.file + ':' + e.line + ' ' + e.text), [], id + ': every rule kept after the fix');
  assert.deepStrictEqual(FX.findFixes(files).filter((x) => x.id === id), [], id + ': nothing left to fix');
}
// what the fixes write
{
  const f = Object.assign({}, base); CASES.dates(f);
  assert.match(FX.fixLeague(f).files['schedule.csv'], /^2026-10-07,TA,TB\n2026-10-08,TB,TA$/m, 'M/D/YYYY and a day number to YYYY-MM-DD');
  const g = Object.assign({}, base); CASES.ascii(g);
  assert.match(FX.fixLeague(g).files['players.csv'], /Pleyer TA 'O/, 'UTF-8 read first, then plain letters');
  assert.strictEqual(FX.ascii('Pl\u00C3\u00A9yer \u00E2\u20AC\u2122'), "Pleyer '", 'UTF-8 read as windows-1252 (a browser\'s latin1)');
  assert.strictEqual(FX.ascii('Berg\u00E9ron \u2019'), "Bergeron '", 'windows-1252 accents and quotes');
  const h = Object.assign({}, base); CASES.teams(h);
  const t = FX.fixLeague(h).files;
  assert.ok(!/^TA,/m.test(t['players.csv']) && /^TZ,/m.test(t['players.csv']) && /^TB,/m.test(t['players.csv']), 'renamed and small letters follow teams.csv');
  assert.match(t['pcsprites-templates.csv'], /TZ away,0,TZ away/, 'templates follow the rename');
  assert.match(t['pcsprites.csv'], /TC,home,TZ away,TB home/, 'fallbacks follow the rename');
  const k = Object.assign({}, base); CASES.long(k);
  assert.match(FX.fixLeague(k).files['players.csv'], /,M\. Alexanderson-Smithers,/, 'first names to initials');
  assert.strictEqual(FX.shorten('Jean-Gabriel Pageau', 24), 'Jean-Gabriel Pageau');
  assert.strictEqual(FX.dateOf('29.09.2026'), '2026-09-29');
  assert.strictEqual(FX.dateOf('29/09/2026', true), '2026-09-29');
  // the rules: semicolons say so once, and the rest of the report is about the cells
  const s = Object.assign({}, base); CASES.delimiter(s);
  const e = errors(s);
  assert.strictEqual(e.length, 1, 'one error for a file split by semicolons: ' + e.map((x) => x.text).join(' | '));
  assert.match(e[0].text, /semicolons/);
  // JPEG: reported as lossy, never converted
  const j = Object.assign({}, base); j['art/logos/TA.png'] = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0]); j['art/logos/TB.jpg'] = new Uint8Array([0xFF, 0xD8]);
  const r = checkLeague(j, { cartridge: true });
  assert.ok(r.some((x) => x.level === 'error' && /JPEG \(lossy\)/.test(x.text)) && r.some((x) => x.level === 'warning' && x.file === 'art/logos/TB.jpg'), 'JPEGs reported');
  assert.strictEqual(FX.fixLeague(j).files['art/logos/TA.png'], j['art/logos/TA.png'], 'pictures untouched');
}
// the ROM build's fixes: this is its copy (checked when NHL94Genesis is next to this checkout)
const orig = path.join(__dirname, '..', '..', 'NHL94Genesis', 'tools', 'league', 'fix.js');
if (fs.existsSync(orig)) {
  const mine = fs.readFileSync(path.join(__dirname, '..', 'lib', 'league-fix.js'), 'utf8').split('\n').slice(1).join('\n');
  assert.strictEqual(mine, fs.readFileSync(orig, 'utf8'), 'lib/league-fix.js is NHL94Genesis tools/league/fix.js with one line on top');
}
console.log('league-fix: ' + Object.keys(CASES).length + ' ways of breaking the files found and fixed');
