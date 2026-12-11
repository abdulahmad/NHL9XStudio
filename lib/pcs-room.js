/**
 * How many PC-style jersey templates a cartridge ROM has room for, from the mods in it and the ROM's size (the NHL94Genesis
 * pcsprites mod's layout, measured on its option B build, 2026-12-08):
 *
 *   the stock 1 MB, then every mod's code and data (since NHL94Genesis #432 only the code that runs with the save RAM mapped,
 *   the league + savemap + season, must end below $200000), then the mods' high data in mod-name order
 *   (organ, colourcards ...), then the PC sprites' template pool, aligned up to 128 KB, then the PC sprites' tables. Pool and
 *   tables must end below $300000 (the 4 MB a plain cartridge has; bank 0-5 of an SSF2 one).
 *   pool: ~303.7 KB per base template (tiles deduplicated, so it varies a little).
 *   tables: box men 6,656 + per jersey 68 + 16 + 32 + 64 + teams^2 x 32 (face-off table) + crest maps 12,736 +
 *           geometry 26,796 + alternates 148 + 28 + 6,242 per base template.
 *   SSF2: one template per 512 KB bank, banks 8 and up (the boot code looks up to bank 63, a 32 MB ROM).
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
    expansion: { code: 811000, note: 'its league data: grows with the league (811,000 bytes for 2026-27 Current)' },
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
  const POOL = 303728, LIST = 6242, ALIGN = 0x20000, START = 0x100000, CODE_END = 0x200000, END = 0x300000;
  /** ROM sizes on offer: MB -> SSF2 banks for templates, and where it runs (rom-ssf2-emulators: tested 2026-12-08) */
  const ROM_SIZES = [
    { mb: 4, banks: 0, runs: 'everything: a real cartridge, every emulator' },
    { mb: 8, banks: 8, runs: 'Genesis Plus GX, PicoDrive, BlastEm 2022+, MiSTer, EverDrive Pro' },
    { mb: 10, banks: 12, runs: 'Genesis Plus GX (its default limit), PicoDrive, BlastEm 2022+, MiSTer, EverDrive Pro' },
    { mb: 15, banks: 22, runs: 'PicoDrive, BlastEm 2022+, MiSTer, Mega EverDrive (about 15 MB): not Genesis Plus GX\'s default' },
    { mb: 24, banks: 40, runs: 'BlastEm 2022+, MiSTer (untested)' },
    { mb: 32, banks: 56, runs: 'BlastEm 2022+, MiSTer (untested): the most the boot code looks for' }
  ];
  const align = (x) => Math.ceil(x / ALIGN) * ALIGN;
  function tables(jerseys, teams, base) {
    return 6656 + jerseys * (68 + 16 + 32 + 64) + teams * teams * 32 + 12736 + 26796 + 148 + 28 + LIST * base;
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
    const high = [...set].sort().reduce((s, m) => s + ((sz(m) || {}).high || 0), 0);
    const poolAt = align(codeEnd + high);
    let base = 0;
    while (poolAt + POOL * (base + 1) + tables(jerseys, teams, base + 1) <= END) base++;
    const free = END - (poolAt + POOL * base + tables(jerseys, teams, base));
    const size = ROM_SIZES.find((r) => r.mb === mb) || ROM_SIZES[0];
    // (over: the save RAM code, laid right after the league, passes $200000; the rest of the code may (NHL94Genesis #432))
    const saveEnd = START + ['expansion', 'season'].filter((m) => set.has(m)).reduce((s, m) => s + ((sz(m) || {}).code || 0), 0);
    return { base, ssf2: size.banks, codeEnd, poolAt, free, unmeasured, over: saveEnd > CODE_END, runs: size.runs };
  }

  return { SIZES, PCS_MODS, OPTION_B, ROM_SIZES, room, tables };
}));
