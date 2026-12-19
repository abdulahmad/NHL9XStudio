/**
 * The native port's league maker (its tools/romleague.c, `romleague --export ROM WHAT DIR`: NHL94Genesis-C-Port) built
 * as WebAssembly (lib/romleague.wasm, tools/romleague-wasm/build.sh), run on files in memory: a league folder from the
 * user's own ROM with nothing installed, in the browser or under Node. It is the same code as the port's, so the folder
 * is the one `nhl94 --export-rosters` and `npm run league:new` make (its PNGs hold the same pixels; their bytes differ).
 *
 *   NhlRomLeague.run(wasmBytes, { rom, what, other }) ->
 *     { code, out, files: { 'teams.csv': Uint8Array, 'art/logos/BOS.png': ..., ... } }
 *   rom: the NHL 94 cartridge's bytes. what: cartridge, sega-cd, 1993-94-opening, 1993-94-deadline, or 'other' with
 *   other = another ROM's bytes (NHLPA 93, NHL 95, an NHL 94 hack: read as data, never run).
 *
 * A small WASI (preview 1) of its own: a folder /w in memory holding the ROMs, where the maker writes /w/out/.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NhlRomLeague = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const E = { SUCCESS: 0, BADF: 8, EXIST: 20, INVAL: 28, ISDIR: 31, NOENT: 44, NOTDIR: 54, NOTEMPTY: 55 };
  class Exit { constructor(code) { this.code = code; } }

  function run(wasmBytes, opts) {
    const files = new Map(), dirs = new Set(['/w']);
    files.set('/w/rom.bin', new Uint8Array(opts.rom));
    let what = opts.what || 'cartridge';
    if (what === 'other') { files.set('/w/other.bin', new Uint8Array(opts.other)); what = '/w/other.bin'; }
    const args = ['romleague', '--export', '/w/rom.bin', what, '/w/out'];
    let out = '';
    const fds = new Map();   // fd -> { path, dir, pos, append }
    fds.set(3, { path: '/w', dir: true, pos: 0, pre: true });
    let nextFd = 4, mem;
    const u8 = () => new Uint8Array(mem.buffer), dv = () => new DataView(mem.buffer);
    const str = (p, n) => new TextDecoder().decode(u8().slice(p, p + n));
    const norm = (base, rel) => {
      const parts = (rel.startsWith('/') ? rel : base + '/' + rel).split('/'), o = [];
      for (const s of parts) { if (!s || s === '.') continue; if (s === '..') o.pop(); else o.push(s); }
      return '/' + o.join('/');
    };
    const parent = (p) => p.slice(0, p.lastIndexOf('/')) || '/';
    const write = (f, data) => {
      let b = files.get(f.path); const at = f.append ? b.length : f.pos, end = at + data.length;
      if (end > b.length) { const nb = new Uint8Array(Math.max(end, b.length * 2 || 64)); nb.set(b); files.set(f.path, nb.subarray(0, end)); b = files.get(f.path); /* (a view: grow by copy next time) */ const real = new Uint8Array(end); real.set(nb.subarray(0, end)); files.set(f.path, real); b = real; }
      b.set(data, at); f.pos = end;
    };
    const iovs = (ptr, n) => { const d = dv(), l = []; for (let i = 0; i < n; i++) l.push([d.getUint32(ptr + 8 * i, true), d.getUint32(ptr + 8 * i + 4, true)]); return l; };
    const stat = (p, buf) => {   // filestat: dev u64, ino u64, filetype u8, nlink u64, size u64, atim, mtim, ctim
      const d = dv(); for (let i = 0; i < 64; i++) d.setUint8(buf + i, 0);
      d.setUint8(buf + 16, dirs.has(p) ? 3 : 4); d.setBigUint64(buf + 24, 1n, true);
      d.setBigUint64(buf + 32, BigInt(dirs.has(p) ? 0 : files.get(p).length), true);
    };
    const wasi = {
      args_sizes_get(c, s) { const d = dv(); d.setUint32(c, args.length, true); d.setUint32(s, args.reduce((n, a) => n + new TextEncoder().encode(a).length + 1, 0), true); return 0; },
      args_get(argv, buf) { const d = dv(), m = u8(); for (const a of args) { d.setUint32(argv, buf, true); argv += 4; const b = new TextEncoder().encode(a); m.set(b, buf); m[buf + b.length] = 0; buf += b.length + 1; } return 0; },
      environ_sizes_get(c, s) { const d = dv(); d.setUint32(c, 0, true); d.setUint32(s, 0, true); return 0; },
      environ_get() { return 0; },
      clock_time_get(id, prec, t) { dv().setBigUint64(t, BigInt(Date.now()) * 1000000n, true); return 0; },
      random_get(p, n) { const m = u8(); for (let i = 0; i < n; i++) m[p + i] = (Math.random() * 256) | 0; return 0; },
      proc_exit(code) { throw new Exit(code); },
      fd_prestat_get(fd, buf) { const f = fds.get(fd); if (!f || !f.pre) return E.BADF; const d = dv(); d.setUint8(buf, 0); d.setUint32(buf + 4, f.path.length, true); return 0; },
      fd_prestat_dir_name(fd, p, n) { const f = fds.get(fd); if (!f || !f.pre) return E.BADF; u8().set(new TextEncoder().encode(f.path).subarray(0, n), p); return 0; },
      fd_fdstat_get(fd, buf) { const d = dv(); for (let i = 0; i < 24; i++) d.setUint8(buf + i, 0); const f = fds.get(fd); d.setUint8(buf, fd <= 2 ? 2 : f && f.dir ? 3 : 4); d.setBigUint64(buf + 8, 0xFFFFFFFFn, true); d.setBigUint64(buf + 16, 0xFFFFFFFFn, true); return fd <= 2 || f ? 0 : E.BADF; },
      fd_fdstat_set_flags() { return 0; },
      fd_filestat_get(fd, buf) { const f = fds.get(fd); if (!f) return E.BADF; stat(f.path, buf); return 0; },
      fd_write(fd, iov, n, nw) {
        let total = 0;
        for (const [p, l] of iovs(iov, n)) {
          const data = u8().slice(p, p + l); total += l;
          if (fd === 1 || fd === 2) out += new TextDecoder().decode(data);
          else { const f = fds.get(fd); if (!f || f.dir) return E.BADF; write(f, data); }
        }
        dv().setUint32(nw, total, true); return 0;
      },
      fd_read(fd, iov, n, nr) {
        const f = fds.get(fd); if (!f || f.dir) return E.BADF;
        const b = files.get(f.path); let total = 0;
        for (const [p, l] of iovs(iov, n)) { const k = Math.max(0, Math.min(l, b.length - f.pos)); u8().set(b.subarray(f.pos, f.pos + k), p); f.pos += k; total += k; if (k < l) break; }
        dv().setUint32(nr, total, true); return 0;
      },
      fd_seek(fd, off, whence, np) {
        const f = fds.get(fd); if (!f || f.dir) return E.BADF;
        const len = files.get(f.path).length, o = Number(off);
        f.pos = whence === 0 ? o : whence === 1 ? f.pos + o : len + o;
        dv().setBigUint64(np, BigInt(f.pos), true); return 0;
      },
      fd_tell(fd, np) { const f = fds.get(fd); if (!f) return E.BADF; dv().setBigUint64(np, BigInt(f.pos), true); return 0; },
      fd_close(fd) { if (!fds.has(fd)) return E.BADF; fds.delete(fd); return 0; },
      fd_sync() { return 0; },
      fd_readdir(fd, buf, len, cookie, used) {
        const f = fds.get(fd); if (!f || !f.dir) return E.BADF;
        const kids = new Set();
        for (const p of [...files.keys(), ...dirs]) if (parent(p) === f.path && p !== f.path) kids.add(p);
        const list = [...kids].sort();
        let at = 0; const d = dv(), m = u8();
        for (let i = Number(cookie); i < list.length; i++) {
          const name = new TextEncoder().encode(list[i].slice(list[i].lastIndexOf('/') + 1));
          const ent = new Uint8Array(24 + name.length), ev = new DataView(ent.buffer);
          ev.setBigUint64(0, BigInt(i + 1), true); ev.setBigUint64(8, BigInt(i + 1), true); ev.setUint32(16, name.length, true); ev.setUint8(20, dirs.has(list[i]) ? 3 : 4);
          ent.set(name, 24);
          const k = Math.min(ent.length, len - at); m.set(ent.subarray(0, k), buf + at); at += k;
          if (at >= len) break;
        }
        d.setUint32(used, at, true); return 0;
      },
      path_open(fd, dirflags, p, n, oflags, rb, ri, fdflags, newfd) {
        const base = fds.get(fd); if (!base) return E.BADF;
        const path = norm(base.path, str(p, n));
        const creat = oflags & 1, directory = oflags & 2, excl = oflags & 4, trunc = oflags & 8;
        if (dirs.has(path)) { const k = nextFd++; fds.set(k, { path, dir: true, pos: 0 }); dv().setUint32(newfd, k, true); return 0; }
        if (directory) return E.NOTDIR;
        if (!files.has(path)) {
          if (!creat) return E.NOENT;
          if (!dirs.has(parent(path))) return E.NOENT;
          files.set(path, new Uint8Array(0));
        } else if (excl && creat) return E.EXIST;
        if (trunc) files.set(path, new Uint8Array(0));
        const k = nextFd++; fds.set(k, { path, dir: false, pos: 0, append: !!(fdflags & 1) }); dv().setUint32(newfd, k, true); return 0;
      },
      path_create_directory(fd, p, n) { const base = fds.get(fd); if (!base) return E.BADF; const path = norm(base.path, str(p, n)); if (dirs.has(path) || files.has(path)) return E.EXIST; if (!dirs.has(parent(path))) return E.NOENT; dirs.add(path); return 0; },
      path_filestat_get(fd, flags, p, n, buf) { const base = fds.get(fd); if (!base) return E.BADF; const path = norm(base.path, str(p, n)); if (!dirs.has(path) && !files.has(path)) return E.NOENT; stat(path, buf); return 0; },
      path_unlink_file(fd, p, n) { const base = fds.get(fd); if (!base) return E.BADF; const path = norm(base.path, str(p, n)); if (dirs.has(path)) return E.ISDIR; return files.delete(path) ? 0 : E.NOENT; },
      path_remove_directory(fd, p, n) { const base = fds.get(fd); if (!base) return E.BADF; const path = norm(base.path, str(p, n)); if (!dirs.has(path)) return E.NOENT; if ([...files.keys(), ...dirs].some((q) => parent(q) === path && q !== path)) return E.NOTEMPTY; dirs.delete(path); return 0; },
      path_rename() { return E.INVAL; },
      poll_oneoff() { return E.INVAL; },
      sched_yield() { return 0; },
    };
    const proxy = new Proxy(wasi, { get: (t, k) => t[k] || (() => E.INVAL) });
    const inst = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), { wasi_snapshot_preview1: proxy });
    mem = inst.exports.memory;
    let code = 0;
    try { inst.exports._start(); } catch (e) { if (e instanceof Exit) code = e.code; else throw e; }
    const outFiles = {};
    for (const [p, b] of files) if (p.startsWith('/w/out/')) outFiles[p.slice(7)] = b;
    return { code, out, files: outFiles };
  }
  return { run };
}));
