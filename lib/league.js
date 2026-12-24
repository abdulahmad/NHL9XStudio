/**
 * A league: a roster set folder in the format the Genesis native port (NHL94Genesis-C-Port, docs/ROSTERS.md) and the
 * NHL 94 source's ROM build (NHL94Genesis, leagues/README.md) both read. The league editor (public/league.js) edits one
 * through this: teams (add, remove, rename, reorder, cup or not, All-Star), their fields, players, goalies and lines,
 * and the jerseys' colour rows. Art files ride along by path (renamed and removed with their team).
 *
 *   const L = NhlLeague.open({ 'teams.csv': text, 'art/logos/BOS.png': Uint8Array, ... });
 *   NhlLeague.addTeam(L, { abbr: 'SEA', from: 'BOS', where: 'cup' });
 *   const files = NhlLeague.files(L);     // the same map again, only the edited files rewritten
 *
 * Files are kept as they came (comments, column order, notes columns) until something in them is edited; an edited CSV
 * is written back with its own header and columns, its comment rows dropped.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NhlLeague = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** files a team's rows live in, and the column naming the team */
  const PER_TEAM = ['teams.csv', 'goalies.csv', 'players.csv', 'lines.csv', 'colours.csv', 'pcjerseys.csv', 'pictures.csv', 'divisions.csv', 'pcsprites.csv', 'skin.csv'];
  const ALL_STAR_ART = ['ASE', 'ASW'];
  const TEAM_COLS = ['team', 'city', 'nickname', 'arena', 'conference', 'art', 'rating', 'offense', 'defense', 'pp', 'pk', 'home', 'away', 'songs', 'banner'];
  const HEADERS = {
    'teams.csv': TEAM_COLS,
    'goalies.csv': ['team', 'number', 'name', 'weight', 'agility', 'speed', 'off_awareness', 'def_awareness', 'puck_control', 'unused1', 'glove_hand',
      'unused2', 'unused3', 'stick_right', 'stick_left', 'glove_right', 'glove_left', 'start'],
    'players.csv': ['team', 'pos', 'number', 'name', 'weight', 'agility', 'speed', 'off_awareness', 'def_awareness', 'shot_power', 'checking',
      'handed_fighting', 'stick_handling', 'shot_accuracy', 'endurance', 'shoot_or_pass', 'pass_accuracy', 'aggressiveness'],
    'lines.csv': ['team', 'line', 'G', 'LD', 'RD', 'LW', 'C', 'RW', 'X'],
    'colours.csv': ['team', 'palette', 'colours', 'name'],
    'pcjerseys.csv': ['team', 'jersey', 'record', 'colours'],
    'pictures.csv': ['team', 'number', 'picture'],
    'divisions.csv': ['team', 'division', 'conference'],
    'schedule.csv': ['date', 'away', 'home'],
    'pcsprites.csv': ['team', 'jersey', 'base_template'],
    'skin.csv': ['team', 'number', 'name', 'tone'],
    'pcsprites-templates.csv': ['template', 'bank', 'jerseys']
  };

  const text = (b) => (b == null ? null : typeof b === 'string' ? b : new TextDecoder('latin1').decode(b));

  // ---- CSV ----
  function splitLine(l) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  }
  /** { header: [names as written], rows: [[cells]] } (empty and # rows left out) */
  function parseCsv(src) {
    const lines = String(src || '').replace(/\r/g, '').split('\n').filter((l) => l.trim() && !l.trimStart().startsWith('#'));
    if (!lines.length) return { header: [], rows: [] };
    return { header: splitLine(lines[0]), rows: lines.slice(1).map(splitLine) };
  }
  const cell = (s) => (/[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s));
  function writeCsv(t) {
    const w = t.header.length;
    return [t.header, ...t.rows].map((r) => {
      const row = r.slice(0, Math.max(w, r.length));
      while (row.length < w) row.push('');
      return row.map((c) => cell(c == null ? '' : c)).join(',');
    }).join('\n') + '\n';
  }
  /** a table's column index, found case-blind (-1: none) */
  const col = (t, name) => t.header.findIndex((h) => h.toLowerCase() === name.toLowerCase());

  // ---- the league ----
  /** a league from its files ({ path: string | Uint8Array }, '/' between folders; a leading folder common to all is dropped) */
  function open(input) {
    let paths = Object.keys(input).filter((p) => !p.endsWith('/'));
    // (a folder picked whole comes as my-league/teams.csv ...: drop that first folder)
    const tops = new Set(paths.map((p) => (p.includes('/') ? p.split('/')[0] : '')));
    const strip = tops.size === 1 && !tops.has('') && !paths.some((p) => /^(teams\.csv|rosters\.ini)$/i.test(p)) ? [...tops][0] + '/' : '';
    const raw = new Map();
    for (const p of paths) {
      const name = p.slice(strip.length);
      const known = /^[^/]+\.(csv|ini)$/i.test(name) ? name.toLowerCase() : name;
      raw.set(known, input[p]);
    }
    if (!raw.has('teams.csv')) throw new Error('No teams.csv: pick a league folder (teams.csv, goalies.csv, players.csv ...)');
    const L = { raw, tables: new Map(), ini: null, dirty: new Set(), root: strip.replace(/\/$/, '') };
    return L;
  }
  /** a CSV of the league as a table (parsed once, then kept); missing: an empty one with the format's header */
  function table(L, name) {
    if (!L.tables.has(name)) {
      const src = L.raw.has(name) ? text(L.raw.get(name)) : null;
      const t = src == null ? { header: (HEADERS[name] || ['team']).slice(), rows: [], missing: true } : parseCsv(src);
      if (!t.header.length) t.header = (HEADERS[name] || ['team']).slice();
      L.tables.set(name, t);
    }
    return L.tables.get(name);
  }
  function touch(L, name) { L.dirty.add(name); const t = L.tables.get(name); if (t) t.missing = false; }
  /** make sure a table has a column (added at the end) and give its index */
  function need(L, name, c) {
    const t = table(L, name); let k = col(t, c);
    if (k < 0) { t.header.push(c); k = t.header.length - 1; touch(L, name); }
    return k;
  }

  // rosters.ini: kept line by line, so comments and unknown keys stay
  function iniLines(L) {
    if (!L.ini) L.ini = String(text(L.raw.get('rosters.ini')) || '').replace(/\r/g, '').split('\n').filter((l, i, a) => i < a.length - 1 || l !== '');
    return L.ini;
  }
  function getIni(L, key) {
    for (const l of iniLines(L)) { const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m && m[1].toLowerCase() === key) return m[2]; }
    return '';
  }
  function setIni(L, key, value) {
    const lines = iniLines(L), v = value == null ? '' : String(value);
    const i = lines.findIndex((l) => { const m = /^\s*([A-Za-z0-9_]+)\s*=/.exec(l); return m && m[1].toLowerCase() === key; });
    if (v === '') { if (i >= 0) lines.splice(i, 1); }
    else if (i >= 0) lines[i] = key + ' = ' + v;
    else lines.push(key + ' = ' + v);
    L.dirty.add('rosters.ini');
  }

  /** the teams in order: [{ abbr, row }] */
  function teams(L) {
    const t = table(L, 'teams.csv'), k = col(t, 'team');
    return t.rows.map((row, i) => ({ abbr: row[k] || '', index: i, row }));
  }
  const teamIndex = (L, abbr) => teams(L).findIndex((t) => t.abbr.toUpperCase() === String(abbr).toUpperCase());
  /** how many teams play for the cup (rosters.ini playoff_teams; missing: all of them, at most 32) */
  function playoffTeams(L) {
    const v = getIni(L, 'playoff_teams'), n = teams(L).length;
    return /^\d+$/.test(v) ? Math.min(+v, n) : Math.min(32, n);
  }
  function setPlayoffTeams(L, n) { setIni(L, 'playoff_teams', String(n)); }
  /** a team's field from teams.csv ('' when empty or no such column) */
  function field(L, abbr, c) { const t = table(L, 'teams.csv'), k = col(t, c), i = teamIndex(L, abbr); return k < 0 || i < 0 ? '' : (t.rows[i][k] || ''); }
  function setField(L, abbr, c, v) {
    const i = teamIndex(L, abbr); if (i < 0) throw new Error('No team ' + abbr);
    if (c === 'team') return renameTeam(L, abbr, v);
    const t = table(L, 'teams.csv'), k = need(L, 'teams.csv', c);
    while (t.rows[i].length <= k) t.rows[i].push('');
    t.rows[i][k] = String(v); touch(L, 'teams.csv');
  }
  /** the sections the editor lists: cup (the first playoff_teams), allStar (after them, art ASE or ASW), other */
  function sections(L) {
    const p = playoffTeams(L), all = teams(L);
    const art = (t) => (field(L, t.abbr, 'art') || t.abbr).toUpperCase();
    return {
      cup: all.slice(0, p),
      allStar: all.slice(p).filter((t) => ALL_STAR_ART.includes(art(t))),
      other: all.slice(p).filter((t) => !ALL_STAR_ART.includes(art(t)))
    };
  }

  /** the rows of a per-team file that belong to a team: [{ i, row }] */
  function rowsOf(L, name, abbr) {
    const t = table(L, name), k = col(t, 'team'); if (k < 0) return [];
    const A = String(abbr).toUpperCase();
    return t.rows.map((row, i) => ({ i, row })).filter((r) => (r.row[k] || '').toUpperCase() === A);
  }
  /** art files of a team: art/<...>/ABBR.png and ABBR_altN.png (and .bin beside a picture) */
  function artOf(L, abbr) {
    const re = new RegExp('^art/(?:[^/]+/)*' + String(abbr).replace(/[^A-Za-z0-9]/g, '') + '(_alt\\d+)?\\.(png|bin|svg)$', 'i');
    return [...L.raw.keys()].filter((p) => re.test(p) && !/^art\/(photos|game)\//i.test(p));
  }

  /**
   * Add a team. opts: { abbr, from (a team to copy: its rows in every file and its art, under the new abbreviation; none: a
   * blank team on the art team's look), art (the cartridge team it shows when it has no art of its own), city, nickname,
   * where: 'cup' (the last playoff team; playoff_teams goes up), 'allStar' (right after the playoff teams), 'other' (the end) }
   */
  function addTeam(L, opts) {
    const abbr = String(opts.abbr || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{1,3}$/.test(abbr)) throw new Error('A team\'s abbreviation is 1 to 3 letters or digits');
    if (teamIndex(L, abbr) >= 0) throw new Error('There is a team ' + abbr + ' already');
    const from = opts.from ? String(opts.from).toUpperCase() : null;
    if (from && teamIndex(L, from) < 0) throw new Error('No team ' + from + ' to copy');
    const p = playoffTeams(L), n = teams(L).length;
    const where = opts.where || 'other';
    if (where === 'cup' && p >= 32) throw new Error('32 teams play for the cup already (the most there can be)');
    if (n >= 63) throw new Error('A league has 63 teams at most');
    const at = where === 'cup' ? p : where === 'allStar' ? p + sections(L).allStar.length : n;
    for (const name of PER_TEAM) {
      if (name === 'divisions.csv') continue;
      const t = table(L, name), k = col(t, 'team');
      const copies = from ? rowsOf(L, name, from).map((r) => { const c = r.row.slice(); c[k] = abbr; return c; }) : [];
      if (name === 'teams.csv') {
        let row = copies[0];
        if (!row) {
          row = t.header.map(() => '');
          row[col(t, 'team')] = abbr;
        }
        const set = (c, v) => { const kk = need(L, 'teams.csv', c); while (row.length <= kk) row.push(''); row[kk] = v; };
        if (opts.art || !from) set('art', String(opts.art || (where === 'allStar' ? 'ASE' : 'BOS')).toUpperCase());
        if (opts.city != null) set('city', opts.city);
        if (opts.nickname != null) set('nickname', opts.nickname);
        if (opts.city != null && from) set('banner', '');
        t.rows.splice(at, 0, row);
        touch(L, name);
      } else if (copies.length) {
        // (after the copied team's own rows, so each file stays in team order wherever the team was copied from)
        const last = rowsOf(L, name, from).pop().i;
        t.rows.splice(last + 1, 0, ...copies);
        touch(L, name);
      }
    }
    if (from) for (const p0 of artOf(L, from)) L.raw.set(p0.replace(new RegExp('/' + from + '((_alt\\d+)?\\.(png|bin|svg))$', 'i'), '/' + abbr + '$1'), L.raw.get(p0));
    setPlayoffTeams(L, where === 'cup' ? p + 1 : p);
    if (where === 'cup') dropDraws(L);
    return abbr;
  }

  /** the cup's teams changed: playoffs.csv's draws no longer fit, so it goes (the game draws from the conferences); true if it was there */
  function dropDraws(L) {
    const had = L.raw.has('playoffs.csv') || (L.tables.has('playoffs.csv') && !L.tables.get('playoffs.csv').missing);
    L.raw.delete('playoffs.csv'); L.tables.delete('playoffs.csv'); L.dirty.delete('playoffs.csv');
    return had;
  }
  /** remove a team: its rows everywhere, its art, its games and draws; playoff_teams down when it played for the cup */
  function removeTeam(L, abbr) {
    const i = teamIndex(L, abbr); if (i < 0) throw new Error('No team ' + abbr);
    const A = teams(L)[i].abbr.toUpperCase(), p = playoffTeams(L);
    const said = [];
    for (const name of PER_TEAM) {
      const t = table(L, name), k = col(t, 'team'); if (k < 0) continue;
      const before = t.rows.length;
      t.rows = t.rows.filter((r) => (r[k] || '').toUpperCase() !== A);
      if (t.rows.length !== before) touch(L, name);
    }
    const sc = table(L, 'schedule.csv');
    if (!sc.missing) {
      const ka = col(sc, 'away'), kh = col(sc, 'home'), before = sc.rows.length;
      sc.rows = sc.rows.filter((r) => (r[ka] || '').toUpperCase() !== A && (r[kh] || '').toUpperCase() !== A);
      if (sc.rows.length !== before) { touch(L, 'schedule.csv'); said.push((before - sc.rows.length) + ' scheduled games'); }
    }
    if (i < p && dropDraws(L)) said.push('the playoff draws (playoffs.csv: the game makes them from the conferences now)');
    for (const a of artOf(L, A)) L.raw.delete(a);
    for (const k of ['team1', 'team2']) if (getIni(L, k).toUpperCase() === A) { setIni(L, k, ''); said.push(k); }
    setPlayoffTeams(L, i < p ? p - 1 : p);
    return said;
  }

  /** give a team a new abbreviation, in every file, the art's names and rosters.ini */
  function renameTeam(L, oldAbbr, newAbbr) {
    const A = String(oldAbbr).toUpperCase(), B = String(newAbbr || '').trim().toUpperCase();
    if (A === B) return;
    if (!/^[A-Z0-9]{1,3}$/.test(B)) throw new Error('A team\'s abbreviation is 1 to 3 letters or digits');
    if (teamIndex(L, B) >= 0) throw new Error('There is a team ' + B + ' already');
    if (teamIndex(L, A) < 0) throw new Error('No team ' + A);
    for (const name of PER_TEAM) {
      const t = table(L, name), k = col(t, 'team'); if (k < 0) continue;
      let any = false;
      for (const r of t.rows) if ((r[k] || '').toUpperCase() === A) { r[k] = B; any = true; }
      if (any) touch(L, name);
    }
    for (const [name, cols] of [['schedule.csv', ['away', 'home']], ['playoffs.csv', null]]) {
      const t = table(L, name); if (t.missing) continue;
      const ks = cols ? cols.map((c) => col(t, c)) : null;
      let any = false;
      for (const r of name === 'playoffs.csv' ? [t.header, ...t.rows] : t.rows)
        r.forEach((c, k) => { if ((!ks || ks.includes(k)) && (c || '').toUpperCase() === A) { r[k] = B; any = true; } });
      if (any) touch(L, name);
    }
    for (const a of artOf(L, A)) { const b = a.replace(new RegExp('/' + A + '((_alt\\d+)?\\.(png|bin|svg))$', 'i'), '/' + B + '$1'); L.raw.set(b, L.raw.get(a)); L.raw.delete(a); }
    for (const k of ['team1', 'team2']) if (getIni(L, k).toUpperCase() === A) setIni(L, k, B);
    // (a PC-style template is named by its jersey: "STL away")
    const ren = (v) => String(v || '').split(';').map((x) => x.replace(new RegExp('^(\\s*)' + A + '(?= )', 'i'), '$1' + B)).join(';');
    for (const [name, cs] of [['pcsprites.csv', ['base_template']], ['pcsprites-templates.csv', ['template', 'jerseys']]]) {
      const t = table(L, name); if (t.missing) continue;
      const ks = cs.map((c) => col(t, c)).filter((k) => k >= 0); let any = false;
      for (const r of t.rows) for (const k of ks) { const v = ren(r[k]); if (v !== (r[k] || '')) { r[k] = v; any = true; } }
      if (any) touch(L, name);
    }
  }

  /** move a team to place `to` (0-based) in teams.csv; with `cup` given, it plays for the cup or not (playoff_teams moves) */
  function moveTeam(L, abbr, to, cup) {
    const t = table(L, 'teams.csv'), i = teamIndex(L, abbr); if (i < 0) throw new Error('No team ' + abbr);
    const p = playoffTeams(L), wasCup = i < p;
    const [row] = t.rows.splice(i, 1);
    let np = p - (wasCup ? 1 : 0);
    const inCup = cup == null ? wasCup : cup;
    if (inCup && np >= 32) throw new Error('32 teams play for the cup already (the most there can be)');
    let at = Math.max(0, Math.min(to, t.rows.length));
    if (inCup) { at = Math.min(at, np); np++; } else at = Math.max(at, np);
    t.rows.splice(at, 0, row);
    touch(L, 'teams.csv');
    setPlayoffTeams(L, np);
    if (wasCup !== inCup) dropDraws(L);
  }

  // ---- players, goalies, lines ----
  /** a team's players of a file ('players.csv' or 'goalies.csv') as objects by column name, with their row index */
  function people(L, name, abbr) {
    const t = table(L, name);
    return rowsOf(L, name, abbr).map(({ i, row }) => { const o = { _i: i }; t.header.forEach((h, k) => { o[h.toLowerCase()] = row[k] || ''; }); return o; });
  }
  // ---- lines.csv (the native port's docs/ROSTERS.md): F1-F3 forward lines (G LW C RW X), F4 the fourth (LW C RW: played with
  // 4 lines), D1-D3 defence pairs (LD RD), OFF (Line Changes Off), PP1 PP2 PK1 PK2. Also read, the same lines in the game: the
  // cartridge's eight sets by name (SC1 = F1 + D1 ...) and an older file (no OFF, F1 or D1 row: SC1 ... PK2 L8, one place off).
  // An edit writes the whole file in today's rows.
  const LINE_ROWS = ['F1', 'F2', 'F3', 'F4', 'D1', 'D2', 'D3', 'OFF', 'PP1', 'PP2', 'PK1', 'PK2'];
  const LINE_SLOTS = { F1: ['G', 'LW', 'C', 'RW', 'X'], F2: ['G', 'LW', 'C', 'RW', 'X'], F3: ['G', 'LW', 'C', 'RW', 'X'], F4: ['LW', 'C', 'RW'],
    D1: ['LD', 'RD'], D2: ['LD', 'RD'], D3: ['LD', 'RD'] };
  const ALL_SLOTS = ['G', 'LD', 'RD', 'LW', 'C', 'RW', 'X'];
  const slotsOf = (name) => LINE_SLOTS[name] || ALL_SLOTS;
  const SETS = ['OFF', 'SC1', 'SC2', 'CHK', 'PP1', 'PP2', 'PK1', 'PK2'];
  const OLD_SETS = ['SC1', 'SC2', 'CHK', 'PP1', 'PP2', 'PK1', 'PK2', 'L8'];
  /** how the file names its lines: 'rows' (today's, or the 8 sets with OFF) or 'old' (no OFF, F1 or D1 row) */
  function linesForm(L) {
    const t = table(L, 'lines.csv'), kl = col(t, 'line');
    return t.rows.some((r) => ['OFF', 'F1', 'D1'].includes(String(r[kl] || '').trim().toUpperCase())) ? 'rows' : 'old';
  }
  /** a team's lines as today's rows: { F1: { G, LW, C, RW, X }, D1: { LD, RD }, ..., OFF: {...} } (missing rows: absent), and
   *  form: 'rows' (the file has them so), 'sets' (the cartridge's 8 sets by name) or 'old' */
  function linesOf(L, abbr) {
    const t = table(L, 'lines.csv'), kl = col(t, 'line'), form = linesForm(L);
    const out = {}; let sets = false;
    for (const { row } of rowsOf(L, 'lines.csv', abbr)) {
      const nm = String(row[kl] || '').trim().toUpperCase();
      const v = {}; for (const c of ALL_SLOTS) { const k = col(t, c); v[c] = k >= 0 ? String(row[k] || '').trim() : ''; }
      const pick = (name) => { if (!out[name]) { out[name] = {}; for (const c of slotsOf(name)) out[name][c] = v[c]; } };
      if (LINE_ROWS.includes(nm) && !(form === 'old' && nm !== 'F4')) { pick(nm); continue; }
      const k = /^[1-8]$/.test(nm) ? +nm - 1 : (form === 'old' ? OLD_SETS : SETS).indexOf(nm);
      if (k < 0) continue;
      const set = SETS[k];
      if (k >= 1 && k <= 3) { sets = true; pick('F' + k); pick('D' + k); } else pick(set);
      if (form === 'old') sets = true;
    }
    return { form: form === 'old' && Object.keys(out).some((n) => n !== 'F4') ? 'old' : sets ? 'sets' : 'rows', rows: out };
  }
  /** the whole file in today's rows (each team's in LINE_ROWS order): true when it changed */
  function convertLines(L) {
    const t = table(L, 'lines.csv'), kt = need(L, 'lines.csv', 'team'), kl = need(L, 'lines.csv', 'line');
    for (const c of ALL_SLOTS) need(L, 'lines.csv', c);
    const teams = [...new Set(t.rows.map((r) => String(r[kt] || '').toUpperCase()).filter(Boolean))];
    const rows = [];
    for (const ab of teams) {
      const mine = linesOf(L, ab).rows;
      for (const name of LINE_ROWS) {
        if (!mine[name]) continue;
        const row = t.header.map(() => ''); row[kt] = ab; row[kl] = name;
        for (const c of slotsOf(name)) row[col(t, c)] = mine[name][c] || '';
        rows.push(row);
      }
    }
    const before = JSON.stringify(t.rows), after = JSON.stringify(rows);
    if (before === after) return false;
    t.rows = rows; touch(L, 'lines.csv'); return true;
  }
  /** set one player of a team's line (name: a LINE_ROWS row; slot one of its positions): the file is written in today's rows */
  function setLine(L, abbr, name, slot, v) {
    if (!slotsOf(name).includes(slot)) throw new Error(name + ' has no ' + slot);
    convertLines(L);
    const t = table(L, 'lines.csv'), kt = col(t, 'team'), kl = col(t, 'line'), A = String(abbr).toUpperCase();
    let i = t.rows.findIndex((r) => String(r[kt] || '').toUpperCase() === A && String(r[kl] || '').toUpperCase() === name);
    if (i < 0) {
      const row = t.header.map(() => ''); row[kt] = A; row[kl] = name;
      const mine = rowsOf(L, 'lines.csv', A), order = (r) => LINE_ROWS.indexOf(String(r.row[kl] || '').toUpperCase());
      const after = mine.filter((r) => order(r) < LINE_ROWS.indexOf(name)).pop();
      i = after ? after.i + 1 : mine.length ? mine[0].i : t.rows.length;
      t.rows.splice(i, 0, row);
    }
    setCell(L, 'lines.csv', i, slot, v);
    if (name === 'F4' && !['LW', 'C', 'RW'].some((c) => (t.rows[i][col(t, c)] || '') !== '')) t.rows.splice(i, 1);   // (an empty F4: none)
    touch(L, 'lines.csv');
  }
  /** a team with no lines: lines from its roster's order (forwards in threes, defencemen in pairs), with a fourth line */
  function makeLines(L, abbr) {
    convertLines(L);
    const ps = people(L, 'players.csv', abbr), gs = people(L, 'goalies.csv', abbr);
    const fw = ps.filter((p) => !/D$/i.test(p.pos)), df = ps.filter((p) => /D$/i.test(p.pos));
    const n = (l, k) => (l.length ? l[k % l.length].number : '') || '';
    const t = table(L, 'lines.csv'), kt = need(L, 'lines.csv', 'team'), kl = need(L, 'lines.csv', 'line');
    for (const c of ALL_SLOTS) need(L, 'lines.csv', c);
    const unit = (d, f) => ({ G: n(gs, 0), LD: n(df, 2 * d), RD: n(df, 2 * d + 1), LW: n(fw, f), C: n(fw, f + 1), RW: n(fw, f + 2), X: n(fw, f + 3) });
    const make = { F1: unit(0, 0), F2: unit(1, 3), F3: unit(2, 6), D1: unit(0, 0), D2: unit(1, 3), D3: unit(2, 6),
      OFF: unit(0, 0), PP1: unit(0, 0), PP2: unit(1, 3), PK1: unit(2, 6), PK2: unit(1, 3) };
    if (fw.length >= 12) make.F4 = unit(0, 9);
    for (const name of LINE_ROWS) {
      if (!make[name]) continue;
      const row = t.header.map(() => ''); row[kt] = String(abbr).toUpperCase(); row[kl] = name;
      for (const c of slotsOf(name)) row[col(t, c)] = make[name][c];
      t.rows.push(row);
    }
    touch(L, 'lines.csv');
  }
  function setCell(L, name, i, c, v) {
    const t = table(L, name), k = need(L, name, c);
    if (/^(players|goalies)\.csv$/.test(name) && /^(name|number)$/i.test(c) && t.rows[i]) {
      const kt = col(t, 'team'), km = col(t, 'name'), kn = col(t, 'number'), r = t.rows[i];
      if (km >= 0) moveTone(L, r[kt], r[km], /^name$/i.test(c) ? v : r[km], /^number$/i.test(c) ? v : (kn >= 0 ? r[kn] : null));
    }
    while (t.rows[i].length <= k) t.rows[i].push('');
    t.rows[i][k] = String(v); touch(L, name);
  }
  /** add a player to a team's file (after its last row), from `like` (a row index to copy) or blank: gives the new row's index */
  function addPerson(L, name, abbr, like) {
    const t = table(L, name), k = need(L, name, 'team'), mine = rowsOf(L, name, abbr);
    const row = like != null ? t.rows[like].slice() : t.header.map((h) => (HEADERS[name] && HEADERS[name].indexOf(h) > 2 ? '0' : ''));
    row[k] = String(abbr).toUpperCase();
    const at = mine.length ? mine[mine.length - 1].i + 1 : t.rows.length;
    t.rows.splice(at, 0, row); touch(L, name);
    return at;
  }
  function removeRow(L, name, i) {
    const t = table(L, name), r = t.rows[i];
    if (/^(players|goalies)\.csv$/.test(name) && r) { const kt = col(t, 'team'), kn = col(t, 'name'); if (kn >= 0) setTone(L, r[kt], '', r[kn], 0); }
    t.rows.splice(i, 1); touch(L, name);
  }

  // ---- skin tones: skin.csv (team, number, name, tone), read by the full game's Skin tones option ----
  // The game finds a player by team and name (by name alone on another team: a national or all-star team); the number is a note.
  // Tone 0 (the cartridge's own skin) has no row. The colours are the game's (classic/draw/skintone.c): its cartridge sprites'
  // light face colour, as the console's colour word 0BGR, and NHL 95 PC's main skin colour.
  const TONES = [
    { tone: 0, name: 'Cartridge', gen: 0x088C, pc: null },
    { tone: 4, name: 'Light tan', gen: 0x068C, pc: 0xD8A478 },
    { tone: 1, name: 'Medium', gen: 0x048A, pc: 0xC89060 },
    { tone: 2, name: 'Brown', gen: 0x0248, pc: 0x925C3C },
    { tone: 3, name: 'Dark brown', gen: 0x0226, pc: 0x64402E }
  ];
  const sameName = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  /** a team's skin rows: [{ number, name, tone, _i }] */
  function skinTones(L, abbr) {
    const t = table(L, 'skin.csv'), kn = col(t, 'number'), km = col(t, 'name'), kt = col(t, 'tone');
    return rowsOf(L, 'skin.csv', abbr).map(({ i, row }) => ({ _i: i, number: (row[kn] || '').trim(), name: (row[km] || '').trim(), tone: Number(row[kt]) || 0 }));
  }
  /** a player's tone (0: the cartridge's) */
  const toneOf = (L, abbr, name) => (skinTones(L, abbr).find((r) => sameName(r.name, name)) || {}).tone || 0;
  /** give a player (by name) a tone; 0 takes his row away */
  function setTone(L, abbr, number, name, tone) {
    tone = Number(tone) || 0;
    if (!TONES.some((x) => x.tone === tone)) throw new Error('A skin tone is 0 to 4');
    const t = table(L, 'skin.csv'), have = skinTones(L, abbr).find((r) => sameName(r.name, name));
    if (!tone) { if (have) { t.rows.splice(have._i, 1); touch(L, 'skin.csv'); } return; }
    if (!String(name || '').trim()) throw new Error('A skin tone needs the player\'s name');
    const kt = need(L, 'skin.csv', 'team'), kn = need(L, 'skin.csv', 'number'), km = need(L, 'skin.csv', 'name'), ko = need(L, 'skin.csv', 'tone');
    let r = have ? t.rows[have._i] : null;
    if (!r) { r = t.header.map(() => ''); r[kt] = String(abbr).toUpperCase(); r[km] = String(name).trim(); const mine = rowsOf(L, 'skin.csv', abbr); t.rows.splice(mine.length ? mine[mine.length - 1].i + 1 : t.rows.length, 0, r); }
    if (number !== '' && number != null) r[kn] = String(number);
    r[ko] = String(tone); touch(L, 'skin.csv');
  }
  /** a player's name or number changed: his skin row follows */
  function moveTone(L, abbr, oldName, newName, number) {
    const have = skinTones(L, abbr).find((r) => sameName(r.name, oldName)); if (!have) return;
    const t = table(L, 'skin.csv'), r = t.rows[have._i];
    r[need(L, 'skin.csv', 'name')] = String(newName).trim(); if (number != null) r[need(L, 'skin.csv', 'number')] = String(number);
    touch(L, 'skin.csv');
  }

  // ---- ratings the game works out (auto) ----
  // A player's overall, as his card shows it: cards94.asm CalcAttrib with the overall mask (skaters $1FBA, goalies $130F) and
  // weights (OvrPlayerWgtList, OvrGoalWgtList), each nibble times its weight / 2 (weight and fighting as they are), then
  // x 100 over 100 (a sum of 100 or more: over itself, less one) and AttribAdjust (under 50: half of it and 25).
  const OVR = {
    skater: { mask: 0x1FBA, w: [2, 2, 2, 2, 4, 6, 2, 4, 2, 4, 6, 6, 4, 2, 2, 2],
      cols: ['weight', 'agility', 'speed', 'off_awareness', 'def_awareness', 'shot_power', 'checking', 'handed_fighting',
        'stick_handling', 'shot_accuracy', 'endurance', 'shoot_or_pass', 'pass_accuracy', 'aggressiveness'] },
    goalie: { mask: 0x130F, w: [2, 2, 2, 2, 2, 2, 2, 2, 9, 9, 2, 2, 9, 2, 2, 2],
      cols: ['weight', 'agility', 'speed', 'off_awareness', 'def_awareness', 'puck_control', 'unused1', 'glove_hand',
        'unused2', 'unused3', 'stick_right', 'stick_left', 'glove_right', 'glove_left'] }
  };
  const s16 = (v) => ((v & 0xFFFF) ^ 0x8000) - 0x8000;
  /** a player's overall rating (0-99) as his card shows it; p = an object by column name (people()), goalie: a goalies.csv row */
  function overall(p, goalie) {
    const o = goalie ? OVR.goalie : OVR.skater, num = Number(p.number) || 0;
    let d0 = 0, d1 = 100;
    for (let d2 = 15; d2 >= 0; d2--) {
      if (!(o.mask & (1 << d2))) continue;
      let v = d2 < 14 ? (Number(p[o.cols[13 - d2]]) || 0) & 15 : d2 === 14 ? num % 10 : Math.floor(num / 10) % 10;
      if (d2 !== 13 && d2 !== 6 && o.w[d2] !== 2) v = s16(v * o.w[d2]) >> 1;
      d0 = (d0 + v) & 0xFFFF;
    }
    if (s16(d0) >= s16(d1)) { d1 = d0; d0 = (d0 - 1) & 0xFFFF; }
    const r = Math.floor(d0 * 100 / d1) & 0xFFFF;
    return s16(r) >= 0x32 ? r : (s16(r) >> 1) + 0x19;
  }
  const isD = (p) => /D$/i.test(p.pos || '');
  const best = (list, n) => list.slice().sort((a, b) => b - a).slice(0, n);
  /** a team's rating as the cartridge's own are made: the average overall of its best goalie, 7 best forwards, 2 best defensemen */
  function teamRating(L, abbr) {
    const ps = people(L, 'players.csv', abbr), gs = people(L, 'goalies.csv', abbr);
    const r = (l, g) => l.map((p) => overall(p, g));
    const sum = best(r(gs, true), 1).concat(best(r(ps.filter((p) => !isD(p)), false), 7), best(r(ps.filter(isD), false), 2)).reduce((a, b) => a + b, 0);
    return Math.min(99, Math.floor((sum + 5) / 10));
  }
  const mean = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
  const num = (p, k) => Number(p[k]) || 0;
  /** what a team's skaters and goalie bring: { off, def } (offense: its 9 best attackers' scoring ratings; defense: its 6 best
   * defenders' defending ratings and its best goalie's overall, half each, on the same 0-1 scale) */
  function teamScores(L, abbr) {
    const ps = people(L, 'players.csv', abbr), gs = people(L, 'goalies.csv', abbr);
    const off = best(ps.map((p) => num(p, 'off_awareness') + num(p, 'shot_power') + num(p, 'shot_accuracy') + num(p, 'stick_handling') + num(p, 'pass_accuracy')), 9);
    const def = best(ps.map((p) => num(p, 'def_awareness') + num(p, 'checking') + (isD(p) ? num(p, 'agility') : 0)), 6);
    const g = best(gs.map((p) => overall(p, true)), 1);
    return { off: mean(off) / 75, def: mean(def) / 45 * 0.5 + mean(g) / 99 * 0.5 };
  }
  /** a team's ratings worked out from its players: { rating, offense, defense, pp, pk }. rating is the cartridge's own reckoning;
   * the others place the team among the league's teams (its share of teams at or below it), as the modern sets are made from
   * the real teams' goals for / against: offense 0-7 (7 = best attack), defense 0-7 (0 = lets in least), pp 1-4, pk 1-4 */
  function autoRatings(L, abbr) {
    const all = teams(L).map((t) => teamScores(L, t.abbr)), me = teamScores(L, abbr);
    const pct = (v, k) => (all.length ? all.filter((x) => x[k] <= v + 1e-9).length / all.length : 0.5);
    const po = pct(me.off, 'off'), pd = pct(me.def, 'def');
    return { rating: teamRating(L, abbr), offense: Math.round(7 * po), defense: Math.round(7 * (1 - pd)), pp: Math.round(1 + 3 * po), pk: Math.round(1 + 3 * (1 - pd)) };
  }
  /** set a team's ratings (all of autoRatings's, or only the columns in `only`): gives what changed { col: [old, new] } */
  function applyAuto(L, abbr, only) {
    const a = autoRatings(L, abbr), out = {};
    for (const [k, v] of Object.entries(a)) {
      if (only && !only.includes(k)) continue;
      const old = field(L, abbr, k);
      if (String(old) !== String(v)) { setField(L, abbr, k, String(v)); out[k] = [old, v]; }
    }
    return out;
  }

  /** put a picture (PNG bytes) at an art path, or take it away (null) */
  function setArt(L, path, bytes) { if (bytes == null) L.raw.delete(path); else L.raw.set(path, bytes); }

  // ---- player photos: pictures.csv (team, number, picture) and art/photos/{full/,colour/,}NAME.png ----
  /** a team's photo rows: [{ number, picture, _i }] */
  function pictures(L, abbr) {
    const t = table(L, 'pictures.csv'), kn = col(t, 'number'), kp = col(t, 'picture');
    return rowsOf(L, 'pictures.csv', abbr).map(({ i, row }) => ({ _i: i, number: (row[kn] || '').trim(), picture: (row[kp] || '').trim() }));
  }
  const pictureOf = (L, abbr, number) => (pictures(L, abbr).find((p) => p.number === String(number)) || {}).picture || '';
  /** give a player (by number, or name where two share one) a photo name ('' takes his row away) */
  function setPicture(L, abbr, number, name) {
    const t = table(L, 'pictures.csv'), have = pictures(L, abbr).find((p) => p.number === String(number));
    name = String(name || '').trim();
    if (!name) { if (have) { t.rows.splice(have._i, 1); touch(L, 'pictures.csv'); } return; }
    if (!/^[A-Za-z0-9_-]{1,31}$/.test(name)) throw new Error('A photo name is letters, digits, _ and - (it is its file name)');
    const kt = need(L, 'pictures.csv', 'team'), kn = need(L, 'pictures.csv', 'number'), kp = need(L, 'pictures.csv', 'picture');
    let r = have ? t.rows[have._i] : null;
    if (!r) { r = t.header.map(() => ''); r[kt] = String(abbr).toUpperCase(); r[kn] = String(number); const mine = rowsOf(L, 'pictures.csv', abbr); t.rows.splice(mine.length ? mine[mine.length - 1].i + 1 : t.rows.length, 0, r); }
    r[kp] = name; touch(L, 'pictures.csv');
  }
  /** a new photo name for a player: his name's letters ("Auston Matthews" -> AustonMatthews), unique among the photos */
  function photoName(L, player) {
    const base = (String(player).normalize('NFD').replace(/[^A-Za-z0-9]/g, '') || 'Player').slice(0, 28);
    const used = new Set([...L.raw.keys()].filter((k) => /^art\/photos\//i.test(k)).map((k) => k.replace(/^.*\//, '').replace(/\.png$/i, '').toLowerCase()));
    const t = table(L, 'pictures.csv'), kp = col(t, 'picture'); if (kp >= 0) for (const r of t.rows) used.add((r[kp] || '').toLowerCase());
    let n = base, k = 2; while (used.has(n.toLowerCase())) n = base + k++;
    return n;
  }

  // ---- the cartridge's PC-style jerseys (the ROM build's pcsprites mod) ----
  // pcsprites-templates.csv: template (named by the jersey it was made from, "STL away"), bank (0: a base template, in every
  // cartridge; 8 and up: an SSF2 bank; blank: the build fills the SSF2 banks), jerseys (the ones it was made from, ';' between).
  // pcsprites.csv: team, jersey (home / away), base_template: the base template the jersey falls back to on a cartridge without
  // the SSF2 banks (blank or no row: automatic, the one it looks least changed on).
  const jerseyName = (abbr, jersey) => String(abbr).toUpperCase() + ' ' + String(jersey).toLowerCase();
  /** the templates: [{ template, bank, jerseys: [], _i }] */
  function templates(L) {
    const t = table(L, 'pcsprites-templates.csv'); if (t.missing) return [];
    const k = (c) => col(t, c);
    return t.rows.map((r, i) => ({ _i: i, template: (r[k('template')] || '').trim(), bank: (r[k('bank')] || '').trim(),
      jerseys: String(r[k('jerseys')] || '').split(';').map((x) => x.trim()).filter(Boolean) })).filter((x) => x.template);
  }
  /** the base templates' names (bank 0) */
  const baseTemplates = (L) => templates(L).filter((x) => x.bank === '0').map((x) => x.template);
  /** make a jersey a base template (bank 0) or not (bank blank: the build may put it in an SSF2 bank) */
  function setBaseTemplate(L, name, on) {
    const t = table(L, 'pcsprites-templates.csv'), kt = need(L, 'pcsprites-templates.csv', 'template'), kb = need(L, 'pcsprites-templates.csv', 'bank');
    need(L, 'pcsprites-templates.csv', 'jerseys');
    let r = t.rows.find((x) => (x[kt] || '').trim().toLowerCase() === name.toLowerCase());
    if (!r) { if (!on) return; r = t.header.map(() => ''); r[kt] = name; r[col(t, 'jerseys')] = name; t.rows.push(r); }
    r[kb] = on ? '0' : '';
    touch(L, 'pcsprites-templates.csv');
    if (!on) for (const p of fallbacks(L)) if (p.base_template.toLowerCase() === name.toLowerCase()) setFallback(L, p.team, p.jersey, '');
  }
  /** every jersey's pick: [{ team, jersey, base_template, _i }] */
  function fallbacks(L) {
    const t = table(L, 'pcsprites.csv'); if (t.missing) return [];
    const k = (c) => col(t, c);
    return t.rows.map((r, i) => ({ _i: i, team: (r[k('team')] || '').toUpperCase(), jersey: (r[k('jersey')] || '').toLowerCase(), base_template: (r[k('base_template')] || '').trim() }));
  }
  const fallback = (L, abbr, jersey) => (fallbacks(L).find((p) => p.team === String(abbr).toUpperCase() && p.jersey === String(jersey).toLowerCase()) || {}).base_template || '';
  /** set a jersey's base template ('' = automatic: its row goes, and the file with its last row) */
  function setFallback(L, abbr, jersey, tmpl) {
    const t = table(L, 'pcsprites.csv'), have = fallbacks(L).find((p) => p.team === String(abbr).toUpperCase() && p.jersey === String(jersey).toLowerCase());
    if (!tmpl) {
      if (!have) return;
      const ks = col(t, 'ssf2_template');
      if (ks >= 0 && (t.rows[have._i][ks] || '').trim()) { t.rows[have._i][col(t, 'base_template')] = ''; touch(L, 'pcsprites.csv'); return; }   // (its SSF2 pick stays)
      t.rows.splice(have._i, 1); touch(L, 'pcsprites.csv');
      if (!t.rows.length) dropFile(L, 'pcsprites.csv');
      return;
    }
    const kt = need(L, 'pcsprites.csv', 'team'), kj = need(L, 'pcsprites.csv', 'jersey'), kb = need(L, 'pcsprites.csv', 'base_template');
    let r = have ? t.rows[have._i] : null;
    if (!r) { r = t.header.map(() => ''); r[kt] = String(abbr).toUpperCase(); r[kj] = String(jersey).toLowerCase(); t.rows.push(r); }
    r[kb] = tmpl; touch(L, 'pcsprites.csv');
  }

  /**
   * The whole PC-style jersey plan at once (the League editor's cartridge jersey picker): templates [{ template, bank, jerseys }]
   * (bank '0' a base template, '8' ... an SSF2 bank) and picks [{ team, jersey, base_template, ssf2_template }]: both files
   * written again from these, rows in league order. No templates and no picks: both files go.
   */
  function setPcsPlan(L, { templates: ts, picks }) {
    for (const [name, rows, cols] of [['pcsprites-templates.csv', ts, ['template', 'bank', 'jerseys']], ['pcsprites.csv', picks, ['team', 'jersey', 'base_template', 'ssf2_template']]]) {
      if (!rows.length) { dropFile(L, name); continue; }
      const t = table(L, name); cols.forEach((c) => need(L, name, c));
      t.rows = rows.map((r) => t.header.map((h) => { const v = r[h]; return v == null ? '' : Array.isArray(v) ? v.join(';') : String(v); }));
      touch(L, name);
    }
  }
  /** what pcsprites.csv picks: [{ team, jersey, base_template, ssf2_template }] */
  function pcsPicks(L) {
    const t = table(L, 'pcsprites.csv'); if (t.missing) return [];
    const k = (c) => col(t, c);
    return t.rows.map((r) => ({ team: (r[k('team')] || '').toUpperCase(), jersey: (r[k('jersey')] || '').toLowerCase(),
      base_template: (r[k('base_template')] || '').trim(), ssf2_template: k('ssf2_template') < 0 ? '' : (r[k('ssf2_template')] || '').trim() }));
  }

  // ---- jerseys ----
  /** a team's jersey palettes from colours.csv: [{ palette, words: [16], name, _i }] */
  function palettes(L, abbr) {
    const t = table(L, 'colours.csv'), kp = col(t, 'palette'), kc = col(t, 'colours'), kn = col(t, 'name');
    return rowsOf(L, 'colours.csv', abbr).map(({ i, row }) => ({ _i: i, palette: row[kp] || '', name: kn < 0 ? '' : row[kn] || '',
      words: String(row[kc] || '').split(/\s+/).filter(Boolean).map((w) => parseInt(w, 16)) }));
  }
  /** set a team's jersey colours: gen (16 Genesis words) into colours.csv, pc (112 [r,g,b]) and record into pcjerseys.csv */
  function setJersey(L, abbr, jersey, { gen, pc, record }) {
    const A = String(abbr).toUpperCase();
    const hex4 = (w) => w.toString(16).toUpperCase().padStart(4, '0');
    const hex6 = (c) => c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
    const put = (name, key, keyCol, value, extra) => {
      const t = table(L, name), kt = need(L, name, 'team'), kk = need(L, name, keyCol), kc = need(L, name, 'colours');
      let r = rowsOf(L, name, A).find((x) => (x.row[kk] || '') === key);
      if (!r) {
        const row = t.header.map(() => ''); row[kt] = A; row[kk] = key;
        const mine = rowsOf(L, name, A), at = mine.length ? mine[mine.length - 1].i + 1 : t.rows.length;
        t.rows.splice(at, 0, row); r = { i: at, row };
      }
      while (r.row.length <= kc) r.row.push('');
      r.row[kc] = value;
      for (const [c, v] of Object.entries(extra || {})) { const k = need(L, name, c); while (r.row.length <= k) r.row.push(''); r.row[k] = v; }
      touch(L, name);
    };
    if (gen) put('colours.csv', jersey, 'palette', gen.map(hex4).join(' '));
    if (pc) put('pcjerseys.csv', jersey, 'jersey', pc.map(hex6).join(' '), { record: record || (jersey === 'away' ? 'away' : 'home') });
  }


  /** a jersey's name in colours.csv (Hometown Remix ...: the ROM's jersey pick and the game's menus show it), '' none */
  function jerseyTitle(L, abbr, palette) {
    const p = palettes(L, abbr).find((x) => x.palette.toLowerCase() === String(palette).toLowerCase());
    return p ? p.name : '';
  }
  const JERSEY_NAME_MAX = 23;
  /** name a jersey (its colours.csv row; at most 23 letters, no commas or quotes): the name kept, or throws */
  function setJerseyTitle(L, abbr, palette, name) {
    const A = String(abbr).toUpperCase(), v = String(name || '').replace(/[",\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, JERSEY_NAME_MAX).trim();
    const kp = need(L, 'colours.csv', 'palette');
    const r = rowsOf(L, 'colours.csv', A).find((x) => (x.row[kp] || '').toLowerCase() === String(palette).toLowerCase());
    if (!r) throw new Error(A + ' ' + palette + ' has no colours of its own in colours.csv (it wears its art team\'s): give it colours first');
    const kn = need(L, 'colours.csv', 'name');
    while (r.row.length <= kn) r.row.push('');
    r.row[kn] = v;
    touch(L, 'colours.csv');
    return v;
  }

  // ---- the season: format (format.ini), divisions, schedule, playoff draws ----
  const RU = () => (typeof module === 'object' && module.exports ? require('./league-rules') : self.LeagueRules);
  /** the season's teams: the cup teams (rosters.ini playoff_teams), at most 32 */
  const seasonTeams = (L) => teams(L).slice(0, Math.min(32, playoffTeams(L)));
  /** the league's format (league-rules readFormat): conferences, their divisions and teams, games, playoffs. A league
   * without format.ini and divisions.csv gets today's NHL (2013-today) names, its teams in no division yet. */
  function format(L) {
    const fs = {};
    for (const n of ['format.ini', 'divisions.csv']) { const v = files(L)[n]; if (v != null) fs[n] = v; }
    const f = RU().readFormat(fs, seasonTeams(L).map((t) => t.abbr));
    if (!f.conferences.length) {
      const p = RU().FORMAT_PRESETS.find((x) => x.id === 'nhl-2013');
      f.conferences = p.conferences.map(([n, ds]) => ({ name: n, divisions: ds.map((d) => ({ name: d, teams: [] })) }));
      if (!f.games) f.games = p.games;
    }
    if (!f.games) f.games = 82;
    return f;
  }
  /** the season's division names, in the standings' order */
  const divisionNames = (L) => {
    const have = format(L).conferences.flatMap((c) => c.divisions.map((d) => d.name));
    if (L.raw.has('format.ini')) return have;
    const p = RU().FORMAT_PRESETS.find((x) => x.id === 'nhl-2013').conferences.flatMap(([, ds]) => ds);   // (no format.ini: today's NHL's too)
    return p.concat(have.filter((d) => !p.includes(d)));
  };
  /** a division's conference ('' none) */
  const conferenceOf = (L, div) => {
    const c = format(L).conferences.find((x) => x.divisions.some((d) => d.name === div));
    if (c) return c.name;
    const p = L.raw.has('format.ini') ? null : RU().FORMAT_PRESETS.find((x) => x.id === 'nhl-2013').conferences.find(([, ds]) => ds.includes(div));   // (no format.ini yet: today's NHL's)
    return p ? p[0] : '';
  };
  /** write a format (as format(L) gives it) to format.ini, and divisions.csv's names after it: a division renamed or removed
   * there (by its place: opts.renamed = { old: new }) is renamed or emptied here */
  function setFormat(L, f, opts = {}) {
    const text = RU().formatIni(f);
    L.raw.set('format.ini', text);
    const names = new Map(f.conferences.flatMap((c) => c.divisions.map((d) => [d.name, c.name])));
    const t = table(L, 'divisions.csv');
    if (!t.missing || L.raw.has('divisions.csv')) {
      const kt = col(t, 'team'), kd = col(t, 'division'), kc = col(t, 'conference');
      if (kd >= 0) {
        t.rows = t.rows.filter((r) => { const d = (opts.renamed || {})[r[kd]] ?? r[kd]; if (!names.has(d)) return false; r[kd] = d; if (kc >= 0) r[kc] = names.get(d); return true; });
        touch(L, 'divisions.csv');
      }
    }
  }
  /** a format from a preset (league-rules FORMAT_PRESETS id), the league's games kept unless the preset's are wanted */
  function presetFormat(id) {
    const p = RU().FORMAT_PRESETS.find((x) => x.id === id);
    if (!p) throw new Error('No preset ' + id);
    return { name: p.name, games: p.games, overtime: p.overtime || 'tie', conferences: p.conferences.map(([n, ds]) => ({ name: n, divisions: ds.map((d) => ({ name: d, teams: [] })) })),
      playoffs: Object.assign({ teams: 16 }, JSON.parse(JSON.stringify(p.playoffs))), rules: Object.assign({}, RU().RULES_DEFAULT, p.rules || {}) };
  }
  /** a team's division ('' none) */
  function division(L, abbr) { const r = rowsOf(L, 'divisions.csv', abbr)[0]; const t = table(L, 'divisions.csv'), k = col(t, 'division'); return r && k >= 0 ? r.row[k] || '' : ''; }
  /** put a team in a division ('' takes it out); its conference follows the format's */
  function setDivision(L, abbr, div) {
    const conf = div ? conferenceOf(L, div) : '';
    const t = table(L, 'divisions.csv'), A = String(abbr).toUpperCase();
    const kt = need(L, 'divisions.csv', 'team'), kd = need(L, 'divisions.csv', 'division'), kc = need(L, 'divisions.csv', 'conference');
    t.rows = t.rows.filter((r) => (r[kt] || '').toUpperCase() !== A);
    if (div) {
      const row = t.header.map(() => ''); row[kt] = A; row[kd] = div; row[kc] = conf;
      // (in teams.csv's order)
      const order = new Map(teams(L).map((x, i) => [x.abbr.toUpperCase(), i]));
      let at = t.rows.findIndex((r) => (order.get((r[kt] || '').toUpperCase()) ?? 999) > order.get(A));
      if (at < 0) at = t.rows.length;
      t.rows.splice(at, 0, row);
    }
    touch(L, 'divisions.csv');
  }
  /** divisions from the teams' conferences (teams.csv conference: a "w..." one goes in the format's second conference, the
   * West): the first conference's teams, then the second's, in teams.csv's order, cut into the format's divisions evenly */
  function divisionsFromConferences(L) {
    const f = format(L), ts = seasonTeams(L);
    for (const t of teams(L)) setDivision(L, t.abbr, '');
    const west = (t) => f.conferences.length > 1 && /^w/i.test(field(L, t.abbr, 'conference'));
    const order = ts.filter((t) => !west(t)).concat(ts.filter(west)), ds = divisionNames(L);
    order.forEach((t, i) => setDivision(L, t.abbr, ds[Math.min(ds.length - 1, Math.floor(i * ds.length / order.length))]));
  }
  /** meetings a pair of teams have for about `games` each (makeSchedule's div, conf, other): the counts nearest it, most
   * against the own division, then the conference, then the rest */
  function meetingsFor(L, games) {
    const f = format(L), sizes = [];
    for (const c of f.conferences) { const ct = c.divisions.reduce((n, d) => n + d.teams.length, 0); for (const d of c.divisions) sizes.push([d.teams.length, ct]); }
    const all = sizes.reduce((n, s) => n + s[0], 0);
    let best = null;
    for (let other = 0; other <= 8; other++) for (let conf = other; conf <= 8; conf++) for (let div = conf; div <= 8; div++) {
      let miss = 0, over = false;
      for (const [a, ct] of sizes) { const g = div * (a - 1) + conf * (ct - a) + other * (all - ct); miss += (games - g) * a; if (g > games) over = true; }
      if (over) continue;                             // (never over: the balance pass adds the games still short)
      const score = miss;
      if (!best || score < best.score) best = { score, div, conf, other };
    }
    return best ? { div: best.div, conf: best.conf, other: best.other } : { div: 4, conf: 3, other: 2 };
  }
  function dropFile(L, name) { L.raw.delete(name); L.tables.delete(name); L.dirty.delete(name); }

  const pad = (n) => String(n).padStart(2, '0');
  const isoDay = (d) => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  /** the schedule's games: [{ _i, date, away, home }] */
  function games(L) {
    const t = table(L, 'schedule.csv'), kd = col(t, 'date'), ka = col(t, 'away'), kh = col(t, 'home');
    return t.rows.map((r, i) => ({ _i: i, date: r[kd] || '', away: r[ka] || '', home: r[kh] || '' }));
  }
  /** add a game, kept in date order */
  function addGame(L, date, away, home) {
    const t = table(L, 'schedule.csv'), kd = need(L, 'schedule.csv', 'date'), ka = need(L, 'schedule.csv', 'away'), kh = need(L, 'schedule.csv', 'home');
    const row = t.header.map(() => ''); row[kd] = date; row[ka] = String(away).toUpperCase(); row[kh] = String(home).toUpperCase();
    let at = t.rows.findIndex((r) => (r[kd] || '') > date); if (at < 0) at = t.rows.length;
    t.rows.splice(at, 0, row); touch(L, 'schedule.csv');
    return at;
  }
  /** the schedule in numbers: games, each team's (home, away), first and last day, days, bytes of the cartridge's 4096 */
  function scheduleStats(L) {
    const gs = games(L), per = new Map();
    for (const g of gs) for (const [k, side] of [[g.home, 'home'], [g.away, 'away']]) { const p = per.get(k) || { home: 0, away: 0 }; p[side]++; per.set(k, p); }
    const ds = gs.map((g) => g.date).filter(Boolean).sort();
    const day = (s) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
    const span = ds.length ? day(ds[ds.length - 1]) - day(ds[0]) + 1 : 0;
    return { games: gs.length, per, first: ds[0] || '', last: ds[ds.length - 1] || '', span, bytes: gs.length ? 1 + span + 2 * gs.length : 0 };
  }
  /** a seeded random number generator (the same schedule from the same seed) */
  function rng(seed) { let x = (seed >>> 0) || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
  /**
   * Make a regular season into schedule.csv from the divisions (today's NHL pattern): division rivals `div` times (4),
   * the conference's other division `conf` times (3), the other conference `other` times (2): 84 games for 32 teams in
   * 4 divisions of 8. Home and away even (a pair met an odd number of times takes turns). Every team plays at most once
   * a day and, where it can, not two days running; games start on `start` (YYYY-MM-DD) and spread over `days` days.
   * Returns { games, days }.
   */
  function makeSchedule(L, opts = {}) {
    const ts = seasonTeams(L).map((t) => t.abbr.toUpperCase());
    const div = new Map(ts.map((a) => [a, division(L, a)]));
    if (ts.some((a) => !div.get(a))) throw new Error('Every season team needs a division first (' + ts.filter((a) => !div.get(a)).join(' ') + ')');
    const confOf = new Map(divisionNames(L).map((d) => [d, conferenceOf(L, d)]));
    const CONF_OF = { get: (d) => confOf.get(d) };
    const auto = opts.games ? meetingsFor(L, opts.games) : null;
    const times = { div: opts.div ?? (auto ? auto.div : 4), conf: opts.conf ?? (auto ? auto.conf : 3), other: opts.other ?? (auto ? auto.other : 2) };
    const R = rng(opts.seed || 94);
    const pairs = [], odd = [], homes = new Map(ts.map((a) => [a, 0]));
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
      const a = ts[i], b = ts[j], da = div.get(a), db = div.get(b);
      const n = da === db ? times.div : CONF_OF.get(da) === CONF_OF.get(db) ? times.conf : times.other;
      for (let k = 0; k < Math.floor(n / 2); k++) pairs.push({ home: a, away: b }, { home: b, away: a });
      homes.set(a, homes.get(a) + Math.floor(n / 2)); homes.set(b, homes.get(b) + Math.floor(n / 2));
      if (n % 2) odd.push([a, b]);
    }
    // (a pair met an odd number of times: one of them has the extra home game; turned until no team has 2 more than another
    // it meets so: home and away even, or off by one)
    const ex = odd.map(([a, b]) => (R() < 0.5 ? [a, b] : [b, a]));
    for (const [h] of ex) homes.set(h, homes.get(h) + 1);
    for (let pass = 0, moved = true; moved && pass < 1000; pass++) {
      moved = false;
      for (const e of ex) if (homes.get(e[0]) - homes.get(e[1]) >= 2) { homes.set(e[0], homes.get(e[0]) - 1); homes.set(e[1], homes.get(e[1]) + 1); e.reverse(); moved = true; }
    }
    for (const [h, a] of ex) pairs.push({ home: h, away: a });
    // (opts.games: teams short of it play extra games, a pair of short teams at a time: the same division first, then the
    // conference, then any, the pair that has met least; the team with fewer home games at home)
    if (opts.games) {
      const n = new Map(ts.map((a) => [a, 0])), met = new Map();
      const key = (a, b) => (a < b ? a + ' ' + b : b + ' ' + a);
      for (const p of pairs) { n.set(p.home, n.get(p.home) + 1); n.set(p.away, n.get(p.away) + 1); met.set(key(p.home, p.away), (met.get(key(p.home, p.away)) || 0) + 1); }
      for (let guard = 0; guard < 5000; guard++) {
        const short = ts.filter((a) => n.get(a) < opts.games).sort((x, y) => n.get(x) - n.get(y));
        if (short.length < 2) break;
        const a = short[0];
        const near = (b) => (div.get(a) === div.get(b) ? 0 : CONF_OF.get(div.get(a)) === CONF_OF.get(div.get(b)) ? 1 : 2);
        const b = short.slice(1).sort((x, y) => near(x) - near(y) || (met.get(key(a, x)) || 0) - (met.get(key(a, y)) || 0))[0];
        const [h, w] = homes.get(a) <= homes.get(b) ? [a, b] : [b, a];
        pairs.push({ home: h, away: w });
        homes.set(h, homes.get(h) + 1);
        n.set(a, n.get(a) + 1); n.set(b, n.get(b) + 1); met.set(key(a, b), (met.get(key(a, b)) || 0) + 1);
      }
    }
    for (let i = pairs.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
    const days = opts.days || 180;
    const start = new Date(Date.UTC(+opts.start.slice(0, 4), +opts.start.slice(5, 7) - 1, +opts.start.slice(8, 10)));
    const perDay = Math.ceil(pairs.length / days) + 1;
    const out = [], last = new Map(), left = new Map(ts.map((a) => [a, 0]));
    for (const p of pairs) { left.set(p.home, left.get(p.home) + 1); left.set(p.away, left.get(p.away) + 1); }
    let rest = pairs, d = 0;
    while (rest.length) {
      if (d > 300) throw new Error('Could not fit the games in the season');
      const date = isoDay(new Date(start.getTime() + d * 864e5)), busy = new Set(), next = [];
      // (teams with the most games left go first; a team that played yesterday waits unless the season is running out)
      const late = d >= days - 10;
      rest.sort((x, y) => (left.get(y.home) + left.get(y.away)) - (left.get(x.home) + left.get(x.away)));
      let n = 0;
      for (const g of rest) {
        const tired = (t) => last.get(t) === d - 1;
        if (n < perDay && !busy.has(g.home) && !busy.has(g.away) && (late || (!tired(g.home) && !tired(g.away)))) {
          out.push({ date, away: g.away, home: g.home }); busy.add(g.home); busy.add(g.away); n++;
          last.set(g.home, d); last.set(g.away, d); left.set(g.home, left.get(g.home) - 1); left.set(g.away, left.get(g.away) - 1);
        } else next.push(g);
      }
      rest = next; d++;
    }
    const t = table(L, 'schedule.csv');
    t.header = ['date', 'away', 'home'];
    t.rows = out.map((g) => [g.date, g.away, g.home]);
    touch(L, 'schedule.csv');
    return { games: out.length, days: d };
  }

  /** playoffs.csv's draws: [[16 abbreviations]] */
  function draws(L) { const t = table(L, 'playoffs.csv'); return t.missing ? [] : t.rows.map((r) => r.slice(0, 16)); }
  function setDraws(L, list) {
    if (!list.length) { dropFile(L, 'playoffs.csv'); return; }
    const t = table(L, 'playoffs.csv');
    t.header = Array.from({ length: 16 }, (_, i) => String(i + 1));
    t.rows = list.map((r) => r.slice(0, 16));
    touch(L, 'playoffs.csv');
  }

  // ---- out ----
  /** the league's files: { path: string | Uint8Array } (edited CSVs and rosters.ini rewritten, the rest as they came) */
  function files(L) {
    const out = {};
    for (const [p, v] of L.raw) out[p] = v;
    for (const name of L.dirty) {
      if (name === 'rosters.ini') { out[name] = iniLines(L).join('\n') + '\n'; continue; }
      const t = L.tables.get(name); if (!t) continue;
      if (!t.rows.length && t.missing) continue;
      out[name] = writeCsv(t);
    }
    return out;
  }
  /** the league's name (rosters.ini name; else its folder's) */
  const name = (L) => getIni(L, 'name') || L.root || 'League';

  return {
    open, files, name, table, teams, sections, playoffTeams, setPlayoffTeams, field, setField, getIni, setIni,
    overall, teamRating, autoRatings, applyAuto, setArt,
    pictures, pictureOf, setPicture, photoName,
    TONES, skinTones, toneOf, setTone,
    jerseyName, templates, baseTemplates, setBaseTemplate, fallbacks, fallback, setFallback, setPcsPlan, pcsPicks,
    addTeam, removeTeam, renameTeam, moveTeam, dropDraws, people, setCell, LINE_ROWS, LINE_SLOTS, linesOf, setLine, convertLines, makeLines, addPerson, removeRow, palettes, setJersey, jerseyTitle, setJerseyTitle, JERSEY_NAME_MAX, rowsOf, artOf,
    parseCsv, writeCsv, HEADERS, TEAM_COLS, ALL_STAR_ART,
    seasonTeams, format, setFormat, presetFormat, divisionNames, conferenceOf, meetingsFor, division, setDivision, divisionsFromConferences, dropFile, games, addGame, scheduleStats, makeSchedule, draws, setDraws
  };
}));
