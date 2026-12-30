/**
 * Roster set jerseys: the modern jerseys of a NHL94Genesis-C-Port roster set (mods/rosters-modern/sets/<set>), for the
 * Studio's hand editor (public/rjed.js), which exports Abdul's edits as jerseyfixes.txt lines.
 *
 * A set folder holds (all optional but teams.csv):
 *   teams.csv      team, ..., art (the NHL 95 PC team whose sprites and record the team wears: BOS ... WPG ANH FLA)
 *   colours.csv    team, palette (home away alt1 ... matchup matchup2), colours (16 Genesis words, 0BGR hex), name
 *                  The cartridge's skater palette row: 3-5 pants, 8-9 outer stripes, 10 middle stripe, 11-13 jersey.
 *   pcjerseys.csv  team, jersey, record (home / away: which of the art team's records it recolours), colours: 112 RRGGBB,
 *                  NHL 95 PC's uniform colour numbers 0x90 ... 0xFF, each a part of the uniform in one shade (PARTS).
 *   rosters.ini    its first line names the season (2025-26 or 2026-27), which jerseyfixes.txt lines start with.
 *
 * Export (agreed with the rosters thread): one jerseyfixes.txt line per edited jersey, only what changed:
 *   <season> <TEAM> <jersey> px.XX=RRGGBB ... gen.N=XXXX ...
 * px.XX: the exact colour of PC colour number 0xXX (applied last in pcjerseys.fixes, after crestpx and bold).
 * gen.N: the cartridge's colour N as colours.csv writes it (uniforms.fixed).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NhlRosterJerseys = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FIRST = 0x90;
  const COUNT = 112;
  const BODY = 0xA5;
  /** NHL 95 PC's team order (HOMEPALS records), the art column's letters */
  const PCN = 'BOS BUF CGY CHI DET EDM HFD LA DAL MTL NJ NYI NYR OTW PHI PIT QUE STL SJ TB TOR VAN WSH WPG ANH FLA ASW ASE'.split(' ');
  /**
   * colour number: [part, shade] (1 the part's lightest). One medium (0.87) and one dark (0.7) for every part, as NHL 95 PC's
   * own jerseys have them (Abdul 2026-12-21: Detroit's arm stripes drifted apart when shaded again). Measured on the 1992-93
   * rows' bright parts, the medians: every medium number 0.87 (0.85 the shoulder patch; the body's A4 kept at 0.9 so the medium read is A6, A4 being a grey of its own on some jerseys), the darks 0.71-0.76, the yoke corner
   * (9F) its light 1.0, the helmet's second 0.83, the pants' 0.72. pcjerseys.py's own numbers (sB 0.8 / 0.63, sA 0.85, cuff
   * 0.86, yoke 0.9 / 0.8 / 0.88, kB 0.8 / 0.8 ...) gave one colour different shades part to part.
   * The pants have two numbers, and EA paints them the jersey's MEDIUM and DARK (95 PC Boston away: jersey 303030 / 181818 /
   * 000000, pants 1C1C1C / 000000; Buffalo, Detroit, Edmonton alike), so B4 is 0.87 and B1 0.7 (Abdul 2026-12-29: as the
   * light shade, black pants' front matched a black jersey's lit side and hid its shading).
   */
  const PARTS = {
    0x9C: ['upper', 1], 0x9D: ['upper', 0.87], 0x9E: ['upper', 0.7],
    0x99: ['sA', 1], 0x9A: ['sA', 0.87], 0x9B: ['sA', 0.7], 0x96: ['sB', 0.7], 0x97: ['sB', 0.87], 0x98: ['sB', 1],
    0x93: ['sC', 1], 0x94: ['sC', 0.87], 0x95: ['sC', 0.7], 0x90: ['cuff', 0.7], 0x91: ['cuff', 0.87], 0x92: ['cuff', 1],
    0x9F: ['yoke', 1], 0xA0: ['yoke', 0.87], 0xA1: ['yoke', 0.87], 0xA2: ['yoke', 1], 0xA3: ['yoke', 0.87],
    0xA4: ['body', 0.9], 0xA5: ['body', 1], 0xA6: ['body', 0.87], 0xA7: ['body', 0.7],
    0xA8: ['wA', 1], 0xA9: ['wA', 0.87], 0xAA: ['wA', 0.7], 0xAB: ['wB', 1], 0xAC: ['wB', 0.87], 0xAD: ['wB', 0.7],
    0xAE: ['wC', 1], 0xAF: ['wC', 0.87], 0xB0: ['wC', 0.7],
    0xB1: ['pants', 0.7], 0xB4: ['pants', 0.87], 0xB2: ['ps2', 1], 0xB3: ['ps1', 1],
    0xB5: ['sock', 1], 0xB6: ['sock', 0.87], 0xB7: ['sock', 0.7], 0xB8: ['kA', 1], 0xB9: ['kA', 0.87], 0xBA: ['kA', 0.7],
    0xBB: ['kB', 1], 0xBC: ['kB', 0.87], 0xBD: ['kB', 0.7], 0xBE: ['helmet', 0.83], 0xBF: ['helmet', 1]
  };
  /** the parts in the order the editor lists them, with their labels (pcjerseys.py names; yoke_* its SUBPARTS) */
  const PART_LIST = [
    ['body', 'Body'], ['yoke', 'Yoke (all)'], ['yoke_inner', 'Yoke, inner'], ['yoke_outer', 'Shoulder patch'],
    ['yoke1', 'Yoke line 1 (collar)'], ['yoke2', 'Yoke line 2'], ['yoke3', 'Yoke line 3'],
    ['upper', 'Upper sleeve'], ['sA', 'Sleeve stripe A (shoulder)'], ['sB', 'Sleeve stripe B'], ['sC', 'Sleeve stripe C (cuff)'], ['cuff', 'Lower sleeve'],
    ['wA', 'Waist stripe A (top)'], ['wB', 'Waist stripe B'], ['wC', 'Waist stripe C (bottom)'],
    ['pants', 'Pants'], ['ps1', 'Pants stripe 1'], ['ps2', 'Pants stripe 2'],
    ['sock', 'Sock'], ['kA', 'Sock stripe A (top)'], ['kB', 'Sock stripe B (bottom)'], ['helmet', 'Helmet']
  ];
  const SUBPARTS = {
    yoke_outer: { 0x9F: 1, 0xA0: 0.87 },
    yoke_inner: { 0xA1: 0.87, 0xA2: 1, 0xA3: 0.87 },
    yoke1: { 0xA2: 1 }, yoke2: { 0xA3: 0.87, 0xA0: 0.87 }, yoke3: { 0xA1: 0.87, 0x9F: 1 }
  };
  /** the chest crest: 4 rows of 5 colour numbers (drawn slanted on the sprites) */
  const CREST = [0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((k) => 0xC0 + 16 * r + k));
  /** the cartridge palette row's colours, by what they paint (uniforms.py; the rest the art team's) */
  const GEN_NAMES = {
    0: 'Not drawn', 1: 'Dark', 2: 'Black', 3: 'Pants outline', 4: 'Pants shade', 5: 'Pants', 6: 'Skin', 7: 'Skin shade',
    8: 'Stripe 1 shade', 9: 'Stripe 1', 10: 'Stripe 2 (yoke)', 11: 'Jersey shade', 12: 'Jersey', 13: 'Jersey dark', 14: 'Stick', 15: 'Ice shadow'
  };
  const GEN_EDIT = [3, 4, 5, 8, 9, 10, 11, 12, 13];

  // ---- colours ----
  const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  /** c at shade k (pcjerseys.py shade: a dark colour lightened toward grey for its light shades) */
  function shade(c, k) {
    if (lum(c) < 60) return c.map((x) => Math.trunc(Math.min(255, x + 52 * Math.max(0, k - 0.7) / 0.3)));
    return c.map((x) => Math.trunc(Math.min(255, pyRound(x * k))));
  }
  /** Python's round (half to even), so shades match pcjerseys.py exactly */
  function pyRound(x) {
    const f = Math.floor(x), d = x - f;
    if (Math.abs(d - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1;
    return Math.round(x);
  }
  const hex6 = (c) => c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  function parseHex6(h) {
    const s = String(h).replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(s)) throw new Error('Not an RRGGBB colour: ' + h);
    return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
  }
  /** a Genesis word (0BGR, even nibbles 0..E) as 8-bit RGB, as pcjerseys.py g2rgb */
  function genRgb(w) { return [w & 15, (w >> 4) & 15, (w >> 8) & 15].map((v) => Math.round(v * 255 / 14)); }
  /** the nearest Genesis word to an 8-bit RGB colour */
  function genOf(c) {
    const q = (v) => Math.max(0, Math.min(7, Math.round(v * 7 / 255))) * 2;
    return q(c[0]) | (q(c[1]) << 4) | (q(c[2]) << 8);
  }
  const genHex = (w) => w.toString(16).toUpperCase().padStart(4, '0');

  // ---- files ----
  function csvRows(text) {
    const lines = String(text).replace(/\r/g, '').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
    if (!lines.length) return [];
    const split = (l) => { // simple CSV: quotes only round a field with commas
      const out = []; let cur = '', q = false;
      for (let i = 0; i < l.length; i++) {
        const ch = l[i];
        if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
        else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
      }
      out.push(cur); return out;
    };
    const head = split(lines[0]).map((h) => h.trim());
    return lines.slice(1).map((l) => { const f = split(l); const o = {}; head.forEach((h, i) => { o[h] = (f[i] || '').trim(); }); return o; });
  }
  function seasonOf(ini) {
    const m = /(20\d\d)-(\d\d)/.exec(String(ini || ''));
    if (m) return m[1] + '-' + m[2];
    const s = /\b(\d\d)-(\d\d)\b/.exec(String(ini || ''));
    return s ? '20' + s[1] + '-' + s[2] : null;
  }
  const isJersey = (name) => /^(home|away|alt\d+)$/.test(name);

  /**
   * A set from its files' text: { season, teams: [{team, art}], jerseys: [{key, team, jersey, name, art, record, pc, gen}] }.
   * pc: 112 [r, g, b] or null (no pcjerseys.csv row); gen: 16 words or null.
   */
  function openSet(files) {
    const teams = csvRows(files['teams.csv'] || '').map((t) => ({ team: t.team, art: (t.art || '').toUpperCase() }));
    if (!teams.length) throw new Error('No teams.csv in the set folder');
    const art = new Map(teams.map((t) => [t.team, t.art]));
    const byKey = new Map(); const order = [];
    const get = (team, jersey) => {
      const key = team + ' ' + jersey;
      if (!byKey.has(key)) { byKey.set(key, { key, team, jersey, name: '', art: art.get(team) || 'BOS', record: 'home', pc: null, gen: null }); order.push(key); }
      return byKey.get(key);
    };
    for (const r of csvRows(files['colours.csv'] || '')) {
      if (!isJersey(r.palette)) continue;
      const words = r.colours.split(/\s+/).map((w) => parseInt(w, 16));
      if (words.length !== 16 || words.some((w) => !Number.isFinite(w))) throw new Error('colours.csv: ' + r.team + ' ' + r.palette + ' is not 16 colours');
      const j = get(r.team, r.palette); j.gen = words; j.name = r.name || '';
    }
    for (const r of csvRows(files['pcjerseys.csv'] || '')) {
      const cs = r.colours.split(/\s+/).map(parseHex6);
      if (cs.length !== COUNT) throw new Error('pcjerseys.csv: ' + r.team + ' ' + r.jersey + ' has ' + cs.length + ' colours, not 112');
      const j = get(r.team, r.jersey); j.pc = cs; j.record = r.record === 'away' ? 'away' : 'home';
    }
    const teamIx = new Map(teams.map((t, i) => [t.team, i]));
    const slot = (j) => (j === 'home' ? 0 : j === 'away' ? 1 : 1 + Number(j.slice(3)));
    const jerseys = order.map((k) => byKey.get(k)).filter((j) => teamIx.has(j.team))
      .sort((a, b) => teamIx.get(a.team) - teamIx.get(b.team) || slot(a.jersey) - slot(b.jersey));
    return { season: seasonOf(files['rosters.ini']), teams, jerseys };
  }

  /** a copy of a jersey's editable colours */
  function cloneColours(j) { return { pc: j.pc ? j.pc.map((c) => c.slice()) : null, gen: j.gen ? j.gen.slice() : null }; }

  /** a part's colour numbers and their shades: [[v, k]] */
  function partNumbers(part) {
    if (SUBPARTS[part]) return Object.entries(SUBPARTS[part]).map(([v, k]) => [Number(v), k]);
    return Object.entries(PARTS).filter(([, p]) => p[0] === part).map(([v, p]) => [Number(v), p[1]]);
  }
  /** pc (112 colours) with a part painted c in the PC's own shades, as pcjerseys.py's pc.<part>=RRGGBB does */
  function paintPart(pc, part, c) {
    for (const [v, k] of partNumbers(part)) pc[v - FIRST] = shade(c, k);
    return pc;
  }
  /** pc with a part painted c in style's shades (shadeAs: flat, the 95 PC's or the cartridge's steps); no style: shade() */
  function paintPartAs(pc, part, c, style) {
    for (const [v, k] of partNumbers(part)) pc[v - FIRST] = style ? shadeAs(c, k, style) : shade(c, k);
    return pc;
  }
  /** a part's main colour: its lightest shade's number (k 1), else its first */
  function partColour(pc, part) {
    const ns = partNumbers(part); if (!ns.length) return null;
    const best = ns.reduce((a, b) => (b[1] > a[1] ? b : a));
    return pc[best[0] - FIRST];
  }


  // ---- the jersey's palette and its shading (the League jerseys editor's Palette and Shading) ----
  // NHL 95 PC paints each part of the uniform in up to three shades of one colour. Measured 2026-12-08 on the game's own
  // HOMEPALS/AWAYPALS (JED 3.01's .O95 originals, 28 records x 2, every light/medium/dark zone): medium = 0.87 x light and
  // dark = 0.70 x light (medians, by brightness), about 7-8 VGA steps (28-32 of 255) and 13-19 (52-76). The artists differ:
  // NJ 0.74 / 0.48 and QUE 0.75 / 0.53 are darker, DAL 0.89 / 0.78 and ANH 0.88 / 0.85 lighter. PARTS's k are those numbers.
  // The cartridge has 3 bits a channel, one step = 36 of 255: the PC's medium is about one cartridge step, its dark two.
  const SHADE_95 = { medium: 0.87, dark: 0.70, measured: '2026-12-08, NHL 95 PC HOMEPALS/AWAYPALS (.O95), 1,143 shades' };
  /** shading styles: flat (every shade the part's colour), pc (NHL 95 PC's, depth x its step), gen (whole cartridge steps) */
  const STYLES = [['flat', 'Flat'], ['even', 'Soft steps'], ['pc', '95 PC shading'], ['gen', 'Genesis steps'], ['mod', 'Sprite mod steps']];
  const level = (v) => Math.max(0, Math.min(7, Math.round(v * 7 / 255)));
  const fromLevel = (l) => Math.round(l * 255 / 7);
  /**
   * c at shade k in a style ({ mode: flat | pc | gen, depth: 1 = NHL 95 PC's own step, lift: shade()'s lit-up darks }).
   * The part's own colour is its lightest shade, as picked: a white stays white, a bright yellow bright, a black or a dark
   * blue stays that dark (Abdul 2026-12-08); the other shades only go darker from it. (lift: the rosters scripts'
   * pcjerseys.py shade(), which lights a dark colour's light shades up, up to +52: the jerseys it made read back as that.)
   */
  function shadeAs(c, k, style) {
    const mode = style && style.mode, depth = style && Number.isFinite(style.depth) ? style.depth : 1;
    if (mode === 'flat') return c.map((x) => Math.round(x));
    if (mode === 'mod') return shadeFrom(c, 1, k, style);
    if (mode === 'even') return shadeFrom(c, clipAnchor(c, style), k, style);
    if (mode === 'gen') {
      // (whole cartridge steps down from the part's colour, made a Genesis colour: 0.87 one step, 0.70 two)
      const steps = Math.round((1 - k) / 0.15 * depth);
      return c.map((x) => fromLevel(Math.max(0, level(x) - steps)));
    }
    const kk = 1 - (1 - k) * depth;
    if (style && style.lift) return shade(c, kk);
    return c.map((x) => Math.trunc(Math.min(255, pyRound(x * kk))));
  }
  /** the uniform's zones: each part's numbers, the yoke's five lines alone (they are painted apart) */
  const ZONES = (() => {
    const by = new Map();
    for (const [v, [p, k]] of Object.entries(PARTS)) {
      const id = p === 'yoke' ? 'yoke.' + Number(v).toString(16).toUpperCase() : p;
      if (!by.has(id)) by.set(id, []);
      by.get(id).push([Number(v), k]);
    }
    return [...by].map(([id, members]) => ({ id, members: members.sort((a, b) => b[1] - a[1]) }));
  })();
  /** the colour a zone was painted from in a style: the one whose shades come closest to its numbers ([rgb, error]) */
  function zoneFlat(pc, zone, style) {
    const at = (v) => pc[v - FIRST], [v0, k0] = zone.members[0], m = at(v0);
    const depth = style && Number.isFinite(style.depth) ? style.depth : 1, k1 = 1 - (1 - k0) * depth;
    const cands = [m];
    if (style && style.mode === 'pc') {
      cands.push(m.map((x) => Math.min(255, Math.round(x / k1))));
      if (style.lift) for (const [v, k] of zone.members) { const kk = 1 - (1 - k) * depth; cands.push(at(v).map((x) => Math.max(0, Math.round(x - 52 * Math.max(0, kk - 0.7) / 0.3)))); }
    }
    if (style && style.mode === 'even') for (const [v, k0] of zone.members) { const k = zone.members.length === 1 ? flatK(zone) : k0; for (const A of [1, MID, 0.7]) cands.push(softBack(at(v), A, k, depth)); }
    // (and the jersey's own colours: a zone with no number at its flat colour's shade (the pants, painted from a yellow's light)
    // reads back from it exactly, where moving a turned yellow back does not)
    if (style && style.mode === 'even') for (const v of Object.keys(PARTS)) { const c = pc[v - FIRST]; if (c) cands.push(c); }
    if (style && style.mode === 'gen') {
      const steps = Math.round((1 - k0) / 0.15 * depth);
      cands.push(m.map((x) => fromLevel(Math.min(7, level(x) + steps))));
    }
    let best = null, err = Infinity;
    for (const c of cands) {
      let e = 0;
      // (even steps: a one-shade zone is drawn at its flat shade, flatK: the yoke's lines light / medium / medium)
      for (const [v, k0] of zone.members) { const k = style && style.mode === 'even' && zone.members.length === 1 ? flatK(zone) : k0; const s = shadeAs(c, k, style), o = at(v); e += Math.abs(s[0] - o[0]) + Math.abs(s[1] - o[1]) + Math.abs(s[2] - o[2]); }
      if (e < err) { err = e; best = c; }
    }
    return [best, err];
  }
  // (95 PC shading's default depth, Abdul 2026-12-21: "let's take advantage of the nicer shading on PC". 0.75 of the median
  // step = NHL 95 PC's lighter jerseys (Buffalo, Edmonton, Hartford, Dallas, Quebec home: medium 0.89, dark 0.78 of the light
  // shade, the 75th percentile of EA's 171 bright body/sleeve/sock shades in the 1992-93 rows); the median is 0.87 / 0.71)
  const PC_DEPTH = 0.75;
  const PC_DEPTH_EVEN = PC_DEPTH;
  const STYLE_TRIES = [{ mode: 'flat', depth: 1 }, { mode: 'pc', depth: 1 }, { mode: 'pc', depth: PC_DEPTH }, { mode: 'even', depth: PC_DEPTH }, { mode: 'even', depth: 1 }, { mode: 'gen', depth: 1 }, { mode: 'pc', depth: 1, lift: true }]
    .concat([0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 1.1, 1.2, 1.3, 1.4, 1.5].map((d) => ({ mode: 'pc', depth: d })))
    .concat([0.5, 1.5].map((d) => ({ mode: 'gen', depth: d })));
  /**
   * How a jersey's uniform is shaded and the colour each zone is painted from: { style, hand, flats: Map(zone id -> rgb) }.
   * style: of flat, 95 PC (depths 0.5-1.5, also the rosters scripts' lit-up darks) and Genesis steps, the one that gives
   * every number back most closely (each within 1 a channel); none does (an artist's own shades, as the original jerseys):
   * hand, with the flats 95 PC's depth 1 reads.
   */
  function shading(pc, zones) {
    // (zones: a design's own, kept through a restyle; else the jersey's read from its colours)
    let best = null; zones = zones || zonesFor(pc);
    for (const style of STYLE_TRIES) {
      const flats = new Map(); let ok = true, sum = 0;
      for (const z of zones) {
        let [c, e] = zoneFlat(pc, z, style);
        // (soft steps paint colour by colour: a part can hold two colours (a white sock with a grey band), each number its own
        // colour's shade. Such a zone is in the style when each number is a shade of the colour it reads back as)
        if (e > z.members.length * 3 && style.mode === 'even') {
          let e2 = 0; for (const [v] of z.members) { const t = pc.map((x) => x); paintNum(t, v, numFlat(pc, v, style), style); e2 += t[v - FIRST].reduce((s, x, n) => s + Math.abs(x - pc[v - FIRST][n]), 0); }
          if (e2 <= z.members.length * 3) e = e2;
        }
        if (e > z.members.length * 3) { ok = false; break; } flats.set(z.id, c); sum += e;
      }
      if (ok && (!best || sum < best.sum)) best = { style, hand: false, flats, zones, sum };
      if (best && best.sum === 0) break;
    }
    if (best) { delete best.sum; return best; }
    // (each zone's colour as the closer of 95 PC's two readings reads it: darks the scripts lit up read back dark. Shaded
    // again, it takes PC_DEPTH's lighter steps: Buffalo's whites FC / E0 / C8 come back FC / E3 / C5, not FC / DB / B0)
    const style = { mode: 'pc', depth: PC_DEPTH }, lift = { mode: 'pc', depth: style.depth, lift: true }, flats = new Map();
    for (const z of zones) { const a = zoneFlat(pc, z, style), l = zoneFlat(pc, z, lift); flats.set(z.id, (l[1] < a[1] ? l : a)[0]); }
    return { style, hand: true, flats, zones };
  }
  /**
   * The jersey's palette: the colours its uniform is painted from, then its crest's own, most used first:
   * [{ hex, rgb, zones: [ids], crest: [numbers] }]. Zones whose colours are within near (a channel) are one entry (the
   * artists' hand shading reads back a little apart), as is a crest cell that close to a uniform colour. Painting with a
   * palette colour, or changing it, changes every place it is used: NHL 95 PC's double mapping (a palette, and which
   * colour each part takes) done for you.
   */
  function palette(pc, info, near) {
    info = info || shading(pc);
    const out = [], close = (a, b, d) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) <= d;
    // (the uniform: its colour families, each with the parts it is in; the crest after, its cells as they are)
    const zones = info.zones || zonesFor(pc), style = info.style && { mode: info.style.mode, depth: info.style.depth || 1 };
    for (const f of families(pc, style, near == null ? 10 : near)) {
      const zs = zones.filter((z) => z.members.some(([v]) => f.nums.includes(v))).map((z) => z.id);
      out.push({ hex: f.hex, rgb: f.rgb.slice(), zones: zs, nums: f.nums.slice(), crest: [] });
    }
    const uniform = out.length;
    for (const v of CREST.flat()) {
      const c = pc[v - FIRST];
      const e = out.slice(0, uniform).find((x) => close(x.rgb, c, 4)) || out.slice(uniform).find((x) => x.hex === hex6(c));
      if (e) e.crest.push(v); else out.push({ hex: hex6(c), rgb: c.slice(), zones: [], nums: [], crest: [v] });
    }
    return out.sort((a, b) => (b.nums.length > 0) - (a.nums.length > 0) || b.nums.length - a.nums.length || b.crest.length - a.crest.length);
  }
  /**
   * Shaded-mode palette: one entry per exact uniform or crest RGB (never merged into colour families).
   * [{ hex, rgb, nums, zones, crest }]
   */
  function paletteExact(pc, info) {
    info = info || shading(pc);
    const zones = info.zones || zonesFor(pc);
    const byHex = new Map();
    const ensure = (h, rgb) => {
      let e = byHex.get(h);
      if (!e) byHex.set(h, (e = { hex: h, rgb: rgb.slice(), nums: [], crest: [], zones: [] }));
      return e;
    };
    for (const v of UNIFORM) {
      const rgb = pc[v - FIRST], h = hex6(rgb);
      const e = ensure(h, rgb);
      if (!e.nums.includes(v)) e.nums.push(v);
      const z = zoneIn(zones, v);
      if (z && !e.zones.includes(z.id)) e.zones.push(z.id);
    }
    for (const v of CREST.flat()) {
      const rgb = pc[v - FIRST], h = hex6(rgb);
      ensure(h, rgb).crest.push(v);
    }
    return [...byHex.values()].sort((a, b) => (b.nums.length > 0) - (a.nums.length > 0) || b.nums.length - a.nums.length || b.crest.length - a.crest.length || (a.hex < b.hex ? -1 : 1));
  }
  /** every zone's shades made again from flat colour flatOf(z) in style (flat -> shaded on paint-mode switch) */
  function restyleFromFlats(pc, zones, flatOf, style) {
    for (const z of zones) {
      const c = flatOf(z); if (!c) continue;
      paintFlat(pc, z, c, style);
    }
    return pc;
  }
  /** a palette entry's zones and crest cells given colour to (zones in style's shades; their flats follow) */
  function recolour(pc, info, entry, to, style) {
    const t = to.map((x) => Math.round(x));
    // (a colour family: each of its numbers its shade of the new colour)
    if (entry.nums) { for (const v of entry.nums) paintNum(pc, v, t, style); for (const v of entry.crest) pc[v - FIRST] = t.slice(); return pc; }
    for (const id of entry.zones) {
      const z = (info.zones || zonesFor(pc)).find((x) => x.id === id); if (!z) continue;
      for (const [v, k] of z.members) pc[v - FIRST] = shadeAs(t, k, style);
      info.flats.set(id, t.slice());
    }
    for (const v of entry.crest) pc[v - FIRST] = t.slice();
    return pc;
  }
  /**
   * every uniform number shaded again from its colour family's flat colour (families), in a style; the crest stays. One
   * colour shades the same wherever it is (Abdul 2026-12-21: Detroit's red arm stripe A matches the upper arm and cuff,
   * stripes B and C stay one white), and the yoke's lines go light / medium / dark top down (numK). (from: the families'
   * colours read in this style, default the one being shaded in)
   */
  function restyleFamilies(pc, style, from) {
    const fams = families(pc, from || style);
    for (const f of fams) {
      // (from the family's light shade as the jersey has it, the colour most of its light numbers are: a white stays FC, a
      // red FC2424, and only the medium and dark move (lighter steps make them lighter, never the light darker). A family
      // with no light number: its flat colour, read as its medium)
      const n = new Map(); for (const v of f.nums) if (numK(v) === 1) { const h = hex6(pc[v - FIRST]); n.set(h, (n.get(h) || 0) + 1); }
      const top = [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
      const light = top && parseHex6(top[0]);
      if (style && style.mode === 'flat') { for (const v of f.nums) pc[v - FIRST] = f.rgb.slice(); continue; }
      // (to Even steps: every family from its flat colour, as painting flat makes it, darks too (Even steps shades a navy and a
      // black as much as a red). From the light, the 95 PC way, a navy 000081 went 000054 / 00001C, its dark reading as a
      // colour of its own: the Leafs' Flat showed four navies (Abdul 2026-12-28))
      if (style && style.mode === 'even') { for (const v of f.nums) paintNum(pc, v, f.rgb, style); continue; }
      // (from flat: the family's colour is the flat colour as painted, and its shades are made from it as painting flat makes
      // them (paintNum). Made from the light, the flat colour read back as the new medium, a shade darker: Flat -> 95 PC ->
      // Flat turned a red C0271B into AD2318 (Abdul 2026-12-28).)
      // (a dark one too, as painting flat shades it: black is the dark shade, greys above it, shadeFrom)
      if (from && from.mode === 'flat') { for (const v of f.nums) paintNum(pc, v, f.rgb, style); continue; }
      if (!light) { for (const v of f.nums) paintNum(pc, v, f.rgb, style); continue; }
      // (a dark family, its light under 96 a channel (a black, a dark navy), keeps its own shades: lighter steps would lift
      // its darks, and darks stay dark (Abdul 2026-12-08). A light number keeps its own colour; the medium and dark ones are
      // made from the family's light)
      if (Math.max(...light) < 96) continue;
      for (const v of f.nums) if (numK(v) < 1) pc[v - FIRST] = shadeFrom(light, 1, numK(v), style);
    }
    return pc;
  }
  /** every zone shaded again from its colour in a style (flat: one colour a part); the crest stays */
  function restyle(pc, info, style) {
    for (const z of info.zones || zonesFor(pc)) { const c = info.flats.get(z.id); if (!c) continue; for (const [v, k] of z.members) pc[v - FIRST] = shadeAs(c, k, style); }
    return pc;
  }
  // ---- painting flat (Abdul 2026-12-09, clip rule 2026-12-10): one colour a zone, its shades made from it ----
  // The colour painted is the part's medium shade; light is one step up from it, dark one step down, in the Shading style.
  // Unless a step clips: when the light shade would push a channel past the top (6,6,7 in Genesis levels: 7,7,8), the colour
  // is the light shade and medium and dark step down from it; when the dark shade would push one below 0 (black), it is the
  // dark shade and medium and light step up from it. A channel at 0 is dead: it stays 0 in every shade and never clips
  // (0,0,7 blue: the 7 clips, so 7 is the light, 6 the medium, 5 the dark, red and green 0 throughout). In Genesis steps
  // and the sprite mod's steps a channel is dead at level 0, in 95 PC's shading at 0.
  const MID = SHADE_95.medium;
  /** the shade a painted colour stands for (1 light, MID medium, 0.7 dark) in a style: the clip rule above */
  function clipAnchor(c, style) {
    const mode = style && style.mode, depth = mode === 'mod' ? 1 : style && Number.isFinite(style.depth) ? style.depth : 1;
    if (mode === 'gen' || mode === 'mod') {
      const lv = c.map((x) => (mode === 'mod' ? Math.round(x / 36) : level(x))), live = lv.map((l) => l > 0), steps = Math.max(1, Math.round((1 - MID) / 0.15 * depth));
      if (!live.some(Boolean)) return 0.7;                        // (black: nothing lower)
      if (lv.some((l, i) => live[i] && l + steps > 7)) return 1;
      return MID;
    }
    if (mode === 'even') {
      // (soft steps, Abdul 2026-12-28 reverse edge rule: a colour at the top (a channel 254 or more: white, a full red FF2424,
      // a full yellow FFC600) is the light shade, black (every channel 20 or under) the dark, any other colour the medium. A
      // step past white or black stops there: an off-white F4F4F4's light is white, it stays the medium)
      if (Math.max(...c) >= 254) return 1;
      if (Math.max(...c) <= 0x20) return 0.7;
      return MID;
    }
    const live = c.map((x) => x > 0);
    if (!live.some(Boolean)) return 0.7;
    const up = 1 / (1 - (1 - MID) * depth);                       // (medium to light: 1 / 0.87)
    if (c.some((x, i) => live[i] && x * up > 255.5)) return 1;
    return MID;
  }
  // (of the shades 0.8 and up, the one nearest the medium: a two-shade part (pants 0.87 / 0.7) is its medium one)
  const nearMid = (members) => members.filter((m) => m[1] >= 0.8).reduce((a, b) => (Math.abs(b[1] - MID) < Math.abs(a[1] - MID) ? b : a), members[0]);
  const memberAt = (zone, kA) => { const m = zone.members; return kA === 1 ? m[0] : kA === 0.7 ? m[m.length - 1] : nearMid(m); };
  /**
   * which member of a zone ([v, k]) a flat colour stands for: from the zone's shades (pc), or a colour to paint (c)
   */
  function flatAnchor(zone, pc, c, style) {
    if (c) return memberAt(zone, clipAnchor(c, style));
    // (a shade set can be painted from either of two colours; the light one when it is at the top (a channel 254 or more: a
    // white or a full yellow stays itself), the dark one when it is black under greys, else the medium one when it does
    // not clip, else the light, else the dark)
    const L = memberAt(zone, 1);
    if (pc[L[0] - FIRST].some((x) => x >= 254) && clipAnchor(pc[L[0] - FIRST], style) === 1) return L;
    // (black stepped up: a black dark shade under neutral greys is a black part)
    const D = memberAt(zone, 0.7), lc = pc[L[0] - FIRST];
    if (pc[D[0] - FIRST].every((x) => x <= 0) && lc[0] === lc[1] && lc[1] === lc[2]) return D;
    for (const kA of [MID, 1, 0.7]) { const m = memberAt(zone, kA); if (clipAnchor(pc[m[0] - FIRST], style) === kA) return m; }
    return nearMid(zone.members);
  }
  /** a zone's flat colour: { rgb, k } (k: the shade it is) */
  // the yoke's lines painted flat are shaded top down, light / medium / medium (Abdul 2026-12-09: most of NHL 94 PC's yokes
  // are; it looks best on the frames): line 1 (collar) light, line 2 medium, line 3 medium too; the shoulder patch's lines alike
  // (line 3 at the medium too (Abdul 2026-12-21: "keep the medium shade on yoke line 3", as his jerseys have it): light, medium,
  // medium. Read at the dark it put a team without a yoke (Toronto's alt 1, Vancouver's alt 2) in a lighter colour family)
  const YOKE_K = { 0xA2: 1, 0xA3: MID, 0xA0: MID, 0xA1: MID, 0x9F: MID };
  /** a one-shade zone's shade for painting flat (the yoke's lines: YOKE_K; else its PARTS shade) */
  const flatK = (zone) => { const [v, k] = zone.members[0]; return zone.id.startsWith('yoke.') && YOKE_K[v] ? YOKE_K[v] : k; };
  function zoneFlatColour(pc, zone, style) {
    if (zone.members.length === 1) {
      // (one shade: a yoke line, a pants stripe. Its colour is shade k of the part's colour: the light one when the clip
      // rule places it there (a white line drawn at 0.88 is white), else the medium one, else the dark one (black))
      const v = zone.members[0][0], k = flatK(zone), c = pc[v - FIRST];
      // (flat: a number is its own colour (read as a shade of something lighter, a grey 9B9B9B at the dark painted flat joined
      // the whites and came back E0E0E0))
      if (style && style.mode === 'flat') return { rgb: c.slice(), k };
      // (a grey a black part's shade lifts to (shadeFrom): black)
      if ((!style || !style.mode || style.mode === 'pc') && c[0] > 0 && c[0] === c[1] && c[1] === c[2] && Math.abs(c[0] - blackLift(k, style && Number.isFinite(style.depth) ? style.depth : 1)) <= 1) return { rgb: [0, 0, 0], k: 0.7 };
      if (style && style.mode === 'even') {
        // (even steps: the shade moved back to each place it can be painted from; the one whose shade gives c back)
        const d = Number.isFinite(style.depth) ? style.depth : 1, tries = [];
        for (const A of [1, 0.7, MID]) { const back = softBack(c, A, k, d), dL = okLight(back)[0] - okLight(c)[0], full = evenShiftFull(c, dL); if (full) tries.push({ A, rgb: full }); tries.push({ A, rgb: back }); }
        const near = (x) => shadeFrom(x.rgb, x.A, k, style).every((y, n) => Math.abs(y - c[n]) <= 1);
        // (two flat colours can give one shade near an edge: a dark navy 00001C is the dark of 000054 and its own dark-placed
        // flat. The medium wins, as painting places a colour, unless the other is at the edge itself: white (a channel 254 or
        // more) the light, black the dark)
        const valid = (x) => clipAnchor(x.rgb, style) === x.A && near(x), at = (A) => tries.find((x) => x.A === A && valid(x)) || tries.find((x) => x.A === A);
        const hit = [at(1), at(0.7), at(MID)].find((x) => valid(x) && (x.A === MID || (x.A === 1 ? x.rgb.some((y) => y >= 254) : x.rgb.every((y) => y <= 0x20))))
          || [at(MID), at(1), at(0.7)].find(valid) || tries.find(near) || tries[0];
        return { rgb: hit.rgb, k: hit.A };
      }
      const M = c.map((x) => Math.min(255, Math.round(x * MID / k))), L = c.map((x) => (x / k >= 250 ? 255 : Math.round(x / k))), D = c.map((x) => Math.round(x * 0.7 / k));
      if (L.some((x) => x >= 254) && clipAnchor(L, style) === 1) return { rgb: L, k: 1 };
      if (D.every((x) => x <= 0)) return { rgb: D, k: 0.7 };
      if (clipAnchor(M, style) === MID) return { rgb: M, k: MID };
      if (clipAnchor(L, style) === 1) return { rgb: L, k: 1 };
      return { rgb: D, k: 0.7 };
    }
    const [v, k] = flatAnchor(zone, pc, null, style); return { rgb: pc[v - FIRST].slice(), k };
  }
  // ---- even steps (Abdul 2026-12-28: "multiplying doesn't work as much as a brightness % difference"): every shade one
  // fixed step of lightness (the Bright slider's points) from the next, the colour's hue and chroma kept (chroma cut only where the shade
  // would leave sRGB). A multiply shrinks the step as a colour darkens (a red about 5 L*, a navy 2, a 101010 under 1, black 0);
  // an even step shades every colour alike: the automation's own rule, not EA's. Edges: the light shade when a step up leaves
  // the gamut or passes white (FFFFFF, FFD000), the dark when a step down passes black (000000, 101010).
  // ---- soft steps (Abdul 2026-12-29, picked in the shading-curve tool): the step is not the same for every colour. At the
  // default 75% depth a dark colour's shades are 7.9 Bright points apart, a white's 5.4, in a straight line between (navy 7.5,
  // red 6.8, yellow 5.8); black, the dark shade with greys above it, 10.7 (the toe crowds the lightness near black: EA's
  // black sleeves 303030 / 181818 / 000000 are about 10). Yellows lean toward orange as they darken (6 degrees a shade), so
  // a dark yellow is a gold, not an olive.
  const SOFT = { dark: 7.87, white: 5.4, black: 10.7, yellowTurn: 6 };
  /** one shade's step in Bright points for colour c placed at shade kA (0.7: at the dark edge, black's step) */
  function evenStep(c, depth, kA) {
    const L = okLight(c)[0], d = (Number.isFinite(depth) ? depth : 1) / PC_DEPTH_EVEN;
    const s = SOFT.dark + (SOFT.white - SOFT.dark) * Math.max(0, Math.min(100, L)) / 100;
    return d * (kA === 0.7 ? Math.max(s, SOFT.black) : s);
  }
  /** the shade t steps (of st) from c, which is at lightness L: a yellow turned toward orange when t darkens it */
  function softShift(c, st, t) {
    const [L, a, b] = okLight(c), C = Math.hypot(a, b); let h = Math.atan2(b, a) * 180 / Math.PI;
    if (t < 0 && C > 0.06 && h > 62 && h < 115) {
      h -= Math.min(h - 55, SOFT.yellowTurn * -t); const r = h * Math.PI / 180;
      const y = okRaw(L, C * Math.cos(r), C * Math.sin(r)).map((x) => toByte(Math.max(0, Math.min(1, x))));
      return withLight(y, L + st * t).rgb;
    }
    return withLight(c, L + st * t).rgb;
  }
  /** the flat colour (at shade A) whose shade k is o, in soft steps: the step depends on the flat colour, so a few rounds */
  function softBack(o, A, k, depth) {
    let c = o; const t = evenIdx(k) - evenIdx(A);
    for (let i = 0; i < 4; i++) c = evenShift(o, -evenStep(c, depth, A) * t).rgb;
    return c;
  }
  /** a shade k's place on the light / medium / dark scale: 1, 0, -1 (between: in proportion) */
  const evenIdx = (k) => (k >= MID ? (k - MID) / (1 - MID) : (k - MID) / (MID - 0.7));
  // (the scale: the editor's Bright slider, OKLab lightness with Ottosson's toe (Okhsl's Lr): even near black, where plain OKLab
  // crowds the darks (a step from black came out 060606). One shade = evenStep slider points; where a channel would leave
  // 0-255 the chroma gives way, as the slider does)
  const srgbLin = (u) => { u /= 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; };
  const toByte = (v) => Math.max(0, Math.min(255, Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - 0.055))));
  const TOE = [0.206, 0.03]; TOE.push((1 + TOE[0]) / (1 + TOE[1]));
  const toe = (L) => { const [k1, k2, k3] = TOE, x = k3 * L - k1; return (x + Math.sqrt(x * x + 4 * k2 * k3 * L)) / 2; };
  const untoe = (Lr) => { const [k1, k2, k3] = TOE; return (Lr * Lr + k1 * Lr) / (k3 * (Lr + k2)); };
  /** [lightness 0-100 (the Bright slider's), a, b]: OKLab with the toe */
  function okLight(c) {
    const [r, g, b] = c.map(srgbLin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [100 * toe(0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s), 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function okRaw(Lt, a, b) {
    const L = untoe(Lt / 100), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }
  /** c at Bright-slider lightness L (0-100), its hue kept: { rgb, keep } (keep: the share of its chroma that fits in sRGB) */
  function withLight(c, L) {
    const [, a, b] = okLight(c), ok = (r) => r.every((x) => x >= -1e-4 && x <= 1 + 1e-4); L = Math.max(0, Math.min(100, L));
    if (ok(okRaw(L, a, b))) return { rgb: okRaw(L, a, b).map(toByte), keep: 1 };
    let lo = 0, hi = 1; for (let i = 0; i < 18; i++) { const t = (lo + hi) / 2; if (ok(okRaw(L, a * t, b * t))) lo = t; else hi = t; }
    return { rgb: okRaw(L, a * lo, b * lo).map(toByte), keep: lo };
  }
  /** c's lightness moved by dL Bright-slider points, hue kept */
  const evenShift = (c, dL) => withLight(c, okLight(c)[0] + dL);
  /** the same, at the most chroma its hue has there: the colour a shade at the gamut's edge was made from (the step to it
   *  gave up chroma, so moving it back alone comes back greyer: a navy 000074's dark 000046 read back as 03185C) */
  function evenShiftFull(c, dL) {
    const [L0, a, b] = okLight(c), L = Math.max(0, Math.min(100, L0 + dL)), ok = (r) => r.every((x) => x >= -1e-4 && x <= 1 + 1e-4);
    if (!ok(okRaw(L0, a * 1.03, b * 1.03)) && Math.hypot(a, b) > 0.01) {
      let lo = 0, hi = 6; for (let i = 0; i < 22; i++) { const t = (lo + hi) / 2; if (ok(okRaw(L, a * t, b * t))) lo = t; else hi = t; }
      return okRaw(L, a * lo, b * lo).map(toByte);
    }
    return null;
  }
  /** the grey a black part's shade k is lifted to, over its dark (0.7) shade: 52 at the light, at depth 1 (pcjerseys.py shade) */
  const blackLift = (k, depth) => Math.max(0, Math.round(52 * depth * (k - 0.7) / 0.3));
  /** the colour at shade k of a part whose shade kA is c, in a style (flat: c; gen: whole cartridge steps; pc: 95 PC's) */
  function shadeFrom(c, kA, k, style) {
    const mode = style && style.mode, depth = style && Number.isFinite(style.depth) ? style.depth : 1;
    if (k === kA || mode === 'flat') return c.map((x) => Math.round(x));
    if (mode === 'mod') {
      // (the NHL 94 sprite mod's generateJerseyPalette.js: the part's colour is its medium; light one cartridge step up, dark
      // one down, a channel at 0 staying 0 unless all are; 0-252 in steps of 36)
      const steps = Math.round((kA - k) / 0.15), all0 = c.every((x) => x <= 0);
      return c.map((x) => (x > 0 || all0 ? Math.max(0, Math.min(252, Math.round((x - steps * 36) / 36) * 36)) : 0));
    }
    if (mode === 'gen') { const steps = Math.round((kA - k) / 0.15 * depth); return c.map((x) => fromLevel(Math.max(0, Math.min(7, level(x) - steps)))); }
    if (mode === 'even') return softShift(c, evenStep(c, depth, kA), evenIdx(k) - evenIdx(kA));
    // (black is at the bottom edge: it is the dark shade (clipAnchor) and the lighter shades are greys above it, as EA's black
    // parts are (pants 1C1C1C / 000000, sleeves 303030 / 181818 / 000000) and pcjerseys.py shade() made them (+52 at the light,
    // depth 1). A multiply leaves black black: no shading at all (Abdul 2026-12-28))
    if (c.every((x) => x <= 0)) { const g = Math.max(0, blackLift(k, depth) - blackLift(kA, depth)); return [g, g, g]; }
    const f = (1 - (1 - k) * depth) / (1 - (1 - kA) * depth);
    return c.map((x) => Math.max(0, Math.min(255, pyRound(x * f))));
  }
  /** a zone painted from flat colour c (placed by flatAnchor) in a style; gives the shade c stands for */
  function paintFlat(pc, zone, c, style) {
    const one = zone.members.length === 1, kA = one ? clipAnchor(c, style) : flatAnchor(zone, null, c, style)[1];
    for (const [v, k] of zone.members) pc[v - FIRST] = shadeFrom(c, kA, one ? flatK(zone) : k, style);
    return kA;
  }
  // ---- colour by colour (Abdul 2026-12-11): a part's numbers are only where the light falls; any number may carry its own
  // colour (Columbus's vertical arm stripe, Colorado's angled one, Philadelphia's arms). So a sprite click paints one
  // number, in its own shade of the colour, and Flat reads each number back to the colour it is a shade of, then gathers
  // those across the whole jersey into colour families (the crest apart: it keeps its own shades). A family's flat colour
  // is its medium, by the clip rule; painting a family gives every number in it its shade of the new colour.
  /** the shade a uniform number is drawn at when painted flat (the yoke's lines top down, YOKE_K; else PARTS) */
  const numK = (v) => (PARTS[v] && PARTS[v][0] === 'yoke' && YOKE_K[v]) || (PARTS[v] ? PARTS[v][1] : 1);
  const numZone = (v) => ({ id: PARTS[v] && PARTS[v][0] === 'yoke' ? 'yoke.' + v.toString(16).toUpperCase() : 'n' + v, members: [[v, PARTS[v] ? PARTS[v][1] : 1]] });
  /** the colour one uniform number is a shade of (its flat colour, by the clip rule) */
  const numFlat = (pc, v, style) => zoneFlatColour(pc, numZone(v), style).rgb;
  /** one uniform number painted from flat colour c: its shade of c in a style */
  function paintNum(pc, v, c, style) {
    const r = c.map((x) => Math.round(x));
    pc[v - FIRST] = shadeFrom(r, clipAnchor(r, style), numK(v), style);
    return pc;
  }
  const UNIFORM = Object.keys(PARTS).map(Number).sort((a, b) => a - b);
  /**
   * the jersey's colour families: [{ rgb, hex, nums }], most used first. Each uniform number's flat colour; those a shade
   * apart (see d below; near scales it, 10 = as written) are one family. Its colour: the flat colour most of its numbers read, ties to the
   * lightest (a white stays white). The crest is not in them.
   */
  function families(pc, style, near) {
    near = near == null ? 10 : near;
    const items = UNIFORM.map((v) => { const f = numFlat(pc, v, style); return { v, f, hex: hex6(f), lab: lab(f) }; });
    // (one family: the same colour a shade apart. Lab lightness within 20 (about two of 95 PC's steps) and the colour part
    // within 10, or 30% of the stronger chroma: the artists' flat-painted parts (Philadelphia's orange at every shade) and
    // their hand shades read back a little apart and are one colour; a bronze beside an orange is not)
    const d = (a, b) => Math.max(Math.abs(a[0] - b[0]) / 20, Math.hypot(a[1] - b[1], a[2] - b[2]) / Math.max(10, 0.3 * Math.max(Math.hypot(a[1], a[2]), Math.hypot(b[1], b[2])))) * near / 1;
    // (seeds: the most used flat colours first, each one not within near of a seed already taken; then every number goes
    // to its nearest seed, and each family's colour is the flat colour most of it reads (ties: the lightest), till it settles)
    const count = new Map(); for (const it of items) count.set(it.hex, (count.get(it.hex) || 0) + 1);
    const order = [...count].sort((a, b) => b[1] - a[1] || lum(parseHex6(b[0])) - lum(parseHex6(a[0])) || (a[0] < b[0] ? -1 : 1));
    let seeds = [];
    for (const [h] of order) { const L = lab(parseHex6(h)); if (!seeds.some((x) => d(x.lab, L) <= near)) seeds.push({ hex: h, lab: L }); }
    let groups = [];
    for (let pass = 0; pass < 6; pass++) {
      groups = seeds.map((x) => ({ seed: x, items: [] }));
      for (const it of items) { let best = groups[0], bd = Infinity; for (const g of groups) { const e = d(g.seed.lab, it.lab); if (e < bd) { bd = e; best = g; } } best.items.push(it); }
      groups = groups.filter((g) => g.items.length);
      const next = groups.map((g) => {
        const c = new Map(); for (const it of g.items) c.set(it.hex, (c.get(it.hex) || 0) + 1);
        const h = [...c].sort((a, b) => b[1] - a[1] || lum(parseHex6(b[0])) - lum(parseHex6(a[0])) || (a[0] < b[0] ? -1 : 1))[0][0];
        return { hex: h, lab: lab(parseHex6(h)) };
      });
      const same = next.length === seeds.length && next.every((x, i) => x.hex === seeds[i].hex);
      seeds = next; if (same) break;
    }
    // (each family's colour, last: of its flat colours and those 1 a channel round them, the one whose shades give back the
    // most of its numbers exactly, then the nearest the colour most of it reads. A jersey painted here reads back its own
    // colours, so flat -> shaded -> flat changes nothing)
    const sh = (c, v) => { const t = pc.map((x) => x); paintNum(t, v, c, style); return hex6(t[v - FIRST]); };
    const pick = (g, seed) => {
      // (a family whose numbers are all one colour (painted flat, or every shade typed the same) is that colour)
      // (only where no colour gives back more of its numbers than another: a flat part's shades come back from none)
      const raw = new Set(g.items.map((it) => hex6(pc[it.v - FIRST]))), one = raw.size === 1 && g.items.length > 1 ? [...raw][0] : null;
      const cand = new Set(one ? [one] : []);
      for (const it of g.items) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++)
        cand.add(hex6([it.f[0] + a, it.f[1] + b, it.f[2] + c].map((x) => Math.max(0, Math.min(255, x)))));
      let best = null;
      for (const h of cand) {
        const rgb = parseHex6(h), n = g.items.filter((it) => sh(rgb, it.v) === hex6(pc[it.v - FIRST])).length, e = d(lab(rgb), seed.lab);
        if (!best || n > best.n || (n === best.n && best.h !== one && (h === one || e < best.e - 1e-9 || (Math.abs(e - best.e) < 1e-9 && h < best.h)))) best = { h, n, e };
      }
      return best.h;
    };
    const fams = groups.map((g, i) => { const h = pick(g, seeds[i]); return { hex: h, rgb: parseHex6(h), nums: g.items.map((it) => it.v) }; })
      .sort((a, b) => b.nums.length - a.nums.length || (a.hex < b.hex ? -1 : 1));
    // (a family whose every number is a shade of a bigger family's colour, as painted, is that family: a navy 0C2340's dark
    // 000F2A has lost its red at the screen's edge and reads back alone as 00214C, but it is 0C2340's dark (Soft steps))
    if (style && style.mode && style.mode !== 'flat') {
      const near2 = (a, b) => a.every((x, n) => Math.abs(x - b[n]) <= 2);
      for (let i = fams.length - 1; i > 0; i--) {
        const into = fams.slice(0, i).find((f) => fams[i].nums.every((v) => near2(parseHex6(sh(f.rgb, v)), pc[v - FIRST])));
        if (into) { into.nums.push(...fams[i].nums); fams.splice(i, 1); }
      }
    }
    return fams;
  }
  /** pc with every zone its flat colour (the crest as it is): the jersey as painted flat */
  function flatPc(pc, flatOf, zones) {
    const out = pc.map((c) => c.slice());
    for (const z of zones || zonesFor(pc)) { const c = flatOf ? flatOf(z) : zoneFlatColour(pc, z).rgb; for (const [v] of z.members) out[v - FIRST] = c.slice(); }
    return out;
  }
  /** the zone a colour number is in */
  const zoneOf = (v) => ZONES.find((z) => z.members.some((m) => m[0] === v)) || null;

  // ---- design apart from shading (Abdul 2026-12-10): a zone's light / medium / dark numbers are where the light falls on
  // the sprite, not one design. An artist may draw a different colour in some of them (Anaheim's home arm stripes are
  // angled: stripe C's light number white, its medium and dark bronze), and flat painting must keep that. A zone whose
  // numbers are not shades of one colour is split into its designs: each a zone of its own (id 'sC', 'sC~2', ...), shaded
  // in the zone's own k. Two numbers are one design when their colours are within 48 in Lab lightness and their colour
  // (Lab a, b) within 12 or 40% of the stronger one's chroma.
  function sameDesign(a, ka, b, kb) {
    // (each number's colour unshaded first, as 95 PC shades: the colour it is a shade of; the same groups come back after a
    // restyle, which paints every design from that colour)
    const un = (c, k) => c.map((x) => Math.min(255, x / (k || 1)));
    const A = lab(un(a, ka)), B = lab(un(b, kb)), ca = Math.hypot(A[1], A[2]), cb = Math.hypot(B[1], B[2]);
    // (lightness: a part's shades span about 0.7 of its light one; the generated jerseys run some stripes dark to light,
    // so the order of the shades is not looked at, only how far apart they are)
    if (Math.abs(A[0] - B[0]) > 48) return false;
    // (hue: the colour part of Lab within 12, or 40% of the stronger colour's chroma: a dark shade keeps its hue loosely)
    if (Math.hypot(A[1] - B[1], A[2] - B[2]) <= Math.max(12, 0.4 * Math.max(ca, cb))) return true;
    // (a very dark shade, lightness under 20: near black, or the same hue within 35 degrees; dark navy 00001B is navy)
    const [D, cd] = A[0] < B[0] ? [A, ca] : [B, cb];
    if (D[0] >= 20 || Math.abs(A[0] - B[0]) > 28) return false;
    if (cd < 8) return true;
    const h = Math.abs(Math.atan2(A[2], A[1]) - Math.atan2(B[2], B[1])) * 180 / Math.PI;
    return Math.min(h, 360 - h) <= 35;
  }
  /** a zone's designs: [[v, k], ...] groups, lightest-k first; one group when every number is a shade of one colour */
  function designsOf(pc, zone) {
    const groups = [];
    for (const m of zone.members) {
      const c = pc[m[0] - FIRST], g = groups.find((x) => x.every(([v, k]) => sameDesign(pc[v - FIRST], k, c, m[1])));
      if (g) g.push(m); else groups.push([m]);
    }
    return groups;
  }
  /** the jersey's zones with each zone split into its designs (ZONES itself when none is split) */
  function zonesFor(pc) {
    if (!pc) return ZONES;
    let split = false; const out = [];
    for (const z of ZONES) {
      const gs = z.members.length > 1 ? designsOf(pc, z) : [z.members];
      if (gs.length === 1) { out.push(z); continue; }
      split = true;
      gs.forEach((g, i) => out.push({ id: i ? z.id + '~' + (i + 1) : z.id, part: z.id, members: g }));
    }
    return split ? out : ZONES;
  }
  /** the zone (of zones) a colour number is in */
  const zoneIn = (zones, v) => (zones || ZONES).find((z) => z.members.some((m) => m[0] === v)) || null;

  // ---- copying between the PC and the cartridge (mods/rosters-modern/uniforms.py: how a jersey becomes a palette row) ----
  /** uniforms.py q: the nearest cartridge colour (a weak channel of a strong colour rounds down: red stays red) */
  function q(rgb) {
    const m = Math.max(...rgb);
    const lv = rgb.map((c) => Math.min(7, Math.max(0, pyRound(c / 255 * 7 - (c < m * 0.5 ? 0.4 : 0)))) * 2);
    return (lv[2] << 8) | (lv[1] << 4) | lv[0];
  }
  // ---- PC -> cartridge row, zone by zone (Abdul 2026-12-21: "mapped down using colour zones, not a quantization") ----
  // What the cartridge's own sprites paint with each palette slot (measured on the 588 frames NHL 94 and NHL 95 PC share):
  // 11-13 the body (and helmet), 10 the yoke band across the shoulders, 8-9 the stripes (sleeves, waist, socks), 3-5 the
  // pants. Each slot takes its PC zone's colour as the pcsprites ROM mod reduces it (lib/pcs-fit.js own(): every part
  // flattened to its team colour family and shaded on the cartridge's levels), never a colour snapped on its own.
  const STRIPE_PARTS = { sA: [0x99, 0x9A, 0x9B], sB: [0x98, 0x97, 0x96], sC: [0x93, 0x94, 0x95], wA: [0xA8, 0xA9, 0xAA], wB: [0xAB, 0xAC, 0xAD], wC: [0xAE, 0xAF, 0xB0], kA: [0xB8, 0xB9, 0xBA], kB: [0xBB, 0xBC, 0xBD] };
  /** one level darker on every channel (black stays black) */
  const darker = (w) => [0, 4, 8].reduce((o, s) => o | (Math.max(0, ((w >> s) & 15) - 2) << s), 0);
  /**
   * The cartridge row a PC jersey gives: 11-13 the body's light / medium / dark, 10 the yoke, 8-9 the stripe colour the
   * sprites paint most that is not the body's (nor the pants', when another is) (its medium and light), 3-5 the pants (outline black, shade, pants). The other
   * colours (skin, stick, gloves) are kept. opts.look: the ROM mod's colours (pcs-fit own(): colour number -> [r, g, b]);
   * opts.W: how often each number is painted (pcs-fit DATA.W); or opts.fit, lib/pcs-fit.js itself, for both. Without them
   * each number's nearest cartridge colour, every number counted once.
   */
  function modLook(pc, fit) {
    const js = fit.jerseys('team,jersey,record,colours\nX,home,home,' + pc.map(hex6).join(' '));
    return js.length ? fit.own(js[0]) : null;
  }
  function pcToGen(pc, gen, opts) {
    const o = Object.assign({}, opts), out = gen.slice();
    if (o.fit) { if (!o.look) o.look = modLook(pc, o.fit); if (!o.W) o.W = o.fit.DATA.W; }
    const col = (v) => (o.look && o.look[v]) || pc[v - FIRST];
    const w = (v) => genOf(col(v)), wt = (v) => (o.W ? o.W[v] || 0 : 1);
    [out[12], out[11], out[13]] = [w(0xA5), w(0xA6), w(0xA7)];
    // (opts.stripes: 'light' (the stripes' light and medium shades in 9 / 8, the yoke's light line in 10), 'down' (one shade
    // darker: medium and dark, the yoke's medium line), 'dark' (one shade darker only for a dark colour, its light under 96 a
    // channel: a black stripe 0222 / 0000 as EA's own black stripes (Chicago home), others as 'light'))
    const down = (v) => o.stripes === 'down' || (o.stripes === 'dark' && Math.max(...col(v)) < 96);
    out[10] = down(0xA2) ? w(0xA3) : w(0xA2);
    const body = new Set([out[11], out[12], out[13]]), fam = new Map();
    for (const [part, [lt0, md0, dk]] of Object.entries(STRIPE_PARTS)) {
      const [lt, md] = down(lt0) ? [md0, dk] : [lt0, md0];
      const key = w(lt); if (body.has(key)) continue;
      const weight = PARTS_OF(part).reduce((s, v) => s + wt(v), 0), f = fam.get(key) || { weight: 0, best: 0, md: null };
      f.weight += weight; if (weight > f.best) { f.best = weight; f.md = w(md); }
      fam.set(key, f);
    }
    // (a stripe colour the pants already show comes last: Anaheim's eggplant pants, teal stripes, not eggplant twice)
    const pants = new Set([w(0xB4), w(0xB1)]);
    const inPants = (e) => Number(pants.has(e[0]) || pants.has(e[1].md));
    const top = [...fam].sort((a, b) => (inPants(a) - inPants(b)) || b[1].weight - a[1].weight)[0];
    if (top) { out[9] = top[0]; out[8] = top[1].md !== top[0] ? top[1].md : darker(top[0]); } else { out[9] = out[12]; out[8] = out[11]; }
    out[5] = w(0xB4); out[4] = w(0xB1); out[3] = 0x000;
    return out;
  }
  const PARTS_OF = (part) => Object.keys(PARTS).filter((v) => PARTS[v][0] === part).map(Number);
  /**
   * The PC jersey a cartridge row gives, part by part in the PC's shades: the body, yoke, sleeves, sock and helmet the
   * jersey colour (12); the sleeve's, waist's and sock's outer stripes the first stripe (9), the middle ones the second (10);
   * the pants and their stripes the pants (5). The crest is kept.
   */
  function genToPc(gen, pc) {
    const out = pc.map((c) => c.slice()), g = (n) => genRgb(gen[n]);
    const parts = { body: 12, yoke: 12, upper: 12, cuff: 12, sock: 12, helmet: 12, sA: 9, sC: 9, wA: 9, wC: 9, kA: 9, sB: 10, wB: 10, kB: 10, pants: 5, ps1: 5, ps2: 5 };
    for (const [part, n] of Object.entries(parts)) paintPart(out, part, g(n));
    return out;
  }

  // ---- one entry per jersey across sets ----
  /** a set's name with its season written in full: "26-27 Opening Night (2026-27)" -> "2026-27 Opening Night" */
  function setName(name, season) {
    let n = String(name || '').replace(/\s*\((?:20)?\d\d-\d\d\)\s*$/, '').replace(/^(\d\d)-(\d\d)\b/, '20$1-$2').trim();
    if (season && !n.includes(season)) n = (season + ' ' + n).trim();
    return n || season || 'Set';
  }
  const SLOT = { home: 'Home', away: 'Away' };
  const slotName = (j) => SLOT[j.jersey] || ('Alt ' + j.jersey.slice(3));
  /** the built-in sets' seasons (the game builds them from the cartridge): their keys in jerseyfixes lines and their names */
  const CLASSIC = [['1992-93-cart', '1992-93 Cartridge'], ['1992-93-segacd', '1992-93 Sega CD'], ['1993-94', '1993-94']];
  const seasonName = (s) => (CLASSIC.find((c) => c[0] === s) || [s, s])[1];
  /** "2025-26", "2025-26 to 2026-27" or "2024-25, 2026-27" */
  function seasonsLabel(seasons) {
    let ss = [...new Set(seasons.filter(Boolean))].sort();
    if (!ss.length) return '';
    // (the cartridge's and the Sega CD's 1992-93 jersey, one and the same: 1992-93)
    if (ss.includes('1992-93-cart') && ss.includes('1992-93-segacd')) ss = ['1992-93'].concat(ss.filter((s) => !s.startsWith('1992-93-')));
    const y = (s) => Number(s.slice(0, 4));
    const run = ss.every((s, i) => !i || y(s) === y(ss[i - 1]) + 1);
    return ss.length === 1 ? seasonName(ss[0]) : run ? seasonName(ss[0]) + ' to ' + seasonName(ss[ss.length - 1]) : ss.map(seasonName).join(', ');
  }
  /**
   * The jerseys of every opened set, the same jersey (same team, the same colours as loaded) once, and one jersey set per
   * season: a season's sets (Opening Night, Trade Deadline) share each team's jersey slot, whatever colours they loaded:
   * [{ id, team, name, members: [{set, jersey}], seasons, label }], in the first set's team order. Edits to an entry go to
   * every member (lock step) and the export writes a line for each member's season and jersey name.
   */
  /** opts.alias: { team: the team it is listed with } (All leagues: NHL 94's LA with today's LAK ...): e.group, and the order */
  function groupJerseys(sets, opts) {
    const alias = (opts && opts.alias) || {}, grp = (t) => alias[t] || t;
    const sig = (j) => (j.pc ? j.pc.map(hex6).join('') : '-') + '|' + (j.gen ? j.gen.join(',') : '-');
    const byKey = new Map(), bySlot = new Map(), out = [];
    sets.forEach((set) => {
      for (const j of set.jerseys) {
        const k = j.team + '|' + sig(j), ks = set.season ? set.season + '|' + j.team + '|' + j.jersey : null;
        // (a set's jersey marked alone, one split off as different on the Sega CD, keeps its own entry: it joins no other season's)
        const alone = set.alone === true || Boolean(set.alone && set.alone.has && set.alone.has(j.key));
        let e = (ks && bySlot.get(ks)) || (!alone && byKey.get(k));
        if (!e) { e = { id: (set.season || '') + ' ' + j.key, team: j.team, name: '', members: [] }; out.push(e); }
        if (!alone && !byKey.has(k)) byKey.set(k, e);
        if (ks && !bySlot.has(ks)) bySlot.set(ks, e);
        e.members.push({ set, jersey: j });
        if (!e.name && j.name) e.name = j.name;
      }
    });
    const teamOrder = new Map();
    sets.forEach((s) => s.teams.forEach((t) => { if (!teamOrder.has(grp(t.team))) teamOrder.set(grp(t.team), teamOrder.size); }));
    const slotRank = (j) => (j.jersey === 'home' ? 0 : j.jersey === 'away' ? 1 : 1 + Number(j.jersey.slice(3)));
    for (const e of out) {
      e.seasons = [...new Set(e.members.map((m) => m.set.season).filter(Boolean))].sort();
      const slots = [...new Set(e.members.map((m) => m.jersey.jersey))];
      const sl = seasonsLabel(e.seasons);
      if (slots.length === 1) e.label = slotName(e.members[0].jersey) + (e.name ? ' · ' + e.name : '') + (sl ? ' (' + sl + ')' : '');
      else {
        const per = slots.map((s) => slotName({ jersey: s }) + ' (' + seasonsLabel(e.members.filter((m) => m.jersey.jersey === s).map((m) => m.set.season)) + ')');
        e.label = (e.name ? e.name + ' · ' : '') + per.join(', ');
      }
      e.rank = slotRank(e.members[0].jersey);
      e.group = grp(e.team);
    }
    return out.sort((a, b) => (teamOrder.get(a.group) - teamOrder.get(b.group)) || a.rank - b.rank || a.seasons.join().localeCompare(b.seasons.join()));
  }

  // ---- export / import ----
  /** a jerseyfixes.txt line's settings for what changed from orig to now, or '' for nothing */
  function diffFields(orig, now) {
    const out = [];
    if (orig.pc && now.pc) {
      const body = now.pc[BODY - FIRST];
      for (let i = 0; i < COUNT; i++) {
        if (hex6(orig.pc[i]) === hex6(now.pc[i])) continue;
        const v = FIRST + i;
        const isCrest = CREST.some((row) => row.includes(v));
        out.push('px.' + v.toString(16).toUpperCase() + '=' + (isCrest && v !== BODY && hex6(now.pc[i]) === hex6(body) ? '-' : hex6(now.pc[i])));
      }
    }
    if (orig.gen && now.gen) for (let n = 0; n < 16; n++) if (orig.gen[n] !== now.gen[n]) out.push('gen.' + n + '=' + genHex(now.gen[n]));
    return out.join(' ');
  }
  /**
   * jerseyfixes.txt lines for the edited jerseys: [{team, jersey, orig, now}], seasons: ['2026-27', ...].
   * '-' for a crest cell is the body: written only when the cell matches the body, so a later body change keeps it the body.
   */
  /**
   * A jersey file's text with jerseys' colours put in (the jersey editor's All leagues save): file 'pcjerseys.csv' takes each
   * row's pc (112 [r,g,b]), 'colours.csv' its gen (16 words). Only rows already there change, the rest of the line (names,
   * the record) and the line ends as they were. rows: [{ team, jersey, pc, gen }]
   */
  function putColours(text, file, rows) {
    const lines = String(text).split('\n'), head = lines[0].replace(/\r$/, '').split(',');
    const kt = head.indexOf('team'), kk = head.indexOf(file === 'colours.csv' ? 'palette' : 'jersey'), kc = head.indexOf('colours');
    if (kt < 0 || kk < 0 || kc < 0) throw new Error(file + ': no team, ' + (file === 'colours.csv' ? 'palette' : 'jersey') + ' or colours column');
    const hex4 = (w) => w.toString(16).toUpperCase().padStart(4, '0');
    for (const r of rows) {
      const v = file === 'colours.csv' ? (r.gen && r.gen.map(hex4).join(' ')) : (r.pc && r.pc.map(hex6).join(' '));
      if (!v) continue;
      for (let i = 1; i < lines.length; i++) {
        const cr = lines[i].endsWith('\r'), f = lines[i].replace(/\r$/, '').split(',');
        if (f[kt] !== r.team || f[kk] !== r.jersey) continue;
        f[kc] = v; lines[i] = f.join(',') + (cr ? '\r' : '');
      }
    }
    return lines.join('\n');
  }
  /** colours.csv with these rows' cartridge colours: an existing row changed, a missing one added (team,palette,colours,name) */
  function upsertColours(text, rows) {
    const t = putColours(text, 'colours.csv', rows), have = new Set(csvRows(t).map((r) => r.team + ',' + r.palette));
    const hex4 = (w) => w.toString(16).toUpperCase().padStart(4, '0');
    const add = rows.filter((r) => r.gen && !have.has(r.team + ',' + r.jersey)).map((r) => r.team + ',' + r.jersey + ',' + r.gen.map(hex4).join(' ') + ',');
    if (!add.length) return t;
    return t.replace(/\s*$/, '') + '\n' + add.join('\n') + '\n';
  }
  function exportLines(edits, seasons, note) {
    const out = ['# NHL9X Studio roster jersey editor' + (note ? ': ' + note : '') + '. Lines for mods/rosters-modern/jerseyfixes.txt:',
      '# px.XX=RRGGBB the exact colour of NHL 95 PC colour number 0xXX (- the body, 0xA5), gen.N=XXXX the cartridge colour N.',
      '# The 1992-93-cart, 1992-93-segacd and 1993-94 lines are the built-in sets\': rosters/jerseyfixes-classic.txt (the Sega CD takes the cartridge\'s, then its own).'];
    let n = 0;
    for (const e of edits) {
      const f = diffFields(e.orig, e.now); if (!f) continue;
      for (const s of seasons) { out.push(s + ' ' + e.team + ' ' + e.jersey + ' ' + f); n++; }
    }
    return { text: out.join('\n') + '\n', lines: n };
  }
  /**
   * Apply jerseyfixes.txt lines' px. and gen. settings (an earlier export) to a set: { applied: n, skipped: [line] }.
   * Only lines of the set's season (any season when it has none); other settings are left to pcjerseys.py.
   */
  function applyLines(set, text, now) {
    let applied = 0; const skipped = [];
    for (const line of String(text).replace(/\r/g, '').split('\n')) {
      const f = line.trim().split(/\s+/);
      if (!line.trim() || line.startsWith('#') || f.length < 4) continue;
      if (set.season && f[0] !== set.season) continue;
      const j = set.jerseys.find((x) => x.team === f[1] && x.jersey === f[2]);
      if (!j) { skipped.push(line); continue; }
      const c = now(j); let any = false;
      for (const kv of f.slice(3)) {
        const m = /^(px|gen)\.([0-9A-Fa-f]+)=(.+)$/.exec(kv); if (!m) continue;
        if (m[1] === 'px' && c.pc) {
          const v = parseInt(m[2], 16); if (v < FIRST || v > 0xFF) continue;
          c.pc[v - FIRST] = m[3] === '-' ? c.pc[BODY - FIRST].slice() : parseHex6(m[3]); any = true;
        } else if (m[1] === 'gen' && c.gen) {
          const n = parseInt(m[2], 10); if (!(n >= 0 && n < 16)) continue;
          c.gen[n] = m[3].length === 6 ? genOf(parseHex6(m[3])) : parseInt(m[3], 16); any = true;
        }
      }
      if (any) applied++;
    }
    return { applied, skipped };
  }

  // ---- previews ----
  /**
   * The 256-colour sprite palette of a modern jersey on NHL 95 PC's sprites: base (the art team's record's sprite palette,
   * JED's spritePalette) with the uniform's numbers in the jersey's colours, where the record maps them to its team
   * colours (native/pcspr.c jersey_colours_pc). map: the record's 256-byte sprite map (getMap), or null for every number.
   */
  function pcPalette(base, map, pc) {
    const pal = base.map((c) => c.slice());
    for (let v = FIRST; v < 256; v++) if (!map || map[v] >= 0x80) pal[v] = pc[v - FIRST].slice();
    return pal;
  }
  // ---- the PC sprite on a real cartridge (NHL94Genesis mods/pcsprites/tools: tiles.py FIXMAP, sub.py FIXV, fam.py snap_up) ----
  // The cartridge's template has fixed slots for the PC's non-jersey colours: black (K), the boot (BL) and four skin shades. The
  // eyes, mouth and outlines (0x00, 0x0F, 0x6D, 0x8B, 0x8C) are black there; any other fixed colour takes the nearest slot.
  const CART_FIX = { 0x00: 'K', 0x0F: 'K', 0x6D: 'K', 0x8C: 'K', 0x8B: 'K', 0x08: 'BL', 0x85: 'SL', 0x84: 'SL', 0x86: 'SM', 0x48: 'SM', 0x87: 'SD', 0x49: 'SD', 0x8A: 'SD', 0x88: 'ST', 0x1C: 'BL', 0x1D: 'BL', 0x1E: 'BL', 0x1F: 'BL' };
  const CART_SHADOW = new Set([29, 30, 31, 0x52, 0x58, 0x63]); // the ice shadow: the template's shadow slot
  const CART_FIXV = { K: 0x00, BL: 0x08, SL: 0x85, SM: 0x86, SD: 0x87, ST: 0x88 };
  function lab(c) {
    const l = c.map((v) => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; });
    const xyz = [(0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.9505, 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2], (0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.089];
    const f = xyz.map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
    return [116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])];
  }
  const snapUp = (c) => c.map((x) => Math.min(252, Math.floor(x / 36 + 0.5) * 36));
  const cartLevel = (c) => genRgb(genOf(c));
  /** a PC sprite palette (256 RGB, the jersey in 0x90-0xFF) as the cartridge's PC sprites draw it: the jersey its own template
   *  (each colour its nearest Genesis one), the fixed colours in the template's fixed slots (eyes black, skin rounded half up) */
  function cartPcPalette(pal) {
    if (!pal) return pal;
    const slot = {}; for (const k in CART_FIXV) { const c = pal[CART_FIXV[k]]; slot[k] = k === 'K' ? [0, 0, 0] : c && (k === 'BL' ? cartLevel(c) : genRgb(genOf(snapUp(c)))); }
    const L = {}; for (const k in CART_FIXV) if (pal[CART_FIXV[k]]) L[k] = lab(pal[CART_FIXV[k]]);
    return pal.map((c, v) => {
      if (!c) return c;
      if (v >= FIRST || CART_SHADOW.has(v)) return cartLevel(c);
      let k = CART_FIX[v];
      if (!k) { // any other fixed colour: the nearest fixed slot
        const a = lab(c); let best = Infinity;
        for (const m in L) { const b = L[m], d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < best) { best = d; k = m; } }
      }
      return (k && slot[k]) || cartLevel(c);
    });
  }
  /** the cartridge's 64 sprite colours with row 2 (the skaters' team row) the jersey's 16 */
  function genPalette(base64, gen) {
    const pal = base64.map((c) => c.slice());
    for (let n = 0; n < 16; n++) pal[32 + n] = genRgb(gen[n]);
    return pal;
  }

  /**
   * A crest picture (RGBA, any size) as the 20 crest cells, row by row (CREST order): a 5 x 4 picture is taken pixel for
   * pixel; any other size is scaled to 5 x 4 (each cell the average of the pixels it covers). See-through pixels show the
   * body colour (half see-through: blended over it), as the game shows the jersey through a crest cell equal to the body.
   */
  function crestFromRgba(rgba, w, h, body) {
    body = body || [0, 0, 0];
    const out = [];
    for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) {
      const x0 = k * w / 5, x1 = (k + 1) * w / 5, y0 = r * h / 4, y1 = (r + 1) * h / 4;
      let a = 0, cr = 0, cg = 0, cb = 0, area = 0;
      for (let y = Math.floor(y0); y < Math.ceil(y1); y++) for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
        const f = (Math.min(x + 1, x1) - Math.max(x, x0)) * (Math.min(y + 1, y1) - Math.max(y, y0)); if (f <= 0) continue;
        const i = (y * w + x) * 4, al = rgba[i + 3] / 255 * f;
        cr += rgba[i] * al; cg += rgba[i + 1] * al; cb += rgba[i + 2] * al; a += al; area += f;
      }
      const cov = area ? a / area : 0, mix = (sum, bv) => Math.round(a ? (sum / a) * cov + bv * (1 - cov) : bv);
      out.push([mix(cr, body[0]), mix(cg, body[1]), mix(cb, body[2])]);
    }
    return out;
  }
  /** the 20 crest cells of pc as a 5 x 4 RGBA picture (see-through where a cell is the body colour, if seeThrough) */
  function crestRgba(pc, seeThrough) {
    const out = new Uint8ClampedArray(5 * 4 * 4), body = pc[BODY - FIRST];
    CREST.flat().forEach((v, i) => {
      const c = pc[v - FIRST], clear = seeThrough && hex6(c) === hex6(body);
      out.set([c[0], c[1], c[2], clear ? 0 : 255], i * 4);
    });
    return out;
  }

  return {
    FIRST, COUNT, BODY, PCN, PARTS, PART_LIST, SUBPARTS, CREST, GEN_NAMES, GEN_EDIT,
    lum, shade, hex6, parseHex6, genRgb, genOf, genHex, csvRows, seasonOf, openSet, cloneColours,
    partNumbers, paintPart, paintPartAs, partColour, SHADE_95, PC_DEPTH, nearMid, STYLES, ZONES, shadeAs, zoneFlat, shading, palette, paletteExact, recolour, restyle, restyleFamilies, restyleFromFlats, zoneOf, zoneIn, zonesFor, designsOf, sameDesign, clipAnchor, flatAnchor, okLight, withLight, numFlat, paintNum, families, numK, zoneFlatColour, shadeFrom, paintFlat, flatPc, q, pcToGen, modLook, genToPc, seasonsLabel, seasonName, CLASSIC, setName, groupJerseys, diffFields, putColours, upsertColours, exportLines, applyLines, pcPalette, genPalette, cartPcPalette, crestFromRgba, crestRgba
  };
}));
