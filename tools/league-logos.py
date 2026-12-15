#!/usr/bin/env python3
"""Every logo picture of a league made again from the team's ORIGINAL logo (Abdul 2026-12-12: "go back to the real source,
not one that's already flattened or rasterized to a white background").

Each league keeps its originals in art/logos/source/ (see leagues/README.md "Original logos"):

  art/logos/source/TEAM.svg          the team's logo as published (nhl.com's light SVG for that season, a national flag ...)
  art/logos/source/dark/TEAM.svg     the same logo for a dark background (nhl.com's dark SVG)
  art/logos/source/dark/TEAM_altN.*  an alternate jersey's crest: nhl.com's SVG where it has one (CGY secondary, TBL
                                     third, or the primary logo when the jersey wears it), else the biggest picture of it
                                     found (sportslogos.net's, PNG, its background made clear here)
  art/logos/source/nhluniforms/      the jersey pictures a crest with no logo original was cut from (raster rows)
  art/logos/source/sources.csv       one row a file: file, team, kind, url, turned_from, pictures, note. kind:
                                       logo   -> art/logos/TEAM.png (15 colours), rgba/TEAM.png, crest/TEAM.png, turned/TEAM.png (--turned)
                                       dark   -> art/logos/dark/TEAM.png (or dark/TEAM_altN.png)
                                       flag   -> art/logos/TEAM.png, rgba/TEAM.png (drawn for the game's pixels, see flag())
                                       shield -> art/logos/TEAM.png, rgba/TEAM.png (the NHL shield of the World team)
                                       raster -> kept only (a picture with no vector original): pictures = what is made from it elsewhere
                                       gap    -> no original found for the pictures named: the note says where they came from

  python3 tools/league-logos.py make  [LEAGUE ...] [--check] [--turned] [--keep-colours]   (every league when none is named)
  python3 tools/league-logos.py bigs  LEAGUE OUT    the centre ice crests' 384 x 256 layouts for tools/ice-crest.js
  python3 tools/league-logos.py fetch [LEAGUE ...]                        (downloads every row's url again into its file)

make writes every picture its rows make; --check writes nothing and lists the pictures that differ from what the originals
make (exit 1 if any). turned/ is made only with --turned: it also reads the arena's centre ice (art/ice/<turned_from>/TEAM.png,
the row's turned_from column: rgba or big) and a shipped one or two were made from an older centre ice, so it is not remade
unless asked. --keep-colours
gives the 15-colour team logos the SVG's own flat colours first (as the World shield has); the shipped team logos were made
without it, so it changes them.

Needs: pip install cairosvg numpy pillow scipy (scipy for --turned only). The pictures it makes are those the leagues ship
(48 x 48 logos, 48 x 32 centre ice crest) pixel for pixel; a new size starts from the same originals with rgba_of() below.
"""
import csv
import io
import os
import re
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'leagues')

# ---- drawing (linear-light area averaging = the anti-aliasing) ----------------------------------------------------------
L8 = np.array([0, 52, 87, 116, 144, 172, 206, 255])          # (the Genesis's 8 levels)


def snap(c):
    c = np.asarray(c, float)
    return L8[np.abs(c[..., None] - L8).argmin(-1)]


def lin(c):
    c = np.asarray(c, float) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def unlin(a):
    return (np.where(a <= 0.0031308, a * 12.92, 1.055 * np.clip(a, 0, 1) ** (1 / 2.4) - 0.055) * 255).clip(0, 255)


def svg_im(svg, width=1024):
    import cairosvg
    return Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg, output_width=width))).convert('RGBA')


def drop_marks(im, most=0.015):
    """the trademark marks (small separate pieces in the bottom right corner, tiny beside the logo: under most of it): cleared"""
    a = np.asarray(im)[..., 3] > 8
    f = 4
    a = a[:a.shape[0] // f * f, :a.shape[1] // f * f]
    H, W = a.shape
    sm = a.reshape(H // f, f, W // f, f).any((1, 3))
    h, w = sm.shape
    lab = np.zeros((h, w), int)
    sizes = [0]
    n = 0
    for y in range(h):
        for x in range(w):
            if sm[y, x] and not lab[y, x]:
                n += 1
                q = deque([(y, x)])
                lab[y, x] = n
                c = 0
                while q:
                    cy, cx = q.popleft()
                    c += 1
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            yy, xx = cy + dy, cx + dx
                            if 0 <= yy < h and 0 <= xx < w and sm[yy, xx] and not lab[yy, xx]:
                                lab[yy, xx] = n
                                q.append((yy, xx))
                sizes.append(c)
    tot = sum(sizes)
    big = max(sizes)
    ys, xs = np.nonzero(lab)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()

    def corner(i):
        yy, xx = np.nonzero(lab == i)
        return yy.mean() > y0 + 0.6 * (y1 - y0) and xx.mean() > x0 + 0.6 * (x1 - x0)
    kill = [i for i in range(1, n + 1) if sizes[i] < most * tot and sizes[i] < big and corner(i)]
    if not kill:
        return im
    m = np.zeros(np.asarray(im).shape[:2], bool)
    m[:H, :W] = np.isin(lab, kill).repeat(f, 0).repeat(f, 1)
    arr = np.asarray(im).copy()
    arr[m] = 0
    return Image.fromarray(arr)


def average(big, W, H, f=8):
    """big (W*f x H*f RGBA) averaged down to W x H in linear light, colour weighted by its cover: RGBA"""
    a = np.asarray(big).astype(float)
    al = a[..., 3:] / 255
    c = lin(a[..., :3]) * al
    c = c.reshape(H, f, W, f, 3).mean((1, 3))
    al = al.reshape(H, f, W, f, 1).mean((1, 3))
    rgb = unlin(np.where(al > 0, c / np.maximum(al, 1e-9), 0))
    return Image.fromarray(np.dstack([rgb, al[..., 0] * 255]).round().astype(np.uint8), 'RGBA')


def solids(im, most=6):
    """the logo's own flat colours (its SVG fills: the most used of its opaque pixels, not white or black), so a small logo's
    colours stay the team's (a navy and a red, not the greys and pinks its anti-aliased edges average to)"""
    a = np.asarray(im)
    px = a[a[..., 3] == 255][:, :3]
    if not len(px):
        return []
    s = snap(px).astype(int)
    keys, cnt = np.unique(s[:, 0] * 65536 + s[:, 1] * 256 + s[:, 2], return_counts=True)
    out = []
    for k in keys[np.argsort(-cnt)]:
        c = np.array([k >> 16, (k >> 8) & 255, k & 255])
        if cnt[list(keys).index(k)] < 0.01 * len(px):
            break
        if (c == 255).all() or (c == 0).all():
            continue
        out.append(c)
        if len(out) >= most:
            break
    return out


def indexed(rgb, first=5, n=9, keep=()):
    """rgb (48 x 48, on white) as the game's 16-colour logo: 5 white and 6 black (the setup screen's banners share the logo's
    palette line: 1-4 their team's colours, 5 and 6 their letters'), then the n colours 7-15 that fit it best (k-means in
    linear light, at the Genesis's levels); keep: colours given those slots first (solids())"""
    px = lin(rgb).reshape(-1, 3)
    w = np.array([.3, .59, .11])
    fixed = lin(np.array([[255, 255, 255], [0, 0, 0]]))
    q = Image.fromarray(rgb.astype(np.uint8)).quantize(colors=n + 2, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    c = lin(np.array(q.getpalette()[:3 * (n + 2)]).reshape(-1, 3))
    kp = [np.asarray(k, float) for k in keep][:n]
    fixed = np.vstack([fixed] + [lin(k)[None] for k in kp])
    n -= len(kp)
    c = c[np.argsort(((c[:, None] - fixed[None]) ** 2 * w).sum(-1).min(1))[::-1][:n]].copy()   # (the n furthest from those kept)
    for _ in range(12):
        a = ((px[:, None] - np.vstack([fixed, c])[None]) ** 2 * w).sum(-1).argmin(1)
        for k in range(n):
            m = a == k + len(fixed)
            if m.any():
                c[k] = px[m].mean(0)
    pal = snap(unlin(c))
    pal = np.vstack([[255, 255, 255], [0, 0, 0]] + [k[None] for k in kp] + [pal])
    d = ((px[:, None] - lin(pal)[None]) ** 2 * w).sum(-1)
    idx = (d.argmin(1) + first).reshape(rgb.shape[:2])
    P = Image.fromarray(idx.astype(np.uint8), 'P')
    full = [[0, 0, 0]] * first + pal.astype(int).tolist()
    full += [[0, 0, 0]] * (16 - len(full))
    P.putpalette([int(v) for c in full for v in c])
    return P


def logo16(svg, S=48, pad=1, keep_colours=False):
    """the game's own 48 x 48 logo: drawn on white as the cartridge's logos are, averaged down, then 16 colours (keep_colours:
    the logo's flat colours kept as they are, solids())"""
    im = drop_marks(svg_im(svg))
    keep = solids(im) if keep_colours else ()
    im = im.crop(im.getbbox())
    w, h = im.size
    sc = (S - 2 * pad) * 8 / max(w, h)
    im = im.resize((max(1, round(w * sc)), max(1, round(h * sc))), Image.LANCZOS)
    big = Image.new('RGBA', (S * 8, S * 8), (255, 255, 255, 255))
    big.alpha_composite(im, ((S * 8 - im.width) // 2, (S * 8 - im.height) // 2))
    a = lin(np.asarray(big)[..., :3]).reshape(S, 8, S, 8, 3).mean((1, 3))
    return indexed(unlin(a), keep=keep)


def clear_bg(im, holes=False):
    """a logo picture's background made clear: what is already clear stays clear, and while what is left still fills its
    box (a picture on a flat colour, or the jersey swatch a logo sits on: its outline, then its fill) the flat colour round
    it is taken away, one colour at a time. holes: the last colour taken away is cleared inside the logo too (letters'
    counters where the jersey shows through: sources.csv note says 'holes show the jersey')"""
    last = None
    a = np.asarray(im.convert('RGBA')).copy()
    H, W = a.shape[:2]
    clear = a[..., 3] <= 128
    edge = np.zeros((H, W), bool)
    edge[0] = edge[-1] = True
    edge[:, 0] = edge[:, -1] = True
    for _ in range(3):
        ys, xs = np.nonzero(~clear)
        if not len(ys) or (~clear).sum() < 0.97 * (np.ptp(xs) + 1) * (np.ptp(ys) + 1):
            break
        ring = np.zeros((H, W), bool)
        ring[1:] |= clear[:-1]; ring[:-1] |= clear[1:]; ring[:, 1:] |= clear[:, :-1]; ring[:, :-1] |= clear[:, 1:]
        ring = (ring | edge) & ~clear
        px = a[ring][:, :3].astype(int)
        cols, n = np.unique(px // 8, axis=0, return_counts=True)
        bg = px[(px // 8 == cols[n.argmax()]).all(1)].mean(0)
        near = (np.abs(a[..., :3].astype(int) - bg).sum(-1) < 60) & ~clear
        last = bg
        q = deque(zip(*np.nonzero(ring & near)))
        while q:
            y, x = q.popleft()
            if clear[y, x]:
                continue
            clear[y, x] = True
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                yy, xx = y + dy, x + dx
                if 0 <= yy < H and 0 <= xx < W and not clear[yy, xx] and near[yy, xx]:
                    q.append((yy, xx))
    if last is not None:                                       # (the swatch's own anti-aliased edge: a logo never touches it)
        e = max(3, min(H, W) // 100)                           # (and its corner specks)
        clear[:e] = clear[-e:] = True
        clear[:, :e] = clear[:, -e:] = True
    if holes and last is not None:
        clear |= np.abs(a[..., :3].astype(int) - last).sum(-1) < 60
    a[clear, 3] = 0
    return Image.fromarray(a)


def original_im(data, holes=False):
    """an original as a big RGBA picture: an SVG drawn 1024 wide, a picture (PNG, GIF) as it is with its background made
    clear (clear_bg)"""
    if data[:5] in (b'<?xml', b'<svg ') or b'<svg' in data[:300]:
        return svg_im(data)
    return clear_bg(Image.open(io.BytesIO(data)), holes)


def rgba_of(svg, W=48, H=48, pad=1, rotate=0, holes=False, outline=None, big_only=False):
    """the logo in full colour, W x H, clear round it, its edges anti-aliased by their cover (blends into any background).
    Any size: this is where a new picture (a bigger crest, a close-up) starts from the original (an SVG, or a picture)."""
    raster = not (svg[:5] in (b'<?xml', b'<svg ') or b'<svg' in svg[:300])
    im = drop_marks(original_im(svg, holes), 0.03 if raster else 0.015)   # (a picture's ® is drawn bigger)
    if rotate:
        im = im.rotate(rotate, expand=True, resample=Image.BICUBIC)
    im = im.crop(im.getbbox())
    w, h = im.size
    f = 8
    sc = min((W - 2 * pad) * f / w, (H - 2 * pad) * f / h)
    im = im.resize((max(1, round(w * sc)), max(1, round(h * sc))), Image.LANCZOS)
    big = Image.new('RGBA', (W * f, H * f), (0, 0, 0, 0))
    big.alpha_composite(im, ((W * f - im.width) // 2, (H * f - im.height) // 2))
    if big_only:                                               # (the layout before averaging: the crest converter's input)
        return big
    out = average(big, W, H, f)
    if outline:                                                # (a 1 px edge in the jersey's colour: the logo reads on black)
        ring = Image.new('RGBA', out.size, tuple(outline) + (0,))
        ring.putalpha(out.getchannel('A').filter(ImageFilter.MaxFilter(3)))
        ring.alpha_composite(out)
        out = ring
    return out


# ---- national flags: drawn for the game's pixels (39 x 26 in a grey frame) -----------------------------------------------
FS, FW, FH = 48, 39, 26
FRAME = (116, 116, 116)
AA = {'CAN', 'CZE', 'SVK'}                                     # (curves and diagonals: anti-aliased; the rest crisp)
NORDIC = {   # (background, cross, the cross's left and top edges and its width: drawn by hand, every arm as wide)
    'FIN': ((255, 255, 255), (0x00, 0x2F, 0x6C), 11, 10, 6),
    'SWE': ((0x00, 0x52, 0x93), (0xFE, 0xCB, 0x00), 12, 10, 6),
    'DEN': ((0xC8, 0x10, 0x2E), (255, 255, 255), 12, 11, 4),
}


def usa():
    """13 stripes of 2 pixels; 50 stars can't be drawn in 16 x 14 pixels: a navy canton with a regular pattern of dots"""
    red, white, navy = (0xB3, 0x19, 0x42), (255, 255, 255), (0x0A, 0x31, 0x61)
    a = np.zeros((FH, FW, 3), np.uint8)
    for y in range(FH):
        a[y] = red if (y // 2) % 2 == 0 else white
    a[:14, :17] = navy
    for r, y in enumerate((1, 3, 5, 7, 9, 11)):
        for x in ((2, 6, 10, 14) if r % 2 == 0 else (4, 8, 12)):
            a[y, x] = white
    return a


def flag(abbr, svg):
    if abbr == 'USA':
        f = usa()
    elif abbr in NORDIC:
        bg, cr, x, y, w = NORDIC[abbr]
        f = np.zeros((FH, FW, 3), np.uint8)
        f[:] = bg
        f[y:y + w, :] = cr
        f[:, x:x + w] = cr
    else:
        k = 8
        im = svg_im(svg, 1600).convert('RGB')
        w, h = im.size
        s = min(FW * k / w, FH * k / h)
        fit = np.asarray(im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS))
        py, px = FH * k - fit.shape[0], FW * k - fit.shape[1]
        big = np.pad(fit, ((py // 2, py - py // 2), (px // 2, px - px // 2), (0, 0)), mode='edge')   # (edges carried on)
        if abbr in AA:
            f = unlin(lin(big).reshape(FH, k, FW, k, 3).mean((1, 3))).round().astype(np.uint8)
        else:   # (each pixel the flag colour covering most of it)
            q = big.reshape(-1, 3).astype(int)
            cols, n = np.unique(q, axis=0, return_counts=True)
            pal = cols[n > q.shape[0] / 50]
            idx = (((q[:, None] - pal[None]) ** 2).sum(-1)).argmin(1).reshape(FH, k, FW, k)
            f = np.zeros((FH, FW, 3), np.uint8)
            for yy in range(FH):
                for xx in range(FW):
                    f[yy, xx] = pal[np.bincount(idx[yy, :, xx, :].ravel()).argmax()]
    rgba = np.zeros((FS, FS, 4), np.uint8)
    y0, x0 = (FS - FH) // 2, (FS - FW) // 2
    rgba[y0 - 1:y0 + FH + 1, x0 - 1:x0 + FW + 1] = FRAME + (255,)
    rgba[y0:y0 + FH, x0:x0 + FW, :3] = f
    rgba[y0:y0 + FH, x0:x0 + FW, 3] = 255
    on_white = np.full((FS, FS, 3), 255.0)
    on_white[rgba[..., 3] > 0] = rgba[rgba[..., 3] > 0, :3]
    return Image.fromarray(rgba, 'RGBA'), indexed(on_white)


# ---- turned: the logo turned as the arena paints it, at the cartridge's crest size ---------------------------------------
ICE = np.array([136, 238, 238.])


def turned(ref, svg, W=48, H=32, pad=1, big_only=False):
    """ref: the arena's centre ice (RGBA). Its logos (inside the face-off circle) are each matched with the original turned
    0/90/180/270 degrees (a single logo always a quarter turn); the whole made as big as fits W x H"""
    from scipy import ndimage
    logo = drop_marks(svg_im(svg))
    logo = logo.crop(logo.getbbox())
    a = np.asarray(ref).astype(float)
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    e = ((xx - (w - 1) / 2) / (42 * w / 116)) ** 2 + ((yy - (h - 1) / 2) / (34 * w / 116)) ** 2
    m = (a[..., 3] > 128) & (e < 0.8)
    lab, n = ndimage.label(ndimage.binary_closing(m, np.ones((7, 1))), np.ones((3, 3)))
    if not n:
        return None
    area = ndimage.sum(m, lab, range(1, n + 1))
    ps = [sl for i, sl in enumerate(ndimage.find_objects(lab)) if area[i] >= 0.25 * area.max() and area[i] > 40]
    if not ps:
        return None

    def fit(im, fw, fh):
        k = min(fw / im.width, fh / im.height)
        return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)

    def match(sl, rots):
        crop = a[sl]
        ch, cw = crop.shape[:2]
        on = np.where(crop[..., 3:] > 128, crop[..., :3], ICE)
        rm = crop[..., 3] > 128
        best = None
        for r in rots:
            f = fit(logo.rotate(90 * r, expand=True), cw, ch)
            fa = np.asarray(f).astype(float)
            y0, x0 = (ch - f.height) // 2, (cw - f.width) // 2
            lm = np.zeros((ch, cw), bool)
            lm[y0:y0 + f.height, x0:x0 + f.width] = fa[..., 3] > 128
            if lm.sum() < 10:
                continue
            iou = (lm & rm).sum() / max((lm | rm).sum(), 1)
            op = fa[..., 3] > 128
            col = np.sqrt(((on[y0:y0 + f.height, x0:x0 + f.width] - fa[..., :3]) ** 2).sum(-1))[op].mean() / 255
            if best is None or (1 - iou) + col < best[0]:
                best = ((1 - iou) + col, r)
        return best[1]
    pl = [(sl, match(sl, (0, 1, 2, 3) if len(ps) > 1 else (1, 3))) for sl in ps]
    y0 = min(s[0].start for s, _ in pl)
    y1 = max(s[0].stop for s, _ in pl)
    x0 = min(s[1].start for s, _ in pl)
    x1 = max(s[1].stop for s, _ in pl)
    k = min((W - 2 * pad) / (x1 - x0), (H - 2 * pad) / (y1 - y0))
    f = 8
    big = Image.new('RGBA', (W * f, H * f), (0, 0, 0, 0))
    ox, oy = (W * f - (x1 - x0) * k * f) / 2, (H * f - (y1 - y0) * k * f) / 2
    for sl, r in pl:
        bw, bh = (sl[1].stop - sl[1].start) * k * f, (sl[0].stop - sl[0].start) * k * f
        Lg = fit(logo.rotate(90 * r, expand=True), bw, bh)
        big.alpha_composite(Lg, (int(round(ox + (sl[1].start - x0) * k * f + (bw - Lg.width) / 2)),
                                 int(round(oy + (sl[0].start - y0) * k * f + (bh - Lg.height) / 2))))
    return big if big_only else average(big, W, H, f)


# ---- the leagues ----------------------------------------------------------------------------------------------------------
def rows(league):
    p = os.path.join(league, 'art', 'logos', 'source', 'sources.csv')
    if not os.path.exists(p):
        return []
    with open(p, newline='', encoding='utf-8') as fh:
        return [r for r in csv.DictReader(fh) if (r.get('file') or '').strip() or r.get('kind') == 'gap']


def outputs(league, r, want_turned=False, keep_colours=False):
    """{art path: picture} that the row makes"""
    kind = r['kind']
    if kind in ('gap', 'raster'):
        return {}
    team = os.path.splitext(os.path.basename(r['file']))[0].split('_alt')[0]   # (by its file: a renamed team's follow it)
    svg = open(os.path.join(league, 'art', 'logos', 'source', r['file']), 'rb').read()
    out = {}
    if kind == 'logo':
        out[f'art/logos/{team}.png'] = logo16(svg, keep_colours=keep_colours)
        out[f'art/logos/rgba/{team}.png'] = rgba_of(svg)
        out[f'art/logos/crest/{team}.png'] = rgba_of(svg, 48, 32)
        if want_turned:
            ice = os.path.join(league, 'art', 'ice')
            ref = os.path.join(ice, (r.get('turned_from') or 'rgba'), team + '.png')
            if os.path.exists(ref):
                t = turned(Image.open(ref).convert('RGBA'), svg)
                if t:
                    out[f'art/logos/turned/{team}.png'] = t
    elif kind == 'dark':
        name = os.path.splitext(os.path.basename(r['file']))[0]           # (TEAM or TEAM_altN)
        ol = re.search(r'outline #([0-9A-Fa-f]{6})', r.get('note', ''))
        out[f'art/logos/dark/{name}.png'] = rgba_of(svg, holes='holes show the jersey' in r.get('note', ''),
                                                    outline=ol and bytes.fromhex(ol.group(1)))
    elif kind == 'flag':
        rg, ix = flag(team, svg)
        out[f'art/logos/{team}.png'] = ix
        out[f'art/logos/rgba/{team}.png'] = rg
    elif kind == 'shield':
        out[f'art/logos/{team}.png'] = logo16(svg, keep_colours=True)
        out[f'art/logos/rgba/{team}.png'] = rgba_of(svg)
    return out


def same(path, im):
    if not os.path.exists(path):
        return False
    o = Image.open(path)
    a, b = np.asarray(o.convert('RGBA')), np.asarray(im.convert('RGBA'))
    return a.shape == b.shape and np.array_equal(a, b)


def make(league, check=False, want_turned=False, keep_colours=False):
    diff = n = 0
    for r in rows(league):
        for path, im in outputs(league, r, want_turned, keep_colours).items():
            n += 1
            full = os.path.join(league, path)
            if same(full, im):
                continue
            diff += 1
            if check:
                print(f'  {os.path.basename(league)}/{path}: differs from what {r["file"]} makes')
            else:
                os.makedirs(os.path.dirname(full), exist_ok=True)
                im.save(full)
    print(f'{os.path.basename(league)}: {n} pictures from the originals, {diff} {"differ" if check else "written"}')
    return diff


def bigs(league, out):
    """the centre ice crests' layouts at 8 x (384 x 256, RGBA, before averaging): OUT/TEAM.png and OUT/turned/TEAM.png, the
    input of NHL9XStudio tools/ice-crest.js (lib/crest-convert.js), which makes art/ice/TEAM.png and art/ice/turned/TEAM.png"""
    os.makedirs(os.path.join(out, 'turned'), exist_ok=True)
    n = 0
    for r in rows(league):
        if r['kind'] != 'logo':
            continue
        team = os.path.splitext(os.path.basename(r['file']))[0].split('_alt')[0]
        svg = open(os.path.join(league, 'art', 'logos', 'source', r['file']), 'rb').read()
        rgba_of(svg, 48, 32, big_only=True).save(os.path.join(out, team + '.png'))
        ref = os.path.join(league, 'art', 'ice', (r.get('turned_from') or 'rgba'), team + '.png')
        if os.path.exists(ref):
            t = turned(Image.open(ref).convert('RGBA'), svg, big_only=True)
            if t:
                t.save(os.path.join(out, 'turned', team + '.png'))
        n += 1
    print(f'{os.path.basename(league)}: {n} crest layouts -> {out}')


def fetch(league):
    import urllib.request
    for r in rows(league):
        if not r.get('url', '').startswith('https://') or r['kind'] == 'gap':
            continue
        dst = os.path.join(league, 'art', 'logos', 'source', r['file'])
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        req = urllib.request.Request(r['url'], headers={'User-Agent': 'Mozilla/5.0 (compatible; NHL9XStudio league-logos)'})
        data = urllib.request.urlopen(req, timeout=30).read()
        old = open(dst, 'rb').read() if os.path.exists(dst) else None
        if old != data:
            open(dst, 'wb').write(data)
            print(f'  {os.path.basename(league)}/{r["file"]}: {"new" if old is None else "changed"}')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if args and args[0] == 'bigs' and len(args) == 3:
        bigs(args[1] if os.path.isdir(args[1]) else os.path.join(ROOT, args[1]), args[2])
        sys.exit(0)
    if not args or args[0] not in ('make', 'fetch'):
        print(__doc__)
        sys.exit(2)
    names = args[1:] or sorted(d for d in os.listdir(ROOT) if os.path.isdir(os.path.join(ROOT, d)))
    bad = 0
    for nm in names:
        lg = nm if os.path.isdir(nm) else os.path.join(ROOT, nm)
        if args[0] == 'fetch':
            fetch(lg)
        else:
            bad += make(lg, '--check' in sys.argv, '--turned' in sys.argv, '--keep-colours' in sys.argv)
    sys.exit(1 if bad and '--check' in sys.argv else 0)
