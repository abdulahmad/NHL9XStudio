#!/usr/bin/env node
// The cartridge's centre ice crests of a league: art/ice/TEAM.png (Upright) and art/ice/turned/TEAM.png (Turned as arena),
// 48 x 32 in the home jersey's 16 colours, drawn by lib/crest-methods.js from the crest layouts that tools/league-logos.py
// bigs draws from the logo originals. Teams with no vector logo whose centre ice is the All-Star Game logo
// (art/logos/source/asg2027.png) are laid out from that picture (--asg).
//   python3 tools/league-logos.py bigs LEAGUE /tmp/bigs
//   node tools/ice-crest.js LEAGUE_DIR BIGS_DIR [--method=blend|M1|M3|M4|M5|M6|M7|pixel] [--normalize] [--asg] [--upright] [TEAM ...]
// The shipped crests are the older ones (Abdul 2026-12-14 10:19 PM: mostly better than 1.121's pixel converter); this makes
// any team's again by a picked method, as the League editor's "Remake from the team logo" does.
'use strict';
const fs = require('fs');
const path = require('path');
const CM = require('../lib/crest-methods');
const IMG = require('../lib/indexed-image');
const { readPng } = require('../lib/photoderive');

const args = process.argv.slice(2), flag = (k) => args.find((a) => a.startsWith('--' + k));
const [dir, bigs, ...only] = args.filter((a) => !a.startsWith('--'));
if (!dir || !bigs) { console.error('usage: node tools/ice-crest.js LEAGUE_DIR BIGS_DIR [--method=M] [--normalize] [--asg] [--upright] [TEAM ...]'); process.exit(2); }
const method = (flag('method') || '--method=blend').split('=')[1], normalize = !!flag('normalize'), asgToo = !!flag('asg');
if (!CM.METHODS.includes(method)) { console.error('no method ' + method + ' (' + CM.METHODS.join(' ') + ')'); process.exit(2); }
const rows = fs.readFileSync(path.join(dir, 'colours.csv'), 'utf8').replace(/\r/g, '').trim().split('\n').slice(1).map((l) => l.split(','));
const asgFile = path.join(dir, 'art/logos/source/asg2027.png');
const asg = asgToo && fs.existsSync(asgFile) ? readPng(fs.readFileSync(asgFile)) : null;
const asgTeams = new Set();
if (asg) {   // (sources.csv names the crests the All-Star Game logo makes)
  const line = fs.readFileSync(path.join(dir, 'art/logos/source/sources.csv'), 'utf8').split('\n').find((l) => l.startsWith('asg2027.png,')) || '';
  for (const m of line.matchAll(/crest\/([A-Z]{3})\.png/g)) asgTeams.add(m[1]);
}
let n = 0;
for (const [sub, out] of [['', 'art/ice'], ['turned', 'art/ice/turned']]) {
  if (sub && flag('upright')) continue;
  const from = path.join(bigs, sub), jobs = [];
  if (fs.existsSync(from)) for (const f of fs.readdirSync(from).filter((x) => /\.png$/i.test(x)).sort()) jobs.push([f.replace(/\.png$/i, ''), () => readPng(fs.readFileSync(path.join(from, f)))]);
  if (!sub) for (const t of asgTeams) jobs.push([t, () => CM.layout(asg, 8)]);
  fs.mkdirSync(path.join(dir, out), { recursive: true });
  for (const [t, big] of jobs) {
    if (only.length && !only.includes(t)) continue;
    const row = rows.find((r) => r[0] === t && r[1] === 'home'); if (!row) { console.log(t + ': no home row in colours.csv, skipped'); continue; }
    const words = row[2].trim().split(/\s+/).map((w) => parseInt(w, 16));
    const r = CM.render(big(), words, { method, normalize });
    fs.writeFileSync(path.join(dir, out, t + '.png'), Buffer.from(IMG.encodePng8(r.width, r.height, r.indices, r.palette)));
    console.log(path.join(out, t + '.png') + ' (' + method + (normalize ? ', team colours' : '') + ')');
    n++;
  }
}
console.log(n + ' crests');
