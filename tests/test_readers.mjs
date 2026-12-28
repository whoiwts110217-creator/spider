// Several readers on one site (6.4, extension/lib/engine-research.js): Read a site reads up to "Readers
// at once" pages at the same time, each by its own spider on the web. These tests run the real crawl,
// the real pause between pages, the real robots.txt cache and the real brain-tab queue, with a pretend
// website and a pretend engine around them (no browser).
// Run: node --test tests/test_readers.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Research } from '../extension/lib/engine-research.js';
import { StopError, sleep } from '../extension/lib/util.js';

const S = 'https://garden.test';

// A pretend website: each page has its links and how long it takes to come (ms); ok: false is a 404.
function site(spec) {
  let now = 0, most = 0;
  const calls = [];
  return {
    calls,
    most: () => most,
    async fetchPage(url) {
      now++;
      most = Math.max(most, now);
      calls.push(url);
      const s = spec[url] || { ok: false, ms: 1 };
      try { await sleep(s.ms == null ? 5 : s.ms); } finally { now--; }
      if (s.ok === false) return { url, ok: false, error: 'HTTP 404', text: '', links: [] };
      return { url, ok: true, via: 'light', title: s.title || url.slice(S.length + 1) || 'Home', text: 'The words of ' + url, links: s.links || [] };
    },
  };
}

// The pieces of the engine that Read a site leans on, pretend ones; the crawl itself is the real one.
function engine(settings, fake) {
  const ev = [], results = [], statuses = [];
  const e = Object.assign({}, Research, {
    settings: Object.assign({ crawlRemember: false, crawlDelayMs: 0, crawlRobots: false, renderThin: false }, settings),
    robots: new Map(), lastFetch: new Map(), stopped: false, paused: false, tid: 'T-1',
    ui: { status: (t) => statuses.push(t), log() {}, result: (r) => results.push(r), web: (x) => ev.push(x) },
    silk: { async append() {} },
    check() { if (this.stopped) throw new StopError(); },
    async askPlan(title, plan) { this.plan = plan; return 'auto'; },
    async begin() {}, async end() {}, finish() {}, async endBrain() {},
    failed(err) { return err instanceof StopError ? ['STOPPED', 'stopped by you'] : ['FAILED', String(err.message || err)]; },
    async holdIfPaused() { while (this.paused) { this.check(); await sleep(3); } },
  });
  if (fake) e.fetchPage = fake.fetchPage;
  return { e, ev, results, statuses };
}

// home -> a, b, c, d; each of those -> two pages of its own
const tree = () => {
  const spec = { [S + '/']: { links: ['a', 'b', 'c', 'd'].map((x) => `${S}/${x}`), ms: 4 } };
  for (const x of ['a', 'b', 'c', 'd']) {
    spec[`${S}/${x}`] = { links: [`${S}/${x}1`, `${S}/${x}2`], ms: 8 };
    spec[`${S}/${x}1`] = { ms: 6 };
    spec[`${S}/${x}2`] = { ms: 3 };
  }
  return spec;
};

test('three readers read together, never more at once than set, never more pages than asked', async () => {
  const fake = site(tree()), { e, ev, results } = engine({ crawlReaders: 3 }, fake);
  const r = await e.crawl(S + '/', 9);
  assert.equal(r.status, 'DONE');
  assert.equal(fake.most(), 3, 'three pages were being read at the same moment, and never four');
  assert.equal(fake.calls.length, 9, 'pages being read count against the budget: exactly 9 asked for, 9 read');
  assert.equal(results.at(-1).title, 'Read 9 pages');
  const goes = ev.filter((x) => x.op === 'go');
  assert.deepEqual([...new Set(goes.map((x) => x.reader))].sort(), [0, 1, 2], 'each reader walked to pages');
  assert.equal(ev.find((x) => x.op === 'start').readers, 3, 'the web is told how many spiders to draw');
  assert.ok(ev.filter((x) => x.op === 'read').every((x) => [0, 1, 2].includes(x.reader)), 'every read says which reader read it');
  assert.equal(ev.at(-1).op, 'end');
  assert.match(e.plan[0], /, 3 readers at once$/);
  assert.match(e.plan[1], /no pause between pages \(your setting\): up to 3 pages of a site at the same moment$/);
});

test('one reader reads one page at a time, as before 6.4', async () => {
  const fake = site(tree()), { e, ev, statuses } = engine({}, fake);
  await e.crawl(S + '/', 13);
  assert.equal(fake.most(), 1);
  assert.deepEqual(fake.calls, [S + '/', ...['a', 'b', 'c', 'd'].map((x) => `${S}/${x}`), ...['a', 'b', 'c', 'd'].flatMap((x) => [`${S}/${x}1`, `${S}/${x}2`])],
    'one reader goes level by level, in the order the links were found');
  assert.ok(ev.filter((x) => x.op === 'go').every((x) => x.reader === 0));
  assert.equal(ev.find((x) => x.op === 'start').readers, 1);
  assert.ok(statuses.includes('Reading page 1') && statuses.includes('Reading page 13'));
  assert.ok(!/readers/.test(e.plan.join(' ')), 'the plan says nothing about readers when there is one');
});

test('the result lists pages in the order they were started, not the order they happened to finish', async () => {
  const spec = { [S + '/']: { links: [`${S}/slow`, `${S}/quick`, `${S}/quicker`], ms: 2 },
    [S + '/slow']: { ms: 60, title: 'Slow' }, [S + '/quick']: { ms: 10, title: 'Quick' }, [S + '/quicker']: { ms: 2, title: 'Quicker' } };
  const { e, ev, results } = engine({ crawlReaders: 3 }, site(spec));
  await e.crawl(S + '/', 10);
  assert.deepEqual(ev.filter((x) => x.op === 'read').map((x) => x.title), ['Home', 'Quicker', 'Quick', 'Slow'], 'they finished quickest first');
  assert.deepEqual(results.at(-1).text.split('\n'), ['Site health: no broken links, no slow pages (none over 3 s), every page has a title.',   // (6.6.2)
    '• Home', '• Slow', '• Quick', '• Quicker'], 'the result keeps the order they were started in');
  assert.deepEqual(results.at(-1).file.text.match(/^TITLE: .*/gm), ['TITLE: Home', 'TITLE: Slow', 'TITLE: Quick', 'TITLE: Quicker'], 'and so does the file');
});

test('a page that fails frees its reader, and only pages read count against the budget', async () => {
  const spec = { [S + '/']: { links: ['a', 'gone1', 'b', 'gone2', 'c', 'd'].map((x) => `${S}/${x}`), ms: 2 },
    [S + '/gone1']: { ok: false, ms: 2 }, [S + '/gone2']: { ok: false, ms: 2 } };
  for (const x of ['a', 'b', 'c', 'd']) spec[`${S}/${x}`] = { ms: 6 };
  const fake = site(spec), { e, ev, results } = engine({ crawlReaders: 2 }, fake);
  await e.crawl(S + '/', 4);
  assert.equal(results.at(-1).title, 'Read 4 pages', '4 pages read; the two that failed did not use up the budget');
  assert.equal(fake.calls.length, 6, '4 read and 2 that failed');
  assert.deepEqual(ev.filter((x) => x.op === 'fail').map((x) => [x.url.slice(S.length), x.why]), [['/gone1', 'HTTP 404'], ['/gone2', 'HTTP 404']]);
  assert.equal(fake.most(), 2);
});

test('Stop: no page is handed out after it, every reader finishes its page, then the read ends', async () => {
  const spec = { [S + '/']: { links: ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => `${S}/${x}`), ms: 2 } };
  for (const x of ['a', 'b', 'c', 'd', 'e', 'f']) spec[`${S}/${x}`] = { ms: x === 'a' ? 10 : 40 };
  const fake = site(spec), { e, ev } = engine({ crawlReaders: 3 }, fake);
  const run = e.crawl(S + '/', 20);
  await sleep(8);                                          // home read; a, b and c are being read
  e.stopped = true;
  const r = await run;
  assert.equal(r.status, 'STOPPED');
  assert.deepEqual(fake.calls.map((u) => u.slice(S.length)), ['/', '/a', '/b', '/c'], 'nothing new was handed out after Stop');
  const ops = ev.map((x) => x.op + (x.url ? ' ' + x.url.slice(S.length) : ''));
  assert.deepEqual(ops.filter((x) => /^read /.test(x)).sort(), ['read /', 'read /a', 'read /b', 'read /c'], 'the pages already being read were finished');
  assert.equal(ops.at(-1), 'end', '"end" comes after every reader is done');
  assert.equal(ev.at(-1).status, 'STOPPED');
});

test('Pause takes hold before the next page is handed out; Resume carries on (before 6.4 Read a site did not pause)', async () => {
  const spec = { [S + '/']: { links: ['a', 'b', 'c', 'd'].map((x) => `${S}/${x}`), ms: 2 } };
  for (const x of ['a', 'b', 'c', 'd']) spec[`${S}/${x}`] = { ms: 10 };
  const fake = site(spec), { e } = engine({ crawlReaders: 2 }, fake);
  const run = e.crawl(S + '/', 20);
  await sleep(6);                                          // home read; a and b are being read
  e.paused = true;
  await sleep(40);
  assert.deepEqual(fake.calls.map((u) => u.slice(S.length)), ['/', '/a', '/b'], 'paused: a and b finished, c and d wait');
  e.paused = false;
  const r = await run;
  assert.equal(r.status, 'DONE');
  assert.deepEqual(fake.calls.map((u) => u.slice(S.length)), ['/', '/a', '/b', '/c', '/d']);
});

test('a reader that breaks ends the read with the problem, and is never lost', async () => {
  const fake = site(tree()), { e, ev, results } = engine({ crawlReaders: 3 }, fake);
  const real = fake.fetchPage;
  e.fetchPage = async (url) => { if (url === S + '/c') { await sleep(1); throw new Error('the pretend page broke'); } return real(url); };
  const r = await e.crawl(S + '/', 13);
  assert.equal(r.status, 'FAILED');
  assert.equal(r.note, 'the pretend page broke');
  assert.equal(ev.at(-1).op, 'end');
  assert.equal(results.length, 0, 'no "Read N pages" result for a read that broke (the engine shows the problem)');
});

test('the pause between pages holds per site, however many readers: they take turns', async () => {
  const { e } = engine({ crawlDelayMs: 40 });
  const at = [];
  const t0 = Date.now();
  await Promise.all([1, 2, 3].map(async (i) => { await e.polite(`${S}/p${i}`); at.push(Date.now() - t0); }));
  at.sort((a, b) => a - b);
  assert.ok(at[0] < 25, 'the first goes at once: ' + at);
  assert.ok(at[1] - at[0] >= 39 && at[2] - at[1] >= 39, 'each next page waits its turn, the pause apart from the moment the last really started: ' + at);
  assert.equal(e.siteTurns.size, 0, 'no turns left waiting');
  const other = Date.now();
  await e.polite('https://other.test/x');
  assert.ok(Date.now() - other < 25, 'another website does not wait for this one');
});

test('Stop ends a reader\'s wait for its turn at once', async () => {
  const { e } = engine({ crawlDelayMs: 5000 });
  await e.polite(`${S}/a`);
  const t0 = Date.now(), waiting = e.polite(`${S}/b`);
  await sleep(20);
  e.stopped = true;
  await waiting;
  assert.ok(Date.now() - t0 < 600, 'it did not sit out the 5 s pause');
});

test('robots.txt is fetched once per site, even when readers reach a new site at the same moment', async () => {
  const was = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async (url) => { n++; await sleep(10); return { ok: true, async text() { return 'User-agent: *\nDisallow: /private\n'; }, url }; };
  try {
    const { e } = engine({});
    const got = await Promise.all([`${S}/a`, `${S}/private/notes`, `${S}/b`].map((u) => e.robotsAllow(u)));
    assert.deepEqual(got, [true, false, true]);
    assert.equal(n, 1, 'one robots.txt for three readers');
    assert.equal(await e.robotsAllow(`${S}/private/x`), false);
    assert.equal(n, 1, 'and it is kept');
  } finally { globalThis.fetch = was; }
});

test('the brain tab reads one page at a time: readers queue for it', async () => {
  const { e } = engine({});
  let now = 0, most = 0;
  e.brainPage = async (url) => {
    now++; most = Math.max(most, now);
    await sleep(8);
    return { async info() { return { url, title: 'T ' + url }; }, async dom(what) { if (what === 'links') { now--; return []; } return 'words'; } };
  };
  const got = await Promise.all(['a', 'b', 'c'].map((x) => e.renderPage(`${S}/${x}`)));
  assert.equal(most, 1, 'never two pages in the brain tab at once');
  assert.deepEqual(got.map((p) => [p.ok, p.title]), [[true, `T ${S}/a`], [true, `T ${S}/b`], [true, `T ${S}/c`]]);
  e.brainPage = async () => { throw new Error('no tab'); };
  assert.equal((await e.renderPage(`${S}/x`)).ok, false);
  e.brainPage = async (url) => ({ async info() { return { url, title: 'after' }; }, async dom() { return ''; } });
  assert.equal((await e.renderPage(`${S}/y`)).title, 'after', 'a page that broke in the tab does not keep the others waiting');
});
