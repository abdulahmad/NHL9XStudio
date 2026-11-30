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
  /** colour number: [part, shade] (mods/rosters-modern/pcjerseys.py PARTS: 1 the part's lightest) */
  const PARTS = {
    0x9C: ['upper', 1], 0x9D: ['upper', 0.87], 0x9E: ['upper', 0.7],
    0x99: ['sA', 1], 0x9A: ['sA', 0.85], 0x9B: ['sA', 0.7], 0x96: ['sB', 0.63], 0x97: ['sB', 0.8], 0x98: ['sB', 1],
    0x93: ['sC', 1], 0x94: ['sC', 0.87], 0x95: ['sC', 0.7], 0x90: ['cuff', 0.7], 0x91: ['cuff', 0.86], 0x92: ['cuff', 1],
    0x9F: ['yoke', 0.9], 0xA0: ['yoke', 0.8], 0xA1: ['yoke', 0.88], 0xA2: ['yoke', 1], 0xA3: ['yoke', 0.8],
    0xA4: ['body', 0.9], 0xA5: ['body', 1], 0xA6: ['body', 0.87], 0xA7: ['body', 0.7],
    0xA8: ['wA', 1], 0xA9: ['wA', 0.86], 0xAA: ['wA', 0.7], 0xAB: ['wB', 1], 0xAC: ['wB', 0.83], 0xAD: ['wB', 0.7],
    0xAE: ['wC', 1], 0xAF: ['wC', 0.87], 0xB0: ['wC', 0.7],
    0xB1: ['pants', 0.75], 0xB4: ['pants', 1], 0xB2: ['ps2', 1], 0xB3: ['ps1', 1],
    0xB5: ['sock', 1], 0xB6: ['sock', 0.86], 0xB7: ['sock', 0.7], 0xB8: ['kA', 1], 0xB9: ['kA', 0.85], 0xBA: ['kA', 0.7],
    0xBB: ['kB', 1], 0xBC: ['kB', 0.8], 0xBD: ['kB', 0.8], 0xBE: ['helmet', 0.83], 0xBF: ['helmet', 1]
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
    yoke_outer: { 0x9F: 0.9, 0xA0: 0.8 },
    yoke_inner: { 0xA1: 0.88, 0xA2: 1, 0xA3: 0.8 },
    yoke1: { 0xA2: 1 }, yoke2: { 0xA3: 0.8, 0xA0: 0.8 }, yoke3: { 0xA1: 0.88, 0x9F: 0.9 }
  };
  /** the chest crest: 4 rows of 5 colour numbers (drawn slanted on the sprites) */
  const CREST = [0, 1, 2, 3].map((r) => [0, 1, 2, 3, 4].map((k) => 0xC0 + 16 * r + k));
  /** the cartridge palette row's colours, by what they paint (uniforms.py; the rest the art team's) */
  const GEN_NAMES = {
    0: 'Skin / outline', 1: 'Dark', 2: 'Black', 3: 'Pants dark', 4: 'Pants', 5: 'Pants light', 6: 'Skin', 7: 'Skin dark',
    8: 'Stripe 1', 9: 'Stripe 2', 10: 'Middle stripe', 11: 'Jersey light', 12: 'Jersey', 13: 'Jersey dark', 14: 'Stick', 15: 'Stick 2'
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
  /** a part's main colour: its lightest shade's number (k 1), else its first */
  function partColour(pc, part) {
    const ns = partNumbers(part); if (!ns.length) return null;
    const best = ns.reduce((a, b) => (b[1] > a[1] ? b : a));
    return pc[best[0] - FIRST];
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
  function exportLines(edits, seasons, note) {
    const out = ['# NHL9X Studio roster jersey editor' + (note ? ': ' + note : '') + '. Lines for mods/rosters-modern/jerseyfixes.txt:',
      '# px.XX=RRGGBB the exact colour of NHL 95 PC colour number 0xXX (- the body, 0xA5), gen.N=XXXX the cartridge colour N.'];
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
  /** the cartridge's 64 sprite colours with row 2 (the skaters' team row) the jersey's 16 */
  function genPalette(base64, gen) {
    const pal = base64.map((c) => c.slice());
    for (let n = 0; n < 16; n++) pal[32 + n] = genRgb(gen[n]);
    return pal;
  }

  return {
    FIRST, COUNT, BODY, PCN, PARTS, PART_LIST, SUBPARTS, CREST, GEN_NAMES, GEN_EDIT,
    lum, shade, hex6, parseHex6, genRgb, genOf, genHex, csvRows, seasonOf, openSet, cloneColours,
    partNumbers, paintPart, partColour, diffFields, exportLines, applyLines, pcPalette, genPalette
  };
}));
