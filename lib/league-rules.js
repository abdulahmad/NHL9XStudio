// Copy of NHL94Genesis tools/league/rules.js (keep the two the same; test/league.js checks this copy).
// The rules a league folder (a roster set: the native port's format, its docs/ROSTERS.md) must keep, checked from its files
// alone, and the rules a cartridge ROM adds (the expansion mod, with the season mod or not). Every broken rule is listed,
// not only the first, each with its file and line where it has one.
//
//   const { checkLeague } = require('./rules');
//   const report = checkLeague(files, { cartridge: true, season: false });
//   // files: { 'teams.csv': text, 'art/logos/BOS.png': Uint8Array, ... } (paths relative to the folder, '/' between)
//   // report: [{ level: 'error' | 'warning', file, line, text }]
//
// Errors stop a ROM build (tools/league/check.js, the expansion mod's prebuild); warnings say what the cartridge leaves
// out (it plays the port's full-colour art, PC jerseys and alternate jerseys nowhere). The port's own reader
// (romleague, nhl94 --check-rosters) checks again what only a build shows (each picture's colours, how big the league is).
//
// This file runs in Node and in a browser (NHL9XStudio's league editor keeps a copy: lib/league-rules.js). Keep the two the same.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.LeagueRules = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // the cartridge's teams: what the art column may name
    const CART_TEAMS = 'ANH BOS BUF CGY CHI DAL DET EDM FLA HFD LA MTL NJ NYI NYR OTW PHI PIT QUE SJ STL TB TOR VAN WSH WPG ASE ASW'.split(' ');
    const SKATER_COLS = ['weight', 'agility', 'speed', 'off_awareness', 'def_awareness', 'shot_power', 'checking', 'handed_fighting',
        'stick_handling', 'shot_accuracy', 'endurance', 'shoot_or_pass', 'pass_accuracy', 'aggressiveness'];
    const GOALIE_COLS = ['weight', 'agility', 'speed', 'off_awareness', 'def_awareness', 'puck_control', 'unused1', 'glove_hand',
        'unused2', 'unused3', 'stick_right', 'stick_left', 'glove_right', 'glove_left'];
    const LINES = ['SC1', 'SC2', 'CHK', 'PP1', 'PP2', 'PK1', 'PK2', 'L8', 'F4'];
    const SLOTS = ['G', 'LD', 'RD', 'LW', 'C', 'RW', 'X'];
    const PALETTES = ['home', 'away', 'logo', 'matchup', 'matchup2'];
    const ALTS = ['alt1', 'alt2', 'alt3', 'alt4', 'alt5', 'alt6', 'alt7', 'alt8'];
    const DIVISIONS = ['Pacific', 'Central', 'Atlantic', 'Metropolitan'];
    const LEN = { city: 17, nickname: 14, arena: 26, conference: 15, banner: 16, name: 24, setName: 63 };
    // the pictures' sizes (docs/ROSTERS.md "The art"); null: any up to the limit given
    const ART = [
        [/^art\/logos\/rgba\/[^/]+\.png$/i, null, 48, 48, 'full colour'],
        [/^art\/logos\/dark\/[^/]+\.png$/i, null, 48, 48, 'full colour'],
        [/^art\/logos\/[^/]+\.png$/i, [48, 48]],
        [/^art\/banners\/[^/]+\.png$/i, [88, 32]],
        [/^art\/ice\/rgba\/[^/]+\.png$/i, null, 128, 128, 'full colour'],
        [/^art\/ice\/text\/[^/]+\.png$/i, null, 128, 128, 'full colour'],
        [/^art\/ice\/line\/[^/]+\.png$/i, null, 256, 6, 'full colour'],
        [/^art\/ice\/[^/]+\.png$/i, [48, 32]],
        [/^art\/photos\/colour\/[^/]+\.png$/i, [48, 48], 0, 0, 'full colour'],
        [/^art\/photos\/[^/]+\.png$/i, [48, 48]],
    ];
    // what the cartridge's league (the port's romleague and the expansion mod) leaves out
    const CART_LEAVES = [
        [/^pcjerseys\.csv$/i, 'the PC jerseys (pcjerseys.csv), unless the ROM has the PC-style jerseys mod (pcsprites)'],
        [/^art\/logos\/rgba\//i, 'full-colour logos (art/logos/rgba): the cartridge shows each team\'s 16-colour logo'],
        [/^art\/logos\/dark\//i, 'full-colour score box crests (art/logos/dark): the cartridge shows each team\'s 16-colour logo'],
        [/^art\/ice\/(rgba|text|line)\//i, 'full-colour centre ice, arena text and red lines (art/ice/rgba, text, line): the cartridge shows art/ice'],
        [/^art\/photos\/colour\//i, 'colour photos (art/photos/colour): the cartridge shows the grey ones'],
        [/^art\/game\//i, 'the shared art (art/game: title screens, rinks, sprites ...): the cartridge keeps its own, changes to it are not taken'],
    ];
    const KNOWN_FILES = /^(rosters\.ini|teams\.csv|goalies\.csv|players\.csv|lines\.csv|colours\.csv|pcjerseys\.csv|pictures\.csv|playoffs\.csv|divisions\.csv|schedule\.csv|pcsprites\.csv|pcsprites-templates\.csv|skin\.csv|readme[^/]*|art\/.*)$/i;

    // ---- reading -------------------------------------------------------------------------------------------------------
    const text = (b) => (b == null ? null : (typeof b === 'string' ? b : new TextDecoder('latin1').decode(b)).replace(/^(\uFEFF|\u00EF\u00BB\u00BF)/, ''));
    /** a CSV saved with semicolons or tabs between its cells (a spreadsheet in a European language): that separator, else null */
    function otherSep(src) {
        const first = src.split(/\r?\n/).find((l) => l.trim() && !l.trimStart().startsWith('#')) || '';
        if (first.includes(',')) return null;
        return first.includes(';') ? ';' : first.includes('\t') ? '\t' : null;
    }

    /** a line's cells, split at sep (quotes taken off) */
    function splitAt(l, sep) {
        const cells = [];
        let cur = '', q = false;
        for (let k = 0; k < l.length; k++) {
            const c = l[k];
            if (q) { if (c === '"' && l[k + 1] === '"') { cur += '"'; k++; } else if (c === '"') q = false; else cur += c; }
            else if (c === '"') q = true;
            else if (c === sep) { cells.push(cur); cur = ''; }
            else cur += c;
        }
        cells.push(cur);
        return cells;
    }

    /** a CSV's rows as {line, cells}: quotes, empty rows and rows starting with # left out */
    function csvRows(src) {
        const out = [];
        const lines = src.replace(/\r/g, '').split('\n');
        for (let i = 0; i < lines.length; i++) {
            const l = lines[i];
            if (!l.trim() || l.trimStart().startsWith('#')) continue;
            const cells = [];
            let cur = '', q = false;
            for (let k = 0; k < l.length; k++) {
                const c = l[k];
                if (q) { if (c === '"' && l[k + 1] === '"') { cur += '"'; k++; } else if (c === '"') q = false; else cur += c; }
                else if (c === '"') q = true;
                else if (c === ',') { cells.push(cur); cur = ''; }
                else cur += c;
            }
            cells.push(cur);
            out.push({ line: i + 1, cells: cells.map((s) => s.trim()) });
        }
        return out;
    }

    /** a CSV as {header, rows: [{line, get(col)}]} */
    function csv(src) {
        const rows = csvRows(src);
        if (!rows.length) return { header: [], rows: [] };
        const header = rows[0].cells.map((s) => s.toLowerCase());
        return {
            header,
            rows: rows.slice(1).map((r) => ({ line: r.line, get: (c) => { const k = header.indexOf(c); return k < 0 ? '' : (r.cells[k] || ''); } }))
        };
    }

    function ini(src) {
        const out = {};
        for (const l of (src || '').replace(/\r/g, '').split('\n')) {
            const m = /^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/.exec(l);
            if (m && !/^\s*[#;]/.test(l)) out[m[1].toLowerCase()] = m[2];
        }
        return out;
    }

    /** a PNG's width, height and colour type, or null */
    function pngSize(b) {
        if (!b || typeof b === 'string' || b.length < 26) return null;
        const sig = [137, 80, 78, 71, 13, 10, 26, 10];
        for (let i = 0; i < 8; i++) if (b[i] !== sig[i]) return null;
        const be = (a) => ((b[a] << 24) | (b[a + 1] << 16) | (b[a + 2] << 8) | b[a + 3]) >>> 0;
        return { w: be(16), h: be(20), type: b[25] };
    }

    const isInt = (s) => /^-?\d+$/.test(s);
    const genesisWord = (w) => /^0[02468ACE][02468ACE][02468ACE]$/i.test(w);
    const dayNo = (y, m, d) => { if (m < 3) { y--; m += 12; } return 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + Math.floor((153 * (m - 3) + 2) / 5) + d; };

    // ---- the rules -----------------------------------------------------------------------------------------------------
    /**
     * files: { path: string | Uint8Array }. opts.cartridge: the expansion mod's rules too; opts.season: with the season mod.
     * Returns [{ level, file, line, text }] (errors first).
     */
    function checkLeague(files, opts = {}) {
        const out = [];
        const err = (file, line, t) => out.push({ level: 'error', file, line, text: t });
        const warn = (file, line, t) => out.push({ level: 'warning', file, line, text: t });
        const sepSaid = new Set();
        const get = (name) => {
            for (const k of Object.keys(files)) {
                if (k.toLowerCase() !== name.toLowerCase()) continue;
                let t = text(files[k]);
                const sep = /\.csv$/i.test(k) && otherSep(t);
                if (sep) {       // (read with its own separator, so the rest of the report is about the cells)
                    if (!sepSaid.has(k)) { sepSaid.add(k); err(k, 1, `cells split by ${sep === ';' ? 'semicolons' : 'tabs'} (a spreadsheet's CSV in a European language): commas wanted`); }
                    t = t.split(/\r?\n/).map((l) => (l.trimStart().startsWith('#') ? l : splitAt(l, sep).map((c) => (/[",]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c)).join(','))).join('\n');
                }
                return t;
            }
            return null;
        };

        // rosters.ini
        const ri = ini(get('rosters.ini'));
        if (ri.name && ri.name.length > LEN.setName) err('rosters.ini', null, `name: ${ri.name.length} letters, at most ${LEN.setName}`);

        // teams.csv
        const ts = get('teams.csv');
        if (ts == null) { err('teams.csv', null, 'none: a league needs its teams'); return finish(out); }
        const T = csv(ts);
        for (const c of ['team']) if (!T.header.includes(c)) err('teams.csv', 1, `no ${c} column`);
        const teams = [], byAbbr = new Map();
        for (const r of T.rows) {
            const ab = r.get('team');
            const at = (t) => err('teams.csv', r.line, `${ab || '(no team)'}: ${t}`);
            if (!/^[A-Za-z0-9]{1,3}$/.test(ab)) { at('the team column is 1 to 3 letters or digits'); continue; }
            if (byAbbr.has(ab.toUpperCase())) { at(`team ${ab} twice (line ${byAbbr.get(ab.toUpperCase()).line})`); continue; }
            const t = { abbr: ab, line: r.line, city: r.get('city'), art: r.get('art') || ab, conference: r.get('conference'), g: 0, f: 0, d: 0, n: 0, players: [] };
            for (const [c, max] of [['city', LEN.city], ['nickname', LEN.nickname], ['arena', LEN.arena], ['conference', LEN.conference], ['banner', LEN.banner]])
                if (r.get(c).length > max) at(`${c}: ${r.get(c).length} letters, at most ${max}`);
            if (!CART_TEAMS.includes(t.art.toUpperCase())) at(`art: ${t.art} is not one of the cartridge's teams (${CART_TEAMS.join(' ')})`);
            for (const [c, lo, hi] of [['rating', 0, 99], ['offense', 0, 7], ['defense', 0, 7], ['pp', 0, 15], ['pk', 0, 15], ['home', 0, 15], ['away', 0, 15]]) {
                const v = r.get(c);
                if (v !== '' && (!isInt(v) || +v < lo || +v > hi)) at(`${c}: ${v} is not from ${lo} to ${hi}`);
            }
            const songs = r.get('songs');
            if (songs !== '' && (songs.split(/\s+/).length !== 6 || songs.split(/\s+/).some((v) => !isInt(v) || +v < 0 || +v > 255))) at('songs: 6 numbers from 0 to 255, spaces between');
            if (r.get('banner') && !/^[A-Za-z0-9 .\-]*$/.test(r.get('banner'))) at('banner: letters, digits, ".", "-" and spaces only');
            teams.push(t);
            byAbbr.set(ab.toUpperCase(), t);
        }
        if (teams.length < 18 || teams.length > 63) err('teams.csv', null, `${teams.length} teams: a league has 18 to 63`);
        const playoff = ri.playoff_teams !== undefined && ri.playoff_teams !== '' ? +ri.playoff_teams : Math.min(32, teams.length);
        if (!isInt(String(playoff)) || playoff < 18 || playoff > 32) err('rosters.ini', null, `playoff_teams: ${ri.playoff_teams} is not from 18 to 32`);
        else if (playoff > teams.length) err('rosters.ini', null, `playoff_teams: ${playoff}, but teams.csv has ${teams.length} teams`);
        for (const k of ['team1', 'team2'])
            if (ri[k] && !byAbbr.has(ri[k].toUpperCase())) err('rosters.ini', null, `${k}: no team ${ri[k]} in teams.csv`);
        const team = (file, r) => {
            const ab = r.get('team');
            const t = byAbbr.get(ab.toUpperCase());
            if (!t) err(file, r.line, `no team ${ab || '(empty)'} in teams.csv`);
            return t;
        };

        // goalies.csv, players.csv
        for (const [file, cols, goalies] of [['goalies.csv', GOALIE_COLS, true], ['players.csv', SKATER_COLS, false]]) {
            const src = get(file);
            if (src == null) { err(file, null, 'none: a league needs it'); continue; }
            const P = csv(src);
            for (const c of ['team', 'number', 'name'].concat(cols)) if (!P.header.includes(c)) err(file, 1, `no ${c} column`);
            for (const r of P.rows) {
                const t = team(file, r);
                if (!t) continue;
                const who = `${t.abbr} ${r.get('name') || '#' + r.get('number')}`;
                const n = r.get('number');
                if (!isInt(n) || +n < 0 || +n > 99) err(file, r.line, `${who}: number ${n} is not from 0 to 99`);
                if (r.get('name').length > LEN.name) err(file, r.line, `${who}: the name has ${r.get('name').length} letters, at most ${LEN.name}`);
                if (!r.get('name')) err(file, r.line, `${t.abbr} #${n}: no name`);
                for (const c of cols) {
                    const v = r.get(c);
                    if (!isInt(v) || +v < 0 || +v > 15) err(file, r.line, `${who}: ${c}: ${v === '' ? '(empty)' : v} is not from 0 to 15`);
                }
                let pos = 'G';
                if (goalies) {
                    const s = r.get('start');
                    if (!isInt(s) || +s < 1 || +s > 15) err(file, r.line, `${who}: start: ${s === '' ? '(empty)' : s} is not from 1 to 15`);
                    t.g++;
                } else {
                    const p = r.get('pos').toUpperCase();
                    if (['F', 'C', 'LW', 'RW'].includes(p)) { t.f++; pos = 'F'; }
                    else if (['D', 'LD', 'RD'].includes(p)) { t.d++; pos = 'D'; }
                    else err(file, r.line, `${who}: pos: ${p || '(empty)'} is not F, D, C, LW, RW, LD or RD`);
                }
                t.n++;
                t.players.push({ number: n, name: r.get('name'), pos });
            }
        }
        for (const t of teams) {
            if (t.g < 1 || t.g > 4) err('goalies.csv', null, `${t.abbr} has ${t.g} goalies: 1 to 4`);
            if (t.f < 9 || t.f > 15) err('players.csv', null, `${t.abbr} has ${t.f} forwards: 9 to 15`);
            if (t.d < 6 || t.d > 15) err('players.csv', null, `${t.abbr} has ${t.d} defensemen: 6 to 15`);
            if (t.n > 26) err('players.csv', null, `${t.abbr} has ${t.n} players: 26 at most`);
        }
        /** a player of t by a cell (his number, or his name where two share it) */
        const player = (t, cell) => {
            const byNum = t.players.filter((p) => p.number === cell);
            if (byNum.length === 1) return byNum[0];
            const byName = t.players.filter((p) => p.name.toLowerCase() === cell.toLowerCase());
            if (byName.length === 1) return byName[0];
            return byNum.length > 1 ? 'two' : null;
        };

        // lines.csv
        const ls = get('lines.csv');
        let hasF4 = false;
        if (ls != null) {
            const L = csv(ls);
            for (const r of L.rows) {
                const t = team('lines.csv', r);
                if (!t) continue;
                const ln = r.get('line').toUpperCase();
                if (!LINES.includes(ln)) { err('lines.csv', r.line, `${t.abbr}: line ${ln || '(empty)'} is not one of ${LINES.join(' ')}`); continue; }
                if (ln === 'F4') hasF4 = true;
                for (const s of (ln === 'F4' ? ['LW', 'C', 'RW'] : SLOTS)) {
                    const c = r.get(s.toLowerCase());
                    if (!c) continue;
                    const p = player(t, c);
                    if (p === 'two') err('lines.csv', r.line, `${t.abbr} ${ln} ${s}: two players wear ${c}: name him`);
                    else if (!p) err('lines.csv', r.line, `${t.abbr} ${ln} ${s}: no ${isInt(c) ? 'number' : 'player'} ${c}`);
                }
            }
        }

        // colours.csv
        const cs = get('colours.csv');
        let alts = 0;
        if (cs != null) {
            const C = csv(cs);
            for (const r of C.rows) {
                const t = team('colours.csv', r);
                if (!t) continue;
                const p = r.get('palette').toLowerCase();
                if (ALTS.includes(p)) alts++;
                else if (!PALETTES.includes(p)) { err('colours.csv', r.line, `${t.abbr}: palette ${p || '(empty)'} is not one of ${PALETTES.concat(ALTS).join(' ')}`); continue; }
                const w = r.get('colours').split(/\s+/).filter(Boolean);
                if (w.length !== 16) err('colours.csv', r.line, `${t.abbr} ${p}: ${w.length} colours, 16 wanted`);
                const bad = w.find((x) => !genesisWord(x));
                if (bad) err('colours.csv', r.line, `${t.abbr} ${p}: ${bad} is not a Genesis colour (0BGR, each digit even: 0 2 4 6 8 A C E)`);
                if (r.get('name').length > 23) err('colours.csv', r.line, `${t.abbr} ${p}: the name has ${r.get('name').length} letters, at most 23`);
            }
        }

        if (cs != null) {
            const seen = new Map();
            for (const r of csv(cs).rows) {
                const k = r.get('team').toUpperCase() + ' ' + r.get('palette').toLowerCase();
                if (seen.has(k)) err('colours.csv', r.line, `${k}: twice (line ${seen.get(k)}): one row a jersey`); else seen.set(k, r.line);
            }
        }

        // pcjerseys.csv: the PC jerseys (PC colours 0x90-0xFF, 112 RRGGBB words)
        const pj = get('pcjerseys.csv');
        if (pj != null) {
            const seen = new Map();
            for (const r of csv(pj).rows) {
                const t = team('pcjerseys.csv', r);
                if (!t) continue;
                const j = r.get('jersey').toLowerCase(), k = t.abbr + ' ' + j;
                if (!/^(home|away|alt[1-8])$/.test(j)) { err('pcjerseys.csv', r.line, `${t.abbr}: jersey ${j || '(empty)'}: home, away or alt1 ... alt8`); continue; }
                if (seen.has(k)) err('pcjerseys.csv', r.line, `${k}: twice (line ${seen.get(k)}): one row a jersey`); else seen.set(k, r.line);
                const w = r.get('colours').split(/\s+/).filter(Boolean);
                if (w.length !== 112) err('pcjerseys.csv', r.line, `${k}: ${w.length} colours, 112 wanted (PC colours 0x90 to 0xFF)`);
                const bad = w.find((x) => !/^[0-9A-F]{6}$/i.test(x));
                if (bad) err('pcjerseys.csv', r.line, `${k}: ${bad} is not a colour (RRGGBB, 6 hex digits)`);
                const rec = r.get('record').toLowerCase();
                if (rec && !['home', 'away'].includes(rec)) err('pcjerseys.csv', r.line, `${k}: record ${rec}: home or away (which PC record it was)`);
            }
        }

        // pictures.csv
        const ps = get('pictures.csv');
        if (ps != null) {
            const count = new Map();
            for (const r of csv(ps).rows) {
                const t = team('pictures.csv', r);
                if (!t) continue;
                count.set(t, (count.get(t) || 0) + 1);
                const c = r.get('number') || r.get('name');
                const p = player(t, c);
                if (!p || p === 'two') err('pictures.csv', r.line, `${t.abbr}: ${p === 'two' ? 'two players wear ' + c + ': name him' : 'no player ' + c}`);
                const pic = r.get('picture');
                const own = Object.keys(files).some((k) => k.toLowerCase() === ('art/photos/' + pic + '.png').toLowerCase());
                if (!own && !/^(Card|NoPic)/.test(pic)) err('pictures.csv', r.line, `${t.abbr} ${c}: no art/photos/${pic}.png (and not one of the cartridge's pictures, CardName or NoPic...)`);
            }
            for (const [t, n] of count) if (n > 32) err('pictures.csv', null, `${t.abbr} has ${n} pictures: 32 at most`);
        }

        // playoffs.csv
        const po = get('playoffs.csv');
        if (po != null) {
            const rows = csvRows(po).filter((r) => !r.cells.every((c) => isInt(c)));
            if (rows.length && (rows.length & (rows.length - 1))) err('playoffs.csv', null, `${rows.length} draws: a power of two (1, 2, 4 ... 32)`);
            for (const r of rows) {
                if (r.cells.length !== 16) err('playoffs.csv', r.line, `${r.cells.length} teams: 16 wanted`);
                for (const c of r.cells) {
                    const t = byAbbr.get(c.toUpperCase());
                    if (!t) err('playoffs.csv', r.line, `no team ${c} in teams.csv`);
                    else if (teams.indexOf(t) >= playoff) err('playoffs.csv', r.line, `${c} is not one of the first ${playoff} teams (the playoff teams)`);
                }
            }
        }

        // the pictures
        for (const k of Object.keys(files)) {
            if (!/\.png$/i.test(k)) continue;
            const rule = ART.find((a) => a[0].test(k));
            if (!rule) continue;
            const s = pngSize(files[k]);
            const b = files[k];
            if (!s && b && typeof b !== 'string' && b[0] === 0xFF && b[1] === 0xD8) { err(k, null, 'a JPEG (lossy) named .png: save the original picture as PNG (lossless), not converted from the JPEG'); continue; }
            if (!s) { err(k, null, 'not a PNG'); continue; }
            if (rule[1] && (s.w !== rule[1][0] || s.h !== rule[1][1])) err(k, null, `${s.w} x ${s.h}: ${rule[1][0]} x ${rule[1][1]} wanted`);
            if (!rule[1] && (s.w > rule[2] || s.h > rule[3])) err(k, null, `${s.w} x ${s.h}: at most ${rule[2]} x ${rule[3]}`);
            const ab = /\/([^/]+)\.png$/i.exec(k)[1].replace(/_alt\d$/i, '');
            if (/^art\/(logos|banners|ice)\//i.test(k) && !byAbbr.has(ab.toUpperCase())) warn(k, null, `no team ${ab} in teams.csv: not read`);
        }

        // divisions.csv and schedule.csv (a 32-team season)
        const dv = get('divisions.csv'), sc = get('schedule.csv');
        const seasonNeeded = opts.cartridge && opts.season;
        if (dv != null || seasonNeeded) {
            if (dv == null) err('divisions.csv', null, 'none: the season on a cartridge needs 4 divisions of 8');
            else {
                const groups = new Map(DIVISIONS.map((d) => [d, []]));
                for (const r of csv(dv).rows) {
                    const t = team('divisions.csv', r);
                    if (!t) continue;
                    const d = r.get('division');
                    if (!groups.has(d)) { (seasonNeeded ? err : warn)('divisions.csv', r.line, `${t.abbr}: division ${d}: the season's standings name ${DIVISIONS.join(', ')}`); continue; }
                    groups.get(d).push(t);
                    if (teams.indexOf(t) >= 32) (seasonNeeded ? err : warn)('divisions.csv', r.line, `${t.abbr} is not one of the first 32 teams (the season's)`);
                }
                for (const [d, list] of groups)
                    if (list.length !== 8) (seasonNeeded ? err : warn)('divisions.csv', null, `the ${d} division has ${list.length} teams: the season has 4 divisions of 8`);
            }
        }
        if (sc != null || seasonNeeded) {
            if (sc == null) err('schedule.csv', null, 'none: the season on a cartridge needs its games');
            else {
                const S = csv(sc);
                let first = null, last = null, prev = null, games = 0, y0 = 0;
                const days = new Set();
                for (const r of S.rows) {
                    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(r.get('date'));
                    if (!m) { err('schedule.csv', r.line, `date: ${r.get('date') || '(empty)'} is not YYYY-MM-DD`); continue; }
                    const day = dayNo(+m[1], +m[2], +m[3]);
                    if (!games) y0 = +m[1];
                    if (prev !== null && day < prev) err('schedule.csv', r.line, `${r.get('date')}: before the game above (the games go in date order)`);
                    prev = day;
                    if (first === null) first = day;
                    last = day;
                    days.add(day);
                    games++;
                    for (const side of ['away', 'home']) {
                        const t = byAbbr.get(r.get(side).toUpperCase());
                        if (!t) err('schedule.csv', r.line, `${side}: no team ${r.get(side) || '(empty)'} in teams.csv`);
                        else if (teams.indexOf(t) >= 32) err('schedule.csv', r.line, `${side}: ${t.abbr} is not one of the first 32 teams (the season's)`);
                    }
                    if (day < dayNo(y0, 9, 1) || day > dayNo(y0 + 1, 6, 30)) err('schedule.csv', r.line, `${r.get('date')}: the season's calendar runs from September 1, ${y0} to June 30, ${y0 + 1}`);
                }
                if (games) {
                    const span = last - first + 1;
                    if (span > 255) err('schedule.csv', null, `${span} days from the first game to the last: 255 at most`);
                    if (1 + span + 2 * games > 0x1000) err('schedule.csv', null, `${games} games over ${span} days take ${1 + span + 2 * games} bytes: the season has room for 4096 (a byte a day and 2 a game)`);
                    if (games > 2048) err('schedule.csv', null, `${games} games: 2048 at most`);
                } else err('schedule.csv', null, 'no games');
            }
        }

        // the PC-style jerseys mod (mods/pcsprites): templates named by a jersey of theirs ("STL away", "BUF alt1"); bank 0 = a
        // base template (in every cartridge), 8 to 63 = the SSF2 bank it sits in. pcsprites.csv: each jersey's fallback on a
        // plain cartridge (base_template, a bank 0 template) and with the SSF2 banks (ssf2_template, any template with a bank)
        const pt = get('pcsprites-templates.csv'), pcs = get('pcsprites.csv');
        const JERSEY = /^(\S+) (home|away|alt[1-8])$/i, JERSEY_TEXT = 'a team\'s jersey ("STL away", "BUF alt1")';
        const jerseyOk = (name) => { const m = JERSEY.exec(String(name).trim()); return m && byAbbr.has(m[1].toUpperCase()); };
        const bases = new Set(), banked = new Set(), banks = new Map();
        if (pt != null) {
            for (const r of csv(pt).rows) {
                const n = r.get('template').trim();
                if (!jerseyOk(n)) { err('pcsprites-templates.csv', r.line, `template: ${n || '(empty)'} is not ${JERSEY_TEXT}`); continue; }
                const b = r.get('bank').trim();
                if (b !== '' && !(/^\d+$/.test(b) && (Number(b) === 0 || (Number(b) >= 8 && Number(b) <= 63)))) err('pcsprites-templates.csv', r.line, `${n}: bank ${b}: 0 (a base template), 8 to 63 (an SSF2 bank), or empty (the build picks)`);
                else if (b !== '' && Number(b) >= 8 && banks.has(b)) err('pcsprites-templates.csv', r.line, `${n}: bank ${b} again (${banks.get(b)} is there): one template a bank`);
                if (b !== '' && Number(b) >= 8) banks.set(b, n);
                if (b === '0') bases.add(n.toLowerCase());
                if (b !== '') banked.add(n.toLowerCase());
            }
            if (!bases.size) warn('pcsprites-templates.csv', null, 'no base templates (bank 0): the build picks them');
        }
        if (pcs != null) {
            for (const r of csv(pcs).rows) {
                const t = team('pcsprites.csv', r);
                if (!t) continue;
                const j = r.get('jersey').toLowerCase();
                if (!/^(home|away|alt[1-8])$/.test(j)) { err('pcsprites.csv', r.line, `${t.abbr}: jersey ${j || '(empty)'}: home, away or alt1 ... alt8`); continue; }
                const b = r.get('base_template').trim(), s = r.get('ssf2_template').trim();
                if (b) {
                    if (!jerseyOk(b)) err('pcsprites.csv', r.line, `${t.abbr} ${j}: base_template ${b} is not ${JERSEY_TEXT}`);
                    else if (pt != null && !bases.has(b.toLowerCase())) err('pcsprites.csv', r.line, `${t.abbr} ${j}: ${b} is not a base template (bank 0 in pcsprites-templates.csv)`);
                }
                if (s) {
                    if (!jerseyOk(s)) err('pcsprites.csv', r.line, `${t.abbr} ${j}: ssf2_template ${s} is not ${JERSEY_TEXT}`);
                    else if (pt != null && !banked.has(s.toLowerCase())) err('pcsprites.csv', r.line, `${t.abbr} ${j}: ${s} has no bank in pcsprites-templates.csv (0, or 8 to 63)`);
                }
            }
        }

        // the cartridge's own rules
        if (opts.cartridge) {
            if (teams.length - playoff < 2)
                err('teams.csv', null, `the first two teams after the ${playoff} playoff teams take the cartridge's All-Star numbers (ASE, ASW): ` +
                    `${teams.length - playoff === 1 ? 'there is 1' : 'there are none'}; add All-Star teams after the playoff teams or lower playoff_teams`);
            if (opts.season) {
                if (playoff !== 32) err('rosters.ini', null, `playoff_teams: ${playoff}: the season on a cartridge plays 32 teams`);
                if (teams.length < 34) err('teams.csv', null, `${teams.length} teams: the season on a cartridge has 32 and the two All-Star teams (34 or more)`);
            }
            const seen = new Set();
            for (const k of Object.keys(files))
                for (const [re, what] of CART_LEAVES)
                    if (re.test(k) && !seen.has(what)) { seen.add(what); warn(k.split('/').slice(0, re.source.includes('art') ? 3 : 1).join('/'), null, 'not on the cartridge: ' + what); }
            if (alts) warn('colours.csv', null, `not on the cartridge: ${alts} alternate jerseys (alt1 ... alt8; the cartridge has home and away)`);
            if (hasF4) warn('lines.csv', null, 'not on the cartridge: the F4 fourth lines (the cartridge plays three forward lines)');
            if (ri.team1 || ri.team2) warn('rosters.ini', null, 'not on the cartridge: team1 and team2 (its setup screen starts on its own first teams)');
            if (ri.hiscore_screen) warn('rosters.ini', null, 'not on the cartridge: hiscore_screen');
            if (dv != null && !opts.season) warn('divisions.csv', null, 'read only with the season mod');
            if (sc != null && !opts.season) warn('schedule.csv', null, 'read only with the season mod');
        }
        for (const k of Object.keys(files)) {
            if (k.endsWith('/')) continue;
            if (/^art\/.*\.jpe?g$/i.test(k)) { warn(k, null, 'a JPEG (lossy): not read; the league\'s pictures are PNG (lossless): save the original as PNG'); continue; }
            if (!KNOWN_FILES.test(k)) { warn(k, null, 'not one of the league\'s files: not read'); continue; }
            const low = /^art\//i.test(k) ? k.replace(/^(.*\/)/, (d) => d.toLowerCase()).replace(/\.png$/i, '.png') : k.toLowerCase();
            if (low !== k && !/^readme/i.test(k)) warn(k, null, `name it ${low}: some computers tell capitals apart, and the build may not find it`);
            if (/\.(csv|ini)$/i.test(k)) {
                const t = text(files[k]), i = t.search(/[^\x00-\x7E]/);
                if (i >= 0) {
                    const n = (t.match(/[^\x00-\x7E]/g) || []).length, line = t.slice(0, i).split('\n').length;
                    warn(k, line, `${n} letter${n > 1 ? 's' : ''} outside plain ASCII (accents, curly quotes): the games show plain letters; \\xNN writes another byte`);
                }
            }
        }
        return finish(out);
    }

    function finish(out) { return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1)); }

    /** a report as lines of text */
    function format(report) {
        return report.map((r) => `${r.level === 'error' ? 'ERROR  ' : 'warning'} ${r.file}${r.line ? ', line ' + r.line : ''}: ${r.text}`);
    }

    return { checkLeague, format, csv, csvRows, ini, pngSize, CART_TEAMS, SKATER_COLS, GOALIE_COLS, LINES, SLOTS, PALETTES, ALTS, DIVISIONS, LEN };
}));
