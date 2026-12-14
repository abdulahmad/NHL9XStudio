/**
 * Browser: Sound test smoke for every game with playback (93G/94G/95G/96G/93S/94S + NHL 92).
 * Opens Sound test, plays one catalog song (and one SNES effect when roll is set), expects "Playing".
 *
 *   node test/browser/sound-smoke.js
 */
const assert = require('assert');
const { withBrowser } = require('./harness');
const OPTIONAL = /\/api\/games\/\w+\/rom/;

const GAMES = [
  { id: 'nhl92', pick: 'SngTitle' },
  { id: 'nhlpa93', pick: 'SngGoal' },
  { id: 'nhl94', pick: 'NHL94_music_001' },
  { id: 'nhl95', pick: 'TeamSongs BOS' },
  { id: 'nhl96', pick: 'TeamSongs BOS' },
  { id: 'nhlpa93snes', pick: 'SngGoal', roll: true },
  { id: 'nhl94snes', pick: 'SongBrassBonanza' }
];

async function openSound(page, url, gameId) {
  await page.goto(url);
  await page.selectOption('#game', gameId);
  await page.waitForTimeout(600);
  await page.click('#mode-soundtest');
  await page.waitForSelector('#catalog .item', { timeout: 60000 });
}

async function playLabel(page, labelPart) {
  await page.$$eval('#catalog .item', (nodes, part) => {
    const hit = nodes.find((n) => {
      const t = (n.querySelector('.name') || {}).textContent;
      return t.includes(part) || (part === 'SngGoal' && /\$30/.test(t));
    }) || nodes.find((n) => /Songs/.test((n.closest('[data-group]') || {}).getAttribute?.('data-group') || '') && (n.querySelector('.name') || {}).textContent.includes('song'));
    if (!hit) {
      const names = nodes.map((n) => (n.querySelector('.name') || {}).textContent).slice(0, 12);
      throw new Error('no catalog row matching ' + part + '; first rows: ' + names.join(' | '));
    }
    hit.click();
  }, labelPart);
  await page.waitForSelector('#sound-test-toggle', { timeout: 20000 });
  await page.click('#sound-test-toggle');
  await page.waitForFunction(() => /Playing/.test((document.querySelector('.st-status') || {}).textContent || ''), null, { timeout: 45000 });
}

(async () => {
  const ran = await withBrowser('sound-smoke', async ({ url, newPage }) => {
    const page = await newPage(1300);
    for (const g of GAMES) {
      await openSound(page, url, g.id);
      await playLabel(page, g.pick);
      await page.waitForTimeout(800);
      if (g.roll) {
        const songKeys = await page.evaluate(() => {
          const st = window.NhlSoundTestView && window.NhlSoundTestView.seqState && window.NhlSoundTestView.seqState();
          return ((st && st.commands) || []).filter((c) => c.name === 'keyOn').length;
        });
        assert.ok(songKeys >= 3, g.id + ': voice roll key-ons ' + songKeys);
        await page.click('#sound-test-toggle');
        await page.waitForTimeout(400);
        await playLabel(page, '$89');
        const fxKeys = await page.evaluate(() => {
          const st = window.NhlSoundTestView && window.NhlSoundTestView.seqState && window.NhlSoundTestView.seqState();
          return ((st && st.commands) || []).filter((c) => c.name === 'keyOn').length;
        });
        assert.ok(fxKeys >= 1, g.id + ': effect roll key-ons ' + fxKeys);
      }
      if (g.id === 'nhl94') {
        // Realistic organ mod: flip to it while the organ tune plays, keep playing, and run the note check
        await page.click('.st-organ-seg:nth-of-type(2)');
        await page.waitForFunction(() => window.NhlSoundTestView.organMod && /Playing/.test((document.querySelector('.st-status') || {}).textContent || ''), null, { timeout: 30000 });
        await page.click('.st-organ-check');
        await page.waitForSelector('.st-organ-list li', { timeout: 120000 });
        const first = await page.$eval('.st-organ-list li', (li) => li.textContent);
        assert.ok(/cartridge .*D#2.* · mod /.test(first), 'nhl94 organ check: ' + first);
        await page.click('.st-organ-seg:nth-of-type(1)');
        await page.waitForFunction(() => !window.NhlSoundTestView.organMod, null, { timeout: 10000 });
      }
      await page.click('#sound-test-toggle');
      await page.waitForTimeout(300);
    }
    const bad = page.problems.filter((p) => !OPTIONAL.test(p));
    assert.deepStrictEqual(bad, [], bad.join('\n'));
    await page.close();
  });
  if (ran) console.log('sound-smoke: 92/93/94/95/96 Genesis and 93S/94S Sound test play OK (94: Realistic organ mod + note check)');
})().catch((err) => { console.error(err); process.exit(1); });
