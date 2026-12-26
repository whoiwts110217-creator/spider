// What changed since the last read (6.3, extension/lib/web-memory.js): Spider keeps a fingerprint of
// each page of a site it read (never its words) and compares the next read with it.
// Run: node --test tests/test_webmem.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../extension/lib/web-memory.js';

const T0 = Date.UTC(2026, 11, 20, 10, 31);
const page = (title, text) => ({ ok: true, title, text });

test('a memo keeps codes, never words; lines are folded and counted once', () => {
  const m = M.memo(page('Roses', 'Roses like sun.\n\n  Roses   like sun.\nWater the roots.'), T0);
  assert.equal(m.ok, true);
  assert.equal(m.t, 'Roses');
  assert.deepEqual(m.k, [M.fnv('Roses like sun.'), M.fnv('Water the roots.')], 'the same line twice is one code');
  assert.equal(m.h, M.fnv('Roses like sun.\nRoses like sun.\nWater the roots.'));
  assert.ok(!JSON.stringify(m).includes('sun'), 'no words are kept');
  assert.equal(m.a, Math.round(T0 / 1000));
  const f = M.memo({ ok: false, error: 'HTTP 404' }, T0);
  assert.deepEqual(f, { ok: false, e: 'HTTP 404', a: Math.round(T0 / 1000) });
  assert.equal(M.memo(page('Long', Array.from({ length: 900 }, (_, i) => 'line ' + i).join('\n'))).k.length, M.LINES_MOST);
});

test('each kind of change: new, the same, changed (with its new lines), fails, works again', () => {
  const a = M.memo(page('Roses', 'Roses like sun.\nWater the roots.\nPrune in March.'));
  assert.equal(M.pageChange(undefined, a, '').change, 'new');
  assert.equal(M.pageChange(a, M.memo(page('Roses', 'Roses   like sun.\nWater the roots.\nPrune in March.')), '').change, 'same', 'spaces are not a change');
  const text = 'Roses like sun.\nWater the roots.\nRose pruning day is March 3.\nBring gloves.';
  const ch = M.pageChange(a, M.memo(page('Roses', text)), text);
  assert.equal(ch.change, 'changed');
  assert.deepEqual(ch.added, ['Rose pruning day is March 3.', 'Bring gloves.']);
  assert.equal(ch.addedN, 2);
  assert.equal(ch.goneN, 1, '"Prune in March." is gone');
  assert.equal(ch.title, null);
  const t2 = M.pageChange(a, M.memo(page('Roses and more', 'Roses like sun.\nWater the roots.\nPrune in March.')), '');
  assert.equal(t2.change, 'changed', 'a new title is a change');
  assert.deepEqual(t2.title, { was: 'Roses', now: 'Roses and more' });
  const gone = M.memo({ ok: false, error: 'HTTP 404' });
  assert.deepEqual([M.pageChange(a, gone, '').change, M.pageChange(a, gone, '').why], ['fails', 'HTTP 404']);
  assert.equal(M.pageChange(gone, gone, '').change, 'same', 'still failing is no change');
  assert.equal(M.pageChange(gone, a, '').change, 'back');
  assert.equal(M.pageChange(undefined, a, '', 8, false).change, 'first', 'found on a page Spider had not read: not new to the site, only to Spider');
  assert.equal(M.pageChange(M.seen(), a, '').change, 'first', 'only seen as a link last time: read for the first time');
  assert.equal(M.pageChange(M.seen(), gone, '').change, 'same');
  assert.equal(M.pageChange(undefined, gone, '').change, 'same', 'a page that never worked is no change');
  const many = Array.from({ length: 20 }, (_, i) => 'new ' + i).join('\n');
  const big = M.pageChange(a, M.memo(page('Roses', many)), many, 3);
  assert.equal(big.added.length, 3);
  assert.equal(big.addedN, 20);
});

test('merge keeps what this read did not reach; tally and words', () => {
  const before = M.merge(null, 'https://g.test', {
    'https://g.test/': M.memo(page('Home', 'Welcome'), T0),
    'https://g.test/a': M.memo(page('A', 'Alpha'), T0),
    'https://g.test/far': M.memo(page('Far', 'Far away'), T0),
  }, T0);
  assert.equal(before.reads, 1);
  const now = { 'https://g.test/': M.memo(page('Home', 'Welcome back'), T0 + 6e4), 'https://g.test/b': M.memo(page('B', 'Beta'), T0 + 6e4) };
  const rec = M.merge(before, 'https://g.test', now, T0 + 6e4);
  assert.equal(rec.reads, 2);
  assert.deepEqual(Object.keys(rec.pages).sort(), ['https://g.test/', 'https://g.test/a', 'https://g.test/b', 'https://g.test/far']);
  assert.equal(rec.pages['https://g.test/'].h, M.fnv('Welcome back'), 'this read wins');
  const keep = M.merge(rec, 'https://g.test', { 'https://g.test/a': M.seen(T0 + 9e4), 'https://g.test/c': M.seen(T0 + 9e4) }, T0 + 9e4);
  assert.equal(keep.pages['https://g.test/a'].h, M.fnv('Alpha'), 'a link seen never hides a page Spider read');
  assert.equal(keep.pages['https://g.test/c'].q, 1);
  const changes = { 'https://g.test/': { change: 'changed' }, 'https://g.test/b': { change: 'new' }, 'https://g.test/x': { change: 'first' } };
  const c = M.tally(changes, before, new Set(['https://g.test/', 'https://g.test/b', 'https://g.test/x']));
  assert.deepEqual(c, { new: 1, first: 1, changed: 1, same: 0, fails: 0, back: 0, unseen: 2 });
  assert.equal(M.anyChange(c), true);
  assert.equal(M.anyChange({ new: 0, first: 3, changed: 0, same: 4, fails: 0, back: 0, unseen: 0 }), false, 'reading more of a site is not a change of the site');
  const d = new Date(before.at);
  const when = `${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]} ${d.getDate()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  assert.equal(M.sayChanges(c, before.at), `Since ${when}: 1 new · 1 changed · 0 the same · 1 read for the first time · 2 not checked this time`);
  assert.match(M.sayChanges(c, null), /^First read of this site/);
});

test('the change report names each page and its new lines', () => {
  const rows = [
    { url: 'https://g.test/ponds', title: 'Ponds', change: 'new' },
    { url: 'https://g.test/roses', title: 'Roses', change: 'changed', added: ['Rose pruning day is March 3.'], addedN: 3, goneN: 1 },
    { url: 'https://g.test/about', title: 'About', change: 'fails', why: 'HTTP 404' },
    { url: 'https://g.test/herbs', title: 'Herbs', change: 'same' },
    { url: 'https://g.test/deep', title: 'Deep page', change: 'first' },
  ];
  const r = M.changeReport(rows, { new: 1, changed: 1, same: 1, fails: 1, back: 0, unseen: 0 }, new Date(T0).toISOString());
  assert.match(r, /^WHAT CHANGED SINCE [A-Z]{3} \d+, \d\d:\d\d\n/);
  assert.match(r, /New pages:\n\+ Ponds \(https:\/\/g\.test\/ponds\)\n/);
  assert.match(r, /\* Roses \(https:\/\/g\.test\/roses\): 3 new lines, 1 gone\n {4}\+ Rose pruning day is March 3\.\n {4}\(and 2 more new lines\)/);
  assert.match(r, /Pages that now fail:\n- About \(https:\/\/g\.test\/about\) \(HTTP 404\)/);
  assert.ok(!r.includes('Herbs'), 'pages that did not change are only counted');
  assert.match(r, /Read for the first time \(not new to the site: Spider had not read them before\):\n {2}Deep page/);
  assert.match(M.changeReport([], {}, null), /First read of this site/);
});

test('stored per site, the oldest sites forgotten first, and forgotten on request', async () => {
  const box = {};
  const store = {
    async get(k) { return { [k]: box[k] }; },
    async set(o) { Object.assign(box, JSON.parse(JSON.stringify(o))); },
    async remove(ks) { for (const k of [].concat(ks)) delete box[k]; },
  };
  for (let i = 1; i <= 4; i++) await M.saveMemory(store, M.merge(null, `https://s${i}.test`, { [`https://s${i}.test/`]: M.memo(page('S', 'x' + i)) }, T0 + i * 1000), 3);
  assert.deepEqual((await M.memoryIndex(store)).map((x) => x.origin), ['https://s4.test', 'https://s3.test', 'https://s2.test']);
  assert.equal(await M.loadMemory(store, 'https://s1.test'), null, 'the oldest site was forgotten');
  assert.equal((await M.loadMemory(store, 'https://s3.test')).pages['https://s3.test/'].h, M.fnv('x3'));
  await M.saveMemory(store, M.merge(await M.loadMemory(store, 'https://s2.test'), 'https://s2.test', {}, T0 + 9000), 3);
  assert.deepEqual((await M.memoryIndex(store)).map((x) => x.origin), ['https://s2.test', 'https://s4.test', 'https://s3.test'], 'a site read again is the newest');
  assert.equal(await M.forgetMemory(store, 'https://s4.test'), 1);
  assert.equal(await M.loadMemory(store, 'https://s4.test'), null);
  assert.equal(await M.forgetMemory(store), 2);
  assert.deepEqual(await M.memoryIndex(store), []);
  assert.deepEqual(Object.keys(box), [M.INDEX]);
  const broken = { async get() { throw new Error('no storage'); } };
  assert.equal(await M.loadMemory(broken, 'https://x.test'), null, 'a storage problem never stops a read');
});

test('Ignore numbers when comparing: a date, a time or a counter is no change; words still are; codes made one way are never compared with the other', () => {
  assert.equal(M.cmpOf({ ignoreNumbers: true }), 'numbers');
  assert.equal(M.cmpOf({}), '');
  assert.equal(M.lineKey('Updated Dec 20, 2026 at 10:31 · 1,204 visits · $19.99', 'numbers'), 'Updated Dec #, # at # · # visits · $#');
  assert.equal(M.lineKey('Updated 10:31', ''), 'Updated 10:31', 'as shipped, every character counts');
  const was = page('Deals for Dec 20', 'Our deals\nUpdated 10:31\n1,204 visits today');
  const now = page('Deals for Dec 21', 'Our deals\nUpdated 10:32\n1,377 visits today');
  const a = M.memo(was, T0), b = M.memo(now, T0);
  assert.equal(M.pageChange(a, b, now.text).change, 'changed', 'as shipped: changed');
  const an = M.memo(was, T0, 'numbers'), bn = M.memo(now, T0, 'numbers');
  assert.deepEqual([an.h === bn.h, an.k.join() === bn.k.join()], [true, true], 'numbers left out: the same codes');
  assert.equal(an.t, 'Deals for Dec 20', 'the title is kept as it was, for showing');
  const same = M.pageChange(an, bn, now.text, 8, true, 'numbers');
  assert.deepEqual([same.change, same.title], ['same', null], 'and the title with a new date is the same title');
  const words = page('Deals for Dec 21', 'Our deals\nUpdated 10:33\n1,500 visits today\nFree delivery this week');
  const ch = M.pageChange(an, M.memo(words, T0, 'numbers'), words.text, 8, true, 'numbers');
  assert.deepEqual([ch.change, ch.added], ['changed', ['Free delivery this week']], 'new words are still a change, and only they are shown');
  assert.equal(M.merge(null, 'https://site.test', {}, T0, 'numbers').cmp, 'numbers', 'the record says how its codes were made');
  assert.equal(M.merge(null, 'https://site.test', {}, T0).cmp, '');
  assert.match(M.AFRESH, /Ignore numbers when comparing/);
});

// 6.5.2: the two caps are settings, and a change Spider cannot show as lines says why
test('lines remembered per page: a cap from Settings, and a change past it is said in words', async () => {
  const WM2 = await import('../extension/lib/web-memory.js');
  const page = (lines, title = 'T') => ({ ok: true, title, text: lines.join('\n') });
  const long = Array.from({ length: 30 }, (_, i) => `line number ${i + 1} of a long page`);
  const m1 = WM2.memo(page(long), 1000, '', 10);
  assert.equal(m1.k.length, 10);
  assert.equal(m1.n, 30);
  assert.ok(WM2.cutShort(m1));
  // a change on line 25, past the 10 lines compared: changed, nothing to show, and the words say why
  const changed = long.slice(); changed[24] = 'something new down here';
  const m2 = WM2.memo(page(changed), 2000, '', 10);
  const ch = WM2.pageChange(m1, m2, changed.join('\n'), 8, true, '');
  assert.equal(ch.change, 'changed');
  assert.equal(ch.addedN, 0);
  assert.equal(ch.goneN, 0);
  assert.equal(ch.quiet, 'past');
  assert.equal(ch.range, 10);
  assert.match(WM2.quietWords(ch), /past the first 10 lines Spider compares/);
  // raised to 100 between two reads: the lines the old record never covered are not called new
  const m3 = WM2.memo(page(changed), 3000, '', 100);
  assert.ok(!WM2.cutShort(m3));
  const ch2 = WM2.pageChange(m1, m3, changed.join('\n'), 8, true, '');
  assert.equal(ch2.addedN, 0, 'nothing past the 10 lines the old record had counts as new');
  assert.equal(ch2.quiet, 'past');
  // the same lines in another order: said as that
  const short = ['alpha line', 'beta line', 'gamma line'];
  const a = WM2.memo(page(short), 1000), b = WM2.memo(page([short[2], short[0], short[1]]), 2000);
  const ch3 = WM2.pageChange(a, b, [short[2], short[0], short[1]].join('\n'), 8, true, '');
  assert.equal(ch3.quiet, 'order');
  assert.match(WM2.quietWords(ch3), /different order/);
  // and the report says it on the page's line
  const rep = WM2.changeReport([{ url: 'https://x.test/a', title: 'A', change: 'changed', added: [], addedN: 0, goneN: 0, quiet: 'past', range: 10 }],
    { changed: 1, same: 0 }, new Date(0).toISOString());
  assert.match(rep, /0 new lines, 0 gone \(the change is past the first 10 lines/);
  // a record from before 6.5.2 (no n) with 400 codes counts as cut short; with fewer, as whole
  assert.ok(WM2.cutShort({ ok: true, k: Array.from({ length: 400 }, (_, i) => 'c' + i) }));
  assert.ok(!WM2.cutShort({ ok: true, k: ['a', 'b'] }));
});

test('pages remembered per site: merge keeps the newest this-many', async () => {
  const WM2 = await import('../extension/lib/web-memory.js');
  const pages = {};
  for (let i = 0; i < 250; i++) pages[`https://x.test/p${i}`] = { ok: true, t: 'p' + i, h: 'h', k: [], a: i };
  const rec = WM2.merge(null, 'https://x.test', pages, 5000, '', 100);
  assert.equal(Object.keys(rec.pages).length, 100);
  assert.ok(rec.pages['https://x.test/p249'] && !rec.pages['https://x.test/p0'], 'the ones seen longest ago go first');
  assert.equal(Object.keys(WM2.merge(null, 'https://x.test', pages, 5000, '').pages).length, 250, 'the shipped 3000 keeps all 250');
});
