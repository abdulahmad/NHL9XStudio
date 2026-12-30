/**
 * Browser test: the jersey editor's Roster set jerseys tab (public/rjed.js). Opens the NHL 95 PC HOMEPALS / AWAYPALS
 * fixtures and a made-up roster set (test/fixtures/roster-set) twice (the second copy as another season), paints a part,
 * a crest cell and a cartridge colour, and checks the exported jerseyfixes.txt lines, the same jersey's line for the other
 * season, undo, and that an export read back gives the same lines. NHL_RJED_SHOT=<png> saves a screenshot.
 *
 *   node test/browser/rjed.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { withBrowser, ROOT } = require('./harness');

const PJ = path.join(ROOT, 'test', 'fixtures', 'pc-jersey');
const SET = path.join(ROOT, 'test', 'fixtures', 'roster-set');
const fix = (dir, file, name) => ({ name: name || file, mimeType: 'application/octet-stream', buffer: fs.readFileSync(path.join(dir, file)) });
const setFiles = (season) => ['teams.csv', 'colours.csv', 'pcjerseys.csv', 'rosters.ini'].map((n) => {
  const f = fix(SET, n);
  if (season && n === 'rosters.ini') f.buffer = Buffer.from(f.buffer.toString().replace(/2026-27 Test/, season + ' Other').replace('26-27 Test', season + ' Other').replace('order = 1', 'order = 2'));
  return f;
});

withBrowser('rjed', async ({ url, newPage }) => {
  const page = await newPage(1500);
  await page.goto(url + 'jed.html#pc');
  await page.setInputFiles('#jed-files', [fix(PJ, 'HOMEPALS95.BIN', 'HOMEPALS.BIN'), fix(PJ, 'AWAYPALS95.BIN', 'AWAYPALS.BIN')]);
  await page.waitForSelector('#jed-team-list .item');

  // Jerseys tab: Edit PC / Genesis and View PC / Genesis / Both are there (the Genesis side needs the NHL 94 ROM)
  await page.click('[data-jedit="gen"]');
  assert.ok(await page.isVisible('#jedg-pane')); assert.ok(await page.isHidden('#jed-pcpane'));
  assert.match(await page.textContent('#jedg-swatches'), /NHL 94 ROM/);
  await page.click('[data-jview="both"]');
  assert.ok(await page.isVisible('#jedg-figure')); assert.ok(await page.$eval('#jed-stage', (e) => e.classList.contains('view-both')));
  await page.click('[data-jview="pc"]'); await page.click('[data-jedit="pc"]');
  assert.ok(await page.isVisible('#jed-pcpane'));

  await page.click('#tab-rset');
  assert.ok(await page.isVisible('#rset-main'));
  assert.ok(await page.isHidden('main.jed-main'));
  await page.setInputFiles('#rset-folder', SET);
  await page.waitForSelector('#rset-list .item[data-id^="2026-27"]'); // (the built-in seasons can be listed first, from a ROM)
  const SETS = '#rset-list .item:not([data-id^="1992-93"]):not([data-id^="1993-94"])'; // (the built-in seasons too when a ROM is found)
  assert.strictEqual(await page.locator(SETS).count(), 6);
  assert.match(await page.textContent('#rset-list'), /Home \(2026-27\)/);
  assert.strictEqual(await page.locator('#rset-crest .rset-cell').count(), 20);
  assert.match(await page.textContent('#rset-count'), /nothing edited/);
  // Flat is the default paint mode (Abdul 2026-12-11), Flat left of Shaded, the Flat sprite shown from the start
  assert.strictEqual(await page.getAttribute('[data-rpaint="flat"]', 'aria-pressed'), 'true');
  assert.deepStrictEqual(await page.$$eval('[data-rpaint]', (bs) => bs.map((b) => b.dataset.rpaint)), ['flat', 'shaded']);
  assert.strictEqual(await page.isVisible('[data-rview="flat"]'), true);
  // (the edits below paint the shades themselves)
  await page.click('[data-rpaint="shaded"]');

  // AAA alt1: select sleeve stripe B, type red (the whole part, in shades); crest cell 3 = the body; Genesis colour 10 red
  await page.locator('#rset-list .item', { hasText: 'Retro' }).first().click(); // AAA
  await page.locator('.rset-partname', { hasText: 'Sleeve stripe B' }).click({ button: 'right' }); // right-click selects
  await page.fill('#rset-hex', 'FF0000');
  await page.locator('#rset-crest .rset-cell').nth(2).click({ button: 'right' });
  await page.click('#rset-crest-body');
  await page.click('[data-redit="gen"]');
  assert.ok(await page.isVisible('#rset-genpane')); assert.ok(await page.isHidden('#rset-pcpane'));
  await page.locator('#rset-gen .rset-gensw').nth(10).click();
  await page.fill('#rset-hex', 'FF0000');
  let out = await page.inputValue('#rset-out');
  const line = out.split('\n').find((l) => l.startsWith('2026-27 AAA alt1 '));
  assert.ok(line, out);
  assert.match(line, /px\.96=FF0000 px\.97=FF0000 px\.98=FF0000 px\.C2=- gen\.10=000E$/, 'shaded: painting a part writes the exact colour on every shade');
  assert.strictEqual(await page.locator('#rset-list .item.edited').count(), 1);

  // the slider edits the selected colour; a slider drag is one undo step
  await page.fill('#rset-gn', '7'); await page.dispatchEvent('#rset-gn', 'change');
  assert.match(await page.inputValue('#rset-out'), /gen\.10=00EE/);
  await page.click('#rset-undo');
  assert.match(await page.inputValue('#rset-out'), /gen\.10=000E$/m);
  await page.click('#rset-redo');
  assert.match(await page.inputValue('#rset-out'), /gen\.10=00EE/);

  // Click paints: with a colour selected, clicking a Genesis colour selects it (the palette), a part paints it
  await page.click('[data-redit="pc"]');
  await page.locator('.rset-partname', { hasText: 'Helmet' }).click({ button: 'right' });
  await page.fill('#rset-hex', '102030');
  // a left click on another part paints it with the selected colour
  await page.locator('.rset-partname', { hasText: 'Sock' }).first().click();
  assert.match(await page.inputValue('#rset-out'), /2026-27 AAA alt1 .*px\.\w\w=102030/);
  out = await page.inputValue('#rset-out');
  assert.match(out, /px\.BE=102030 px\.BF=102030/, 'shaded: paint writes the exact picked colour on every shade of the part');

  // PC -> Genesis, Genesis -> PC
  await page.click('#rset-pc2gen');
  assert.match(await page.inputValue('#rset-out'), /gen\.(3|4|5|8|9|11|12|13)=/);
  await page.click('#rset-undo');

  // the palette: the jersey's colours; a palette colour changed changes every part painted with it; Flat / 95 PC shading
  assert.ok(await page.locator('#rset-pal button[role="option"]').count() >= 3, 'a palette of the colours in use');
  await page.locator('#rset-pal button[role="option"]').first().click();
  const palHex = await page.inputValue('#rset-hex');
  const zones = await page.evaluate(() => window.JedRosterSets.state.sel.zones.length);
  assert.ok(zones >= 2, 'the most used colour paints several parts');
  await page.fill('#rset-hex', '00FF00');
  out = await page.inputValue('#rset-out');
  assert.ok((out.match(/=00FF00/g) || []).length >= zones, 'every part of that colour is green now: ' + palHex);
  await page.click('#rset-undo');
  await page.click('[data-rstyle="flat"]');
  assert.strictEqual(await page.getAttribute('[data-rstyle="flat"]', 'aria-pressed'), 'true');
  // (each of the body's designs one colour: a zone whose numbers carry more than one design keeps them, Abdul 2026-12-10)
  const flat = await page.evaluate(() => {
    const R = NhlRosterJerseys, S = window.JedRosterSets.state, e = S.entries.find((x) => x.id === S.entry), pc = S.edits.get(e.id).pc;
    const zs = (S.design.get(e.id) || {}).zones || R.zonesFor(pc);
    return zs.filter((z) => z.id.split('~')[0] === 'body').every((z) => z.members.every(([v]) => R.hex6(pc[v - 0x90]) === R.hex6(pc[z.members[0][0] - 0x90])));
  });
  assert.ok(flat, 'flat: every shade of each body design its colour');
  await page.click('#rset-undo');
  await page.click('[data-rview="cart"]'); await page.click('[data-rview="both"]');

  // Paint flat (Abdul 2026-12-09): each part one colour (its medium shade), the shades made from it; switching back and forth
  // and painting a colour then its old one again change nothing
  // (the fixture's body is four unrelated colours, four designs: give it one shaded colour first, a body as the jerseys have)
  await page.locator('.rset-partname', { hasText: 'Body' }).click({ button: 'right' });
  await page.fill('#rset-hex', 'B43C50');
  const out0 = await page.inputValue('#rset-out');
  await page.click('[data-rpaint="flat"]');
  assert.strictEqual(await page.isVisible('[data-rview="flat"]'), true, 'the Flat sprite shows while painting flat');
  assert.match(await page.textContent('#rset-stage'), /Flat/);
  await page.locator('.rset-partname', { hasText: 'Body' }).click({ button: 'right' });
  const bodyFlat = await page.inputValue('#rset-hex');
  const medium = await page.evaluate(() => { const S = window.JedRosterSets.state, e = S.entries.find((x) => x.id === S.entry), pc = S.edits.get(e.id).pc, z = NhlRosterJerseys.zonesFor(pc).find((x) => x.id === 'body'); return NhlRosterJerseys.hex6(NhlRosterJerseys.zoneFlatColour(pc, z).rgb); });
  assert.strictEqual(bodyFlat.toUpperCase(), medium, 'the body\'s flat colour as the rule reads it');
  await page.fill('#rset-hex', '6080A0');
  assert.match(await page.inputValue('#rset-out'), /px\.A6=6080A0/, 'the flat colour is the medium shade');
  assert.match(await page.inputValue('#rset-out'), /px\.A5=7191B2/, 'the light shade made from it (Soft steps, Abdul 2026-12-29: 6.6 Bright points above the medium for this blue at depth 0.75)');
  await page.fill('#rset-hex', bodyFlat);
  assert.strictEqual(await page.inputValue('#rset-out'), out0, 'its old colour again: its shades as they were');
  await page.click('[data-rpaint="shaded"]'); await page.click('[data-rpaint="flat"]'); await page.click('[data-rpaint="shaded"]');
  assert.strictEqual(await page.inputValue('#rset-out'), out0, 'switching changes nothing');
  // a part painted flat, Shaded, then Flat again: still one colour in the palette (Abdul 2026-12-28: each number's own
  // reading of its shade won over its family, and one red came back as four)
  await page.click('[data-rpaint="flat"]');
  await page.locator('.rset-partname', { hasText: 'Body' }).click({ button: 'right' });
  await page.fill('#rset-hex', 'C0271B');
  await page.click('[data-rpaint="shaded"]'); await page.click('[data-rpaint="flat"]');
  const reds = await page.evaluate(() => {
    const R = NhlRosterJerseys, S = window.JedRosterSets.state, e = S.entries.find((x) => x.id === S.entry), pc = S.edits.get(e.id).pc;
    const fs = S.flatSet.get(e.id), body = R.partNumbers('body').map(([v]) => v);
    return [...new Set(body.map((v) => { const x = fs.get(v); return x && x.shade === R.hex6(pc[v - 0x90]) ? R.hex6(x.flat) : 'stale'; }))];
  });
  assert.deepStrictEqual(reds, ['C0271B'], 'the body reads back as the one red painted');
  await page.click('[data-rpaint="shaded"]');
  await page.click('#rset-undo');

  // a style or its depth changes the shading only (Abdul 2026-12-30): the flat colours stay, the slider reaches 75% again,
  // double-click gives back the default, Sprite mod has no depth, Undo gives back the flats
  {
    const flats = () => page.evaluate(() => {
      const R = NhlRosterJerseys, S = window.JedRosterSets.state, e = S.entries.find((x) => x.id === S.entry), pc = S.edits.get(e.id).pc, fs = S.flatSet.get(e.id);
      return R.partNumbers('body').concat(R.partNumbers('pants')).map(([v]) => { const x = fs && fs.get(v); return x && x.shade === R.hex6(pc[v - 0x90]) ? R.hex6(x.flat) : '?'; }).join(' ');
    });
    const setDepth = (d) => page.evaluate((d) => { const r = document.getElementById('rset-depth'); r.value = String(d); r.dispatchEvent(new Event('input')); }, d);
    await page.click('[data-rstyle="pc"]');
    assert.strictEqual(await page.inputValue('#rset-depth'), '75');
    const f75 = await flats(), o75 = await page.inputValue('#rset-out');
    assert.doesNotMatch(f75, /\?/);
    await setDepth(120);
    assert.strictEqual(await flats(), f75, 'deeper shading: the same flat colours');
    assert.notStrictEqual(await page.inputValue('#rset-out'), o75, 'and other shades');
    await setDepth(75);
    assert.strictEqual(await page.inputValue('#rset-depth'), '75', 'the slider goes back to 75%');
    assert.strictEqual(await page.inputValue('#rset-out'), o75, 'and so do the shades');
    await setDepth(140); await page.dblclick('#rset-depth');
    assert.strictEqual(await page.inputValue('#rset-depth'), '75', 'double-click: the default again');
    await page.click('[data-rstyle="gen"]'); assert.strictEqual(await flats(), f75, 'Genesis steps: the same flat colours');
    await page.click('[data-rstyle="mod"]'); assert.strictEqual(await page.isDisabled('#rset-depth'), true, 'Sprite mod: no depth');
    await page.click('#rset-undo'); assert.strictEqual(await flats(), f75, 'Undo: the flats as they were');
    while (!(await page.isDisabled('#rset-undo')) && await page.evaluate(() => window.JedRosterSets.state.style.has(window.JedRosterSets.state.entry))) await page.click('#rset-undo');
  }

  // .ACT out and back in (Abdul 2026-12-11, Photoshop): 772 bytes, sprite space; the same file in changes nothing; one entry
  // edited changes that colour number
  {
    const [da] = await Promise.all([page.waitForEvent('download'), page.click('#rset-act-out')]);
    assert.match(da.suggestedFilename(), /\.act$/);
    const act = fs.readFileSync(await da.path()); assert.strictEqual(act.length, 772);
    const before = await page.inputValue('#rset-out'), dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'act-'));
    fs.writeFileSync(path.join(dir, 'same.act'), act);
    await page.setInputFiles('#rset-act-file', path.join(dir, 'same.act'));
    await page.waitForFunction(() => /same\.act: 0 colour/.test(document.getElementById('jed-status').textContent));
    assert.strictEqual(await page.inputValue('#rset-out'), before, 'the same .ACT back: nothing changes');
    const ed = Buffer.from(act); ed[0xA6 * 3] = 0x12; ed[0xA6 * 3 + 1] = 0x34; ed[0xA6 * 3 + 2] = 0x56;
    fs.writeFileSync(path.join(dir, 'edited.act'), ed);
    await page.setInputFiles('#rset-act-file', path.join(dir, 'edited.act'));
    await page.waitForFunction(() => /edited\.act: 1 colour/.test(document.getElementById('jed-status').textContent));
    assert.match(await page.inputValue('#rset-out'), /px\.A6=123456/);
    await page.click('#rset-undo');
    assert.strictEqual(await page.inputValue('#rset-out'), before, 'Undo takes the import back');
  }

  // export (roster sets opened here, not a league: the jersey fixes box)
  await page.click('#rset-outbox summary');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#rset-export')]);
  assert.strictEqual(dl.suggestedFilename(), 'jerseyfixes-studio.txt');
  const exported = fs.readFileSync(await dl.path(), 'utf8');
  assert.strictEqual(exported, await page.inputValue('#rset-out'));

  // two sets: a jersey worn in both is one entry, tagged with both seasons, and gets a line for each
  await page.evaluate(async (sets) => {
    const list = [];
    sets.forEach(([dir, fs_]) => fs_.forEach((f) => {
      const file = new File([new Uint8Array(f.bytes)], f.name);
      Object.defineProperty(file, 'webkitRelativePath', { value: 'sets/' + dir + '/' + f.name });
      list.push(file);
    }));
    await window.JedRosterSets.openFolder(list);
  }, [['a', setFiles().map((f) => ({ name: f.name, bytes: [...f.buffer] }))], ['b', setFiles('2025-26').map((f) => ({ name: f.name, bytes: [...f.buffer] }))]]);
  assert.strictEqual(await page.locator(SETS).count(), 6, 'each jersey once');
  assert.match(await page.textContent('#rset-list'), /Home \(2025-26 to 2026-27\)/);
  await page.locator('#rset-list .item', { hasText: 'Home' }).nth(1).click(); // BBB home
  // (painting Shaded writes the exact colour: Abdul 2026-12-11. The helmet's two numbers both take it)
  await page.locator('.rset-partname', { hasText: 'Helmet' }).click({ button: 'right' });
  await page.fill('#rset-hex', '102030');
  out = await page.inputValue('#rset-out');
  assert.match(out, /\n2026-27 BBB home px\.BE=102030 px\.BF=102030\n/);
  assert.match(out, /\n2025-26 BBB home px\.BE=102030 px\.BF=102030\n/);

  // reading the export back gives the same lines
  const before = await page.inputValue('#rset-out');
  await page.evaluate(() => window.JedRosterSets.state.edits.clear());
  await page.setInputFiles('#rset-import-file', { name: 'back.txt', mimeType: 'text/plain', buffer: Buffer.from(before) });
  await page.waitForTimeout(200);
  assert.strictEqual(await page.inputValue('#rset-out'), before);

  // view switch and frame bar exist without sprites
  assert.match(await page.textContent('#rset-stage'), /NHL 94 ROM/);
  await page.click('[data-rview="both"]');

  // one frame list: 94G frames with their PC frame, then 93G's own, then the PC's own; PC:369 (the anthem, its backport) first shown
  await page.uncheck('#rset-skip-empty');
  const labels = await page.evaluate(() => window.JedRosterSets.frames().map((x) => x.label));
  assert.strictEqual(labels[0], '94G:1 PC:0');
  const i93 = labels.indexOf('93G:353'), iPc = labels.indexOf('PC:369');
  assert.ok(i93 > 0 && iPc > i93 && labels.slice(0, i93).every((l) => l.startsWith('94G:')), 'order: 94G, 93G, PC');
  assert.strictEqual(await page.inputValue('#rset-frame'), 'PC:369');
  await page.fill('#rset-frame', '94G:12'); await page.press('#rset-frame', 'Enter');
  assert.strictEqual(await page.inputValue('#rset-frame'), '94G:12 PC:11');
  // (each view button shows or hides its own sprite)
  await page.click('[data-rview="gen"]'); assert.doesNotMatch(await page.textContent('#rset-stage'), /NHL 94 ROM/);
  await page.click('[data-rview="gen"]'); assert.match(await page.textContent('#rset-stage'), /NHL 94 ROM/);
  if (process.env.NHL_RJED_SHOT) await page.screenshot({ path: process.env.NHL_RJED_SHOT, fullPage: true });
});
