#!/usr/bin/env node
// Realistic centre ice for the real cartridge (ROM): art/ice/full/TEAM.png for every team of a league folder that has
// art/ice/rgba/TEAM.png (+ art/ice/text), from lib/genesis-centre-ice-auto.js's best team palette build (team, or team +
// the rink's line tiles), indexed for the ROM loader (NHL94Genesis docs/CENTRE_ICE_ROM.md, LEAGUE_CREST=full):
// colours 0-15 the home jersey's line, 16-31 the rink's line 0.
//   node tools/ice-full.js [--realistic] LEAGUE_DIR [TEAM ...]
// --realistic: art/ice/realistic/TEAM.png, the logo alone in the game's circle (stock ring and line kept; LEAGUE_CREST=realistic)
'use strict';
const fs = require('fs');
const path = require('path');
const A = require('../lib/genesis-centre-ice-auto');
const IMG = require('../lib/indexed-image');
const { readPng } = require('../lib/photoderive');

const argv = process.argv.slice(2), REAL = argv[0] === '--realistic';
if (REAL) argv.shift();
const [dir, ...only] = argv;
if (!dir) { console.error('usage: node tools/ice-full.js LEAGUE_DIR [TEAM ...]'); process.exit(2); }
const rows = fs.readFileSync(path.join(dir, 'colours.csv'), 'utf8').replace(/\r/g, '').trim().split('\n').slice(1).map((l) => l.split(','));
const rgbaDir = path.join(dir, 'art/ice/rgba'), out = path.join(dir, REAL ? 'art/ice/realistic' : 'art/ice/full');
fs.mkdirSync(out, { recursive: true });
let n = 0;
for (const f of fs.readdirSync(rgbaDir).filter((f) => /\.png$/i.test(f)).sort()) {
  const t = f.replace(/\.png$/i, '');
  if (only.length && !only.includes(t)) continue;
  const row = rows.find((r) => r[0] === t && r[1] === 'home');
  if (!row) { console.log(t + ': no home row in colours.csv, skipped'); continue; }
  const words = row[2].trim().split(/\s+/).map((w) => parseInt(w, 16));
  // (the big picture (164 x 130) when there is one: more detail to supersample from, as the importer does)
  const bp = path.join(dir, 'art/ice/big', f), big = fs.existsSync(bp);
  const tp = path.join(dir, big ? 'art/ice/big/text' : 'art/ice/text', f);
  const fp = path.join(dir, 'art/ice/big/filled', f), lp = big && fs.existsSync(fp) ? fp : big ? bp : path.join(rgbaDir, f);
  const opts = { team: t, logo: readPng(fs.readFileSync(lp)), text: fs.existsSync(tp) ? readPng(fs.readFileSync(tp)) : null, words, ice: 'cyan', line: A.lineType(t) };
  const builds = REAL ? (opts.logo.w === 164 ? [A.realistic(opts)] : []) : A.auto(opts);
  const b = builds.find((x) => x.lock !== 'rink' && x.fits);
  if (!b) { console.log(t + ': no team palette build fits the tile budget, skipped'); continue; }
  const R = A.toRom(b, words);
  fs.writeFileSync(path.join(out, f), Buffer.from(IMG.encodePng8(R.w, R.h, R.indices, R.palette)));
  console.log(t + ': ' + (b.engine || 'v1') + ' ' + b.lock + (b.scale && b.scale !== 1 ? ' x' + b.scale : '') + (b.iceFallback ? ' + ice fallback' : '') + ', ' + b.tiles + ' tiles, dE ' + b.dE.toFixed(1));
  n++;
}
console.log(n + ' pictures -> ' + out);
