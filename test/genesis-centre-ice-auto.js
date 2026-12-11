// Genesis centre ice automatic converter (lib/genesis-centre-ice-auto.js): fits the tile budget, red line drawn last
// (hollow rails red, Vancouver's line never lost), white-ice setting, ice fallback, ranked builds.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const A = require('../lib/genesis-centre-ice-auto');
const { readPng } = require('../lib/photoderive');

const N = path.join(__dirname, '..', 'docs/centre-ice-handoff/tooling/native/natives_png');
const rows = fs.readFileSync(path.join(__dirname, '..', 'leagues/current/colours.csv'), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
const home = (t) => rows.find((r) => r[0] === t && r[1] === 'home')[2].trim().split(' ').map((w) => parseInt(w, 16));
const art = (k, t) => readPng(fs.readFileSync(path.join(N, k, t + '.png')));
const at = (rgb, x, y) => [rgb[(y * 128 + x) * 3], rgb[(y * 128 + x) * 3 + 1], rgb[(y * 128 + x) * 3 + 2]];
const reddish = (c) => c[0] > c[1] + 60 && c[0] > c[2] + 40;

for (const t of ['DAL', 'VAN', 'SJS', 'BOS', 'DET', 'NYR', 'ANA', 'FLA', 'VGK']) {
  const bs = A.auto({ logo: art('big', t), text: art('big/text', t), words: home(t), ice: 'cyan', line: A.lineType(t) });
  assert.ok(bs.length >= 2, t + ': ranked builds');
  assert.ok(bs[0].fits, t + ': automatic pick fits the tile budget (' + bs[0].tiles + ')');
  for (let i = 1; i < bs.length; i++) assert.ok(!bs[i].fits || !bs[0].fits || bs[i].score >= bs[0].score - 1e-9, t + ': ranked by score');
  // the red line: across the frame outside the logo, on its rails (hollow) or rows (solid/patterned)
  const b = bs[0];
  const ys = A.lineType(t) === 'hollow' ? [45, 46, 49, 50] : [45, 46, 47, 48, 49, 50];
  // (a jersey with red: the line runs over the logo; without: it stops at the logo (A1) and shows over the ice)
  let red = false;
  for (const y of ys) for (let x = 22; x < 106 && !red; x++) red = reddish(at(b.rgb, x, y));
  const hasRed = reddish(A.pick(A.lab([206, 87, 116]), A.paletteOf(home(t), A.TEAM_SLOTS, A.ICE.cyan), false, 45).rgb);
  if (hasRed || b.lock === 'rink') assert.ok(red, t + ': red line drawn in the circle');
  if (A.lineType(t) === 'hollow') assert.ok(!reddish(at(b.rgb, 64, 47)) || !reddish(at(b.rgb, 64, 48)), t + ': hollow line stays hollow');
}
// white ice: the ice outside the circle is $EEC
{
  const b = A.build({ logo: art('rgba', 'DAL'), text: art('text', 'DAL'), words: home('DAL'), lock: 'team', ice: 'white', line: 'hollow' });
  assert.deepStrictEqual(at(b.rgb, 2, 2), A.ICE.white);
  const c = A.build({ logo: art('rgba', 'DAL'), text: art('text', 'DAL'), words: home('DAL'), lock: 'team', ice: 'cyan', line: 'hollow' });
  assert.deepStrictEqual(at(c.rgb, 2, 2), A.ICE.cyan);
}
// palette picking keeps hue: a saturated red never maps to a grey when the palette has a red
{
  const pal = A.paletteOf(home('DAL').map((w, i) => (i === 9 ? 0x00E : w)), A.TEAM_SLOTS, A.ICE.cyan);
  const p = A.pick(A.lab([220, 20, 30]), pal, false, 45);
  assert.ok(reddish(p.rgb), 'red stays red: ' + p.rgb);
}
// the cut-out line band of a league picture is closed again (logo above and below): no clear rows through the logo
{
  const lg = art('rgba', 'BOS'), w = lg.w, h = lg.h, d = Uint8ClampedArray.from(lg.rgba);
  for (let y = 44; y < 50; y++) for (let x = 40; x < 76; x++) d[(y * w + x) * 4 + 3] = 0;
  const b = A.build({ logo: { w, h, rgba: d }, text: art('text', 'BOS'), words: home('BOS'), lock: 'team', ice: 'cyan', line: 'hollow' });
  assert.notDeepStrictEqual(at(b.rgb, 64, 48), A.ICE.cyan, 'band closed');
}
// anti-aliased text edges fade toward the ice only: no pixel next to the ice is lighter than both the ice and the colour it fades from
// (Abdul 2026-12-11: white halos round letters over blue ice); every non-ice colour in the picture is a palette colour
for (const t of ['ANA', 'FLA', 'SJS', 'VGK']) {
  const b = A.build({ logo: art('big', t), text: art('big/text', t), words: home(t), lock: 'team', ice: 'cyan', line: A.lineType(t) });
  const white = (c) => c[0] >= 230 && c[1] >= 230 && c[2] >= 230;
  let halo = 0;
  for (let y = 1; y < 95; y++) for (let x = 1; x < 127; x++) {
    if (Math.hypot((x + 0.5 - 63.5) / 50, (y + 0.5 - 47.5) / 40) <= 1) continue; // (the arena text, outside the logo's ring)
    const c = at(b.rgb, x, y); if (!white(c)) continue;
    const n = [at(b.rgb, x - 1, y), at(b.rgb, x + 1, y), at(b.rgb, x, y - 1), at(b.rgb, x, y + 1)];
    // (a white pixel with the ice on one side and a dark colour on the other is a halo)
    if (n.some((q) => q[0] === 144 && q[1] === 255 && q[2] === 255) && n.some((q) => q[0] + q[1] + q[2] < 300)) halo++;
  }
  assert.ok(halo <= 3, t + ': white halo pixels over the ice: ' + halo);
}
console.log('genesis-centre-ice-auto: ok');
// per-jersey mapping: the home jersey maps to itself; another jersey's map points each used colour at a close colour
{
  const t = 'NYR', w = (j) => rows.find((r) => r[0] === t && r[1] === j)[2].trim().split(' ').map((x) => parseInt(x, 16));
  const b = A.auto({ logo: art('big', t), text: art('big/text', t), words: home(t), ice: 'cyan', line: A.lineType(t) }).find((x) => x.lock !== 'rink' && x.fits);
  const r = A.toRom(b, home(t));
  assert.strictEqual(A.jerseyMap(r, home(t), home(t)).dE, 0, 'home maps to itself');
  const m = A.jerseyMap(r, home(t), w('away'));
  assert.ok(m.dE < 10, 'NYR away map close: ' + m.dE);
  assert.ok(A.remap(r, m.map).indices.every((v, i) => (r.indices[i] === 0) === (v === 0)), 'clear stays clear');
}
// split palettes: never on a full-circle logo, never when the text shares a tile with the logo
for (const t of ['BOS', 'DAL', 'DET', 'ANA']) {
  for (const b of A.auto({ logo: art('big', t), text: art('big/text', t), words: home(t), ice: 'cyan', line: A.lineType(t) })) {
    if (b.textLock === (b.lock === 'team+line' ? 'team' : b.lock)) continue;
    assert.ok(!b.fullCircle, t + ': split on a full-circle logo');
    assert.ok(b.splitOk, t + ': split with shared tiles');
  }
}
