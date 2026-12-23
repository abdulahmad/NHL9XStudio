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
  function load(files, label, dir, from) {
    const L = NL.open(files);
    S.from = from || (dir ? 'folder' : 'files');
    S.report = []; S.fixes = []; clearTimeout(S.timer);   // (nothing of the league open before stays: its rules, its fixes)
    $('lg-report').innerHTML = ''; $('lg-rules-sum').textContent = '';
    buildRomLink('');
    S.L = L; S.dir = dir || null;
    for (const u of S.urls.values()) URL.revokeObjectURL(u);
    S.urls.clear();
    const all = NL.teams(L);
    S.team = all.length ? all[0].abbr : null;
    for (const id of ['lg-save', 'lg-zipout', 'lg-add', 'lg-add-as', 'lg-remove', 'lg-up', 'lg-down', 'lg-cup']) $(id).disabled = false;
    status((label || NL.name(L)) + ': ' + all.length + ' teams, ' + NL.playoffTeams(L) + ' play for the cup');
    changed(true); runRules(); markSaved(); renderPane(); quality();
    if (window.JedRosterSets && window.JedRosterSets.openLeague) window.JedRosterSets.openLeague(NL.files(L), NL.name(L), S.team, true);
  }
  /** Where the open league's art came from: full-colour art (art/logos/rgba, art/ice/rgba, art/photos/full) only comes
   *  from the original files (the NHL 94 source's art, the native port's roster sets); a league made from a ROM has
   *  only what a cartridge holds (docs/ROSTERS.md of the native port: full-colour art is never in a ROM). */
  function quality() {
    const el = $('lg-quality'); if (!el) return;
    const full = S.L && [...S.L.raw.keys()].some((k) => /(^|\/)art\/(logos\/rgba|ice\/rgba|photos\/full)\//i.test(k));
    const q = !S.L ? 'none' : full ? 'full' : 'cart';
    el.dataset.q = q;
    el.querySelector('.lg-q-about').innerHTML = q === 'full' ? '' : q === 'none'
      ? '<b>Best quality:</b> to make rosters or a league for the cartridge or the native port, start from the source league files (a league folder or .zip made from the original files). A ROM keeps only what a cartridge shows (16-colour art at the game\'s size), so a league edited or exported straight from a ROM can\'t look any better than the cartridge, in the native port too.'
      : '<b>Made from a ROM:</b> editing it or exporting it for the native port won\'t give the best quality: a ROM keeps only cartridge art (16 colours, the game\'s size). For the best cartridge and native port leagues, start from the source league files (a league folder or .zip made from the original files).';
    el.querySelector('.lg-q-now').textContent = q === 'full' ? 'This league has full-colour art from the original files: the best for the native port and the ROM.' : '';
    const st = $('lg-artstate');
    st.hidden = !S.L; st.dataset.q = q;
    st.textContent = q === 'full' ? 'Full-colour art' : 'Cartridge art only';
    st.title = q === 'full' ? 'This league has full-colour art from the original files: the best for the native port and the ROM'
      : 'This league has only what a cartridge holds (made from a ROM, or its full-colour art is missing)';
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
  // ---- opening a ROM: the native port's league maker built as WebAssembly (lib/romleague.wasm via lib/romleague-run.js),
  // run here on the user's own ROM (nothing is sent anywhere). One Open ROM: the original cartridge makes its league at
  // once; a ROM made on Build ROM gives back the league it was built with (its NHL94LEAGUEDIR / NHL94LEAGUEFILES blocks);
  // NHLPA 93, NHL 95 and NHL 94 hacks on the 32-team template are read too; anything else is refused with the reason.
  const STOCK94_SHA1 = '7b1489ab501258133bf03e5f0892b77d04312580';   // (NHL94Genesis tools/roms.js)
  const ROM_ACCEPT = '.bin,.md,.gen,.smd,.68k';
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
  /** a Genesis ROM's title from its header (latin1, trimmed) */
  function romTitle(b) { return b.length < 0x200 ? '' : new TextDecoder('latin1').decode(b.subarray(0x120, 0x150)).replace(/[^\x20-\x7e]+/g, '').replace(/\s+/g, ' ').trim(); }
  function hasText(b, text) {
    const t = [...text].map((c) => c.charCodeAt(0));
    for (let i = b.indexOf(t[0]); i >= 0 && i <= b.length - t.length; i = b.indexOf(t[0], i + 1)) {
      let k = 1; while (k < t.length && b[i + k] === t[k]) k++;
      if (k === t.length) return true;
    }
    return false;
  }
  async function sha1(b) {
    if (!(window.crypto && crypto.subtle)) return '';
    return [...new Uint8Array(await crypto.subtle.digest('SHA-1', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  /** what a ROM is: stock (the original NHL 94 cartridge), built (made on Build ROM with a league), hack94 (another NHL 94),
   *  game (NHLPA 93 / NHL 95), or none (not an NHL hockey ROM the maker reads) */
  async function classify(b) {
    const title = romTitle(b), T = title.toUpperCase();
    if (b.length === 0x100000 && (await sha1(b)) === STOCK94_SHA1) return { kind: 'stock', title };
    if (hasText(b, 'NHL94LEAGUEDIR')) return { kind: 'built', title, files: hasText(b, 'NHL94LEAGUEFILES') };
    if (/NHLPA|HOCKEY 93|NHL ?95|HOCKEY 95/.test(T) && !/NHL ?96|NHL ?97|NHL ?98/.test(T)) return { kind: 'game', title };
    if (/NHL|HOCKEY/.test(T) && /94/.test(T)) return { kind: 'hack94', title };
    return { kind: 'none', title };
  }
  // the original ROM, kept in this browser (IndexedDB) after it is opened once: a built ROM and NHL 94's other rosters need it
  const idb = (mode, fn) => new Promise((resolve) => {
    if (!window.indexedDB) { resolve(null); return; }
    const rq = indexedDB.open('nhl9x-league', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('roms');
    rq.onerror = () => resolve(null);
    rq.onsuccess = () => {
      try {
        const tx = rq.result.transaction('roms', mode), r = fn(tx.objectStore('roms'));
        tx.oncomplete = () => { rq.result.close(); resolve(r && 'result' in r ? r.result : null); };
        tx.onerror = () => { rq.result.close(); resolve(null); };
      } catch (e) { resolve(null); }
    };
  });
  async function keepStock(rom) { S.rom94 = rom; await idb('readwrite', (st) => st.put({ name: rom.name, bytes: rom.bytes }, 'nhl94')); }
  /** the original NHL 94 ROM: kept, else asked for (why: the sentence saying what it is for) */
  async function stockRom(why) {
    if (S.rom94) return S.rom94;
    const kept = await idb('readonly', (st) => st.get('nhl94'));
    if (kept && kept.bytes) { S.rom94 = { name: kept.name, bytes: new Uint8Array(kept.bytes) }; return S.rom94; }
    const go = await ask('Your original NHL 94 ROM', '<p>' + why + '</p><p class="muted">Pick the original NHL Hockey 94 Genesis ROM (1 MB, any file name). It stays in this browser, so this is asked only once. Nothing is sent anywhere.</p>', ['Pick the ROM…', 'Cancel']);
    if (go !== 0) return null;
    const f = await pickFile(ROM_ACCEPT); if (!f) return null;
    const b = new Uint8Array(await f.arrayBuffer()), c = await classify(b);
    if (c.kind !== 'stock') { await refuse(f.name, b, c, 'It is not the original NHL 94 cartridge'); return null; }
    await keepStock({ name: f.name, bytes: b });
    return S.rom94;
  }
  /** a small box over the page: title, html, buttons; resolves with the button's index (-1: closed) */
  function ask(title, html, buttons) {
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'lg-dialog';
      d.innerHTML = '<h3>' + esc(title) + '</h3>' + html + '<div class="lg-btns">' + buttons.map((t, i) => '<button type="button" class="ghost-btn' + (i ? '' : ' primary') + '" data-i="' + i + '">' + esc(t) + '</button>').join('') + '</div>';
      document.body.appendChild(d);
      const done = (i) => { d.close(); d.remove(); resolve(i); };
      d.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) done(Number(b.dataset.i)); });
      d.addEventListener('cancel', (e) => { e.preventDefault(); done(-1); });
      d.showModal(); d.querySelector('button').focus();
    });
  }
  /** why a ROM cannot be opened, in a box (what: the reason found, out: the league maker's own words) */
  async function refuse(name, b, c, what, out) {
    const size = Math.round(b.length / 1024) + ' KB';
    const head = c.title ? 'Its header says "' + c.title + '" (' + size + ').' : 'It has no Genesis header (' + size + ').';
    const [line, more] = {
      none: ['It is not an NHL hockey ROM the league editor reads.', ''],
      hack94: ['It is an NHL 94 ROM, but not the original cartridge, and no league made on Build ROM is in it.',
        'The editor opens the original cartridge and ROMs made on Build ROM with a league (Expansion picked; Studio 1.70 and later keep the league in the ROM). A ROM another tool changed (a roster edit, an older build) cannot be opened: the editor cannot tell what was changed or where.'],
      game: ['The league maker could not read its rosters.', ''],
      built: ['It was made on Build ROM, but its league could not be read back.', ''],
      stock: ['', '']
    }[c.kind] || ['', ''];
    await ask('Can\'t open ' + name, '<p><b>' + esc(what || line) + '</b> ' + esc(head) + '</p>' + (more && !what ? '<p>' + esc(more) + '</p>' : '') +
      (out ? '<p class="muted mono lg-said">' + esc(out) + '</p>' : '') +
      '<p class="muted">To edit its teams anyway, open the league folder it was made from, or start from the original cartridge (Open → ROM…).</p>', ['OK']);
  }
  let wasm = null;
  /** run the league maker: what = cartridge, sega-cd, 1993-94-opening, 1993-94-deadline or other (with other: the ROM) */
  async function runMaker(rom, what, other, otherName) {
    if (!wasm) { const r = await fetch('lib/romleague.wasm'); if (!r.ok) throw new Error('lib/romleague.wasm: ' + r.status); wasm = new Uint8Array(await r.arrayBuffer()); }
    await new Promise((r) => setTimeout(r, 30));   // (let the status show)
    const r = NhlRomLeague.run(wasm, { rom: rom.bytes, what, other });
    const msg = r.out.replace(/\/w\/other\.bin: /g, '').replace(/\/w\/other\.bin/g, otherName || 'the ROM').replace(/\/w\/rom\.bin/g, rom.name).replace(/\/w\/out/g, 'the league').trim();
    const files = {};
    for (const [k, v] of Object.entries(r.files)) files[k] = /\.(csv|ini|txt|md)$/i.test(k) ? new TextDecoder('latin1').decode(v) : v;
    const ini = files['rosters.ini'] || '';
    const note = (/^\s*(the ROM keeps no league files[^\n(]*|its league files are a newer version[^\n]*)/m.exec(msg) || [])[1] || '';
    return { code: r.code, msg, files, note, name: (/^\s*name\s*=\s*(.+?)\s*$/m.exec(ini) || [])[1] || '' };
  }
  function opened(made, label, root, from) {
    load(made.files, made.name || label, null, from);
    S.L.root = root.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9 _-]+/g, '-');
    status((made.name || label) + ': opened from ' + label + '. Its files are yours to change: Save all writes them to a folder (or Export league makes a .zip).' + (made.note ? ' Note: ' + made.note.trim() + '.' : ''));
  }
  async function openRom() {
    if (S.L && S.dirty && !confirmLeave()) return;
    const f = await pickFile(ROM_ACCEPT); if (!f) return;
    const b = new Uint8Array(await f.arrayBuffer()), c = await classify(b);
    if (c.kind === 'none') { await refuse(f.name, b, c); return; }
    if (c.kind === 'stock') {
      await keepStock({ name: f.name, bytes: b });
      status('Making the league from ' + f.name + '…');
      const m = await runMaker(S.rom94, 'cartridge');
      if (m.code !== 0) throw new Error(m.msg || 'The league maker stopped (' + m.code + ')');
      opened(m, 'the original NHL 94 cartridge', 'cartridge', 'rom'); return;
    }
    const rom = await stockRom(c.kind === 'built' ? f.name + ' was made on Build ROM: its league opens with the art read from the original cartridge, so the league maker needs that ROM too.'
      : f.name + ' is read with the original cartridge\'s art and code as the key, so the league maker needs that ROM too.');
    if (!rom) { status(''); return; }
    status('Reading the league in ' + f.name + '…');
    const m = await runMaker(rom, 'other', b, f.name);
    if (m.code !== 0) { status(''); await refuse(f.name, b, c, null, m.msg); return; }
    opened(m, f.name, f.name, 'rom');
  }
  /** NHL 94's other rosters (Sega CD, 1993-94): made from the original cartridge with the maker's own tables */
  async function openFrom(what, label) {
    if (S.L && S.dirty && !confirmLeave()) return;
    const rom = await stockRom(label + ' is made from the original cartridge (its art, with that season\'s rosters), so the league maker needs that ROM.');
    if (!rom) return;
    status('Making the league from ' + label + '…');
    const m = await runMaker(rom, what);
    if (m.code !== 0) throw new Error(m.msg || 'The league maker stopped (' + m.code + ')');
    await addExtras(m, what);
    opened(m, label, what, 'rom');
  }
  /** Studio's extras for a 1992-93 / 1993-94 league made from the ROM (leagues/extras/, tools/league-extras.py): its PC
   *  jerseys, full-colour logos and their originals, the season's real centre ice, colour photos (and pictures.csv naming
   *  them), laid over the maker's files; the league takes the extras' name. None there: the league stays as made. */
  async function addExtras(m, what) {
    const r = await fetch('api/league/extras/' + encodeURIComponent(what) + '.zip').catch(() => null);
    if (!r || !r.ok) return;
    const x = await unzip(await r.arrayBuffer());
    const ini = x['extras.ini'] || '', name = (new RegExp('^name\\.' + what.replace(/-/g, '\\-') + '\\s*=\\s*(.+?)\\s*$', 'm').exec(ini) || [])[1];
    delete x['extras.ini'];
    // (its colours.csv: only the cartridge rows edited in Studio's All leagues, laid row by row over the ROM's own)
    const col = x['colours.csv']; delete x['colours.csv'];
    Object.assign(m.files, x);
    if (col && m.files['colours.csv']) {
      const dec = (t) => (typeof t === 'string' ? t : new TextDecoder('latin1').decode(t));
      const over = dec(col).split(/\r?\n/).slice(1).filter(Boolean).map((l) => l.split(',')).filter((f) => f.length >= 3);
      const lines = dec(m.files['colours.csv']).split('\n');
      for (const f of over) {
        const k = lines.findIndex((l, i) => i > 0 && l.split(',')[0] === f[0] && l.split(',')[1] === f[1]);
        if (k > 0) { const g = lines[k].replace(/\r$/, '').split(','); g[2] = f[2]; lines[k] = g.join(',') + (lines[k].endsWith('\r') ? '\r' : ''); }
        else lines.splice(lines[lines.length - 1] === '' ? lines.length - 1 : lines.length, 0, f.join(','));
      }
      m.files['colours.csv'] = lines.join('\n');
    }
    if (name) {
      m.name = name;
      const ri = m.files['rosters.ini'] || '';
      m.files['rosters.ini'] = /^\s*name\s*=.*$/m.test(ri) ? ri.replace(/^\s*name\s*=.*$/m, 'name = ' + name) : 'name = ' + name + '\n' + ri;
    }
  }
  const confirmLeave = () => window.confirm('The league open now has changes that are not saved. Open another anyway?');

  // ---- saving ----
  // Each file is compared with what was last saved (or opened): a tab that edits a changed file shows a dot and a Save
  // for its own files; Save all writes every changed one. Changes still on League jerseys count as the Jerseys tab's.
  function tabOf(path) {
    const p = path.toLowerCase();
    if (p === 'players.csv' || p === 'skin.csv') return 'players';
    if (p === 'goalies.csv') return 'goalies';
    if (p === 'lines.csv') return 'lines';
    if (p === 'colours.csv' || p === 'pcjerseys.csv') return 'jerseys';
    if (p === 'pictures.csv' || p.startsWith('art/photos/')) return 'photos';
    if (p.startsWith('art/logos/faceoff/') || p.startsWith('art/ice/jersey/') || p === 'art/generated.csv') return 'genart';
    if (p.startsWith('art/ice/') || p.startsWith('art/logos/crest/')) return 'ice';
    if (p === 'teams.csv' || p.startsWith('art/')) return 'team';
    if (['format.ini', 'divisions.csv', 'schedule.csv', 'playoffs.csv'].includes(p)) return p.replace(/\..*/, '');
    return 'league';
  }
  const TAB_TITLE = { team: 'Team', players: 'Skaters', goalies: 'Goalies', lines: 'Lines', jerseys: 'Jerseys', photos: 'Photos', ice: 'Centre ice', genart: 'Generated art', league: 'League', format: 'Format', divisions: 'Divisions', schedule: 'Schedule', playoffs: 'Playoffs' };
  const sameBytes = (a, b) => a === b || (typeof a !== 'string' && typeof b !== 'string' && a.length === b.length && a.every((x, i) => x === b[i]));
  /** the paths changed since the league was last saved or opened */
  function unsaved() {
    if (!S.L || !S.saved) return [];
    const now = NL.files(S.L), out = [];
    for (const [p, v] of Object.entries(now)) { const o = S.saved.get(p); if (o === undefined || !sameBytes(o, v)) out.push(p); }
    for (const p of S.saved.keys()) if (!(p in now)) out.push(p);
    return out;
  }
  const pendingJerseys = () => { const RJ = window.JedRosterSets; return S.L && RJ && RJ.leagueEdits ? RJ.leagueEdits().length : 0; };
  /** the files as saved now (paths: only those) */
  function markSaved(paths) {
    const now = NL.files(S.L);
    if (!paths || !S.saved) S.saved = new Map(Object.entries(now));
    else for (const p of paths) { if (p in now) S.saved.set(p, now[p]); else S.saved.delete(p); }
    renderDirty();
  }
  /** the dots on the tabs, Save all's count and the page's leave warning */
  function renderDirty() {
    const list = S.L ? unsaved() : [], jer = pendingJerseys();
    S.unsaved = list; S.dirty = list.length > 0 || jer > 0;
    const by = new Set(list.map(tabOf)); if (jer) by.add('jerseys');
    document.querySelectorAll('[data-lgtab]').forEach((b) => { b.classList.toggle('lg-dirty', by.has(b.dataset.lgtab)); b.title = (b.title || '').replace(/ · Not saved$/, '') + (by.has(b.dataset.lgtab) ? ' · Not saved' : ''); });
    const n = list.length + (jer && !list.some((p) => tabOf(p) === 'jerseys') ? 1 : 0);
    const sv = $('lg-save');
    sv.innerHTML = 'Save all' + (n ? ' <span class="lg-count">' + n + '</span>' : '');
    sv.classList.toggle('lg-dirty', n > 0);
    $('tab-league').classList.toggle('lg-dirty', S.dirty);
    $('tab-rset').classList.toggle('lg-dirty', jer > 0 || list.some((p) => tabOf(p) === 'jerseys'));
    document.dispatchEvent(new Event('league:dirty'));
  }
  /** the Save bar on top of a pane whose tab has changed files */
  function paneSaveBar(tab) {
    const list = (S.unsaved || []).filter((p) => tabOf(p) === tab), jer = tab === 'jerseys' ? pendingJerseys() : 0;
    if (!list.length && !jer) return '';
    const names = list.slice(0, 4).join(', ') + (list.length > 4 ? ' and ' + (list.length - 4) + ' more' : '') + (jer ? (list.length ? ', ' : '') + jer + ' jersey(s) edited on League jerseys' : '');
    return '<div class="lg-savebar"><span><b>Not saved:</b> ' + esc(names) + '</span><button type="button" class="ghost-btn" data-savetab="' + tab + '" title="Write this tab\'s changed files into the league\'s folder (the other tabs\' changes wait for their own Save, or Save all)">Save ' + esc(TAB_TITLE[tab]) + '</button></div>';
  }
  function outFiles() { pullJerseys(); return NL.files(S.L); }
  /** write into the league's folder: every changed file, or (tab) only that tab's; a league with no folder yet asks
   *  for one and gets all its files */
  async function save(tab) {
    await remakeStaleIce();
    if (!window.showDirectoryPicker) {
      if (tab) status('This browser cannot write into a folder: the whole league comes as a .zip instead');
      return saveZip();
    }
    const first = !S.dir;
    if (first) S.dir = await window.showDirectoryPicker({ mode: 'readwrite' });
    const files = outFiles();
    let paths = first ? Object.keys(files).concat([...(S.saved ? S.saved.keys() : [])].filter((p) => !(p in files))) : unsaved();
    if (tab && !first) paths = paths.filter((p) => tabOf(p) === tab);
    let wrote = 0, gone = 0;
    for (const p of paths) {
      const parts = p.split('/');
      if (p in files) {
        let h = S.dir;
        for (const d of parts.slice(0, -1)) h = await h.getDirectoryHandle(d, { create: true });
        const w = await (await h.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
        const v = files[p];
        await w.write(typeof v === 'string' ? new TextEncoder().encode(v) : v); await w.close(); wrote++;
      } else {   // (a file the league no longer has: a removed team's art, a dropped playoffs.csv)
        try {
          let h = S.dir;
          for (const d of parts.slice(0, -1)) h = await h.getDirectoryHandle(d);
          await h.removeEntry(parts[parts.length - 1]); gone++;
        } catch (e) { /* already gone */ }
      }
    }
    markSaved(tab && !first ? paths : null);
    renderPane();
    status((tab && !first ? TAB_TITLE[tab] + ': saved ' : 'Saved ') + wrote + ' file' + (wrote === 1 ? '' : 's') + ' to ' + S.dir.name + (gone ? ', ' + gone + ' removed' : '') + (first ? ' (the whole league: its first save there)' : ''));
  }
  async function saveZip() {
    await remakeStaleIce();
    const files = outFiles(), top = (S.L.root || NL.name(S.L)).replace(/[^A-Za-z0-9 ._-]+/g, '-');
    const enc = new TextEncoder();
    const entries = Object.entries(files).sort(([a], [b]) => a.localeCompare(b)).map(([p, v]) => ({ name: top + '/' + p, data: typeof v === 'string' ? enc.encode(v) : v }));
    X.download(NhlZipStore.zipStore(entries), top + '.zip');
    markSaved(); renderPane();
    status(top + '.zip: ' + entries.length + ' files');
  }

  // ---- edits ----
  function changed(listToo) {
    renderDirty();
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
      S.urls.set(path, { bytes: v, url: URL.createObjectURL(new Blob([v], { type: /\.svg$/i.test(path) ? 'image/svg+xml' : 'image/png' })) });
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
    return '<div class="lg-form">' + rows + '</div>' + teamArt(a);
  }
  // where each picture shows: the real cartridge (a ROM built from the league) and/or the native port
  const PILL = { cart: ['Cartridge (ROM)', 'A ROM built from this league shows it'], port: ['Native port', 'The native port shows it'], edit: ['Source', 'Kept for this editor: other pictures are made from it'], extra: ['Extra', 'Kept in the league for other games: the cartridge and the native port don\'t draw it'] };
  const pills = (list) => '<span class="lg-pills">' + list.map((k) => '<span class="lg-pill ' + k + '" title="' + esc(PILL[k][1]) + '">' + esc(PILL[k][0]) + '</span>').join('') + '</span>';
  // the team's art (docs/ROSTERS.md of the native port), grouped by what it is: [heading, about, [[folder, label, where, note]]].
  // A centre ice comes in four shapes; each shape in the cartridge's pixels and/or full colour. 'stack' = Realistic: the
  // full-colour circle with its arena text over it and the season's red line through it, drawn as the native port draws them.
  const ART_GROUPS = [
    ['Logos', '', [['art/logos/', 'Logo', ['cart', 'port'], '48 x 48 in the team\'s 15 colours'], ['art/logos/rgba/', 'Full colour', ['port'], 'the menus, over the game\'s logo'],
      ['art/logos/dark/', 'Score box crest', ['port'], 'full colour for black; _alt1 … the alternate jerseys\''],
      ['art/logos/source/', 'Original', ['edit'], 'the team\'s real logo as published (nhl.com\'s SVG, the flag): every logo picture above and the centre ice crests are made from it (tools/league-logos.py)'],
      ['art/logos/source/dark/', 'Original, for dark', ['edit'], 'the real logo for a dark background (nhl.com\'s dark SVG): the score box crest is made from it']]],
    ['Banners', '', [['art/banners/', 'Banners', ['cart', 'port'], 'the bracket, the top bar and the setup screen']]],
    ['Centre ice: crest, upright', 'as the original NHL 94: the logo standing up, at NHL 94\'s crest size (48 x 32)',
      [['art/ice/', 'Cartridge pixels', ['cart', 'port'], 'in the home team\'s palette; Build ROM: Centre ice crest Upright'],
        ['art/logos/crest/', 'Made from', ['edit'], 'the source picture: the cartridge pixels one is made from it']]],
    ['Centre ice: crest, turned', 'the arena\'s real design, turned as it is painted, at NHL 94\'s crest size (48 x 32)',
      [['art/ice/turned/', 'Cartridge pixels', ['cart', 'port'], 'in the home team\'s palette; Build ROM: Centre ice crest Turned'],
        ['art/logos/turned/', 'Made from', ['edit'], 'the source picture: the cartridge pixels one is made from it']]],
    ['Centre ice: circle', 'the arena\'s design (logo, ring, lettering) filling NHL 94\'s centre circle (116 x 94)',
      [['stack:art/ice/rgba/|art/ice/text/|art/ice/line/', 'Full colour: Realistic', ['port'], 'Centre ice logo Realistic, with Centre ice arena text and Centre red line']]]
  ];
  const pngSize = (path) => { const v = S.L.raw.get(path); return v && typeof v !== 'string' && v.length > 24 ? [(v[16] << 24 | v[17] << 16 | v[18] << 8 | v[19]) >>> 0, (v[20] << 24 | v[21] << 16 | v[22] << 8 | v[23]) >>> 0] : null; };
  /** every picture under art/ of the team's own, grouped by what it is, with where it shows */
  function teamArt(a) {
    const A = a.toUpperCase();
    // (the to-scale circle, art/ice/big/, is for a bigger rink that neither the cartridge nor the native port has: kept, not shown, Abdul 2026-12-08)
    const mine = [...S.L.raw.keys()].filter((p) => /^art\//i.test(p) && !/^art\/(photos|game|ice\/big)\//i.test(p) && new RegExp('/' + A + '(_[A-Za-z0-9]+)?\\.(png|svg)$', 'i').test(p));
    const dirOf = (p) => p.slice(0, p.lastIndexOf('/') + 1).toLowerCase();
    const shown = new Set();
    const fig = (inner, label, where, title) => '<figure title="' + esc(title) + '">' + inner + '<figcaption>' + esc(label) + pills(where) + '</figcaption></figure>';
    const figsOf = ([d, label, where, note]) => {
      if (d.startsWith('stack:')) {
        const [base, text, line] = d.slice(6).split('|'), bp = mine.find((p) => dirOf(p) === base.toLowerCase() && new RegExp('/' + A + '\\.png$', 'i').test(p));
        if (!bp) return '';
        const sz = pngSize(bp) || [116, 94], tp = text && mine.find((p) => dirOf(p) === text.toLowerCase() && new RegExp('/' + A + '\\.png$', 'i').test(p)),
          lp = line && mine.find((p) => dirOf(p) === line.toLowerCase()), lz = lp && pngSize(lp);
        [bp, tp, lp].forEach((p) => p && shown.add(p));
        const k = 2;
        return fig('<div class="lg-stack" style="width:' + sz[0] * k + 'px;height:' + sz[1] * k + 'px">' +
          (lp && lz ? '<img class="lg-line" src="' + art(lp) + '" alt="" style="width:' + lz[0] * k + 'px;height:' + lz[1] * k + 'px">' : '') +
          '<img src="' + art(bp) + '" alt="">' + (tp ? '<img src="' + art(tp) + '" alt="">' : '') + '</div>', label, where,
        [bp, tp, lp].filter(Boolean).join(' + ') + (note ? ': ' + note : ''));
      }
      return mine.filter((p) => dirOf(p) === d.toLowerCase()).sort().map((p) => {
        shown.add(p);
        const alt = /_([A-Za-z0-9]+)\.(png|svg)$/i.exec(p);
        if (/\.svg$/i.test(p)) return fig('<img src="' + art(p) + '" alt="" style="width:120px;height:80px;object-fit:contain' + (/\/dark\//i.test(p) ? ';background:#000' : '') + '">', label + (alt ? ' (' + alt[1] + ')' : ''), where, p + (note ? ': ' + note : ''));
        const z = pngSize(p), big = z && z[0] * 2 <= 340 && z[1] * 2 <= 280;   // (twice the game's pixels, as the circles: one scale for a shape's pictures)
        return fig('<img src="' + art(p) + '" alt=""' + (big ? ' style="width:' + z[0] * 2 + 'px;height:' + z[1] * 2 + 'px"' : '') + '>', label + (alt ? ' (' + alt[1] + ')' : ''), where, p + (note ? ': ' + note : ''));
      }).join('');
    };
    let html = '';
    for (const [head, about, kinds] of ART_GROUPS) {
      const f = kinds.map(figsOf).join('');
      if (f) html += '<div class="lg-artgroup"><h4>' + esc(head) + (about ? ' <span class="muted">' + esc(about) + '</span>' : '') + '</h4><div class="lg-art">' + f + '</div></div>';
    }
    const rest = mine.filter((p) => !shown.has(p));
    if (rest.length) html += '<div class="lg-artgroup"><h4>Other</h4><div class="lg-art">' + rest.map((p) => fig('<img src="' + art(p) + '" alt="">', p.replace(/^art\/|\/[^/]+$/g, ''), [], p)).join('') + '</div></div>';
    return '<h3>Art <span class="muted">' + mine.length + ' pictures of its own; where it has none, its art team\'s show</span></h3>' + (html || '<p class="muted">None of its own.</p>');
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
  // ---- lines: NHL 95 PC's line editor (one page: forward lines, defence pairs, special teams, goaltender, extra attackers;
  // the roster beside it). A jersey takes a player: click it then a name, a name then it, or drag a name onto it; right-click
  // empties it. The jerseys are 95's own line editor jersey (LINEDITP.QFS 'shrt', 60 x 45) in the team's PC sprite colours
  // (pcjerseys.csv, else the art team's HOMEPALS / AWAYPALS record) with the number in HOCKEY.EXE's font and colour, as
  // DrawGameLineJerseys draws them. Retail art: read from the NHL 95 PC disc in roms/ (or pc95/); without it a plain jersey in
  // the same colours.
  const LN = { state: '', shirt: null, digits: null, numIdx: null, recs: { home: null, away: null }, urls: new Map(), sel: null, pick: '', hover: '', jersey: 'home' };
  const LN_EXE = 1179067, LN_DIGITS = 1148620, LN_NUMCOL = 1147920;   // (HOCKEY.EXE: jerseydigits, TeamJerseyBase)
  async function loadLineArt() {
    if (LN.state) return; LN.state = 'loading';
    const get = async (p) => { try { const r = await fetch('api/games/nhl95pc/file?path=' + p); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; } };
    const [q, home, away, exe] = await Promise.all([get('LINEDITP.QFS'), get('HOMEPALS.BIN'), get('AWAYPALS.BIN'), get('HOCKEY.EXE')]);
    try { const b = q && window.Nhl95Pc && Nhl95Pc.openBytes(q); LN.shirt = (b && b.shapes.find((sh) => sh.tag === 'shrt' && sh.width === 60)) || null; } catch (e) { LN.shirt = null; }
    if (exe && exe.length === LN_EXE) { LN.digits = exe.slice(LN_DIGITS, LN_DIGITS + 120); LN.numIdx = Array.from({ length: 28 }, (_, t) => exe[LN_NUMCOL + t * 4]); }
    LN.recs = { home: home && home.length === 448 * 28 ? home : null, away: away && away.length === 448 * 28 ? away : null };
    LN.state = 'ready'; LN.urls.clear();
    if (S.sub === 'lines') renderPane();
  }
  const hexRgb = (h) => [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
  /** the team's PC sprite colours 0x90..0xFF for a jersey ([r,g,b] x 112, or null) and its number colour (a sprite colour) */
  function lineColours(a, jersey) {
    const art = String(NL.field(S.L, a, 'art') || a).toUpperCase(), R = window.NhlRosterJerseys;
    const t = R ? R.PCN.indexOf(art === 'ANA' ? 'ANH' : art) : -1;
    const own = NL.people(S.L, 'pcjerseys.csv', a).find((r) => r.jersey === jersey);
    let cols = own ? own.colours.split(/\s+/).filter(Boolean).map(hexRgb) : null;
    const rec = LN.recs[jersey === 'away' ? 'away' : 'home'];
    if ((!cols || cols.length < 112) && rec && t >= 0) {
      const o = t * 448;
      cols = Array.from({ length: 112 }, (_, k) => { const m = rec[o + 320 + 0x90 + k - 128]; const c = m >= 128 && m < 192 ? (m - 128) * 3 + o : -1; return c < 0 ? [128, 128, 128] : [0, 1, 2].map((j) => (rec[c + j] << 2) | (rec[c + j] >> 4)); });
    }
    return { cols: cols && cols.length >= 112 ? cols : null, num: (LN.numIdx && t >= 0 && LN.numIdx[t] >= 0x90) ? LN.numIdx[t] : 0xAD };
  }
  /** WCAG contrast of two colours (1 to 21) */
  function contrast(a, b) {
    const l = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const p = l(a), q = l(b); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
  }
  /** c on bg, or (when they blend: under 2:1) the colour of pool that stands out most from bg */
  function readable(c, bg, pool) {
    if (contrast(c, bg) >= 2) return c;
    let best = c, bc = contrast(c, bg);
    for (const x of pool) { if (!x) continue; const k = contrast(x, bg); if (k > bc) { bc = k; best = x; } }
    return best;
  }
  /** a jersey picture (data URL): 95's shirt with the number, 3x its pixels */
  function shirtUrl(look, num) {
    const key = (look.cols ? look.cols.map((c) => c.join(',')).join(' ') : '-') + '|' + look.num + '|' + num + '|' + (LN.shirt ? 1 : 0);
    if (LN.urls.has(key)) return LN.urls.get(key);
    const W = 58, H = 33, X0 = 1, Y0 = 7, K = 3, col = (i) => (look.cols ? look.cols[i - 0x90] : null) || [150, 160, 170];
    const cv = document.createElement('canvas'); cv.width = W * K; cv.height = H * K;
    const c = cv.getContext('2d');
    const dot = (x, y, rgb) => { c.fillStyle = 'rgb(' + rgb.join(',') + ')'; c.fillRect(x * K, y * K, K, K); };
    if (LN.shirt) {
      // MakeJerseyShape: the number box's pixels (0-8Fh, C0h-EFh, 12 rows a column) take the body colour (A6h) or the digits' colour
      const box = new Map(); for (let i = 0; i <= 0x8F; i++) box.set(i, 0xA6); for (let i = 0xC0; i <= 0xEF; i++) box.set(i, 0xA6);
      const n = num === '' || num == null ? -1 : Number(num);
      if (n >= 0 && n <= 99 && LN.digits) {
        const blit = (base, d, right) => { let bits = 0; for (let i = 0; i < 84; i++) { if (i % 32 === 0) { const k = d * 12 + (i >> 5) * 4; bits = LN.digits[k] | LN.digits[k + 1] << 8 | LN.digits[k + 2] << 16 | LN.digits[k + 3] << 24; } if (bits & 1) box.set(base + i + (right && i > 35 ? 48 : 0), -1); bits >>>= 1; } };
        if (n < 10) blit(0x30, n, 0); else { blit(0, Math.floor(n / 10), 0); blit(0x6C, n % 10, 1); }
      }
      // the number's colour: the team's, unless it blends into the body (contrast under 2:1, Abdul 2026-12-09); then the
      // jersey's own colour that stands out most from the body
      const body = col(0xA6), numCol = readable(col(look.num), body, look.cols ? look.cols.slice(0, 0x30) : []);
      const px = LN.shirt.pixels;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let p = px[(y + Y0) * 60 + x + X0]; if (p === 255) continue;
        if (box.has(p)) p = box.get(p);
        dot(x, y, p < 0 ? numCol : col(p));
      }
      if (n >= 0 && n <= 99 && !LN.digits) { c.fillStyle = 'rgb(' + col(look.num).join(',') + ')'; c.font = 'bold ' + (13 * K) + 'px Arial'; c.textAlign = 'center'; c.fillText(String(n), 29 * K, 22 * K); }
    } else {
      // (no disc: a plain jersey in the same colour numbers: sleeves 9Ch, cuffs 92h, yoke A2h, body A5h, waist A8h / ABh / AEh)
      const rect = (x, y, w, h, i) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) dot(xx, yy, col(i)); };
      for (let y = 3; y < 24; y++) { const x = Math.max(0, 12 - y); rect(x, y, 6, 1, y > 18 ? 0x92 : 0x9C); rect(W - 6 - x, y, 6, 1, y > 18 ? 0x92 : 0x9C); }
      rect(14, 0, 30, 3, 0xA2); rect(16, 3, 26, 22, 0xA5); rect(16, 25, 26, 2, 0xA8); rect(16, 27, 26, 2, 0xAB); rect(16, 29, 26, 2, 0xAE);
      if (num !== '' && num != null) { c.fillStyle = 'rgb(' + col(look.num).join(',') + ')'; c.font = 'bold ' + (12 * K) + 'px Arial'; c.textAlign = 'center'; c.fillText(String(num), 29 * K, 19 * K); }
    }
    const u = cv.toDataURL(); LN.urls.set(key, u); return u;
  }
  const LN_ROWS = { F1: 'Line 1', F2: 'Line 2', F3: 'Line 3', F4: 'Line 4', D1: 'Pair 1', D2: 'Pair 2', D3: 'Pair 3', OFF: 'No changes', PP1: 'PP1', PP2: 'PP2', PK1: 'PK1', PK2: 'PK2' };
  const LN_G = ['F1', 'F2', 'F3', 'OFF', 'PP1', 'PP2', 'PK1', 'PK2'];
  function lineRoster(a) {
    return NL.people(S.L, 'players.csv', a).map((p) => Object.assign(p, { ovr: NL.overall(p, false) }))
      .concat(NL.people(S.L, 'goalies.csv', a).map((p) => Object.assign(p, { pos: 'G', ovr: NL.overall(p, true) })));
  }
  function paneLines(a) {
    const { form, rows } = NL.linesOf(S.L, a);
    if (!Object.keys(rows).length) return '<p class="muted">No lines: the game makes them from the roster\'s order.</p><div class="lg-btns"><button type="button" class="ghost-btn" data-makelines>Write lines out to edit</button>' + (lnUndo().length ? '<button type="button" class="ghost-btn" data-lnundo title="Take back the last change to the lines (Ctrl+Z)">Undo</button>' : '') + '</div>';
    loadLineArt();
    const roster = lineRoster(a), by = new Map(roster.map((p) => [String(p.number), p]));
    const jerseys = [...new Set(NL.palettes(S.L, a).map((p) => p.palette).filter((j) => j && !/^matchup/i.test(j)))];   // (matchup rows: the match-up screen's colours, not a jersey)
    if (!jerseys.length) jerseys.push('home', 'away');
    if (!jerseys.includes(LN.jersey)) LN.jersey = jerseys[0];
    const look = lineColours(a, LN.jersey); LN.look = look;
    const v = (ln, ls) => String((rows[ln] || {})[ls] || '');
    const last = (n) => { const p = by.get(n); return p ? String(p.name).split(' ').slice(1).join(' ') || p.name : n ? '#' + n : '—'; };
    const isSel = (ln, ls) => LN.sel && LN.sel.ln === ln && LN.sel.ls === ls;
    const slot = (ln, ls, label) => { const n = ln === 'G*' ? v('F1', 'G') : v(ln, ls);
      return '<div class="ln95-j' + (isSel(ln, ls) ? ' sel' : '') + (n ? '' : ' empty') + '" data-ln="' + ln + '" data-ls="' + ls + '" data-pnum="' + esc(n) + '"' + (n ? ' draggable="true"' : '') +
        ' title="' + esc((LN_ROWS[ln] || 'Goaltender') + ' ' + ls + (n ? ': ' + (by.get(n) || {}).name : ': empty') + ' · right-click to empty') + '">' +
        '<img src="' + shirtUrl(look, n) + '" alt="" draggable="false"><b>' + esc(last(n)) + '</b><i>' + esc(label || ls) + '</i></div>'; };
    const lab = (a1, b1) => '<div class="ln95-lab"><b>' + a1 + '</b><span>' + b1 + '</span></div>';
    const row = (l, cells) => '<div class="ln95-row">' + l + cells + '</div>';
    const F = ['LW', 'C', 'RW'], D = ['LD', 'RD'], SP = ['LW', 'C', 'RW', 'LD', 'RD'];
    const fwd = [1, 2, 3, 4].map((i) => row(lab('Forward', 'Line ' + i), F.map((s) => slot('F' + i, s)).join(''))).join('');
    const def = [1, 2, 3].map((i) => row(lab('Defence', 'Pair ' + i), D.map((s) => slot('D' + i, s)).join(''))).join('') +
      '<p class="ln95-note">With 3 lines (the cartridge) line 1 plays with pair 1 and so on. With 4 lines (the native port\'s Lines row, the ROM\'s fourlines mod) lines 1 to 4 roll and the pairs rotate under them; line 4 plays only then (left empty, the game makes one from the best forwards left).</p>';
    const spec = [['Power play', 'PP1', 'Unit 1'], ['Power play', 'PP2', 'Unit 2'], ['Penalty kill', 'PK1', 'Unit 1'], ['Penalty kill', 'PK2', 'Unit 2'], ['No line', 'OFF', 'changes']]
      .map(([t, ln, u]) => row(lab(t, u), SP.map((s) => slot(ln, s)).join(''))).join('');
    const gs = LN_G.map((ln) => v(ln, 'G')).filter((n, i) => rows[LN_G[i]] || i < 3);
    const side = '<div class="ln95-box"><div class="ln95-head">Goaltender</div>' + slot('G*', 'G', 'every line') +
      (new Set(gs).size > 1 ? '<p class="ln95-note">Not every line has the same goalie: a pick here sets all of them.</p>' : '') + '</div>' +
      '<div class="ln95-box"><div class="ln95-head">Extra attackers</div><div class="ln95-row">' + [1, 2, 3].map((i) => slot('F' + i, 'X', 'Line ' + i)).join('') + '</div></div>';
    const used = new Set(); for (const r of Object.values(rows)) for (const k of ['G', 'LD', 'RD', 'LW', 'C', 'RW', 'X']) if (r[k]) used.add(String(r[k]));
    const ord = { LW: 0, C: 1, RW: 2, F: 2, D: 3, LD: 3, RD: 3, G: 4 };
    const list = roster.slice().sort((p, q) => ((ord[p.pos] ?? 3) - (ord[q.pos] ?? 3)) || (q.ovr - p.ovr)).map((p) =>
      '<div class="ln95-p' + (LN.pick === String(p.number) ? ' sel' : '') + '" data-pnum="' + esc(p.number) + '" draggable="true"><span class="dot' + (used.has(String(p.number)) ? ' on' : '') + '" title="' + (used.has(String(p.number)) ? 'on a line' : 'on no line') + '"></span>' +
      '<span class="pp">' + esc(p.pos) + '</span><span class="num">' + esc(p.number) + '</span><span class="nm">' + esc(p.name) + '</span><span class="ov' + (p.ovr >= 80 ? ' hi' : p.ovr < 60 ? ' lo' : '') + '">' + p.ovr + '</span></div>').join('');
    const target = LN.sel ? '<b>' + esc(LN.sel.ln === 'G*' ? 'Goaltender' : LN.sel.ls + ', ' + (LN_ROWS[LN.sel.ln] || LN.sel.ln)) + '</b>: click a player' : LN.pick ? '<b>' + esc((by.get(LN.pick) || {}).name || LN.pick) + '</b>: click a jersey' : 'Click a jersey, then a player, or drag a player onto a jersey';
    return (form !== 'rows' ? '<p class="muted">This file keeps its lines the older way (' + (form === 'old' ? 'SC1 ... PK2, L8' : 'SC1, SC2, CHK') + '): shown here as the game plays them. Your first change writes the whole file as F1-F4, D1-D3, OFF, PP and PK rows.</p>' : '') +
      '<div class="ln95-bar"><label class="lg-field">Jersey <select data-lnjersey>' + jerseys.map((j) => '<option' + (j === LN.jersey ? ' selected' : '') + '>' + esc(j) + '</option>').join('') + '</select></label>' +
      '<button type="button" class="ghost-btn" data-lnundo' + (lnUndo().length ? '' : ' disabled') + ' title="Take back the last change to the lines (Ctrl+Z)">Undo</button>' +
      '<button type="button" class="ghost-btn" data-lnreset' + (lnChanged() ? '' : ' disabled') + ' title="Every team\'s lines back to lines.csv as last saved (or as opened)">Reset to saved</button>' +
      '<span class="muted">' + (LN.state !== 'ready' ? 'Loading NHL 95 PC\'s jersey…' : LN.shirt ? 'NHL 95 PC\'s line editor jersey in the team\'s PC colours' + (look.cols ? '' : ' (no PC colours for this jersey)') : 'A plain jersey: NHL 95 PC\'s own needs its disc in roms/') + '</span></div>' +
      '<div class="ln95c"><div class="ln95"><div class="ln95-board"><div class="ln95-top"><div class="ln95-fwd">' + fwd + '</div><div class="ln95-def">' + def + '</div><div class="ln95-cardwrap"><div class="ln95-card">' + lineCard(a, LN.hover) + '</div></div></div>' +
      '<div class="ln95-bot"><div class="ln95-spec">' + spec + '</div><div class="ln95-side">' + side + '</div></div></div>' +
      '<div class="ln95-right"><div class="ln95-card ln95-card2">' + lineCard(a, LN.hover) + '</div><div class="ln95-roster"><div class="ln95-rh">' + target + '</div><div class="ln95-cols"><span class="dot"></span><span class="pp">Pos</span><span class="num">#</span><span class="nm">Name</span><span class="ov" title="Overall, as the player card works it out">Ovr</span></div>' + list + '</div></div></div></div>';
  }
  /** the player card the line editor shows for the player under the pointer */
  function lineCard(a, num) {
    const p = num && lineRoster(a).find((x) => String(x.number) === String(num));
    if (!p) return '<p class="muted">Point at a player, on a jersey or in the list, for his card.</p>';
    const pic = NL.pictureOf(S.L, a, p.number);
    const src = pic && (art('art/photos/full/' + pic + '.png') || art('art/photos/colour/' + pic + '.png') || art('art/photos/' + pic + '.png'));
    const goalie = p.pos === 'G';
    const R = goalie ? [['Agility', 'agility'], ['Speed', 'speed'], ['Off. awareness', 'off_awareness'], ['Def. awareness', 'def_awareness'], ['Puck control', 'puck_control'], ['Glove left', 'glove_left'], ['Glove right', 'glove_right'], ['Stick left', 'stick_left'], ['Stick right', 'stick_right']]
      : [['Speed', 'speed'], ['Agility', 'agility'], ['Shot power', 'shot_power'], ['Shot accuracy', 'shot_accuracy'], ['Stick handling', 'stick_handling'], ['Passing', 'pass_accuracy'], ['Off. awareness', 'off_awareness'], ['Def. awareness', 'def_awareness'], ['Checking', 'checking'], ['Endurance', 'endurance'], ['Aggression', 'aggressiveness']];
    const { rows } = NL.linesOf(S.L, a), on = [];
    for (const [ln, r] of Object.entries(rows)) for (const k of ['G', 'LD', 'RD', 'LW', 'C', 'RW', 'X']) if (String(r[k] || '') === String(p.number)) on.push((LN_ROWS[ln] || ln) + ' ' + (k === 'X' ? 'extra' : k));
    const POS = { C: 'Centre', LW: 'Left wing', RW: 'Right wing', D: 'Defence', LD: 'Defence', RD: 'Defence', G: 'Goaltender' };
    return '<div class="hd">' + (src ? '<img src="' + src + '" alt="">' : '<span class="nophoto"></span>') + '<div><div class="nm">' + esc(p.name) + '</div><div class="sub">#' + esc(p.number) + ' · ' + esc(POS[p.pos] || p.pos) + '</div></div>' +
      '<div class="ovr"><b>' + p.ovr + '</b><span>OVR</span></div></div><div class="bars">' +
      R.map(([n, k]) => { const x = Number(p[k]) || 0; return '<span>' + n + '</span><i><u style="width:' + Math.min(100, x / 6 * 100).toFixed(0) + '%"></u></i><em>' + x + '</em>'; }).join('') + '</div>' +
      '<div class="on">' + (on.length ? 'Plays on: ' + on.map((w) => '<span class="chip">' + esc(w) + '</span>').join('') : 'On no line') + '</div>';
  }
  /** the lines' undo list (lines.csv as it was before each change; one list a league) */
  function lnUndo() { if (LN.undoL !== S.L) { LN.undoL = S.L; LN.undo = []; } return LN.undo; }
  const lnNow = () => NL.files(S.L)['lines.csv'];
  const lnSaved = () => (S.saved ? S.saved.get('lines.csv') : NL.files(S.L)['lines.csv']);
  const lnText = (v) => (typeof v === 'string' ? v : new TextDecoder().decode(v));
  const lnChanged = () => { const a = lnNow(), b = lnSaved(); return a !== b && (a == null || b == null || lnText(a) !== lnText(b)); };
  /** lines.csv back to some text (undefined: no file) */
  function lnSet(v) {
    if (v === undefined) NL.dropFile(S.L, 'lines.csv');
    else { S.L.raw.set('lines.csv', v); S.L.tables.delete('lines.csv'); S.L.dirty.delete('lines.csv'); }
  }
  function lineUndo() { const u = lnUndo(); if (!u.length) return; const v = u.pop(); LN.sel = null; LN.pick = ''; edit(() => lnSet(v), true); }
  function lineReset() { if (!lnChanged()) return; lnUndo().push(lnNow()); LN.sel = null; LN.pick = ''; edit(() => lnSet(lnSaved()), true); }
  function lineAssign(ln, ls, num) {
    const a = S.team; LN.pick = '';
    const u = lnUndo(); u.push(lnNow()); if (u.length > 200) u.shift();
    edit(() => {
      if (ln === 'G*') { const { rows } = NL.linesOf(S.L, a); for (const r of LN_G) if (rows[r]) NL.setLine(S.L, a, r, 'G', num); }
      else NL.setLine(S.L, a, ln, ls, num);
    }, true);
  }
  function paneJerseys(a) {
    const pals = NL.palettes(S.L, a), pc = NL.rowsOf(S.L, 'pcjerseys.csv', a).length;
    const rgb = (w) => 'rgb(' + [w & 15, (w >> 4) & 15, (w >> 8) & 15].map((v) => Math.round(v * 255 / 14)).join(',') + ')';
    const list = pals.map((p) => '<div class="lg-pal"><b>' + esc(p.palette) + '</b><input data-palname="' + esc(p.palette) + '" value="' + esc(p.name) + '" maxlength="' + NL.JERSEY_NAME_MAX + '" placeholder="Name (Hometown Remix …)" spellcheck="false" title="The jersey\'s name: the ROM\'s jersey pick and the game\'s menus show it (at most ' + NL.JERSEY_NAME_MAX + ' letters)"><span class="lg-sws">' +
      p.words.map((w) => '<i style="background:' + rgb(w) + '"></i>').join('') + '</span></div>').join('');
    return '<p class="muted">colours.csv: ' + pals.length + ' palettes · pcjerseys.csv: ' + pc + ' PC jerseys. A palette not given is the art team\'s (' + esc(NL.field(S.L, a, 'art') || a) + ').</p>' +
      (list || '<p class="muted">None of its own.</p>') +
      '<div class="lg-btns"><button type="button" class="ghost-btn" data-editjerseys>Edit jerseys on the sprites…</button></div>' +
      '<p class="muted">Opens League jerseys with this league: PC and Genesis colours, the crest, on NHL 95 PC\'s and NHL 94\'s sprites. What you change there comes back here.</p>' +
      '<p class="muted">PC-style jerseys on a real cartridge (which templates the ROM carries, what each jersey falls back to): the PC player sprites row on the <a href="mods.html">Build ROM</a> page. It knows how many templates fit once the ROM\'s mods and sizes are picked there.</p>';
  }
  // ---- player photos: one full-colour picture in, the cartridge's grey, the Genesis colour and the full colour out ----
  function panePhotos(a) {
    const ps = NL.people(S.L, 'goalies.csv', a).map((p) => Object.assign(p, { pos: 'G' })).concat(NL.people(S.L, 'players.csv', a));
    const n = NL.pictures(S.L, a).length;
    const have = { grey: 0, full: 0 };
    for (const p of ps) { const pic = NL.pictureOf(S.L, a, p.number); if (pic && S.L.raw.has('art/photos/' + pic + '.png')) have.grey++; if (pic && S.L.raw.has('art/photos/full/' + pic + '.png')) have.full++; }
    const img = (path, t) => { const u = art(path); return '<td class="lg-ph">' + (u ? '<img src="' + u + '" alt="" title="' + esc(t + ': ' + path) + '">' : '<span class="muted">—</span>') + '</td>'; };
    const row = (p) => {
      const pic = NL.pictureOf(S.L, a, p.number), own = pic && !/^(Card|NoPic)/.test(pic);
      // (the cartridge's own pictures, CardMarioLemieux and NoPicSkater1, are shown where the league has them: one made from a ROM does)
      return '<tr data-num="' + esc(p.number) + '" data-name="' + esc(p.name) + '"><td>' + esc(p.pos) + '</td><td>' + esc(p.number) + '</td><td>' + esc(p.name) + (pic && !own ? '<br><span class="muted">' + (/^NoPic/.test(pic) ? 'the cartridge\'s blank card' : 'the cartridge\'s own photo') + '</span>' : '') + '</td>' +
        (pic ? img('art/photos/' + pic + '.png', 'Grey') + img('art/photos/cart/' + pic + '.png', '15 colours') + img('art/photos/colour/' + pic + '.png', 'Reduced colours') + img('art/photos/full48/' + pic + '.png', 'Full colour') + img('art/photos/full/' + pic + '.png', 'Master') : '<td></td><td></td><td></td><td></td><td></td>') +
        '<td><input data-picname value="' + esc(pic) + '" maxlength="31" spellcheck="false" placeholder="(no photo)"></td>' +
        '<td class="lg-rowbtns"><button type="button" class="ghost-btn" data-photo' + (window.NhlPhotoDerive ? ' title="A full-colour picture of him: makes all five"' : ' disabled title="Coming: the photo converter the games use is being finished"') + '>Photo…</button>' +
        (pic ? '<button type="button" class="ghost-btn" data-nophoto title="No photo: the cartridge\'s blank card">×</button>' : '') + '</td></tr>';
    };
    return '<p class="muted">' + n + ' of 32 photos used. <b>Photo…</b> makes all five from one picture; hover a heading to see where each one shows.</p>' +
      (have.full < ps.length && have.grey ? '<p class="muted">' + (have.grey - have.full) + ' have no full-colour photo (a ROM keeps only the grey ones). <b>Photo…</b> gives a player one.</p>' : '') +
      '<div class="lg-tablewrap"><table class="lg-table lg-photos"><thead><tr><th>Pos</th><th>#</th><th>Name</th>' +
      [['Grey', ['cart', 'port'], 'art/photos/NAME.png, 48 x 48 in the cartridge\'s 8 greys: every ROM, and the native port with Colour player photos off. A name such as CardMarioLemieux or NoPicSkater1 is one of the cartridge\'s own pictures'],
        ['15 colours', ['cart', 'port'], 'art/photos/cart/NAME.png: one palette line\'s 15 colours, dithered, as a real cartridge can show it: the colour cards ROM mod, and the native port\'s Colour player photos: cartridge colours'],
        ['Reduced colours', ['port'], 'art/photos/colour/NAME.png: the grey photo\'s 8 greys with the picture\'s colour laid on them. The native port\'s Colour player photos: Genesis colours. More colours than a real cartridge can show in one photo'],
        ['Full colour', ['port'], 'art/photos/full48/NAME.png: the master at the game\'s size, 48 x 48, every colour kept. The native port\'s Colour player photos: full colour'],
        ['Master', [], 'art/photos/full/NAME.png: the master picture (96 x 96), cut out on a 1990s studio backdrop; every other one is made from it. Not shown in a game itself']].map(([t, w, tip]) => '<th title="' + esc(tip) + '">' + t + pills(w) + '</th>').join('') +
      '<th>Photo name</th><th></th></tr></thead><tbody>' +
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
    NL.setArt(S.L, 'art/photos/full48/' + name + '.png', out.full48);
    NL.setArt(S.L, 'art/photos/colour/' + name + '.png', out.colour);
    NL.setArt(S.L, 'art/photos/cart/' + name + '.png', out.cart);
    NL.setArt(S.L, 'art/photos/' + name + '.png', out.grey);
    NL.setPicture(S.L, a, num, name);
    status(who + ': photo ' + name + ' made from ' + f.name + ' (grey, 15 colours, reduced colours, full colour at game size, master)');
  }

  // ---- centre ice: one picture in, every look the game has out ----
  // (each look named as the Game page's options name it; the files as docs/ROSTERS.md of the native port lists them)
  const ICE_LOOKS = [
    { key: 'cart', where: ['cart', 'port'], file: 'art/ice/', title: 'Cartridge', option: 'Centre ice logo: Cartridge', size: '48 x 32, the home jersey\'s 16 colours',
      note: 'The cartridge\'s own centre ice size. Made from the team logo below, in the home palette of colours.csv.' },
    { key: 'realistic', where: ['cart'], file: 'art/ice/realistic/', title: 'Realistic (cartridge)', option: 'ROM: Centre ice crest = Realistic', size: '128 x 96, the home jersey\'s 16 colours',
      note: 'The team\'s real centre ice logo at the game\'s circle size, in cartridge pixels, inside the game\'s own ring and red line, no arena text. Made by the automatic converter (Centre ice tab above, Apply; or node tools/ice-full.js --realistic LEAGUE).' },
    { key: 'full', where: ['cart'], file: 'art/ice/full/', title: 'Realistic + arena text (cartridge)', option: 'ROM: Centre ice crest = Realistic + text', size: '128 x 96, the home jersey\'s 16 colours (+ the rink\'s for its red line)',
      note: 'Realistic with the arena text in cartridge pixels, made from the two pictures below by the automatic converter (Centre ice tab above, Apply; or node tools/ice-full.js LEAGUE). The jersey\'s colours first; where the jersey has no red the line stops at the logo.' },
    { key: 'real', where: ['port'], file: 'art/ice/rgba/', title: 'Realistic', option: 'Centre ice logo: Realistic', size: '116 x 94, full colour',
      note: 'The centre ice as the team paints it, in full colour, round the game\'s own faceoff circle (84 x 68).' },
    { key: 'text', where: ['port'], file: 'art/ice/text/', title: 'Realistic + arena text', option: 'Centre ice logo: Realistic, Centre ice arena text: On', size: '116 x 94, over Realistic',
      note: 'The arena\'s name and marks round the centre ice, drawn over Realistic. Shown here together.' },
    { key: 'line', where: ['port'], file: 'art/ice/line/', title: 'Red line', option: 'Centre red line: Realistic', size: 'up to 256 x 6', note: 'The season\'s centre red line, through the logo.' },
    { key: 'crest', where: ['edit'], file: 'art/logos/crest/', title: 'Team logo for the centre ice', option: '(makes Cartridge)', size: '48 x 32, full colour',
      note: 'The logo the Cartridge look is made from. Change the home colours and press Remake Cartridge.' }
  ];
  // the other centre ice folders a league may hold (docs/ART.md of the master leagues): what each is and where it shows.
  // 'extra' = kept in the league, neither the cartridge nor the native port draws it yet.
  const ICE_OTHER = [
    ['art/ice/turned/', 'Cartridge, turned as arena', ['cart', 'port'], '48 x 32, the home jersey\'s 16 colours', 'The logo turned the way the team\'s arena paints it. ROM: Centre ice crest = Turned as arena.', 1],
    ['art/ice/own/upright/', 'Cartridge, upright in logo colours', ['extra'], '48 x 32, the logo\'s own colours', 'Each pixel one flat logo colour on the cartridge\'s colour steps.', 1],
    ['art/ice/own/turned/', 'Cartridge, turned in logo colours', ['extra'], '48 x 32, the logo\'s own colours', 'Turned as the arena paints it, in the logo\'s own colours.', 1],
    ['art/ice/own/full/', 'Cartridge, full circle with arena text', ['extra'], '116 x 94, the logo\'s own colours', 'Realistic + arena text in the logo\'s own colours (an older study). The cartridge draws art/ice/full instead.', 1],
    ['art/ice/own/fullbig/', 'Cartridge pixels, full circle to scale', ['extra'], '164 x 130', 'A true 30 ft circle for a bigger rink. Too many tiles for the cartridge.', 1],
    ['art/ice/big/text/', 'Arena text, to scale', ['extra'], '164 x 130', 'Drawn over the to-scale circle.', 0],
    ['art/ice/big/', 'Realistic, to scale', ['extra'], '164 x 130, full colour', 'A true 30 ft circle for a bigger rink.', 0]
  ];
  const iceOther = (p) => { const o = ICE_OTHER.find((x) => p.startsWith(x[0]) && !p.slice(x[0].length).includes('/'));
    return o ? { title: o[1], where: o[2], size: o[3], note: o[4], px: o[5] } : { title: 'Other picture', where: ['extra'], size: '', note: '', px: 0 }; };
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
        '<div><b>' + esc(l.title) + '</b> ' + pills(l.where) + ' <span class="muted">' + esc(l.option) + '</span><br><span class="mono muted">' + esc(path) + '</span> · <span class="muted">' + esc(l.size) + '</span>' +
        '<p class="muted">' + esc(l.note) + (mine ? '' : ' This team has none: ' + (l.key === 'cart' ? 'it shows its art team\'s.' : 'the game shows the cartridge\'s look here.')) + '</p>' +
        '<div class="lg-btns"><button type="button" class="ghost-btn" data-icefile="' + esc(path) + '">Replace with a PNG…</button>' +
        (mine ? '<button type="button" class="ghost-btn" data-icedrop="' + esc(path) + '">Remove</button>' : '') +
        (l.key === 'cart' && has('art/logos/crest/' + a + '.png') ? iceMethodPick() + '<button type="button" class="ghost-btn" data-iceremake>Remake from the team logo</button>' : '') + '</div></div></div>';
    };
    return '<div class="lg-icestart"><h3>Start from one picture</h3>' +
      '<div class="lg-icepick"><button type="button" class="ghost-btn" data-icemake="logo">Team logo…</button><span class="muted">PNG or SVG with a clear background. Makes <b>Cartridge</b>' +
      (home ? '' : ' (needs a home palette in colours.csv: it has none of its own yet, so only the logo is kept)') + '.</span></div>' +
      '<div class="lg-icepick"><button type="button" class="ghost-btn" data-icemake="arena">Arena\'s centre ice…</button><span class="muted">A square picture, top down, the red line running up and down. ' +
      'Makes <b>Realistic + arena text</b> as one picture (the ice made clear): with it, Realistic shows the text whether Centre ice arena text is on or off.</span></div>' +
      '<p class="muted">Only care about one look? Give the one picture for it. Every look the team has no picture for shows the cartridge\'s.</p></div>' +
      ICE_LOOKS.map(card).join('') +
      (others.length ? '<h3>Other centre ice pictures</h3>' + others.map((p) => { const o = iceOther(p); return '<div class="lg-ice"><div class="lg-icepic">' + iceImg(p, o.px ? 'lg-px' : '') + '</div><div><b>' + esc(o.title) + '</b> ' + pills(o.where) +
        '<br><span class="mono muted">' + esc(p) + '</span>' + (o.size ? ' · <span class="muted">' + esc(o.size) + '</span>' : '') + (o.note ? '<p class="muted">' + esc(o.note) + '</p>' : '') + '<div class="lg-btns">' +
        '<button type="button" class="ghost-btn" data-icefile="' + esc(p) + '">Replace with a PNG…</button><button type="button" class="ghost-btn" data-icedrop="' + esc(p) + '">Remove</button></div></div></div>'; }).join('') : '');
  }
  /** a picture file's pixels: { rgba, w, h } (an SVG drawn at 512 on its long side) */
  async function readPicture(file, svgSize = 512) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      let w = img.naturalWidth || 512, h = img.naturalHeight || 512;
      if (/svg/i.test(file.type) || /\.svg$/i.test(file.name)) { const k = svgSize / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
      return { rgba: g.getImageData(0, 0, w, h).data, w, h };
    } finally { URL.revokeObjectURL(url); }
  }
  /** an SVG logo given for a team kept as its original (art/logos/source/TEAM.svg, listed in sources.csv: tools/league-logos.py
   *  makes the team's logo pictures from it), so later pictures start from the real logo, not from a small picture of it */
  async function keepOriginal(a, file) {
    const path = 'art/logos/source/' + a + '.svg', list = 'art/logos/source/sources.csv';
    NL.setArt(S.L, path, new Uint8Array(await file.arrayBuffer()));
    const old = S.L.raw.get(list), txt = old == null ? 'file,team,kind,url,turned_from,pictures,note\n' : (typeof old === 'string' ? old : new TextDecoder().decode(old));
    const lines = txt.replace(/\n?$/, '\n').split('\n').filter((l) => l && !l.startsWith(a + '.svg,'));
    lines.push(a + '.svg,' + a + ',logo,,,,"given in the League editor (' + file.name.replace(/"/g, '') + ')"');
    S.L.raw.set(list, lines.join('\n') + '\n');
  }
  // (the Cartridge crest's drawing method and the team-colour step, lib/crest-methods.js; Abdul 2026-12-14 10:19 PM)
  const ICE_METHODS = [['blend', 'Blend (anti-aliased)'], ['M1', 'M1 snap'], ['M3', 'M3 error diffusion'], ['M4', 'M4 ordered dither'],
    ['M5', 'M5 majority'], ['M6', 'M6 point + details'], ['M7', 'M7 2x then majority'], ['pixel', 'Pixel (flat, 1.121)']];
  const iceMethod = () => localStorage.getItem('nhl9x-ice-method') || 'blend';
  const iceNormalize = () => localStorage.getItem('nhl9x-ice-normalize') === '1';
  function iceMethodPick() {
    return '<select data-icemethod title="How the logo is drawn in 48 x 32">' + ICE_METHODS.map(([k, t]) => '<option value="' + k + '"' + (k === iceMethod() ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select>' +
      '<label class="muted" title="Each logo colour first becomes the home colour it gets, so faded or off-team shades come out in the team\'s own colours"><input type="checkbox" data-icenorm' + (iceNormalize() ? ' checked' : '') + '> Team colours first</label>';
  }
  function remakeCart(a) {
    const home = NL.palettes(S.L, a).find((p) => p.palette === 'home');
    const crest = S.L.raw.get('art/logos/crest/' + a + '.png');
    if (!home || !S.crestPix || S.crestPix.team !== a) return false;
    // (lib/crest-convert.js, Abdul 2026-12-14: from the logo's original when the league has it (art/logos/source/TEAM.svg),
    // else from the 48 x 32 crest; the old nearest-colour way (LA.cartridgeIce) only without the converter)
    // (lib/crest-methods.js, Abdul 2026-12-14 10:19 PM: the method picked beside the button, Blend by default, and the
    // team-colour step when ticked)
    const CM = window.NhlCrestMethods, words = home.words.slice(0, 16);
    const big = S.crestPix.big ? CM && CM.layout(S.crestPix.big, 8) : { w: LA.CREST_W, h: LA.CREST_H, rgba: S.crestPix.rgba };
    const ice = CM ? CM.render(big, words, { method: iceMethod(), normalize: iceNormalize() }) : LA.cartridgeIce(S.crestPix.rgba, home.words);
    NL.setArt(S.L, 'art/ice/' + a + '.png', LA.encodePng8(ice));
    return !!crest;
  }
  async function crestPixels(a) {
    const bytes = S.L.raw.get('art/logos/crest/' + a + '.png'); if (!bytes) return null;
    const p = await readPicture(new File([bytes], a + '.png', { type: 'image/png' }));
    S.crestPix = { team: a, rgba: LA.fitRgba(p.rgba, p.w, p.h, LA.CREST_W, LA.CREST_H) };
    const svg = S.L.raw.get('art/logos/source/' + a + '.svg');
    if (svg) try { S.crestPix.big = await readPicture(new File([svg], a + '.svg', { type: 'image/svg+xml' }), 1024); } catch (e) { /* the crest then */ }
    return S.crestPix;
  }
  async function iceMake(kind) {
    const a = S.team, f = await pickFile('image/png,image/svg+xml,image/jpeg,image/webp'); if (!f) return;
    const p = await readPicture(f);
    if (kind === 'logo') {
      if (/svg/i.test(f.type) || /\.svg$/i.test(f.name)) await keepOriginal(a, f);
      const crest = LA.crestFromLogo(p.rgba, p.w, p.h);
      NL.setArt(S.L, 'art/logos/crest/' + a + '.png', LA.encodePngRgba(LA.CREST_W, LA.CREST_H, crest));
      S.crestPix = { team: a, rgba: crest, big: p };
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
      'The templates the ROM carries and every jersey\'s fallback: the PC player sprites row on the <a href="mods.html">Build ROM</a> page.</p>';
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
      row('Tied after regulation', '<select data-fmt="overtime">' + opt('tie', f.overtime, 'A 10:00 overtime, then a tie: a point each (the cartridge\'s)') + opt('tie-otl', f.overtime, 'A 5:00 overtime, then a tie: a tie or an overtime loss is a point (1999-2005)') + opt('shootout', f.overtime, 'A 5:00 overtime, then a shootout: a loss in either is a point') + '</select>',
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
      '<h3 class="lg-fh">Comes with the roster</h3>' +
      row('Rink markings', '<select data-fmt="rink">' + opt('', (f.rules || {}).rink || '', 'The player\'s choice') + opt('cartridge', (f.rules || {}).rink, 'Cartridge: dotted lines') + opt('solid', (f.rules || {}).rink, 'Solid lines') + opt('modern', (f.rules || {}).rink, 'Modern: today\'s end zones') + '</select>', 'the ROM\'s rink-solid / rink-modern mods; the native port\'s Rink lines on League\'s') +
      row('Arena rinks', '<select data-fmt="arenas">' + opt('', (f.rules || {}).arenas == null ? '' : String(f.rules.arenas), 'The player\'s choice') + opt('0', (f.rules || {}).arenas == null ? '' : String(f.rules.arenas), 'Off: every team on the cartridge\'s rink') + opt('1', (f.rules || {}).arenas == null ? '' : String(f.rules.arenas), 'On: Boston Garden, the Aud and Chicago Stadium shorter') + '</select>', 'the ROM\'s arenas mod') +
      row('Forward lines', '<select data-fmt="lines">' + opt('', (f.rules || {}).lines ? String(f.rules.lines) : '', 'The player\'s choice') + opt('3', (f.rules || {}).lines ? String(f.rules.lines) : '', '3 lines (the cartridge\'s)') + opt('4', (f.rules || {}).lines ? String(f.rules.lines) : '', '4 lines (NHL 95 PC\'s)') + '</select>', 'the ROM\'s fourlines mod') +
      row('Overtime skaters', '<select data-fmt="otskaters">' + opt('', (f.rules || {}).overtime_skaters ? String(f.rules.overtime_skaters) : '', '5 on 5 (the cartridge\'s)') + opt('4', (f.rules || {}).overtime_skaters ? String(f.rules.overtime_skaters) : '', '4 on 4') + opt('3', (f.rules || {}).overtime_skaters ? String(f.rules.overtime_skaters) : '', '3 on 3 (today\'s NHL)') + '</select>', 'regular season and exhibition overtime; playoffs stay 5 on 5 (the ROM\'s nose4webovertime)') +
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
  // the league's cartridge (mods, sizes, the PC-style jerseys' templates and fallbacks) is set up on the Build ROM page
  // (mods.html, 2026-12-11: one build page); the tab bar's Build ROM link opens it, with this league when it is one of Studio's
  let romData = null;   // (the ROM mods list: the usage bar's ROM map)
  fetch('lib/rom-mods.json').then((r) => r.json()).then((d) => { romData = d; }).catch(() => {});
  function buildRomLink(demo) { const a = $('lg-buildrom'); if (a) a.href = 'mods.html' + (demo ? '?league=studio:' + encodeURIComponent(demo) : ''); }
  // the Lines page needs room: below LN_WIDE pixels for the page, the rules panel folds to its rail (not kept: it comes back on other tabs)
  let autoFold = () => {};
  const LN_WIDE = 1300;
  function renderPane() {
    document.querySelectorAll('[data-lgtab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.lgtab === S.sub)));
    const box = $('lg-pane');
    if (!S.L) return;
    const a = S.team;
    if (S.sub === 'pcs') S.sub = 'league';   // (the old Mods (ROM) tab: on the Build ROM page now)
    const leagueWide = ['league', 'format', 'divisions', 'schedule', 'playoffs'].includes(S.sub);
    if (!a && !leagueWide) { box.innerHTML = '<p class="lg-empty">No team selected.</p>'; return; }
    const head = leagueWide ? '' : '<h2>' + esc(a) + ' <span class="muted">' + esc(NL.field(S.L, a, 'city')) + ' ' + esc(NL.field(S.L, a, 'nickname')) + '</span></h2>';
    autoFold();
    if (S.sub === 'ice') {
      box.innerHTML = paneSaveBar(S.sub) + head + '<div id="lg-genice"></div>' + paneIce(a);
      if (window.NhlGenIceImport) window.NhlGenIceImport.mount($('lg-genice'));
      pushUsage();
      return;
    }
    box.innerHTML = paneSaveBar(S.sub) + head + ({ team: paneTeam, players: (x) => panePeople(x, 'players.csv'), goalies: (x) => panePeople(x, 'goalies.csv'),
      lines: paneLines, jerseys: paneJerseys, photos: panePhotos, ice: paneIce, league: paneLeague, format: paneFormat, divisions: paneDivisions, schedule: paneSchedule, playoffs: panePlayoffs })[S.sub](a);
    pushUsage();
  }

  function pushUsage() {
    if (!window.NhlRomUsageBar || !window.NhlLeagueRomUsage) return;
    const L = S.L;
    let ini = ''; if (L) { const raw = NL.files(L)['rosters.ini']; ini = raw == null ? '' : typeof raw === 'string' ? raw : new TextDecoder('latin1').decode(raw); }
    const def = L && window.NhlRomMods ? window.NhlRomMods.leagueDefault(ini) : null;
    window.NhlRomUsageBar.update({
      teams: L ? NL.teams(L).length : 0,
      leagueFiles: L ? NL.files(L) : {},
      romMods: romData,
      builtMods: def ? def.mods : [],
      romMb: def ? def.mb : 4,
      romMap: window.NhlRomMods && window.NhlRomMods.romMap
    });
  }

  // ---- rules ----
  // every rule is checked for all three places a league goes; each message says where it matters
  const WHERE = { all: ['Everywhere', 'The native port and every ROM build'], cart: ['Cartridge (ROM)', 'A ROM built with this league (Build ROM, Expansion)'],
    season: ['Season mod', 'Only a ROM built with the season mod: 32 cup teams at most, divisions, a schedule'] };
  function runRules() {
    if (!S.L) return;
    const files = NL.files(S.L);
    const key = (r) => r.level + '|' + r.file + '|' + (r.line || '') + '|' + r.text;
    const port = RU.checkLeague(files, { cartridge: false, season: false }), cart = RU.checkLeague(files, { cartridge: true, season: false }), season = RU.checkLeague(files, { cartridge: true, season: true });
    const seen = new Set();
    S.report = [];
    for (const [list, where] of [[port, 'all'], [cart, 'cart'], [season, 'season']]) for (const r of list) { const k = key(r); if (!seen.has(k)) { seen.add(k); S.report.push(Object.assign({ where }, r)); } }
    S.fixes = window.LeagueFix ? window.LeagueFix.findFixes(files) : [];
    // (a cartridge leaving out what only the native port shows is a fact, not a fault: kept apart, folded)
    const leftOut = S.report.filter((r) => r.level !== 'error' && /not on the cartridge/.test(r.text));
    const main = S.report.filter((r) => !leftOut.includes(r));
    const broken = (w) => main.filter((r) => r.level === 'error' && (r.where === w)).length;
    // (the season mod's own rules are not counted as broken: a league needs them only for a ROM with that mod)
    const errs = main.filter((r) => r.level === 'error' && r.where !== 'season').length, warns = main.filter((r) => r.level !== 'error').length;
    $('lg-rules-sum').textContent = (errs ? errs + ' broken · ' + warns + ' notes' : 'all kept' + (warns ? ' · ' + warns + ' notes' : '')) + (broken('season') ? ' · season mod: ' + broken('season') : '') + (S.fixes.length ? ' · ' + S.fixes.length + ' to fix' : '');
    $('lg-rules-sum').className = errs ? 'lg-err' : 'muted';
    $('lg-rail-sum').textContent = errs ? errs : ''; $('lg-rail-sum').title = errs ? errs + ' broken' : '';
    const port0 = broken('all'), cart0 = port0 + broken('cart'), season0 = cart0 + broken('season');
    const chip = (label, n, tip, soft) => '<span class="lg-where ' + (n ? (soft ? 'soft' : 'bad') : 'ok') + '" title="' + esc(tip) + '">' + esc(label) + ' ' + (n ? n + ' broken' : '✓') + '</span>';
    const noSeason = !files['schedule.csv'] || !files['divisions.csv'];
    const where = '<div class="lg-wheres">' + chip('Native port', port0, 'The Genesis native port') + chip('Cartridge (ROM)', cart0, WHERE.cart[1]) + chip('Season mod', season0, WHERE.season[1], true) + '</div>' +
      (broken('season') && noSeason ? '<div class="lg-btns"><button type="button" class="ghost-btn" data-makeseason title="divisions.csv from the conferences (Format tab) and an 82-game schedule.csv (Schedule tab): what the season mod plays">Make the season (divisions and schedule)</button></div>' : '');
    // what a button mends (lib/league-fix.js, the ROM build's league:check --fix): the cause, how many places, a few of them
    const fixes = S.fixes.length ? '<div class="lg-fixes"><div class="lg-fixhead"><b>Can be fixed</b> <span class="muted">what spreadsheets and hand edits do to the files; nothing you meant is lost</span>' +
      (S.fixes.length > 1 ? '<button type="button" class="ghost-btn" data-fixall>Fix all ' + S.fixes.length + '</button>' : '') + '</div>' +
      S.fixes.map((f) => '<details class="lg-fix"><summary><b>' + esc(f.title) + '</b> <span class="muted">' + f.count + '</span><button type="button" class="ghost-btn" data-fix="' + f.id + '">Fix</button></summary>' +
        '<p class="muted">' + esc(f.about) + '</p><ul>' + f.examples.map((e) => '<li class="mono">' + esc(e) + '</li>').join('') + (f.count > f.examples.length ? '<li class="muted">and ' + (f.count - f.examples.length) + ' more</li>' : '') + '</ul></details>').join('') + '</div>' : '';
    // the report by cause: one heading a kind of message (its values masked), its places under it
    const msg = (r) => '<div class="lg-msg ' + r.level + '"' + (/^([A-Z0-9]{1,3})\b/.test(r.text) ? ' data-abbr="' + /^([A-Z0-9]{1,3})\b/.exec(r.text)[1] + '"' : '') + '><b>' +
      (r.level === 'error' ? 'Broken' : 'Note') + '</b>' + (r.where !== 'all' ? ' <span class="lg-pill ' + r.where + '" title="' + esc(WHERE[r.where][1]) + '">' + esc(WHERE[r.where][0]) + '</span>' : '') +
      ' <span class="mono">' + esc(r.file) + (r.line ? ':' + r.line : '') + '</span> ' + esc(r.text) + '</div>';
    const groups = new Map();
    for (const r of main) {
      const tail = r.text.replace(/^.*: (?=[^:]*$)/, '').replace(/\d+/g, '#').replace(/\b[A-Z][A-Z0-9]{0,2}\b/g, '…');
      const k = r.level + '|' + r.where + '|' + r.file + '|' + tail;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const report = [...groups.values()].map((g) => g.length < 3 ? g.map(msg).join('')
      : '<details class="lg-group ' + g[0].level + '"><summary>' + msg(g[0]).replace(/^<div[^>]*>/, '').replace(/<\/div>$/, '') + ' <span class="lg-more">and ' + (g.length - 1) + ' more like it</span></summary>' + g.slice(1).map(msg).join('') + '</details>').join('');
    const out = leftOut.length ? '<details class="lg-leftout"><summary>What a cartridge leaves out <span class="muted">' + leftOut.length + '</span></summary><p class="muted">Art and files only the native port shows. A ROM built from this league leaves them out; nothing to fix.</p>' +
      leftOut.map((r) => '<div class="lg-msg info"><span class="mono">' + esc(r.file) + '</span> ' + esc(r.text.replace(/^[^:]*not on the cartridge: /, '')) + '</div>').join('') + '</details>' : '';
    $('lg-report').innerHTML = where + fixes + (main.length ? report : '<p class="lg-ok">Every rule kept, for the native port and a ROM' + (noSeason ? '' : ' with the season mod') + '.</p>') + out +
      '<p class="muted">The ROM build and the native port check again what only a build shows (each picture\'s colours, the ROM\'s size).</p>';
    renderList();
  }
  /** make fixes (ids; none: all found) in the open league: it opens again from the mended files, the editor's place kept */
  function fixFiles(ids) {
    const { files, done } = window.LeagueFix.fixLeague(NL.files(S.L), ids);
    if (!done.length) return;
    const team = S.team, sub = S.sub, root = S.L.root;
    const L = NL.open(files); if (root && !L.root) L.root = root;
    S.L = L;
    buildRomLink('');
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
  // the jersey's name, on the jersey editor beside the jersey it is for (its PC-style fallback is on the Build ROM page)
  document.addEventListener('rset:jersey', (ev) => {
    const { box, team, jersey } = ev.detail;
    if (!S.L) { box.innerHTML = ''; return; }
    const own = NL.palettes(S.L, team).some((p) => p.palette.toLowerCase() === String(jersey).toLowerCase());
    const named = '<label class="lg-fb"><b>Name</b><input data-rjname value="' + esc(NL.jerseyTitle(S.L, team, jersey)) + '" maxlength="' + NL.JERSEY_NAME_MAX + '" placeholder="' + (own ? 'Hometown Remix …' : 'its colours first') + '"' + (own ? '' : ' disabled') + ' spellcheck="false"></label>' +
      '<p class="muted">' + (own ? 'colours.csv\'s name: the ROM\'s jersey pick and the game\'s menus show it (at most ' + NL.JERSEY_NAME_MAX + ' letters).' : 'It wears its art team\'s colours: edit them to give it a name.') + '</p>';
    const nameWire = () => { const i = box.querySelector('[data-rjname]'); if (i) i.addEventListener('change', guard(async (e) => { const v = NL.setJerseyTitle(S.L, team, jersey, e.target.value); e.target.value = v; changed(false); status(team + ' ' + jersey + ': ' + (v ? 'named ' + v : 'no name')); })); };
    if (!/^(home|away)$/i.test(jersey)) { box.innerHTML = named; nameWire(); return; }
    box.innerHTML = named + (/^home$/i.test(jersey) && S.L.raw.has('art/logos/crest/' + team + '.png') ? '<p class="muted">Its centre ice (Cartridge) is made again in the new home colours from the team logo when you go back or save.</p>' : '');
    nameWire();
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
        load(await readDir(h), h.name, h, 'folder'); S.L.root = h.name;
      } else { $('lg-folder').value = ''; $('lg-folder').click(); }
    }));
    $('lg-folder').addEventListener('change', guard(async (e) => { if (e.target.files.length) load(await readList(e.target.files), null, null, 'folder'); }));
    $('lg-open-zip').addEventListener('click', () => { $('lg-zip').value = ''; $('lg-zip').click(); });
    $('lg-zip').addEventListener('change', guard(async (e) => {
      const f = e.target.files[0]; if (!f) return; if (S.L && S.dirty && !confirmLeave()) return;
      load(await unzip(await f.arrayBuffer()), f.name, null, 'zip'); if (!S.L.root) S.L.root = f.name.replace(/\.zip$/i, '');
    }));
    // the side panels: hidden to a rail at the page's edge, open again on hover (a peek) or kept open with a click
    const main = $('league-main'), FOLD = 'nhl9x-league-fold';
    // (and wider or narrower: a drag on their inner edge, pane-resize.js)
    if (window.PaneResize) window.PaneResize.attach(main, 'nhl9x-league-cols', [
      { pane: $('lg-left'), side: 'right', prop: '--lg-c1', min: 180, max: 560 },
      { pane: $('lg-right'), side: 'left', prop: '--lg-c3', min: 220, max: 760 }
    ]);
    const folds = (() => { try { return JSON.parse(localStorage.getItem(FOLD)) || {}; } catch (e) { return {}; } })();
    // autoRight: the Lines page folds the rules by itself when it lacks the room; they still peek on hover, and a click
    // on their button pops them out over the page (stickRight) until the next click
    let autoRight = false, openRight = 380, stickRight = false;
    const folded = (side) => !!folds[side] || (side === 'right' && autoRight);
    const applyFold = () => {
      main.classList.toggle('lg-fold-left', !!folds.left); main.classList.toggle('lg-fold-right', folded('right'));
      if (!autoRight) stickRight = false;
      $('lg-right').classList.toggle('lg-peek', stickRight && autoRight);
      for (const [side, what, hide, keep] of [['left', 'teams', '«', '»'], ['right', 'rules', '»', '«']]) {
        const b = main.querySelector('.lg-fold[data-fold="' + side + '"]');
        const auto = side === 'right' && autoRight && !folds.right;
        b.textContent = auto ? (stickRight ? '»' : '«') : folds[side] ? keep : hide;
        b.title = auto ? (stickRight ? 'Put the rules away again (this page folds them: it needs the room)' : 'Pop the rules out over the page (this page folds them: it needs the room; hover to peek)')
          : folds[side] ? 'Keep the ' + what + ' open' : 'Hide the ' + what + ' (hover the ' + side + ' edge to peek)';
        b.setAttribute('aria-label', b.title);
      }
    };
    autoFold = () => {
      let want = false;
      if (S.sub === 'lines' && !folds.right) {
        const pane = $('lg-pane');
        if (!autoRight) openRight = $('lg-right').getBoundingClientRect().width;
        want = pane.clientWidth - (autoRight ? openRight - 28 : 0) < LN_WIDE;   // (the room it has with the rules open)
      }
      if (want !== autoRight) { autoRight = want; applyFold(); }
    };
    window.addEventListener('resize', () => { const was = autoRight; autoFold(); if (was !== autoRight && S.sub === 'lines') renderPane(); });
    applyFold();
    main.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fold]'); if (!b) return;
      const side = b.dataset.fold;
      if (side === 'right' && autoRight && !folds.right) { stickRight = !stickRight; applyFold(); return; }
      folds[side] = !folds[side];
      try { localStorage.setItem(FOLD, JSON.stringify(folds)); } catch (err) { /* private mode */ }
      $('lg-' + side).classList.remove('lg-peek'); applyFold();
    });
    for (const side of ['left', 'right']) {
      const sec = $('lg-' + side); let t = 0;
      sec.addEventListener('mouseenter', () => { clearTimeout(t); if (folded(side)) t = setTimeout(() => sec.classList.add('lg-peek'), 120); });
      sec.addEventListener('mouseleave', () => { clearTimeout(t); if (side === 'right' && stickRight) return; t = setTimeout(() => sec.classList.remove('lg-peek'), 300); });
      sec.addEventListener('focusin', () => { if (folded(side)) sec.classList.add('lg-peek'); });
    }
    // the Open menu
    const menu = $('lg-open-menu'), mbtn = $('lg-open-btn');
    const showMenu = (on) => { menu.hidden = !on; mbtn.setAttribute('aria-expanded', String(on)); if (on) menu.querySelector('[role=menuitem]').focus(); };
    mbtn.addEventListener('click', () => showMenu(menu.hidden));
    document.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('.lg-menu')) showMenu(false); });
    menu.addEventListener('keydown', (e) => {
      const items = [...menu.querySelectorAll('[role=menuitem]')], i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { showMenu(false); mbtn.focus(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
    });
    menu.addEventListener('click', (e) => { if (e.target.closest('[role=menuitem]')) showMenu(false); });
    $('lg-open-rom').addEventListener('click', guard(openRom));
    // the demo leagues that come with Studio (leagues/ on the server): one click opens one, as a .zip would
    fetch('api/league/demos').then((r) => (r.ok ? r.json() : [])).then((list) => {
      const box = $('lg-demos'); if (!box) return;
      box.innerHTML = list.map((d) => '<button type="button" role="menuitem" data-lgdemo="' + esc(d.id) + '">' + esc(d.name) + '</button>').join('') || '<small class="muted">none here</small>';
      const openDemo = async (id, name) => {
        status('Opening ' + name + '…');
        const r = await fetch('api/league/demos/' + encodeURIComponent(id) + '.zip'); if (!r.ok) throw new Error('Could not open ' + name);
        load(await unzip(await r.arrayBuffer()), name, null, 'zip'); if (!S.L.root) S.L.root = id;
        buildRomLink(id);
      };
      box.querySelectorAll('[data-lgdemo]').forEach((b) => b.addEventListener('click', guard(async () => {
        if (S.L && S.dirty && !confirmLeave()) return;
        showMenu(false); await openDemo(b.dataset.lgdemo, b.textContent);
      })));
      // jed.html#league=ID (the Build ROM page's way back): that Studio league, open
      const want = new URLSearchParams(location.hash.slice(1)).get('league');
      const d = want && list.find((x) => x.id === want);
      if (d && !S.L) guard(() => openDemo(d.id, d.name))();
    }).catch(() => {});
    menu.querySelectorAll('[data-lgfrom]').forEach((b) => b.addEventListener('click', guard(() => openFrom(b.dataset.lgfrom, b.textContent.trim()))));
    $('lg-save').addEventListener('click', guard(() => save(null)));
    $('lg-zipout').addEventListener('click', guard(saveZip));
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
    $('lg-report').addEventListener('click', (e) => {   // (the season mod's files, made)
      if (!e.target.closest('[data-makeseason]')) return;
      edit(() => {
        if (!NL.files(S.L)['divisions.csv']) NL.divisionsFromConferences(S.L);
        let r = null;
        if (!NL.games(S.L).length) {
          const y = new Date().getFullYear(), day = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
          r = NL.makeSchedule(S.L, { start: y + '-10-07', days: day((y + 1) + '-04-15') - day(y + '-10-07') + 1, games: NL.format(S.L).games || 82, seed: 94 });
        }
        status('Season made: divisions.csv from the conferences (Divisions tab)' + (r ? ', ' + r.games + ' games in schedule.csv (Schedule tab)' : '') + '. Save to keep them.');
      });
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
    // the line editor (paneLines): pick a jersey and a player in either order, drag a player onto a jersey, right-click empties
    const lnSlot = (e) => e.target.closest && e.target.closest('.ln95-j');
    document.addEventListener('keydown', (e) => {
      if (S.sub !== 'lines' || !S.L || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || !pane.offsetParent) return;
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
      e.preventDefault(); lineUndo();
    });
    pane.addEventListener('click', (e) => {
      if (S.sub !== 'lines') return;
      if (e.target.closest('[data-lnundo]')) { lineUndo(); return; }
      if (e.target.closest('[data-lnreset]')) { lineReset(); return; }
      const j = lnSlot(e), p = e.target.closest && e.target.closest('.ln95-p');
      if (j) {
        if (LN.pick) { lineAssign(j.dataset.ln, j.dataset.ls, LN.pick); return; }
        LN.sel = LN.sel && LN.sel.ln === j.dataset.ln && LN.sel.ls === j.dataset.ls ? null : { ln: j.dataset.ln, ls: j.dataset.ls }; renderPane();
      } else if (p) {
        if (LN.sel) { const t = LN.sel; LN.sel = null; lineAssign(t.ln, t.ls, p.dataset.pnum); return; }
        LN.pick = LN.pick === p.dataset.pnum ? '' : p.dataset.pnum; renderPane();
      }
    });
    pane.addEventListener('contextmenu', (e) => { const j = S.sub === 'lines' && lnSlot(e); if (!j) return; e.preventDefault(); LN.sel = null; lineAssign(j.dataset.ln, j.dataset.ls, ''); });
    // a drag shows the player's jersey (his number, the jersey picked above), not the list's name bar: the picture is
    // made and put in the page when the button goes down, so it is drawn by the time the drag starts
    const dragShirt = (n) => {
      let img = document.getElementById('ln95-dragimg');
      if (!img) { img = document.createElement('img'); img.id = 'ln95-dragimg'; img.alt = ''; img.style.cssText = 'position:fixed;left:-1000px;top:0;width:116px;height:66px;pointer-events:none'; document.body.appendChild(img); }
      const src = LN.look ? shirtUrl(LN.look, n) : ''; if (img.getAttribute('src') !== src) img.src = src;
      return img;
    };
    pane.addEventListener('mousedown', (e) => { const d = S.sub === 'lines' && e.target.closest && e.target.closest('[data-pnum]'); if (d && d.dataset.pnum) dragShirt(d.dataset.pnum); });
    pane.addEventListener('dragstart', (e) => {
      const d = S.sub === 'lines' && e.target.closest && e.target.closest('[data-pnum]'); if (!d || !d.dataset.pnum) return;
      e.dataTransfer.setData('text/x-nhl-player', d.dataset.pnum); e.dataTransfer.effectAllowed = 'copy';
      const img = dragShirt(d.dataset.pnum);
      if (img.complete && img.naturalWidth && e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(img, 58, 33);
    });
    pane.addEventListener('dragover', (e) => { const j = S.sub === 'lines' && lnSlot(e); if (j && e.dataTransfer.types.includes('text/x-nhl-player')) { e.preventDefault(); j.classList.add('drop'); } });
    pane.addEventListener('dragleave', (e) => { const j = lnSlot(e); if (j) j.classList.remove('drop'); });
    pane.addEventListener('drop', (e) => { const j = S.sub === 'lines' && lnSlot(e), n = e.dataTransfer.getData('text/x-nhl-player'); if (!j || !n) return; e.preventDefault(); LN.sel = null; lineAssign(j.dataset.ln, j.dataset.ls, n); });
    pane.addEventListener('mouseover', (e) => {
      if (S.sub !== 'lines') return;
      const d = e.target.closest && e.target.closest('.ln95-j, .ln95-p'), n = d ? d.dataset.pnum : '';
      if (!n || n === LN.hover) return;
      LN.hover = n; const html = lineCard(S.team, n); pane.querySelectorAll('.ln95-card').forEach((c) => { c.innerHTML = html; });
    });
    pane.addEventListener('change', (e) => {
      const el = e.target, a = S.team;
      if (el.dataset.field) edit(() => { NL.setField(S.L, a, el.dataset.field, el.value.trim()); if (el.dataset.field === 'team') S.team = el.value.trim().toUpperCase(); }, true);
      else if (el.dataset.ini) edit(() => NL.setIni(S.L, el.dataset.ini, el.value.trim()), el.dataset.ini === 'name');
      else if (el.dataset.cell) {
        const tr = el.closest('tr'), file = el.closest('table').dataset.file;
        edit(() => NL.setCell(S.L, file, Number(tr.dataset.i), el.dataset.cell, el.value.trim()), el.dataset.cell === 'number');
      } else if (el.hasAttribute('data-lnjersey')) { LN.jersey = el.value; renderPane(); }
      else if (el.hasAttribute('data-icemethod')) localStorage.setItem('nhl9x-ice-method', el.value);
      else if (el.hasAttribute('data-icenorm')) localStorage.setItem('nhl9x-ice-normalize', el.checked ? '1' : '0');
      else if (el.hasAttribute('data-skin')) { const tr = el.closest('tr'); edit(() => NL.setTone(S.L, a, tr.querySelector('[data-cell=number]').value, tr.querySelector('[data-cell=name]').value, Number(el.value)), true); }
      else if (el.dataset.palname) edit(() => { const v = NL.setJerseyTitle(S.L, a, el.dataset.palname, el.value); status(a + ' ' + el.dataset.palname + ': ' + (v ? 'named ' + v : 'no name')); pushJerseys(); });
      else if (el.hasAttribute('data-picname')) edit(() => NL.setPicture(S.L, a, el.closest('tr').dataset.num, el.value));
      else if (el.dataset.div) edit(() => NL.setDivision(S.L, el.dataset.div, el.value));
      else if (el.hasAttribute('data-fmtpreset')) { if (el.value) fmtPreset(el.value); }
      else if (el.dataset.fmt || el.dataset.fmtseries != null || el.dataset.confname != null || el.dataset.divname != null) edit(() => {
        const f = NL.format(S.L), renamed = {};
        if (el.dataset.fmt === 'games') f.games = Math.max(1, Math.min(120, +el.value || 82));
        else if (el.dataset.fmt === 'division_spots') f.playoffs.division_spots = Math.max(0, Math.min(8, +el.value || 0));
        else if (el.dataset.fmt === 'division_winners_first') f.playoffs.division_winners_first = el.checked;
        else if (el.dataset.fmt === 'faceoff_dots') f.rules.faceoff_dots = el.checked ? 1 : 0;
        else if (el.dataset.fmt === 'icing') f.rules.icing = el.value;
        else if (el.dataset.fmt === 'rink') { if (el.value) f.rules.rink = el.value; else delete f.rules.rink; }
        else if (el.dataset.fmt === 'arenas') { if (el.value !== '') f.rules.arenas = +el.value; else delete f.rules.arenas; }
        else if (el.dataset.fmt === 'lines') { if (el.value) f.rules.lines = +el.value; else delete f.rules.lines; }
        else if (el.dataset.fmt === 'otskaters') { if (el.value) f.rules.overtime_skaters = +el.value; else delete f.rules.overtime_skaters; }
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
      if (b.dataset.savetab) { guard(() => save(b.dataset.savetab))(); return; }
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
      if (e.detail.to === 'tab-league') renderPane();
    });
    window.addEventListener('beforeunload', (e) => { if (S.L && S.dirty) { e.preventDefault(); e.returnValue = ''; } });
  }
  wire();
  /** League jerseys' Save: its edits into colours.csv / pcjerseys.csv, then the Jerseys tab's files written (save) */
  async function saveJerseys() {
    if (!S.L) throw new Error('No league open');
    pullJerseys();
    await save('jerseys');
    status('Saved: ' + NL.name(S.L) + '\'s jerseys (colours.csv, pcjerseys.csv)');
  }
  /** how many jersey files are changed and not saved yet (the edits already taken back from League jerseys) */
  const unsavedJerseys = () => (S.L ? unsaved().filter((p) => tabOf(p) === 'jerseys').length : 0);
  window.JedLeague = { state: S, load, pushJerseys, pullJerseys, runRules, select, unzip, saveJerseys, unsavedJerseys, changed, renderPane, pushUsage };
}());
