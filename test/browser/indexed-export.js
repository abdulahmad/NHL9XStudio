/**
 * Export frame writes an 8-bit indexed PNG (PLTE), not a flattened truecolor canvas PNG.
 * SPA and SPF show the same export buttons; Export all writes that sequence's frames, in order.
 *
 *   node test/browser/indexed-export.js
 */
const assert = require('assert');
const fs = require('fs');
const zlib = require('zlib');
const { unzipStore } = require('../../lib/zip-store');
const { withBrowser } = require('./harness');

function parsePng(buf) {
  assert.deepStrictEqual(Array.from(buf.subarray(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = [];
  let i = 8;
  while (i + 12 <= buf.length) {
    const len = buf.readUInt32BE(i);
    const type = buf.toString('ascii', i + 4, i + 8);
    chunks.push({ type, data: buf.subarray(i + 8, i + 8 + len) });
    i += 12 + len;
    if (type === 'IEND') break;
  }
  return chunks;
}

function assertIndexedPng(bytes, label) {
  const chunks = parsePng(bytes);
  const ihdr = chunks.find((c) => c.type === 'IHDR').data;
  assert.strictEqual(ihdr[8], 8, label + ' bit depth');
  assert.strictEqual(ihdr[9], 3, label + ' is indexed (color type 3), palette in the file');
  const plte = chunks.find((c) => c.type === 'PLTE');
  assert.ok(plte && plte.data.length >= 3 && plte.data.length % 3 === 0, label + ' PLTE present');
  const trns = chunks.find((c) => c.type === 'tRNS');
  assert.ok(trns && trns.data[0] === 0, label + ' sprite color 0 is tRNS transparent');
  const idat = Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data));
  assert.ok(zlib.inflateSync(idat).length > 0, label + ' IDAT');
  return { width: ihdr.readUInt32BE(0), height: ihdr.readUInt32BE(4), colors: plte.data.length / 3 };
}

async function waitExportVisible(page, id) {
  await page.waitForSelector('#' + id, { timeout: 30000 });
  await page.waitForFunction((elId) => {
    const b = document.getElementById(elId);
    return b && !b.classList.contains('is-hidden') && !b.disabled;
  }, id, { timeout: 30000 });
}

async function openExportView(page, href, mode, name) {
  await page.goto(href);
  await page.waitForFunction(({ mode, name }) => {
    const tab = document.getElementById('mode-' + mode);
    const exportAll = document.getElementById('export-all');
    const body = document.body ? document.body.innerText : '';
    return tab && tab.getAttribute('aria-selected') === 'true'
      && exportAll && !exportAll.classList.contains('is-hidden') && !exportAll.disabled
      && body.includes(name);
  }, { mode, name }, { timeout: 30000 });
  await pauseIfPlaying(page);
}

async function pauseIfPlaying(page) {
  const label = await page.textContent('#play');
  if (label && label.trim() === 'Pause') await page.click('#play');
}

async function downloadClick(page, id) {
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.click('#' + id)
  ]);
  return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) };
}

withBrowser('indexed-export', async ({ url, newPage }) => {
  const page = await newPage(1280);
  await page.goto(url + '#game=nhl92&mode=frame');
  await waitExportVisible(page, 'export-frame');
  const frameDl = await downloadClick(page, 'export-frame');
  assert.match(frameDl.name, /\.png$/);
  const info = assertIndexedPng(frameDl.bytes, 'frame');
  console.log('indexed-export: ' + frameDl.name + ' ' + info.width + '×' + info.height + ' PLTE ' + info.colors);

  await openExportView(page, url + '?view=spf#game=nhl92&mode=spf&spf=SPFpad', 'spf', 'SPFpad');
  const spfOne = await downloadClick(page, 'export-frame');
  assert.match(spfOne.name, /SPFpad.*_frame\d+\.png$/);
  assertIndexedPng(spfOne.bytes, 'spf frame');
  const spfAll = await downloadClick(page, 'export-all');
  assert.match(spfAll.name, /SPFpad.*_frames\.zip$/);
  const spfEntries = unzipStore(spfAll.bytes);
  assert.ok(spfEntries.length >= 1 && spfEntries.length <= 8, 'SPFpad export is the run, not the whole bank: ' + spfEntries.length);
  for (const entry of spfEntries) {
    assert.match(entry.name, /SPFpad.*_frame\d+\.png$/);
    assertIndexedPng(Buffer.from(entry.data), entry.name);
  }
  console.log('indexed-export spf: ' + spfAll.name + ' ' + spfEntries.length + ' frames');

  await openExportView(page, url + '?view=spa#game=nhl92&mode=spa&spa=SPApflip', 'spa', 'SPApflip');
  const spaOne = await downloadClick(page, 'export-frame');
  assert.match(spaOne.name, /SPApflip.*_frame\d+\.png$/);
  assertIndexedPng(spaOne.bytes, 'spa frame');
  const spaAll = await downloadClick(page, 'export-all');
  assert.match(spaAll.name, /SPApflip.*_frames\.zip$/);
  const spaEntries = unzipStore(spaAll.bytes);
  assert.ok(spaEntries.length >= 1 && spaEntries.length <= 80, 'SPApflip export is the sequence, not the whole bank: ' + spaEntries.length);
  for (const entry of spaEntries) {
    assert.match(entry.name, /SPApflip.*_frame\d+\.png$/);
    assertIndexedPng(Buffer.from(entry.data), entry.name);
  }
  console.log('indexed-export spa: ' + spaAll.name + ' ' + spaEntries.length + ' frames');
});
