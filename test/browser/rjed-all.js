/**
 * Browser test: the jersey editor's All leagues (public/rjed.js openAllLeagues, Abdul 2026-12-21: "edit every jersey in a
 * list once and go through every team once"). Opens every league that comes with Studio in one list, each jersey once,
 * paints one jersey and saves: the change goes into every league that wears that jersey (pcjerseys.csv), the cartridge
 * colours (colours.csv) stay. The server reads and writes a copy of leagues/ (NHL9X_LEAGUES), never the real one.
 *
 *   node test/browser/rjed-all.js
 */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { withBrowser, ROOT } = require('./harness');

// (the jersey files of leagues/ copied: the server started below writes there)
const LG = fs.mkdtempSync(path.join(os.tmpdir(), 'rjed-all-'));
const copy = (from, to) => { for (const e of fs.readdirSync(from, { withFileTypes: true })) { if (e.isDirectory()) { if (e.name !== 'art' && e.name !== 'pictures') { fs.mkdirSync(path.join(to, e.name)); copy(path.join(from, e.name), path.join(to, e.name)); } } else if (/\.(csv|ini)$/.test(e.name)) fs.copyFileSync(path.join(from, e.name), path.join(to, e.name)); } };
copy(path.join(ROOT, 'leagues'), LG);
process.env.NHL9X_LEAGUES = LG;
// (a made-up nhluniforms.com cache: the season's index, Toronto's page and a 480 x 450 picture, two rows: home red, away green)
const UC = path.join(LG, 'uniform-cache'); fs.mkdirSync(UC);
fs.writeFileSync(path.join(UC, '2026-27_2026-27.html'), '<a href="/2026-27/MapleLeafs.html">x</a>');
fs.writeFileSync(path.join(UC, '2026-27_MapleLeafs.html'), '<img src="/MapleLeafs/Images/MapleLeafs59.png">');
const rgba = new Uint8Array(480 * 450 * 4); for (let i = 0; i < 480 * 450; i++) rgba.set(i < 480 * 225 ? [200, 16, 46, 255] : [0, 120, 60, 255], i * 4);
fs.writeFileSync(path.join(UC, 'MapleLeafs_Images_MapleLeafs59.png'), require('../../lib/league-art.js').encodePngRgba(480, 450, rgba));
process.env.NHL9X_UNIFORM_CACHE = UC;
const files = [];
for (const n of fs.readdirSync(LG)) for (const f of ['pcjerseys.csv', 'colours.csv']) if (fs.existsSync(path.join(LG, n, f))) files.push(path.join(LG, n, f));
for (const n of fs.existsSync(path.join(LG, 'extras')) ? fs.readdirSync(path.join(LG, 'extras')) : []) { const f = path.join(LG, 'extras', n, 'pcjerseys.csv'); if (fs.existsSync(f)) files.push(f); }
const before = new Map(files.map((f) => [f, fs.readFileSync(f)]));
const rowOf = (f, team, jersey) => fs.readFileSync(f, 'latin1').split(/\r?\n/).find((l) => l.startsWith(team + ',' + jersey + ','));

withBrowser('rjed-all', async ({ url, newPage }) => {
  try {
    const page = await newPage(1500);
    await page.goto(url + 'jed.html#pc');
    await page.click('#tab-rset');
    await page.click('#rset-all');
    await page.waitForSelector('#rset-list .item');
    // every bundled league's rows, each jersey once: fewer entries than rows (the same jersey in many leagues is one)
    const rows = files.filter((f) => f.endsWith('pcjerseys.csv')).reduce((n, f) => n + fs.readFileSync(f, 'latin1').split(/\r?\n/).filter((l) => l && !l.startsWith('team,')).length, 0);
    const items = await page.locator('#rset-list .item').count();
    assert.ok(items > 100 && items < rows, items + ' jerseys listed of ' + rows + ' rows');
    assert.strictEqual(await page.locator('#rset-list .team', { hasText: /^TOR$/ }).count(), 1, 'each team once in the list');
    assert.ok(await page.isVisible('#rset-save'));

    // Toronto's home: which leagues wear it (its tooltip), paint the body, Save
    const tor = page.locator('#rset-list .item[data-id^="20"][data-id$=" TOR home"]').first();
    const wears = (await tor.getAttribute('title')).split('\n').filter((l) => /: home$/.test(l));
    assert.ok(wears.length >= 2, 'Toronto home worn by more than one league: ' + wears.join(' | '));
    await tor.click();
    await page.click('[data-rpaint="shaded"]');
    await page.locator('.rset-partname', { hasText: /^Body/ }).first().click({ button: 'right' });
    await page.fill('#rset-hex', '123456');
    assert.match(await page.textContent('#rset-save'), /1/);
    await page.click('#rset-save');
    await page.waitForFunction(() => /Saved 1 jersey/.test(document.getElementById('jed-status').textContent));

    const changed = files.filter((f) => !fs.readFileSync(f).equals(before.get(f)));
    assert.ok(changed.length >= 2 && changed.every((f) => f.endsWith('pcjerseys.csv')), 'only PC jerseys written: ' + changed.map((f) => path.relative(LG, f)).join(', '));
    for (const f of changed) assert.match(rowOf(f, 'TOR', 'home'), /123456/, path.relative(LG, f));
    // (nothing else in those files changed: only Toronto's home row)
    for (const f of changed) {
      const a = before.get(f).toString('latin1').split('\n'), b = fs.readFileSync(f, 'latin1').split('\n');
      assert.strictEqual(a.length, b.length);
      assert.deepStrictEqual(a.map((l, i) => (l === b[i] ? null : l.split(',').slice(0, 2).join(','))).filter(Boolean), ['TOR,home'], path.relative(LG, f));
    }
    // the reference picture (nhluniforms.com, here the made-up cache): Toronto 2026-27, its home row; a click takes the colour
    await page.waitForFunction(() => /MapleLeafs59/.test(document.getElementById('rset-ref-note').textContent));
    assert.strictEqual(await page.inputValue('#rset-ref-season'), '2026-27');
    await page.locator('#rset-ref-canvas').scrollIntoViewIfNeeded();
    const cb = await page.locator('#rset-ref-canvas').boundingBox();
    await page.mouse.click(cb.x + 40, cb.y + 20);
    assert.strictEqual(await page.inputValue('#rset-hex'), 'C8102E', 'the home row (red) is shown first and a click takes its colour');
    // the wheel zooms (the colour under the pointer stays put)
    await page.mouse.move(cb.x + 40, cb.y + 20); await page.mouse.wheel(0, -300); await page.waitForTimeout(100);
    await page.mouse.click(cb.x + 40, cb.y + 20);
    assert.strictEqual(await page.inputValue('#rset-hex'), 'C8102E');
    // right click picks the colour into the palette: the palette colour it matches, else a new one (Abdul 2026-12-30: not
    // given to the selected colour)
    await page.evaluate(() => { document.getElementById('jed-status').textContent = ''; });
    await page.click('[data-rpaint="flat"]');
    const before2 = await page.locator('#rset-pal button[role=option]').count();
    await page.locator('#rset-pal button[role=option]').first().click();
    const selHex = await page.inputValue('#rset-hex');
    await page.locator('#rset-ref-canvas').scrollIntoViewIfNeeded();
    const cb2 = await page.locator('#rset-ref-canvas').boundingBox();
    await page.mouse.click(cb2.x + 40, cb2.y + 20, { button: 'right' });
    assert.match(await page.textContent('#jed-status'), /Picked C8102E from the reference picture/, 'a right click picks the colour');
    assert.match(await page.textContent('#rset-color-hex'), /^C8102E/);
    assert.ok(await page.locator('#rset-pal button[role=option]').count() >= before2, 'into the palette');
    assert.ok(await page.locator('#rset-pal button[role=option]', { has: page.locator(':scope') }).evaluateAll((bs, h) => bs.some((b) => b.dataset.tip.startsWith('#' + h)), selHex), 'the colour selected before is still in the palette');
    await page.click('[data-rpaint="shaded"]');
    // a picture pasted (Ctrl+V): into the Reference list and shown; its colours taken; the seasons still there
    await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 8; c.height = 8; const x = c.getContext('2d'); x.fillStyle = '#1E9A3C'; x.fillRect(0, 0, 8, 8);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png')), dt = new DataTransfer(); dt.items.add(new File([blob], 'image.png', { type: 'image/png' }));
      document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
    });
    await page.waitForFunction(() => /pasted picture 1/.test(document.getElementById('rset-ref-note').textContent));
    assert.strictEqual(await page.inputValue('#rset-ref-season'), 'paste:0');
    await page.mouse.click(cb.x + 40, cb.y + 20);
    assert.match(await page.textContent('#rset-color-hex'), /^1E9A3C/, 'a click takes the pasted picture\'s colour');
    await page.selectOption('#rset-ref-season', '2026-27');
    await page.waitForFunction(() => /MapleLeafs59/.test(document.getElementById('rset-ref-note').textContent));
    await page.selectOption('#rset-ref-season', 'paste:0');
    await page.waitForFunction(() => /pasted picture 1/.test(document.getElementById('rset-ref-note').textContent));
    await page.selectOption('#rset-ref-season', '2026-27');
    await page.waitForFunction(() => /MapleLeafs59/.test(document.getElementById('rset-ref-note').textContent));
    await page.click('#rset-undo'); await page.click('#rset-undo');
    // Bright: darker keeps the hue (red stays red, not grey); its OKLab lightness follows the bar
    await page.fill('#rset-light', '30'); await page.dispatchEvent('#rset-light', 'change');
    const dark = (await page.inputValue('#rset-hex')).match(/../g).map((h) => parseInt(h, 16));
    assert.ok(dark[0] > 3 * dark[1] && dark[0] > 3 * dark[2] && dark[0] < 200, 'darker red: ' + dark);
    assert.strictEqual(Math.round(Number(await page.inputValue('#rset-light'))), 30);
    // the palette folds to a rail and back
    await page.click('#rset-mid .lg-fold'); assert.ok(await page.isHidden('#rset-hex'));
    await page.click('#rset-mid .lg-rail'); assert.ok(await page.isVisible('#rset-hex'));
    while (await page.isEnabled('#rset-undo')) await page.click('#rset-undo');

    // an NHL 94 season's cartridge colours (Abdul 2026-12-23: Anaheim home went back to the ROM's on Save): saved as their
    // own rows of the season's colours.csv, over the ROM's, and read back from it (only with the ROM in roms/: gen from it)
    const anh = page.locator('#rset-list .item[data-id$=" ANH home"]').first();
    const romGen = fs.existsSync(path.join(__dirname, '..', '..', 'roms', 'nhl94.bin'));
    if (romGen && await anh.count()) {
      await anh.click();
      await page.click('#rset-pc2gen');
      await page.click('#rset-save');
      await page.waitForFunction(() => /Saved 1 jersey/.test(document.getElementById('jed-status').textContent));
      assert.doesNotMatch(await page.textContent('#jed-status'), /not saved/);
      const cols = fs.readdirSync(path.join(LG, 'extras')).map((n) => path.join(LG, 'extras', n, 'colours.csv')).filter((f) => fs.existsSync(f));
      assert.ok(cols.length >= 1, 'an NHL 94 season colours.csv made');
      for (const f of cols) {
        const ls = fs.readFileSync(f, 'latin1').split(/\r?\n/).filter(Boolean);
        assert.strictEqual(ls[0], 'team,palette,colours,name'); assert.deepStrictEqual(ls.slice(1).map((l) => l.split(',').slice(0, 2).join(',')), ['ANH,home'], f);
      }
      // read back: Anaheim home is not edited any more (its saved colours are the ones shown)
      assert.strictEqual(await page.locator('#rset-list .item.edited').count(), 0, 'saved cartridge colours read back');
      await tor.click();
    }

    // after the save the list is read again: Toronto's home still the one open, nothing left to save
    assert.match(await page.textContent('#rset-list [aria-selected="true"]'), /Home/);
    assert.strictEqual(await page.locator('#rset-list .item.edited').count(), 0);

    // a palette colour picked on one jersey and another jersey opened: the sliders paint nothing of the first jersey's spots
    // there (Abdul 2026-12-30, Colorado: an away edit seemed to reach the home)
    await page.click('[data-rpaint="flat"]');
    const hexes = async () => page.locator('#rset-pal button[role=option]').evaluateAll((bs) => bs.map((b) => b.dataset.tip.slice(1, 7)));
    const torAway = page.locator('#rset-list .item[data-id^="20"][data-id$=" TOR away"]').first();
    await torAway.click(); const awayHex = await hexes();
    await tor.click(); const homeHex = await hexes();
    const only = homeHex.findIndex((h) => !awayHex.includes(h));
    assert.ok(only >= 0, 'a home colour the away has not: ' + homeHex + ' / ' + awayHex);
    await page.locator('#rset-pal button[role=option]').nth(only).click();
    await torAway.click();
    await page.fill('#rset-hex', '010203');
    assert.strictEqual(await page.locator('#rset-list .item.edited').count(), 0, 'the away jersey is not painted by the home\'s palette colour');
    assert.match(await page.textContent('#rset-color-name'), /not used yet/);
    // a part's shade dragged onto another: that one takes its colour (Abdul 2026-12-30)
    const shade = (part, i) => page.locator('.rset-part', { has: page.locator('.rset-partname', { hasText: new RegExp('^' + part + '$') }) }).locator('.rset-shade').nth(i);
    const bg = (l) => l.evaluate((b) => b.style.background);
    assert.notStrictEqual(await bg(shade('Body', 0)), await bg(shade('Pants', 0)));
    // (the drag as the browser sends it: dragstart, dragover, drop, dragend)
    const drag = async (from, to) => { const h = await to.elementHandle(); await from.evaluate((a, b) => { const dt = new DataTransfer(), ev = (el, t) => el.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true })); ev(a, 'dragstart'); ev(b, 'dragover'); ev(b, 'drop'); ev(a, 'dragend'); }, h); };
    await drag(shade('Body', 0), shade('Pants', 0));
    assert.strictEqual(await bg(shade('Pants', 0)), await bg(shade('Body', 0)), 'the pants shade took the body\'s colour');
    assert.strictEqual(await page.locator('#rset-list .item.edited').count(), 1);
    await page.click('#rset-undo');
    assert.strictEqual(await page.locator('#rset-list .item.edited').count(), 0, 'Undo puts it back');
    // Back / Forward through the frames looked at (Abdul 2026-12-30)
    if (Number(await page.getAttribute('#rset-frame-slider', 'max')) > 3) {
      const fr = () => page.inputValue('#rset-frame');
      const f0 = await fr(); await page.click('#rset-next'); const f1 = await fr(); await page.click('#rset-next'); await page.click('#rset-next'); const f3 = await fr();
      assert.ok(f0 !== f1 && f1 !== f3, [f0, f1, f3].join(' '));
      await page.click('#rset-fback'); await page.click('#rset-fback'); assert.strictEqual(await fr(), f1);
      await page.click('#rset-fback'); assert.strictEqual(await fr(), f0); assert.ok(await page.isDisabled('#rset-fback'));
      await page.click('#rset-ffwd'); assert.strictEqual(await fr(), f1);
      await page.keyboard.press('Alt+ArrowLeft'); assert.strictEqual(await fr(), f0);
    } else console.log('rjed-all: frame history not checked (no frames without the game files)');
    console.log('rjed-all: ' + items + ' jerseys from ' + rows + ' rows; Toronto home saved into ' + changed.length + ' leagues OK');
  } finally {
    fs.rmSync(LG, { recursive: true, force: true });
  }
});
