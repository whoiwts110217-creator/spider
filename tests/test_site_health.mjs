// 6.6.2: a site's health from a read (extension/lib/site-health.js; idea 528).
//   node --test tests/test_site_health.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { healthOf, healthWords, healthReport, healthCounts, SLOW_SECS, slowMsOf, isSlow } from '../extension/lib/site-health.js';
import { SiteWeb, knotWords } from '../extension/lib/web.js';

const B = 'http://lab.test';
const rows = [
  { url: B + '/', ok: true, title: 'Corner Bike Clinic', ms: 40, type: 'text/html' },
  { url: B + '/hours', ok: true, title: 'Opening hours', ms: 35, type: 'text/html', from: B + '/' },
  { url: B + '/prices', ok: true, title: '', ms: 30, type: 'text/html', from: B + '/' },
  { url: B + '/repairs', ok: true, title: 'Repairs', ms: 3400, type: 'text/html', from: B + '/' },
  { url: B + '/old-offer', ok: false, error: 'HTTP 404', from: B + '/' },
  { url: B + '/down', ok: false, error: 'Failed to fetch', from: B + '/hours' },
  { url: B + '/private/notes', ok: false, error: 'robots.txt says no', from: B + '/' },
  { url: B + '/manual.pdf', ok: false, error: 'not a web page', from: B + '/' },
  { url: B + '/notes.txt', ok: true, title: '', ms: 20, type: 'text/plain', from: B + '/' },
];

test('three lists from what Spider saw: broken links (with the page that linked to them), slow pages, pages with no title', () => {
  const h = healthOf(rows);
  assert.equal(h.slowMs, SLOW_SECS * 1000, 'as Spider ships: slow after 3 seconds');
  assert.deepEqual(h.broken.map((x) => [x.url.slice(B.length), x.why, x.from.slice(B.length)]),
    [['/old-offer', 'HTTP 404', '/'], ['/down', 'could not be reached: Failed to fetch', '/hours']]);
  assert.equal(h.broken[0].code, '404');
  assert.deepEqual(h.slow.map((x) => [x.url.slice(B.length), x.ms]), [['/repairs', 3400]]);
  assert.deepEqual(h.untitled.map((x) => x.url.slice(B.length)), ['/prices'], 'a plain text file has no title to miss');
  assert.deepEqual(h.skipped.map((x) => x.url.slice(B.length)), ['/private/notes', '/manual.pdf'], 'pages Spider chose not to read are never called broken');
  assert.equal(h.read, 5);
  assert.equal(h.pages, 7);
  assert.deepEqual(healthCounts(h), { pages: 7, broken: 2, slow: 1, untitled: 1, skipped: 2, slowMs: 3000 });
});

test('the slow line follows your setting; the slowest come first; a page with no time is never called slow', () => {
  const h = healthOf(rows.concat([{ url: B + '/x', ok: true, title: 'X', ms: 900 }, { url: B + '/y', ok: true, title: 'Y' }]), { slowSecs: 0.5 });
  assert.deepEqual(h.slow.map((x) => x.url.slice(B.length)), ['/repairs', '/x']);
  assert.equal(healthOf(rows, { slowSecs: 'not a number' }).slowMs, 3000);
  assert.equal(healthOf(rows, { slowSecs: '' }).slowMs, 3000);
  assert.equal(healthOf(rows, { slowSecs: 0 }).slowMs, 100, 'never zero: every page would be slow');
});

test('in plain words, one line for the card, and a section for the file', () => {
  const h = healthOf(rows);
  assert.equal(healthWords(h), 'Site health: 2 broken links, 1 slow page (over 3 s), 1 page with no title.');
  assert.equal(healthWords(healthOf([{ url: B + '/', ok: true, title: 'Home', ms: 10 }])),
    'Site health: no broken links, no slow pages (none over 3 s), every page has a title.');
  assert.equal(healthWords(healthOf([])), 'Site health: no pages were read, so there is nothing to say.');
  assert.equal(healthWords(null), 'Site health: no pages were read, so there is nothing to say.');
  const r = healthReport(h);
  assert.match(r, /^SITE HEALTH \(what Spider saw while it read; nothing is guessed\)\nSite health: 2 broken links/);
  assert.match(r, /\nBroken links \(2\):\n- http:\/\/lab\.test\/old-offer \(HTTP 404\), linked from http:\/\/lab\.test\/\n- http:\/\/lab\.test\/down \(could not be reached: Failed to fetch\), linked from http:\/\/lab\.test\/hours/);
  assert.match(r, /\nSlow pages \(over 3 s\) \(1\):\n- http:\/\/lab\.test\/repairs: 3\.4 s \("Repairs"\)/);
  assert.match(r, /\nPages with no title \(1\):\n- http:\/\/lab\.test\/prices/);
  assert.match(r, /Not counted as broken: 2 pages Spider chose not to read/);
  assert.equal(healthReport(healthOf([])), '');
  const many = healthOf(Array.from({ length: 60 }, (_, i) => ({ url: `${B}/gone${i}`, ok: false, error: 'HTTP 410' })));
  assert.match(healthReport(many, 50), /\n- \.\.\. and 10 more$/);
  assert.equal(healthOf([{ url: B + '/s', ok: true, title: 'S', ms: 12345 }], { slowSecs: 1 }).slow[0].ms, 12345);
  assert.match(healthReport(healthOf([{ url: B + '/s', ok: true, title: 'S', ms: 12345 }], { slowSecs: 1 })), /: 12 s/);
});

test('one rule for slow, in the report and on the web: MORE than the line (exactly 3 s is not "over 3 s"); no time is never slow', () => {
  assert.equal(slowMsOf(3), 3000);
  assert.equal(slowMsOf(undefined), 3000);
  assert.equal(slowMsOf(0.05), 100);
  assert.equal(isSlow(3000, 3000), false);
  assert.equal(isSlow(3001, 3000), true);
  for (const none of [undefined, null, '', 'soon', NaN]) assert.equal(isSlow(none, 100), false, String(none));
  assert.deepEqual(healthOf([{ url: B + '/edge', ok: true, title: 'Edge', ms: 3000 }]).slow, []);
});

test('the web: a page the site was slow to answer gets the clock, its knot says how long, and SPHERE loads it', () => {
  const S = 'https://site.test';
  const w = new SiteWeb();
  w.apply({ op: 'start', url: S + '/', pages: 5, depth: 2, slowMs: 1000 });
  assert.equal(w.slowWords(), '', 'nothing slow yet: nothing said');
  w.apply({ op: 'go', url: S + '/' });
  w.apply({ op: 'read', url: S + '/', title: 'Home', chars: 500, ms: 40, slow: false });
  w.apply({ op: 'links', from: S + '/', to: [S + '/a', S + '/b'] });
  w.apply({ op: 'go', url: S + '/a' });
  w.apply({ op: 'read', url: S + '/a', title: 'A', chars: 300, ms: 1530, slow: true });
  w.apply({ op: 'go', url: S + '/b' });
  w.apply({ op: 'read', url: S + '/b', title: 'B', chars: 300, slow: true });            // (no time: never marked)
  assert.deepEqual(w.slowPages().map((k) => k.url), [S + '/a']);
  assert.equal(w.slowWords(), '1 slow page (over 1 s)');
  assert.match(knotWords(w.list[1], ''), / · ⏱ slow: the site took 1\.5 s to answer$/);
  assert.ok(!/slow/.test(knotWords(w.list[0], '')), 'a page that answered quickly says nothing about it');
  assert.equal(w.list[0].ms, 40, 'every page keeps how long it took');
  const back = new SiteWeb();
  assert.ok(back.load(w.snapshot()));
  assert.equal(back.slowMs, 1000);
  assert.equal(back.slowWords(), '1 slow page (over 1 s)');
  const plain = new SiteWeb();
  plain.apply({ op: 'start', url: S + '/', pages: 1 });
  plain.apply({ op: 'read', url: S + '/', title: 'Home', chars: 500 });
  assert.equal(plain.slowWords(), '', 'a web from before 6.6.2 (no times) says nothing about slowness');
});
