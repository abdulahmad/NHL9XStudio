/**
 * Browser test: the Jersey library's merge page (public/jlib.js, Abdul 2026-12-23: "it says 1 color differs. i can't even see
 * what differs"). The first suggestion opens; its sprites are drawn in the jerseys' real PC colours (two jerseys this close
 * are one colour in the cartridge look), each differing colour is listed big with its part, both hex values and its pixel
 * count, and the changed pixels flash magenta on both sprites. A colour the anthem skater doesn't draw gets another pose
 * that does (Abdul: "the Anthem sprite plus a sprite that shows ... the color that changed"). NHL 94's four seasons are in the
 * library too (Abdul: "where are the other leagues?"), and a merge into one writes its PC jerseys in NHL 94's letters.
 * After a merge or Keep both the next suggestion opens; a click on a jersey opens it in League jerseys' All leagues.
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
// (jerseys to merge, made in the copy: the bundled leagues are merged already. FLA home's helmet one step apart, on the anthem
// skater; PIT alternate 1's waist stripe A dark, a colour the anthem skater doesn't draw; NYI away's 1992-93 one comes as it is)
const alter = (lg, team, side, v, hex) => { const f = path.join(LG, lg, 'pcjerseys.csv'), t = fs.readFileSync(f, 'latin1');
  fs.writeFileSync(f, t.split('\n').map((l) => { if (!l.startsWith(team + ',' + side + ',')) return l; const c = l.split(','), cs = c[3].trim().split(' '); cs[v - 0x90] = hex; c[3] = cs.join(' ') + (/\r$/.test(c[3]) ? '\r' : ''); return c.join(','); }).join('\n'), 'latin1'); };
for (const lg of ['opening', 'deadline']) { alter(lg, 'FLA', 'home', 0xBF, '00204C'); alter(lg, 'PIT', 'alt1', 0xAA, '102030'); }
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
  // (Abdul's edited anthem skater, lib/pc95-sprite-edits.js: the stray shadow pixels at (9,31), (16,31), (11,32) see-through)
  const holes = await page.evaluate(() => { const c = document.querySelector('#jl-poses .jl-mrow canvas'), x = c.getContext('2d');
    return [[9, 31], [16, 31], [11, 32]].map(([px, py]) => x.getImageData(px, py, 1, 1).data[3]); });
  assert.deepStrictEqual(holes, [0, 0, 0], 'the edited anthem skater: no stray shadow pixels');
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
  // (the next suggestion opens in its place: Abdul, "pop up the next conflict rather than just close the window")
  await page.waitForFunction((t0) => { const b = document.querySelector('#jl-dlg .ga-mhead b'); return /Not written/.test((document.getElementById('jl-msg') || {}).textContent || '') || (b && b.textContent !== t0); }, t, { timeout: 60000 });
  assert.strictEqual(await page.textContent('#jl-msg'), '', 'written');
  assert.ok(!(await page.$eval('#jl-dlg', (d) => d.hidden)), 'the dialog stays open');
  const t2 = await page.textContent('#jl-dlg .ga-mhead b'); console.log('next:', t2);
  assert.ok(new RegExp('· ' + (nyi + 1) + ' of ' + (Number(/of (\d+)/.exec(t)[1]) - 1) + '$').test(t2), 'the next suggestion, one fewer: ' + t2);
  // (Keep both: the next again)
  await page.click('#jl-both');
  await page.waitForFunction((t0) => document.querySelector('#jl-dlg .ga-mhead b').textContent !== t0, t2);
  const t3 = await page.textContent('#jl-dlg .ga-mhead b'); console.log('after Keep both:', t3);
  assert.ok(!(await page.$eval('#jl-dlg', (d) => d.hidden)) && / of /.test(t3), 'Keep both: the next opens');
  const a9293 = fs.readFileSync(f9293, 'latin1');
  assert.notStrictEqual(a9293, b9293, '1992-93 PC jerseys written');
  const row = (txt, j) => txt.split(/\r?\n/).find((l) => l.startsWith('NYI,' + j + ','));
  assert.ok(a9293.split(/\r?\n/).every((l) => !/^(ANA|LAK|NJD|OTT|SJS|TBL),/.test(l)), 'NHL 94 letters kept');
  const bl = b9293.split(/\r?\n/), changed = a9293.split(/\r?\n/).filter((l, i) => l !== bl[i]);
  assert.deepStrictEqual(changed, [row(a9293, 'away')], 'only NYI away changed');
  // (click a jersey: League jerseys' All leagues opens on it. Abdul: "click a jersey to open it in an editor")
  await page.click('#jl-x');
  const card = page.locator('.jl-card', { has: page.locator('.jl-chip', { hasText: '1993-94 Opening Night' }) }).filter({ has: page.locator('b', { hasText: /^Home$/ }) });
  const ana = page.locator('.jl-team', { has: page.locator('.jl-tn', { hasText: /^ANA$/ }) }).locator(card).first();
  await ana.click();
  await page.waitForSelector('#rset-list .item[aria-selected="true"]', { timeout: 60000 });
  const sel = await page.$eval('#rset-list .item[aria-selected="true"]', (d) => ({ id: d.dataset.id, title: d.title }));
  console.log('editing:', sel.id, '|', sel.title.replace(/\n/g, ' / '));
  assert.ok(/ ANH home$/.test(sel.id) && /1993-94/.test(sel.title), 'the NHL 94 ANA home jersey open in All leagues');
  assert.strictEqual(await page.getAttribute('#tab-rset', 'aria-selected'), 'true', 'on League jerseys');
  if (process.argv[5]) { await page.waitForTimeout(1500); await page.screenshot({ path: process.argv[5] }); }
  console.log(more ? 'more poses: ' + more.title + ' | ' + more.labels.slice(1).join(' / ') : 'no suggestion needs another pose with this sprite bank');
  console.log('jlib-merge ok');
});
