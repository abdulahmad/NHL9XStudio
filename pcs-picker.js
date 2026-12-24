/* The PC-style jerseys ROM mod's templates and fallbacks for a league: on the Build ROM page (mods.html: the PC sprites row's
 * preview, ctx.room() = the page's picks and biggest size), and before that the League editor's "Mods (ROM)" tab, which
 * also set up the league's cartridge (mods, size: rosters.ini rom_*).
 *
 * 1. The ROM: which mods are in it and how big it is say how many templates fit (lib/pcs-room.js): base templates in every
 *    cartridge's 4 MB, one more for each SSF2 bank.
 * 2. Base templates: the best sets first (worst jersey, then the average), pick a row or the templates themselves.
 * 3. SSF2 templates: filled in automatically (each the one that helps the worst jersey most); add or drop any.
 * 4. Fallbacks: only the jerseys that have no template of their own on that ROM, worst first, each starting on its closest
 *    template; click another to pick it. One section; inner tabs are the plain 4 MB cartridge vs the same ROM with SSF2 banks.
 * Everything is written to the league's pcsprites-templates.csv and pcsprites.csv, which the ROM build reads.
 * The fit (how a jersey looks on a template, dE) is lib/pcs-fit.js, the mod's own maths. Previews draw NHL 95 PC's sprites
 * from the game folder opened on PC jerseys, or from the server roms/nhl95pc when node server.js has them (else colour swatches). */
(function () {
  'use strict';
  const F = window.NhlPcsFit, R = window.NhlPcsRoom;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const KEY = 'pcsPicker.room';
  const POSES = [369, 605];
  const M = window.NhlRomMods;
  const LOOKS = ['ice-white', 'rink-solid', 'rink-modern', 'bench-floor'];
  const RINK_SLICE = { forward: [352346, 377864], reverse: [741760, 767214] };
  const RINK_VIEW = { forward: [232, 512], reverse: [168, 448] };
  const P = { key: '', js: [], ts: [], E: null, base: [], ssf2: [], picks: { base: new Map(), ssf2: new Map() }, tier: 'base', onlyFar: false, loaded: false, open: new Set(), rom: null, jims: null, raw: null, looks: {}, romLoad: null, lookDraw: 0, renderGen: 0, spriteHook: false, bundleSprites: null };
  // The ROM's set-up is the league's own (Abdul 2026-12-08: the league's configuration says what the ROM is): rosters.ini
  // rom_preset, rom_mods (names, space between) and rom_size (MB). The port reads rosters.ini key by key and skips these.
  // A league without them starts from the last set-up used here (localStorage), not saved in it until something is picked.
  let CTX = null;
  const lastRoom = () => { try { return Object.assign({ preset: 'optionB', mods: R.OPTION_B.slice(), mb: 10 }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { preset: 'optionB', mods: R.OPTION_B.slice(), mb: 10 }; } };
  function roomSet() {
    // (on the Build ROM page the ROM is set up on the page's own bar: ctx.room() = { preset, mods, mb })
    if (CTX && CTX.room) return Object.assign({ inLeague: true }, CTX.room());
    const L = CTX && CTX.L(), NL = CTX && CTX.NL;
    if (L && NL.getIni(L, 'rom_mods') !== '') {
      return { preset: NL.getIni(L, 'rom_preset') || 'custom', mods: NL.getIni(L, 'rom_mods').split(/[\s,]+/).filter(Boolean), mb: Number(NL.getIni(L, 'rom_size')) || 4, inLeague: true };
    }
    return Object.assign(lastRoom(), { inLeague: false });
  }
  function saveRoom(r) {
    const keep = { preset: r.preset, mods: r.mods, mb: r.mb };
    localStorage.setItem(KEY, JSON.stringify(keep));
    const L = CTX && CTX.L(); if (!L) return;
    CTX.NL.setIni(L, 'rom_preset', r.preset); CTX.NL.setIni(L, 'rom_mods', r.mods.join(' ')); CTX.NL.setIni(L, 'rom_size', String(r.mb));
  }
  /** the league's saved ROM presets (lib/rom-mods.js leaguePresets: rosters.ini rom_preset_<id>) */
  function leagueSaved(ctx) {
    const t = ctx && ctx.files ? ctx.files()['rosters.ini'] : '';
    const text = t == null ? '' : typeof t === 'string' ? t : new TextDecoder('latin1').decode(t);
    return window.NhlRomMods && window.NhlRomMods.leaguePresets ? window.NhlRomMods.leaguePresets(text) : [];
  }
  /** the ROM mods list's measured sizes (mod.json cost) for the mods pcs-room.js has no number for */
  const modSizes = () => Object.fromEntries((CTX ? CTX.romMods() : []).filter((m) => m.cost).map((m) => [m.name, { code: (m.cost.lowBytes || 0) + (m.cost.codeBytes || 0), high: m.cost.highBytes || 0 }]));
  // sections and mod groups folded or open, as last left
  const FOLDS = 'pcsPicker.folds';
  const folds = (() => { try { return JSON.parse(localStorage.getItem(FOLDS)) || {}; } catch (e) { return {}; } })();
  const isOpen = (k, d) => (k in folds ? folds[k] : d);
  const fmt = (x) => (x === Infinity ? '—' : x.toFixed(1));
  const hjOnly = (cols) => cols.filter((j) => /^(home|away)$/.test(P.js[j].jersey));

  // Yoke line 1 (0xA2) is light on every ROM size (Abdul 2026-12-21: "lets do it everywhere for now and if it ends up being
  // a problem we can switch ... an option on the fallback page for each size"). rosters.ini rom_yoke1_medium lists the sizes
  // (MB, 999 = unlimited) that keep it medium like the other yoke lines; NHL94Genesis mods/pcsprites makeData.js reads it.
  const yokeMedium = (ctx) => new Set(String(ctx.NL.getIni(ctx.L(), 'rom_yoke1_medium') || '').split(/[\s,]+/).filter(Boolean).map(Number));
  function setYokeMedium(ctx, mb, medium) {
    const m = yokeMedium(ctx); if (medium) m.add(mb); else m.delete(mb);
    ctx.NL.setIni(ctx.L(), 'rom_yoke1_medium', [...m].sort((a, b) => a - b).join(' '));
  }
  const sizeName = (mb) => (mb === 999 ? 'unlimited' : mb + ' MB');
  const yokeBox = (ctx, mb, label) => '<label class="check"><input type="checkbox" data-pcs-yoke1="' + mb + '"' + (yokeMedium(ctx).has(mb) ? '' : ' checked') + '> ' + label + '</label>';

  const csvText = (ctx) => { const src = ctx.files()['pcjerseys.csv']; return src == null ? '' : typeof src === 'string' ? src : new TextDecoder('latin1').decode(src); };
  function keyOf(ctx, text) { const mode = yokeMedium(ctx).has(P.tier === 'ssf2' ? roomSet().mb : 4) ? 'medium' : 'light'; return { mode, key: text + '\0' + mode }; }
  // ---- the league's numbers (worked out again when pcjerseys.csv changes) ----
  function compute(ctx) {
    const src = ctx.files()['pcjerseys.csv'];
    const text = src == null ? '' : typeof src === 'string' ? src : new TextDecoder('latin1').decode(src);
    // (yoke line 1 light or medium, as the ROM makes the open tab's size: rosters.ini rom_yoke1_medium. Its switches work the
    // whole page out again, templates included, so the effect shows at once: Abdul 2026-12-21)
    const { mode, key } = keyOf(ctx, text);
    if (key === P.key && P.E) return;
    // the same league with yoke line 1 the other way: a plan kept in the league stays (templates and picks by name) across the
    // new numbers; the automatic plan is picked again for them
    const carry = P.E && P.loaded && P.fromFiles && P.key.split('\0')[0] === text ? { base: P.base.map((i) => P.ts[i].name), ssf2: P.ssf2.map((i) => P.ts[i].name),
      picks: Object.fromEntries(['base', 'ssf2'].map((k) => [k, [...P.picks[k]].map(([n, i]) => [n, P.ts[i].name])])), fromFiles: P.fromFiles } : null;
    F.setYoke1(mode);
    P.key = key; P.js = F.jerseys(text);
    P.ts = F.templates(P.js);
    // E: how far off each jersey looks on each template (picks the template set); EY adds the yoke rule (picks each jersey's
    // template among the chosen ones), as the cartridge build does (gen7.py)
    { const m = F.fitMatrices(P.js, P.ts); P.E = m.E; P.EY = m.EY; }
    // template names: the first home or away jersey in it (what the CSV and the build call it)
    for (const t of P.ts) t.name = t.members.find((m) => /\s(home|away)$/.test(m)) || t.members[0];
    P.loaded = false;
    if (carry) {
      const idx = (names) => [...new Set(names.map(tIndex).filter((i) => i >= 0))];
      P.base = idx(carry.base); P.ssf2 = idx(carry.ssf2).filter((i) => !P.base.includes(i));
      P.picks = { base: new Map(), ssf2: new Map() };
      for (const k of ['base', 'ssf2']) for (const [n, tn] of carry.picks[k]) { const i = tIndex(tn); if (i >= 0) P.picks[k].set(n, i); }
      P.fromFiles = carry.fromFiles; P.loaded = true;
    }
  }
  const tIndex = (name) => P.ts.findIndex((t) => t.members.some((m) => m.toLowerCase() === String(name).toLowerCase()));
  /** the plan from the league's files, or the automatic one */
  function loadPlan(ctx, room) {
    const NL = ctx.NL, L = ctx.L();
    const ts = NL.templates(L);
    P.base = ts.filter((t) => t.bank === '0').map((t) => tIndex(t.template)).filter((i) => i >= 0);
    P.ssf2 = ts.filter((t) => Number(t.bank) >= 8).sort((a, b) => Number(a.bank) - Number(b.bank)).map((t) => tIndex(t.template)).filter((i) => i >= 0 && !P.base.includes(i));
    P.picks = { base: new Map(), ssf2: new Map() };
    for (const p of NL.pcsPicks(L)) {
      const name = p.team + ' ' + p.jersey;
      if (p.base_template) { const i = tIndex(p.base_template); if (i >= 0) P.picks.base.set(name, i); }
      if (p.ssf2_template) { const i = tIndex(p.ssf2_template); if (i >= 0) P.picks.ssf2.set(name, i); }
    }
    P.fromFiles = ts.length > 0;
    if (!P.base.length) P.base = autoBase(room.base);
    if (!P.fromFiles) P.ssf2 = autoSsf2(room.ssf2);
    P.loaded = true;
  }
  const cols = () => hjOnly(P.js.map((_, j) => j));
  const generic = () => P.ts.map((t, i) => (t.generic ? i : -1)).filter((i) => i >= 0);
  function autoBase(n) { const sets = F.bestSets(P.E, generic(), n, cols(), 1); return sets.length ? sets[0].set : []; }
  function autoSsf2(n) { return F.greedy(P.E, P.base, n, cols()); }

  // ---- writing ----
  function write(ctx) {
    const tpl = [];
    P.base.forEach((i) => tpl.push({ template: P.ts[i].name, bank: '0', jerseys: P.ts[i].members }));
    P.ssf2.forEach((i, k) => tpl.push({ template: P.ts[i].name, bank: String(8 + k), jerseys: P.ts[i].members }));
    const picks = [];
    for (let j = 0; j < P.js.length; j++) {
      const b = pickOf('base', j), s = pickOf('ssf2', j);
      if (b.exact && s.exact) continue;
      picks.push({ team: P.js[j].team, jersey: P.js[j].jersey, base_template: b.exact ? '' : P.ts[b.t].name, ssf2_template: s.exact ? '' : P.ts[s.t].name });
    }
    ctx.NL.setPcsPlan(ctx.L(), { templates: tpl, picks });
    P.fromFiles = true;
    ctx.changed();
  }
  const tierSet = (tier) => (tier === 'base' ? P.base : P.base.concat(P.ssf2));
  /** jersey j on a tier: { t, dE, exact, auto } */
  function pickOf(tier, j) {
    const set = tierSet(tier), name = P.js[j].name;
    const own = set.find((t) => P.ts[t].members.includes(name));
    if (own != null) return { t: own, dE: 0, exact: true, auto: true };
    let best = -1; for (const t of set) if (best < 0 || P.EY[t][j] < P.EY[best][j]) best = t;
    const want = P.picks[tier].get(name);
    const t = want != null && set.includes(want) ? want : best;
    return { t, dE: t < 0 ? Infinity : P.E[t][j], exact: false, auto: t === best };
  }

  // ---- drawing ----
  function bundledSprites() {
    if (P.bundleSprites) return P.bundleSprites;
    const B = window.NhlPcsPreviewSprites;
    if (!B || !B.bundle || !window.Nhl95Pc) return null;
    const bank = Nhl95Pc.openSpriteBundle(B.bundle, 'nhl95pc');
    if (!POSES.every((k) => { const f = bank.renderFrame(k); return f && f.width > 1; })) return null;
    P.bundleSprites = bank;
    return bank;
  }
  function spritesReady() {
    const X = window.JedShared;
    if (X && X.pcsSpritesReady && X.pcsSpritesReady()) return true;
    return Boolean(bundledSprites());
  }
  function previewSpriteBank() {
    const X = window.JedShared, S = X && X.state;
    // (NHL 95 PC's pictures with Abdul's edits, as the ROM's PC sprites mod draws them: lib/pc95-sprite-edits.js)
    if (X && X.pcsSpritesReady && X.pcsSpritesReady()) {
      if (S.game !== '95' || !window.NhlPc95SpriteEdits) return S.sprites;
      if (P.editedFor !== S.sprites) { P.editedFor = S.sprites; P.editedBank = NhlPc95SpriteEdits.edited(S.sprites); }
      return P.editedBank;
    }
    return bundledSprites();
  }
  async function ensurePcSprites() {
    if (spritesReady()) return true;
    const X = window.JedShared;
    if (X && X.ensurePcSprites) await X.ensurePcSprites();
    return spritesReady();
  }
  function previewNotice() {
    return '<p class="pcs-preview-warn"><b>Jersey previews could not be drawn.</b> Reload the page; bundled sprites should load automatically. For full-quality poses, use <b>Open game folder</b> on <b>PC jerseys</b> or serve <span class="mono">roms/nhl95pc</span>.</p>';
  }

  function drawLook(cv, colours, poses, scale) {
    const bank = previewSpriteBank(), LUTI = F.DATA.LUTI;
    const fs = (poses || POSES).map((k) => {
      if (!bank) return null;
      const f = bank.renderFrame(k);
      return f && f.width > 1 ? f : null;
    }).filter(Boolean);
    const ctx = cv.getContext('2d');
    if (!fs.length) {   // swatches: the jersey's colours, most painted first
      const seen = new Map();
      for (const it of F.ITEMS) { const c = colours[it]; if (!c) continue; const k = c.join(); seen.set(k, (seen.get(k) || 0) + (F.DATA.IW[it] || 0)); }
      const list = [...seen].sort((a, b) => b[1] - a[1]).map(([k]) => k.split(',').map(Number));
      cv.width = 8 * list.length; cv.height = 8; cv.style.width = 12 * list.length + 'px'; cv.style.height = '12px';
      list.forEach((c, i) => { ctx.fillStyle = 'rgb(' + c + ')'; ctx.fillRect(i * 8, 0, 8, 8); });
      return;
    }
    const gap = 4, w = fs.reduce((s, f) => s + f.width, 0) + gap * (fs.length - 1), h = Math.max(...fs.map((f) => f.height));
    cv.width = w; cv.height = h; cv.style.width = w * (scale || 2) + 'px'; cv.style.height = h * (scale || 2) + 'px';
    const img = ctx.createImageData(w, h); let x0 = 0;
    for (const f of fs) {
      for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) {
        const v = f.pixels[y * f.width + x], it = LUTI[v]; if (it == null) continue;
        const c = it === 'S' ? [60, 90, 150] : (colours.crest && colours.crest[v]) || colours[it]; if (!c) continue;   // (0xC0-0xF3: the crest)
        const o = ((h - f.height + y) * w + x0 + x) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = it === 'S' ? 120 : 255;
      }
      x0 += f.width + gap;
    }
    ctx.putImageData(img, 0, 0);
  }
  const lookOf = (j, t) => { const look = t == null ? F.own(P.js[j]) : F.onTemplate(P.js[j], P.ts[t].P).got; return Object.assign({}, look, { crest: t == null ? Object.fromEntries(P.js[j].crest.map((c, i) => [0xC0 + i, c])) : F.crestOn(P.js[j], look) }); };

  /** the ROM map (public/rom-map.js): where these mods go in the ROM, and missed frames; nothing without the mods list */
  function romMapHtml(ctx, mods) {
    const D = ctx.romData ? ctx.romData() : null;
    if (!D || !window.NhlRomMap || !window.NhlRomMods) return '';
    const known = new Set(D.mods.map((m) => m.name));
    let built = [];
    try { built = window.NhlRomMods.resolve(D, mods.filter((n) => known.has(n))).map((m) => m.name); } catch (e) { return '<p class="muted">' + esc(e.message) + '</p>'; }
    return '<div class="rom-map pcs-map">' + window.NhlRomMap.html(D, built) + '</div>';
  }

  const art = () => window.NhlRinkArt;
  const lookMods = (mods) => mods.filter((n) => LOOKS.includes(n));
  function teamPal(ctx, abbr, which) {
    const text = ctx.files()['colours.csv']; if (!text || !abbr) return null;
    const lines = text.replace(/\r/g, '').split('\n').filter((x) => x.trim() && !x.startsWith('#'));
    const head = (lines.shift() || '').split(',').map((k) => k.trim().toLowerCase());
    const iTeam = head.indexOf('team'), iPal = head.indexOf('palette'), iCol = head.indexOf('colours');
    if (iTeam < 0 || iPal < 0 || iCol < 0) return null;
    for (const line of lines) {
      const c = line.split(','); const team = (c[iTeam] || '').trim().toUpperCase(), pal = (c[iPal] || '').trim().toLowerCase();
      if (team === abbr && pal === which) return (c[iCol] || '').split(/\s+/).filter(Boolean).map((w) => parseInt(w, 16));
    }
    return null;
  }
  function homeTeam(ctx) {
    const ts = ctx.NL.teams(ctx.L()); const bos = ts.find((t) => t.abbr === 'BOS'); return (bos || ts[0] || {}).abbr || 'BOS';
  }
  function resolveMods(ctx, mods) {
    const D = ctx.romData();
    if (!D || !M) return mods;
    try { return M.resolve(D, mods).map((m) => m.name); } catch (e) { return mods; }
  }
  function drawnJim(ctx, rink, mods) {
    const on = lookMods(resolveMods(ctx, mods));
    if (!on.length || !art()) return null;
    const key = rink + ':' + on.join(',');
    if (!(key in P.looks)) P.looks[key] = art().redraw(P.raw[rink], rink === 'forward' ? 'IceRink94' : 'IceRink94Reverse', { mods: on }).jim;
    return P.looks[key];
  }
  async function ensureRom() {
    if (P.rom) return true;
    if (P.romLoad) return P.romLoad;
    P.romLoad = (async () => {
      try {
        if (!M) return false;
        const r = await fetch('api/games/nhl94/rom');
        if (!r.ok) return false;
        let bytes = new Uint8Array(await r.arrayBuffer());
        if (bytes.length === 0x100200) bytes = bytes.subarray(0x200);
        P.rom = bytes;
        P.raw = { forward: bytes.slice(...RINK_SLICE.forward), reverse: bytes.slice(...RINK_SLICE.reverse) };
        P.jims = { forward: M.parseJim(P.raw.forward), reverse: M.parseJim(P.raw.reverse) };
        P.looks = {};
        return true;
      } catch (e) { return false; }
      finally { P.romLoad = null; }
    })();
    return P.romLoad;
  }
  /** rink rows as RGBA, with look mods and this league's home/away colours */
  async function rinkPic(ctx, rink, mods) {
    const drawn = drawnJim(ctx, rink, mods), base = drawn ? M.parseJim(drawn) : P.jims[rink];
    const j = { ...base, tiles: base.tiles.slice(), map: base.map.slice() }, pal = base.pal.slice();
    const homeAbbr = homeTeam(ctx), awayAbbr = ctx.NL.teams(ctx.L()).map((t) => t.abbr).find((t) => t !== homeAbbr);
    const home = teamPal(ctx, homeAbbr, 'home'), aw = teamPal(ctx, awayAbbr, 'away');
    if (home) for (let k = 1; k < 16; k++) pal[32 + k] = home[k];
    if (aw) for (let k = 1; k < 16; k++) pal[48 + k] = aw[k];
    const r = M.rasterize(j, pal, art() ? art().RINK_ROWS : 0);
    const [a, b] = RINK_VIEW[rink], out = r.rgba.slice(a * r.width * 4, b * r.width * 4);
    return { width: r.width, height: b - a, rgba: out };
  }
  function canvasOf(p, scale) {
    const c = document.createElement('canvas'); c.width = p.width; c.height = p.height; c.style.width = p.width * scale + 'px';
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.rgba), p.width, p.height), 0, 0);
    return c;
  }
  function drawLookPics(box, ctx, mods) {
    const el = box.querySelector('.pcs-lookpics'); if (!el) return;
    const on = lookMods(mods);
    if (!on.length) { el.innerHTML = ''; return; }
    if (!art()) { el.innerHTML = '<p class="muted">Look-mod rink previews need <span class="mono">lib/rink-art.js</span> (reload with the server).</p>'; return; }
    const me = ++P.lookDraw;
    ensureRom().then(async (ok) => {
      if (me !== P.lookDraw) return;
      if (!ok) { el.innerHTML = '<p class="muted">Open or serve an NHL 94 ROM to preview look mods (' + esc(on.join(', ')) + ').</p>'; return; }
      try {
        const pics = [['Cartridge', await rinkPic(ctx, 'forward', []), 1.5], ['With ' + on.join(', '), await rinkPic(ctx, 'forward', mods), 1.5]];
        if (me !== P.lookDraw) return;
        el.innerHTML = '<p class="muted">Look mods in this ROM (centre-ice view, ' + esc(homeTeam(ctx)) + ' at home):</p>';
        const row = document.createElement('div'); row.className = 'pcs-lookpics-row';
        for (const [t, p, scale] of pics) {
          const f = document.createElement('figure'); f.appendChild(canvasOf(p, scale));
          const cap = document.createElement('figcaption'); cap.textContent = t; f.appendChild(cap); row.appendChild(f);
        }
        el.appendChild(row);
      } catch (e) { el.innerHTML = '<p class="muted">Look preview: ' + esc(e.message) + '</p>'; }
    });
  }
  function hookSprites() {
    if (P.spriteHook) return;
    P.spriteHook = true;
    const X = window.JedShared;
    if (X) X.loaded.push(() => {
      const box = document.getElementById('lg-pane');
      const tab = document.querySelector('[data-lgtab="pcs"][aria-selected="true"]');
      if (CTX && box && tab) render(box, CTX);
    });
    document.addEventListener('rinkart:ready', () => {
      const box = document.getElementById('lg-pane');
      const tab = document.querySelector('[data-lgtab="pcs"][aria-selected="true"]');
      if (CTX && box && tab) drawLookPics(box, CTX, roomSet().mods);
    });
  }

  // ---- the pane ----
  function render(box, ctx) {
    hookSprites();
    const gen = ++P.renderGen;
    CTX = ctx;
    const L = ctx.L(); if (!L) { box.innerHTML = ''; return; }
    if (!ctx.files()['pcjerseys.csv']) { box.innerHTML = '<p class="lg-empty">This league has no pcjerseys.csv: the PC-style jerseys mod draws a league\'s PC jerseys.</p>'; return; }
    const r = roomSet(), teams = ctx.NL.teams(L).length;
    if (!P.E) { box.innerHTML = '<p class="muted">Working out how every jersey looks on every template…</p>'; setTimeout(() => { compute(ctx); render(box, ctx); }, 20); return; }
    if (keyOf(ctx, csvText(ctx)).key !== P.key) {   // (a yoke line 1 switch or another size tab: worked out again, the page stays)
      box.querySelectorAll('.pcs-yoke1-tab').forEach((el) => el.insertAdjacentHTML('beforeend', ' <b class="pcs-working">Working out the templates again…</b>'));
      setTimeout(() => { compute(ctx); if (gen === P.renderGen) render(box, ctx); }, 20); return;
    }
    compute(ctx);
    ensurePcSprites().then(() => { if (gen !== P.renderGen) return; paint(box, ctx); });
  }
  function paint(box, ctx) {
    const L = ctx.L();
    const r = roomSet(), teams = ctx.NL.teams(L).length;
    const room = R.room({ mods: r.mods, jerseys: P.js.length, teams, mb: r.mb, sizes: modSizes() });
    if (!P.loaded) loadPlan(ctx, room);
    const romD = ctx.romData ? ctx.romData() : null;   // (the ROM's own set-up below: the League editor's, not the Build ROM page's)
    const teamN = ctx.NL.teams(ctx.L()).length;
    const recMods = romD && M.presetMods ? M.presetMods(romD, 'recommended', ctx.L().name, teamN).concat(['pcsprites']) : R.OPTION_B.slice();
    const presets = [['recommended', 'Recommended', recMods, 10], ['cartridge', 'Cartridge', ['pcsprites'], 4], ['custom', 'Custom', null]]
      .concat((ctx.romPresets ? ctx.romPresets() : []).filter((p) => !['recommended', 'cartridge'].includes(p.name)).map((p) => [p.name, p.title, p.mods.concat(['pcsprites'])]))
      .concat(leagueSaved(ctx).map((p) => ['lg:' + p.id, 'League: ' + p.title, p.mods, p.mb]));
    const listed = ctx.romMods().filter((m) => !m.hidden || R.PCS_MODS.some(([n]) => n === m.name));
    const allMods = listed.concat(R.PCS_MODS.filter(([n]) => !listed.some((m) => m.name === n)).map(([name, title]) => ({ name, title })));
    const G = window.NhlRomMods && window.NhlRomMods.grouped ? window.NhlRomMods.grouped(allMods, ctx.romData ? ctx.romData() : null) : [{ id: 'all', title: 'Mods', mods: allMods }];
    const modRow = (m) => '<label class="check pcs-mod' + (m.group ? ' sub' : '') + '" title="' + esc(m.about || '') + '"><input type="checkbox" data-pcs-mod="' + esc(m.name) + '"' + (r.mods.includes(m.name) ? ' checked' : '') + (m.name === 'pcsprites' ? ' disabled checked' : '') + '> ' + esc(m.title || m.name) +
      (m.recommended === true ? ' <span class="md-rec yes">Recommended</span>' : '') + ' <span class="muted mono">' + esc(m.name) + (R.SIZES[m.name] ? ' ' + ((R.SIZES[m.name].code || 0) + (R.SIZES[m.name].high || 0)).toLocaleString() + ' B' : m.cost ? ' ' + ((m.cost.lowBytes || 0) + (m.cost.codeBytes || 0) + (m.cost.highBytes || 0)).toLocaleString() + ' B' : ' (not measured)') + '</span></label>';
    const fold = (g) => {                                   // (nested as the Build ROM page and npm run mods)
      const counted = g.mods.filter((m) => !m.parent);
      const on = counted.filter((m) => r.mods.includes(m.name)).length, rec = counted.filter((m) => m.recommended === true).length;
      return '<details class="pcs-group" data-pcs-fold="mods.' + g.id + '"' + (isOpen('mods.' + g.id, false) ? ' open' : '') + '><summary><b>' + esc(g.title) + '</b> <span class="muted">' + on + ' of ' + counted.length + ' on' + (rec ? ' · ' + rec + ' recommended' : '') + '</span></summary>' + (g.own || g.mods).map(modRow).join('') + (g.sub || []).map(fold).join('') + '</details>';
    };
    const groupsHtml = G.map(fold).join('');
    const sec = (key, title, note, body) => '<details class="pcs-sec" data-pcs-fold="' + key + '"' + (isOpen(key, true) ? ' open' : '') + '><summary><h3>' + title + ' <span class="muted">' + note + '</span></h3></summary>' + body + '</details>';
    const exactAll = (tier) => P.js.filter((_, j) => pickOf(tier, j).exact).length;
    const need = (tier) => P.js.map((_, j) => j).filter((j) => !pickOf(tier, j).exact);
    const far = (tier) => need(tier).filter((j) => pickOf(tier, j).dE > 6).length;
    const sc = (set) => F.score(P.E, set, cols());
    const bsc = sc(P.base), asc = sc(P.base.concat(P.ssf2));
    let h = spritesReady() ? '' : previewNotice();
    // 1. the ROM (on the Build ROM page: what its bar picked, in one line). The 4 MB file is built from its own data
    // (NHL94Genesis #461): no SSF2 banks, so more base templates fit there than in the bigger sizes' first 4 MB
    const room4 = R.room({ mods: r.mods, jerseys: P.js.length, teams, mb: 4, sizes: modSizes() });
    const four = r.mb !== 4 && room4.base !== room.base ? ' <span class="muted">(the 4 MB file: <b>' + room4.base + '</b> base templates of its own)</span>' : '';
    if (ctx.room) h += '<p class="pcs-big pcs-roomline"><b>' + room.base + '</b> base + <b>' + room.ssf2 + '</b> SSF2 templates <span class="muted">for these mods and the biggest ROM size picked (' + (r.mb === 999 ? 'unlimited' : r.mb + ' MB') + '); this league has ' + P.js.length + ' PC jerseys, ' + P.ts.length + ' templates would give every one its own look</span>' + four + '</p>';
    else h += sec('rom', '1. The ROM', 'this league\'s ROM: which mods, how big (saved in the league: rosters.ini)', '<div class="pcs-room">' +
      '<label>Mods <select data-pcs-preset>' + presets.map(([k, t]) => '<option value="' + k + '"' + (r.preset === k ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>' +
      '<label>ROM size <select data-pcs-mb>' + R.ROM_SIZES.map((s) => '<option value="' + s.mb + '"' + (s.mb === r.mb ? ' selected' : '') + '>' + (s.mb === 999 ? 'Unlimited' : s.mb + ' MB') + (s.banks ? ' (SSF2, ' + s.banks + ' banks)' : ' (plain cartridge)') + '</option>').join('') + '</select></label>' +
      '<span class="pcs-big"><b>' + room.base + '</b> base + <b>' + room.ssf2 + '</b> SSF2 templates</span>' + four + '</div>' +
      (r.inLeague ? '' : '<p class="muted"><b>Not in the league yet:</b> this is the last ROM set-up used here. <button type="button" class="ghost-btn" data-pcs-roomkeep>Keep it in the league</button></p>') +
      // (the league's own presets: rosters.ini rom_preset_<id>; the set-up shown is the league's default, rom_mods / rom_size)
      '<div class="pcs-presets"><span class="muted">' + (leagueSaved(ctx).length ? leagueSaved(ctx).length + ' preset' + (leagueSaved(ctx).length > 1 ? 's' : '') + ' saved in this league; the set-up shown is its default.' : 'Save this set-up as one of the league\'s presets; the set-up shown is the league\'s default.') + '</span>' +
      '<input type="text" data-pcs-psname placeholder="Preset name" size="18" maxlength="40" value="' + esc(String(r.preset).startsWith('lg:') ? ((leagueSaved(ctx).find((p) => 'lg:' + p.id === r.preset) || {}).title || '') : '') + '">' +
      '<button type="button" class="ghost-btn" data-pcs-pssave>Save as a league preset</button>' +
      (String(r.preset).startsWith('lg:') ? '<button type="button" class="ghost-btn" data-pcs-psdel>Delete this preset</button>' : '') + '</div>' +
      romMapHtml(ctx, r.mods) + (room.ssf2 ? '<p class="muted rm-note">Past these 4 MB: ' + room.ssf2 + ' SSF2 banks of 512 KB, one template each (' + (r.mb === 999 ? 'unlimited: as many MB as the league needs' : r.mb + ' MB in all') + ').</p>' : '') +
      '<div class="pcs-lookpics"></div>' +
      '<div class="pcs-groups">' + groupsHtml + '</div>' +
      '<button type="button" class="ghost-btn" data-pcs-recommended>Enable recommended settings</button>' +
      '<p class="muted">' + r.mods.length + ' mods: ' + esc(r.mods.join(', ')) + '. Green <span class="md-rec yes">Recommended</span> marks match the Recommended preset.</p>' +
      '<p class="muted">Base templates live in every cartridge\'s 4 MB: after the mods (code ends at $' + room.codeEnd.toString(16).toUpperCase() + ', the templates start at $' + room.poolAt.toString(16).toUpperCase() + '), ' + Math.round(room.free / 1024) + ' KB left. ' +
      (room.ssf2 ? (r.mb === 999 ? 'Unlimited' : r.mb + ' MB') + ' runs on ' + esc(room.runs) + '.' : 'Without SSF2 banks every jersey that is not a template falls back to a base template.') +
      (room.unmeasured.length ? ' <b>Not measured yet</b> (counted as 0): ' + esc(room.unmeasured.join(', ')) + '; the build says the real room.' : '') + (room.over ? ' <b>Too much code:</b> the mods end past $200000.' : '') + '</p>' +
      '<p class="muted">This league: ' + P.js.length + ' PC jerseys, ' + P.ts.length + ' templates would give every one its own look.</p>');
    // 2. base templates
    const gen = generic(), sets = F.bestSets(P.E, gen, room.base, cols(), 12);
    const others = gen.filter((t) => !P.base.includes(t)).sort((a, b) => P.ts[b].members.length - P.ts[a].members.length);
    h += sec('base', '2. Base templates', P.base.length + ' of ' + room.base + ' · worst dE ' + fmt(bsc[0]) + ', average ' + fmt(bsc[1]) + ' (home and away)', '' +
      '<div class="pcs-chips">' + P.base.map((t) => chip(t, true, 'base')).join('') + others.slice(0, 14).map((t) => chip(t, false, 'base')).join('') +
      (others.length > 14 ? '<select data-pcs-addbase><option value="">More templates…</option>' + others.slice(14).map((t) => '<option value="' + t + '">' + esc(P.ts[t].name) + ' (' + P.ts[t].members.length + ')</option>').join('') + '</select>' : '') + '</div>' +
      (sets.length > 1 ? '<table class="lg-table pcs-sets"><thead><tr><th>Best sets</th><th>Worst dE</th><th>Worst jersey</th><th>Average</th></tr></thead><tbody>' +
        sets.map((s) => { const b = F.bestOf(P.E, s.set, P.js.length), wj = cols().reduce((a, j) => (b[j].dE > b[a].dE ? j : a), cols()[0]);
          return '<tr data-pcs-set="' + s.set.join(',') + '"' + (s.set.slice().sort().join() === P.base.slice().sort().join() ? ' class="on"' : '') + '><td>' + s.set.map((t) => esc(P.ts[t].name)).join(' + ') + '</td><td>' + fmt(s.s[0]) + '</td><td>' + esc(P.js[wj].name) + '</td><td>' + fmt(s.s[1]) + '</td></tr>'; }).join('') + '</tbody></table>' : '') +
      '<p class="muted">dE: how far a jersey lands from its own look; under about 5 is close, over about 12 looks off. Only templates made from plain jerseys (no special sleeves) can be base templates.</p>');
    // 3. SSF2
    if (room.ssf2) {
      const left = P.ts.map((_, i) => i).filter((i) => !P.base.includes(i) && !P.ssf2.includes(i));
      h += sec('ssf2', '3. SSF2 templates', P.ssf2.length + ' of ' + room.ssf2 + ' · worst dE ' + fmt(asc[0]) + ', average ' + fmt(asc[1]), '' +
        '<div class="pcs-chips">' + P.ssf2.map((t) => chip(t, true, 'ssf2')).join('') + '</div>' +
        '<div class="lg-btns"><button type="button" class="ghost-btn" data-pcs-autossf2>Automatic (each one helps the worst jersey most)</button>' +
        (P.ssf2.length < room.ssf2 ? '<select data-pcs-addssf2><option value="">Add a template…</option>' + left.map((t) => '<option value="' + t + '">' + esc(P.ts[t].name) + ' (' + P.ts[t].members.length + ' jerseys)</option>').join('') + '</select>' : '') + '</div>');
    }
    // 4. fallbacks
    const tiers = room.ssf2 ? [['base', 'Plain 4 MB cartridge'], ['ssf2', 'With the SSF2 banks (' + sizeName(r.mb) + ')']] : [['base', 'Plain 4 MB cartridge']];
    if (!tiers.some(([k]) => k === P.tier)) P.tier = 'base';
    const tierMb = P.tier === 'base' ? 4 : r.mb;
    const list = need(P.tier).filter((j) => !P.onlyFar || pickOf(P.tier, j).dE > 6).sort((a, b) => pickOf(P.tier, b).dE - pickOf(P.tier, a).dE);
    h += sec('fallbacks', (room.ssf2 ? 4 : 3) + '. Fallbacks', 'jerseys with no template of their own on this ROM', '' +
      (room.ssf2 ? '<p class="muted">One section: the tabs are <b>Plain 4 MB cartridge</b> vs <b>With the SSF2 banks</b> — two ROM builds (4 MB only vs ' + (r.mb === 999 ? 'unlimited' : r.mb + ' MB') + ' with SSF2), not a second fallback block.</p>' : '') +
      // yoke line 1: a switch for every ROM size (rosters.ini rom_yoke1_medium), and the tab's own size again inside the tab
      '<p class="pcs-yoke1">Yoke line 1 (the top shoulder line) in its light shade, as on the PC, at: ' + R.ROM_SIZES.map((z) => yokeBox(ctx, z.mb, sizeName(z.mb))).join(' ') +
        ' <span class="muted">Off = medium like the other yoke lines: jerseys that share a template match it a little better.</span></p>' +
      '<nav class="jed-tabs pcs-tiers">' + tiers.map(([k, t]) => '<button type="button" role="tab" data-pcs-tier="' + k + '" aria-selected="' + (k === P.tier) + '">' + t + ' <span class="muted">' + exactAll(k) + ' exact · ' + need(k).length + ' fall back · ' + far(k) + ' look different</span></button>').join('') + '</nav>' +
      '<p class="pcs-yoke1 pcs-yoke1-tab">' + yokeBox(ctx, tierMb, 'Yoke line 1 light on ' + (tierMb === 4 ? 'the plain 4 MB cartridge' : 'this ' + sizeName(tierMb) + ' ROM')) +
        ' <span class="muted">(the templates and numbers on this page follow this tab: yoke line 1 ' + (yokeMedium(ctx).has(tierMb) ? 'medium' : 'light') + ')</span></p>' +
      '<label class="check"><input type="checkbox" data-pcs-far' + (P.onlyFar ? ' checked' : '') + '> Hide the close ones (dE 6 or under)</label>' +
      '<div class="pcs-list">' + (list.length ? list.map((j) => rowHtml(P.tier, j)).join('') : '<p class="muted">None: every jersey here has its own template or a close one.</p>') + '</div>');
    h += '<div class="lg-btns">' + (P.fromFiles ? '<span class="muted">Saved in the league (pcsprites-templates.csv, pcsprites.csv).</span>' : '<button type="button" class="ghost-btn" data-pcs-keep>Keep this plan in the league</button><span class="muted">Not in the league\'s files yet: this is the automatic plan.</span>') + '</div>';
    box.innerHTML = h;
    if (window.NhlRomMap) box.querySelectorAll('.pcs-map').forEach((el) => NhlRomMap.fit(el));
    box.querySelectorAll('canvas[data-look]').forEach((cv) => { const [j, t] = cv.dataset.look.split(':'); drawLook(cv, lookOf(Number(j), t === '' ? null : Number(t))); });
    drawLookPics(box, ctx, r.mods);
    wire(box, ctx, presets);
  }
  function chip(t, on, kind) {
    return '<button type="button" class="pcs-chip' + (on ? ' on' : '') + '" data-pcs-chip="' + kind + ':' + t + '" title="' + esc(P.ts[t].members.join(', ')) + '">' + esc(P.ts[t].name) +
      (P.ts[t].members.length > 1 ? ' <span class="muted">+' + (P.ts[t].members.length - 1) + '</span>' : '') + (kind === 'ssf2' ? ' ×' : '') + '</button>';
  }
  function rowHtml(tier, j) {
    const cur = pickOf(tier, j), set = tierSet(tier).slice().sort((a, b) => P.EY[a][j] - P.EY[b][j]);
    const key = tier + ':' + j, open = P.open.has(key);
    const show = open ? set : set.slice(0, 3); if (!show.includes(cur.t)) show.push(cur.t);
    const cell = (t) => '<button type="button" class="pcs-opt' + (t === cur.t ? ' on' : '') + '" data-pcs-pick="' + tier + ':' + j + ':' + t + '"><canvas data-look="' + j + ':' + t + '"></canvas><span>' + esc(P.ts[t].name) + ' <b>' + fmt(P.E[t][j]) + '</b>' + (t === set[0] ? ' <i>best</i>' : '') + '</span></button>';
    return '<div class="pcs-row"><div class="pcs-own"><b>' + esc(P.js[j].name) + '</b><canvas data-look="' + j + ':"></canvas><span class="muted">its own look</span>' +
      (cur.auto ? '' : '<button type="button" class="ghost-btn" data-pcs-unpick="' + tier + ':' + j + '">Back to best</button>') + '</div>' + show.map(cell).join('') +
      (set.length > show.length ? '<button type="button" class="pcs-opt pcs-plus" data-pcs-open="' + key + '" title="Show every template"><b>+' + (set.length - show.length) + '</b><span>more templates</span></button>'
        : open && set.length > 3 ? '<button type="button" class="pcs-opt pcs-plus" data-pcs-open="' + key + '" title="Back to the closest 3"><b>−</b><span>fewer</span></button>' : '') + '</div>';
  }
  function wire(box, ctx, presets) {
    const again = () => render(box, ctx);
    const keep = () => { write(ctx); again(); };
    const room = () => { const r = roomSet(); return R.room({ mods: r.mods, jerseys: P.js.length, teams: ctx.NL.teams(ctx.L()).length, mb: r.mb, sizes: modSizes() }); };
    box.querySelectorAll('details[data-pcs-fold]').forEach((d) => d.addEventListener('toggle', () => {
      folds[d.dataset.pcsFold] = d.open; try { localStorage.setItem(FOLDS, JSON.stringify(folds)); } catch (e) { /* private */ }
    }));
    const rk = box.querySelector('[data-pcs-roomkeep]'); if (rk) rk.addEventListener('click', () => { saveRoom(roomSet()); ctx.changed(); again(); });
    const fit = () => { const rm = room(); P.base = P.base.slice(0, rm.base); P.ssf2 = P.ssf2.slice(0, rm.ssf2); if (P.ssf2.length < rm.ssf2) P.ssf2 = P.ssf2.concat(F.greedy(P.E, P.base.concat(P.ssf2), rm.ssf2 - P.ssf2.length, cols())); };
    const applyRoomPreset = (name) => {
      const r = roomSet(); r.preset = name; const p = presets.find((x) => x[0] === name);
      if (name === 'custom') { /* keep mods */ } else if (p && p[2]) r.mods = [...new Set(p[2])];
      if (p && p[3]) r.mb = p[3];
      saveRoom(r); fit(); keep();
    };
    on(box, '[data-pcs-preset]', 'change', (e) => applyRoomPreset(e.target.value));
    const recBtn = box.querySelector('[data-pcs-recommended]'); if (recBtn) recBtn.addEventListener('click', () => { box.querySelector('[data-pcs-preset]').value = 'recommended'; applyRoomPreset('recommended'); });
    on(box, '[data-pcs-pssave]', 'click', () => {
      const name = box.querySelector('[data-pcs-psname]').value.trim(); if (!name) { box.querySelector('[data-pcs-psname]').focus(); return; }
      const r = roomSet(), id = window.NhlRomMods.presetId(name);
      ctx.NL.setIni(ctx.L(), 'rom_preset_' + id, window.NhlRomMods.leaguePreset({ title: name, mb: r.mb, mods: r.mods }));
      r.preset = 'lg:' + id; saveRoom(r); ctx.changed(); again();
    });
    const del = box.querySelector('[data-pcs-psdel]');
    if (del) del.addEventListener('click', () => { const r = roomSet(); ctx.NL.setIni(ctx.L(), 'rom_preset_' + r.preset.slice(3), ''); r.preset = 'custom'; saveRoom(r); ctx.changed(); again(); });
    on(box, '[data-pcs-mb]', 'change', (e) => { const r = roomSet(); r.mb = Number(e.target.value); saveRoom(r); fit(); keep(); });
    box.querySelectorAll('[data-pcs-mod]').forEach((c) => c.addEventListener('change', () => {
      const r = roomSet(); r.preset = 'custom'; r.mods = [...box.querySelectorAll('[data-pcs-mod]')].filter((x) => x.checked).map((x) => x.dataset.pcsMod); saveRoom(r); fit(); keep();
    }));
    box.querySelectorAll('[data-pcs-chip]').forEach((b) => b.addEventListener('click', () => {
      const [kind, t0] = b.dataset.pcsChip.split(':'), t = Number(t0), rm = room();
      if (kind === 'ssf2') P.ssf2 = P.ssf2.filter((x) => x !== t);
      else if (P.base.includes(t)) P.base = P.base.filter((x) => x !== t);
      else { P.base.push(t); if (P.base.length > rm.base) P.base.shift(); P.ssf2 = P.ssf2.filter((x) => x !== t); }
      keep();
    }));
    box.querySelectorAll('[data-pcs-set]').forEach((tr) => tr.addEventListener('click', () => { P.base = tr.dataset.pcsSet.split(',').map(Number); P.ssf2 = P.ssf2.filter((x) => !P.base.includes(x)); fit(); keep(); }));
    const addb = box.querySelector('[data-pcs-addbase]'); if (addb) addb.addEventListener('change', () => { if (addb.value !== '') { const t = Number(addb.value), rm = room(); P.base.push(t); if (P.base.length > rm.base) P.base.shift(); P.ssf2 = P.ssf2.filter((x) => x !== t); keep(); } });
    const auto = box.querySelector('[data-pcs-autossf2]'); if (auto) auto.addEventListener('click', () => { P.ssf2 = F.greedy(P.E, P.base, room().ssf2, cols()); keep(); });
    const add = box.querySelector('[data-pcs-addssf2]'); if (add) add.addEventListener('change', () => { if (add.value !== '') { P.ssf2.push(Number(add.value)); keep(); } });
    box.querySelectorAll('[data-pcs-tier]').forEach((b) => b.addEventListener('click', () => { P.tier = b.dataset.pcsTier; again(); }));
    box.querySelectorAll('[data-pcs-yoke1]').forEach((c) => c.addEventListener('change', () => { setYokeMedium(ctx, Number(c.dataset.pcsYoke1), !c.checked); ctx.changed(); again(); }));
    on(box, '[data-pcs-far]', 'change', (e) => { P.onlyFar = e.target.checked; again(); });
    const pick = (tier, j, t) => { const name = P.js[j].name; if (t == null) P.picks[tier].delete(name); else P.picks[tier].set(name, t); keep(); };
    box.querySelectorAll('[data-pcs-pick]').forEach((b) => b.addEventListener('click', () => { const [tier, j, t] = b.dataset.pcsPick.split(':'); pick(tier, Number(j), Number(t)); }));
    box.querySelectorAll('[data-pcs-unpick]').forEach((b) => b.addEventListener('click', () => { const [tier, j] = b.dataset.pcsUnpick.split(':'); pick(tier, Number(j), null); }));
    box.querySelectorAll('[data-pcs-open]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.pcsOpen; if (P.open.has(k)) P.open.delete(k); else P.open.add(k); again(); }));
    const k = box.querySelector('[data-pcs-keep]'); if (k) k.addEventListener('click', keep);
  }
  /** box.querySelector(sel).addEventListener(ev, fn), when the box has it (the Build ROM page leaves out the ROM's own set-up) */
  const on = (box, sel, ev, fn) => { const el = box.querySelector(sel); if (el) el.addEventListener(ev, fn); };
  /** a league was opened (or made again): start over from its files */
  function reset() { P.key = ''; P.E = null; P.EY = null; P.loaded = false; P.picks = { base: new Map(), ssf2: new Map() }; }

  // ---- for the League editor's Generated art tab (public/genart.js): one jersey's look, its own (native port, full colour)
  // and on the cartridge's template at a ROM size (4 MB = the base templates; bigger sizes add that size's SSF2 templates).
  // The fallback pick is the build's: one for the 4 MB file (base_template), one for the SSF2 sizes (ssf2_template) ----
  const sizeRoom = (ctx, mb) => { const r = roomSet(); return R.room({ mods: r.mods, jerseys: P.js.length, teams: ctx.NL.teams(ctx.L()).length, mb, sizes: modSizes() }); };
  function prep(ctx) {
    CTX = ctx; if (!ctx.L() || !ctx.files()['pcjerseys.csv']) return false;
    compute(ctx); if (!P.loaded) loadPlan(ctx, sizeRoom(ctx, roomSet().mb));
    return true;
  }
  const tierOf = (mb) => (mb === 4 ? 'base' : 'ssf2');
  const sizeSet = (ctx, mb) => (mb === 4 ? P.base.slice() : P.base.concat(P.ssf2.slice(0, sizeRoom(ctx, mb).ssf2)));
  const jIndex = (team, jersey) => P.js.findIndex((x) => x.team === team && x.jersey === jersey);
  function jerseyAt(ctx, team, jersey, mb) {
    if (!prep(ctx)) return null;
    const j = jIndex(team, jersey); if (j < 0) return null;
    const set = sizeSet(ctx, mb), tier = tierOf(mb), name = P.js[j].name;
    const opts = set.slice().sort((a, b) => P.EY[a][j] - P.EY[b][j]).map((t) => ({ t, name: P.ts[t].name, members: P.ts[t].members, dE: P.E[t][j] }));
    const own = set.find((t) => P.ts[t].members.includes(name));
    let cur;
    if (own != null) cur = { t: own, exact: true, auto: true };
    else {
      const best = opts.length ? opts[0].t : -1, want = P.picks[tier].get(name);
      const t = want != null && set.includes(want) ? want : best; cur = { t, exact: false, auto: t === best };
    }
    cur.name = cur.t >= 0 ? P.ts[cur.t].name : ''; cur.dE = cur.t >= 0 ? P.E[cur.t][j] : Infinity;
    return { j, name, tier, cur, opts, ownTemplates: P.ts.length, look: (t) => lookOf(j, t == null ? null : t) };
  }
  function pickAt(ctx, team, jersey, mb, t) {
    if (!prep(ctx)) return; const j = jIndex(team, jersey); if (j < 0) return;
    const m = P.picks[tierOf(mb)]; if (t == null) m.delete(P.js[j].name); else m.set(P.js[j].name, t);
    write(ctx);
  }
  // (frame(k): one pose's pixel numbers from the sprite bank, for pictures drawn in a jersey's own PC colours)
  // (frameCount: how many the bank holds; the bundled one has only the two preview poses, the game folder's every pose)
  const frame = (k) => { const b = previewSpriteBank(), f = b && b.renderFrame(k); return f && f.width > 1 ? f : null; };
  const frameCount = () => { const b = previewSpriteBank(); return (b && b.numFrames) || 0; };
  window.NhlPcsPicker = { render, reset, state: P, jerseyAt, pickAt, drawLook, ensurePcSprites, spritesReady, frame, frameCount, LUTI: () => F.DATA.LUTI };
}());
