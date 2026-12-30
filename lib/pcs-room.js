/**
 * How many PC-style jersey templates a cartridge ROM has room for, from the mods in it and the ROM's size (the NHL94Genesis
 * pcsprites mod's layout, measured on its option B build, 2026-12-08; league and photos re-measured 2026-12-11):
 *
 *   the stock 1 MB, then every mod's code and data (since NHL94Genesis #432 only the code that runs with the save RAM mapped,
 *   the league + savemap + season, must end below $200000), then the mods' high data in mod-name order
 *   (organ, colourcards ...), then the PC sprites' template pool, aligned up to 128 KB, then the PC sprites' tables. Pool and
 *   tables must end below $300000 (the 4 MB a plain cartridge has; bank 0-5 of an SSF2 one).
 *   Since NHL94Genesis #458 (lowFill) the build moves the mods' code and high data (not the league's) into the first MB's
 *   free room, biggest file first: about 455 KB with a league (its drops free the stock art), about 240 KB without.
 *   pool: ~290 KB per base template (tiles deduplicated, so it varies a little; 2026-12-12: 1,717,760 bytes for 6 in
 *         2026-27 Current = 287 KB each, 293 KB 93/94).
 *   tables: box men 6,656 + per jersey 68 + 16 + 32 + 64 + teams^2 + ~4,300 (face-off tables, indexed) + crest maps 12,736 +
 *           geometry 26,796 + alternates 148 + 28 + 6,242 per base template. With a league (PcsTabHigh) the ones that fit go
 *           before the pool, in the room its 128 KB alignment leaves (NHL94Genesis #480: Recommended current 6 base).
 *   SSF2: one template per 512 KB bank, banks 8 and up (the boot code looks up to bank 63, a 32 MB ROM).
 *   The 4 MB file (NHL94Genesis #461, pcs:data --base4 N) has no SSF2 banks, so its pool and tables may run to $400000,
 *   less what the build lays after them there: a league's packed colour photos (CCLZ, #465: about 447 KB for 2026-27
 *   Current). The build's template picker lists at most 7 base templates (2026-12-12: Current and 93/94 both build 7).
 *
 * Mods not measured yet count as 0 bytes and are named in the result; the ROM build's listing (PcsPool, PcsListsEnd) says
 * the real numbers.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NhlPcsRoom = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** bytes each mod adds below $200000 (code and data) and as high data; measured on option B (12-08) */
  const SIZES = {
    // (12-11, NHL94Genesis #435-#444: drops and the sprite trim free the first MB, the league's colour photos fill it and the
    // rest go past the pool; what stays below the pool is the league itself: 2026-27 Current with Recommended current)
    expansion: { code: 210000, note: 'its league data: grows with the league (about 210,000 bytes for 2026-27 Current; its colour photos sit in the first MB and past the template pool)' },
    'segacd-ealogo': { code: 1500, note: 'its logo and voice are read only at power-on, laid past the template pool' },
    season: { code: 204302 }, fight: { code: 15484 }, bootinfo: { code: 4564 }, msu: { code: 4068 }, pcsprites: { code: 3780 },
    moves: { code: 1504 }, shotblock: { code: 1316 }, setuplines: { code: 280 }, droppass: { code: 214 }, speed: { code: 212 },
    fakeshot: { code: 172 }, organ: { code: 90, high: 191734 }
  };
  /** the PC sprites build's own mods, not (yet) on the ROM mods list */
  const PCS_MODS = [
    ['pcsprites', 'PC-style jerseys (PC sprites)'], ['fakeshot', 'Fake shot (NHL 95)'], ['droppass', 'Drop pass (NHL 95)'],
    ['shotblock', 'Shot block (NHL 95 PC)'], ['speed', 'Speed-ups'], ['moves', 'Moves (comes with the NHL 95 moves)'], ['bootinfo', 'Boot screen info']
  ];
  /** the mods of the PC sprites thread's option B build (the ROM Abdul plays on real hardware) */
  const OPTION_B = ['expansion', 'season', 'organ', 'fight', 'msu', 'fakeshot', 'droppass', 'shotblock', 'pcsprites', 'speed', 'moves', 'setuplines', 'bootinfo'];
  const PACKPICS = 128000, ORGAN_DROP = 25914, SCREENS_PACKED = 18708, FO_GROUPS = 4300, POOL93 = 293000, POOL_LEAGUE = 287000, END4 = 0x400000, LEAGUE_PHOTOS = 457728, BASE4_MAX = 7, LOW_LEAGUE = 455000, LOW_STOCK = 240000, LIST = 6242, ALIGN = 0x20000, START = 0x100000, CODE_END = 0x200000, END = 0x300000;
  /** ROM sizes on offer (NHL94Genesis docs/MODS.md "ROM sizes", 2026-12-11): MB -> SSF2 banks for templates, and where it runs; 999 = unlimited */
  const ROM_SIZES = [
    { mb: 4, banks: 0, runs: 'everything: a plain cartridge with no mapper, every emulator' },
    { mb: 7, banks: 6, runs: 'Mega EverDrive Core, X3, X5 (they keep 1 MB for their menu), and everything bigger' },
    { mb: 8, banks: 8, runs: 'Terraonion MegaSD, and everything bigger' },
    { mb: 10, banks: 12, runs: 'Genesis Plus GX (its old 10 MB default), PicoDrive, BlastEm 2022+, MiSTer, EverDrive Pro' },
    { mb: 15, banks: 22, runs: 'EverDrive X7, the Mega EverDrive Pro without ssf-fs, PicoDrive, BlastEm 2022+, MiSTer' },
    { mb: 32, banks: 56, runs: 'desktop emulators (RetroArch Genesis Plus GX desktop, BlastEm, PicoDrive, ares), MiSTer, the Mega EverDrive Pro with ssf-fs' },
    { mb: 999, banks: 999, runs: 'the Mega EverDrive Pro with ssf-fs only (unlimited: every template the league has)' }
  ];
  const align = (x) => Math.ceil(x / ALIGN) * ALIGN;
  function tables(jerseys, teams, base) {
    // (the face-off tables: a byte per team pair and the distinct 32-byte groups, NHL94Genesis #480: about 4 KB of groups)
    return 6656 + jerseys * (68 + 16 + 32 + 64) + ((teams * teams + 1) & ~1) + FO_GROUPS + 12736 + 26796 + 148 + 28 + LIST * base;
  }
  /**
   * room({ mods: [names], jerseys, teams, mb }) -> { base, ssf2, codeEnd, poolAt, free, unmeasured: [names], over: bool }
   */
  function room({ mods, jerseys, teams, mb, sizes }) {
    // (sizes: more mods' bytes, { name: { code, high } }, as the ROM mods list measures them: used where SIZES has none)
    const sz = (m) => SIZES[m] || (sizes && sizes[m]) || null;
    const set = new Set(mods.concat(['pcsprites']));
    const unmeasured = [...set].filter((m) => !sz(m));
    const codeEnd = START + [...set].reduce((s, m) => s + ((sz(m) || {}).code || 0), 0);
    // (pcsprites' own high data is the pool itself; with a league, the colour cards' photos are the league's, past the pool)
    const high = [...set].sort().filter((m) => m !== 'pcsprites' && !(m === 'colourcards' && set.has('expansion'))).reduce((s, m) => s + ((sz(m) || {}).high || 0), 0)
      - (set.has('segacd-screens') ? SCREENS_PACKED : 0);
    // lowFill: everything but the league (a "first" mod, pinned at $100000) may move into the first MB's free room
    const league = set.has('expansion') ? ((sz('expansion') || {}).code || 0) : 0;
    const movable = codeEnd - START - league + high;
    // (NHL94Genesis #482: packpics packs the menu pictures, 91.5 KB more room below 1 MB, and lowFill now fills that room
    // best (subset sum): counted as 128 KB, which puts Recommended 93/94's pool at $140000 with 6 base templates as the
    // build measured (code end $14694A -> $10DC44). The organ drops the stock songs it copies, 25 KB; segacd-screens'
    // own tiles are packed, 18.7 KB less high data)
    const lowRoom = (set.has('expansion') ? LOW_LEAGUE : (set.has('pcsprites') ? LOW_STOCK : 0))
      + (set.has('packpics') && !set.has('expansion') ? PACKPICS : 0) + (set.has('organ') ? ORGAN_DROP : 0);
    const size = ROM_SIZES.find((r) => r.mb === mb) || ROM_SIZES[0];
    // (the 4 MB file is built from its own data: no SSF2 banks above $300000, only the league's colour photos past the tables)
    const four = size.mb === 4;
    const end = four ? END4 - (set.has('expansion') && set.has('colourcards') ? LEAGUE_PHOTOS : 0) : END;
    const POOL = set.has('expansion') ? POOL_LEAGUE : POOL93;
    let base = 0;
    // (without a league the jersey tables sit below the pool, after the code: their size depends on the base count)
    const lowTables = (b) => (set.has('expansion') ? 0 : tables(jerseys, teams, b) - 6656);
    const before = (b) => codeEnd + high - Math.min(movable, lowRoom) + lowTables(b);
    const poolOf = (b) => align(before(b));
    // (the jersey tables follow the pool only with a league (PcsTabHigh); the cartridge's rosters keep them low: box men only.
    // With a league the ones that fit go first into the room the pool's 128 KB alignment leaves, NHL94Genesis #480)
    const tbl = (b) => (set.has('expansion') ? 6656 + Math.max(0, tables(jerseys, teams, b) - 6656 - (poolOf(b) - before(b))) : 6656);
    while ((!four || base < BASE4_MAX) && poolOf(base + 1) + POOL * (base + 1) + tbl(base + 1) <= end) base++;
    const poolAt = poolOf(base);
    const free = end - (poolAt + POOL * base + tbl(base));
    // (over: the save RAM code, laid right after the league, passes $200000; the rest of the code may (NHL94Genesis #432))
    const saveEnd = START + ['expansion', 'season'].filter((m) => set.has(m)).reduce((s, m) => s + ((sz(m) || {}).code || 0), 0);
    // unlimited: one bank for each jersey past the base templates (the build adds as many as the league has)
    const ssf2 = size.banks === 999 ? Math.max(0, (jerseys || 0) - base) : size.banks;
    return { base, ssf2, codeEnd, poolAt, free, unmeasured, over: saveEnd > CODE_END, runs: size.runs };
  }

  return { SIZES, PCS_MODS, OPTION_B, ROM_SIZES, room, tables };
}));
