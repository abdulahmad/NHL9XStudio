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

  const tip = (t) => ' data-rm-tip="' + esc(t) + '"';
  function sizeBar(r) {
    const MB = 1048576, top = Math.max(r.limits.rom, r.end), pc = (x) => (100 * x / top).toFixed(3) + '%';
    const segs = r.parts.map((p) => '<span class="rm-seg rm-' + p.kind + '" data-rm-mod="' + esc(p.mod) + '" style="left:' + pc(p.at) + ';width:calc(' + pc(p.bytes) + ' - 2px)"' +
      tip((p.mod ? p.title + ' (' + p.mod + ')' : p.title) + '\n' + kb(p.bytes) + ' at ' + hex(p.at) + '-' + hex(p.at + p.bytes) + '\n' + KIND[p.kind]) + '><i>' + esc(p.mod ? p.title : 'NHL 94') + '</i></span>').join('');
    // (with PC sprites the last MB is the SSF2 mapper's two 512 KB windows: the home and visiting teams' templates are paged in
    // there in play, so everything that is always in the ROM has to end below 3 MB; a plain 4 MB cartridge keeps that layout)
    const win = r.pcs ? '<span class="rm-seg rm-win" style="left:' + pc(3 * MB) + ';width:calc(' + pc(MB) + ' - 2px)"' +
      tip('SSF2 windows (PC sprites)\n$300000-$3FFFFF: in play the home team\'s template bank is paged into $300000 and the visitors\' into $380000, so everything always in the ROM ends below 3 MB') + '><i>SSF2 windows: home + visitors\' templates</i></span>' : '';
    const lines = [[1, ''], [2, 'code ends'], [3, r.pcs ? 'SSF2 windows' : ''], [4, '']].map(([m, t]) =>
      '<span class="rm-tick' + (m === 2 && r.codeEnd > r.limits.code ? ' over' : '') + '" style="left:' + pc(m * MB) + '"><b>' + m + ' MB</b>' + (t ? '<span>' + t + '</span>' : '') + '</span>').join('');
    const codeOver = r.codeEnd > r.limits.code, romOver = r.end > (r.pcs ? r.limits.pcs : r.limits.rom);
    const room = (r.pcs ? r.limits.pcs : r.limits.rom) - r.end;
    const head = '<b>ROM size</b> <span class="muted">about ' + kb(r.end) + ' used · ' + (romOver ? '<span class="rm-bad">about ' + kb(-room) + ' too big (an estimate: the build packs tighter and says for sure)</span>' : kb(room) + ' free' + (r.pcs ? ' below the SSF2 windows' : ' of 4 MB')) +
      ' · code ends about ' + hex(r.codeEnd) + (codeOver ? ' <span class="rm-bad">past 2 MB by this estimate: the build may not fit it</span>' : ' (' + kb(r.limits.code - r.codeEnd) + ' left under 2 MB)') + '</span>';
    const legend = '<span class="rm-key"><span class="rm-sw rm-stock"></span>The cartridge</span><span class="rm-key"><span class="rm-sw rm-code"></span>Mod code and data (below 2 MB)</span>' +
      '<span class="rm-key"><span class="rm-sw rm-high"></span>Mod data past 2 MB</span>' + (r.pcs ? '<span class="rm-key"><span class="rm-sw rm-win"></span>SSF2 windows</span>' : '') + '<span class="rm-key"><span class="rm-sw rm-free"></span>Free</span>';
    const rows = r.parts.filter((p) => p.mod).sort((a, b) => b.bytes - a.bytes).map((p) => '<tr data-rm-mod="' + esc(p.mod) + '"><td><span class="rm-sw rm-' + p.kind + '"></span>' + esc(p.title) +
      ' <span class="muted mono">' + esc(p.mod) + '</span></td><td class="num">' + kb(p.bytes) + '</td><td class="mono muted">' + hex(p.at) + '</td></tr>').join('');
    return '<div class="rm-block"><div class="rm-head">' + head + '</div><div class="rm-bar" role="img" aria-label="' + esc('ROM: ' + kb(r.end) + ' used of 4 MB') + '">' + segs + win + lines + '</div>' +
      '<div class="rm-legend">' + legend + '</div>' +
      (r.unmeasured.length ? '<p class="muted rm-note">Not measured yet (0 bytes here): ' + esc(r.unmeasured.join(', ')) + '</p>' : '') +
      (rows ? '<details class="rm-table"><summary>Every mod\'s bytes</summary><table><tr><th>Mod</th><th class="num">Size</th><th>Starts at</th></tr>' + rows + '</table></details>' : '') + '</div>';
  }

  /** missed frames as one bar: the stock ROM's, each mod that costs frames pushing it up, each that saves frames (the speed-ups)
   *  pulling it back down; the end is the estimate for these mods */
  function framesChart(r) {
    const f = r.frames;
    if (!f.mods.length) return '';
    const st = (m) => (m.stock == null ? f.stock : m.stock), dd = (m) => m.missed - st(m);
    const up = f.mods.filter((m) => dd(m) >= 0.05).sort((a, b) => dd(b) - dd(a)), down = f.mods.filter((m) => dd(m) <= -0.05).sort((a, b) => dd(a) - dd(b));
    const peak = f.stock + up.reduce((s, m) => s + dd(m), 0), top = Math.max(16, peak + 2), pc = (x) => (100 * x / top).toFixed(3) + '%';
    const seg = (cls, a, b, t) => '<span class="rf-seg ' + cls + '" style="left:' + pc(Math.min(a, b)) + ';width:calc(' + pc(Math.abs(b - a)) + ' - 1px)"' + tip(t) + '></span>';
    let h = seg('stock', 0, f.stock, 'The stock ROM\nmisses ' + f.stock.toFixed(1) + '% of frames'), x = f.stock;
    for (const m of up) { h += seg('up', x, x + dd(m), m.title + ' (' + m.mod + ')\n+' + dd(m).toFixed(1) + ' points of missed frames (measured alone: ' + m.missed.toFixed(1) + '%)'); x += dd(m); }
    let y = peak;
    for (const m of down) { const to = Math.max(0, y + dd(m)); h += seg('down', to, y, m.title + ' (' + m.mod + ')\n' + dd(m).toFixed(1) + ' points: fewer missed frames (measured alone: ' + m.missed.toFixed(1) + '%)'); y = to; }
    const end = '<span class="rf-end" style="left:' + pc(f.guess) + '"' + tip('These mods: about ' + f.guess.toFixed(1) + '% of frames missed') + '></span>';
    const ticks = [0, 5, 10, 15, 20, 25, 30].filter((t) => t <= top).map((t) => '<span class="rm-tick rf-tick" style="left:' + pc(t) + '"><b>' + t + '%</b></span>').join('');
    return '<div class="rm-block"><div class="rm-head"><b>Missed frames</b> <span class="muted">stock ROM ' + f.stock.toFixed(1) + '% → about <b class="rm-guess">' + f.guess.toFixed(1) +
      '%</b> with these mods (each mod measured alone and added up: a rough guess)</span></div><div class="rm-bar rf-bar1">' + h + end + ticks + '</div>' +
      '<div class="rm-legend"><span class="rm-key"><span class="rm-sw rf-sw stock"></span>The stock ROM</span><span class="rm-key"><span class="rm-sw rf-sw up"></span>Mods that cost frames</span><span class="rm-key"><span class="rm-sw rf-sw down"></span>Taken back by mods that save frames (speed-ups)</span><span class="rm-key"><span class="rf-endkey"></span>These mods</span></div></div>';
  }

  function html(data, built) {
    if (!window.NhlRomMods || !window.NhlRomMods.romMap || !data) return '';
    const r = window.NhlRomMods.romMap(data, built);
    r.pcs = built.includes('pcsprites');
    return sizeBar(r) + framesChart(r);
  }
  /** outline one mod's pieces (the mod under the mouse in the list), '' clears */
  function mark(root, mod) {
    if (!root) return;
    root.querySelectorAll('[data-rm-mod].on').forEach((e) => e.classList.remove('on'));
    if (mod) root.querySelectorAll('[data-rm-mod="' + (window.CSS && CSS.escape ? CSS.escape(mod) : mod) + '"]').forEach((e) => e.classList.add('on'));
  }
  /** names only on the blocks they fit in (call after the map is in the page, and it is kept up on resize) */
  function fit(root) {
    if (!root) return;
    root.querySelectorAll('.rm-seg > i').forEach((i) => { i.style.visibility = ''; if (i.scrollWidth > i.clientWidth + 1 || i.parentNode.clientWidth < 28) i.style.visibility = 'hidden'; });
  }
  let fitted = [];
  window.addEventListener('resize', () => { fitted = fitted.filter((r) => r.isConnected); fitted.forEach(fit); });
  // the hover box: what a block is, at once (a title attribute waits a second)
  let box = null;
  document.addEventListener('mousemove', (ev) => {
    const t = ev.target && ev.target.closest ? ev.target.closest('[data-rm-tip]') : null;
    if (!t) { if (box) box.hidden = true; return; }
    if (!box) { box = document.createElement('div'); box.className = 'rm-tipbox'; document.body.appendChild(box); }
    const lines = t.dataset.rmTip.split('\n');
    box.innerHTML = '<b>' + esc(lines[0]) + '</b>' + lines.slice(1).map((l) => '<div>' + esc(l) + '</div>').join('');
    box.hidden = false;
    const w = box.offsetWidth, h = box.offsetHeight;
    box.style.left = Math.max(4, Math.min(window.innerWidth - w - 4, ev.clientX + 12)) + 'px';
    box.style.top = (ev.clientY + 16 + h > window.innerHeight ? ev.clientY - h - 10 : ev.clientY + 16) + 'px';
  });
  function into(el, data, built) { if (!el) return; el.innerHTML = html(data, built); fit(el); if (!fitted.includes(el)) fitted.push(el); }
  window.NhlRomMap = { html, mark, fit, into };
}());
