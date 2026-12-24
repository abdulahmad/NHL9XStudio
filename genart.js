/* Generated art (League editor tab, Abdul 2026-12-13): every jersey of the open league with the art the build makes from
 * it: centre ice, score box logo, jersey template and the face-off close-up's crest (cartridge and native port).
 * Each item is Auto (made from the league default), Edited (picked or hand-made: kept, Re-run all Auto skips it) or Fallback
 * (public/genart-rerun.js: the button, and the records in art/generated.csv).
 * Click a crest: a big picker with every method, with and without rink colours, the hand-made one, and a pixel editor
 * (import / export PNG). What it writes into the league (the ROM build reads both, NHL94Genesis mods/pcsprites/tools/fo7.py):
 *   art/logos/faceoff/picks.csv          team,jersey,method,rink
 *   art/logos/faceoff/<TEAM>_<jersey>.png  a hand-made 16 x 16 crest cell
 * The crest is drawn by lib/crest-engine.js, a copy of NHL94Genesis mods/pcsprites/crest-engine.js (the ROM build's own).
 * Previews use the jersey's Genesis colours (colours.csv): the ROM build snaps the crest to each ROM size's own palette. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const E = window.CrestEngine, NL = window.NhlLeague;
  const FO = 'art/logos/faceoff/';
  const METHODS = [['M6', 'Point sample'], ['M3', 'Floyd-Steinberg'], ['M1', 'Snap'], ['M4', 'Ordered'], ['M5', 'Majority'], ['M7', '2x, majority']];
  const SIZES = [['4', '4 MB'], ['7', '7 MB'], ['15', '15 MB'], ['32', '32 MB'], ['unlimited', 'Unlimited'], ['8', '8 MB', 1], ['10', '10 MB', 1]];
  const G = { size: '4', more: false, samples: new Map(), pics: new Map(), cells: new Map(), open: null, edit: null, dirty: false };
  const S = () => (window.JedLeague && window.JedLeague.state) || {};
  const L = () => S().L;
  const raw = (p) => { const l = L(); return l && l.raw.get(p); };
  const gen = (w) => [(w & 15) >> 1, (w >> 4 & 15) >> 1, (w >> 8 & 15) >> 1].map((v) => v * 36);
  const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');

  // ---- the league's jerseys -----------------------------------------------------------------------------------------
  function jerseys() {
    const l = L(); if (!l) return [];
    const t = NL.table(l, 'colours.csv'), h = t.header, ti = h.indexOf('team'), pi = h.indexOf('palette'), ci = h.indexOf('colours'), ni = h.indexOf('name');
    const out = [];
    for (const r of t.rows) {
      const side = (r[pi] || '').trim(); if (!/^(home|away|alt\d+)$/.test(side)) continue;
      const words = String(r[ci] || '').trim().split(/\s+/).map((w) => parseInt(w, 16)); if (words.length < 16) continue;
      const pal = words.map(gen), name = (ni >= 0 && r[ni]) || { home: 'Home', away: 'Away' }[side] || ('Alternate ' + side.slice(3));
      out.push({ team: r[ti], side, name: String(name).trim(), pal });
    }
    return out;
  }
  // the crest's colours on the cartridge: the jersey's own, not the skin (6, 7), stick (14), shadow (15) or clear (0)
  function crestPal(j) {
    const seen = new Set(), out = [];
    for (const s of [1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13]) { const c = j.pal[s], k = c.join(','); if (!seen.has(k)) { seen.add(k); out.push(c); } }
    return out;
  }
  const under = (j) => j.pal[11];
  const light = (j) => under(j).reduce((a, b) => a + b, 0) > 380;
  function logoPath(j) {
    const tries = ['art/logos/source/jersey/' + j.team + '_' + j.side + '.png'];
    if (j.side.startsWith('alt')) tries.push('art/logos/dark/' + j.team + '_' + j.side + '.png');
    tries.push('art/logos/' + (light(j) ? 'rgba/' : 'dark/') + j.team + '.png', 'art/logos/rgba/' + j.team + '.png', 'art/logos/' + j.team + '.png');
    return tries.find((p) => raw(p));
  }
  async function pic(path) {
    if (!path) return null;
    if (G.pics.has(path)) return G.pics.get(path);
    const v = raw(path); if (!v || typeof v === 'string') return null;
    const bm = await createImageBitmap(new Blob([v], { type: 'image/png' })), c = document.createElement('canvas');
    c.width = bm.width; c.height = bm.height; const x = c.getContext('2d'); x.drawImage(bm, 0, 0);
    const im = x.getImageData(0, 0, c.width, c.height); G.pics.set(path, im); return im;
  }
  async function samples(path) {
    if (G.samples.has(path)) return G.samples.get(path);
    const im = await pic(path), s = im ? E.samples({ width: im.width, height: im.height, data: im.data }) : null;
    G.samples.set(path, s); return s;
  }

  // ---- picks.csv ----------------------------------------------------------------------------------------------------
  function picks() {
    const v = raw(FO + 'picks.csv'), out = new Map(); if (!v) return out;
    const lines = (typeof v === 'string' ? v : new TextDecoder().decode(v)).split(/\r?\n/).filter((x) => x.trim());
    const h = lines.shift().split(',');
    for (const l of lines) { const c = l.split(','), r = {}; h.forEach((k, i) => { r[k.trim()] = (c[i] || '').trim(); }); out.set(r.team + ' ' + r.jersey, r); }
    return out;
  }
  function setPick(j, method, rink) {
    const p = picks(); p.set(j.team + ' ' + j.side, { team: j.team, jersey: j.side, method, rink: rink ? '1' : '0' });
    const txt = 'team,jersey,method,rink\n' + [...p.values()].map((r) => [r.team, r.jersey, r.method, r.rink].join(',')).join('\n') + '\n';
    L().raw.set(FO + 'picks.csv', txt);
    if (window.JedGenRerun) window.JedGenRerun.note('crest', j, 'edit');
    touched();
  }
  const leagueDefault = () => ({ method: (NL.getIni && L() && NL.getIni(L(), 'faceoff_crest')) || 'M6', rink: true });
  const manualPath = (j) => FO + j.team + '_' + j.side + '.png';
  const isManual = (j) => !!raw(manualPath(j));
  function touched() { G.cells.clear(); if (window.JedLeague && window.JedLeague.changed) window.JedLeague.changed(); render(); }

  // ---- the jersey template (public/pcs-picker.js: the PC-style jerseys mod's own fit and fallback picks) ------------------
  const PK = () => window.NhlPcsPicker;
  const PCTX = { L: () => L(), NL, files: () => NL.files(L()), changed: () => touched(), romMods: () => [] };
  const mbOf = (z) => (z === 'unlimited' ? 999 : Number(z));
  function tplAt(j) {
    if (!PK() || !L()) return null;
    if (G.pcsFor !== L()) { G.pcsFor = L(); PK().reset(); }
    try { return PK().jerseyAt(PCTX, j.team, j.side, mbOf(G.size)); } catch (e) { console.warn('jersey template', e); return null; }
  }
  /** the anthem sprite (NHL 95 PC's standing skater: frame 369 counted from 1, 370 in the sprite bank's 0-based list) -> canvas */
  const ANTHEM = 370;
  function anthem(look, scale) { const c = document.createElement('canvas'); c.className = 'ga-px ga-anth'; PK().drawLook(c, look, [ANTHEM], scale || 3); return c; }

  // ---- drawing ------------------------------------------------------------------------------------------------------
  async function cell(j, method, rink) {
    const key = j.team + j.side + method + (rink ? 1 : 0); if (G.cells.has(key)) return G.cells.get(key);
    const s = await samples(logoPath(j)); if (!s) return null;
    const r = E.render(null, { samples: s, method, pal: crestPal(j), under: under(j), rink });
    G.cells.set(key, r); return r;
  }
  async function manualCell(j) {
    const im = await pic(manualPath(j)); if (!im) return null; const rgba = new Uint8ClampedArray(1024);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) for (let k = 0; k < 4; k++) rgba[(y * 16 + x) * 4 + k] = im.data[((y * im.height / 16 | 0) * im.width + (x * im.width / 16 | 0)) * 4 + k];
    for (let q = 0; q < 256; q++) rgba[q * 4 + 3] = rgba[q * 4 + 3] >= 128 ? 255 : 0;
    return { rgba };
  }
  function canvasOf(rgba, j, scale) {
    const c = document.createElement('canvas'); c.width = c.height = 16 * scale; c.className = 'ga-px'; const x = c.getContext('2d');
    x.fillStyle = hex(under(j)); x.fillRect(0, 0, c.width, c.height);
    if (!rgba) return c;
    for (let q = 0; q < 256; q++) if (rgba[q * 4 + 3]) { x.fillStyle = 'rgb(' + rgba[q * 4] + ',' + rgba[q * 4 + 1] + ',' + rgba[q * 4 + 2] + ')'; x.fillRect((q % 16) * scale, (q >> 4) * scale, scale, scale); }
    return c;
  }
  function urlOf(path) { const v = raw(path); return v && typeof v !== 'string' ? URL.createObjectURL(new Blob([v], { type: 'image/png' })) : ''; }
  const badge = (k, t) => '<span class="ga-badge ga-' + k + '">' + ({ auto: 'Auto', edit: '✎ Edited', fb: 'Fallback' }[k]) + (t ? ' · ' + esc(t) : '') + '</span>';

  // ---- the crest on the face-off close-up (frames 1-3; the ROM's own FaceOff.anim, lib/faceoff94.js) ------------------
  const CRESTV = new Set([0xA1, 0xA2, 0xA3, 0xA5, 0xA6, 0xA7]), ARMV = (v) => v >= 0x90 && v <= 0x9E;
  const CREST = { 1: [-21, -31], 2: [-18, -29], 3: [-19, -29] };     // (the decided crest centres, NHL94Genesis fo7.py)
  async function setRom(rom) {
    const map = await (await fetch('lib/faceoff-map.json')).json();
    G.fo = { px: window.NhlFaceOff94.frames(rom), lbl: {} };
    for (const f of [1, 2, 3, 4, 5, 6]) { const m = new Map(); for (const [x, y, v] of map.frames[f]) m.set(x + ',' + y, v); G.fo.lbl[f] = m; }
  }
  async function faceoff() {
    if (G.fo) return G.fo;
    let rom = null;
    const RJ = window.JedRosterSets; if (RJ && RJ.state && RJ.state.rom94) rom = RJ.state.rom94.data;
    if (!rom && !G.triedServer) { G.triedServer = true; try { const r = await fetch('api/games/nhl94/rom'); if (r.ok) rom = window.NhlRom94.open(new Uint8Array(await r.arrayBuffer())).data; } catch (e) { /* none */ } }
    if (!rom) return null;
    await setRom(rom); return G.fo;
  }
  function pcCols(j) {
    const t = NL.table(L(), 'pcjerseys.csv'), h = t.header, r = t.rows.find((x) => x[h.indexOf('team')] === j.team && x[h.indexOf('jersey')] === j.side);
    return r ? String(r[h.indexOf('colours')]).trim().split(/\s+/).map((w) => [parseInt(w.slice(0, 2), 16), parseInt(w.slice(2, 4), 16), parseInt(w.slice(4, 6), 16)]) : null;
  }
  /** frame f of the jersey with the crest cell (RGBA 16 x 16) landed by the build's rules -> canvas (scale s) */
  function frameCanvas(j, f, rgba, s, nat, look) {
    // (look: the cartridge's template look at this ROM size, public/pcs-picker.js: a fallback jersey wears its template's parts)
    const fo = G.fo, pts = fo.px[f], lbl = fo.lbl[f], pc = pcCols(j), cp = crestPal(j), LUTI = look && PK() ? PK().LUTI() : null;
    const lab = cp.map(E.lab), near = (c) => { const l = E.lab(c); let k = 0, b = Infinity; lab.forEach((q, i) => { const d = (q[0] - l[0]) ** 2 + (q[1] - l[1]) ** 2 + (q[2] - l[2]) ** 2; if (d < b) { b = d; k = i; } }); return cp[k]; };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const c = document.createElement('canvas'); c.width = (x1 - x0 + 3) * s; c.height = (y1 - y0 + 3) * s; c.className = 'ga-px ga-frame';
    const g = c.getContext('2d'); g.fillStyle = '#cdebf0'; g.fillRect(0, 0, c.width, c.height);
    const at = new Map();
    for (const [x, y, v] of pts) {
      const pv = lbl.get(x + ',' + y); let col = j.pal[v];
      if (pv !== undefined && pc && pc[pv - 0x90]) col = nat ? pc[pv - 0x90] : near((LUTI && LUTI[pv] != null && look[LUTI[pv]]) || pc[pv - 0x90]);
      at.set(x + ',' + y, col);
    }
    if (rgba && CREST[f]) {
      const [cx, cy] = CREST[f];
      for (let yy = 0; yy < 16; yy++) for (let xx = 0; xx < 16; xx++) {
        const q = (yy * 16 + xx) * 4; if (!rgba[q + 3]) continue;
        const x = cx - 8 + xx, y = cy - 8 + yy, k = x + ',' + y;
        if (!at.has(k) || !CRESTV.has(lbl.get(k))) continue;
        if (ARMV(lbl.get((x - 1) + ',' + y)) || ARMV(lbl.get((x + 1) + ',' + y))) continue;
        at.set(k, [rgba[q], rgba[q + 1], rgba[q + 2]]);
      }
    }
    for (const [k, col] of at) { const [x, y] = k.split(',').map(Number); g.fillStyle = 'rgb(' + col.join(',') + ')'; g.fillRect((x - x0 + 1) * s, (y - y0 + 1) * s, s, s); }
    return c;
  }
  // the frames pane of the picker: one frame at a time, flip, enlarge, hover zoom
  async function framesPane(j, rgbaRom, rgbaNat) {
    const box = $('ga-frames'); if (!box) return;
    if (!(await faceoff())) {
      box.innerHTML = '<div class="ga-lbl">On the face-off sprite</div><p class="ga-note">Open your NHL 94 Genesis ROM to see the crest on the close-up (read here only, never stored).</p><button type="button" class="ghost-btn" id="ga-rom">Open NHL 94 ROM…</button><input type="file" id="ga-romfile" hidden>';
      $('ga-rom').onclick = () => $('ga-romfile').click();
      $('ga-romfile').onchange = async (e) => { try { await setRom(window.NhlRom94.open(new Uint8Array(await e.target.files[0].arrayBuffer())).data); framesPane(j, rgbaRom, rgbaNat); } catch (err) { box.insertAdjacentHTML('beforeend', '<p class="ga-note">' + esc(err.message) + '</p>'); } };
      return;
    }
    const f = G.frame || 1, s = G.big ? 6 : 3;
    box.innerHTML = '<div class="ga-lbl">On the face-off sprite (hover = zoom)</div><div class="ga-fr"><div><div class="ga-sub">Cartridge</div><span id="ga-fr-rom"></span></div><div><div class="ga-sub">Native port</div><span id="ga-fr-nat"></span></div></div>' +
      '<div class="ga-tools"><button type="button" class="ghost-btn" id="ga-prev">◀</button><b class="ga-fn">Frame ' + f + ' of 3</b><button type="button" class="ghost-btn" id="ga-next">▶</button><button type="button" class="ghost-btn" id="ga-big" aria-pressed="' + !!G.big + '">⤢ Enlarge</button></div><canvas id="ga-lens" class="ga-lens" width="240" height="200" hidden></canvas>';
    const t = tplAt(j), a = frameCanvas(j, f, rgbaRom, s, false, t && t.cur.t >= 0 ? t.look(t.cur.t) : null), b = frameCanvas(j, f, rgbaNat, s, true);
    $('ga-fr-rom').appendChild(a); $('ga-fr-nat').appendChild(b);
    $('ga-prev').onclick = () => { G.frame = f === 1 ? 3 : f - 1; framesPane(j, rgbaRom, rgbaNat); };
    $('ga-next').onclick = () => { G.frame = f === 3 ? 1 : f + 1; framesPane(j, rgbaRom, rgbaNat); };
    $('ga-big').onclick = () => { G.big = !G.big; framesPane(j, rgbaRom, rgbaNat); };
    const lens = $('ga-lens');
    for (const cv of [a, b]) {
      cv.onmousemove = (e) => {
        const r = cv.getBoundingClientRect(), mx = (e.clientX - r.left) * cv.width / r.width, my = (e.clientY - r.top) * cv.height / r.height;
        const g = lens.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#000'; g.fillRect(0, 0, 240, 200);
        g.drawImage(cv, mx - 10 * s, my - 8 * s, 20 * s, 16 * s, 0, 0, 240, 200);
        lens.hidden = false; lens.style.left = (e.clientX + 18) + 'px'; lens.style.top = (e.clientY - 100) + 'px';
      };
      cv.onmouseleave = () => { lens.hidden = true; };
    }
  }

  // ---- the page -----------------------------------------------------------------------------------------------------
  async function render() {
    const box = $('ga-body'); if (!box || $('genart-main').hidden) return;
    if (!L()) { box.innerHTML = '<p class="ga-note">Open a league on Teams &amp; players first.</p>'; return; }
    $('ga-sizes').innerHTML = SIZES.filter((z) => !z[2] || G.more).map((z) => '<button type="button" data-gasize="' + z[0] + '" aria-pressed="' + (G.size === z[0]) + '">' + z[1] + '</button>').join('') +
      '<label class="check"><input type="checkbox" id="ga-more"' + (G.more ? ' checked' : '') + '> more</label>';
    const def = leagueDefault(), pk = picks(), tp = NL.table(L(), 'pcsprites.csv'), th = tp.header;
    const tpl = new Map(tp.rows.map((r) => [r[th.indexOf('team')] + ' ' + r[th.indexOf('jersey')], r[th.indexOf('base_template')] || '']));
    const rows = [];
    for (const j of jerseys()) {
      const p = pk.get(j.team + ' ' + j.side), m = (p && p.method) || def.method, rk = p ? p.rink === '1' : def.rink, man = isManual(j);
      const t = tpl.get(j.team + ' ' + j.side);
      rows.push('<tr data-j="' + esc(j.team + ' ' + j.side) + '"><td class="ga-name">' + (urlOf('art/logos/' + j.team + '.png') ? '<img src="' + urlOf('art/logos/' + j.team + '.png') + '" class="ga-icon">' : '') + '<b>' + esc(j.team) + '</b> ' + esc(j.name) +
        '<div class="ga-sw">' + crestPal(j).map((c) => '<i style="background:' + hex(c) + '"></i>').join('') + '</div></td>' +
        '<td class="ga-icecell"></td>' +
        '<td>' + (urlOf('art/logos/rgba/' + j.team + '.png') ? '<img class="ga-logo" src="' + urlOf('art/logos/rgba/' + j.team + '.png') + '"><br>' + badge('auto', 'team logo') : '') + '</td>' +
        '<td class="ga-tpl" data-kind="nat"></td><td class="ga-tpl" data-kind="rom"></td><td class="ga-fo"></td>' +
        '<td class="ga-crest" data-kind="rom"></td><td class="ga-crest" data-kind="nat"></td></tr>');
      void t;
      void m; void rk; void man;
    }
    const sz = esc((SIZES.find((z) => z[0] === G.size) || [])[1]);
    const sprites = PK() && (await PK().ensurePcSprites().catch(() => false));
    const fo = await faceoff();
    box.innerHTML = (sprites ? '' : '<p class="ga-note">Jersey templates: the NHL 95 PC sprites could not be loaded (put your NHL 95 PC disc in roms/, or open the game folder on PC jerseys).</p>') +
      (fo ? '' : '<p class="ga-note">Face-off sprite: open your NHL 94 Genesis ROM in a crest\'s picker (or put it in roms/) to see the close-up.</p>') +
      '<table class="ga-table"><tr><th>Jersey</th><th>' + (window.JedGenIce ? window.JedGenIce.header() : 'Centre ice') + '</th><th>Score box logo</th><th class="ga-nat">Jersey template<br>Native port</th><th class="ga-rom">Jersey template<br>Cartridge, ' + sz + '</th><th class="ga-rom">Face-off sprite<br>Cartridge, ' + sz + '</th><th class="ga-rom">Face-off crest<br>Cartridge (ROM)</th><th class="ga-nat">Face-off crest<br>Native port</th></tr>' + rows.join('') + '</table>';
    for (const tr of box.querySelectorAll('tr[data-j]')) {
      const j = jerseys().find((x) => x.team + ' ' + x.side === tr.dataset.j), p = pk.get(tr.dataset.j);
      const m = (p && p.method) || def.method, rk = p ? p.rink === '1' : def.rink;
      const [rom, nat] = tr.querySelectorAll('.ga-crest'), [tn, tc] = tr.querySelectorAll('.ga-tpl'), foc = tr.querySelector('.ga-fo');
      if (window.JedGenIce) await window.JedGenIce.cell(tr.querySelector('.ga-icecell'), j);
      const tp = sprites ? tplAt(j) : null, look = tp && tp.cur.t >= 0 ? tp.look(tp.cur.t) : null;
      if (tp) {
        tn.appendChild(anthem(tp.look(null), 3)); tn.insertAdjacentHTML('beforeend', '<br>' + badge('auto', 'its own look'));
        tc.appendChild(anthem(look, 3));
        tc.insertAdjacentHTML('beforeend', '<br>' + (tp.cur.exact ? badge('auto', 'own template') : badge('fb', tp.cur.name + (tp.cur.auto ? ' (best)' : ' (picked)'))));
        tc.classList.add('ga-click'); tc.onclick = () => tplPicker(j);
      } else { tn.innerHTML = tc.innerHTML = '<span class="ga-note">' + (sprites ? 'no PC jersey' : '–') + '</span>'; }
      if (!logoPath(j)) { rom.innerHTML = nat.innerHTML = '<span class="ga-note">no logo</span>'; if (fo) foc.appendChild(frameCanvas(j, 1, null, 2, false, look)); continue; }
      const man = isManual(j), r = man ? await manualCell(j) : await cell(j, m, rk), f = await cell(j, 'full', false);
      rom.innerHTML = ''; rom.appendChild(canvasOf(r && r.rgba, j, 3));
      const pk1 = pk.has(tr.dataset.j);
      rom.insertAdjacentHTML('beforeend', '<br>' + (man ? badge('edit') : pk1 ? badge('edit', m + (rk && r && r.rinkUsed && r.rinkUsed.length ? ' + rink' : '')) : badge('auto', m + (rk && r && r.rinkUsed && r.rinkUsed.length ? ' + rink' : ''))) +
        (window.JedGenRerun ? window.JedGenRerun.flag('crest', j) : ''));
      nat.innerHTML = ''; nat.appendChild(canvasOf(f && f.rgba, j, 3)); nat.insertAdjacentHTML('beforeend', '<br>' + badge('auto', 'full colour'));
      rom.onclick = nat.onclick = () => picker(j);
      if (fo) { foc.appendChild(frameCanvas(j, 1, r && r.rgba, 2, false, look)); foc.classList.add('ga-click'); foc.onclick = () => picker(j); }
    }
  }

  // ---- the jersey template picker (big pop-up): every template this ROM size has, best first --------------------------
  function tplPicker(j) {
    const tp = tplAt(j); if (!tp) return;
    const dlg = $('ga-dlg'); dlg.hidden = false; G.open = j;
    const sz = (SIZES.find((z) => z[0] === G.size) || [])[1];
    dlg.innerHTML = '<div class="ga-modal"><div class="ga-mhead"><b>' + esc(j.team + ' ' + j.name) + ' · Jersey template, cartridge ' + esc(sz) + '</b><span><button type="button" class="ghost-btn" id="ga-jed">Open in Jersey editor</button> <button type="button" class="ghost-btn" id="ga-x">✕</button></span></div>' +
      '<p class="ga-note">' + (tp.cur.exact ? 'This jersey has its own template at this size: it keeps it.' : 'No template of its own at this size: it wears another template in its own colours. Pick the one that looks closest (the number is how far off it is; lower is closer). The best one also keeps a yoke in its own colour, or none, over a yoke in the wrong colour.') +
      ' The 4 MB file has one pick; the SSF2 sizes (7 MB and up) share another. The face-off close-up follows the template.</p><div class="ga-opts" id="ga-topts"></div></div>';
    const box = $('ga-topts');
    const card = (lbl, look, sel, onclick) => {
      const d = document.createElement('div'); d.className = 'ga-opt ga-topt' + (sel ? ' sel' : '');
      d.appendChild(anthem(look, 4));
      if (G.fo) { d.appendChild(frameCanvas(j, 1, null, 2, false, look)); }
      d.insertAdjacentHTML('beforeend', '<div>' + lbl + (sel ? ' ●' : '') + '</div>'); if (onclick) d.onclick = onclick; box.appendChild(d);
    };
    card('Its own look (native port)', tp.look(null), false, null);
    for (const o of tp.opts) {
      const own = tp.cur.exact && o.t === tp.cur.t;
      card(esc(o.name) + (own ? ' · own template' : ' · <b>' + o.dE.toFixed(1) + '</b>') + (o.t === tp.opts[0].t && !own ? ' <i>best</i>' : ''), tp.look(o.t), o.t === tp.cur.t,
        tp.cur.exact ? null : () => { PK().pickAt(PCTX, j.team, j.side, mbOf(G.size), o.t === tp.opts[0].t ? null : o.t); tplPicker(j); });
    }
    $('ga-x').onclick = () => { dlg.hidden = true; G.open = null; };
    $('ga-jed').onclick = () => { dlg.hidden = true; const JL = window.JedLeague; if (JL) { JL.state.team = j.team; JL.pushJerseys(); } $('tab-rset').click(); };
  }

  // ---- the crest picker (big pop-up) --------------------------------------------------------------------------------
  async function picker(j) {
    G.open = j; const p = picks().get(j.team + ' ' + j.side), def = leagueDefault();
    let cur = isManual(j) ? 'manual' : ((p && p.method) || def.method) + ((p ? p.rink === '1' : def.rink) ? '1' : '0');
    const dlg = $('ga-dlg'); dlg.hidden = false;
    let opts = [];
    if (isManual(j)) opts.push(['manual', '✎ Hand-made', await manualCell(j)]);
    for (const [m, t] of METHODS) {
      const a = await cell(j, m, false), b = await cell(j, m, true);
      opts.push([m + '0', m + ' ' + t, a]);
      if (b && b.rinkUsed.length) opts.push([m + '1', m + ' + rink', b]);
    }
    if (!opts.some((o) => o[0] === cur)) cur = cur.slice(0, 2) + '0';   // (+ rink asked, none needed: the plain one is it)
    dlg.innerHTML = '<div class="ga-modal"><div class="ga-mhead"><b>' + esc(j.team + ' ' + j.name) + ' · Face-off crest</b><button type="button" class="ghost-btn" id="ga-x">✕</button></div>' +
      '<p class="ga-note">Cartridge (ROM): the jersey\'s colours, and rink colours where the jersey has none close (+ rink). Pick one, or edit it by hand. Shown in this jersey\'s Genesis colours; each ROM size snaps it to its own palette. The cartridge draws the rink colours with a small sprite over the crest (the face-off mod\'s Crest colours setting; Jersey only snaps them to the jersey\'s).</p>' +
      '<div class="ga-opts" id="ga-opts"></div><div class="ga-edrow"><div class="ga-editor" id="ga-ed"></div><div id="ga-frames" class="ga-frames"></div></div></div>';
    const box = $('ga-opts');
    for (const [id, t, r] of opts) {
      const d = document.createElement('div'); d.className = 'ga-opt' + (id === cur ? ' sel' : ''); d.dataset.opt = id;
      d.appendChild(canvasOf(r && r.rgba, j, 6)); d.insertAdjacentHTML('beforeend', '<div>' + esc(t) + (id === cur ? ' ●' : '') + '</div>');
      d.onclick = () => choose(j, id); d.onmouseenter = () => framesPane(j, r && r.rgba, G.natRgba); d.onmouseleave = () => framesPane(j, G.edit && G.edit.px, G.natRgba); box.appendChild(d);
    }
    const f = await cell(j, 'full', false), nd = document.createElement('div'); nd.className = 'ga-opt ga-natopt';
    nd.appendChild(canvasOf(f && f.rgba, j, 6)); nd.insertAdjacentHTML('beforeend', '<div>Native port: full colour</div>'); box.appendChild(nd);
    $('ga-x').onclick = () => { dlg.hidden = true; G.open = null; };
    G.natRgba = f && f.rgba;
    editor(j, isManual(j) ? (await manualCell(j)).rgba : (opts.find((o) => o[0] === cur) || opts[0])[2].rgba);
  }
  function choose(j, id) {
    if (id === 'manual') return;
    if (isManual(j) && !confirm('Replace your hand-made crest for ' + j.team + ' ' + j.name + '?\n\nThe automatic ' + id.slice(0, 2) + (id.endsWith('1') ? ' + rink' : '') + ' crest takes its place. Export it first if you want to keep a copy.')) return;
    if (isManual(j)) { L().raw.delete(manualPath(j)); G.pics.delete(manualPath(j)); }
    setPick(j, id.slice(0, 2), id.endsWith('1'));
    picker(j);
  }
  // the pixel editor: pencil in the jersey's (and the rink's) colours, pick, clear; import / export PNG; Save = hand-made
  function editor(j, rgba) {
    const ed = $('ga-ed'), cols = crestPal(j).concat(E.RINK), px = new Uint8ClampedArray(rgba || new Uint8ClampedArray(1024));
    G.edit = { j, px, colour: cols[0], erase: false };
    ed.innerHTML = '<div class="ga-edrow"><div><div class="ga-grid" id="ga-grid"></div></div><div>' +
      '<div class="ga-lbl">Jersey colours</div><div class="ga-pal">' + crestPal(j).map((c, i) => '<button type="button" data-c="' + i + '" style="background:' + hex(c) + '"></button>').join('') + '</div>' +
      '<div class="ga-lbl">Rink colours</div><div class="ga-pal">' + E.RINK.map((c, i) => '<button type="button" data-c="' + (crestPal(j).length + i) + '" style="background:' + hex(c) + '"></button>').join('') + '</div>' +
      '<div class="ga-tools"><button type="button" class="ghost-btn" id="ga-erase">Clear pixel</button><button type="button" class="ghost-btn" id="ga-imp">Import PNG…</button><button type="button" class="ghost-btn" id="ga-exp">Export PNG</button><input type="file" id="ga-file" accept="image/png" hidden></div>' +
      '<div class="ga-tools"><button type="button" class="ghost-btn" id="ga-keep">Use as hand-made crest</button></div>' +
      '<div class="ga-note">Left click paints, right click picks a colour. Hand-made crests stay as they are: Re-run all Auto skips them.</div></div></div>';
    const grid = $('ga-grid');
    const draw = () => {
      grid.innerHTML = '';
      for (let q = 0; q < 256; q++) { const d = document.createElement('div'); d.style.background = px[q * 4 + 3] ? 'rgb(' + px[q * 4] + ',' + px[q * 4 + 1] + ',' + px[q * 4 + 2] + ')' : hex(under(j)); if (!px[q * 4 + 3]) d.style.opacity = '.55'; d.dataset.q = q; grid.appendChild(d); }
    };
    draw();
    const redrawFrames = () => framesPane(j, px, G.natRgba);
    redrawFrames();
    let down = false;
    const paint = (q) => { if (G.edit.erase) px[q * 4 + 3] = 0; else { const c = G.edit.colour; px[q * 4] = c[0]; px[q * 4 + 1] = c[1]; px[q * 4 + 2] = c[2]; px[q * 4 + 3] = 255; } draw(); clearTimeout(G.ft); G.ft = setTimeout(redrawFrames, 120); };
    grid.onmousedown = (e) => { const q = +e.target.dataset.q; if (isNaN(q)) return; e.preventDefault(); if (e.button === 2) { if (px[q * 4 + 3]) { G.edit.colour = [px[q * 4], px[q * 4 + 1], px[q * 4 + 2]]; G.edit.erase = false; } return; } down = true; paint(q); };
    grid.onmouseover = (e) => { if (down && !isNaN(+e.target.dataset.q)) paint(+e.target.dataset.q); };
    document.addEventListener('mouseup', () => { down = false; });
    grid.oncontextmenu = (e) => e.preventDefault();
    for (const b of ed.querySelectorAll('[data-c]')) b.onclick = () => { G.edit.colour = cols[+b.dataset.c]; G.edit.erase = false; };
    $('ga-erase').onclick = () => { G.edit.erase = true; };
    $('ga-exp').onclick = () => { const c = canvasRaw(px); c.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = j.team + '_' + j.side + '_crest.png'; a.click(); }); };
    $('ga-imp').onclick = () => $('ga-file').click();
    $('ga-file').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return; const bm = await createImageBitmap(f), c = document.createElement('canvas'); c.width = c.height = 16;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(bm, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data;
      for (let q = 0; q < 1024; q++) px[q] = d[q]; for (let q = 0; q < 256; q++) px[q * 4 + 3] = px[q * 4 + 3] >= 128 ? 255 : 0; draw(); redrawFrames();
    };
    $('ga-keep').onclick = () => {
      canvasRaw(px).toBlob(async (b) => {
        L().raw.set(manualPath(j), new Uint8Array(await b.arrayBuffer())); G.pics.delete(manualPath(j));
        if (window.JedGenRerun) window.JedGenRerun.note('crest', j, 'edit');
        touched(); picker(j);
      }, 'image/png');
    };
  }
  function canvasRaw(px) { const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), 16, 16), 0, 0); return c; }

  // ---- wiring -------------------------------------------------------------------------------------------------------
  document.addEventListener('jed:tab', (e) => { if (e.detail.to === 'tab-genart') { G.cells.clear(); G.samples.clear(); G.pics.clear(); render(); } });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gasize]'); if (b) { G.size = b.dataset.gasize; render(); }
  });
  document.addEventListener('change', (e) => { if (e.target.id === 'ga-more') { G.more = e.target.checked; if (!G.more && ['8', '10'].includes(G.size)) G.size = '4'; render(); } });
  window.JedGenArt = { render, jerseys, crestPal, logoPath, badge, picks, isManual, manualPath, leagueDefault, cell, manualCell, samples, touched };
}());
