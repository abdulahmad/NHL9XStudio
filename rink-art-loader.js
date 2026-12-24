/**
 * The ROM build's rink drawing in the browser: lib/rink-art.js is NHL94Genesis mods/rink-art/rinkArt.js, copied whole
 * (tools/sync-rom-mods.js; test/rom-mods.js checks the copy). It is a Node module that works on Buffers; its drawing is
 * plain maths, so here it runs with a small Buffer (the few Buffer calls it makes, on a Uint8Array) and no files.
 *
 *   window.NhlRinkArt.redraw(jimBytes, 'IceRink94' | 'IceRink94Reverse', { mods }) -> { jim, note }
 *   window.NhlRinkArt.arenaMaps({ IceRink94, IceRink94Reverse }) -> { files: { 'ArenaBOS.map', ... } }
 * 'rinkart:ready' is sent on document when it is there.
 */
(function (root) {
  'use strict';
  class Buf extends Uint8Array {
    static from(v, enc) {
      if (typeof v === 'string') { const b = new Buf(v.length); for (let i = 0; i < v.length; i++) b[i] = v.charCodeAt(i) & 255; return b; }
      const b = new Buf(v.length); b.set(v); return b;
    }
    static alloc(n) { return new Buf(n); }
    static concat(list) { const b = new Buf(list.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of list) { b.set(x, o); o += x.length; } return b; }
    readUInt16BE(o) { return (this[o] << 8) | this[o + 1]; }
    readUInt32BE(o) { return ((this[o] << 24) | (this[o + 1] << 16) | (this[o + 2] << 8) | this[o + 3]) >>> 0; }
    writeUInt16BE(v, o) { this[o] = (v >> 8) & 255; this[o + 1] = v & 255; return o + 2; }
    writeUInt32BE(v, o) { this[o] = (v >>> 24) & 255; this[o + 1] = (v >> 16) & 255; this[o + 2] = (v >> 8) & 255; this[o + 3] = v & 255; return o + 4; }
    copy(target, at = 0, from = 0, to = this.length) { target.set(this.subarray(from, to), at); return to - from; }
    toString(enc) { let s = ''; for (let i = 0; i < this.length; i += 8192) s += String.fromCharCode.apply(null, this.subarray(i, i + 8192)); return s; }
  }
  /** run the module's text: its exports (Buffer = the stand-in, require only for the build step, which never runs here) */
  function load(src) {
    const module = { exports: {} };
    // eslint-disable-next-line no-new-func
    new Function('module', 'exports', 'require', 'Buffer', src.replace(/^#!.*\n/, ''))(module, module.exports, () => ({}), Buf);
    return module.exports;
  }
  root.NhlRinkArtLoad = load;
  if (typeof document === 'undefined') return;
  fetch('lib/rink-art.js').then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((src) => {
    root.NhlRinkArt = load(src);
    document.dispatchEvent(new Event('rinkart:ready'));
  }).catch(() => { /* (no lib/: the look mods are listed as not drawn) */ });
}(typeof self !== 'undefined' ? self : this));
