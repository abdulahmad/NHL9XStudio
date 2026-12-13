/** The original logos every bundled league keeps (leagues/<league>/art/logos/source/, tools/league-logos.py; Abdul
 *  2026-12-12): every logo picture of a league has its original (or a row saying none was found), every original is listed
 *  with where it came from. That the pictures are what the originals make is checked by `python3 tools/league-logos.py make
 *  --check` (needs cairosvg, not in CI). */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'leagues');
const KINDS = ['logo', 'dark', 'flag', 'shield', 'raster', 'gap'];
function csv(text) {
  const rows = [];
  for (const line of text.split('\n').filter(Boolean)) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); rows.push(out);
  }
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
}
const walk = (d, r = '') => fs.readdirSync(path.join(d, r), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(d, r + e.name + '/') : [r + e.name]);

let leagues = 0;
for (const name of fs.readdirSync(ROOT).sort()) {
  const dir = path.join(ROOT, name);
  if (!fs.existsSync(path.join(dir, 'teams.csv'))) continue;
  leagues++;
  const src = path.join(dir, 'art', 'logos', 'source');
  assert.ok(fs.existsSync(path.join(src, 'sources.csv')), `${name}: art/logos/source/sources.csv`);
  const rows = csv(fs.readFileSync(path.join(src, 'sources.csv'), 'utf8'));
  const listed = new Set(rows.map((r) => r.file).filter(Boolean));
  for (const r of rows) {
    assert.ok(KINDS.includes(r.kind), `${name}: ${r.file || r.pictures}: kind ${r.kind}`);
    if (r.kind === 'gap') { assert.ok(r.pictures && r.note, `${name}: a gap row names its pictures and says why`); continue; }
    assert.ok(fs.existsSync(path.join(src, r.file)), `${name}: ${r.file} listed but missing`);
    if (/\.svg$/i.test(r.file)) assert.match(fs.readFileSync(path.join(src, r.file), 'latin1').slice(0, 300), /<svg/, `${name}: ${r.file} is an SVG`);
    if (r.url) assert.match(r.url, /^https:\/\//, `${name}: ${r.file} url`);
    if (['logo', 'dark'].includes(r.kind) && r.url && /\.svg$/i.test(r.file)) assert.match(r.url, /assets\.nhle\.com\/logos\/nhl\/svg\/[A-Z]{3}_\w+\.svg(\?season=\d{8})?$/, `${name}: ${r.file}: nhl.com's SVG`);
    if (['dark', 'raster'].includes(r.kind) && !/\.svg$/i.test(r.file) && !/asg2027/.test(r.file)) assert.ok((r.url || /\bsupplied\b/.test(r.note)) && r.note, `${name}: ${r.file}: a picture original says where it came from (a url, or who supplied it)`);
    if (/sportslogos\.net/.test(r.url)) assert.match(r.note, /credit SportsLogos\.Net/, `${name}: ${r.file}: SportsLogos.Net credited`);
  }
  for (const f of walk(src)) if (f !== 'sources.csv') assert.ok(listed.has(f), `${name}: art/logos/source/${f} is not in sources.csv`);
  // every logo picture has an origin
  const made = new Set();
  for (const r of rows) {
    const t = r.team, base = r.file && path.basename(r.file).replace(/\.\w+$/, '');
    if (r.kind === 'logo') ['', 'rgba/', 'crest/', 'turned/'].forEach((d) => made.add(d + t + '.png'));
    if (r.kind === 'flag' || r.kind === 'shield') ['', 'rgba/'].forEach((d) => made.add(d + t + '.png'));
    if (r.kind === 'dark') made.add('dark/' + base + '.png');
    if (r.kind === 'gap' || r.kind === 'raster') r.pictures.split(/\s+/).filter(Boolean).forEach((p) => made.add(p));
  }
  const logos = path.join(dir, 'art', 'logos');
  for (const f of walk(logos)) {
    if (f.startsWith('source/') || !/\.png$/i.test(f)) continue;
    assert.ok(made.has(f), `${name}: art/logos/${f} has no original in art/logos/source/sources.csv`);
  }
  // each NHL team (an nhl.com logo row) has its light and dark original
  for (const r of rows.filter((x) => x.kind === 'logo')) assert.ok(rows.some((x) => x.kind === 'dark' && x.file === 'dark/' + r.team + '.svg'), `${name}: ${r.team}: dark original`);
}
assert.ok(leagues >= 4, 'the bundled leagues');
console.log(`league-logos: ${leagues} leagues, every logo picture has its original`);
