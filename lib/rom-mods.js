/**
 * The NHL 94 source's ROM mods (lib/rom-mods.json, from NHL94Genesis mods/: tools/sync-rom-mods.js): how picks go
 * together, as its tools/mods.lib.js does it, and the rink pictures a look mod changes, for the ROM mods page.
 *
 *   resolve(data, names)  the mods built (needs first, in the build's order) or an Error naming the clash or unknown mod
 *   pulled(data, names)   name -> [the ticked mods that need it]
 *   clashes(data, names)  [[a, b]] pairs that cannot be built together
 *   command(names)        the build command for these picks
 *   parseJim(bytes)       a .map.jim: { tiles: [Uint8Array 64], pal: [64 words], w, h, map: [words] }
 *   genesisRgb(word)      a palette word's colour as the native port shows it
 *   rasterize(jim, pal)   RGBA of the whole map with these 64 palette words (index 0 of a line: pal[0], the backdrop)
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlRomMods = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const byName = (data) => new Map(data.mods.map((m) => [m.name, m]));
  function clashes(data, names) {
    const all = byName(data), out = [];
    for (const n of names) for (const c of (all.get(n) && all.get(n).conflicts) || []) if (names.includes(c)) out.push([n, c]);
    return out;
  }
  function resolve(data, names) {
    const all = byName(data), out = [];
    const add = (n, from) => {
      const m = all.get(n);
      if (!m) throw new Error('no mod ' + n + (from ? ' (needed by ' + from + ')' : ''));
      if (out.includes(m)) return;
      for (const d of m.needs || []) add(d, n);
      out.push(m);
    };
    for (const n of [...names].sort()) add(n);
    const bad = clashes(data, out.map((m) => m.name));
    if (bad.length) throw new Error('these mods cannot be built together: ' + bad.map((b) => b.join(' and ')).join('; '));
    return out;
  }
  function pulled(data, names) {
    const all = byName(data), by = new Map();
    const walk = (n, from) => { for (const d of (all.get(n) || {}).needs || []) { if (!by.has(d)) by.set(d, []); if (!by.get(d).includes(from)) by.get(d).push(from); walk(d, from); } };
    for (const n of names) walk(n, n);
    return by;
  }
  /** the build command; settings ({ VAR: value }, only those not the default) go through npm run mods --set */
  // sizes: the --sizes list (sizesArg; '' = the default sizes), only with the PC sprites (the one mod with more than one size)
  // also: more rosters in the same ROM (Studio league ids or folders: npm run mods --also, with a league)
  const command = (names, settings, league, sizes, also) => {
    const set = Object.entries(settings || {}).filter(([, v]) => v !== '' && v != null).sort();
    if (!names.length) return 'npm run build:retail';
    const sz = sizes && names.includes('pcsprites') ? ' --sizes ' + sizes : '';
    // (a league, a folder in the NHL 94 source's leagues/: npm run mods --league, which ticks expansion and sets LEAGUE_SET)
    const al = league && also && also.length ? ' --also ' + also.join(',') : '';
    if (set.length || league || sz) return 'npm run mods -- ' + [...names].sort().join(' ') + (league ? ' --league ' + (/\s/.test(league) ? '"' + league + '"' : league) : '') + al + set.map(([k, v]) => ' --set ' + k + '=' + v).join('') + sz;
    return 'npm run build -- --mods ' + [...names].sort().join(',');
  };
  /** the settings of the built mods (resolved): [{ mod, env, title, choices, value }], value = the picked or the first */
  function settingsOf(data, built, picked) {
    const out = [];
    for (const n of built) for (const st of ((data.mods.find((m) => m.name === n) || {}).settings || [])) {
      const v = picked && picked[st.env] != null && st.choices.some((c) => c.value === picked[st.env]) ? picked[st.env] : st.choices[0].value;
      out.push({ mod: n, env: st.env, title: st.title, choices: st.choices, value: v });
    }
    return out;
  }

  function parseJim(b) {
    const u16 = (o) => (b[o] << 8) | b[o + 1], u32 = (o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
    const po = u32(0), mo = u32(4), nt = u16(8), tiles = [];
    for (let t = 0; t < nt; t++) { const px = new Uint8Array(64); for (let i = 0; i < 32; i++) { const v = b[10 + t * 32 + i]; px[2 * i] = v >> 4; px[2 * i + 1] = v & 15; } tiles.push(px); }
    const pal = []; for (let i = 0; i < 64; i++) pal.push(u16(po + 2 * i));
    const w = u16(mo), h = u16(mo + 2), map = []; for (let i = 0; i < w * h; i++) map.push(u16(mo + 4 + 2 * i));
    return { tiles, pal, w, h, map, nt };
  }
  const LEVEL = [0, 52, 87, 116, 144, 172, 206, 255];
  const genesisRgb = (w) => [LEVEL[(w >> 1) & 7], LEVEL[(w >> 5) & 7], LEVEL[(w >> 9) & 7]];
  function rasterize(j, pal, rows) {
    const H = Math.min(j.h, rows || j.h), W = j.w * 8, out = new Uint8ClampedArray(W * H * 8 * 4);
    const rgb = pal.map(genesisRgb), back = rgb[0];
    for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < j.w; tx++) {
      const c = j.map[ty * j.w + tx], t = j.tiles[c & 0x7FF], line = (c >> 13) & 3, fx = c & 0x800, fy = c & 0x1000;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const v = t ? t[(fy ? 7 - y : y) * 8 + (fx ? 7 - x : x)] : 0, col = v ? rgb[line * 16 + v] : back, o = ((ty * 8 + y) * W + tx * 8 + x) * 4;
        out[o] = col[0]; out[o + 1] = col[1]; out[o + 2] = col[2]; out[o + 3] = 255;
      }
    }
    return { width: W, height: H * 8, rgba: out };
  }
  /**
   * The mods in folding groups (Studio's own grouping, for the Build ROM page and the league's ROM tab): a mod's group is
   * its parent's (mod.json group: nose4web, segacd) or the first group listing it; anything new lands in Other.
   */
  const GROUPS = [
    { id: 'league', title: 'League and season', mods: ['expansion', 'season', 'setuplines', 'fourlines', 'teamblock'] },
    { id: 'look', title: 'Jerseys, rink and look', mods: ['pcsprites', 'colourcards', 'ice-white', 'rink-solid', 'rink-modern', 'arenas', 'bench-floor', 'scorebox92', 'scorebox92colours', 'ticker', 'rink-art'] },
    { id: 'play', title: 'Gameplay', mods: ['fakeshot', 'droppass', 'shotblock', 'moves', 'fight', 'cpu'] },
    { id: 'fixes', title: 'Fixes and performance', mods: ['speed', 'nose4web'] },
    { id: 'sound', title: 'Music and sound', mods: ['organ', 'msu'] },
    { id: 'nose4web', title: 'NOSE4Web', mods: ['nose4web'] },
    { id: 'segacd', title: 'Sega CD', mods: ['segacd'] },
    { id: 'tools', title: 'Tools and testing', mods: ['perf', 'perfprobe', 'bootinfo'] }
  ];
  function groupOf(m) {
    const n = m.group || m.name;
    const g = GROUPS.find((x) => x.mods.includes(n));
    return g ? g.id : 'other';
  }
  /**
   * [{ id, title, mods: [mod] }] in order (Other last), each group's mods in data order (a parent before its own). With
   * data.sections (NHL94Genesis mods/sections.json, the mods menu's own tree, synced in) and mods with a "section", the
   * groups are those top-level sections, each with its own mods (own) and its sections (sub, the same shape); until then
   * GROUPS (own = mods, no sub).
   */
  function grouped(mods, data) {
    const secs = data && Array.isArray(data.sections) ? data.sections : null;
    if (secs && mods.some((m) => m.section)) {
      // the whole tree: each group { id, title, mods (every mod in it and below), own (its own mods, a family's parent
      // first), sub (its sections, the same shape) }; a section with no mods is left out
      const byName = new Map(mods.map((m) => [m.name, m]));
      const node = (x) => ({ id: x.id, title: x.title, mods: [], own: [], sub: [] });
      const nodes = new Map(secs.map((x) => [x.id, node(x)]));
      const other = { id: 'other', title: 'Other', mods: [], own: [], sub: [] };
      for (const m of mods) {
        const sid = m.section || (m.group && byName.get(m.group) && byName.get(m.group).section);
        (nodes.get(sid) || other).own.push(m);
      }
      const build = (x) => {
        const n = nodes.get(x.id);
        n.own.sort((a, b) => (b.parent ? 1 : 0) - (a.parent ? 1 : 0));
        n.sub = secs.filter((y) => y.parent === x.id).map(build).filter((c) => c.mods.length);
        n.mods = n.own.concat(...n.sub.map((c) => c.mods));
        return n;
      };
      other.mods = other.own;
      return secs.filter((x) => !x.parent).sort((a, b) => (a.order || 0) - (b.order || 0)).map(build).concat([other]).filter((g) => g.mods.length);
    }
    const out = GROUPS.map((g) => ({ id: g.id, title: g.title, mods: [] })).concat([{ id: 'other', title: 'Other', mods: [] }]);
    for (const m of mods) out.find((g) => g.id === groupOf(m)).mods.push(m);
    return out.filter((g) => g.mods.length).map((g) => Object.assign(g, { own: g.mods, sub: [] }));
  }
  /**
   * Where the built mods go in the ROM and what they cost a frame, from each mod's measured cost (lib/rom-mods.json "cost",
   * NHL94Genesis tools: every mod built alone on the stock ROM). The build's layout (docs/MODS.md): the stock 1 MB (mods'
   * hooks in its free bytes: lowBytes), then every mod's code and data in build order (must end below 2 MB), then the
   * mods' high data (includeHigh) in name order, up to 4 MB (a plain cartridge). The PC sprites' high data is its template
   * pool and tables, which must end below 3 MB.
   *   romMap(data, built) -> { parts: [{ mod, title, kind: 'stock'|'code'|'high', at, bytes }], codeEnd, end, low,
   *     unmeasured: [names], limits: { code, pcs, rom }, frames: { stock, mods: [{ mod, title, missed, lines }], guess } }
   * frames: missed frames in % of game frames (mean of the measured seeds), stock the stock ROM's; guess = stock + every
   * mod's change, a rough sum (each mod was measured alone).
   */
  function romMap(data, built) {
    const all = byName(data), MB = 0x100000;
    const mods = built.map((n) => all.get(n)).filter((m) => m && !m.hidden);
    const parts = [{ mod: '', title: 'NHL 94 (the cartridge)', kind: 'stock', at: 0, bytes: MB }];
    let at = MB, low = 0; const unmeasured = [];
    // a mod's cost was measured with the mods it needs built in (shot block with the PC sprites, the fight rules with the
    // fight): its own share is its cost less theirs, so nothing is counted twice
    const share = (m, k) => (m.cost[k] || 0) - (m.needs || []).map((n) => all.get(n)).filter((d) => d && d.cost && built.includes(d.name)).reduce((t, d) => t + (d.cost[k] || 0), 0);
    const own = (m, k) => Math.max(0, share(m, k));
    // the first MB: a mod that drops stock art or moves it out (lowBytes below 0) leaves room there, and the build moves
    // mod files into it (lowFill) before anything goes past 1 MB; the cartridge's part is drawn that much shorter
    for (const m of mods) if (m.cost) low += share(m, 'lowBytes');
    const room = Math.max(0, -low);
    parts[0].bytes = MB - room; at = MB - room;
    for (const m of mods) {
      if (!m.cost) { unmeasured.push(m.name); continue; }
      const b = own(m, 'codeBytes');
      if (b > 0) { parts.push({ mod: m.name, title: m.title || m.name, kind: 'code', at, bytes: b }); at += b; }
    }
    const codeEnd = at;
    for (const m of mods.slice().sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (!m.cost) continue;
      const b = own(m, 'highBytes'); if (!(b > 0)) continue;
      parts.push({ mod: m.name, title: m.title || m.name, kind: 'high', at, bytes: b }); at += b;
    }
    const mean = (a) => (a && a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
    const fm = mods.filter((m) => m.cost && m.cost.missedPct && m.cost.missedPct.length).map((m) => ({
      mod: m.name, title: m.title || m.name, missed: mean(m.cost.missedPct), stock: mean(m.cost.missedStockPct), lines: m.cost.lines
    }));
    const stock = fm.length ? mean(fm.map((x) => x.stock).filter((x) => x != null)) : 6.4;
    const guess = Math.max(0, stock + fm.reduce((s, x) => s + (x.missed - (x.stock == null ? stock : x.stock)), 0));
    return { parts, codeEnd, end: at, low, unmeasured, limits: { code: 2 * MB, pcs: 3 * MB, rom: 4 * MB }, frames: { stock, mods: fm, guess } };
  }
  /**
   * A league's saved ROM presets (Abdul 2026-12-08: "save multiple presets in the league"), in its rosters.ini (the port reads
   * it key by key and skips these): rom_preset_<id> = Title | MB | mod mod ... | ENV=value ENV=value. The league's default
   * ROM set-up stays rom_preset / rom_mods / rom_size (+ rom_settings, ENV=value ...).
   *   leaguePresets(iniText) -> [{ id, title, mb, mods: [names], settings: { ENV: value } }]
   *   leaguePreset(p) -> the line's value;  leagueDefault(iniText) -> { preset, mods, mb, settings } or null
   */
  const parseSettings = (t) => Object.fromEntries(String(t || '').split(/\s+/).filter((x) => x.includes('=')).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
  const iniKeys = (text) => String(text || '').replace(/\r/g, '').split('\n').map((l) => /^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l)).filter(Boolean);
  function leaguePresets(text) {
    return iniKeys(text).filter((m) => /^rom_preset_/i.test(m[1])).map((m) => {
      const f = m[2].split('|').map((x) => x.trim());
      return { id: m[1].slice(11).toLowerCase(), title: f[0] || m[1].slice(11), mb: Number(f[1]) || 4, mods: (f[2] || '').split(/[\s,]+/).filter(Boolean), settings: parseSettings(f[3]) };
    });
  }
  function leaguePreset(p) {
    const set = Object.entries(p.settings || {}).filter(([, v]) => v !== '').map(([k, v]) => k + '=' + v).join(' ');
    return [String(p.title).replace(/\|/g, '/'), p.mb || 4, (p.mods || []).join(' '), set].join(' | ');
  }
  const presetId = (title) => String(title).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'preset';
  function leagueDefault(text) {
    const k = Object.fromEntries(iniKeys(text).map((m) => [m[1].toLowerCase(), m[2]]));
    if (!k.rom_mods) return null;
    return { preset: k.rom_preset || 'custom', mods: k.rom_mods.split(/[\s,]+/).filter(Boolean), mb: Number(k.rom_size) || 4, settings: parseSettings(k.rom_settings), sizes: k.rom_sizes ? k.rom_sizes.split(/[\s,]+/).filter(Boolean) : null };
  }
  const MODERN_LEAGUE_IDS = new Set(['current', 'opening27']);
  // the one preset row, as npm run mods, the native port's Mods and the full game show it (NHL94Genesis tools/mods.lib.js
  // MENU_PRESETS): one Recommended for every league since 2026-12-14 (the league brings its era's mods)
  const MENU_PRESETS = [{ name: 'cartridge', title: 'Cartridge' }, { name: 'recommended', title: 'Recommended' }, { name: 'sega-cd', title: 'Sega CD' }, { name: 'all-mods', title: 'All mods' }, { name: 'custom', title: 'Custom' }];
  /** the preset a name means: the old era presets' names (recommended-classic, recommended-current) are Recommended's aliases now */
  const eraPreset = (name) => (/^recommended(-classic|-current)?$/.test(name || '') ? 'recommended' : name);
  // the ROM sizes a PC sprites build writes (NHL94Genesis docs/MODS.md "ROM sizes"): SSF2 templates each adds to the base
  // ones (one per 512 KB bank); unlimited = every template the league has
  const SIZES = [
    { id: '4', title: '4 MB', banks: 0, about: 'A plain cartridge with no mapper: the base templates only.' },
    { id: '7', title: '7 MB', banks: 6, about: 'Mega EverDrive Core, X3, X5.' },
    { id: '8', title: '8 MB', banks: 8, about: 'Terraonion MegaSD.', extended: true },
    { id: '10', title: '10 MB', banks: 12, about: 'Emulators held to the old 10 MB limit.', extended: true },
    { id: '15', title: '15 MB', banks: 22, about: 'EverDrive X7, Mega EverDrive Pro without ssf-fs.' },
    { id: '32', title: '32 MB', banks: 56, about: 'Desktop emulators, Mega EverDrive Pro with ssf-fs.' },
    { id: 'unlimited', title: 'Unlimited', banks: Infinity, about: 'Mega EverDrive Pro with ssf-fs only: every template the league has.' }
  ];
  const DEFAULT_SIZES = ['4', '7', '15', '32', 'unlimited'];   // (Abdul 2026-12-13: 8 and 10 MB optional)
  /** the --sizes argument for these sizes ('' = the default set) */
  const sizesArg = (ids) => { const a = SIZES.map((x) => x.id).filter((x) => ids.includes(x)); return a.join(',') === DEFAULT_SIZES.join(',') ? '' : a.join(','); };
  /**
   * One page of the mods menu, as npm run mods shows it (NHL94Genesis tools/mods.js rowsOf): the page's sections, then its
   * own mods; a parent (a family's switch: nose4web, segacd) is not a row. tree = grouped(mods, data).
   *   page(tree, id) -> { node, path: [nodes], sections: [nodes], mods: [mods] } (null: no such section)
   */
  function page(tree, id) {
    const walk = (list, path) => { for (const n of list) { if (n.id === id) return { node: n, path: path.concat(n) }; const r = walk(n.sub || [], path.concat(n)); if (r) return r; } return null; };
    const r = walk(tree, []);
    if (!r) return null;
    return { node: r.node, path: r.path, sections: r.node.sub || [], mods: (r.node.own || r.node.mods).filter((m) => !m.parent) };
  }
  function leagueIsModern(leagueName, teamCount) {
    if (!leagueName) return false;
    const base = String(leagueName).replace(/^.*[\/:]/, '');
    if (MODERN_LEAGUE_IDS.has(base)) return true;
    return teamCount != null && teamCount > 28;
  }
  function presetMods(data, presetName, leagueName, teamCount) {
    presetName = eraPreset(presetName);
    const p = (data.presets || []).find((x) => x.name === presetName);
    if (!p) throw new Error('no preset ' + presetName);
    const mods = (p.mods || []).slice();
    // (a league's extras, as NHL94Genesis tools/mods.lib.js presetMods: the cartridge's rosters when no league is picked; the
    // rule mods a league folder's format.ini ticks are added by the ROM build itself)
    const w = p.whenLeague || {};
    const extra = (p.whenModernLeague || []).filter(() => leagueIsModern(leagueName, teamCount))
      .concat(!leagueName ? w.cartridge || [] : [], leagueIsModern(leagueName, teamCount) ? w.modern || [] : []);
    for (const n of extra) if (!mods.includes(n)) mods.push(n);
    return mods;
  }
  return { resolve, clashes, pulled, command, settingsOf, parseJim, genesisRgb, rasterize, GROUPS, groupOf, grouped, romMap, leaguePresets, leaguePreset, leagueDefault, presetId, MENU_PRESETS, eraPreset, SIZES, DEFAULT_SIZES, sizesArg, page, leagueIsModern, presetMods };
}));
