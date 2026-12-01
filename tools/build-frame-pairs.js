#!/usr/bin/env node
/* Builds public/frame-pairs/ from an EA-NHL-Tools checkout (NHL-exclusive-sprites-PC-colors, Abdul's art and maps):
 *   pairs.json    the jersey editors' combined frame list: each NHL 94 Genesis frame once with its NHL 95 PC frame
 *                 (docs/coverage/map_pc_frame_to_genesis.csv, "94G native"), NHL 93's frames 94 does not have
 *                 (map_g93_frame.csv, "[93G-only]": the fights), and the PC frames the cartridge never had (the backport's)
 *   backport.json the backport (pc_to_genesis_backport: the PC's poses redrawn in the cartridge's style), decoded as
 *                 native/genposes.c decode() does: pixels palette line * 16 + colour, 0 clear, base64
 *   x93g.ppv, x94g.ppv  ppv_banks/X93G.PPV and X94G.PPV: NHL 93's and NHL 94's own frames drawn for the PC (tag: the frame)
 * Usage: node tools/build-frame-pairs.js <EA-NHL-Tools folder> */
'use strict';
const fs = require('fs');
const path = require('path');

const root = process.argv[2];
if (!root) { console.error('usage: node tools/build-frame-pairs.js <EA-NHL-Tools folder>'); process.exit(1); }
const X = path.join(root, 'NHL-exclusive-sprites-PC-colors');
const OUT = path.join(__dirname, '..', 'public', 'frame-pairs');
fs.mkdirSync(OUT, { recursive: true });

function csv(file) {
  const rows = [];
  const lines = fs.readFileSync(file, 'utf8').replace(/\r/g, '').split('\n').filter(Boolean);
  const split = (s) => { const out = []; let cur = '', q = false; for (const ch of s) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
  const head = split(lines[0]);
  for (const l of lines.slice(1)) { const f = split(l); const o = {}; head.forEach((h, i) => { o[h] = f[i] || ''; }); rows.push(o); }
  return rows;
}

// ---- pairs ----
const pcRows = csv(path.join(X, 'docs/coverage/map_pc_frame_to_genesis.csv'));
const g94Rows = csv(path.join(X, 'docs/coverage/map_g94_frame_to_pc.csv'));
const g93Rows = csv(path.join(X, 'docs/coverage/map_g93_frame.csv'));
const byG = new Map();
const pcOnly = [];
for (const r of pcRows) {
  const pc = Number(r.pc_frame);
  if (r.genesis_source.startsWith('94G native')) {
    const g = Math.round(Number(r.g94_frame));
    if (!byG.has(g)) byG.set(g, []);
    byG.get(g).push({ pc, mirrored: r.g94_mirrored === 'True' });
  } else if (r.genesis_source === 'backport') pcOnly.push(pc);
}
// one entry per 94G frame: its PC frame is the one in the same slot (the PC's numbers are the cartridge's less one, less nine
// after the goalie's ready frames: the nearest), the PC's other redraws of that frame (a referee, a mirrored look-alike) go
// with the PC's own frames, drawn on the Genesis side by that 94G frame
const g94 = [], pcAlso = [];
const lastG = Math.max(...g94Rows.map((r) => Number(r.g94_frame)));
for (let g = 1; g <= lastG; g++) {
  const l = (byG.get(g) || []).sort((a, b) => a.mirrored - b.mirrored || Math.min(Math.abs(a.pc - (g - 1)), Math.abs(a.pc - (g - 10))) - Math.min(Math.abs(b.pc - (g - 1)), Math.abs(b.pc - (g - 10))) || a.pc - b.pc);
  g94.push([g, l.length ? l[0].pc : -1]);
  for (const p of l.slice(1)) pcAlso.push([p.pc, g, p.mirrored ? 1 : 0]);
}
const g93 = g93Rows.filter((r) => /\[93G-only\]/.test(r.genesis_source)).map((r) => Number(r.g93_frame));
const pc = pcOnly.map((p) => [p, -1, 0]).concat(pcAlso).sort((a, b) => a[0] - b[0]);
fs.writeFileSync(path.join(OUT, 'pairs.json'), JSON.stringify({ g94, g93, pc }) + '\n');

// ---- the backport, decoded ----
const B = path.join(X, 'pc_to_genesis_backport');
const back = {};
const s16 = (b, o) => ((b[o] << 8 | b[o + 1]) << 16) >> 16;
for (const r of csv(path.join(B, 'frame_table.csv'))) {
  const pcs = fs.readFileSync(path.join(B, r.pieces_file)), tiles = fs.readFileSync(path.join(B, r.tiles_file));
  const n = pcs.length >> 3; if (!n) continue;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) {
    const p = i * 8, x = s16(pcs, p), y = s16(pcs, p + 2), w = ((pcs[p + 7] >> 2) & 3) + 1, h = (pcs[p + 7] & 3) + 1;
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 8 * w); y1 = Math.max(y1, y + 8 * h);
  }
  const W = x1 - x0, H = y1 - y0; if (W <= 0 || H <= 0 || W > 256 || H > 256) continue;
  const px = new Uint8Array(W * H);
  for (let i = 0; i < n; i++) {
    const p = i * 8, x = s16(pcs, p) - x0, y = s16(pcs, p + 2) - y0, w = ((pcs[p + 7] >> 2) & 3) + 1, h = (pcs[p + 7] & 3) + 1;
    const tile = pcs[p + 4] << 8 | pcs[p + 5], line = (pcs[p + 6] >> 5) & 3, hf = (pcs[p + 6] >> 3) & 1, vf = (pcs[p + 6] >> 4) & 1;
    for (let c = 0; c < w; c++) for (let rr = 0; rr < h; rr++) {
      const t = (tile + c * h + rr) * 32; if (t < 0 || t + 32 > tiles.length) continue;
      const tx = hf ? w - 1 - c : c, ty = vf ? h - 1 - rr : rr;
      for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 8; xx++) {
        let v = tiles[t + yy * 4 + (xx >> 1)]; v = xx & 1 ? v & 15 : v >> 4; if (!v) continue;
        px[(y + ty * 8 + (vf ? 7 - yy : yy)) * W + x + tx * 8 + (hf ? 7 - xx : xx)] = line * 16 + v;
      }
    }
  }
  back[r.pc_frame] = [W, H, -x0, -y0, Buffer.from(px).toString('base64')];
}
fs.writeFileSync(path.join(OUT, 'backport.json'), JSON.stringify(back) + '\n');
for (const b of ['X93G', 'X94G']) fs.copyFileSync(path.join(X, 'ppv_banks', b + '.PPV'), path.join(OUT, b.toLowerCase() + '.ppv'));
console.log('frame-pairs: %d 94G rows, %d 93G-only, %d PC-only, %d backport frames', g94.length, g93.length, pcOnly.length, Object.keys(back).length);
