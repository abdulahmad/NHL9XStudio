#!/usr/bin/env node
/* Builds public/pcs-preview-sprites.js: a minimal NHL 95 PC player sprite bundle for the League editor
 * Mods (ROM) tab (public/pcs-picker.js frames 369 and 605). Sources (first found):
 *   NHL_PC95_DIR, roms/nhl95pc/, pc95/, or roms/nhl95.iso via lib/pc95 catalog.
 * Usage: node tools/build-pcs-preview-sprites.js [--frames 369,605]
 * Without a game install the script keeps the existing bundle if frames still render; use --force-synthetic to replace. */
'use strict';
const fs = require('fs');
const path = require('path');
const pc95 = require('../lib/pc95');

const ROOT = path.join(__dirname, '..');
const OUT_JS = path.join(ROOT, 'public', 'pcs-preview-sprites.js');
const POSES_DEFAULT = [369, 605];

function argFrames() {
  const i = process.argv.indexOf('--frames');
  if (i < 0 || !process.argv[i + 1]) return POSES_DEFAULT;
  return process.argv[i + 1].split(',').map((x) => Number(x.trim())).filter((n) => n > 0);
}

/** Player sheet file covering frame n (1-based). */
function sheetName(frame) {
  const idx = frame - 1;
  const start = Math.floor(idx / 50) * 50;
  const end = start + 49;
  if (start >= 1000) return String(start).padStart(4, '0') + String(end).padStart(4, '0') + '.PPV';
  return String(start).padStart(3, '0') + '_' + String(end).padStart(3, '0') + '.PPV';
}

function findSource() {
  const dirs = [
    process.env.NHL_PC95_DIR,
    path.join(ROOT, 'roms', 'nhl95pc'),
    path.join(ROOT, 'pc95')
  ].filter(Boolean).map((d) => path.resolve(d));
  for (const dir of dirs) {
    if (fs.existsSync(path.join(dir, '000_049.PPV')) || fs.existsSync(path.join(dir, '000_049.ppv'))) return { kind: 'dir', dir };
  }
  const isos = ['nhl95pc.iso', 'nhl95.iso', 'nhl95pc.img', 'nhl95.img'].map((n) => path.join(ROOT, 'roms', n));
  for (const iso of isos) {
    if (fs.existsSync(iso)) return { kind: 'iso', iso };
  }
  return null;
}

function readFromDir(dir, name) {
  const want = name.toLowerCase();
  for (const n of fs.readdirSync(dir)) {
    if (n.toLowerCase() === want) return fs.readFileSync(path.join(dir, n));
  }
  return null;
}

function readFromIso(isoPath, name) {
  let iso9660;
  try { iso9660 = require(path.join(ROOT, 'lib', 'iso9660')); } catch (e) { return null; }
  let iso;
  try { iso = iso9660.openFile(isoPath); } catch (e) { return null; }
  try {
    const cat = pc95.catalogFromPaths(iso.names(), (rel) => iso.read(rel));
    const want = name.toLowerCase();
    for (const rel of cat.spriteFiles || []) {
      if (rel.split(/[/\\]/).pop().toLowerCase() === want) return iso.read(rel);
    }
    return null;
  } finally {
    if (iso.close) iso.close();
  }
}

function spitHeader(type, w, h) {
  const b = Buffer.alloc(16);
  b[0] = type;
  b.writeInt16LE(w, 4);
  b.writeInt16LE(h, 6);
  return b;
}

/** One SHPI bank with 50 SPIT slots; fill slot `local` with a jersey-like silhouette for previews. */
function syntheticSheet(start, local) {
  const w = 36;
  const h = 52;
  const px = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 255;
    const cx = w / 2;
    if (y < 10 && Math.abs(x - cx) < 5) v = 191; // helmet
    else if (y < 10 && Math.abs(x - cx) < 8) v = 190;
    else if (y >= 10 && y < 28 && Math.abs(x - cx) < 11) v = y < 18 ? 165 : (y < 22 ? 166 : 167); // jersey
    else if (y >= 28 && y < 40 && Math.abs(x - cx) < 9) v = y < 34 ? 177 : 180; // pants
    else if (y >= 40 && Math.abs(x - cx) < 7) v = 182; // socks
    else if (y >= 10 && y < 35 && x < cx - 10) v = 156; // arm
    else if (y >= 10 && y < 35 && x > cx + 10) v = 156;
    if (v !== 255) px[y * w + x] = v;
  }
  const spit = Buffer.concat([spitHeader(123, w, h), px]);
  const tiny = Buffer.concat([spitHeader(123, 1, 1), Buffer.from([255])]);
  const spits = Array.from({ length: 50 }, (_, i) => (i === local ? spit : tiny));
  const head = 16 + spits.length * 8;
  let at = head;
  const parts = [Buffer.alloc(head)];
  parts[0].write('SHPI', 0);
  parts[0].writeUInt32LE(head + spits.reduce((n, s) => n + s.length, 0), 4);
  parts[0].writeUInt32LE(spits.length, 8);
  parts[0].write('GIMX', 12);
  for (let i = 0; i < spits.length; i++) {
    parts[0].write(String(i).padStart(4, '0'), 16 + i * 8);
    parts[0].writeUInt32LE(at, 20 + i * 8);
    at += spits[i].length;
    parts.push(spits[i]);
  }
  return Buffer.concat(parts);
}

function bundleForPoses(poses, src) {
  const sheets = [...new Set(poses.map(sheetName))];
  const files = [];
  for (const name of sheets) {
    let data = null;
    if (src && src.kind === 'dir') data = readFromDir(src.dir, name);
    if (src && src.kind === 'iso' && !data) data = readFromIso(src.iso, name);
    if (!data) {
      const start = rangeOfName(name).start;
      const need = poses.filter((f) => sheetName(f) === name).map((f) => f - 1 - start);
      const local = need[0];
      data = syntheticSheet(start, local);
      console.warn('synthetic', name, '(slot', local + '): no NHL 95 PC install for', name);
    }
    files.push({ name, data });
  }
  return pc95.encodeBundle(files);
}

function rangeOfName(name) {
  const r = pc95.rangeOf(name);
  if (r) return r;
  const m = /^(\d{3})_(\d{3})$/i.exec(name);
  return { start: parseInt(m[1], 10), end: parseInt(m[2], 10) };
}

function verify(bundle, poses) {
  const bank = pc95.openSpriteBundle(bundle, 'nhl95pc');
  for (const p of poses) {
    const f = bank.renderFrame(p);
    if (!f || !f.width) throw new Error('frame ' + p + ' did not decode');
  }
  return bank;
}

function writeJs(bundle, poses, note) {
  const b64 = Buffer.from(bundle).toString('base64');
  const js = `/* Bundled NHL 95 PC sprite sheets for League editor Mods (ROM) jersey previews (public/pcs-picker.js).
 * Frames: ${poses.join(', ')}. ${note}
 * Regenerate: node tools/build-pcs-preview-sprites.js (needs roms/nhl95pc or pc95/). */
(function (root) {
  'use strict';
  const b64 = ${JSON.stringify(b64)};
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  root.NhlPcsPreviewSprites = { bundle: out, poses: ${JSON.stringify(poses)} };
}(typeof self !== 'undefined' ? self : globalThis));
`;
  fs.writeFileSync(OUT_JS, js);
  console.log('Wrote', OUT_JS, '(' + bundle.length + ' bytes, frames', poses.join(', ') + ')');
}

function main() {
  const poses = argFrames();
  const forceSyn = process.argv.includes('--force-synthetic');
  const src = forceSyn ? null : findSource();
  if (src) console.log('Source:', src.kind === 'dir' ? src.dir : src.iso);
  else if (!forceSyn) console.warn('No NHL 95 PC install found; using synthetic shapes (or pass --force-synthetic)');
  const bundle = bundleForPoses(poses, forceSyn ? null : src);
  verify(bundle, poses);
  const note = src ? 'From NHL 95 PC install.' : 'Synthetic placeholder until rebuilt from roms/nhl95pc.';
  writeJs(bundle, poses, note);
}

main();