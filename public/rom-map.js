/**
 * The ROM map for the Build ROM page and the League editor's Mods (ROM) tab: where the ticked mods go in the ROM (a bar
 * from 0 to 4 MB, with the 2 MB code limit and the 3 MB PC sprites limit marked) and what they cost in missed frames (a bar
 * per mod against the stock ROM's). Numbers from lib/rom-mods.js romMap (each mod measured alone by the NHL 94 source's
 * tools). NhlRomMap.html(data, builtNames) -> HTML; NhlRomMap.mark(root, modName) outlines one mod's pieces.
 */
(function () {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const kb = (b) => (b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : b >= 1024 ? Math.round(b / 1024).toLocaleString('en-US') + ' KB' : b + ' B');
  const hex = (a) => '$' + a.toString(16).toUpperCase();
  const KIND = { stock: 'The cartridge', code: 'Mod code and data', high: 'Mod data past 2 MB' };

  function sizeBar(r) {
    const MB = 1048576, top = Math.max(r.limits.rom, r.end), pc = (x) => (100 * x / top).toFixed(3) + '%';
    const segs = r.parts.map((p) => '<span class="rm-seg rm-' + p.kind + '" data-rm-mod="' + esc(p.mod) + '" style="left:' + pc(p.at) + ';width:calc(' + pc(p.bytes) + ' - 2px)" title="' +
      esc(p.title + (p.mod ? ' (' + p.mod + ')' : '') + ': ' + kb(p.bytes) + ', ' + hex(p.at) + '-' + hex(p.at + p.bytes) + ' · ' + KIND[p.kind]) + '">' +
      (p.bytes / top > 0.07 ? '<i>' + esc(p.mod || 'NHL 94') + '</i>' : '') + '</span>').join('');
    const lines = [[1, ''], [2, 'code ends'], [3, 'PC sprites end'], [4, '']].map(([m, t]) =>
      '<span class="rm-tick' + (m === 2 && r.codeEnd > r.limits.code ? ' over' : '') + '" style="left:' + pc(m * MB) + '"><b>' + m + ' MB</b>' + (t ? '<span>' + t + '</span>' : '') + '</span>').join('');
    const codeOver = r.codeEnd > r.limits.code, romOver = r.end > r.limits.rom;
    const free = r.limits.rom - r.end;
    const head = '<b>ROM size</b> <span class="muted">' + kb(r.end) + ' of 4 MB · ' + (romOver ? '<span class="rm-bad">' + kb(-free) + ' too big</span>' : kb(free) + ' free') +
      ' · code ends ' + hex(r.codeEnd) + (codeOver ? ' <span class="rm-bad">past 2 MB: does not build</span>' : ' (' + kb(r.limits.code - r.codeEnd) + ' left under 2 MB)') +
      (r.low ? ' · ' + r.low.toLocaleString('en-US') + ' B of hooks in the first MB' : '') + '</span>';
    const legend = '<span class="rm-key"><span class="rm-sw rm-stock"></span>The cartridge</span><span class="rm-key"><span class="rm-sw rm-code"></span>Mod code and data (below 2 MB)</span>' +
      '<span class="rm-key"><span class="rm-sw rm-high"></span>Mod data past 2 MB (PC sprites, organ, colour cards)</span><span class="rm-key"><span class="rm-sw rm-free"></span>Free</span>';
    const rows = r.parts.filter((p) => p.mod).sort((a, b) => b.bytes - a.bytes).map((p) => '<tr data-rm-mod="' + esc(p.mod) + '"><td><span class="rm-sw rm-' + p.kind + '"></span>' + esc(p.title) +
      ' <span class="muted mono">' + esc(p.mod) + '</span></td><td class="num">' + kb(p.bytes) + '</td><td class="mono muted">' + hex(p.at) + '</td></tr>').join('');
    return '<div class="rm-block"><div class="rm-head">' + head + '</div><div class="rm-bar" role="img" aria-label="' + esc('ROM: ' + kb(r.end) + ' used of 4 MB') + '">' + segs + lines + '</div>' +
      '<div class="rm-legend">' + legend + '</div>' +
      (r.unmeasured.length ? '<p class="muted rm-note">Not measured yet (0 bytes here): ' + esc(r.unmeasured.join(', ')) + '</p>' : '') +
      (rows ? '<details class="rm-table"><summary>Every mod\'s bytes</summary><table><tr><th>Mod</th><th class="num">Size</th><th>Starts at</th></tr>' + rows + '</table></details>' : '') + '</div>';
  }

  function framesChart(r) {
    const f = r.frames;
    if (!f.mods.length) return '';
    // (each bar: how many more or fewer frames, in points of %, the game misses with that mod alone than the stock ROM in the
    // same runs; drawn out from the stock ROM's line in the middle)
    const st = (m) => (m.stock == null ? f.stock : m.stock), dd = (m) => m.missed - st(m);
    const span = Math.max(2, ...f.mods.map((m) => Math.abs(dd(m)))) * 1.05, pc = (x) => (50 * Math.abs(x) / span).toFixed(2) + '%';
    const rows = f.mods.slice().sort((a, b) => dd(b) - dd(a)).map((m) => {
      const d = dd(m);
      return '<div class="rf-row" data-rm-mod="' + esc(m.mod) + '" title="' + esc(m.title + ': ' + m.missed.toFixed(1) + '% of frames missed with it alone, the stock ROM ' + st(m).toFixed(1) + '% in the same runs' + (m.lines != null ? '; about ' + (m.lines >= 0 ? '+' : '') + m.lines + ' raster lines a game tick' : '')) + '">' +
        '<span class="rf-name">' + esc(m.title) + '</span><span class="rf-track"><span class="rf-bar' + (d > 1 ? ' worse' : d < -1 ? ' better' : '') + '" style="' + (d >= 0 ? 'left:50%' : 'right:50%') + ';width:' + pc(d) + '"></span><span class="rf-stock"></span></span>' +
        '<span class="rf-val">' + (d >= 0 ? '+' : '') + d.toFixed(1) + ' <span class="muted">(' + m.missed.toFixed(1) + '%)</span></span></div>';
    }).join('');
    return '<div class="rm-block"><div class="rm-head"><b>Missed frames</b> <span class="muted">the stock ROM misses ' + f.stock.toFixed(1) + '% of frames; with these mods about <b class="rm-guess">' + f.guess.toFixed(1) +
      '%</b>: a rough sum (each mod measured alone, 18,000 frames of play, 3 runs; under about 1 point is within the runs\' spread)</span></div>' +
      '<div class="rf-list"><div class="rf-row rf-axis"><span></span><span class="rf-track"><span>fewer missed</span><span>the stock ROM</span><span>more missed</span></span><span></span></div>' + rows + '</div>' +
      '<div class="rm-legend"><span class="rm-key"><span class="rm-sw rf-sw worse"></span>more than 1 point worse</span><span class="rm-key"><span class="rm-sw rf-sw"></span>within 1 point</span><span class="rm-key"><span class="rm-sw rf-sw better"></span>more than 1 point better</span></div></div>';
  }

  function html(data, built) {
    if (!window.NhlRomMods || !window.NhlRomMods.romMap || !data) return '';
    const r = window.NhlRomMods.romMap(data, built);
    return sizeBar(r) + framesChart(r);
  }
  /** outline one mod's pieces (the mod under the mouse in the list), '' clears */
  function mark(root, mod) {
    if (!root) return;
    root.querySelectorAll('[data-rm-mod].on').forEach((e) => e.classList.remove('on'));
    if (mod) root.querySelectorAll('[data-rm-mod="' + (window.CSS && CSS.escape ? CSS.escape(mod) : mod) + '"]').forEach((e) => e.classList.add('on'));
  }
  window.NhlRomMap = { html, mark };
}());
