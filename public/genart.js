/* Generated art (League editor tab, Abdul 2026-12-13): every jersey of the open league with the art the build makes from
 * it: centre ice, score box logo, jersey template and the face-off close-up's crest (cartridge and native / NHL Classic).
 * Each item is Auto (made from the league default), Edited (hand-made: kept, Re-run all Auto skips it) or Fallback.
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
    L().raw.set(FO + 'picks.csv', txt); touched();
  }
  const leagueDefault = () => ({ method: (NL.getIni && L() && NL.getIni(L(), 'faceoff_crest')) || 'M6', rink: true });
  const manualPath = (j) => FO + j.team + '_' + j.side + '.png';
  const isManual = (j) => !!raw(manualPath(j));
  function touched() { G.cells.clear(); if (window.JedLeague && window.JedLeague.changed) window.JedLeague.changed(); render(); }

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
        '<td>' + (urlOf('art/ice/' + j.team + '.png') ? '<img class="ga-ice" src="' + urlOf('art/ice/' + j.team + '.png') + '"><br>' + badge(j.side === 'home' ? 'auto' : 'fb', j.side === 'home' ? '' : 'Home ice, jersey colours') : '<span class="ga-note">none</span>') + '</td>' +
        '<td>' + (urlOf('art/logos/rgba/' + j.team + '.png') ? '<img class="ga-logo" src="' + urlOf('art/logos/rgba/' + j.team + '.png') + '"><br>' + badge('auto', 'team logo') : '') + '</td>' +
        '<td>' + (t ? badge('fb', t) : badge('auto', 'closest template')) + '</td>' +
        '<td class="ga-crest" data-kind="rom"></td><td class="ga-crest" data-kind="nat"></td></tr>');
      void m; void rk; void man;
    }
    box.innerHTML = '<table class="ga-table"><tr><th>Jersey</th><th>Centre ice</th><th>Score box logo</th><th class="ga-rom">Jersey template<br>Cartridge, ' + esc((SIZES.find((z) => z[0] === G.size) || [])[1]) + '</th><th class="ga-rom">Face-off crest<br>Cartridge (ROM)</th><th class="ga-nat">Face-off crest<br>Native / NHL Classic</th></tr>' + rows.join('') + '</table>';
    for (const tr of box.querySelectorAll('tr[data-j]')) {
      const j = jerseys().find((x) => x.team + ' ' + x.side === tr.dataset.j), p = pk.get(tr.dataset.j);
      const m = (p && p.method) || def.method, rk = p ? p.rink === '1' : def.rink;
      const [rom, nat] = tr.querySelectorAll('.ga-crest');
      if (!logoPath(j)) { rom.innerHTML = nat.innerHTML = '<span class="ga-note">no logo</span>'; continue; }
      const man = isManual(j), r = man ? await manualCell(j) : await cell(j, m, rk), f = await cell(j, 'full', false);
      rom.innerHTML = ''; rom.appendChild(canvasOf(r && r.rgba, j, 3));
      rom.insertAdjacentHTML('beforeend', '<br>' + (man ? badge('edit') : badge('auto', m + (rk && r && r.rinkUsed && r.rinkUsed.length ? ' + rink' : ''))));
      nat.innerHTML = ''; nat.appendChild(canvasOf(f && f.rgba, j, 3)); nat.insertAdjacentHTML('beforeend', '<br>' + badge('auto', 'full colour'));
      rom.onclick = nat.onclick = () => picker(j);
    }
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
      '<p class="ga-note">Cartridge (ROM): the jersey\'s colours, and rink colours where the jersey has none close (+ rink). Pick one, or edit it by hand. Shown in this jersey\'s Genesis colours; each ROM size snaps it to its own palette. (Rink colours reach the cartridge once its rink crest sprite is built; until then they snap to the jersey\'s.)</p>' +
      '<div class="ga-opts" id="ga-opts"></div><div class="ga-editor" id="ga-ed"></div></div>';
    const box = $('ga-opts');
    for (const [id, t, r] of opts) {
      const d = document.createElement('div'); d.className = 'ga-opt' + (id === cur ? ' sel' : ''); d.dataset.opt = id;
      d.appendChild(canvasOf(r && r.rgba, j, 6)); d.insertAdjacentHTML('beforeend', '<div>' + esc(t) + (id === cur ? ' ●' : '') + '</div>');
      d.onclick = () => choose(j, id); box.appendChild(d);
    }
    const f = await cell(j, 'full', false), nd = document.createElement('div'); nd.className = 'ga-opt ga-natopt';
    nd.appendChild(canvasOf(f && f.rgba, j, 6)); nd.insertAdjacentHTML('beforeend', '<div>Native / NHL Classic: full colour</div>'); box.appendChild(nd);
    $('ga-x').onclick = () => { dlg.hidden = true; G.open = null; };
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
    let down = false;
    const paint = (q) => { if (G.edit.erase) px[q * 4 + 3] = 0; else { const c = G.edit.colour; px[q * 4] = c[0]; px[q * 4 + 1] = c[1]; px[q * 4 + 2] = c[2]; px[q * 4 + 3] = 255; } draw(); };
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
      for (let q = 0; q < 1024; q++) px[q] = d[q]; for (let q = 0; q < 256; q++) px[q * 4 + 3] = px[q * 4 + 3] >= 128 ? 255 : 0; draw();
    };
    $('ga-keep').onclick = () => {
      canvasRaw(px).toBlob(async (b) => {
        L().raw.set(manualPath(j), new Uint8Array(await b.arrayBuffer())); G.pics.delete(manualPath(j)); touched(); picker(j);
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
  window.JedGenArt = { render, jerseys, crestPal, logoPath };
}());
