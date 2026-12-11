/* The ROM mods page (mods.html): the NHL 94 source's mods (lib/rom-mods.json) with their presets, what they build
 * together, and a picture of the rink from the user's ROM as the cartridge shows it and as the ticked look mods change
 * it, with a league's team colours and centre ice on it. lib/rom-mods.js does the rules and the drawing. */
(function () {
  'use strict';
  const M = window.NhlRomMods, $ = (id) => document.getElementById(id);
  const RINKS = { forward: [352346, 377864], reverse: [741760, 767214] };   // (IceRink94.map.jim, IceRink94Reverse.map.jim)
  const VIEW = { forward: [232, 512], reverse: [168, 448] };                // (map y: the centre ice and both blue lines)
  const CUSTOM_KEY = 'md.custom';
  const S = { useLeague: false, data: null, picks: new Set(), preset: 'custom', rom: null, jims: null, league: null, home: '', looks: {}, settings: {} };
  const saveCustom = () => { try { localStorage.setItem(CUSTOM_KEY, JSON.stringify({ mods: [...S.picks], settings: S.settings })); } catch (e) { /* private */ } };
  const loadCustom = () => { try { return JSON.parse(localStorage.getItem(CUSTOM_KEY) || '{}'); } catch (e) { return {}; } };
  const leagueTeamCount = () => (lg() ? lg().teams.length : 0);
  function applyPreset(name) {
    if (name === 'custom') {
      const c = loadCustom();
      S.picks = new Set((c.mods || []).filter((n) => S.data.mods.some((m) => m.name === n)));
      S.settings = { ...(c.settings || {}) };
      S.preset = 'custom';
    } else if (name === 'cartridge') {
      S.picks = new Set();
      S.settings = {};
      S.preset = 'cartridge';
      S.useLeague = false;
    } else if (name === 'recommended') {
      const mods = M.presetMods(S.data, 'recommended', leagueArg(), leagueTeamCount());
      S.picks = new Set(mods.filter((n) => S.data.mods.some((m) => m.name === n)));
      S.settings = {};
      S.preset = 'recommended';
    } else {
      const p = S.data.presets.concat(lgPresets().map((x) => ({ name: x.key, mods: x.mods.filter((n) => S.data.mods.some((m) => m.name === n)), settings: x.settings }))).find((x) => x.name === name);
      if (!p) return;
      S.preset = p.name; S.picks = new Set(p.mods); S.settings = { ...(p.settings || {}) };
      S.useLeague = String(p.name).startsWith('league:') && S.picks.has('expansion');
    }
    renderLeaguePick(); renderList(); renderPics();
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const status = (t) => { $('md-status').textContent = t; };

  // ---- the look mods: drawn by the ROM build's own code (lib/rink-art.js = NHL94Genesis mods/rink-art/rinkArt.js) ----
  const LOOKS = ['ice-white', 'rink-solid', 'rink-modern', 'bench-floor'];   // (rinkArt redraw's mods; arenas = arenaMaps)
  const NAME = { forward: 'IceRink94', reverse: 'IceRink94Reverse' };
  const art = () => window.NhlRinkArt;
  const lookMods = (mods) => mods.filter((n) => LOOKS.includes(n));
  /** the rink picture's bytes with these look mods, as the build makes them (null: the cartridge's) */
  function drawnJim(rink, mods) {
    const on = lookMods(mods);
    if (!on.length || !art()) return null;
    const key = rink + ':' + on.join(',');
    if (!(key in S.looks)) S.looks[key] = art().redraw(S.raw[rink], NAME[rink], { mods: on }).jim;
    return S.looks[key];
  }

  /** the league the ROM is built with, when it is a folder (null: the cartridge's own): the preview's colours and centre ice */
  const lg = () => (S.useLeague ? S.league : null);
  /** its name in the NHL 94 source: leagues/<the folder's name> */
  const leagueArg = () => (lg() ? 'leagues/' + lg().name : '');
  function renderLeaguePick() {
    $('md-leaguepick').innerHTML = '<option value="">NHL \'94 (the cartridge\'s)</option>' + (S.league ? '<option value="1">' + esc(S.league.title + ' (leagues/' + S.league.name + ')') + '</option>' : '');
    $('md-leaguepick').value = lg() ? '1' : '';
  }
  function pickLeague(on) {
    S.useLeague = !!(on && S.league);
    if (S.useLeague && !S.picks.has('expansion')) tick('expansion', true);
    else if (!S.useLeague && S.picks.has('expansion')) tick('expansion', false);
    else { renderList(); renderPics(); }
    renderLeaguePick();
  }

  // ---- the mods list ----
  // what a mod costs (mod.json "cost", measured by the NHL94Genesis repo's tools/modcost.py: the mod alone against
  // the stock game in Genesis Plus GX): raster lines of work a game loop (262 = a frame) and ROM bytes
  const kb = (b) => (Math.abs(b) >= 1024 ? (b / 1024).toFixed(Math.abs(b) >= 10240 ? 0 : 1) + ' KB' : b + ' B');
  const ln = (v) => (v > 0 ? '+' : '') + v.toFixed(1);
  function costChip(m) {
    const k = m.cost;
    if (!k) return '';
    const bytes = k.lowBytes + k.codeBytes + k.highBytes;
    const tip = (k.lines == null ? 'Speed not measured. ' : ln(k.lines) + ' raster lines of 68000 work a game tick (262 = a frame; under 15 is within the noise between games)' + (k.ownLines ? ', ' + k.ownLines.toFixed(1) + ' of them in its own code' : '') + '; missed frames ' + k.missedPct.join(' / ') + '% (stock ' + k.missedStockPct.join(' / ') + '%). ') +
      'ROM: ' + kb(k.codeBytes) + ' code and data' + (k.lowBytes ? ', ' + kb(k.lowBytes) + ' in the first MB' : '') + (k.highBytes ? ', ' + kb(k.highBytes) + ' data past the code' : '') + '. Measured ' + k.measured + ', the mod alone.';
    const cls = k.lines == null ? '' : k.lines < -15 ? ' good' : (k.lines > 15 || (m.name !== 'speed' && k.ownLines > 6)) ? ' heavy' : '';
    return ' <span class="md-cost' + cls + '" title="' + esc(tip) + '">' + (k.lines == null ? '' : esc(ln(k.lines)) + ' lines · ') + esc(kb(bytes)) + '</span>';
  }
  function costTotal(built) {
    let l = 0, b = 0, n = 0;
    for (const name of built) { const m = S.data.mods.find((x) => x.name === name); if (!m || m.hidden) continue; if (!m.cost) { n++; continue; } l += m.cost.lines || 0; b += m.cost.lowBytes + m.cost.codeBytes + m.cost.highBytes; }
    return built.length ? ' · about ' + ln(l) + ' raster lines a game tick, ' + kb(b) + (n ? ' (' + n + ' not measured)' : '') : '';
  }
  /** the open league's own ROM presets (rosters.ini: its default set-up and rom_preset_<id> lines, from the League editor) */
  function lgPresets() {
    const L = S.league; if (!L || !L.files || !L.files['rosters.ini'] || !M.leaguePresets) return [];
    const text = new TextDecoder('latin1').decode(L.files['rosters.ini']), def = M.leagueDefault(text);
    return (def ? [{ key: 'league:default', title: 'League default', mods: def.mods, settings: def.settings }] : [])
      .concat(M.leaguePresets(text).map((p) => ({ key: 'league:' + p.id, title: 'League: ' + p.title, mods: p.mods, settings: p.settings })));
  }
  function pushMdUsage(built) {
    if (!window.NhlRomUsageBar || !window.NhlLeagueRomUsage) return;
    let romMb = 4;
    let files = {};
    let teams = leagueTeamCount();
    if (S.league && S.league.files) {
      files = S.league.files;
      if (S.league.files['rosters.ini'] && M.leagueDefault) {
        const text = new TextDecoder('latin1').decode(S.league.files['rosters.ini']);
        const def = M.leagueDefault(text);
        if (def) romMb = def.mb;
      }
    }
    window.NhlRomUsageBar.update({ teams, leagueFiles: files, romMods: S.data, builtMods: built || [], romMb, romMap: M.romMap });
  }

  function renderList() {
    const D = S.data, by = M.pulled(D, [...S.picks]);
    const vis = D.mods.filter((m) => !m.hidden);
    let built = []; let err = '';
    try { built = M.resolve(D, [...S.picks]).map((m) => m.name); } catch (e) { err = e.message; }
    // (folding groups, lib/rom-mods.js grouped: open as last left, else open when one of its mods is ticked)
    const groupsOpen = (() => { try { return JSON.parse(localStorage.getItem('md.groups')) || {}; } catch (e) { return {}; } })();
    // a built mod's settings (mod.json "settings": the fight mod's Who starts a fight, the expansion mod's Centre ice crest)
    // sit under its own row (Abdul 2026-12-08: "it should just be part of the option")
    const sets = M.settingsOf(D, built, S.settings);
    const setsOf = (name) => sets.filter((st) => st.mod === name).map((st) => '<label class="md-modset" title="' + esc(st.env) + '">' + esc(st.title) + ' <select data-setting="' + esc(st.env) + '">' +
      st.choices.map((c) => '<option value="' + esc(c.value) + '"' + (c.value === st.value ? ' selected' : '') + ' title="' + esc(c.about || '') + '">' + esc(c.title) + '</option>').join('') + '</select>' +
      '<span class="muted">' + esc((st.choices.find((c) => c.value === st.value) || {}).about || '') + '</span></label>').join('');
    const row = (m) => {
      const on = S.picks.has(m.name), via = by.get(m.name), cl = (m.conflicts || []).filter((c) => S.picks.has(c)).concat(D.mods.filter((x) => (x.conflicts || []).includes(m.name) && S.picks.has(x.name)).map((x) => x.name));
      return '<label class="md-mod' + (m.group ? ' sub' : '') + (cl.length && !on ? ' off' : '') + '" title="' + esc((m.about || '') + (m.credits ? '\n\nCredits: ' + m.credits : '')) + '"><input type="checkbox" data-mod="' + esc(m.name) + '"' + (on || via ? ' checked' : '') + (via && !on ? ' disabled' : '') + '>' +
        '<span><b>' + esc(m.title || m.name) + '</b> <span class="muted mono">' + esc(m.name) + '</span>' +
        (m.recommended === true ? ' <span class="md-rec yes">Recommended</span>' : m.recommended === false ? ' <span class="md-rec no">Not recommended</span>' : '') + costChip(m) +
        (via && !on ? ' <span class="why">with ' + esc(via.join(', ')) + '</span>' : '') + (cl.length && !on ? ' <span class="why">not with ' + esc(cl.join(', ')) + '</span>' : '') +
        '</span></label>' + setsOf(m.name); // (what it does: the tooltip, and the box above the pictures while the mouse is on it)
    };
    // (nested as npm run mods' pages: a section's own mods (a family's switch first), then its sections; "X of Y on" counts a
    // section's mods and those below it, a family's switch (parent) not counted)
    const fold = (g) => {
      const counted = g.mods.filter((m) => !m.parent);
      const on = counted.filter((m) => S.picks.has(m.name) || by.get(m.name)).length, rec = counted.filter((m) => m.recommended === true).length;
      const open = g.id in groupsOpen ? groupsOpen[g.id] : on > 0;
      return '<details class="md-group" data-group="' + g.id + '"' + (open ? ' open' : '') + '><summary><b>' + esc(g.title) + '</b> <span class="muted">' + on + ' of ' + counted.length + ' on' +
        (rec ? ' · ' + rec + ' recommended' : '') + '</span></summary>' + (g.own || g.mods).map(row).join('') + (g.sub || []).map(fold).join('') + '</details>';
    };
    $('md-list').innerHTML = M.grouped(vis, D).map(fold).join('');
    $('md-list').querySelectorAll('details.md-group').forEach((d) => d.addEventListener('toggle', () => {
      groupsOpen[d.dataset.group] = d.open; try { localStorage.setItem('md.groups', JSON.stringify(groupsOpen)); } catch (e) { /* private */ }
    }));
    if (window.NhlRomMap) NhlRomMap.into($('md-map'), D, built);
    pushMdUsage(built);
    $('md-count').textContent = built.filter((n) => !(D.mods.find((m) => m.name === n) || {}).hidden).length + ' built' + costTotal(built);
    const menu = (M.MENU_PRESETS || [{ name: 'recommended', title: 'Recommended' }, { name: 'cartridge', title: 'Cartridge' }, { name: 'custom', title: 'Custom' }]);
    $('md-presets').innerHTML = menu.map((mp) => {
      const p = D.presets.find((x) => x.name === mp.name);
      const about = mp.name === 'custom' ? 'Your last customized picks in this browser.' : (p && p.about) || '';
      return '<button type="button" class="ghost-btn' + (mp.name === 'recommended' ? ' md-rec-btn' : '') + '" data-preset="' + esc(mp.name) + '" aria-pressed="' + (S.preset === mp.name) + '" title="' + esc(about) + '">' + esc(mp.title) + '</button>';
    }).join('') +
      '<button type="button" class="ghost-btn" id="md-recommended" title="Apply the Recommended preset">Enable recommended settings</button>' +
      D.presets.filter((p) => !menu.some((m) => m.name === p.name)).map((p) => '<button type="button" class="ghost-btn" data-preset="' + esc(p.name) + '" aria-pressed="' + (S.preset === p.name) + '" title="' + esc(p.about || '') + '">' + esc(p.title) + '</button>').join('') +
      lgPresets().map((p) => '<button type="button" class="ghost-btn md-lgpreset" data-preset="' + esc(p.key) + '" aria-pressed="' + (S.preset === p.key) + '" title="' + esc('Saved in the league (rosters.ini): ' + p.mods.join(', ')) + '">' + esc(p.title) + '</button>').join('');
    const names = [...S.picks].sort();
    const picked = Object.fromEntries(sets.map((st) => [st.env, st.value]));
    $('md-cmd').textContent = err ? err : M.command(names, picked, leagueArg()) + (S.preset && !Object.values(picked).some(Boolean) && !leagueArg() ? '\n# or: npm run mods -- --preset ' + S.preset : '') +
      (names.includes('expansion') && !leagueArg() ? '\n# the League from a roster set mod needs a league: pick one above (or --league NAME)' : '') +
      (names.includes('pcsprites') ? '\n# PC sprites: the ROM sizes come out, the 4 MB cartridge and the same name with -7mb, -10mb, -32mb and -unlimited (SSF2 mapper: more templates; add --sizes extended for 8 and 15 MB)' : '');
  }
  function tick(name, on) {
    // a pick that can't be built with this one, itself or through the mods it pulls in (segacd's segacd-rosters and
    // expansion), is unticked, as npm run mods does
    if (on) { S.picks.add(name); for (const t of [...S.picks]) if (t !== name) { try { M.resolve(S.data, [name, t]); } catch (e) { S.picks.delete(t); } } } else S.picks.delete(name);
    if (name === 'expansion' && on) S.useLeague = !!S.league;
    if (!S.picks.has('expansion')) S.useLeague = false;   // (the league is built in by expansion: unticked, by hand or by a clash, the cartridge's)
    S.preset = 'custom'; saveCustom();
    renderLeaguePick();
    const p = S.data.presets.concat(lgPresets().map((x) => ({ name: x.key, mods: x.mods.filter((n) => S.data.mods.some((m) => m.name === n)) }))).find((x) => x.name === S.preset);
    if (p && (p.mods.length !== S.picks.size || p.mods.some((m) => !S.picks.has(m)))) S.preset = null;
    renderList(); renderPics();
  }

  // ---- the NHL 92 score box (mods/scorebox92): its logos made as the build makes them (lib/score-box92.js = the mod's
  // scoreBox92.js, copied whole: crestShrink, then each 8 x 8 tile in the team's, the crowd's or the rink's palette line) ----
  // where the cartridge keeps each team's home palette (its away palette follows: + 32) and the all-star teams' logos
  const SB92 = {
    pal: { ANH: 21308, BOS: 2418, BUF: 3160, CGY: 3910, CHI: 4672, DAL: 8538, DET: 5434, EDM: 6228, FLA: 20722, HFD: 6992, LA: 7774, MTL: 9290, NJ: 10060, NYI: 10852,
      NYR: 11624, OTW: 12384, PHI: 13140, PIT: 13906, QUE: 14664, SJ: 15438, STL: 16188, TB: 16930, TOR: 17700, VAN: 18472, WSH: 19976, WPG: 19222, ASE: 906, ASW: 906 },
    logo: { ASE: 810060, ASW: 811042 }, logoLen: 982, allStarPal: 1020532,
  };
  let sbMod = null, sbTried = false;
  async function sbModule() {
    if (sbMod || sbTried) return sbMod;
    sbTried = true;
    try { const r = await fetch('lib/score-box92.js'); if (r.ok && window.NhlRinkArtLoad) sbMod = window.NhlRinkArtLoad(await r.text()); } catch (e) { /* (not drawn) */ }
    return sbMod;
  }
  /** a PNG's pixels in the browser: { width, height, rgba } */
  async function pngRgba(bytes) {
    const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    return { width: bmp.width, height: bmp.height, rgba: new Uint8Array(g.getImageData(0, 0, bmp.width, bmp.height).data.buffer) };
  }
  const overBlack = (p) => { const o = new Uint8Array(p.width * p.height * 3); for (let i = 0; i < p.width * p.height; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = Math.round(p.rgba[i * 4 + c] * p.rgba[i * 4 + 3] / 255); return o; };
  const romWords = (o, n) => { const b = S.rom, w = []; for (let i = 0; i < n; i++) w.push((b[o + 2 * i] << 8) | b[o + 2 * i + 1]); return w; };
  /** a cartridge team's 16 x 16 logo (RGB over black): the mod's 1993-94 logo, the all-star teams' from the ROM */
  async function sbCartCrest(SB, abbr) {
    if (SB92.logo[abbr]) {
      const j = M.parseJim(S.rom.subarray(SB92.logo[abbr], SB92.logo[abbr] + SB92.logoLen)), pal = romWords(SB92.allStarPal, 16).map(M.genesisRgb);
      const w = j.w * 8, h = j.h * 8, rgba = new Uint8Array(w * h * 4);
      j.map.forEach((c, n) => {
        const t = j.tiles[c & 0x7ff], cx = (n % j.w) * 8, cy = Math.floor(n / j.w) * 8;
        for (let i = 0; i < 64; i++) {
          const v = t[i]; if (!v) continue;
          const x = c & 0x800 ? 7 - (i & 7) : i & 7, y = c & 0x1000 ? 7 - (i >> 3) : i >> 3, o = ((cy + y) * w + cx + x) * 4;
          rgba[o] = pal[v][0]; rgba[o + 1] = pal[v][1]; rgba[o + 2] = pal[v][2]; rgba[o + 3] = 255;
        }
      });
      return SB.crestShrink(rgba, w, h);
    }
    const r = await fetch('lib/score-box92-logos/' + abbr + '.png');
    return r.ok ? overBlack(await pngRgba(new Uint8Array(await r.arrayBuffer()))) : null;
  }
  /** a team's 16 x 16 logo for the box, as scoreBox92.js picks it: { rgb, home, away } */
  async function sbTeam(SB, abbr) {
    const L = lg(), CART = Object.keys(SB92.pal);
    if (!L) return { rgb: await sbCartCrest(SB, abbr), home: romWords(SB92.pal[abbr], 16), away: romWords(SB92.pal[abbr] + 32, 16) };
    const art = CART.includes(L.arts[abbr]) ? L.arts[abbr] : 'BOS', f = L.files, file = (sub) => f['art/' + sub + '/' + abbr + '.png'];
    let rgb, b;
    if ((b = file('logos/score'))) { const p = await pngRgba(b); rgb = p.width === 16 && p.height === 16 ? overBlack(p) : SB.crestShrink(p.rgba, p.width, p.height); }
    else if ((b = file('logos/dark') || file('logos/rgba'))) { const p = await pngRgba(b); rgb = SB.crestShrink(p.rgba, p.width, p.height); }
    else if (abbr === L.arts[abbr] && CART.includes(abbr)) rgb = await sbCartCrest(SB, abbr);
    else if ((b = file('logos'))) { const p = await pngRgba(b); rgb = SB.crestShrink(p.rgba, p.width, p.height); }
    else rgb = await sbCartCrest(SB, art);
    return { rgb, home: teamPal(abbr, 'home') || romWords(SB92.pal[art], 16), away: teamPal(abbr, 'away') || romWords(SB92.pal[art] + 32, 16) };
  }
  /** the score box's inside (48 x 24): the visitors' away logo left, the home team's home logo right, as the ROM draws them */
  async function scoreBox() {
    const SB = await sbModule();
    if (!SB || !S.rom) return null;
    const teams = lg() ? lg().teams : ['LA', 'MTL'], home = lg() ? S.home : 'MTL', away = teams.find((t) => t !== home);
    const rink = S.jims.forward.pal, line = (k) => rink.slice(16 * k, 16 * k + 16);
    const H = await sbTeam(SB, home), A = await sbTeam(SB, away);
    const out = new Uint8Array(64 * 40 * 4);
    for (let i = 0; i < 64 * 40; i++) {   // (a grey frame round a black inside, as the cartridge's Framer draws it)
      const x = i % 64, y = Math.floor(i / 64), edge = x < 3 || y < 3 || x > 60 || y > 36, v = edge ? (x < 1 || y < 1 || x > 62 || y > 38 ? 87 : 172) : 0;
      out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; out[i * 4 + 3] = 255;
    }
    const put = (T, pal, teamLine, ox) => {
      if (!T.rgb) return;
      const s = SB.snapTiles(T.rgb, pal, line(0), line(1), teamLine);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const o = ((8 + y) * 64 + ox + x) * 4, k = (y * 16 + x) * 3; out[o] = s.rgb[k]; out[o + 1] = s.rgb[k + 1]; out[o + 2] = s.rgb[k + 2]; }
    };
    put(A, A.away, 3, 8); put(H, H.home, 2, 40);
    return { width: 64, height: 40, rgba: out, away, home };
  }
  // ---- the pictures ----
  function teamPal(abbr, which) {
    if (!lg() || !abbr) return null;
    const row = lg().colours.find((r) => r.team === abbr && r.palette === which);
    return row ? row.words : null;
  }
  /** an 8-bit indexed PNG's palette places: { w, h, idx } (null for any other kind) */
  async function indexedPng(b) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let o = 8, w = 0, h = 0, depth = 0, type = 0; const idat = [];
    while (o + 8 <= b.length) {
      const n = dv.getUint32(o), t = String.fromCharCode(...b.subarray(o + 4, o + 8));
      if (t === 'IHDR') { w = dv.getUint32(o + 8); h = dv.getUint32(o + 12); depth = b[o + 16]; type = b[o + 17]; }
      if (t === 'IDAT') idat.push(b.subarray(o + 8, o + 8 + n));
      o += 12 + n;
    }
    if (type !== 3 || depth !== 8) return null;
    const raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const idx = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const f = raw[y * (w + 1)], row = raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1));
      for (let x = 0; x < w; x++) {
        const a = x ? idx[y * w + x - 1] : 0, up = y ? idx[(y - 1) * w + x] : 0, c = x && y ? idx[(y - 1) * w + x - 1] : 0;
        const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
        const pred = f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) : 0;
        idx[y * w + x] = (row[x] + pred) & 255;
      }
    }
    return { w, h, idx };
  }
  // the crest the build puts in: LEAGUE_CREST=KIND reads art/ice/KIND/TEAM.png where the set has one, else art/ice/TEAM.png
  const crestKind = () => { let built = []; try { built = M.resolve(S.data, [...S.picks]).map((m) => m.name); } catch (e) { /* */ } return (M.settingsOf(S.data, built, S.settings).find((st) => st.env === 'LEAGUE_CREST') || {}).value || ''; };
  const crestPixels = (abbr, mods) => {
    const f = lg() && lg().files, kind = mods.length ? crestKind() : '';
    const b = f && ((kind && f['art/ice/' + kind + '/' + abbr + '.png']) || f['art/ice/' + abbr + '.png']);
    return b ? indexedPng(b) : null;
  };
  /** the rink picture: { width, height, rgba } of the view's rows, with these look mods */
  async function picture(rink, mods, opt = {}) {
    const drawn = drawnJim(rink, mods), base = drawn ? M.parseJim(drawn) : S.jims[rink];
    const j = { ...base, tiles: base.tiles.slice(), map: base.map.slice() }, pal = base.pal.slice();
    const homeAbbr = opt.home || S.home;
    const home = teamPal(homeAbbr, 'home'), away = lg() && lg().teams.find((t) => t !== homeAbbr);
    const aw = teamPal(away, 'away');
    if (home) for (let k = 1; k < 16; k++) pal[32 + k] = home[k];
    if (aw) for (let k = 1; k < 16; k++) pal[48 + k] = aw[k];
    if (opt.map) { j.map = opt.map.cells; j.w = opt.map.w; j.h = opt.map.h; }
    // the home team's centre ice in the crest's 24 tiles (the rink's last: 6 x 4 cells, in the home palette line), as
    // LoadHomeTeamGfx loads it: each pixel its palette place, 0 the ice
    const crest = await crestPixels(homeAbbr, mods);
    if (crest && crest.w === 48 && crest.h === 32) {
      for (let t = 0; t < 24; t++) {
        const px = new Uint8Array(64), tx = t % 6, ty = Math.floor(t / 6);
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) px[y * 8 + x] = crest.idx[(ty * 8 + y) * 48 + tx * 8 + x] & 15;
        j.tiles[j.nt - 24 + t] = px;
      }
    }
    const r = M.rasterize(j, pal, opt.whole ? art().RINK_ROWS : 0);
    if (opt.whole) return r;
    const [a, b] = VIEW[rink], out = r.rgba.slice(a * r.width * 4, b * r.width * 4);
    return { width: r.width, height: b - a, rgba: out };
  }
  function canvasOf(p, scale) {
    const c = document.createElement('canvas'); c.width = p.width; c.height = p.height; c.style.width = p.width * scale + 'px';
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.rgba), p.width, p.height), 0, 0);
    return c;
  }
  let drawing = 0;
  async function renderPics() {
    const box = $('md-pics');
    if (!S.jims) { box.innerHTML = '<p class="muted">Open your NHL 94 ROM to see the rink.</p>'; return; }
    const me = ++drawing, rink = $('md-reverse').checked ? 'reverse' : 'forward';
    let built = []; try { built = M.resolve(S.data, [...S.picks]).map((m) => m.name); } catch (e) { /* (the command says why) */ }
    const looks = art() ? lookMods(built) : [];
    const pics = [];
    let err = '';
    try {
      if ($('md-compare').checked) pics.push(['Cartridge', await picture(rink, []), 1.5]);
      if (built.includes('scorebox92')) { const b = await scoreBox(); if (b) pics.push(['NHL 92 score box: ' + b.away + ' at ' + b.home + ' (scores left out)', b, 4]); }
      pics.push([looks.length ? 'With ' + looks.join(', ') : 'With these mods (no look mods ticked: the rink as the cartridge shows it)', await picture(rink, built), pics.length ? 1.5 : 2]);
      // the arena rinks: the whole rink beside Boston Garden, Buffalo's Aud and Chicago Stadium (each its home team's)
      if (built.includes('arenas') && art()) {
        const drawn = { forward: drawnJim('forward', built) || S.raw.forward, reverse: drawnJim('reverse', built) || S.raw.reverse };
        const maps = art().arenaMaps({ IceRink94: drawn.forward, IceRink94Reverse: drawn.reverse }).files;
        pics.push(['Whole rink (every other home team)', await picture(rink, built, { whole: true }), 0.65]);
        for (const [abbr, A] of Object.entries(art().ARENA)) {
          const b = maps['Arena' + abbr + (rink === 'reverse' ? 'Rev' : '') + '.map'], u16 = (o) => (b[o] << 8) | b[o + 1];
          const w = u16(0), h = u16(2), cells = []; for (let i = 0; i < w * h; i++) cells.push(u16(4 + 2 * i));
          pics.push([A.name + ' (' + abbr + ' at home)', await picture(rink, built, { whole: true, map: { w, h, cells }, home: lg() && lg().teams.includes(abbr) ? abbr : null }), 0.65]);
        }
      }
    } catch (e) { err = e.message; }
    if (me !== drawing) return;
    box.innerHTML = '';
    for (const [t, p, scale] of pics) { const f = document.createElement('figure'); f.appendChild(canvasOf(p, scale)); const cap = document.createElement('figcaption'); cap.textContent = t; f.appendChild(cap); box.appendChild(f); }
    const pending = built.filter((n) => (LOOKS.includes(n) || n === 'arenas') && !art());
    $('md-looknote').textContent = (err ? 'Not drawn: ' + err + '. ' : '') + (pending.length ? 'Not drawn here (no lib/rink-art.js): ' + pending.join(', ') + '. ' : '') + (lg() ? 'Team colours and centre ice: ' + lg().title + '.' : 'The cartridge\'s league: pick or open a league folder to build yours in and see its team colours and centre ice here.');
  }

  // ---- before and after, for the mod under the mouse or the keyboard: in the big pane, in place of the picks' pictures ----
  // A look mod's pictures are drawn here from the user's ROM, with only that mod (lib/rink-art.js, as the build draws
  // them). Any mod can also have screenshots the NHL 94 source makes in an emulator (npm run mods:shots there:
  // output/shots/MOD/before.png and after.png), served by node server.js beside it; the static site has none.
  const shots = new Map();   // mod -> { before, after } URLs, or null
  async function shotsOf(name) {
    if (!shots.has(name)) {
      let v = null;
      try {
        const r = await fetch('api/mods/shots/' + encodeURIComponent(name));
        if (r.ok) { const j = await r.json(); if (j.before && j.after) v = j; }
      } catch (e) { /* the static site */ }
      shots.set(name, v);
    }
    return shots.get(name);
  }
  /** [[caption, canvas or img], ...] for one mod: what it changes, before and after */
  async function beforeAfter(name) {
    const sh = await shotsOf(name);
    const img = (u) => { const i = new Image(); i.src = u; i.className = 'md-shot'; return i; };
    if (sh) return { about: sh.about, pics: [['Before (the cartridge)', img(sh.before)], ['After', img(sh.after)]] };
    if (!S.jims) return null;
    const rink = $('md-reverse').checked ? 'reverse' : 'forward';
    let mods = [name];
    try { mods = M.resolve(S.data, [name]).map((m) => m.name); } catch (e) { /* */ }
    if (LOOKS.includes(name) && art()) return [['Before (the cartridge)', canvasOf(await picture(rink, []), 1)], ['After', canvasOf(await picture(rink, mods), 1)]];
    if (name === 'arenas' && art()) {
      const drawn = { forward: drawnJim('forward', mods) || S.raw.forward, reverse: drawnJim('reverse', mods) || S.raw.reverse };
      const maps = art().arenaMaps({ IceRink94: drawn.forward, IceRink94Reverse: drawn.reverse }).files;
      const b = maps['ArenaBOS' + (rink === 'reverse' ? 'Rev' : '') + '.map'], u16 = (o) => (b[o] << 8) | b[o + 1];
      const w = u16(0), h = u16(2), cells = []; for (let i = 0; i < w * h; i++) cells.push(u16(4 + 2 * i));
      return [['Before: the whole rink', canvasOf(await picture(rink, [], { whole: true }), 0.42)], ['After: Boston Garden', canvasOf(await picture(rink, mods, { whole: true, map: { w, h, cells } }), 0.42)]];
    }
    if (name === 'scorebox92') { const b = await scoreBox(); if (b) return [['After: the NHL 92 score box', canvasOf(b, 3)]]; }
    return null;
  }
  let hoverFor = '', hoverN = 0;
  async function showHover(name, anchor) {
    const box = $('md-hover');
    if (!name) { hoverFor = ''; box.hidden = true; $('md-pics').hidden = $('md-looknote').hidden = false; return; }
    if (name === hoverFor && !box.hidden) return;
    hoverFor = name; const me = ++hoverN;
    const m = S.data.mods.find((x) => x.name === name) || { name };
    let pics = null, err = '';
    let shotAbout = '';
    try { pics = await beforeAfter(name); if (pics && pics.pics) { shotAbout = pics.about || ''; pics = pics.pics; } } catch (e) { err = e.message; }
    if (me !== hoverN) return;
    box.innerHTML = '<h3>' + esc(m.title || name) + '</h3>';
    if (pics) {
      const row = document.createElement('div'); row.className = 'md-ba';
      for (const [cap, el] of pics) { const f = document.createElement('figure'); f.appendChild(el); const c = document.createElement('figcaption'); c.textContent = cap; f.appendChild(c); row.appendChild(f); }
      box.appendChild(row);
    } else {
      box.insertAdjacentHTML('beforeend', '<p class="muted">' + (err ? 'Not drawn: ' + esc(err) : !S.jims && (LOOKS.includes(name) || name === 'arenas' || name === 'scorebox92')
        ? 'Open your NHL 94 ROM to see it before and after.'
        : 'No pictures of this mod here: it changes how the game plays or sounds, or what it shows in places this page cannot draw. With node server.js next to the NHL 94 source, its screenshots (npm run mods:shots there) show here.') + '</p>');
    }
    if (shotAbout) box.insertAdjacentHTML('beforeend', '<p class="md-hover-shot">' + esc(shotAbout) + '</p>');
    box.insertAdjacentHTML('beforeend', '<p class="md-hover-about">' + esc(m.about || '') + '</p>');
    box.hidden = false; $('md-pics').hidden = $('md-looknote').hidden = true;   // (the big pane shows this one mod; leaving the list brings the picks back)
  }

  // ---- the ROM and a league ----
  function useRom(bytes, from) {
    if (bytes.length === 0x100200) bytes = bytes.subarray(0x200);
    const title = String.fromCharCode(...bytes.subarray(0x120, 0x140));
    if (!/NHL.*94/i.test(title)) throw new Error('Not an NHL 94 ROM (' + title.trim() + ')');
    S.rom = bytes;
    S.raw = { forward: bytes.slice(...RINKS.forward), reverse: bytes.slice(...RINKS.reverse) };
    S.jims = { forward: M.parseJim(S.raw.forward), reverse: M.parseJim(S.raw.reverse) }; S.looks = {};
    status('NHL 94 ROM ' + from + '. Pick a preset or tick mods.');
    renderPics();
  }
  async function openLeague(list) {
    const files = {}; let root = '';
    for (const f of [...list]) { const rel = f.webkitRelativePath || f.name; root = rel.split('/')[0]; files[rel.split('/').slice(1).join('/') || rel] = new Uint8Array(await f.arrayBuffer()); }
    const text = (k) => (files[k] ? new TextDecoder('latin1').decode(files[k]) : '');
    const rows = (k) => { const l = text(k).replace(/\r/g, '').split('\n').filter((x) => x.trim() && !x.startsWith('#')); const h = (l.shift() || '').split(','); return l.map((x) => { const c = x.split(','), o = {}; h.forEach((k2, i) => { o[k2.trim().toLowerCase()] = (c[i] || '').trim(); }); return o; }); };
    if (!files['teams.csv']) throw new Error('No teams.csv: pick a league folder');
    const teams = rows('teams.csv').map((r) => r.team.toUpperCase());
    const colours = rows('colours.csv').map((r) => ({ team: (r.team || '').toUpperCase(), palette: r.palette, words: (r.colours || '').split(/\s+/).filter(Boolean).map((w) => parseInt(w, 16)) }));
    const ini = /^\s*name\s*=\s*(.+?)\s*$/m.exec(text('rosters.ini'));
    const arts = Object.fromEntries(rows('teams.csv').map((r) => [r.team.toUpperCase(), (r.art || r.team).toUpperCase()]));
    S.league = { name: root, title: ini ? ini[1] : root, files, teams, colours, arts };
    $('md-home').innerHTML = teams.map((t) => '<option>' + esc(t) + '</option>').join('');
    S.home = teams.find((t) => files['art/ice/' + t + '.png']) || teams[0];
    $('md-home').value = S.home;
    status(root + ': ' + teams.length + ' teams. Home team ' + S.home + '.');
    pickLeague(true);
  }

  /** mods.config.json as npm run mods writes it: the picks, and the settings that are not the default */
  function configText() {
    let built = []; try { built = M.resolve(S.data, [...S.picks]).map((m) => m.name); } catch (e) { /* */ }
    const set = Object.fromEntries(M.settingsOf(S.data, built, S.settings).filter((st) => st.value !== '').map((st) => [st.env, st.value]));
    const o = { mods: [...S.picks].sort() };
    if (leagueArg()) o.league = leagueArg();
    if (Object.keys(set).length) o.settings = set;
    return JSON.stringify(o, null, 2) + '\n';
  }
  async function start() {
    S.data = await (await fetch('lib/rom-mods.json')).json();
    renderList();
    document.addEventListener('rinkart:ready', () => { S.looks = {}; renderPics(); });
    $('md-list').addEventListener('change', (e) => { const n = e.target.dataset.mod; if (n) tick(n, e.target.checked); });
    // before and after: on hover, and on keyboard focus (Tab through the mods)
    const hover = (el) => { const l = el && el.closest('.md-mod'); const n = l && l.querySelector('[data-mod]'); if (window.NhlRomMap) NhlRomMap.mark($('md-map'), n ? n.dataset.mod : ''); showHover(n ? n.dataset.mod : '', l).catch(() => {}); };
    $('md-list').addEventListener('mouseover', (e) => hover(e.target));
    $('md-list').addEventListener('mouseleave', () => { if (!$('md-list').contains(document.activeElement)) showHover(''); });
    $('md-list').addEventListener('focusin', (e) => hover(e.target));
    $('md-list').addEventListener('focusout', (e) => { if (!$('md-list').contains(e.relatedTarget)) showHover(''); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') showHover(''); });
    $('md-presets').addEventListener('click', (e) => {
      const b = e.target.closest('[data-preset]'); if (b) { applyPreset(b.dataset.preset); return; }
      if (e.target.closest('#md-recommended')) applyPreset('recommended');
    });
    $('md-rom').addEventListener('click', () => { $('md-rom-file').value = ''; $('md-rom-file').click(); });
    $('md-rom-file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { useRom(new Uint8Array(await f.arrayBuffer()), f.name); } catch (err) { status(err.message); } });
    $('md-league').addEventListener('click', () => { $('md-league-dir').value = ''; $('md-league-dir').click(); });
    $('md-league-dir').addEventListener('change', async (e) => { if (e.target.files.length) try { await openLeague(e.target.files); } catch (err) { status(err.message); } });
    $('md-list').addEventListener('change', (e) => { const k = e.target.dataset.setting; if (!k) return; S.settings[k] = e.target.value; S.preset = 'custom'; saveCustom(); renderList(); renderPics(); });
    $('md-leaguepick').addEventListener('change', (e) => { if (S.preset === 'recommended') applyPreset('recommended'); else pickLeague(e.target.value === '1'); });
    $('md-league2').addEventListener('click', () => $('md-league').click());
    $('md-home').addEventListener('change', (e) => { S.home = e.target.value; status(S.league.name + ': ' + S.league.teams.length + ' teams. Home team ' + S.home + '.'); renderPics(); });
    $('md-reverse').addEventListener('change', renderPics);
    $('md-compare').addEventListener('change', renderPics);
    $('md-copy').addEventListener('click', () => { navigator.clipboard.writeText($('md-cmd').textContent.split('\n')[0]).then(() => status('Command copied'), () => status('Select the command and copy it')); });
    $('md-config').addEventListener('click', () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([configText()], { type: 'application/json' }));
      a.download = 'mods.config.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    try { const r = await fetch('api/games/nhl94/rom'); if (r.ok) useRom(new Uint8Array(await r.arrayBuffer()), 'from the server'); else renderPics(); } catch (e) { renderPics(); }
  }
  window.ModsPage = { state: S, showHover, LOOKS, openLeague, useRom, picture, configText, scoreBox };
  start().catch((e) => status(e.message));
}());
