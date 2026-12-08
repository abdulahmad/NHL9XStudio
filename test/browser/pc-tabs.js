/**
 * Browser test: NHL 94 (PC) and NHL 95 (PC) carry the PC editors as tabs (public/pc-edit-tabs.js): Jerseys and Centre
 * ice, plus Fight colours on NHL 95 PC. A tab shows jed.html?embed=1 inside the Studio on that tab (no title or tab row
 * of its own), the Game list switches its game, any other tab or game goes back to the sprite view. On its own,
 * jed.html is the League editor (the PC tabs hidden) and the header has no PC jerseys button.
 *
 *   node test/browser/pc-tabs.js
 */
const assert = require('assert');
const { withBrowser } = require('./harness');
const OPTIONAL = /Failed to load resource|\/api\//;

withBrowser('pc-tabs', async ({ url, newPage }) => {
  const page = await newPage(1400);
  await page.goto(url + 'index.html');
  await page.waitForFunction(() => document.querySelectorAll('#game option').length > 5, null, { timeout: 60000 });
  await page.evaluate(() => { const d = document.querySelector('.about-scrim'); if (d) d.remove(); });
  assert.strictEqual(await page.locator('.open-files a[href="jed.html"]').count(), 0, 'no PC jerseys header button');
  assert.ok(await page.isHidden('#mode-pcjerseys'), 'no PC tabs on NHL 92');
  for (const [id, ico] of [['League editor', 'team'], ['Build ROM', 'cart']]) {
    assert.strictEqual(await page.getAttribute(`.open-files a:has-text("${id}")`, 'data-ico'), ico, id + ' has its icon');
  }

  const pick = async (id) => page.evaluate((v) => { const s = document.getElementById('game'); s.value = v; s.dispatchEvent(new Event('change')); }, id);
  await pick('nhl94pc');
  await page.waitForFunction(() => !document.getElementById('mode-pcjerseys').hidden);
  assert.ok(await page.isVisible('#mode-pcice'));
  assert.ok(await page.isHidden('#mode-pcfight'), 'Fight colours is NHL 95 PC only');
  assert.strictEqual(await page.getAttribute('#mode-pcjerseys', 'data-ico'), 'shirt');

  await page.click('#mode-pcice');
  assert.ok(await page.isVisible('#pcedit-panel'));
  assert.ok(await page.isHidden('.stage-panel'));
  assert.strictEqual(await page.getAttribute('#mode-pcice', 'aria-selected'), 'true');
  assert.strictEqual(await page.getAttribute('#mode-spa', 'aria-selected'), 'false');
  const frame = page.frameLocator('#pcedit-panel iframe');
  await frame.locator('#ice-main').waitFor({ state: 'visible' });
  assert.ok(await frame.locator('nav[aria-label="Editor"]').isHidden(), 'no tab row inside the Studio');
  assert.ok(await frame.locator('.jed-head h1').isHidden(), 'no title inside the Studio');
  assert.match(await page.getAttribute('#pcedit-panel iframe', 'src'), /embed=1#pc&game=nhl94pc&tab=ice/);

  await page.click('#mode-pcjerseys');
  await frame.locator('main.jed-main').waitFor({ state: 'visible' });

  await pick('nhl95pc');
  await page.waitForFunction(() => !document.getElementById('mode-pcfight').hidden);
  assert.ok(await page.isVisible('#pcedit-panel'), 'the editor stays up on a game switch');
  await page.click('#mode-pcfight');
  await frame.locator('#fight-main').waitFor({ state: 'visible' });

  await page.click('#mode-spa');
  assert.ok(await page.isHidden('#pcedit-panel'));
  assert.ok(await page.isVisible('.stage-panel'));
  assert.strictEqual(await page.getAttribute('#mode-pcfight', 'aria-selected'), 'false');
  await page.click('#mode-pcice');
  await pick('nhl92');
  await page.waitForFunction(() => document.getElementById('mode-pcjerseys').hidden);
  assert.ok(await page.isHidden('#pcedit-panel'), 'a game without PC editors goes back to the sprite view');

  // jed.html alone: the League editor
  const lg = await newPage(1400);
  await lg.goto(url + 'jed.html');
  await lg.waitForSelector('#league-main', { state: 'visible' });
  assert.ok(await lg.isHidden('#tab-jerseys') && await lg.isHidden('#tab-ice') && await lg.isHidden('#tab-fight'));
  assert.strictEqual(await lg.getAttribute('#tab-league', 'data-ico'), 'team');
  for (const p of [page, lg]) {
    const bad = p.problems.filter((m) => !OPTIONAL.test(m));
    assert.deepStrictEqual(bad, [], 'page errors');
  }
  console.log('pc-tabs: ok');
});
