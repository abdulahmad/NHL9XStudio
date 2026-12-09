/**
 * Browser test: the league editor (jed.html#league, public/league.js). Opens a made-up league (test/league-sample.js),
 * adds a team as a copy and an All-Star team, renames, edits a skater, moves a team out of the cup and sees the rules
 * say so, takes a jersey edit from League jerseys back into colours.csv, and downloads the .zip. With the native port
 * and a ROM in roms/ it also makes a league from the cartridge (New from ... Make). NHL_LEAGUE_SHOT=<png> saves a
 * screenshot.
 *
 *   node test/browser/league.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { withBrowser } = require('./harness');
const { makeLeague } = require('../league-sample');

const OPTIONAL = /Failed to load resource.*(\/api\/|404)/;

withBrowser('league', async ({ url, newPage }) => {
  const page = await newPage(1500);
  await page.goto(url + 'jed.html#league');
  assert.strictEqual(await page.getAttribute('#tab-league', 'aria-selected'), 'true');
  assert.strictEqual(await page.isVisible('#league-main'), true);
  assert.strictEqual(await page.isVisible('main.jed-main'), false);
  assert.strictEqual(await page.isVisible('#jed-actions'), false, 'the PC file buttons belong to the PC tabs');

  // open: the folder input (a browser without the folder picker)
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'league-')), 'test-league');
  fs.mkdirSync(dir);
  for (const [name, text] of Object.entries(makeLeague())) fs.writeFileSync(path.join(dir, name), text, 'latin1');
  await page.setInputFiles('#lg-folder', dir);
  await page.waitForSelector('.lg-item');
  assert.strictEqual(await page.locator('.lg-item').count(), 20);
  assert.match(await page.textContent('#lg-count'), /20 teams · 18 cup · 2 All-Star/);
  await page.waitForFunction(() => /all kept/.test(document.getElementById('lg-rules-sum').textContent));

  // add a team as a copy of the selected one
  await page.click('.lg-item[data-abbr="TB"]');
  await page.click('#lg-add');
  await page.fill('#lg-add-abbr', 'SEA'); await page.fill('#lg-add-city', 'Seattle'); await page.fill('#lg-add-nick', 'Kraken');
  assert.strictEqual(await page.inputValue('#lg-add-from'), 'TB');
  await page.click('#lg-addform button[type="submit"]');
  await page.waitForSelector('.lg-item[data-abbr="SEA"][aria-selected="true"]');
  assert.match(await page.textContent('#lg-count'), /21 teams · 19 cup/);
  // an All-Star team (copy of ASE by default)
  await page.click('#lg-add-as');
  assert.strictEqual(await page.inputValue('#lg-add-from'), 'ASE');
  await page.fill('#lg-add-abbr', 'AS3');
  await page.click('#lg-addform button[type="submit"]');
  await page.waitForSelector('.lg-item[data-abbr="AS3"]');
  assert.match(await page.textContent('#lg-count'), /3 All-Star/);

  // rename SEA on the Team pane
  await page.click('.lg-item[data-abbr="SEA"]');
  await page.fill('[data-field="team"]', 'KRA'); await page.press('[data-field="team"]', 'Tab');
  await page.waitForSelector('.lg-item[data-abbr="KRA"]');
  // a skater's speed
  await page.click('[data-lgtab="players"]');
  await page.fill('table[data-file="players.csv"] tr:first-child input[data-cell="speed"]', '15');
  await page.press('table[data-file="players.csv"] tr:first-child input[data-cell="speed"]', 'Tab');
  const speed = await page.evaluate(() => NhlLeague.people(JedLeague.state.L, 'players.csv', 'KRA')[0].speed);
  assert.strictEqual(speed, '15');
  // his overall follows his ratings (worked out as the card does)
  const ovr = await page.evaluate(() => NhlLeague.overall(NhlLeague.people(JedLeague.state.L, 'players.csv', 'KRA')[0], false));
  assert.strictEqual(await page.textContent('table[data-file="players.csv"] tbody tr:first-child .lg-ovr'), String(ovr));
  // a skin tone (skin.csv), shown in its colour
  await page.selectOption('table[data-file="players.csv"] tbody tr:nth-child(2) select[data-skin]', '3');
  await page.waitForFunction(() => /,3\n/.test(NhlLeague.files(JedLeague.state.L)['skin.csv'] || ''));
  await page.selectOption('table[data-file="players.csv"] tbody tr:nth-child(4) select[data-skin]', '4');
  await page.waitForFunction(() => NhlLeague.skinTones(JedLeague.state.L, 'KRA').length === 2);
  assert.strictEqual(await page.inputValue('table[data-file="players.csv"] tbody tr:nth-child(2) select[data-skin]'), '3');
  if (process.env.NHL_SKIN_SHOT) await page.screenshot({ path: process.env.NHL_SKIN_SHOT, clip: { x: 0, y: 0, width: 1500, height: 520 } });
  // Lines: NHL 95 PC's line editor, one page. A jersey then a player, a player then a jersey, drag and drop, right-click empties,
  // the card follows the pointer, the list shows each player's overall
  await page.click('[data-lgtab="lines"]');
  await page.waitForSelector('.ln95-j[data-ln="F2"][data-ls="C"]');
  assert.strictEqual(await page.locator('.ln95-j').count(), 3 * 4 + 2 * 3 + 5 * 5 + 1 + 3, 'every slot of the 95 screen');
  const sk = await page.evaluate(() => NhlLeague.people(JedLeague.state.L, 'players.csv', 'KRA').map((p) => [p.number, NhlLeague.overall(p, false)]));
  assert.strictEqual(await page.textContent('.ln95-p[data-pnum="' + sk[0][0] + '"] .ov'), String(sk[0][1]));
  const lineOf = (ln, ls) => page.evaluate(([l, s]) => String(NhlLeague.linesOf(JedLeague.state.L, 'KRA').rows[l][s] || ''), [ln, ls]);
  await page.dispatchEvent('.ln95-j[data-ln="F2"][data-ls="C"]', 'click');
  await page.waitForSelector('.ln95-j.sel[data-ln="F2"][data-ls="C"]');
  await page.dispatchEvent('.ln95-p[data-pnum="' + sk[0][0] + '"]', 'click');
  await page.waitForSelector('.ln95-j[data-ln="F2"][data-ls="C"][data-pnum="' + sk[0][0] + '"]');
  assert.strictEqual(await lineOf('F2', 'C'), sk[0][0]);
  assert.match(await page.evaluate(() => NhlLeague.files(JedLeague.state.L)['lines.csv']), /\nKRA,F1,/, 'written as today\'s rows');
  await page.dispatchEvent('.ln95-p[data-pnum="' + sk[1][0] + '"]', 'click');
  await page.dispatchEvent('.ln95-j[data-ln="PP1"][data-ls="RD"]', 'click');
  await page.waitForSelector('.ln95-j[data-ln="PP1"][data-ls="RD"][data-pnum="' + sk[1][0] + '"]');
  // (clicks sent to the element: the pane re-renders as the rules run, which moves things under a pointer between its move and its click)
  // (drag and drop as the browser sends it: the board and the list need not both be on screen)
  await page.evaluate(([from, to]) => {
    const dt = new DataTransfer(), src = document.querySelector(from), dst = document.querySelector(to);
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, ['.ln95-p[data-pnum="' + sk[2][0] + '"]', '.ln95-j[data-ln="F4"][data-ls="LW"]']);
  await page.waitForSelector('.ln95-j[data-ln="F4"][data-ls="LW"][data-pnum="' + sk[2][0] + '"]');
  await page.dispatchEvent('.ln95-j[data-ln="F4"][data-ls="LW"]', 'contextmenu');
  await page.waitForSelector('.ln95-j.empty[data-ln="F4"][data-ls="LW"]');
  const gn = await page.evaluate(() => NhlLeague.people(JedLeague.state.L, 'goalies.csv', 'KRA').slice(-1)[0].number);
  await page.dispatchEvent('.ln95-j[data-ln="G*"]', 'click'); await page.dispatchEvent('.ln95-p[data-pnum="' + gn + '"]', 'click');
  await page.waitForSelector('.ln95-j[data-ln="G*"][data-pnum="' + gn + '"]');
  for (const l of ['F1', 'F2']) assert.strictEqual(await lineOf(l, 'G'), gn, l + ' takes the goaltender');
  // Undo takes back one change at a time (the goaltender, then the emptied slot); Reset to saved goes back to the file as opened
  await page.dispatchEvent('[data-lnundo]', 'click');
  await page.waitForFunction((g) => !document.querySelector('.ln95-j[data-ln="G*"][data-pnum="' + g + '"]'), gn);
  await page.dispatchEvent('[data-lnundo]', 'click');
  await page.waitForSelector('.ln95-j[data-ln="F4"][data-ls="LW"][data-pnum="' + sk[2][0] + '"]');
  await page.dispatchEvent('[data-lnreset]', 'click');
  await page.waitForFunction(() => { const L = JedLeague.state.L, f = NhlLeague.files(L)['lines.csv'], o = L.raw.get('lines.csv'); return !L.dirty.has('lines.csv') && f === o; });
  await page.waitForSelector('[data-makelines]');   // (this league's file had no KRA lines)
  await page.dispatchEvent('[data-lnundo]', 'click');   // (the reset itself can be taken back)
  await page.waitForSelector('.ln95-j[data-ln="F4"][data-ls="LW"][data-pnum="' + sk[2][0] + '"]');
  // the jersey list has no match-up screen colours; a drag shows the player's jersey
  assert.ok(!(await page.$$eval('[data-lnjersey] option', (o) => o.map((x) => x.textContent))).some((j) => /^matchup/i.test(j)), 'no matchup rows');
  const dragSrc = await page.evaluate((n) => {
    const src = document.querySelector('.ln95-p[data-pnum="' + n + '"]');
    src.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    const img = document.getElementById('ln95-dragimg'); return img && img.getAttribute('src');
  }, sk[0][0]);
  assert.match(dragSrc || '', /^data:image\/png/, 'the drag picture is the jersey');
  await page.dispatchEvent('.ln95-p[data-pnum="' + sk[0][0] + '"]', 'mouseover');
  await page.waitForFunction((n) => [...document.querySelectorAll('.ln95-card')].every((c) => /Line 2 C/.test(c.textContent) && c.textContent.includes(n)), sk[0][1] + 'OVR');
  if (process.env.NHL_LINES_SHOT) await page.screenshot({ path: process.env.NHL_LINES_SHOT, fullPage: true });

  // Auto: the team rating from its players, then all its ratings, then every team's
  await page.click('[data-lgtab="team"]');
  await page.fill('[data-field="rating"]', '1'); await page.press('[data-field="rating"]', 'Tab');
  await page.click('[data-auto="rating"]');
  const tr = await page.evaluate(() => NhlLeague.teamRating(JedLeague.state.L, 'KRA'));
  assert.strictEqual(await page.inputValue('[data-field="rating"]'), String(tr));
  await page.click('[data-autoall]');
  assert.match(await page.textContent('#jed-status'), /KRA: /);
  await page.click('[data-lgtab="league"]');
  await page.click('[data-autoleague]');
  const left = await page.evaluate(() => NhlLeague.teams(JedLeague.state.L).filter((t) => Object.keys(NhlLeague.applyAuto(JedLeague.state.L, t.abbr)).length).length);
  assert.strictEqual(left, 0, 'every team\'s ratings worked out');

  // out of the cup twice: 17 cup teams breaks a rule, and the report says where
  for (const t of ['KRA', 'TA']) { await page.click('.lg-item[data-abbr="' + t + '"]'); await page.click('#lg-cup'); }
  await page.waitForFunction(() => /broken/.test(document.getElementById('lg-rules-sum').textContent));
  assert.match(await page.textContent('#lg-report'), /playoff_teams: 17/);
  await page.click('.lg-item[data-abbr="TA"]'); await page.click('#lg-cup');
  await page.waitForFunction(() => /all kept/.test(document.getElementById('lg-rules-sum').textContent));
  // a spreadsheet's harm: a rating of 16 and a city in curly quotes; Fix all mends both, the rules then pass
  await page.evaluate(() => { const L = JedLeague.state.L; NhlLeague.setCell(L, 'players.csv', 0, 'speed', '16'); NhlLeague.setField(L, 'TB', 'city', 'City \u2019Two'); JedLeague.runRules(); });
  await page.waitForSelector('.lg-fixes [data-fix="ratings"]');
  assert.match(await page.textContent('.lg-fixes'), /Letters the games can't show[\s\S]*Ratings out of range/);
  await page.click('[data-fixall]');
  await page.waitForFunction(() => !document.querySelector('.lg-fixes') && /all kept/.test(document.getElementById('lg-rules-sum').textContent));
  assert.match(await page.textContent('#jed-status'), /Fixed: /);
  assert.strictEqual(await page.evaluate(() => NhlLeague.field(JedLeague.state.L, 'TB', 'city')), "City 'Two");
  // every rule is checked for all three places at once: the All-Star teams right after the cup teams are fine for a
  // cartridge; the season mod's files are missing (tagged Season mod, with a button to make them)
  assert.match(await page.textContent('.lg-wheres'), /Native port ✓\s*Cartridge \(ROM\) ✓\s*Season mod \d+ broken/);
  assert.match(await page.textContent('#lg-report'), /Season mod\s*divisions\.csv/);
  assert.strictEqual(await page.isVisible('[data-makeseason]'), true);
  // unsaved: the tab's dot, Save all's count, the pane's Save bar (the edits since opening: teams, players, ...)
  assert.match(await page.getAttribute('[data-lgtab="players"]', 'class') || '', /lg-dirty/);
  assert.match(await page.textContent('#lg-save'), /Save all\s*\d+/);
  await page.click('[data-lgtab="players"]');
  assert.match(await page.textContent('.lg-savebar'), /Not saved: .*players\.csv[\s\S]*Save Skaters/);
  await page.click('[data-lgtab="team"]');
  // the side panels fold to a rail and peek open on hover
  await page.click('.lg-fold[data-fold="left"]');
  assert.match(await page.getAttribute('#league-main', 'class'), /lg-fold-left/);
  assert.strictEqual(await page.isVisible('#lg-list'), false);
  await page.hover('#lg-left .lg-rail');
  await page.waitForSelector('#lg-left.lg-peek');
  assert.strictEqual(await page.isVisible('#lg-list'), true);
  await page.click('#lg-left .lg-fold');
  assert.doesNotMatch(await page.getAttribute('#league-main', 'class'), /lg-fold-left/);
  // the Lines page folds the rules itself (it needs the room): they still peek on hover, and their button pops them out
  await page.click('[data-lgtab="lines"]');
  await page.waitForFunction(() => document.getElementById('league-main').classList.contains('lg-fold-right'));
  await page.hover('#lg-right .lg-rail');
  await page.waitForSelector('#lg-right.lg-peek');
  await page.click('#lg-right .lg-fold');
  await page.mouse.move(400, 400); await page.waitForTimeout(500);
  assert.ok(await page.$('#lg-right.lg-peek'), 'popped out: stays open with the pointer gone');
  await page.click('#lg-right .lg-fold');
  await page.mouse.move(400, 400); await page.waitForTimeout(500);
  assert.ok(!(await page.$('#lg-right.lg-peek')), 'put away again');
  await page.click('[data-lgtab="team"]');

  // jerseys: League jerseys has this league alone; an edit there comes back into colours.csv
  await page.click('.lg-item[data-abbr="TB"]');
  await page.click('[data-lgtab="jerseys"]');   // (the full jersey editor, TB's jersey first)
  assert.strictEqual(await page.isVisible('#rset-back'), true);
  assert.strictEqual(await page.isVisible('#rset-pc2gen-all'), true);
  assert.strictEqual(await page.isVisible('#rset-main'), true);
  assert.strictEqual(await page.isVisible('#league-main'), false);
  const entry = await page.evaluate(() => { const T = JedRosterSets.state; return [T.entries.length, T.entry, T.classic.length]; });
  assert.strictEqual(entry[0], 44, 'the league\'s jerseys alone: 22 teams x home and away');
  assert.match(entry[1], /TB home/);
  assert.strictEqual(entry[2], 0, 'no built-in seasons mixed in');
  assert.strictEqual(await page.isVisible('#rset-save'), true, 'the jersey editor has its own Save');
  assert.strictEqual(await page.isVisible('#rset-outbox'), false, 'no jersey fixes import / export for a league');
  await page.evaluate(() => { const T = JedRosterSets.state, e = T.entries.find((x) => x.id === T.entry); T.edits.set(e.id, { pc: null, gen: Array(16).fill(0x0E00) }); });
  await page.click('#rset-back');
  await page.waitForFunction(() => /TB,home,0E00 0E00/.test(NhlLeague.files(JedLeague.state.L)['colours.csv']));
  assert.match(await page.textContent('#jed-status'), /1 jersey/);

  // PC-style jerseys on the cartridge: the Mods (ROM) tab picks the ROM's templates (option B's mods: 2 base templates,
  // 12 in the SSF2 banks) and keeps the plan; then a jersey without a base template of its own falls back to one (Jerseys)
  // the sample league has no PC jerseys: give its teams the fit test's made-up ones (24 jerseys, team by team)
  const pcRows = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'pcs-fit', 'pcjerseys.csv'), 'utf8').trim().split('\n').slice(1)
    .map((l) => l.split(',')).map(([, jersey, , colours]) => ({ jersey, pc: colours.split(' ').map((h) => [0, 2, 4].map((k) => parseInt(h.slice(k, k + 2), 16))) }));
  await page.evaluate((rows) => {
    const L = JedLeague.state.L, teams = NhlLeague.teams(L);
    rows.forEach((r, i) => { const t = teams[Math.floor(i / 2)]; if (t) NhlLeague.setJersey(L, t.abbr, r.jersey, { pc: r.pc }); });
  }, pcRows);
  await page.click('[data-lgtab="pcs"]');
  await page.waitForSelector('[data-pcs-keep]', { timeout: 60000 });
  await page.waitForFunction(() => window.NhlPcsPicker && window.NhlPcsPreviewSprites, { timeout: 60000 });
  const canvasW = await page.evaluate(() => {
    const cv = document.querySelector('.pcs-row canvas[data-look]');
    return cv ? cv.width : 0;
  });
  assert.ok(canvasW > 8, 'Mods (ROM) fallback previews use bundled sprite sheets, not swatches only');
  assert.match(await page.textContent('#lg-pane'), /2 base \+ 12 SSF2 templates/);
  await page.click('[data-pcs-keep]');
  await page.waitForFunction(() => NhlLeague.baseTemplates(JedLeague.state.L).length === 2);
  // the ROM's set-up is the league's: rosters.ini rom_* once kept; picking a base set leaves the mod groups as they were
  await page.click('[data-pcs-roomkeep]');
  await page.waitForFunction(() => /rom_mods = .*pcsprites/.test(NhlLeague.files(JedLeague.state.L)['rosters.ini']) && /rom_size = 10/.test(NhlLeague.files(JedLeague.state.L)['rosters.ini']));
  assert.strictEqual(await page.locator('details.pcs-group[open]').count(), 0);
  if (await page.locator('[data-pcs-set]').count() > 1) await page.locator('[data-pcs-set]').nth(1).click();
  assert.strictEqual(await page.locator('details.pcs-group[open]').count(), 0, 'Base sets does not open the mods');
  const plan = await page.evaluate(() => ({ tpl: NhlLeague.files(JedLeague.state.L)['pcsprites-templates.csv'], picks: NhlLeague.files(JedLeague.state.L)['pcsprites.csv'] || '' }));
  assert.match(plan.tpl, /^template,bank,jerseys\n/);
  assert.match(plan.tpl, /,8,/, 'an SSF2 template in bank 8');
  // a fallback picked on the tab: the first row's other option
  await page.click('[data-pcs-tier="base"]');
  if (await page.isChecked('[data-pcs-far]')) await page.uncheck('[data-pcs-far]');   // every fallback, not only the far ones
  await page.locator('.pcs-row').first().locator('.pcs-opt:not(.on)').first().click();
  await page.waitForSelector('[data-pcs-unpick]');
  const base = await page.evaluate(() => NhlLeague.baseTemplates(JedLeague.state.L));
  const tb = await page.evaluate((base) => (base.some((b) => /^TB away$/i.test(b)) ? null : 'TB away'), base);
  await page.click('.lg-item[data-abbr="TB"]');
  await page.click('[data-lgtab="jerseys"]');
  await page.evaluate(() => { const T = JedRosterSets.state; T.entry = T.entries.find((x) => /TB away/.test(x.id)).id; document.querySelector('#rset-list [data-id="' + T.entry + '"]').click(); });
  assert.ok(tb === null || tb, 'TB away');
  assert.strictEqual(await page.locator('#rset-league-extra [data-rfallback]').count(), 0, 'the fallback is picked on Mods (ROM), not here');
  // the jersey's name (colours.csv name: the ROM's jersey pick shows it), at most 23 letters
  await page.fill('#rset-league-extra [data-rjname]', 'Hometown Remix, Reverse Retro');
  await page.press('#rset-league-extra [data-rjname]', 'Tab');
  await page.waitForFunction(() => /\nTB,away,[0-9A-F ]+,Hometown Remix Reverse\n/.test(NhlLeague.files(JedLeague.state.L)['colours.csv']));
  assert.match(await page.textContent('#jed-status'), /TB away: named Hometown Remix Reverse/);
  if (process.env.NHL_LEAGUE_SHOT3) await page.screenshot({ path: process.env.NHL_LEAGUE_SHOT3 });
  // PC -> Genesis for every jersey: one click, then back to the league
  await page.click('#rset-pc2gen-all');
  assert.match(await page.textContent('#jed-status'), /jerseys: Genesis colours made from the PC ones|No jersey has both/);
  await page.click('#rset-back');

  // centre ice: one logo makes Cartridge in the home colours; one arena picture makes Realistic + arena text
  {
    const LA = require('../../lib/league-art');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-'));
    const pic = (w, h, f) => { const px = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(f(x, y), (y * w + x) * 4); return Buffer.from(LA.encodePngRgba(w, h, px)); };
    fs.writeFileSync(path.join(tmp, 'logo.png'), pic(60, 40, (x, y) => (x > 5 && x < 55 && y > 5 && y < 35 ? [200, 20, 30, 255] : [0, 0, 0, 0])));
    fs.writeFileSync(path.join(tmp, 'arena.png'), pic(120, 120, (x, y) => ((x - 60) ** 2 + (y - 60) ** 2 < 900 ? [20, 40, 160, 255] : [250, 250, 250, 255])));
    await page.click('[data-lgtab="ice"]');
    assert.match(await page.textContent('#lg-pane'), /Realistic \+ arena text/);
    for (const [kind, file] of [['logo', 'logo.png'], ['arena', 'arena.png']]) {
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-icemake="' + kind + '"]')]);
      await chooser.setFiles(path.join(tmp, file));
      await page.waitForFunction((k) => NhlLeague.files(JedLeague.state.L)[k === 'logo' ? 'art/ice/TB.png' : 'art/ice/rgba/TB.png'], kind);
    }
    const made = await page.evaluate(() => { const f = NhlLeague.files(JedLeague.state.L); return ['art/ice/TB.png', 'art/logos/crest/TB.png', 'art/ice/rgba/TB.png'].map((k) => f[k] && [f[k][25], f[k].length > 100]); });
    assert.deepStrictEqual(made, [[3, true], [6, true], [6, true]], 'Cartridge indexed, logo and Realistic in full colour');
    assert.strictEqual(await page.locator('.lg-ice:not(.off)').count() >= 3, true);
    // the home jersey's colours change on the jersey editor: Cartridge is made again from the kept logo, in the new colours
    const before = await page.evaluate(() => Array.from(NhlLeague.files(JedLeague.state.L)['art/ice/TB.png']).join());
    await page.click('[data-lgtab="jerseys"]');
    await page.evaluate(() => { const T = JedRosterSets.state, e = T.entries.find((x) => /TB home/.test(x.id)); const g = Array(16).fill(0x0000); g[2] = 0x000E; g[5] = 0x0E00; T.edits.set(e.id, { pc: null, gen: g }); });
    await page.click('#rset-back');
    await page.waitForFunction((b) => Array.from(NhlLeague.files(JedLeague.state.L)['art/ice/TB.png']).join() !== b, before);
    assert.match(await page.textContent('#jed-status'), /Centre ice \(Cartridge\) made again/);
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // a player's photo: one picture makes the grey, Genesis colour, full colour (game size) and master, the same pixels as the port's photo maker
  {
    const LA = require('../../lib/league-art'), NP = require('../../lib/photoderive');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'photo-'));
    const W = 70, H = 90, px = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.set([(x * 3) & 255, (y * 2) & 255, (x * y) & 255, Math.hypot(x - 35, y - 40) < 30 ? 255 : 0], (y * W + x) * 4);
    fs.writeFileSync(path.join(tmp, 'head.png'), Buffer.from(LA.encodePngRgba(W, H, px)));
    await page.click('.lg-item[data-abbr="TB"]');
    await page.click('[data-lgtab="photos"]');
    await page.waitForSelector('tr[data-num] [data-photo]:not([disabled])');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('tr[data-num] [data-photo] >> nth=0')]);
    await chooser.setFiles(path.join(tmp, 'head.png'));
    await page.waitForFunction(() => NhlLeague.pictures(JedLeague.state.L, 'TB').some((p) => /^[A-Za-z]/.test(p.picture) && NhlLeague.files(JedLeague.state.L)['art/photos/full/' + p.picture + '.png']));
    const got = await page.evaluate(() => { const L = JedLeague.state.L, n = NhlLeague.pictures(L, 'TB').find((p) => NhlLeague.files(L)['art/photos/full/' + p.picture + '.png']).picture, f = NhlLeague.files(L);
      return ['art/photos/full/', 'art/photos/colour/', 'art/photos/', 'art/photos/cart/', 'art/photos/full48/'].map((d) => Array.from(f[d + n + '.png'])).concat([n]); });
    // (the backdrop's seed: the player's id for a P1234567 name, else a number from the name, as public/league.js)
    const seed = NP.seedOf(got[5]);
    const full = NP.importPicture({ w: W, h: H, rgba: px }, null, seed), d = NP.derive(full, NP.FULL, seed);
    const pix = (b) => Buffer.from(NP.readPng(Buffer.from(b)).rgba).toString('hex');
    const rgba = (rgb) => { const o = Buffer.alloc(rgb.length / 3 * 4); for (let i = 0; i < rgb.length / 3; i++) { o[4 * i] = rgb[3 * i]; o[4 * i + 1] = rgb[3 * i + 1]; o[4 * i + 2] = rgb[3 * i + 2]; o[4 * i + 3] = 255; } return o.toString('hex'); };
    assert.strictEqual(pix(got[0]), rgba(full), 'full colour: the port\'s pixels');
    assert.strictEqual(pix(got[1]), pix(d.colour), 'Genesis colour: the port\'s pixels');
    assert.strictEqual(pix(got[2]), pix(d.grey), 'grey: the port\'s pixels');
    assert.strictEqual(pix(got[3]), pix(d.cart), 'cartridge colour: the port\'s pixels');
    assert.strictEqual(pix(got[4]), pix(d.full48), 'full colour at the game\'s size: the port\'s pixels');
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // divisions and a schedule (18 cup teams: no cartridge season, but the port's files and the generator take any count)
  await page.click('[data-lgtab="divisions"]');
  await page.click('[data-divfill]');
  assert.strictEqual(await page.locator('.lg-divrow').count(), 18, 'the cup teams, each in a division');
  await page.selectOption('.lg-divrow select >> nth=0', 'Metropolitan');
  await page.click('[data-lgtab="schedule"]');
  await page.click('[data-genform] button[type="submit"]');
  await page.waitForFunction(() => NhlLeague.games(JedLeague.state.L).length > 100);
  assert.match(await page.textContent('#lg-pane'), /games, \d{4}-10-07 to/);
  await page.selectOption('[data-schedfilter]', 'TB');
  const tbGames = await page.locator('.lg-games tr').count();
  assert.ok(tbGames > 20, 'TB\'s games only: ' + tbGames);
  await page.click('.lg-games tr:first-child [data-delgame]');
  assert.strictEqual(await page.locator('.lg-games tr').count(), tbGames - 1);
  await page.click('[data-lgtab="playoffs"]');
  await page.click('[data-adddraw]');
  assert.strictEqual(await page.locator('.lg-draw select').count(), 16);
  await page.click('[data-dropdraws]');
  assert.strictEqual(await page.locator('.lg-draw').count(), 0);

  // download the .zip and read it back
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#lg-zipout')]);
  const zip = fs.readFileSync(await dl.path());
  const back = await page.evaluate(async (bytes) => { const f = await JedLeague.unzip(new Uint8Array(bytes).buffer); return [Object.keys(f).sort(), f['Test League/teams.csv'] || f[Object.keys(f).find((k) => k.endsWith('teams.csv'))]]; }, [...zip]);
  assert.ok(back[0].every((k) => /^[^/]+\/(rosters\.ini|[a-z-]+\.csv|art\/[a-z0-9/]+\/[A-Za-z0-9]+\.png)$/.test(k)), back[0].join(' '));
  assert.ok(back[0].some((k) => k.endsWith('/schedule.csv')) && back[0].some((k) => k.endsWith('/divisions.csv')));
  assert.match(back[1], /\nKRA,Seattle,Kraken,/);

  // the zip download counts as saved
  assert.doesNotMatch(await page.textContent('#lg-save'), /\d/);

  // Open → ROM…: the league maker as WebAssembly on the user's ROM; a ROM it cannot read is refused with the reason
  {
    const p2 = await newPage(1500);
    await p2.goto(url + 'jed.html#league');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rom-'));
    fs.writeFileSync(path.join(tmp, 'not94.bin'), Buffer.alloc(0x80000));
    const openRom = async (file) => {
      await p2.click('#lg-open-btn');
      assert.strictEqual(await p2.isVisible('#lg-open-menu'), true);
      const [ch] = await Promise.all([p2.waitForEvent('filechooser'), p2.click('#lg-open-rom')]);
      await ch.setFiles(file);
    };
    await openRom(path.join(tmp, 'not94.bin'));
    await p2.waitForSelector('dialog.lg-dialog');
    assert.match(await p2.textContent('dialog.lg-dialog'), /Can't open not94\.bin[\s\S]*not an NHL hockey ROM/);
    await p2.click('dialog.lg-dialog button');
    const rom = path.join(__dirname, '..', '..', 'roms', 'nhl94.bin');
    if (fs.existsSync(rom)) {
      await openRom(rom);   // (the original cartridge: its league at once)
      await p2.waitForFunction(() => /from the cartridge/.test(document.getElementById('lg-name').textContent), null, { timeout: 60000 });
      assert.strictEqual(await p2.locator('.lg-item').count(), 28);
      assert.match(await p2.textContent('#lg-artstate'), /Cartridge art only/);
      assert.match(await p2.textContent('#lg-quality'), /Made from a ROM/);
      // NHL 94's other rosters: the original ROM is kept, so no picker
      await p2.click('#lg-open-btn');
      await p2.click('[data-lgfrom="sega-cd"]');
      await p2.waitForFunction(() => /opened from NHL 94 Sega CD/.test(document.getElementById('jed-status').textContent), null, { timeout: 60000 });
      // another game's ROM: NHL 95 (when there)
      const r95 = path.join(__dirname, '..', '..', 'roms', 'nhl95.bin');
      if (fs.existsSync(r95)) {
        await openRom(r95);
        await p2.waitForFunction(() => JedLeague.state.L && JedLeague.state.L.root === 'nhl95', null, { timeout: 60000 });
      }
      // a ROM built with a league (NHL_LEAGUE_ROM=<file>, e.g. one the ROM mods build made): opened again as that league
      if (process.env.NHL_LEAGUE_ROM) {
        await openRom(process.env.NHL_LEAGUE_ROM);
        await p2.waitForFunction((n) => JedLeague.state.L && JedLeague.state.L.root === n, path.basename(process.env.NHL_LEAGUE_ROM).replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9 _-]+/g, '-'), { timeout: 60000 });
        console.log('league: a mod-built ROM opened again: ' + await p2.textContent('#lg-name') + ' (' + await p2.locator('.lg-item').count() + ' teams)');
      }
      // a league folder after a ROM: nothing of the ROM's rules stays
      await p2.setInputFiles('#lg-folder', dir);
      await p2.waitForFunction(() => /Test League/.test(document.getElementById('lg-name').textContent));
      assert.doesNotMatch(await p2.textContent('#lg-report'), /from the cartridge|ANH/);
      console.log('league: Open ROM (WebAssembly) ok');
    } else console.log('league: Open ROM: refusal checked (no roms/nhl94.bin to make one)');
    if (process.env.NHL_LEAGUE_SHOT2) await p2.screenshot({ path: process.env.NHL_LEAGUE_SHOT2 });
    assert.deepStrictEqual(p2.problems.filter((p) => !OPTIONAL.test(p)), []);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (process.env.NHL_LEAGUE_SHOT) await page.screenshot({ path: process.env.NHL_LEAGUE_SHOT });
  const problems = page.problems.filter((p) => !OPTIONAL.test(p));
  assert.deepStrictEqual(problems, []);
  console.log('league: ok');
});
