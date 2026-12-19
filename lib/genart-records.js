/* Generated art's records (Abdul 2026-12-13, "Re-run all Auto"): for each picture the Generated art page makes, its state and
 * a fingerprint of what it was made from, so a re-run knows what to remake, what to ask about and what to leave alone.
 *
 * The league keeps them in art/generated.csv: kind,key,state,source,code,made
 *   kind    icepic (a team's centre ice pictures: art/ice/full and art/ice/realistic), ice (a jersey's centre ice repaint:
 *           art/ice/jersey/maps.csv), crest (a jersey's face-off crest: art/logos/faceoff/)
 *   key     TEAM (icepic) or TEAM JERSEY
 *   state   auto (made by the default method), edit (picked or painted by hand), fb (a fallback: made from a substitute
 *           because nothing better exists)
 *   source  a fingerprint of the source pictures and colours it was made from
 *   code    a fingerprint of the code that made it
 *   made    when (ISO date)
 *
 * plan(items, records, opts) says what a re-run does with each item (each: { kind, key, state, source, code }):
 *   remake  Auto: always. A fallback whose source or code changed since its record. An edited one only with opts.edited.
 *   ask     a fallback with no change, or no record yet (made before records were kept): remade only with opts.fallbacks
 *   skip    an edited one (keeps its pick); changed: true when its source changed since its record ("needs a look") */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NhlGenArtRecords = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PATH = 'art/generated.csv';
  const HEAD = ['kind', 'key', 'state', 'source', 'code', 'made'];

  /** a 64-bit fingerprint (two FNV-1a 32 hashes) of strings and byte arrays, as 16 hex digits */
  function hash(...parts) {
    let a = 0x811C9DC5, b = 0x01000193 ^ 0x5BD1E995;
    const byte = (v) => { a = Math.imul(a ^ v, 0x01000193) >>> 0; b = Math.imul(b ^ v, 0x5BD1E995) >>> 0; b ^= b >>> 15; };
    for (const p of parts) {
      if (p == null) { byte(0); byte(0xFF); continue; }
      if (typeof p === 'string') { for (let i = 0; i < p.length; i++) { const c = p.charCodeAt(i); byte(c & 255); byte(c >> 8); } }
      else if (typeof p === 'number') { const s = String(p); for (let i = 0; i < s.length; i++) byte(s.charCodeAt(i)); }
      else { const u = p instanceof Uint8Array ? p : new Uint8Array(p.buffer || p, p.byteOffset || 0, p.byteLength || p.length); for (let i = 0; i < u.length; i++) byte(u[i]); }
      byte(0); byte(0xFE);   // (a separator: ("ab", "c") is not ("a", "bc"))
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }

  function parse(text) {
    const out = new Map(); if (!text) return out;
    const lines = String(text).replace(/\r/g, '').split('\n').filter((l) => l.trim());
    const h = (lines.shift() || '').split(',').map((s) => s.trim());
    for (const l of lines) {
      const c = l.split(','), r = {}; h.forEach((k, i) => { r[k] = (c[i] || '').trim(); });
      if (r.kind && r.key && /^(auto|edit|fb)$/.test(r.state)) out.set(r.kind + '|' + r.key, r);
    }
    return out;
  }
  function format(recs) {
    const rows = [...recs.values()].sort((x, y) => (x.kind + '|' + x.key < y.kind + '|' + y.key ? -1 : 1));
    return HEAD.join(',') + '\n' + rows.map((r) => HEAD.map((k) => String(r[k] == null ? '' : r[k]).replace(/[,\r\n]/g, ' ')).join(',')).join('\n') + (rows.length ? '\n' : '');
  }
  const idOf = (it) => it.kind + '|' + it.key;

  /** what a re-run does with each item -> [{ item, rec, act: 'remake'|'ask'|'skip', why, changed }] */
  function plan(items, recs, opts) {
    const o = opts || {};
    return items.map((it) => {
      const rec = recs.get(idOf(it)) || null;
      const srcChanged = !!(rec && rec.source && it.source && rec.source !== it.source);
      const codeChanged = !!(rec && rec.code && it.code && rec.code !== it.code);
      if (it.state === 'auto') return { item: it, rec, act: 'remake', why: rec ? (srcChanged ? 'source changed' : codeChanged ? 'maker changed' : 'up to date') : 'no record yet' };
      if (it.state === 'fb') {
        if (rec && (srcChanged || codeChanged)) return { item: it, rec, act: 'remake', why: srcChanged ? 'source changed' : 'maker changed' };
        return { item: it, rec, act: o.fallbacks ? 'remake' : 'ask', why: rec ? 'unchanged' : 'no record yet' };
      }
      if (o.edited) return { item: it, rec, act: 'remake', why: 'hand edit replaced', changed: srcChanged };
      return { item: it, rec, act: 'skip', why: srcChanged ? 'source changed' : 'edited', changed: srcChanged };
    });
  }
  /** an item's record as of now */
  const record = (it, state, made) => ({ kind: it.kind, key: it.key, state: state || it.state, source: it.source || '', code: it.code || '', made: made || new Date().toISOString().slice(0, 10) });
  /** the counts a plan shows before anything is saved */
  function counts(p) {
    const c = { remake: 0, auto: 0, fbChanged: 0, ask: 0, skip: 0, needsLook: 0, edited: 0 };
    for (const x of p) {
      if (x.item.state === 'edit') c.edited++;
      if (x.act === 'remake') { c.remake++; if (x.item.state === 'auto') c.auto++; else if (x.item.state === 'fb') c.fbChanged++; }
      if (x.act === 'ask') c.ask++;
      if (x.act === 'skip') { c.skip++; if (x.changed) c.needsLook++; }
    }
    return c;
  }
  return { PATH, HEAD, hash, parse, format, plan, record, counts, idOf };
}));
