#!/usr/bin/env node
/**
 * Every bundled league's PC jerseys shaded again (Abdul 2026-12-21: "a full pass of going back to flat and then going to
 * shaded"): each jersey's uniform in 95 PC shading at its default depth (R.restyleFamilies: each colour family's medium and
 * dark from its light; the crest as it is). The cartridge rows (colours.csv) are left as they are (Abdul 2026-12-21: "for
 * Genesis, what we had before"; he adjusts them by hand).
 *   node tools/reshade-leagues.js [league dir ...]    (default: every league under leagues/)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const R = require('../lib/roster-jerseys.js');

const ROOT = path.join(__dirname, '..', 'leagues');
function leagues() {
  const out = [];
  const walk = (d) => { if (fs.existsSync(path.join(d, 'pcjerseys.csv'))) out.push(d); for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory() && e.name !== 'art' && e.name !== 'pictures') walk(path.join(d, e.name)); };
  walk(ROOT); return out;
}
const hex = (c) => R.hex6(c);
for (const dir of process.argv.length > 2 ? process.argv.slice(2) : leagues()) {
  const pf = path.join(dir, 'pcjerseys.csv');
  const pl = fs.readFileSync(pf, 'utf8').split('\n');
  let np = 0;
  for (let i = 1; i < pl.length; i++) {
    const f = pl[i].split(','); if (f.length < 4 || !f[3].trim()) continue;
    const pc = f[3].trim().split(/\s+/).map(R.parseHex6);
    const from = Object.assign({}, R.shading(pc).style);
    const after = R.restyleFamilies(pc.map((c) => c.slice()), { mode: 'pc', depth: R.PC_DEPTH }, from);
    const cols = after.map(hex).join(' ');
    if (cols !== f[3].trim()) { f[3] = cols; pl[i] = f.join(','); np++; }
  }
  fs.writeFileSync(pf, pl.join('\n'));
  console.log(path.relative(ROOT, dir) + ': ' + np + ' PC jerseys shaded again');
}
