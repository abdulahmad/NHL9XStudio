/* Roster set jerseys tab: hand edits to the Genesis C port's modern roster sets (NHL94Genesis-C-Port
 * mods/rosters-modern/sets/<set>: colours.csv, pcjerseys.csv), exported as jerseyfixes.txt lines that the rosters scripts
 * apply (px.XX=RRGGBB: NHL 95 PC colour number 0xXX exactly; gen.N=XXXX: the cartridge's colour N). Format, part names and
 * the PC <-> Genesis copies: lib/roster-jerseys.js.
 *
 * Works like the Jerseys tab (jed.js): pick a colour (a part, a shade, a crest cell, a Genesis colour) and edit it with the
 * sliders, hex or picker; with "Click paints" on, clicking the sprite, a crest cell or a part gives it the selected colour.
 * Edit switches between the PC palette and the Genesis one; View shows PC, Genesis or both. Every opened set's copy of a
 * jersey (same team, same colours as loaded) is one entry, tagged with the seasons it is worn, and edited in lock step.
 * The built-in sets' jerseys (1992-93 cartridge, 1992-93 Sega CD, 1993-94) come from the NHL 94 ROM and NHL 95 PC's records.
 * Previews: NHL 95 PC's sprites from the game folder opened on the Jerseys tab (JedShared: the art team's record with the
 * uniform numbers in the jersey's colours, as native/pcspr.c draws them) and the NHL 94 cartridge's skaters (lib/sheet.js)
 * with the jersey's palette row. Nothing is saved anywhere but the export. */
(function () {
  'use strict';
  const R = NhlRosterJerseys, J = NhlPcJersey, X = window.JedShared;
  const $ = (id) => document.getElementById(id);
  const G94 = { record: '94', boundsAt: 2, sprites: 384634, hotlist: 672968, palette: 366884 };
  const T = {
    sets: [], classic: [], entries: [], entry: null, edits: new Map(), edit: 'pc', view: 'both',
    sel: { kind: 'part', part: 'body' }, hover: null, rom94: null, gen: null,
    pcFrame: 370, genFrame: 1, undo: [], redo: [], cell: 0
  };
  const rgb = (c) => 'rgb(' + c.map((v) => Math.round(v)).join(',') + ')';
  const hex = (c) => '#' + R.hex6(c).toLowerCase();
  const st = () => X.state;
  const cur = () => T.entries.find((e) => e.id === T.entry) || null;
  const first = (e) => e.members[0].jersey;
  /** an entry's colours now (its edits, or as loaded) */
  function now(e = cur()) { if (!T.edits.has(e.id)) T.edits.set(e.id, R.cloneColours(first(e))); return T.edits.get(e.id); }
  const orig = (e = cur()) => R.cloneColours(first(e));
  const edited = (e) => T.edits.has(e.id) && R.diffFields(orig(e), T.edits.get(e.id)) !== '';
  const paints = (e) => $('rset-paint').checked && !(e && (e.altKey || e.button === 2));

  // ---- loading ----
  async function openFolder(list) {
    const groups = new Map();
    for (const f of [...list]) {
      const rel = f.webkitRelativePath || f.name, parts = rel.split('/'), base = parts.pop().toLowerCase();
      if (!['teams.csv', 'colours.csv', 'pcjerseys.csv', 'rosters.ini'].includes(base)) continue;
      const dir = parts.join('/');
      if (!groups.has(dir)) groups.set(dir, {});
      groups.get(dir)[base] = await f.text();
    }
    const sets = [];
    for (const [dir, f] of groups) {
      if (!f['teams.csv']) continue;
      const set = R.openSet(f);
      set.label = R.setName((/name\s*=\s*(.+)/.exec(f['rosters.ini'] || '') || [])[1] || dir.split('/').pop(), set.season);
      set.order = Number((/order\s*=\s*(\d+)/.exec(f['rosters.ini'] || '') || [])[1] || 99);
      sets.push(set);
    }
    if (!sets.length) throw new Error('No roster set there: pick a folder with teams.csv, colours.csv and pcjerseys.csv (or the sets folder)');
    sets.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
    T.sets = sets; T.edits = new Map(); T.undo = []; T.redo = []; T.entry = null;
    await findRom94(); regroup();
    X.status(sets.length + ' roster set' + (sets.length > 1 ? 's' : '') + ' opened (' + sets.map((s) => s.label).join(', ') + '): ' +
      T.entries.length + ' jerseys, each once however many sets wear it');
    buildStrip(); renderAll();
  }
  /** every set: the opened folders', then the built-in seasons' the cartridge and the PC records give */
  const allSets = () => T.sets.concat(T.classic);
  /** the entries again (after a set, the ROM or the PC records came or went); ids, and so edits and undo, stay */
  function regroup() {
    T.classic = classicSets();
    T.entries = R.groupJerseys(allSets());
    if (!cur()) T.entry = T.entries.length ? T.entries[0].id : null;
  }
  /**
   * The built-in roster sets' jerseys (the game builds 1992-93's cartridge and Sega CD sets and 1993-94's from the cartridge):
   * each team's two cartridge palettes (lib/rom94.js, the port's rom94.c) and NHL 95 PC's own home and away records, the
   * record paired with the cartridge palette whose jersey colour (12) is nearest its body's lightness. Each jersey is named by
   * its cartridge palette (home, away). The Sega CD's set keeps its own jerseys (alone): it never shares an entry with the
   * cartridge's, though it starts from the same colours.
   */
  function classicSets() {
    const S = st(), rom = T.rom94;
    const pcOk = S.game === '95' && S.base && (S.files.home || S.files.away);
    if (!rom && !pcOk) return [];
    const recPc = (side, t) => {
      const f = S.files[side]; if (!pcOk || !f || t >= J.teamCount(f.file)) return null;
      const pal = J.spritePalette(f.file, t, S.base, side);
      return Array.from({ length: R.COUNT }, (_, i) => pal[R.FIRST + i].slice());
    };
    const teams = [], jerseys = [];
    R.PCN.slice(0, 26).forEach((code, t) => {
      const team = NhlRom94.letters(code);
      const gen = { home: rom ? NhlRom94.teamWords(rom, code, true) : null, away: rom ? NhlRom94.teamWords(rom, code, false) : null };
      let pc = { home: recPc('home', t), away: recPc('away', t) }, rec = { home: 'home', away: 'away' };
      if (gen.home && gen.away && pc.home && pc.away) {
        const d = (p, g) => Math.abs(R.lum(p[R.BODY - R.FIRST]) - R.lum(R.genRgb(g[12])));
        if (d(pc.home, gen.away) + d(pc.away, gen.home) < d(pc.home, gen.home) + d(pc.away, gen.away)) {
          pc = { home: pc.away, away: pc.home }; rec = { home: 'away', away: 'home' };
        }
      }
      if (!gen.home && !gen.away && !pc.home && !pc.away) return;
      teams.push({ team, art: code });
      for (const side of ['home', 'away']) {
        if (!gen[side] && !pc[side]) continue;
        jerseys.push({ key: team + ' ' + side, team, jersey: side, name: '', art: code, record: rec[side], pc: pc[side], gen: gen[side] });
      }
    });
    return R.CLASSIC.map(([season, label]) => ({
      season, label, order: -1, classic: true, alone: season === '1992-93-segacd', teams,
      jerseys: jerseys.map((j) => Object.assign({}, j, { pc: j.pc && j.pc.map((c) => c.slice()), gen: j.gen && j.gen.slice() }))
    }));
  }
  async function tryRom94(bytes, name) {
    const rom = NhlRom94.open(bytes);
    T.gen = Nhl92Sheet.parseSheet(rom.data, G94); T.rom94 = rom;
    $('rset-rom94-note').textContent = 'retail' + (name ? ' · ' + name : '');
  }
  async function findRom94() {
    if (T.rom94) return;
    const S = st();
    if (S.sources && S.sources.kind === 'local') {
      for (const [rel, bytes] of S.sources.map) {
        if (bytes.length !== 0x100000 && bytes.length !== 0x100200) continue;
        try { await tryRom94(bytes, rel.split('/').pop()); return; } catch (e) { /* not it */ }
      }
    }
    try {
      const r = await fetch('api/games/nhl94/rom');
      if (r.ok) await tryRom94(new Uint8Array(await r.arrayBuffer()), 'from the server');
    } catch (e) { /* none */ }
  }

  // ---- undo / edits (a run of slider moves on one colour is one step) ----
  let lastKey = null, lastAt = 0;
  function remember(key) {
    const e = cur(); if (!e) return;
    const t = Date.now();
    if (key && key === lastKey && t - lastAt < 1500) { lastAt = t; return; }
    lastKey = key || null; lastAt = t;
    T.undo.push({ id: e.id, c: R.cloneColours(now(e)) }); T.redo = [];
    if (T.undo.length > 300) T.undo.shift();
  }
  function swap(from, to) {
    const u = from.pop(); if (!u) return;
    const e = T.entries.find((x) => x.id === u.id); if (!e) return;
    to.push({ id: u.id, c: R.cloneColours(now(e)) });
    T.edits.set(u.id, u.c); T.entry = u.id; lastKey = null; renderAll();
  }
  /** the selected colour */
  function selColour() {
    const e = cur(); if (!e) return [0, 0, 0]; const c = now(e);
    if (T.sel.kind === 'gen') return c.gen ? R.genRgb(c.gen[T.sel.n]) : [0, 0, 0];
    if (!c.pc) return [0, 0, 0];
    if (T.sel.kind === 'pc') return c.pc[T.sel.v - R.FIRST];
    return R.partColour(c.pc, T.sel.part) || [0, 0, 0];
  }
  function selName() {
    const s = T.sel;
    if (s.kind === 'gen') return 'Genesis colour ' + s.n + ' · ' + R.GEN_NAMES[s.n];
    if (s.kind === 'pc') return 'PC colour ' + s.v.toString(16).toUpperCase() + ' · ' + (partOf(s.v) || 'not a uniform colour');
    return 'PC part · ' + partLabel(s.part) + ' (all its shades)';
  }
  /** give target t ({kind, v | part | n}) colour c: a PC number exactly, a part in its shades, a Genesis colour snapped */
  function setTarget(t, c, key) {
    const e = cur(); if (!e) return; const col = now(e);
    if (t.kind === 'gen' && !col.gen) return; if (t.kind !== 'gen' && !col.pc) return;
    remember(key);
    if (t.kind === 'gen') col.gen[t.n] = R.genOf(c);
    else if (t.kind === 'pc') col.pc[t.v - R.FIRST] = c.map((x) => Math.round(x));
    else R.paintPart(col.pc, t.part, c.map((x) => Math.round(x)));
    renderEdited();
  }
  function select(t) { T.sel = t; if (t.kind === 'gen' && T.edit !== 'gen') setEdit('gen'); else if (t.kind !== 'gen' && T.edit !== 'pc') setEdit('pc'); else renderPalette(); }
  /** a click on a part, crest cell, Genesis colour or sprite pixel: paint it with the selected colour, or select it */
  function clickTarget(t, ev) {
    if (paints(ev) && !(t.kind === T.sel.kind && (t.v === T.sel.v && t.part === T.sel.part && t.n === T.sel.n))) {
      setTarget(t, selColour());
      X.status(targetName(t) + ' painted ' + R.hex6(selColour()));
    } else select(t);
  }
  function targetName(t) { return t.kind === 'gen' ? 'Genesis colour ' + t.n : t.kind === 'pc' ? 'PC colour ' + t.v.toString(16).toUpperCase() : partLabel(t.part); }
  const partLabel = (p) => (R.PART_LIST.find((x) => x[0] === p) || [p, p])[1];
  function partOf(v) {
    const k = R.CREST.flat().indexOf(v);
    if (k >= 0) return 'crest row ' + (Math.floor(k / 5) + 1) + ', cell ' + (k % 5 + 1);
    const p = R.PARTS[v]; return p ? partLabel(p[0]) + ' (shade ' + p[1] + ')' : null;
  }

  // ---- UI ----
  function renderAll() { renderList(); renderPalette(); renderPreview(true); renderUndo(); renderOut(); renderNotes(); }
  function renderEdited() { renderPalette(); renderPreview(true); renderUndo(); renderOut(); markListItem(); }
  function renderUndo() { $('rset-undo').disabled = !T.undo.length; $('rset-redo').disabled = !T.redo.length; }
  function renderNotes() {
    const S = st();
    $('rset-pc-note').textContent = !S.files.home && !S.files.away
      ? 'PC sprites: open your NHL 95 PC game folder (Open game folder… at the top right).'
      : S.game !== '95' ? 'PC sprites need NHL 95 PC (the game folder open is NHL 94 PC).' : !S.sprites ? 'PC sprites: the game folder has no PPV sprite sheets.' : '';
    $('rset-season').textContent = allSets().map((s) => s.label).join(' · ');
  }
  function renderList() {
    const box = $('rset-list'); box.innerHTML = '';
    if (!T.entries.length) { box.innerHTML = '<p class="muted">Open roster sets (NHL94Genesis-C-Port mods/rosters-modern/sets, all at once, or one set folder). The 1992-93 and 1993-94 jerseys come from your NHL 94 ROM and NHL 95 PC game folder.</p>'; return; }
    const q = $('rset-filter').value.trim().toLowerCase(); let team = null;
    for (const e of T.entries) {
      const text = e.team + ' ' + e.label;
      if (q && !text.toLowerCase().includes(q)) continue;
      if (e.team !== team) { team = e.team; const h = document.createElement('div'); h.className = 'team'; h.textContent = team; box.appendChild(h); }
      const d = document.createElement('div'); d.className = 'item' + (edited(e) ? ' edited' : ''); d.setAttribute('role', 'option'); d.dataset.id = e.id;
      d.setAttribute('aria-selected', String(e.id === T.entry));
      const b = document.createElement('b'); b.textContent = e.label; d.appendChild(b);
      d.title = e.members.map((m) => m.set.label + ': ' + m.jersey.jersey).join('\n') + (first(e).pc ? '' : '\n(no PC row)') + (first(e).gen ? '' : '\n(no Genesis row)');
      d.addEventListener('click', () => { T.entry = e.id; lastKey = null; renderAll(); });
      box.appendChild(d);
    }
    const sel = box.querySelector('[aria-selected="true"]'); if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
  }
  function markListItem() { const e = cur(); const d = e && $('rset-list').querySelector('[data-id="' + e.id + '"]'); if (d) d.classList.toggle('edited', edited(e)); }
  function renderPalette() {
    $('rset-pal-title').textContent = T.edit === 'gen' ? 'Genesis palette' : 'PC palette';
    $('rset-pcpane').hidden = T.edit !== 'pc'; $('rset-genpane').hidden = T.edit !== 'gen';
    document.querySelectorAll('[data-redit]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.redit === T.edit)));
    document.querySelectorAll('[data-rview]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rview === T.view)));
    renderColor(); if (T.edit === 'pc') { renderCrest(); renderParts(); } else renderGen();
  }
  function renderColor() {
    const c = selColour(), gen = T.sel.kind === 'gen';
    $('rset-big').style.background = rgb(c);
    $('rset-color-name').textContent = cur() ? selName() : 'Colour';
    $('rset-color-hex').textContent = R.hex6(c) + (gen && cur() && now().gen ? ' · Genesis ' + R.genHex(now().gen[T.sel.n]) : '');
    if (document.activeElement !== $('rset-hex')) { $('rset-hex').value = R.hex6(c); $('rset-hex').classList.remove('bad'); }
    ['r', 'g', 'b'].forEach((k, i) => {
      const max = gen ? 7 : 255, v = gen ? Math.round(c[i] * 7 / 255) : c[i];
      for (const id of ['rset-' + k, 'rset-' + k + 'n']) { $(id).max = String(max); if (document.activeElement !== $(id)) $(id).value = String(v); }
    });
    $('rset-picker').value = hex(c);
  }
  function hoverOn(v) { if ($('rset-hover-outline').checked && T.hover !== v) { T.hover = v; drawOverlays(); } }
  function hoverOff(v) { if (T.hover === v) { T.hover = null; drawOverlays(); } }
  const same = (a, b) => R.hex6(a) === R.hex6(b);
  function renderCrest() {
    const box = $('rset-crest'); box.innerHTML = ''; const e = cur();
    if (!e || !now(e).pc) { box.textContent = e ? 'No PC row for this jersey.' : ''; return; }
    const c = now(e).pc, o = orig(e).pc;
    R.CREST.forEach((row, r) => row.forEach((v, k) => {
      const i = r * 5 + k, b = document.createElement('button'); b.type = 'button'; b.className = 'rset-cell';
      b.style.background = rgb(c[v - R.FIRST]);
      b.setAttribute('aria-selected', String(T.sel.kind === 'pc' && T.sel.v === v));
      if (!same(c[v - R.FIRST], o[v - R.FIRST])) b.classList.add('changed');
      b.dataset.tip = 'Crest row ' + (r + 1) + ', cell ' + (k + 1) + ' · PC colour ' + v.toString(16).toUpperCase() + ' · ' + R.hex6(c[v - R.FIRST]);
      b.addEventListener('click', (ev) => { T.cell = i; clickTarget({ kind: 'pc', v }, ev); });
      b.addEventListener('contextmenu', (ev) => { ev.preventDefault(); T.cell = i; select({ kind: 'pc', v }); });
      b.addEventListener('mouseenter', () => hoverOn(v)); b.addEventListener('mouseleave', () => hoverOff(v));
      box.appendChild(b);
    }));
  }
  function renderParts() {
    const box = $('rset-parts'); box.innerHTML = ''; const e = cur();
    if (!e || !now(e).pc) return;
    const c = now(e).pc, o = orig(e).pc;
    for (const [part, label] of R.PART_LIST) {
      const row = document.createElement('div'); row.className = 'rset-part';
      const name = document.createElement('button'); name.type = 'button'; name.className = 'ghost-btn rset-partname'; name.textContent = label;
      name.setAttribute('aria-selected', String(T.sel.kind === 'part' && T.sel.part === part));
      name.dataset.tip = label + ': select it to recolour the whole part in the PC\'s shades (Click paints: give it the selected colour)';
      name.addEventListener('click', (ev) => clickTarget({ kind: 'part', part }, ev));
      name.addEventListener('contextmenu', (ev) => { ev.preventDefault(); select({ kind: 'part', part }); });
      row.appendChild(name);
      for (const [v, k] of R.partNumbers(part).sort((a, b) => b[1] - a[1])) {
        const sw = document.createElement('button'); sw.type = 'button'; sw.className = 'ice-sw rset-shade';
        sw.style.background = rgb(c[v - R.FIRST]);
        sw.setAttribute('aria-selected', String(T.sel.kind === 'pc' && T.sel.v === v));
        if (!same(c[v - R.FIRST], o[v - R.FIRST])) sw.classList.add('changed');
        sw.dataset.tip = label + ' · PC colour ' + v.toString(16).toUpperCase() + ' (shade ' + k + ') · ' + R.hex6(c[v - R.FIRST]) + ' · click selects it';
        sw.addEventListener('click', () => select({ kind: 'pc', v }));
        sw.addEventListener('mouseenter', () => hoverOn(v)); sw.addEventListener('mouseleave', () => hoverOff(v));
        row.appendChild(sw);
      }
      box.appendChild(row);
    }
  }
  function renderGen() {
    const box = $('rset-gen'); box.innerHTML = ''; const e = cur();
    if (!e || !now(e).gen) { box.textContent = e ? 'No colours.csv row for this jersey.' : ''; return; }
    const c = now(e).gen, o = orig(e).gen;
    for (let n = 0; n < 16; n++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rset-gensw';
      const i = document.createElement('i'); i.style.background = rgb(R.genRgb(c[n]));
      const l = document.createElement('small'); l.textContent = n + ' ' + R.GEN_NAMES[n] + ' ';
      const w = document.createElement('span'); w.textContent = R.genHex(c[n]); l.appendChild(w);
      b.append(i, l);
      b.setAttribute('aria-selected', String(T.sel.kind === 'gen' && T.sel.n === n));
      if (c[n] !== o[n]) b.classList.add('changed');
      if (!R.GEN_EDIT.includes(n)) b.classList.add('rset-fixed');
      b.dataset.tip = 'Genesis colour ' + n + ' (' + R.GEN_NAMES[n] + ') · ' + R.genHex(c[n]) + ' · click selects it' + (R.GEN_EDIT.includes(n) ? '' : ' (not a jersey colour: the art team\'s)');
      b.addEventListener('click', () => select({ kind: 'gen', n }));
      b.addEventListener('mouseenter', () => hoverOn(32 + n)); b.addEventListener('mouseleave', () => hoverOff(32 + n));
      box.appendChild(b);
    }
  }

  // ---- sprites ----
  /** the PC sprite palette of colours c, or null without NHL 95 PC's files */
  function pcPal(c, e = cur()) {
    const S = st(); if (!e || !c.pc || S.game !== '95' || !S.base) return null;
    const j = first(e), f = S.files[j.record] || S.files.home || S.files.away, t = R.PCN.indexOf(j.art);
    if (!f || t < 0 || t >= J.teamCount(f.file)) return null;
    return R.pcPalette(J.spritePalette(f.file, t, S.base, j.record), J.getMap(f.file, t), c.pc);
  }
  const genPal = (c) => (T.gen && c.gen ? R.genPalette(T.gen.combined, c.gen) : null);
  const pcFrameOf = (n) => { const S = st(); return S.sprites && n >= 1 && n <= S.sprites.numFrames ? S.sprites.renderFrame(n) : null; };
  const genFrameOf = (n) => { try { return T.gen && n >= 1 && n <= T.gen.numFrames ? Nhl92Anim.renderFrame(T.gen, n) : null; } catch (err) { return null; } };
  /** the game whose frames the bar and the grid step through: the one being edited, when its sprites are open */
  function frameGame() {
    const has = { pc: Boolean(st().sprites && st().game === '95'), gen: Boolean(T.gen) };
    if (T.view === 'pc') return 'pc'; if (T.view === 'gen') return 'gen';
    return has[T.edit] || !has.pc && !has.gen ? T.edit : (has.pc ? 'pc' : 'gen');
  }
  function allFrames(g) {
    const n = g === 'pc' ? (st().sprites ? st().sprites.numFrames : 0) : (T.gen ? T.gen.numFrames : 0);
    const out = []; for (let k = 1; k <= n; k++) out.push(k);
    if (!$('rset-skip-empty').checked) return out;
    return out.filter((k) => { const f = g === 'pc' ? pcFrameOf(k) : genFrameOf(k); return f && f.width && f.height; });
  }
  let framesCache = { key: '', list: [] };
  function frames(g = frameGame()) {
    const key = g + (g === 'pc' ? (st().sprites ? st().sprites.numFrames : 0) : (T.gen ? T.gen.numFrames : 0)) + $('rset-skip-empty').checked;
    if (framesCache.key !== key) framesCache = { key, list: allFrames(g) };
    return framesCache.list;
  }
  const frameNo = (g) => (g === 'pc' ? T.pcFrame : T.genFrame);
  function setFrame(g, n) { if (g === 'pc') T.pcFrame = n; else T.genFrame = n; renderPreview(false); }
  function paint(canvas, f, colourOf, scale) {
    canvas.width = f.width; canvas.height = f.height;
    if (scale) { canvas.style.width = f.width * scale + 'px'; canvas.style.height = f.height * scale + 'px'; }
    const ctx = canvas.getContext('2d'), img = ctx.createImageData(f.width, f.height);
    for (let i = 0; i < f.pixels.length; i++) {
      const c = colourOf(f.pixels[i]); if (!c) continue;
      img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const pcColour = (pal) => (v) => (v === 255 ? null : pal[v]);
  const genColour = (pal) => (v) => (v ? pal[v] : null);
  /** one big frame: g 'pc' or 'gen', colours c; live: it takes clicks and hover */
  function bigFrame(g, c, scale, live, caption) {
    const f = g === 'pc' ? pcFrameOf(T.pcFrame) : genFrameOf(T.genFrame);
    const pal = g === 'pc' ? pcPal(c) : genPal(c);
    const fig = document.createElement('figure'), cap = document.createElement('figcaption');
    if (!f || !f.width || !pal) {
      cap.textContent = (g === 'pc' ? 'PC: ' + (st().game === '95' && st().sprites ? 'empty frame' : 'open your NHL 95 PC game folder') : 'Genesis: ' + (T.gen ? 'empty frame' : 'open your NHL 94 ROM'));
      fig.appendChild(cap); return fig;
    }
    const wrap = document.createElement('div'); wrap.className = 'rset-wrap' + (live ? ' main' : '');
    const cv = document.createElement('canvas'); cv.className = 'pix'; paint(cv, f, g === 'pc' ? pcColour(pal) : genColour(pal), scale);
    wrap.appendChild(cv);
    if (live) {
      const ov = document.createElement('canvas'); ov.className = 'ov'; ov.dataset.game = g; wrap.appendChild(ov);
      ov._f = f; ov._scale = scale;
      const at = (ev) => {
        const r = cv.getBoundingClientRect(), x = Math.floor((ev.clientX - r.left) / r.width * f.width), y = Math.floor((ev.clientY - r.top) / r.height * f.height);
        return x >= 0 && y >= 0 && x < f.width && y < f.height ? f.pixels[y * f.width + x] : null;
      };
      const target = (p) => {
        if (p == null) return null;
        if (g === 'gen') return p ? { kind: 'gen', n: p & 15 } : null;
        return p >= R.FIRST && p !== 255 && partOf(p) ? { kind: 'pc', v: p } : null;
      };
      cv.addEventListener('mousemove', (ev) => {
        const p = at(ev), t = target(p);
        cv.title = t ? targetName(t) + (g === 'pc' ? ' · ' + partOf(p) : ' · ' + R.GEN_NAMES[t.n]) + (paints(ev) ? ' → click gives it the selected colour' : ' → click selects it')
          : p != null && p !== 255 && (g === 'pc' || p) ? 'not a uniform colour (skin, skates and sticks stay the art team\'s)' : '';
        const h = t ? (g === 'gen' ? 32 + t.n : t.v) : null;
        if ($('rset-hover-outline').checked && h !== T.hover) { T.hover = h; drawOverlays(); }
      });
      cv.addEventListener('mouseleave', () => { T.hover = null; drawOverlays(); });
      cv.addEventListener('click', (ev) => { const t = target(at(ev)); if (t) clickTarget(t, ev); });
      cv.addEventListener('contextmenu', (ev) => { ev.preventDefault(); const t = target(at(ev)); if (t) select(t); });
    }
    cap.textContent = (caption ? caption + ' · ' : '') + (g === 'pc' ? 'PC frame ' + (T.pcFrame - 1) : 'Genesis frame ' + T.genFrame);
    fig.append(wrap, cap);
    return fig;
  }
  /** outline, on the big frames, the pixels of the hovered colour (a PC number, or 32 + a Genesis colour) */
  function drawOverlays() {
    for (const o of $('rset-stage').querySelectorAll('canvas.ov')) {
      const f = o._f, s = o._scale; o.width = f.width * s; o.height = f.height * s; o.style.width = o.width + 'px'; o.style.height = o.height + 'px';
      const ctx = o.getContext('2d'); ctx.clearRect(0, 0, o.width, o.height);
      const want = T.hover; if (want == null) continue;
      if ((o.dataset.game === 'gen') !== (want < R.FIRST)) continue; // (a PC number is 0x90 up, a Genesis colour 32 + n)
      const on = (x, y) => x >= 0 && y >= 0 && x < f.width && y < f.height && f.pixels[y * f.width + x] === want;
      ctx.fillStyle = 'rgba(255,0,255,0.25)'; ctx.beginPath(); let n = 0;
      for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) {
        if (!on(x, y)) continue; n++;
        const X0 = x * s, Y0 = y * s; ctx.fillRect(X0, Y0, s, s);
        if (!on(x, y - 1)) { ctx.moveTo(X0, Y0); ctx.lineTo(X0 + s, Y0); }
        if (!on(x, y + 1)) { ctx.moveTo(X0, Y0 + s); ctx.lineTo(X0 + s, Y0 + s); }
        if (!on(x - 1, y)) { ctx.moveTo(X0, Y0); ctx.lineTo(X0, Y0 + s); }
        if (!on(x + 1, y)) { ctx.moveTo(X0 + s, Y0); ctx.lineTo(X0 + s, Y0 + s); }
      }
      ctx.lineWidth = Math.max(2, s / 5); ctx.strokeStyle = '#ff00ff'; ctx.stroke(); ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke();
      o.dataset.outlined = String(n);
    }
  }
  function renderPreview(recolor) {
    const box = $('rset-stage'); box.innerHTML = ''; const e = cur();
    const scale = Number($('rset-scale').value); $('rset-scale-val').textContent = scale + '×';
    const g = frameGame(); $('rset-frame-game').textContent = g === 'pc' ? 'PC' : 'Genesis';
    const list = frames(g), at = list.indexOf(frameNo(g));
    if (at < 0 && list.length) { if (g === 'pc') T.pcFrame = list.includes(370) ? 370 : list[0]; else T.genFrame = list[0]; }
    $('rset-frame').value = String(g === 'pc' ? T.pcFrame - 1 : T.genFrame);
    $('rset-frame-slider').max = String(Math.max(0, list.length - 1)); $('rset-frame-slider').value = String(Math.max(0, list.indexOf(frameNo(g))));
    $('rset-preview-note').textContent = list.length + ' ' + (g === 'pc' ? 'PC' : 'Genesis') + ' frames';
    if (!e) { box.innerHTML = '<p class="jed-empty" style="display:block">Open roster sets, then your NHL 95 PC game folder (top right) and NHL 94 ROM for the sprites.</p>'; return; }
    const before = $('rset-before').checked, games = T.view === 'both' ? ['pc', 'gen'] : [T.view];
    for (const gg of games) {
      if (before) box.appendChild(bigFrame(gg, orig(e), Math.max(1, Math.round(scale * 0.6)), false, 'before'));
      box.appendChild(bigFrame(gg, now(e), scale, true, before ? 'now' : ''));
    }
    drawOverlays();
    const strip = $('rset-strip');
    for (const t of strip.children) {
      const on = Number(t.dataset.frame) === frameNo(g); t.setAttribute('aria-selected', String(on));
      if (on && !recolor && t.scrollIntoView) t.scrollIntoView({ block: 'nearest' });
    }
    if (strip.dataset.game !== g) buildStrip();
    else if (recolor) { cancelAnimationFrame(pending); pending = requestAnimationFrame(() => { for (const t of strip.children) if (t.dataset.visible) paintThumb(t); }); }
  }
  let pending = 0, thumbObserver = null;
  function thumbColour(g) { const e = cur(); if (!e) return null; const c = now(e); const p = g === 'pc' ? pcPal(c) : genPal(c); return p ? (g === 'pc' ? pcColour(p) : genColour(p)) : null; }
  function paintThumb(t) {
    const g = t.dataset.game, n = Number(t.dataset.frame), f = g === 'pc' ? pcFrameOf(n) : genFrameOf(n), col = thumbColour(g);
    if (f && f.width && col) paint(t.querySelector('canvas'), f, col, 0);
  }
  function buildStrip() {
    const strip = $('rset-strip'), g = frameGame(); strip.innerHTML = ''; strip.dataset.game = g;
    if (thumbObserver) thumbObserver.disconnect();
    thumbObserver = new IntersectionObserver((list) => { for (const en of list) { en.target.dataset.visible = en.isIntersecting ? '1' : ''; if (en.isIntersecting) paintThumb(en.target); } }, { root: strip, rootMargin: '200px' });
    for (const n of frames(g)) {
      const t = document.createElement('button'); t.type = 'button'; t.className = 'jed-thumb'; t.dataset.frame = String(n); t.dataset.game = g;
      const label = g === 'pc' ? n - 1 : n; t.title = (g === 'pc' ? 'PC' : 'Genesis') + ' frame ' + label;
      t.setAttribute('aria-selected', String(n === frameNo(g)));
      const c = document.createElement('canvas'); c.width = 1; c.height = 1;
      const cap = document.createElement('span'); cap.textContent = String(label);
      t.append(c, cap); t.addEventListener('click', () => setFrame(g, n));
      strip.appendChild(t); thumbObserver.observe(t);
    }
  }
  function stepFrame(d) {
    const g = frameGame(), list = frames(g); if (!list.length) return;
    const at = Math.max(0, list.indexOf(frameNo(g)));
    setFrame(g, list[Math.max(0, Math.min(list.length - 1, at + d))]);
  }

  // ---- export ----
  /** jerseyfixes.txt lines: each edited entry once for every set that wears it (its season and jersey name), no repeats */
  function exportText() {
    const lines = [], done = new Map(); let n = 0;
    for (const e of T.entries) {
      if (!T.edits.has(e.id)) continue;
      const f = R.diffFields(orig(e), T.edits.get(e.id)); if (!f) continue;
      for (const m of e.members) {
        if (!m.set.season) continue;
        const k = m.set.season + ' ' + m.jersey.team + ' ' + m.jersey.jersey;
        if (done.has(k)) { if (done.get(k) !== f) lines.push('# ' + m.set.label + ': ' + k + ' is another jersey in another set; this line wins'); else continue; }
        done.set(k, f); lines.push(k + ' ' + f); n++;
      }
    }
    return { text: R.exportLines([], []).text + lines.join('\n') + (lines.length ? '\n' : ''), lines: n };
  }
  function renderOut() {
    const o = exportText(); $('rset-out').value = o.text;
    $('rset-count').textContent = o.lines ? o.lines + ' line' + (o.lines > 1 ? 's' : '') : 'nothing edited yet';
  }
  function setEdit(m) { T.edit = m; if (m === 'gen' && T.sel.kind !== 'gen') T.sel = { kind: 'gen', n: 12 }; if (m === 'pc' && T.sel.kind === 'gen') T.sel = { kind: 'part', part: 'body' }; renderPalette(); renderPreview(false); }
  function setView(v) { T.view = v; renderPalette(); renderPreview(false); }

  function tab(on) {
    $('tab-rset').setAttribute('aria-selected', String(on));
    $('rset-main').hidden = !on;
    if (on) {
      for (const id of ['tab-jerseys', 'tab-ice', 'tab-fight']) $(id).setAttribute('aria-selected', 'false');
      document.querySelector('main.jed-main').hidden = true; $('ice-main').hidden = true; $('fight-main').hidden = true;
      X.guard(async () => { await findRom94(); regroup(); framesCache.key = ''; buildStrip(); renderAll(); })();
      if (!T.sets.length) X.status('Open roster sets (NHL94Genesis-C-Port mods/rosters-modern/sets) to edit their jerseys; the 1992-93 and 1993-94 ones come from your NHL 94 ROM and NHL 95 PC folder');
    }
  }
  function wireSplit() {
    const KEY = 'rset.stripHeight', strip = $('rset-strip'), bar = $('rset-split');
    const set = (h) => { strip.style.setProperty('--strip-h', Math.round(h) + 'px'); };
    try { const saved = Number(localStorage.getItem(KEY)); if (saved > 40) set(saved); } catch (err) { /* none */ }
    bar.addEventListener('pointerdown', (e) => {
      bar.setPointerCapture(e.pointerId); bar.classList.add('drag');
      const y0 = e.clientY, h0 = strip.getBoundingClientRect().height, col = strip.parentElement.getBoundingClientRect().height;
      const move = (m) => set(Math.max(90, Math.min(col - 220, h0 - (m.clientY - y0))));
      const up = () => { bar.classList.remove('drag'); bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up);
        try { localStorage.setItem(KEY, String(Math.round(strip.getBoundingClientRect().height))); } catch (err) { /* none */ } };
      bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
    });
  }
  function wire() {
    $('tab-rset').addEventListener('click', () => tab(true));
    for (const id of ['tab-jerseys', 'tab-ice', 'tab-fight']) $(id).addEventListener('click', () => tab(false));
    $('rset-open').addEventListener('click', () => { $('rset-folder').value = ''; $('rset-folder').click(); });
    $('rset-folder').addEventListener('change', X.guard(async (e) => { if (e.target.files.length) await openFolder(e.target.files); }));
    $('rset-filter').addEventListener('input', renderList);
    $('rset-open-rom94').addEventListener('click', () => { $('rset-rom94-file').value = ''; $('rset-rom94-file').click(); });
    $('rset-rom94-file').addEventListener('change', X.guard(async (e) => {
      const f = e.target.files[0]; if (!f) return;
      T.rom94 = null; T.gen = null; $('rset-rom94-note').textContent = 'not open';
      try { await tryRom94(new Uint8Array(await f.arrayBuffer()), f.name); } finally { regroup(); framesCache.key = ''; buildStrip(); renderAll(); }
    }));
    document.querySelectorAll('[data-redit]').forEach((b) => b.addEventListener('click', () => setEdit(b.dataset.redit)));
    document.querySelectorAll('[data-rview]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.rview)));
    const keyOf = () => 'c' + T.entry + JSON.stringify(T.sel);
    ['r', 'g', 'b'].forEach((k, i) => {
      const fromUi = (v) => { const c = selColour().slice(); c[i] = T.sel.kind === 'gen' ? Math.round(Number(v) * 255 / 7) : Number(v); return c; };
      $('rset-' + k).addEventListener('input', (e) => { if (cur()) setTarget(T.sel, fromUi(e.target.value), 'rgb ' + keyOf()); });
      $('rset-' + k + 'n').addEventListener('change', (e) => { if (cur()) setTarget(T.sel, fromUi(Math.max(0, Math.min(Number(e.target.max), Number(e.target.value) || 0))), 'rgb ' + keyOf()); });
    });
    $('rset-hex').addEventListener('input', (e) => {
      const m = /^#?([0-9a-f]{6})$/i.exec(e.target.value.trim()); e.target.classList.toggle('bad', !m);
      if (m && cur()) setTarget(T.sel, R.parseHex6(m[1]), 'hex ' + keyOf());
    });
    $('rset-hex').addEventListener('blur', () => renderColor());
    $('rset-picker').addEventListener('input', (e) => { if (cur()) setTarget(T.sel, R.parseHex6(e.target.value), 'picker ' + keyOf()); });
    $('rset-crest-body').addEventListener('click', () => { const e = cur(); if (e && now(e).pc) setTarget({ kind: 'pc', v: R.CREST[Math.floor(T.cell / 5)][T.cell % 5] }, now(e).pc[R.BODY - R.FIRST]); });
    $('rset-crest-fill').addEventListener('click', () => {
      const e = cur(); if (!e || !now(e).pc) return; remember(); const c = now(e).pc, b = c[R.BODY - R.FIRST];
      for (const v of R.CREST.flat()) c[v - R.FIRST] = b.slice(); renderEdited();
    });
    $('rset-crest-mirror').addEventListener('click', () => {
      const e = cur(); if (!e || !now(e).pc) return; remember(); const c = now(e).pc;
      for (const row of R.CREST) { const cs = row.map((v) => c[v - R.FIRST]); row.forEach((v, k) => { c[v - R.FIRST] = cs[4 - k].slice(); }); }
      renderEdited();
    });
    $('rset-pc2gen').addEventListener('click', X.guard(() => {
      const e = cur(); if (!e) return; const c = now(e); if (!c.pc || !c.gen) throw new Error('This jersey needs both a PC and a Genesis row');
      remember(); c.gen = R.pcToGen(c.pc, c.gen); renderEdited(); X.status(e.team + ' ' + e.label + ': Genesis colours made from the PC ones (Undo to take it back)');
    }));
    $('rset-gen2pc').addEventListener('click', X.guard(() => {
      const e = cur(); if (!e) return; const c = now(e); if (!c.pc || !c.gen) throw new Error('This jersey needs both a PC and a Genesis row');
      remember(); c.pc = R.genToPc(c.gen, c.pc); renderEdited(); X.status(e.team + ' ' + e.label + ': PC parts made from the Genesis colours, crest kept (Undo to take it back)');
    }));
    $('rset-undo').addEventListener('click', () => swap(T.undo, T.redo));
    $('rset-redo').addEventListener('click', () => swap(T.redo, T.undo));
    $('rset-revert').addEventListener('click', () => { const e = cur(); if (!e) return; remember(); T.edits.set(e.id, R.cloneColours(first(e))); renderEdited(); });
    $('rset-export').addEventListener('click', X.guard(() => {
      const o = exportText(); if (!o.lines) throw new Error('Nothing edited yet');
      X.download(new TextEncoder().encode(o.text), 'jerseyfixes-studio.txt');
      X.status('jerseyfixes-studio.txt: ' + o.lines + ' line(s) for mods/rosters-modern/jerseyfixes.txt');
    }));
    $('rset-import').addEventListener('click', () => { $('rset-import-file').value = ''; $('rset-import-file').click(); });
    $('rset-import-file').addEventListener('change', X.guard(async (e) => {
      const f = e.target.files[0]; if (!f) return; if (!allSets().length) throw new Error('Open roster sets, your NHL 94 ROM or your NHL 95 PC folder first');
      const text = await f.text(); let applied = 0;
      const entryOf = new Map(); for (const en of T.entries) for (const m of en.members) entryOf.set(m.jersey, en);
      for (const s of allSets()) applied += R.applyLines(s, text, (j) => now(entryOf.get(j))).applied;
      T.undo = []; T.redo = []; renderAll(); X.status(f.name + ': ' + applied + ' line(s) applied (undo history cleared)');
    }));
    $('rset-prev').addEventListener('click', () => stepFrame(-1));
    $('rset-next').addEventListener('click', () => stepFrame(1));
    $('rset-frame-slider').addEventListener('input', (e) => { const g = frameGame(), l = frames(g); if (l.length) setFrame(g, l[Number(e.target.value)] || frameNo(g)); });
    $('rset-frame').addEventListener('change', (e) => { const g = frameGame(), n = Number(e.target.value) + (g === 'pc' ? 1 : 0); if (frames(g).includes(n)) setFrame(g, n); });
    $('rset-scale').addEventListener('input', () => renderPreview(false));
    $('rset-skip-empty').addEventListener('change', () => { framesCache.key = ''; buildStrip(); renderPreview(false); });
    $('rset-before').addEventListener('change', () => renderPreview(false));
    $('rset-hover-outline').addEventListener('change', () => { T.hover = null; drawOverlays(); });
    document.addEventListener('keydown', (e) => {
      if ($('rset-main').hidden) return;
      if ((e.ctrlKey || e.metaKey) && !/textarea|input/i.test(e.target.tagName)) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) { swap(T.undo, T.redo); e.preventDefault(); }
        else if ((k === 'z' && e.shiftKey) || k === 'y') { swap(T.redo, T.undo); e.preventDefault(); }
        return;
      }
      if (/input|select|textarea/i.test(e.target.tagName)) return;
      if (e.key === 'Tab' && !e.shiftKey && !e.altKey) { setEdit(T.edit === 'pc' ? 'gen' : 'pc'); e.preventDefault(); return; }
      if (e.key === 'PageDown' || e.key === '.') { stepFrame(1); e.preventDefault(); return; }
      if (e.key === 'PageUp' || e.key === ',') { stepFrame(-1); e.preventDefault(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const vis = [...$('rset-list').querySelectorAll('.item')].map((d) => d.dataset.id); if (!vis.length) return;
        const i = vis.indexOf(T.entry), n = Math.max(0, Math.min(vis.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
        T.entry = vis[n]; lastKey = null; renderAll(); e.preventDefault();
      }
    });
    X.loaded.push(() => { framesCache.key = ''; regroup(); if (!$('rset-main').hidden) X.guard(async () => { await findRom94(); regroup(); buildStrip(); renderAll(); })(); });
    wireSplit();
  }
  wire();
  window.JedRosterSets = { state: T, openFolder, tab, exportText, setEdit, setView };
}());
