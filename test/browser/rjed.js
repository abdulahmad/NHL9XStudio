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
  await page.goto(url + 'jed.html');
  await page.setInputFiles('#jed-files', [fix(PJ, 'HOMEPALS95.BIN', 'HOMEPALS.BIN'), fix(PJ, 'AWAYPALS95.BIN', 'AWAYPALS.BIN')]);
  await page.waitForSelector('#jed-team-list .item');
  await page.click('#tab-rset');
  assert.ok(await page.isVisible('#rset-main'));
  assert.ok(await page.isHidden('main.jed-main'));
  await page.setInputFiles('#rset-folder', SET);
  await page.waitForSelector('#rset-list .item');
  assert.strictEqual(await page.locator('#rset-list .item').count(), 6);
  assert.match(await page.textContent('#rset-season'), /2026-27/);
  assert.strictEqual(await page.locator('#rset-crest .rset-cell').count(), 20);
  assert.strictEqual(await page.locator('#rset-gen .rset-gensw').count(), 16);
  assert.match(await page.textContent('#rset-count'), /nothing edited/);

  // AAA alt1: sleeve stripe B red, crest cell 3 the body, cartridge middle stripe red
  await page.locator('#rset-list .item', { hasText: 'AAA alt1' }).click();
  await page.fill('#rset-hex', 'FF0000'); await page.press('#rset-hex', 'Enter');
  await page.locator('.rset-partname', { hasText: 'Sleeve stripe B' }).click();
  await page.locator('#rset-crest .rset-cell').nth(2).click({ button: 'right' });
  await page.locator('#rset-crest .rset-cell').nth(2).click();
  await page.click('#rset-crest-body');
  assert.notStrictEqual(await page.inputValue('#rset-hex'), 'FF0000', 'right-click took the cell colour');
  await page.fill('#rset-hex', 'FF0000'); await page.press('#rset-hex', 'Enter');
  await page.locator('#rset-gen .rset-gensw').nth(10).click();
  let out = await page.inputValue('#rset-out');
  const line = out.split('\n').find((l) => l.startsWith('2026-27 AAA alt1 '));
  assert.ok(line, out);
  assert.match(line, /px\.96=A10000 px\.97=CC0000 px\.98=FF0000 px\.C2=- gen\.10=000E$/);
  assert.match(await page.textContent('#rset-list'), /● AAA alt1/);

  // undo the cartridge edit, redo it
  await page.click('#rset-undo');
  assert.ok(!(await page.inputValue('#rset-out')).includes('gen.10'));
  await page.click('#rset-redo');
  assert.ok((await page.inputValue('#rset-out')).includes('gen.10=000E'));

  // export
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#rset-export')]);
  assert.strictEqual(dl.suggestedFilename(), 'jerseyfixes-studio.txt');
  const exported = fs.readFileSync(await dl.path(), 'utf8');
  assert.strictEqual(exported, await page.inputValue('#rset-out'));

  // two sets (the folder picker gives each its own folder): the same jersey in the other season gets its own line
  await page.evaluate(async (sets) => {
    const list = [];
    sets.forEach(([dir, fs_]) => fs_.forEach((f) => {
      const file = new File([new Uint8Array(f.bytes)], f.name);
      Object.defineProperty(file, 'webkitRelativePath', { value: 'sets/' + dir + '/' + f.name });
      list.push(file);
    }));
    await window.JedRosterSets.openFolder(list);
  }, [['a', setFiles().map((f) => ({ name: f.name, bytes: [...f.buffer] }))], ['b', setFiles('2025-26').map((f) => ({ name: f.name, bytes: [...f.buffer] }))]]);
  assert.ok(await page.isVisible('#rset-set-row'));
  await page.locator('#rset-list .item', { hasText: 'BBB home' }).click();
  await page.fill('#rset-hex', '102030'); await page.press('#rset-hex', 'Enter');
  await page.locator('.rset-partname', { hasText: 'Helmet' }).click();
  out = await page.inputValue('#rset-out');
  assert.match(out, /\n2026-27 BBB home px\.BE=263646 px\.BF=445464\n/);
  assert.match(out, /\n2025-26 BBB home px\.BE=263646 px\.BF=445464\n/);

  // reading the export back gives the same lines
  const before = await page.inputValue('#rset-out');
  await page.evaluate(() => window.JedRosterSets.state.sets.forEach((s) => s.edits.clear()));
  await page.setInputFiles('#rset-import-file', { name: 'back.txt', mimeType: 'text/plain', buffer: Buffer.from(before) });
  await page.waitForTimeout(200);
  assert.strictEqual(await page.inputValue('#rset-out'), before);

  // the PC preview draws with the art team's record (the fixtures' HOMEPALS / AWAYPALS have no sprites: no frames)
  assert.match(await page.textContent('#rset-pc-note'), /PPV|no PPV/i);
  if (process.env.NHL_RJED_SHOT) await page.screenshot({ path: process.env.NHL_RJED_SHOT, fullPage: true });
});
