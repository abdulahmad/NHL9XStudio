/* League tab (Teams & players): edit a league folder, the format the Genesis native port (NHL94Genesis-C-Port
 * docs/ROSTERS.md) and the NHL 94 source's ROM build (NHL94Genesis leagues/README.md) both read.
 *
 * Open a folder or a .zip, or make one from a game (server: lib/league-new.js runs the port's generator on roms/).
 * Teams are listed as the game lists them: the cup teams (rosters.ini playoff_teams), the All-Star teams after them, then
 * the rest (exhibition games only). Add (a copy of a team), remove, rename, reorder, move in and out of the cup; edit a
 * team's fields, skaters, goalies and lines. Jerseys go to the League jerseys tab (rjed.js) with this league loaded; its
 * edits come back into colours.csv and pcjerseys.csv. Every rule (lib/league-rules.js, the ROM build's own copy) is
 * checked as you go, for the native port, a cartridge, or a cartridge with the season mod.
 * Save writes the folder back (File System Access, where the browser has it) or downloads a .zip. Model: lib/league.js. */
(function () {
  'use strict';
  const LA = window.NhlLeagueArt;
  const NL = window.NhlLeague, RU = window.LeagueRules, X = window.JedShared;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const S = { L: null, team: null, sub: 'team', check: 'port', dir: null, original: null, urls: new Map(), report: [], timer: 0, iceStale: new Set() };

  const status = (t, e) => X.status(t, e);
  const guard = (fn) => async (...a) => { try { await fn(...a); } catch (err) { console.error(err); status(err.message, true); } };

  // ---- opening ----
  function load(files, label, dir) {
    const L = NL.open(files);
    if (window.NhlPcsPicker) window.NhlPcsPicker.reset();
    S.L = L; S.dir = dir || null; S.original = new Set(L.raw.keys());
    for (const u of S.urls.values()) URL.revokeObjectURL(u);
    S.urls.clear();
    const all = NL.teams(L);
    S.team = all.length ? all[0].abbr : null;
    for (const id of ['lg-save', 'lg-zipout', 'lg-add', 'lg-add-as', 'lg-remove', 'lg-up', 'lg-down', 'lg-cup']) $(id).disabled = false;
    status((label || NL.name(L)) + ': ' + all.length + ' teams, ' + NL.playoffTeams(L) + ' play for the cup');
    changed(true); S.dirty = false; renderPane(); quality();
    if (window.JedRosterSets && window.JedRosterSets.openLeague) window.JedRosterSets.openLeague(NL.files(L), NL.name(L), S.team, true);
  }
  /** Where the open league's art came from: full-colour art (art/logos/rgba, art/ice/rgba, art/photos/full) only comes
   *  from the original files (the NHL 94 source's art, the native port's roster sets); a league made from a ROM has
   *  only what a cartridge holds (docs/ROSTERS.md of the native port: full-colour art is never in a ROM). */
  function quality() {
    const el = $('lg-quality'); if (!el) return;
    const full = S.L && [...S.L.raw.keys()].some((k) => /(^|\/)art\/(logos\/rgba|ice\/rgba|photos\/full)\//i.test(k));
    el.dataset.q = !S.L ? 'none' : full ? 'full' : 'cart';
    el.querySelector('.lg-q-now').textContent = !S.L ? ''
      : full ? 'This league has full-colour art from the original files: the best for the native port and the ROM.'
        : 'This league has cartridge art only (made from a ROM, or its full-colour art is missing): it edits and builds a ROM, but the native port can only show it as the cartridge does.';
  }
  async function readList(list) {
    const files = {};
    for (const f of [...list]) {
      const rel = f.webkitRelativePath || f.name;
      files[rel] = /\.(csv|ini|txt|md)$/i.test(rel) ? await f.text() : new Uint8Array(await f.arrayBuffer());
    }
    return files;
  }
  async function readDir(handle) {
    const files = {};
    async function walk(h, rel) {
      for await (const [name, e] of h.entries()) {
        const r = rel ? rel + '/' + name : name;
        if (e.kind === 'directory') await walk(e, r);
        else { const f = await e.getFile(); files[r] = /\.(csv|ini|txt|md)$/i.test(name) ? await f.text() : new Uint8Array(await f.arrayBuffer()); }
      }
    }
    await walk(handle, '');
    return files;
  }
  /** a .zip's files (stored or deflated) */
  async function unzip(buf) {
    const b = new Uint8Array(buf), dv = new DataView(buf);
    let e = b.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Not a .zip');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    const files = {};
    for (let i = 0; i < n; i++) {
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true);
      const xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (name.endsWith('/')) continue;
      const lo = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      let data = b.subarray(lo, lo + size);
      if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      else if (method !== 0) throw new Error(name + ': packed in a way this cannot read (method ' + method + ')');
      files[name] = /\.(csv|ini|txt|md)$/i.test(name) ? new TextDecoder('latin1').decode(data) : data;
    }
    return files;
  }
  // "New from": the server's generator when it is ready (node server.js with the native port built), else the same
  // generator built as WebAssembly (lib/romleague.wasm via lib/romleague-run.js), run here on the user's own ROM.
  const IN_PAGE = [['cartridge', 'NHL 94 (the cartridge)'], ['sega-cd', 'NHL 94 Sega CD'], ['1993-94-opening', '1993-94, opening night'],
    ['1993-94-deadline', '1993-94, trade deadline'], ['other', 'Another ROM (a mod-built league, NHLPA 93, NHL 95, an NHL 94 hack)…']];
  function showRom() {
    const b = $('lg-rom');
    b.hidden = S.fromServer;
    b.textContent = S.rom94 ? 'NHL 94 ROM: ' + S.rom94.name : 'NHL 94 ROM…';
  }
  async function sources() {
    const sel = $('lg-from');
    let j = null;
    try { const r = await fetch('api/league/sources'); if (r.ok) j = await r.json(); } catch (e) { /* the static site: no server */ }
    S.fromServer = Boolean(j && j.ready && j.sources.length);
    if (S.fromServer) sel.innerHTML = j.sources.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.label) + '</option>').join('');
    else sel.innerHTML = IN_PAGE.map(([id, label]) => '<option value="page:' + id + '">' + esc(label) + '</option>').join('');
    $('lg-new').disabled = false;
    $('lg-new').title = S.fromServer ? 'Runs the native port\'s generator on the ROMs in roms/'
      : 'Runs the native port\'s league maker in this page on your NHL 94 Genesis ROM (nothing is sent anywhere)';
    showRom();
  }
  /** one file from a picker; null when it is closed with nothing picked */
  function pickFile(accept) {
    return new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = accept;
      inp.addEventListener('change', () => resolve(inp.files[0] || null));
      inp.addEventListener('cancel', () => resolve(null));
      inp.click();
    });
  }
  const ROM_ACCEPT = '.bin,.md,.gen,.smd,.68k';
  /** a Genesis ROM's title from its header (latin1, trimmed) */
  function romTitle(b) { return b.length < 0x200 ? '' : new TextDecoder('latin1').decode(b.subarray(0x120, 0x150)).replace(/[^\x20-\x7e]+/g, '').replace(/\s+/g, ' ').trim(); }
  function isNhl94(b) { const t = romTitle(b).toUpperCase(); return b.length >= 0x80000 && b.length <= 0x400000 && /NHL/.test(t) && /94/.test(t) && !/95|NHLPA/.test(t); }
  async function pickRom94() {
    const f = await pickFile(ROM_ACCEPT); if (!f) return false;
    const b = new Uint8Array(await f.arrayBuffer());
    if (!isNhl94(b)) throw new Error(f.name + ' is not the NHL 94 Genesis ROM' + (romTitle(b) ? ' (its header says "' + romTitle(b) + '")' : '') + ': the league maker reads the cartridge\'s rosters and art from it');
    S.rom94 = { name: f.name, bytes: b }; showRom();
    status(f.name + ': ready. Pick what to make it from and press Make.');
    return true;
  }
  let wasm = null;
  async function makeInPage(what, label) {
    if (!S.rom94 && !(await pickRom94())) return null;
    let other = null, otherName = '';
    if (what === 'other') {
      status('Pick the ROM: one built with a league (the ROM mods\' League), NHLPA 93, NHL 95, or an NHL 94 hack');
      const f = await pickFile(ROM_ACCEPT); if (!f) { status(''); return null; }
      other = new Uint8Array(await f.arrayBuffer()); otherName = f.name; label = f.name;
    }
    status('Making the league from ' + label + '…');
    if (!wasm) { const r = await fetch('lib/romleague.wasm'); if (!r.ok) throw new Error('lib/romleague.wasm: ' + r.status); wasm = new Uint8Array(await r.arrayBuffer()); }
    await new Promise((r) => setTimeout(r, 0));   // let the status show
    const r = NhlRomLeague.run(wasm, { rom: S.rom94.bytes, what, other });
    const msg = r.out.replace(/\/w\/other\.bin/g, otherName).replace(/\/w\/rom\.bin/g, S.rom94.name).replace(/\/w\/out/g, 'the league').trim();
    if (r.code !== 0) throw new Error(msg || 'The league maker stopped (' + r.code + ')');
    const files = {};
    for (const [k, v] of Object.entries(r.files)) files[k] = /\.(csv|ini|txt|md)$/i.test(k) ? new TextDecoder('latin1').decode(v) : v;
    const ini = files['rosters.ini'] || '';
    const note = (/^\s*(the ROM keeps no league files[^\n(]*|its league files are a newer version[^\n]*)/m.exec(msg) || [])[1] || '';
    return { name: (/^\s*name\s*=\s*(.+?)\s*$/m.exec(ini) || [])[1] || label, files, root: what === 'other' ? otherName : what, note };
  }
  async function makeNew() {
    const from = $('lg-from').value; if (!from) return;
    if (S.L && S.dirty && !confirmLeave()) return;
    const label = $('lg-from').selectedOptions[0].textContent;
    let made;
    if (from.startsWith('page:')) {
      made = await makeInPage(from.slice(5), label);
      if (!made) return;
    } else {
      status('Making the league from ' + label + '…');
      const r = await fetch('api/league/new?from=' + encodeURIComponent(from));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'The generator failed');
      const files = {};
      for (const [k, v] of Object.entries(j.files)) {
        const bin = Uint8Array.from(atob(v), (c) => c.charCodeAt(0));
        files[k] = /\.(csv|ini|txt|md)$/i.test(k) ? new TextDecoder('latin1').decode(bin) : bin;
      }
      made = { name: j.name, files, root: from.replace(/^rom:/, '') };
    }
    load(made.files, made.name);
    S.L.root = made.root.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9 _-]+/g, '-');
    status(made.name + ': made. Its files are yours to change; save them to a folder (or a .zip) to keep them.' + (made.note ? ' Note: ' + made.note.trim() + '.' : ''));
  }
  const confirmLeave = () => window.confirm('The league open now has changes that are not saved. Open another anyway?');

  // ---- saving ----
  function outFiles() { pullJerseys(); return NL.files(S.L); }
  async function saveDir() {
    await remakeStaleIce();
    if (!window.showDirectoryPicker) throw new Error('This browser cannot write a folder: use Download league (.zip)');
    if (!S.dir) S.dir = await window.showDirectoryPicker({ mode: 'readwrite' });
    const files = outFiles();
    for (const [p, v] of Object.entries(files)) {
      const parts = p.split('/'); let h = S.dir;
      for (const d of parts.slice(0, -1)) h = await h.getDirectoryHandle(d, { create: true });
      const w = await (await h.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
      await w.write(typeof v === 'string' ? new TextEncoder().encode(v) : v); await w.close();
    }
    // (files the league had when opened and no longer has: a removed team's art, a dropped playoffs.csv)
    let gone = 0;
    for (const p of S.original) {
      if (p in files) continue;
      try {
        const parts = p.split('/'); let h = S.dir;
        for (const d of parts.slice(0, -1)) h = await h.getDirectoryHandle(d);
        await h.removeEntry(parts[parts.length - 1]); gone++;
      } catch (e) { /* already gone */ }
    }
    S.original = new Set(Object.keys(files)); S.dirty = false;
    status('Saved ' + Object.keys(files).length + ' files to ' + S.dir.name + (gone ? ', ' + gone + ' removed' : ''));
  }
  async function saveZip() {
    await remakeStaleIce();
    const files = outFiles(), top = (S.L.root || NL.name(S.L)).replace(/[^A-Za-z0-9 ._-]+/g, '-');
    const enc = new TextEncoder();
    const entries = Object.entries(files).sort(([a], [b]) => a.localeCompare(b)).map(([p, v]) => ({ name: top + '/' + p, data: typeof v === 'string' ? enc.encode(v) : v }));
    X.download(NhlZipStore.zipStore(entries), top + '.zip');
    S.dirty = false;
    status(top + '.zip: ' + entries.length + ' files');
  }

  // ---- edits ----
  function changed(listToo) {
    S.dirty = true;
    if (listToo) renderList();
    renderHead();
    clearTimeout(S.timer); S.timer = setTimeout(runRules, 250);
  }
  function edit(fn, listToo) { return guard(async (...a) => { await fn(...a); changed(listToo); renderPane(); })(); }

  // ---- the team list ----
  function art(path) {
    const v = S.L.raw.get(path); if (!v || typeof v === 'string') return null;
    if (!S.urls.has(path) || S.urls.get(path).bytes !== v) {
      if (S.urls.has(path)) URL.revokeObjectURL(S.urls.get(path).url);
      S.urls.set(path, { bytes: v, url: URL.createObjectURL(new Blob([v], { type: 'image/png' })) });
    }
    return S.urls.get(path).url;
  }
  function renderHead() {
    if (!S.L) return;
    $('lg-name').textContent = NL.name(S.L);
    const sec = NL.sections(S.L);
    $('lg-count').textContent = NL.teams(S.L).length + ' teams · ' + sec.cup.length + ' cup' + (sec.allStar.length ? ' · ' + sec.allStar.length + ' All-Star' : '');
  }
  function renderList() {
    const box = $('lg-list'); if (!S.L) { box.innerHTML = ''; return; }
    const sec = NL.sections(S.L);
    const bad = new Map();
    for (const r of S.report) { const m = /^([A-Z0-9]{1,3})\b/.exec(r.text); if (m && r.level === 'error') bad.set(m[1], (bad.get(m[1]) || 0) + 1); }
    const item = (t) => {
      const logo = art('art/logos/' + t.abbr + '.png') || art('art/logos/rgba/' + t.abbr + '.png');
      const city = NL.field(S.L, t.abbr, 'city'), nick = NL.field(S.L, t.abbr, 'nickname');
      return '<div class="item lg-item" role="option" data-abbr="' + esc(t.abbr) + '" aria-selected="' + (t.abbr === S.team) + '">' +
        (logo ? '<img src="' + logo + '" alt="" width="24" height="24">' : '<i class="lg-nologo"></i>') +
        '<b class="mono">' + esc(t.abbr) + '</b> <span>' + esc(city) + (nick ? ' ' + esc(nick) : '') + '</span>' +
        (bad.has(t.abbr.toUpperCase()) ? '<em class="lg-bad" title="' + bad.get(t.abbr.toUpperCase()) + ' broken rule(s)">!</em>' : '') + '</div>';
    };
    const group = (title, list, tip) => '<div class="lg-sec" title="' + esc(tip) + '">' + esc(title) + ' <span class="muted">' + list.length + '</span></div>' + list.map(item).join('');
    box.innerHTML = group('Play for the cup', sec.cup, 'The first playoff_teams teams (rosters.ini): they play the playoffs and the season') +
      group('All-Star teams', sec.allStar, 'After the cup teams, on the cartridge\'s All-Star art (ASE, ASW): exhibition games. A cartridge needs two right after the cup teams.') +
      (sec.other.length ? group('Other teams', sec.other, 'Exhibition games only (national teams ...)') : '');
  }
  function select(abbr) { S.team = abbr; renderList(); renderPane(); }

  // ---- the team pane ----
  const FIELD_INFO = {
    team: ['Abbreviation', '1-3 letters: every file names the team by it', 3], city: ['City', 'setup screen and banners', 17],
    nickname: ['Nickname', '', 14], arena: ['Arena', 'the announcer names it', 26], conference: ['Conference', 'its side of the playoff draws', 15],
    art: ['Art team', 'the cartridge team whose logo, banners and colours it shows where it has none of its own'],
    rating: ['Rating', '0-99, cards and matchups'], offense: ['Offense', '0-7, simulated games'], defense: ['Defense', '0-7, simulated games'],
    pp: ['Power play', '0-15'], pk: ['Penalty kill', '0-15'], home: ['Home', '0-15'], away: ['Away', '0-15'],
    songs: ['Organ songs', '6 numbers 0-255'], banner: ['Banner name', 'when not its city', 16]
  };
  // what Auto would put in each team rating (shown on the button), and how it is worked out
  let AUTO = {};
  const AUTO_TIP = {
    rating: 'The cartridge\'s own reckoning: the average overall of its best goalie, its 7 best forwards and its 2 best defensemen',
    offense: 'Where its attack places it among this league\'s teams (its 9 best skaters\' offensive awareness, shot power, shot accuracy, stick handling, passing): 7 = the best',
    defense: 'Where its defending places it among this league\'s teams (its 6 best defenders and its best goalie\'s overall): 0 = lets in the least',
    pp: 'From its attack, as offense: 1-4', pk: 'From its defending, as defense: 1 (kills the most) - 4'
  };
  function paneTeam(a) {
    AUTO = NL.autoRatings(S.L, a);
    const opts = (v) => RU.CART_TEAMS.map((c) => '<option' + (c === v.toUpperCase() ? ' selected' : '') + '>' + c + '</option>').join('');
    const rows = NL.TEAM_COLS.map((c) => {
      const [label, tip, max] = FIELD_INFO[c] || [c, ''];
      const v = c === 'team' ? a : NL.field(S.L, a, c);
      let input = c === 'art' ? '<select data-field="art">' + opts(v || a) + '</select>'
        : '<input data-field="' + c + '" value="' + esc(v) + '"' + (max ? ' maxlength="' + max + '"' : '') + ' spellcheck="false">';
      if (AUTO[c] != null) input = '<span class="lg-auto">' + input + '<button type="button" class="ghost-btn" data-auto="' + c + '" title="' + esc(AUTO_TIP[c]) + '">Auto ' + AUTO[c] + '</button></span>';
      return '<label class="lg-row" title="' + esc(tip) + '"><span>' + esc(label) + '</span>' + input + '</label>';
    }).join('') + '<div class="lg-btns"><button type="button" class="ghost-btn" data-autoall title="Rating, offense, defense, power play and penalty kill, all from the players">Work out all its ratings</button></div>';
    const pics = [['art/logos/', 'Logo'], ['art/logos/rgba/', 'Logo (full colour)'], ['art/banners/', 'Banners'], ['art/ice/', 'Centre ice'], ['art/ice/rgba/', 'Centre ice (full colour)']]
      .map(([d, l]) => { const u = art(d + a + '.png'); return u ? '<figure><img src="' + u + '" alt=""><figcaption>' + l + '</figcaption></figure>' : ''; }).join('');
    return '<div class="lg-form">' + rows + '</div><h3>Art <span class="muted">art/: shown where the team has its own, else its art team\'s</span></h3><div class="lg-art">' + (pics || '<p class="muted">None of its own.</p>') + '</div>';
  }
  function toneCss(t) {
    const x = NL.TONES.find((y) => y.tone === Number(t)) || NL.TONES[0];
    const v = (n) => Math.round((n & 15) / 14 * 255);
    return 'rgb(' + v(x.gen) + ',' + v(x.gen >> 4) + ',' + v(x.gen >> 8) + ')';
  }
  function panePeople(a, file) {
    const ps = NL.people(S.L, file, a), goalie = file === 'goalies.csv';
    const ratings = goalie ? RU.GOALIE_COLS : RU.SKATER_COLS;
    const shown = ratings.filter((c) => !/^unused/.test(c));
    const head = (goalie ? [] : ['pos']).concat(['number', 'name', 'skin'], shown, goalie ? ['start'] : [], ['ovr']);
    const short = (c) => ({ off_awareness: 'OfA', def_awareness: 'DfA', shot_power: 'ShP', shot_accuracy: 'ShA', stick_handling: 'StH', pass_accuracy: 'PsA',
      shoot_or_pass: 'S/P', handed_fighting: 'H/F', aggressiveness: 'Agg', endurance: 'End', checking: 'Chk', puck_control: 'PkC', glove_hand: 'GlH',
      stick_right: 'StR', stick_left: 'StL', glove_right: 'GlR', glove_left: 'GlL', weight: 'Wgt', agility: 'Agl', speed: 'Spd', number: '#', name: 'Name', skin: 'Skin', pos: 'Pos', start: 'Start', ovr: 'Ovr' }[c] || c);
    const cell = (p, c) => {
      if (c === 'pos') return '<select data-cell="pos">' + ['F', 'C', 'LW', 'RW', 'D', 'LD', 'RD'].map((x) => '<option' + (x === p.pos ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>';
      if (c === 'name') return '<input data-cell="name" value="' + esc(p.name) + '" maxlength="24" spellcheck="false">';
      if (c === 'skin') {
        const t = NL.toneOf(S.L, a, p.name);
        return '<select data-skin style="background:' + toneCss(t) + ';color:' + (t === 2 || t === 3 ? '#fff' : '#000') + '" title="Skin tone for the full game\'s Skin tones option (skin.csv). Cartridge = the game\'s own skin.">' +
          NL.TONES.map((x) => '<option value="' + x.tone + '" style="background:' + toneCss(x.tone) + ';color:' + (x.tone === 2 || x.tone === 3 ? '#fff' : '#000') + '"' + (x.tone === t ? ' selected' : '') + '>' + x.name + '</option>').join('') + '</select>';
      }
      if (c === 'ovr') return '<output class="lg-ovr" title="His overall, as his card shows it: worked out from his ratings (and his number), as the game does">' + NL.overall(p, goalie) + '</output>';
      const max = c === 'number' ? 99 : 15;
      return '<input data-cell="' + c + '" type="number" min="' + (c === 'start' ? 1 : 0) + '" max="' + max + '" value="' + esc(p[c]) + '">';
    };
    const counts = goalie ? ps.length + ' goalies (1 to 4)' : ps.filter((p) => /^(F|C|LW|RW)$/i.test(p.pos)).length + ' forwards (9-15), ' + ps.filter((p) => /^(D|LD|RD)$/i.test(p.pos)).length + ' defense (6-15)';
    return '<p class="muted">' + counts + '. Ratings 0-15, as the roster screen labels them (hover a heading). ' + (goalie ? '' : 'H/F: bit 0 right handed, bits 1-3 fighting.') + '</p>' +
      '<div class="lg-tablewrap"><table class="lg-table" data-file="' + file + '"><thead><tr>' + head.map((c) => '<th title="' + esc(c === 'ovr' ? 'overall (worked out)' : c) + '">' + esc(short(c)) + '</th>').join('') + '<th></th></tr></thead><tbody>' +
      ps.map((p) => '<tr data-i="' + p._i + '">' + head.map((c) => '<td>' + cell(p, c) + '</td>').join('') +
        '<td class="lg-rowbtns"><button type="button" class="ghost-btn" data-dup title="Copy this player">+</button><button type="button" class="ghost-btn" data-del title="Remove this player">×</button></td></tr>').join('') +
      '</tbody></table></div><div class="lg-btns"><button type="button" class="ghost-btn" data-addperson>Add ' + (goalie ? 'goalie' : 'skater') + '</button></div>';
  }
  function paneLines(a) {
    const t = NL.table(S.L, 'lines.csv'), { old, byName } = NL.linesOf(S.L, a);
    const ki = (c) => t.header.findIndex((h) => h.toLowerCase() === c.toLowerCase());
    const players = NL.people(S.L, 'players.csv', a), goalies = NL.people(S.L, 'goalies.csv', a);
    const optsFor = (slot, v) => {
      const list = slot === 'G' ? goalies : slot === 'LD' || slot === 'RD' ? players.filter((p) => /D$/i.test(p.pos)).concat(players.filter((p) => !/D$/i.test(p.pos)))
        : players.filter((p) => !/D$/i.test(p.pos)).concat(players.filter((p) => /D$/i.test(p.pos)));
      return '<option value=""' + (v ? '' : ' selected') + '>—</option>' + list.map((p) => '<option value="' + esc(p.number) + '"' + (String(p.number) === String(v) ? ' selected' : '') + '>' + esc(p.number) + ' ' + esc(p.name) + (p.pos ? ' (' + esc(p.pos) + ')' : '') + '</option>').join('');
    };
    if (!Object.keys(byName).length) return '<p class="muted">No lines: the game makes them from the roster\'s order.</p><div class="lg-btns"><button type="button" class="ghost-btn" data-makelines>Write lines out to edit</button></div>';
    const get = (name, slot) => { const r = byName[name]; return r ? r.row[ki(slot)] || '' : ''; };
    const sel = (name, slot) => '<td><select data-line="' + name + '" data-lslot="' + slot + '">' + optsFor(slot, get(name, slot)) + '</select></td>';
    const grid = (title, heads, rows) => '<h4 class="lg-sub">' + title + '</h4><div class="lg-tablewrap"><table class="lg-table lg-lines"><thead><tr><th></th>' + heads.map((h) => '<th>' + h + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map(([label, name, slots, note]) => '<tr><th title="' + esc(note || name) + '">' + label + '</th>' + slots.map((s) => sel(name, s)).join('') + '</tr>').join('') + '</tbody></table></div>';
    const LABEL = { OFF: 'Line changes off', SC1: 'SC1 scoring', SC2: 'SC2 scoring', CHK: 'CHK checking', PP1: 'PP1 power play', PP2: 'PP2 power play', PK1: 'PK1 penalty kill', PK2: 'PK2 penalty kill' };
    return (old ? '<p class="lg-warn">This file names its lines the older way (no OFF row): its SC1 is the line with line changes off, its SC2 the first scoring line ... its L8 the second penalty kill, as the game reads them (shown here under today\'s names). ' +
        '<button type="button" class="ghost-btn" data-renamelines>Name them OFF SC1 ... PK2</button></p>' : '') +
      grid('Forward lines', ['LW', 'C', 'RW'], [['Ln1', 'SC1', ['LW', 'C', 'RW'], 'SC1\'s forwards'], ['Ln2', 'SC2', ['LW', 'C', 'RW'], 'SC2\'s forwards'], ['Ln3', 'CHK', ['LW', 'C', 'RW'], 'CHK\'s forwards'],
        ['Ln4', 'F4', ['LW', 'C', 'RW'], 'the F4 row: plays only with 4 lines']]) +
      grid('Defence pairs', ['LD', 'RD'], [['D1', 'SC1', ['LD', 'RD'], 'SC1\'s pair'], ['D2', 'SC2', ['LD', 'RD'], 'SC2\'s pair'], ['D3', 'CHK', ['LD', 'RD'], 'CHK\'s pair']]) +
      '<p class="muted">With 4 lines (the native port\'s Lines row, the ROM\'s fourlines mod) the forward lines roll Ln1 to Ln4 and the three pairs rotate under them, a new pair with each new forward line. ' +
      'With 3 lines (the cartridge) Ln1 to Ln3 and D1 to D3 are SC1, SC2 and CHK, each forward line with its own pair. Leave Ln4 empty and the game makes one from the best forwards left.</p>' +
      grid('Every line set (as lines.csv holds them)', RU.SLOTS, LINE_SETS_UI.map((n) => [LABEL[n] || n, n, RU.SLOTS])) +
      '<p class="muted">The goalie (G) and extra attacker (X) of each set; PP and PK are the special teams, edited on their own in the game too.</p>';
  }
  const LINE_SETS_UI = ['OFF', 'SC1', 'SC2', 'CHK', 'PP1', 'PP2', 'PK1', 'PK2'];
  function paneJerseys(a) {
    const pals = NL.palettes(S.L, a), pc = NL.rowsOf(S.L, 'pcjerseys.csv', a).length;
    const rgb = (w) => 'rgb(' + [w & 15, (w >> 4) & 15, (w >> 8) & 15].map((v) => Math.round(v * 255 / 14)).join(',') + ')';
    const list = pals.map((p) => '<div class="lg-pal"><b>' + esc(p.palette) + '</b><input data-palname="' + esc(p.palette) + '" value="' + esc(p.name) + '" maxlength="' + NL.JERSEY_NAME_MAX + '" placeholder="Name (Hometown Remix …)" spellcheck="false" title="The jersey\'s name: the ROM\'s jersey pick and the game\'s menus show it (at most ' + NL.JERSEY_NAME_MAX + ' letters)"><span class="lg-sws">' +
      p.words.map((w) => '<i style="background:' + rgb(w) + '"></i>').join('') + '</span></div>').join('');
    return '<p class="muted">colours.csv: ' + pals.length + ' palettes · pcjerseys.csv: ' + pc + ' PC jerseys. A palette not given is the art team\'s (' + esc(NL.field(S.L, a, 'art') || a) + ').</p>' +
      (list || '<p class="muted">None of its own.</p>') +
      '<div class="lg-btns"><button type="button" class="ghost-btn" data-editjerseys>Edit jerseys on the sprites…</button></div>' +
      '<p class="muted">Opens League jerseys with this league: PC and Genesis colours, the crest, on NHL 95 PC\'s and NHL 94\'s sprites. What you change there comes back here.</p>' +
      paneFallbacks(a);
  }
  // the cartridge's PC-style jerseys: each jersey's fallback (base) template
  const pcSwatches = (name) => {
    const [t, j] = String(name).split(' '), hd = NL.table(S.L, 'pcjerseys.csv').header, ki = (c) => hd.findIndex((h) => h.toLowerCase() === c);
    const r = NL.rowsOf(S.L, 'pcjerseys.csv', t).find(({ row }) => (row[ki('jersey')] || '').toLowerCase() === (j || '').toLowerCase());
    if (!r) return '<span class="muted">(no PC colours)</span>';
    const k = ki('colours');
    const cs = [...new Set(String(r.row[k] || '').split(/\s+/).filter((c) => /^[0-9A-F]{6}$/i.test(c) && !/^0{6}$/.test(c)))].slice(0, 14);
    return '<span class="lg-sws">' + cs.map((c) => '<i style="background:#' + c + '"></i>').join('') + '</span>';
  };
  const allJerseys = () => NL.teams(S.L).flatMap((t) => ['home', 'away'].map((j) => NL.jerseyName(t.abbr, j)));
  function paneFallbacks(a) {
    const base = NL.baseTemplates(S.L), choices = base.length ? base : allJerseys();
    const row = (j) => {
      const v = NL.fallback(S.L, a, j), list = v && !choices.some((c) => c.toLowerCase() === v.toLowerCase()) ? choices.concat([v]) : choices;
      return '<div class="lg-fb"><b>' + esc(j) + '</b>' + pcSwatches(NL.jerseyName(a, j)) + '<span class="muted">falls back to</span>' +
        '<select data-fallback="' + j + '"><option value="">Automatic (the one it looks least changed on)</option>' +
        list.map((c) => '<option' + (c.toLowerCase() === v.toLowerCase() ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' +
        (v ? pcSwatches(v) : '') + '</div>';
    };
    return '<h3>PC-style jerseys on the cartridge <span class="muted">pcsprites.csv</span></h3>' +
      '<p class="muted">The ROM build\'s PC-style jerseys draw each jersey on a template made from one jersey. A cartridge with the SSF2 banks has templates for most jerseys; ' +
      'without them every jersey falls back to one of the few base templates. Pick which, or leave it Automatic. ' +
      (base.length ? 'Base templates: ' + base.map(esc).join(', ') + ' (League tab).' : 'This league has no pcsprites-templates.csv yet, so every jersey is offered; a pick that is not a base template is reported by the build. Set the base templates on the League tab.') + '</p>' +
      ['home', 'away'].map(row).join('');
  }
  // ---- player photos: one full-colour picture in, the cartridge's grey, the Genesis colour and the full colour out ----
  function panePhotos(a) {
    const ps = NL.people(S.L, 'goalies.csv', a).map((p) => Object.assign(p, { pos: 'G' })).concat(NL.people(S.L, 'players.csv', a));
    const n = NL.pictures(S.L, a).length;
    const img = (path, t) => { const u = art(path); return '<td class="lg-ph">' + (u ? '<img src="' + u + '" alt="" title="' + esc(t + ': ' + path) + '">' : '<span class="muted">—</span>') + '</td>'; };
    const row = (p) => {
      const pic = NL.pictureOf(S.L, a, p.number), own = pic && !/^(Card|NoPic)/.test(pic);
      return '<tr data-num="' + esc(p.number) + '" data-name="' + esc(p.name) + '"><td>' + esc(p.pos) + '</td><td>' + esc(p.number) + '</td><td>' + esc(p.name) + '</td>' +
        (own ? img('art/photos/' + pic + '.png', 'Grey') + img('art/photos/colour/' + pic + '.png', 'Genesis colour') + img('art/photos/cart/' + pic + '.png', 'Cartridge colour') + img('art/photos/full/' + pic + '.png', 'Full colour') : '<td></td><td></td><td></td><td></td>') +
        '<td><input data-picname value="' + esc(pic) + '" maxlength="31" spellcheck="false" placeholder="(no photo)"></td>' +
        '<td class="lg-rowbtns"><button type="button" class="ghost-btn" data-photo' + (window.NhlPhotoDerive ? ' title="A full-colour picture of him: makes all four"' : ' disabled title="Coming: the photo converter the games use is being finished"') + '>Photo…</button>' +
        (pic ? '<button type="button" class="ghost-btn" data-nophoto title="No photo: the cartridge\'s blank card">×</button>' : '') + '</td></tr>';
    };
    return '<p class="muted">pictures.csv: ' + n + ' of this team\'s players have photos (32 at most). <b>Photo…</b> takes one full-colour picture (a head and shoulders, square is best) and makes every version the games show: ' +
      '<b>Grey</b> 48 x 48 in the cartridge\'s 8 greys (art/photos), <b>Genesis colour</b> 48 x 48, the grey photo\'s 8 greys with the picture\'s colour on them (art/photos/colour: the Genesis colours look), <b>Cartridge colour</b> 48 x 48 in one palette line\'s 15 colours, as a real Genesis shows it (art/photos/cart: the colour photo for the cartridge) and <b>Full colour</b> (art/photos/full, a cut-out picture on a 1990s studio backdrop). ' +
      'A name such as CardMarioLemieux or NoPicSkater1 is one of the cartridge\'s own pictures.</p>' +
      '<div class="lg-tablewrap"><table class="lg-table lg-photos"><thead><tr><th>Pos</th><th>#</th><th>Name</th><th>Grey</th><th>Genesis colour</th><th>Cartridge colour</th><th>Full colour</th><th>Photo name</th><th></th></tr></thead><tbody>' +
      ps.map(row).join('') + '</tbody></table></div>';
  }
  async function photoImport(a, num, who) {
    const PD = window.NhlPhotoDerive;
    if (!PD) throw new Error('The photo converter is not loaded');
    const f = await pickFile('image/png,image/jpeg,image/webp,image/svg+xml'); if (!f) return;
    const p = await readPicture(f);
    const name = NL.pictureOf(S.L, a, num) && !/^(Card|NoPic)/.test(NL.pictureOf(S.L, a, num)) ? NL.pictureOf(S.L, a, num) : NL.photoName(S.L, who);
    // the backdrop's seed: the player's id where the name is one (P8479979), as the port's photo maker reads it
    const seed = PD.seedOf(name);
    const out = PD.derive({ width: p.w, height: p.h, rgba: p.rgba }, null, seed);
    NL.setArt(S.L, 'art/photos/full/' + name + '.png', out.full);
    NL.setArt(S.L, 'art/photos/colour/' + name + '.png', out.colour);
    NL.setArt(S.L, 'art/photos/cart/' + name + '.png', out.cart);
    NL.setArt(S.L, 'art/photos/' + name + '.png', out.grey);
    NL.setPicture(S.L, a, num, name);
    status(who + ': photo ' + name + ' made from ' + f.name + ' (grey, Genesis colour, cartridge colour, full colour)');
  }

  // ---- centre ice: one picture in, every look the game has out ----
  // (each look named as the Game page's options name it; the files as docs/ROSTERS.md of the native port lists them)
  const ICE_LOOKS = [
    { key: 'cart', file: 'art/ice/', title: 'Cartridge', option: 'Centre ice logo: Cartridge', size: '48 x 32, the home jersey\'s 16 colours',
      note: 'The cartridge\'s own centre ice size. Made from the team logo below, in the home palette of colours.csv.' },
    { key: 'real', file: 'art/ice/rgba/', title: 'Realistic', option: 'Centre ice logo: Realistic', size: '116 x 94, full colour',
      note: 'The centre ice as the team paints it, in full colour, round the game\'s own faceoff circle (84 x 68).' },
    { key: 'text', file: 'art/ice/text/', title: 'Realistic + arena text', option: 'Centre ice logo: Realistic, Centre ice arena text: On', size: '116 x 94, over Realistic',
      note: 'The arena\'s name and marks round the centre ice, drawn over Realistic. Shown here together.' },
    { key: 'line', file: 'art/ice/line/', title: 'Red line', option: 'Centre red line: Realistic', size: 'up to 256 x 6', note: 'The season\'s centre red line, through the logo.' },
    { key: 'crest', file: 'art/logos/crest/', title: 'Team logo for the centre ice', option: '(makes Cartridge)', size: '48 x 32, full colour',
      note: 'The logo the Cartridge look is made from. Change the home colours and press Remake Cartridge.' }
  ];
  const iceImg = (path, cls) => { const u = art(path); return u ? '<img class="' + (cls || '') + '" src="' + u + '" alt="">' : ''; };
  function paneIce(a) {
    const has = (p) => S.L.raw.has(p);
    const home = NL.palettes(S.L, a).find((p) => p.palette === 'home');
    const known = new Set(ICE_LOOKS.map((l) => l.file + a + '.png'));
    const others = [...S.L.raw.keys()].filter((p) => /^art\/ice\//i.test(p) && p.endsWith('/' + a + '.png') && !known.has(p));
    const card = (l) => {
      const path = l.file + a + '.png', mine = has(path);
      let pic = '';
      if (l.key === 'text') pic = (has('art/ice/rgba/' + a + '.png') || mine) ? '<span class="lg-stack">' + iceImg('art/ice/rgba/' + a + '.png') + iceImg(path) + '</span>' : '';
      else pic = iceImg(path, l.key === 'cart' || l.key === 'crest' ? 'lg-px' : '');
      return '<div class="lg-ice' + (mine ? '' : ' off') + '"><div class="lg-icepic' + (l.key === 'line' ? ' line' : '') + '">' + (pic || '<span class="muted">none</span>') + '</div>' +
        '<div><b>' + esc(l.title) + '</b> <span class="muted">' + esc(l.option) + '</span><br><span class="mono muted">' + esc(path) + '</span> · <span class="muted">' + esc(l.size) + '</span>' +
        '<p class="muted">' + esc(l.note) + (mine ? '' : ' This team has none: ' + (l.key === 'cart' ? 'it shows its art team\'s.' : 'the game shows the cartridge\'s look here.')) + '</p>' +
        '<div class="lg-btns"><button type="button" class="ghost-btn" data-icefile="' + esc(path) + '">Replace with a PNG…</button>' +
        (mine ? '<button type="button" class="ghost-btn" data-icedrop="' + esc(path) + '">Remove</button>' : '') +
        (l.key === 'cart' && has('art/logos/crest/' + a + '.png') ? '<button type="button" class="ghost-btn" data-iceremake>Remake from the team logo</button>' : '') + '</div></div></div>';
    };
    return '<div class="lg-icestart"><h3>Start from one picture</h3>' +
      '<div class="lg-icepick"><button type="button" class="ghost-btn" data-icemake="logo">Team logo…</button><span class="muted">PNG or SVG with a clear background. Makes <b>Cartridge</b>' +
      (home ? '' : ' (needs a home palette in colours.csv: it has none of its own yet, so only the logo is kept)') + '.</span></div>' +
      '<div class="lg-icepick"><button type="button" class="ghost-btn" data-icemake="arena">Arena\'s centre ice…</button><span class="muted">A square picture, top down, the red line running up and down. ' +
      'Makes <b>Realistic + arena text</b> as one picture (the ice made clear): with it, Realistic shows the text whether Centre ice arena text is on or off.</span></div>' +
      '<p class="muted">Only care about one look? Give the one picture for it. Every look the team has no picture for shows the cartridge\'s.</p></div>' +
      ICE_LOOKS.map(card).join('') +
      (others.length ? '<h3>Other centre ice pictures</h3>' + others.map((p) => '<div class="lg-ice"><div class="lg-icepic">' + iceImg(p) + '</div><div><span class="mono">' + esc(p) + '</span><div class="lg-btns">' +
        '<button type="button" class="ghost-btn" data-icefile="' + esc(p) + '">Replace with a PNG…</button><button type="button" class="ghost-btn" data-icedrop="' + esc(p) + '">Remove</button></div></div></div>').join('') : '');
  }
  /** a picture file's pixels: { rgba, w, h } (an SVG drawn at 512 on its long side) */
  async function readPicture(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      let w = img.naturalWidth || 512, h = img.naturalHeight || 512;
      if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) { const k = 512 / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
      return { rgba: g.getImageData(0, 0, w, h).data, w, h };
    } finally { URL.revokeObjectURL(url); }
  }
  function remakeCart(a) {
    const home = NL.palettes(S.L, a).find((p) => p.palette === 'home');
    const crest = S.L.raw.get('art/logos/crest/' + a + '.png');
    if (!home || !S.crestPix || S.crestPix.team !== a) return false;
    NL.setArt(S.L, 'art/ice/' + a + '.png', LA.encodePng8(LA.cartridgeIce(S.crestPix.rgba, home.words)));
    return !!crest;
  }
  async function crestPixels(a) {
    const bytes = S.L.raw.get('art/logos/crest/' + a + '.png'); if (!bytes) return null;
    const p = await readPicture(new File([bytes], a + '.png', { type: 'image/png' }));
    S.crestPix = { team: a, rgba: LA.fitRgba(p.rgba, p.w, p.h, LA.CREST_W, LA.CREST_H) };
    return S.crestPix;
  }
  async function iceMake(kind) {
    const a = S.team, f = await pickFile('image/png,image/svg+xml,image/jpeg,image/webp'); if (!f) return;
    const p = await readPicture(f);
    if (kind === 'logo') {
      const crest = LA.crestFromLogo(p.rgba, p.w, p.h);
      NL.setArt(S.L, 'art/logos/crest/' + a + '.png', LA.encodePngRgba(LA.CREST_W, LA.CREST_H, crest));
      S.crestPix = { team: a, rgba: crest };
      const ok = remakeCart(a);
      status(a + ': team logo kept' + (ok ? ', Cartridge made from it in the home colours' : ' (no home palette in colours.csv: Cartridge not made)'));
    } else {
      if (S.L.raw.has('art/ice/text/' + a + '.png') && !window.confirm('The arena text goes into the one picture: remove ' + a + '\'s separate art/ice/text picture?')) return;
      NL.setArt(S.L, 'art/ice/rgba/' + a + '.png', LA.encodePngRgba(LA.REAL_W, LA.REAL_H, LA.realisticFromArena(p.rgba, p.w, p.h)));
      NL.setArt(S.L, 'art/ice/text/' + a + '.png', null);
      status(a + ': Realistic + arena text made from ' + f.name + ' (116 x 94, the ice clear)');
    }
  }
  async function iceReplace(path) {
    const f = await pickFile('image/png'); if (!f) return;
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (!(bytes[0] === 137 && bytes[1] === 80)) throw new Error(f.name + ' is not a PNG');
    NL.setArt(S.L, path, bytes);
    if (path.startsWith('art/logos/crest/')) S.crestPix = null;
    status(path + ' replaced with ' + f.name);
  }

  function paneLeague() {
    const L = S.L, teams = NL.teams(L);
    const pick = (k) => '<select data-ini="' + k + '"><option value="">(the game\'s own)</option>' + teams.map((t) => '<option' + (NL.getIni(L, k).toUpperCase() === t.abbr.toUpperCase() ? ' selected' : '') + '>' + esc(t.abbr) + '</option>').join('') + '</select>';
    return '<div class="lg-form">' +
      '<label class="lg-row"><span>Name</span><input data-ini="name" maxlength="63" value="' + esc(NL.getIni(L, 'name')) + '"></label>' +
      '<label class="lg-row" title="Moves with Cup in / out and Add team"><span>Cup teams</span><input value="' + NL.playoffTeams(L) + '" disabled></label>' +
      '<label class="lg-row" title="The setup screen\'s Team 1 (home) at power on"><span>Team 1</span>' + pick('team1') + '</label>' +
      '<label class="lg-row" title="Team 2 at power on"><span>Team 2</span>' + pick('team2') + '</label>' +
      '</div><div class="lg-btns"><button type="button" class="ghost-btn" data-autoleague title="Each team\'s rating, offense, defense, power play and penalty kill, worked out from its players">Work out every team\'s ratings</button></div>' + paneBaseTemplates() + '<h3>Files</h3><p class="muted mono lg-files">' + Object.keys(NL.files(L)).filter((p) => !p.startsWith('art/')).sort().map(esc).join('<br>') +
      '<br>art/: ' + Object.keys(NL.files(L)).filter((p) => p.startsWith('art/')).length + ' pictures</p>';
  }

  function paneBaseTemplates() {
    const base = NL.baseTemplates(S.L);
    return '<h3>PC-style jerseys on the cartridge</h3><p class="muted">' + (base.length ? 'Base templates: ' + base.map(esc).join(', ') + '. ' : '') +
      'The templates the ROM carries and every jersey\'s fallback: the <b>Cartridge jerseys</b> tab.</p>';
  }

  // ---- the league's season: divisions, schedule, playoff draws ----
  const logoImg = (a) => { const u = art('art/logos/' + a + '.png') || art('art/logos/rgba/' + a + '.png'); return u ? '<img class="lg-mini" src="' + u + '" alt="">' : '<i class="lg-mini"></i>'; };
  // ---- the league's format (format.ini): how its season and playoffs run ----
  function firstRound(f) {
    const P = f.playoffs, ini = (n) => n.replace(/[^A-Za-z]/g, '').slice(0, 1).toUpperCase() || '?';
    if (P.seeding === 'league') return [['The league', ['1 v 16', '8 v 9', '4 v 13', '5 v 12']], ['', ['2 v 15', '7 v 10', '3 v 14', '6 v 11']]];
    return f.conferences.map((c) => {
      if (P.seeding === 'division' && c.divisions.length === 2) {
        const [a, b] = c.divisions.map((d) => ini(d.name));
        return [c.name, P.division_spots === 4 ? [a + '1 v ' + a + '4', a + '2 v ' + a + '3', b + '1 v ' + b + '4', b + '2 v ' + b + '3']
          : [a + '1 v WC2 (or WC1)', a + '2 v ' + a + '3', b + '1 v WC1 (or WC2)', b + '2 v ' + b + '3']];
      }
      const w = P.division_winners_first && P.division_spots ? c.divisions.length : 0;
      return [c.name, ['1 v 8', '2 v 7', '3 v 6', '4 v 5'].map((s, i) => s + (i < w ? ' (' + (i + 1) + ': a division winner)' : ''))];
    });
  }
  function paneFormat() {
    const L = S.L, f = NL.format(L), P = f.playoffs, R = RU.FORMAT_PRESETS;
    const has = L.raw.has('format.ini') || NL.files(L)['format.ini'] != null;
    const opt = (v, cur, label) => '<option value="' + esc(v) + '"' + (String(v) === String(cur) ? ' selected' : '') + '>' + esc(label || v) + '</option>';
    const row = (label, html, note) => '<div class="lg-frow"><label>' + label + '</label><span>' + html + (note ? ' <span class="muted">' + note + '</span>' : '') + '</span></div>';
    const confs = f.conferences.map((c, ci) => '<div class="lg-fconf"><div class="lg-fconfhead"><input data-confname="' + ci + '" value="' + esc(c.name) + '" maxlength="20">' +
      (f.conferences.length > 1 ? '<button type="button" class="ghost-btn" data-delconf="' + ci + '" title="Remove this conference">×</button>' : '') + '</div>' +
      c.divisions.map((d, di) => '<div class="lg-fdiv"><input data-divname="' + ci + ':' + di + '" value="' + esc(d.name) + '" maxlength="14"><span class="muted">' + d.teams.length + ' team' + (d.teams.length === 1 ? '' : 's') + '</span>' +
        (c.divisions.length > 1 ? '<button type="button" class="ghost-btn" data-deldiv="' + ci + ':' + di + '" title="Remove this division (its teams are then in none)">×</button>' : '') + '</div>').join('') +
      (c.divisions.length < RU.FORMAT_LIMITS.divisionsPerConference ? '<button type="button" class="ghost-btn lg-fadd" data-adddiv="' + ci + '">+ division</button>' : '') + '</div>').join('');
    const fr = firstRound(f);
    return '<p class="muted">format.ini: how the season and the playoffs run, in the season on the real cartridge (ROM), the native port and online seasons. ' +
      'Each team\'s division is set on the Divisions tab. ' + (has ? '' : 'This league has no format.ini yet: what is shown is what a season plays without one (today\'s NHL). Any change writes one.') + '</p>' +
      '<div class="lg-btns"><label>Start from <select data-fmtpreset><option value="">A preset…</option>' + R.map((p) => opt(p.id, '', p.name)).join('') + '</select></label>' +
      (has ? '<button type="button" class="ghost-btn" data-fmtdrop>Remove format.ini</button>' : '') + '</div>' +
      '<h3 class="lg-fh">Regular season</h3>' +
      row('Teams in the season', '<b>' + NL.seasonTeams(L).length + '</b>', 'the cup teams: Cup in / out on the team list') +
      row('Games per team', '<input type="number" min="1" max="120" data-fmt="games" value="' + (f.games || 82) + '">', 'the schedule maker aims for this') +
      row('Tied after regulation', '<select data-fmt="overtime">' + opt('tie', f.overtime, 'A 10:00 overtime, then a tie: a point each (the cartridge\'s)') + opt('shootout', f.overtime, 'A 5:00 overtime, then a shootout: a loss in either is a point') + '</select>',
        'shootouts from 2005-06; the standings then say W L OT') +
      '<h3 class="lg-fh">Conferences and divisions</h3><div class="lg-fconfs">' + confs +
      (f.conferences.length < RU.FORMAT_LIMITS.conferences ? '<button type="button" class="ghost-btn lg-fadd" data-addconf>+ conference</button>' : '') + '</div>' +
      '<h3 class="lg-fh">Playoffs</h3>' +
      row('Teams in', '<b>16</b>', 'the bracket\'s') +
      row('Who gets in', '<select data-fmt="seeding">' + opt('conference', P.seeding, 'The top 8 of each conference') + opt('division', P.seeding, 'Each division\'s top teams, wild cards to 8 a conference (division brackets)') + opt('league', P.seeding, 'The top 16 of the league') + '</select>') +
      (P.seeding === 'league' ? '' : row('Sure places a division', '<input type="number" min="0" max="8" data-fmt="division_spots" value="' + P.division_spots + '">',
        P.seeding === 'division' ? '3: two wild cards a conference (today); 4: none (1981-93)' : 'its top N are in; the rest of the 8 by points')) +
      (P.seeding === 'conference' ? row('Seeding', '<label><input type="checkbox" data-fmt="division_winners_first"' + (P.division_winners_first ? ' checked' : '') + '> Division winners take the top seeds</label>') : '') +
      row('After each round', '<select data-fmt="bracket"' + (P.seeding === 'division' ? ' disabled' : '') + '>' + opt('reseed', P.bracket, 'Re-seed: the best left plays the worst left') + opt('fixed', P.bracket, 'A fixed bracket') + '</select>') +
      row('Series (rounds 1-4)', P.series.map((n, i) => '<select data-fmtseries="' + i + '">' + [1, 3, 5, 7].map((k) => opt(k, n, 'best of ' + k)).join('') + '</select>').join(' '), 'the season\'s "best of 1" option still plays single games') +
      '<h3 class="lg-fh">Game rules</h3>' +
      row('Faceoffs', '<label><input type="checkbox" data-fmt="faceoff_dots"' + (f.rules && f.rules.faceoff_dots ? ' checked' : '') + '> On the nine dots</label>', 'centre after a goal, the offending team\'s end after a penalty; off: the cartridge\'s') +
      row('Icing', '<select data-fmt="icing">' + opt('touch', (f.rules || {}).icing, 'Touch (the cartridge\'s)') + opt('hybrid', (f.rules || {}).icing, 'Hybrid: called at the goal line, by who is nearer the dots') + '</select>', 'today\'s NHL: hybrid') +
      '<h3 class="lg-fh">First round, how it is drawn</h3><div class="lg-fbracket">' +
      fr.map(([c, l]) => '<div><b>' + esc(c) + '</b>' + l.map((x) => '<div class="mono">' + esc(x) + '</div>').join('') + '</div>').join('') + '</div>';
  }
  function paneDivisions() {
    const L = S.L, f = NL.format(L), ts = NL.seasonTeams(L), names = NL.divisionNames(L), byDiv = new Map(names.map((d) => [d, []])), none = [];
    for (const t of ts) { const d = NL.division(L, t.abbr); (byDiv.get(d) || none).push(t); }
    const sel = (a, d) => '<select data-div="' + esc(a) + '"><option value="">—</option>' + names.map((x) => '<option' + (x === d ? ' selected' : '') + '>' + esc(x) + '</option>').join('') + '</select>';
    const max = RU.FORMAT_LIMITS.divisionTeams;
    const box = (d) => { const list = byDiv.get(d) || []; return '<div class="lg-divbox' + (list.length && list.length <= max ? '' : ' off') + '"><h3>' + esc(d) + ' <span class="muted">' + list.length + ' (at most ' + max + ')</span></h3>' +
      list.map((t) => '<div class="lg-divrow">' + logoImg(t.abbr) + '<b class="mono">' + esc(t.abbr) + '</b><span>' + esc(NL.field(L, t.abbr, 'city')) + '</span>' + sel(t.abbr, d) + '</div>').join('') + '</div>'; };
    const has = !NL.table(L, 'divisions.csv').missing || L.raw.has('divisions.csv');
    const confs = f.conferences.map((c) => ({ name: c.name, divs: c.divisions.map((d) => d.name) }));
    if (!confs.length) confs.push({ name: '', divs: names });
    return '<p class="muted">divisions.csv: each team\'s division, for the ' + ts.length + ' teams in the season (the cup teams). The conferences and division names are on the Format tab. ' +
      (has ? '' : 'This league has none yet: without it a season uses the game\'s own.') + '</p>' +
      '<div class="lg-btns"><button type="button" class="ghost-btn" data-divfill>Make from the conferences</button>' + (has ? '<button type="button" class="ghost-btn" data-divdrop>Remove divisions.csv</button>' : '') + '</div>' +
      '<div class="lg-conf" style="grid-template-columns: repeat(' + confs.length + ', 1fr)">' + confs.map((c) => '<div><h3>' + esc(c.name) + '</h3>' + c.divs.map(box).join('') + '</div>').join('') + '</div>' +
      (none.length ? '<h3>In no division <span class="muted">' + none.length + '</span></h3><div class="lg-divbox off">' + none.map((t) => '<div class="lg-divrow">' + logoImg(t.abbr) + '<b class="mono">' + esc(t.abbr) + '</b><span>' + esc(NL.field(L, t.abbr, 'city')) + '</span>' + sel(t.abbr, '') + '</div>').join('') + '</div>' : '');
  }
  function paneSchedule() {
    const L = S.L, st = NL.scheduleStats(L), ts = NL.seasonTeams(L);
    const year = (st.first || '').slice(0, 4) || String(new Date().getFullYear());
    const opts = (v, all) => (all ? '<option value="">All teams</option>' : '') + ts.map((t) => '<option' + (t.abbr === v ? ' selected' : '') + '>' + esc(t.abbr) + '</option>').join('');
    const counts = ts.map((t) => { const p = st.per.get(t.abbr.toUpperCase()) || { home: 0, away: 0 }; return { a: t.abbr, n: p.home + p.away, h: p.home, w: p.away }; });
    const most = Math.max(0, ...counts.map((c) => c.n));
    const f = S.schedFilter || '';
    const gs = NL.games(L).filter((g) => !f || g.home === f || g.away === f);
    const shown = gs.slice(0, S.schedMore ? gs.length : 200);
    let lastDate = '';
    const rows = shown.map((g) => { const d = g.date === lastDate ? '' : g.date; lastDate = g.date;
      return '<tr data-i="' + g._i + '"><td class="mono">' + esc(d) + '</td><td>' + logoImg(g.away) + esc(g.away) + '</td><td class="muted">at</td><td>' + logoImg(g.home) + esc(g.home) + '</td><td><button type="button" class="ghost-btn" data-delgame title="Remove this game">×</button></td></tr>'; }).join('');
    return '<div class="lg-sched-head"><p>' + (st.games ? '<b>' + st.games + ' games</b>, ' + esc(st.first) + ' to ' + esc(st.last) + ' (' + st.span + ' days). A cartridge has room for 255 days and 4096 bytes: this takes ' + st.bytes + '.' : 'No schedule: a season plays the game\'s own.') + '</p>' +
      '<form class="lg-gen" data-genform><b>Make a season</b> <label>from <input type="date" name="start" value="' + year + '-10-07"></label> <label>to <input type="date" name="end" value="' + (+year + 1) + '-04-15"></label>' +
      ' <label title="Games each team plays (the Format tab\'s)">games <input type="number" name="games" min="1" max="120" value="' + (NL.format(L).games || 82) + '"></label>' +
      ' <label title="Another number makes another order of the same games">seed <input type="number" name="seed" value="94"></label> <button type="submit" class="ghost-btn">Make</button>' +
      (st.games ? ' <button type="button" class="ghost-btn" data-scheddrop>Remove schedule</button>' : '') + '</form>' +
      '<p class="muted">Each team plays its own division most, then its conference, then the rest, to the games asked (' + (() => { const m = NL.meetingsFor(L, NL.format(L).games || 82); return 'about ' + m.div + ' times a division rival, ' + m.conf + ' a conference team, ' + m.other + ' the others'; })() + '; extra games fill the gap). Home and away come out even. No team plays two days running where the dates allow.</p></div>' +
      (st.games ? '<div class="lg-counts">' + counts.map((c) => '<span class="' + (c.n === most ? '' : 'lg-bad2') + '" title="' + c.h + ' home, ' + c.w + ' away">' + esc(c.a) + ' ' + c.n + '</span>').join('') + '</div>' : '') +
      '<div class="lg-btns lg-addgame"><label>Show <select data-schedfilter>' + opts(f, true) + '</select></label>' +
      '<span class="rset-sep"></span><input type="date" data-gdate value="' + esc(S.gdate || st.last || year + '-10-07') + '"><select data-gaway>' + opts(S.gaway || (ts[0] || {}).abbr) + '</select> at <select data-ghome>' + opts(S.ghome || (ts[1] || {}).abbr) + '</select><button type="button" class="ghost-btn" data-addgame>Add game</button></div>' +
      '<div class="lg-tablewrap"><table class="lg-table lg-games"><tbody>' + rows + '</tbody></table></div>' +
      (gs.length > shown.length ? '<div class="lg-btns"><button type="button" class="ghost-btn" data-schedmore>Show all ' + gs.length + '</button></div>' : '');
  }
  function panePlayoffs() {
    const L = S.L, ds = NL.draws(L), cup = NL.teams(L).slice(0, NL.playoffTeams(L));
    const sel = (r, k, v) => '<select data-draw="' + r + '" data-k="' + k + '">' + cup.map((t) => '<option' + (t.abbr === v ? ' selected' : '') + '>' + esc(t.abbr) + '</option>').join('') + (cup.some((t) => t.abbr === v) ? '' : '<option selected>' + esc(v) + '</option>') + '</select>';
    const pow2 = ds.length && (ds.length & (ds.length - 1)) === 0;
    return '<p class="muted">playoffs.csv: the draws a playoff starts from, 16 teams each, the first 8 one side of the bracket. 1, 2, 4 … 32 draws (the game picks one). ' +
      'Without it the draws come from the cup teams\' conferences (the native port; the cartridge\'s season with its NHL format makes its own).</p>' +
      (ds.length && !pow2 ? '<p class="lg-err">' + ds.length + ' draws: it needs a power of two</p>' : '') +
      ds.map((d, r) => '<div class="lg-draw"><b>Draw ' + (r + 1) + '</b> <button type="button" class="ghost-btn" data-deldraw="' + r + '" title="Remove this draw">×</button>' +
        [0, 8].map((o) => '<div class="lg-side"><span class="muted">' + (o ? 'Side 2' : 'Side 1') + '</span>' + d.slice(o, o + 8).map((v, k) => sel(r, o + k, v)).join('') + '</div>').join('') + '</div>').join('') +
      '<div class="lg-btns"><button type="button" class="ghost-btn" data-adddraw>Add a draw (West, then East)</button>' + (ds.length ? '<button type="button" class="ghost-btn" data-dropdraws>Remove playoffs.csv</button>' : '') + '</div>';
  }
  // the Cartridge jerseys tab (public/pcs-picker.js): the PC-style jerseys mod's templates and fallbacks
  let romMods = [];
  fetch('lib/rom-mods.json').then((r) => r.json()).then((d) => { romMods = d.mods || []; }).catch(() => {});
  const pcsCtx = { L: () => S.L, NL, files: () => NL.files(S.L), changed: () => changed(false), romMods: () => romMods };
  function renderPane() {
    document.querySelectorAll('[data-lgtab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.lgtab === S.sub)));
    const box = $('lg-pane');
    if (!S.L) return;
    const a = S.team;
    const leagueWide = ['league', 'format', 'divisions', 'schedule', 'playoffs', 'pcs'].includes(S.sub);
    if (S.sub === 'pcs') { window.NhlPcsPicker.render(box, pcsCtx); return; }
    if (!a && !leagueWide) { box.innerHTML = '<p class="lg-empty">No team selected.</p>'; return; }
    const head = leagueWide ? '' : '<h2>' + esc(a) + ' <span class="muted">' + esc(NL.field(S.L, a, 'city')) + ' ' + esc(NL.field(S.L, a, 'nickname')) + '</span></h2>';
    box.innerHTML = head + ({ team: paneTeam, players: (x) => panePeople(x, 'players.csv'), goalies: (x) => panePeople(x, 'goalies.csv'),
      lines: paneLines, jerseys: paneJerseys, photos: panePhotos, ice: paneIce, league: paneLeague, format: paneFormat, divisions: paneDivisions, schedule: paneSchedule, playoffs: panePlayoffs })[S.sub](a);
  }

  // ---- rules ----
  function runRules() {
    if (!S.L) return;
    const opts = { cartridge: S.check !== 'port', season: S.check === 'season' };
    const files = NL.files(S.L);
    S.report = RU.checkLeague(files, opts);
    S.fixes = window.LeagueFix ? window.LeagueFix.findFixes(files) : [];
    const errs = S.report.filter((r) => r.level === 'error').length, warns = S.report.length - errs;
    $('lg-rules-sum').textContent = (errs ? errs + ' broken · ' + warns + ' notes' : 'all kept' + (warns ? ' · ' + warns + ' notes' : '')) + (S.fixes.length ? ' · ' + S.fixes.length + ' to fix' : '');
    $('lg-rules-sum').className = errs ? 'lg-err' : 'muted';
    const what = S.check === 'port' ? 'the Genesis native port' : S.check === 'cart' ? 'a cartridge (the NHL 94 source\'s ROM build, expansion mod)' : 'a cartridge with the season mod';
    // what a button mends (lib/league-fix.js, the ROM build's league:check --fix): the cause, how many places, a few of them
    const fixes = S.fixes.length ? '<div class="lg-fixes"><div class="lg-fixhead"><b>Can be fixed</b> <span class="muted">what spreadsheets and hand edits do to the files; nothing you meant is lost</span>' +
      (S.fixes.length > 1 ? '<button type="button" class="ghost-btn" data-fixall>Fix all ' + S.fixes.length + '</button>' : '') + '</div>' +
      S.fixes.map((f) => '<details class="lg-fix"><summary><b>' + esc(f.title) + '</b> <span class="muted">' + f.count + '</span><button type="button" class="ghost-btn" data-fix="' + f.id + '">Fix</button></summary>' +
        '<p class="muted">' + esc(f.about) + '</p><ul>' + f.examples.map((e) => '<li class="mono">' + esc(e) + '</li>').join('') + (f.count > f.examples.length ? '<li class="muted">and ' + (f.count - f.examples.length) + ' more</li>' : '') + '</ul></details>').join('') + '</div>' : '';
    // the report by cause: one heading a kind of message (its values masked), its places under it
    const groups = new Map();
    for (const r of S.report) {
      const tail = r.text.replace(/^.*: (?=[^:]*$)/, '').replace(/\d+/g, '#').replace(/\b[A-Z][A-Z0-9]{0,2}\b/g, '…');
      const k = r.level + '|' + r.file + '|' + tail;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const msg = (r) => '<div class="lg-msg ' + r.level + '"' + (/^([A-Z0-9]{1,3})\b/.test(r.text) ? ' data-abbr="' + /^([A-Z0-9]{1,3})\b/.exec(r.text)[1] + '"' : '') + '><b>' +
      (r.level === 'error' ? 'Broken' : 'Note') + '</b> <span class="mono">' + esc(r.file) + (r.line ? ':' + r.line : '') + '</span> ' + esc(r.text) + '</div>';
    const report = [...groups.values()].map((g) => g.length < 3 ? g.map(msg).join('')
      : '<details class="lg-group ' + g[0].level + '"><summary>' + msg(g[0]).replace(/^<div[^>]*>/, '').replace(/<\/div>$/, '') + ' <span class="lg-more">and ' + (g.length - 1) + ' more like it</span></summary>' + g.slice(1).map(msg).join('') + '</details>').join('');
    $('lg-report').innerHTML = fixes + '<p class="muted">Checked for ' + what + '. The ROM build and the port check again what only a build shows (each picture\'s colours, the ROM\'s size).</p>' +
      (S.report.length ? report : '<p class="lg-ok">Every rule kept.</p>');
    renderList();
  }
  /** make fixes (ids; none: all found) in the open league: it opens again from the mended files, the editor's place kept */
  function fixFiles(ids) {
    const { files, done } = window.LeagueFix.fixLeague(NL.files(S.L), ids);
    if (!done.length) return;
    const team = S.team, sub = S.sub, root = S.L.root, original = S.original;
    const L = NL.open(files); if (root && !L.root) L.root = root;
    S.L = L; S.original = original;
    if (window.NhlPcsPicker) window.NhlPcsPicker.reset();
    const all = NL.teams(L);
    S.team = all.some((t) => t.abbr === team) ? team : all.length ? all[0].abbr : null; S.sub = sub;
    changed(true); renderPane();
    if (window.JedRosterSets && window.JedRosterSets.openLeague) window.JedRosterSets.openLeague(NL.files(L), NL.name(L), S.team, true);
    status('Fixed: ' + done.map((d) => d.title.toLowerCase() + ' (' + d.count + ')').join(', ') + '. Save the league to keep it.');
  }

  // ---- jerseys (League jerseys tab, rjed.js) ----
  /** the cartridge centre ices whose home colours changed, made again from their team logos */
  async function remakeStaleIce() {
    pullJerseys();
    const list = [...S.iceStale]; S.iceStale.clear();
    for (const a of list) { await crestPixels(a); remakeCart(a); }
    if (list.length) { changed(false); status('Centre ice (Cartridge) made again in the new home colours: ' + list.join(', ')); }
    return list;
  }
  document.addEventListener('photoderive:ready', () => { if (S.L && S.sub === 'photos') renderPane(); });
  // the PC-style jersey fallback, on the jersey editor beside the jersey it is for
  document.addEventListener('rset:jersey', (ev) => {
    const { box, team, jersey } = ev.detail;
    if (!S.L) { box.innerHTML = ''; return; }
    const own = NL.palettes(S.L, team).some((p) => p.palette.toLowerCase() === String(jersey).toLowerCase());
    const named = '<label class="lg-fb"><b>Name</b><input data-rjname value="' + esc(NL.jerseyTitle(S.L, team, jersey)) + '" maxlength="' + NL.JERSEY_NAME_MAX + '" placeholder="' + (own ? 'Hometown Remix …' : 'its colours first') + '"' + (own ? '' : ' disabled') + ' spellcheck="false"></label>' +
      '<p class="muted">' + (own ? 'colours.csv\'s name: the ROM\'s jersey pick and the game\'s menus show it (at most ' + NL.JERSEY_NAME_MAX + ' letters).' : 'It wears its art team\'s colours: edit them to give it a name.') + '</p>';
    const nameWire = () => { const i = box.querySelector('[data-rjname]'); if (i) i.addEventListener('change', guard(async (e) => { const v = NL.setJerseyTitle(S.L, team, jersey, e.target.value); e.target.value = v; changed(false); status(team + ' ' + jersey + ': ' + (v ? 'named ' + v : 'no name')); })); };
    if (!/^(home|away)$/i.test(jersey)) { box.innerHTML = named; nameWire(); return; }
    const base = NL.baseTemplates(S.L), choices = base.length ? base : allJerseys(), v = NL.fallback(S.L, team, jersey);
    const list = v && !choices.some((c) => c.toLowerCase() === v.toLowerCase()) ? choices.concat([v]) : choices;
    box.innerHTML = named + '<b>PC-style jerseys on the cartridge</b><label class="lg-fb"><span class="muted">' + esc(team + ' ' + jersey) + ' falls back to</span>' +
      '<select data-rfallback><option value="">Automatic</option>' + list.map((c) => '<option' + (c.toLowerCase() === v.toLowerCase() ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>' +
      '<p class="muted">The base template it is drawn on without the SSF2 banks (pcsprites.csv). ' + (base.length ? '' : 'No base templates set yet (League tab): every jersey is offered.') + '</p>' +
      (/^home$/i.test(jersey) && S.L.raw.has('art/logos/crest/' + team + '.png') ? '<p class="muted">Its centre ice (Cartridge) is made again in the new home colours from the team logo when you go back or save.</p>' : '');
    nameWire();
    box.querySelector('select[data-rfallback]').addEventListener('change', (e) => { NL.setFallback(S.L, team, jersey, e.target.value); changed(false); status(team + ' ' + jersey + ': falls back to ' + (e.target.value || 'the automatic pick')); });
  });
  function pushJerseys() {
    const RJ = window.JedRosterSets; if (!RJ || !S.L || !RJ.openLeague) return;
    RJ.openLeague(NL.files(S.L), NL.name(S.L), S.team);
  }
  function pullJerseys() {
    const RJ = window.JedRosterSets; if (!RJ || !S.L || !RJ.leagueEdits) return 0;
    const edits = RJ.leagueEdits(); if (!edits.length) return 0;
    for (const e of edits) {
      NL.setJersey(S.L, e.team, e.jersey, e);
      // (the cartridge's centre ice is in the home colours: made again from the team logo kept in art/logos/crest)
      if (e.gen && /^home$/i.test(e.jersey) && S.L.raw.has('art/logos/crest/' + e.team + '.png')) S.iceStale.add(e.team.toUpperCase());
    }
    RJ.openLeague(NL.files(S.L), NL.name(S.L), null, true);
    changed(false);
    return edits.length;
  }

  // ---- wiring ----
  /** a preset's format: its names, games and playoffs; the teams keep their places by division order (the first division's
   * teams in the new first one ...) when the counts match, else they are made again from the conferences */
  function fmtPreset(id) {
    const p = RU.FORMAT_PRESETS.find((x) => x.id === id);
    if (!window.confirm('Start from ' + p.name + '? ' + p.about + ' Its conference and division names replace this league\'s.')) { renderPane(); return; }
    edit(() => {
      const old = NL.format(S.L), f = NL.presetFormat(id);
      const a = old.conferences.flatMap((c) => c.divisions), b = f.conferences.flatMap((c) => c.divisions), renamed = {};
      const same = a.length === b.length && old.conferences.length === f.conferences.length && old.conferences.every((c, i) => c.divisions.length === f.conferences[i].divisions.length);
      if (same) a.forEach((d, i) => { renamed[d.name] = b[i].name; });
      NL.setFormat(S.L, f, { renamed });
      if (!same) NL.divisionsFromConferences(S.L);
      status(p.name + ': ' + p.about + (same ? '' : ' Divisions made again from the conferences: check them on the Divisions tab.'));
    });
  }
  function wire() {
    $('lg-open').addEventListener('click', guard(async () => {
      if (S.L && S.dirty && !confirmLeave()) return;
      if (window.showDirectoryPicker) {
        let h; try { h = await window.showDirectoryPicker({ mode: 'readwrite' }); } catch (e) { return; }
        load(await readDir(h), h.name, h); S.L.root = h.name;
      } else { $('lg-folder').value = ''; $('lg-folder').click(); }
    }));
    $('lg-folder').addEventListener('change', guard(async (e) => { if (e.target.files.length) load(await readList(e.target.files)); }));
    $('lg-open-zip').addEventListener('click', () => { $('lg-zip').value = ''; $('lg-zip').click(); });
    $('lg-zip').addEventListener('change', guard(async (e) => {
      const f = e.target.files[0]; if (!f) return; if (S.L && S.dirty && !confirmLeave()) return;
      load(await unzip(await f.arrayBuffer()), f.name); if (!S.L.root) S.L.root = f.name.replace(/\.zip$/i, '');
    }));
    $('lg-new').addEventListener('click', guard(makeNew));
    $('lg-rom').addEventListener('click', guard(pickRom94));
    $('lg-save').addEventListener('click', guard(saveDir));
    $('lg-zipout').addEventListener('click', guard(saveZip));
    document.querySelectorAll('[data-lgcheck]').forEach((b) => b.addEventListener('click', () => {
      S.check = b.dataset.lgcheck;
      document.querySelectorAll('[data-lgcheck]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      runRules();
    }));
    document.querySelectorAll('[data-lgtab]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.lgtab === 'jerseys') { if (S.L && S.team) { pushJerseys(); $('tab-rset').click(); } return; }   // (the full jersey editor, this team's jersey first)
      S.sub = b.dataset.lgtab; renderPane();
    }));
    $('lg-list').addEventListener('click', (e) => { const it = e.target.closest('.lg-item'); if (it) select(it.dataset.abbr); });
    $('lg-list').addEventListener('keydown', (e) => {
      if (!S.L || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      const vis = [...$('lg-list').querySelectorAll('.lg-item')].map((d) => d.dataset.abbr);
      const i = vis.indexOf(S.team); select(vis[Math.max(0, Math.min(vis.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]); e.preventDefault();
    });
    $('lg-report').addEventListener('click', (e) => {   // (a Fix button: lib/league-fix.js)
      const b = e.target.closest('[data-fix], [data-fixall]');
      if (b) { e.preventDefault(); guard(() => fixFiles(b.dataset.fix ? [b.dataset.fix] : null))(); }
    });
    $('lg-report').addEventListener('click', (e) => { const m = e.target.closest('.lg-msg[data-abbr]'); if (m && NL.teams(S.L).some((t) => t.abbr === m.dataset.abbr)) select(m.dataset.abbr); });
    // add, remove, move
    const openAdd = (allStar) => {
      const f = $('lg-addform'); f.hidden = false;
      $('lg-addtitle').textContent = allStar ? 'New All-Star team' : 'New team';
      const teams = NL.teams(S.L);
      const like = allStar ? (NL.sections(S.L).allStar[0] || {}).abbr || S.team : S.team;
      $('lg-add-from').innerHTML = teams.map((t) => '<option' + (t.abbr === like ? ' selected' : '') + '>' + esc(t.abbr) + '</option>').join('') + '<option value="">(blank: no players)</option>';
      $('lg-add-where').value = allStar ? 'allStar' : NL.playoffTeams(S.L) < 32 ? 'cup' : 'other';
      $('lg-add-abbr').value = ''; $('lg-add-city').value = ''; $('lg-add-nick').value = '';
      $('lg-add-abbr').focus();
    };
    $('lg-add').addEventListener('click', () => openAdd(false));
    $('lg-add-as').addEventListener('click', () => openAdd(true));
    $('lg-add-cancel').addEventListener('click', () => { $('lg-addform').hidden = true; });
    $('lg-addform').addEventListener('submit', (e) => {
      e.preventDefault();
      edit(() => {
        const where = $('lg-add-where').value;
        const abbr = NL.addTeam(S.L, { abbr: $('lg-add-abbr').value, from: $('lg-add-from').value || null, where,
          city: $('lg-add-city').value || null, nickname: $('lg-add-nick').value || null, art: where === 'allStar' && !$('lg-add-from').value ? 'ASE' : null });
        $('lg-addform').hidden = true; S.team = abbr;
        status(abbr + ' added' + ($('lg-add-from').value ? ' as a copy of ' + $('lg-add-from').value + ' (players, lines, jerseys, art)' : '') +
          (where === 'cup' ? '; playoff_teams is ' + NL.playoffTeams(S.L) + ' (playoffs.csv dropped if there was one: the draws come from the conferences)' : ''));
      }, true);
    });
    $('lg-remove').addEventListener('click', () => {
      const a = S.team; if (!a || !window.confirm('Remove ' + a + ', its players, lines, jerseys and art?')) return;
      edit(() => {
        const vis = NL.teams(S.L).map((t) => t.abbr), i = vis.indexOf(a);
        const said = NL.removeTeam(S.L, a);
        const rest = NL.teams(S.L); S.team = rest.length ? rest[Math.min(i, rest.length - 1)].abbr : null;
        status(a + ' removed' + (said.length ? ', with ' + said.join(', ') : ''));
      }, true);
    });
    const move = (d) => edit(() => { const i = NL.teams(S.L).findIndex((t) => t.abbr === S.team); NL.moveTeam(S.L, S.team, i + d); }, true);
    $('lg-up').addEventListener('click', () => move(-1));
    $('lg-down').addEventListener('click', () => move(1));
    $('lg-cup').addEventListener('click', () => edit(() => {
      const i = NL.teams(S.L).findIndex((t) => t.abbr === S.team), p = NL.playoffTeams(S.L), inCup = i < p;
      NL.moveTeam(S.L, S.team, inCup ? p - 1 : p, !inCup);
      status(S.team + (inCup ? ' no longer plays for the cup' : ' plays for the cup') + '; playoff_teams is ' + NL.playoffTeams(S.L));
    }, true));
    // the pane's fields
    const pane = $('lg-pane');
    pane.addEventListener('change', (e) => {
      const el = e.target, a = S.team;
      if (el.dataset.field) edit(() => { NL.setField(S.L, a, el.dataset.field, el.value.trim()); if (el.dataset.field === 'team') S.team = el.value.trim().toUpperCase(); }, true);
      else if (el.dataset.ini) edit(() => NL.setIni(S.L, el.dataset.ini, el.value.trim()), el.dataset.ini === 'name');
      else if (el.dataset.cell) {
        const tr = el.closest('tr'), file = el.closest('table').dataset.file;
        edit(() => NL.setCell(S.L, file, Number(tr.dataset.i), el.dataset.cell, el.value.trim()), el.dataset.cell === 'number');
      } else if (el.dataset.lslot) edit(() => NL.setLine(S.L, a, el.dataset.line, el.dataset.lslot, el.value), true);
      else if (el.hasAttribute('data-skin')) { const tr = el.closest('tr'); edit(() => NL.setTone(S.L, a, tr.querySelector('[data-cell=number]').value, tr.querySelector('[data-cell=name]').value, Number(el.value)), true); }
      else if (el.dataset.palname) edit(() => { const v = NL.setJerseyTitle(S.L, a, el.dataset.palname, el.value); status(a + ' ' + el.dataset.palname + ': ' + (v ? 'named ' + v : 'no name')); pushJerseys(); });
      else if (el.hasAttribute('data-picname')) edit(() => NL.setPicture(S.L, a, el.closest('tr').dataset.num, el.value));
      else if (el.dataset.fallback) edit(() => { NL.setFallback(S.L, a, el.dataset.fallback, el.value); status(a + ' ' + el.dataset.fallback + ': falls back to ' + (el.value || 'the automatic pick')); });
      else if (el.dataset.div) edit(() => NL.setDivision(S.L, el.dataset.div, el.value));
      else if (el.hasAttribute('data-fmtpreset')) { if (el.value) fmtPreset(el.value); }
      else if (el.dataset.fmt || el.dataset.fmtseries != null || el.dataset.confname != null || el.dataset.divname != null) edit(() => {
        const f = NL.format(S.L), renamed = {};
        if (el.dataset.fmt === 'games') f.games = Math.max(1, Math.min(120, +el.value || 82));
        else if (el.dataset.fmt === 'division_spots') f.playoffs.division_spots = Math.max(0, Math.min(8, +el.value || 0));
        else if (el.dataset.fmt === 'division_winners_first') f.playoffs.division_winners_first = el.checked;
        else if (el.dataset.fmt === 'faceoff_dots') f.rules.faceoff_dots = el.checked ? 1 : 0;
        else if (el.dataset.fmt === 'icing') f.rules.icing = el.value;
        else if (el.dataset.fmt === 'overtime') f.overtime = el.value;
        else if (el.dataset.fmt === 'seeding') { f.playoffs.seeding = el.value; if (el.value === 'division') { f.playoffs.bracket = 'fixed'; if (f.playoffs.division_spots < 3) f.playoffs.division_spots = 3; } }
        else if (el.dataset.fmt) f.playoffs[el.dataset.fmt] = el.value;
        else if (el.dataset.fmtseries != null) f.playoffs.series[+el.dataset.fmtseries] = +el.value;
        else if (el.dataset.confname != null) { const v = el.value.trim(); if (!v) throw new Error('A conference needs a name'); f.conferences[+el.dataset.confname].name = v; }
        else { const [ci, di] = el.dataset.divname.split(':').map(Number), d = f.conferences[ci].divisions[di], v = el.value.trim();
          if (!v) throw new Error('A division needs a name');
          if (f.conferences.some((c) => c.divisions.some((x) => x !== d && x.name.toLowerCase() === v.toLowerCase()))) throw new Error('There is a ' + v + ' division already');
          renamed[d.name] = v; d.name = v; }
        NL.setFormat(S.L, f, { renamed });
      });
      else if (el.hasAttribute('data-schedfilter')) { S.schedFilter = el.value; S.schedMore = false; renderPane(); }
      else if (el.dataset.draw) edit(() => { const ds = NL.draws(S.L); ds[+el.dataset.draw][+el.dataset.k] = el.value; NL.setDraws(S.L, ds); });
      else if (el.hasAttribute('data-gdate')) S.gdate = el.value;
      else if (el.hasAttribute('data-gaway')) S.gaway = el.value;
      else if (el.hasAttribute('data-ghome')) S.ghome = el.value;
    });
    pane.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const table = b.closest('table'), tr = b.closest('tr');
      if (b.hasAttribute('data-del')) edit(() => NL.removeRow(S.L, table.dataset.file, Number(tr.dataset.i)), true);
      else if (b.hasAttribute('data-dup')) edit(() => NL.addPerson(S.L, table.dataset.file, S.team, Number(tr.dataset.i)), true);
      else if (b.dataset.auto) edit(() => { const ch = NL.applyAuto(S.L, S.team, [b.dataset.auto]); status(S.team + ' ' + b.dataset.auto + (ch[b.dataset.auto] ? ': ' + ch[b.dataset.auto][0] + ' to ' + ch[b.dataset.auto][1] : ' already ' + NL.field(S.L, S.team, b.dataset.auto))); }, true);
      else if (b.hasAttribute('data-autoall')) edit(() => { const ch = NL.applyAuto(S.L, S.team); status(S.team + ': ' + (Object.keys(ch).length ? Object.entries(ch).map(([k, [o, v]]) => k + ' ' + o + ' to ' + v).join(', ') : 'its ratings already match its players')); }, true);
      else if (b.hasAttribute('data-autoleague')) edit(() => {
        // (worked out from the players first, then set, so one team's new numbers do not move the next's)
        const all = NL.teams(S.L).map((t) => [t.abbr, NL.autoRatings(S.L, t.abbr)]);
        let n = 0;
        for (const [a, r] of all) for (const [k, v] of Object.entries(r)) if (String(NL.field(S.L, a, k)) !== String(v)) { NL.setField(S.L, a, k, String(v)); n++; }
        status(n ? n + ' team ratings changed, ' + all.length + ' teams worked out' : 'Every team\'s ratings already match its players');
      }, true);
      else if (b.hasAttribute('data-photo')) edit(() => photoImport(S.team, tr.dataset.num, tr.dataset.name), true);
      else if (b.hasAttribute('data-nophoto')) edit(() => { NL.setPicture(S.L, S.team, tr.dataset.num, ''); status(tr.dataset.name + ': no photo (his picture files stay in art/photos)'); });
      else if (b.dataset.icemake) edit(() => iceMake(b.dataset.icemake), true);
      else if (b.dataset.icefile) edit(() => iceReplace(b.dataset.icefile), true);
      else if (b.dataset.icedrop) { if (window.confirm('Remove ' + b.dataset.icedrop + '?')) edit(() => { NL.setArt(S.L, b.dataset.icedrop, null); status(b.dataset.icedrop + ' removed'); }, true); }
      else if (b.hasAttribute('data-iceremake')) edit(async () => { await crestPixels(S.team); status(remakeCart(S.team) ? S.team + ': Cartridge made again from the team logo in today\'s home colours' : 'No home palette in colours.csv'); }, true);
      else if (b.hasAttribute('data-addperson')) edit(() => NL.addPerson(S.L, S.sub === 'goalies' ? 'goalies.csv' : 'players.csv', S.team, null), true);
      else if (b.hasAttribute('data-makelines')) edit(() => NL.makeLines(S.L, S.team), true);
      else if (b.hasAttribute('data-renamelines')) edit(() => { NL.renameLines(S.L); status('lines.csv: every team\'s lines named OFF SC1 ... PK2 (the same lines in the game)'); }, true);
      else if (b.dataset.adddiv != null) edit(() => { const f = NL.format(S.L), c = f.conferences[+b.dataset.adddiv]; let n = c.divisions.length + 1, nm; do nm = 'Division ' + n++; while (f.conferences.some((x) => x.divisions.some((d) => d.name === nm))); c.divisions.push({ name: nm, teams: [] }); NL.setFormat(S.L, f); status(nm + ' added: put teams in it on the Divisions tab'); });
      else if (b.dataset.deldiv != null) edit(() => { const f = NL.format(S.L), [ci, di] = b.dataset.deldiv.split(':').map(Number), d = f.conferences[ci].divisions.splice(di, 1)[0]; NL.setFormat(S.L, f); status(d.name + ' removed' + (d.teams.length ? ': ' + d.teams.join(' ') + ' in no division now' : '')); });
      else if (b.hasAttribute('data-addconf')) edit(() => { const f = NL.format(S.L); f.conferences.push({ name: 'Conference ' + (f.conferences.length + 1), divisions: [{ name: 'Division ' + (f.conferences.flatMap((c) => c.divisions).length + 1), teams: [] }] }); NL.setFormat(S.L, f); });
      else if (b.dataset.delconf != null) edit(() => { const f = NL.format(S.L), c = f.conferences.splice(+b.dataset.delconf, 1)[0]; if (f.conferences.length === 1 && f.playoffs.seeding !== 'league') f.playoffs.seeding = 'league'; NL.setFormat(S.L, f); status(c.name + ' removed'); });
      else if (b.hasAttribute('data-fmtdrop')) { if (window.confirm('Remove format.ini? A season then plays today\'s NHL playoffs with divisions.csv\'s divisions.')) edit(() => NL.dropFile(S.L, 'format.ini')); }
      else if (b.hasAttribute('data-divfill')) edit(() => { NL.divisionsFromConferences(S.L); status('Divisions made: each conference\'s teams in the teams\' order, cut into its divisions. Move teams with the menus.'); });
      else if (b.hasAttribute('data-divdrop')) { if (window.confirm('Remove divisions.csv? A season then uses the game\'s own divisions.')) edit(() => NL.dropFile(S.L, 'divisions.csv')); }
      else if (b.hasAttribute('data-scheddrop')) { if (window.confirm('Remove the whole schedule?')) edit(() => NL.dropFile(S.L, 'schedule.csv')); }
      else if (b.hasAttribute('data-delgame')) edit(() => NL.removeRow(S.L, 'schedule.csv', Number(tr.dataset.i)));
      else if (b.hasAttribute('data-schedmore')) { S.schedMore = true; renderPane(); }
      else if (b.hasAttribute('data-addgame')) edit(() => {
        const d = pane.querySelector('[data-gdate]').value, aw = pane.querySelector('[data-gaway]').value, ho = pane.querySelector('[data-ghome]').value;
        if (!/^\d{4}-\d\d-\d\d$/.test(d)) throw new Error('Pick the game\'s date'); if (aw === ho) throw new Error('A team cannot play itself');
        NL.addGame(S.L, d, aw, ho); S.gdate = d; S.gaway = aw; S.ghome = ho; status(d + ': ' + aw + ' at ' + ho + ' added');
      });
      else if (b.hasAttribute('data-adddraw')) edit(() => {
        const cup = NL.teams(S.L).slice(0, NL.playoffTeams(S.L)).map((t) => t.abbr);
        const west = cup.filter((a) => /^w/i.test(NL.field(S.L, a, 'conference'))), east = cup.filter((a) => !west.includes(a));
        const pick = (l, o) => l.concat(o).slice(0, 8);
        const draw = pick(west, east).concat(pick(east, west).filter((a) => !pick(west, east).includes(a))).concat(cup).filter((a, i, l) => l.indexOf(a) === i).slice(0, 16);
        if (draw.length < 16) throw new Error('A draw needs 16 cup teams');
        NL.setDraws(S.L, NL.draws(S.L).concat([draw]));
      });
      else if (b.dataset.deldraw != null) edit(() => { const ds = NL.draws(S.L); ds.splice(+b.dataset.deldraw, 1); NL.setDraws(S.L, ds); });
      else if (b.hasAttribute('data-dropdraws')) edit(() => NL.setDraws(S.L, []));
      else if (b.hasAttribute('data-editjerseys')) { pushJerseys(); $('tab-rset').click(); }
    });
    pane.addEventListener('submit', (e) => {
      const f = e.target.closest('[data-genform]'); if (!f) return; e.preventDefault();
      const v = (n) => f.elements[n].value;
      if (NL.games(S.L).length && !window.confirm('Replace the ' + NL.games(S.L).length + ' games there now?')) return;
      edit(() => {
        const day = (s2) => Date.UTC(+s2.slice(0, 4), +s2.slice(5, 7) - 1, +s2.slice(8, 10)) / 864e5;
        const days = day(v('end')) - day(v('start')) + 1;
        if (!(days > 20)) throw new Error('The season needs more days');
        const r = NL.makeSchedule(S.L, { start: v('start'), days, games: +v('games') || 82, seed: +v('seed') || 94 });
        status(r.games + ' games over ' + r.days + ' days made into schedule.csv');
      });
    });
    // League jerseys tab in and out
    document.addEventListener('jed:tab', (e) => {
      if (e.detail.from === 'tab-rset' && S.L) { const n = pullJerseys(); if (n) { renderPane(); status(n + ' jersey(s) edited on League jerseys are in colours.csv / pcjerseys.csv now'); } guard(async () => { if ((await remakeStaleIce()).length) renderPane(); })(); }
      if (e.detail.to === 'tab-league') { sources(); renderPane(); }
    });
    window.addEventListener('beforeunload', (e) => { if (S.L && S.dirty) { e.preventDefault(); e.returnValue = ''; } });
  }
  wire();
  window.JedLeague = { state: S, load, pushJerseys, pullJerseys, runRules, select, unzip };
}());
