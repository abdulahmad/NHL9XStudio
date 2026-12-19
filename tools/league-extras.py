#!/usr/bin/env python3
"""The 1992-93 and 1993-94 leagues' extras: what the League editor lays over a league it makes from the user's own NHL 94
ROM (Open -> NHL 94's leagues with PC jerseys and full-colour art), so those leagues get everything the modern demo leagues
have that a cartridge does not hold. No retail data is kept: the rosters, ratings and cartridge art still come from the
user's ROM at the moment the league is opened.

  leagues/extras/<season>/          season 1992-93 (the cartridge's and the Sega CD's rosters) or 1993-94 (opening night and
                                    trade deadline)
    extras.ini                      which rosters take it (sets = ...) and each one's league name (name.<set> = ...)
    pcjerseys.csv                   each team's home and away PC jersey colours (NHL 95 PC's 1994-95 records with Abdul's fixes)
    pictures/<set>.csv              that set's pictures.csv: its players without a photo given a colour face where one exists
    art/logos/source/               nhl.com's light and dark SVG of every team's logo that season + sources.csv
    art/logos/rgba|dark|crest/      the full-colour logos made from them (the 48 x 48 on white and on black, the 48 x 32 crest)
    art/logos/source/jersey/        a jersey's own crest where it is not the logo (1993-94: face-off close-ups)
    art/ice/rgba|text|line|big/     the season's real centre ice (logo + ring, arena lettering, red line, the big one)
    art/ice/realistic|full/         the same made for a real cartridge (tools/ice-full.js on the merged league)
    art/photos/full|full48|colour|cart/   the colour faces (EA-NHL-Tools NHL94-colored-faces) as the league's photos

  python3 tools/league-extras.py --base DIR --iso NHL95.iso --fixes FIXES.c --centre-ice DIR --faces DIR [--crests DIR]
    --base        the four leagues as the native port's maker writes them from the original NHL 94 ROM:
                  build/romleague --export NHL94.bin WHAT DIR/WHAT  (WHAT = cartridge, sega-cd, 1993-94-opening, 1993-94-deadline)
    --iso         NHL 95 PC's disc (HOMEPALS.BIN, AWAYPALS.BIN), or a folder with the two files
    --fixes       the C table of Abdul's byte fixes to those records ({ side, team, offset, 0xVV } rows)
    --centre-ice  a folder with 1992-93/ and 1993-94/ centre ice layers (ABBR.png 116 x 94, text/, line/, big/, big/text/)
    --faces       EA-NHL-Tools NHL94-colored-faces/faces
    --crests      jersey crests named <season>_<ABBR>[_<side>].png (optional)
Needs: pip install cairosvg numpy pillow pycdlib; node (lib/photoderive.js, tools/ice-full.js).
"""
import argparse
import csv
import importlib.util
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'leagues', 'extras')
spec = importlib.util.spec_from_file_location('league_logos', os.path.join(HERE, 'league-logos.py'))
LL = importlib.util.module_from_spec(spec)
spec.loader.exec_module(LL)

SEASONS = {'1992-93': {'date': '1993-03-01', 'sets': ['cartridge', 'sega-cd']},
           '1993-94': {'date': '1994-03-01', 'sets': ['1993-94-opening', '1993-94-deadline']}}
NAMES = {'cartridge': '1992-93 NHL 94 cartridge (PC jerseys, full colour)', 'sega-cd': '1992-93 NHL 94 Sega CD (PC jerseys, full colour)',
         '1993-94-opening': '1993-94 Opening Night (PC jerseys, full colour)', '1993-94-deadline': '1993-94 Trade Deadline (PC jerseys, full colour)'}
# the cartridge's abbreviations -> nhl.com's (that season); Anaheim and Florida before 1993-94 take the next season's logo;
# the cartridge's Dallas in 1992-93 shows the Minnesota North Stars' (as the season's centre ice does)
NHL = {'ANH': 'ANA', 'BOS': 'BOS', 'BUF': 'BUF', 'CGY': 'CGY', 'CHI': 'CHI', 'DAL': 'DAL', 'DET': 'DET', 'EDM': 'EDM', 'FLA': 'FLA',
       'HFD': 'HFD', 'LA': 'LAK', 'MTL': 'MTL', 'NJ': 'NJD', 'NYI': 'NYI', 'NYR': 'NYR', 'OTW': 'OTT', 'PHI': 'PHI', 'PIT': 'PIT',
       'QUE': 'QUE', 'SJ': 'SJS', 'STL': 'STL', 'TB': 'TBL', 'TOR': 'TOR', 'VAN': 'VAN', 'WSH': 'WSH', 'WPG': 'WIN'}
OLD = {('DAL', '1992-93'): 'MNS'}
PCN = 'BOS BUF CGY CHI DET EDM HFD LA DAL MTL NJ NYI NYR OTW PHI PIT QUE STL SJ TB TOR VAN WSH WPG ANH FLA ASW ASE'.split()
FACE_ALIAS = {'ScottNiedrmayer': 'ScottNiedermayer', 'SandisOzolinsh': 'SandisOzolins', 'FrankPietrngelo': 'FrankPietrangelo'}
UA = {'User-Agent': 'Mozilla/5.0 (compatible; NHL9XStudio league-extras)'}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read()


def rows(path):
    with open(path, newline='', encoding='latin-1') as fh:
        return list(csv.DictReader(fh))


def write_csv(path, header, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', newline='', encoding='latin-1') as fh:
        w = csv.writer(fh, lineterminator='\n')
        w.writerow(header)
        w.writerows(data)


# ---- PC jerseys: NHL 95 PC's records (448 bytes a team: 64 colours of 3 bytes, 6 bits each, then 256 colour numbers) ----
def pc_records(src):
    if src.lower().endswith('.iso'):
        import pycdlib
        iso = pycdlib.PyCdlib()
        iso.open(src)

        def one(n):
            b = io.BytesIO()
            iso.get_file_from_iso_fp(b, iso_path='/' + n + ';1')
            return b.getvalue()
        return one('HOMEPALS.BIN'), one('AWAYPALS.BIN')
    return tuple(open(os.path.join(src, n), 'rb').read() for n in ('HOMEPALS.BIN', 'AWAYPALS.BIN'))


def fixed(side, recs, fixes):
    b = bytearray(recs)
    for s, t, at, v in re.findall(r'\{ (\d), +(\d+), +(\d+), 0x([0-9A-F]{2}) \}', open(fixes).read()):
        if int(s) == side:
            b[int(t) * 448 + int(at)] = int(v, 16)
    return bytes(b)


def rec_colours(rec):
    out = []
    for v in range(0x90, 256):
        s = rec[192 + v]
        out.append('%02X%02X%02X' % tuple(int(min(255, (x & 63) * 255 / 63)) for x in rec[(s - 128) * 3:(s - 128) * 3 + 3]) if s >= 128 else '000000')
    return ' '.join(out)


def pcjerseys(dst, teams, iso, fixes):
    h, a = pc_records(iso)
    recs = [fixed(0, h, fixes), fixed(1, a, fixes)]
    data = []
    for t in teams:
        art = t['art'] or t['team']
        if art not in PCN:
            continue
        k = PCN.index(art)
        for side, name in ((0, 'home'), (1, 'away')):   # (1990s: the home team in white, NHL 95 PC's HOMEPALS)
            data.append([t['team'], name, name, rec_colours(recs[side][k * 448:(k + 1) * 448])])
    write_csv(os.path.join(dst, 'pcjerseys.csv'), ['team', 'jersey', 'record', 'colours'], data)
    return len(data)


# ---- logos: nhl.com's SVG of each team that season -------------------------------------------------------------------
def logos(dst, season, date, teams):
    st = json.loads(get(f'https://api-web.nhle.com/v1/standings/{date}'))
    have = {s['teamAbbrev']['default']: s['teamLogo'] for s in st['standings']}
    nxt = {s['teamAbbrev']['default']: s['teamLogo'] for s in json.loads(get('https://api-web.nhle.com/v1/standings/1994-03-01'))['standings']}
    src = os.path.join(dst, 'art', 'logos', 'source')
    os.makedirs(os.path.join(src, 'dark'), exist_ok=True)
    out, n = [], 0
    for t in teams:
        ab = t['team']
        code = OLD.get((ab, season), NHL.get(ab))
        url = code and (have.get(code) or nxt.get(code))
        if not url:
            out.append(['', ab, 'gap', '', '', f'art/logos/rgba/{ab}.png art/logos/dark/{ab}.png', 'no nhl.com logo: the cartridge\'s own logo is shown'])
            continue
        light = get(url)
        open(os.path.join(src, ab + '.svg'), 'wb').write(light)
        out.append([ab + '.svg', ab, 'logo', url, 'rgba', '', f'nhl.com\'s light logo, {season}' + (' (the next season\'s: none that season)' if url not in have.values() else '')])
        durl, dark = url.replace('_light.svg', '_dark.svg'), None
        try:
            dark = get(durl)
            if b'<svg' not in dark[:400]:
                dark = None
        except Exception:
            dark = None
        if dark is None:
            durl, dark = url, light
        open(os.path.join(src, 'dark', ab + '.svg'), 'wb').write(dark)
        out.append(['dark/' + ab + '.svg', ab, 'dark', durl, '', '', f'nhl.com\'s dark logo, {season}' if durl != url else f'nhl.com has no dark logo: the light one, {season}'])
        for kind, svg, W, H in (('rgba', light, 48, 48), ('crest', light, 48, 32), ('dark', dark, 48, 48)):
            p = os.path.join(dst, 'art', 'logos', kind, ab + '.png')
            os.makedirs(os.path.dirname(p), exist_ok=True)
            LL.rgba_of(svg, W, H).save(p)
        n += 1
    write_csv(os.path.join(src, 'sources.csv'), ['file', 'team', 'kind', 'url', 'turned_from', 'pictures', 'note'], out)
    return n


# ---- centre ice -----------------------------------------------------------------------------------------------------
def centre_ice(dst, cdir, teams):
    n = 0
    for t in teams:
        ab = t['team']
        for sub, to in (('', 'rgba'), ('text', 'text'), ('line', 'line'), ('big', 'big'), ('big/text', 'big/text')):
            f = os.path.join(cdir, sub, ab + '.png')
            if os.path.exists(f):
                d = os.path.join(dst, 'art', 'ice', to)
                os.makedirs(d, exist_ok=True)
                shutil.copyfile(f, os.path.join(d, ab + '.png'))
                n += 1
    return n


# ---- photos ---------------------------------------------------------------------------------------------------------
def face_index(faces):
    by = {}
    for f in sorted(os.listdir(faces)):
        m = re.match(r'(Card\d+|Player_[A-Z]+|SegaCD_[A-Z]+)_(.*)\.png$', f)
        if m:
            by.setdefault(m.group(2), []).append(f)
    return by


def photo_name(f):
    """the photo's name in the league: a cartridge card's as the ROM names it (CardAdamOates), else the face's own"""
    m = re.match(r'Card\d+_(.*)\.png$', f)
    return 'Card' + m.group(1) if m else f[:-4]


def pictures(dst, base, what, by):
    """that set's pictures.csv (players without a photo given their colour face) and the faces it uses {name: face file}"""
    pics = rows(os.path.join(base, 'pictures.csv'))
    who = {}
    for fn in ('players.csv', 'goalies.csv'):
        for r in rows(os.path.join(base, fn)):
            who[(r['team'], r['number'])] = r['name']
    used, data = {}, []
    for r in pics:
        p = r['picture']
        if p.startswith('Card'):
            f = next((x for xs in by.values() for x in xs if photo_name(x) == p), None)
            if f:
                used[p] = f
        elif p.startswith('NoPic'):
            k = re.sub(r'[^A-Za-z]', '', who.get((r['team'], r['number']), ''))
            fs = by.get(FACE_ALIAS.get(k, k), [])
            pref = (lambda x: (not x.startswith('Card'), not (x.startswith('SegaCD') and what == 'sega-cd'), not x.startswith('Player_' + r['team'] + '_'), x))
            f = min(fs, key=pref) if fs else None
            if f:
                p = photo_name(f)
                used[p] = f
        data.append([r['team'], r['number'], p])
    write_csv(os.path.join(dst, 'pictures', what + '.csv'), ['team', 'number', 'picture'], data)
    return used


def photos(dst, faces, used):
    ph = os.path.join(dst, 'art', 'photos')
    for d in ('full', 'full48', 'colour', 'cart'):
        os.makedirs(os.path.join(ph, d), exist_ok=True)
    for name, f in sorted(used.items()):
        im = Image.open(os.path.join(faces, f)).convert('RGB')
        im.resize((96, 96), Image.NEAREST).save(os.path.join(ph, 'full', name + '.png'))   # (the master: the face, twice)
    names = sorted(used)
    for i in range(0, len(names), 100):
        subprocess.run(['node', os.path.join(HERE, '..', 'lib', 'photoderive.js'), 'derive', ph] + names[i:i + 100], check=True, stdout=subprocess.DEVNULL)
    for name, f in used.items():
        # (the face itself is the best 48 x 48: the card's own grey with its colour; the cartridge's grey stays the ROM's)
        for d in ('full48', 'colour'):
            Image.open(os.path.join(faces, f)).convert('RGB').save(os.path.join(ph, d, name + '.png'))
        if name.startswith('Card'):
            os.remove(os.path.join(ph, name + '.png'))


def cart_ice(dst, base):
    """art/ice/realistic and art/ice/full for a real cartridge: tools/ice-full.js on the league with these extras laid over it"""
    with tempfile.TemporaryDirectory() as tmp:
        shutil.copytree(base, tmp, dirs_exist_ok=True)
        shutil.copytree(os.path.join(dst, 'art'), os.path.join(tmp, 'art'), dirs_exist_ok=True)
        big = os.path.join(tmp, 'art', 'ice', 'big')
        teams = sorted(f[:-4] for f in os.listdir(big) if f.endswith('.png') and Image.open(os.path.join(big, f)).size == (164, 130))
        for args in (['--realistic'], []):   # (a centre ice of another size, Edmonton's taller one, is left to the editor's converter)
            subprocess.run(['node', os.path.join(HERE, 'ice-full.js')] + args + [tmp] + teams, check=True, stdout=subprocess.DEVNULL)
        for sub in ('realistic', 'full'):
            s = os.path.join(tmp, 'art', 'ice', sub)
            if os.path.isdir(s):
                shutil.copytree(s, os.path.join(dst, 'art', 'ice', sub), dirs_exist_ok=True)


def main():
    ap = argparse.ArgumentParser()
    for k in ('base', 'iso', 'fixes', 'centre-ice', 'faces'):
        ap.add_argument('--' + k, required=True)
    ap.add_argument('--crests')
    ap.add_argument('--season', action='append')
    a = ap.parse_args()
    by = face_index(a.faces)
    for season, s in SEASONS.items():
        if a.season and season not in a.season:
            continue
        dst = os.path.join(OUT, season)
        shutil.rmtree(dst, ignore_errors=True)
        os.makedirs(dst)
        base0 = os.path.join(a.base, s['sets'][0])
        teams = rows(os.path.join(base0, 'teams.csv'))
        nj = pcjerseys(dst, teams, a.iso, a.fixes)
        nl = logos(dst, season, s['date'], teams)
        ni = centre_ice(dst, os.path.join(a.centre_ice, season), teams)
        if a.crests:
            for f in sorted(os.listdir(a.crests)):
                m = re.match(re.escape(season) + r'_([A-Z]+)_(home|away)\.png$', f)
                if m:
                    d = os.path.join(dst, 'art', 'logos', 'source', 'jersey')
                    os.makedirs(d, exist_ok=True)
                    shutil.copyfile(os.path.join(a.crests, f), os.path.join(d, m.group(1) + '_' + m.group(2) + '.png'))
        used = {}
        for what in s['sets']:
            used.update(pictures(dst, os.path.join(a.base, what), what, by))
        photos(dst, a.faces, used)
        cart_ice(dst, base0)
        with open(os.path.join(dst, 'extras.ini'), 'w') as fh:
            fh.write(f'# The {season} leagues\' extras (tools/league-extras.py; leagues/extras/README.md): laid over a league the\n'
                     '# League editor makes from the original NHL 94 ROM\n')
            fh.write('sets = ' + ' '.join(s['sets']) + '\n')
            for what in s['sets']:
                fh.write(f'name.{what} = {NAMES[what]}\n')
        print(f'{season}: {nj} PC jerseys, {nl} logos, {ni} centre ice layers, {len(used)} photos')


if __name__ == '__main__':
    main()
