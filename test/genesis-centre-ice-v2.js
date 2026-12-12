// lib/genesis-centre-ice-v2.js against the handoff reference's own output (docs/centre-ice-handoff/tooling/reference, run with
// the PC-matched palettes): the port must give the same picture, pixel for pixel (Abdul 2026-12-11: replicate every step 1:1).
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const V = require('../lib/genesis-centre-ice-v2');
const { readPng } = require('../lib/photoderive');

const R = path.join(__dirname, '..');
const csv = fs.readFileSync(path.join(R, 'docs/centre-ice-handoff/tooling/palettes/colours_pc_matched.csv'), 'utf8').trim().split('\n').map((l) => l.split(','));
const words = (t, j) => csv.find((r) => r[0] === t && r[1] === j)[2].trim().split(' ').map((w) => parseInt(w, 16));
const png = (p) => readPng(fs.readFileSync(path.join(R, p)));
const cases = [['BOS', 'home', 'rink', 'bos_home_rink'], ['BOS', 'away', 'team', 'bos_away_team'], ['NYR', 'home', 'team', 'nyr_home_team'],
  ['SJS', 'home', 'rinkmode', 'sj_rinkmode'], ['FLA', 'alt1', 'team', 'fla_alt1_team'], ['BUF', 'away', 'team', 'buf_away_team']];
for (const [t, j, lk, f] of cases) {
  const prof = V.PROFILES[t];
  const logo = png('leagues/current/art/ice/big/' + (prof.filled ? 'filled/' : '') + t + '.png'), text = png('leagues/current/art/ice/big/text/' + t + '.png');
  const src = V.sources(prof, logo, text);
  const r = lk === 'rinkmode' ? V.build({ prof, src, words: words(t, j), mode: 'rink', sym: prof.sym.rink })
    : V.build({ prof, src, words: words(t, j), mode: 'team', lock: lk, sym: prof.sym[j] });
  const g = png('test/fixtures/centre-ice-v2/' + f + '.png');
  let diff = 0;
  for (let i = 0; i < 128 * 96; i++) for (let k = 0; k < 3; k++) if (r.rgb[i * 3 + k] !== g.rgba[i * 4 + k]) { diff++; break; }
  assert.strictEqual(diff, 0, f + ': pixels different from the reference');
}
console.log('genesis-centre-ice-v2: ok');
