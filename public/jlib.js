/* Jersey library (League editor tab, Abdul 2026-12-13): every jersey of every league once (lib/jersey-library.js), the
 * seasons (leagues) that wear it, merges and "Add to this league".
 *  - Copies (exact, or apart only by rounding nobody can see) are one jersey by themselves.
 *  - "⚠ N jerseys to merge": same team and name but different colours. The merge page shows both on the anthem skater (with
 *    the crest) and the differences in magenta: keep one (every league that wears the other gets its colours) or keep both.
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
    return G.demos;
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
  function diffSprite(a, b, scale) {
    const ca = sprite(a, 1), cb = sprite(b, 1), c = document.createElement('canvas'); c.className = 'jl-spr'; c.width = cb.width; c.height = cb.height;
    c.style.width = cb.width * scale + 'px'; c.style.height = cb.height * scale + 'px';
    const x = c.getContext('2d'), da = ca.getContext('2d').getImageData(0, 0, ca.width, ca.height).data, im = cb.getContext('2d').getImageData(0, 0, cb.width, cb.height);
    for (let q = 0; q < im.data.length; q += 4) if (im.data[q + 3] && (da[q] !== im.data[q] || da[q + 1] !== im.data[q + 1] || da[q + 2] !== im.data[q + 2])) { im.data[q] = 255; im.data[q + 1] = 0; im.data[q + 2] = 255; }
    x.putImageData(im, 0, 0); return c;
  }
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
    c.className = 'jl-card' + (own ? ' own' : ''); c.draggable = true; c.dataset.id = j.id;
    c.appendChild(sprite(j, 3));
    c.insertAdjacentHTML('beforeend', '<div><b>' + esc(j.name) + '</b></div><div>' + chips(j) + '</div>' +
      (S().L ? (own ? '<span class="jl-btn own">✓ In this league</span>' : '<button type="button" class="jl-btn" data-add="' + esc(j.id) + '">+ Add to this league</button>') : ''));
    c.ondragstart = (e) => { G.drag = j.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', j.id); };
    c.ondragover = (e) => { const d = G.lib.jerseys.find((x) => x.id === G.drag); if (d && d.id !== j.id && d.team === j.team) { e.preventDefault(); c.classList.add('drop'); } };
    c.ondragleave = () => c.classList.remove('drop');
    c.ondrop = (e) => { e.preventDefault(); c.classList.remove('drop'); if (G.drag && G.drag !== j.id) mergeDialog(G.drag, j.id); };
    const add = c.querySelector('[data-add]'); if (add) add.onclick = () => addToLeague(j);
    return c;
  }

  // ---- merging ----------------------------------------------------------------------------------------------------------
  function mergePage(i) { const s = G.lib.suggestions[i]; if (s) mergeDialog(s.a, s.b, i); }
  function mergeDialog(aId, bId, si) {
    const a = G.lib.jerseys.find((x) => x.id === aId), b = G.lib.jerseys.find((x) => x.id === bId); if (!a || !b) return;
    const d = J.diff(a, b), dlg = $('jl-dlg'); dlg.hidden = false;
    const sw = a.pc.map((h, i) => [h, b.pc[i]]).filter(([x, y]) => x.toUpperCase() !== y.toUpperCase());
    const total = G.lib.suggestions.length, pos = si == null ? '' : ' · ' + (si + 1) + ' of ' + total;
    dlg.innerHTML = '<div class="ga-modal"><div class="ga-mhead"><b>Merge ' + esc(a.team + ' ' + a.name) + (a.name !== b.name ? ' and ' + esc(b.name) : '') + pos + '</b><button type="button" class="ghost-btn" id="jl-x">✕</button></div>' +
      '<p class="ga-note">' + d.n + ' of 112 PC colours differ. Keep one: every league that wears the other gets its colours (each keeps its own jersey name). Or keep both: they stay two jerseys and are not suggested again.</p>' +
      '<div class="jl-mrow" id="jl-mrow"></div><div class="jl-sw">' + sw.slice(0, 24).map(([x, y]) => '<span class="jl-chip"><i style="background:#' + x + '"></i>→<i style="background:#' + y + '"></i></span>').join('') + '</div>' +
      '<div class="ga-tools"><button type="button" class="jl-btn" id="jl-ka">Keep ' + esc(a.wears.map((w) => year(w.leagueName)).filter((v, k, z) => z.indexOf(v) === k).join(', ')) + ' (left)</button>' +
      '<button type="button" class="jl-btn" id="jl-kb">Keep ' + esc(b.wears.map((w) => year(w.leagueName)).filter((v, k, z) => z.indexOf(v) === k).join(', ')) + ' (middle)</button>' +
      '<button type="button" class="ghost-btn" id="jl-both">Keep both</button>' + (si != null && si + 1 < total ? '<button type="button" class="ghost-btn" id="jl-next">Skip ▶</button>' : '') + '</div><p class="ga-note" id="jl-msg"></p></div>';
    const row = $('jl-mrow');
    const col = (cv, cap) => { const c = document.createElement('div'); c.className = 'jl-mcol'; c.appendChild(cv); c.insertAdjacentHTML('beforeend', '<div>' + cap + '</div>'); row.appendChild(c); };
    col(sprite(a, 5), chips(a)); col(sprite(b, 5), chips(b)); col(diffSprite(a, b, 5), '<span class="jl-chip jl-mag">differences</span>');
    $('jl-x').onclick = () => { dlg.hidden = true; };
    if ($('jl-next')) $('jl-next').onclick = () => mergePage(si + 1);
    $('jl-both').onclick = () => { const k = keepBoth(); k.add(a.id + '|' + b.id); localStorage.setItem(KEEP, JSON.stringify([...k])); dlg.hidden = true; render(); };
    $('jl-ka').onclick = () => apply(a.id, b.id);
    $('jl-kb').onclick = () => apply(b.id, a.id);
  }
  async function apply(winner, loser) {
    const edits = J.mergeEdits(G.lib, winner, loser, G.leagues), msg = $('jl-msg'), bad = [];
    for (const e of edits) {
      const lg = G.leagues.find((l) => l.id === e.league);
      if (lg.open) { S().L.raw.set(e.path, e.text); continue; }
      try {
        const r = await fetch('api/league/demos/' + encodeURIComponent(lg.id) + '/file?path=' + encodeURIComponent(e.path), { method: 'POST', body: e.text });
        if (!r.ok) throw new Error(await r.text());
        lg.files[e.path] = e.text;
      } catch (err) { bad.push(lg.name); }
    }
    if (edits.some((e) => G.leagues.find((l) => l.id === e.league).open) && window.JedLeague.changed) window.JedLeague.changed();
    if (bad.length) { msg.textContent = 'Not written (open that league and merge there, or run Studio with node server.js): ' + bad.join(', '); return; }
    $('jl-dlg').hidden = true; render();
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
