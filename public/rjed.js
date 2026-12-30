/* League jerseys tab: hand edits to a league's jerseys (a league folder, the Genesis native port's roster set format:
 * colours.csv, pcjerseys.csv). The league open on Teams & players (league.js) is edited alone, and its edits go back into
 * its files (openLeague, leagueEdits). Leagues opened here instead are exported as jerseyfixes.txt lines that a set's
 * scripts apply (px.XX=RRGGBB: NHL 95 PC colour number 0xXX exactly; gen.N=XXXX: the cartridge's colour N). Format, part names and
 * the PC <-> Genesis copies: lib/roster-jerseys.js.
 *
 * Works like the Jerseys tab (jed.js): pick a colour (a part, a shade, a crest cell, a Genesis colour) and edit it with the
 * sliders, hex or picker; with "Click paints" on, clicking the sprite, a crest cell or a part gives it the selected colour.
 * Edit switches between the PC palette and the Genesis one; View shows PC, Genesis or both. Every opened set's copy of a
 * jersey (same team, same colours as loaded) is one entry, tagged with the seasons it is worn, and edited in lock step.
 * The built-in sets' jerseys (1992-93 cartridge, 1992-93 Sega CD, 1993-94) come from the NHL 94 ROM and NHL 95 PC's records.
 * Previews: NHL 95 PC's sprites from the game folder opened on the Jerseys tab (JedShared: the art team's record with the
 * uniform numbers in the jersey's colours, as native/pcspr.c draws them) and the NHL 94 cartridge's skaters (lib/sheet.js)
 * with the jersey's palette row. Nothing is saved anywhere but the export. */
(function () {
  'use strict';
  const R = NhlRosterJerseys, J = NhlPcJersey, X = window.JedShared;
  /** PC -> Genesis takes the ROM mod's colour families (lib/pcs-fit.js) when the page has it */
  // (stripes 'dark': a black stripe / yoke one shade darker, 0222 / 0000 as EA's own (Abdul 2026-12-30))
  const FIT = () => (window.NhlPcsFit ? { fit: window.NhlPcsFit, stripes: 'dark' } : { stripes: 'dark' });
  const $ = (id) => document.getElementById(id);
  const G94 = { record: '94', boundsAt: 2, sprites: 384634, hotlist: 672968, palette: 366884 };
  const T = {
    sets: [], classic: [], segaOwn: new Set(), entries: [], entry: null, edits: new Map(), edit: 'pc', views: loadViews(), paintFlat: localStorage.getItem('nhl9x-rjed-paint') !== 'shaded' /* (Flat by default: Abdul 2026-12-11) */, flatSet: new Map(), flatMemo: new Map(),
    sel: { kind: 'part', part: 'body' }, hover: null, rom94: null, gen: null,
    frame: 'p369', undo: [], redo: [], cell: 0, style: new Map(), extra: new Map(), design: new Map()
  };
  /** the sprites shown (any of flat, pc, cart, gen; kept between visits) */
  function loadViews() {
    try { const v = JSON.parse(localStorage.getItem('nhl9x-rjed-views')); if (Array.isArray(v) && v.length) return new Set(v); } catch (e) { /* none kept */ }
    return new Set(['pc', 'cart', 'gen']);
  }
  const VIEW_ORDER = ['flat', 'pc', 'cart', 'gen'];
  // (opening in Flat: the Flat sprite is shown, so what you paint is drawn flat from the start)
  if (T.paintFlat) T.views.add('flat');
  /** the views that draw: Flat only while painting flat */
  const shownViews = () => VIEW_ORDER.filter((v) => T.views.has(v) && (v !== 'flat' || T.paintFlat));
  const rgb = (c) => 'rgb(' + c.map((v) => Math.round(v)).join(',') + ')';
  const hex = (c) => '#' + R.hex6(c).toLowerCase();
  const st = () => X.state;
  const cur = () => T.entries.find((e) => e.id === T.entry) || null;
  const first = (e) => e.members[0].jersey;
  /** an entry's colours now (its edits, or as loaded) */
  function now(e = cur()) { if (!T.edits.has(e.id)) T.edits.set(e.id, R.cloneColours(first(e))); return T.edits.get(e.id); }
  const orig = (e = cur()) => R.cloneColours(first(e));
  const edited = (e) => T.edits.has(e.id) && R.diffFields(orig(e), T.edits.get(e.id)) !== '';
  const paints = (e) => $('rset-paint').checked && !(e && (e.altKey || e.button === 2));
  // ---- the palette and the shading (lib/roster-jerseys.js shading, palette, recolour, restyle) ----
  const infoCache = new Map();
  /** how the entry's uniform is shaded and the colour each zone is painted from (worked out again when its colours change) */
  function infoOf(e = cur()) {
    const c = e && now(e); if (!c || !c.pc) return null;
    // (a jersey styled here keeps the colours it was painted from: reading them back from dark shades is not exact)
    const d = T.design.get(e.id);
    const zs = (d && d.zones) || R.zonesFor(c.pc);
    if (d && zs.every((z) => d.flats.has(z.id) && z.members.every(([v, k]) => R.hex6(R.shadeAs(d.flats.get(z.id), k, d.style)) === R.hex6(c.pc[v - R.FIRST])))) return { style: d.style, hand: false, flats: d.flats, zones: zs };
    if (d) T.design.delete(e.id);
    const k = c.pc.map(R.hex6).join('');
    let x = infoCache.get(e.id); if (!x || x.k !== k) { x = { k, info: R.shading(c.pc) }; infoCache.set(e.id, x); }
    return x.info;
  }
  /** the style the jersey is in: the one picked here, else the one it was made with (hand: an artist's own shades) */
  function styleOf(e = cur()) {
    if (T.style.has(e.id)) return T.style.get(e.id);
    const i = infoOf(e); return i ? Object.assign({}, i.style, { hand: i.hand }) : { mode: 'pc', depth: R.PC_DEPTH };
  }
  /** the style edits are shaded in: the jersey's, but darks stay dark (never the scripts' lit-up darks) */
  const editStyle = (e = cur()) => { const x = styleOf(e); return { mode: x.mode, depth: x.depth || 1 }; };
  /** after a palette edit or a style: the jersey's colours are its zones' colours in one style (kept, see infoOf) */
  function keepDesign(e, info, style) { T.design.set(e.id, { flats: new Map([...info.flats].map(([k, v]) => [k, v.slice()])), style, zones: info.zones }); }
  const cloneDesign = (d) => d && { flats: new Map([...d.flats].map(([k, v]) => [k, v.slice()])), style: d.style, zones: d.zones };
  // ---- painting flat (Abdul 2026-12-09): each zone one colour, its shades made from it (lib/roster-jerseys.js paintFlat).
  // The jersey's colours stay shaded; Flat is a way of seeing and painting them, so switching back and forth changes
  // nothing. A zone's flat colour is the one last painted while its shades are still the ones that made (flatSet), else
  // read from its shades (zoneFlatColour). Painting a zone back to the flat colour it had when first painted gives back its
  // shades as they were (flatMemo): nothing is lost however often a colour is changed and changed back.
  // (a zone whose numbers carry more than one design, as Anaheim's angled arm stripes, is its designs: R.zonesFor)
  // (a jersey restyled or recoloured here keeps the designs it was made with, see infoOf)
  const zonesOf = (e = cur()) => { const c = e && now(e), i = c && c.pc && infoOf(e); return (i && i.zones) || R.zonesFor(c && c.pc); };
  const zoneAt = (v, e = cur()) => R.zoneIn(zonesOf(e), v);
  const zoneById = (id, e = cur()) => zonesOf(e).find((z) => z.id === id) || null;
  // ---- colour by colour (Abdul 2026-12-11): a sprite click paints one colour number, in its own shade of the colour; a
  // part from the Parts list paints all its numbers; a palette colour is a colour family across the jersey (crest apart).
  // A number's flat colour is the one last painted on it while its shade is still the one that made (flatSet), else read
  // from its shade (R.numFlat); painting it back to the flat colour it had at first gives back its shade (flatMemo).
  /** the style painting flat makes shades in and reads them back by: Even steps (Abdul 2026-12-28: one brightness step a shade
   *  for every colour, the automation's own rule), unless a style was picked for the jersey here */
  const paintStyle = (e) => (T.style.has(e.id) ? editStyle(e) : { mode: 'even', depth: R.PC_DEPTH });
  // (read in the style the jersey's shades were made in, when one makes them all (a league's 95 PC 75% jerseys); Even steps
  // read 95 PC's shades wrong: a white's dark C5 read back as a grey of its own (Abdul 2026-12-28, the Leafs). An artist's
  // own shades, or a jersey part repainted here: Even steps)
  // (an artist's own shades, or the scripts' (most of the leagues' jerseys): read as 95 PC 75% reads them, as before)
  const flatStyle = (e) => editStyle(e);
  function flatNum(e, v) {
    const pc = now(e).pc, s = (T.flatSet.get(e.id) || new Map()).get(v);
    return s && s.shade === R.hex6(pc[v - R.FIRST]) ? s.flat : R.numFlat(pc, v, flatStyle(e));
  }
  /** a zone's flat colour (selection, the Parts list): its medium number's */
  // (the member nearest 95 PC's medium shade, 0.87: the body's 0.9 number (A4) is a grey of its own on some jerseys, Buffalo's
  // D0D0D0 under E0E0E0, and read as the medium it made every shade darker when painted flat and shaded again)
  const flatOf = (e, z) => flatNum(e, R.nearMid(z.members)[0]);
  // (shown: the flat colour the part showed when painted as a whole, from the Parts list. Painting it that colour again gives
  // back every number's shade, also those whose own flat reading differs, as a body painted one colour in Shaded)
  function setFlatNums(e, nums, c, shown) {
    const pc = now(e).pc, r = c.map((x) => Math.round(x)), st = paintStyle(e);
    let memo = T.flatMemo.get(e.id); if (!memo) T.flatMemo.set(e.id, (memo = new Map()));
    let fs = T.flatSet.get(e.id); if (!fs) T.flatSet.set(e.id, (fs = new Map()));
    for (const v of nums) {
      if (!memo.has(v)) memo.set(v, { flat: flatNum(e, v).slice(), shown: shown && R.hex6(shown), pc: pc[v - R.FIRST].slice() });
      const m = memo.get(v);
      const back = R.hex6(r) === R.hex6(m.flat) || R.hex6(r) === m.shown;
      if (back) pc[v - R.FIRST] = m.pc.slice(); else R.paintNum(pc, v, r, st);
      fs.set(v, { flat: r, shade: R.hex6(pc[v - R.FIRST]), painted: !back });
    }
  }
  const setFlat = (e, z, c) => setFlatNums(e, z.members.map(([v]) => v), c, flatOf(e, z));
  const writeExact = (pc, nums, r) => { const c = r.map((x) => Math.round(x)); for (const v of nums) pc[v - R.FIRST] = c.slice(); };
  /** shaded -> flat: remember each number's prime (medium) for flat painting; the saved shades stay as they are */
  // (each number takes its colour family's flat colour, not its own reading: one number read alone is off by a few (95 PC's
  // lighter depth reads a red C0271B painted flat back as CD291D / C0271B / B9251A by shade), and those readings won over the
  // families, so flat -> shaded -> flat split one red into four (Abdul 2026-12-28))
  function syncFlatAnchors(e = cur()) {
    const pc = now(e).pc, fs = new Map(), had = T.flatSet.get(e.id) || new Map();
    for (const f of R.families(pc, flatStyle(e))) for (const v of f.nums) fs.set(v, { flat: f.rgb.slice(), shade: R.hex6(pc[v - R.FIRST]) });
    // (a number painted flat here keeps the colour it was painted while its shade is still the one that made: its shades may
    // be in another style than the rest of the jersey is read in)
    for (const [v, x] of had) if (x.painted && x.shade === R.hex6(pc[v - R.FIRST])) fs.set(v, x);
    T.flatSet.set(e.id, fs);
  }
  /** flat -> shaded: make every zone's shades from its flat colour (the only place shades are derived while editing) */
  // (only the zones painted here: a zone only looked at in Flat keeps its own shades, so Flat and back changes nothing. It made
  // EA's hand shading over in 95 PC's steps before, read from the wrong number: Buffalo's whites went FC E0 C8 -> E7 C9 A2)
  function restyleFromFlats(e = cur()) {
    const pc = now(e).pc, st = paintStyle(e), fs = T.flatSet.get(e.id) || new Map();
    const zs = zonesOf(e).filter((z) => z.members.some(([v]) => { const x = fs.get(v); return x && x.painted && x.shade === R.hex6(pc[v - R.FIRST]); }));
    // (each number from its colour family's flat colour: one colour shades alike in every part, the yoke's lines top down)
    const fam = new Map(); for (const f of familiesOf(e)) for (const v of f.nums) fam.set(v, f.rgb);
    for (const z of zs) for (const [v] of z.members) if (fam.has(v)) { R.paintNum(pc, v, fam.get(v), st); fs.set(v, { flat: fam.get(v).slice(), shade: R.hex6(pc[v - R.FIRST]), painted: true }); }
    T.design.delete(e.id);
    infoCache.delete(e.id);
  }
  const flatPcOf = (c, e = cur()) => {
    const out = c.pc.map((x) => x.slice()), fams = familiesOf(e);
    for (const f of fams) for (const v of f.nums) out[v - R.FIRST] = f.rgb.slice();
    return out;
  };
  /** the jersey's colour families, a number's own painted flat colour winning (lib/roster-jerseys.js families) */
  function familiesOf(e = cur()) {
    const pc = now(e).pc, fams = R.families(pc, flatStyle(e)), fs = T.flatSet.get(e.id);
    if (!fs) return fams;
    // (numbers painted here: their painted colour, the family of it)
    const out = []; const put = (rgb, v) => { const h = R.hex6(rgb); let f = out.find((x) => x.hex === h); if (!f) out.push((f = { hex: h, rgb: rgb.slice(), nums: [] })); f.nums.push(v); };
    for (const f of fams) for (const v of f.nums) { const s = fs.get(v); put(s && s.shade === R.hex6(pc[v - R.FIRST]) ? s.flat : f.rgb, v); }
    return out.sort((a, b) => b.nums.length - a.nums.length);
  }
  const zonesOfPart = (part) => { const ns = new Set(R.partNumbers(part).map(([v]) => v)); return zonesOf().filter((z) => z.members.some(([v]) => ns.has(v))); };
  const paletteOf = (e = cur()) => {
    const c = e && now(e); if (!c || !c.pc) return [];
    const i = infoOf(e);
    if (!T.paintFlat) return R.paletteExact(c.pc, i);
    const pal = R.palette(c.pc, i);
    if (!T.flatSet.get(e.id)) return pal;
    // (flat colours painted here: the families as painted)
    // (a crest colour a family already shows is not listed twice: a white crest cell beside the white family, at depths whose
    // reading of the uniform no longer holds that white)
    const zones = zonesOf(e), fams = familiesOf(e), crest = pal.filter((p) => !p.nums.length && !fams.some((f) => f.hex === p.hex));
    return fams.map((f) => ({ hex: f.hex, rgb: f.rgb.slice(), nums: f.nums, crest: [], zones: zones.filter((z) => z.members.some(([v]) => f.nums.includes(v))).map((z) => z.id) })).concat(crest);
  };
  /** the PC colours changed: the Genesis row made again from them when Genesis follows PC is on */
  function follow(col) { if ($('rset-follow').checked && col.pc && col.gen) col.gen = R.pcToGen(col.pc, col.gen, FIT()); }

  // ---- loading ----
  async function openFolder(list) {
    const groups = new Map();
    for (const f of [...list]) {
      const rel = f.webkitRelativePath || f.name, parts = rel.split('/'), base = parts.pop().toLowerCase();
      if (!['teams.csv', 'colours.csv', 'pcjerseys.csv', 'rosters.ini'].includes(base)) continue;
      const dir = parts.join('/');
      if (!groups.has(dir)) groups.set(dir, {});
      groups.get(dir)[base] = await f.text();
    }
    const sets = [];
    for (const [dir, f] of groups) {
      if (!f['teams.csv']) continue;
      const set = R.openSet(f);
      set.label = R.setName((/name\s*=\s*(.+)/.exec(f['rosters.ini'] || '') || [])[1] || dir.split('/').pop(), set.season);
      set.order = Number((/order\s*=\s*(\d+)/.exec(f['rosters.ini'] || '') || [])[1] || 99);
      sets.push(set);
    }
    if (!sets.length) throw new Error('No roster set there: pick a folder with teams.csv, colours.csv and pcjerseys.csv (or the sets folder)');
    sets.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
    T.sets = sets; T.leagueOnly = false; T.allLeagues = false; T.edits = new Map(); T.undo = []; T.redo = []; T.entry = null;
    await findRom94(); await loadPairs(); regroup();
    X.status(sets.length + ' roster set' + (sets.length > 1 ? 's' : '') + ' opened (' + sets.map((s) => s.label).join(', ') + '): ' +
      T.entries.length + ' jerseys, each once however many sets wear it');
    buildStrip(); renderAll();
  }
  /** every set: the opened folders', then the built-in seasons' the cartridge and the PC records give */
  const allSets = () => T.sets.concat(T.classic);
  /** the entries again (after a set, the ROM or the PC records came or went); ids, and so edits and undo, stay */
  function regroup() {
    T.classic = T.leagueOnly || T.allLeagues ? [] : classicSets();
    T.entries = R.groupJerseys(allSets(), { alias: T.allLeagues ? NHL94_AS_TODAY : null });
    // (a jersey looked at before the PC records or the ROM came has no PC or Genesis colours yet in its working copy: give it them)
    for (const e of T.entries) {
      const c = T.edits.get(e.id), j = first(e); if (!c) continue;
      if (!c.pc && j.pc) c.pc = j.pc.map((x) => x.slice());
      if (!c.gen && j.gen) c.gen = j.gen.slice();
    }
    if (!cur()) T.entry = T.entries.length ? T.entries[0].id : null;
  }
  /**
   * The built-in roster sets' jerseys (the game builds 1992-93's cartridge and Sega CD sets and 1993-94's from the cartridge):
   * each team's two cartridge palettes (lib/rom94.js, the port's rom94.c) and NHL 95 PC's own home and away records, side by
   * side as the game pairs them (rosters/jerseyfixes-classic.txt: a home line's gen. is the cartridge's home palette, its px.
   * the team's HOMEPALS record, with Abdul's fixes: lib/pc95-fixes.js). The Sega CD's set keeps its own jerseys (alone): it never shares an entry with the
   * cartridge's, though it starts from the same colours.
   */
  function classicSets() {
    const S = st(), rom = T.rom94;
    const pcOk = S.game === '95' && S.base && (S.files.home || S.files.away);
    if (!rom && !pcOk) return [];
    const recPc = (side, t) => {
      const f = S.files[side]; if (!pcOk || !f || t >= J.teamCount(f.file)) return null;
      // (Abdul's fixed 1994-95 jerseys over the disc's: lib/pc95-fixes.js)
      const file = window.NhlPc95Fixes ? Object.assign({}, f.file, { bytes: NhlPc95Fixes.fixed(f.file.bytes, side) }) : f.file;
      const pal = J.spritePalette(file, t, S.base, side);
      return Array.from({ length: R.COUNT }, (_, i) => pal[R.FIRST + i].slice());
    };
    const teams = [], jerseys = [];
    R.PCN.slice(0, 26).forEach((code, t) => {
      const team = NhlRom94.letters(code);
      const gen = { home: rom ? NhlRom94.teamWords(rom, code, true) : null, away: rom ? NhlRom94.teamWords(rom, code, false) : null };
      const pc = { home: recPc('home', t), away: recPc('away', t) };
      if (!gen.home && !gen.away && !pc.home && !pc.away) return;
      teams.push({ team, art: code });
      for (const side of ['home', 'away']) {
        if (!gen[side] && !pc[side]) continue;
        jerseys.push({ key: team + ' ' + side, team, jersey: side, name: '', art: code, record: side, pc: pc[side], gen: gen[side] });
      }
    });
    return R.CLASSIC.map(([season, label]) => ({
      season, label, order: -1, classic: true, alone: season === '1992-93-segacd' ? T.segaOwn : null, teams,
      jerseys: jerseys.map((j) => Object.assign({}, j, { pc: j.pc && j.pc.map((c) => c.slice()), gen: j.gen && j.gen.slice() }))
    }));
  }
  async function tryRom94(bytes, name) {
    const rom = NhlRom94.open(bytes);
    T.gen = Nhl92Sheet.parseSheet(rom.data, G94); T.rom94 = rom;
    $('rset-rom94-note').textContent = 'retail' + (name ? ' · ' + name : '');
  }
  async function findRom94() {
    if (T.rom94) return;
    const S = st();
    if (S.sources && S.sources.kind === 'local') {
      for (const [rel, bytes] of S.sources.map) {
        if (bytes.length !== 0x100000 && bytes.length !== 0x100200) continue;
        try { await tryRom94(bytes, rel.split('/').pop()); return; } catch (e) { /* not it */ }
      }
    }
    try {
      const r = await fetch('api/games/nhl94/rom');
      if (r.ok) await tryRom94(new Uint8Array(await r.arrayBuffer()), 'from the server');
    } catch (e) { /* none */ }
  }

  // ---- undo / edits (a run of slider moves on one colour is one step) ----
  let lastKey = null, lastAt = 0;
  // (flats: a style change's undo also keeps the flat colours it pinned (see setStyle), so Undo gives back the flats as they were)
  const cloneFlats = (id) => new Map([...(T.flatSet.get(id) || new Map())].map(([v, x]) => [v, Object.assign({}, x, { flat: x.flat.slice() })]));
  function remember(key, flats) {
    const e = cur(); if (!e) return;
    const t = Date.now();
    if (key && key === lastKey && t - lastAt < 1500) { lastAt = t; return; }
    lastKey = key || null; lastAt = t;
    T.undo.push(Object.assign({ id: e.id, c: R.cloneColours(now(e)), d: cloneDesign(T.design.get(e.id)), s: T.style.get(e.id) }, flats ? { f: cloneFlats(e.id) } : {})); T.redo = [];
    if (T.undo.length > 300) T.undo.shift();
  }
  function swap(from, to) {
    const u = from.pop(); if (!u) return;
    const e = T.entries.find((x) => x.id === u.id); if (!e) return;
    to.push(Object.assign({ id: u.id, c: R.cloneColours(now(e)), d: cloneDesign(T.design.get(u.id)), s: T.style.get(u.id) }, u.f ? { f: cloneFlats(u.id) } : {}));
    if (u.f) { T.flatSet.set(u.id, u.f); T.flatMemo.delete(u.id); }
    T.edits.set(u.id, u.c); T.entry = u.id; lastKey = null;
    if (u.d) T.design.set(u.id, u.d); else T.design.delete(u.id);
    if (u.s) T.style.set(u.id, u.s); else T.style.delete(u.id);
    renderAll();
  }
  /** the selected colour */
  function selColour() {
    const e = cur(); if (!e) return [0, 0, 0]; const c = now(e);
    if (T.sel.kind === 'gen') return c.gen ? R.genRgb(c.gen[T.sel.n]) : [0, 0, 0];
    if (T.sel.kind === 'pal') return T.sel.rgb;
    if (!c.pc) return [0, 0, 0];
    if (T.paintFlat) {
      if (T.sel.kind === 'pc' && R.PARTS[T.sel.v]) return flatNum(e, T.sel.v);
      const z = T.sel.kind === 'zone' ? zoneById(T.sel.id) : T.sel.kind === 'part' ? zonesOfPart(T.sel.part)[0] : null;
      if (z) return flatOf(e, z);
    }
    if (T.sel.kind === 'pc') return c.pc[T.sel.v - R.FIRST];
    return R.partColour(c.pc, T.sel.part) || [0, 0, 0];
  }
  function selName() {
    const s = T.sel;
    if (s.kind === 'gen') return 'Genesis colour ' + s.n + ' · ' + R.GEN_NAMES[s.n];
    if (s.kind === 'pal') return s.extra != null || !((s.nums || []).length || (s.crest || []).length) ? 'Palette colour (not used yet)' : 'Palette colour · ' + palUse(s);
    if (s.kind === 'pc') return 'PC colour ' + s.v.toString(16).toUpperCase() + ' · ' + (partOf(s.v) || 'not a uniform colour');
    return 'PC part · ' + partLabel(s.part) + ' (all its shades)';
  }
  /** give target t ({kind, v | part | n}) colour c: a PC number exactly, a part in its shades, a Genesis colour snapped */
  function setTarget(t, c, key) {
    const e = cur(); if (!e) return; const col = now(e);
    if (t.kind === 'gen' && !col.gen) return; if (t.kind !== 'gen' && !col.pc) return;
    remember(key);
    const r = c.map((x) => Math.round(x));
    if (t.kind === 'gen') col.gen[t.n] = R.genOf(c);
    else if (T.paintFlat && (t.kind !== 'pal' || t.extra == null)) {
      // (painting flat: every zone it touches takes the colour as its flat one, its shades made from it; crest cells as they are)
      // (a sprite click: that one number; a part: all its numbers; a palette colour: its family)
      const nums = t.kind === 'pal' ? (t.nums || []) : t.kind === 'zone' ? ((zoneById(t.id) || { members: [] }).members.map(([v]) => v))
        : t.kind === 'pc' || t.kind === 'num' ? (R.PARTS[t.v] ? [t.v] : []) : t.kind === 'part' ? R.partNumbers(t.part).map(([v]) => v) : [];
      const z0 = t.kind === 'zone' ? zoneById(t.id) : t.kind === 'part' ? zonesOfPart(t.part)[0] : null;
      setFlatNums(e, nums, r, t.kind === 'pal' ? t.rgb : z0 ? flatOf(e, z0) : null);
      const zs = nums;
      if (t.kind === 'pal') { for (const v of t.crest) col.pc[v - R.FIRST] = r.slice(); t.rgb = r; t.hex = R.hex6(r); }
      if (t.kind === 'pc' && !zs.length) col.pc[t.v - R.FIRST] = r;
    }
    else if (t.kind === 'pal' && t.extra != null) { const xs = T.extra.get(e.id) || []; xs[t.extra] = r; T.extra.set(e.id, xs); t.rgb = r; t.hex = R.hex6(r); }
    else if (!T.paintFlat) {
      const nums = t.kind === 'pal' ? (t.nums || []).slice()
        : t.kind === 'zone' ? ((zoneById(t.id) || { members: [] }).members.map(([v]) => v))
          : t.kind === 'num' || t.kind === 'pc' ? [t.v]
            : t.kind === 'part' ? R.partNumbers(t.part).map(([v]) => v) : [];
      if (t.kind === 'pal') for (const v of (t.crest || [])) col.pc[v - R.FIRST] = r.slice();
      writeExact(col.pc, nums, r);
      if (t.kind === 'pal') { t.rgb = r; t.hex = R.hex6(r); }
      if (T.design.has(e.id)) { T.design.delete(e.id); infoCache.delete(e.id); }
    }
    else if (t.kind === 'pal') { const had = T.design.has(e.id), i = infoOf(e); R.recolour(col.pc, i, t, r, editStyle(e)); if (had) keepDesign(e, i, editStyle(e)); t.rgb = r; t.hex = R.hex6(r); }
    else if (t.kind === 'zone') {
      const had = T.design.has(e.id), i = infoOf(e), z = zoneById(t.id); if (!z) return;
      for (const [v, k] of z.members) col.pc[v - R.FIRST] = R.shadeAs(r, k, editStyle(e));
      if (had) { i.flats.set(z.id, r.slice()); keepDesign(e, i, editStyle(e)); }
    }
    else if (t.kind === 'num') R.paintNum(col.pc, t.v, r, T.paintFlat ? paintStyle(e) : editStyle(e));
    else if (t.kind === 'pc') col.pc[t.v - R.FIRST] = r;
    else R.paintPartAs(col.pc, t.part, r, editStyle(e));
    if (t.kind !== 'gen') follow(col);
    renderEdited();
  }
  // (a palette colour is a list of one jersey's colour numbers: picked on one jersey and kept when another is opened, the sliders
  // painted the first jersey's spots on the second (Abdul 2026-12-30, Colorado). On another jersey it is that jersey's palette
  // colour of the same hex, else the colour alone, painting nothing till it is clicked onto parts)
  function selFollow() {
    const e = cur(); if (!e || T.sel.kind !== 'pal' || T.selFor === e.id) { T.selFor = e && e.id; return; }
    const p = now(e).pc && paletteOf(e).find((x) => x.hex === T.sel.hex);
    T.sel = p ? Object.assign({ kind: 'pal' }, p, { rgb: p.rgb.slice() }) : { kind: 'pal', hex: T.sel.hex, rgb: T.sel.rgb.slice(), nums: [], zones: [], crest: [] };
    T.selFor = e.id;
  }
  function select(t) { T.sel = t; T.selFor = T.entry; if (t.kind === 'gen' && T.edit !== 'gen') setEdit('gen'); else if (t.kind !== 'gen' && T.edit !== 'pc') setEdit('pc'); else renderPalette(); }
  /** a click on a part, crest cell, Genesis colour or sprite pixel: paint it with the selected colour, or select it */
  function clickTarget(t, ev) {
    // (a palette colour paints a whole spot: every shade of the zone a sprite pixel is in, as JED paints)
    // (a palette colour on the sprite paints that one colour number, in its own shade of it: stripes inside a part)
    if (paints(ev) && T.sel.kind === 'pal' && t.kind === 'pc' && R.PARTS[t.v]) t = T.paintFlat ? { kind: 'num', v: t.v } : { kind: 'pc', v: t.v };
    if (paints(ev) && t.kind === 'pal') { select(t); return; }
    if (paints(ev) && !(t.kind === T.sel.kind && (t.v === T.sel.v && t.part === T.sel.part && t.n === T.sel.n))) {
      setTarget(t, selColour());
      X.status(targetName(t) + ' painted ' + R.hex6(selColour()));
    } else select(t);
  }
  function targetName(t) { return t.kind === 'gen' ? 'Genesis colour ' + t.n : t.kind === 'pc' || t.kind === 'num' ? 'PC colour ' + t.v.toString(16).toUpperCase() : t.kind === 'zone' ? zoneLabel(t.id) : t.kind === 'pal' ? 'palette colour' : partLabel(t.part); }
  /** right-click (JED's pick): the palette colour of what was clicked, else the thing itself */
  function pickFrom(t) {
    if (t.kind === 'gen') { select(t); return; }
    const e = cur();
    if (!T.paintFlat && t.kind === 'pc' && e && now(e).pc) {
      const rgb = now(e).pc[t.v - R.FIRST], hex = R.hex6(rgb);
      const z = zoneAt(t.v);
      select({ kind: 'pal', hex, rgb: rgb.slice(), nums: [t.v], zones: z ? [z.id] : [], crest: R.CREST.flat().includes(t.v) ? [t.v] : [] });
      X.status('Picked ' + hex + ' (exact shade)');
      return;
    }
    const z = t.kind === 'pc' ? zoneAt(t.v) : null, cell = t.kind === 'pc' && R.CREST.flat().includes(t.v) ? t.v : null;
    const zid = z ? z.id : t.kind === 'part' ? (zonesOf().find((x) => R.partNumbers(t.part).some(([v]) => x.members.some((m) => m[0] === v))) || {}).id : null;
    const p = paletteOf().find((x) => (t.kind === 'pc' && x.nums && x.nums.includes(t.v)) || (t.kind !== 'pc' && zid && x.zones.includes(zid)) || (cell != null && x.crest.includes(cell)));
    if (p) { select(Object.assign({ kind: 'pal' }, p, { rgb: p.rgb.slice() })); X.status('Picked ' + p.hex + ': ' + palUse(p)); } else select(t);
  }
  const ZONE_NAMES = { 'yoke.9F': 'Shoulder patch (line 3)', 'yoke.A0': 'Shoulder patch (line 2)', 'yoke.A1': 'Yoke line 3', 'yoke.A2': 'Yoke line 1 (collar)', 'yoke.A3': 'Yoke line 2' };
  // (a zone's second or third design, as Anaheim's angled arm stripes: 'sC~2')
  const zoneLabel = (id) => { const [b, n] = id.split('~'); return (ZONE_NAMES[b] || partLabel(b)) + (n ? ' (design ' + n + ')' : ''); };
  /** what a palette entry paints, in words */
  function palUse(p) {
    const parts = p.zones.map(zoneLabel), n = p.crest ? p.crest.length : 0;
    return (parts.length ? parts.slice(0, 6).join(', ') + (parts.length > 6 ? ' and ' + (parts.length - 6) + ' more' : '') : '') + (n ? (parts.length ? '; ' : '') + n + ' crest cell' + (n > 1 ? 's' : '') : '') || 'nothing';
  }
  const partLabel = (p) => (R.PART_LIST.find((x) => x[0] === p) || [p, p])[1];
  function partOf(v) {
    const k = R.CREST.flat().indexOf(v);
    if (k >= 0) return 'crest row ' + (Math.floor(k / 5) + 1) + ', cell ' + (k % 5 + 1);
    const p = R.PARTS[v]; return p ? partLabel(p[0]) + ' (shade ' + p[1] + ')' : null;
  }

  // ---- UI ----
  function renderAll() { renderList(); renderPalette(); renderPreview(true); renderUndo(); renderOut(); renderNotes(); renderLeague(); renderRef(); }
  /** with a league open from Teams & players: its buttons, and what the league adds for this jersey (league.js draws it) */
  function renderLeague() {
    const on = !!T.leagueOnly; $('rset-back').hidden = !on; $('rset-pc2gen-all').hidden = !on; $('rset-outbox').hidden = on;
    renderSave();
    const box = $('rset-league-extra'), e = cur(); box.hidden = !on || !e;
    if (!on || !e) return;
    const m = e.members.find((x) => x.set.league);
    document.dispatchEvent(new CustomEvent('rset:jersey', { detail: { box, team: m ? m.jersey.team : e.team, jersey: m ? m.jersey.jersey : e.label } }));
  }
  function renderEdited() { renderPalette(); renderPreview(true); renderUndo(); renderOut(); markListItem(); renderSave(); }
  /** Save (a league open from Teams & players): how many jerseys are changed and not saved */
  function renderSave() {
    const b = $('rset-save'), on = T.allLeagues || (!!T.leagueOnly && !!(window.JedLeague && window.JedLeague.saveJerseys)); b.hidden = !on; if (!on) return;
    if (T.allLeagues) {
      const k = T.entries.filter(edited).length;
      b.innerHTML = 'Save' + (k ? ' <span class="lg-count">' + k + '</span>' : ''); b.classList.toggle('lg-dirty', k > 0);
      b.dataset.tip = k ? k + ' jersey(s) to save into every league that wears them (pcjerseys.csv, colours.csv) · Ctrl+S' : 'Nothing to save: every jersey is as the leagues have it';
      return;
    }
    const n = leagueEdits().length || (window.JedLeague.unsavedJerseys ? window.JedLeague.unsavedJerseys() : 0);
    b.innerHTML = 'Save' + (n ? ' <span class="lg-count">' + n + '</span>' : ''); b.classList.toggle('lg-dirty', n > 0);
    b.dataset.tip = n ? n + ' change(s) to save into the league (colours.csv, pcjerseys.csv) · Ctrl+S' : 'Nothing to save: every jersey is as the league has it';
  }
  /** pick a style for the whole jersey (Flat, 95 PC, Genesis steps): every part shaded again from its colour */
  function setStyle(mode, depth, key) {
    const e = cur(); if (!e || !now(e).pc) return;
    const style = { mode, depth: mode === 'flat' ? 1 : depth };
    // (a style or depth changes the shading only, never the flat colours (Abdul 2026-12-30: "this should only affect shading",
    // the Flat view changed with the depth). Each colour family's flat colour, as Flat shows it now, stays; its shades are
    // made from it in the new style, as painting flat makes them. Before, the shades were made from the family's light and
    // the flats read back from the new shades: the medium moved with the depth, and so did Flat. A dark family (light under
    // 96 a channel: a black, a dark navy) keeps its own shades in 95 PC and Genesis steps: darks stay dark (Abdul 2026-12-08))
    const fams = familiesOf(e), pc = now(e).pc, fs = new Map(), was = editStyle(e); remember(key, true);
    for (const f of fams) {
      const keep = style.mode !== 'flat' && style.mode !== 'even' && was.mode !== 'flat' && Math.max(...f.nums.map((v) => Math.max(...pc[v - R.FIRST]))) < 96;
      for (const v of f.nums) {
        if (!keep) { if (style.mode === 'flat') pc[v - R.FIRST] = f.rgb.map((x) => Math.round(x)); else R.paintNum(pc, v, f.rgb, style); }
        fs.set(v, { flat: f.rgb.slice(), shade: R.hex6(pc[v - R.FIRST]), painted: !keep });
      }
    }
    T.design.delete(e.id); infoCache.delete(e.id); T.style.set(e.id, style); follow(now(e));
    T.flatSet.set(e.id, fs); T.flatMemo.delete(e.id);
    renderEdited();
    X.status(e.team + ' ' + e.label + ': ' + (mode === 'flat' ? 'flat (each part one colour)' : mode === 'even' ? 'shaded in soft brightness steps' : mode === 'gen' ? 'shaded in whole Genesis steps' : mode === 'mod' ? 'shaded as the sprite mod (one step up and down from medium)' : 'shaded like NHL 95 PC') + (mode !== 'flat' && depth !== 1 ? ', depth ' + Math.round(depth * 100) + '%' : '') + ' (Undo takes it back)');
  }
  function renderUndo() {
    $('rset-undo').disabled = !T.undo.length; $('rset-redo').disabled = !T.redo.length;
    const e = cur(), sega = e && e.members.some((m) => m.set.season === '1992-93-segacd'), b = $('rset-sega');
    b.hidden = !sega; b.textContent = e && sega && e.members.length === 1 ? 'Same as cartridge' : 'Sega CD differs';
    b.title = e && sega && e.members.length === 1 ? 'Drop the Sega CD\'s own jersey: it wears the cartridge\'s again' : 'Give the Sega CD its own copy of this jersey, to edit apart from the cartridge\'s';
  }
  function renderNotes() {
    const S = st();
    $('rset-pc-note').textContent = !S.files.home && !S.files.away
      ? 'PC sprites: open your NHL 95 PC game folder (Open game folder… at the top right).'
      : S.game !== '95' ? 'PC sprites need NHL 95 PC (the game folder open is NHL 94 PC).' : !S.sprites ? 'PC sprites: the game folder has no PPV sprite sheets.' : '';
    $('rset-season').textContent = allSets().map((s) => s.label).join(' · ');
  }
  const isTeam = (q) => T.entries.some((e) => e.team.toLowerCase() === q || (e.group || '').toLowerCase() === q);
  function renderList() {
    const box = $('rset-list'); box.innerHTML = '';
    if (!T.entries.length) { box.innerHTML = '<p class="muted">Open roster sets (NHL94Genesis-C-Port mods/rosters-modern/sets, all at once, or one set folder). The 1992-93 and 1993-94 jerseys come from your NHL 94 ROM and NHL 95 PC game folder.</p>'; return; }
    const q = $('rset-filter').value.trim().toLowerCase(); let team = null;
    for (const e of T.entries) {
      // (a team's letters show that team; anything else is looked for in the team and the jersey's name)
      if (q && (isTeam(q) ? e.team.toLowerCase() !== q && (e.group || '').toLowerCase() !== q : !(e.team + ' ' + e.label).toLowerCase().includes(q))) continue;
      const g = e.group || e.team;
      if (g !== team) { team = g; const h = document.createElement('div'); h.className = 'team'; h.textContent = team; box.appendChild(h); }
      const d = document.createElement('div'); d.className = 'item' + (edited(e) ? ' edited' : ''); d.setAttribute('role', 'option'); d.dataset.id = e.id;
      d.setAttribute('aria-selected', String(e.id === T.entry));
      const b = document.createElement('b'); b.textContent = (e.group && e.group !== e.team ? e.team + ' · ' : '') + e.label; d.appendChild(b);
      d.title = e.members.map((m) => m.set.label + ': ' + m.jersey.jersey).join('\n') + (first(e).pc ? '' : '\n(no PC row)') + (first(e).gen ? '' : '\n(no Genesis row)');
      d.addEventListener('click', () => { T.entry = e.id; lastKey = null; renderAll(); });
      box.appendChild(d);
    }
    const sel = box.querySelector('[aria-selected="true"]'); if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
  }
  function markListItem() { const e = cur(); const d = e && $('rset-list').querySelector('[data-id="' + e.id + '"]'); if (d) d.classList.toggle('edited', edited(e)); }
  function renderPalette() {
    selFollow();
    $('rset-pal-title').textContent = T.edit === 'gen' ? 'Genesis palette' : 'PC palette';
    $('rset-pcpane').hidden = T.edit !== 'pc'; $('rset-genpane').hidden = T.edit !== 'gen';
    document.querySelectorAll('[data-redit]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.redit === T.edit)));
    const shown = shownViews();
    document.querySelectorAll('[data-rview]').forEach((b) => { b.hidden = b.dataset.rview === 'flat' && !T.paintFlat; b.setAttribute('aria-pressed', String(b.dataset.rview === 'both' ? VIEW_ORDER.every((v) => shown.includes(v) || (v === 'flat' && !T.paintFlat)) : shown.includes(b.dataset.rview))); });
    document.querySelectorAll('[data-rpaint]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.rpaint === 'flat') === T.paintFlat)));
    renderColor(); if (T.edit === 'pc') { renderPal(); renderShading(); renderCrest(); renderParts(); } else renderGen();
  }
  /** the jersey's palette: the uniform's colours (the count: how many parts each paints), the crest's own, the added ones, + */
  function renderPal() {
    const box = $('rset-pal'); box.innerHTML = ''; const e = cur();
    if (Array.isArray(T.hover)) { T.hover = null; drawOverlays(); }   // (the swatch under the pointer is drawn again: no mouseleave)
    if (!e || !now(e).pc) return;
    const list = paletteOf(e), extra = (T.extra.get(e.id) || []).filter((c) => c && !list.some((p) => p.hex === R.hex6(c)));
    const s = T.sel, isSel = (p) => s.kind === 'pal' && s.extra == null && (s.hex === p.hex || (s.nums && s.nums.length && p.nums && p.nums.includes(s.nums[0])) || (!(s.zones || []).length && s.crest && s.crest.length && p.crest.includes(s.crest[0])));
    let crestStarted = false;
    const sw = (p, cls, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = cls || ''; b.style.background = rgb(p.rgb);
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', String(i != null ? s.kind === 'pal' && s.extra === i : isSel(p)));
      if (p.nums && p.nums.length) { const n = document.createElement('small'); n.textContent = p.nums.length; b.appendChild(n); }
      b.dataset.tip = '#' + p.hex + ' · ' + (i != null ? 'added, not used yet: pick it, then click parts' : palUse(p)) + '\nClick: pick it (then click parts or the sprite to paint them) · the sliders change it everywhere it is used';
      b.addEventListener('click', () => select(i != null ? { kind: 'pal', hex: p.hex, rgb: p.rgb.slice(), zones: [], crest: [], extra: i } : Object.assign({ kind: 'pal' }, p, { rgb: p.rgb.slice() })));
      if (p.zones || p.crest) {
        const nums = (p.nums || []).concat(p.crest || []);
        b.addEventListener('mouseenter', () => hoverOn(nums)); b.addEventListener('mouseleave', () => hoverOff(nums));
      }
      // (Abdul 2026-12-11: drag a colour onto another: the other takes this colour, so the two merge; right-click: Delete an
      // added colour no part uses)
      const entry = i != null ? { kind: 'pal', hex: p.hex, rgb: p.rgb.slice(), zones: [], crest: [], extra: i } : Object.assign({ kind: 'pal' }, p, { rgb: p.rgb.slice() });
      b.draggable = true;
      b.addEventListener('dragstart', (ev) => { T.dragPal = entry; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', '#' + p.hex); });
      b.addEventListener('dragend', () => { T.dragPal = null; box.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop')); });
      b.addEventListener('dragover', (ev) => { if (T.dragPal && T.dragPal.hex !== p.hex) { ev.preventDefault(); b.classList.add('drop'); } });
      b.addEventListener('dragleave', () => b.classList.remove('drop'));
      b.addEventListener('drop', (ev) => { ev.preventDefault(); b.classList.remove('drop'); const from = T.dragPal; T.dragPal = null; if (from) dropPal(e, from, entry); });
      b.addEventListener('contextmenu', (ev) => { ev.preventDefault(); palMenu(ev, e, entry); });
      return b;
    };
    for (const p of list) {
      if (!(p.nums || []).length && !crestStarted) { crestStarted = true; const d = document.createElement('span'); d.className = 'rset-pal-sep'; d.title = 'The crest\'s own colours'; box.appendChild(d); }
      box.appendChild(sw(p, (p.nums || []).length ? '' : 'crest-only'));
    }
    const all = T.extra.get(e.id) || [];
    all.forEach((c, i) => { if (c && extra.includes(c)) box.appendChild(sw({ hex: R.hex6(c), rgb: c }, 'extra', i)); });
    const add = document.createElement('button'); add.type = 'button'; add.className = 'rset-pal-add'; add.textContent = '+';
    add.dataset.tip = 'Add a colour to the palette (a copy of the selected one, to change with the sliders), then click parts to paint them with it';
    add.addEventListener('click', () => {
      const xs = T.extra.get(e.id) || []; const c = selColour().slice(); xs.push(c); T.extra.set(e.id, xs);
      select({ kind: 'pal', hex: R.hex6(c), rgb: c.slice(), zones: [], crest: [], extra: xs.length - 1 });
      X.status('Colour added: change it with the sliders, then click parts or the sprite to paint them with it');
    });
    box.appendChild(add);
  }
  /** colour `from` dropped on colour `to`: to's colour numbers (and crest cells) take from's colour, so the two are one colour */
  function dropPal(e, from, to) {
    if (to.extra != null) {                                  // (an added colour nobody uses: it is gone, from is the one kept)
      const xs = T.extra.get(e.id) || []; xs[to.extra] = null; T.extra.set(e.id, xs);
      if (from.extra != null) { select(from); } else renderPalette();
      X.status('#' + to.hex + ' replaced by #' + from.hex); return;
    }
    setTarget(to, from.rgb.slice(), 'merge');
    if (from.extra != null) { const xs = T.extra.get(e.id) || []; xs[from.extra] = null; T.extra.set(e.id, xs); }
    select(Object.assign({}, to, { hex: from.hex, rgb: from.rgb.slice() }));
    X.status('#' + to.hex + ' merged into #' + from.hex + ': its parts now this colour (Undo puts it back)');
  }
  /** right-click on a palette colour: a small menu (Delete for an added colour no part uses) */
  function palMenu(ev, e, entry) {
    document.querySelectorAll('.rset-pal-menu').forEach((m) => m.remove());
    const m = document.createElement('div'); m.className = 'rset-pal-menu'; m.setAttribute('role', 'menu');
    const used = entry.extra == null && ((entry.nums || []).length || (entry.crest || []).length);
    const del = document.createElement('button'); del.type = 'button'; del.setAttribute('role', 'menuitem'); del.textContent = 'Delete';
    del.disabled = !!used;
    del.title = used ? 'In use by the jersey: drag another colour onto it to merge them' : 'Take this colour out of the palette';
    del.addEventListener('click', () => { m.remove(); const xs = T.extra.get(e.id) || []; xs[entry.extra] = null; T.extra.set(e.id, xs); if (T.sel.extra === entry.extra) T.sel = { kind: 'pal', hex: '', rgb: selColour().slice(), zones: [], crest: [] }; renderPalette(); X.status('#' + entry.hex + ' deleted from the palette'); });
    m.appendChild(del);
    if (used) { const n = document.createElement('span'); n.className = 'muted'; n.textContent = 'Used: drag a colour onto it to merge'; m.appendChild(n); }
    m.style.left = ev.clientX + 'px'; m.style.top = ev.clientY + 'px';
    document.body.appendChild(m);
    const close = (x) => { if (x.type === 'keydown' && x.key !== 'Escape') return; if (x.type === 'mousedown' && m.contains(x.target)) return; m.remove(); document.removeEventListener('mousedown', close, true); document.removeEventListener('keydown', close, true); };
    setTimeout(() => { document.addEventListener('mousedown', close, true); document.addEventListener('keydown', close, true); }, 0);
  }
  /** Flat / 95 PC / Genesis steps and the depth: the style edits are shaded in, and the one the jersey is in */
  function renderShading() {
    const e = cur(); if (!e || !now(e).pc) return;
    const picked = T.style.has(e.id), st0 = T.paintFlat && !picked ? paintStyle(e) : styleOf(e), i = T.paintFlat && !picked ? null : infoOf(e);
    document.querySelectorAll('[data-rstyle]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.rstyle === st0.mode && !(st0.hand && !picked)));
      b.classList.toggle('hand', !!(st0.hand && !picked && b.dataset.rstyle === 'pc'));
    });
    const d = Math.round((st0.depth || 1) * 100);
    if (document.activeElement !== $('rset-depth')) $('rset-depth').value = String(d);
    $('rset-depth-val').textContent = d + '%'; $('rset-depth').disabled = st0.mode === 'flat' || st0.mode === 'mod';
    $('rset-shade-note').textContent = (T.paintFlat ? 'painting flat: shades made in ' + (picked ? 'this style' : 'Soft steps') + ' · ' : '') + (i && i.hand && !picked ? 'as made: shaded by hand (edits shade like 95 PC; pick a style to shade it all again)'
      : (st0.mode === 'flat' ? 'flat: one colour a part' : st0.mode === 'even' ? 'soft brightness steps' : st0.mode === 'gen' ? 'whole Genesis steps' : st0.mode === 'mod' ? 'sprite mod: medium, one step up and down' : '95 PC\'s steps') + (st0.mode !== 'flat' && d !== 100 ? ', ' + d + '%' : ''));
  }
  // ---- brightness as the eye sees it (OKLab, Abdul 2026-12-21: "not just adding numbers evenly to all of the colours"): the
  // lightness Even steps shades in (lib/roster-jerseys.js okLight / withLight, OKLab with the toe: one shade = 7 of its points) ----
  // ---- the reference picture: nhluniforms.com's page of the jersey's team that season (server.js api/uniform-ref) ----
  const REF = { key: '', img: null, scale: 1, x: 0, y: 0, pix: null, pics: [], at: 0, pasted: [] };
  // (pictures pasted into the editor (Ctrl+V, Abdul 2026-12-30): kept for the session, in the Reference list under the seasons,
  // for every jersey; zoom, pan and take colours from them as from nhluniforms.com's)
  const isPaste = (v) => /^paste:/.test(v || '');
  const refName = () => (isPaste(REF.key) ? 'pasted picture ' + (Number(REF.key.slice(6)) + 1) : 'nhluniforms.com · ' + decodeURIComponent(REF.pics[REF.at] || '').split('/').pop());
  /** the seasons to look at: the jersey's own (newest first); the 1992-93 / 1993-94 ones also 1994-95 (NHL 95 PC's jerseys) */
  function refSeasons(e) {
    const ss = [...new Set((e.seasons || []).map((x) => x.replace(/-(cart|segacd)$/, '')))].sort().reverse();
    if (ss.some((x) => x < '1995') && !ss.includes('1994-95')) ss.push('1994-95');
    return ss;
  }
  function renderRef() {
    const box = $('rset-ref'); if (!box) return;
    const e = cur(); if (!e || !box.open || $('rset-main').hidden) return;
    const sel = $('rset-ref-season'), ss = refSeasons(e), want = 'e' + e.id;
    if (sel.dataset.for !== want + '|' + REF.pasted.length) {
      // (a pasted picture picked stays picked from jersey to jersey)
      const keep = isPaste(sel.value) ? sel.value : '';
      sel.dataset.for = want + '|' + REF.pasted.length; sel.innerHTML = '';
      for (const x of ss) { const o = document.createElement('option'); o.value = o.textContent = x; sel.appendChild(o); }
      REF.pasted.forEach((p, i) => { const o = document.createElement('option'); o.value = 'paste:' + i; o.textContent = 'Pasted ' + (i + 1) + (p.name ? ' · ' + p.name : ''); sel.appendChild(o); });
      if (keep) sel.value = keep;
    }
    if (!sel.value) { $('rset-ref-note').textContent = 'No season for this jersey (paste a picture: Ctrl+V)'; return; }
    if (isPaste(sel.value)) { if (REF.key !== sel.value) refPasted(Number(sel.value.slice(6))); return; }
    const key = sel.value + '|' + e.team;
    if (REF.key === key) { refPick(); return; }
    REF.key = key; REF.img = null; REF.pics = []; refDraw();
    $('rset-ref-note').textContent = 'Reading nhluniforms.com…'; $('rset-ref-pics').innerHTML = ''; $('rset-ref-link').hidden = true;
    fetch('api/uniform-ref?season=' + encodeURIComponent(sel.value) + '&team=' + encodeURIComponent(e.team)).then(async (r) => {
      const d = await r.json().catch(() => ({ error: 'Studio\'s own server (node server.js) reads nhluniforms.com' }));
      if (REF.key !== key) return;
      if (!r.ok || d.error) { $('rset-ref-note').textContent = d.error || 'Not found'; return; }
      REF.pics = d.images; $('rset-ref-link').href = d.page; $('rset-ref-link').hidden = false;
      const pics = $('rset-ref-pics');
      d.images.forEach((src, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ghost-btn'; b.textContent = /Special/.test(decodeURIComponent(src)) ? 'Special ' + i : 'Jerseys'; b.addEventListener('click', () => refLoad(i)); pics.appendChild(b); });
      refPick();
    }).catch((err) => { if (REF.key === key) $('rset-ref-note').textContent = String(err.message || err); });
  }
  /** show pasted picture i (no nhluniforms.com page: no picture buttons, no link) */
  function refPasted(i) {
    const p = REF.pasted[i]; if (!p) return;
    REF.key = 'paste:' + i; REF.img = null; REF.pics = [p.url]; REF.forEntry = null; refDraw();
    $('rset-ref-pics').innerHTML = ''; $('rset-ref-link').hidden = true; refLoad(0);
  }
  /** a picture pasted into the editor: into the Reference list, and shown */
  function refAddPaste(blob, name) {
    REF.pasted.push({ url: URL.createObjectURL(blob), name: name && !/^image\.\w+$/.test(name) ? name : '' });
    const box = $('rset-ref'); if (box && !box.open) box.open = true;
    const sel = $('rset-ref-season'); sel.dataset.for = ''; renderRef();
    sel.value = 'paste:' + (REF.pasted.length - 1); REF.key = ''; renderRef();
    X.status('Pasted picture ' + REF.pasted.length + ' is in the Reference list: wheel to zoom, middle-drag to pan, click: the selected colour takes it, right click: into the palette');
  }
  /** the picture that shows this jersey: the jerseys one (home, away, alternates in rows), a special by its name */
  function refPick() {
    const e = cur(); if (!e || !REF.pics.length) return;
    const j = first(e), special = e.name && REF.pics.length > 1 && !/^(home|away)$/.test(j.jersey);
    const k = special ? 1 : 0; if (REF.img && REF.at === k && REF.forEntry === e.id) return;
    REF.forEntry = e.id; refLoad(k);
  }
  function refLoad(k) {
    REF.at = k; const img = new Image(), key = REF.key;
    $('rset-ref-pics').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
    img.onload = () => {
      if (REF.key !== key) return;
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0);
      REF.img = img; REF.pix = c.getContext('2d').getImageData(0, 0, img.width, img.height);
      // (fit the width; the jerseys picture: scroll to this jersey's row, home, away, then the alternates)
      const cv = $('rset-ref-canvas'), W = cv.clientWidth || 400; REF.scale = W / img.width; REF.x = 0; REF.y = 0;
      const j = cur() && first(cur()), rows = !isPaste(key) && img.width === 480 ? Math.max(1, Math.round(img.height / 225)) : 1;
      if (j && rows > 1 && k === 0) { const r = j.jersey === 'home' ? 0 : j.jersey === 'away' ? 1 : 1 + Number(j.jersey.slice(3)); if (r < rows) { REF.scale = Math.min(W / img.width * 1.4, 4); REF.y = -r * (img.height / rows) * REF.scale; } }
      $('rset-ref-note').textContent = refName();
      refDraw();
    };
    img.onerror = () => { if (REF.key === key) $('rset-ref-note').textContent = 'Could not load the picture'; };
    img.src = REF.pics[k];
  }
  function refDraw() {
    const cv = $('rset-ref-canvas'); if (!cv) return;
    const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, W, H);
    if (REF.img) x.drawImage(REF.img, REF.x, REF.y, REF.img.width * REF.scale, REF.img.height * REF.scale);
  }
  function refAt(ev) {
    const cv = $('rset-ref-canvas'), r = cv.getBoundingClientRect();
    const px = Math.floor((ev.clientX - r.left - REF.x) / REF.scale), py = Math.floor((ev.clientY - r.top - REF.y) / REF.scale);
    if (!REF.pix || px < 0 || py < 0 || px >= REF.pix.width || py >= REF.pix.height) return null;
    const o = (py * REF.pix.width + px) * 4, d = REF.pix.data; return d[o + 3] < 128 ? null : [d[o], d[o + 1], d[o + 2]];
  }
  /** a colour from the reference picture into the palette: the palette colour within 4 a channel of it, else an added one */
  function refSwatch(c) {
    const e = cur(); if (!e || !now(e).pc) { X.status('Pick a jersey with PC colours first'); return; }
    const near = (a) => a.every((x, i) => Math.abs(x - c[i]) <= 4);
    const p = paletteOf(e).find((x) => near(x.rgb)), xs = T.extra.get(e.id) || [];
    if (p) { select(Object.assign({ kind: 'pal' }, p, { rgb: p.rgb.slice() })); X.status('Picked ' + p.hex + ' from the reference picture: the palette has it (' + palUse(p) + ')'); return; }
    let i = xs.findIndex((x) => x && near(x));
    if (i < 0) { xs.push(c.slice()); i = xs.length - 1; T.extra.set(e.id, xs); }
    select({ kind: 'pal', hex: R.hex6(xs[i]), rgb: xs[i].slice(), zones: [], crest: [], extra: i });
    X.status('Picked ' + R.hex6(c) + ' from the reference picture into the palette: click parts or the sprite to paint them with it');
  }
  function wireRef() {
    const cv = $('rset-ref-canvas'); if (!cv) return;
    $('rset-ref').addEventListener('toggle', () => { renderRef(); refDraw(); });
    $('rset-ref-season').addEventListener('change', () => { REF.key = ''; renderRef(); });
    cv.addEventListener('wheel', (ev) => {
      if (!REF.img) return; ev.preventDefault();
      const r = cv.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
      const s = Math.max(0.2, Math.min(24, REF.scale * (ev.deltaY < 0 ? 1.25 : 0.8)));
      REF.x = mx - (mx - REF.x) * s / REF.scale; REF.y = my - (my - REF.y) * s / REF.scale; REF.scale = s; refDraw();
    }, { passive: false });
    let pan = null;
    cv.addEventListener('pointerdown', (ev) => {
      if (ev.button === 1 || (ev.button === 0 && ev.shiftKey)) { ev.preventDefault(); pan = { x: ev.clientX - REF.x, y: ev.clientY - REF.y }; cv.setPointerCapture(ev.pointerId); cv.classList.add('panning'); return; }
      // (Abdul 2026-12-30: left click gives the selected colour the picture's; right click picks it into the palette, the
      // palette colour it matches or a new one, to click onto parts)
      if (ev.button === 0) { const c = refAt(ev); if (c && cur()) { setTarget(T.sel, c, 'ref ' + Date.now()); X.status('Took ' + R.hex6(c) + ' from the reference picture'); } }
      if (ev.button === 2) { const c = refAt(ev); if (c && cur()) refSwatch(c); }
    });
    cv.addEventListener('auxclick', (ev) => ev.preventDefault());
    cv.addEventListener('contextmenu', (ev) => ev.preventDefault());
    // (Ctrl+V anywhere in the jersey editor but a text box: a picture on the clipboard goes into the Reference list)
    document.addEventListener('paste', (ev) => {
      if ($('rset-main').hidden) return;
      const t = ev.target; if (t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|button|color)$/.test(t.type)) || t.isContentEditable)) return;
      const it = [...((ev.clipboardData && ev.clipboardData.items) || [])].find((x) => x.kind === 'file' && /^image\//.test(x.type));
      const f = it && it.getAsFile(); if (!f) return;
      ev.preventDefault(); refAddPaste(f, f.name);
    });
    cv.addEventListener('pointermove', (ev) => {
      if (pan) { REF.x = ev.clientX - pan.x; REF.y = ev.clientY - pan.y; refDraw(); return; }
      const c = refAt(ev); if (REF.img) $('rset-ref-note').textContent = (c ? R.hex6(c) + ' · ' : '') + refName();
    });
    const end = () => { pan = null; cv.classList.remove('panning'); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    if (window.ResizeObserver) new ResizeObserver(() => refDraw()).observe(cv);
  }
  function renderColor() {
    const c = selColour(), gen = T.sel.kind === 'gen';
    $('rset-big').style.background = rgb(c);
    $('rset-color-name').textContent = cur() ? selName() : 'Colour';
    $('rset-color-hex').textContent = R.hex6(c) + (gen && cur() && now().gen ? ' · Genesis ' + R.genHex(now().gen[T.sel.n]) : '');
    if (document.activeElement !== $('rset-hex')) { $('rset-hex').value = R.hex6(c); $('rset-hex').classList.remove('bad'); }
    ['r', 'g', 'b'].forEach((k, i) => {
      const max = gen ? 7 : 255, v = gen ? Math.round(c[i] * 7 / 255) : c[i];
      for (const id of ['rset-' + k, 'rset-' + k + 'n']) { $(id).max = String(max); if (document.activeElement !== $(id)) $(id).value = String(v); }
    });
    $('rset-picker').value = hex(c);
    const L = Math.round(R.okLight(c)[0] * 10) / 10; $('rset-light').disabled = gen;
    if (document.activeElement !== $('rset-light')) $('rset-light').value = String(L);
    $('rset-light-val').textContent = gen ? '' : L.toFixed(0);
  }
  function hoverOn(v) { if ($('rset-hover-outline').checked && T.hover !== v) { T.hover = v; drawOverlays(); } }
  function hoverOff(v) { if (T.hover === v) { T.hover = null; drawOverlays(); } }
  const same = (a, b) => R.hex6(a) === R.hex6(b);
  function renderCrest() {
    const box = $('rset-crest'); box.innerHTML = ''; const e = cur();
    box.classList.toggle('empty', !e || !now(e).pc);
    if (!e || !now(e).pc) { box.textContent = e ? 'No PC colours for this jersey: open your NHL 95 PC game folder (or pick NHL 95 PC at the top).' : ''; return; }
    const c = now(e).pc, o = orig(e).pc;
    R.CREST.forEach((row, r) => row.forEach((v, k) => {
      const i = r * 5 + k, b = document.createElement('button'); b.type = 'button'; b.className = 'rset-cell';
      b.style.background = rgb(c[v - R.FIRST]);
      b.setAttribute('aria-selected', String(T.sel.kind === 'pc' && T.sel.v === v));
      if (!same(c[v - R.FIRST], o[v - R.FIRST])) b.classList.add('changed');
      b.dataset.tip = 'Crest row ' + (r + 1) + ', cell ' + (k + 1) + ' · PC colour ' + v.toString(16).toUpperCase() + ' · ' + R.hex6(c[v - R.FIRST]);
      b.addEventListener('click', (ev) => { T.cell = i; clickTarget({ kind: 'pc', v }, ev); });
      b.addEventListener('contextmenu', (ev) => { ev.preventDefault(); T.cell = i; pickFrom({ kind: 'pc', v }); });
      b.addEventListener('mouseenter', () => hoverOn(v)); b.addEventListener('mouseleave', () => hoverOff(v));
      dragNum(b, v);
      box.appendChild(b);
    }));
  }
  // (Abdul 2026-12-30: drag a part's shade (or a crest cell) onto another: that one takes its colour exactly. A palette colour
  // dropped on one paints it as a click with that colour would)
  function dragNum(el, v) {
    el.draggable = true;
    el.dataset.tip = (el.dataset.tip || '') + ' · drag onto another shade to give it this colour';
    el.addEventListener('dragstart', (ev) => { const e = cur(); if (!e) return; T.dragNum = { v, rgb: now(e).pc[v - R.FIRST].slice() }; ev.dataTransfer.effectAllowed = 'copy'; ev.dataTransfer.setData('text/plain', '#' + R.hex6(T.dragNum.rgb)); });
    el.addEventListener('dragend', () => { T.dragNum = null; document.querySelectorAll('.rset-shade.drop, .rset-cell.drop').forEach((x) => x.classList.remove('drop')); });
    el.addEventListener('dragover', (ev) => { if ((T.dragNum && T.dragNum.v !== v) || T.dragPal) { ev.preventDefault(); ev.stopPropagation(); el.classList.add('drop'); } });
    el.addEventListener('dragleave', () => el.classList.remove('drop'));
    el.addEventListener('drop', (ev) => {
      ev.preventDefault(); ev.stopPropagation(); el.classList.remove('drop');
      const e = cur(); if (!e) return;
      if (T.dragPal) { const from = T.dragPal; T.dragPal = null; const r = from.rgb.map((x) => Math.round(x)); setTarget(T.paintFlat && R.PARTS[v] ? { kind: 'num', v } : { kind: 'pc', v }, r, 'drop ' + Date.now()); X.status('PC colour ' + v.toString(16).toUpperCase() + ' painted ' + R.hex6(r)); return; }
      const from = T.dragNum; T.dragNum = null; if (!from || from.v === v) return;
      remember('drop ' + Date.now());
      const col = now(e); col.pc[v - R.FIRST] = from.rgb.slice();
      if (T.design.has(e.id)) { T.design.delete(e.id); infoCache.delete(e.id); }
      follow(col); renderEdited();
      X.status('PC colour ' + v.toString(16).toUpperCase() + ' now ' + R.hex6(from.rgb) + ', the colour of ' + from.v.toString(16).toUpperCase() + ' (Undo puts it back)');
    });
  }
  function renderParts() {
    const box = $('rset-parts'); box.innerHTML = ''; const e = cur();
    if (!e || !now(e).pc) return;
    const c = now(e).pc, o = orig(e).pc;
    for (const [part, label] of R.PART_LIST) {
      const row = document.createElement('div'); row.className = 'rset-part';
      const name = document.createElement('button'); name.type = 'button'; name.className = 'ghost-btn rset-partname'; name.textContent = label;
      name.setAttribute('aria-selected', String(T.sel.kind === 'part' && T.sel.part === part));
      name.dataset.tip = label + ': select it to recolour the whole part in the PC\'s shades (Click paints: give it the selected colour)';
      name.addEventListener('click', (ev) => clickTarget({ kind: 'part', part }, ev));
      name.addEventListener('contextmenu', (ev) => { ev.preventDefault(); select({ kind: 'part', part }); });
      row.appendChild(name);
      for (const [v, k] of R.partNumbers(part).sort((a, b) => b[1] - a[1])) {
        const sw = document.createElement('button'); sw.type = 'button'; sw.className = 'ice-sw rset-shade';
        sw.style.background = rgb(c[v - R.FIRST]);
        sw.setAttribute('aria-selected', String(T.sel.kind === 'pc' && T.sel.v === v));
        if (!same(c[v - R.FIRST], o[v - R.FIRST])) sw.classList.add('changed');
        sw.dataset.tip = label + ' · PC colour ' + v.toString(16).toUpperCase() + ' (shade ' + k + ') · ' + R.hex6(c[v - R.FIRST]) + ' · click selects it';
        sw.addEventListener('click', () => select({ kind: 'pc', v }));
        sw.addEventListener('mouseenter', () => hoverOn(v)); sw.addEventListener('mouseleave', () => hoverOff(v));
        dragNum(sw, v);
        row.appendChild(sw);
      }
      box.appendChild(row);
    }
  }
  function renderGen() {
    const box = $('rset-gen'); box.innerHTML = ''; const e = cur();
    if (!e || !now(e).gen) { box.textContent = e ? 'No colours.csv row for this jersey.' : ''; return; }
    const c = now(e).gen, o = orig(e).gen;
    for (let n = 0; n < 16; n++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rset-gensw';
      const i = document.createElement('i'); i.style.background = rgb(R.genRgb(c[n]));
      const l = document.createElement('small'); l.textContent = n + ' ' + R.GEN_NAMES[n] + ' ';
      const w = document.createElement('span'); w.textContent = R.genHex(c[n]); l.appendChild(w);
      b.append(i, l);
      b.setAttribute('aria-selected', String(T.sel.kind === 'gen' && T.sel.n === n));
      if (c[n] !== o[n]) b.classList.add('changed');
      if (!R.GEN_EDIT.includes(n)) b.classList.add('rset-fixed');
      b.dataset.tip = 'Genesis colour ' + n + ' (' + R.GEN_NAMES[n] + ') · ' + R.genHex(c[n]) + ' · click selects it' + (R.GEN_EDIT.includes(n) ? '' : ' (not a jersey colour: the art team\'s)');
      b.addEventListener('click', () => select({ kind: 'gen', n }));
      b.addEventListener('mouseenter', () => hoverOn(32 + n)); b.addEventListener('mouseleave', () => hoverOff(32 + n));
      box.appendChild(b);
    }
  }

  // ---- sprites ----
  /** the PC sprite palette of colours c, or null without NHL 95 PC's files */
  function pcPal(c, e = cur()) {
    const S = st(); if (!e || !c.pc || S.game !== '95' || !S.base) return null;
    const j = first(e), f = S.files[j.record] || S.files.home || S.files.away, t = R.PCN.indexOf(j.art);
    if (!f || t < 0 || t >= J.teamCount(f.file)) return null;
    return R.pcPalette(J.spritePalette(f.file, t, S.base, j.record), J.getMap(f.file, t), c.pc);
  }
  const genPal = (c) => (T.gen && c.gen ? R.genPalette(T.gen.combined, c.gen) : null);
  /** the PC sprite on a real cartridge (the PC-style jerseys mod, the jersey its own template): Genesis colours, the mod's fixed
   *  slots for the rest (eyes and outlines black, skin rounded as the mod rounds it) */
  // (the jersey's own colours as the mod makes them, lib/pcs-fit.js: each colour family's 3-bit medium fitted to its PC shades,
  // its light and dark one cartridge level (36) either side (Abdul's 3-bit rule, shades3), as gen7.py makes the palettes, at
  // full size (no colours dropped to fit a template). Snapping each PC shade alone gave two even-step shades the same 3-bit colour: two shades, not three
  // (Abdul 2026-12-28: "the formula to reshade 3 bit is different than pc"))
  const cartFitCache = new Map();
  function cartOwn(c, record) {
    const F = window.NhlPcsFit; if (!F || !c.pc) return null;
    const k = record + ':' + c.pc.map(R.hex6).join('');
    if (!cartFitCache.has(k)) { if (cartFitCache.size > 64) cartFitCache.clear(); const j = F.jersey(c.pc, record); cartFitCache.set(k, j ? F.palColours(j) : null); }
    return cartFitCache.get(k);
  }
  const cartPal = (c, e = cur()) => {
    const pp = pcPal(c, e), pal = R.cartPcPalette(pp), own = pal && e && cartOwn(c, first(e).record);
    if (own) for (let v = R.FIRST; v < 0xC0; v++) if (own[v] && R.hex6(pp[v]) === R.hex6(c.pc[v - R.FIRST])) pal[v] = own[v].slice();
    return pal;
  };
  /** a pair's picture for a view (the cartridge's PC sprite is the PC's picture) */
  const picOf = (x, g) => x[g === 'gen' ? 'gen' : 'pc']();   // (flat and the cartridge's PC sprite: the PC's picture)
  // (NHL 95 PC's pictures with Abdul's edits: lib/pc95-sprite-edits.js, as the ROM's PC sprites mod draws them)
  const pcFrameOf = (n) => { const S = st(); if (!S.sprites || n < 1 || n > S.sprites.numFrames) return null; const f = S.sprites.renderFrame(n); return S.game === '95' && window.NhlPc95SpriteEdits ? NhlPc95SpriteEdits.apply(f, n - 1) : f; };
  const genFrameOf = (n) => { try { return T.gen && n >= 1 && n <= T.gen.numFrames ? Nhl92Anim.renderFrame(T.gen, n) : null; } catch (err) { return null; } };

  // ---- the combined frame list (public/frame-pairs, tools/build-frame-pairs.js) ----
  // NHL 94 Genesis's frames with their NHL 95 PC frame ("94G:12 · PC:11"), then NHL 93's frames 94 does not have ("93G:353":
  // the fights; the PC side Abdul's X93G drawings), then the PC's frames the cartridge never had ("PC:369": the Genesis side
  // Abdul's backport, the pose redrawn in the cartridge's style). A 94G frame's PC side is the picture the pcsprites ROM mod draws for it (romPcFrame).
  const FP = { pairs: null, back: {}, x93: new Map(), x94: new Map(), xg: new Map(), rom93: null, loading: null };
  async function loadPairs() {
    if (FP.pairs || FP.loading) return FP.loading;
    FP.loading = (async () => {
      const get = async (u, bin) => { try { const r = await fetch(u); return r.ok ? (bin ? new Uint8Array(await r.arrayBuffer()) : r.json()) : null; } catch (e) { return null; } };
      const [pairs, back, x93, x94, xg] = await Promise.all([get('frame-pairs/pairs.json'), get('frame-pairs/backport.json'), get('frame-pairs/x93g.ppv', 1), get('frame-pairs/x94g.ppv', 1), get('frame-pairs/xgap.ppv', 1)]);
      FP.back = back || {};
      for (const [m, b] of [[FP.x93, x93], [FP.x94, x94], [FP.xg, xg]]) {
        const bank = b && Nhl95Pc.parseShapeBank(b);
        if (bank) for (const sh of bank.shapes) if (/^\d+$/.test(sh.tag)) m.set(Number(sh.tag), sh);
      }
      FP.pairs = pairs || { g94: [], g93: [], pc: [] };
      await findRom93(); framesCache.key = '';
    })();
    return FP.loading;
  }
  async function findRom93() {
    if (FP.rom93 || typeof NhlRom93 === 'undefined') return;
    const fight = window.JedFight && window.JedFight.state; if (fight && fight.rom) { FP.rom93 = fight.rom; return; }
    const S = st();
    if (S.sources && S.sources.kind === 'local') {
      for (const [, bytes] of S.sources.map) {
        if (bytes.length !== 0x80000 && bytes.length !== 0x80200) continue;
        try { FP.rom93 = NhlRom93.open(bytes); return; } catch (e) { /* not it */ }
      }
    }
    try { // (the server's, when its games.json says it has one: no request for a ROM that is not there)
      const g = await (await fetch('games.json')).json(), e93 = Array.isArray(g) && g.find((x) => x.id === 'nhlpa93');
      if (!e93 || !e93.rom) return;
      const r = await fetch('api/games/nhlpa93/rom'); if (r.ok) FP.rom93 = NhlRom93.open(new Uint8Array(await r.arrayBuffer()));
    } catch (e) { /* none */ }
  }
  const backFrame = (pc) => {
    const b = FP.back[pc]; if (!b) return null;
    if (!b.f) { const bin = atob(b[4]), px = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) px[i] = bin.charCodeAt(i); b.f = { width: b[0], height: b[1], pixels: px, offsetX: b[2], offsetY: b[3] }; }
    return b.f;
  };
  /** the row of frame f's 0,0 point (its origin): a Genesis frame's offsetY, a PC picture's SPIT y offset, NHL 93's -y0 */
  function originY(f) {
    if (!f) return 0;
    if (Number.isFinite(f.offsetY)) return f.offsetY;
    if (Number.isFinite(f.yOffset)) return f.yOffset;
    if (Number.isFinite(f.y0)) return -f.y0;
    return 0;
  }
  // ---- the picture the pcsprites ROM mod draws for a cartridge frame (NHL94Genesis mods/pcsprites/tools/gen7.py source()):
  // NHL 93's drawings for 353-376, the native port's gap drawings (XGAP: goalie ready frames, skater gaps; some reused or
  // mirrored), 94's own injury drawings for 641-652, then the NHL 95 PC frame (290 takes PC 926), else 94's own drawing
  const REUSE = { 757: [773, 0], 789: [773, 0], 745: [777, 0], 753: [785, 0], 788: [756, 0], 786: [754, 1], 787: [755, 1], 816: [802, 1] };
  const mirrorShape = (f) => {
    if (!f) return f; const px = new Uint8Array(f.pixels.length);
    for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) px[y * f.width + x] = f.pixels[y * f.width + f.width - 1 - x];
    return Object.assign({}, f, { pixels: px, xOffset: f.width - 1 - f.xOffset });
  };
  function romPcFrame(g, p) {
    if (g >= 353 && g <= 376 && FP.x93.has(g)) return FP.x93.get(g);
    if (REUSE[g] && FP.xg.has(REUSE[g][0])) { const f = FP.xg.get(REUSE[g][0]); return REUSE[g][1] ? mirrorShape(f) : f; }
    if (FP.xg.has(g)) return FP.xg.get(g);
    if (g >= 641 && g <= 652 && FP.x94.has(g)) return FP.x94.get(g);
    if (g === 290) return pcFrameOf(927);
    return (p >= 0 ? pcFrameOf(p + 1) : null) || FP.x94.get(g) || null;
  }
  const g93Frame = (n) => { try { return FP.rom93 ? NhlRom93.decode(FP.rom93, n) : null; } catch (e) { return null; } };
  /** every pair: { key, label, gen(), pc() } */
  function allPairs() {
    const P = FP.pairs; if (!P) return [];
    const out = [];
    for (const [g, p] of P.g94) out.push({ key: 'g' + g + (p >= 0 ? 'p' + p : ''), label: '94G:' + g + (p >= 0 ? ' PC:' + p : ''), gen: () => genFrameOf(g), pc: () => romPcFrame(g, p) });
    for (const n of P.g93) out.push({ key: 'h' + n, label: '93G:' + n, gen: () => g93Frame(n), pc: () => FP.x93.get(n) || null });
    for (const [p] of P.pc) out.push({ key: 'p' + p, label: 'PC:' + p, gen: () => backFrame(p), pc: () => pcFrameOf(p + 1) }); // (a PC-only frame: no 94G frame, the backport's when it has one)
    return out;
  }
  const has = (f) => Boolean(f && f.width && f.height);
  let framesCache = { key: '', list: [] };
  /** the pairs the bar and the strip step through (Hide empty: those with a picture on a side shown) */
  function frames() {
    const S = st(), key = [Boolean(FP.pairs), S.sprites ? S.sprites.numFrames : 0, T.gen ? T.gen.numFrames : 0, Boolean(FP.rom93), shownViews().join('+'), $('rset-skip-empty').checked].join();
    if (framesCache.key !== key) {
      const games = [...new Set(shownViews().map((v) => (v === 'gen' ? 'gen' : 'pc')))];
      framesCache = { key, list: allPairs().filter((x) => !$('rset-skip-empty').checked || games.some((g) => has(picOf(x, g)))) };
    }
    return framesCache.list;
  }
  const pairOf = () => frames().find((x) => x.key === T.frame) || null;
  // (Abdul 2026-12-30: Back / Forward through the frames looked at, as a web browser's: Alt+Left / Alt+Right, the mouse's
  // back and forward buttons too)
  const HIST = { list: [], at: -1 };
  function setFrame(key, fromHist) {
    if (!fromHist && key !== T.frame) {
      if (HIST.at < 0 && T.frame) { HIST.list = [T.frame]; HIST.at = 0; }
      HIST.list = HIST.list.slice(0, HIST.at + 1); HIST.list.push(key); if (HIST.list.length > 200) HIST.list.shift(); HIST.at = HIST.list.length - 1;
    }
    T.frame = key; renderPreview(false); renderFrameHist();
  }
  function frameBack(d) {
    const keys = new Set(frames().map((x) => x.key));
    for (let i = HIST.at + d; i >= 0 && i < HIST.list.length; i += d) if (keys.has(HIST.list[i])) { HIST.at = i; setFrame(HIST.list[i], true); return; }
  }
  function renderFrameHist() {
    const b = $('rset-fback'), f = $('rset-ffwd'); if (!b || !f) return;
    b.disabled = HIST.at <= 0; f.disabled = HIST.at < 0 || HIST.at >= HIST.list.length - 1;
    const lab = (k) => { const x = frames().find((y) => y.key === k); return x ? x.label : ''; };
    b.title = 'Back to the frame looked at before' + (HIST.at > 0 ? ': ' + lab(HIST.list[HIST.at - 1]) : '') + ' (Alt+Left)';
    f.title = 'Forward' + (!f.disabled ? ': ' + lab(HIST.list[HIST.at + 1]) : '') + ' (Alt+Right)';
  }
  function paint(canvas, f, colourOf, scale) {
    canvas.width = f.width; canvas.height = f.height;
    if (scale) { canvas.style.width = f.width * scale + 'px'; canvas.style.height = f.height * scale + 'px'; }
    const ctx = canvas.getContext('2d'), img = ctx.createImageData(f.width, f.height);
    for (let i = 0; i < f.pixels.length; i++) {
      const c = colourOf(f.pixels[i]); if (!c) continue;
      img.data[i * 4] = c[0]; img.data[i * 4 + 1] = c[1]; img.data[i * 4 + 2] = c[2]; img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  const pcColour = (pal) => (v) => (v === 255 ? null : pal[v]);
  const genColour = (pal) => (v) => (v ? pal[v] : null);
  /** one big frame: g 'pc' or 'gen', colours c; live: it takes clicks and hover */
  function bigFrame(g, c, scale, live, caption) {
    const x = pairOf(), f = x ? picOf(x, g) : null;
    const pal = g === 'pc' ? pcPal(c) : g === 'flat' ? (c.pc ? pcPal(Object.assign({}, c, { pc: flatPcOf(c) })) : null) : g === 'cart' ? cartPal(c) : genPal(c);
    const fig = document.createElement('figure'), cap = document.createElement('figcaption');
    if (!f || !f.width || !pal) {
      cap.textContent = (x ? x.label + ' · ' : '') + (g !== 'gen' ? (g === 'cart' ? 'PC on cartridge: ' : g === 'flat' ? 'Flat: ' : 'PC: ') + (st().game === '95' && st().sprites ? 'no picture' : 'open your NHL 95 PC game folder')
        : 'Genesis: ' + (x && x.key[0] === 'h' && !FP.rom93 ? 'open your NHLPA 93 ROM (in the game folder, or on the Fight colours tab)' : T.gen ? 'no picture' : 'open your NHL 94 ROM'));
      fig.appendChild(cap); return fig;
    }
    const wrap = document.createElement('div'); wrap.className = 'rset-wrap' + (live ? ' main' : ''); wrap._oy = originY(f) * scale;
    const cv = document.createElement('canvas'); cv.className = 'pix'; paint(cv, f, g !== 'gen' ? pcColour(pal) : genColour(pal), scale);
    wrap.appendChild(cv);
    if (live) {
      const ov = document.createElement('canvas'); ov.className = 'ov'; ov.dataset.game = g; wrap.appendChild(ov);
      ov._f = f; ov._scale = scale;
      const at = (ev) => {
        const r = cv.getBoundingClientRect(), x = Math.floor((ev.clientX - r.left) / r.width * f.width), y = Math.floor((ev.clientY - r.top) / r.height * f.height);
        return x >= 0 && y >= 0 && x < f.width && y < f.height ? f.pixels[y * f.width + x] : null;
      };
      const target = (p) => {
        if (p == null) return null;
        if (g === 'gen') return p ? { kind: 'gen', n: p & 15 } : null;
        return p >= R.FIRST && p !== 255 && partOf(p) ? { kind: 'pc', v: p } : null;
      };
      cv.addEventListener('mousemove', (ev) => {
        const p = at(ev), t = target(p);
        cv.title = t ? targetName(t) + (g === 'pc' ? ' · ' + partOf(p) : ' · ' + R.GEN_NAMES[t.n]) + (paints(ev) ? ' → click gives it the selected colour' : ' → click selects it')
          : p != null && p !== 255 && (g === 'pc' || p) ? 'not a uniform colour (skin, skates and sticks stay the art team\'s)' : '';
        const h = t ? (g === 'gen' ? 32 + t.n : t.v) : null;
        if ($('rset-hover-outline').checked && h !== T.hover) { T.hover = h; drawOverlays(); }
      });
      cv.addEventListener('mouseleave', () => { T.hover = null; drawOverlays(); });
      cv.addEventListener('click', (ev) => { const t = target(at(ev)); if (t) clickTarget(t, ev); });
      cv.addEventListener('contextmenu', (ev) => { ev.preventDefault(); const t = target(at(ev)); if (t) pickFrom(t); });
    }
    cap.textContent = (caption ? caption + ' · ' : '') + x.label + ' · ' + (g === 'flat' ? 'flat (what you paint)' : g === 'cart' ? 'PC on cartridge (Genesis colours)' : g === 'pc' ? 'PC' + (x.key[0] === 'h' || /^g\d+$/.test(x.key) ? ' (Abdul\'s drawing)' : '') : 'Genesis' + (x.key[0] === 'p' ? ' (backport)' : x.key[0] === 'h' ? ' (NHLPA 93)' : ''));
    // (what each picture is and where it runs, above it: Abdul 2026-12-08 "there's 3 sprites, what are each of them?")
    const head = document.createElement('div'); head.className = 'rset-fighead';
    const WHERE = { flat: ['Flat', 'what you paint: one colour a part; the panes beside it show the shading made from it'], pc: ['PC', 'PC sprites (full colour), as NHL 95 PC draws them'], cart: ['PC on cartridge', 'real cartridge (ROM) and native port with PC sprites on: Genesis colours'], gen: ['Genesis', 'real cartridge (ROM) and native port with PC sprites off: the cartridge\'s own sprites'] };
    head.innerHTML = '<b>' + WHERE[g][0] + '</b><span>' + WHERE[g][1] + '</span>';
    fig.append(head, wrap, cap);
    return fig;
  }
  /** outline, on the big frames, the pixels of the hovered colour (a PC number, or 32 + a Genesis colour) */
  function drawOverlays() {
    for (const o of $('rset-stage').querySelectorAll('canvas.ov')) {
      const f = o._f, s = o._scale; o.width = f.width * s; o.height = f.height * s; o.style.width = o.width + 'px'; o.style.height = o.height + 'px';
      const ctx = o.getContext('2d'); ctx.clearRect(0, 0, o.width, o.height);
      const want = T.hover; if (want == null) continue;
      const set = new Set(Array.isArray(want) ? want : [want]), w0 = Array.isArray(want) ? want[0] : want;
      if ((o.dataset.game === 'gen') !== (w0 < R.FIRST)) continue; // (a PC number is 0x90 up, a Genesis colour 32 + n)
      const on = (x, y) => x >= 0 && y >= 0 && x < f.width && y < f.height && set.has(f.pixels[y * f.width + x]);
      // (outline only, no fill: the painted colour shows as it is under the pointer; Abdul 2026-12-11)
      ctx.beginPath(); let n = 0;
      for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) {
        if (!on(x, y)) continue; n++;
        const X0 = x * s, Y0 = y * s;
        if (!on(x, y - 1)) { ctx.moveTo(X0, Y0); ctx.lineTo(X0 + s, Y0); }
        if (!on(x, y + 1)) { ctx.moveTo(X0, Y0 + s); ctx.lineTo(X0 + s, Y0 + s); }
        if (!on(x - 1, y)) { ctx.moveTo(X0, Y0); ctx.lineTo(X0, Y0 + s); }
        if (!on(x + 1, y)) { ctx.moveTo(X0 + s, Y0); ctx.lineTo(X0 + s, Y0 + s); }
      }
      ctx.lineWidth = Math.max(2, s / 5); ctx.strokeStyle = '#ff00ff'; ctx.stroke(); ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke();
      o.dataset.outlined = String(n);
    }
  }
  function renderPreview(recolor) {
    const box = $('rset-stage'); box.innerHTML = ''; const e = cur();
    const scale = Number($('rset-scale').value); $('rset-scale-val').textContent = scale + '×';
    const list = frames();
    if (!pairOf() && list.length) T.frame = (list.find((x) => x.key === 'p369') || list[0]).key;
    const x = pairOf(); $('rset-frame').value = x ? x.label : '';
    $('rset-frame-slider').max = String(Math.max(0, list.length - 1)); $('rset-frame-slider').value = String(Math.max(0, list.indexOf(x)));
    $('rset-preview-note').textContent = list.length + ' frames: 94G, 93G only, PC only';
    if (!e) { box.innerHTML = '<p class="jed-empty" style="display:block">Open roster sets, then your NHL 95 PC game folder (top right) and NHL 94 ROM for the sprites.</p>'; return; }
    const before = $('rset-before').checked, games = shownViews();
    // (one row, centred both ways in the stage by margin: auto, which never pushes it past the top when it is taller)
    const row = document.createElement('div'); row.className = 'rset-row'; box.appendChild(row);
    for (const gg of games) {
      if (before) row.appendChild(bigFrame(gg, orig(e), Math.max(1, Math.round(scale * 0.6)), false, 'before'));
      row.appendChild(bigFrame(gg, now(e), scale, true, before ? 'now' : ''));
    }
    // line the frames up on their 0,0 point: the same row of pixels for all of them
    const wraps = [...box.querySelectorAll('.rset-wrap')], top = Math.max(0, ...wraps.map((w) => w._oy || 0));
    for (const w of wraps) w.style.marginTop = (top - (w._oy || 0)) + 'px';
    drawOverlays();
    const strip = $('rset-strip');
    for (const t of strip.children) {
      const on = t.dataset.frame === T.frame; t.setAttribute('aria-selected', String(on));
      if (on && !recolor && t.scrollIntoView) t.scrollIntoView({ block: 'nearest' });
    }
    if (strip.dataset.game !== thumbGame() || strip.dataset.key !== framesCache.key) buildStrip();
    else if (recolor) { cancelAnimationFrame(pending); pending = requestAnimationFrame(() => { for (const t of strip.children) if (t.dataset.visible) paintThumb(t); }); }
  }
  let pending = 0, thumbObserver = null;
  function thumbColour(g) { const e = cur(); if (!e) return null; const c = now(e); const p = g === 'pc' ? pcPal(c) : genPal(c); return p ? (g === 'pc' ? pcColour(p) : genColour(p)) : null; }
  /** the strip's thumbnails: the game being edited when it is shown, else the one shown */
  const thumbGame = () => { const g = new Set(shownViews().map((v) => (v === 'gen' ? 'gen' : 'pc'))); return g.size > 1 ? T.edit : g.has('gen') ? 'gen' : 'pc'; };
  function paintThumb(t) {
    // (the game being edited when it can draw this frame, else the other: a thumb is never blank while either has a picture)
    const x = frames().find((y) => y.key === t.dataset.frame); if (!x) return;
    for (const g of [t.dataset.game, t.dataset.game === 'pc' ? 'gen' : 'pc']) {
      const f = x[g](), col = thumbColour(g);
      if (has(f) && col) { paint(t.querySelector('canvas'), f, col, 0); return; }
    }
  }
  function buildStrip() {
    const strip = $('rset-strip'), g = thumbGame(), list = frames(); strip.innerHTML = ''; strip.dataset.game = g; strip.dataset.key = framesCache.key;
    if (thumbObserver) thumbObserver.disconnect();
    thumbObserver = new IntersectionObserver((l) => { for (const en of l) { en.target.dataset.visible = en.isIntersecting ? '1' : ''; if (en.isIntersecting) paintThumb(en.target); } }, { root: strip, rootMargin: '200px' });
    for (const x of list) {
      const t = document.createElement('button'); t.type = 'button'; t.className = 'jed-thumb'; t.dataset.frame = x.key; t.dataset.game = g;
      t.title = x.label; t.setAttribute('aria-selected', String(x.key === T.frame));
      const c = document.createElement('canvas'); c.width = 1; c.height = 1;
      const cap = document.createElement('span'); cap.className = 'rset-thumbcap'; cap.textContent = x.label;
      t.append(c, cap); t.addEventListener('click', () => setFrame(x.key));
      strip.appendChild(t); thumbObserver.observe(t);
    }
  }
  function stepFrame(d) {
    const list = frames(); if (!list.length) return;
    const at = Math.max(0, list.indexOf(pairOf()));
    setFrame(list[Math.max(0, Math.min(list.length - 1, at + d))].key);
  }

  // ---- export ----
  /** jerseyfixes.txt lines: each edited entry once for every set that wears it (its season and jersey name), no repeats */
  function exportText() {
    const lines = [], done = new Map(); let n = 0;
    for (const e of T.entries) {
      if (!T.edits.has(e.id)) continue;
      const f = R.diffFields(orig(e), T.edits.get(e.id)); if (!f) continue;
      for (const m of e.members) {
        if (!m.set.season) continue;
        // (the game gives the Sega CD the cartridge's 1992-93 lines; a Sega CD line only for a jersey split off as its own)
        if (m.set.season === '1992-93-segacd' && e.members.some((o) => o.set.season === '1992-93-cart')) continue;
        const k = m.set.season + ' ' + m.jersey.team + ' ' + m.jersey.jersey;
        if (done.has(k)) { if (done.get(k) !== f) lines.push('# ' + m.set.label + ': ' + k + ' is another jersey in another set; this line wins'); else continue; }
        done.set(k, f); lines.push(k + ' ' + f); n++;
      }
    }
    return { text: R.exportLines([], []).text + lines.join('\n') + (lines.length ? '\n' : ''), lines: n };
  }
  function renderOut() {
    const o = exportText(); $('rset-out').value = o.text;
    $('rset-count').textContent = o.lines ? o.lines + ' line' + (o.lines > 1 ? 's' : '') : 'nothing edited yet';
  }
  function setEdit(m) { T.edit = m; if (m === 'gen' && T.sel.kind !== 'gen') T.sel = { kind: 'gen', n: 12 }; if (m === 'pc' && T.sel.kind === 'gen') T.sel = { kind: 'part', part: 'body' }; renderPalette(); renderPreview(false); }
  /** a view button: shows or hides that sprite (All: every one); one at least stays */
  function setView(v) {
    if (v === 'both') T.views = new Set(VIEW_ORDER);
    else if (T.views.has(v)) { T.views.delete(v); if (!shownViews().length) T.views.add(v); }
    else T.views.add(v);
    try { localStorage.setItem('nhl9x-rjed-views', JSON.stringify([...T.views])); } catch (e) { /* private mode */ }
    renderPalette(); renderPreview(false);
  }
  /** Shaded / Flat: paint exact shades, or each zone one prime with shades made on switch to Shaded */
  function setPaint(flat) {
    const was = T.paintFlat;
    if (was !== flat) {
      const e = cur();
      if (e && now(e).pc) {
        if (flat) syncFlatAnchors(e);
        else if ((T.flatSet.get(e.id) || new Map()).size) restyleFromFlats(e);
      }
    }
    T.paintFlat = flat; if (flat) T.views.add('flat');
    try { localStorage.setItem('nhl9x-rjed-paint', flat ? 'flat' : 'shaded'); } catch (e) { /* private mode */ }
    if (T.sel.kind === 'pal') T.sel = { kind: 'part', part: 'body' };
    setEdit('pc');
    X.status(flat ? 'Painting flat: each part one prime colour; switching to Shaded makes its shades from that prime' : 'Painting exact shades: right-click picks the pixel colour as it is');
    renderAll();
  }

  /** until the game files the 95 PC switch asked for are in (X.loaded runs), at most 20 s */
  function waitLoaded() {
    return new Promise((res) => { const t = setTimeout(res, 20000); X.loaded.push(() => { clearTimeout(t); res(); }); });
  }
  function tab(on) {
    $('tab-rset').setAttribute('aria-selected', String(on));
    $('rset-main').hidden = !on;
    if (on) {
      for (const id of ['tab-jerseys', 'tab-ice', 'tab-fight']) $(id).setAttribute('aria-selected', 'false');
      document.querySelector('main.jed-main').hidden = true; $('ice-main').hidden = true; $('fight-main').hidden = true;
      X.guard(async () => {
        // (the roster sets' PC side is NHL 95 PC's: with the server's 94 and 95 PC both there, switch to 95 PC)
        const b95 = $('jed-game-95'); if (st().game !== '95' && b95 && !b95.hidden && !$('jed-game').hidden) { b95.click(); await waitLoaded(); }
        await findRom94(); await loadPairs(); regroup(); framesCache.key = ''; buildStrip(); renderAll(); })();
      if (!T.sets.length) X.status('Open a league on Teams & players (or All leagues / Open leagues… here) to edit its jerseys; the 1992-93 and 1993-94 ones come from your NHL 94 ROM and NHL 95 PC folder');
    }
  }
  function wireSplit() {
    const KEY = 'rset.stripHeight', strip = $('rset-strip'), bar = $('rset-split');
    const set = (h) => { strip.style.setProperty('--strip-h', Math.round(h) + 'px'); };
    try { const saved = Number(localStorage.getItem(KEY)); if (saved > 40) set(saved); } catch (err) { /* none */ }
    bar.addEventListener('pointerdown', (e) => {
      bar.setPointerCapture(e.pointerId); bar.classList.add('drag');
      const y0 = e.clientY, h0 = strip.getBoundingClientRect().height, col = strip.parentElement.getBoundingClientRect().height;
      const move = (m) => set(Math.max(90, Math.min(col - 220, h0 - (m.clientY - y0))));
      const up = () => { bar.classList.remove('drag'); bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up);
        try { localStorage.setItem(KEY, String(Math.round(strip.getBoundingClientRect().height))); } catch (err) { /* none */ } };
      bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
    });
  }
  function wire() {
    $('tab-rset').addEventListener('click', () => tab(true));
    for (const id of ['tab-jerseys', 'tab-ice', 'tab-fight']) $(id).addEventListener('click', () => tab(false));
    $('rset-all').addEventListener('click', X.guard(async () => { await openAllLeagues(); }));
    $('rset-open').addEventListener('click', () => { $('rset-folder').value = ''; $('rset-folder').click(); });
    $('rset-folder').addEventListener('change', X.guard(async (e) => { if (e.target.files.length) await openFolder(e.target.files); }));
    $('rset-filter').addEventListener('input', renderList);
    $('rset-open-rom94').addEventListener('click', () => { $('rset-rom94-file').value = ''; $('rset-rom94-file').click(); });
    $('rset-rom94-file').addEventListener('change', X.guard(async (e) => {
      const f = e.target.files[0]; if (!f) return;
      T.rom94 = null; T.gen = null; $('rset-rom94-note').textContent = 'not open';
      try { await tryRom94(new Uint8Array(await f.arrayBuffer()), f.name); } finally { regroup(); framesCache.key = ''; buildStrip(); renderAll(); }
    }));
    document.querySelectorAll('[data-redit]').forEach((b) => b.addEventListener('click', () => setEdit(b.dataset.redit)));
    document.querySelectorAll('[data-rview]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.rview)));
    document.querySelectorAll('[data-rpaint]').forEach((b) => b.addEventListener('click', () => setPaint(b.dataset.rpaint === 'flat')));
    const keyOf = () => 'c' + T.entry + JSON.stringify(T.sel);
    ['r', 'g', 'b'].forEach((k, i) => {
      const fromUi = (v) => { const c = selColour().slice(); c[i] = T.sel.kind === 'gen' ? Math.round(Number(v) * 255 / 7) : Number(v); return c; };
      $('rset-' + k).addEventListener('input', (e) => { if (cur()) setTarget(T.sel, fromUi(e.target.value), 'rgb ' + keyOf()); });
      $('rset-' + k + 'n').addEventListener('change', (e) => { if (cur()) setTarget(T.sel, fromUi(Math.max(0, Math.min(Number(e.target.max), Number(e.target.value) || 0))), 'rgb ' + keyOf()); });
    });
    $('rset-hex').addEventListener('input', (e) => {
      const m = /^#?([0-9a-f]{6})$/i.exec(e.target.value.trim()); e.target.classList.toggle('bad', !m);
      if (m && cur()) setTarget(T.sel, R.parseHex6(m[1]), 'hex ' + keyOf());
    });
    $('rset-hex').addEventListener('blur', () => renderColor());
    $('rset-picker').addEventListener('input', (e) => { if (cur()) setTarget(T.sel, R.parseHex6(e.target.value), 'picker ' + keyOf()); });
    // Bright: the colour's OKLab lightness, its hue kept (from the colour the drag started on: no drift)
    let lightFrom = null;
    $('rset-light').addEventListener('input', (e) => {
      if (!cur() || T.sel.kind === 'gen') return;
      if (!lightFrom) lightFrom = selColour().slice();
      setTarget(T.sel, R.withLight(lightFrom, Number(e.target.value)).rgb, 'light ' + keyOf());
    });
    $('rset-light').addEventListener('change', () => { lightFrom = null; renderColor(); });
    wireRef();
    $('rset-crest-body').addEventListener('click', () => { const e = cur(); if (e && now(e).pc) setTarget({ kind: 'pc', v: R.CREST[Math.floor(T.cell / 5)][T.cell % 5] }, now(e).pc[R.BODY - R.FIRST]); });
    $('rset-crest-fill').addEventListener('click', () => {
      const e = cur(); if (!e || !now(e).pc) return; remember(); const c = now(e).pc, b = c[R.BODY - R.FIRST];
      for (const v of R.CREST.flat()) c[v - R.FIRST] = b.slice(); renderEdited();
    });
    $('rset-crest-mirror').addEventListener('click', () => {
      const e = cur(); if (!e || !now(e).pc) return; remember(); const c = now(e).pc;
      for (const row of R.CREST) { const cs = row.map((v) => c[v - R.FIRST]); row.forEach((v, k) => { c[v - R.FIRST] = cs[4 - k].slice(); }); }
      renderEdited();
    });
    // Import a 5 x 4 crest picture (Abdul 2026-12-24): button, or a picture dropped on the crest; Export saves one
    const importCrest = X.guard(async (file) => {
      const e = cur(); if (!e || !now(e).pc) throw new Error('Pick a jersey with PC colours first');
      if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('Not a picture: ' + (file && file.name));
      const bmp = await createImageBitmap(file), w = bmp.width, h = bmp.height;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
      const px = g.getImageData(0, 0, w, h).data, c = now(e).pc;
      remember(); const cells = R.crestFromRgba(px, w, h, c[R.BODY - R.FIRST]);
      R.CREST.flat().forEach((v, i) => { c[v - R.FIRST] = cells[i]; }); renderEdited();
      X.status(e.team + ' ' + e.label + ': crest read from ' + file.name + ' (' + w + ' × ' + h + (w === 5 && h === 4 ? ', pixel for pixel' : ', scaled to 5 × 4' + (Math.abs(w / h - 1.25) > 0.05 ? ', stretched to fit' : '')) + '; Undo to take it back)');
    });
    $('rset-crest-import').addEventListener('click', () => { const e = cur(); if (e && now(e).pc) $('rset-crest-file').click(); else X.status('Pick a jersey with PC colours first'); });
    $('rset-crest-file').addEventListener('change', async (ev) => { const f = ev.target.files[0]; ev.target.value = ''; if (f) await importCrest(f); });
    $('rset-crest').addEventListener('dragover', (ev) => { if (ev.dataTransfer && [...ev.dataTransfer.types].includes('Files')) { ev.preventDefault(); $('rset-crest').classList.add('drop'); } });
    $('rset-crest').addEventListener('dragleave', () => $('rset-crest').classList.remove('drop'));
    $('rset-crest').addEventListener('drop', async (ev) => { ev.preventDefault(); $('rset-crest').classList.remove('drop'); const f = ev.dataTransfer.files[0]; if (f) await importCrest(f); });
    $('rset-crest-export').addEventListener('click', X.guard(() => {
      const e = cur(); if (!e || !now(e).pc) throw new Error('Pick a jersey with PC colours first');
      const cv = document.createElement('canvas'); cv.width = 5; cv.height = 4;
      cv.getContext('2d').putImageData(new ImageData(R.crestRgba(now(e).pc, true), 5, 4), 0, 0);
      const a = document.createElement('a'); a.download = (e.team + '-' + e.label).replace(/[^\w-]+/g, '_') + '-crest.png'; a.href = cv.toDataURL('image/png'); a.click();
    }));
    $('rset-pc2gen').addEventListener('click', X.guard(() => {
      const e = cur(); if (!e) return; const c = now(e); if (!c.pc || !c.gen) throw new Error('This jersey needs both a PC and a Genesis row');
      remember(); c.gen = R.pcToGen(c.pc, c.gen, FIT()); renderEdited(); X.status(e.team + ' ' + e.label + ': Genesis colours made from the PC ones (Undo to take it back)');
    }));
    $('rset-pc2gen-all').addEventListener('click', X.guard(() => {
      const list = T.entries.filter((e) => { const c = now(e); return c.pc && c.gen; }); if (!list.length) throw new Error('No jersey has both PC and Genesis colours');
      for (const e of list) T.undo.push({ id: e.id, c: R.cloneColours(now(e)) });
      T.redo = []; for (const e of list) { const c = now(e); c.gen = R.pcToGen(c.pc, c.gen, FIT()); }
      renderAll(); X.status(list.length + ' jerseys: Genesis colours made from the PC ones (Undo takes them back one by one)');
    }));
    $('rset-back').addEventListener('click', () => { const t = document.getElementById('tab-league'); if (t) t.click(); });
    $('rset-gen2pc').addEventListener('click', X.guard(() => {
      const e = cur(); if (!e) return; const c = now(e); if (!c.pc || !c.gen) throw new Error('This jersey needs both a PC and a Genesis row');
      remember(); c.pc = R.genToPc(c.gen, c.pc); renderEdited(); X.status(e.team + ' ' + e.label + ': PC parts made from the Genesis colours, crest kept (Undo to take it back)');
    }));
    // (another style starts at its own 75%: the depth read off a jersey's 95 PC shades is no Even steps depth. Sweden's yellow
    // read 80% and went a shade darker than every other jersey in Even steps)
    document.querySelectorAll('[data-rstyle]').forEach((b) => b.addEventListener('click', () => {
      const e = cur(), same = e && styleOf(e).mode === b.dataset.rstyle;
      setStyle(b.dataset.rstyle, same ? Number($('rset-depth').value) / 100 : b.dataset.rstyle === 'gen' || b.dataset.rstyle === 'mod' ? 1 : R.PC_DEPTH);
    }));
    $('rset-depth').addEventListener('input', (ev) => {
      const e = cur(); if (!e) return; const st0 = styleOf(e); $('rset-depth-val').textContent = ev.target.value + '%';
      if (st0.mode !== 'flat') setStyle(st0.mode, Number(ev.target.value) / 100, 'depth ' + e.id);
    });
    // (double-click the slider: back to the style's own depth, 75% (95 PC, Soft steps) or 100% (Genesis steps))
    $('rset-depth').addEventListener('dblclick', () => {
      const e = cur(); if (!e) return; const st0 = styleOf(e); if (st0.mode === 'flat' || st0.mode === 'mod') return;
      const d = st0.mode === 'gen' ? 1 : R.PC_DEPTH; setStyle(st0.mode, d, 'depth ' + e.id);
      $('rset-depth').value = String(Math.round(d * 100)); $('rset-depth-val').textContent = Math.round(d * 100) + '%';
    });
    try { $('rset-follow').checked = localStorage.getItem('rset.follow') === '1'; } catch (err) { $('rset-follow').checked = false; }
    $('rset-follow').addEventListener('change', (ev) => { try { localStorage.setItem('rset.follow', ev.target.checked ? '1' : '0'); } catch (err) { /* private */ } });
    $('rset-save').addEventListener('click', X.guard(async () => { await save(); }));
    document.addEventListener('league:dirty', () => { if (!$('rset-main').hidden) renderSave(); });
    // the jerseys list folds to a rail; the list and the palette columns take a drag on their edge
    const main = $('rset-main'), FOLD = 'rset.fold';
    const fold = (v) => { main.classList.toggle('rset-fold', v); try { localStorage.setItem(FOLD, v ? '1' : '0'); } catch (err) { /* private */ } };
    try { main.classList.toggle('rset-fold', localStorage.getItem(FOLD) === '1'); } catch (err) { /* private */ }
    main.addEventListener('click', (ev) => { if (ev.target.closest('[data-rfold]')) fold(!main.classList.contains('rset-fold')); });
    // (the palette folds to a rail as well: Abdul 2026-12-21)
    const PFOLD = 'rset.pfold', pfold = (v) => { main.classList.toggle('rset-pfold', v); try { localStorage.setItem(PFOLD, v ? '1' : '0'); } catch (err) { /* private */ } };
    try { main.classList.toggle('rset-pfold', localStorage.getItem(PFOLD) === '1'); } catch (err) { /* private */ }
    main.addEventListener('click', (ev) => { if (ev.target.closest('[data-pfold]')) { pfold(!main.classList.contains('rset-pfold')); refDraw(); } });
    if (window.PaneResize) window.PaneResize.attach(main, 'rset.cols', [
      { pane: $('rset-left'), side: 'right', prop: '--rset-c1', min: 160, max: 520 },
      { pane: $('rset-mid'), side: 'right', prop: '--rset-c2', min: 300, max: 900 }
    ]);
    $('rset-undo').addEventListener('click', () => swap(T.undo, T.redo));
    // ---- .ACT (Abdul 2026-12-11: load the sprites into Photoshop): sprite-colour space, entry i = raw sprite pixel i
    const actPal = (e) => (T.edit === 'gen' ? genPal(now(e)) : pcPal(now(e)) || (now(e).pc ? Array.from({ length: 256 }, (_, v) => (v >= R.FIRST ? now(e).pc[v - R.FIRST] : [0, 0, 0])) : null));
    $('rset-act-out').addEventListener('click', () => {
      const e = cur(); if (!e) return; const pal = actPal(e);
      if (!pal) { X.status('Open the jersey\'s ' + (T.edit === 'gen' ? 'NHL 94 ROM' : 'PC colours') + ' first', true); return; }
      const out = new Uint8Array(772);
      pal.slice(0, 256).forEach((c, i) => { if (c) out.set(c.map((x) => Math.max(0, Math.min(255, Math.round(x)))), i * 3); });
      out[768] = (pal.length >> 8) & 255; out[769] = pal.length & 255; out[770] = 0xFF; out[771] = 0xFF;
      X.download(out, (e.team + '-' + e.label).replace(/[^A-Za-z0-9-]+/g, '_') + (T.edit === 'gen' ? '-genesis' : '-pc') + '.act');
      X.status(e.team + ' ' + e.label + ': ' + (T.edit === 'gen' ? 'Genesis' : 'PC') + ' palette exported as .ACT');
    });
    $('rset-act-in').addEventListener('click', () => $('rset-act-file').click());
    $('rset-act-file').addEventListener('change', async () => {
      const f = $('rset-act-file').files[0]; $('rset-act-file').value = ''; const e = cur(); if (!f || !e) return;
      const b = new Uint8Array(await f.arrayBuffer());
      if (b.length !== 768 && b.length !== 772) { X.status(f.name + ': not an .ACT (768 or 772 bytes, this is ' + b.length + ')', true); return; }
      const at = (i) => [b[i * 3], b[i * 3 + 1], b[i * 3 + 2]], col = now(e), was = actPal(e);
      let n = 0;
      if (T.edit === 'gen') {
        if (!col.gen) return; remember();
        for (let k = 0; k < 16; k++) { const g = R.genOf(at(32 + k)); if (g !== col.gen[k]) { col.gen[k] = g; n++; } }
      } else {
        if (!col.pc) return; remember();
        // (only the numbers that changed against what Export .ACT writes: colours the sprite takes from the game stay)
        for (let v = R.FIRST; v < 256; v++) { const c = at(v); if (!was || !was[v] || R.hex6(c) !== R.hex6(was[v].map(Math.round))) { if (R.hex6(c) !== R.hex6(col.pc[v - R.FIRST])) n++; col.pc[v - R.FIRST] = c; } }
        T.flatSet.delete(e.id); T.flatMemo.delete(e.id); T.design.delete(e.id);
        follow(col);
      }
      renderEdited();
      X.status(f.name + ': ' + n + ' colour(s) changed in ' + e.team + ' ' + e.label + ' (Undo takes it back)');
    });
    $('rset-redo').addEventListener('click', () => swap(T.redo, T.undo));
    // Sega CD's own: split the Sega CD's copy of this 1992-93 jersey off (it starts as it is now), or join it back
    $('rset-sega').addEventListener('click', () => {
      const e = cur(); if (!e) return;
      const sega = e.members.find((m) => m.set.season === '1992-93-segacd'); if (!sega) return;
      const key = sega.jersey.key, id = '1992-93-segacd ' + key;
      if (e.members.length > 1) { T.edits.set(id, R.cloneColours(now(e))); T.segaOwn.add(key); regroup(); T.entry = id; X.status(e.team + ' ' + sega.jersey.jersey + ': the Sega CD now has its own jersey (exported as 1992-93-segacd lines over the cartridge\'s)'); }
      else { T.segaOwn.delete(key); T.edits.delete(id); regroup(); const back = T.entries.find((x) => x.members.some((m) => m.set.season === '1992-93-segacd' && m.jersey.key === key)); if (back) T.entry = back.id; X.status(e.team + ' ' + sega.jersey.jersey + ': the Sega CD wears the cartridge\'s jersey again'); }
      T.undo = []; T.redo = []; buildStrip(); renderAll();
    });
    $('rset-revert').addEventListener('click', () => { const e = cur(); if (!e) return; remember(); T.edits.set(e.id, R.cloneColours(first(e))); T.style.delete(e.id); T.design.delete(e.id); renderEdited(); });
    $('rset-export').addEventListener('click', X.guard(() => {
      const o = exportText(); if (!o.lines) throw new Error('Nothing edited yet');
      X.download(new TextEncoder().encode(o.text), 'jerseyfixes-studio.txt');
      X.status('jerseyfixes-studio.txt: ' + o.lines + ' line(s) for mods/rosters-modern/jerseyfixes.txt');
    }));
    $('rset-import').addEventListener('click', () => { $('rset-import-file').value = ''; $('rset-import-file').click(); });
    $('rset-import-file').addEventListener('change', X.guard(async (e) => {
      const f = e.target.files[0]; if (!f) return; if (!allSets().length) throw new Error('Open roster sets, your NHL 94 ROM or your NHL 95 PC folder first');
      const text = await f.text(); let applied = 0;
      const entryOf = new Map(); for (const en of T.entries) for (const m of en.members) entryOf.set(m.jersey, en);
      for (const s of allSets()) applied += R.applyLines(s, text, (j) => now(entryOf.get(j))).applied;
      T.undo = []; T.redo = []; renderAll(); X.status(f.name + ': ' + applied + ' line(s) applied (undo history cleared)');
    }));
    $('rset-fback').addEventListener('click', () => frameBack(-1));
    $('rset-ffwd').addEventListener('click', () => frameBack(1));
    $('rset-main').addEventListener('mouseup', (e) => { if (e.button === 3 || e.button === 4) { e.preventDefault(); frameBack(e.button === 3 ? -1 : 1); } });
    $('rset-prev').addEventListener('click', () => stepFrame(-1));
    $('rset-next').addEventListener('click', () => stepFrame(1));
    $('rset-frame-slider').addEventListener('input', (e) => { const x = frames()[Number(e.target.value)]; if (x) setFrame(x.key); });
    $('rset-frame').addEventListener('change', (e) => {
      // "94G:12", "PC:369", "93G:353" or a bare number (a 94G frame); the first pair that has it
      const m = /^\s*(?:(94g|93g|pc|g)\s*:?\s*)?(\d+)\s*$/i.exec(e.target.value); if (!m) return;
      const kind = (m[1] || '94g').toLowerCase(), n = m[2];
      const x = frames().find((y) => (kind === 'pc' ? new RegExp('PC:' + n + '$') : new RegExp('^' + (kind === '93g' ? '93G' : '94G') + ':' + n + '( |$)')).test(y.label));
      if (x) setFrame(x.key); else X.status('No frame ' + e.target.value + ' in the list');
    });
    $('rset-scale').addEventListener('input', () => renderPreview(false));
    $('rset-skip-empty').addEventListener('change', () => { framesCache.key = ''; buildStrip(); renderPreview(false); });
    $('rset-before').addEventListener('change', () => renderPreview(false));
    $('rset-hover-outline').addEventListener('change', () => { T.hover = null; drawOverlays(); });
    document.addEventListener('keydown', (e) => {
      if ($('rset-main').hidden) return;
      if ((e.ctrlKey || e.metaKey) && !/textarea|input/i.test(e.target.tagName)) {
        const k = e.key.toLowerCase();
        if (k === 's' && (T.leagueOnly || T.allLeagues)) { e.preventDefault(); X.guard(save)(); return; }
        if (k === 'z' && !e.shiftKey) { swap(T.undo, T.redo); e.preventDefault(); }
        else if ((k === 'z' && e.shiftKey) || k === 'y') { swap(T.redo, T.undo); e.preventDefault(); }
        return;
      }
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !/textarea/i.test(e.target.tagName) && !(e.target.tagName === 'INPUT' && e.target.type === 'text')) { frameBack(e.key === 'ArrowLeft' ? -1 : 1); e.preventDefault(); return; }
      if (/input|select|textarea/i.test(e.target.tagName)) return;
      if (e.key === 'Tab' && !e.shiftKey && !e.altKey) { setEdit(T.edit === 'pc' ? 'gen' : 'pc'); e.preventDefault(); return; }
      if (e.key === 'PageDown' || e.key === '.') { stepFrame(1); e.preventDefault(); return; }
      if (e.key === 'PageUp' || e.key === ',') { stepFrame(-1); e.preventDefault(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const vis = [...$('rset-list').querySelectorAll('.item')].map((d) => d.dataset.id); if (!vis.length) return;
        const i = vis.indexOf(T.entry), n = Math.max(0, Math.min(vis.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
        T.entry = vis[n]; lastKey = null; renderAll(); e.preventDefault();
      }
    });
    X.loaded.push(() => { framesCache.key = ''; regroup(); if (!$('rset-main').hidden) X.guard(async () => { await findRom94(); await loadPairs(); FP.rom93 = FP.rom93 || null; await findRom93(); framesCache.key = ''; regroup(); buildStrip(); renderAll(); })(); });
    wireSplit();
  }
  wire();
  /** the Genesis picture paired with PC frame p (0-based): { label, g } a 94G frame, { label, back } the backport's, or null */
  function genForPc(p) {
    const P = FP.pairs; if (!P) return null;
    const m = P.g94.find((x) => x[1] === p); if (m) return { label: '94G:' + m[0] + ' PC:' + p, g: m[0] };
    const b = backFrame(p); return b ? { label: 'PC:' + p + ' · backport', back: b } : null;
  }
  /**
   * The league open on Teams & players (league.js), alone: its jerseys, edited here, go back into its colours.csv and
   * pcjerseys.csv (leagueEdits). quiet: no status line and no redraw (the league tab is showing).
   */
  function openLeague(files, label, team, quiet) {
    const set = R.openSet(files);
    set.label = label; set.order = 0; set.league = true;
    T.sets = [set]; T.leagueOnly = true; T.allLeagues = false; T.edits = new Map(); T.undo = []; T.redo = []; T.entry = null;
    regroup();
    if (team) { const e = T.entries.find((x) => x.team.toUpperCase() === String(team).toUpperCase()); if (e) T.entry = e.id; }
    if (quiet) return;
    X.status(label + ': ' + T.entries.length + ' jerseys. What you change here goes back into the league (colours.csv, pcjerseys.csv).');
    buildStrip(); renderAll();
  }
  /**
   * All leagues (Abdul 2026-12-21: "see all of the jerseys across all of the leagues ... edit every jersey in a list once and go
   * through every team once"): every league that comes with Studio (leagues/NAME) and the 1992-93 / 1993-94 PC jerseys
   * (leagues/extras/SEASON, their cartridge colours the ROM's own), each jersey once however many leagues wear it
   * (R.groupJerseys). Save writes each edited jersey into every league that wears it (server: api/league/jersey-sets/file).
   * keep: { team, label } the jersey to open again (after a save), or { match(entry) } the one to open (the Jersey library's
   * click: public/jlib.js)
   */
  // (All leagues: NHL 94's letters for a team that is the same club today, listed with it; Hartford, Quebec and the first
  // Winnipeg stay as they are, HFD, QUE, and WPG beside today's WPG)
  const NHL94_AS_TODAY = { ANH: 'ANA', LA: 'LAK', NJ: 'NJD', OTW: 'OTT', SJ: 'SJS', TB: 'TBL' };
  async function openAllLeagues(keep) {
    const r = await fetch('api/league/jersey-sets');
    if (!r.ok) throw new Error('All leagues needs Studio\'s own server (node server.js): the leagues that come with it are read from there');
    const list = await r.json();
    await findRom94();
    const sets = [];
    for (const d of list) {
      let files = d.files;
      if (d.extras) {
        // (an extras season has PC jerseys only: its teams are its rows' 95 PC codes, its cartridge colours the ROM's)
        const teams = [...new Set(files['pcjerseys.csv'].split(/\r?\n/).slice(1).map((l) => l.split(',')[0]).filter(Boolean))];
        files = Object.assign({ 'teams.csv': 'team,art\n' + teams.map((t) => t + ',' + t).join('\n') }, files);
      }
      const set = R.openSet(files);
      if (d.extras) {
        set.season = d.season;
        for (const j of set.jerseys) {
          if (j.gen) continue;   // (a row of the season's own colours.csv: edited here, laid over the ROM's)
          let g = null; try { g = T.rom94 && R.PCN.slice(0, 26).includes(j.team) ? NhlRom94.teamWords(T.rom94, j.team, j.jersey !== 'away') : null; } catch (err) { g = null; }
          j.gen = g ? Array.from(g) : null;
        }
      }
      set.label = d.extras ? R.seasonName(d.season) + ' (NHL 94)' : R.setName(d.name, set.season);
      set.order = d.order; set.src = { id: d.id, files: d.files, writable: d.writable, extras: !!d.extras };
      sets.push(set);
    }
    // (today's league first: the list goes team by team in its order; NHL 94's seasons after, their teams with today's)
    sets.sort((a, b) => Number(a.src.extras) - Number(b.src.extras) || b.order - a.order || a.label.localeCompare(b.label));
    T.sets = sets; T.leagueOnly = false; T.allLeagues = true; T.edits = new Map(); T.undo = []; T.redo = []; T.entry = null;
    await loadPairs(); regroup();
    if (keep) { const back = keep.match ? T.entries.find(keep.match) : T.entries.find((x) => x.team === keep.team && x.label === keep.label) || T.entries.find((x) => x.team === keep.team); if (back) T.entry = back.id; }
    X.status('All leagues: ' + sets.map((x) => x.label).join(', ') + ': ' + T.entries.length + ' jerseys, each once however many leagues wear it. Save puts a change into every league that wears it.');
    buildStrip(); renderAll();
  }
  /** All leagues' Save: each edited jersey into every league that wears it (the 1992-93 / 1993-94 ones: PC colours in pcjerseys.csv,
   *  cartridge colours as rows of their own colours.csv over the ROM's: Abdul 2026-12-23, Anaheim home reverted on Save) */
  async function saveAll() {
    const todo = new Map();   // set -> { 'pcjerseys.csv': rows, 'colours.csv': rows }
    let n = 0, genKept = 0;
    for (const e of T.entries) {
      if (!edited(e)) continue; n++;
      const c = T.edits.get(e.id), o = orig(e), genChanged = R.diffFields({ pc: null, gen: o.gen }, { pc: null, gen: c.gen }) !== '';
      for (const m of e.members) {
        const src = m.set.src; if (!src) continue;
        if (!todo.has(m.set)) todo.set(m.set, { 'pcjerseys.csv': [], 'colours.csv': [] });
        const row = { team: m.jersey.team, jersey: m.jersey.jersey, pc: m.jersey.pc ? c.pc : null, gen: null };
        todo.get(m.set)['pcjerseys.csv'].push(row);
        if (genChanged && m.jersey.gen) { if (src.writable.includes('colours.csv')) todo.get(m.set)['colours.csv'].push(Object.assign({}, row, { gen: c.gen })); else genKept++; }
      }
    }
    if (!n) { X.status('Nothing to save: every jersey is as the leagues have it'); return; }
    const done = [];
    for (const [set, byFile] of todo) {
      for (const [file, rows] of Object.entries(byFile)) {
        if (!rows.length || !set.src.writable.includes(file)) continue;
        // (an extras season's colours.csv: its edited rows only, made or added to here)
        const extrasCol = set.src.extras && file === 'colours.csv';
        const text = extrasCol ? R.upsertColours(set.src.files[file] || 'team,palette,colours,name\n', rows) : R.putColours(set.src.files[file], file, rows);
        if (text === set.src.files[file]) continue;
        const r = await fetch('api/league/jersey-sets/file?id=' + encodeURIComponent(set.src.id) + '&path=' + encodeURIComponent(file), { method: 'POST', body: text });
        if (!r.ok) throw new Error('Could not save ' + set.label + ' ' + file + ': ' + await r.text());
        done.push(set.label + ' ' + file);
      }
    }
    const e = cur(), keep = e ? { team: e.team, label: e.label } : null, frame = T.frame;
    await openAllLeagues(keep); T.frame = frame;
    X.status('Saved ' + n + ' jersey' + (n > 1 ? 's' : '') + ' into ' + (done.length ? done.join(', ') : 'no file (no change)') +
      (genKept ? '. ' + genKept + ' cartridge colour change' + (genKept > 1 ? 's' : '') + ' had no file to go in and were not saved' : ''));
  }
  /** Save: the league's jerseys go into its files and the league is saved (league.js), this jersey still the one open */
  async function save() {
    if (T.allLeagues) { await saveAll(); renderAll(); return; }
    const L = window.JedLeague; if (!L || !L.saveJerseys) return;
    const e = cur(), keep = e ? { team: e.team, label: e.label, frame: T.frame } : null;
    await L.saveJerseys();
    if (keep) { const back = T.entries.find((x) => x.team === keep.team && x.label === keep.label); if (back) T.entry = back.id; T.frame = keep.frame; }
    buildStrip(); renderAll();
    // (the jersey is always saved shaded: painting flat only makes the shades. Back to Shaded, to show what was saved)
    if (T.paintFlat) { setPaint(false); X.status('Saved with its shading (each part\'s shades made from its flat colour): back to painting Shaded'); }
  }
  /** the open league's edited jerseys: [{ team, jersey, record, gen, pc }] */
  function leagueEdits() {
    const out = [];
    for (const e of T.entries) {
      if (!edited(e)) continue;
      const c = T.edits.get(e.id);
      for (const m of e.members) if (m.set.league) out.push({ team: m.jersey.team, jersey: m.jersey.jersey, record: m.jersey.record, gen: c.gen, pc: m.jersey.pc ? c.pc : null });
    }
    return out;
  }
  window.JedRosterSets = { frames, loadPairs, genForPc, state: T, openFolder, openLeague, openAllLeagues, leagueEdits, tab, exportText, setEdit, setView };
}());
