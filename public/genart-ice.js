/* Generated art: centre ice per jersey (Abdul 2026-12-13). One design a team (drawn for its home jersey); every other jersey
 * repaints it in its own colours (lib/ice-jersey-map.js). Each jersey row shows that repaint; a click opens the picker: the
 * ways to repaint it side by side, a colour by colour editor, export / import PNG. "Every centre ice" shows them all at once.
 * The picks go in the league's art/ice/jersey/maps.csv; the ROM build and the native port read it. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const M = window.NhlIceJerseyMap, NL = window.NhlLeague, E = window.CrestEngine;
  const GA = () => window.JedGenArt;
  const L = () => window.JedLeague && window.JedLeague.state && window.JedLeague.state.L;
  const raw = (p) => { const l = L(); return l && l.raw.get(p); };
  const ICE = M.gen(0x0EEE);
  const KINDS = [['full', 'Realistic + text'], ['realistic', 'Realistic'], ['turned', 'Turned'], ['', 'Upright']];
  const OPTS = [['auto', 'Nearest colours', 'each colour becomes the jersey\'s closest one'], ['slot', 'Same places', 'each colour becomes the jersey\'s colour in the same place: the stripe stays the stripe'],
    ['light', 'By lightness', 'the crest\'s colours, dark to light, spread over the jersey\'s']];
  const S = { kind: null, pics: new Map(), dlg: null };

  // ---- the design: the picture the build reads for this team (LEAGUE_CREST=KIND: art/ice/KIND/TEAM.png, else art/ice/TEAM.png)
  const pathOf = (team, kind) => (kind && raw('art/ice/' + kind + '/' + team + '.png') ? 'art/ice/' + kind + '/' + team + '.png' : raw('art/ice/' + team + '.png') ? 'art/ice/' + team + '.png' : null);
  function kindsHere() {
    const l = L(); if (!l) return []; const keys = [...l.raw.keys()];
    return KINDS.filter(([k]) => keys.some((p) => (k ? p.startsWith('art/ice/' + k + '/') && /\.png$/.test(p) : /^art\/ice\/[^/]+\.png$/.test(p))));
  }
  function kind() { const ks = kindsHere(); if (S.kind == null || !ks.some((k) => k[0] === S.kind)) S.kind = ks.length ? ks[0][0] : ''; return S.kind; }
  async function indexed(path) {
    if (!path) return null;
    const b0 = raw(path); if (!b0 || typeof b0 === 'string') return null;
    const key = path + ':' + b0.length; if (S.pics.has(key)) return S.pics.get(key);
    const d = await M.decode(b0);
    if (!d) { S.pics.set(key, null); return null; }
    const pic = Object.assign(d, { path }); S.pics.set(key, pic); return pic;
  }
  const design = (team) => indexed(pathOf(team, kind()));

  // ---- the jersey's words (colours.csv) and the picks ---------------------------------------------------------------
  function words(team, side) {
    const t = NL.table(L(), 'colours.csv'), h = t.header, r = t.rows.find((x) => x[h.indexOf('team')] === team && (x[h.indexOf('palette')] || '').trim() === side);
    const w = r ? String(r[h.indexOf('colours')] || '').trim().split(/\s+/).map((v) => parseInt(v, 16)) : [];
    return w.length >= 16 ? w.slice(0, 16) : null;
  }
  function picks() { const v = raw(M.PATH); return M.parse(typeof v === 'string' ? v : v ? new TextDecoder().decode(v) : ''); }
  function setPick(j, method, map) {
    const p = picks(), key = j.team + ' ' + j.side;
    if (method === 'auto' || !map) p.delete(key); else p.set(key, { team: j.team, jersey: j.side, method, map });
    if (p.size) L().raw.set(M.PATH, M.format(p)); else L().raw.delete(M.PATH);
    if (window.JedGenRerun) window.JedGenRerun.note('ice', j, method === 'auto' ? 'auto' : 'edited');
    if (window.JedLeague && window.JedLeague.changed) window.JedLeague.changed();
  }
  /** the jersey's centre ice: { pic, home, jw, method, map, state } (null: the team has no centre ice picture or colours) */
  async function look(j) {
    const pic = await design(j.team), home = words(j.team, 'home'), jw = words(j.team, j.side); if (!pic || !home || !jw) return null;
    const p = picks().get(j.team + ' ' + j.side), method = p ? p.method : 'auto', used = M.usedOf(pic);
    const map = p ? p.map : M.auto(home, jw);
    return { pic, home, jw, used, method, map, state: p ? 'edit' : j.side === 'home' ? 'auto' : 'fb', dE: M.dE(map, home, jw, used) };
  }
  function canvas(lk, map, z) {
    const c = document.createElement('canvas'); c.width = lk.pic.w * z; c.height = lk.pic.h * z; c.className = 'ga-px ga-icecv';
    const t = document.createElement('canvas'); t.width = lk.pic.w; t.height = lk.pic.h;
    t.getContext('2d').putImageData(new ImageData(M.paint(lk.pic, map, lk.jw, E.RINK, ICE), lk.pic.w, lk.pic.h), 0, 0);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, c.width, c.height); return c;
  }
  const zoomOf = (pic, px) => Math.max(1, Math.floor(px / pic.w));
  const name = (m) => (OPTS.find((o) => o[0] === m) || [0, 'By hand'])[1];

  // ---- the table cell -----------------------------------------------------------------------------------------------
  async function cell(td, j) {
    const lk = await look(j);
    if (!lk) { td.innerHTML = '<span class="ga-note">none</span>'; return; }
    td.innerHTML = ''; td.appendChild(canvas(lk, lk.map, zoomOf(lk.pic, 96)));
    const B = GA().badge, RR = window.JedGenRerun, rr = RR ? RR.flag('ice', j) + (j.side === 'home' ? RR.flag('icepic', j.team) : '') : '';
    td.insertAdjacentHTML('beforeend', '<br>' + (lk.state === 'edit' ? B('edit', name(lk.method)) : lk.state === 'auto' ? B('auto', 'the design') : B('fb', 'home design, nearest colours')) + (rr || ''));
    td.classList.add('ga-click'); td.onclick = () => picker(j);
  }
  function header() {
    const ks = kindsHere(), k = kind();
    return 'Centre ice<br><span class="ga-icek">' + ks.map(([v, t]) => '<button type="button" data-icekind="' + v + '" aria-pressed="' + (v === k) + '">' + esc(t) + '</button>').join('') + '</span><br><button type="button" class="ghost-btn" id="ga-allice">Every centre ice</button>';
  }

  // ---- the picker ---------------------------------------------------------------------------------------------------
  async function picker(j) {
    const lk = await look(j); if (!lk) return;
    const dlg = $('ga-dlg'); dlg.hidden = false;
    const z = zoomOf(lk.pic, 260);
    const ed = { map: lk.map.slice(), pick: null };
    dlg.innerHTML = '<div class="ga-modal"><div class="ga-mhead"><b>' + esc(j.team + ' ' + j.name) + ' · Centre ice, cartridge (ROM) and native port</b><button type="button" class="ghost-btn" id="ga-x">✕</button></div>' +
      '<p class="ga-note">One centre ice design for the team, drawn for its home jersey. With this jersey on, the game draws the same picture in this jersey\'s colours: pick how each colour is swapped, or set it colour by colour. Only the colours change, never the picture. ' +
      'The red line\'s rink cells keep the rink\'s colours. dE is how far the colours move from the design (under 6 is hard to see). Each ROM size snaps the colours to its own jersey palette, as for the crests.</p>' +
      '<div class="ga-opts" id="ga-iopts"></div><div class="ga-edrow"><div><div class="ga-lbl">This jersey, as picked (big)</div><span id="ga-ibig"></span></div><div><div class="ga-lbl">Colour by colour</div><div id="ga-imap" class="ga-imap"></div>' +
      '<div class="ga-tools"><button type="button" class="ghost-btn" id="ga-iexp">Export PNG</button><button type="button" class="ghost-btn" id="ga-iimp">Import PNG…</button><input type="file" id="ga-ifile" accept="image/png" hidden>' +
      '<button type="button" class="ghost-btn" id="ga-ikeep">Use these colours</button></div>' +
      '<div class="ga-note">Click a design colour, then the jersey colour it should become. Import: a picture of this centre ice, the same size, repainted in any editor; each design colour takes the jersey colour closest to what you painted over it. Edited picks stay as they are: Re-run all Auto skips them.</div></div></div></div>';
    $('ga-x').onclick = () => { dlg.hidden = true; GA().render(); };
    const box = $('ga-iopts');
    const card = (lbl, map, sel, onclick, jw) => {
      const d = document.createElement('div'); d.className = 'ga-opt' + (sel ? ' sel' : '');
      d.appendChild(canvas(jw ? Object.assign({}, lk, { jw }) : lk, map, zoomOf(lk.pic, 200)));
      d.insertAdjacentHTML('beforeend', '<div>' + lbl + (sel ? ' ●' : '') + '</div>'); if (onclick) d.onclick = onclick; box.appendChild(d);
    };
    if (j.side !== 'home') card('The design (home jersey)', M.slot(), false, null, lk.home);
    for (const [m, t, about] of OPTS) {
      const map = M.of(m, lk.home, lk.jw, lk.used);
      card('<b>' + esc(t) + '</b>' + (m === 'auto' ? ' <i>automatic</i>' : '') + '<br><span class="ga-note">' + esc(about) + '</span><br>dE ' + M.dE(map, lk.home, lk.jw, lk.used).toFixed(1), map, lk.method === m, () => { setPick(j, m, m === 'auto' ? null : map); picker(j); });
    }
    if (lk.method === 'edit') card('<b>By hand</b> (yours)<br>dE ' + lk.dE.toFixed(1), lk.map, true, null);
    const big = () => { const b = $('ga-ibig'); b.innerHTML = ''; b.appendChild(canvas(lk, ed.map, z)); };
    const swatch = (c) => 'background:rgb(' + c.join(',') + ')';
    const mapRows = () => {
      const H = lk.home.map(M.gen), J = lk.jw.map(M.gen), box2 = $('ga-imap');
      box2.innerHTML = M.SLOTS.filter((k) => lk.used.has(k)).map((k) => '<div class="ga-imrow' + (ed.pick === k ? ' sel' : '') + '" data-k="' + k + '"><i style="' + swatch(H[k]) + '"></i> → <i style="' + swatch(J[ed.map[k]]) + '"></i>' +
        (ed.pick === k ? '<span class="ga-pal">' + M.SLOTS.map((q) => '<button type="button" data-q="' + q + '" title="jersey colour ' + q + '" style="' + swatch(J[q]) + '"' + (q === ed.map[k] ? ' aria-pressed="true"' : '') + '></button>').join('') + '</span>' : '') + '</div>').join('');
      for (const r of box2.querySelectorAll('.ga-imrow')) r.onclick = (e) => {
        const k = +r.dataset.k, q = e.target.dataset && e.target.dataset.q;
        if (q) { ed.map[k] = +q; ed.pick = null; big(); } else ed.pick = ed.pick === k ? null : k;
        mapRows();
      };
    };
    big(); mapRows();
    $('ga-ikeep').onclick = () => { setPick(j, 'edit', ed.map.slice()); picker(j); };
    $('ga-iexp').onclick = () => {
      const c = canvas(lk, ed.map, 1); c.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = j.team + '_' + j.side + '_centre_ice.png'; a.click(); });
    };
    $('ga-iimp').onclick = () => $('ga-ifile').click();
    $('ga-ifile').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return; const bm = await createImageBitmap(f);
      if (bm.width !== lk.pic.w || bm.height !== lk.pic.h) { alert('The picture is ' + bm.width + ' x ' + bm.height + '; this centre ice is ' + lk.pic.w + ' x ' + lk.pic.h + '. Export it first, repaint that file, then import it.'); return; }
      const c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; const g = c.getContext('2d'); g.drawImage(bm, 0, 0);
      ed.map = M.fromPicture(lk.pic, g.getImageData(0, 0, c.width, c.height).data, lk.jw); big(); mapRows();
    };
  }

  // ---- every centre ice at once (the league-wide view) ---------------------------------------------------------------
  async function all() {
    const dlg = $('ga-dlg'); dlg.hidden = false;
    dlg.innerHTML = '<div class="ga-modal"><div class="ga-mhead"><b>Every centre ice, every jersey · cartridge (ROM) and native port</b><button type="button" class="ghost-btn" id="ga-x">✕</button></div><p class="ga-note">Click one to open its picker.</p><div id="ga-allbox" class="ga-allice"></div></div>';
    $('ga-x').onclick = () => { dlg.hidden = true; GA().render(); };
    const box = $('ga-allbox'), byTeam = new Map();
    for (const j of GA().jerseys()) { if (!byTeam.has(j.team)) byTeam.set(j.team, []); byTeam.get(j.team).push(j); }
    for (const [team, js] of byTeam) {
      const row = document.createElement('div'); row.className = 'ga-allrow'; row.innerHTML = '<b>' + esc(team) + '</b>'; box.appendChild(row);
      for (const j of js) {
        const lk = await look(j); if (!lk) continue;
        const f = document.createElement('figure'); f.className = 'ga-allfig'; f.appendChild(canvas(lk, lk.map, zoomOf(lk.pic, 128)));
        f.insertAdjacentHTML('beforeend', '<figcaption>' + esc(j.name) + (lk.state === 'edit' ? ' · ✎' : '') + (lk.dE > 6 ? ' · <span class="warn">dE ' + lk.dE.toFixed(0) + '</span>' : '') + '</figcaption>');
        f.onclick = () => picker(j); row.appendChild(f);
      }
    }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-icekind]'); if (b) { S.kind = b.dataset.icekind; GA().render(); return; }
    if (e.target.id === 'ga-allice') all();
  });
  window.JedGenIce = { cell, header, look, picker, picks, design, words, kind, pathOf };
}());
