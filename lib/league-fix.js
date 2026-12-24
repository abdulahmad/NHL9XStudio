// Copy of NHL94Genesis tools/league/fix.js (keep the two the same; test/league-fix.js checks this copy).
// What people (and spreadsheets) do to a league folder's files that the rules then refuse, and how to put it right: each
// fix finds its cause in the files and mends every place at once. Only fixes that lose nothing the person meant are made;
// the rest the rules report as before (tools/league/rules.js).
//
//   const { findFixes, fixLeague } = require('./fix');
//   const fixes = findFixes(files);            // [{ id, title, about, count, examples: [text], files: [path] }]
//   const { files: fixed, done } = fixLeague(files, ['delimiter', 'dates']);   // ids, or none for every fix found
//   // files: { 'teams.csv': text | bytes, 'art/logos/BOS.png': bytes, ... }; text files come back as text (one byte a
//   // character, as read: latin1), pictures as they came. A renamed file comes back under its new name only.
//
// npm run league:check -- FOLDER --fix makes them in the folder; NHL9XStudio's League editor has a Fix button for each.
// This file runs in Node and in a browser (NHL9XStudio keeps a copy: lib/league-fix.js). Keep the two the same.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.LeagueFix = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const NAMES = ['rosters.ini', 'teams.csv', 'goalies.csv', 'players.csv', 'lines.csv', 'colours.csv', 'pcjerseys.csv', 'pictures.csv',
        'playoffs.csv', 'divisions.csv', 'schedule.csv', 'pcsprites.csv', 'pcsprites-templates.csv', 'skin.csv', 'format.ini'];
    const ALIAS = { 'colors.csv': 'colours.csv', 'pc-jerseys.csv': 'pcjerseys.csv', 'roster.ini': 'rosters.ini', 'skaters.csv': 'players.csv' };
    const TEAM_FILES = ['goalies.csv', 'players.csv', 'lines.csv', 'colours.csv', 'pcjerseys.csv', 'pictures.csv', 'divisions.csv', 'pcsprites.csv', 'skin.csv'];
    const SKATER = ['weight', 'agility', 'speed', 'off_awareness', 'def_awareness', 'shot_power', 'checking', 'handed_fighting',
        'stick_handling', 'shot_accuracy', 'endurance', 'shoot_or_pass', 'pass_accuracy', 'aggressiveness'];
    const GOALIE = ['weight', 'agility', 'speed', 'off_awareness', 'def_awareness', 'puck_control', 'unused1', 'glove_hand',
        'unused2', 'unused3', 'stick_right', 'stick_left', 'glove_right', 'glove_left'];
    const TEAM_RANGES = { rating: [0, 99], offense: [0, 7], defense: [0, 7], pp: [0, 15], pk: [0, 15], home: [0, 15], away: [0, 15] };
    const TEAM_LEN = { city: 17, nickname: 14, arena: 26, conference: 15, banner: 16 };
    const NAME_MAX = 24, JERSEY_NAME_MAX = 23;
    const isText = (k) => /\.(csv|ini|txt)$/i.test(k);
    const MAX_EXAMPLES = 6;

    // ---- text and CSV --------------------------------------------------------------------------------------------------
    const latin1 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return s; };
    /** a file's text as read (a character a byte), or null for a picture */
    const textOf = (v) => (v == null ? null : typeof v === 'string' ? v : latin1(v));
    /** files with every text file as text */
    function asText(files) {
        const out = {};
        for (const [k, v] of Object.entries(files)) out[k] = isText(k) ? textOf(v) : v;
        return out;
    }
    const find = (files, name) => Object.keys(files).find((k) => k.toLowerCase() === name) || null;

    /** a CSV line's cells (quotes taken off), split at sep */
    function cellsOf(line, sep = ',') {
        const cells = [];
        let cur = '', q = false;
        for (let k = 0; k < line.length; k++) {
            const c = line[k];
            if (q) { if (c === '"' && line[k + 1] === '"') { cur += '"'; k++; } else if (c === '"') q = false; else cur += c; }
            else if (c === '"') q = true;
            else if (c === sep) { cells.push(cur); cur = ''; }
            else cur += c;
        }
        cells.push(cur);
        return cells;
    }
    const quote = (c) => (/[",\n]/.test(c) || /^\s|\s$/.test(c) && c.trim() ? '"' + c.replace(/"/g, '""') + '"' : c);
    /** a CSV as { eol, lines: [{ raw, cells, data }], header } (data: a row the game reads; header: its first row's cells, lower case) */
    function parse(src, sep = ',') {
        const eol = /\r\n/.test(src) ? '\r\n' : '\n';
        const parts = src.split(/\r?\n/);
        const lines = parts.map((raw) => ({ raw, cells: cellsOf(raw, sep), data: !!raw.trim() && !raw.trimStart().startsWith('#') }));
        const first = lines.find((l) => l.data);
        if (first) first.head = true;
        return { eol, lines, header: first ? first.cells.map((c) => c.replace(/^(﻿|ï»¿)/, '').trim().toLowerCase()) : [] };
    }
    const rowsOf = (P) => P.lines.filter((l) => l.data && !l.head);
    const col = (P, name) => P.header.indexOf(name);
    const cell = (P, l, name) => { const k = col(P, name); return k < 0 ? '' : (l.cells[k] || '').trim(); };
    function setCell(P, l, name, v) { const k = col(P, name); if (k < 0) return; while (l.cells.length <= k) l.cells.push(''); l.cells[k] = v; l.dirty = true; }
    /** the CSV back as text: rows not changed as they were */
    const write = (P) => P.lines.filter((l) => !l.drop).map((l) => (l.dirty ? l.cells.map(quote).join(',') : l.raw)).join(P.eol);

    /** every CSV of the league (file name -> parse), for a fix to change and give back with put() */
    function csvs(files) {
        const out = new Map();
        for (const k of Object.keys(files)) if (/\.csv$/i.test(k) && !k.includes('/')) out.set(k, parse(files[k]));
        return out;
    }

    // ---- the league's teams --------------------------------------------------------------------------------------------
    function teamsOf(files) {
        const k = find(files, 'teams.csv');
        if (!k) return [];
        const P = parse(files[k]);
        return rowsOf(P).map((l) => cell(P, l, 'team')).filter(Boolean);
    }
    /** every place a file names a team: [{ file, P, line, col, value }] (schedule's home and away, playoffs' cells too) */
    function teamRefs(C) {
        const out = [];
        for (const [file, P] of C) {
            const name = file.toLowerCase();
            const cols = name === 'schedule.csv' ? ['home', 'away'] : name === 'playoffs.csv' ? null : TEAM_FILES.includes(name) ? ['team'] : [];
            for (const l of rowsOf(P)) {
                if (cols === null) { l.cells.forEach((c, k) => { if (c.trim() && !/^\d+$/.test(c.trim())) out.push({ file, P, line: l, k, value: c.trim() }); }); continue; }
                for (const c of cols) { const k = col(P, c); if (k >= 0 && (l.cells[k] || '').trim()) out.push({ file, P, line: l, k, value: l.cells[k].trim() }); }
            }
            if (name === 'playoffs.csv' && P.lines.find((l) => l.head)) {   // (playoffs.csv has no header: its first row is a draw)
                const h = P.lines.find((l) => l.head);
                h.cells.forEach((c, k) => { if (c.trim() && !/^\d+$/.test(c.trim())) out.push({ file, P, line: h, k, value: c.trim() }); });
            }
        }
        return out;
    }
    /** "BOS away" in a template name or a fallback: the team's part */
    const jerseyTeam = (s) => { const m = /^\s*(\S+)\s+(home|away|alt[1-8])\s*$/i.exec(s); return m ? m[1] : null; };

    // ---- the fixes -----------------------------------------------------------------------------------------------------
    // Each: { id, title, about, find(files, C) -> [example text] (one a place; empty: nothing to fix), make(files, C) }.
    // files: text files as text; C: csvs(files). make() changes C's rows (put back after) or files itself (renames).
    const FIXES = [];
    const fix = (f) => FIXES.push(f);

    fix({
        id: 'names', title: 'File names',
        about: 'A league file under another name or spelling (Teams.CSV, colors.csv, art/Logos/BOS.PNG): named as the game looks for it. Some computers tell capitals apart, so the ROM build may not find it.',
        list(files) {
            const out = [];
            for (const k of Object.keys(files)) {
                const low = k.toLowerCase();
                let to = null;
                if (!k.includes('/')) {
                    const n = ALIAS[low] || (NAMES.includes(low) ? low : null);
                    if (n && n !== k && !files[n]) to = n;
                } else if (/^art\//i.test(k)) {
                    const parts = k.split('/'), base = parts.pop();
                    const t = parts.map((p) => p.toLowerCase()).join('/') + '/' + base.replace(/\.png$/i, '.png');
                    if (t !== k && !files[t]) to = t;
                }
                if (to) out.push([k, to]);
            }
            return out;
        },
        find(files) { return this.list(files).map(([a, b]) => a + ' → ' + b); },
        make(files) { for (const [a, b] of this.list(files)) { files[b] = files[a]; delete files[a]; } },
    });

    fix({
        id: 'delimiter', title: 'Cells split by semicolons or tabs',
        about: 'A spreadsheet set to a European language saves its "CSV" with semicolons (or tabs) between the cells; the league\'s files use commas. The cells are kept, the separators become commas.',
        sepOf(src) {
            const first = src.split(/\r?\n/).find((l) => l.trim() && !l.trimStart().startsWith('#')) || '';
            if (cellsOf(first, ',').length > 1) return null;
            for (const s of [';', '\t']) if (cellsOf(first, s).length > 1) return s;
            return null;
        },
        find(files) { return Object.keys(files).filter((k) => /\.csv$/i.test(k) && this.sepOf(files[k])).map((k) => k + ': ' + (this.sepOf(files[k]) === ';' ? 'semicolons' : 'tabs')); },
        make(files) {
            for (const k of Object.keys(files)) {
                if (!/\.csv$/i.test(k)) continue;
                const s = this.sepOf(files[k]);
                if (!s) continue;
                const P = parse(files[k], s);
                for (const l of P.lines) if (l.raw.trim()) l.dirty = true;
                files[k] = write(P);
            }
        },
    });

    fix({
        id: 'bom', title: 'A spreadsheet\'s marker before the first column',
        about: 'Excel\'s "CSV UTF-8" puts three invisible bytes (a byte order mark) at the start of the file, so the first column\'s name is not read. They are taken off.',
        has: (s) => /^(﻿|ï»¿)/.test(s),
        find(files) { return Object.keys(files).filter((k) => isText(k) && this.has(files[k])).map((k) => k); },
        make(files) { for (const k of Object.keys(files)) if (isText(k) && this.has(files[k])) files[k] = files[k].replace(/^(﻿|ï»¿)/, ''); },
    });

    // letters outside plain ASCII: the files are ASCII (\xNN for any other byte). UTF-8 read a byte at a time first.
    const FOLD = { '‘': "'", '’': "'", '‚': "'", '′': "'", '´': "'", '`': '`', '“': '"', '”': '"', '„': '"', '″': '"',
        '–': '-', '—': '-', '‐': '-', '‑': '-', '−': '-', '…': '...', ' ': ' ', 'ß': 'ss', 'æ': 'ae', 'Æ': 'AE',
        'œ': 'oe', 'Œ': 'OE', 'ø': 'o', 'Ø': 'O', 'ł': 'l', 'Ł': 'L', 'đ': 'd', 'Đ': 'D', 'ð': 'd', 'þ': 'th', 'Þ': 'Th' };
    // windows-1252's letters for bytes 0x80-0x9F (a browser's "latin1" reads them so)
    const CP1252 = '\u20AC\u0081\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u008D\u017D\u008F\u0090\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u009D\u017E\u0178';
    const byteOf = (c) => { const n = c.charCodeAt(0); if (n <= 0xFF) return n; const i = CP1252.indexOf(c); return i < 0 ? -1 : 0x80 + i; };
    /** text read a byte at a time that is UTF-8: its letters; else itself */
    function utf8(s) {
        const b = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) { const n = byteOf(s[i]); if (n < 0) return s; b[i] = n; }
        if (!/[\xC2-\xF4][\x80-\xBF]/.test(String.fromCharCode.apply(null, b))) return s;
        try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return s; }
    }
    /** the plain ASCII for a text (accents off, curly quotes straight); what is left as \xNN */
    function ascii(s) {
        return utf8(s).replace(/[^\x00-\x7E]/g, (c) => {
            if (FOLD[c] !== undefined) return FOLD[c];
            const d = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
            if (/^[\x20-\x7E]+$/.test(d)) return d;
            const n = c.charCodeAt(0);
            return n <= 0xFF ? '\\x' + n.toString(16).toUpperCase().padStart(2, '0') : '?';
        });
    }
    fix({
        id: 'ascii', title: 'Letters the games can\'t show',
        about: 'The league\'s files are plain ASCII (the cartridge\'s letters). Accents come off (Bergéron → Bergeron) and curly quotes and long dashes become plain ones. A name saved as UTF-8 is read as it was meant first.',
        find(files) {
            const out = [];
            for (const k of Object.keys(files)) {
                if (!isText(k) || !/[^\x00-\x7E]/.test(files[k])) continue;
                const lines = files[k].split(/\r?\n/);
                for (let i = 0; i < lines.length; i++) {
                    if (!/[^\x00-\x7E]/.test(lines[i])) continue;
                    const words = utf8(lines[i]).split(/[,\s]+/).filter((w) => /[^\x00-\x7E]/.test(w));
                    for (const w of words) out.push(k + ' line ' + (i + 1) + ': ' + w + ' → ' + ascii(w));
                }
            }
            return out;
        },
        make(files) { for (const k of Object.keys(files)) if (isText(k) && /[^\x00-\x7E]/.test(files[k])) files[k] = files[k].split(/(\r?\n)/).map(ascii).join(''); },
    });

    fix({
        id: 'blank', title: 'Empty rows',
        about: 'Rows with nothing in their cells (a spreadsheet keeps the commas of rows it once had): taken out.',
        rows(C) { const out = []; for (const [k, P] of C) for (const l of P.lines) if (l.data && l.cells.every((c) => !c.trim())) out.push([k, P, l]); return out; },
        find(files, C) { return this.rows(C).map(([k, P, l]) => k + ' line ' + (P.lines.indexOf(l) + 1)); },
        make(files, C) { for (const [, , l] of this.rows(C)) l.drop = true; },
    });

    fix({
        id: 'twice', title: 'The same row twice',
        about: 'A row copied with every cell the same as one above it (a paste done twice): the second is taken out.',
        rows(C) {
            const out = [];
            for (const [k, P] of C) {
                const seen = new Map();
                for (const l of rowsOf(P)) {
                    const key = l.cells.map((c) => c.trim()).join('\u0001');
                    if (seen.has(key)) out.push([k, P, l, seen.get(key)]); else seen.set(key, l);
                }
            }
            return out;
        },
        find(files, C) { return this.rows(C).map(([k, P, l, a]) => k + ' line ' + (P.lines.indexOf(l) + 1) + ' (as line ' + (P.lines.indexOf(a) + 1) + ')'); },
        make(files, C) { for (const [, , l] of this.rows(C)) l.drop = true; },
    });

    // a team named another way than teams.csv names it: lower case (bos), or renamed in teams.csv alone
    function renames(files, C) {
        const teams = teamsOf(files), up = new Map(teams.map((t) => [t.toUpperCase(), t]));
        const refs = teamRefs(C).filter((r) => r.file.toLowerCase() !== 'teams.csv');
        const out = new Map();     // from (as written) -> to
        for (const r of refs) { const t = up.get(r.value.toUpperCase()); if (t && t !== r.value) out.set(r.value, t); }
        // renamed in teams.csv alone: one name the files use that teams.csv lacks, one team of teams.csv no file names
        const players = C.get(find(files, 'players.csv'));
        const unknown = [...new Set(refs.map((r) => r.value.toUpperCase()).filter((v) => !up.has(v)))];
        const used = new Set(refs.map((r) => r.value.toUpperCase()));
        const idle = teams.filter((t) => !used.has(t.toUpperCase()));
        if (players && unknown.length === 1 && idle.length === 1 && /^[A-Za-z0-9]{1,3}$/.test(unknown[0])) out.set(unknown[0], idle[0]);
        return out;
    }
    fix({
        id: 'teams', title: 'A team named another way than in teams.csv',
        about: 'A file names a team in small letters (bos), or a team was renamed in teams.csv alone (BOS → BRU): the other files, its pictures and its PC-style jersey templates take the name teams.csv gives it.',
        find(files, C) {
            const m = renames(files, C), refs = teamRefs(C);
            return [...m].map(([a, b]) => a + ' → ' + b + ' (' + refs.filter((r) => r.value.toUpperCase() === a.toUpperCase()).length + ' rows)');
        },
        make(files, C) {
            const m = new Map([...renames(files, C)].map(([a, b]) => [a.toUpperCase(), b]));
            if (!m.size) return;
            const to = (v) => m.get(String(v).trim().toUpperCase());
            for (const r of teamRefs(C)) if (r.file.toLowerCase() !== 'teams.csv' && to(r.value)) { r.line.cells[r.k] = to(r.value); r.line.dirty = true; }
            // the PC-style jerseys' template names ("BOS away") and fallbacks
            const tj = (s) => { const t = jerseyTeam(s); return t && to(t) ? s.trim().replace(/^\S+/, to(t)) : s; };
            const pt = C.get(find(files, 'pcsprites-templates.csv'));
            if (pt) for (const l of rowsOf(pt)) {
                setCell(pt, l, 'template', tj(cell(pt, l, 'template')));
                if (col(pt, 'jerseys') >= 0) setCell(pt, l, 'jerseys', cell(pt, l, 'jerseys').split(';').map(tj).join(';'));
            }
            const ps = C.get(find(files, 'pcsprites.csv'));
            if (ps) for (const l of rowsOf(ps)) for (const c of ['base_template', 'ssf2_template']) if (cell(ps, l, c)) setCell(ps, l, c, tj(cell(ps, l, c)));
            // rosters.ini's first teams
            const ri = find(files, 'rosters.ini');
            if (ri) files[ri] = files[ri].replace(/^(\s*team[12]\s*=\s*)(\S+)/gmi, (s, a, v) => (to(v) ? a + to(v) : s));
            // the team's pictures: art/.../BOS.png, BOS_alt1.png
            for (const k of Object.keys(files)) {
                const mm = /^(art\/.*\/)([^/]+?)(_alt\d)?\.png$/i.exec(k);
                if (mm && to(mm[2]) && to(mm[2]).toUpperCase() !== mm[2].toUpperCase()) {
                    const n = mm[1] + to(mm[2]) + (mm[3] || '') + '.png';
                    if (!files[n]) { files[n] = files[k]; delete files[k]; }
                }
            }
        },
    });

    fix({
        id: 'orphans', title: 'Rows for a team the league doesn\'t have',
        about: 'Jerseys, pictures, lines, divisions or PC-style jersey picks of a team that is not in teams.csv (one taken out of the league): taken out. Players of such a team are not touched: give them a team.',
        rows(files, C) {
            const teams = new Set(teamsOf(files).map((t) => t.toUpperCase()));
            if (!teams.size) return [];
            const out = [];
            for (const [k, P] of C) {
                if (!['lines.csv', 'colours.csv', 'pcjerseys.csv', 'pictures.csv', 'divisions.csv', 'pcsprites.csv', 'skin.csv'].includes(k.toLowerCase())) continue;
                for (const l of rowsOf(P)) { const t = cell(P, l, 'team'); if (t && !teams.has(t.toUpperCase())) out.push([k, P, l, t]); }
            }
            return out;
        },
        find(files, C) {
            const by = new Map();
            for (const [k, , , t] of this.rows(files, C)) { const key = t + ' in ' + k; by.set(key, (by.get(key) || 0) + 1); }
            return [...by].map(([k, n]) => k + ' (' + n + (n > 1 ? ' rows)' : ' row)'));
        },
        make(files, C) { for (const [, , l] of this.rows(files, C)) l.drop = true; },
    });

    // colours.csv: 16 Genesis words 0BGR; a spreadsheet takes a word's leading zeros (0222 -> 222)
    const words = (s) => s.split(/\s+/).filter(Boolean);
    fix({
        id: 'zeros', title: 'Colours that lost their leading zeros',
        about: 'A spreadsheet reads a colour word such as 0222 as a number and keeps 222: the zeros go back (0222). PC colours (pcjerseys.csv) get theirs back too (6 digits).',
        places(files, C) {
            const out = [];
            for (const [name, cn, n] of [['colours.csv', 'colours', 4], ['pcjerseys.csv', 'colours', 6]]) {
                const P = C.get(find(files, name));
                if (!P || col(P, cn) < 0) continue;
                for (const l of rowsOf(P)) {
                    const w = words(cell(P, l, cn));
                    if (w.some((x) => /^[0-9A-F]+$/i.test(x) && x.length < n)) out.push([name, P, l, cn, n]);
                }
            }
            return out;
        },
        find(files, C) { return this.places(files, C).map(([k, P, l, cn, n]) => k + ' line ' + (P.lines.indexOf(l) + 1) + ': ' + words(cell(P, l, cn)).filter((x) => x.length < n).slice(0, 3).join(' ')); },
        make(files, C) { for (const [, P, l, cn, n] of this.places(files, C)) setCell(P, l, cn, words(cell(P, l, cn)).map((x) => (/^[0-9A-F]+$/i.test(x) && x.length < n ? x.padStart(n, '0') : x)).join(' ')); },
    });

    fix({
        id: 'genesis', title: 'Colours the Genesis can\'t show',
        about: 'A Genesis colour word (0BGR) has even digits only (0 2 4 6 8 A C E): an odd digit becomes the even one below it (0EE9 → 0EE8), the closest the console shows.',
        bad: (x) => /^[0-9A-F]{4}$/i.test(x) && /[13579BDF]/i.test(x.slice(1)) && x[0] === '0',
        places(files, C) {
            const P = C.get(find(files, 'colours.csv'));
            if (!P) return [];
            return rowsOf(P).filter((l) => words(cell(P, l, 'colours')).some(this.bad)).map((l) => [P, l]);
        },
        find(files, C) { return this.places(files, C).map(([P, l]) => 'colours.csv line ' + (P.lines.indexOf(l) + 1) + ': ' + words(cell(P, l, 'colours')).filter(this.bad).slice(0, 3).join(' ')); },
        make(files, C) {
            const even = (x) => x.toUpperCase().replace(/./g, (d, i) => (i && /[13579BDF]/.test(d) ? (parseInt(d, 16) - 1).toString(16).toUpperCase() : d));
            for (const [P, l] of this.places(files, C)) setCell(P, l, 'colours', words(cell(P, l, 'colours')).map((x) => (this.bad(x) ? even(x) : x)).join(' '));
        },
    });

    // schedule.csv: YYYY-MM-DD; a spreadsheet writes its own way (9/29/2026, 29.09.2026, 29/09/2026, 2026/9/29, 46294)
    function dateOf(s, dayFirst) {
        let m;
        const iso = (y, mo, d) => (mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0') : null);
        const year = (y) => (y.length === 2 ? 2000 + +y : +y);
        if ((m = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(s))) return iso(+m[1], +m[2], +m[3]);
        if ((m = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{2}|\d{4})$/.exec(s))) return dayFirst || m[2] === '.' ? iso(year(m[4]), +m[3], +m[1]) : iso(year(m[4]), +m[1], +m[3]);
        if ((m = /^(\d{5})(\.0+)?$/.exec(s)) && +m[1] > 30000 && +m[1] < 80000) {     // a spreadsheet's day number (from 1899-12-30)
            const d = new Date(Date.UTC(1899, 11, 30) + +m[1] * 86400000);
            return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
        }
        return null;
    }
    fix({
        id: 'dates', title: 'Dates in a spreadsheet\'s own format',
        about: 'schedule.csv\'s dates are YYYY-MM-DD (2026-10-07); a spreadsheet saves its own way (10/7/2026, 07.10.2026, or a day number). Each becomes YYYY-MM-DD: day first when any first number is over 12, or with dots.',
        rows(files, C) {
            const P = C.get(find(files, 'schedule.csv'));
            if (!P) return { rows: [] };
            const rows = rowsOf(P).filter((l) => { const d = cell(P, l, 'date'); return d && !/^\d{4}-\d{1,2}-\d{1,2}$/.test(d); });
            const dayFirst = rows.some((l) => { const m = /^(\d{1,2})[/-](\d{1,2})[/-]\d+$/.exec(cell(P, l, 'date')); return m && +m[1] > 12; });
            return { P, dayFirst, rows: rows.filter((l) => dateOf(cell(P, l, 'date'), dayFirst)) };
        },
        find(files, C) { const { P, dayFirst, rows } = this.rows(files, C); return rows.map((l) => 'line ' + (P.lines.indexOf(l) + 1) + ': ' + cell(P, l, 'date') + ' → ' + dateOf(cell(P, l, 'date'), dayFirst)); },
        make(files, C) { const { P, dayFirst, rows } = this.rows(files, C); for (const l of rows) setCell(P, l, 'date', dateOf(cell(P, l, 'date'), dayFirst)); },
    });

    // ratings out of their range (16, -1) or with a fraction (12.5, 12.0): the nearest the game takes
    function ratingPlaces(files, C) {
        const out = [];
        for (const [name, cols] of [['players.csv', SKATER.map((c) => [c, 0, 15])], ['goalies.csv', GOALIE.map((c) => [c, 0, 15]).concat([['start', 1, 15]])], ['teams.csv', Object.entries(TEAM_RANGES).map(([c, r]) => [c].concat(r))]]) {
            const P = C.get(find(files, name));
            if (!P) continue;
            for (const l of rowsOf(P)) for (const [c, lo, hi] of cols) {
                const v = cell(P, l, c);
                if (!/^-?\d+(\.\d+)?$/.test(v)) continue;
                const n = Math.min(hi, Math.max(lo, Math.round(+v)));
                if (String(n) !== v) out.push({ name, P, l, c, v, n });
            }
        }
        return out;
    }
    fix({
        id: 'ratings', title: 'Ratings out of range',
        about: 'A player\'s ratings are whole numbers from 0 to 15 (a goalie\'s start from 1); a team\'s as teams.csv says. 16 becomes 15, 12.5 becomes 13. Empty or words are left for you.',
        find(files, C) { return ratingPlaces(files, C).map((p) => p.name + ' line ' + (p.P.lines.indexOf(p.l) + 1) + ' ' + (cell(p.P, p.l, 'team') + ' ' + (cell(p.P, p.l, 'name') || '')).trim() + ': ' + p.c + ' ' + p.v + ' → ' + p.n); },
        make(files, C) { for (const p of ratingPlaces(files, C)) setCell(p.P, p.l, p.c, String(p.n)); },
    });

    /** a name in at most n letters: first names to initials (Maximilian Smith -> M. Smith), then cut */
    function shorten(s, n) {
        s = s.trim().replace(/\s+/g, ' ');
        if (s.length <= n) return s;
        const p = s.split(' ');
        for (let i = 0; i < p.length - 1 && p.join(' ').length > n; i++) if (p[i].length > 2) p[i] = p[i][0] + '.';
        return p.join(' ').slice(0, n).trim();
    }
    function longPlaces(files, C) {
        const out = [];
        for (const [name, c, n] of [['players.csv', 'name', NAME_MAX], ['goalies.csv', 'name', NAME_MAX], ['colours.csv', 'name', JERSEY_NAME_MAX]].concat(Object.entries(TEAM_LEN).map(([c, n]) => ['teams.csv', c, n]))) {
            const P = C.get(find(files, name));
            if (!P) continue;
            for (const l of rowsOf(P)) { const v = cell(P, l, c); if (v.length > n) out.push({ name, P, l, c, v, to: shorten(v, n) }); }
        }
        return out;
    }
    fix({
        id: 'long', title: 'Names too long',
        about: 'A player\'s name has room for 24 letters, a jersey\'s 23, a city 17, a nickname 14, an arena 26: first names become initials (Maximilian Alexanderson → M. Alexanderson), then the end is cut.',
        find(files, C) { return longPlaces(files, C).map((p) => p.name + ' line ' + (p.P.lines.indexOf(p.l) + 1) + ': ' + p.v + ' → ' + p.to); },
        make(files, C) { for (const p of longPlaces(files, C)) setCell(p.P, p.l, p.c, p.to); },
    });

    // lines.csv naming a player the team no longer has (traded, number changed): the team's lines made again from its
    // roster's order, as the game does for a team without lines
    function brokenLines(files, C) {
        const L = C.get(find(files, 'lines.csv'));
        if (!L) return [];
        const have = new Map();
        for (const name of ['players.csv', 'goalies.csv']) {
            const P = C.get(find(files, name));
            if (!P) continue;
            for (const l of rowsOf(P)) {
                const t = cell(P, l, 'team').toUpperCase();
                if (!have.has(t)) have.set(t, { nums: new Map(), names: new Set() });
                const h = have.get(t), n = cell(P, l, 'number');
                h.nums.set(n, (h.nums.get(n) || 0) + 1);
                h.names.add(cell(P, l, 'name').toLowerCase());
            }
        }
        const out = new Map();
        for (const l of rowsOf(L)) {
            const t = cell(L, l, 'team').toUpperCase(), h = have.get(t);
            if (!h) continue;
            for (const s of ['g', 'ld', 'rd', 'lw', 'c', 'rw', 'x']) {
                const v = cell(L, l, s);
                if (!v) continue;
                const ok = /^\d+$/.test(v) ? h.nums.get(v) === 1 : h.names.has(v.toLowerCase());   // (a number two wear names nobody for sure)
                if (!ok) { if (!out.has(t)) out.set(t, []); out.get(t).push(cell(L, l, 'line') + ' ' + s.toUpperCase() + ' ' + v + (h.nums.get(v) > 1 ? ' (two wear it)' : '')); }
            }
        }
        return [...out].map(([t, what]) => ({ t, what, rows: rowsOf(L).filter((l) => cell(L, l, 'team').toUpperCase() === t) }));
    }
    fix({
        id: 'lines', title: 'Lines with players the team no longer has',
        about: 'A team\'s lines name a number or player not on its roster (traded, or his number changed), or a number two of its players wear: its lines are made again from its roster\'s order, as the game does for a team without lines. Edit them after on the Lines tab.',
        find(files, C) { return brokenLines(files, C).map((b) => b.t + ': ' + b.what.slice(0, 3).join(', ') + (b.what.length > 3 ? ' +' + (b.what.length - 3) : '')); },
        make(files, C) { for (const b of brokenLines(files, C)) for (const l of b.rows) l.drop = true; },
    });

    // pictures.csv: a photo for a player the team no longer has, or of a picture the folder doesn't have
    function deadPictures(files, C) {
        const P = C.get(find(files, 'pictures.csv'));
        if (!P) return [];
        const have = new Map();
        for (const name of ['players.csv', 'goalies.csv']) {
            const R = C.get(find(files, name));
            if (R) for (const l of rowsOf(R)) { const t = cell(R, l, 'team').toUpperCase(); if (!have.has(t)) have.set(t, []); have.get(t).push({ n: cell(R, l, 'number'), name: cell(R, l, 'name').toLowerCase() }); }
        }
        const pics = new Set(Object.keys(files).map((k) => k.toLowerCase()));
        const out = [];
        for (const l of rowsOf(P)) {
            const t = cell(P, l, 'team').toUpperCase(), who = cell(P, l, 'number') || cell(P, l, 'name'), pic = cell(P, l, 'picture'), ps = have.get(t);
            if (!ps) continue;   // (a team the league lacks: Rows for a team the league doesn't have)
            const byN = ps.filter((p) => p.n === who).length, byName = ps.filter((p) => p.name === who.toLowerCase()).length;
            const nobody = !byN && !byName;
            const nopic = pic && !/^(Card|NoPic)/.test(pic) && !pics.has(('art/photos/' + pic + '.png').toLowerCase());
            if (nobody || nopic) out.push({ l, text: t + ' ' + who + ': ' + (nobody ? 'no such player' : 'no art/photos/' + pic + '.png') });
        }
        return out.map((x) => Object.assign(x, { P }));
    }
    fix({
        id: 'pictures', title: 'Photos for nobody, or of no picture',
        about: 'A row of pictures.csv for a player his team no longer has, or naming a picture that is not in art/photos: taken out (the player shows no photo until you give him one).',
        find(files, C) { return deadPictures(files, C).map((x) => 'pictures.csv line ' + (x.P.lines.indexOf(x.l) + 1) + ' ' + x.text); },
        make(files, C) { for (const x of deadPictures(files, C)) x.l.drop = true; },
    });

    // pcsprites.csv: a fallback naming a template that is not one (any more) of its kind: back to the closest
    function deadPicks(files, C) {
        const T = C.get(find(files, 'pcsprites-templates.csv')), S = C.get(find(files, 'pcsprites.csv'));
        if (!T || !S) return [];
        const base = new Set(), banked = new Set();
        for (const l of rowsOf(T)) { const n = cell(T, l, 'template').toLowerCase(), b = cell(T, l, 'bank'); if (b === '0') base.add(n); if (/^\d+$/.test(b)) banked.add(n); }
        const out = [];
        for (const l of rowsOf(S)) for (const [c, ok] of [['base_template', base], ['ssf2_template', banked]]) {
            const v = cell(S, l, c);
            if (v && !ok.has(v.toLowerCase())) out.push({ S, l, c, text: cell(S, l, 'team') + ' ' + cell(S, l, 'jersey') + ': ' + c + ' ' + v });
        }
        return out;
    }
    fix({
        id: 'pcspicks', title: 'PC-style jersey fallbacks to a template the ROM doesn\'t have',
        about: 'pcsprites.csv picks a fallback that is not a base template (bank 0), or not in an SSF2 bank, in pcsprites-templates.csv (a template dropped since): the jersey goes back to its closest template.',
        find(files, C) { return deadPicks(files, C).map((x) => x.text); },
        make(files, C) {
            for (const x of deadPicks(files, C)) setCell(x.S, x.l, x.c, '');
            const S = C.get(find(files, 'pcsprites.csv'));
            if (S) for (const l of rowsOf(S)) if (!cell(S, l, 'base_template') && !cell(S, l, 'ssf2_template')) l.drop = true;
        },
    });

    const ORDER = FIXES.map((f) => f.id);

    /** run f on the files: { files, C } with its CSV changes written back */
    function run(f, files, mk) {
        const C = csvs(files);
        const r = mk ? f.make(files, C) : f.find(files, C);
        if (mk) for (const [k, P] of C) if (files[k] !== undefined && P.lines.some((l) => l.dirty || l.drop)) files[k] = write(P);
        return r;
    }

    /** the fixes the files need: [{ id, title, about, count, examples, files }] in the order fixLeague makes them */
    function findFixes(input) {
        const files = asText(input), out = [];
        for (const f of FIXES) {     // (each as it finds the files once the ones before it are made: a fix's count is what its button mends)
            let found;
            try { found = run(f, files, false); } catch (e) { found = []; }
            if (!found.length) continue;
            out.push({ id: f.id, title: f.title, about: f.about, count: found.length, examples: found.slice(0, MAX_EXAMPLES), all: found });
            run(f, files, true);
        }
        return out;
    }

    /** the files with the fixes made (ids: those to make; none: every one found). { files, done: [{ id, title, count }] } */
    function fixLeague(input, ids) {
        const files = asText(input), done = [];
        for (const id of ORDER) {
            if (ids && !ids.includes(id)) continue;
            const f = FIXES.find((x) => x.id === id);
            const found = run(f, files, false);
            if (!found.length) continue;
            run(f, files, true);
            done.push({ id, title: f.title, count: found.length });
        }
        return { files, done };
    }

    return { findFixes, fixLeague, FIXES: ORDER, dateOf, ascii, shorten, parse, cellsOf };
}));
