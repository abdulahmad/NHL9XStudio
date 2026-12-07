#!/usr/bin/env node
// sync-rom-mods.js: lib/rom-mods.json from the NHL 94 source's mods (NHL94Genesis next to this checkout, or NHL94G_DIR):
// each mods/NAME/mod.json's name, title, about and how it goes with the others (needs, conflicts, group, parent, hidden),
// and mods/presets.json. The ROM mods page (public/mods.html) reads it; test/rom-mods.js says when it is out of date.
// Also lib/rink-art.js: mods/rink-art/rinkArt.js copied whole, the code the ROM build draws the look mods' rinks with
// (public/rink-art-loader.js runs it in the browser), so the page's pictures are the build's.
//   node tools/sync-rom-mods.js [--check]
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = process.env.NHL94G_DIR || path.join(__dirname, '..', '..', 'NHL94Genesis');
const OUT = path.join(__dirname, '..', 'lib', 'rom-mods.json');
const ART = path.join(__dirname, '..', 'lib', 'rink-art.js');
const artOf = (src) => fs.readFileSync(path.join(src, 'mods', 'rink-art', 'rinkArt.js'), 'utf8');
const KEYS = ['title', 'about', 'needs', 'conflicts', 'group', 'parent', 'hidden', 'needsEnv', 'settings'];

function build(src) {
  const dir = path.join(src, 'mods');
  const mods = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'mod.json')))
    .map((d) => { const j = JSON.parse(fs.readFileSync(path.join(dir, d.name, 'mod.json'), 'utf8')); const o = { name: d.name }; for (const k of KEYS) if (j[k] != null) o[k] = j[k]; return o; })
    .sort((a, b) => a.name.localeCompare(b.name));
  const pf = path.join(dir, 'presets.json');
  const presets = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')).presets || [] : [];
  return JSON.stringify({ from: 'NHL94Genesis mods/ (tools/sync-rom-mods.js)', mods, presets }, null, 1) + '\n';
}

if (require.main === module) {
  if (!fs.existsSync(path.join(SRC, 'mods'))) { console.error('No NHL94Genesis mods/ at ' + SRC + ' (set NHL94G_DIR)'); process.exit(2); }
  const text = build(SRC);
  if (process.argv.includes('--check')) {
    const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text && fs.existsSync(ART) && fs.readFileSync(ART, 'utf8') === artOf(SRC);
    console.log(same ? 'lib/rom-mods.json and lib/rink-art.js are up to date' : 'lib/rom-mods.json or lib/rink-art.js is out of date: node tools/sync-rom-mods.js');
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(OUT, text);
  fs.writeFileSync(ART, artOf(SRC));
  console.log('lib/rom-mods.json: ' + JSON.parse(text).mods.length + ' mods, ' + JSON.parse(text).presets.length + ' presets');
}
module.exports = { build, artOf, SRC, OUT, ART };
