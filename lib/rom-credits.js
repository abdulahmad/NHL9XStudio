'use strict';
// The credits of a modded build (mods/credits.json): the title screen's pages, and the Credits list the mod builders show
// (npm run mods: the C key and --credits; NHL9X Studio's ROM mods page, which runs a copy of this file in the browser:
// its tools/sync-rom-mods.js). One list for all of them, so what the builders say is what the game shows.
//   const credits = require('./credits');
//   credits.pages(picks, { modern, native, ssffs })  -> [{ lines: [...], why }]   (this checkout's files)
//   credits.byMod(picks)                              -> [{ mod, title, source, credits, people, games }]
//   credits.compute(set, picks, o) / credits.whoOf(set, picks): the same from set = credits.load()
//     ({ data: mods/credits.json, cartridge: the cartridge's pages, mods: [{ name, title, source, credits }] }): no files
//   node tools/credits.js [--native] [--current] [--ssffs] [--why] mod,mod...   prints the pages
// (Plain maths below load(): the browser copy runs it with no fs, path or __dirname.)

// the cartridge's own pages, from its source (src/teamdata94.asm: Credits = the copyright lines, CreditsPages = the rest)
function cartridgeFrom(text) {
    const pages = { copyright: [], rest: [] };
    let at = null, page = [];
    for (const l of text.replace(/\r/g, '').split('\n')) {
        if (/^Credits\b/.test(l)) { at = 'copyright'; continue; }
        if (/^CreditsPages\b/.test(l)) { at = 'rest'; continue; }
        if (!at) continue;
        const s = l.match(/^\s*String\s+'((?:[^']|'')*)'/);
        if (s) { page.push(s[1].replace(/''/g, "'").replace(/^\$ /, '© ')); continue; }
        if (/^\s*String\s+CC_PageEnd/.test(l)) {
            if (page.length) { pages[at].push(page); page = []; } else if (at === 'rest' && pages.rest.length) break;
            continue;
        }
        if (/^\S/.test(l)) break;
    }
    return pages;
}

// who each ticked mod credits, from its source and credits text
function whoOf(set, picks) {
    const d = set.data, all = new Map(set.mods.map((m) => [m.name, m]));
    return picks.map((n) => all.get(n)).filter(Boolean).map((m) => {
        const text = `${m.source || ''} ${m.credits || ''}`;
        return {
            mod: m.name, title: m.title || m.name, source: m.source || '', credits: m.credits || '',
            people: d.people.filter((p) => new RegExp(p.match).test(text)).map((p) => p.name),
            games: d.games.filter((g) => new RegExp(g.match).test(m.source || '')).map((g) => g.name),
        };
    });
}

// 3 lines a page: names up to three to a line (28 characters at most), as many pages as it takes
function namePages(head, names) {
    const lines = [];
    for (const n of names) {
        const last = lines[lines.length - 1];
        if (last != null && last.split('   ').length < 3 && (last + '   ' + n).length <= 28) lines[lines.length - 1] = last + '   ' + n;
        else lines.push(n);
    }
    const per = head ? 2 : 3, out = [];
    for (let i = 0; i < lines.length; i += per) out.push([...(head ? [head] : []), ...lines.slice(i, i + per)]);
    return out;
}

// the disc's pages, less the people the cartridge's pages already credit in the same role (a page left empty goes)
function discOnly(d, ea) {
    const had = new Set();
    for (const [role, ...names] of ea.rest) for (const n of names) had.add(`${role}|${n}`);
    const out = [];
    for (const [role, ...names] of d.disc) {
        const same = (d.discRoles || {})[role] || role.replace(/:$/, '');
        const left = names.filter((n) => !had.has(`${same}|${n}`));
        if (!left.length) continue;
        const prev = out[out.length - 1];
        // (two pages of one role, both cut down, share a page when they fit in 3 lines)
        if (prev && prev[0] === role && prev.length - 1 + left.length <= 3) prev.push(...left);
        else out.push([role, ...left]);
    }
    return out;
}

function compute(set, picks, o = {}) {
    const d = set.data, ea = set.cartridge, info = whoOf(set, picks);
    const who = (name) => info.filter((x) => x.people.includes(name) || x.games.includes(name)).map((x) => x.mod);
    const segacd = picks.filter((n) => new RegExp(d.segacdMods).test(n));
    const refixes = info.filter((x) => /our own code/i.test(x.credits) && x.people.length).map((x) => x.mod);
    const on = { always: true, native: !!o.native, rom: !o.native, current: !!o.modern, refixes: refixes.length > 0, ssffs: !o.native && (!!o.ssffs || picks.includes('ssffs')), segacd: segacd.length > 0 };
    const why = { always: 'always', native: 'native version', rom: 'cartridge ROM', current: 'Current roster', refixes: `re-coded fixes: ${refixes.join(', ')}`, ssffs: 'SD card banks (32 MB and unlimited ROMs)', segacd: `Sega CD mods: ${segacd.join(', ')}` };
    const out = ea.copyright.map((lines) => ({ lines, why: "EA's own page" }));
    for (const p of d.pages) {
        if (p.when) { if (on[p.when]) out.push({ lines: p.lines, why: why[p.when] }); continue; }
        if (p.from === 'cartridge') { for (const lines of ea.rest) out.push({ lines, why: "EA's own page" }); continue; }
        if (p.from === 'disc') { if (on.segacd) for (const lines of discOnly(d, ea)) out.push({ lines, why: "the disc's page, new names only" }); continue; }
        const list = p.from === 'games' ? d.games.map((g) => g.name) : d.people.filter((x) => x.page === p.from).map((x) => x.name);
        const names = list.filter((n) => who(n).length);
        if (!names.length) continue;
        for (const lines of namePages(p.head, names)) out.push({ lines, why: 'mods: ' + [...new Set(names.flatMap(who))].join(', ') });
    }
    return out;
}

// this checkout's files
function load() {
    const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
    const lib = require('./mods.lib');
    return {
        data: JSON.parse(fs.readFileSync(path.join(root, 'mods', 'credits.json'), 'utf8')),
        cartridge: cartridgeFrom(fs.readFileSync(path.join(root, 'src', 'teamdata94.asm'), 'latin1')),
        mods: lib.list().map((m) => ({ name: m.name, title: m.title, source: m.source, credits: m.credits })),
    };
}
const pages = (picks, o) => compute(load(), picks, o);
const byMod = (picks) => whoOf(load(), picks);

module.exports = { pages, byMod, compute, whoOf, load, cartridgeFrom };

if (typeof require !== 'undefined' && require.main === module) {
    const a = process.argv.slice(2);
    const picks = a.filter((x) => !x.startsWith('--')).flatMap((x) => x.split(',')).filter(Boolean);
    const ps = pages(picks, { native: a.includes('--native'), modern: a.includes('--current'), ssffs: a.includes('--ssffs') });
    ps.forEach((p, i) => console.log(`${String(i + 1).padStart(3)}. ${p.lines.filter(Boolean).join(' / ')}${a.includes('--why') ? `   (${p.why})` : ''}`));
}
