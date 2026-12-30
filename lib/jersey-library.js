/* The jersey library (Abdul 2026-12-13): every jersey of every league, stored once, with the seasons (leagues) that wear it.
 * A league's jersey = its pcjerseys.csv row (NHL 95 PC's 112 colours, 0x90-0xFF) + its colours.csv row (the cartridge's 16).
 *  - Copies merge by themselves: same team and every PC colour within CLOSE of the other's in each channel (exact copies,
 *    and copies that differ only by rounding nobody can see: PIT home 090909 vs 080808).
 *  - Suggestions: the same team and jersey name, not copies (ANA away 2025-26 vs 2026-27): the merge page lists them,
 *    fewest differences first, and the person picks the winner or keeps both. Any two jerseys can be merged by hand.
 *  - A merge makes every league that wears the loser wear the winner's colours (mergeEdits: new file texts per league).
 * Pure: leagues come in as { id, name, files: { path: string } }; used by public/jlib.js and test/jersey-library.js. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NhlJerseyLibrary = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const CLOSE = 6;              // (each channel, 0-255: less than a fifth of one cartridge step, 36)
  const SIDE = /^(home|away|alt\d+)$/;

  function rows(text) {
    const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return { header: [], rows: [] };
    const header = lines[0].split(',').map((h) => h.trim());
    return { header, rows: lines.slice(1).map((l) => l.split(',')) };
  }
  const col = (t, name) => t.header.indexOf(name);
  const sideName = (side) => ({ home: 'Home', away: 'Away' }[side] || ('Alternate ' + String(side).slice(3)));
  const hexes = (s) => String(s || '').trim().split(/\s+/).filter(Boolean);
  function rgb(h) { return [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16)); }

  /** a league's jerseys: [{ team, side, record, name, pc: [112 hex], gen: '16 words' }] */
  function jerseysOf(files) {
    const pj = rows(files['pcjerseys.csv']), cl = rows(files['colours.csv']);
    const gen = new Map(), names = new Map();
    for (const r of cl.rows) {
      const k = (r[col(cl, 'team')] || '').trim() + ' ' + (r[col(cl, 'palette')] || '').trim();
      gen.set(k, (r[col(cl, 'colours')] || '').trim());
      if (col(cl, 'name') >= 0 && (r[col(cl, 'name')] || '').trim()) names.set(k, r[col(cl, 'name')].trim());
    }
    const out = [];
    for (const r of pj.rows) {
      const team = (r[col(pj, 'team')] || '').trim(), side = (r[col(pj, 'jersey')] || '').trim();
      const pc = hexes(r[col(pj, 'colours')]);
      if (!SIDE.test(side) || pc.length !== 112) continue;
      const k = team + ' ' + side;
      out.push({ team, side, record: (r[col(pj, 'record')] || side).trim(), name: names.get(k) || sideName(side), pc, gen: gen.get(k) || '' });
    }
    return out;
  }
  /** how far two jerseys' PC colours are apart: { n: colours that differ, max: biggest channel step } */
  function diff(a, b) {
    let n = 0, max = 0;
    for (let i = 0; i < 112; i++) {
      if (a.pc[i].toUpperCase() === b.pc[i].toUpperCase()) continue;
      n++; const p = rgb(a.pc[i]), q = rgb(b.pc[i]);
      for (let k = 0; k < 3; k++) max = Math.max(max, Math.abs(p[k] - q[k]));
    }
    return { n, max };
  }
  const same = (a, b) => a.team === b.team && diff(a, b).max <= CLOSE;

  /**
   * build(leagues, keepBoth) -> { jerseys: [{ id, team, name, pc, gen, record, wears: [{ league, side, name }] }], suggestions: [{ a, b, n, max }] }
   * keepBoth: Set of 'idA|idB' pairs the person kept apart (not suggested again). Ids are stable: team + the first wearer.
   * A league's era (optional, e.g. 'nhl94' for the 1992-93 / 1993-94 seasons): a jersey worn only in one era is not suggested
   * to merge with one worn only in another (the Mighty Ducks' home and today's Ducks' home share a name, not a jersey); they
   * still merge by themselves when copies, and by hand.
   */
  function build(leagues, keepBoth) {
    const lib = [];
    for (const lg of leagues) {
      for (const j of jerseysOf(lg.files)) {
        const wear = { league: lg.id, leagueName: lg.name || lg.id, side: j.side, name: j.name, era: lg.era || '' };
        const hit = lib.find((x) => same(x, j));
        if (hit) { hit.wears.push(wear); continue; }
        lib.push(Object.assign({}, j, { id: j.team + ':' + lg.id + ':' + j.side, wears: [wear] }));
      }
    }
    const kept = keepBoth || new Set(), suggestions = [];
    for (let i = 0; i < lib.length; i++) for (let k = i + 1; k < lib.length; k++) {
      const a = lib[i], b = lib[k];
      if (a.team !== b.team || a.name !== b.name) continue;
      if (!a.wears.some((w) => b.wears.some((v) => v.era === w.era))) continue;
      if (kept.has(a.id + '|' + b.id) || kept.has(b.id + '|' + a.id)) continue;
      const d = diff(a, b); suggestions.push({ a: a.id, b: b.id, n: d.n, max: d.max });
    }
    suggestions.sort((x, y) => x.n - y.n || x.max - y.max);
    return { jerseys: lib, suggestions };
  }

  function setCell(text, keyCols, key, colName, value) {
    // (each line keeps its own line end: only the changed rows differ in the file)
    const parts = String(text).split(/(\r?\n)/), lines = parts.filter((x, i) => i % 2 === 0), ends = parts.filter((x, i) => i % 2 === 1);
    const h = lines[0].split(',').map((x) => x.trim()), ci = h.indexOf(colName);
    if (ci < 0) return text;
    const ks = keyCols.map((c) => h.indexOf(c));
    return lines.map((l, i) => {
      if (!i || !l.trim()) return l;
      const c = l.split(',');
      if (ks.every((x, n) => (c[x] || '').trim() === key[n])) { while (c.length <= ci) c.push(''); c[ci] = value; return c.join(','); }
      return l;
    }).map((l, i) => l + (ends[i] || '')).join('');
  }
  /**
   * mergeEdits(lib, winnerId, loserId, leagues) -> [{ league, path, text }]: every league that wears the loser gets the
   * winner's PC colours and cartridge colours on that jersey's own rows (its side and name stay its own)
   */
  function mergeEdits(lib, winnerId, loserId, leagues) {
    const w = lib.jerseys.find((j) => j.id === winnerId), l = lib.jerseys.find((j) => j.id === loserId);
    if (!w || !l) throw new Error('no such jersey');
    if (w.team !== l.team) throw new Error('jerseys of two teams do not merge');
    const out = [];
    for (const wear of l.wears) {
      const lg = leagues.find((x) => x.id === wear.league); if (!lg) continue;
      const pj = setCell(lg.files['pcjerseys.csv'], ['team', 'jersey'], [l.team, wear.side], 'colours', w.pc.join(' '));
      out.push({ league: lg.id, path: 'pcjerseys.csv', text: pj });
      if (w.gen && lg.files['colours.csv']) out.push({ league: lg.id, path: 'colours.csv', text: setCell(lg.files['colours.csv'], ['team', 'palette'], [l.team, wear.side], 'colours', w.gen) });
    }
    return out;
  }

  return { CLOSE, jerseysOf, diff, same, build, mergeEdits, sideName };
}));
