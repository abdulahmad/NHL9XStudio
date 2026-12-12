#!/usr/bin/env node
// rinkArt.js: the rink the rink-solid, rink-modern, ice-white and arenas mods show. Reads the cartridge's two rink pictures
// (Extracted/NHL94/Graphics/IceRink94.map.jim and IceRink94Reverse.map.jim, from your ROM), redraws their markings
// and writes IceRink94mod.map.jim / IceRink94Reversemod.map.jim beside them (rink-art's patch points the two incbin
// lines at these). The rink itself does not change: boards, goal lines, blue lines, red line, nets and face-off dots
// stay where the cartridge has them, so the game plays the same.
//
// Always (rink-solid): the cartridge's dithered markings drawn solid. Goal lines, blue lines and the red line keep
// their shape and lose only their dithers (two colours alternating become one), the circles and the referee's crease a clean ring with the cartridge's light red as
// its soft edge, the crease and the net's floor one blue.
// With rink-modern (NHL94_MODS names the build's mods), the markings of today as well:
//   - goal crease: the cartridge's arc, cut off straight a foot outside each post (the cartridge's posts: its net is
//     45 px wide, so a crease to real scale would be far too small for it); plain ice outside the cut
//   - trapezoid behind each net: from 8 ft outside each post at the goal line, widening to the end boards
//   - the four L marks round each end zone face-off dot (the circles stay the cartridge's size)
// RINK_CREASE=dark fills the crease with the darker of the cartridge's two crease blues.
//
// A .map.jim: long palette offset, long map offset, word tile count, the tiles (32 bytes each, 4 bits a pixel), four
// 16-colour palettes, then the map: word columns, word rows, one word a cell (tile | $800 flip x | $1000 flip y |
// palette line << 13 | $8000 priority). The game DMAs map rows straight to the plane and loads the tiles at VRAM 0,
// so a cell's tile number is its VRAM tile, and the last 24 tiles are where the home team's centre ice crest is
// loaded. New tiles first take the place of tiles the redrawn rink no longer uses; the rest go in before the crest.
const RINK_ROWS = 85;                   // map rows 0..84 are the rink (680 px); the rows below are other pictures
const CX = 191.5, MID = 367.5;          // centre of the ice, map y of the red line
const ICE = 0xEE8, RED = 0x64C, LRED = 0x88E, CB1 = 0xEA8, CB2 = 0xEC8, BLUE = 0xC86, GL1 = 0xEEC, GL2 = 0xEEE, PINK = 0xAAC, LGREY = 0xCCC;
// tiles other mods count on by number, never redrawn: the benches' and penalty box doors' (257-263, 267-271 and 274, 277 in
// the reverse rink)
// Room: the cartridge's fullest screen in play is the face-off close-up: its 55 map tiles and 179 sprite tiles from
// ExtraChars $513 end at tile $5FC, and plane B starts at tile $600, so the cartridge itself leaves only 3 tiles. This
// mod's src.patch moves the close-up's map tiles to VRAM tile $6A0 ($D400-$DADF, free on the rink screens), so the
// sprite tiles start at ExtraChars and the rink may grow by 3 + 55 = 58 tiles. (Before that move, 8 more rink tiles put
// the close-up's last sprite tiles in plane B: garbage on the face-off players.)
// Measured 2026-12-12 (GPGX, Recommended 93/94, 24000 frames of play from the opening face-off): the sprites' tiles end at
// ExtraChars + grow + 178 every time (the close-up's 179), so the whole 58 is the rink's.
const MAX_GROW = 58;
const KEEP_LAST = { IceRink94: 274, IceRink94Reverse: 277 };

function load(d) {
    const po = d.readUInt32BE(0), mo = d.readUInt32BE(4), nt = d.readUInt16BE(8);
    const tiles = [];
    for (let t = 0; t < nt; t++) {
        const px = new Uint8Array(64);
        for (let i = 0; i < 32; i++) { const b = d[10 + t * 32 + i]; px[2 * i] = b >> 4; px[2 * i + 1] = b & 15; }
        tiles.push(px);
    }
    const pal = []; for (let i = 0; i < 64; i++) pal.push(d.readUInt16BE(po + 2 * i));
    const w = d.readUInt16BE(mo), h = d.readUInt16BE(mo + 2);
    const map = []; for (let i = 0; i < w * h; i++) map.push(d.readUInt16BE(mo + 4 + 2 * i));
    return { d, po, mo, nt, tiles, pal, w, h, map };
}

function flip(px, fx, fy) {
    const o = new Uint8Array(64);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) o[y * 8 + x] = px[(fy ? 7 - y : y) * 8 + (fx ? 7 - x : x)];
    return o;
}
const key = (px) => Buffer.from(px).toString('latin1');

// coverage of a shape (inside(x, y), pixel centres at whole numbers) on each pixel of a box, 4 x 4 samples a pixel
function cover(x0, y0, x1, y1, inside, put) {
    const S = 4;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        let n = 0;
        for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) if (inside(x + (i + 0.5) / S - 0.5, y + (j + 0.5) / S - 0.5)) n++;
        if (n) put(x, y, n / (S * S));
    }
}
function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
const lineDist = (pts, x, y) => { let m = 1e9; for (let i = 0; i + 1 < pts.length; i++) m = Math.min(m, segDist(x, y, ...pts[i], ...pts[i + 1])); return m; };
function inPoly(pts, x, y) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
}

// ice-white: the ice is colour 0 of the rink's palette (the game copies palettes 0 and 1 from the rink picture), its
// glimmer streaks and starbursts colours 2 (pale) and 1 (white). White ice on a Genesis: the ice takes the pale
// glimmer colour, the nearest thing to white that still leaves a white above it, and the glimmer goes white. A change
// of two palette words: no tile changes.
function icePalette(buf, white) {
    if (!white) return buf;
    const po = buf.readUInt32BE(0);
    if (buf.readUInt16BE(po) !== ICE || buf.readUInt16BE(po + 4) !== GL1) throw new Error('ice-white: the rink palette is not the cartridge\'s');
    for (let line = 0; line < 4; line++) if (buf.readUInt16BE(po + 32 * line) === ICE) buf.writeUInt16BE(GL1, po + 32 * line);
    buf.writeUInt16BE(GL2, po + 4);
    return buf;
}

// The drawing: the bytes of one rink picture (name 'IceRink94' or 'IceRink94Reverse') redrawn for a set of mods
// (opts.mods: 'rink-solid', 'rink-modern', 'ice-white', 'bench-floor'; opts.crease 'dark' for the darker crease blue). Returns
// { jim: the new picture's bytes, note }. A pure function (no files, no environment), so NHL9XStudio's preview runs
// the same code on the rink it reads from the ROM.
function redraw(jimBytes, name, opts = {}) {
    const mods = opts.mods || [];
    const MODERN = mods.includes('rink-modern'), LINES = MODERN || mods.includes('rink-solid'), WHITE = mods.includes('ice-white'), FLOOR = mods.includes('bench-floor');
    const SPLIT = mods.includes('pcsprites');
    const CREASE = opts.crease === 'dark' ? CB1 : CB2;
    if (!(name in KEEP_LAST)) throw new Error(`redraw: ${name} is not a rink picture`);
    if (!LINES && !FLOOR && !SPLIT) return { jim: icePalette(Buffer.from(jimBytes), WHITE), note: `${name}: the cartridge's lines`, bench: null };
    const J = load(Buffer.from(jimBytes));
    const { w, tiles, pal, map, nt } = J;
    const W = w * 8, H = RINK_ROWS * 8;
    const crest0 = nt - 24;
    const KEEP = { has: (t) => (t >= 257 && t <= 263) || (t >= 267 && t <= 271) || t === KEEP_LAST[name] };
    // the picture as Genesis colour words, and which cells may be redrawn: rink cells in the ice's palette line
    const cellOf = (x, y) => (y >> 3) * w + (x >> 3);
    const iceLine = (map[cellOf(192, 200)] >> 13) & 3;
    const lut = new Map(); for (let i = 0; i < 16; i++) if (!lut.has(pal[iceLine * 16 + i])) lut.set(pal[iceLine * 16 + i], i);
    for (const c of [ICE, RED, LRED, CB1, CB2, BLUE]) if (!lut.has(c)) throw new Error(`${name}: colour $${c.toString(16)} is not in the rink's palette line`);
    const open = (x, y) => { const v = map[cellOf(x, y)], t = v & 0x7FF; return ((v >> 13) & 3) === iceLine && t < crest0 && !KEEP.has(t); };
    const img = new Uint16Array(W * H);
    for (let cy = 0; cy < RINK_ROWS; cy++) for (let cx = 0; cx < w; cx++) {
        const v = map[cy * w + cx], t = flip(tiles[v & 0x7FF], v & 0x800, v & 0x1000), pl = (v >> 13) & 3;
        for (let i = 0; i < 64; i++) img[(cy * 8 + (i >> 3)) * W + cx * 8 + (i & 7)] = pal[pl * 16 + t[i]];
    }
    const src = Uint16Array.from(img);
    const changed = new Set();
    const set = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H || !open(x, y) || img[y * W + x] === c) return; img[y * W + x] = c; changed.add(cellOf(x, y)); };
    const isIce = (c) => c === ICE || c === GL1 || c === GL2;
    const aa = (col, lcol, ok) => (x, y, cov) => { if (ok && !ok(x, y)) return; if (cov >= 0.5) set(x, y, col); else if (cov >= 0.18) set(x, y, lcol); };
    const ring = (cx, cy, a, b, wd) => (x, y) => { const n = (p, q) => ((x - cx) / p) ** 2 + ((y - cy) / q) ** 2; return n(a, b) <= 1 && n(a - wd, b - wd) > 1; };

    const at = (x, y) => img[y * W + x];
    const REDS = new Set([RED, LRED, PINK, LGREY]), BLUES = new Set([BLUE, CB1, CB2]);
    const soft = (c) => isIce(c) || REDS.has(c) || BLUES.has(c);
    const mirror = (y) => 2 * MID - y;
    if (LINES) {
    // 1. the cartridge's own markings, solid instead of dithered --------------------------------------------------
    // a line across the ice keeps its shape (the red line's little windows and its slanted ends too); only its
    // dithers go: where two colours alternate, every pixel of the pair takes the one named
    const undither = (rows, pairs) => {
        for (const y of rows) for (let x = 0; x < W; x++) { const to = pairs.get(src[y * W + x]); if (to !== undefined && LINECOLS.has(src[y * W + x - 1]) && LINECOLS.has(src[y * W + x + 1])) set(x, y, to); }
    };
    const LINECOLS = new Set([RED, LRED, PINK, LGREY, BLUE, CB1, CB2]);
    for (const m of [(y) => y, mirror]) {
        undither([105].map(m), new Map([[LRED, RED]]));                               // goal line: red / light red
        undither([104, 106].map(m), new Map([[LGREY, PINK], [LRED, PINK]]));          // its soft edges
        undither([281, 282, 283].map(m), new Map([[CB1, BLUE]]));                     // blue line: blue / light blue
    }
    undither([366, 369], new Map([[LRED, RED]]));                                    // red line: its two solid rows
    undither([367, 368], new Map([[LRED, RED]]));                                    // the bars between its windows
    undither([365, 370], new Map([[LGREY, PINK]]));                                  // its soft edges
    // crease and net floor: one blue
    for (const m of [(y) => y, mirror]) for (let y = 90; y <= 141; y++) for (let x = 140; x < 244; x++)
        if (at(x, m(y)) === CB1 || at(x, m(y)) === CB2) set(x, m(y), CREASE);
    // circles: the same ovals, drawn as a clean ring
    const rub = (x0, y0, x1, y1, fam, keep) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (fam.has(src[y * W + x]) && !(keep && keep(x, y))) set(x, y, ICE); };
    const onIce = (x, y) => isIce(at(x, y));
    const circle = (cx, cy, a, b, col, lcol, ok) => cover(Math.floor(cx - a - 2), Math.floor(cy - b - 2), Math.ceil(cx + a + 2), Math.ceil(cy + b + 2), ring(cx, cy, a, b, 1.15), aa(col, lcol, ok));
    const hashes = (dx, dy, a, b) => { for (const t of [-8.5, 8.5]) for (let k = 1; k <= 6; k++) { const e = a * Math.sqrt(1 - (t / b) ** 2); set(Math.floor(dx - e) - k, dy + t, RED); set(Math.ceil(dx + e) + k, dy + t, RED); } };
    const isDot = (dx, dy) => (x, y) => Math.abs(x - dx) <= 6 && Math.abs(y - dy) <= 4;
    const DOTX = [119.5, 263.5], DOTY = [MID - 208, MID + 208];     // on tile edges: quarters and all four circles share tiles
    const [OA, OB] = [42.5, 33.5];        // the cartridge's circle
    // the crease: the cartridge's arc, whole (hw 0) or cut off straight hw px each side of centre; one blue inside
    const NET = 22.5;                     // the cartridge's net: its floor is 45 px wide
    const crease = (sgn, hw) => {
        const gy = MID + sgn * 262, inZone = (y) => sgn * (gy - y) > 1, box = [Math.floor(CX - OA - 2), Math.floor(gy - OB - 2), Math.ceil(CX + OA + 2), Math.ceil(gy + OB + 2)];
        for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) if (inZone(y) && ((x - CX) / (OA + 2)) ** 2 + ((y - gy) / (OB + 2)) ** 2 <= 1 && (BLUES.has(at(x, y)) || REDS.has(at(x, y)))) set(x, y, ICE);
        const cut = (x) => !hw || Math.abs(x - CX) < hw;
        cover(...box, (x, y) => cut(x) && inZone(y) && ((x - CX) / OA) ** 2 + ((y - gy) / OB) ** 2 <= 1, (x, y, cov) => { if (cov >= 0.5) set(x, y, CREASE); });
        cover(...box, (x, y) => (!hw || Math.abs(x - CX) <= hw + 0.5) && inZone(y) && ring(CX, gy, OA, OB, 1.15)(x, y), aa(RED, LRED));
        if (hw) for (const sx of [-1, 1]) { const x = CX + sx * hw, d = Math.round(OB * Math.sqrt(1 - (hw / OA) ** 2)); for (let k = 2; k <= d; k++) set(x, gy - sgn * (k - 0.5), RED); }
    };
    if (!MODERN) for (const dy of DOTY) for (const dx of DOTX) {
        rub(Math.floor(dx - OA - 9), Math.floor(dy - OB - 2), Math.ceil(dx + OA + 9), Math.ceil(dy + OB + 2), REDS, isDot(dx, dy));
        circle(dx, dy, OA, OB, RED, LRED); hashes(dx, dy, OA, OB);
    }
    if (!MODERN) for (const sgn of [-1, 1]) crease(sgn, 0);
    {
        rub(140, Math.trunc(MID - 36), 243, Math.trunc(MID + 36), BLUES, (x, y) => Math.abs(y - MID) <= 3);
        circle(CX, MID, OA, OB, BLUE, CB1, (x, y) => Math.abs(y - MID) > 2.6);
    }
    // the referee's crease at the penalty boxes (right boards; left in the reverse rink)
    {
        let side = 0; for (let x = 280; x < 330; x++) if (src[345 * W + x] === RED) side = 1; for (let x = 54; x < 104; x++) if (src[345 * W + x] === RED) side = -1;
        if (side) {
            const ex = side > 0 ? 327 : 56, x0 = side > 0 ? 292 : 59, x1 = side > 0 ? 324 : 91;
            rub(x0, 343, x1, 392, REDS, (x, y) => (y >= 365 && y <= 370) || (side > 0 ? x > 321 : x < 62) && src[y * W + x] === LGREY);
            circle(ex, MID, 31.5, 23.5, RED, LRED, (x, y) => x >= x0 && x <= x1 && (y < 365 || y > 370) && onIce(x, y));
        }
    }
    // 2. today's markings ----------------------------------------------------------------------------------------
    const [A, B] = [OA, OB];           // the circles stay the cartridge's size
    if (MODERN) for (const sgn of [-1, 1]) {
        const gy = MID + sgn * 262, dy = MID + sgn * 208;
        // rub out the end zone's markings from the goal line to 112 rows in (the dots stay)
        const ya = Math.round(gy - sgn * 1.5), yb = Math.round(gy - sgn * 112);
        for (let y = Math.min(ya, yb); y <= Math.max(ya, yb); y++) for (let x = 64; x < 320; x++)
            if (!isIce(src[y * W + x]) && !DOTX.some((dx) => isDot(dx, dy)(x, y))) set(x, y, ICE);
        for (const dx of DOTX) {
            circle(dx, dy, A, B, RED, LRED); hashes(dx, dy, A, B);
            for (const sx of [-1, 1]) for (const sy of [-1, 1]) {         // L marks
                const x = dx + sx * 7.5, y = dy + sy * 3.5;
                for (let k = 0; k < 12; k++) set(x, y + sy * k, RED);
                for (let k = 0; k < 9; k++) set(x + sx * k, y, RED);
            }
        }
        crease(sgn, NET + 3);                // a foot outside each post
        // trapezoid
        // (22 ft at the goal line is 8 ft outside each post, 28 ft at the boards; measured from the cartridge's posts)
        for (const sx of [-1, 1]) {
            const T0 = NET + 25.5, seg = [[CX + sx * T0, gy + sgn * 2], [CX + sx * (T0 + 9.5), gy + sgn * 30]];
            cover(Math.floor(CX + sx * T0 - 12), Math.floor(Math.min(gy, gy + sgn * 31)) - 1, Math.ceil(CX + sx * T0 + 12), Math.ceil(Math.max(gy, gy + sgn * 31)) + 1,
                (x, y) => lineDist(seg, x, y) <= 0.5, aa(RED, LRED, onIce));
        }
    }

    }
    // back to tiles: a changed cell takes a tile the set already has (any flip), else a new tile in the place of
    // one no cell uses any more
    const find = new Map();
    const index = (t) => { for (let f = 0; f < 4; f++) { const k = key(flip(tiles[t], f & 1, f & 2)); if (!find.has(k)) find.set(k, t | (f & 1 ? 0x800 : 0) | (f & 2 ? 0x1000 : 0)); } };
    const stockUsed = new Set(map.map((v) => v & 0x7FF));
    const cellPx = (c) => { const px = new Uint8Array(64), x0 = (c % w) * 8, y0 = Math.trunc(c / w) * 8; for (let i = 0; i < 64; i++) px[i] = lut.get(img[(y0 + (i >> 3)) * W + x0 + (i & 7)]); return px; };
    const want = new Map();               // changed cell -> its pixels
    // (a redrawn cell loses its glimmer streaks: a streak through a marking is a tile of its own every time)
    for (const c of changed) { const x0 = (c % w) * 8, y0 = Math.trunc(c / w) * 8; for (let i = 0; i < 64; i++) { const q = (y0 + (i >> 3)) * W + x0 + (i & 7); if (img[q] === GL1 || img[q] === GL2) img[q] = ICE; } }
    for (const c of changed) want.set(c, cellPx(c));
    // 3. bench-floor: the floors of the benches, the gap between them, the penalty boxes and the timekeeper's stall
    // are clear in the cartridge (colour 0: the ice shows). They take the near-black grey $222, the one dark colour
    // every palette line of the rink has: slot 14 of the rink's line, 4 of line 1, 1 of the two team lines the bench
    // players are drawn in (it is $222 in every team's palette). The bench tiles other mods know by number keep their
    // numbers: their pixels change in place. With the pcsprites mod the team lines hold the PC jerseys' palettes, where
    // slot 1 is a jersey colour (the Panthers' red, the Sharks' teal on the floor): there slot 2, black in every PC
    // jersey palette, which the bench tiles' joint slot table (PcsBenchFix, pcsfolut.bin) keeps at 2.
    // 2b. pcsprites: the benches' painted men cleared (their seat's tan end and, in the bench's last tile, the boards' edge on
    // the ice side kept: elsewhere those ice-side pixels are the painted men's stick blades, blue dots with the PC palettes), so the
    // PC's men go on the floor (step 4, PcsBenchFix); bench-floor below then paints the cleared floor
    const BENCHT = new Set([257, 258, 259, 260, 261, 262, 263, 268, 269, 270, 271, KEEP_LAST[name]]);
    if (SPLIT) {
        const iceCol = name === 'IceRink94Reverse' ? 0 : 1, done = new Set();
        let left = w;
        for (let c = 0; c < RINK_ROWS * w; c++) if (((map[c] >> 13) & 3) >= 2 && BENCHT.has(map[c] & 0x7FF)) left = Math.min(left, c % w);
        for (let c = 0; c < RINK_ROWS * w; c++) {
            const v = map[c], t = v & 0x7FF, line = (v >> 13) & 3;
            if (line < 2 || !BENCHT.has(t) || done.has(t)) continue;
            const col = (c % w) - left;
            done.add(t);
            const px = tiles[t];
            for (let i = 0; i < 64; i++) {
                const x = i & 7, p = px[i], edge = t === KEEP_LAST[name] && col === iceCol && (iceCol ? x >= 4 : x < 4);
                if (!(p === 0xE || (edge && [1, 2, 3, 0xF].includes(p)))) px[i] = 0;
            }
        }
    }
    if (FLOOR) {
        const TEAM = mods.includes('pcsprites') ? 2 : 1;
        const DARK = 0x222, slot = [0, 1, 2, 3].map((l) => (l < 2 ? pal.slice(l * 16, l * 16 + 16).indexOf(DARK) : TEAM));
        if (slot[0] < 0 || slot[1] < 0) throw new Error(`${name}: the rink palette has no $222 for the bench floor`);
        const RECT = [[30, 240, 48, 487], [16, 334, 48, 355], [16, 355, 31, 395], [0, 352, 16, 370], [336, 303, 352, 341], [336, 354, 352, 378], [336, 391, 352, 428]];
        const rev = name === 'IceRink94Reverse';
        const inFloor = (x, y) => { const fx = rev ? 383 - x : x; return RECT.some(([x0, y0, x1, y1]) => fx >= x0 && fx < x1 && y >= y0 && y <= y1); };
        // with pcsprites the benches' floor is black (the team's slot 2): where the rink's grey floor meets a bench it fades to
        // black in arcs (a 4 x 4 ordered dither), lit from the tunnel: under the upper bench from the corner of the glass between
        // the benches (24, 352, 28 px), beside the lower bench's gate from the gate's corner (12, 372, 24 px). (Abdul 2026-12-12)
        const black = [0, 1].map((l) => pal.slice(l * 16, l * 16 + 16).indexOf(0, 1));
        const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
        const fadeOf = (x, y) => {
            if (TEAM !== 2) return 0;
            const fx = rev ? 383 - x : x;
            if (fx >= 16 && fx < 48 && y >= 336 && y <= 351) return Math.min(1, Math.hypot(fx - 24, y - 352) / 28);
            if (fx >= 16 && fx < 32 && y >= 376 && y <= 394) return Math.min(1, Math.hypot(fx - 12, y - 372) / 24);
            return 0;
        };
        const floorPx = (line, x, y) => {
            const t = line < 2 ? fadeOf(x, y) : 0, fx = rev ? 383 - x : x;
            return t > 0 && black[line] > 0 && (BAYER[(y & 3) * 4 + (fx & 3)] + 0.5) / 16 < t ? black[line] : slot[line];
        };
        const inPlace = new Map();
        for (let c = 0; c < RINK_ROWS * w; c++) {
            const v = map[c], t = v & 0x7FF, line = (v >> 13) & 3, x0 = (c % w) * 8, y0 = Math.trunc(c / w) * 8;
            if (t >= crest0) continue;
            const px = want.has(c) ? Uint8Array.from(want.get(c)) : flip(tiles[t], v & 0x800, v & 0x1000);
            let hit = false;
            for (let i = 0; i < 64; i++) if ((px[i] === 0 || (line < 2 && px[i] === slot[line] && fadeOf(x0 + (i & 7), y0 + (i >> 3)) > 0)) && inFloor(x0 + (i & 7), y0 + (i >> 3))) { px[i] = floorPx(line, x0 + (i & 7), y0 + (i >> 3)); hit = true; }
            if (!hit) continue;
            if (KEEP.has(t)) {
                const k = key(flip(px, v & 0x800, v & 0x1000));
                if (inPlace.has(t) && inPlace.get(t) !== k) throw new Error(`${name}: bench tile ${t} would need two floors`);
                inPlace.set(t, k);
            } else want.set(c, px);
        }
        for (const [t, k] of inPlace) tiles[t] = Uint8Array.from(Buffer.from(k, 'latin1'));
    }
    const used = new Set(); map.forEach((v, c) => { if (!want.has(c)) used.add(v & 0x7FF); });
    for (let t = 0; t < nt; t++) if (used.has(t) || !stockUsed.has(t) || t >= crest0 || KEEP.has(t)) { if (t < crest0) index(t); }
    // (tiles the stock map never shows are kept as they are: something else may draw them)
    const free = []; for (let t = 0; t < crest0; t++) if (stockUsed.has(t) && !used.has(t) && !KEEP.has(t)) free.push(t);
    // a freed tile that a changed cell still wants keeps its place
    const freeKeys = new Map(); for (const t of free) for (let f = 0; f < 4; f++) { const k = key(flip(tiles[t], f & 1, f & 2)); if (!freeKeys.has(k)) freeKeys.set(k, [t, f]); }
    let added = 0; const extra = [], crest = tiles.slice(crest0);
    for (const c of [...want.keys()].sort((a, b) => a - b)) {
        const px = want.get(c), k = key(px), attr = map[c] & 0xE000;
        if (!find.has(k)) {
            let t;
            if (freeKeys.has(k) && free.includes(freeKeys.get(k)[0])) { t = freeKeys.get(k)[0]; free.splice(free.indexOf(t), 1); }
            else if (free.length) {
                // take a freed tile no other wanted cell matches
                const wanted = new Set([...want.values()].map(key));
                let i = free.findIndex((f) => ![0, 1, 2, 3].some((q) => wanted.has(key(flip(tiles[f], q & 1, q & 2)))));
                if (i < 0) i = 0;
                t = free.splice(i, 1)[0]; tiles[t] = px; added++;
                } else { t = crest0 + extra.length; extra.push(px); tiles[t] = px; }
            index(t);
        }
        map[c] = attr | find.get(k);
    }
    // 4. pcsprites: the benches get NHL 95 PC's seated men (the box man, PcsBenchFix) instead of the cartridge's painted ones.
    // The cartridge draws both benches from one set of 12 tiles (home in line 2, visitors in line 3), its men 8 rows apart, so
    // a bench's middle rows repeat one pair of tiles. Here the men's pixels were cleared above (2b) and the game puts the PC's
    // men in at load, through each team's own template: every bench cell by its row class and column gets a tile of its own
    // per bench. Man k's head is in row k, so the rows whose men turn their heads or drink (PcsBenchAnim: men 0-4 and the
    // last, 8) are their own classes; rows 5-7 repeat one pair: classes 0-4, middle 5-7, 8, 9, 10, 11 (19 tiles a bench).
    // The home bench keeps the cartridge's tiles where they serve one class, the visitors' bench gets copies of all. bench = { home: [[tile, bench y, bench x], ...], vis: [...] } for RinkBench.asm.
    let bench = null;
    if (SPLIT) {
        bench = { home: [], vis: [] };
        for (const [line, side] of [[2, 'home'], [3, 'vis']]) {
            const cells = [];
            for (let c = 0; c < RINK_ROWS * w; c++) {
                const v = map[c];
                if (((v >> 13) & 3) === line && BENCHT.has(v & 0x7FF)) cells.push(c);
            }
            const top = Math.min(...cells.map((c) => Math.trunc(c / w))), left = Math.min(...cells.map((c) => c % w));
            const tileOf = new Map(), claimed = new Set();
            for (const c of cells) {
                const v = map[c], t = v & 0x7FF, row = Math.trunc(c / w) - top, col = (c % w) - left;
                if (row > 11 || col > 1) throw new Error(`${name}: bench tile ${t} out of the bench's 12 x 2 cells`);
                const cls = row < 5 || row > 7 ? row : 5, k = cls * 2 + col;
                if (!tileOf.has(k)) {
                    let nt2;
                    if (side === 'home' && !claimed.has(t)) nt2 = t;
                    else { nt2 = crest0 + extra.length; extra.push(Uint8Array.from(tiles[t])); }
                    claimed.add(t); tileOf.set(k, nt2); bench[side].push([nt2, cls * 8, col * 8]);
                }
                if (tileOf.get(k) !== t) { map[c] = (v & 0xF800) | tileOf.get(k); want.set(c, null); }
            }
            if (tileOf.size !== 19) throw new Error(`${name}: the ${side} bench has ${tileOf.size} cell classes, not 19`);
        }
    }
    // more tiles than were freed: they go in before the crest's 24, which stay the last tiles of the set (the game
    // loads the crest "24 before the end"), so everything the game loads after the rink starts that much later in VRAM
    const grow = extra.length;
    if (grow > MAX_GROW) throw new Error(`${name}: the redrawn rink needs ${grow} more tiles, over the ${MAX_GROW} there is room for in VRAM`);
    const all = tiles.slice(0, crest0).concat(extra, crest);
    const out = Buffer.alloc(J.d.length + 32 * grow);
    out.writeUInt32BE(J.po + 32 * grow, 0); out.writeUInt32BE(J.mo + 32 * grow, 4); out.writeUInt16BE(all.length, 8);
    all.forEach((px, t) => { for (let i = 0; i < 32; i++) out[10 + t * 32 + i] = (px[2 * i] << 4) | px[2 * i + 1]; });
    J.d.copy(out, J.po + 32 * grow, J.po);
    map.forEach((v, i) => out.writeUInt16BE(want.has(i) || (v & 0x7FF) < crest0 ? v : v + grow, J.mo + 32 * grow + 4 + 2 * i));
    return { jim: icePalette(out, WHITE), note: `${name}: ${want.size} cells redrawn, ${added + grow} new tiles (${grow} more than the cartridge's ${nt})${bench ? ', PC bench men' : ''}`, bench };
}

// The arenas mod's shorter rinks: the rink's map with whole tile rows left out and the rest moved toward the red
// line, so no new tiles. The ice columns (with the boards and the end stands) lose `ice` rows, the side stands lose
// `stands` rows (clear of the benches and penalty boxes, rows 30-58); as many each side of centre in both. The rows
// that fall off the ends are filled with the first / last row (the camera never reaches them). Written as raw maps
// (word columns, word rows, the cells) with Arenas.asm, the records arenas94.asm reads: the game's own y where the
// left-out ice starts (cut), how much is left out toward the far end and the near end, and the stands' cut lines.
const ARENA = {
    BOS: { team: 1, name: 'Boston Garden', ice: [34, 57, 58], stands: [29, 62, 63] },       // 191 ft: 8.2 ft out
    BUF: { team: 2, name: 'Buffalo Memorial Auditorium', ice: [39, 52], stands: [29, 62] }, // 196 ft: 5.4 ft out
    CHI: { team: 4, name: 'Chicago Stadium', ice: [38, 39, 52, 53], stands: [28, 29, 62, 63] }, // 188 ft: 10.9 ft out
};
const ICE_COLS = [6, 41], MID_ROW = 45, OUT_ROWS = RINK_ROWS + 2;   // (updatescroll queues a row or two past the view)
// arenaMaps(pictures): pictures = { IceRink94: bytes, IceRink94Reverse: bytes } (as redraw returned them) ->
// { files: { 'ArenaBOS.map': bytes, ... }, asm: the text of Arenas.asm }. Pure, like redraw.
function arenaMaps(pictures) {
    const files = {};
    const asm = [';\tArenas.asm: written by mods/rink-art/rinkArt.js for the arenas mod (arenas94.asm includes it)', ''];
    for (const [abbr, A] of Object.entries(ARENA)) {
        const top = (rows) => rows.filter((r) => r < MID_ROW), bot = (rows) => rows.filter((r) => r > MID_ROW);
        if (top(A.ice).length !== top(A.stands).length || bot(A.ice).length !== bot(A.stands).length) throw new Error(`${abbr}: the ice and the stands must lose as many rows each side`);
        const kT = top(A.ice).length, kB = bot(A.ice).length;
        const cut = 361 - 8 * Math.max(...top(A.ice));
        if (367 + cut !== 8 * Math.min(...bot(A.ice))) throw new Error(`${abbr}: the ice rows must start as far from the red line both sides`);
        // the reverse angle replay shows the rink from the other end (the game negates x and y, the reverse picture
        // stands in for the turn), so there the far and near strips swap: its own record, its rows mirrored (row r
        // and row 91 - r are as far from the red line)
        const flip = (rows) => rows.map((r) => 91 - r).sort((a, b) => a - b);
        for (const [file, tag, ice, stands, far, near] of [['IceRink94', '', A.ice, A.stands, kT, kB], ['IceRink94Reverse', 'Rev', flip(A.ice), flip(A.stands), kB, kT]]) {
            const J = load(Buffer.from(pictures[file]));
            const out = Buffer.alloc(4 + 2 * J.w * OUT_ROWS);
            out.writeUInt16BE(J.w, 0); out.writeUInt16BE(OUT_ROWS, 2);
            for (let c = 0; c < J.w; c++) {
                const gone = new Set(c >= ICE_COLS[0] && c <= ICE_COLS[1] ? ice : stands);
                const kept = []; for (let r = 0; r < RINK_ROWS; r++) if (!gone.has(r)) kept.push(r);
                for (let r = 0; r < OUT_ROWS; r++) {
                    const from = r >= RINK_ROWS ? r : kept[Math.max(0, Math.min(kept.length - 1, r - far))];
                    out.writeUInt16BE(J.map[from * J.w + c], 4 + 2 * (r * J.w + c));
                }
            }
            files[`Arena${abbr}${tag}.map`] = out;
            asm.push(`Arena${abbr}${tag}\t\t\t\t\t\t\t;${A.name}${tag ? ', reverse angle' : ''}: ${8 * far} + ${8 * near} px of ice left out`,
                `\tdc.l\t0,Arena${abbr}${tag}map-Arena${abbr}${tag}`,
                `\tdc.w\t${cut},${8 * far},${8 * near},${8 * (Math.max(...top(stands)) + 1)},${8 * Math.min(...bot(stands))}`,
                `\tdc.l\tArena${abbr}Rev`,
                `Arena${abbr}${tag}map\tincbin\t..\\Extracted\\NHL94\\Graphics\\Arena${abbr}${tag}.map`, '\teven', '');
        }
    }
    asm.push('ArenaTeams\t\t\t\t\t\t;home team number, its arena; ends with -1',
        ...Object.entries(ARENA).map(([abbr, A]) => `\tdc.w\t${A.team}\n\tdc.l\tArena${abbr}`), '\tdc.w\t-1', '');
    return { files, asm: asm.join('\r\n') };
}

module.exports = { redraw, arenaMaps, ARENA, RINK_ROWS };

// The build step (mod.json "prebuild"): NHL94_MODS names the build's mods (RINK_OPTS when run by hand, RINK_OUT the
// output's suffix instead of "mod").
if (require.main === module) {
    const fs = require('fs');
    const path = require('path');
    const GFX = path.join(__dirname, '..', '..', 'Extracted', 'NHL94', 'Graphics');
    const mods = (process.env.RINK_OPTS || process.env.NHL94_MODS || '').split(',');
    const pictures = {}, notes = [], benches = {};
    for (const name of ['IceRink94', 'IceRink94Reverse']) {
        const r = redraw(fs.readFileSync(path.join(GFX, `${name}.map.jim`)), name, { mods, crease: process.env.RINK_CREASE });
        pictures[name] = r.jim; notes.push(r.note); benches[name] = r.bench;
        fs.writeFileSync(path.join(GFX, `${name}${process.env.RINK_OUT || 'mod'}.map.jim`), r.jim);
    }
    // pcsprites (PcsBenchFix): each bench's tiles (tile, bench y, bench x), home then visitors, forward rink then reverse
    const lst = (b, s) => (b ? b[s].map((e) => e.join(',')) : []).concat('-1').join(',');
    fs.writeFileSync(path.join(GFX, 'RinkBench.asm'), `;rinkArt.js: the benches' tiles for the PC men (pcsprites PcsBenchFix): tile, bench y, bench x; home then visitors\nRinkBenchH\tdc.w\t${lst(benches.IceRink94, 'home')}\nRinkBenchV\tdc.w\t${lst(benches.IceRink94, 'vis')}\nRinkBenchHR\tdc.w\t${lst(benches.IceRink94Reverse, 'home')}\nRinkBenchVR\tdc.w\t${lst(benches.IceRink94Reverse, 'vis')}\n`);
    console.log(`rink-art (${mods.filter((m) => ['rink-solid', 'rink-modern', 'ice-white', 'bench-floor'].includes(m)).join(', ') || 'no picture change'}): ${notes.join('; ')}`);
    if (mods.includes('arenas')) {
        const a = arenaMaps(pictures);
        for (const [f, b] of Object.entries(a.files)) fs.writeFileSync(path.join(GFX, f), b);
        fs.writeFileSync(path.join(GFX, 'Arenas.asm'), a.asm);
        console.log(`rink-art: arena rinks ${Object.keys(ARENA).join(', ')}`);
    }
}
