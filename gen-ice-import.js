/* Genesis centre-ice importer (League editor, Centre ice tab). lib/genesis-centre-ice.js */
(function () {
  'use strict';
  const G = window.NhlGenesisCentreIce;
  const A = window.NhlGenesisCentreIceAuto;
  const NL = window.NhlLeague;
  const LA = window.NhlLeagueArt;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const DEF = {
    enabled: true,
    layout: 'shrink',
    line: 'a1',
    dot: true,
    logoPalette: 'team',
    textPalette: 'rink',
    circleColor: 'blue',
    circleThick: 'stock',
    circleSlot: 5,
    textSymmetric: true,
    useDefaults: true,
    sourceRotate: 'auto'
  };

  const S = {
    logo: null,
    hollowInfo: null,
    sourceRotate: 'auto',
    arenaText: '',
    zoom: 3,
    openAdv: false,
    openLeague: false,
    defaults: Object.assign({}, DEF),
    team: Object.assign({}, DEF),
    // automatic converter (lib/genesis-centre-ice-auto.js): on by default when a logo is loaded
    auto: true,
    autoIce: 'cyan',
    autoStyle: 'recommended',
    textLayer: null,
    autoBuilds: null,
    autoPick: 0,
    autoKey: ''
  };

  function league() { return window.JedLeague && JedLeague.state && JedLeague.state.L; }
  function team() { return window.JedLeague && JedLeague.state && JedLeague.state.team; }

  function iniGet(L, key) { return NL.getIni(L, key); }

  function loadField(L, abbr, field, fallback) {
    const dk = 'centre_ice_default_' + field;
    const tk = abbr ? 'centre_ice_' + abbr + '_' + field : '';
    const override = abbr && iniGet(L, 'centre_ice_' + abbr + '_override') === '1';
    if (abbr && override && tk && iniGet(L, tk) !== '') return iniGet(L, tk);
    const g = iniGet(L, dk);
    if (g !== '') return g;
    if (abbr && tk && iniGet(L, tk) !== '') return iniGet(L, tk);
    return fallback;
  }

  function loadBool(L, abbr, field, fallback) {
    const v = loadField(L, abbr, field, fallback ? '1' : '0');
    return v === '1' || v === 'true' || v === 'yes';
  }

  function loadStateFromLeague() {
    const L = league(); const abbr = team();
    if (!L) return;
    S.defaults = {
      enabled: loadBool(L, null, 'enabled', DEF.enabled),
      layout: loadField(L, null, 'layout', DEF.layout),
      line: loadField(L, null, 'line', DEF.line),
      dot: loadBool(L, null, 'dot', DEF.dot),
      logoPalette: loadField(L, null, 'logo_palette', loadField(L, null, 'palette', DEF.logoPalette)),
      textPalette: loadField(L, null, 'text_palette', DEF.textPalette),
      circleColor: loadField(L, null, 'circle_color', DEF.circleColor),
      circleThick: loadField(L, null, 'circle_thick', DEF.circleThick),
      circleSlot: Number(loadField(L, null, 'circle_slot', String(DEF.circleSlot))),
      textSymmetric: loadBool(L, null, 'text_symmetric', DEF.textSymmetric)
    };
    S.team = {
      useDefaults: !loadBool(L, abbr, 'override', false),
      enabled: loadBool(L, abbr, 'enabled', S.defaults.enabled),
      layout: loadField(L, abbr, 'layout', S.defaults.layout),
      line: loadField(L, abbr, 'line', S.defaults.line),
      dot: loadBool(L, abbr, 'dot', S.defaults.dot),
      logoPalette: loadField(L, abbr, 'logo_palette', loadField(L, abbr, 'palette', S.defaults.logoPalette)),
      textPalette: loadField(L, abbr, 'text_palette', S.defaults.textPalette),
      circleColor: loadField(L, abbr, 'circle_color', S.defaults.circleColor),
      circleThick: loadField(L, abbr, 'circle_thick', S.defaults.circleThick),
      circleSlot: Number(loadField(L, abbr, 'circle_slot', String(S.defaults.circleSlot))),
      textSymmetric: loadBool(L, abbr, 'text_symmetric', S.defaults.textSymmetric)
    };
    if (S.team.useDefaults) Object.assign(S.team, S.defaults, { useDefaults: true });
    S.arenaText = loadField(L, abbr, 'arena_text', '');
    S.enabled = S.team.enabled;
    S.layout = S.team.layout;
    S.line = S.team.line;
    S.dot = S.team.dot;
    S.logoPalette = S.team.logoPalette;
    S.textPalette = S.team.textPalette;
    S.circleColor = S.team.circleColor;
    S.circleThick = S.team.circleThick;
    S.circleSlot = S.team.circleSlot;
    S.textSymmetric = S.team.textSymmetric;
  }

  function effective() {
    return S.team.useDefaults ? Object.assign({}, S.defaults, { useDefaults: true }) : Object.assign({}, S.team, { useDefaults: false });
  }

  function homeWords(abbr, Lg) {
    const L = Lg || league(); if (!L) return G.DATA.torHomeWords;
    const row = NL.palettes(L, abbr).find((p) => p.palette === 'home');
    if (!row || !row.words) return G.DATA.torHomeWords;
    return row.words.slice(0, 16);
  }

  function rinkWords() { return G.DATA.rinkWords; }

  function wordsFor(src, abbr) {
    return src === 'rink' ? rinkWords() : homeWords(abbr);
  }

  function paletteMode(e) {
    return G.paletteSourcesMatch(e.logoPalette, e.textPalette) ? 'same' : 'mixed';
  }

  function buildOpts() {
    const abbr = team() || 'TOR';
    const e = effective();
    const logoWords = wordsFor(e.logoPalette, abbr);
    const textWords = wordsFor(e.textPalette, abbr);
    const mixed = paletteMode(e) === 'mixed';
    const useTor = abbr === 'TOR' && S.logo == null && !S.arenaText && mixed;
    return {
      team: abbr,
      line: e.line,
      dot: e.dot,
      logoPaletteSrc: e.logoPalette,
      textPaletteSrc: e.textPalette,
      logoWords,
      textWords,
      palette: logoWords,
      useTorRef: useTor,
      torRef: useTor,
      leaf: S.logo,
      layout: e.layout,
      circleColor: e.circleColor,
      circleThick: e.circleThick,
      circleSlot: e.circleSlot,
      textSymmetric: e.textSymmetric,
      arenaText: S.arenaText,
      sourceRotate: S.sourceRotate || 'auto',
      hollowReport: null
    };
  }

  function autoOn() { return !!(A && S.auto && (S.logo || S.leagueArt)); }

  // the team's own full-colour centre ice (art/ice/big + big/text 164 x 130, else art/ice/rgba + art/ice/text 116 x 94) from the league, decoded once a team
  function pngRgba(bytes) {
    return createImageBitmap(new Blob([bytes], { type: 'image/png' })).then((bm) => {
      const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height;
      const g = c.getContext('2d'); g.drawImage(bm, 0, 0);
      return { w: bm.width, h: bm.height, rgba: g.getImageData(0, 0, bm.width, bm.height).data };
    });
  }
  async function loadLeagueArt() {
    const L = league(), abbr = team();
    S.leagueArt = null;
    if (!L || !abbr || !L.raw) return;
    // (the big pictures (164 x 130) when the league has them: more detail to supersample from, as the handoff's builds did)
    // (big/filled: the big logo with the red line's gap rebuilt from the thefaceoff photo, the handoff's shared/rec.py)
    const big = L.raw.has('art/ice/big/' + abbr + '.png'), filled = big && L.raw.has('art/ice/big/filled/' + abbr + '.png');
    const lp = 'art/ice/' + (filled ? 'big/filled/' : big ? 'big/' : 'rgba/') + abbr + '.png', tp = 'art/ice/' + (big ? 'big/text/' : 'text/') + abbr + '.png';
    if (!L.raw.has(lp)) return;
    try {
      const logo = await pngRgba(L.raw.get(lp)), text = L.raw.has(tp) ? await pngRgba(L.raw.get(tp)) : null;
      if (team() === abbr) { S.leagueArt = { abbr, logo, text }; S.logoSeq = (S.logoSeq || 0) + 1; renderPreview(); }
    } catch (err) { console.error(err); }
  }
  function autoLogo() { return S.logo || (S.leagueArt && S.leagueArt.logo); }
  function autoText() { return S.logo ? S.textLayer : (S.textLayer || (S.leagueArt && S.leagueArt.text)); }

  // ranked builds for the loaded logo (+ text layer), re-run only when the inputs change
  function autoBuilds() {
    const abbr = team() || 'TOR';
    const lg = autoLogo(), tx = autoText();
    const key = [abbr, S.autoIce, S.autoStyle, lg.w, lg.h, tx ? tx.w : 0, S.logoSeq || 0].join('|');
    if (S.autoKey !== key) {
      const empty = { w: lg.w, h: lg.h, rgba: new Uint8ClampedArray(lg.w * lg.h * 4) };
      S.autoBuilds = A.auto(Object.assign({ team: abbr, logo: lg, text: tx || empty, words: homeWords(abbr), ice: S.autoIce, line: A.lineType(abbr) }, A.styleOpts(S.autoStyle)));
      S.autoKey = key; S.autoPick = 0;
    }
    return S.autoBuilds;
  }

  function autoLabel(b, i) {
    const pn = (l) => (l === 'rink' ? 'rink palette' : l === 'team+line' ? 'team palette + rink line tiles' : 'team palette');
    return (i === 0 ? 'Automatic pick: ' : (i + 1) + '. ') + (b.textLock && b.textLock !== (b.lock === 'team+line' ? 'team' : b.lock) ? 'logo ' + pn(b.lock) + ', text ' + pn(b.textLock) : pn(b.lock)) +
      (b.lock === 'rink' ? ' (preview: the cartridge build packs team-palette logos only, for now)' : '') +
      (b.iceFallback ? ' + ice fallback' : '') + (b.scale && b.scale !== 1 ? ' · ' + Math.round(b.scale * 100) + '% size' : '') +
      ' · dE ' + b.dE.toFixed(1) + ' · ' + b.tiles + ' tiles' + (b.fits ? '' : ' (over budget)');
  }

  function renderAutoList() {
    const box = $('genice-auto-list'); if (!box) return;
    if (!autoOn()) { box.innerHTML = '<p class="muted">' + (autoLogo() ? 'Automatic converter off.' : 'This team has no art/ice/rgba picture: drop a logo to see the automatic picks.') + '</p>'; return; }
    const bs = autoBuilds();
    box.innerHTML = '<p class="muted">' + (S.logo ? 'From the dropped logo.' : 'From the team\'s full-colour centre ice (art/ice/big + big/text, else art/ice/rgba + text).') +
      ' Apply saves art/ice/full (the ROM\'s Realistic + text, LEAGUE_CREST=full) and art/ice/realistic (Realistic, the logo alone in the game\'s circle) from this build, or from the best team palette build when this one is the rink palette (the ROM draws the crest in the home jersey\'s colours, the red line in the rink\'s).</p>' + bs.slice(0, 8).map((b, i) => '<label class="check"><input type="radio" name="genice-auto-pick" value="' + i + '"' + (i === S.autoPick ? ' checked' : '') + '> ' + esc(autoLabel(b, i)) + '</label>').join('');
    box.querySelectorAll('input').forEach((el) => el.addEventListener('change', () => { S.autoPick = Number(el.value); renderPreview(); }));
  }

  function currentRgb(opts) {
    if (autoOn()) { const b = autoBuilds()[S.autoPick] || autoBuilds()[0]; return b.rgb; }
    return G.composeRgb(opts);
  }

  // ---- jersey fallbacks (Abdul 2026-12-11 spec 4): the crest is rendered ONCE, for the home jersey; every other jersey of the
  // team gets a palette mapping (A.jerseyMap: each colour the crest uses -> that jersey's nearest), no re-render.
  // Shown for both cartridge looks: Realistic + text (the picked build) and Realistic (A.realistic).
  function realisticBuild() {
    const abbr = team() || 'TOR', lg = autoLogo(), tx = autoText();
    if (!A || !A.realistic || !lg || lg.w !== 164 || !tx) return null;
    const key = [abbr, S.autoIce, lg.w, tx.w, S.logoSeq || 0].join('|');
    if (S.realKey !== key) {
      try { S.realB = A.realistic({ team: abbr, logo: lg, text: tx, words: homeWords(abbr), ice: S.autoIce }); } catch (err) { S.realB = null; }
      S.realKey = key;
    }
    return S.realB;
  }
  function fallbackRgb(b, r, fromWords, toWords, map) {
    const to = G.wordsToRgb(toWords), out = Uint8Array.from(b.rgb);
    for (let i = 0; i < r.indices.length; i++) { const v = r.indices[i]; if (v && v < 16) out.set(to[map[v]], i * 3); }
    void fromWords; return out;
  }
  function rgbCanvas(rgb, z) {
    const c = document.createElement('canvas'); c.width = G.W * z; c.height = G.H * z;
    const t = document.createElement('canvas'); t.width = G.W; t.height = G.H;
    const tc = t.getContext('2d'), img = tc.createImageData(G.W, G.H);
    for (let i = 0; i < G.W * G.H; i++) img.data.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 255], i * 4);
    tc.putImageData(img, 0, 0);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, c.width, c.height);
    return c;
  }
  function renderFallbacks() {
    const box = $('genice-fallbacks'); if (!box) return;
    const L = league(), abbr = team();
    if (!A || !A.jerseyMap || !L || !abbr || !autoOn()) { box.innerHTML = ''; return; }
    const home = homeWords(abbr), rows = NL.palettes(L, abbr).filter((p) => p.words && p.words.length >= 16 && !/^matchup/.test(p.palette));
    const bs = autoBuilds(), picked = bs[S.autoPick] || bs[0];
    const full = picked && (picked.lock !== 'rink' ? picked : bs.find((x) => x.lock !== 'rink' && x.fits));
    const looks = [['Realistic + text', full], ['Realistic', realisticBuild()]].filter((x) => x[1]);
    if (!looks.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<h4>Jersey fallbacks (cartridge)</h4><p class="muted">The crest is drawn once, in the home jersey\'s colours. ' +
      'For every other jersey the game swaps each colour for that jersey\'s nearest one (no redraw). dE = how far the swapped colours are from the drawn ones (under 6 is hard to see).</p>';
    for (const [title, b] of looks) {
      const r = A.toRom(b, home); if (!r) continue;
      const row = document.createElement('div'); row.className = 'genice-fb-row';
      row.innerHTML = '<div class="muted">' + esc(title) + '</div>';
      for (const p of rows) {
        const words = p.words.slice(0, 16), m = p.palette === 'home' ? { map: Array.from({ length: 16 }, (_, k) => k), dE: 0 } : A.jerseyMap(r, home, words);
        const fig = document.createElement('figure'); fig.className = 'genice-fb';
        fig.appendChild(rgbCanvas(fallbackRgb(b, r, home, words, m.map), 1));
        const cap = document.createElement('figcaption');
        cap.textContent = (p.name || p.palette) + (p.palette === 'home' ? ' (drawn)' : ' · dE ' + m.dE.toFixed(1));
        if (m.dE > 6) cap.className = 'warn';
        fig.appendChild(cap); row.appendChild(fig);
      }
      box.appendChild(row);
    }
  }

  function renderPreview() {
    const c = $('genice-canvas'); if (!c || !G) return;
    const ctx = c.getContext('2d');
    const z = S.zoom;
    c.width = G.W * z; c.height = G.H * z;
    ctx.imageSmoothingEnabled = false;
    let rgb;
    let opts;
    try {
      opts = buildOpts();
      rgb = currentRgb(opts);
    } catch (err) {
      ctx.fillStyle = '#334'; ctx.fillRect(0, 0, c.width, c.height);
      return;
    }
    const tmp = document.createElement('canvas'); tmp.width = G.W; tmp.height = G.H;
    const tctx = tmp.getContext('2d');
    const img = tctx.createImageData(G.W, G.H);
    for (let i = 0; i < G.W * G.H; i++) img.data.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 255], i * 4);
    tctx.putImageData(img, 0, 0);
    ctx.drawImage(tmp, 0, 0, c.width, c.height);
    const a = G.analyze(rgb);
    let info = (autoOn() ? 'Automatic converter · ' : '') + a.unique + ' unique tiles · ' + a.positions + ' positions' +
      (a.overBudget ? ' · over ' + a.budget.total + ' tile budget' : ' · within ' + a.budget.total + ' budget');
    if (opts.hollowReport && opts.hollowReport.detected) {
      info += ' · Embedded hollow line (auto-oriented ×' + opts.hollowReport.quarter + ') · X residual ' +
        opts.hollowReport.xResidual.toFixed(2) + ' px';
    } else if (S.hollowInfo && S.hollowInfo.detected) {
      info += ' · Hollow line detected in source (' + S.hollowInfo.orientation + ')';
    }
    $('genice-tiles').textContent = info;
    renderAutoList();
    renderFallbacks();
    if (window.JedLeague && JedLeague.pushUsage) JedLeague.pushUsage();
  }

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth; const h = img.naturalHeight;
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve({ w, h, rgba: d.data });
      };
      img.onerror = reject;
      img.src = url;
    });
  }

  function exportPath(kind) {
    const abbr = team() || 'TOR';
    if (kind === 'ownFull') return 'art/ice/own/full/' + abbr + '.png';
    if (kind === 'rgba') return 'art/ice/rgba/' + abbr + '.png';
    return 'art/ice/own/upright/' + abbr + '.png';
  }

  function writeIni(L, abbr, scope, field, value) {
    const prefix = scope === 'default' ? 'centre_ice_default_' : 'centre_ice_' + abbr + '_';
  const keyMap = { enabled: 'enabled', layout: 'layout', line: 'line', dot: 'dot',
      logoPalette: 'logo_palette', textPalette: 'text_palette', palette: 'palette',
      circleColor: 'circle_color', circleThick: 'circle_thick', circleSlot: 'circle_slot', textSymmetric: 'text_symmetric' };
    const key = prefix + (keyMap[field] || field);
    NL.setIni(L, key, value == null ? '' : String(value));
  }

  async function applyToLeague() {
    const L = league(); const abbr = team(); if (!L || !abbr) return;
    const e = effective();
    const b = autoOn() ? (autoBuilds()[S.autoPick] || autoBuilds()[0]) : null;
    const rgb = b ? b.rgb : G.composeRgb(buildOpts());
    const rgba = G.rgbaFromRgb(rgb);
    const png = LA.encodePngRgba(G.W, G.H, rgba);
    if (e.enabled) {
      NL.setArt(L, exportPath('ownFull'), png);
      // (art/ice/rgba is the team's full-colour picture, 116 x 94, that the native port and the converter read: never overwritten)
      // (the ROM's picture from this build, or from the best team palette build when this one is the rink's)
      const romB = b && (b.lock !== 'rink' ? b : autoBuilds().find((x) => x.lock !== 'rink' && x.fits));
      const rom = romB && A.toRom(romB, homeWords(abbr));
      if (rom) NL.setArt(L, 'art/ice/full/' + abbr + '.png', LA.encodePng8({ width: rom.w, height: rom.h, indices: rom.indices, palette: rom.palette }));
      // (the cartridge's Realistic look, LEAGUE_CREST=realistic: the logo alone in the game's circle)
      const rb = b && realisticBuild(), rr = rb && rb.fits && A.toRom(rb, homeWords(abbr));
      if (rr) NL.setArt(L, 'art/ice/realistic/' + abbr + '.png', LA.encodePng8({ width: rr.w, height: rr.h, indices: rr.indices, palette: rr.palette }));
    }
    writeIni(L, abbr, 'team', 'override', S.team.useDefaults ? '0' : '1');
    if (!S.team.useDefaults) {
      writeIni(L, abbr, 'team', 'enabled', e.enabled ? '1' : '0');
      writeIni(L, abbr, 'team', 'layout', e.layout);
      writeIni(L, abbr, 'team', 'line', e.line);
      writeIni(L, abbr, 'team', 'dot', e.dot ? '1' : '0');
      writeIni(L, abbr, 'team', 'logoPalette', e.logoPalette);
      writeIni(L, abbr, 'team', 'textPalette', e.textPalette);
      writeIni(L, abbr, 'team', 'circleColor', e.circleColor);
      writeIni(L, abbr, 'team', 'circleThick', e.circleThick);
      writeIni(L, abbr, 'team', 'circleSlot', e.circleSlot);
      writeIni(L, abbr, 'team', 'textSymmetric', e.textSymmetric ? '1' : '0');
    }
    NL.setIni(L, 'centre_ice_' + abbr + '_arena_text', S.arenaText);
    // the automatic build's palette line and ice (the ROM build reads these with the picture)
    NL.setIni(L, 'centre_ice_' + abbr + '_auto', b ? b.lock + (b.iceFallback ? '+ice' : '') : '');
    if (b) NL.setIni(L, 'centre_ice_' + abbr + '_ice', S.autoIce);
    if (b) NL.setIni(L, 'centre_ice_' + abbr + '_style', S.autoStyle);
    // (Generated art's records: Auto when this is the automatic pick in the recommended style from the league's own pictures)
    if (window.JedGenRerun) {
      const own = b && !S.logo && S.autoPick === 0 && S.autoStyle === 'recommended';   // (the ice colour is the rink's, kept for re-runs)
      window.JedGenRerun.note('icepic', abbr, !own ? 'edit' : b.lock === 'rink' || !L.raw.has('art/ice/big/' + abbr + '.png') ? 'fb' : 'auto');
    }
    if (window.JedShared) JedShared.status(abbr + ': Genesis centre ice saved (' + exportPath('ownFull') + ')');
    if (window.JedLeague && JedLeague.changed) JedLeague.changed(false);
    renderPaneHook();
  }

  function saveLeagueDefaults() {
    const L = league(); if (!L) return;
    const d = S.defaults;
    writeIni(L, null, 'default', 'enabled', d.enabled ? '1' : '0');
    writeIni(L, null, 'default', 'layout', d.layout);
    writeIni(L, null, 'default', 'line', d.line);
    writeIni(L, null, 'default', 'dot', d.dot ? '1' : '0');
    writeIni(L, null, 'default', 'logoPalette', d.logoPalette);
    writeIni(L, null, 'default', 'textPalette', d.textPalette);
    writeIni(L, null, 'default', 'circleColor', d.circleColor);
    writeIni(L, null, 'default', 'circleThick', d.circleThick);
    writeIni(L, null, 'default', 'circleSlot', d.circleSlot);
    writeIni(L, null, 'default', 'textSymmetric', d.textSymmetric ? '1' : '0');
    if (window.JedLeague && JedLeague.changed) JedLeague.changed(false);
    if (S.team.useDefaults) loadStateFromLeague();
    renderPreview();
  }

  function renderPaneHook() {
    if (window.JedLeague && typeof JedLeague.renderPane === 'function') JedLeague.renderPane();
  }

  function circleColorOptions(sel) {
    return Object.keys(G.CIRCLE_LABELS).map((k) =>
      '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' + esc(G.CIRCLE_LABELS[k]) + '</option>').join('');
  }

  function thickOptions(sel) {
    const labels = { stock: 'Stock', thin: 'Thin', thick: 'Thick', xthick: 'Extra thick' };
    return Object.keys(G.CIRCLE_THICKNESS).map((k) =>
      '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' + esc(labels[k] || k) + '</option>').join('');
  }

  function palSourceOptions(sel) {
    return '<option value="team"' + (sel === 'team' ? ' selected' : '') + '>Team jersey (home)</option>' +
      '<option value="rink"' + (sel === 'rink' ? ' selected' : '') + '>Rink palette</option>';
  }

  function layoutOptions(e, mixed) {
    const lay = mixed ? 'shrink' : e.layout;
    const dis = mixed ? ' disabled' : '';
    return '<option value="shrink"' + (lay === 'shrink' ? ' selected' : '') + '>Shrink-to-fit (mixed palettes)</option>' +
      '<option value="team"' + (lay === 'team' ? ' selected' : '') + dis + '>Free layout · full circle</option>' +
      '<option value="circle"' + (lay === 'circle' ? ' selected' : '') + dis + '>Free layout · replace blue circle</option>';
  }

  function modeBannerHtml(e) {
    const mixed = paletteMode(e) === 'mixed';
    if (mixed) {
      return '<p class="genice-mode mixed"><b>Mixed palettes</b> (logo: ' + esc(e.logoPalette) + ', text: ' + esc(e.textPalette) + '). ' +
        'Each 8×8 tile uses one palette line — logo and text stay on their own tiles. Shrink-to-fit only; full-circle layout is locked.</p>';
    }
    return '<p class="genice-mode same"><b>Matching palettes</b> (both ' + esc(e.logoPalette) + '). ' +
      'No tile-divide rule: pick a free layout, replace the circle, and logo and text may use any centre-ice tile.</p>';
  }

  function panelHtml() {
    const abbr = team() || '—';
    const e = effective();
    const mixed = paletteMode(e) === 'mixed';
    const lines = Object.entries(G.LINE_LABELS).map(([k, t]) => '<option value="' + k + '"' + (e.line === k ? ' selected' : '') + '>' + esc(t) + '</option>').join('');
    const slotOpts = Array.from({ length: 16 }, (_, i) => '<option value="' + i + '"' + (Number(e.circleSlot) === i ? ' selected' : '') + '>' + i + '</option>').join('');
    const circleFields = '<label>Circle colour <select id="genice-circle">' + circleColorOptions(e.circleColor) + '</select></label>' +
      '<label id="genice-slot-wrap">Custom slot <select id="genice-slot">' + slotOpts + '</select></label>' +
      '<label>Circle thickness <select id="genice-thick">' + thickOptions(e.circleThick) + '</select></label>' +
      '<p class="muted">' + (mixed ? 'Circle options apply only when logo and text share one palette.' : 'Circle colour and thickness apply to the free layout.') + '</p>';
    const palRow = '<div class="genice-pals"><label>Logo palette <select id="genice-logo-pal">' + palSourceOptions(e.logoPalette) + '</select></label>' +
      '<label>Text palette <select id="genice-text-pal">' + palSourceOptions(e.textPalette) + '</select></label></div>';
    return '<div class="genice">' +
      '<details class="genice-league" id="genice-league" ' + (S.openLeague ? 'open' : '') + '><summary>League defaults (all teams)</summary><div class="genice-advbody">' +
      '<label class="check"><input type="checkbox" id="genice-def-on" ' + (S.defaults.enabled ? 'checked' : '') + '> Centre ice on by default</label>' +
      '<div class="genice-pals"><label>Logo palette <select id="genice-def-logo-pal">' + palSourceOptions(S.defaults.logoPalette) + '</select></label>' +
      '<label>Text palette <select id="genice-def-text-pal">' + palSourceOptions(S.defaults.textPalette) + '</select></label></div>' +
      '<label>Default layout <select id="genice-def-layout">' + layoutOptions(S.defaults, paletteMode(S.defaults) === 'mixed') + '</select></label>' +
      circleFields.replace(/id="genice-/g, 'id="genice-def-').replace(/genice-slot-wrap/g, 'genice-def-slot-wrap') +
      '<label class="check"><input type="checkbox" id="genice-def-sym" ' + (S.defaults.textSymmetric ? 'checked' : '') + '> Mirror symmetric text and circle</label>' +
      '<button type="button" class="ghost-btn" id="genice-save-def">Save league defaults</button></div></details>' +
      '<h3>Genesis centre ice</h3>' +
      modeBannerHtml(e) + palRow +
      '<div class="genice-main">' +
      '<label class="check"><input type="checkbox" id="genice-override" ' + (!S.team.useDefaults ? 'checked' : '') + '> Override league defaults for <b>' + esc(abbr) + '</b></label>' +
      '<div id="genice-team-opts" ' + (S.team.useDefaults ? 'hidden' : '') + '>' +
      '<label class="check"><input type="checkbox" id="genice-on" ' + (e.enabled ? 'checked' : '') + '> Centre ice on for this team</label>' +
      '<label>Layout <select id="genice-layout">' + layoutOptions(e, mixed) + '</select></label>' +
      '<div id="genice-circle-opts"' + (mixed ? ' hidden' : '') + '>' + circleFields + '</div>' +
      '</div>' +
      '<div class="genice-drop" id="genice-drop" tabindex="0">Drop logo PNG/SVG here or <button type="button" class="ghost-btn" id="genice-pick">Choose file…</button><input type="file" id="genice-file" hidden accept="image/png,image/svg+xml,image/jpeg,image/webp"></div>' +
      '<div class="genice-auto"><label class="check"><input type="checkbox" id="genice-auto" ' + (S.auto ? 'checked' : '') + '> Automatic converter (picks the palette, anti-aliased text, clean circle, red line on top)</label>' +
      (A ? '<label>Style <select id="genice-auto-style">' + A.STYLES.map((st) => '<option value="' + st.id + '"' + (S.autoStyle === st.id ? ' selected' : '') + '>' + st.title + '</option>').join('') + '</select></label> ' : '') +
      '<label>Ice <select id="genice-auto-ice"><option value="cyan"' + (S.autoIce === 'cyan' ? ' selected' : '') + '>Blue ice (stock)</option><option value="white"' + (S.autoIce === 'white' ? ' selected' : '') + '>White ice mod</option></select></label>' +
      '<div class="genice-drop" id="genice-text-drop" tabindex="0">Arena text layer PNG (optional, same frame as the logo): <button type="button" class="ghost-btn" id="genice-text-pick">Choose file…</button><input type="file" id="genice-text-file" hidden accept="image/png,image/webp"></div>' +
      '<div id="genice-auto-list"></div></div>' +
      '<label>Arena text (optional) <input type="text" id="genice-arena" placeholder="Scotiabank Arena" value="' + esc(S.arenaText) + '"></label>' +
      '<div class="genice-preview"><canvas id="genice-canvas" aria-label="Centre ice preview"></canvas><p class="muted mono" id="genice-tiles"></p></div>' +
      '<div id="genice-fallbacks" class="genice-fallbacks"></div>' +
      '<div class="lg-btns"><button type="button" class="ghost-btn" id="genice-apply">Apply to league</button></div>' +
      '</div></div>' +
      '<details class="genice-adv" ' + (S.openAdv ? 'open' : '') + '><summary>Advanced options</summary>' +
      '<div class="genice-advbody">' +
      '<label>Red line <select id="genice-line">' + lines + '</select></label>' +
      '<label class="check"><input type="checkbox" id="genice-dot" ' + (e.dot ? 'checked' : '') + '> Centre dot</label>' +
      '<label class="check"><input type="checkbox" id="genice-sym" ' + (e.textSymmetric ? 'checked' : '') + '> Mirror symmetric text (asymmetric arenas: off)</label>' +
      '<label>Source orientation <select id="genice-rotate">' +
      '<option value="auto"' + (S.sourceRotate === 'auto' ? ' selected' : '') + '>Auto (detect hollow line)</option>' +
      '<option value="0"' + (S.sourceRotate === '0' ? ' selected' : '') + '>As uploaded</option>' +
      '<option value="90ccw"' + (S.sourceRotate === '90ccw' ? ' selected' : '') + '>90° CCW</option>' +
      '<option value="90cw"' + (S.sourceRotate === '90cw' ? ' selected' : '') + '>90° CW</option>' +
      '<option value="180"' + (S.sourceRotate === '180' ? ' selected' : '') + '>180°</option></select></label>' +
      '<p class="muted" id="genice-hollow-note"' + (S.hollowInfo && S.hollowInfo.detected ? '' : ' hidden') + '>' +
      (S.hollowInfo && S.hollowInfo.detected ? 'Embedded hollow red line in source — logo halves and gap sliver map into rows 45–50; our A1 outer rows stay stock.' : '') + '</p>' +
      '<label>Preview zoom <input type="range" id="genice-zoom" min="2" max="8" value="' + S.zoom + '"></label>' +
      '<p class="muted">TOR with no custom logo uses approved v5 reference art. Custom logos use quantize; v15 text arcs are still refining.</p>' +
      '</div></details>';
  }

  function toggleSlotWrap(root, selectId, wrapId) {
    const sel = root.querySelector(selectId); const wrap = root.querySelector(wrapId);
    if (!sel || !wrap) return;
    const show = sel.value === 'custom';
    wrap.hidden = !show;
  }

  function syncPaletteFromUi(root) {
    const logoEl = root.querySelector('#genice-logo-pal');
    const textEl = root.querySelector('#genice-text-pal');
    if (logoEl) {
      S.logoPalette = logoEl.value;
      if (S.team.useDefaults) S.defaults.logoPalette = logoEl.value;
      else S.team.logoPalette = logoEl.value;
    }
    if (textEl) {
      S.textPalette = textEl.value;
      if (S.team.useDefaults) S.defaults.textPalette = textEl.value;
      else S.team.textPalette = textEl.value;
    }
    const e = effective();
    if (paletteMode(e) === 'mixed') {
      S.layout = S.team.layout = 'shrink';
      const lay = root.querySelector('#genice-layout');
      if (lay) lay.value = 'shrink';
    }
    const banner = root.querySelector('.genice-mode');
    if (banner) banner.outerHTML = modeBannerHtml(e);
    const circleWrap = root.querySelector('#genice-circle-opts');
    if (circleWrap) circleWrap.hidden = paletteMode(e) === 'mixed';
    const mixed = paletteMode(e) === 'mixed';
    const laySel = root.querySelector('#genice-layout');
    if (laySel) {
      laySel.querySelectorAll('option[value="team"],option[value="circle"]').forEach((o) => { o.disabled = mixed; });
      if (mixed) laySel.value = 'shrink';
    }
  }

  function syncTeamFromUi(root) {
    if (S.team.useDefaults) return;
    S.team.enabled = root.querySelector('#genice-on').checked;
    const lay = root.querySelector('#genice-layout');
    S.team.layout = lay && !lay.options[lay.selectedIndex].disabled ? lay.value : 'shrink';
    S.team.circleColor = root.querySelector('#genice-circle').value;
    S.team.circleThick = root.querySelector('#genice-thick').value;
    S.team.circleSlot = Number(root.querySelector('#genice-slot').value);
    S.enabled = S.team.enabled;
    S.layout = S.team.layout;
    S.circleColor = S.team.circleColor;
    S.circleThick = S.team.circleThick;
    S.circleSlot = S.team.circleSlot;
  }

  async function onLogoLoaded(file) {
    S.logo = await readFile(file);
    S.logoSeq = (S.logoSeq || 0) + 1;
    S.hollowInfo = G.analyzeHollow ? G.analyzeHollow(S.logo, S.sourceRotate) : null;
    renderPreview();
    const note = document.getElementById('genice-hollow-note');
    if (note) {
      note.hidden = !(S.hollowInfo && S.hollowInfo.detected);
      if (!note.hidden) note.textContent = 'Embedded hollow red line in source — halves and gap sliver; X residual shown after preview.';
    }
  }

  function bind(root) {
    if (!root) return;
    loadStateFromLeague();
    const drop = root.querySelector('#genice-drop');
    const pick = root.querySelector('#genice-pick');
    const file = root.querySelector('#genice-file');
    pick.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files && file.files[0]; if (!f) return;
      await onLogoLoaded(f);
    });
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('on'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('on'));
    drop.addEventListener('drop', async (e) => {
      e.preventDefault(); drop.classList.remove('on');
      const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
      await onLogoLoaded(f);
    });
    const tfile = root.querySelector('#genice-text-file');
    root.querySelector('#genice-text-pick').addEventListener('click', () => tfile.click());
    tfile.addEventListener('change', async () => { const f = tfile.files && tfile.files[0]; if (!f) return; S.textLayer = await readFile(f); S.logoSeq = (S.logoSeq || 0) + 1; renderPreview(); });
    root.querySelector('#genice-auto').addEventListener('change', (e) => { S.auto = e.target.checked; renderPreview(); });
    root.querySelector('#genice-auto-ice').addEventListener('change', (e) => { S.autoIce = e.target.value; renderPreview(); });
    const stSel = root.querySelector('#genice-auto-style'); if (stSel) stSel.addEventListener('change', (e) => { S.autoStyle = e.target.value; renderPreview(); });
    root.querySelector('#genice-arena').addEventListener('input', (e) => { S.arenaText = e.target.value; renderPreview(); });
    root.querySelector('#genice-override').addEventListener('change', (e) => {
      S.team.useDefaults = !e.target.checked;
      root.querySelector('#genice-team-opts').hidden = S.team.useDefaults;
      if (S.team.useDefaults) Object.assign(S.team, S.defaults, { useDefaults: true });
      renderPreview();
    });
    ['#genice-logo-pal', '#genice-text-pal'].forEach((sel) => {
      const el = root.querySelector(sel); if (!el) return;
      el.addEventListener('change', () => { syncPaletteFromUi(root); renderPreview(); });
    });
    const teamOpts = ['#genice-on', '#genice-layout', '#genice-circle', '#genice-thick', '#genice-slot', '#genice-line', '#genice-dot', '#genice-sym'];
    teamOpts.forEach((sel) => {
      const el = root.querySelector(sel); if (!el) return;
      el.addEventListener('change', () => { syncTeamFromUi(root); renderPreview(); });
      if (sel === '#genice-line' || sel === '#genice-dot' || sel === '#genice-sym') {
        el.addEventListener('input', () => {
          if (sel === '#genice-line') S.team.line = S.line = el.value;
          if (sel === '#genice-dot') S.team.dot = S.dot = el.checked;
          if (sel === '#genice-sym') S.team.textSymmetric = S.textSymmetric = el.checked;
          renderPreview();
        });
      }
    });
    root.querySelector('#genice-circle').addEventListener('change', () => toggleSlotWrap(root, '#genice-circle', '#genice-slot-wrap'));
    const rot = root.querySelector('#genice-rotate');
    if (rot) rot.addEventListener('change', () => {
      S.sourceRotate = rot.value;
      if (S.logo && G.analyzeHollow) S.hollowInfo = G.analyzeHollow(S.logo, S.sourceRotate);
      renderPreview();
    });
    root.querySelector('#genice-zoom').addEventListener('input', (e) => { S.zoom = Number(e.target.value); renderPreview(); });
    root.querySelector('#genice-apply').addEventListener('click', () => applyToLeague().catch((err) => console.error(err)));
    root.querySelector('.genice-adv').addEventListener('toggle', (e) => { S.openAdv = e.target.open; });
    root.querySelector('#genice-league').addEventListener('toggle', (e) => { S.openLeague = e.target.open; });

    const def = (id, field, bool) => {
      const el = root.querySelector(id); if (!el) return;
      el.addEventListener('change', () => {
        if (bool) S.defaults[field] = el.checked;
        else S.defaults[field] = el.value;
        if (field === 'circleColor') toggleSlotWrap(root, '#genice-def-circle', '#genice-def-slot-wrap');
      });
    };
    def('#genice-def-on', 'enabled', true);
    def('#genice-def-logo-pal', 'logoPalette', false);
    def('#genice-def-text-pal', 'textPalette', false);
    def('#genice-def-layout', 'layout', false);
    def('#genice-def-circle', 'circleColor', false);
    def('#genice-def-thick', 'circleThick', false);
    def('#genice-def-slot', 'circleSlot', false);
    def('#genice-def-sym', 'textSymmetric', true);
    root.querySelector('#genice-save-def').addEventListener('click', saveLeagueDefaults);
    toggleSlotWrap(root, '#genice-circle', '#genice-slot-wrap');
    toggleSlotWrap(root, '#genice-def-circle', '#genice-def-slot-wrap');
    renderPreview();
  }

  // ---- the automatic pictures without the panel (Generated art's Re-run all Auto, public/genart-rerun.js) -------------
  // a team's sources: the big pictures (164 x 130) when the league has them, else art/ice/rgba + text (as loadLeagueArt)
  function sourcesOf(L, abbr) {
    const big = L.raw.has('art/ice/big/' + abbr + '.png'), filled = big && L.raw.has('art/ice/big/filled/' + abbr + '.png');
    const lp = 'art/ice/' + (filled ? 'big/filled/' : big ? 'big/' : 'rgba/') + abbr + '.png', tp = 'art/ice/' + (big ? 'big/text/' : 'text/') + abbr + '.png';
    return L.raw.has(lp) ? { big, logo: lp, text: L.raw.has(tp) ? tp : null, words: homeWords(abbr, L), ice: (NL.getIni(L, 'centre_ice_' + abbr + '_ice') || 'cyan') } : null;
  }
  /** the team's Auto centre ice pictures, made as Apply makes them with the automatic pick and the recommended style:
   * -> { full, realistic (PNG bytes or null), fb (made from a substitute: no big picture, or a team palette build in place of
   * the rink palette pick), lock } or null when the team has no source picture. Nothing is written. */
  async function makeAuto(L, abbr) {
    const src = sourcesOf(L, abbr); if (!A || !src) return null;
    const logo = await pngRgba(L.raw.get(src.logo)), text = src.text ? await pngRgba(L.raw.get(src.text)) : null;
    const empty = { w: logo.w, h: logo.h, rgba: new Uint8ClampedArray(logo.w * logo.h * 4) };
    const bs = A.auto(Object.assign({ team: abbr, logo, text: text || empty, words: src.words, ice: src.ice, line: A.lineType(abbr) }, A.styleOpts('recommended')));
    const b = bs[0], romB = b && (b.lock !== 'rink' ? b : bs.find((x) => x.lock !== 'rink' && x.fits)), rom = romB && A.toRom(romB, src.words);
    let rr = null;
    if (A.realistic && logo.w === 164 && text) { try { const rb = A.realistic({ team: abbr, logo, text, words: src.words, ice: src.ice }); rr = rb.fits ? A.toRom(rb, src.words) : null; } catch (err) { rr = null; } }
    const png = (r) => r && LA.encodePng8({ width: r.w, height: r.h, indices: r.indices, palette: r.palette });
    return { full: png(rom), realistic: png(rr), fb: !src.big || romB !== b, lock: b ? b.lock + (b.iceFallback ? '+ice' : '') : '', ice: src.ice };
  }

  function mount(container) {
    if (!G || !container) return;
    container.innerHTML = panelHtml();
    bind(container);
    if (!S.leagueArt || S.leagueArt.abbr !== team()) loadLeagueArt();
  }

  window.NhlGenIceImport = { mount, renderPreview, loadStateFromLeague, S, sourcesOf, makeAuto };
}());