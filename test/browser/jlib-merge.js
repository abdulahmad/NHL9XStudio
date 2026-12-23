/**
 * Browser test: the Jersey library's merge page (public/jlib.js, Abdul 2026-12-23: "it says 1 color differs. i can't even see
 * what differs"). The first suggestion opens; its sprites are drawn in the jerseys' real PC colours (two jerseys this close
 * are one colour in the cartridge look), each differing colour is listed big with its part, both hex values and its pixel
 * count, and the changed pixels flash magenta on both sprites. A colour the anthem skater doesn't draw gets another pose
 * that does (Abdul: "the Anthem sprite plus a sprite that shows ... the color that changed").
 *
 *   node test/browser/jlib-merge.js [shot.png]
 */
const assert = require('assert');
const { withBrowser } = require('./harness');

withBrowser('jlib-merge', async ({ url, newPage }) => {
  const page = await newPage(1400);
  await page.goto(url + 'jed.html#pc');
  await page.click('#tab-jlib');
  await page.waitForSelector('#jl-merge', { timeout: 60000 });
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
  let more = null;
  for (let got = first; ; ) {
    if (!more && got.poses.length > 1) more = got;
    if (!got.next) break;
    await page.click('#jl-next'); await page.waitForSelector('#jl-dlg .jl-drow'); got = await read(); check(got);
    if (got.poses.length > 1 && !more) { more = got; if (process.argv[3]) await page.locator('#jl-dlg .ga-modal').screenshot({ path: process.argv[3] }); }
  }
  console.log(more ? 'more poses: ' + more.title + ' | ' + more.labels.slice(1).join(' / ') : 'no suggestion needs another pose with this sprite bank');
  console.log('jlib-merge ok');
});
