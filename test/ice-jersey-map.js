/**
 * lib/ice-jersey-map.js: centre ice per jersey (the Generated art page; the ROM build and the native port read the same
 * art/ice/jersey/maps.csv). Uses the bundled current league: every centre ice picture decodes, the automatic map is the
 * ROM build's nearest-colour rule, each kind of map is a valid map, painting and reading a picture back round-trips, and
 * maps.csv round-trips.
 *
 *   node test/ice-jersey-map.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const M = require('../lib/ice-jersey-map');

const LG = path.join(__dirname, '..', 'leagues', 'current');
const rows = fs.readFileSync(path.join(LG, 'colours.csv'), 'latin1').split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(','));
const words = (team, side) => { const r = rows.find((x) => x[0] === team && x[1] === side); return r && r[2].trim().split(/\s+/).map((w) => parseInt(w, 16)); };
const ok = (m) => m.length === 16 && m[0] === 0 && m[15] === 15 && m.slice(1, 15).every((q) => q >= 1 && q <= 14);

(async () => {
  let pics = 0, jerseys = 0;
  for (const kind of ['', 'full', 'realistic', 'turned']) {
    const dir = path.join(LG, 'art', 'ice', kind);
    for (const f of fs.readdirSync(dir).filter((n) => /^[A-Z]{3}\.png$/.test(n))) {
      const pic = await M.decode(fs.readFileSync(path.join(dir, f)));
      assert.ok(pic, kind + '/' + f + ' is an 8-bit indexed picture');
      assert.ok(pic.idx.every((v) => v < 32), kind + '/' + f + ': colours 0-31');
      if (kind === '' ) assert.deepStrictEqual([pic.w, pic.h], [48, 32], f);
      if (kind === 'full' || kind === 'realistic') assert.deepStrictEqual([pic.w, pic.h], [128, 96], kind + '/' + f);
      pics++;
      if (kind !== 'full') continue;
      const team = f.slice(0, 3), home = words(team, 'home'); if (!home) continue;
      const used = M.usedOf(pic);
      // the home jersey keeps its own colours
      assert.strictEqual(M.dE(M.auto(home, home), home, home, used), 0, team + ' home: nearest colours are its own');
      for (const r of rows.filter((x) => x[0] === team && /^(home|away|alt\d)$/.test(x[1]))) {
        const jw = words(team, r[1]);
        for (const k of ['auto', 'slot', 'light']) assert.ok(ok(M.of(k, home, jw, used)), team + ' ' + r[1] + ' ' + k);
        // nearest colours: no jersey colour is closer than the one picked (the ROM build's rule, lut7.py)
        const a = M.auto(home, jw), H = home.map(M.gen), J = jw.map(M.gen);
        for (const k of M.SLOTS) for (const q of M.SLOTS) assert.ok(M.dist(H[k], J[a[k]]) <= M.dist(H[k], J[q]) + 1e-9, team + ' ' + r[1] + ' colour ' + k);
        // paint, then read the picture back: the same colours for every colour the picture uses
        const map = M.light(home, jw, used), rgba = M.paint(pic, map, jw, [[1, 2, 3]], [0, 0, 0]), back = M.fromPicture(pic, rgba, jw);
        for (const k of used) assert.deepStrictEqual(J[back[k]], J[map[k]], team + ' ' + r[1] + ': import of colour ' + k);
        jerseys++;
      }
    }
  }
  assert.ok(pics > 100 && jerseys > 60, pics + ' pictures, ' + jerseys + ' jerseys');
  // maps.csv
  const p = new Map([['BOS alt1', { team: 'BOS', jersey: 'alt1', method: 'light', map: [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 1, 15] }],
    ['ANA away', { team: 'ANA', jersey: 'away', method: 'edit', map: M.slot() }]]);
  const txt = M.format(p);
  assert.strictEqual(txt.split('\n')[0], 'team,jersey,method,map');
  assert.strictEqual(txt.split('\n')[1], 'ANA,away,edit,0123456789ABCDEF');
  assert.deepStrictEqual(M.parse(txt), new Map([...p].sort()));
  assert.strictEqual(M.parse('team,jersey,method,map\nBOS,home,edit,123\n').size, 0, 'a short map is ignored');
  console.log('ice-jersey-map: ' + pics + ' pictures, ' + jerseys + ' jerseys ok');
})().catch((e) => { console.error(e); process.exit(1); });
