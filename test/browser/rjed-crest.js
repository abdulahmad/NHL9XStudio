/**
 * Browser test: League jerseys crest import / export (Abdul 2026-12-24 "import a 5x4 crest into the jersey").
 * Opens the NHL 95 PC fixtures and the made-up roster set, imports a 5 x 4 PNG (pixel for pixel, a see-through pixel
 * = the body), a 10 x 8 one (scaled), checks the cells and the exported jerseyfixes lines, undo, a picture dropped on
 * the crest, and that Export PNG gives the same 5 x 4 picture back.
 *
 *   node test/browser/rjed-crest.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { withBrowser, ROOT } = require('./harness');
const { encodePngRgba } = require('../../lib/league-art');

const PJ = path.join(ROOT, 'test', 'fixtures', 'pc-jersey');
const SET = path.join(ROOT, 'test', 'fixtures', 'roster-set');
const fix = (dir, file, name) => ({ name: name || file, mimeType: 'application/octet-stream', buffer: fs.readFileSync(path.join(dir, file)) });

// a 5 x 4 crest: cell i = (i*12, 200-i*5, 40), cell 7 see-through
const px = Buffer.alloc(5 * 4 * 4);
for (let i = 0; i < 20; i++) px.set([i * 12, 200 - i * 5, 40, i === 7 ? 0 : 255], i * 4);
const png5 = { name: 'crest.png', mimeType: 'image/png', buffer: Buffer.from(encodePngRgba(5, 4, px)) };
// a 10 x 8 picture: each 2 x 2 block one colour (scales to the same cells), all solid
const big = Buffer.alloc(10 * 8 * 4);
for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) { const i = (y >> 1) * 5 + (x >> 1); big.set([255 - i * 10, i * 9, 90, 255], (y * 10 + x) * 4); }
const png10 = { name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(encodePngRgba(10, 8, big)) };

withBrowser('rjed-crest', async ({ url, newPage }) => {
  const page = await newPage(1500);
  await page.goto(url + 'jed.html#pc');
  await page.setInputFiles('#jed-files', [fix(PJ, 'HOMEPALS95.BIN', 'HOMEPALS.BIN'), fix(PJ, 'AWAYPALS95.BIN', 'AWAYPALS.BIN')]);
  await page.waitForSelector('#jed-team-list .item');
  await page.click('#tab-rset');
  await page.setInputFiles('#rset-folder', SET);
  await page.waitForSelector('#rset-list .item[data-id^="2026-27"]');
  await page.locator('#rset-list .item', { hasText: 'Retro' }).first().click();
  assert.strictEqual(await page.locator('#rset-crest .rset-cell').count(), 20);
  assert.ok(await page.isVisible('#rset-crest-import'));

  const cells = () => page.evaluate(() => {
    const R = NhlRosterJerseys, S = window.JedRosterSets.state, e = S.entries.find((x) => x.id === S.entry);
    const pc = (S.edits.get(e.id) || e.colours).pc;
    return { cells: R.CREST.flat().map((v) => R.hex6(pc[v - R.FIRST])), body: R.hex6(pc[R.BODY - R.FIRST]) };
  });
  const hex = (r, g, b) => [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();

  // 5 x 4: pixel for pixel; the see-through pixel is the body (written as - in jerseyfixes)
  await page.setInputFiles('#rset-crest-file', png5);
  await page.waitForFunction(() => /pixel for pixel/.test(document.body.textContent));
  let c = await cells();
  for (let i = 0; i < 20; i++) assert.strictEqual(c.cells[i], i === 7 ? c.body : hex(i * 12, 200 - i * 5, 40), 'cell ' + i);
  let out = await page.inputValue('#rset-out');
  assert.match(out, /2026-27 AAA alt1 .*px\.C0=00C828 px\.C1=0CC328/, out);
  assert.match(out, /px\.D2=-/, 'the see-through cell stays the body');
  assert.match(await page.textContent('#rset-crest'), /^$/); // (cells are colour buttons)
  assert.ok(await page.locator('#rset-crest .rset-cell.changed').count() >= 19);

  // Export PNG: the same 5 x 4 picture (body cell see-through)
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#rset-crest-export')]);
  assert.match(dl.suggestedFilename(), /crest\.png$/);
  const back = await page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; const g = cv.getContext('2d'); g.drawImage(bmp, 0, 0);
    return { w: bmp.width, h: bmp.height, px: [...g.getImageData(0, 0, bmp.width, bmp.height).data] };
  }, fs.readFileSync(await dl.path()).toString('base64'));
  assert.deepStrictEqual([back.w, back.h], [5, 4]);
  for (let i = 0; i < 20; i++) {
    if (i === 7) assert.strictEqual(back.px[i * 4 + 3], 0, 'body cell see-through');
    else assert.deepStrictEqual(back.px.slice(i * 4, i * 4 + 4), [i * 12, 200 - i * 5, 40, 255], 'exported cell ' + i);
  }

  // undo takes the whole import back in one step
  await page.click('#rset-undo');
  c = await cells();
  assert.notStrictEqual(c.cells[0], hex(0, 200, 40));

  // a bigger picture is scaled to 5 x 4; dropping it on the crest works as the button does
  const b64 = png10.buffer.toString('base64');
  await page.evaluate(async (b) => {
    const blob = await (await fetch('data:image/png;base64,' + b)).blob();
    const dt = new DataTransfer(); dt.items.add(new File([blob], 'big.png', { type: 'image/png' }));
    document.getElementById('rset-crest').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, b64);
  await page.waitForFunction(() => /scaled to 5 × 4/.test(document.body.textContent));
  c = await cells();
  for (let i = 0; i < 20; i++) assert.strictEqual(c.cells[i], hex(255 - i * 10, i * 9, 90), 'scaled cell ' + i);

  if (process.env.NHL_RJED_SHOT) await page.locator('#rset-main').screenshot({ path: process.env.NHL_RJED_SHOT });
});
