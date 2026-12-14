/**
 * Browser test: the League editor's Generated art tab (public/genart.js, public/genart-ice.js), centre ice per jersey.
 * Opens the bundled current league, sees every jersey's centre ice drawn in that jersey's colours, opens a jersey's
 * picker, picks Same places and a hand edit (art/ice/jersey/maps.csv), exports and imports the picture, switches the
 * design kind and opens Every centre ice. NHL_GENART_SHOT=<dir> saves screenshots.
 *
 *   node test/browser/genart.js
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { withBrowser } = require('./harness');

const OPTIONAL = /Failed to load resource.*(\/api\/|404)/;
const SHOT = process.env.NHL_GENART_SHOT;
const maps = (page) => page.evaluate(() => { const v = window.JedLeague.state.L.raw.get('art/ice/jersey/maps.csv'); return v == null ? null : String(v); });

withBrowser('genart', async ({ url, newPage }) => {
  const page = await newPage(1600);
  await page.goto(url + 'jed.html#league=current');
  await page.waitForFunction(() => window.JedLeague && window.JedLeague.state.L && window.JedLeague.state.L.raw.has('art/ice/full/BOS.png'), null, { timeout: 60000 });
  await page.click('#tab-genart');
  await page.waitForSelector('tr[data-j="BOS alt1"] .ga-icecell canvas', { timeout: 120000 });
  const n = await page.locator('.ga-icecell canvas').count(), rows = await page.locator('tr[data-j]').count();
  assert.ok(n > 100 && n === rows, n + ' centre ices for ' + rows + ' jerseys');
  assert.strictEqual(await page.getAttribute('[data-icekind="full"]', 'aria-pressed'), 'true', 'Realistic + text first');
  assert.strictEqual(await page.$eval('tr[data-j="BOS home"] .ga-icecell canvas', (c) => c.width), 128, 'the realistic design, 1x');
  assert.match(await page.textContent('tr[data-j="BOS home"] .ga-icecell'), /Auto/);
  assert.match(await page.textContent('tr[data-j="BOS alt1"] .ga-icecell'), /Fallback/);
  // the alternate's centre ice is not the home one's colours (BOS alt1 is gold where home is black)
  const px = (j) => page.$eval('tr[data-j="' + j + '"] .ga-icecell canvas', (c) => Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data).join(','));
  assert.notStrictEqual(await px('BOS alt1'), await px('BOS home'), 'repainted in the jersey colours');
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'genart-table.png') });

  // the picker
  await page.click('tr[data-j="BOS alt1"] .ga-icecell');
  await page.waitForSelector('#ga-iopts .ga-opt');
  assert.strictEqual(await page.locator('#ga-iopts .ga-opt').count(), 4, 'the design + three ways');
  assert.match(await page.textContent('#ga-iopts'), /Nearest colours.*Same places.*By lightness/s);
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'genart-picker.png') });
  await page.click('#ga-iopts .ga-opt:has-text("Same places")');
  await page.waitForFunction(() => /BOS,alt1,slot,0123456789ABCDEF/.test(String(window.JedLeague.state.L.raw.get('art/ice/jersey/maps.csv') || '')));
  assert.match(await page.textContent('#ga-iopts .ga-opt.sel'), /Same places/);
  // colour by colour: the first design colour -> the jersey's colour 14
  await page.click('#ga-imap .ga-imrow');
  await page.click('#ga-imap .ga-imrow.sel button[data-q="14"]');
  await page.click('#ga-ikeep');
  await page.waitForFunction(() => /BOS,alt1,edit,/.test(String(window.JedLeague.state.L.raw.get('art/ice/jersey/maps.csv') || '')));
  const edited = (await maps(page)).match(/BOS,alt1,edit,(\w+)/)[1];
  assert.notStrictEqual(edited, '0123456789ABCDEF');
  // export, back to automatic, import: the hand edit comes back
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#ga-iexp')]);
  const file = await dl.path();
  assert.strictEqual(fs.readFileSync(file).readUInt32BE(16), 128, 'the export is the picture at 1x');
  await page.click('#ga-iopts .ga-opt:has-text("Nearest colours")');
  await page.waitForFunction(() => !/BOS,alt1/.test(String(window.JedLeague.state.L.raw.get('art/ice/jersey/maps.csv') || '')));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#ga-iimp')]);
  await chooser.setFiles(file); await page.waitForTimeout(300);
  await page.click('#ga-ikeep');
  await page.waitForFunction((m) => String(window.JedLeague.state.L.raw.get('art/ice/jersey/maps.csv') || '').includes('BOS,alt1,edit,' + m), edited);
  await page.click('#ga-x');
  await page.waitForSelector('tr[data-j="BOS alt1"] .ga-icecell .ga-edit');

  // the design kind, then every centre ice
  await page.click('[data-icekind=""]');
  await page.waitForFunction(() => { const c = document.querySelector('tr[data-j="BOS home"] .ga-icecell canvas'); return c && c.width === 96; });
  await page.click('#ga-allice');
  await page.waitForFunction((min) => document.querySelectorAll('#ga-allbox figure').length >= min, n);
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'genart-all.png') });
  await page.click('#ga-allbox figure >> nth=0');
  await page.waitForSelector('#ga-iopts .ga-opt');

  const problems = page.problems.filter((p) => !OPTIONAL.test(p));
  assert.deepStrictEqual(problems, [], problems.join('\n'));
  console.log('genart: ' + n + ' centre ices, picker, hand edit, export / import, kinds, every centre ice ok');
}).catch((e) => { console.error(e); process.exit(1); });
