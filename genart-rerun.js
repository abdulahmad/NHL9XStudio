/* Generated art: "Re-run all Auto" (Abdul 2026-12-13). Each picture the page makes is Auto (the default method), Edited
 * (picked or painted by hand) or a Fallback (made from a substitute). The league keeps a record of each one (lib/genart-records.js,
 * art/generated.csv): its state and fingerprints of its sources and of the code that made it. The button:
 *   Auto pictures are made again with the current default method;
 *   fallbacks whose source or maker changed since they were made are looked at again;
 *   other fallbacks, and pictures made before records were kept, are listed with "Re-evaluate these fallbacks too";
 *   edited pictures are skipped, with a "Source changed, needs a look" badge where their source changed;
 *   remaking edited pictures too is a separate choice, with a warning that names the count and the count typed to confirm;
 *   nothing is saved before the counts and before / after pictures are shown, with Cancel.
 * The pictures: a team's centre ice (art/ice/full and art/ice/realistic, made by the Centre ice tab's automatic converter,
 * public/gen-ice-import.js makeAuto), a jersey's centre ice repaint (art/ice/jersey/maps.csv) and a jersey's face-off crest
 * (art/logos/faceoff/). The last two are drawn by the ROM build from the picks: re-running them brings their records up to
 * date, and remaking an edited one takes its pick away. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const R = window.NhlGenArtRecords, NL = window.NhlLeague;
  const GA = () => window.JedGenArt, GI = () => window.JedGenIce, IM = () => window.NhlGenIceImport, M = () => window.NhlIceJerseyMap;
  const L = () => window.JedLeague && window.JedLeague.state && window.JedLeague.state.L;
  const raw = (p) => { const l = L(); return l && l.raw.get(p); };
  const bytes = (p) => { const v = p && raw(p); return v == null ? null : typeof v === 'string' ? v : v; };
  const MAKERS = { icepic: ['lib/genesis-centre-ice-auto.js', 'lib/genesis-centre-ice-v2.js', 'lib/genesis-centre-ice.js', 'public/gen-ice-import.js'],
    ice: ['lib/ice-jersey-map.js'], crest: ['lib/crest-engine.js'] };
  const KIND_NAME = { icepic: 'Centre ice picture', ice: 'Centre ice, per jersey', crest: 'Face-off crest' };
  const S = { code: null, codeP: null, run: null };

  // ---- the code's fingerprints (each maker's own files, as this Studio serves them) -----------------------------------------
  function code() {
    if (S.codeP) return S.codeP;
    S.codeP = Promise.all(Object.entries(MAKERS).map(async ([k, files]) => {
      const texts = await Promise.all(files.map((f) => fetch(f.replace(/^public\//, '')).then((r) => (r.ok ? r.text() : '')).catch(() => '')));
      return [k, texts.some((t) => t) ? R.hash(...texts) : ''];
    })).then((es) => { S.code = Object.fromEntries(es); return S.code; });
    return S.codeP;
  }

  // ---- the records --------------------------------------------------------------------------------------------------------
  function records() { const v = raw(R.PATH); return R.parse(typeof v === 'string' ? v : v ? new TextDecoder().decode(v) : ''); }
  function saveRecords(recs) { const l = L(); if (!l) return; if (recs.size) l.raw.set(R.PATH, R.format(recs)); else l.raw.delete(R.PATH); }

  // ---- the pictures and their sources now ---------------------------------------------------------------------------------
  const KINDS = ['full', 'realistic', 'turned', ''];
  function icepicItem(team) {
    const src = IM() && IM().sourcesOf(L(), team); if (!src) return null;
    const rec = records().get('icepic|' + team), has = !!raw('art/ice/full/' + team + '.png');
    return { kind: 'icepic', key: team, team, state: rec ? rec.state : has ? 'fb' : 'auto', source: R.hash(bytes(src.logo), bytes(src.text), src.words.join(' '), src.ice),
      code: (S.code || {}).icepic || '', label: team + ' centre ice' };
  }
  function iceItem(j) {
    if (!GI()) return null;
    const home = GI().words(j.team, 'home'), jw = GI().words(j.team, j.side); if (!home || !jw) return null;
    const pics = KINDS.map((k) => GI().pathOf(j.team, k)).filter((p, i, a) => p && a.indexOf(p) === i);
    if (!pics.length) return null;
    const pick = GI().picks().get(j.team + ' ' + j.side);
    return { kind: 'ice', key: j.team + ' ' + j.side, j, state: pick ? 'edit' : j.side === 'home' ? 'auto' : 'fb',
      source: R.hash(...pics.map(bytes), home.join(' '), jw.join(' ')), code: (S.code || {}).ice || '', label: j.team + ' ' + j.name + ' centre ice' };
  }
  function crestItem(j) {
    const ga = GA(); if (!ga) return null;
    const lp = ga.logoPath(j); if (!lp) return null;
    const edited = ga.isManual(j) || ga.picks().has(j.team + ' ' + j.side);
    return { kind: 'crest', key: j.team + ' ' + j.side, j, state: edited ? 'edit' : 'auto',
      source: R.hash(bytes(lp), ga.crestPal(j).map((c) => c.join('.')).join(' '), ga.isManual(j) ? 'manual' : ''), code: (S.code || {}).crest || '', label: j.team + ' ' + j.name + ' face-off crest' };
  }
  function itemOf(kind, x) {
    if (kind === 'icepic') return icepicItem(typeof x === 'string' ? x : x.team);
    if (kind === 'ice') return iceItem(x);
    return crestItem(x);
  }
  function items() {
    const js = GA() ? GA().jerseys() : [], out = [];
    for (const t of [...new Set(js.map((j) => j.team))]) { const it = icepicItem(t); if (it) out.push(it); }
    for (const j of js) { const a = iceItem(j), b = crestItem(j); if (a) out.push(a); if (b) out.push(b); }
    return out;
  }

  // ---- what the other pages call: a record when a picture is made or picked, a badge on an edited one whose source changed --
  /** kind: icepic (x: team), ice or crest (x: a jersey); state: auto, edit (edited also reads as edit) or fb */
  function note(kind, x, state) {
    if (!L()) return;
    const write = () => {
      const it = itemOf(kind, x); if (!it) return;
      let st = state === 'edited' ? 'edit' : state;
      if (kind !== 'icepic' && st === 'auto') st = it.state;   // (a jersey's pick taken away: Auto for the home jersey, else a fallback)
      const recs = records(); recs.set(R.idOf(it), R.record(it, st)); saveRecords(recs);
    };
    if (S.code) write(); else code().then(write);
  }
  /** the badge for an edited picture whose source changed since its record ('' otherwise) */
  function flag(kind, x) {
    if (!L()) return '';
    const it = itemOf(kind, x); if (!it || it.state !== 'edit') return '';
    const rec = records().get(R.idOf(it));
    return rec && rec.source && rec.source !== it.source ? ' <span class="ga-badge ga-look" title="The pictures or colours this was made from changed since it was edited">Source changed, needs a look</span>' : '';
  }

  // ---- the button's dialog ------------------------------------------------------------------------------------------------
  const byKind = (list) => Object.keys(KIND_NAME).map((k) => [k, list.filter((x) => x.item.kind === k).length]).filter((e) => e[1]).map(([k, n]) => n + ' ' + KIND_NAME[k].toLowerCase()).join(', ');
  const names = (list) => list.map((x) => esc(x.item.label) + (x.why === 'no record yet' ? ' <i>(made before records)</i>' : '')).join(', ');
  async function open() {
    const dlg = $('ga-dlg'); if (!dlg || !L()) return;
    dlg.hidden = false;
    dlg.innerHTML = '<div class="ga-modal"><div class="ga-mhead"><b>Re-run all Auto</b><button type="button" class="ghost-btn" id="ga-x">✕</button></div><p class="ga-note">Looking at every picture…</p></div>';
    $('ga-x').onclick = close;
    await code();
    const its = items(), recs = records(), p = R.plan(its, recs, {}), c = R.counts(p);
    const auto = p.filter((x) => x.act === 'remake' && x.item.state === 'auto'), fbc = p.filter((x) => x.act === 'remake' && x.item.state === 'fb');
    const ask = p.filter((x) => x.act === 'ask'), skip = p.filter((x) => x.act === 'skip'), look = skip.filter((x) => x.changed);
    S.run = { its, recs };
    dlg.innerHTML = '<div class="ga-modal ga-rerun"><div class="ga-mhead"><b>Re-run all Auto</b><button type="button" class="ghost-btn" id="ga-x">✕</button></div>' +
      '<ul class="ga-rlist">' +
      '<li><b>' + c.auto + '</b> Auto ' + (c.auto === 1 ? 'picture' : 'pictures') + ': made again with the current default method' + (auto.length ? ' (' + byKind(auto) + ')' : '') + '.</li>' +
      '<li><b>' + fbc.length + '</b> ' + (fbc.length === 1 ? 'fallback' : 'fallbacks') + ' whose source or maker changed: looked at again' + (fbc.length ? ': ' + names(fbc) : '') + '.</li>' +
      (ask.length ? '<li><label class="check"><input type="checkbox" id="ga-rfb"> Re-evaluate these fallbacks too (' + ask.length + ')</label><details><summary>Which ones</summary><p class="ga-note">' + names(ask) + '</p></details></li>' : '') +
      '<li><b>' + skip.length + '</b> edited ' + (skip.length === 1 ? 'picture stays' : 'pictures stay') + ' as ' + (skip.length === 1 ? 'it is' : 'they are') + (look.length ? '; ' + look.length + ' of them get a "Source changed, needs a look" badge: ' + names(look) : '') + '.</li>' +
      '</ul>' +
      (skip.length ? '<details class="ga-rforce"><summary>Remake edited pictures too</summary><label class="check"><input type="checkbox" id="ga-redit"> Remake all ' + skip.length + ' edited pictures with the default method</label>' +
        '<div id="ga-rwarn" class="ga-warn" hidden><b>This throws away ' + skip.length + ' hand ' + (skip.length === 1 ? 'edit' : 'edits') + '</b> (picks and hand-painted pictures). After you save they can\'t be brought back, so export any you want to keep first.' +
        '<br><label>Type ' + skip.length + ' to confirm <input type="text" id="ga-rcount" size="5" autocomplete="off"></label></div></details>' : '') +
      '<p class="ga-note">Nothing is saved yet: the next step shows what changes, with before and after pictures.</p>' +
      '<div class="ga-rbtns"><button type="button" class="primary-btn" id="ga-rgo">Make the pictures</button> <button type="button" class="ghost-btn" id="ga-rcancel">Cancel</button></div></div>';
    $('ga-x').onclick = $('ga-rcancel').onclick = close;
    const ed = $('ga-redit');
    if (ed) ed.onchange = () => { $('ga-rwarn').hidden = !ed.checked; };
    $('ga-rgo').onclick = () => {
      const forced = !!(ed && ed.checked);
      if (forced && String(($('ga-rcount') || {}).value || '').trim() !== String(skip.length)) { $('ga-rcount').focus(); $('ga-rwarn').classList.add('ga-shake'); return; }
      make({ fallbacks: !!($('ga-rfb') && $('ga-rfb').checked), edited: forced });
    };
  }
  function close() { const d = $('ga-dlg'); if (d) d.hidden = true; S.run = null; }

  // makes everything in memory: { item, before, after (PNG bytes per path), records } -> the review
  async function make(opts) {
    const dlg = $('ga-dlg'), run = S.run; if (!run) return;
    const p = R.plan(run.its, run.recs, opts).filter((x) => x.act === 'remake');
    const out = [];
    let k = 0;
    for (const x of p) {
      k++;
      if (x.item.kind === 'icepic') {
        dlg.querySelector('.ga-rbtns').innerHTML = '<span class="ga-note">Making ' + esc(x.item.team) + ' centre ice (' + k + ' of ' + p.length + ')…</span>';
        let r = null; try { r = await IM().makeAuto(L(), x.item.team); } catch (err) { console.warn('re-run', x.item.team, err); }
        if (!r || (!r.full && !r.realistic)) { out.push({ x, fail: true }); continue; }
        const files = {};
        for (const [kind, png] of [['full', r.full], ['realistic', r.realistic]]) if (png) files['art/ice/' + kind + '/' + x.item.team + '.png'] = png;
        out.push({ x, files, state: r.fb ? 'fb' : 'auto', lock: r.lock });
      } else out.push({ x, state: x.item.state === 'edit' ? (x.item.kind === 'ice' && x.item.j.side !== 'home' ? 'fb' : 'auto') : x.item.state });
    }
    review(out, opts);
  }
  const same = (a, b) => { if (a == null || b == null) return a === b; if (typeof a === 'string' || typeof b === 'string') return a === b; if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  const urlOf = (v) => (v && typeof v !== 'string' ? URL.createObjectURL(new Blob([v], { type: 'image/png' })) : '');
  function review(out, opts) {
    const dlg = $('ga-dlg');
    const pics = [];
    for (const o of out) if (o.files) for (const [path, png] of Object.entries(o.files)) if (!same(raw(path), png)) pics.push({ o, path, before: raw(path), after: png });
    const dropped = out.filter((o) => !o.files && o.x.item.state === 'edit'), fails = out.filter((o) => o.fail);
    const kept = out.length - fails.length;
    dlg.innerHTML = '<div class="ga-modal ga-rerun"><div class="ga-mhead"><b>Re-run all Auto: check before saving</b><button type="button" class="ghost-btn" id="ga-x">✕</button></div>' +
      '<ul class="ga-rlist"><li><b>' + pics.length + '</b> ' + (pics.length === 1 ? 'picture changes' : 'pictures change') + (pics.length ? ' (below: before, then after)' : '') + '.</li>' +
      (dropped.length ? '<li><b>' + dropped.length + '</b> hand ' + (dropped.length === 1 ? 'edit is' : 'edits are') + ' taken away: ' + dropped.map((o) => esc(o.x.item.label)).join(', ') + '.</li>' : '') +
      '<li><b>' + kept + '</b> ' + (kept === 1 ? 'record is' : 'records are') + ' brought up to date (the build draws the jersey repaints and crests from these).</li>' +
      (fails.length ? '<li class="warn"><b>' + fails.length + '</b> could not be made and stay as they are: ' + fails.map((o) => esc(o.x.item.label)).join(', ') + '.</li>' : '') + '</ul>' +
      '<div class="ga-rpics" id="ga-rpics"></div>' +
      '<div class="ga-rbtns"><button type="button" class="primary-btn" id="ga-rsave">Save</button> <button type="button" class="ghost-btn" id="ga-rcancel">Cancel</button></div></div>';
    const box = $('ga-rpics');
    for (const q of pics) {
      const f = document.createElement('figure'); f.className = 'ga-rpic';
      f.innerHTML = '<figcaption>' + esc(q.path.replace(/^art\/ice\//, '')) + '</figcaption>' + (q.before ? '<img alt="before" src="' + urlOf(q.before) + '">' : '<span class="ga-note">none before</span>') + '<span class="ga-arrow">→</span><img alt="after" src="' + urlOf(q.after) + '">';
      for (const im of f.querySelectorAll('img')) im.onload = () => { im.style.width = im.naturalWidth * 2 + 'px'; };
      box.appendChild(f);
    }
    $('ga-x').onclick = $('ga-rcancel').onclick = close;
    $('ga-rsave').onclick = () => save(out.filter((o) => !o.fail), opts);
  }
  function save(out) {
    const l = L(); if (!l) return;
    const recs = records();
    for (const o of out) {
      const it = o.x.item;
      if (o.files) {
        for (const [path, png] of Object.entries(o.files)) NL.setArt(l, path, png);
        NL.setIni(l, 'centre_ice_' + it.team + '_auto', o.lock || ''); NL.setIni(l, 'centre_ice_' + it.team + '_style', 'recommended');
      }
      if (it.state === 'edit' && it.kind === 'ice') {
        const p = GI().picks(); p.delete(it.key); if (p.size) l.raw.set(M().PATH, M().format(p)); else l.raw.delete(M().PATH);
      }
      if (it.state === 'edit' && it.kind === 'crest') {
        const ga = GA(), p = ga.picks(); p.delete(it.key);
        const txt = 'team,jersey,method,rink\n' + [...p.values()].map((r) => [r.team, r.jersey, r.method, r.rink].join(',')).join('\n') + '\n';
        if (p.size) l.raw.set('art/logos/faceoff/picks.csv', txt); else l.raw.delete('art/logos/faceoff/picks.csv');
        if (ga.isManual(it.j)) l.raw.delete(ga.manualPath(it.j));
      }
    }
    // (the records from the pictures as saved: an icepic's source is what it was made from, a jersey's after the pictures changed)
    for (const o of out) { const it = itemOf(o.x.item.kind, o.x.item.kind === 'icepic' ? o.x.item.team : o.x.item.j); if (it) recs.set(R.idOf(it), R.record(it, o.state)); }
    saveRecords(recs);
    close();
    if (window.JedShared && window.JedShared.status) window.JedShared.status('Re-run all Auto: ' + out.length + ' saved');
    if (GA()) GA().touched();
  }

  document.addEventListener('click', (e) => { if (e.target && e.target.id === 'ga-rerun') open(); });
  if (R) code();
  window.JedGenRerun = { note, flag, open, items, records };
}());
