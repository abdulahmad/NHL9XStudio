/* Genesis part of the Jerseys tab (jed.js): the team's NHL 94 Genesis jersey next to its PC one. View shows the PC
 * sprites, the cartridge's (its skater frames with the team's 16 colours from your NHL 94 ROM, lib/rom94.js teamWords)
 * or both; Edit switches the middle column between the PC team palette and the Genesis colours; PC → Genesis and
 * Genesis → PC make one from the other (lib/roster-jerseys.js pcToGen / genToPc, the rules the C port's roster scripts use).
 * The ROM is never changed: edited Genesis jerseys export as GENPALS.TXT (TEAM side and 16 palette words) or a .pal. */
(function () {
  'use strict';
  const R = NhlRosterJerseys, J = NhlPcJersey, R94 = NhlRom94, X = window.JedShared;
  const $ = (id) => document.getElementById(id);
  const G94 = { record: '94', boundsAt: 2, sprites: 384634, hotlist: 672968, palette: 366884 };
  const G = { rom: null, sheet: null, edit: 'pc', view: 'pc', sel: 12, frame: 1, edits: new Map(), undo: [], hover: null };
  const rgb = (c) => 'rgb(' + c.join(',') + ')';
  const key = (c) => c.code + ' ' + c.side;
  /** the team's 16 words as the ROM has them, or null */
  function romWords(c) {
    if (!G.rom) return null;
    const both = [true, false].map((h) => R94.teamWords(G.rom, c.code.toLowerCase(), h)).filter(Boolean);
    if (both.length < 2) return both[0] || null;
    // the cartridge's home is its white jersey and the PC's home record its dark one: the jersey as light as the PC's
    const body = R.lum((X.teamPalette()[R.BODY] || [0, 0, 0]).slice(0, 3)); // (0xA5, the jersey's body)
    return both.reduce((a, b) => (Math.abs(R.lum(R.genRgb(b[12])) - body) < Math.abs(R.lum(R.genRgb(a[12])) - body) ? b : a));
  }
  /** the team's 16 words now (edited or the ROM's) */
  function words(c = X.current()) {
    if (!c) return null; const k = key(c);
    if (G.edits.has(k)) return G.edits.get(k);
    return romWords(c);
  }
  function setWords(c, w) { G.edits.set(key(c), w); }

  async function tryRom(bytes, name) {
    G.rom = R94.open(bytes); G.sheet = Nhl92Sheet.parseSheet(G.rom.data, G94);
    $('jedg-note').textContent = 'NHL 94 ROM' + (name ? ' · ' + name : '') + ' · 16 colours of this team and side';
  }
  async function findRom() {
    if (G.rom) return;
    const S = X.state;
    if (S.sources && S.sources.kind === 'local') {
      for (const [rel, bytes] of S.sources.map) {
        if (bytes.length !== 0x100000 && bytes.length !== 0x100200) continue;
        try { await tryRom(bytes, rel.split('/').pop()); return; } catch (e) { /* not it */ }
      }
    }
    try { const r = await fetch('api/games/nhl94/rom'); if (r.ok) await tryRom(new Uint8Array(await r.arrayBuffer()), 'from the server'); } catch (e) { /* none */ }
  }

  /** the PC jersey's 112 uniform colours (0x90 ...) as the sprites show them */
  function pc112() { const p = X.teamPalette(); return Array.from({ length: R.COUNT }, (_, i) => (p[R.FIRST + i] || [0, 0, 0]).slice(0, 3)); }

  // ---- UI ----
  function render() {
    document.querySelectorAll('[data-jedit]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.jedit === G.edit)));
    document.querySelectorAll('[data-jview]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.jview === G.view)));
    $('jedg-pane').hidden = G.edit !== 'gen'; $('jed-pcpane').hidden = G.edit === 'gen';
    $('jedg-frame-row').hidden = G.view === 'pc';
    const stage = $('jed-stage'); stage.classList.toggle('view-gen', G.view === 'gen'); stage.classList.toggle('view-both', G.view === 'both');
    if (G.edit === 'gen') renderPane();
    renderFrame();
  }
  function renderPane() {
    const c = X.current(), w = words(c), box = $('jedg-swatches'); box.innerHTML = '';
    if (!c) { box.textContent = 'Open an NHL 95 PC (or 94 PC) game folder first.'; return; }
    if (!w) { box.textContent = G.rom ? 'The NHL 94 ROM has no ' + c.code + '.' : 'Open your NHL 94 ROM to see this team\'s Genesis jersey.'; return; }
    const o = romWords(c);
    for (let n = 0; n < 16; n++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rset-gensw';
      const i = document.createElement('i'); i.style.background = rgb(R.genRgb(w[n]));
      const l = document.createElement('small'); l.textContent = n + ' ' + R.GEN_NAMES[n] + ' ';
      const s = document.createElement('span'); s.textContent = R.genHex(w[n]); l.appendChild(s);
      b.append(i, l); b.setAttribute('aria-selected', String(n === G.sel));
      if (o && w[n] !== o[n]) b.classList.add('changed');
      b.dataset.tip = 'Genesis colour ' + n + ' (' + R.GEN_NAMES[n] + ') · ' + R.genHex(w[n]);
      b.addEventListener('click', () => { G.sel = n; renderPane(); });
      b.addEventListener('mouseenter', () => { G.hover = n; drawOverlay(); });
      b.addEventListener('mouseleave', () => { G.hover = null; drawOverlay(); });
      box.appendChild(b);
    }
    const col = R.genRgb(w[G.sel]);
    $('jedg-big').style.background = rgb(col); $('jedg-name').textContent = 'Genesis colour ' + G.sel + ' · ' + R.GEN_NAMES[G.sel];
    $('jedg-word').textContent = R.genHex(w[G.sel]) + ' · ' + R.hex6(col);
    ['r', 'g', 'b'].forEach((k, i) => { const v = (w[G.sel] >> (4 * i + 1)) & 7; for (const id of ['jedg-' + k, 'jedg-' + k + 'n']) if (document.activeElement !== $(id)) $(id).value = String(v); });
    if (document.activeElement !== $('jedg-hex')) $('jedg-hex').value = R.hex6(col);
    $('jedg-picker').value = '#' + R.hex6(col).toLowerCase();
  }
  function setColour(word) {
    const c = X.current(), w = words(c); if (!w) return;
    if (w[G.sel] === word) return;
    G.undo.push({ k: key(c), w: w.slice() });
    const n = w.slice(); n[G.sel] = word; setWords(c, n); render();
  }
  function renderFrame() {
    const fig = $('jedg-figure'), c = X.current(), w = words(c);
    fig.hidden = G.view === 'pc';
    if (fig.hidden) return;
    const cv = $('jedg-canvas'), cap = $('jedg-cap');
    // Follow PC frame (on): the Genesis picture of the PC frame shown (the frame-pairs list: its 94G frame, or the backport's)
    const RS = window.JedRosterSets, follow = $('jedg-follow').checked && RS && X.state.frame ? RS.genForPc(X.state.frame - 1) : null;
    if (follow && follow.g) G.frame = follow.g;
    $('jedg-frame').disabled = Boolean(follow);
    let f = null; try { f = follow && follow.back ? follow.back : G.sheet ? Nhl92Anim.renderFrame(G.sheet, G.frame) : null; } catch (e) { f = null; }
    if (!f || !f.width || !w) { cv.width = 1; cv.height = 1; cap.textContent = !G.rom ? 'Genesis: open your NHL 94 ROM' : !w ? 'Genesis: no ' + (c ? c.code : 'team') + ' in the NHL 94 ROM' : 'Genesis: empty frame'; return; }
    const pal = R.genPalette(G.sheet.combined, w), scale = Number($('jed-scale').value);
    cv.width = f.width; cv.height = f.height; cv.style.width = f.width * scale + 'px'; cv.style.height = f.height * scale + 'px';
    const ctx = cv.getContext('2d'), img = ctx.createImageData(f.width, f.height);
    for (let i = 0; i < f.pixels.length; i++) { const v = f.pixels[i]; if (!v) continue; const col = pal[v]; img.data.set([col[0], col[1], col[2], 255], i * 4); }
    ctx.putImageData(img, 0, 0); cv._f = f;
    cap.textContent = 'Genesis · ' + c.code + ' ' + c.side + ' · ' + (follow ? follow.label : '94G:' + G.frame); $('jedg-frame').value = String(G.frame);
    $('jedg-frame').max = String(G.sheet.numFrames);
    drawOverlay();
  }
  function drawOverlay() {
    const cv = $('jedg-canvas'), o = $('jedg-overlay'), f = cv._f; if (!f || $('jedg-figure').hidden) return;
    const s = Number($('jed-scale').value); o.width = f.width * s; o.height = f.height * s; o.style.width = o.width + 'px'; o.style.height = o.height + 'px';
    const ctx = o.getContext('2d'); ctx.clearRect(0, 0, o.width, o.height); if (G.hover == null) return;
    ctx.fillStyle = 'rgba(255,0,255,0.45)';
    for (let i = 0; i < f.pixels.length; i++) if (f.pixels[i] && (f.pixels[i] & 15) === G.hover && f.pixels[i] >= 32 && f.pixels[i] < 48) ctx.fillRect((i % f.width) * s, Math.floor(i / f.width) * s, s, s);
  }

  function wire() {
    document.querySelectorAll('[data-jedit]').forEach((b) => b.addEventListener('click', X.guard(async () => { G.edit = b.dataset.jedit; render(); if (G.edit === 'gen') { await findRom(); render(); } })));
    document.querySelectorAll('[data-jview]').forEach((b) => b.addEventListener('click', X.guard(async () => { G.view = b.dataset.jview; render(); if (G.view !== 'pc') { await findRom(); if (window.JedRosterSets) await window.JedRosterSets.loadPairs(); render(); } })));
    $('jedg-open-rom').addEventListener('click', () => { $('jedg-rom-file').value = ''; $('jedg-rom-file').click(); });
    $('jedg-rom-file').addEventListener('change', X.guard(async (e) => { const f = e.target.files[0]; if (!f) return; G.rom = null; G.sheet = null; try { await tryRom(new Uint8Array(await f.arrayBuffer()), f.name); } finally { render(); } }));
    $('jedg-follow').addEventListener('change', () => renderFrame());
    $('jedg-frame').addEventListener('change', (e) => { const n = Math.floor(Number(e.target.value)); if (G.sheet && n >= 1 && n <= G.sheet.numFrames) { G.frame = n; renderFrame(); } });
    ['r', 'g', 'b'].forEach((k, i) => {
      const set = (v) => { const w = words(); if (!w) return; const x = Math.max(0, Math.min(7, Number(v) || 0)) * 2; setColour((w[G.sel] & ~(0xF << (4 * i))) | (x << (4 * i))); };
      $('jedg-' + k).addEventListener('input', (e) => set(e.target.value));
      $('jedg-' + k + 'n').addEventListener('change', (e) => set(e.target.value));
    });
    $('jedg-hex').addEventListener('change', (e) => { try { setColour(R.genOf(R.parseHex6(e.target.value.trim()))); } catch (err) { X.status(err.message, true); } });
    $('jedg-picker').addEventListener('input', (e) => setColour(R.genOf(R.parseHex6(e.target.value))));
    $('jedg-reset').addEventListener('click', () => { const c = X.current(); if (!c) return; const w = words(c); if (w) G.undo.push({ k: key(c), w: w.slice() }); G.edits.delete(key(c)); render(); });
    $('jedg-pc2gen').addEventListener('click', X.guard(async () => {
      await findRom(); const c = X.current(); if (!c) throw new Error('Open a game folder first');
      const w = words(c); if (!w) throw new Error(G.rom ? 'The NHL 94 ROM has no ' + c.code : 'Open your NHL 94 ROM first (its skin, stick and glove colours are kept)');
      G.undo.push({ k: key(c), w: w.slice() }); setWords(c, R.pcToGen(pc112(), w, window.NhlPcsFit ? { fit: window.NhlPcsFit } : null));
      if (G.view === 'pc') G.view = 'both'; render(); X.status(c.code + ' ' + c.side + ': Genesis jersey made from the PC one');
    }));
    $('jedg-gen2pc').addEventListener('click', X.guard(async () => {
      await findRom(); const c = X.current(); if (!c) throw new Error('Open a game folder first');
      const w = words(c); if (!w) throw new Error(G.rom ? 'The NHL 94 ROM has no ' + c.code : 'Open your NHL 94 ROM first');
      const want = R.genToPc(w, pc112()), map = J.getMap(c.file, c.team), slots = new Map();
      // each team colour slot the uniform's numbers point at takes the colour of its lightest shade's number
      for (const [v, p] of Object.entries(R.PARTS)) {
        const t = map[v]; if (t < 128 || t >= 192) continue;
        const k = p[1], had = slots.get(t);
        if (!had || k > had.k) slots.set(t, { k, c: want[v - R.FIRST] });
      }
      X.remember();
      for (const [t, x] of slots) J.setColor(c.file, c.team, t - 128, x.c.map(J.to6));
      X.edited(); X.status(c.code + ' ' + c.side + ': ' + slots.size + ' PC team colours made from the Genesis jersey (Undo to take it back)');
    }));
    $('jedg-export').addEventListener('click', X.guard(() => {
      if (!G.edits.size) throw new Error('No Genesis jersey edited yet');
      const lines = ['# NHL9X Studio: NHL 94 Genesis team palettes (16 words, 0BGR, as the ROM stores them) edited on the Jerseys tab'];
      for (const [k, w] of G.edits) lines.push(k + ' ' + w.map(R.genHex).join(' '));
      X.download(new TextEncoder().encode(lines.join('\n') + '\n'), 'GENPALS.TXT'); X.status('GENPALS.TXT: ' + G.edits.size + ' jersey(s)');
    }));
    $('jedg-export-pal').addEventListener('click', X.guard(() => {
      const c = X.current(), w = words(c); if (!w) throw new Error('No Genesis jersey on screen');
      const b = new Uint8Array(32); w.forEach((x, i) => { b[i * 2] = x >> 8; b[i * 2 + 1] = x & 255; });
      X.download(b, c.code + '_' + c.side + '.pal');
    }));
    $('jedg-import').addEventListener('click', () => { $('jedg-import-file').value = ''; $('jedg-import-file').click(); });
    $('jedg-import-file').addEventListener('change', X.guard(async (e) => {
      const f = e.target.files[0]; if (!f) return; let n = 0;
      for (const line of (await f.text()).split(/\r?\n/)) {
        const p = line.trim().split(/\s+/); if (line.startsWith('#') || p.length !== 18) continue;
        const w = p.slice(2).map((x) => parseInt(x, 16)); if (w.some((x) => !Number.isFinite(x))) continue;
        G.edits.set(p[0].toUpperCase() + ' ' + p[1].toLowerCase(), w); n++;
      }
      render(); X.status(f.name + ': ' + n + ' Genesis jersey(s)');
    }));
    document.addEventListener('keydown', (e) => {
      if (document.querySelector('main.jed-main').hidden || G.edit !== 'gen') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && G.undo.length) {
        const u = G.undo.pop(); G.edits.set(u.k, u.w); render(); e.preventDefault(); e.stopImmediatePropagation();
      }
    }, true);
    X.rendered.push(() => { if (G.edit === 'gen') renderPane(); renderFrame(); });
    X.loaded.push(() => { if (G.view === 'pc' && G.edit !== 'gen') return; X.guard(async () => { await findRom(); render(); })(); });
  }
  wire();
  window.JedGenesis = { state: G, findRom, words };
}());
