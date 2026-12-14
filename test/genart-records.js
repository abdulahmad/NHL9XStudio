/**
 * lib/genart-records.js: the Generated art page's records (art/generated.csv) and what "Re-run all Auto" does with each
 * picture: Auto is always made again; a fallback is looked at again when its source or maker changed, and is asked about
 * otherwise (or when it has no record yet); an edited picture is skipped, flagged when its source changed, and remade only
 * when asked to. The fingerprints are stable and tell bytes, strings and their order apart; the csv round-trips.
 *
 *   node test/genart-records.js
 */
const assert = require('assert');
const R = require('../lib/genart-records');

// fingerprints
const h1 = R.hash(new Uint8Array([1, 2, 3]), 'abc', null);
assert.match(h1, /^[0-9a-f]{16}$/);
assert.strictEqual(h1, R.hash(new Uint8Array([1, 2, 3]), 'abc', null), 'the same inputs, the same fingerprint');
assert.notStrictEqual(R.hash('ab', 'c'), R.hash('a', 'bc'), 'parts are kept apart');
assert.notStrictEqual(R.hash(new Uint8Array([1, 2, 3])), R.hash(new Uint8Array([1, 2, 4])), 'one byte changes it');
assert.notStrictEqual(R.hash(null), R.hash(''), 'a missing file is not an empty one');
assert.strictEqual(R.hash(Buffer.from([9, 8])), R.hash(new Uint8Array([9, 8])), 'a Buffer reads as its bytes');

// the plan
const it = (kind, key, state, source, code) => ({ kind, key, state, source, code: code || 'c1' });
const items = [
  it('icepic', 'BOS', 'auto', 's1'),          // auto, record up to date: still made again
  it('icepic', 'TOR', 'auto', 's2'),          // auto, no record
  it('ice', 'BOS away', 'fb', 's3'),          // fallback, source changed
  it('ice', 'TOR away', 'fb', 's4', 'c2'),    // fallback, maker changed
  it('ice', 'MTL away', 'fb', 's5'),          // fallback, unchanged
  it('icepic', 'MTL', 'fb', 's6'),            // fallback, no record (made before records)
  it('crest', 'BOS home', 'edit', 's7'),      // edited, source unchanged
  it('crest', 'TOR home', 'edit', 's8'),      // edited, source changed
  it('crest', 'MTL home', 'edit', 's9'),      // edited, no record
];
const recs = new Map();
const put = (kind, key, state, source, code) => recs.set(kind + '|' + key, { kind, key, state, source, code: code || 'c1', made: '2026-12-13' });
put('icepic', 'BOS', 'auto', 's1'); put('ice', 'BOS away', 'fb', 'old'); put('ice', 'TOR away', 'fb', 's4', 'c1'); put('ice', 'MTL away', 'fb', 's5');
put('crest', 'BOS home', 'edit', 's7'); put('crest', 'TOR home', 'edit', 'old');
const acts = (o) => Object.fromEntries(R.plan(items, recs, o).map((x) => [x.item.kind + ' ' + x.item.key, x.act + (x.changed ? '!' : '')]));
assert.deepStrictEqual(acts(), {
  'icepic BOS': 'remake', 'icepic TOR': 'remake', 'ice BOS away': 'remake', 'ice TOR away': 'remake', 'ice MTL away': 'ask',
  'icepic MTL': 'ask', 'crest BOS home': 'skip', 'crest TOR home': 'skip!', 'crest MTL home': 'skip' });
const fb = acts({ fallbacks: true });
assert.strictEqual(fb['ice MTL away'], 'remake'); assert.strictEqual(fb['icepic MTL'], 'remake'); assert.strictEqual(fb['crest TOR home'], 'skip!');
const ed = acts({ edited: true });
assert.strictEqual(ed['crest BOS home'], 'remake'); assert.strictEqual(ed['crest TOR home'], 'remake!'); assert.strictEqual(ed['ice MTL away'], 'ask', 'remaking edits does not tick the fallbacks');
assert.deepStrictEqual(R.counts(R.plan(items, recs, {})), { remake: 4, auto: 2, fbChanged: 2, ask: 2, skip: 3, needsLook: 1, edited: 3 });

// the csv
const out = new Map(); for (const x of items) out.set(R.idOf(x), R.record(x, null, '2026-12-14'));
const txt = R.format(out);
assert.strictEqual(txt.split('\n')[0], 'kind,key,state,source,code,made');
assert.strictEqual(txt.split('\n')[1], 'crest,BOS home,edit,s7,c1,2026-12-14', 'sorted by kind and key');
assert.deepStrictEqual(R.parse(txt), new Map([...out].sort((a, b) => (a[0] < b[0] ? -1 : 1))));
assert.strictEqual(R.parse('kind,key,state,source,code,made\ncrest,BOS home,weird,1,2,3\n').size, 0, 'an unknown state is ignored');
assert.strictEqual(R.format(new Map()), 'kind,key,state,source,code,made\n');
console.log('genart-records: ok');
