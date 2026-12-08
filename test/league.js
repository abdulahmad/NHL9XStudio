/** lib/league.js (the league editor's model), lib/league-rules.js (the ROM build's rules, a copy) and lib/league-new.js. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const NL = require('../lib/league');
const RU = require('../lib/league-rules');
const { romGame } = require('../lib/league-new');
const { makeLeague } = require('./league-sample');

const errors = (L, o) => RU.checkLeague(NL.files(L), o || {}).filter((r) => r.level === 'error').map((r) => r.text);
/** a PNG's first bytes: what the rules read (its size) */
const png = (w, h) => { const b = new Uint8Array(33); b.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]); new DataView(b.buffer).setUint32(16, w); new DataView(b.buffer).setUint32(20, h); b[24] = 8; b[25] = 3; return b; };

// a folder picked whole comes with its folder name in front
const wrapped = {}; for (const [k, v] of Object.entries(makeLeague())) wrapped['my-league/' + k] = v;
wrapped['my-league/art/logos/TA.png'] = png(48, 48); wrapped['my-league/art/banners/TA.png'] = png(88, 32); wrapped['my-league/art/logos/dark/TA_alt1.png'] = png(48, 48);
let L = NL.open(wrapped);
assert.strictEqual(L.root, 'my-league');
assert.strictEqual(NL.name(L), 'Test League');
assert.strictEqual(NL.teams(L).length, 20);
assert.strictEqual(NL.playoffTeams(L), 18);
assert.deepStrictEqual(NL.sections(L).allStar.map((t) => t.abbr), ['ASE', 'ASW']);
assert.deepStrictEqual(errors(L, { cartridge: true }), [], 'the sample keeps every rule');
// untouched files come back byte for byte (comments kept)
assert.strictEqual(NL.files(L)['rosters.ini'], makeLeague()['rosters.ini']);

// add a cup team as a copy: rows in every file, art renamed, playoff_teams up
NL.addTeam(L, { abbr: 'sea', from: 'TA', where: 'cup', city: 'Seattle', nickname: 'Kraken' });
assert.strictEqual(NL.teams(L)[18].abbr, 'SEA');
assert.strictEqual(NL.playoffTeams(L), 19);
assert.strictEqual(NL.people(L, 'players.csv', 'SEA').length, 15);
assert.strictEqual(NL.rowsOf(L, 'lines.csv', 'SEA').length, 3);
assert.strictEqual(NL.palettes(L, 'SEA').length, 2);
assert.deepStrictEqual(NL.artOf(L, 'SEA').sort(), ['art/banners/SEA.png', 'art/logos/SEA.png', 'art/logos/dark/SEA_alt1.png']);
assert.strictEqual(NL.field(L, 'SEA', 'city'), 'Seattle');
assert.throws(() => NL.addTeam(L, { abbr: 'SEA', from: 'TA' }), /already/);
assert.throws(() => NL.addTeam(L, { abbr: 'TOOLONG' }), /1 to 3/);
assert.deepStrictEqual(errors(L, { cartridge: true }), []);

// an All-Star team goes after the cup teams' All-Star teams
NL.addTeam(L, { abbr: 'AS3', from: 'ASE', where: 'allStar' });
assert.deepStrictEqual(NL.sections(L).allStar.map((t) => t.abbr), ['ASE', 'ASW', 'AS3']);
// a blank team breaks the player rules, and the report says so by team
NL.addTeam(L, { abbr: 'NEW', where: 'other' });
assert.ok(errors(L).some((t) => /^NEW has 0 goalies/.test(t)));
NL.removeTeam(L, 'NEW');

// rename: every file, the art, rosters.ini
NL.setIni(L, 'team1', 'TA');
NL.renameTeam(L, 'TA', 'TOR');
assert.strictEqual(NL.getIni(L, 'team1'), 'TOR');
assert.strictEqual(NL.people(L, 'goalies.csv', 'TOR').length, 2);
assert.ok(L.raw.has('art/logos/TOR.png') && !L.raw.has('art/logos/TA.png'));
assert.deepStrictEqual(errors(L), []);

// remove: rows, art, team1, playoff_teams down; playoffs.csv dropped (its draws named the team)
L.raw.set('playoffs.csv', '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16\n' + NL.teams(L).slice(0, 16).map((t) => t.abbr).join(',') + '\n');
const said = NL.removeTeam(L, 'TOR');
assert.ok(said.some((s) => /team1/.test(s)) && said.some((s) => /playoff draws/.test(s)));
assert.ok(!('playoffs.csv' in NL.files(L)));
assert.strictEqual(NL.playoffTeams(L), 18);
assert.strictEqual(NL.artOf(L, 'TOR').length, 0);
assert.strictEqual(NL.people(L, 'players.csv', 'TOR').length, 0);

// cup in / out
NL.moveTeam(L, 'TB', 99, false);
assert.strictEqual(NL.playoffTeams(L), 17);
assert.ok(NL.sections(L).other.some((t) => t.abbr === 'TB'));
assert.ok(errors(L).some((t) => /playoff_teams: 17/.test(t)), 'fewer than 18 cup teams is a broken rule');
NL.moveTeam(L, 'TB', 0, true);
assert.strictEqual(NL.teams(L)[0].abbr, 'TB');
assert.strictEqual(NL.playoffTeams(L), 18);

// cells, people, jerseys
const p0 = NL.people(L, 'players.csv', 'TB')[0];
NL.setCell(L, 'players.csv', p0._i, 'speed', '15');
assert.strictEqual(NL.people(L, 'players.csv', 'TB')[0].speed, '15');
const at = NL.addPerson(L, 'goalies.csv', 'TB', null);
assert.strictEqual(NL.people(L, 'goalies.csv', 'TB').length, 3);
NL.removeRow(L, 'goalies.csv', at);
NL.setJersey(L, 'TB', 'home', { gen: Array(16).fill(0x0EEE) });
NL.setJersey(L, 'TB', 'alt1', { gen: Array(16).fill(0x0222), pc: Array.from({ length: 112 }, () => [255, 0, 0]) });
assert.strictEqual(NL.palettes(L, 'TB').find((p) => p.palette === 'home').words[3], 0x0EEE);
assert.ok(NL.palettes(L, 'TB').some((p) => p.palette === 'alt1'));
// a jersey's name (colours.csv name): at most 23 letters, no commas; a jersey with no colours of its own can't be named
assert.strictEqual(NL.setJerseyTitle(L, 'TB', 'alt1', 'Hometown Remix, the long one with more'), 'Hometown Remix the long');
assert.strictEqual(NL.jerseyTitle(L, 'TB', 'ALT1'), 'Hometown Remix the long');
assert.match(NL.files(L)['colours.csv'], /\nTB,alt1,(0222 ){15}0222,Hometown Remix the long\n/);
assert.throws(() => NL.setJerseyTitle(L, 'TB', 'alt2', 'x'), /no colours of its own/);
NL.setJerseyTitle(L, 'TB', 'alt1', '');
assert.strictEqual(NL.jerseyTitle(L, 'TB', 'alt1'), '');
assert.match(NL.files(L)['pcjerseys.csv'], /^team,jersey,record,colours\nTB,alt1,home,FF0000 /);
assert.deepStrictEqual(errors(L), []);
assert.ok(RU.checkLeague(NL.files(L), { cartridge: true }).some((r) => /alternate jerseys/.test(r.text)), 'the cartridge leaves alt jerseys out');

// written CSVs read back the same
const again = NL.open(NL.files(L));
assert.deepStrictEqual(NL.teams(again).map((t) => t.abbr), NL.teams(L).map((t) => t.abbr));
assert.strictEqual(NL.playoffTeams(again), 18);


// a league's format: 1993-94 (26 teams, Northeast/Atlantic/Central/Pacific of 7, 7, 6, 6, 84 games, reseeded conference playoffs)
{
  const f = makeLeague(), T = NL.open(f);
  for (let i = 0; i < 8; i++) NL.addTeam(T, { abbr: 'X' + String.fromCharCode(65 + i), from: 'TB', where: 'cup' });
  assert.strictEqual(NL.playoffTeams(T), 26);
  const F = NL.presetFormat('nhl-1993');
  NL.setFormat(T, F);
  assert.deepStrictEqual(NL.divisionNames(T), ['Northeast', 'Atlantic', 'Central', 'Pacific']);
  const ts = NL.seasonTeams(T).map((t) => t.abbr);
  ts.forEach((a, i) => NL.setDivision(T, a, i < 7 ? 'Northeast' : i < 14 ? 'Atlantic' : i < 20 ? 'Central' : 'Pacific'));
  assert.strictEqual(NL.conferenceOf(T, 'Central'), 'Western');
  const got = NL.format(T);
  assert.deepStrictEqual(got.conferences.map((c) => c.divisions.map((d) => d.teams.length)), [[7, 7], [6, 6]]);
  assert.strictEqual(got.playoffs.bracket, 'reseed');
  assert.strictEqual(got.games, 84);
  NL.makeSchedule(T, { start: '1993-10-05', days: 192, games: 84 });
  const st = NL.scheduleStats(T);
  const counts = [...st.per.values()].map((c) => c.home + c.away);
  assert.ok(counts.every((c) => c === 84), 'every team plays 84: ' + counts.join(' '));
  assert.deepStrictEqual(errors(T, { cartridge: true, season: true }).filter((t) => !/All-Star|art\/|photos|logos/.test(t)), []);
  // a division renamed in the format renames it in divisions.csv; one removed empties its teams' rows
  const G = NL.format(T);
  G.conferences[0].divisions[0].name = 'Adams';
  NL.setFormat(T, G, { renamed: { Northeast: 'Adams' } });
  assert.strictEqual(NL.division(T, ts[0]), 'Adams');
  assert.match(NL.files(T)['format.ini'], /Eastern = Adams, Atlantic/);
  // the rules: a division of 9, seeding division with 2 divisions a conference but spots 1
  const H = NL.format(T); H.playoffs.seeding = 'division';
  NL.setFormat(T, H);
  assert.ok(errors(T, { cartridge: true, season: true }).some((t) => /division_spots 1/.test(t)), 'seeding division needs 3 or 4 spots');
  // the game rules: the cartridge's by default (no [rules] written), hybrid icing from the 2013 preset, kept through format()
  assert.deepStrictEqual(NL.format(T).rules, { faceoff_dots: 0, icing: 'touch' });
  assert.doesNotMatch(NL.files(T)['format.ini'], /\[rules\]/);
  assert.strictEqual(NL.presetFormat('nhl-2013').rules.icing, 'hybrid');
  const K = NL.format(T); K.rules.icing = 'hybrid'; K.rules.faceoff_dots = 1;
  NL.setFormat(T, K);
  assert.match(NL.files(T)['format.ini'], /\[rules\]\nfaceoff_dots = 1\nicing = hybrid/);
  assert.deepStrictEqual(NL.format(T).rules, { faceoff_dots: 1, icing: 'hybrid' });
  // overtime: a tie by default; shootout (the 2013 preset's) written and read back, tie-otl refused
  assert.strictEqual(NL.format(T).overtime, 'tie');
  assert.strictEqual(NL.presetFormat('nhl-2013').overtime, 'shootout');
  assert.strictEqual(NL.presetFormat('nhl-1993').overtime, 'tie');
  const O = NL.format(T); O.overtime = 'shootout';
  NL.setFormat(T, O);
  assert.match(NL.files(T)['format.ini'], /\novertime = shootout\n/);
  assert.strictEqual(NL.format(T).overtime, 'shootout');
  assert.ok(!errors(T, { cartridge: true, season: true }).some((t) => /overtime/.test(t)));
}

// divisions and a season: a 32-team league in 4 divisions of 8, 84 games each, home and away even, the cartridge's rules
{
  const f = makeLeague(), T = NL.open(f);
  for (let i = 0; i < 14; i++) NL.addTeam(T, { abbr: 'X' + String.fromCharCode(65 + i), from: 'TB', where: 'cup' });
  assert.strictEqual(NL.playoffTeams(T), 32);
  NL.divisionsFromConferences(T);
  const per = NL.divisionNames(T).map((d) => NL.seasonTeams(T).filter((t) => NL.division(T, t.abbr) === d).length);
  assert.deepStrictEqual(per, [8, 8, 8, 8]);
  assert.match(NL.files(T)['divisions.csv'], /^team,division,conference\n/);
  const r = NL.makeSchedule(T, { start: '2030-10-07', days: 185 });
  const st = NL.scheduleStats(T);
  assert.strictEqual(r.games, 1344);
  const counts = [...st.per.values()];
  assert.ok(counts.every((c) => c.home + c.away === 84), 'every team plays 84');
  assert.ok(counts.every((c) => Math.abs(c.home - c.away) <= 2), 'home and away even (or off by one game)');
  assert.ok(st.span <= 255 && st.bytes <= 4096, 'fits the cartridge');
  const byDay = new Map(); for (const g of NL.games(T)) { const k = g.date; const s2 = byDay.get(k) || new Set(); assert.ok(!s2.has(g.home) && !s2.has(g.away), 'one game a day'); s2.add(g.home); s2.add(g.away); byDay.set(k, s2); }
  assert.deepStrictEqual(errors(T, { cartridge: true, season: false }).filter((t) => !/All-Star/.test(t)), []);
  // a game added and removed, draws set and dropped
  const at = NL.addGame(T, '2030-10-07', 'TA', 'TB');
  assert.strictEqual(NL.games(T)[at].home, 'TB');
  NL.removeRow(T, 'schedule.csv', at);
  NL.setDraws(T, [NL.seasonTeams(T).slice(0, 16).map((t) => t.abbr)]);
  assert.match(NL.files(T)['playoffs.csv'], /^1,2,3/);
  NL.setDraws(T, []);
  assert.ok(!('playoffs.csv' in NL.files(T)));
  NL.dropFile(T, 'divisions.csv');
  assert.throws(() => NL.makeSchedule(T, { start: '2030-10-07' }), /division/);
}

// ratings worked out as the game does: a card's overall, a team's rating, the Auto buttons
{
  const sk = (v, extra) => Object.assign(Object.fromEntries(RU.SKATER_COLS.map((c) => [c, String(v)])), { number: '10' }, extra || {});
  const gk = (v) => Object.assign(Object.fromEntries(RU.GOALIE_COLS.map((c) => [c, String(v)])), { number: '30' });
  assert.strictEqual(NL.overall(sk(4), false), 80);            // 4 x (2+2+4+6+4+2+4+6+6+4)/2
  assert.strictEqual(NL.overall(sk(1), false), 35);            // 20: under 50, half of it and 25
  assert.strictEqual(NL.overall(sk(6), false), 99);            // 120: over itself, less one
  assert.strictEqual(NL.overall(sk(4, { weight: '15', handed_fighting: '15', aggressiveness: '9' }), false), 80);   // (not in the mask)
  assert.strictEqual(NL.overall(gk(4), true), 70);             // 4 x (9+9+9)/2 + 4 x 4
  const T = NL.open(makeLeague()), a = NL.teams(T)[0].abbr;
  const all = NL.people(T, 'players.csv', a), gs = NL.people(T, 'goalies.csv', a);
  const top = (l, n) => l.sort((x, y) => y - x).slice(0, n);
  const want = top(gs.map((p) => NL.overall(p, true)), 1).concat(top(all.filter((p) => !/D$/.test(p.pos)).map((p) => NL.overall(p, false)), 7),
    top(all.filter((p) => /D$/.test(p.pos)).map((p) => NL.overall(p, false)), 2)).reduce((x, y) => x + y, 0);
  assert.strictEqual(NL.teamRating(T, a), Math.floor((want + 5) / 10));
  const r = NL.autoRatings(T, a);
  for (const [k, lo, hi] of [['rating', 25, 99], ['offense', 0, 7], ['defense', 0, 7], ['pp', 1, 4], ['pk', 1, 4]]) assert.ok(r[k] >= lo && r[k] <= hi, k + ' ' + r[k]);
  // a team made better at scoring places higher on offense, and only the asked column is set
  const b = NL.teams(T)[1].abbr;
  for (const p of NL.people(T, 'players.csv', b)) for (const c of ['off_awareness', 'shot_power', 'shot_accuracy', 'stick_handling', 'pass_accuracy']) NL.setCell(T, 'players.csv', p._i, c, '15');
  assert.strictEqual(NL.autoRatings(T, b).offense, 7);
  NL.setField(T, b, 'defense', '9');
  NL.applyAuto(T, b, ['offense']);
  assert.strictEqual(NL.field(T, b, 'offense'), '7');
  assert.strictEqual(NL.field(T, b, 'defense'), '9');
  assert.deepStrictEqual(Object.keys(NL.applyAuto(T, b)).sort().includes('defense'), true);
}

// centre ice made from one picture (lib/league-art.js)
{
  const LA = require('../lib/league-art');
  const zlib = require('zlib');
  // a 100 x 50 logo: red left half, white right half, clear 10 px border
  const w = 100, h = 50, logo = new Uint8ClampedArray(w * h * 4);
  for (let y = 10; y < 40; y++) for (let x = 10; x < 90; x++) { const o = (y * w + x) * 4; logo.set(x < 50 ? [220, 20, 30, 255] : [255, 255, 255, 255], o); }
  const crest = LA.crestFromLogo(logo, w, h);
  assert.strictEqual(crest.length, 48 * 32 * 4);
  assert.strictEqual(crest[(16 * 48 + 0) * 4 + 3], 0, 'clear round the fitted logo (48 x 24 in 48 x 32)');
  assert.strictEqual(crest[(2 * 48 + 24) * 4 + 3], 0);
  assert.strictEqual(crest[(16 * 48 + 12) * 4 + 3], 255);
  // home colours: 0 ice, 1 black, 2 red, 6/7 skin, no white: the white half is the ice, the red half the red
  const words = [0x0EEE, 0x0000, 0x000E, 0x0E00, 0x0EE0, 0x00E0, 0x068C, 0x046A, 0x0222, 0x0444, 0x0666, 0x0888, 0x0AAA, 0x0CCC, 0x0ACE, 0x0002];
  words[0] = 0x0EE8;
  const ice = LA.cartridgeIce(crest, words);
  assert.deepStrictEqual(LA.genesisRgb(0x000E), [255, 0, 0]);
  assert.strictEqual(ice.indices[16 * 48 + 12], 2, 'red to the red');
  assert.strictEqual(ice.indices[16 * 48 + 36], 0, 'white with no white in the colours: the ice');
  assert.strictEqual(ice.indices[0], 0);
  // with a white among them it takes that white (never the skin 6, 7, 14)
  const w2 = words.slice(); w2[13] = 0x0EEE;
  assert.strictEqual(LA.cartridgeIce(crest, w2).indices[16 * 48 + 36], 13);
  // the PNGs: indexed with the home palette, and RGBA, both readable
  const png8 = LA.encodePng8(ice), pngA = LA.encodePngRgba(48, 32, crest);
  const ihdr = (b) => [Buffer.from(b).readUInt32BE(16), Buffer.from(b).readUInt32BE(20), b[25]];
  assert.deepStrictEqual(ihdr(png8), [48, 32, 3]);
  assert.deepStrictEqual(ihdr(pngA), [48, 32, 6]);
  const idat = (b) => { b = Buffer.from(b); let o = 8; while (o < b.length) { const n = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8); if (t === 'IDAT') return zlib.inflateSync(b.subarray(o + 8, o + 8 + n)); o += 12 + n; } return null; };
  const raw = idat(pngA);
  assert.strictEqual(raw.length, (48 * 4 + 1) * 32);
  assert.deepStrictEqual([...raw.subarray(16 * 193 + 1 + 12 * 4, 16 * 193 + 1 + 12 * 4 + 4)], [...crest.subarray((16 * 48 + 12) * 4, (16 * 48 + 12) * 4 + 4)]);
  // an arena's centre ice: 116 x 94, the white ice clear, the paint kept
  const aw = 200, arena = new Uint8ClampedArray(aw * aw * 4).fill(250);
  for (let y = 80; y < 120; y++) for (let x = 80; x < 120; x++) arena.set([20, 40, 160, 255], (y * aw + x) * 4);
  const real = LA.realisticFromArena(arena, aw, aw);
  assert.strictEqual(real.length, 116 * 94 * 4);
  assert.strictEqual(real[3], 0, 'ice clear');
  assert.strictEqual(real[(47 * 116 + 58) * 4 + 3], 255, 'paint kept');
  // the league keeps and drops art
  const T = NL.open(makeLeague());
  NL.setArt(T, 'art/ice/TA.png', png8);
  assert.ok('art/ice/TA.png' in NL.files(T));
  NL.setArt(T, 'art/ice/TA.png', null);
  assert.ok(!('art/ice/TA.png' in NL.files(T)));
}

// the cartridge's PC-style jerseys: base templates and each jersey's fallback
{
  const T = NL.open(makeLeague()), [a, b] = NL.teams(T).map((t) => t.abbr);
  assert.deepStrictEqual(NL.baseTemplates(T), []);
  NL.setBaseTemplate(T, NL.jerseyName(b, 'away'), true);
  NL.setBaseTemplate(T, NL.jerseyName(a, 'home'), true);
  assert.deepStrictEqual(NL.baseTemplates(T), [b + ' away', a + ' home']);
  assert.match(NL.files(T)['pcsprites-templates.csv'], new RegExp('^template,bank,jerseys\\n' + b + ' away,0,' + b + ' away\\n'));
  NL.setFallback(T, a, 'away', b + ' away');
  assert.strictEqual(NL.fallback(T, a, 'away'), b + ' away');
  assert.strictEqual(NL.fallback(T, a, 'home'), '');
  assert.strictEqual(NL.files(T)['pcsprites.csv'], 'team,jersey,base_template\n' + a + ',away,' + b + ' away\n');
  // renamed with its team
  NL.renameTeam(T, b, 'ZZ');
  assert.strictEqual(NL.fallback(T, a, 'away'), 'ZZ away');
  assert.deepStrictEqual(NL.baseTemplates(T), ['ZZ away', a + ' home']);
  // a base template dropped: the jerseys that fell back to it are automatic again, and the file goes with its last row
  NL.setBaseTemplate(T, 'ZZ away', false);
  assert.strictEqual(NL.fallback(T, a, 'away'), '');
  assert.ok(!('pcsprites.csv' in NL.files(T)));
}

// the player photo maker: lib/photoderive.js is the native port's tools/photos/photoderive.js, whole; its own test (a copy in
// test/photoderive/) passes on the copy, and the two are the same file when the port is next to this checkout
{
  const out = require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'photoderive', 'test.js'), path.join(__dirname, '..', 'lib', 'photoderive.js')]).toString();
  assert.match(out, /the same bytes/);
  const port = path.join(__dirname, '..', '..', 'NHL94Genesis-C-Port', 'tools', 'photos', 'photoderive.js');
  if (fs.existsSync(port)) assert.strictEqual(fs.readFileSync(path.join(__dirname, '..', 'lib', 'photoderive.js'), 'utf8'), fs.readFileSync(port, 'utf8'), 'lib/photoderive.js is the port\'s tools/photos/photoderive.js');
  const NP = require('../lib/photoderive'), T = NL.open(makeLeague()), a = NL.teams(T)[0].abbr;
  const p0 = NL.people(T, 'players.csv', a)[0];
  NL.setPicture(T, a, p0.number, NL.photoName(T, 'Ann Ö Smith'));
  assert.strictEqual(NL.pictureOf(T, a, p0.number), 'AnnOSmith');
  assert.strictEqual(NL.photoName(T, 'Ann Ö Smith'), 'AnnOSmith2');
  assert.throws(() => NL.setPicture(T, a, p0.number, 'bad name'), /letters/);
  NL.setPicture(T, a, p0.number, '');
  assert.strictEqual(NL.pictureOf(T, a, p0.number), '');
  assert.strictEqual(NP.FULL, 96);
}

// skin tones (skin.csv, the full game's Skin tones option): one row per player with a tone, follows renames, goes with the player
{
  const T = NL.open(makeLeague()), a = NL.teams(T)[0].abbr, p0 = NL.people(T, 'players.csv', a)[0];
  assert.strictEqual(NL.toneOf(T, a, p0.name), 0);
  NL.setTone(T, a, p0.number, p0.name, 3);
  assert.strictEqual(NL.toneOf(T, a, p0.name), 3);
  assert.match(NL.files(T)['skin.csv'], new RegExp('^team,number,name,tone\\n' + a + ',' + p0.number + ',' + p0.name + ',3\\n'));
  assert.throws(() => NL.setTone(T, a, p0.number, p0.name, 9), /tone/);
  NL.setCell(T, 'players.csv', p0._i, 'name', 'New Name');
  assert.strictEqual(NL.toneOf(T, a, 'New Name'), 3);
  assert.strictEqual(NL.toneOf(T, a, p0.name), 0);
  const again = NL.open(NL.files(T));
  assert.strictEqual(NL.toneOf(again, a, 'New Name'), 3);
  assert.strictEqual(errors(again).length, errors(NL.open(makeLeague())).length, 'skin.csv adds no errors');
  NL.removeRow(T, 'players.csv', p0._i);
  assert.strictEqual(NL.skinTones(T, a).length, 0);
  NL.setTone(T, a, '', 'Someone', 1); NL.setTone(T, a, '', 'Someone', 0);
  assert.strictEqual(NL.skinTones(T, a).length, 0);
}

// the ROM build's rules: this is its copy (checked when NHL94Genesis is next to this checkout)
const orig = path.join(__dirname, '..', '..', 'NHL94Genesis', 'tools', 'league', 'rules.js');
if (fs.existsSync(orig)) {
  const mine = fs.readFileSync(path.join(__dirname, '..', 'lib', 'league-rules.js'), 'utf8').split('\n').slice(1).join('\n');
  assert.strictEqual(mine, fs.readFileSync(orig, 'utf8'), 'lib/league-rules.js is NHL94Genesis tools/league/rules.js with one line on top');
}

// lines.csv: an older file (no OFF row) read as the port reads it; an edit writes today's rows (F1-F4 D1-D3 OFF PP PK)
{
  const L = NL.open(makeLeague());
  let r = NL.linesOf(L, 'TA');
  assert.strictEqual(r.form, 'old', 'no OFF row: an older file');
  assert.deepStrictEqual(Object.keys(r.rows).sort(), ['D1', 'D2', 'F1', 'F2', 'OFF'].sort(), 'its SC1 SC2 CHK are OFF SC1 SC2: F1+D1, F2+D2');
  const f1 = r.rows.F1, d1 = r.rows.D1;
  NL.setLine(L, 'TA', 'F4', 'LW', '2'); NL.setLine(L, 'TA', 'F4', 'C', '3'); NL.setLine(L, 'TA', 'F4', 'RW', '4');
  r = NL.linesOf(L, 'TA');
  assert.strictEqual(r.form, 'rows', 'an edit: today\'s rows');
  assert.deepStrictEqual([r.rows.F1, r.rows.D1], [f1, d1], 'the same players');
  assert.deepStrictEqual(NL.rowsOf(L, 'lines.csv', 'TB').map((x) => x.row[1]), ['F1', 'F2', 'D1', 'D2', 'OFF'], 'every team written in today\'s rows');
  assert.deepStrictEqual(r.rows.F4, { LW: '2', C: '3', RW: '4' });
  assert.throws(() => NL.setLine(L, 'TA', 'D1', 'G', '30'), /no G/, 'a pair has no goalie');
  NL.setLine(L, 'TA', 'F3', 'LW', '2'); NL.setLine(L, 'TA', 'D3', 'LD', '11'); NL.setLine(L, 'TA', 'D3', 'RD', '12');
  assert.deepStrictEqual(errors(L), [], 'today\'s rows pass the rules');
  for (const c of ['LW', 'C', 'RW']) NL.setLine(L, 'TA', 'F4', c, '');
  assert.ok(!NL.linesOf(L, 'TA').rows.F4, 'line 4 emptied: no F4 row');
  const L2 = NL.open(Object.assign(makeLeague(), { 'lines.csv': 'team,line,G,LD,RD,LW,C,RW,X\n' }));
  NL.makeLines(L2, 'TB');
  assert.deepStrictEqual(NL.rowsOf(L2, 'lines.csv', 'TB').map((x) => x.row[1]), NL.LINE_ROWS.filter((n) => n !== 'F4'), 'written out: F1-F3 D1-D3 OFF PP PK');
  assert.deepStrictEqual(errors(L2), [], 'lines written out pass the rules');
}

// the generator's sources: a ROM's game from its header
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lg-'));
const rom = (title, size) => { const b = Buffer.alloc(size); b.write(title, 0x120, 'latin1'); const f = path.join(dir, title.replace(/\W/g, '') + size); fs.writeFileSync(f, b); return f; };
assert.strictEqual(romGame(rom('NHL Hockey \'94', 0x100000)), 'nhl94');
assert.strictEqual(romGame(rom('NHLPA Hockey \'93', 0x80000)), 'nhlpa93');
assert.strictEqual(romGame(rom('NHL \'95', 0x200000)), 'nhl95');
assert.strictEqual(romGame(rom('NHL \'96', 0x200000)), null);
fs.rmSync(dir, { recursive: true, force: true });

console.log('league: model, rules copy and sources ok');
