/**
 * "New league from a game" for the league editor (server.js /api/league/*): the Genesis native port's generator,
 * `romleague --export ROM WHAT DIR` (NHL94Genesis-C-Port tools/romleague.c, the same as `nhl94 --export-rosters DIR
 * --from WHAT`), run on the ROMs in roms/. It writes a league folder (docs/ROSTERS.md there) that the native port and
 * the NHL 94 source's ROM build (NHL94Genesis leagues/) both read; it is sent back as { name, files: { path: base64 } }.
 *
 * Sources: the NHL 94 cartridge's own rosters, the port's built-in Sega CD and 1993-94 sets (made from the cartridge),
 * NHLPA 93, NHL 95, and any other NHL 94-based ROM in roms/ (a hack: its rosters are read as data, never run).
 * The port is found at NHL_PORT_DIR, else NHL94Genesis-C-Port next to this checkout; its build/romleague is built
 * with `make build/romleague` there.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const BUILT_IN = [
  ['cartridge', 'NHL 94 (the cartridge)'],
  ['sega-cd', 'NHL 94 Sega CD'],
  ['1993-94-opening', '1993-94, opening night'],
  ['1993-94-deadline', '1993-94, trade deadline']
];

function portDir(root) {
  const dirs = [process.env.NHL_PORT_DIR, path.join(root, '..', 'NHL94Genesis-C-Port')].filter(Boolean).map((d) => path.resolve(d));
  return dirs.find((d) => fs.existsSync(path.join(d, 'tools', 'romleague.c'))) || null;
}
function romleague(port) {
  for (const exe of ['romleague', 'romleague.exe']) { const p = path.join(port, 'build', exe); if (fs.existsSync(p)) return p; }
  return null;
}

/** a Genesis ROM's game from its header: nhl94, nhlpa93, nhl95, or null (96 and 97 hold no full rosters) */
function romGame(file) {
  let fd;
  try {
    const size = fs.statSync(file).size;
    if (size < 0x80000 || size > 0x400000) return null;
    fd = fs.openSync(file, 'r');
    const h = Buffer.alloc(0x60); fs.readSync(fd, h, 0, 0x60, 0x120);
    const t = h.toString('latin1').toUpperCase();
    if (/NHLPA/.test(t) && /93/.test(t)) return 'nhlpa93';
    if (/'?94/.test(t) && /NHL/.test(t)) return 'nhl94';
    if (/'95|\b95\b/.test(t) && /NHL/.test(t) && size >= 0x200000) return 'nhl95';
    return null;
  } catch (e) { return null; } finally { if (fd !== undefined) fs.closeSync(fd); }
}

/** what the editor can start a league from: { port, ready, why, sources: [{ id, label }] } */
function sources(root, romDir, nhl94Rom) {
  const port = portDir(root);
  if (!port) return { port: null, ready: false, why: 'No NHL94Genesis-C-Port next to this checkout (or NHL_PORT_DIR): its generator makes a league from a game', sources: [] };
  const exe = romleague(port);
  const files = fs.existsSync(romDir) ? fs.readdirSync(romDir).map((n) => path.join(romDir, n)).filter((f) => fs.statSync(f).isFile()) : [];
  const games = files.map((f) => ({ f, g: romGame(f) })).filter((x) => x.g);
  const main = nhl94Rom || (games.find((x) => x.g === 'nhl94') || {}).f || null;
  const out = [];
  if (main) for (const [id, label] of BUILT_IN) out.push({ id, label });
  for (const x of games) {
    if (x.f === main) continue;
    const label = x.g === 'nhlpa93' ? 'NHLPA 93' : x.g === 'nhl95' ? 'NHL 95' : 'NHL 94 hack';
    out.push({ id: 'rom:' + path.basename(x.f), label: label + ' (' + path.basename(x.f) + ')' });
  }
  const why = !exe ? 'Build the generator first: make build/romleague in ' + port
    : !main ? 'Put your NHL 94 Genesis ROM in roms/ (the generator reads the cartridge\'s art from it)' : '';
  return { port, ready: Boolean(exe && main), why, main, sources: out };
}

/** make a league: resolves { name, files: { path: base64 } } */
function make(root, romDir, nhl94Rom, from) {
  const s = sources(root, romDir, nhl94Rom);
  if (!s.ready) return Promise.reject(new Error(s.why));
  if (!s.sources.some((x) => x.id === from)) return Promise.reject(new Error('No source ' + from));
  const what = from.startsWith('rom:') ? path.join(romDir, path.basename(from.slice(4))) : from;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'league-'));
  const out = path.join(dir, 'league');
  return new Promise((resolve, reject) => {
    execFile(romleague(s.port), ['--export', s.main, what, out], { cwd: s.port, timeout: 120000, maxBuffer: 8 << 20 }, (err, stdout, stderr) => {
      try {
        if (err) throw new Error((String(stderr || '') + String(stdout || '')).trim() || err.message);
        const files = {};
        (function walk(rel) {
          for (const e of fs.readdirSync(path.join(out, rel), { withFileTypes: true })) {
            const r = rel ? rel + '/' + e.name : e.name;
            if (e.isDirectory()) walk(r); else files[r] = fs.readFileSync(path.join(out, r)).toString('base64');
          }
        })('');
        const ini = files['rosters.ini'] ? Buffer.from(files['rosters.ini'], 'base64').toString('latin1') : '';
        const name = (/^\s*name\s*=\s*(.+?)\s*$/m.exec(ini) || [])[1] || from;
        resolve({ name, files });
      } catch (e) { reject(e); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    });
  });
}

module.exports = { sources, make, romGame, portDir, BUILT_IN };
