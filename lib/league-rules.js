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
    // lines.csv rows (the native port's docs/ROSTERS.md "lines.csv"): F1-F3 forward lines (G LW C RW X), F4 the fourth (LW C RW,
    // played with 4 lines), D1-D3 defence pairs (LD RD), OFF (Line Changes Off), PP1 PP2 PK1 PK2. Also read: the cartridge's eight
    // sets by name (SC1 = F1 + D1 ...) and older files (no OFF, F1 or D1 row: SC1 ... PK2 L8, one place off)
    const LINES = ['F1', 'F2', 'F3', 'F4', 'D1', 'D2', 'D3', 'OFF', 'PP1', 'PP2', 'PK1', 'PK2', 'SC1', 'SC2', 'CHK', 'L8'];
    const LINE_SLOTS = { F1: ['G', 'LW', 'C', 'RW', 'X'], F2: ['G', 'LW', 'C', 'RW', 'X'], F3: ['G', 'LW', 'C', 'RW', 'X'], F4: ['LW', 'C', 'RW'],
        D1: ['LD', 'RD'], D2: ['LD', 'RD'], D3: ['LD', 'RD'] };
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
        [/^art\/ice\/full\/[^/]+\.png$/i, null, 128, 128, 'cartridge full circle (indexed)'],
        [/^art\/ice\/[^/]+\.png$/i, [48, 32]],
        [/^art\/photos\/colour\/[^/]+\.png$/i, [48, 48], 0, 0, 'full colour'],
        [/^art\/photos\/full48\/[^/]+\.png$/i, [48, 48], 0, 0, 'full colour'],
        [/^art\/photos\/[^/]+\.png$/i, [48, 48]],
    ];
    // what the cartridge's league (the port's romleague and the expansion mod) leaves out
    const CART_LEAVES = [
        [/^pcjerseys\.csv$/i, 'the PC jerseys (pcjerseys.csv), unless the ROM has the PC-style jerseys mod (pcsprites)'],
        [/^art\/logos\/rgba\//i, 'full-colour logos (art/logos/rgba): the cartridge shows each team\'s 16-colour logo'],
        [/^art\/logos\/dark\//i, 'full-colour score box crests (art/logos/dark): the cartridge shows each team\'s 16-colour logo'],
        [/^art\/ice\/(rgba|text|line)\//i, 'full-colour centre ice, arena text and red lines (art/ice/rgba, text, line): the cartridge shows art/ice'],
        [/^art\/photos\/colour\//i, 'colour photos (art/photos/colour): the cartridge shows the grey ones, or art/photos/cart with the colour cards mod (colourcards)'],
        [/^art\/photos\/full48\//i, 'full-colour photos (art/photos/full48): the cartridge shows the grey ones, or art/photos/cart with the colour cards mod (colourcards)'],
        [/^art\/game\//i, 'the shared art (art/game: title screens, rinks, sprites ...): the cartridge keeps its own, changes to it are not taken'],
    ];
    const KNOWN_FILES = /^(rosters\.ini|teams\.csv|goalies\.csv|players\.csv|lines\.csv|colours\.csv|pcjerseys\.csv|pictures\.csv|playoffs\.csv|divisions\.csv|schedule\.csv|pcsprites\.csv|pcsprites-templates\.csv|skin\.csv|format\.ini|readme[^/]*|art\/.*)$/i;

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

    // ---- the league's format (format.ini, with divisions.csv): how its season and playoffs run -----------------------------
    // [season] games, overtime; [conferences] NAME = DIVISION, DIVISION (standings order); [playoffs] teams, division_spots,
    // seeding, division_winners_first, bracket, series. docs/ROSTERS.md "format.ini" in the native port says every key.
    const SEEDINGS = ['conference', 'division', 'league'];
    const BRACKETS = ['fixed', 'reseed'];
    // [rules]: the league's game rules (a ROM build ticks the matching mods; off = the cartridge's own)
    const ICINGS = ['touch', 'hybrid'];
    // [season] overtime: tie (the cartridge's: a 10:00 overtime, then a tie), tie-otl (the NHL's 1999-2005: a 5:00 overtime, then a
    // tie; a tie or an overtime loss is a point) or shootout (a 5:00 overtime, a shootout; a loss in either is a point)
    const OVERTIMES = ['tie', 'tie-otl', 'shootout'];
    const RULES_DEFAULT = { faceoff_dots: 0, icing: 'touch' };
    // what else comes with a roster (Abdul 2026-12-11, the Build page's "Comes with the roster"): the rink's markings
    // (cartridge, solid or modern: the rink-solid / rink-modern mods), the old arenas' shorter rinks (arenas 0/1) and the
    // forward lines (3 or 4: fourlines). Unset = the player's own choice (the League's row then plays the cartridge's).
    // overtime_skaters (5, 4 or 3; Abdul 2026-12-12): the regular season's overtime (the playoffs' stays 5 on 5: nose4webovertime)
    const RINKS = ['cartridge', 'solid', 'modern'];
    const FORMAT_LIMITS = { conferences: 2, divisionsPerConference: 3, divisionTeams: 8, divisionName: 14, conferenceName: 20, playoffTeams: 16 };
    // "Start from" presets: the NHL's formats (each era's divisions are names only: teams are put in them by divisions.csv)
    const FORMAT_PRESETS = [
        { id: 'nhl-1981', name: '1981-93 NHL', games: 80, conferences: [['Wales', ['Adams', 'Patrick']], ['Campbell', ['Norris', 'Smythe']]],
            playoffs: { division_spots: 4, seeding: 'division', division_winners_first: true, bracket: 'fixed', series: [5, 7, 7, 7] },
            about: 'Top 4 of each division; division semi-finals and finals, then conference finals. Best of 5 first round to 1986 (7 from 1987); 84 games in 1992-93.' },
        { id: 'nhl-1993', name: '1993-98 NHL', games: 84, conferences: [['Eastern', ['Northeast', 'Atlantic']], ['Western', ['Central', 'Pacific']]],
            playoffs: { division_spots: 1, seeding: 'conference', division_winners_first: true, bracket: 'reseed', series: [7, 7, 7, 7] },
            about: 'Top 8 of each conference, division winners seeded 1 and 2, 1 v 8 ... 4 v 5, re-seeded after each round. 84 games in 1993-94 (48 in 1994-95, 82 from 1995).' },
        { id: 'nhl-1998', name: '1998-2013 NHL', games: 82, conferences: [['Eastern', ['Northeast', 'Atlantic', 'Southeast']], ['Western', ['Central', 'Northwest', 'Pacific']]],
            playoffs: { division_spots: 1, seeding: 'conference', division_winners_first: true, bracket: 'reseed', series: [7, 7, 7, 7] },
            about: 'Six divisions; top 8 of each conference, the 3 division winners seeded 1 to 3, re-seeded after each round.' },
        { id: 'nhl-2013', name: '2013-today NHL', games: 82, conferences: [['Eastern', ['Atlantic', 'Metropolitan']], ['Western', ['Central', 'Pacific']]],
            playoffs: { division_spots: 3, seeding: 'division', division_winners_first: true, bracket: 'fixed', series: [7, 7, 7, 7] },
            overtime: 'shootout', rules: { faceoff_dots: 1, icing: 'hybrid', rink: 'modern', lines: 4, overtime_skaters: 3 },
            about: 'Top 3 of each division and 2 wild cards a conference; the division winner with more points plays the second wild card; a fixed bracket. 84 games from 2026-27. Faceoffs on the nine dots, hybrid icing (from 2013-14), overtime losses and shootouts (from 2005-06), 3 on 3 regular season overtime (from 2015-16).' },
        { id: 'top16', name: 'Top 16', games: 82, overtime: 'shootout', conferences: [['Eastern', ['Atlantic', 'Metropolitan']], ['Western', ['Central', 'Pacific']]],
            playoffs: { division_spots: 0, seeding: 'league', division_winners_first: false, bracket: 'fixed', series: [7, 7, 7, 7] },
            about: 'The 16 teams with the most points, 1 v 16 ... 8 v 9 over the whole league.' },
    ];
    const yes = (v) => /^(1|yes|true|on)$/i.test(String(v).trim());

    /** an ini's sections: { season: {k: v}, conferences: [[name, value]] (in order, names as written), playoffs: {k: v} } */
    function iniSections(src) {
        const out = { _lines: {} };
        let sec = '';
        (src || '').replace(/\r/g, '').split('\n').forEach((l, i) => {
            const s = /^\s*\[([^\]]+)\]\s*$/.exec(l);
            if (s) { sec = s[1].trim().toLowerCase(); out[sec] = out[sec] || []; return; }
            if (/^\s*[#;]/.test(l) || !l.trim()) return;
            const m = /^\s*([^=]+?)\s*=\s*(.*?)\s*(?:[;#].*)?$/.exec(l);
            if (!m) return;
            (out[sec] = out[sec] || []).push([m[1], m[2], i + 1]);
        });
        return out;
    }

    /**
     * The league's format from its files: format.ini (optional) and divisions.csv (team,division,conference).
     * Returns { from: 'file' | 'divisions' | 'none', name, games, overtime, conferences: [{ name, divisions: [{ name, teams: [abbr] }] }],
     * playoffs: { teams, division_spots, seeding, division_winners_first, bracket, series }, rules: { faceoff_dots, icing, rink?, arenas?, lines?, overtime_skaters? }, issues: [{ file, line, text }] }.
     * seasonTeams: the abbreviations of the teams in the season (the playoff teams), in teams.csv's order.
     */
    function readFormat(files, seasonTeams) {
        const get = (name) => { for (const k of Object.keys(files)) if (k.toLowerCase() === name) return text(files[k]); return null; };
        const issues = [];
        const bad = (file, line, t) => issues.push({ file, line, text: t });
        const fi = get('format.ini'), dv = get('divisions.csv');
        const preset = FORMAT_PRESETS.find((p) => p.id === 'nhl-2013');
        const f = { from: fi != null ? 'file' : dv != null ? 'divisions' : 'none', name: '', games: 0, overtime: 'tie', conferences: [],
            playoffs: Object.assign({ teams: 16 }, JSON.parse(JSON.stringify(preset.playoffs))), rules: Object.assign({}, RULES_DEFAULT), issues };
        const S = iniSections(fi);
        const kv = (sec) => { const o = {}; for (const [k, v, line] of S[sec] || []) o[k.toLowerCase()] = { v, line }; return o; };
        const se = kv('season'), po = kv('playoffs'), ru = kv('rules');
        if (se.name) f.name = se.name.v;
        if (se.games) { if (/^\d+$/.test(se.games.v) && +se.games.v >= 1 && +se.games.v <= 120) f.games = +se.games.v; else bad('format.ini', se.games.line, `games: ${se.games.v} is not from 1 to 120`); }
        if (se.overtime) {
            const o = se.overtime.v.toLowerCase();
            if (OVERTIMES.includes(o)) f.overtime = o;
            else bad('format.ini', se.overtime.line, `overtime: ${se.overtime.v}: tie (a tie after a 10:00 overtime, a point each), tie-otl (a 5:00 overtime, then a tie; a tie or an overtime loss is a point) or shootout (a 5:00 overtime, then a shootout; a loss in either is a point)`);
        }
        const P = f.playoffs;
        if (po.teams) { if (po.teams.v === '16') P.teams = 16; else bad('format.ini', po.teams.line, `playoffs teams: ${po.teams.v}: 16 (the bracket's)`); }
        if (po.division_spots) { if (/^\d$/.test(po.division_spots.v)) P.division_spots = +po.division_spots.v; else bad('format.ini', po.division_spots.line, `division_spots: ${po.division_spots.v} is not from 0 to 8`); }
        if (po.seeding) { const v = po.seeding.v.toLowerCase(); if (SEEDINGS.includes(v)) P.seeding = v; else bad('format.ini', po.seeding.line, `seeding: ${po.seeding.v}: ${SEEDINGS.join(', ')}`); }
        if (po.division_winners_first) P.division_winners_first = yes(po.division_winners_first.v);
        if (po.bracket) { const v = po.bracket.v.toLowerCase(); if (BRACKETS.includes(v)) P.bracket = v; else bad('format.ini', po.bracket.line, `bracket: ${po.bracket.v}: ${BRACKETS.join(' or ')}`); }
        if (po.series) {
            const s = po.series.v.split(/[\s,]+/).filter(Boolean);
            if (s.length === 4 && s.every((x) => ['1', '3', '5', '7'].includes(x))) P.series = s.map(Number);
            else bad('format.ini', po.series.line, `series: ${po.series.v}: 4 numbers (rounds 1 to 4), each 1, 3, 5 or 7`);
        }
        if (ru.faceoff_dots) { if (/^[01]$/.test(ru.faceoff_dots.v) || /^(yes|no|on|off|true|false)$/i.test(ru.faceoff_dots.v)) f.rules.faceoff_dots = yes(ru.faceoff_dots.v) ? 1 : 0; else bad('format.ini', ru.faceoff_dots.line, `faceoff_dots: ${ru.faceoff_dots.v}: 0 (the cartridge's faceoffs) or 1 (on the nine dots: centre after a goal, the offending team's end after a penalty)`); }
        if (ru.icing) { const v = ru.icing.v.toLowerCase(); if (ICINGS.includes(v)) f.rules.icing = v; else bad('format.ini', ru.icing.line, `icing: ${ru.icing.v}: touch (the cartridge's) or hybrid (decided at the goal line by who is nearer the dots)`); }
        if (ru.rink) { const v = ru.rink.v.toLowerCase(); if (RINKS.includes(v)) f.rules.rink = v; else bad('format.ini', ru.rink.line, `rink: ${ru.rink.v}: cartridge (the game's dotted lines), solid (the same lines drawn solid) or modern (solid, with today's end zones)`); }
        if (ru.arenas) { if (/^[01]$/.test(ru.arenas.v) || /^(yes|no|on|off|true|false)$/i.test(ru.arenas.v)) f.rules.arenas = yes(ru.arenas.v) ? 1 : 0; else bad('format.ini', ru.arenas.line, `arenas: ${ru.arenas.v}: 0 (every team on the cartridge's rink) or 1 (Boston Garden, the Aud and Chicago Stadium shorter)`); }
        if (ru.lines) { if (['3', '4'].includes(ru.lines.v)) f.rules.lines = +ru.lines.v; else bad('format.ini', ru.lines.line, `lines: ${ru.lines.v}: 3 (the cartridge's) or 4 (NHL 95 PC's four forward lines)`); }
        if (ru.overtime_skaters) { if (['3', '4', '5'].includes(ru.overtime_skaters.v)) f.rules.overtime_skaters = +ru.overtime_skaters.v; else bad('format.ini', ru.overtime_skaters.line, `overtime_skaters: ${ru.overtime_skaters.v}: 5 (the cartridge's), 4 or 3 (the regular season's overtime; the playoffs' stays 5 on 5)`); }
        for (const k of Object.keys(ru)) if (!['faceoff_dots', 'icing', 'rink', 'arenas', 'lines', 'overtime_skaters'].includes(k)) bad('format.ini', ru[k].line, `[rules] ${k}: not read (faceoff_dots, icing, rink, arenas, lines, overtime_skaters)`);
        for (const sec of Object.keys(S)) if (sec && sec !== '_lines' && !['season', 'conferences', 'playoffs', 'rules', 'build', 'mods'].includes(sec)) bad('format.ini', null, `[${sec}]: not read (season, conferences, playoffs, rules, build, mods)`);
        // the conferences and their divisions: [conferences] first, then what divisions.csv names
        const conf = (name) => { let c = f.conferences.find((x) => x.name.toLowerCase() === name.toLowerCase()); if (!c) f.conferences.push(c = { name, divisions: [] }); return c; };
        const divOf = new Map();
        for (const [k, v, line] of S.conferences || []) {
            const c = conf(k.trim());
            for (const d of v.split(',').map((x) => x.trim()).filter(Boolean)) {
                if (divOf.has(d.toLowerCase())) { bad('format.ini', line, `division ${d} in two conferences`); continue; }
                const D = { name: d, teams: [] };
                c.divisions.push(D);
                divOf.set(d.toLowerCase(), D);
            }
        }
        if (dv != null) {
            const placed = new Map();
            for (const r of csv(dv).rows) {
                const ab = r.get('team').toUpperCase(), d = r.get('division'), cn = r.get('conference');
                if (!ab) continue;
                if (placed.has(ab)) { bad('divisions.csv', r.line, `${ab} twice (line ${placed.get(ab)})`); continue; }
                placed.set(ab, r.line);
                if (!d) { bad('divisions.csv', r.line, `${ab}: no division`); continue; }
                let D = divOf.get(d.toLowerCase());
                if (!D) {
                    if (S.conferences && S.conferences.length) { bad('divisions.csv', r.line, `${ab}: division ${d} is not in format.ini's [conferences]`); continue; }
                    D = { name: d, teams: [] };
                    // (teams.csv's own words west / east, as the sets made before format.ini have them: Western / Eastern)
                    const cw = { west: 'Western', east: 'Eastern' }[(cn || '').toLowerCase()];
                    conf(cw || cn || 'League').divisions.push(D);
                    divOf.set(d.toLowerCase(), D);
                }
                D.teams.push(ab);
            }
            if (seasonTeams) for (const ab of seasonTeams) if (!placed.has(ab.toUpperCase())) bad('divisions.csv', null, `${ab} is in no division (every team in the season needs one)`);
        }
        if (fi == null && dv != null) f.name = 'divisions.csv, today\'s NHL playoffs';
        return f;
    }

    /** the rules a format breaks for the season (native port and cartridge alike: the same season code), as issues */
    function formatRules(f, seasonTeams, gamesPerTeam) {
        const out = [];
        const bad = (file, t) => out.push({ file, line: null, text: t });
        const L = FORMAT_LIMITS, P = f.playoffs, file = f.from === 'file' ? 'format.ini' : 'divisions.csv';
        if (!f.conferences.length) return out;
        if (f.conferences.length > L.conferences) bad(file, `${f.conferences.length} conferences: the season has 1 or 2`);
        for (const c of f.conferences) {
            if (c.name.length > L.conferenceName) bad(file, `conference ${c.name}: ${c.name.length} letters, at most ${L.conferenceName}`);
            if (!c.divisions.length) bad(file, `conference ${c.name} has no divisions`);
            if (c.divisions.length > L.divisionsPerConference) bad(file, `conference ${c.name}: ${c.divisions.length} divisions, at most ${L.divisionsPerConference}`);
            for (const d of c.divisions) {
                if (d.name.length > L.divisionName) bad(file, `division ${d.name}: ${d.name.length} letters, at most ${L.divisionName} (the standings' title)`);
                if (d.teams.length < 2) bad('divisions.csv', `division ${d.name} has ${d.teams.length} team${d.teams.length === 1 ? '' : 's'}: 2 at least`);
                if (d.teams.length > L.divisionTeams) bad('divisions.csv', `division ${d.name}: ${d.teams.length} teams, at most ${L.divisionTeams} (the standings screen's rows)`);
                for (const ab of d.teams) if (seasonTeams && !seasonTeams.some((s) => s.toUpperCase() === ab)) bad('divisions.csv', `${ab} (division ${d.name}) is not one of the teams in the season (the first playoff_teams of teams.csv)`);
            }
        }
        const confTeams = (c) => c.divisions.reduce((n, d) => n + d.teams.length, 0);
        const per = P.teams / f.conferences.length;
        if (P.seeding !== 'league') {
            for (const c of f.conferences) {
                if (confTeams(c) < per) bad(file, `conference ${c.name} has ${confTeams(c)} teams: its ${per} playoff places need ${per} or more`);
                if (P.division_spots * c.divisions.length > per) bad('format.ini', `division_spots ${P.division_spots}: ${c.name}'s ${c.divisions.length} divisions would take ${P.division_spots * c.divisions.length} of its ${per} playoff places`);
                for (const d of c.divisions) if (d.teams.length && d.teams.length < P.division_spots) bad('format.ini', `division_spots ${P.division_spots}: division ${d.name} has only ${d.teams.length} teams`);
            }
        } else if (seasonTeams && seasonTeams.length < P.teams) bad('format.ini', `${seasonTeams.length} teams in the season: ${P.teams} playoff places need more`);
        if (P.seeding === 'division') {
            if (f.conferences.length !== 2 || f.conferences.some((c) => c.divisions.length !== 2)) bad('format.ini', 'seeding division (each division\'s own bracket) needs 2 conferences of 2 divisions');
            if (P.division_spots !== 3 && P.division_spots !== 4) bad('format.ini', `seeding division: division_spots ${P.division_spots}: 4 (1 v 4, 2 v 3 in each division) or 3 (2 wild cards a conference: winners v wild cards, 2 v 3)`);
            if (P.bracket !== 'fixed') bad('format.ini', 'seeding division: bracket fixed (each division plays its own bracket)');
        }
        if (P.series[3] !== 7 && P.series[3] !== 1) bad('format.ini', `series: the final (round 4) is best of ${P.series[3]}: 7 or 1 (the game's own Cup celebration counts 4 wins)`);
        if (P.seeding === 'conference' && f.conferences.length !== 2) bad('format.ini', 'seeding conference: 2 conferences (each one side of the bracket); 1 conference: seeding league');
        if (gamesPerTeam && f.games) {
            const off = [...gamesPerTeam].filter(([, n]) => n !== f.games);
            if (off.length) out.push({ file: 'schedule.csv', line: null, warning: true, text: `${off.length} team${off.length === 1 ? '' : 's'} play${off.length === 1 ? 's' : ''} other than format.ini's ${f.games} games (${off.slice(0, 6).map(([a, n]) => a + ' ' + n).join(', ')}${off.length > 6 ? ' ...' : ''})` });
        }
        return out;
    }

    /** format.ini's text for a format (Studio's Format tab, romleague --export) */
    function formatIni(f) {
        const P = f.playoffs, R = Object.assign({}, RULES_DEFAULT, f.rules || {});
        return '; How the league\'s season and playoffs run (the native port\'s docs/ROSTERS.md "format.ini").\n' +
            '; Each team\'s division is in divisions.csv; here each conference\'s divisions, in the standings\' order.\n' +
            '[season]\n' + (f.name ? `name = ${f.name}\n` : '') + `games = ${f.games || 82}\novertime = ${f.overtime || 'tie'}\n\n` +
            '[conferences]\n' + f.conferences.map((c) => `${c.name} = ${c.divisions.map((d) => d.name).join(', ')}\n`).join('') + '\n' +
            `[playoffs]\nteams = ${P.teams || 16}\ndivision_spots = ${P.division_spots}\nseeding = ${P.seeding}\n` +
            `division_winners_first = ${P.division_winners_first ? 'yes' : 'no'}\nbracket = ${P.bracket}\nseries = ${P.series.join(',')}\n` +
            (R.faceoff_dots || R.icing !== 'touch' || R.rink || R.arenas != null || R.lines || R.overtime_skaters ? `\n[rules]\nfaceoff_dots = ${R.faceoff_dots ? 1 : 0}\nicing = ${R.icing || 'touch'}\n` +
                (R.rink ? `rink = ${R.rink}\n` : '') + (R.arenas != null ? `arenas = ${R.arenas ? 1 : 0}\n` : '') + (R.lines ? `lines = ${R.lines}\n` : '') + (R.overtime_skaters ? `overtime_skaters = ${R.overtime_skaters}\n` : '') : '');
    }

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
            const seen = new Map();                           // team -> the rows it has
            for (const r of L.rows) {
                const t = team('lines.csv', r);
                if (!t) continue;
                const ln = r.get('line').toUpperCase();
                if (!LINES.includes(ln)) { err('lines.csv', r.line, `${t.abbr}: line ${ln || '(empty)'} is not one of ${LINES.slice(0, 12).join(' ')}`); continue; }
                if (!seen.has(t.abbr)) seen.set(t.abbr, new Set());
                const mine = seen.get(t.abbr);
                if (mine.has(ln)) err('lines.csv', r.line, `${t.abbr}: line ${ln} twice`);
                mine.add(ln);
                if (ln === 'F4') hasF4 = true;
                const slots = LINE_SLOTS[ln] || SLOTS;
                for (const s of SLOTS) {
                    const c = r.get(s.toLowerCase());
                    if (!c) continue;
                    if (!slots.includes(s)) { err('lines.csv', r.line, `${t.abbr} ${ln} ${s}: ${ln} has only ${slots.join(' ')}`); continue; }
                    const p = player(t, c);
                    if (p === 'two') err('lines.csv', r.line, `${t.abbr} ${ln} ${s}: two players wear ${c}: name him`);
                    else if (!p) err('lines.csv', r.line, `${t.abbr} ${ln} ${s}: no ${isInt(c) ? 'number' : 'player'} ${c}`);
                }
            }
            const newRows = L.rows.some((r) => ['OFF', 'F1', 'D1'].includes(r.get('line').toUpperCase()));
            for (const [ab, mine] of seen)
                for (let k = 1; k <= 3; k++) {
                    const f = mine.has('F' + k), d = mine.has('D' + k), sc = newRows && mine.has(['SC1', 'SC2', 'CHK'][k - 1]);
                    if (f !== d) err('lines.csv', null, `${ab}: ${f ? 'F' : 'D'}${k} without ${f ? 'D' : 'F'}${k} (a forward line and its defence pair go together)`);
                    if ((f || d) && sc) err('lines.csv', null, `${ab}: ${f ? 'F' : 'D'}${k} and ${['SC1', 'SC2', 'CHK'][k - 1]} both (the same line twice)`);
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

        // format.ini, divisions.csv and schedule.csv: the season (the season mod on a cartridge, the native port's season)
        const dv = get('divisions.csv'), sc = get('schedule.csv'), fi = get('format.ini');
        const seasonNeeded = opts.cartridge && opts.season;
        const inSeason = teams.slice(0, playoff);
        const seasonIssue = (file, line, t) => (seasonNeeded || file === 'format.ini' ? err : warn)(file, line, t);
        const perTeam = new Map();
        if (sc != null || seasonNeeded) {
            if (sc == null) err('schedule.csv', null, 'none: the season on a cartridge needs its games');
            else {
                const S = csv(sc);
                let first = null, last = null, prev = null, games = 0, y0 = 0;
                for (const r of S.rows) {
                    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(r.get('date'));
                    if (!m) { err('schedule.csv', r.line, `date: ${r.get('date') || '(empty)'} is not YYYY-MM-DD`); continue; }
                    const day = dayNo(+m[1], +m[2], +m[3]);
                    if (!games) y0 = +m[1];
                    if (prev !== null && day < prev) err('schedule.csv', r.line, `${r.get('date')}: before the game above (the games go in date order)`);
                    prev = day;
                    if (first === null) first = day;
                    last = day;
                    games++;
                    for (const side of ['away', 'home']) {
                        const t = byAbbr.get(r.get(side).toUpperCase());
                        if (!t) err('schedule.csv', r.line, `${side}: no team ${r.get(side) || '(empty)'} in teams.csv`);
                        else if (!inSeason.includes(t)) err('schedule.csv', r.line, `${side}: ${t.abbr} is not one of the ${playoff} teams in the season (the first playoff_teams of teams.csv)`);
                        else perTeam.set(t.abbr.toUpperCase(), (perTeam.get(t.abbr.toUpperCase()) || 0) + 1);
                    }
                    if (day < dayNo(y0, 9, 1) || day > dayNo(y0 + 1, 6, 30)) err('schedule.csv', r.line, `${r.get('date')}: the season's calendar runs from September 1, ${y0} to June 30, ${y0 + 1}`);
                }
                if (games) {
                    const span = last - first + 1;
                    if (span > 255) err('schedule.csv', null, `${span} days from the first game to the last: 255 at most`);
                    if (1 + span + 2 * games > 0x1000) err('schedule.csv', null, `${games} games over ${span} days take ${1 + span + 2 * games} bytes: the season has room for 4096 (a byte a day and 2 a game)`);
                    if (games > 2048) err('schedule.csv', null, `${games} games: 2048 at most`);
                    for (const t of inSeason) if (!perTeam.has(t.abbr.toUpperCase())) seasonIssue('schedule.csv', null, `${t.abbr} has no games`);
                    const most = Math.max(...perTeam.values());
                    if (most > 120) err('schedule.csv', null, `a team plays ${most} games: 120 at most`);
                } else err('schedule.csv', null, 'no games');
            }
        }
        if (dv != null || fi != null || seasonNeeded) {
            if (dv == null) seasonIssue('divisions.csv', null, 'none: the season needs each team\'s division (team, division, conference)');
            const F = readFormat(files, inSeason.map((t) => t.abbr));
            for (const i of F.issues) seasonIssue(i.file, i.line, i.text);
            for (const i of formatRules(F, inSeason.map((t) => t.abbr), sc != null ? perTeam : null)) (i.warning ? warn : seasonIssue)(i.file, i.line, i.text);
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
            const seen = new Set();
            for (const k of Object.keys(files))
                for (const [re, what] of CART_LEAVES)
                    if (re.test(k) && !seen.has(what)) { seen.add(what); warn(k.split('/').slice(0, re.source.includes('art') ? 3 : 1).join('/'), null, 'not on the cartridge: ' + what); }
            if (alts) warn('colours.csv', null, `not on the cartridge: ${alts} alternate jerseys (alt1 ... alt8; the cartridge has home and away)`);
            if (hasF4 && !opts.fourlines) warn('lines.csv', null, 'played only with the fourlines mod: the F4 fourth lines (the cartridge plays three forward lines)');
            if (ri.team1 || ri.team2) warn('rosters.ini', null, 'not on the cartridge: team1 and team2 (its setup screen starts on its own first teams)');
            if (ri.hiscore_screen) warn('rosters.ini', null, 'not on the cartridge: hiscore_screen');
            if (dv != null && !opts.season) warn('divisions.csv', null, 'read only with the season mod');
            if (fi != null && !opts.season) warn('format.ini', null, 'read only with the season mod');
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

    return { checkLeague, format, csv, csvRows, ini, pngSize, readFormat, formatRules, formatIni, FORMAT_PRESETS, FORMAT_LIMITS, SEEDINGS, BRACKETS, ICINGS, OVERTIMES, RULES_DEFAULT, CART_TEAMS, SKATER_COLS, GOALIE_COLS, LINES, LINE_SLOTS, SLOTS, PALETTES, ALTS, DIVISIONS, LEN };
}));
