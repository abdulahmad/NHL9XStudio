/**
 * Browser test: the Jersey library's merge page (public/jlib.js, Abdul 2026-12-23: "it says 1 color differs. i can't even see
 * what differs"). The first suggestion opens; its sprites are drawn in the jerseys' real PC colours (two jerseys this close
 * are one colour in the cartridge look), each differing colour is listed big with its part, both hex values and its pixel
 * count, and the changed pixels flash magenta on both sprites. A colour the anthem skater doesn't draw gets another pose
 * that does (Abdul: "the Anthem sprite plus a sprite that shows ... the color that changed"). NHL 94's four seasons are in the
 * library too (Abdul: "where are the other leagues?"), and a merge into one writes its PC jerseys in NHL 94's letters.
 *
 *   node test/browser/jlib-merge.js [shot.png]
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { withBrowser, ROOT } = require('./harness');

// (the leagues' jersey files copied: a merge below writes there, never into leagues/)
const LG = fs.mkdtempSync(path.join(os.tmpdir(), 'jlib-merge-'));
const copy = (from, to) => { for (const e of fs.readdirSync(from, { withFileTypes: true })) { if (e.isDirectory()) { if (e.name !== 'art' && e.name !== 'pictures') { fs.mkdirSync(path.join(to, e.name)); copy(path.join(from, e.name), path.join(to, e.name)); } } else if (/\.(csv|ini)$/.test(e.name)) fs.copyFileSync(path.join(from, e.name), path.join(to, e.name)); } };
copy(path.join(ROOT, 'leagues'), LG);
process.env.NHL9X_LEAGUES = LG;

withBrowser('jlib-merge', async ({ url, newPage }) => {
  const page = await newPage(1400);
  await page.goto(url + 'jed.html#pc');
  await page.click('#tab-jlib');
  await page.waitForSelector('#jl-merge', { timeout: 60000 });
  const lgs = await page.$$eval('#jl-bar .jl-lg', (x) => x.map((l) => l.textContent.trim()));
  console.log('leagues:', lgs.join(' / '));
  for (const n of ['1992-93 NHL 94 cartridge', '1992-93 NHL 94 Sega CD', '1993-94 Opening Night', '1993-94 Trade Deadline']) assert.ok(lgs.includes(n), n + ' listed');
  if (process.argv[4]) await page.locator('#jl-bar').screenshot({ path: process.argv[4] });
  await page.click('#jl-merge');
  await page.waitForSelector('#jl-dlg .jl-drow');
  const read = () => page.evaluate(() => {
    const d = document.getElementById('jl-dlg'), rows = [...d.querySelectorAll('.jl-drow')];
    // (magenta pixels on each pose's flashing layers and on its "where they differ" picture)
    const mag = (c) => { const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < x.length; i += 4) if (x[i] === 255 && x[i + 1] === 0 && x[i + 2] === 255 && x[i + 3]) n++; return n; };
    return { title: d.querySelector('.ga-mhead b').textContent, rows: rows.map((r) => r.textContent), big: d.querySelectorAll('.jl-big').length,
      poses: [...d.querySelectorAll('#jl-poses .jl-mrow')].map((r) => [...r.querySelectorAll('canvas')].map(mag)),
      labels: [...d.querySelectorAll('.jl-plabel')].map((l) => l.textContent), next: !!document.getElementById('jl-next') };
  });
  const check = (got) => {
    assert.ok(got.rows.length >= 1, 'a row for each differing colour');
    assert.strictEqual(got.big, got.rows.length * 2, 'two big swatches a row');
    assert.ok(got.rows.every((r) => /#[0-9A-F]{6}.*#[0-9A-F]{6}/.test(r)), 'both hex values');
    assert.ok(got.rows.every((r) => /number [9A-F][0-9A-F]/.test(r) && /(on the anthem skater|on pose \d+ below|not drawn on any pose)/.test(r)), 'number and where it is drawn');
    assert.ok(/PC sprites \(full colour\)/.test(got.labels[0]), 'labelled');
    assert.ok(/^anthem pose/.test(got.labels[1]), 'the anthem pose first');
    // (each pose: left base, left flash, middle base, middle flash, where: the same pixels marked on both and the third)
    for (const m of got.poses) assert.ok(m[1] === m[3] && m[3] === m[4], 'the same pixels marked on both sprites and the third picture');
    for (const [k, m] of got.poses.entries()) if (k) assert.ok(m[1] > 0, 'a pose added for a colour shows it');
  };
  const first = await read(); console.log(first.title, '|', first.rows.join(' / '), '|', first.labels.slice(1).join(' / ')); check(first);
  if (process.argv[2]) await page.locator('#jl-dlg .ga-modal').screenshot({ path: process.argv[2] });
  // (every suggestion: one with a colour off the anthem skater gets more poses when the bank has them)
  let more = null, nyi = /NYI Away/.test(first.title) ? 0 : -1, at = 0;
  for (let got = first; ; ) {
    if (!more && got.poses.length > 1) more = got;
    if (!got.next) break;
    at++;
    await page.click('#jl-next'); await page.waitForSelector('#jl-dlg .jl-drow'); got = await read(); check(got);
    if (nyi < 0 && /NYI Away/.test(got.title)) nyi = at;
    if (got.poses.length > 1 && !more) { more = got; if (process.argv[3]) await page.locator('#jl-dlg .ga-modal').screenshot({ path: process.argv[3] }); }
  }
  // (NYI away: 1992-93's against today's, worn by 1993-94 as well. Keep today's: NHL 94's file gets its colours)
  assert.ok(nyi >= 0, 'NYI away suggested');
  const f9293 = path.join(LG, 'extras', '1992-93', 'pcjerseys.csv'), b9293 = fs.readFileSync(f9293, 'latin1');
  await page.click('#jl-x'); await page.click('#jl-merge'); await page.waitForSelector('#jl-dlg .jl-drow');
  for (let k = 0; k < nyi; k++) { await page.click('#jl-next'); await page.waitForSelector('#jl-dlg .jl-drow'); }
  const t = await page.textContent('#jl-dlg .ga-mhead b'); assert.ok(/NYI Away/.test(t), t);
  const left = await page.textContent('#jl-ka'); console.log('merge:', t, '|', left);
  await page.click('#jl-ka');
  await page.waitForFunction(() => document.getElementById('jl-dlg').hidden || /Not written/.test(document.getElementById('jl-msg').textContent));
  assert.strictEqual(await page.textContent('#jl-msg').catch(() => ''), '', 'written');
  const a9293 = fs.readFileSync(f9293, 'latin1');
  assert.notStrictEqual(a9293, b9293, '1992-93 PC jerseys written');
  const row = (txt, j) => txt.split(/\r?\n/).find((l) => l.startsWith('NYI,' + j + ','));
  assert.ok(a9293.split(/\r?\n/).every((l) => !/^(ANA|LAK|NJD|OTT|SJS|TBL),/.test(l)), 'NHL 94 letters kept');
  const bl = b9293.split(/\r?\n/), changed = a9293.split(/\r?\n/).filter((l, i) => l !== bl[i]);
  assert.deepStrictEqual(changed, [row(a9293, 'away')], 'only NYI away changed');
  console.log(more ? 'more poses: ' + more.title + ' | ' + more.labels.slice(1).join(' / ') : 'no suggestion needs another pose with this sprite bank');
  console.log('jlib-merge ok');
});
