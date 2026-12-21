/**
 * Browser test: the ROM mods page (mods.html, public/mods.js). Presets tick their mods and give the build command, a
 * mod that clashes unticks the other, and with a ROM in roms/ the rink is drawn from it, with an opened league's centre
 * ice in the crest's 24 tiles, and the look mods (lib/rink-art.js) are drawn. NHL_MODS_SHOT=<png> saves a screenshot.
 *
 *   node test/browser/mods.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { withBrowser } = require('./harness');
const { makeLeague } = require('../league-sample');

const OPTIONAL = /Failed to load resource.*(\/api\/|404)/;

/** an 8-bit indexed PNG, w x h, of fn(x, y) -> palette place */
function indexedPng(w, h, fn) {
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); len.writeUInt32BE(d.length); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3;
  const plte = Buffer.alloc(48); for (let i = 0; i < 16; i++) plte.fill(i * 16, i * 3, i * 3 + 3);
  const raw = Buffer.alloc(h * (w + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = fn(x, y);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', plte), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

withBrowser('mods', async ({ url, newPage }) => {
  const page = await newPage(1500);
  await page.goto(url + 'mods.html');
  await page.waitForSelector('.md-navitem');
  // one page at a time (npm run mods' pages): the section tree on the left; a mod's row is on its own section's page
  const show = async (mod) => {
    const sec = await page.evaluate((n) => { const D = window.ModsPage.state.data, m = D.mods.find((x) => x.name === n); return m.section || (D.mods.find((x) => x.name === m.group) || {}).section; }, mod);
    await page.click('.md-navitem[data-page="' + sec + '"]');
    await page.waitForSelector('[data-mod="' + mod + '"]');
  };
  assert.ok(await page.locator('.md-navitem').count() >= 15);
  assert.ok(await page.locator('.md-mod').count() <= 9, 'at most 9 mods a page');
  // the one preset row: Cartridge, Recommended, Sega CD, All mods, Custom
  assert.deepStrictEqual(await page.$$eval('#md-presets [data-preset]', (b) => b.map((x) => x.dataset.preset)), ['cartridge', 'recommended', 'sega-cd', 'all-mods', 'custom']);

  // a preset ticks its mods and gives the command (and its preset line)
  await page.click('[data-preset="all-mods"]');
  assert.strictEqual(await page.getAttribute('[data-preset="all-mods"]', 'aria-pressed'), 'true');
  const cmd = await page.textContent('#md-cmd');
  assert.strictEqual(cmd.split('\n')[0], 'npm run build -- --mods colourcards,fadehold,fight,loadmusic,matchupsync,msu,organ,pausebanners,scorebox92,scorebox92colours,season,segacd,teamblock');
  assert.match(cmd, /npm run mods -- --preset all-mods/);
  await show('teamblock');
  assert.strictEqual(await page.isChecked('[data-mod="teamblock"]'), true);
  await show('segacd-photos');
  assert.strictEqual(await page.isChecked('[data-mod="segacd-photos"]'), true, 'segacd pulls in its parts');
  assert.strictEqual(await page.locator('[data-mod="segacd"]').count(), 0, 'a family switch is not a row');

  // expansion clashes with teamblock: ticking it unticks teamblock and drops the preset
  await show('expansion');
  await page.check('[data-mod="expansion"]');
  assert.strictEqual(await page.getAttribute('[data-preset="all-mods"]', 'aria-pressed'), 'false');
  await show('teamblock');
  assert.strictEqual(await page.isChecked('[data-mod="teamblock"]'), false);
  assert.doesNotMatch(await page.textContent('#md-cmd'), /teamblock|segacd|--preset|cannot/);

  // a mod's setting: the expansion mod's Centre ice crest
  await show('expansion');
  assert.strictEqual(await page.locator('[data-setting="LEAGUE_CREST"]').count(), 1);
  await page.selectOption('[data-setting="LEAGUE_CREST"]', 'turned');
  assert.match(await page.textContent('#md-cmd'), /^npm run mods -- .*expansion.* --set LEAGUE_CREST=turned/);
  assert.deepStrictEqual(JSON.parse(await page.evaluate(() => window.ModsPage.configText())).settings, { LEAGUE_CREST: 'turned' });
  await page.selectOption('[data-setting="LEAGUE_CREST"]', '');
  assert.match(await page.textContent('#md-cmd'), /^npm run build -- --mods /);

  // a page's Tick all / None: only that page's mods
  await page.click('[data-preset="cartridge"]');
  await page.click('.md-navitem[data-page="n4w-checking"]');
  await page.click('[data-act="all"]');
  const n4w = await page.locator('#md-list [data-mod]').count();
  assert.strictEqual(await page.locator('#md-list [data-mod]:checked').count(), n4w);
  assert.match(await page.textContent('.md-navitem[data-page="n4w-checking"]'), new RegExp(n4w + ' of ' + n4w));
  await page.click('[data-act="none"]');
  assert.strictEqual(await page.locator('#md-list [data-mod]:checked').count(), 0);

  // a click on a row keeps its before and after (with its source) in the right pane
  await page.click('#md-list .md-mod .md-modtext >> nth=0');
  await page.waitForFunction(() => !document.getElementById('md-hover').hidden);
  assert.match(await page.textContent('#md-hover'), /Source:/);

  // ROM sizes: only with the PC sprites; other than the default they go in the command
  await show('pcsprites');
  await page.check('[data-mod="pcsprites"]');
  await page.click('[data-size="32"]');
  assert.match(await page.textContent('#md-cmd'), /--sizes 4,7,15,unlimited/);
  assert.strictEqual(await page.isHidden('#md-banks'), false, 'the extended ROM banks');
  await page.click('[data-size="32"]');

  // a Studio league: Recommended follows its era
  if (await page.locator('#md-leaguepick option[value="studio:current"]').count()) {
    await page.selectOption('#md-leaguepick', 'studio:current');
    await page.waitForFunction(() => window.ModsPage.state.useLeague);
    await page.click('[data-preset="recommended"]');
    assert.match(await page.textContent('#md-cmd'), /--league studio:current/);
    assert.match(await page.textContent('[data-preset="recommended"]'), /current/);
    // the PC sprites row: the league's jersey templates and fallbacks (pcs-picker.js), sized by this page's picks
    await show('pcsprites');
    await page.click('[data-row="pcsprites"] .md-modtext');
    await page.waitForSelector('#md-pcsbox .pcs-roomline', { timeout: 60000 });
    assert.match(await page.textContent('#md-pcsbox'), /\d+ base \+ \d+ SSF2 templates/);
    // yoke line 1: light at every size, a switch for each (rosters.ini rom_yoke1_medium) and the tab's own size in the tab
    assert.ok(await page.locator('#md-pcsbox .pcs-yoke1 [data-pcs-yoke1="999"]').count(), 'a switch for every size');
    assert.strictEqual(await page.locator('#md-pcsbox .pcs-yoke1-tab [data-pcs-yoke1="4"]').count(), 1, 'the 4 MB tab has its own');
    assert.strictEqual(await page.isChecked('#md-pcsbox .pcs-yoke1-tab [data-pcs-yoke1="4"]'), true, 'light by default');
    await page.uncheck('#md-pcsbox .pcs-yoke1-tab [data-pcs-yoke1="4"]');
    await page.waitForFunction(() => !document.querySelector('#md-pcsbox .pcs-yoke1:not(.pcs-yoke1-tab) [data-pcs-yoke1="4"]').checked);
    await page.check('#md-pcsbox .pcs-yoke1-tab [data-pcs-yoke1="4"]');
    await page.locator('#md-pcsbox [data-pcs-pick]').first().click();
    await page.waitForSelector('[data-pcsdl]');   // (a Studio league can't be written to: its files come down)
    await page.keyboard.press('Escape');
    await page.selectOption('#md-leaguepick', '');
  }

  // Cartridge = no mods
  await page.click('[data-preset="cartridge"]');
  assert.match(await page.textContent('#md-cmd'), /^npm run build:retail/);

  // the rink: only with the ROM in roms/
  const rom = await page.evaluate(async () => (await fetch('api/games/nhl94/rom')).ok);
  if (rom) {
    await page.waitForSelector('#md-pics canvas');
    assert.strictEqual(await page.locator('#md-pics canvas').count(), 2, 'cartridge beside it');
    // a league whose first team has a centre ice: palette places 1..15 in stripes
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mods-')), 'test-league');
    fs.mkdirSync(path.join(dir, 'art', 'ice'), { recursive: true });
    for (const [name, text] of Object.entries(makeLeague())) fs.writeFileSync(path.join(dir, name), text, 'latin1');
    fs.writeFileSync(path.join(dir, 'art', 'ice', 'TB.png'), indexedPng(48, 32, (x, y) => (x >= 8 && x < 40 && y >= 8 && y < 24 ? 1 + (x >> 3) : 0)));
    await page.setInputFiles('#md-league-dir', dir);
    await page.waitForFunction(() => window.ModsPage.state.useLeague);
    // opening a league picks it: the League from a roster set mod builds it in (npm run mods --league)
    await show('expansion');
    assert.strictEqual(await page.isChecked('[data-mod="expansion"]'), true);
    assert.match(await page.textContent('#md-cmd'), /^npm run mods -- expansion --league leagues\/test-league$/m);
    assert.strictEqual(JSON.parse(await page.evaluate(() => window.ModsPage.configText())).league, 'leagues/test-league');
    assert.strictEqual(await page.inputValue('#md-home'), 'TB', 'the team with a centre ice is home');
    // the crest tiles now hold the picture's places
    const crest = await page.evaluate(async () => {
      const S = window.ModsPage.state, p = await window.ModsPage.picture('forward', []);
      const base = await (async () => { S.useLeague = false; const q = await window.ModsPage.picture('forward', []); S.useLeague = true; return q; })();
      let diff = 0; for (let i = 0; i < p.rgba.length; i += 4) if (p.rgba[i] !== base.rgba[i] || p.rgba[i + 1] !== base.rgba[i + 1] || p.rgba[i + 2] !== base.rgba[i + 2]) diff++;
      return diff;
    });
    assert.ok(crest > 200, 'the centre ice changed ' + crest + ' pixels');
    // Turned as arena: the build reads art/ice/turned/TEAM.png where the set has one
    fs.mkdirSync(path.join(dir, 'art', 'ice', 'turned'));
    fs.writeFileSync(path.join(dir, 'art', 'ice', 'turned', 'TB.png'), indexedPng(48, 32, (x, y) => (y >= 4 && y < 28 && x >= 12 && x < 36 ? 15 : 0)));
    await page.setInputFiles('#md-league-dir', dir);
    await page.waitForFunction(() => window.ModsPage.state.league && window.ModsPage.state.league.files['art/ice/turned/TB.png']);
    const turned = await page.evaluate(async () => {
      const MP = window.ModsPage, S = MP.state, px = async () => { const p = await MP.picture('forward', ['expansion']); return Array.from(p.rgba); };
      S.picks = new Set(['expansion']); S.settings = {}; const up = await px();
      S.settings = { LEAGUE_CREST: 'turned' }; const tu = await px();
      let d = 0; for (let i = 0; i < up.length; i++) if (up[i] !== tu[i]) d++;
      S.picks = new Set(); S.settings = {}; return d;
    });
    assert.ok(turned > 100, 'the turned crest is drawn (' + turned + ' bytes differ)');
    // the look mods, drawn by the build's code: white ice changes the ice; arenas adds the whole rink + 3 arena rinks
    await page.waitForFunction(() => !!window.NhlRinkArt);
    const iceAt = () => page.evaluate(async (mods) => { const p = await window.ModsPage.picture('forward', mods); const o = (100 * p.width + 100) * 4; return [...p.rgba.subarray(o, o + 3)]; }, ['ice-white']);
    const cart = await page.evaluate(async () => { const p = await window.ModsPage.picture('forward', []); const o = (100 * p.width + 100) * 4; return [...p.rgba.subarray(o, o + 3)]; });
    assert.notDeepStrictEqual(await iceAt(), cart, 'white ice');
    await show('ice-white'); await page.check('[data-mod="ice-white"]'); await show('arenas'); await page.check('[data-mod="arenas"]');
    await page.waitForFunction(() => document.querySelectorAll('#md-pics canvas').length === 6);
    assert.match(await page.textContent('#md-pics'), /Boston Garden.*Buffalo.*Chicago Stadium/);
    // the cartridge's league again: expansion off, the league's colours gone from the picture
    await page.selectOption('#md-leaguepick', ''); await show('expansion');
    assert.strictEqual(await page.isChecked('[data-mod="expansion"]'), false);
    assert.strictEqual(await page.evaluate(() => window.ModsPage.state.useLeague), false);
    await page.selectOption('#md-leaguepick', 'folder');
    assert.strictEqual(await page.isChecked('[data-mod="expansion"]'), true);
    // the NHL 92 score box: its two logos made by the build's own code (lib/score-box92.js), the league's and the cartridge's
    await show('scorebox92'); await page.check('[data-mod="scorebox92"]');
    await page.waitForFunction(() => /NHL 92 score box/.test(document.getElementById('md-pics').textContent));
    const box = await page.evaluate(async () => {
      const MP = window.ModsPage, S = MP.state, lit = (p) => { let n = 0; for (let y = 8; y < 24; y++) for (let x = 8; x < 56; x++) { const o = (y * 64 + x) * 4; if (p.rgba[o] || p.rgba[o + 1] || p.rgba[o + 2]) n++; } return n; };
      const a = await MP.scoreBox(); S.useLeague = false; const b = await MP.scoreBox(), c = await MP.scoreBox(true); S.useLeague = true;
      const diff = b && c ? b.rgba.filter((v, i) => v !== c.rgba[i]).length : -1;
      return [a && lit(a), b && lit(b), b && b.away + '@' + b.home, c && lit(c), diff];
    });
    assert.ok(box[0] > 100 && box[1] > 100, 'the score box logos are drawn ' + box);
    assert.strictEqual(box[2], 'LA@MTL');
    assert.ok(box[3] > 100 && box[4] > 0, 'scorebox92colours: the logos drawn in their own colours ' + box);
    // before and after beside the mod under the mouse, and under the keyboard (Tab)
    await show('rink-solid'); await page.hover('.md-mod:has([data-mod="rink-solid"])');
    // (a pop-up beside the mouse, the right pane's picks left as they are; Abdul 2026-12-12)
    await page.waitForFunction(() => !document.getElementById('md-pop').hidden && document.querySelectorAll('#md-pop canvas, #md-pop img').length === 2);
    assert.match(await page.textContent('#md-pop'), /Solid rink lines[\s\S]*Before \(the cartridge[\s\S]*After/);
    assert.strictEqual(await page.isHidden('#md-hover'), true, 'the right pane keeps the picks');
    await page.mouse.move(5, 5);
    await page.waitForFunction(() => document.getElementById('md-pop').hidden);
    await show('season'); await page.focus('[data-row="season"] .md-modtext');
    await page.waitForFunction(() => /Season mode/.test(document.getElementById('md-pop').textContent));
    assert.match(await page.textContent('#md-pop'), /No pictures of this mod here/);
    await page.keyboard.press('Escape');
    assert.strictEqual(await page.isHidden('#md-pop'), true);
    // a click pins the mod in the right pane
    await page.click('[data-row="season"] .md-modtitle');
    await page.waitForFunction(() => !document.getElementById('md-hover').hidden && /Season mode/.test(document.getElementById('md-hover').textContent));
    await page.keyboard.press('Escape');
    console.log('mods: rink + centre ice ok');
  } else console.log('mods: rink skipped (no NHL 94 ROM in roms/)');
  if (process.env.NHL_MODS_SHOT) await page.screenshot({ path: process.env.NHL_MODS_SHOT, fullPage: true });
  const problems = page.problems.filter((p) => !OPTIONAL.test(p));
  assert.deepStrictEqual(problems, []);
  console.log('mods: ok');
});
