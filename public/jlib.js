/* Jersey library (League editor tab, Abdul 2026-12-13): every jersey of every league once (lib/jersey-library.js), the
 * seasons (leagues) that wear it, merges and "Add to this league".
 *  - Copies (exact, or apart only by rounding nobody can see) are one jersey by themselves.
 *  - "⚠ N jerseys to merge": same team and name but different colours. The merge page shows both on the anthem skater (with
 *    the crest) in their real PC colours, the changed pixels flashing magenta, and each differing colour big with its part,
 *    hex values and pixel count: keep one (every league that wears the other gets its colours) or keep both.
 *  - Drag a jersey onto another of the same team to merge any two by hand.
 *  - The open league's jerseys are marked; another season's jersey can be added to it (a new alternate, its name with the
 *    year, e.g. "Away 2025-26").
 * Leagues: the bundled ones (server: api/league/demos; a merge writes their files through api/league/demos/ID/file) and the
 * open league (its edits go into the league like any other, saved with Save). */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const J = window.NhlJerseyLibrary, NL = window.NhlLeague;
  const KEEP = 'jlib.keepBoth';
  const G = { demos: null, lib: null, leagues: [], drag: null };
  // (the page's filters, kept: only the open league's jerseys; other leagues left out of the library)
  const pref = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const hidden = () => new Set(pref('jlib.hide', []));
  const S = () => (window.JedLeague && window.JedLeague.state) || {};
  const keepBoth = () => { try { return new Set(JSON.parse(localStorage.getItem(KEEP) || '[]')); } catch (e) { return new Set(); } };
  const txt = (v) => (v == null ? '' : typeof v === 'string' ? v : new TextDecoder('latin1').decode(v));
  const year = (name) => (/(\d{4}-\d{2})/.exec(name || '') || [])[1] || name;

  // ---- the leagues: bundled ones + the open one (which wins over its bundled copy) ------------------------------------
  async function loadDemos() {
    if (G.demos) return G.demos;
    G.demos = [];
    try {
      const list = await (await fetch('api/league/demos')).json();
      for (const d of list.sort((a, b) => a.order - b.order)) {
        const r = await fetch('api/league/demos/' + encodeURIComponent(d.id) + '.zip'); if (!r.ok) continue;
        const files = await window.JedLeague.unzip(await r.arrayBuffer()), out = {};
        for (const [p, v] of Object.entries(files)) { const q = p.replace(/^[^/]+\//, ''); if (q === 'pcjerseys.csv' || q === 'colours.csv') out[q] = txt(v); }
        G.demos.push({ id: d.id, name: d.name, files: out, bundled: true });
      }
    } catch (e) { /* Studio Web: no bundled leagues, the open one only */ }
    try { G.demos.push(...await nhl94Seasons()); } catch (e) { /* Studio Web: no server */ }
    return G.demos;
  }
  // ---- NHL 94's own seasons (Abdul 2026-12-23: "where are the other leagues? they should be included here too": 1992-93
  // cartridge, 1992-93 Sega CD, 1993-94 opening night, 1993-94 trade deadline). Their PC jerseys are leagues/extras/SEASON
  // (api/league/jersey-sets; one file for both leagues of a season, its extras.ini names them); their cartridge colours
  // are the ROM's own, so a merge changes only their PC colours. NHL 94's letters for a club that is the same one today go
  // with today's (ANH with ANA ...: as in the jersey editor's All leagues); a merge writes them back in NHL 94's letters.
  const NHL94_AS_TODAY = { ANH: 'ANA', LA: 'LAK', NJ: 'NJD', OTW: 'OTT', SJ: 'SJS', TB: 'TBL' };
  const TODAY_AS_NHL94 = Object.fromEntries(Object.entries(NHL94_AS_TODAY).map(([k, v]) => [v, k]));
  const recode = (text, map) => String(text).split(/\r?\n/).map((l, i) => { if (!i || !l.trim()) return l; const c = l.split(','); c[0] = map[c[0].trim()] || c[0]; return c.join(','); }).join('\n');
  async function nhl94Seasons() {
    const r = await fetch('api/league/jersey-sets'); if (!r.ok) return [];
    const out = [];
    for (const d of (await r.json()).filter((x) => x.extras)) {
      const ini = d.files['extras.ini'] || '', sets = ((/^sets\s*=\s*(.+)$/m.exec(ini) || [])[1] || '').trim().split(/\s+/).filter(Boolean);
      const files = { 'pcjerseys.csv': recode(d.files['pcjerseys.csv'], NHL94_AS_TODAY) };   // (one object: both leagues of the season)
      for (const k of sets.length ? sets : [d.id]) {
        const name = ((new RegExp('^name\\.' + k.replace(/[^\w-]/g, '') + '\\s*=\\s*(.+)$', 'm').exec(ini) || [])[1] || d.name).replace(/\s*\(.*\)\s*$/, '').trim();
        out.push({ id: d.id + ':' + k, name, files, bundled: true, nhl94: d.id, era: 'nhl94' });
      }
    }
    return out;
  }
  function openLeague() {
    const L = S().L; if (!L) return null;
    const files = {}; for (const p of ['pcjerseys.csv', 'colours.csv']) files[p] = txt(L.raw.get(p));
    const name = (NL.name && NL.name(L)) || 'Open league';
    const demo = (G.demos || []).find((d) => d.name === name);
    return { id: demo ? demo.id : 'open', name, files, open: true, bundled: !!demo };
  }
  async function leagues() {
    const demos = await loadDemos(), op = openLeague();
    G.all = demos.filter((d) => !op || d.id !== op.id).concat(op ? [op] : []);
    const hide = hidden(), only = op && pref('jlib.only', false);
    G.leagues = G.all.filter((l) => l.open || (!only && !hide.has(l.id)));
    G.lib = J.build(G.leagues, keepBoth());
    return G.lib;
  }

  // ---- drawing: NHL 95 PC's anthem skater (with the crest) in a jersey's own colours ------------------------------------
  const ANTHEM = 370;     // (the sprite bank's 0-based list: frame 369 counted from 1)
  function look(j) {
    const F = window.NhlPcsFit, js = F.jerseys('team,jersey,record,colours\n' + [j.team, 'home', j.record, j.pc.join(' ')].join(','));
    if (!js.length) return null;
    return Object.assign({}, F.own(js[0]), { crest: Object.fromEntries(js[0].crest.map((c, k) => [0xC0 + k, c])) });
  }
  function sprite(j, scale) { const c = document.createElement('canvas'); c.className = 'jl-spr'; const l = look(j); if (l) window.NhlPcsPicker.drawLook(c, l, [ANTHEM], scale); return c; }
  // ---- the merge page's pictures: the anthem skater in a jersey's REAL PC colours (Abdul 2026-12-23: "it says 1 color
  // differs. i can't even see what differs"). The cards above draw the cartridge look (3-bit shades), where two jerseys this
  // close are the same colour; here every uniform number 0x90-0xFF is its own PC colour, and the numbers that differ can be
  // marked: { pose: the bank's frame (the anthem skater by default), mark: Set of numbers, only: draw just the marked pixels
  // (the flashing layer), dim: the rest faded grey }.
  const R = window.NhlRosterJerseys;
  const rgbOf = (h) => [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16));
  // Abdul 2026-12-23: "this is using the genesis sprite, we should be using the full color pc sprite and full color pc palette".
  // The pictures are NHL 95 PC's own sprites only (never the bundled stand-ins or NHL 94 PC's), in NHL 95 PC's own palette
  // (createjerseyShadowfixed.act: skin, skates, sticks and the ice shadow as the PC draws them; 0x90-0xFF the jersey's 112),
  // with Abdul's edits to them (lib/pc95-sprite-edits.js: "anything related to NHL 94 Deluxe ... should use the edited sprites").
  // The open PC game files when they are NHL 95 PC's, else the server's NHL 95 PC (node server.js); without either, no pictures.
  const PCS = { bank: null, pal: null, tried: null };
  const rgbList = (b) => (b && b.length >= 768 ? Array.from({ length: 256 }, (_, i) => [b[i * 3], b[i * 3 + 1], b[i * 3 + 2]]) : null);
  const good = (bank) => { const f = bank && bank.renderFrame(ANTHEM); return !!(f && f.width > 1); };
  async function ensurePc() {
    const S = (window.JedShared && window.JedShared.state) || {};
    const ed = (b) => (window.NhlPc95SpriteEdits ? NhlPc95SpriteEdits.edited(b) : b);   // (Abdul's edited pictures, not EA's: lib/pc95-sprite-edits.js)
    if (!PCS.bank && S.game === '95' && S.sprites && !/bundled/.test(S.spriteNote || '') && good(S.sprites)) PCS.bank = ed(S.sprites);
    if (!PCS.pal && S.base && S.base.jersey) PCS.pal = rgbList(S.base.jersey);
    if (PCS.bank && PCS.pal) return true;
    if (!PCS.tried) PCS.tried = (async () => {
      const get = async (u) => { try { const r = await fetch(u); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; } };
      if (!PCS.bank) { const b = await get('api/games/nhl95pc/sprites?bank=sprites'); const bank = b && window.Nhl95Pc ? Nhl95Pc.openSpriteBundle(b, 'nhl95pc') : null; if (good(bank)) PCS.bank = ed(bank); }
      if (!PCS.pal) PCS.pal = rgbList(await get('jed-pals/createjerseyShadowfixed.act'));
    })();
    await PCS.tried;
    return !!(PCS.bank && PCS.pal);
  }
  const pcFrame = (k) => { const f = PCS.bank && PCS.bank.renderFrame(k); return f && f.width > 1 ? f : null; };
  function pcSprite(j, scale, o) {
    o = o || {};
    const f = pcFrame(o.pose || ANTHEM), c = document.createElement('canvas'); c.className = 'jl-spr';
    if (!f || !PCS.pal) return c;
    c.width = f.width; c.height = f.height; c.style.width = f.width * scale + 'px'; c.style.height = f.height * scale + 'px';
    const x = c.getContext('2d'), img = x.createImageData(f.width, f.height);
    for (let q = 0; q < f.pixels.length; q++) {
      const v = f.pixels[q]; if (v === 255) continue;   // (the PC sprite's see-through colour)
      const m = o.mark && o.mark.has(v); if (o.only && !m) continue;
      let col = v >= 0x90 ? rgbOf(j.pc[v - 0x90]) : PCS.pal[v]; if (!col) continue;
      if (m) col = [255, 0, 255];
      else if (o.dim) { const g = Math.round((col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) * 0.45 + 70); col = [g, g, g]; }
      img.data.set([col[0], col[1], col[2], 255], q * 4);
    }
    x.putImageData(img, 0, 0); return c;
  }
  /** how many pixels of a pose each number paints (kept for each pose of the bank in use) */
  const COUNTS = new WeakMap();
  function pixelCounts(pose) {
    const f = pcFrame(pose); if (!f) return new Map();
    if (COUNTS.has(f)) return COUNTS.get(f);
    const n = new Map(); for (const v of f.pixels) n.set(v, (n.get(v) || 0) + 1);
    COUNTS.set(f, n); return n;
  }
  /**
   * Abdul 2026-12-23: "If it's on the Anthem sprite, that's fine. If it's not ... you need the Anthem sprite plus a sprite
   * that shows ... the color that changed". The anthem pose, then (when it misses some numbers) the fewest more poses that
   * show them, picked one by one: each the pose showing most of the numbers still missing (then the most of their pixels).
   * At most 4 more; a number no pose draws is left (only the bundled two poses are there without the game folder).
   */
  function posesFor(nums) {
    const poses = [ANTHEM], n = (PCS.bank && PCS.bank.numFrames) || 0;
    let left = nums.filter((v) => !pixelCounts(ANTHEM).get(v));
    while (left.length && poses.length < 5) {
      let best = null;
      for (let k = 1; k <= n; k++) {
        if (poses.includes(k)) continue;
        const c = pixelCounts(k), hit = left.filter((v) => c.get(v)); if (!hit.length) continue;
        const px = hit.reduce((s, v) => s + c.get(v), 0);
        if (!best || hit.length > best.hit.length || (hit.length === best.hit.length && px > best.px)) best = { k, hit, px };
      }
      if (!best) break;
      poses.push(best.k); left = left.filter((v) => !best.hit.includes(v));
    }
    return poses;
  }
  /** a uniform number's part, in the editor's words: "Crest row 2, cell 3", "Yoke line 1 (shade 1)" */
  function partName(v) {
    const k = R.CREST.flat().indexOf(v);
    if (k >= 0) return 'Crest row ' + (Math.floor(k / 5) + 1) + ', cell ' + (k % 5 + 1);
    const YK = { 0x9F: 'Shoulder patch (line 3)', 0xA0: 'Shoulder patch (line 2)', 0xA1: 'Yoke line 3', 0xA2: 'Yoke line 1 (collar)', 0xA3: 'Yoke line 2' };
    if (YK[v]) return YK[v];
    const p = R.PARTS[v]; if (!p) return 'Colour ' + v.toString(16).toUpperCase();
    const name = (R.PART_LIST.find((x) => x[0] === p[0]) || [p[0], p[0]])[1];
    return name + (p[1] === 1 ? ' (light)' : p[1] >= 0.8 ? ' (medium)' : ' (dark)');
  }
  const ink = (h) => { const [r, g, b] = rgbOf(h); return r * 0.3 + g * 0.59 + b * 0.11 > 140 ? '#000' : '#fff'; };
  const chips = (j) => j.wears.map((w) => '<span class="jl-chip' + (G.leagues.find((l) => l.id === w.league && l.open) ? ' own' : '') + '" title="' + esc(w.leagueName + ': ' + w.name + ' (' + w.side + ')') + '">' + esc(w.leagueName) + '</span>').join('');
  const inOpen = (j) => j.wears.some((w) => G.leagues.find((l) => l.id === w.league && l.open));

  // ---- the page -------------------------------------------------------------------------------------------------------
  async function render() {
    const box = $('jl-body'); if (!box || $('jlib-main').hidden) return;
    box.innerHTML = '<p class="ga-note">Reading every league\'s jerseys…</p>';
    if (window.NhlPcsPicker) await window.NhlPcsPicker.ensurePcSprites().catch(() => false);
    const lib = await leagues();
    const rows = G.leagues.reduce((s, l) => s + J.jerseysOf(l.files).length, 0);
    const n = lib.suggestions.length;
    $('jl-bar').innerHTML = '<span class="ga-note">' + G.leagues.length + ' leagues · ' + rows + ' jersey rows · <b>' + lib.jerseys.length + '</b> jerseys (copies are one)</span>' +
      (n ? ' <button type="button" class="jl-warn" id="jl-merge">⚠ ' + n + ' jersey' + (n > 1 ? 's' : '') + ' to merge</button>' : ' <span class="ga-note">Nothing to merge.</span>') +
      ' <span class="ga-note">Drag a jersey onto another of its team to merge them by hand.</span>' +
      '<div class="jl-filters">' + (S().L ? '<label class="check"><input type="checkbox" id="jl-only"' + (pref('jlib.only', false) ? ' checked' : '') + '> Only this league</label>' : '') +
      ' <span class="ga-note">Leagues:</span> ' + G.all.map((l) => '<label class="check jl-lg"><input type="checkbox" data-jlg="' + esc(l.id) + '"' + (l.open || !hidden().has(l.id) ? ' checked' : '') + (l.open || (S().L && pref('jlib.only', false)) ? ' disabled' : '') + '> ' + esc(l.name) + (l.open ? ' (open)' : '') + '</label>').join('') + '</div>';
    if ($('jl-merge')) $('jl-merge').onclick = () => mergePage(0);
    if ($('jl-only')) $('jl-only').onchange = (e) => { localStorage.setItem('jlib.only', JSON.stringify(e.target.checked)); render(); };
    for (const c of $('jl-bar').querySelectorAll('[data-jlg]')) c.onchange = () => { const h = hidden(); if (c.checked) h.delete(c.dataset.jlg); else h.add(c.dataset.jlg); localStorage.setItem('jlib.hide', JSON.stringify([...h])); render(); };
    box.innerHTML = '';
    const teams = [...new Set(lib.jerseys.map((j) => j.team))].sort();
    for (const t of teams) {
      const row = document.createElement('div'); row.className = 'jl-team'; row.innerHTML = '<div class="jl-tn">' + esc(t) + '</div>';
      // (this league's jerseys first, in its own order, then the other seasons')
      const tj = lib.jerseys.filter((x) => x.team === t), other = tj.filter((x) => !inOpen(x));
      const at = (j) => { const w = j.wears.find((x) => G.leagues.find((l) => l.id === x.league && l.open)); return w.side === 'home' ? 0 : w.side === 'away' ? 1 : 1 + Number(w.side.slice(3)); };
      const own = tj.filter(inOpen).sort((x, y) => at(x) - at(y));
      for (const j of own.concat(other)) row.appendChild(card(j));
      box.appendChild(row);
    }
  }
  function card(j) {
    const own = inOpen(j), c = document.createElement('div');
    c.className = 'jl-card' + (own ? ' own' : ''); c.draggable = true; c.dataset.id = j.id; c.title = 'Click to edit this jersey; drag it onto another of its team to merge them';
    c.appendChild(sprite(j, 3));
    c.insertAdjacentHTML('beforeend', '<div><b>' + esc(j.name) + '</b></div><div>' + chips(j) + '</div>' +
      (S().L ? (own ? '<span class="jl-btn own">✓ In this league</span>' : '<button type="button" class="jl-btn" data-add="' + esc(j.id) + '">+ Add to this league</button>') : ''));
    c.ondragstart = (e) => { G.drag = j.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', j.id); };
    c.ondragover = (e) => { const d = G.lib.jerseys.find((x) => x.id === G.drag); if (d && d.id !== j.id && d.team === j.team) { e.preventDefault(); c.classList.add('drop'); } };
    c.ondragleave = () => c.classList.remove('drop');
    c.ondrop = (e) => { e.preventDefault(); c.classList.remove('drop'); if (G.drag && G.drag !== j.id) mergeDialog(G.drag, j.id); };
    const add = c.querySelector('[data-add]'); if (add) add.onclick = () => addToLeague(j);
    c.onclick = (e) => { if (!e.target.closest('button')) edit(j); };
    return c;
  }
  /**
   * Click a jersey to edit it (Abdul 2026-12-23: "you should be able to edit jerseys from the jersey library, click a jersey
   * to open it in an editor"): League jerseys' All leagues (public/rjed.js), every league that comes with Studio in one list,
   * opened on this jersey; its Save puts the change into every league that wears it. A jersey only the open league wears
   * (not one of Studio's leagues): League jerseys on the open league, this jersey's team first.
   */
  async function edit(j) {
    const RS = window.JedRosterSets, alias = (t) => NHL94_AS_TODAY[t] || t;
    const w = j.wears.find((x) => { const l = G.all.find((y) => y.id === x.league); return l && l.bundled; });
    if (!w || !RS || !RS.openAllLeagues) { const JL = window.JedLeague; if (JL && JL.state.L) { JL.state.team = j.team; if (JL.pushJerseys) JL.pushJerseys(); } $('tab-rset').click(); return; }
    const lg = G.all.find((y) => y.id === w.league), src = lg.nhl94 || lg.id;
    $('tab-rset').click();
    G.demos = null;   // (read again when the library comes back: Save there may have changed the leagues)
    try {
      await RS.openAllLeagues({ match: (e) => e.members.some((m) => m.set.src && m.set.src.id === src && m.jersey.jersey === w.side && alias(m.jersey.team) === j.team) });
    } catch (err) { if (window.JedShared && window.JedShared.status) window.JedShared.status(err.message); }
  }

  // ---- merging ----------------------------------------------------------------------------------------------------------
  function mergePage(i) { const s = G.lib.suggestions[i]; if (s) mergeDialog(s.a, s.b, i); }
  async function mergeDialog(aId, bId, si) {
    const a = G.lib.jerseys.find((x) => x.id === aId), b = G.lib.jerseys.find((x) => x.id === bId); if (!a || !b) return;
    const pcOk = await ensurePc();
    const d = J.diff(a, b), dlg = $('jl-dlg'); dlg.hidden = false;
    const sw = a.pc.map((h, i) => [0x90 + i, h, b.pc[i]]).filter(([, x, y]) => x.toUpperCase() !== y.toUpperCase());
    const mark = new Set(sw.map(([v]) => v)), poses = posesFor([...mark]), cnt = pixelCounts(ANTHEM);
    const poseName = (k) => (k === ANTHEM ? 'anthem pose' : 'pose ' + (k - 1));      // (frame numbers counted from 1, as ANTHEM's note)
    const where = (v) => { if (cnt.get(v)) return cnt.get(v) + ' pixel' + (cnt.get(v) > 1 ? 's' : '') + ' on the anthem skater';
      const k = poses.find((q) => pixelCounts(q).get(v)); return k ? 'not on the anthem skater: ' + pixelCounts(k).get(v) + ' pixels on ' + poseName(k) + ' below' : pcOk ? 'not drawn on any pose' : 'no NHL 95 PC sprites to show it on'; };
    const step = (x, y) => { const p = rgbOf(x), q = rgbOf(y); return ['R', 'G', 'B'].map((k, i) => q[i] - p[i]).map((dd, i) => ['R', 'G', 'B'][i] + ' ' + (dd > 0 ? '+' : '') + dd).join(' · '); };
    const swRow = ([v, x, y]) => '<div class="jl-drow"><div class="jl-dpart"><b>' + esc(partName(v)) + '</b><br><span class="ga-note">number ' + v.toString(16).toUpperCase() + ' · ' +
      where(v) + '</span></div>' +
      '<span class="jl-big" style="background:#' + x + ';color:' + ink(x) + '">#' + x.toUpperCase() + '<br><small>left</small></span><span class="jl-arrow">→</span>' +
      '<span class="jl-big" style="background:#' + y + ';color:' + ink(y) + '">#' + y.toUpperCase() + '<br><small>middle</small></span>' +
      '<span class="jl-pair" title="the two side by side, touching"><i style="background:#' + x + '"></i><i style="background:#' + y + '"></i></span>' +
      '<span class="ga-note">' + step(x, y) + '</span></div>';
    const total = G.lib.suggestions.length, pos = si == null ? '' : ' · ' + (si + 1) + ' of ' + total;
    dlg.innerHTML = '<div class="ga-modal"><div class="ga-mhead"><b>Merge ' + esc(a.team + ' ' + a.name) + (a.name !== b.name ? ' and ' + esc(b.name) : '') + pos + '</b><button type="button" class="ghost-btn" id="jl-x">✕</button></div>' +
      '<p class="ga-note">' + d.n + ' of 112 PC colours differ' + (d.max <= 12 ? ', and by very little: at most ' + d.max + ' of 255 in any of red, green or blue (one cartridge shade step is 36), so they look the same. ' : '. ') + 'Keep one: every league that wears the other gets its colours (each keeps its own jersey name). Or keep both: they stay two jerseys and are not suggested again.</p>' +
      '<div class="ga-note jl-plabel">PC sprites (full colour) · <label class="jl-flashlbl"><input type="checkbox" id="jl-flash" checked> flash the changed pixels</label></div>' +
      '<div id="jl-poses"></div><div class="jl-sw">' + sw.slice(0, 24).map(swRow).join('') + (sw.length > 24 ? '<p class="ga-note">… and ' + (sw.length - 24) + ' more</p>' : '') + '</div>' +
      '<div class="ga-tools"><button type="button" class="jl-btn" id="jl-ka">Keep ' + esc(a.wears.map((w) => year(w.leagueName)).filter((v, k, z) => z.indexOf(v) === k).join(', ')) + ' (left)</button>' +
      '<button type="button" class="jl-btn" id="jl-kb">Keep ' + esc(b.wears.map((w) => year(w.leagueName)).filter((v, k, z) => z.indexOf(v) === k).join(', ')) + ' (middle)</button>' +
      '<button type="button" class="ghost-btn" id="jl-both">Keep both</button>' + (si != null && si + 1 < total ? '<button type="button" class="ghost-btn" id="jl-next">Skip ▶</button>' : '') + '</div><p class="ga-note" id="jl-msg"></p></div>';
    // (one row of three pictures a pose: left, middle, and the middle faded with the changed pixels magenta)
    const box = $('jl-poses');
    if (!pcOk) box.innerHTML = '<p class="ga-note">No pictures: they are NHL 95 PC\'s own sprites in its own colours. Open your NHL 95 PC game folder on PC jerseys, or run Studio with node server.js and NHL 95 PC in roms/.</p>';
    const shown = new Set();
    for (const k of pcOk ? poses : []) {
      const c = pixelCounts(k), on = [...mark].filter((v) => c.get(v)), px = on.reduce((s, v) => s + c.get(v), 0), adds = on.filter((v) => !shown.has(v));
      on.forEach((v) => shown.add(v));
      box.insertAdjacentHTML('beforeend', '<div class="ga-note jl-plabel">' + poseName(k) + ': ' + (px ? px + ' changed pixel' + (px > 1 ? 's' : '') + (k === ANTHEM ? '' : ', added for ' + esc(adds.map(partName).join(', ')) + ' (not on the anthem skater)') : 'none of the changed colours are drawn here') + '</div>');
      const row = document.createElement('div'); row.className = 'jl-mrow'; box.appendChild(row);
      const col = (cv, cap) => { const d = document.createElement('div'); d.className = 'jl-mcol'; d.appendChild(cv); d.insertAdjacentHTML('beforeend', '<div>' + cap + '</div>'); row.appendChild(d); };
      const flashing = (j) => { const w = document.createElement('div'); w.className = 'jl-flashw'; w.appendChild(pcSprite(j, 6, { pose: k })); const t = pcSprite(j, 6, { pose: k, mark, only: true }); t.classList.add('jl-flash'); w.appendChild(t); return w; };
      col(flashing(a), chips(a)); col(flashing(b), chips(b)); col(pcSprite(b, 6, { pose: k, mark, dim: true }), '<span class="jl-chip jl-mag">where they differ</span>');
    }
    $('jl-flash').onchange = (e) => box.classList.toggle('jl-noflash', !e.target.checked);
    $('jl-x').onclick = () => { dlg.hidden = true; };
    if ($('jl-next')) $('jl-next').onclick = () => mergePage(si + 1);
    $('jl-both').onclick = () => { const k = keepBoth(); k.add(a.id + '|' + b.id); localStorage.setItem(KEEP, JSON.stringify([...k])); nextAfter(si); };
    $('jl-ka').onclick = () => apply(a.id, b.id, si);
    $('jl-kb').onclick = () => apply(b.id, a.id, si);
  }
  /** after a merge or Keep both (Abdul 2026-12-23: "it should pop up the next conflict rather than just close the window"):
   *  the page drawn again, then the suggestion now where this one was (the next; the first after a hand merge), or closed
   *  when none is left */
  async function nextAfter(si) {
    $('jl-dlg').hidden = true;
    await render();
    const n = G.lib.suggestions.length;
    if (n) mergePage(Math.min(si == null ? 0 : si, n - 1));
  }
  async function apply(winner, loser, si) {
    const edits = J.mergeEdits(G.lib, winner, loser, G.leagues), msg = $('jl-msg'), bad = [];
    const done = new Set();
    for (const e of edits) {
      const lg = G.leagues.find((l) => l.id === e.league);
      if (lg.open) { S().L.raw.set(e.path, e.text); continue; }
      // (an NHL 94 season: its PC jerseys only, one file for both its leagues, in NHL 94's letters)
      if (lg.nhl94 && e.path !== 'pcjerseys.csv') continue;
      const key = (lg.nhl94 || lg.id) + '/' + e.path; if (done.has(key)) { lg.files[e.path] = e.text; continue; }
      try {
        const r = lg.nhl94
          ? await fetch('api/league/jersey-sets/file?id=' + encodeURIComponent(lg.nhl94) + '&path=pcjerseys.csv', { method: 'POST', body: recode(e.text, TODAY_AS_NHL94) })
          : await fetch('api/league/demos/' + encodeURIComponent(lg.id) + '/file?path=' + encodeURIComponent(e.path), { method: 'POST', body: e.text });
        if (!r.ok) throw new Error(await r.text());
        lg.files[e.path] = e.text; done.add(key);
      } catch (err) { bad.push(lg.name); }
    }
    if (edits.some((e) => G.leagues.find((l) => l.id === e.league).open) && window.JedLeague.changed) window.JedLeague.changed();
    if (bad.length) { msg.textContent = 'Not written (open that league and merge there, or run Studio with node server.js): ' + bad.join(', '); return; }
    await nextAfter(si);
  }

  // ---- add another season's jersey to the open league: the next alternate, named with its year ------------------------
  function addToLeague(j) {
    const L = S().L; if (!L) return;
    const pj = txt(L.raw.get('pcjerseys.csv')), cl = txt(L.raw.get('colours.csv'));
    const used = new Set(J.jerseysOf({ 'pcjerseys.csv': pj, 'colours.csv': cl }).filter((x) => x.team === j.team).map((x) => x.side));
    let k = 1; while (used.has('alt' + k)) k++;
    const side = 'alt' + k, w = j.wears[j.wears.length - 1], name = w.name + ' ' + year(w.leagueName);
    const add = (text, line) => text.replace(/\s*$/, '') + '\n' + line + '\n';
    L.raw.set('pcjerseys.csv', add(pj, [j.team, side, j.record, j.pc.join(' ')].join(',')));
    if (cl) {
      const h = cl.split(/\r?\n/)[0].split(',').map((x) => x.trim()), r = h.map((c) => ({ team: j.team, palette: side, colours: j.gen, name }[c] || ''));
      L.raw.set('colours.csv', add(cl, r.join(',')));
    }
    if (window.JedLeague.changed) window.JedLeague.changed();
    render();
  }

  document.addEventListener('jed:tab', (e) => { if (e.detail.to === 'tab-jlib') render(); });
  window.JedJerseyLibrary = { render };
}());
