/**
 * NHL 94 Genesis "Realistic organ" ROM mod (NHL94Genesis mods/organ) applied to a sound image, so the sound test can
 * play every in-game organ tune ($30-$77) the way the modded cartridge does.
 *
 * The mod changes only sound data, built from the cartridge's own sound by mods/organ/organEcho.js:
 *   - FM patch 11 (the arena organ every in-game tune plays) becomes a Hammond-style patch (HAMMOND, 30 register bytes);
 *   - each organ tune gets a hardware echo: every organ note again 18 frames later at 45% velocity on midi channel 6,
 *     only on a free FM voice (5 voices), cut when a real note needs the voice.
 * Its driver hooks only map ROM past 2 MB, so the retail driver plays the same streams here.
 *
 * convertStream / HAMMOND / the constants are a line-for-line copy of organEcho.js (test/nhl94-organ.js runs the mod's
 * own script on the same streams and compares bytes when an NHL94Genesis checkout is next to this repo).
 *
 *   romWithOrgan(rom)   a copy of the 94 sound image (ROM offsets) with patch 11 replaced and songs $30-$7A pointing at
 *                       new streams appended after the image (as the mod, $78-$7A are copied too, so every song stream
 *                       lies past the first one, which stop_current_song relies on). -> { rom, songs: { id: { address,
 *                       bytes, kept, total } } }
 *   convertStream(buf)  one tune's stream -> { bytes, kept, total }
 *   songFrames(bytes)   frames from a stream's start to its end event
 *   noteCheck(opts)     plays one song on the retail driver twice, cartridge image and organ image, and lists the frames
 *                       where the tune's own notes (midi channel 0) that hold an FM voice differ: a real note the organ
 *                       build drops, cuts or adds. Driven in steps (step(frames) -> true when done) so a page stays
 *                       responsive; result() -> { frames, spans: [{ from, to, stock: [notes], organ: [notes] }] }.
 *
 * UMD: Node and the browser. Nothing here holds game data.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Nhl94Organ = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HAMMOND = '06110253000000005F1F1F1F111F809F00000000F8180818000000002FD3'; // 30 register bytes (organEcho.js)
  var ECHO_DELAY = 18; // frames
  var ECHO_VEL = 0.45;
  var ECHO_CH = 6;
  var FM_VOICES = 5;
  var ORGAN_PATCH = 11;
  // How much louder each organ note keys on, in steps of the driver's attenuation (0.75 dB), by MIDI note 24-96
  // (organEcho.js LOUDER_STEPS: the Hammond is quieter to the ear than the bright cartridge patch, more on low notes).
  var LOUDER_STEPS = [21,20,20,19,18,18,17,17,16,15,15,14,14,13,13,12,12,11,11,10,10,9,9,9,8,8,7,7,7,6,6,6,5,5,5,4,4,4,4,3,3,3,3,3,3,3,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,1];
  var LOUDEST_ATT = 0x00;   // (full bass, Abdul 2026-12-14: below $0A the four carriers clip a little)
  var VELTAB = [0x1A, 0x18, 0x16, 0x14, 0x12, 0x10, 0x0E, 0x0C, 0x0A, 0x08, 0x06, 0x04, 0x03, 0x02, 0x01, 0x00];
  var FIRST = 0x30, LAST_ORGAN = 0x77, LAST = 0x7a;
  var START = 0x1a264, TABLE = 0x2c648, IMAGE_END = 0x4b5c0; // sound segment, SoundStreamTable (lib/audio/nhl9x-song.js)
  var PATCHES = TABLE - 1024;

  var hexBytes = function (h) { var out = []; for (var i = 0; i < h.length; i += 2) out.push(parseInt(h.substr(i, 2), 16)); return out; };

  function parse(buf) {
    var t = buf[0];
    var events = [];
    for (var i = 1; ; i += 4) {
      var st = buf[i], a = buf[i + 1], b = buf[i + 2], d = buf[i + 3];
      if (st === 0) break;
      if (st !== 0xFF) events.push({ t: t, st: st, a: a, b: b });
      t += d;
    }
    return events;
  }
  function isOn(e) { return (e.st & 0xF0) === 0x90 && e.b > 0; }
  function isOff(e) { return (e.st & 0xF0) === 0x80 || ((e.st & 0xF0) === 0x90 && e.b === 0); }

  // The tune's events plus the kept echo notes, in the order the stream plays them: at the same frame echo key-offs
  // first, the tune's own events in their order, echo key-ons last.
  function merge(events, kept) {
    var out = events.slice();
    var t0 = events.length ? events[0].t : 0;
    out.push({ t: t0, st: 0xC0 | ECHO_CH, a: ORGAN_PATCH, b: 0, pri: -1 });
    kept.forEach(function (k) {
      if (k.e <= k.s) return;
      out.push({ t: k.s, st: 0x90 | ECHO_CH, a: k.p, b: k.v, pri: 2 });
      out.push({ t: k.e, st: 0x80 | ECHO_CH, a: k.p, b: 0x40, pri: 0 });
    });
    out = out.map(function (e, i) { return { t: e.t, st: e.st, a: e.a, b: e.b, pri: e.pri === undefined ? 1 : e.pri, i: i }; });
    out.sort(function (x, y) { return x.t - y.t || x.pri - y.pri || x.i - y.i; });
    return out;
  }

  // The driver's FM voice choice (src/sound/sound94.asm handle_command_00 / handle_command_10, p_music_vblank's
  // ageing), from a clean start: 5 voices, each on/off, key (midi channel), note, patch, age. A key-on takes the first
  // off voice (from the last) that has its patch, else the last off one it saw; with none off, the oldest (ties: the
  // lowest), or voice 0 when the oldest has its patch.
  // Returns, at each frame with events, the tune's own notes (not the echo channel) that hold a voice: [[t, 'n,n']].
  function voiceSim(evs) {
    var V = [];
    for (var v = 0; v < FM_VOICES; v++) V.push({ on: false, ch: -1, note: -1, patch: -1, age: 0 });
    var prog = {};
    var snaps = [];
    var last = evs.length ? evs[0].t : 0;
    var snap = function (t) {
      var r = V.filter(function (x) { return x.on && x.ch !== ECHO_CH; }).map(function (x) { return x.note; }).sort(function (a, b) { return a - b; });
      snaps.push([t, r.join(',')]);
    };
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.t !== last) {
        snap(last);
        var gap = e.t - last;
        V.forEach(function (x) { x.age = Math.min(255, x.age + gap); });
        last = e.t;
      }
      var kind = e.st & 0xF0, ch = e.st & 15;
      if (kind === 0xC0) { prog[ch] = e.a; continue; }
      var patch = prog[ch] === undefined ? 0 : prog[ch];
      if (patch >= 0x60) continue; // PCM patches play on the PCM channel
      if (kind === 0x80 || (kind === 0x90 && e.b === 0)) {
        for (var j = FM_VOICES - 1; j >= 0; j--) if (V[j].on && V[j].ch === ch && V[j].note === e.a) { V[j].on = false; break; }
        continue;
      }
      if (kind !== 0x90) continue;
      var old = FM_VOICES - 1;
      for (j = FM_VOICES - 2; j >= 0; j--) if (V[j].age >= V[old].age) old = j;
      var pick = -1;
      for (j = FM_VOICES - 1; j >= 0; j--) {
        if (V[j].on) continue;
        pick = j;
        if (V[j].patch === patch) break;
      }
      // No voice off: the oldest is meant to go, but when it already has the patch the driver keys the note on the
      // last voice it looked at (a2, voice 0) instead (handle_command_10 .0 branches to .keyon, which uses a2).
      if (pick < 0) pick = V[old].patch === patch ? 0 : old;
      V[pick] = { on: true, ch: ch, note: e.a, patch: patch, age: 0 };
    }
    if (evs.length) snap(last);
    return snaps;
  }

  // The first frame where two voiceSim runs differ in the tune's own notes, or -1.
  function diverge(a, b) {
    var i = 0, j = 0, ca = '', cb = '';
    while (i < a.length || j < b.length) {
      var ta = i < a.length ? a[i][0] : Infinity, tb = j < b.length ? b[j][0] : Infinity;
      var t = Math.min(ta, tb);
      while (i < a.length && a[i][0] === t) ca = a[i++][1];
      while (j < b.length && b[j][0] === t) cb = b[j++][1];
      if (ca !== cb) return t;
    }
    return -1;
  }

  // The organ's notes louder by their pitch (organEcho.js louder): each organ key-on gets the velocity whose attenuation
  // is LOUDER_STEPS less (not past LOUDEST_ATT), never quieter.
  function attOf(v) { return VELTAB[((v * 0x7F) >> 7) >> 3]; }
  function louder(events) {
    var organCh = new Set();
    events.forEach(function (e) { if ((e.st & 0xF0) === 0xC0 && e.a === ORGAN_PATCH) organCh.add(e.st & 15); });
    return events.map(function (e) {
      if (!organCh.has(e.st & 15) || !isOn(e)) return e;
      var want = Math.max(LOUDEST_ATT, attOf(e.b) - LOUDER_STEPS[Math.min(96, Math.max(24, e.a)) - 24]);
      var i = 0;
      while (VELTAB[i] > want) i++;
      var v = Math.min(127, i * 8 + 4);
      return v > e.b ? Object.assign({}, e, { b: v }) : e;
    });
  }

  function addEcho(events) {
    events = louder(events);
    var organCh = new Set();
    events.forEach(function (e) { if ((e.st & 0xF0) === 0xC0 && e.a === ORGAN_PATCH) organCh.add(e.st & 15); });
    var notes = [];
    var open = new Map();
    events.forEach(function (e) {
      var ch = e.st & 15;
      if (!organCh.has(ch)) return;
      var key = ch + ':' + e.a;
      if (isOn(e)) open.set(key, e);
      else if (isOff(e) && open.has(key)) { var s = open.get(key); open.delete(key); notes.push({ s: s.t, e: e.t, p: e.a, v: s.b }); }
    });
    var end = events.length ? events[events.length - 1].t : 0;
    var echo = notes.map(function (n) { return { s: n.s + ECHO_DELAY, e: n.e + ECHO_DELAY, p: n.p, v: Math.max(8, Math.floor(n.v * ECHO_VEL)) }; })
      .filter(function (n) { return n.e <= end + ECHO_DELAY * 4; });
    var timeSet = new Set();
    notes.forEach(function (n) { timeSet.add(n.s); timeSet.add(n.e); });
    echo.forEach(function (n) { timeSet.add(n.s); timeSet.add(n.e); });
    var times = Array.from(timeSet).sort(function (x, y) { return x - y; });
    // A tune often keys a frame's new notes on before it keys the old ones off: in that frame the notes ending then
    // still hold their voices when the new ones need theirs, so they count too.
    var onsAt = new Set(notes.map(function (n) { return n.s; }));
    var realAt = function (t) { return notes.filter(function (n) { return n.s <= t && (n.e > t || (n.e === t && onsAt.has(t))); }).length; };
    var kept = [];
    var active = [];
    times.forEach(function (t) {
      for (var i = active.length - 1; i >= 0; i--) if (active[i].e <= t) active.splice(i, 1);
      while (realAt(t) + active.length > FM_VOICES && active.length) {
        active.sort(function (x, y) { return x.s - y.s; });
        var victim = active.shift();
        victim.e = t;
      }
      echo.filter(function (x) { return x.s === t; }).forEach(function (n) {
        if (realAt(t) + active.length < FM_VOICES && !active.some(function (x) { return x.p === n.p; })) {
          var k = { s: n.s, e: n.e, p: n.p, v: n.v };
          kept.push(k);
          active.push(k);
        }
      });
    });
    // Then each echo note is checked on a copy of the driver's voice choice (voiceSim): it stays only if the tune's
    // own notes hold voices exactly as on the cartridge, frame by frame; otherwise it ends where it would first change
    // them, or goes.
    var stock = voiceSim(merge(events, []));
    var ok = [];
    kept.filter(function (k) { return k.e > k.s; }).forEach(function (k) {
      var at = diverge(stock, voiceSim(merge(events, ok.concat([k]))));
      if (at < 0) { ok.push(k); return; }
      if (at > k.s) {
        var cut = { s: k.s, e: at, p: k.p, v: k.v };
        if (diverge(stock, voiceSim(merge(events, ok.concat([cut])))) < 0) ok.push(cut);
      }
    });
    kept = ok;
    var out = merge(events, kept);
    return { out: out, kept: kept.length, total: echo.length };
  }

  function write(events, endDelay) {
    var bytes = [];
    var t = events.length ? events[0].t : 0;
    if (t > 255) throw new Error('first delay over 255');
    bytes.push(Math.min(255, t));
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      var d = i + 1 < events.length ? events[i + 1].t - e.t : endDelay;
      bytes.push(e.st, e.a & 0x7F, e.b & 0x7F);
      while (d > 255) { bytes.push(255, 0xFF, 0xFF, 0xFF); d -= 255; }
      bytes.push(d);
    }
    bytes.push(0, 0xFF, 0xFF, 0);
    return Uint8Array.from(bytes);
  }

  function endDelayOf(buf) {
    var last = 0;
    for (var i = 1; ; i += 4) { if (buf[i] === 0) break; last = buf[i + 3]; }
    return last;
  }

  /** One organ tune's stream (from its first delay byte to the end event) -> the mod's stream. */
  function convertStream(buf) {
    var r = addEcho(parse(buf));
    return { bytes: write(r.out, endDelayOf(buf)), kept: r.kept, total: r.total };
  }

  var be32 = function (b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; };

  /** A stream's bytes as the cartridge holds them: from `addr` through its end event (status 0 and 3 more bytes, or a loop long). */
  function streamBytes(rom, addr) {
    var p = addr + 1;
    while (p + 3 < rom.length && rom[p] !== 0) p += 4;
    if (p + 3 >= rom.length) throw new Error('stream at $' + addr.toString(16) + ' has no end');
    var loop = (rom[p + 1] & 0x80) === 0; // a loop pointer (long, then 2 pad bytes) follows a 0 status; $FFFF = the end
    return rom.slice(addr, p + (loop ? 7 : 4));
  }

  function romWithOrgan(rom) {
    if (rom.length < IMAGE_END) throw new Error('not the NHL 94 sound image');
    var add = [];
    var songs = {};
    var at = IMAGE_END;
    for (var id = FIRST; id <= LAST; id++) {
      var src = be32(rom, TABLE + 4 * id);
      var entry;
      if (id <= LAST_ORGAN) {
        var r = convertStream(streamBytes(rom, src));
        entry = { bytes: r.bytes, kept: r.kept, total: r.total };
      } else {
        var b = streamBytes(rom, src);
        // a loop long points into the stream: move it with the copy
        var e = b.length - 7;
        if (e > 0 && b[e] === 0 && (b[e + 1] & 0x80) === 0) {
          var target = be32(b, e + 1) - src + at;
          b[e + 1] = (target >>> 24) & 255; b[e + 2] = (target >>> 16) & 255; b[e + 3] = (target >>> 8) & 255; b[e + 4] = target & 255;
        }
        entry = { bytes: b, kept: 0, total: 0 };
      }
      entry.address = at;
      songs[id] = entry;
      add.push(entry);
      at += entry.bytes.length + (entry.bytes.length & 1);
    }
    var copy = new Uint8Array(at);
    copy.set(rom.subarray(0, IMAGE_END));
    hexBytes(HAMMOND).forEach(function (v, i) { copy[PATCHES + ORGAN_PATCH * 32 + i] = v; });
    add.forEach(function (s) { copy.set(s.bytes, s.address); });
    for (id = FIRST; id <= LAST; id++) {
      var a = songs[id].address, o = TABLE + 4 * id;
      copy[o] = (a >>> 24) & 255; copy[o + 1] = (a >>> 16) & 255; copy[o + 2] = (a >>> 8) & 255; copy[o + 3] = a & 255;
    }
    return { rom: copy, songs: songs };
  }

  /** Frames from a stream's first delay byte to its end event. */
  function songFrames(bytes) {
    var t = bytes[0];
    for (var p = 1; p + 3 < bytes.length && bytes[p] !== 0; p += 4) t += bytes[p + 3];
    return t;
  }

  // The driver's FM channel structs (NHL94Genesis src/ram94.asm fm_channel_structs, sound94.asm ChanSize/ch_*): 5 x 8
  // bytes, key = midi channel * 8 + track, then note; bit 0 of byte 6 = key on. RAM address of the retail game.
  var FM_STRUCTS = 0xffd3a4, CH_SIZE = 8, FM_CHANS = 5;
  function realNotes(chain) {
    var m = chain.m68k, out = [];
    for (var v = 0; v < FM_CHANS; v++) {
      var a = FM_STRUCTS + v * CH_SIZE;
      if ((m.peek8(a + 6) & 1) && (m.peek8(a) >> 3) === 0) out.push(m.peek8(a + 1));
    }
    return out.sort(function (x, y) { return x - y; });
  }

  /**
   * opts: { Chain (nhl92-sound-chain), driver (Nhl94M68kHarness), stock (sound image), organ (romWithOrgan(..).rom), id, frames }
   */
  function noteCheck(opts) {
    var make = function (rom) {
      var c = opts.Chain.create({ rom: rom, driver: opts.driver, keepLogs: false });
      c.step(null);
      c.step([{ song: opts.id }]);
      return c;
    };
    var a = make(opts.stock), b = make(opts.organ);
    var frame = 0, spans = [], open = null;
    var same = function (x, y) { return x.length === y.length && x.every(function (v, i) { return v === y[i]; }); };
    return {
      step: function (n) {
        for (var i = 0; i < n && frame < opts.frames; i++, frame++) {
          a.step(null); b.step(null);
          var x = realNotes(a), y = realNotes(b);
          if (same(x, y)) { open = null; continue; }
          if (open && same(open.stock, x) && same(open.organ, y) && open.to === frame - 1) open.to = frame;
          else { open = { from: frame, to: frame, stock: x, organ: y }; spans.push(open); }
        }
        return frame >= opts.frames;
      },
      get frame() { return frame; },
      result: function () { return { frames: frame, spans: spans }; }
    };
  }

  return { songFrames: songFrames, noteCheck: noteCheck, FM_STRUCTS: FM_STRUCTS, HAMMOND: HAMMOND, ECHO_DELAY: ECHO_DELAY, ECHO_VEL: ECHO_VEL, ECHO_CH: ECHO_CH, FM_VOICES: FM_VOICES, ORGAN_PATCH: ORGAN_PATCH,
    FIRST: FIRST, LAST_ORGAN: LAST_ORGAN, convertStream: convertStream, streamBytes: streamBytes, romWithOrgan: romWithOrgan };
});
