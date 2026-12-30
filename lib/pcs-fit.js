/**
 * PC-style jerseys on the cartridge (the NHL94Genesis pcsprites ROM mod): how well each jersey of a league draws on each
 * template, so the League editor can pick the ROM's templates and every jersey's fallback.
 *
 * A JavaScript copy of the mod's fit maths (the PC sprites work's round 5 scripts: base.py, sub.py, sub2.py, fam.py,
 * group3.py, fallback2.py; flat.py's shades). test/pcs-fit.js checks it against the Python's numbers.
 *
 *   A jersey (pcjerseys.csv: 112 PC colours, 0x90 ... 0xFF) is cut into parts (its super template: universal, waistDots ...),
 *   each part flattened to its team colour (families: colours within dE 28 are one), shaded by Abdul's rule, then made
 *   simpler step by step (STEPS) until it fits the cartridge's 15 colours. Its "partition" says which colour numbers share
 *   a palette slot. A template is a group of jerseys whose partitions still fit 15 colours together (group3 agglo, cap at
 *   "stripes flat"). A jersey on a template it is not in: each slot takes the one of its colours there that costs least,
 *   the cost is the pixel-weighted Lab distance (dE) from its own look, plus a penalty for a part broken in two. Which of the
 *   chosen templates a jersey wears also weighs its yoke (yokePen), as the mod's gen7.py does.
 *
 * Inputs: pcjerseys.csv's text (and, for the preview, nothing else: the PC sprites come from the user's game).
 * The numbers in DATA are counts of how often each PC colour number is painted on NHL 95 PC's skater frames (W, IW), Abdul's
 * part map (M, LAY) and the six fixed colours the records give (black, the blade, skin): no pictures.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pcs-fit-data.js'));
  else root.NhlPcsFit = factory(root.NhlPcsFitData);
}(typeof self !== 'undefined' ? self : this, function (DATA) {
  'use strict';

  const ZZ = DATA.ZZ;
  const W = DATA.W;
  const w = (v) => W[v] || 0;
  const FIXV = DATA.FIXV;                     // K BL SL SM SD ST -> PC colour number
  const FIXK = Object.keys(FIXV);
  const ITEMS = ZZ.map(String).concat(FIXK);  // the palette's items: the uniform's colour numbers, then the fixed six
  const IW = DATA.IW;
  const IWSUM = ITEMS.reduce((s, i) => s + IW[i], 0);
  const STEPS = ['full', 'neck+stick = skin dark', 'blade = boot black', 'skin light+mid = mid', 'stripes flat',
    'socks/arm areas flat', 'body 3 -> 2', 'helmet flat', 'pants flat', 'all skin mid (last resort)'];
  const BUDGET = 15;
  const KEEP = new Set(['jersey', 'goalieMask', 'pants', 'helmet', 'socks', 'armUpper', 'forearm']);
  const AREAS = ['socks', 'armUpper', 'forearm'];
  const LAY = DATA.LAY.map(([tn, parts]) => [tn, parts]);   // [[super template, [[part, [colour numbers]]]]]
  const SHI = { light: 0, medium: 1, dark: 2 };

  // ---- colour ----
  const labCache = new Map();
  function lab(c) {
    const k = c[0] * 65536 + c[1] * 256 + c[2];
    let r = labCache.get(k); if (r) return r;
    const l = c.map((x) => { x /= 255; return x > 0.04045 ? Math.pow((x + 0.055) / 1.055, 2.4) : x / 12.92; });
    const X = (0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.9505, Y = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2],
      Z = (0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.089;
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const fx = f(X), fy = f(Y), fz = f(Z);
    r = [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
    if (Number.isInteger(k)) labCache.set(k, r);
    return r;
  }
  function dEl(a, b) { const p = lab(a), q = lab(b); return Math.sqrt((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2); }
  const G512 = []; for (let r = 0; r < 253; r += 36) for (let g = 0; g < 253; g += 36) for (let b = 0; b < 253; b += 36) G512.push([r, g, b]);
  const G512L = G512.map(lab);
  const g3Cache = new Map();
  /** the nearest of the cartridge's 512 colours (as 8-bit, steps of 36) by eye (Lab) */
  function g3(c) {
    const k = c.join(','); let r = g3Cache.get(k); if (r) return r;
    const L = lab(c); let best = 0, bd = Infinity;
    for (let i = 0; i < 512; i++) { const q = G512L[i], d = (q[0] - L[0]) ** 2 + (q[1] - L[1]) ** 2 + (q[2] - L[2]) ** 2; if (d < bd) { bd = d; best = i; } }
    r = G512[best]; g3Cache.set(k, r); return r;
  }
  function lch(c) { const [L, a, b] = lab(c); let h = Math.atan2(b, a) * 180 / Math.PI; h = ((h % 360) + 360) % 360; return [L, Math.hypot(a, b), h]; }
  function sameFamily(c1, c2) {
    const [L1, C1, h1] = lch(c1), [L2, C2, h2] = lch(c2);
    if (L1 < 22 && L2 < 22) return true;
    if (Math.min(L1, L2) < 22 && Math.abs(L1 - L2) < 22) return true;
    const dh = Math.min(Math.abs(h1 - h2), 360 - Math.abs(h1 - h2));
    if (C1 > 14 && C2 > 14) return dh < 32 && Math.abs(L1 - L2) < 45;
    if (C1 <= 14 && C2 <= 14) return Math.abs(L1 - L2) < 45;
    return Math.max(C1, C2) < 26 && Math.abs(L1 - L2) < 30;
  }
  /** Abdul's shades (generateJerseyPalette.js via flat.py): [light, medium, dark] of a 3-bit colour */
  function shades3(c) {
    let m = c.slice(); const grey = m[0] === m[1] && m[1] === m[2], mask = grey ? [1, 1, 1] : m.map((x) => (x > 0 ? 1 : 0));
    const clip = (x) => Math.max(0, Math.min(252, x));
    if (m.some((x, i) => x - 36 * mask[i] < 0)) m = m.map((x, i) => clip(x + 36 * mask[i]));
    if (m.some((x, i) => x + 36 * mask[i] > 252)) m = m.map((x, i) => clip(x - 36 * mask[i]));
    return [m.map((x, i) => clip(x + 36 * mask[i])), m.slice(), m.map((x, i) => clip(x - 36 * mask[i]))];
  }
  const snapUp = (c) => c.map((x) => Math.min(252, Math.floor(x / 36 + 0.5) * 36));
  const ck = (c) => c[0] + ',' + c[1] + ',' + c[2];

  // ---- a jersey ----
  /** pairs of a list */
  function allPairs(cs, f) { for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) if (!f(cs[a], cs[b])) return false; return true; }
  function partOk(col, zs) { return allPairs(zs.filter((v) => w(v) > 0).map((v) => col[v]), sameFamily); }
  function split(col, zs) {
    const groups = [];
    for (const v of zs.slice().sort((a, b) => w(b) - w(a))) {
      const g = groups.find((g) => g.every((u) => sameFamily(col[v], col[u])));
      if (g) g.push(v); else groups.push([v]);
    }
    return groups;
  }
  /** its super template and parts (base.py classify) */
  function classify(j) {
    const bad = LAY.map(([tn, L]) => [tn, L, L.filter(([, zs]) => !partOk(j.col, zs)).map(([p]) => p)]);
    const ok = bad.find((b) => !b[2].length);
    if (ok) { j.sup = ok[0]; j.lay = ok[1]; return; }
    let best = null;
    bad.forEach((b, i) => {
      const cost = b[1].filter(([p]) => b[2].includes(p)).reduce((s, [, zs]) => s + zs.reduce((t, v) => t + w(v), 0), 0);
      if (!best || cost < best.cost) best = { cost, i, b };
    });
    const [tn, L, broken] = best.b, out = [];
    for (const [p, zs] of L) {
      if (broken.includes(p)) split(j.col, zs).forEach((g, i) => out.push([p + '.' + (i + 1), g.slice().sort((a, b) => a - b)]));
      else out.push([p, zs]);
    }
    j.sup = 'split:' + tn; j.lay = out;
  }
  // yoke line 1 (0xA2): light, as NHL 95 PC paints it (DATA.M, the ROM's tdef.json; Abdul 2026-12-21), or medium like the
  // other yoke lines for the ROM sizes a league keeps it medium at (setYoke1)
  let YOKE1 = 'light';
  function labels(j, pal) {
    const out = {};
    for (const [p, zs] of j.lay) {
      const [idx, sh] = DATA.M[p.split('.')[0]], lb = {};
      idx.forEach((i, k) => { lb[i] = SHI[sh[k]]; });
      for (const v of zs) out[v] = [p, v in lb ? lb[v] : 1];
    }
    for (const [v, s] of [[0xBF, 0], [0xBE, 1]]) if (out[v]) out[v] = [out[v][0], s];
    // (fam.py, Abdul 2026-12-07 5:33 PM: a dark or coloured helmet, its lit colour under Lab L 75, takes its medium and dark)
    if (pal && out[0xBF] && j.col[0xBF] && lab(j.col[0xBF])[0] < 75) for (const [v, s] of [[0xBF, 1], [0xBE, 2]]) if (out[v]) out[v] = [out[v][0], s];
    if (YOKE1 === 'medium' && out[0xA2]) out[0xA2] = [out[0xA2][0], 1];   // (the ROM's PCS_YOKE1=medium: rosters.ini rom_yoke1_medium)
    return out;
  }
  /** part -> its family's colour (3-bit), the labels, part -> family (fam.py families) */
  // (pal: as gen7.py makes the ROM's palettes (PCS_GREYS=1): two greys 15 Lab L apart are two team colours, the family's
  // medium fitted (fitFamilies), a dark helmet its medium and dark. Without it: the templates' grouping, as the Python
  // test fixture has it)
  function families(j, pal) {
    const lb = labels(j, pal), fd = {};
    for (const [p, zs0] of j.lay) {
      const zs = zs0.filter((v) => w(v)), med = zs.filter((v) => lb[v][1] === 1), from = med.length ? med : zs;
      let m = from[0]; for (const v of from) if (w(v) > w(m)) m = v;
      fd[p] = j.col[m];
    }
    const area = (p) => j.lay.find((x) => x[0] === p)[1].reduce((s, v) => s + w(v), 0);
    const order = j.lay.map(([p]) => p).filter((p) => p in fd).sort((a, b) => area(b) - area(a));
    const cols = [], famof = {};
    for (const p of order) {
      let hit = cols.findIndex((rep) => dEl(rep, fd[p]) < 28 && !(pal && Math.max(...rep) - Math.min(...rep) < 24 && Math.max(...fd[p]) - Math.min(...fd[p]) < 24 && Math.abs(lab(rep)[0] - lab(fd[p])[0]) >= 15));
      if (hit < 0) { cols.push(fd[p]); hit = cols.length - 1; }
      famof[p] = hit;
    }
    const out = {}; for (const p of Object.keys(fd)) out[p] = g3(cols[famof[p]]);
    return pal ? fitFamilies(j, { fd: out, lb, famof }) : { fd: out, lb, famof };
  }
  /**
   * fam.py fitwrap (PCS_FIT=1, the ROM's default): a family's 3-bit medium is the colour whose shades (shades3) come closest to
   * ALL its PC colours, each number at its own shade, weighted by how much it is painted (RGB distance). The candidates: each
   * number's nearest 3-bit colour and the family's, one level (36) either side (live channels; a grey all three), and each
   * number rounded per channel; a channel the family's most painted colour rounds to 0 stays 0 (an orange keeps its green out).
   */
  function fitFamilies(j, base) {
    const { fd, lb, famof } = base, zs = {};
    for (const [p, vs] of j.lay) for (const v of vs) if (w(v)) (zs[famof[p]] = zs[famof[p]] || []).push([v, lb[v][1]]);
    const best = {};
    for (const f of Object.keys(zs)) {
      const lst = zs[f], rep = fd[Object.keys(fd).find((p) => String(famof[p]) === f)], cands = new Map();
      const add = (c) => cands.set(ck(c), c);
      for (const [v] of lst.concat([[null, 1]])) {
        const b = v != null ? g3(j.col[v]) : rep, grey = b[0] === b[1] && b[1] === b[2];
        for (const d of [-36, 0, 36]) add(b.map((x) => Math.max(0, Math.min(252, x + d * (grey ? 1 : x > 0 ? 1 : 0)))));
      }
      for (const [v] of lst) add(j.col[v].map((x) => Math.min(252, Math.round(x / 36) * 36)));
      let dom = lst[0][0]; for (const [v] of lst) if (w(v) > w(dom)) dom = v;
      const weak = [0, 1, 2].filter((k) => j.col[dom][k] < 18);
      const cs = new Map(); for (const c of cands.values()) { const q = c.map((x, k) => (weak.includes(k) ? 0 : x)); cs.set(ck(q), q); }
      const err = (m) => { const sh = shades3(m); return lst.reduce((s, [v, si]) => s + w(v) * Math.hypot(sh[si][0] - j.col[v][0], sh[si][1] - j.col[v][1], sh[si][2] - j.col[v][2]), 0); };
      let b = null, be = Infinity; for (const c of cs.values()) { const e = err(c); if (e < be) { be = e; b = c; } }
      best[f] = b;
    }
    const out = {}; for (const p of Object.keys(fd)) out[p] = best[famof[p]] || fd[p];
    return { fd: out, lb, famof };
  }
  function gcols(j, pal) {
    const { fd, lb } = families(j, pal), c = {};
    for (const v of ZZ) { const [p, s] = lb[v]; c[v] = shades3(fd[p])[s]; }
    // (fam.py: a black / dark grey helmet is exactly black (its shade) and the darkest grey (its lit side))
    const hb = j.col[0xBF]; if (pal && c[0xBF] && hb && lab(hb)[0] < 75 && Math.max(...hb) - Math.min(...hb) < 24) { c[0xBE] = [0, 0, 0]; c[0xBF] = [36, 36, 36]; }
    for (const k of FIXK) c[k] = g3(j.fix[k]);
    c.K = [0, 0, 0];
    for (const k of ['SL', 'SM', 'SD', 'ST']) c[k] = snapUp(j.fix[k]);
    return c;
  }
  function teamFlat(j) {
    const { famof } = families(j), c = gcols(j), wt = {};
    for (const [p, zs] of j.lay) {
      const f = famof[p]; if (!wt[f]) wt[f] = new Map();
      for (const v of zs) { const k = ck(c[v]); const e = wt[f].get(k); if (e) e.n += w(v); else wt[f].set(k, { n: w(v), c: c[v] }); }
    }
    const out = {};
    for (const [p] of j.lay) { let best = null; for (const e of wt[famof[p]].values()) if (!best || e.n > best.n) best = e; out[p] = best.c; }
    return out;
  }
  function flatZones(c, zs, keep) {
    zs = zs.filter((v) => v in c); if (!zs.length) return;
    let m = keep; if (m == null) { m = zs[0]; for (const v of zs) if (w(v) > w(m)) m = v; }
    for (const v of zs) c[v] = c[m];
  }
  /** the reduction steps, in Abdul's order */
  function ops(j) {
    const tf = teamFlat(j), L = new Map(j.lay);
    const fl = (p) => (c) => { for (const v of L.get(p)) c[v] = tf[p]; };
    const area = (p) => L.get(p).reduce((s, v) => s + w(v), 0);
    const stripes = j.lay.map(([p]) => p).filter((p) => !KEEP.has(p.split('.')[0])).sort((a, b) => area(a) - area(b));
    return [
      (c) => { c.ST = c.SD; }, (c) => { c.BL = c.K; }, (c) => { c.SL = c.SM; },
      (c) => { for (const p of stripes) fl(p)(c); },
      (c) => { for (const p of AREAS) if (L.has(p)) fl(p)(c); },
      (c) => { c[0xA7] = c[0xA6]; },
      (c) => { if (L.has('helmet')) fl('helmet')(c); else flatZones(c, [0xBE, 0xBF]); },
      (c) => { flatZones(c, [0xB1, 0xB4], 0xB4); },
      (c) => { for (const k of ['SL', 'SD', 'ST']) c[k] = c.SM; }
    ];
  }
  /** its colours after the first n steps (all of them for n null) */
  function atLevel(j, n) {
    if (!j._lv) j._lv = {};
    const key = n == null ? 'all' : n; if (j._lv[key]) return j._lv[key];
    const c = gcols(j), os = j._ops || (j._ops = ops(j));
    for (const f of os.slice(0, n == null ? os.length : n)) f(c);
    return (j._lv[key] = c);
  }
  /** which items share a colour: an id per item */
  function partOf(c) { const ids = new Map(); return ITEMS.map((i) => { const k = ck(c[i]); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }); }
  function meet(ps) { const ids = new Map(); return ps[0].map((_, i) => { const k = ps.map((p) => p[i]).join(','); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }); }
  const cost = (p) => new Set(p).size + 1;
  function level(j) {
    for (let n = 0; n < STEPS.length; n++) if (cost(partOf(atLevel(j, n))) <= BUDGET) return n;
    return null;
  }

  // ---- a league ----
  function csvRows(text) {
    const lines = String(text).replace(/^﻿/, '').replace(/\r/g, '').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
    if (!lines.length) return [];
    const head = lines[0].split(',').map((h) => h.trim().toLowerCase());
    return lines.slice(1).map((l) => { const f = l.split(','); const o = {}; head.forEach((h, i) => { o[h] = (f[i] || '').trim(); }); return o; });
  }
  /**
   * The league's jerseys from pcjerseys.csv's text: [{ name: 'BOS home', team, jersey, col, fix, sup, lay, lvl }]. As the
   * mod: a jersey whose first 48 colours an earlier one already has is the same template (left out).
   */
  /** one jersey from its 112 PC colours (hex or RGB), home or away: as jerseys() makes them */
  function jersey(colours, record) {
    const hexes = colours.map((c) => (typeof c === 'string' ? c : c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')));
    return jerseys('team,jersey,record,colours\nAAA,' + (record || 'home') + ',' + (record === 'away' ? 'away' : 'home') + ',' + hexes.join(' '))[0] || null;
  }
  function jerseys(pcjerseysText) {
    const out = [], seen = new Set();
    for (const r of csvRows(pcjerseysText)) {
      const cs = String(r.colours || '').split(/\s+/).filter(Boolean);
      if (cs.length !== 112 || cs.some((h) => !/^[0-9a-f]{6}$/i.test(h))) continue;
      const key = cs.slice(0, 48).join(' ').toUpperCase(); if (seen.has(key)) continue; seen.add(key);
      const side = r.record === 'away' ? 1 : 0, col = {};
      cs.forEach((h, i) => { if (DATA.MASK[side][i]) col[0x90 + i] = [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)); });
      const j = { name: r.team.toUpperCase() + ' ' + r.jersey.toLowerCase(), team: r.team.toUpperCase(), jersey: r.jersey.toLowerCase(), col, fix: DATA.FIXCOL[side],
        crest: cs.slice(0xC0 - 0x90, 0xF4 - 0x90).map((h) => [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16))) };
      classify(j); j.lvl = level(j);
      out.push(j);
    }
    return out;
  }
  // ---- what the ROM draws: the template's slots made safe (the mod's purify.py v3.3 and gen7's helmfix) ----
  const SHADED = { forearm: [0x90, 0x91, 0x92], armUpper: [0x9c, 0x9d, 0x9e], jersey: [0xa5, 0xa6, 0xa7], socks: [0xb5, 0xb6, 0xb7], pants: [0xb1, 0xb4], helmet: [0xbe, 0xbf] };
  const PART = {}; for (const [p, vs] of Object.entries(SHADED)) for (const v of vs) PART[v] = p;
  Object.assign(PART, { K: 'boots', BL: 'boots', SL: 'skin', SM: 'skin', SD: 'skin', ST: 'skin' });
  const LOCKED = new Set(['boots', 'skin']);
  const YOKE = ['162', '163', '161', '159'], PANTS = SHADED.pants.map(String);
  const STRIPES = [[0xa8, 0xa9, 0xaa], [0xab, 0xac, 0xad], [0xae, 0xaf, 0xb0], [0x99, 0x9a, 0x9b], [0x96, 0x97, 0x98], [0x93, 0x94, 0x95], [0xb8, 0xb9, 0xba], [0xbb, 0xbc, 0xbd]].map((x) => x.map(String));
  const clash = (g) => g.some((i) => YOKE.includes(i)) && g.some((i) => PANTS.includes(i));
  const splitYoke = (g, out) => { if (clash(g)) { out.push(g.filter((i) => YOKE.includes(i))); out.push(g.filter((i) => !YOKE.includes(i))); } else out.push(g); };
  /** the least a group costs one jersey's colours c (each item drawn in one of the group's colours) */
  function groupCost(g, c) {
    let best = Infinity; const seen = new Set();
    for (const i of g) { const k = ck(c[i]); if (seen.has(k)) continue; seen.add(k); let s = 0; for (const x of g) s += IW[x] * dEl(c[i], c[x]); if (s < best) best = s; }
    return best;
  }
  /** no slot shared by two shaded parts, yoke lines apart from the pants, a stripe's rows together */
  function purify(P, cols) {
    const budget = new Set(P).size, cls = new Map();
    ITEMS.forEach((it, i) => { if (!cls.has(P[i])) cls.set(P[i], []); cls.get(P[i]).push(it); });
    let groups = [];
    for (const its of cls.values()) {
      const parts = new Map(), rest = [];
      for (const it of its) { if (it in PART) { if (!parts.has(PART[it])) parts.set(PART[it], []); parts.get(PART[it]).push(it); } else rest.push(it); }
      if (parts.size <= 1) { splitYoke(its, groups); continue; }
      let big = null, bw = -1; for (const [p, g] of parts) { const s = g.reduce((t, i) => t + IW[i], 0); if (s > bw) { bw = s; big = p; } }
      parts.get(big).push(...rest);
      for (const g of parts.values()) splitYoke(g, groups);
    }
    const partOfGroup = (g) => { const ps = new Set(g.filter((i) => i in PART).map((i) => PART[i])); return ps.size === 1 ? [...ps][0] : null; };
    while (groups.length > budget) {
      let best = null;
      for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) {
        const pa = partOfGroup(groups[a]), pb = partOfGroup(groups[b]);
        if (LOCKED.has(pa) || LOCKED.has(pb)) continue;
        if (pa && pb && pa !== pb) continue;
        const ab = groups[a].concat(groups[b]); if (clash(ab)) continue;
        let c = 0; for (const col of cols) c += groupCost(ab, col) - groupCost(groups[a], col) - groupCost(groups[b], col);
        if (!best || c < best.c) best = { c, a, b };   // (an exact tie goes either way with the Python, whose float rounding differs: equally good)
      }
      if (!best) break;
      const ab = groups[best.a].concat(groups[best.b]);
      groups = groups.filter((_, k) => k !== best.a && k !== best.b).concat([ab]);
    }
    const ix = {}; groups.forEach((g, k) => { for (const it of g) ix[it] = k; });
    for (const [lo, mid, hi] of STRIPES) if (lo in ix && hi in ix && mid in ix && ix[lo] === ix[hi] && ix[hi] !== ix[mid]) ix[mid] = ix[lo];
    const ids = new Map(); return ITEMS.map((it) => { if (!ids.has(ix[it])) ids.set(ix[it], ids.size); return ids.get(ix[it]); });
  }
  /** a helmet whose mid shade shares a slot with something but the body while its light is elsewhere: its own slot, if one is free */
  function helmfix(P) {
    P = P.slice(); const iBF = ITEMS.indexOf('191'), iBE = ITEMS.indexOf('190'), iA6 = ITEMS.indexOf('166');
    if (P[iBE] !== P[iBF] && P[iBE] !== P[iA6] && new Set(P).size < 14 && P.filter((q) => q === P[iBE]).length > 1) P[iBE] = Math.max(...P) + 1;
    return P;
  }

  /** templates: groups of jerseys that fit 15 colours together at no more than `cap` steps (group3.py agglo, cap 4) */
  function templates(js, cap = 4, progress) {
    const P = js.map((j) => STEPS.map((_, n) => partOf(atLevel(j, n))));
    let groups = js.map((j, i) => (j.lvl == null ? null : [i])).filter(Boolean);
    const glevel = (g) => {
      const own = Math.max(...g.map((i) => js[i].lvl)), lim = cap == null ? own : Math.max(cap, own);
      for (let n = 0; n <= lim; n++) { const m = meet(g.map((i) => P[i][n])); if (cost(m) <= BUDGET) return { n, c: cost(m) }; }
      return null;
    };
    const memo = new Map(), keyOf = (g) => g.join('.');
    const pair = (a, b) => { const k = keyOf(a) + '|' + keyOf(b); if (!memo.has(k)) memo.set(k, glevel(a.concat(b))); return memo.get(k); };
    for (;;) {
      let best = null;
      for (let a = 0; a < groups.length; a++) for (let b = a + 1; b < groups.length; b++) {
        const r = pair(groups[a], groups[b]); if (!r) continue;
        if (!best || r.n < best.r.n || (r.n === best.r.n && r.c < best.r.c)) best = { r, a, b };
      }
      if (!best) break;
      groups[best.a] = groups[best.a].concat(groups[best.b]); groups.splice(best.b, 1);
      if (progress) progress(groups.length);
    }
    return groups.map((g) => {
      const lv = glevel(g).n;
      const raw = meet(g.map((i) => P[i][lv]));
      return { name: js[g[0]].name, members: g.map((i) => js[i].name), lv, raw, P: helmfix(purify(raw, g.map((i) => atLevel(js[i], lv)))),
        generic: g.every((i) => js[i].sup === 'universal') };
    });
  }
  /** jersey j's own look (its colours at its own level) */
  const own = (j) => atLevel(j, j.lvl);
  /** j on partition P: the cost (fallback2.py err) and the colour each item takes */
  function onTemplate(j, P, penalty = PENALTY) {
    const cJ = own(j), cls = new Map();
    ITEMS.forEach((it, i) => { if (!cls.has(P[i])) cls.set(P[i], []); cls.get(P[i]).push(it); });
    let tot = 0; const got = {};
    for (const its of cls.values()) {
      const cands = [], seen = new Set();
      for (const i of its) { const k = ck(cJ[i]); if (!seen.has(k)) { seen.add(k); cands.push(cJ[i]); } }
      let best = null, bc = Infinity;
      for (const q of cands) { let s = 0; for (const i of its) s += IW[i] * dEl(q, cJ[i]); if (s < bc) { bc = s; best = q; } }
      for (const i of its) { tot += IW[i] * dEl(best, cJ[i]); got[i] = best; }
    }
    if (penalty) for (const [, zs0] of j.lay) {
      const zs = zs0.filter((v) => w(v));
      if (zs.length > 1 && allPairs(zs, (a, b) => sameFamily(cJ[a], cJ[b])) && !allPairs(zs, (a, b) => sameFamily(got[a], got[b])))
        tot += 40 * zs.reduce((s, v) => s + IW[v], 0);
    }
    return { dE: tot / IWSUM, got, yoke: yokePen(cJ, got) };
  }

  // ---- the yoke (fallback2.py, Abdul 2026-12-14) ----
  // A yoke is about 7% of a player, so the plain cost barely sees it. In his order: the yoke in its own colour, then no yoke
  // (the original jersey's look), then a yoke in the wrong colour or only its top line (looks corrupt). Judged by its two inner
  // lines (A2 the top line, A3 under it); the outer edge (A1) only breaks near-ties. The penalty only decides which of the
  // chosen templates each jersey wears; the templates themselves are still chosen by the plain cost.
  const YK = { IN: [0xA2, 0xA3], OUT: [0xA1], RIGHT: 20, LOST: 8, WRONG: 30, EDGE: 4 };
  const yokeShown = (c, y) => c[y] != null && c[0xA6] != null && dEl(c[y], c[0xA6]) > 20;
  function yokePen(cJ, got) {
    const near = (y) => dEl(got[y], cJ[y]) <= YK.RIGHT;
    if (!YK.IN.every((y) => yokeShown(cJ, y)))     // a jersey without one: no yoke line in a colour it doesn't have there
      return YK.IN.some((y) => yokeShown(got, y) && !near(y)) ? YK.WRONG : 0;
    const s = YK.IN.map((y) => yokeShown(got, y));
    if (!s.some(Boolean)) return YK.LOST;
    if (!s.every(Boolean) || !YK.IN.every(near)) return YK.WRONG;
    return YK.OUT.some((y) => got[y] != null && !near(y)) ? YK.EDGE : 0;
  }
  /** the "part broken in two" cost (fallback2.py): off, as the template picker Abdul chose the base templates with (gen_cur4.py) */
  let PENALTY = false;
  /** E[t][j]: 0 when j is one of t's jerseys */
  function fitMatrix(js, ts) {
    return fitMatrices(js, ts).E;
  }
  /** E as above, and EY = E + the yoke penalty (for each jersey's pick among the chosen templates) */
  function fitMatrices(js, ts) {
    const E = [], EY = [];
    ts.forEach((t) => {
      const e = [], ey = [];
      js.forEach((j) => { if (t.members.includes(j.name)) { e.push(0); ey.push(0); } else { const r = onTemplate(j, t.P); e.push(r.dE); ey.push(r.dE + r.yoke); } });
      E.push(e); EY.push(ey);
    });
    return { E, EY };
  }

  // ---- picking ----
  /** each jersey's best template of `chosen` (indices into ts): [{t, dE}] */
  function bestOf(E, chosen, nj) {
    return Array.from({ length: nj }, (_, j) => {
      let b = { t: -1, dE: Infinity };
      for (const t of chosen) if (E[t][j] < b.dE) b = { t, dE: E[t][j] };
      return b;
    });
  }
  /** how good a set is over the jerseys `cols`: [worst, mean] */
  function score(E, chosen, cols) {
    if (!chosen.length) return [Infinity, Infinity];
    let worst = 0, sum = 0;
    for (const j of cols) { let m = Infinity; for (const t of chosen) if (E[t][j] < m) m = E[t][j]; worst = Math.max(worst, m); sum += m; }
    return [Math.round(worst * 10) / 10, sum / cols.length];
  }
  /** add templates one at a time, each the one that lowers the worst jersey most (then the mean): gen7's extras */
  function greedy(E, have, n, cols, allowed) {
    const out = have.slice();
    while (out.length < have.length + n) {
      let best = null;
      for (let t = 0; t < E.length; t++) {
        if (out.includes(t) || (allowed && !allowed(t))) continue;
        const s = score(E, out.concat([t]), cols);
        if (!best || s[0] < best.s[0] || (s[0] === best.s[0] && s[1] < best.s[1])) best = { s, t };
      }
      if (!best) break;
      out.push(best.t);
    }
    return out.slice(have.length);
  }
  /** every set of k base templates among `pool`, best first (worst jersey, then mean): the v3 picker's table */
  function bestSets(E, pool, k, cols, limit = 40) {
    const out = [], cur = [];
    const walk = (from) => {
      if (cur.length === k) { out.push({ set: cur.slice(), s: score(E, cur, cols) }); return; }
      for (let i = from; i < pool.length; i++) { cur.push(pool[i]); walk(i + 1); cur.pop(); }
    };
    if (k > 0 && k <= 3) walk(0);
    else if (k > 3) out.push({ set: greedy(E, [], k, cols, (t) => pool.includes(t)), s: null });
    for (const o of out) if (!o.s) o.s = score(E, o.set, cols);
    out.sort((a, b) => a.s[0] - b.s[0] || a.s[1] - b.s[1]);
    return out.slice(0, limit);
  }

  /**
   * the crest as the ROM draws it (colours 0xC0-0xF3, not part of the fit): its pixels in the look's own team colours, plus the
   * slots the template leaves spare (9 team slots), each given the crest colour shown worst so far (the mod's spare-slot crest colours).
   * look: own(j) or onTemplate(j, P).got. Returns { 0xC0: [r,g,b], ... }.
   */
  function crestOn(j, look) {
    if (!j.crest) return {};
    const pal = [], seen = new Set();
    for (const [it, c] of Object.entries(look)) { if (!/^\d+$/.test(it) || !c) continue; const k = c.join(); if (!seen.has(k)) { seen.add(k); pal.push(c); } }
    const near = (c) => pal.reduce((b, p) => { const d = dEl(c, p); return d < b.d ? { d, p } : b; }, { d: Infinity, p: c });
    const count = new Map(); for (const c of j.crest) { const k = c.join(); count.set(k, (count.get(k) || 0) + 1); }
    const team = pal.length;
    for (const c of Object.values(j.fix || {})) pal.push(c);   // (the fixed colours: black, blade, skin, in every palette)
    for (let spare = Math.max(0, 9 - team); spare > 0; spare--) {
      let best = null, bv = 3;
      for (const [k, n] of count) { const c = k.split(',').map(Number), v = near(c).d * Math.sqrt(n); if (v > bv) { bv = v; best = c; } }
      if (!best) break;
      pal.push(best);
    }
    const out = {};
    j.crest.forEach((c, i) => { out[0xC0 + i] = pal.length ? near(c).p : c; });
    return out;
  }
  return { crestOn, DATA, STEPS, ITEMS, purify, helmfix, setPenalty: (on) => { PENALTY = Boolean(on); }, setYoke1: (v) => { YOKE1 = v === 'medium' ? 'medium' : 'light'; }, lab, dEl, g3, sameFamily, shades3, jersey, jerseys, palColours: (j) => gcols(j, true), templates, own, onTemplate, fitMatrix, fitMatrices, yokePen, YOKE_RULE: YK, bestOf, score, greedy, bestSets, level, atLevel, partOf };
}));
