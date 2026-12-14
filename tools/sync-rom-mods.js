#!/usr/bin/env node
// sync-rom-mods.js: lib/rom-mods.json from the NHL 94 source's mods (NHL94Genesis next to this checkout, or NHL94G_DIR):
// each mod's (mods/NAME/, or mods/nose4web/FOLDER/ and mods/segacd/FOLDER/ in a family) name, title, about, who built it (by: its tools/credits.js builtBy, when the source has it), what it costs (cost: tools/modcost.py's speed and ROM space numbers)
// and how it goes with the others (needs, conflicts, group, parent, hidden),
// mods/presets.json and mods/sections.json (the menu's tree, each mod's section). The ROM mods page (public/mods.html) reads it; test/rom-mods.js says when it is out of date.
// Also lib/score-box92.js + lib/score-box92-logos/ (mods/scorebox92: the ROM build's score box logos, for its preview).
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
// the NHL 92 score box mod's logo making (crestShrink, snapTiles: plain maths) and its 1993-94 logos (16 x 16 PNGs)
const SB = path.join(__dirname, '..', 'lib', 'score-box92.js');
const SBLOGOS = path.join(__dirname, '..', 'lib', 'score-box92-logos');
const sbOf = (src) => fs.readFileSync(path.join(src, 'mods', 'scorebox92', 'scoreBox92.js'), 'utf8');
const sbLogos = (src) => { const d = path.join(src, 'mods', 'scorebox92', 'logos'); return fs.readdirSync(d).filter((f) => f.endsWith('.png')).sort().map((f) => [f, fs.readFileSync(path.join(d, f))]); };
const sbSame = (src) => fs.existsSync(SB) && fs.readFileSync(SB, 'utf8') === sbOf(src) && sbLogos(src).every(([f, b]) => fs.existsSync(path.join(SBLOGOS, f)) && fs.readFileSync(path.join(SBLOGOS, f)).equals(b));
const KEYS = ['title', 'code', 'about', 'credits', 'recommended', 'needs', 'conflicts', 'group', 'parent', 'hidden', 'needsEnv', 'settings', 'cost', 'section', 'source'];

function build(src) {
  const dir = path.join(src, 'mods');
  // who built each mod (the people its source and credits name, the EA game, or ours): the row's "by"
  const credFile = path.join(src, 'tools', 'credits.js');
  let by = null;
  if (fs.existsSync(credFile) && fs.existsSync(path.join(dir, 'credits.json'))) { const C = require(path.resolve(credFile)); const set = C.load(); by = (m) => C.byLabel(set, m); }
  // a mod is mods/NAME/mod.json, or in a family folder (mods/FAMILY/group.json, e.g. nose4web, segacd) mods/FAMILY/FOLDER/mod.json,
  // named the family's prefix + FOLDER unless its mod.json says "name" (NHL94Genesis tools/mods.lib.js list())
  const found = [];
  const read = (d, name) => { const j = JSON.parse(fs.readFileSync(path.join(d, 'mod.json'), 'utf8')); const o = { name: j.name || name }; for (const k of KEYS) if (j[k] != null) o[k] = j[k]; if (by) o.by = by({ ...j, name: o.name }); found.push(o); };
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const p = path.join(dir, d.name);
    if (fs.existsSync(path.join(p, 'mod.json'))) { read(p, d.name); continue; }
    if (!fs.existsSync(path.join(p, 'group.json'))) continue;
    const prefix = JSON.parse(fs.readFileSync(path.join(p, 'group.json'), 'utf8')).prefix || '';
    for (const e of fs.readdirSync(p, { withFileTypes: true })) if (e.isDirectory() && fs.existsSync(path.join(p, e.name, 'mod.json'))) read(path.join(p, e.name), prefix + e.name);
  }
  const mods = found.sort((a, b) => a.name.localeCompare(b.name));
  const pf = path.join(dir, 'presets.json');
  const presets = fs.existsSync(pf) ? JSON.parse(fs.readFileSync(pf, 'utf8')).presets || [] : [];
  const sf = path.join(dir, 'sections.json');
  const sections = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')).sections || [] : [];
  return JSON.stringify({ from: 'NHL94Genesis mods/ (tools/sync-rom-mods.js)', mods, presets, sections }, null, 1) + '\n';
}

if (require.main === module) {
  if (!fs.existsSync(path.join(SRC, 'mods'))) { console.error('No NHL94Genesis mods/ at ' + SRC + ' (set NHL94G_DIR)'); process.exit(2); }
  const text = build(SRC);
  if (process.argv.includes('--check')) {
    const same = fs.existsSync(OUT) && fs.readFileSync(OUT, 'utf8') === text && fs.existsSync(ART) && fs.readFileSync(ART, 'utf8') === artOf(SRC) && sbSame(SRC);
    console.log(same ? 'lib/rom-mods.json, lib/rink-art.js and lib/score-box92* are up to date' : 'lib/rom-mods.json, lib/rink-art.js or lib/score-box92* is out of date: node tools/sync-rom-mods.js');
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(OUT, text);
  fs.writeFileSync(ART, artOf(SRC));
  fs.writeFileSync(SB, sbOf(SRC));
  fs.mkdirSync(SBLOGOS, { recursive: true });
  for (const [f, b] of sbLogos(SRC)) fs.writeFileSync(path.join(SBLOGOS, f), b);
  console.log('lib/rom-mods.json: ' + JSON.parse(text).mods.length + ' mods, ' + JSON.parse(text).presets.length + ' presets');
}
module.exports = { build, artOf, sbOf, sbLogos, sbSame, SRC, OUT, ART, SB, SBLOGOS };
