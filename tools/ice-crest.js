#!/usr/bin/env node
// The cartridge's centre ice crests of a league: art/ice/TEAM.png (Upright) and art/ice/turned/TEAM.png (Turned as arena),
// 48 x 32 in the home jersey's 16 colours, made by lib/crest-convert.js from the crest layouts that tools/league-logos.py
// bigs draws from the logo originals (Abdul 2026-12-14: the Rangers' crest came out as navy dots on grey).
//   python3 tools/league-logos.py bigs LEAGUE /tmp/bigs && node tools/ice-crest.js LEAGUE /tmp/bigs [TEAM ...]
'use strict';
const fs = require('fs');
const path = require('path');
const CC = require('../lib/crest-convert');
const IMG = require('../lib/indexed-image');
const { readPng } = require('../lib/photoderive');

const [dir, bigs, ...only] = process.argv.slice(2);
if (!dir || !bigs) { console.error('usage: node tools/ice-crest.js LEAGUE_DIR BIGS_DIR [TEAM ...]'); process.exit(2); }
const rows = fs.readFileSync(path.join(dir, 'colours.csv'), 'utf8').replace(/\r/g, '').trim().split('\n').slice(1).map((l) => l.split(','));
let n = 0;
for (const [sub, out] of [['', 'art/ice'], ['turned', 'art/ice/turned']]) {
  const from = path.join(bigs, sub); if (!fs.existsSync(from)) continue;
  fs.mkdirSync(path.join(dir, out), { recursive: true });
  for (const f of fs.readdirSync(from).filter((x) => /\.png$/i.test(x)).sort()) {
    const t = f.replace(/\.png$/i, ''); if (only.length && !only.includes(t)) continue;
    const row = rows.find((r) => r[0] === t && r[1] === 'home'); if (!row) { console.log(t + ': no home row in colours.csv, skipped'); continue; }
    const words = row[2].trim().split(/\s+/).map((w) => parseInt(w, 16));
    const r = CC.convert(readPng(fs.readFileSync(path.join(from, f))), words, { box: true });
    fs.writeFileSync(path.join(dir, out, f), Buffer.from(IMG.encodePng8(r.width, r.height, r.indices, r.palette)));
    console.log(path.join(out, f) + ': ' + r.classes.map((c) => '#' + c.rgb.map((v) => v.toString(16).padStart(2, '0')).join('') + '->' + c.slot).join(' '));
    n++;
  }
}
console.log(n + ' crests');
