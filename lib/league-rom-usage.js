/**
 * Live league and ROM size hints for the Studio header usage bar.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlLeagueRomUsage = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MB = 1048576;
  const EXPANSION_BASE = 811000;
  const EXPANSION_PER_TEAM = 12500;

  function bytesOfLeagueFiles(files) {
    let n = 0;
    for (const v of Object.values(files || {})) n += typeof v === 'string' ? v.length : (v && v.byteLength) || 0;
    return n;
  }

  function artBytes(files) {
    let n = 0;
    for (const [k, v] of Object.entries(files || {})) {
      if (!/^art\//i.test(k)) continue;
      n += (v && v.byteLength) || 0;
    }
    return n;
  }

  /**
   * @param {object} opts
   * @param {number} opts.teams
   * @param {object} [opts.leagueFiles]
   * @param {object} [opts.romMods] lib/rom-mods.json data
   * @param {string[]} [opts.builtMods]
   * @param {number} [opts.romMb] cartridge size (4, 10, ...)
   */
  function summarize(opts) {
    opts = opts || {};
    const teams = opts.teams || 0;
    const leagueFiles = opts.leagueFiles || {};
    const romMb = opts.romMb || 4;
    const leagueData = bytesOfLeagueFiles(leagueFiles);
    const leagueArt = artBytes(leagueFiles);
    const romInLeague = EXPANSION_BASE + teams * EXPANSION_PER_TEAM;
    let romUsed = MB;
    let codeEnd = MB;
    let romLimit = romMb * MB;
    const romMapFn = opts.romMap || (typeof window !== 'undefined' && window.NhlRomMods && window.NhlRomMods.romMap);
    if (romMapFn && opts.romMods) {
      const r = romMapFn(opts.romMods, opts.builtMods || []);
      romUsed = r.end;
      codeEnd = r.codeEnd;
      romLimit = (opts.builtMods || []).includes('pcsprites') ? 3 * MB : romMb * MB;
    } else if (typeof require === 'function') {
      try {
        const M = require('./rom-mods');
        const data = opts.romMods || require('./rom-mods.json');
        const r = M.romMap(data, opts.builtMods || []);
        romUsed = r.end;
        codeEnd = r.codeEnd;
        romLimit = romMb * MB;
      } catch (e) { /* ignore */ }
    }
    return {
      teams,
      leagueData,
      leagueArt,
      romInLeague,
      romUsed,
      romLimit,
      codeEnd,
      romMb
    };
  }

  function formatBar(s) {
    if (!s || !s.teams) return '';
    const kb = (b) => (b >= MB ? (b / MB).toFixed(2) + ' MB' : Math.round(b / 1024) + ' KB');
    const romPct = s.romLimit ? Math.min(100, Math.round((s.romUsed / s.romLimit) * 100)) : 0;
    return s.teams + ' teams · league ~' + kb(s.romInLeague) + ' · ROM ' + kb(s.romUsed) + ' / ' + kb(s.romLimit) + ' (' + romPct + '%)';
  }

  return { summarize, formatBar, MB, EXPANSION_BASE, EXPANSION_PER_TEAM };
}));