// scoreBox92.js: the scorebox92 mod's prebuild. Each team's 16 x 16 score box logo, in the cartridge's colours, as tiles.
//
// Writes output/obj/scorebox92.inc and scorebox92.bin: for every team (in the game's team order) a record of Sb92Size bytes:
//   4 words  the home logo's map attributes (priority + palette line) of its 4 tiles: top left, top right, bottom left, bottom right
//   4 words  the same for the away logo
//   128      the home logo's 4 tiles (drawn with the team's home palette in line 2, the crowd's line 1 and the rink's line 0)
//   128      the away logo's 4 tiles (the team's away palette in line 3)
//
// Where each logo comes from:
//   the cartridge's league: logos/TEAM.png in this folder (16 x 16: the NHL's 1993-94 logos made small the way the native
//     port makes its score box logos), the all-star teams from the cartridge's own logo (TeamLogoASE/ASW).
//   a league folder (expansion mod, LEAGUE_SET): its art/logos/score/TEAM.png (a logo drawn for the box: 16 x 16 is taken
//     pixel for pixel, any other size made small), else art/logos/dark/TEAM.png or art/logos/rgba/TEAM.png (full colour),
//     else this folder's logo when the team is the cartridge team of that name, else art/logos/TEAM.png, else its art team's.
//
// Colours (approved 2026-12-08, "column 2"; firmer 2026-12-14): the full-colour logo is made 16 x 16 (boxLogo: crestShrink,
// the native port's crest_shrink, then firmUp, which moves each averaged pixel toward the logo's own colours so a thin line
// stays its colour, not grey), then each 8 x 8 tile takes the palette line that draws it best: the team's own colours (1-14;
// greys never take the skin colours 6, 7 and 14), the crowd's (line 1: 1-15) or the rink's (line 0: 1-15 but the ice's
// glimmer, 2, which ice-white changes). Each pixel the nearest colour of that line (CIE Lab distance, 2026-12-14: was
// "redmean", which let a light grey stand in for a pale colour); the tile's line the one with the least summed distance.
// With the pcsprites mod the team's lines hold its jersey template's colours, not these: scorebox92.asm then maps each
// team-line pixel through the jersey's colour table (PcsLutOf) as it loads the logo.
const fs = require('fs');
const path = require('path');
const { readPng, writePng } = require('./png');

// (crestShrink, boxLogo and snapTiles are plain maths: NHL9XStudio's ROM mods page runs them in the browser, with no fs or path)
const ROOT = () => path.join(__dirname, '..', '..');
const GFX = () => path.join(ROOT(), 'Extracted', 'NHL94', 'Graphics');
const CART = 'ANH BOS BUF CGY CHI DAL DET EDM FLA HFD LA MTL NJ NYI NYR OTW PHI PIT QUE SJ STL TB TOR VAN WSH WPG ASE ASW'.split(' ');
const LEVEL = [0, 52, 87, 116, 144, 172, 206, 255];
const SIZE = 16 + 256;

const rgbOf = (w) => [LEVEL[(w >> 1) & 7], LEVEL[(w >> 5) & 7], LEVEL[(w >> 9) & 7]];
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const srgb = (v) => { v = Math.min(1, Math.max(0, v)); return Math.min(255, Math.max(0, Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255))); };

// crestShrink(rgba, w, h, n = 16): the native port's crest_shrink (classic/draw/crest.c). The logo fitted by its outline, 8 x 8
// samples a pixel (bilinear, premultiplied, linear light), a grey rim round a logo whose edge is mostly dark, then the average,
// a little sharpened. Returns n*n*3 RGB over black.
// For the box (Abdul 2026-12-08) the logo is fitted to n - 1 pixels (15 of 16), and a logo that gets the rim to n - 2 (14), so
// the rim has room to stay round (a full-size dark-edged logo, the 1993-94 Bruins, had its rim fill the corners). opt.inner
// gives the size instead (n: the native port's own fit), opt.rim = false leaves the rim out.
// opt.par: the screen's pixel aspect, width / height (default PAR_H32: the score box shows in the game's 256-wide mode, whose
// pixels are 8:7 wide on a 4:3 screen, so the logo is drawn narrower in pixels and looks round on the TV; 1 = square pixels).
const PAR_H32 = 8 / 7;
function crestShrink(rgba, w, h, n = 16, opt = {}) {
    const par = opt.par == null ? PAR_H32 : opt.par;
    if (opt.inner == null) {
        const first = shrinkAt(rgba, w, h, n, n - 1, true, par);
        return first.rim ? shrinkAt(rgba, w, h, n, n - 2, true, par).rgb : first.rgb;
    }
    return shrinkAt(rgba, w, h, n, opt.inner, opt.rim !== false, par).rgb;
}
function shrinkAt(rgba, w, h, n, inner, rimOk = true, par = 1) {
    const SS = 8, G = n * SS;
    const pm = new Float64Array(w * h * 4);
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let i = 0; i < w * h; i++) {
        const a = rgba[i * 4 + 3] / 255;
        for (let k = 0; k < 3; k++) pm[i * 4 + k] = lin(rgba[i * 4 + k]) * a;
        pm[i * 4 + 3] = a;
        if (a > 0) { const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    if (x1 < 0) { x0 = 0; x1 = w - 1; y0 = 0; y1 = h - 1; }
    // side: source pixels down the n rows; sideX = side * par across the n columns (a pixel par times as wide as it is tall)
    const side = Math.max((x1 - x0 + 1) / par, y1 - y0 + 1) * n / inner, sideX = side * par, cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
    const g = new Float64Array(G * G * 4);
    for (let j = 0; j < G; j++) {
        const Y = cy + ((j + 0.5) / G * side - side / 2) - 0.5, yi = Math.floor(Y), fy = Y - yi;
        for (let i = 0; i < G; i++) {
            const X = cx + ((i + 0.5) / G * sideX - sideX / 2) - 0.5, xi = Math.floor(X), fx = X - xi, o = (j * G + i) * 4;
            for (let dy = 0; dy < 2; dy++)
                for (let dx = 0; dx < 2; dx++) {
                    const xx = xi + dx, yy = yi + dy;
                    if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
                    const wt = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy), s = (yy * w + xx) * 4;
                    for (let k = 0; k < 4; k++) g[o + k] += wt * pm[s + k];
                }
        }
    }
    // the rim: when most of the logo's edge (opaque samples within 2 of a clear one) is near black
    const A = (x, y) => (x < 0 || y < 0 || x >= G || y >= G ? 0 : g[(y * G + x) * 4 + 3]);
    let band = 0, dark = 0;
    for (let y = 0; y < G; y++)
        for (let x = 0; x < G; x++) {
            if (!(A(x, y) > 0.5)) continue;
            let near = false;
            for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) if (A(x + dx, y + dy) < 0.5) { near = true; break; }
            if (!near) continue;
            band++;
            const o = (y * G + x) * 4, a = Math.max(g[o + 3], 1e-6);
            if ((0.2126 * g[o] + 0.7152 * g[o + 1] + 0.0722 * g[o + 2]) / a < 0.06) dark++;
        }
    const rim = !!(rimOk && band && dark * 2 > band);
    if (rim) {
        const r = ((SS * 3 + 2) / 4) | 0, rim = lin(190), m = new Float64Array(G * G), tmp = new Float64Array(G * G);
        for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let v = 0; for (let d = -r; d <= r; d++) v = Math.max(v, A(x + d, y)); tmp[y * G + x] = v; }
        for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let v = 0; for (let d = -r; d <= r; d++) if (y + d >= 0 && y + d < G) v = Math.max(v, tmp[(y + d) * G + x]); m[y * G + x] = v; }
        for (let i = 0; i < G * G; i++) {
            const k = (1 - g[i * 4 + 3]) * m[i] * 0.55;
            for (let c = 0; c < 3; c++) g[i * 4 + c] += k * rim;
            g[i * 4 + 3] += k;
        }
    }
    const rgb = new Int32Array(n * n * 3);
    for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++)
            for (let c = 0; c < 3; c++) {
                let s = 0;
                for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) s += g[((y * SS + j) * G + x * SS + i) * 4 + c];
                rgb[(y * n + x) * 3 + c] = srgb(s / (SS * SS));
            }
    const out = new Uint8Array(n * n * 3), at = (x, y, c) => rgb[(Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))) * 3 + c];
    for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++)
            for (let c = 0; c < 3; c++) {
                let b = 0;
                for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) b += (dx ? 1 : 2) * (dy ? 1 : 2) * at(x + dx, y + dy, c);
                const v = at(x, y, c);
                out[(y * n + x) * 3 + c] = Math.min(255, Math.max(0, v + Math.floor((v - Math.floor(b / 16)) / 2)));
            }
    return { rgb: out, rim };
}

// boxLogo(rgba, w, h): a full-colour logo made 16 x 16 for the box (Abdul 2026-12-14: "the reduction isn't the greatest",
// Edmonton grey). crestShrink's average turns a thin navy line on white into lavender grey, and the line then takes a grey.
// So the logo's own colours are found first (keyColours), and each averaged pixel is moved onto the nearest blend of two of
// them and pushed toward the blend's stronger end (firmUp): a pixel mostly navy becomes navy, mostly white white. A blend
// with black (the box's backdrop, or the logo's own black) keeps its in-between grey, which is what draws a thin light
// outline on black.
function boxLogo(rgba, w, h, opt = {}) {
    return firmUp(crestShrink(rgba, w, h, 16, opt), keyColours(rgba, w, h));
}
const labOf = (p) => {
    const r = lin(p[0]), g = lin(p[1]), b = lin(p[2]);
    const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089;
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// (t along a to b, 0..1, of the point of the line nearest p, and how far p is from it; any colour space)
const along = (p, a, b) => {
    const ab = [0, 1, 2].map((i) => b[i] - a[i]), ap = [0, 1, 2].map((i) => p[i] - a[i]), d = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
    const t = d ? Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / d)) : 0;
    return { t, d: Math.hypot(...[0, 1, 2].map((i) => p[i] - a[i] - t * ab[i])) };
};
// keyColours(rgba, w, h): the logo's own colours, biggest first: its opaque pixels' exact colours, each joined to the first
// (most used) one within 8 in Lab; a colour under 1% of the logo, within 18 of one kept, or a blend of two kept (its
// anti-aliased edge between them, in linear light) is left out.
function keyColours(rgba, w, h) {
    const count = new Map();
    let n = 0;
    for (let i = 0; i < w * h; i++) {
        if (rgba[i * 4 + 3] <= 200) continue;
        const k = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
        count.set(k, (count.get(k) || 0) + 1); n++;
    }
    const groups = [];
    for (const [k, c] of [...count].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
        const rgb = [k >> 16, (k >> 8) & 255, k & 255], L = labOf(rgb);
        const g = groups.find((q) => dE(q.L, L) < 8);
        if (g) g.n += c; else groups.push({ rgb, L, n: c });
    }
    groups.sort((a, b) => b.n - a.n);
    const kept = [], li = (p) => p.map(lin);
    for (const g of groups) {
        if (g.n < n * 0.01 || kept.some((q) => dE(q.L, g.L) < 18)) continue;
        let blend = false;
        for (let i = 0; i < kept.length && !blend; i++)
            for (let j = i + 1; j < kept.length && !blend; j++) blend = along(li(g.rgb), li(kept[i].rgb), li(kept[j].rgb)).d < 0.035;
        if (!blend) kept.push(g);
    }
    return kept.map((g) => g.rgb);
}
// firmUp(rgb n*n*3, keys): each pixel onto the nearest blend of two key colours (or of a key and the backdrop, black), in
// linear light, pushed away from the blend's middle (t' = 0.5 + (t - 0.5) * 1.8) unless one end is black
const FIRM = 1.8;
function firmUp(rgb, keys) {
    const K = keys.map((c) => c.map(lin)).concat([[0, 0, 0]]), black = (c) => c[0] + c[1] + c[2] < 0.004;
    const out = new Uint8Array(rgb.length);
    for (let i = 0; i < rgb.length / 3; i++) {
        const p = [0, 1, 2].map((k) => lin(rgb[i * 3 + k]));
        let best = null;
        for (let a = 0; a < K.length; a++)
            for (let b = a; b < K.length; b++) {
                const r = along(p, K[a], K[b]);
                if (!best || r.d < best.d) best = { ...r, A: K[a], B: K[b] };
            }
        let t = best.t;
        if (!black(best.A) && !black(best.B)) t = Math.max(0, Math.min(1, 0.5 + (t - 0.5) * FIRM));
        for (let k = 0; k < 3; k++) out[i * 3 + k] = srgb(best.A[k] + t * (best.B[k] - best.A[k]));
    }
    return out;
}

// snapTiles(rgb 16*16*3, team palette words, rink line words, crowd line words, teamLine 2|3[, shown])
//   -> { tiles: Buffer(128), attrs: [4 map words], rgb: what it looks like }
// shown: with pcsprites, what each of the team line's 16 slots really shows in play, one 16-word palette for each of the
// jersey's templates (SSF2, base): Sb92Pcs maps a tile's slots through the jersey's slot table, so a slot shows the template's
// colour, not the team's. A pixel takes the slot that is nearest under all of them, and the tile its line by that.
function snapTiles(rgb, teamPal, rink, crowd, teamLine, shown = null, forbid = []) {
    const lines = [
        { line: teamLine, pal: (shown ? shown[0] : teamPal).map(rgbOf), use: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], team: true,
          also: shown ? shown.slice(1).map((p) => p.map((w) => labOf(rgbOf(w)))) : [] },
        { line: 1, pal: crowd.map(rgbOf), use: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].filter((u) => !forbid.includes(u)) },
        { line: 0, pal: rink.map(rgbOf), use: [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
    ];
    for (const L of lines) L.lab = L.pal.map(labOf);
    const tiles = Buffer.alloc(128), attrs = [], look = new Uint8Array(16 * 16 * 3);
    let total = 0;
    for (let t = 0; t < 4; t++) {
        const tx = (t & 1) * 8, ty = (t >> 1) * 8;
        let best = null;
        for (const L of lines) {
            let err = 0;
            const idx = [];
            for (let y = 0; y < 8; y++)
                for (let x = 0; x < 8; x++) {
                    const o = ((ty + y) * 16 + tx + x) * 3, p = [rgb[o], rgb[o + 1], rgb[o + 2]], pl = labOf(p);
                    const grey = Math.max(...p) - Math.min(...p) < 40;
                    let k = -1, d = Infinity;
                    for (const u of L.use) {
                        if (L.team && grey && (u === 6 || u === 7 || u === 14)) continue;
                        // (the box is black: a dark colour of the logo, Seattle's navy, does not become black and vanish)
                    let e = dE(pl, L.lab[u]) + (pl[0] > 6 && L.lab[u][0] < 4 ? 12 : 0);
                        for (const A of L.also || []) e += dE(pl, A[u]) + (pl[0] > 6 && A[u][0] < 4 ? 12 : 0);
                        e /= 1 + (L.also || []).length;
                        if (e < d) { d = e; k = u; }
                    }
                    idx.push(k);
                    err += d;
                }
            if (!best || err < best.err) best = { err, L, idx };
        }
        total += best.err;
        attrs.push(0x8000 | (best.L.line << 13));
        for (let i = 0; i < 64; i++) {
            tiles[t * 32 + (i >> 1)] |= best.idx[i] << (i & 1 ? 0 : 4);
            const q = best.L.pal[best.idx[i]], o = ((ty + (i >> 3)) * 16 + tx + (i & 7)) * 3;
            look[o] = q[0]; look[o + 1] = q[1]; look[o + 2] = q[2];
        }
    }
    return { tiles, attrs, rgb: look, err: total };
}

// The scorebox92colours mod (Abdul 2026-12-14, "swap 7"): on the logos' rows a line interrupt puts the logos' own colours in
// the crowd line's slots that nothing else there uses (12-08 probe: 5, 6, 8, 10, 11, 14 and 15 on rows 184-223, the boxes
// and the EA logo take 1-4, 7, 12, 13, the star marker 9). The home logo has slots 5, 6, 8 and 10, the visitors' 11, 14
// and 15, so each logo is made once at build whatever the other team is. ownColours: each of the side's slots in turn
// the Genesis colour (from those nearest the logo's own pixels) that makes snapTiles' error least, the other side's slots
// left out of the snap; a slot that helps nothing keeps the crowd's colour. -> { crowd: the line as the logo sees it,
// colours: the side's slot words }
const SWAP_HOME = [5, 6, 8, 10], SWAP_AWAY = [11, 14, 15];
function ownColours(rgb, teamPal, rink, crowd, teamLine, shown, own, other) {
    const level = (v) => LEVEL.reduce((b, L, i) => (Math.abs(L - v) < Math.abs(LEVEL[b] - v) ? i : b), 0);
    const cand = new Set();
    for (let i = 0; i < rgb.length; i += 3) if (rgb[i] + rgb[i + 1] + rgb[i + 2] > 0) cand.add((level(rgb[i + 2]) << 9) | (level(rgb[i + 1]) << 5) | (level(rgb[i]) << 1));
    const line = crowd.slice();
    let err = snapTiles(rgb, teamPal, rink, line, teamLine, shown, other).err;
    for (const slot of own) {
        let best = null;
        for (const w of cand) {
            line[slot] = w;
            const e = snapTiles(rgb, teamPal, rink, line, teamLine, shown, other).err;
            if (e < (best ? best.e : err)) best = { e, w };
        }
        if (best) { line[slot] = best.w; err = best.e; cand.delete(best.w); } else line[slot] = crowd[slot];
    }
    return { crowd: line, colours: own.map((k) => line[k]) };
}

// a .map.jim file: palette lines, map, tiles
function readJim(file) {
    const b = fs.readFileSync(file);
    const po = b.readUInt32BE(0), mo = b.readUInt32BE(4), nt = b.readUInt16BE(8);
    if (nt & 0x8000) throw new Error(`${file}: packed tiles`);
    const pal = [];
    for (let o = po; o + 32 <= mo; o += 32) pal.push([...Array(16)].map((_, i) => b.readUInt16BE(o + 2 * i)));
    const cols = b.readUInt16BE(mo), rows = b.readUInt16BE(mo + 2);
    const cells = [...Array(cols * rows)].map((_, i) => b.readUInt16BE(mo + 4 + 2 * i));
    return { pal, cols, rows, cells, tile: (t) => b.subarray(10 + t * 32, 10 + t * 32 + 32) };
}
// the cartridge's own team logo (setup screen, 48 x 48) as RGBA, colour 0 clear
function cartLogo(team) {
    const j = readJim(path.join(GFX(), `TeamLogo${team}.map.jim`));
    const pal = [...fs.readFileSync(path.join(GFX(), 'Pals', `MatchupPal${team}A.pal`))].reduce((a, v, i, s) => (i & 1 ? a : [...a, (s[i] << 8) | s[i + 1]]), []);
    const w = j.cols * 8, h = j.rows * 8, rgba = new Uint8Array(w * h * 4);
    j.cells.forEach((c, n) => {
        const t = j.tile(c & 0x7ff), cx = (n % j.cols) * 8, cy = ((n / j.cols) | 0) * 8;
        for (let i = 0; i < 64; i++) {
            let x = i & 7, y = i >> 3;
            const v = (t[i >> 1] >> (i & 1 ? 0 : 4)) & 15;
            if (c & 0x800) x = 7 - x;
            if (c & 0x1000) y = 7 - y;
            if (!v) continue;
            const o = ((cy + y) * w + cx + x) * 4, q = rgbOf(pal[v]);
            rgba[o] = q[0]; rgba[o + 1] = q[1]; rgba[o + 2] = q[2]; rgba[o + 3] = 255;
        }
    });
    // its background: the setup screen's logos sit on a square of one colour, cleared from the edges in (the logo's own
    // pixels of that colour inside it stay)
    const o0 = rgba.slice(0, 4), same = (i) => rgba[i * 4 + 3] && [0, 1, 2].every((k) => rgba[i * 4 + k] === o0[k]);
    if (o0[3]) {
        const st = [];
        for (let i = 0; i < w; i++) st.push(i, (h - 1) * w + i);
        for (let j = 0; j < h; j++) st.push(j * w, j * w + w - 1);
        while (st.length) {
            const i = st.pop();
            if (!same(i)) continue;
            rgba[i * 4 + 3] = 0;
            const x = i % w, y = (i / w) | 0;
            if (x > 0) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (y > 0) st.push(i - w); if (y < h - 1) st.push(i + w);
        }
    }
    return { width: w, height: h, rgba };
}
const overBlack = (p) => { const o = new Uint8Array(p.width * p.height * 3); for (let i = 0; i < p.width * p.height; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = Math.round(p.rgba[i * 4 + c] * p.rgba[i * 4 + 3] / 255); return o; };
const shrinkPng = (p) => boxLogo(p.rgba, p.width, p.height);
const bundled = (team) => path.join(__dirname, 'logos', `${team}.png`);
// the cartridge team's logo, 16 x 16 RGB
function cartCrest(team) {
    if (fs.existsSync(bundled(team))) return overBlack(readPng(fs.readFileSync(bundled(team))));
    // (the all-star teams' cartridge logo, the conferences' boxy shields: no rim, which would draw a light square round them)
    const p = cartLogo(team);
    return crestShrink(p.rgba, p.width, p.height, 16, { inner: 15, rim: false });
}

// the cartridge's team palettes, as the build's teamdata94.asm includes them (another mod may have changed which files)
function cartPalettes(srcDir) {
    const txt = fs.readFileSync(path.join(srcDir, 'teamdata94.asm'), 'latin1');
    const out = {};
    const re = /incbin\s+\S*Pals\\([A-Z]+)h(\w*)\.pal[^\n]*\n\s*incbin\s+\S*Pals\\([A-Z]+)v(\w*)\.pal/g;
    let m;
    while ((m = re.exec(txt))) {
        const read = (f) => {
            // (segacd-colours points teamdata94.asm at its own HFD / OTW palettes, which its prebuild writes: when it has not run yet, run it)
            if (!fs.existsSync(path.join(GFX(), 'Pals', f)) && /cd\.pal$/.test(f)) require('../segacd/colours/cdPals.js');
            const b = fs.readFileSync(path.join(GFX(), 'Pals', f)); return [...Array(16)].map((_, i) => b.readUInt16BE(2 * i)); };
        out[m[1]] = { home: read(`${m[1]}h${m[2]}.pal`), away: read(`${m[3]}v${m[4]}.pal`) };
    }
    return out;
}

const csvRows = (file) => {
    const lines = fs.readFileSync(file, 'latin1').replace(/\r/g, '').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
    const head = lines[0].split(',');
    return lines.slice(1).map((l) => { const c = l.split(','); return Object.fromEntries(head.map((h, i) => [h, (c[i] || '').trim()])); });
};
// a league folder's teams: { abbr, art, rgb, home, away, from }
function leagueTeams(dir, cartPals) {
    const teams = csvRows(path.join(dir, 'teams.csv'));
    const cols = fs.existsSync(path.join(dir, 'colours.csv')) ? csvRows(path.join(dir, 'colours.csv')) : [];
    const pal = (t, p) => { const r = cols.find((c) => c.team === t && c.palette === p); return r ? r.colours.split(/\s+/).map((w) => parseInt(w, 16)) : null; };
    const png = (sub, t) => { const f = path.join(dir, 'art', sub, `${t}.png`); return fs.existsSync(f) ? readPng(fs.readFileSync(f)) : null; };
    return teams.map((r) => {
        const t = r.team, art = CART.includes(r.art) ? r.art : 'BOS';
        let rgb, from, p;
        if ((p = png('logos/score', t))) { rgb = p.width === 16 && p.height === 16 ? overBlack(p) : shrinkPng(p); from = 'art/logos/score'; }
        else if ((p = png('logos/dark', t) || png('logos/rgba', t))) { rgb = shrinkPng(p); from = 'full-colour logo'; }
        else if (t === r.art && CART.includes(t)) { rgb = cartCrest(t); from = 'cartridge team'; }
        else if ((p = png('logos', t))) { rgb = shrinkPng(p); from = 'art/logos'; }
        else { rgb = cartCrest(art); from = `art team ${art}`; }
        return { abbr: t, art, rgb, home: pal(t, 'home') || cartPals[art].home, away: pal(t, 'away') || cartPals[art].away, from };
    });
}

// With pcsprites (its prebuild runs first and leaves output/pcs): (team, 'home'|'away') -> the team line's 16 slots as they
// show in play, one palette for each of that jersey's templates (SSF2 when it has one, then base), or null. The jersey is the
// team's own for that side (pcsjkeys.json); one picked in the controller setup's selector shows through its own table.
function pcsShown(dir) {
    if (!dir) return null;
    const f = (n) => path.join(dir, n);
    if (!['pcsjkeys.json', 'pcsteams.bin', 'pcslut.bin'].every((n) => fs.existsSync(f(n)))) return null;
    const keys = JSON.parse(fs.readFileSync(f('pcsjkeys.json'), 'utf8')).map((l) => l.split(' = ')[0]);
    const teams = fs.readFileSync(f('pcsteams.bin')), lut = fs.readFileSync(f('pcslut.bin'));
    return (abbr, side) => {
        const n = keys.indexOf(`${abbr} ${side}`);
        if (n < 0 || n * 68 + 68 > teams.length || n * 32 + 32 > lut.length) return null;
        const out = [];
        for (const [o, h] of [[0, 0], [34, 16]]) {
            if (o === 0 && teams.readInt16BE(n * 68) < 0) continue;   // (no SSF2 template)
            const col = (i) => teams.readUInt16BE(n * 68 + o + 2 + 2 * i);
            out.push([...Array(16)].map((_, k) => col(lut[n * 32 + h + k] & 15)));
        }
        return out;
    };
}

function build({ srcDir = path.join(ROOT(), 'modsrc'), league = null, out = path.join(ROOT(), 'output', 'obj'), pcsDir = null, swap = false } = {}) {
    const rink = readJim(path.join(GFX(), 'IceRink94.map.jim')).pal;
    if (rink.length < 2) throw new Error('IceRink94.map.jim: no rink and crowd palettes');
    const cartPals = cartPalettes(srcDir);
    const teams = league ? leagueTeams(league, cartPals)
        : CART.map((t) => ({ abbr: t, art: t, rgb: cartCrest(t), home: cartPals[t].home, away: cartPals[t].away, from: 'cartridge team' }));
    const recs = [], pcs = pcsShown(pcsDir);
    for (const T of teams) {
        const hs = pcs && pcs(T.abbr, 'home'), as = pcs && pcs(T.abbr, 'away');
        if (swap) {
            const h = ownColours(T.rgb, T.home, rink[0], rink[1], 2, hs, SWAP_HOME, SWAP_AWAY);
            const a = ownColours(T.rgb, T.away, rink[0], rink[1], 3, as, SWAP_AWAY, SWAP_HOME);
            T.homeLogo = snapTiles(T.rgb, T.home, rink[0], h.crowd, 2, hs, SWAP_AWAY);
            T.awayLogo = snapTiles(T.rgb, T.away, rink[0], a.crowd, 3, as, SWAP_HOME);
            T.swapColours = [...h.colours, ...a.colours, 0];
        } else {
            T.homeLogo = snapTiles(T.rgb, T.home, rink[0], rink[1], 2, hs);
            T.awayLogo = snapTiles(T.rgb, T.away, rink[0], rink[1], 3, as);
        }
        const r = Buffer.alloc(SIZE + (swap ? 16 : 0));
        [...T.homeLogo.attrs, ...T.awayLogo.attrs].forEach((a, i) => r.writeUInt16BE(a, 2 * i));
        T.homeLogo.tiles.copy(r, 16); T.awayLogo.tiles.copy(r, 16 + 128);
        if (swap) T.swapColours.forEach((w, i) => r.writeUInt16BE(w, SIZE + 2 * i));   // (scorebox92colours: home slots 5, 6, 8, 10, visitors' 11, 14, 15)
        recs.push(r);
    }
    if (out) {
        fs.mkdirSync(out, { recursive: true });
        fs.writeFileSync(path.join(out, 'scorebox92.bin'), Buffer.concat(recs));
        fs.writeFileSync(path.join(out, 'scorebox92.inc'), ['; generated by mods/scorebox92/scoreBox92.js. Do not edit.',
            `Sb92Count\tequ\t${teams.length}`, `Sb92Size\tequ\t${SIZE + (swap ? 16 : 0)}`, ''].join('\r\n'));
    }
    return teams;
}

module.exports = { PAR_H32, crestShrink, boxLogo, keyColours, firmUp, snapTiles, ownColours, SWAP_HOME, SWAP_AWAY, pcsShown, rgbOf, LEVEL, SIZE, readJim, cartLogo, cartCrest, cartPalettes, leagueTeams, build, remakeLogos, CART };

// remakeLogos(srcDir): logos/TEAM.png again from full-colour logos (srcDir/1993-94_TEAM.png or srcDir/TEAM.png, any size,
// transparent background): boxLogo (crestShrink + firmUp, as league logos), opaque over black, 16 x 16 RGBA. The cartridge's 26 teams; the all-star teams
// come from the cartridge itself. Returns the teams written.
function remakeLogos(srcDir, outDir = path.join(__dirname, 'logos')) {
    const done = [];
    for (const t of CART.filter((x) => !x.startsWith('AS'))) {
        const f = [`1993-94_${t}.png`, `${t}.png`].map((n) => path.join(srcDir, n)).find((n) => fs.existsSync(n));
        if (!f) { console.log(`warning no full-colour logo for ${t} in ${srcDir}: logos/${t}.png left as it is`); continue; }
        const p = readPng(fs.readFileSync(f)), rgb = boxLogo(p.rgba, p.width, p.height), rgba = new Uint8Array(16 * 16 * 4);
        for (let i = 0; i < 256; i++) { rgba.set(rgb.subarray(i * 3, i * 3 + 3), i * 4); rgba[i * 4 + 3] = 255; }
        fs.writeFileSync(path.join(outDir, `${t}.png`), writePng(16, 16, rgba));
        done.push(t);
    }
    return done;
}

if (require.main === module && process.argv[2] === '--logos') {
    if (!process.argv[3]) { console.error('usage: node mods/scorebox92/scoreBox92.js --logos DIR   (DIR holds 1993-94_TEAM.png or TEAM.png full-colour logos)'); process.exit(1); }
    const done = remakeLogos(process.argv[3]);
    console.log(`scorebox92: ${done.length} logos written to mods/scorebox92/logos/`);
} else if (require.main === module) {
    const mods = (process.env.NHL94_MODS || '').split(',');
    const set = (process.env.LEAGUE_SET || process.env.league_set || '').split(';')[0].trim();   // (several rosters: roster 1's logos)
    if (mods.includes('expansion') && !set) { console.error('scorebox92 with the expansion mod needs LEAGUE_SET (a league folder): its logos come from there'); process.exit(1); }
    const teams = build({ league: mods.includes('expansion') ? set : null, pcsDir: mods.includes('pcsprites') ? path.join(ROOT(), 'output', 'pcs') : null, swap: mods.includes('scorebox92colours') });
    const own = teams.filter((t) => t.from.startsWith('art team'));
    console.log(`scorebox92: ${teams.length} teams' score box logos${own.length ? ` (${own.map((t) => t.abbr).join(' ')}: no logo of their own, their art team's)` : ''}`);
    for (const t of own) console.log(`warning ${t.abbr} has no logo in its league folder: the score box shows ${t.art}'s`);
}
