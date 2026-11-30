/* Roster set jerseys tab: hand edits to the Genesis C port's modern roster sets (NHL94Genesis-C-Port
 * mods/rosters-modern/sets/<set>: colours.csv, pcjerseys.csv), exported as jerseyfixes.txt lines that the rosters scripts
 * apply (px.XX=RRGGBB: NHL 95 PC colour number 0xXX exactly; gen.N=XXXX: the cartridge's colour N). Format and part names:
 * lib/roster-jerseys.js. Previews: NHL 95 PC's sprites from the game folder opened on the Jerseys tab (JedShared; the
 * jersey's art team's record with the uniform numbers in the jersey's colours, as native/pcspr.c draws them) and the NHL 94
 * cartridge's skaters (lib/sheet.js) with the jersey's palette row. Nothing here is saved anywhere but the export. */
(function () {
  'use strict';
  const R = NhlRosterJerseys, J = NhlPcJersey, X = window.JedShared;
  const $ = (id) => document.getElementById(id);
  const G94 = { record: '94', boundsAt: 2, sprites: 384634, hotlist: 672968, palette: 366884 };
  const T = {
    sets: [], set: 0, key: null, tool: 'paint', brush: [255, 255, 255], alt: false, cell: 0,
    rom94: null, gen: null, undo: [], redo: [], hit: null, wired: false
  };
  const rgb = (c) => 'rgb(' + c.join(',') + ')';
  const hex = (c) => '#' + R.hex6(c).toLowerCase();
  const st = () => X.state;
  const cur = () => T.sets[T.set];
  const jersey = () => { const s = cur(); return s && s.jerseys.find((j) => j.key === T.key); };
  /** the jersey's colours now (its edits, or as loaded) */
  function now(j, s = cur()) { return s.edits.get(j.key) || (s.edits.set(j.key, R.cloneColours(j)), s.edits.get(j.key)); }
  function orig(j) { return R.cloneColours(j); }
  const edited = (j, s = cur()) => s.edits.has(j.key) && R.diffFields(orig(j), s.edits.get(j.key)) !== '';
  const tool = (e) => (e && e.altKey) || T.alt ? 'pick' : T.tool;

  // ---- loading ----
  async function openFolder(list) {
    const files = [...list];
    const groups = new Map(); // folder -> {name: text}
    for (const f of files) {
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
      set.label = (/name\s*=\s*(.+)/.exec(f['rosters.ini'] || '') || [])[1] || dir.split('/').pop() || 'Set';
      set.dir = dir; set.edits = new Map(); set.order = Number((/order\s*=\s*(\d+)/.exec(f['rosters.ini'] || '') || [])[1] || 99);
      sets.push(set);
    }
    if (!sets.length) throw new Error('No roster set there: pick a folder with teams.csv, colours.csv and pcjerseys.csv (or the sets folder)');
    sets.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
    T.sets = sets; T.set = Math.max(0, sets.findIndex((s) => /current/i.test(s.dir))); T.undo = []; T.redo = [];
    T.key = cur().jerseys[0] ? cur().jerseys[0].key : null;
    X.status(sets.length + ' roster set' + (sets.length > 1 ? 's' : '') + ' opened: ' + sets.map((s) => s.label + ' (' + (s.season || 'no season') + ')').join(', '));
    await findRom94();
    renderAll();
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

  // ---- edits ----
  function remember() {
    const j = jersey(); if (!j) return;
    T.undo.push({ set: T.set, key: j.key, c: R.cloneColours(now(j)) }); T.redo = [];
    if (T.undo.length > 300) T.undo.shift();
  }
  function swap(from, to) {
    const u = from.pop(); if (!u) return;
    const s = T.sets[u.set], j = s.jerseys.find((x) => x.key === u.key);
    to.push({ set: u.set, key: u.key, c: R.cloneColours(now(j, s)) });
    s.edits.set(u.key, u.c); T.set = u.set; T.key = u.key; changed(); renderAll();
  }
  /** after an edit: the same jersey in the other opened sets gets the same colours */
  function changed() {
    const j = jersey(); if (!j || !$('rset-twins').checked) return;
    const c = now(j), sig = sigOf(j);
    T.sets.forEach((s, i) => {
      if (i === T.set) return;
      for (const t of s.jerseys) if (t.team === j.team && sigOf(t) === sig) s.edits.set(t.key, R.cloneColours(c));
    });
  }
  const sigOf = (j) => (j.pc ? j.pc.map(R.hex6).join('') : '') + '|' + (j.gen ? j.gen.join(',') : '');
  function setPc(v, c) { const j = jersey(); if (!j || !j.pc) return; remember(); now(j).pc[v - R.FIRST] = c.slice(); changed(); renderAll(); }
  function setBrush(c) { T.brush = c.slice(); renderBrush(); }

  // ---- UI ----
  function renderAll() {
    renderSets(); renderList(); renderBrush(); renderUsed(); renderCrest(); renderParts(); renderGen(); renderView(); renderOut();
    $('rset-undo').disabled = !T.undo.length; $('rset-redo').disabled = !T.redo.length;
  }
  function renderSets() {
    const sel = $('rset-set'); sel.innerHTML = '';
    T.sets.forEach((s, i) => sel.add(new Option(s.label + (s.season ? ' (' + s.season + ')' : ''), String(i))));
    sel.value = String(T.set); $('rset-set-row').hidden = T.sets.length < 2;
    const s = cur(); $('rset-season').textContent = s ? (s.season ? 'season ' + s.season : 'no season in rosters.ini') : '';
    const S = st();
    $('rset-pc-note').textContent = !S.files.home && !S.files.away
      ? 'PC preview: open your NHL 95 PC game folder on the Jerseys tab (HOMEPALS.BIN, AWAYPALS.BIN, the PPV sprites).'
      : S.game !== '95' ? 'PC preview needs NHL 95 PC (the game folder open is NHL 94 PC).' : !S.sprites ? 'PC preview: the game folder has no PPV sprites.' : '';
  }
  function renderList() {
    const box = $('rset-list'), s = cur(); box.innerHTML = '';
    if (!s) { box.innerHTML = '<p class="muted">Open a roster set folder (NHL94Genesis-C-Port mods/rosters-modern/sets/current, or the sets folder for all four).</p>'; return; }
    const q = $('rset-filter').value.trim().toLowerCase();
    for (const j of s.jerseys) {
      const label = j.team + ' ' + j.jersey + (j.name ? ' · ' + j.name : '');
      if (q && !label.toLowerCase().includes(q)) continue;
      const d = document.createElement('div'); d.className = 'item'; d.setAttribute('role', 'option');
      d.setAttribute('aria-selected', String(j.key === T.key));
      d.textContent = (edited(j) ? '● ' : '') + label + (j.pc ? '' : ' (no PC row)');
      d.addEventListener('click', () => { T.key = j.key; renderAll(); });
      box.appendChild(d);
    }
    const sel = box.querySelector('[aria-selected="true"]'); if (sel) sel.scrollIntoView({ block: 'nearest' });
  }
  function renderBrush() {
    $('rset-brush-sw').style.background = rgb(T.brush); $('rset-picker').value = hex(T.brush);
    if (document.activeElement !== $('rset-hex')) $('rset-hex').value = R.hex6(T.brush);
  }
  function renderUsed() {
    const box = $('rset-used'); box.innerHTML = ''; const j = jersey(); if (!j) return;
    const c = now(j), seen = new Set();
    const add = (col, tip) => {
      const k = R.hex6(col); if (seen.has(k)) return; seen.add(k);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ice-sw'; b.style.background = rgb(col);
      b.dataset.tip = k + ' · ' + tip + ' · click: brush'; b.addEventListener('click', () => setBrush(col)); box.appendChild(b);
    };
    if (c.pc) for (const [part, label] of R.PART_LIST) { const pc = R.partColour(c.pc, part); if (pc) add(pc, label); }
    if (c.pc) for (const row of R.CREST) for (const v of row) add(c.pc[v - R.FIRST], 'crest');
    if (c.gen) for (const n of R.GEN_EDIT) add(R.genRgb(c.gen[n]), 'cartridge ' + n);
    for (const k of [[0, 0, 0], [255, 255, 255]]) add(k, k[0] ? 'white' : 'black');
  }
  function renderCrest() {
    const box = $('rset-crest'); box.innerHTML = ''; const j = jersey();
    if (!j || !j.pc) { box.textContent = 'No PC row for this jersey.'; return; }
    const c = now(j), o = orig(j);
    R.CREST.forEach((row, r) => row.forEach((v, k) => {
      const i = r * 5 + k, b = document.createElement('button'); b.type = 'button'; b.className = 'rset-cell';
      b.style.background = rgb(c.pc[v - R.FIRST]); b.setAttribute('aria-selected', String(i === T.cell));
      if (R.hex6(c.pc[v - R.FIRST]) !== R.hex6(o.pc[v - R.FIRST])) b.classList.add('changed');
      b.dataset.tip = 'Crest row ' + (r + 1) + ', cell ' + (k + 1) + ' · colour number ' + v.toString(16).toUpperCase() + ' · ' + R.hex6(c.pc[v - R.FIRST]);
      b.addEventListener('click', (e) => { T.cell = i; if (tool(e) === 'pick') { setBrush(c.pc[v - R.FIRST]); renderCrest(); } else setPc(v, T.brush); });
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); T.cell = i; setBrush(c.pc[v - R.FIRST]); renderCrest(); });
      box.appendChild(b);
    }));
  }
  function renderParts() {
    const box = $('rset-parts'); box.innerHTML = ''; const j = jersey();
    if (!j || !j.pc) return;
    const c = now(j), o = orig(j);
    for (const [part, label] of R.PART_LIST) {
      const row = document.createElement('div'); row.className = 'rset-part';
      const name = document.createElement('button'); name.type = 'button'; name.className = 'ghost-btn rset-partname'; name.textContent = label;
      name.dataset.tip = 'Paint: ' + label + ' in the brush colour, each shade as the PC shades it (pc.' + part + '). Dropper: its main colour.';
      name.addEventListener('click', (e) => {
        if (tool(e) === 'pick') { setBrush(R.partColour(c.pc, part)); return; }
        remember(); R.paintPart(now(j).pc, part, T.brush); changed(); renderAll();
      });
      row.appendChild(name);
      for (const [v, k] of R.partNumbers(part).sort((a, b) => b[1] - a[1])) {
        const sw = document.createElement('button'); sw.type = 'button'; sw.className = 'ice-sw rset-shade';
        sw.style.background = rgb(c.pc[v - R.FIRST]);
        if (R.hex6(c.pc[v - R.FIRST]) !== R.hex6(o.pc[v - R.FIRST])) sw.classList.add('changed');
        if (T.hit === v) sw.classList.add('fight-hit');
        sw.dataset.tip = label + ' · colour number ' + v.toString(16).toUpperCase() + ' (shade ' + k + ') · ' + R.hex6(c.pc[v - R.FIRST]) + ' · Paint: exactly the brush';
        sw.addEventListener('click', (e) => { if (tool(e) === 'pick') setBrush(c.pc[v - R.FIRST]); else setPc(v, T.brush); });
        sw.addEventListener('mouseenter', () => { T.hit = v; renderView(); });
        sw.addEventListener('mouseleave', () => { T.hit = null; renderView(); });
        row.appendChild(sw);
      }
      box.appendChild(row);
    }
  }
  function renderGen() {
    const box = $('rset-gen'); box.innerHTML = ''; const j = jersey();
    if (!j || !j.gen) { box.textContent = 'No colours.csv row for this jersey.'; return; }
    const c = now(j), o = orig(j);
    for (let n = 0; n < 16; n++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rset-gensw';
      const i = document.createElement('i'); i.style.background = rgb(R.genRgb(c.gen[n]));
      const l = document.createElement('small'); l.textContent = n + ' ' + R.GEN_NAMES[n];
      b.append(i, l);
      if (c.gen[n] !== o.gen[n]) b.classList.add('changed');
      if (!R.GEN_EDIT.includes(n)) b.classList.add('rset-fixed');
      b.dataset.tip = 'Cartridge colour ' + n + ' (' + R.GEN_NAMES[n] + ') · ' + R.genHex(c.gen[n]) + ' · Paint: the nearest Genesis colour to the brush' +
        (R.GEN_EDIT.includes(n) ? '' : ' (not a jersey colour: the art team\'s)');
      b.addEventListener('click', (e) => {
        if (tool(e) === 'pick') { setBrush(R.genRgb(c.gen[n])); return; }
        remember(); now(j).gen[n] = R.genOf(T.brush); changed(); renderAll();
      });
      box.appendChild(b);
    }
  }
  function frames(id) { return $(id).value.split(/[\s,]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 0); }
  /** the jersey's PC sprite palette, or null without NHL 95 PC's files */
  function pcPal(c) {
    const S = st(), j = jersey(); if (!j || !c.pc || S.game !== '95' || !S.base) return null;
    const f = S.files[j.record] || S.files.home || S.files.away, t = R.PCN.indexOf(j.art);
    if (!f || t < 0 || t >= J.teamCount(f.file)) return null;
    return R.pcPalette(J.spritePalette(f.file, t, S.base, j.record), J.getMap(f.file, t), c.pc);
  }
  function draw(fr, colourOf, scale, onPick) {
    const cv = document.createElement('canvas'); cv.width = fr.width; cv.height = fr.height;
    cv.style.width = fr.width * scale + 'px'; cv.style.height = fr.height * scale + 'px';
    const ctx = cv.getContext('2d'), img = ctx.createImageData(fr.width, fr.height);
    for (let i = 0; i < fr.pixels.length; i++) {
      const c = colourOf(fr.pixels[i]); if (!c) continue;
      img.data.set([c[0], c[1], c[2], 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
    const at = (e) => {
      const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * fr.width), y = Math.floor((e.clientY - r.top) / r.height * fr.height);
      return x >= 0 && y >= 0 && x < fr.width && y < fr.height ? fr.pixels[y * fr.width + x] : null;
    };
    if (onPick) {
      cv.addEventListener('click', (e) => onPick(at(e), e, false));
      cv.addEventListener('contextmenu', (e) => { e.preventDefault(); onPick(at(e), e, true); });
      cv.addEventListener('mousemove', (e) => onPick(at(e), e, null));
    }
    return cv;
  }
  function renderView() {
    const box = $('rset-stage'); box.innerHTML = ''; const j = jersey(); if (!j) return;
    const scale = Number($('rset-scale').value), before = $('rset-before').checked;
    const show = before ? [orig(j), now(j)] : [now(j)];
    const S = st();
    for (const c of show) {
      const pal = pcPal(c);
      if (pal && S.sprites) for (const n of frames('rset-pc-frames')) {
        const fr = n + 1 <= S.sprites.numFrames ? S.sprites.renderFrame(n + 1) : null; if (!fr || !fr.width) continue;
        const cv = draw(fr, (v) => (v === 255 ? null : T.hit === v ? [255, 0, 255] : pal[v]), scale, c === show[show.length - 1] ? pcPick(c) : null);
        box.appendChild(fig(cv, (before ? (c === show[0] ? 'before · ' : 'now · ') : '') + 'PC ' + n));
      }
      if (T.gen && c.gen) {
        const gp = R.genPalette(T.gen.combined, c.gen);
        for (const n of frames('rset-gen-frames')) {
          let fr; try { fr = Nhl92Anim.renderFrame(T.gen, n); } catch (e) { continue; }
          if (!fr || !fr.width) continue;
          const cv = draw(fr, (v) => (v ? gp[v] : null), scale, c === show[show.length - 1] ? genPick(c) : null);
          box.appendChild(fig(cv, (before ? (c === show[0] ? 'before · ' : 'now · ') : '') + 'Genesis ' + n));
        }
      }
    }
    if (!box.children.length) box.innerHTML = '<p class="muted">No preview yet: open your NHL 95 PC game folder on the Jerseys tab, and your NHL 94 ROM.</p>';
  }
  function fig(cv, cap) { const f = document.createElement('figure'), c = document.createElement('figcaption'); c.textContent = cap; f.append(cv, c); return f; }
  function partOf(v) {
    if (R.CREST.some((row) => row.includes(v))) return 'crest';
    const p = R.PARTS[v]; return p ? (R.PART_LIST.find((x) => x[0] === p[0]) || [0, p[0]])[1] + ' (shade ' + p[1] + ')' : null;
  }
  function pcPick(c) {
    return (v, e, right) => {
      if (v == null || v === 255) { $('rset-hover').textContent = ''; return; }
      const mine = v >= R.FIRST && partOf(v);
      if (right === null) { $('rset-hover').textContent = 'PC colour number ' + v.toString(16).toUpperCase() + (mine ? ' · ' + mine : ' · not a uniform colour (the art team\'s)'); return; }
      const pal = pcPal(c);
      if (right || tool(e) === 'pick') { if (pal) setBrush(pal[v]); return; }
      if (!mine) { X.status('Colour number ' + v.toString(16).toUpperCase() + ' is not a uniform colour: skin, skates and sticks stay the art team\'s'); return; }
      setPc(v, T.brush);
    };
  }
  function genPick(c) {
    return (v, e, right) => {
      if (!v) { $('rset-hover').textContent = ''; return; }
      const n = v & 15;
      if (right === null) { $('rset-hover').textContent = 'Cartridge colour ' + n + ' · ' + R.GEN_NAMES[n]; return; }
      if (right || tool(e) === 'pick') { setBrush(R.genRgb(c.gen[n])); return; }
      const j = jersey(); remember(); now(j).gen[n] = R.genOf(T.brush); changed(); renderAll();
    };
  }
  function exportText() {
    const lines = []; const done = new Map(); let n = 0;
    for (const s of T.sets) {
      if (!s.season) continue;
      for (const j of s.jerseys) {
        if (!s.edits.has(j.key)) continue;
        const f = R.diffFields(orig(j), s.edits.get(j.key)); if (!f) continue;
        const k = s.season + ' ' + j.team + ' ' + j.jersey;
        if (done.has(k)) { if (done.get(k) !== f) lines.push('# ' + s.label + ' differs for ' + k + ': this line wins'); else continue; }
        done.set(k, f); lines.push(k + ' ' + f); n++;
      }
    }
    const head = R.exportLines([], []).text;
    return { text: head + lines.join('\n') + (lines.length ? '\n' : ''), lines: n };
  }
  function renderOut() {
    const o = exportText(); $('rset-out').value = o.text;
    $('rset-count').textContent = o.lines ? o.lines + ' line' + (o.lines > 1 ? 's' : '') : 'nothing edited yet';
    const noSeason = T.sets.filter((s) => !s.season && s.edits.size);
    if (noSeason.length) $('rset-count').textContent += ' · ' + noSeason.map((s) => s.label).join(', ') + ' has no season: its edits are not exported';
  }
  function setTool(t) { T.tool = t; document.querySelectorAll('[data-rtool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rtool === t))); }

  function tab(on) {
    $('tab-rset').setAttribute('aria-selected', String(on));
    $('rset-main').hidden = !on;
    if (on) {
      for (const id of ['tab-jerseys', 'tab-ice', 'tab-fight']) $(id).setAttribute('aria-selected', 'false');
      document.querySelector('main.jed-main').hidden = true; $('ice-main').hidden = true; $('fight-main').hidden = true;
      X.guard(async () => { await findRom94(); renderAll(); })();
      if (!T.sets.length) X.status('Open a roster set folder (NHL94Genesis-C-Port mods/rosters-modern/sets/…) to edit its jerseys');
    }
  }
  function wire() {
    $('tab-rset').addEventListener('click', () => tab(true));
    for (const id of ['tab-jerseys', 'tab-ice', 'tab-fight']) $(id).addEventListener('click', () => tab(false));
    $('rset-open').addEventListener('click', () => { $('rset-folder').value = ''; $('rset-folder').click(); });
    $('rset-folder').addEventListener('change', X.guard(async (e) => { if (e.target.files.length) await openFolder(e.target.files); }));
    $('rset-set').addEventListener('change', (e) => {
      const old = jersey(); T.set = Number(e.target.value);
      const s = cur(), same = old && s.jerseys.find((j) => j.team === old.team && sigOf(j) === sigOf(old));
      T.key = same ? same.key : old && s.jerseys.find((j) => j.key === old.key) ? old.key : (s.jerseys[0] || {}).key; renderAll();
    });
    $('rset-filter').addEventListener('input', renderList);
    $('rset-open-rom94').addEventListener('click', () => { $('rset-rom94-file').value = ''; $('rset-rom94-file').click(); });
    $('rset-rom94-file').addEventListener('change', X.guard(async (e) => {
      const f = e.target.files[0]; if (!f) return;
      T.rom94 = null; T.gen = null; $('rset-rom94-note').textContent = '';
      try { await tryRom94(new Uint8Array(await f.arrayBuffer()), f.name); } finally { renderView(); }
    }));
    $('rset-picker').addEventListener('input', (e) => setBrush(R.parseHex6(e.target.value)));
    $('rset-hex').addEventListener('change', (e) => { try { setBrush(R.parseHex6(e.target.value.trim())); } catch (err) { X.status(err.message, true); renderBrush(); } });
    document.querySelectorAll('[data-rtool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.rtool)));
    $('rset-crest-body').addEventListener('click', () => { const j = jersey(); if (j && j.pc) setPc(R.CREST[Math.floor(T.cell / 5)][T.cell % 5], now(j).pc[R.BODY - R.FIRST]); });
    $('rset-crest-fill').addEventListener('click', () => {
      const j = jersey(); if (!j || !j.pc) return; remember(); const c = now(j).pc, b = c[R.BODY - R.FIRST];
      for (const row of R.CREST) for (const v of row) c[v - R.FIRST] = b.slice(); changed(); renderAll();
    });
    $('rset-crest-mirror').addEventListener('click', () => {
      const j = jersey(); if (!j || !j.pc) return; remember(); const c = now(j).pc;
      for (const row of R.CREST) { const cs = row.map((v) => c[v - R.FIRST]); row.forEach((v, k) => { c[v - R.FIRST] = cs[4 - k].slice(); }); }
      changed(); renderAll();
    });
    $('rset-undo').addEventListener('click', () => swap(T.undo, T.redo));
    $('rset-redo').addEventListener('click', () => swap(T.redo, T.undo));
    $('rset-revert').addEventListener('click', () => { const j = jersey(); if (!j) return; remember(); cur().edits.set(j.key, R.cloneColours(j)); changed(); renderAll(); });
    $('rset-export').addEventListener('click', X.guard(() => {
      const o = exportText(); if (!o.lines) throw new Error('Nothing edited yet');
      X.download(new TextEncoder().encode(o.text), 'jerseyfixes-studio.txt');
      X.status('jerseyfixes-studio.txt: ' + o.lines + ' line(s) for mods/rosters-modern/jerseyfixes.txt');
    }));
    $('rset-import').addEventListener('click', () => { $('rset-import-file').value = ''; $('rset-import-file').click(); });
    $('rset-import-file').addEventListener('change', X.guard(async (e) => {
      const f = e.target.files[0]; if (!f) return; if (!T.sets.length) throw new Error('Open a roster set folder first');
      const text = await f.text(); let applied = 0;
      for (const s of T.sets) applied += R.applyLines(s, text, (j) => now(j, s)).applied;
      T.undo = []; T.redo = []; renderAll(); X.status(f.name + ': ' + applied + ' jersey line(s) applied (undo history cleared)');
    }));
    $('rset-scale').addEventListener('input', renderView);
    for (const id of ['rset-pc-frames', 'rset-gen-frames']) $(id).addEventListener('change', renderView);
    $('rset-before').addEventListener('change', renderView);
    $('rset-twins').addEventListener('change', () => { if ($('rset-twins').checked) changed(); renderAll(); });
    document.addEventListener('keydown', (e) => {
      if ($('rset-main').hidden) return;
      if (e.key === 'Alt') { T.alt = true; return; }
      if ((e.ctrlKey || e.metaKey) && !/textarea|input/i.test(e.target.tagName)) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) { swap(T.undo, T.redo); e.preventDefault(); }
        else if ((k === 'z' && e.shiftKey) || k === 'y') { swap(T.redo, T.undo); e.preventDefault(); }
        return;
      }
      if (/input|select|textarea/i.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'b') setTool('paint'); else if (k === 'i') setTool('pick');
      else if (k === 'arrowdown' || k === 'arrowup') {
        const s = cur(); if (!s) return; const i = s.jerseys.findIndex((j) => j.key === T.key);
        const n = Math.max(0, Math.min(s.jerseys.length - 1, i + (k === 'arrowdown' ? 1 : -1))); T.key = s.jerseys[n].key; renderAll(); e.preventDefault();
      }
    });
    document.addEventListener('keyup', (e) => { if (e.key === 'Alt') T.alt = false; });
    window.addEventListener('blur', () => { T.alt = false; });
    X.loaded.push(() => { if (!$('rset-main').hidden) X.guard(async () => { await findRom94(); renderAll(); })(); });
  }
  wire();
  window.JedRosterSets = { state: T, openFolder, tab, exportText };
}());
