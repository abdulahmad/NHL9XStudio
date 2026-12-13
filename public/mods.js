/* The ROM mods page (mods.html): the NHL 94 source's mods (lib/rom-mods.json) with their presets, what they build
 * together, and a picture of the rink from the user's ROM as the cartridge shows it and as the ticked look mods change
 * it, with a league's team colours and centre ice on it. lib/rom-mods.js does the rules and the drawing. */
(function () {
  'use strict';
  const M = window.NhlRomMods, $ = (id) => document.getElementById(id);
  const RINKS = { forward: [352346, 377864], reverse: [741760, 767214] };   // (IceRink94.map.jim, IceRink94Reverse.map.jim)
  const VIEW = { forward: [232, 512], reverse: [168, 448] };                // (map y: the centre ice and both blue lines)
  const CUSTOM_KEY = 'md.custom';
  const S = { useLeague: false, data: null, picks: new Set(), preset: 'custom', rom: null, jims: null, league: null, home: '', looks: {}, settings: {},
    also: [], page: '', sel: '', sizes: (M.DEFAULT_SIZES || ['4']).slice(), extended: false, side: 'rom' };
  const SIZES_KEY = 'md.sizes';
  try { const z = JSON.parse(localStorage.getItem(SIZES_KEY) || 'null'); if (z && Array.isArray(z.sizes)) { S.sizes = z.sizes; S.extended = !!z.extended; } } catch (e) { /* private */ }
  const saveSizes = () => { try { localStorage.setItem(SIZES_KEY, JSON.stringify({ sizes: S.sizes, extended: S.extended })); } catch (e) { /* private */ } };
  // each mod's pictures from the NHL 94 source (node server.js beside it: api/mods/previews): { MOD: { thumb, rom, native } }
  let previews = {};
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
    } else if (name === 'recommended' || name === 'sega-cd' || name === 'all-mods') {
      const mods = M.presetMods(S.data, name, leagueArg(), leagueTeamCount());
      const p = S.data.presets.find((x) => x.name === M.eraPreset(name, leagueArg(), leagueTeamCount())) || {};
      if (p.settings) S.settings = { ...p.settings };
      S.picks = new Set(mods.filter((n) => S.data.mods.some((m) => m.name === n)));
      if (!p.settings) S.settings = {};
      S.preset = name;
      // (a league stays picked: Recommended follows its era; a preset without the league mod keeps the cartridge's)
      if (S.useLeague && !S.picks.has('expansion')) { try { M.resolve(S.data, [...S.picks, 'expansion']); S.picks.add('expansion'); } catch (e) { S.useLeague = false; } }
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
  const leagueArg = () => (lg() ? (lg().from === 'studio' ? 'studio:' : 'leagues/') + lg().name : '');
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
    // each mod's own share (its cost was measured with the mods it needs built in), and only speed changes past the noise
    // between games (15 lines) add up: small ones, up or down, are noise and summed would say nothing (Abdul saw "-63.3")
    let l = 0, b = 0, n = 0;
    const by = (x) => S.data.mods.find((y) => y.name === x);
    for (const name of built) {
      const m = by(name); if (!m || m.hidden) continue; if (!m.cost) { n++; continue; }
      const deps = (m.needs || []).map(by).filter((d) => d && d.cost && built.includes(d.name));
      const lines = (m.cost.lines || 0) - deps.reduce((t, d) => t + (d.cost.lines || 0), 0);
      if (Math.abs(lines) >= 15) l += lines;
      b += Math.max(0, m.cost.codeBytes + m.cost.highBytes - deps.reduce((t, d) => t + d.cost.codeBytes + d.cost.highBytes, 0));
    }
    if (!built.length) return '';
    const speed = Math.abs(l) < 15 ? 'speed within the noise' : (l > 0 ? 'about ' + l.toFixed(0) + ' raster lines a game tick slower' : 'about ' + (-l).toFixed(0) + ' raster lines a game tick faster');
    return ' · ' + speed + ', ' + kb(b) + (n ? ' (' + n + ' not measured)' : '');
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

  // ---- the page: the section tree on the left, one section's mods in the middle (npm run mods' pages: at most 9 a page,
  // Tick all / Recommended / None, a parent family switch is not a row), what the mod under the mouse or picked changes on
  // the right; league, preset, sizes and Build in the bar on top ----
  const builtNames = () => { try { return M.resolve(S.data, [...S.picks]).map((m) => m.name); } catch (e) { return []; } };
  const tree = () => M.grouped(S.data.mods.filter((m) => !m.hidden), S.data);
  const counted = (n) => n.mods.filter((m) => !m.parent);
  function renderNav(by) {
    const isOn = (m) => S.picks.has(m.name) || by.has(m.name);
    const item = (n, depth) => {
      const c = counted(n), on = c.filter(isOn).length;
      return '<button type="button" class="md-navitem' + (n.id === S.page ? ' on' : '') + (on ? ' has' : '') + '" data-page="' + esc(n.id) + '" style="--d:' + depth + '">' +
        '<span>' + esc(n.title) + '</span><span class="md-navcount">' + on + ' of ' + c.length + '</span></button>' + (n.sub || []).map((x) => item(x, depth + 1)).join('');
    };
    $('md-nav').innerHTML = tree().map((n) => item(n, 0)).join('');
  }
  function renderPresets() {
    const D = S.data;
    $('md-presets').innerHTML = M.MENU_PRESETS.map((mp) => {
      const p = D.presets.find((x) => x.name === M.eraPreset(mp.name, leagueArg(), leagueTeamCount()));
      const about = mp.name === 'custom' ? 'Your last customized picks in this browser.' : (p ? p.title + ': ' : '') + ((p && p.about) || '');
      const era = mp.name === 'recommended' ? ' <span class="muted">' + (M.leagueIsModern(leagueArg(), leagueTeamCount()) ? '(current)' : '(93/94)') + '</span>' : '';
      return '<button type="button" class="md-seg' + (mp.name === 'recommended' ? ' md-rec-btn' : '') + '" data-preset="' + esc(mp.name) + '" aria-pressed="' + (S.preset === mp.name) + '" title="' + esc(about) + '">' + esc(mp.title) + era + '</button>';
    }).join('');
    const lp = lgPresets();
    $('md-lgpresets').hidden = !lp.length;
    $('md-lgpresets').innerHTML = '<option value="">League set-ups…</option>' + lp.map((p) => '<option value="' + esc(p.key) + '"' + (S.preset === p.key ? ' selected' : '') + ' title="' + esc(p.mods.join(', ')) + '">' + esc(p.title) + '</option>').join('');
  }
  function renderSizes(built) {
    const pcs = built.includes('pcsprites');
    $('md-sizes').innerHTML = M.SIZES.filter((z) => !z.extended || S.extended).map((z) => '<button type="button" class="md-seg" data-size="' + z.id + '" aria-pressed="' + S.sizes.includes(z.id) + '"' + (pcs ? '' : ' disabled') +
      ' title="' + esc(z.title + ': ' + z.about + (z.banks ? ' The base templates and ' + (z.banks === Infinity ? 'every' : z.banks) + ' SSF2 templates.' : '')) + '">' + esc(z.title.replace(' MB', '')) + '</button>').join('') +
      '<label class="check md-ext" title="Also 8 and 15 MB (--sizes extended)"><input type="checkbox" id="md-extended"' + (S.extended ? ' checked' : '') + (pcs ? '' : ' disabled') + '> more</label>' +
      (pcs ? '' : '<span class="muted md-sizenote">4 MB (more sizes come with the PC sprites)</span>');
    // the extended ROM: the biggest size picked, its SSF2 banks after the base 4 MB, one cell each (512 KB, one jersey template)
    const top = M.SIZES.filter((z) => S.sizes.includes(z.id)).pop();
    const banks = pcs && top && top.banks ? top.banks : 0;
    $('md-banks').hidden = !banks;
    if (banks) {
      const n = banks === Infinity ? 64 : banks;
      $('md-banks').innerHTML = '<div class="md-bankhead"><b>Extended ROM (SSF2)</b> <span class="muted">' + esc(top.title) + ': the base 4 MB, then ' + (banks === Infinity ? 'one bank for every template the league has' : banks + ' banks of 512 KB') +
        ', each one more jersey template; in play the home team\'s and the visitors\' are paged into the last MB</span></div><div class="md-bankrow">' +
        Array.from({ length: n }, (_, i) => '<span class="md-bank" title="' + esc('Bank ' + (i + 8) + ' ($' + ((i + 8) * 0x80000).toString(16).toUpperCase() + '): an SSF2 jersey template') + '"></span>').join('') + (banks === Infinity ? '<span class="muted">…</span>' : '') + '</div>';
    }
  }
  function renderList() {
    const D = S.data, by = M.pulled(D, [...S.picks]);
    let built = []; let err = '';
    try { built = M.resolve(D, [...S.picks]).map((m) => m.name); } catch (e) { err = e.message; }
    const T = tree();
    if (!M.page(T, S.page)) S.page = T[0] ? T[0].id : '';
    const P = M.page(T, S.page);
    renderNav(by); renderPresets(); renderSizes(built);
    // a built mod's settings (mod.json "settings": the fight mod's Style, the expansion mod's Centre ice crest) sit under its row
    const sets = M.settingsOf(D, built, S.settings);
    const setsOf = (name) => sets.filter((st) => st.mod === name).map((st) => '<label class="md-modset" title="' + esc(st.env) + '">' + esc(st.title) + ' <select data-setting="' + esc(st.env) + '">' +
      st.choices.map((c) => '<option value="' + esc(c.value) + '"' + (c.value === st.value ? ' selected' : '') + ' title="' + esc(c.about || '') + '">' + esc(c.title) + '</option>').join('') + '</select>' +
      '<span class="muted">' + esc((st.choices.find((c) => c.value === st.value) || {}).about || '') + '</span></label>').join('');
    const row = (m) => {
      const on = S.picks.has(m.name), via = by.get(m.name), cl = (m.conflicts || []).filter((c) => S.picks.has(c)).concat(D.mods.filter((x) => (x.conflicts || []).includes(m.name) && S.picks.has(x.name)).map((x) => x.name));
      const thumb = previews[m.name] ? '<img class="md-thumb" alt="" loading="lazy" src="' + esc(previews[m.name].thumb) + '">' : '<span class="md-thumb none" aria-hidden="true">' + esc((m.title || m.name).slice(0, 1)) + '</span>';
      const roster = S.page === 'rosterpack' && lg() && leagueRules().includes(m.name) ? ' <span class="md-rec lgdef" title="The league\'s format.ini [rules] turns this on">League\'s</span>' : '';
      return '<div class="md-mod' + (cl.length && !on ? ' off' : '') + (S.sel === m.name ? ' sel' : '') + '" data-row="' + esc(m.name) + '"><input type="checkbox" data-mod="' + esc(m.name) + '" aria-label="' + esc(m.title || m.name) + '"' + (on || via ? ' checked' : '') + (via && !on ? ' disabled' : '') + '>' + thumb +
        '<span class="md-modtext" tabindex="0"><span class="md-modtitle"><b>' + esc(m.title || m.name) + '</b>' +
        (m.recommended === true ? ' <span class="md-rec yes">Recommended</span>' : m.recommended === false ? ' <span class="md-rec no">Not recommended</span>' : '') + roster + costChip(m) +
        (via && !on ? ' <span class="why">with ' + esc(via.join(', ')) + '</span>' : '') + (cl.length && !on ? ' <span class="why">not with ' + esc(cl.join(', ')) + '</span>' : '') + '</span>' +
        '<small class="md-source">' + esc(m.source || m.credits || '') + '</small></span></div>' + setsOf(m.name);
    };
    const secRow = (n) => { const c = counted(n), on = c.filter((m) => S.picks.has(m.name) || by.has(m.name)).length;
      return '<button type="button" class="md-secrow" data-page="' + esc(n.id) + '"><b>' + esc(n.title) + '</b> <span class="muted">' + on + ' of ' + c.length + ' on</span><span class="md-go" aria-hidden="true">›</span></button>'; };
    const acts = P && P.mods.length >= 2 ? '<div class="md-acts" role="group" aria-label="This page"><button type="button" class="ghost-btn" data-act="all">Tick all</button><button type="button" class="ghost-btn" data-act="rec"' + (P.mods.some((m) => m.recommended === true) ? '' : ' disabled') + '>Recommended</button><button type="button" class="ghost-btn" data-act="none">None</button></div>' : '';
    const crumbs = P ? P.path.map((n, i) => (i < P.path.length - 1 ? '<button type="button" class="md-crumb" data-page="' + esc(n.id) + '">' + esc(n.title) + '</button> › ' : esc(n.title))).join('') : 'Mods';
    $('md-pagetitle').innerHTML = crumbs;
    $('md-list').innerHTML = P ? acts + P.sections.map(secRow).join('') + P.mods.map(row).join('') + (P.node.id === 'rosterpack' ? '<p class="muted md-pagenote">These come with the roster: a league\'s format.ini [rules] and its era turn them on (the native port shows them as League\'s). You can still change any of them.</p>' : '') : '';
    if (window.NhlRomMap) NhlRomMap.into($('md-map'), D, built);
    pushMdUsage(built);
    $('md-count').textContent = built.filter((n) => !(D.mods.find((m) => m.name === n) || {}).hidden).length + ' mods built' + costTotal(built);
    const names = [...S.picks].sort();
    const picked = Object.fromEntries(sets.map((st) => [st.env, st.value]));
    const sz = M.sizesArg(S.sizes);
    renderAlso();
    const also = alsoArgs();
    $('md-cmd').textContent = err ? err : M.command(names, picked, leagueArg(), sz, also) +
      (also.length && leagueArg() ? '\n# ' + (also.length + 1) + ' rosters: each extra roster is a 512 KB SSF2 bank past the 4 MB (+0.5 MB in every size); the game setup menu\'s Roster line swaps them' : '') + (S.preset && M.MENU_PRESETS.some((p) => p.name === S.preset && p.name !== 'custom') && !Object.values(picked).some(Boolean) && !leagueArg() ? '\n# or: npm run mods -- --preset ' + M.eraPreset(S.preset, leagueArg(), leagueTeamCount()) : '') +
      (names.includes('expansion') && !leagueArg() ? '\n# the League from a roster set mod needs a league: pick one above (or --league NAME)' : '') +
      (names.includes('pcsprites') ? '\n# PC sprites: one ROM per size (' + M.SIZES.filter((z) => S.sizes.includes(z.id)).map((z) => z.title).join(', ') + '): output/<name>.bin is 4 MB, the others end -<N>mb.bin or -unlimited.bin' : '');
    $('md-savedefault').hidden = !(S.league && S.league.dir);
    if (S.sel === 'pcsprites' && hoverFor === 'pcsprites' && !$('md-hover').hidden) renderPcs();   // (new picks or sizes: room for more or fewer templates)
  }
  /** Credits: who the built mods come from, and the ROM's title screen credits (lib/rom-credits.js = NHL94Genesis
   * tools/credits.js, the same list npm run mods --credits prints and the game shows) */
  let creditsMod = null;
  async function showCredits() {
    const D = S.data;
    if (!D.credits) { status('This copy of the mods list has no credits: node tools/sync-rom-mods.js with a newer NHL 94 source'); return; }
    if (!creditsMod) { const r = await fetch('lib/rom-credits.js'); if (!r.ok) throw new Error('lib/rom-credits.js is missing'); creditsMod = window.NhlRinkArtLoad(await r.text()); }
    let built = []; try { built = M.resolve(D, [...S.picks]).map((m) => m.name); } catch (e) { status(e.message); return; }
    const set = { data: D.credits.data, cartridge: D.credits.cartridge, mods: D.mods };
    const who = creditsMod.whoOf(set, built).filter((x) => !(D.mods.find((m) => m.name === x.mod) || {}).hidden || x.people.length);
    const theirs = who.filter((x) => x.source && !/^Our own/.test(x.source)), own = who.filter((x) => !x.source || /^Our own/.test(x.source));
    const pages = creditsMod.compute(set, built, { modern: M.leagueIsModern(leagueArg(), leagueTeamCount()), ssffs: built.includes('pcsprites') && S.sizes.some((z) => Number(z) >= 32 || /unl/i.test(String(z))) });
    $('md-creditsbody').innerHTML =
      '<h3>Where these mods come from</h3>' + (theirs.length ? '<dl>' + theirs.map((x) => '<dt>' + esc(x.title) + '</dt><dd>' + esc(x.source) + (x.credits && x.credits !== x.source ? '<br><span class="muted">' + esc(x.credits) + '</span>' : '') + '</dd>').join('') + '</dl>' : '<p class="muted">No mods from other people or games.</p>') +
      (own.length ? '<p class="muted"><b>Our own:</b> ' + own.map((x) => esc(x.title)).join(', ') + '</p>' : '') +
      '<h3>The title screen\'s credits (' + pages.length + ' pages)</h3><ol>' + pages.map((p) => '<li>' + p.lines.filter(Boolean).map(esc).join(' / ') + '<small class="muted">' + esc(p.why.length > 80 ? p.why.slice(0, 77) + '…' : p.why) + '</small></li>').join('') + '</ol>';
    $('md-creditsdlg').showModal();
  }
  /** the mods the open league's format.ini [rules] turns on (NHL94Genesis tools/mods.lib.js leagueRuleMods) */
  function leagueRules() {
    const L = lg(); if (!L || !L.files['format.ini']) return [];
    const t = new TextDecoder('latin1').decode(L.files['format.ini']).replace(/\r/g, '');
    const sec = /^\[rules\]\s*$([\s\S]*?)(?=^\[|(?![\s\S]))/im.exec(t); if (!sec) return [];
    const k = Object.fromEntries(sec[1].split('\n').map((l) => /^\s*([a-z_0-9]+)\s*=\s*(.*?)\s*(;.*)?$/i.exec(l)).filter(Boolean).map((m) => [m[1].toLowerCase(), m[2]]));
    const out = [];
    if (Number(k.faceoff_dots) === 1) out.push('nose4webfodots');
    if (String(k.icing || '').toLowerCase() === 'hybrid') out.push('nose4webhybridicing');
    const rink = String(k.rink || '').toLowerCase();
    if (rink === 'modern') out.push('rink-modern'); else if (rink === 'solid') out.push('rink-solid');
    if (Number(k.arenas) === 1) out.push('arenas');
    if (Number(k.lines) === 4) out.push('fourlines');
    if ([3, 4].includes(Number(k.overtime_skaters))) out.push('nose4webovertime');   // (the regular season's only: build.js sets N4W_OT_LEAGUE)
    return out;
  }
  /** a page's Tick all / Recommended / None: only that page's own mods (not its sections') */
  function pageAct(a) {
    const P = M.page(tree(), S.page); if (!P) return;
    for (const m of P.mods) {
      const want = a === 'all' ? true : a === 'rec' ? m.recommended === true : false;
      if (want) { S.picks.add(m.name); for (const t of [...S.picks]) if (t !== m.name) { try { M.resolve(S.data, [m.name, t]); } catch (e) { S.picks.delete(t); } } } else S.picks.delete(m.name);
    }
    if (!S.picks.has('expansion')) S.useLeague = false;
    S.preset = 'custom'; saveCustom(); renderLeaguePick(); renderList(); renderPics();
  }
  function tick(name, on) {
    // a pick that can't be built with this one, itself or through the mods it pulls in (segacd's segacd-rosters and
    // expansion), is unticked, as npm run mods does
    if (on) { S.picks.add(name); for (const t of [...S.picks]) if (t !== name) { try { M.resolve(S.data, [name, t]); } catch (e) { S.picks.delete(t); } } } else S.picks.delete(name);
    if (name === 'expansion' && on) S.useLeague = !!S.league;
    if (!S.picks.has('expansion')) S.useLeague = false;   // (the league is built in by expansion: unticked, by hand or by a clash, the cartridge's)
    S.preset = 'custom'; saveCustom();
    renderLeaguePick();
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
    const teams = lg() ? lg().teams : ['LA', 'MTL'], home = lg() ? S.home : 'MTL', away = lg() && S.away && S.away !== home ? S.away : teams.find((t) => t !== home);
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
    // (the two team lines: the league's colours, else the cartridge's own teams' palettes from the ROM, LA at MTL as the
    // previews play; never the rink picture's placeholder greens, which the bench floor's dark slot would show as green)
    const homeAbbr = opt.home || S.home || 'MTL';
    const away = lg() ? (S.away && S.away !== homeAbbr ? S.away : lg().teams.find((t) => t !== homeAbbr)) : (homeAbbr === 'LA' ? 'MTL' : 'LA');
    const cartPal = (abbr, which) => (!lg() && S.rom && SB92.pal[abbr] != null ? romWords(SB92.pal[abbr] + (which === 'away' ? 32 : 0), 16) : null);
    const home = teamPal(homeAbbr, 'home') || cartPal(homeAbbr, 'home');
    const aw = teamPal(away, 'away') || cartPal(away, 'away');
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
  /** where two pictures differ most, padded: { x, y, w, h } (null: the same). The changed columns fall in groups (the
   *  benches on one side, the penalty boxes on the other): the group with the most changed pixels */
  function diffBox(a, b, pad = 12) {
    const W = a.width, H = a.height, ch = new Uint8Array(W * H), col = new Uint32Array(W);
    for (let i = 0, k = 0; i < a.rgba.length; i += 4, k++) {
      if (a.rgba[i] === b.rgba[i] && a.rgba[i + 1] === b.rgba[i + 1] && a.rgba[i + 2] === b.rgba[i + 2]) continue;
      ch[k] = 1; col[k % W]++;
    }
    let best = null, cur = null, gap = 0;
    for (let x = 0; x <= W; x++) {
      if (x < W && col[x]) { if (!cur) cur = { x0: x, x1: x, n: 0 }; cur.x1 = x; cur.n += col[x]; gap = 0; continue; }
      if (cur && (++gap > 16 || x === W)) { if (!best || cur.n > best.n) best = cur; cur = null; }
    }
    if (!best) return null;
    let y0 = H, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = best.x0; x <= best.x1; x++) if (ch[y * W + x]) { if (y < y0) y0 = y; y1 = y; break; }
    y0 = Math.max(0, y0 - pad); y1 = Math.min(H - 1, y1 + pad);
    // (wide enough to see where it is: at least as wide as it is tall, centred on the change)
    let h = y1 - y0 + 1;
    const want = Math.min(W, Math.max(best.x1 - best.x0 + 1 + 2 * pad, Math.round(h * 0.6))), mid = (best.x0 + best.x1) >> 1;
    const x0 = Math.max(0, Math.min(W - want, mid - (want >> 1)));
    if (h > want * 1.4) { const hh = Math.round(want * 1.4); y0 = Math.max(0, Math.min(H - hh, ((y0 + y1) >> 1) - (hh >> 1))); h = hh; }   // (and not too tall: its middle)
    return { x: x0, y: y0, w: want, h };
  }
  function crop(p, r) {
    const out = new Uint8ClampedArray(r.w * r.h * 4);
    for (let y = 0; y < r.h; y++) out.set(p.rgba.subarray(((r.y + y) * p.width + r.x) * 4, ((r.y + y) * p.width + r.x + r.w) * 4), y * r.w * 4);
    return { width: r.w, height: r.h, rgba: out };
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

  // ---- before and after, for the picked mod (a click on its row) or the one under the mouse or the keyboard: in the
  // right pane, in place of the picks' pictures ----
  // Pictures come from the NHL 94 source's previews (node server.js beside it: api/mods/previews, made by its capture
  // script into output/previews/MOD/{rom,native}/before.png and after.png; the older output/shots/MOD count as ROM), on
  // the cartridge (ROM) or the native port; the static site has none. A look mod's ROM pictures are otherwise drawn here
  // from the user's ROM, with only that mod (lib/rink-art.js, as the build draws them).
  const shotsOf = async (name) => (previews[name] && previews[name][S.side]) || (previews[name] && previews[name].rom) || null;
  /** [[caption, canvas or img], ...] for one mod: what it changes, before and after */
  async function beforeAfter(name) {
    const sh = await shotsOf(name);
    const img = (u) => { const i = new Image(); i.src = u; i.className = 'md-shot'; return i; };
    const where = previews[name] && previews[name][S.side] ? S.side : 'rom';
    if (sh) return { about: sh.about, pics: [[where === 'native' ? 'Before (the native port, mod off)' : 'Before (the cartridge)', img(sh.before)], ['After', img(sh.after)]] };
    if (S.side === 'native') return null;
    if (!S.jims) return null;
    const rink = $('md-reverse').checked ? 'reverse' : 'forward';
    let mods = [name];
    try { mods = M.resolve(S.data, [name]).map((m) => m.name); } catch (e) { /* */ }
    if (LOOKS.includes(name) && art()) {
      // a mod that changes a small part (the bench floors): that part, closer up (Abdul 2026-12-12: "I don't see the bench ... being reflected")
      let b0 = await picture(rink, []), b1 = await picture(rink, mods), zoom = 1, where = '';
      const box = diffBox(b0, b1);
      if (box && (box.w * box.h) < 0.35 * b0.width * b0.height) { b0 = crop(b0, box); b1 = crop(b1, box); zoom = Math.min(3, 360 / b0.width); where = ' (where it changes, closer up)'; }
      return [['Before (the cartridge)' + where, canvasOf(b0, zoom)], ['After', canvasOf(b1, zoom)]];
    }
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
  let hoverFor = '', hoverN = 0, popFor = '', popN = 0;
  /** the mod under the mouse or the keyboard: a pop-up beside it (Abdul 2026-12-12: "a pop-up window next to where your
   *  mouse pointer is", not in place of the right pane); at = { x, y } the pointer, or the row's box (keyboard) */
  async function showPop(name, at) {
    const box = $('md-pop');
    if (!name || name === S.sel) { popFor = ''; popN++; box.hidden = true; return; }
    if (name !== popFor || box.hidden) {
      popFor = name; const me = ++popN;
      const html = await modBox(name, false);
      if (me !== popN) return;
      box.innerHTML = ''; box.append(...html); box.hidden = false;
    }
    placePop(at);
  }
  function placePop(at) {
    const box = $('md-pop'); if (box.hidden || !at) return;
    const w = box.offsetWidth, h = box.offsetHeight, gap = 18;
    let x = at.x + gap, y = at.y - 40;
    if (at.right != null) { x = at.right + gap; y = at.top; }
    if (x + w > innerWidth - 8) x = Math.max(8, (at.left != null ? at.left : at.x) - w - gap);
    y = Math.max(8, Math.min(y, innerHeight - h - 8));
    box.style.left = x + 'px'; box.style.top = y + 'px';
  }
  /** the picked mod (a click on its row): in the right pane, with its settings' tools (the PC sprites' templates) */
  async function showHover(name, anchor) {
    const box = $('md-hover');
    if (!name) name = S.sel;   // (no pick: the pane shows the picks' pictures)
    if (!name) { hoverFor = ''; box.hidden = true; $('md-picks').hidden = false; return; }
    if (name === hoverFor && !box.hidden && !anchor) return;
    hoverFor = name; const me = ++hoverN;
    const html = await modBox(name, true);
    if (me !== hoverN) return;
    box.innerHTML = ''; box.append(...html);
    box.hidden = false; $('md-picks').hidden = true;
    if (name === 'pcsprites' && lg()) renderPcs();
  }
  /** a mod's before and after, what it does, its code, source and credits: the elements for the pop-up or the pane */
  async function modBox(name, pinned) {
    const box = document.createElement('div');
    const m = S.data.mods.find((x) => x.name === name) || { name };
    let pics = null, err = '';
    let shotAbout = '';
    try { pics = await beforeAfter(name); if (pics && pics.pics) { shotAbout = pics.about || ''; pics = pics.pics; } } catch (e) { err = e.message; }
    const pv = previews[name] || {};
    const sides = [['rom', 'Cartridge (ROM)'], ['native', 'Native port']];
    box.innerHTML = '<div class="md-hovhead"><h3>' + esc(m.title || name) + ' <span class="muted mono">' + esc(name) + '</span></h3>' +
      '<div class="md-side" role="group" aria-label="Where it runs">' + sides.map(([k, t]) => '<button type="button" class="md-seg" data-side="' + k + '" aria-pressed="' + (S.side === k) + '"' + (pv[k] || (k === 'rom' && !Object.keys(pv).length) ? '' : ' disabled title="No ' + t + ' pictures of this mod yet"') + '>' + t + '</button>').join('') + '</div></div>';
    if (pics) {
      const row = document.createElement('div'); row.className = 'md-ba';
      for (const [cap, el] of pics) { const f = document.createElement('figure'); f.appendChild(el); const c = document.createElement('figcaption'); c.textContent = cap; f.appendChild(c); row.appendChild(f); }
      box.appendChild(row);
    } else {
      box.insertAdjacentHTML('beforeend', '<p class="muted">' + (err ? 'Not drawn: ' + esc(err) : !S.jims && (LOOKS.includes(name) || name === 'arenas' || name === 'scorebox92')
        ? 'Open your NHL 94 ROM to see it before and after.'
        : 'No pictures of this mod here: it changes how the game plays or sounds, or what it shows in places this page cannot draw. With node server.js next to the NHL 94 source, its preview pictures (made by its capture script) show here.') + '</p>');
    }
    if (shotAbout) box.insertAdjacentHTML('beforeend', '<p class="md-hover-shot">' + esc(shotAbout) + '</p>');
    box.insertAdjacentHTML('beforeend', '<p class="md-hover-about">' + esc(m.about || '') + '</p>' +
      (m.code ? '<p class="md-hover-src"><b>Code:</b> ' + esc(m.code) + ' (on the ROM\'s boot page mods list)</p>' : '') +
      (m.source ? '<p class="md-hover-src"><b>Source:</b> ' + esc(m.source) + '</p>' : '') + (m.credits ? '<p class="md-hover-src"><b>Credits:</b> ' + esc(m.credits) + '</p>' : '') +
      (m.name === 'pcsprites' && pinned ? '<div class="md-pcs"><h3>Jersey templates and fallbacks</h3><div id="md-pcsbox">' + (lg() ? '' : '<p class="muted">Pick or open a league: the templates the ROM carries and what each of its jerseys falls back to are worked out for that league.</p>') + '</div></div>' : ''));
    return [...box.childNodes];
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
    $('md-rom').hidden = from === 'from the server';   // (Studio's roms/ has it: nothing to open, Abdul 2026-12-12)
    renderPics();
  }
  // ---- the PC sprites' jersey templates and fallbacks (public/pcs-picker.js, as the League editor had them): for the open
  // league, with this page's picks and its biggest ROM size; kept in the league's pcsprites-templates.csv and pcsprites.csv ----
  const roomMb = () => { const top = M.SIZES.filter((z) => S.sizes.includes(z.id)).pop(); return !top ? 4 : top.id === 'unlimited' ? 999 : Number(top.id); };
  let pcsL = null, pcsFor = null, pcsDirty = false;
  function pcsLeague() {
    if (pcsFor !== S.league) { pcsFor = S.league; pcsDirty = false; pcsL = window.NhlLeague ? window.NhlLeague.open(S.league.files) : null; if (window.NhlPcsPicker) window.NhlPcsPicker.reset(); }
    return pcsL;
  }
  function renderPcs() {
    const box = document.getElementById('md-pcsbox'); if (!box || !lg() || !window.NhlPcsPicker) return;
    const L = pcsLeague(); if (!L) return;
    const NL = window.NhlLeague;
    const ctx = { L: () => L, NL, files: () => NL.files(L), changed: () => { pcsDirty = true; pcsSaveBar(); }, romMods: () => S.data.mods, romData: () => S.data, romPresets: () => S.data.presets,
      room: () => ({ preset: S.preset || 'custom', mods: [...new Set([...S.picks, 'pcsprites'])], mb: roomMb() }) };
    window.NhlPcsPicker.render(box, ctx);
    pcsSaveBar();
  }
  function pcsSaveBar() {
    const box = document.getElementById('md-pcsbox'); if (!box) return;
    let bar = document.getElementById('md-pcssave');
    if (!bar) { bar = document.createElement('div'); bar.id = 'md-pcssave'; bar.className = 'lg-btns'; box.parentNode.insertBefore(bar, box); }
    const can = S.league && S.league.dir;
    bar.innerHTML = pcsDirty ? (can ? '<button type="button" class="primary-btn" data-pcssave>Save templates and fallbacks to the league</button>' : '<button type="button" class="ghost-btn" data-pcsdl>Download pcsprites-templates.csv and pcsprites.csv</button><span class="muted">Put them in the league folder (open a league folder here to save straight into it).</span>') : '';
  }
  async function savePcs(download) {
    const files = window.NhlLeague.files(pcsL), names = ['pcsprites-templates.csv', 'pcsprites.csv'];
    for (const n of names) {
      if (files[n] == null) continue;
      const v = typeof files[n] === 'string' ? new Uint8Array([...files[n]].map((c) => c.charCodeAt(0) & 255)) : files[n];
      if (download) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([v], { type: 'text/csv' })); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); continue; }
      const w = await (await S.league.dir.getFileHandle(n, { create: true })).createWritable(); await w.write(v); await w.close();
      S.league.files[n] = v;
    }
    pcsDirty = false; pcsSaveBar();
    status(download ? 'Downloaded the jersey template files' : 'Saved the jersey templates and fallbacks in ' + S.league.title);
  }
  /** a stored .zip's files (lib/zip-store: Studio's own league downloads), { path: bytes } */
  function unzipStored(buf) {
    const b = new Uint8Array(buf), dv = new DataView(buf);
    let e = b.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Not a .zip');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {};
    for (let i = 0; i < n; i++) {
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (name.endsWith('/') || method !== 0) continue;
      const lo = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      files[name] = b.slice(lo, lo + size);
    }
    return files;
  }
  /** a league from its files ({ 'teams.csv': bytes, ... }); from: 'folder' (leagues/NAME in the NHL 94 source) or 'studio'
   *  (one of Studio's bundled leagues: the build reads it as studio:NAME); dir: a folder handle it can be saved to */
  function useLeague(root, files, from, dir) {
    const text = (k) => (files[k] ? new TextDecoder('latin1').decode(files[k]) : '');
    const rows = (k) => { const l = text(k).replace(/\r/g, '').split('\n').filter((x) => x.trim() && !x.startsWith('#')); const h = (l.shift() || '').split(','); return l.map((x) => { const c = x.split(','), o = {}; h.forEach((k2, i) => { o[k2.trim().toLowerCase()] = (c[i] || '').trim(); }); return o; }); };
    if (!files['teams.csv']) throw new Error('No teams.csv: pick a league folder');
    const teams = rows('teams.csv').map((r) => r.team.toUpperCase());
    const colours = rows('colours.csv').map((r) => ({ team: (r.team || '').toUpperCase(), palette: r.palette, words: (r.colours || '').split(/\s+/).filter(Boolean).map((w) => parseInt(w, 16)) }));
    const ini = /^\s*name\s*=\s*(.+?)\s*$/m.exec(text('rosters.ini'));
    const arts = Object.fromEntries(rows('teams.csv').map((r) => [r.team.toUpperCase(), (r.art || r.team).toUpperCase()]));
    S.league = { name: root, title: ini ? ini[1] : root, files, teams, colours, arts, from: from || 'folder', dir: dir || null };
    $('md-home').innerHTML = teams.map((t) => '<option>' + esc(t) + '</option>').join('');
    S.home = teams.find((t) => files['art/ice/' + t + '.png']) || teams[0];
    $('md-home').value = S.home;
    $('md-away').innerHTML = teams.map((t) => '<option>' + esc(t) + '</option>').join('');
    S.away = teams.find((t) => t !== S.home) || S.home; $('md-away').value = S.away;
    toLeagueLink();
    status(S.league.title + ': ' + teams.length + ' teams. Home team ' + S.home + '.');
    // the league's own default ROM set-up (rosters.ini rom_*), when it has one, else the preset as it was (its era follows)
    const def = M.leagueDefault(text('rosters.ini'));
    S.useLeague = true;
    if (def) { applyPreset('league:default'); if (def.sizes) { S.sizes = def.sizes; saveSizes(); } }
    else if (S.preset === 'recommended') applyPreset('recommended');
    else pickLeague(true);
    renderLeaguePick(); renderList(); renderPics();
  }
  async function openLeague(list) {
    const files = {}; let root = '';
    for (const f of [...list]) { const rel = f.webkitRelativePath || f.name; root = rel.split('/')[0]; files[rel.split('/').slice(1).join('/') || rel] = new Uint8Array(await f.arrayBuffer()); }
    useLeague(root, files, 'folder', null);
  }
  /** a league folder with leave to write (Chrome, Edge): its rosters.ini can take the default set-up */
  async function openLeagueDir() {
    const h = await window.showDirectoryPicker({ mode: 'readwrite' }), files = {};
    const walk = async (d, pre) => { for await (const [n, e] of d.entries()) { if (e.kind === 'directory') { if (pre.split('/').length < 4) await walk(e, pre + n + '/'); } else files[pre + n] = new Uint8Array(await (await e.getFile()).arrayBuffer()); } };
    await walk(h, '');
    useLeague(h.name, files, 'folder', h);
  }
  async function openStudioLeague(id, title) {
    status('Opening ' + title + '…');
    const r = await fetch('api/league/demos/' + encodeURIComponent(id) + '.zip'); if (!r.ok) throw new Error('Could not open ' + title);
    const all = unzipStored(await r.arrayBuffer()), files = {};
    for (const [k, v] of Object.entries(all)) files[k.split('/').slice(1).join('/')] = v;
    useLeague(id, files, 'studio', null);
  }
  /** rosters.ini with key = value set (added at the end when it is not there; '' takes the line out) */
  function setIni(text, key, value) {
    const re = new RegExp('^\\s*' + key + '\\s*=.*$', 'mi');
    if (re.test(text)) return value === '' ? text.replace(new RegExp(re.source + '\\r?\\n?', 'mi'), '') : text.replace(re, key + ' = ' + value);
    return value === '' ? text : text.replace(/\s*$/, '') + '\n' + key + ' = ' + value + '\n';
  }
  /** the picks as the league's default ROM set-up: rom_preset, rom_mods, rom_size, rom_sizes, rom_settings in its rosters.ini */
  async function saveDefault() {
    const L = S.league; if (!L || !L.dir) return;
    let t = new TextDecoder('latin1').decode(L.files['rosters.ini'] || new Uint8Array());
    const set = Object.entries(S.settings).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + v).join(' ');
    const top = M.SIZES.filter((z) => S.sizes.includes(z.id) && z.id !== 'unlimited').pop();
    t = setIni(t, 'rom_preset', S.preset && !String(S.preset).startsWith('league:') ? S.preset : 'custom');
    t = setIni(t, 'rom_mods', [...S.picks].sort().join(' '));
    t = setIni(t, 'rom_size', top ? top.id : '4');
    t = setIni(t, 'rom_sizes', S.sizes.join(','));
    t = setIni(t, 'rom_settings', set);
    const bytes = new Uint8Array([...t].map((c) => c.charCodeAt(0) & 255));
    const w = await (await L.dir.getFileHandle('rosters.ini', { create: true })).createWritable(); await w.write(bytes); await w.close();
    L.files['rosters.ini'] = bytes;
    status('Saved as ' + L.title + '\'s default ROM set-up (rosters.ini)');
    renderList();
  }
  /** the league picker: the cartridge's, Studio's own leagues, and an opened folder */
  let studioLeagues = [];
  function renderLeaguePick() {
    const cur = S.league && S.league.from === 'folder' ? '<option value="folder">' + esc(S.league.title + ' (leagues/' + S.league.name + ')') + '</option>' : '';
    $('md-leaguepick').innerHTML = '<option value="">NHL \'94 (the cartridge\'s)</option>' + cur +
      (studioLeagues.length ? '<optgroup label="Studio\'s leagues">' + studioLeagues.map((d) => '<option value="studio:' + esc(d.id) + '">' + esc(d.name) + '</option>').join('') + '</optgroup>' : '');
    $('md-leaguepick').value = !lg() ? '' : S.league.from === 'studio' ? 'studio:' + S.league.name : 'folder';
  }

  /** the extra rosters: Studio's leagues with the main league's team count (the ROM lays them out alike) */
  const alsoOk = () => studioLeagues.filter((d) => lg() && !(S.league.from === 'studio' && S.league.name === d.id));
  const alsoArgs = () => (lg() ? S.also.filter((id) => alsoOk().some((d) => d.id === id)).map((id) => 'studio:' + id) : []);
  function renderAlso() {
    const ok = alsoOk();
    $('md-alsocell').hidden = !lg();
    if (!lg()) return;
    const n = alsoArgs().length;
    $('md-alsocount').textContent = n ? '(' + n + ')' : '';
    const sig = ok.map((d) => d.id + (S.also.includes(d.id) ? '1' : '0')).join(',');
    if ($('md-alsolist').dataset.sig === sig) return;
    $('md-alsolist').dataset.sig = sig;
    $('md-alsolist').innerHTML = (ok.length ? ok.map((d) => '<label><input type="checkbox" data-also="' + esc(d.id) + '"' + (S.also.includes(d.id) ? ' checked' : '') + '> ' + esc(d.name) + '</label>').join('')
      : '<span class="muted">No other Studio league.</span>') +
      '<span class="muted">Any team count: each roster plays its own rules (icing, faceoff dots, rink markings, arena rinks, lines; its Format tab). PC jerseys, fight data and score box logos come from the first roster. ROM only: the native port keeps a save per roster.</span>';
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
    try { const r = await fetch('api/mods/previews'); if (r.ok) previews = await r.json(); } catch (e) { /* the static site: no pictures */ }
    try { const r = await fetch('api/league/demos'); if (r.ok) studioLeagues = await r.json(); } catch (e) { /* none */ }
    renderLeaguePick();
    renderList();
    document.addEventListener('rinkart:ready', () => { S.looks = {}; renderPics(); });
    $('md-list').addEventListener('change', (e) => { const n = e.target.dataset.mod; if (n) tick(n, e.target.checked); });
    // a click on a mod's row picks it (its before and after stay on the right); a section row or the tree opens that page
    const goPage = (id) => { S.page = id; S.sel = ''; showHover('').catch(() => {}); renderList(); };
    $('md-nav').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) goPage(b.dataset.page); });
    $('md-pagetitle').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) goPage(b.dataset.page); });
    $('md-list').addEventListener('click', (e) => {
      const p = e.target.closest('[data-page]'); if (p) { goPage(p.dataset.page); return; }
      const a = e.target.closest('[data-act]'); if (a) { pageAct(a.dataset.act); return; }
      const r = e.target.closest('[data-row]'); if (!r || e.target.matches('input')) return;
      S.sel = S.sel === r.dataset.row ? '' : r.dataset.row;
      $('md-list').querySelectorAll('.md-mod').forEach((x) => x.classList.toggle('sel', x.dataset.row === S.sel));
      showPop('').catch(() => {});
      showHover(S.sel, r).catch(() => {});
    });
    // before and after: on hover, and on keyboard focus (Tab through the mods)
    const hover = (el, at) => { const l = el && el.closest('.md-mod'); const n = l && l.dataset.row; if (window.NhlRomMap) NhlRomMap.mark($('md-map'), n || ''); showPop(n || '', at || (l && l.getBoundingClientRect())).catch(() => {}); };
    // (beside the row, at the pointer's height: over the preview pane, never over the mods' own rows)
    const atPointer = (e) => { const l = e.target.closest('.md-mod'); const r = l && l.getBoundingClientRect(); return r ? { x: Math.max(e.clientX, r.right - 6), y: e.clientY, left: r.left } : { x: e.clientX, y: e.clientY }; };
    $('md-list').addEventListener('mouseover', (e) => hover(e.target, atPointer(e)));
    $('md-list').addEventListener('mousemove', (e) => { if (e.target.closest('.md-mod')) placePop(atPointer(e)); });
    $('md-list').addEventListener('mouseleave', () => { showPop('').catch(() => {}); if (window.NhlRomMap) NhlRomMap.mark($('md-map'), ''); });
    let byMouse = false;   // (a click focuses the row too: the pop-up is for the keyboard there, the mouse has its own)
    $('md-list').addEventListener('mousedown', () => { byMouse = true; setTimeout(() => { byMouse = false; }, 0); });
    $('md-list').addEventListener('focusin', (e) => { if (!byMouse) hover(e.target); });
    $('md-list').addEventListener('focusout', (e) => { if (!$('md-list').contains(e.relatedTarget)) showPop('').catch(() => {}); });
    addEventListener('scroll', () => showPop('').catch(() => {}), true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { S.sel = ''; $('md-list').querySelectorAll('.md-mod.sel').forEach((x) => x.classList.remove('sel')); showPop('').catch(() => {}); showHover('').catch(() => {}); } });
    $('md-hover').addEventListener('click', (e) => {
      if (e.target.closest('[data-pcssave]')) { savePcs(false).catch((err) => status(err.message)); return; }
      if (e.target.closest('[data-pcsdl]')) { savePcs(true).catch((err) => status(err.message)); return; } const b = e.target.closest('[data-side]'); if (b && !b.disabled) { S.side = b.dataset.side; showHover(hoverFor, b).catch(() => {}); } });
    $('md-presets').addEventListener('click', (e) => { const b = e.target.closest('[data-preset]'); if (b) applyPreset(b.dataset.preset); });
    $('md-lgpresets').addEventListener('change', (e) => { if (e.target.value) applyPreset(e.target.value); });
    $('md-sizes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-size]'); if (!b || b.disabled) return;
      const id = b.dataset.size; if (id === '4') return;   // (the 4 MB ROM always comes out)
      S.sizes = S.sizes.includes(id) ? S.sizes.filter((x) => x !== id) : S.sizes.concat(id);
      S.sizes = M.SIZES.map((z) => z.id).filter((x) => S.sizes.includes(x));
      saveSizes(); renderList();
    });
    $('md-sizes').addEventListener('change', (e) => {
      if (e.target.id !== 'md-extended') return;
      S.extended = e.target.checked;
      if (!S.extended) S.sizes = S.sizes.filter((x) => !(M.SIZES.find((z) => z.id === x) || {}).extended);
      saveSizes(); renderList();
    });
    $('md-rom').addEventListener('click', () => { $('md-rom-file').value = ''; $('md-rom-file').click(); });
    $('md-rom-file').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { useRom(new Uint8Array(await f.arrayBuffer()), f.name); } catch (err) { status(err.message); } });
    $('md-league').addEventListener('click', () => {
      if (window.showDirectoryPicker) { openLeagueDir().catch((err) => { if (err.name !== 'AbortError') status(err.message); }); return; }
      $('md-league-dir').value = ''; $('md-league-dir').click();
    });
    $('md-league-dir').addEventListener('change', async (e) => { if (e.target.files.length) try { await openLeague(e.target.files); } catch (err) { status(err.message); } });
    $('md-list').addEventListener('change', (e) => { const k = e.target.dataset.setting; if (!k) return; S.settings[k] = e.target.value; S.preset = 'custom'; saveCustom(); renderList(); renderPics(); });
    $('md-leaguepick').addEventListener('change', (e) => {
      const v = e.target.value;
      if (v.startsWith('studio:')) { const d = studioLeagues.find((x) => 'studio:' + x.id === v); openStudioLeague(d.id, d.name).catch((err) => status(err.message)); return; }
      if (S.preset === 'recommended') { S.useLeague = v === 'folder' && !!S.league; applyPreset('recommended'); } else pickLeague(v === 'folder');
    });
    $('md-alsolist').addEventListener('change', (e) => {
      const id = e.target.dataset.also; if (!id) return;
      S.also = e.target.checked ? [...new Set([...S.also, id])] : S.also.filter((x) => x !== id);
      renderList();
    });
    $('md-away').addEventListener('change', (e) => { S.away = e.target.value; renderPics(); });
    $('md-home').addEventListener('change', (e) => { S.home = e.target.value; if (S.away === S.home && S.league) { S.away = S.league.teams.find((t) => t !== S.home); $('md-away').value = S.away; } status(S.league.title + ': ' + S.league.teams.length + ' teams. Home team ' + S.home + '.'); renderPics(); });
    $('md-reverse').addEventListener('change', renderPics);
    $('md-compare').addEventListener('change', renderPics);
    $('md-copy').addEventListener('click', () => { navigator.clipboard.writeText($('md-cmd').textContent.split('\n')[0]).then(() => status('Command copied: run it in your NHL94Genesis folder'), () => status('Select the command and copy it')); });
    $('md-config').addEventListener('click', () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([configText()], { type: 'application/json' }));
      a.download = 'mods.config.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('md-credits').addEventListener('click', () => showCredits().catch((err) => status(err.message)));
    $('md-savedefault').addEventListener('click', () => saveDefault().catch((err) => status(err.message)));
    // opened from the League editor (jed.html: "Build a ROM with this league"): mods.html?league=studio:ID
    const q = new URLSearchParams(location.search).get('league');
    if (q && q.startsWith('studio:')) { const d = studioLeagues.find((x) => x.id === q.slice(7)); if (d) openStudioLeague(d.id, d.name).catch((err) => status(err.message)); }
    $('md-toleague').addEventListener('click', backToLeague); toLeagueLink();
    const top = document.querySelector('.md-top');
    if (top && window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--top-h', top.offsetHeight + 'px')).observe(top);
    try { const r = await fetch('api/games/nhl94/rom'); if (r.ok) useRom(new Uint8Array(await r.arrayBuffer()), 'from the server'); else renderPics(); } catch (e) { renderPics(); }
  }
  // back to the League editor: the tab that opened this page, when it is still there (its league still open), else the
  // League editor opening the same Studio league (Abdul 2026-12-12: going back should not mean opening it all again)
  function toLeagueLink() {
    const a = $('md-toleague'); if (!a) return;
    const id = S.league && S.league.from === 'studio' ? S.league.name : '';
    a.href = 'jed.html' + (id ? '#league=' + encodeURIComponent(id) : '');
  }
  function backToLeague(e) {
    try {
      const o = window.opener;
      if (o && !o.closed && /\/jed\.html$/.test(o.location.pathname)) { e.preventDefault(); o.focus(); window.close(); }
    } catch (err) { /* (another site's window: follow the link) */ }
  }
  window.ModsPage = { state: S, showHover, LOOKS, openLeague, useRom, picture, configText, scoreBox, applyPreset, setIni };
  start().catch((e) => status(e.message));
}());
