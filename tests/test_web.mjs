// Spider's web (6.2, extension/lib/web.js): the site Read site reads, as an orb web that grows while
// Spider reads it. These tests feed it the events Read site sends and check what it would draw.
// Run: node --test tests/test_web.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SiteWeb, knotLabel, hostOf } from '../extension/lib/web.js';

const S = 'https://site.test';
// A small read: the hub links to three pages; the first links on to two more (one of them back home).
function small(o) {
  const w = new SiteWeb(o);
  w.apply({ op: 'start', url: S + '/', pages: 10, depth: 3 });
  w.apply({ op: 'go', url: S + '/' });
  w.apply({ op: 'read', url: S + '/', title: 'Home', chars: 900, via: 'light' });
  w.apply({ op: 'links', from: S + '/', to: [S + '/a', S + '/b', S + '/c'] });
  w.apply({ op: 'go', url: S + '/a' });
  w.apply({ op: 'read', url: S + '/a', title: 'Page A', chars: 400, via: 'browser' });
  w.apply({ op: 'links', from: S + '/a', to: [S + '/a/1', S + '/a/2', S + '/b'], cross: [S + '/'] });
  return w;
}

test('the web grows from the events Read site sends: knots, states and counts', () => {
  const w = small();
  assert.equal(w.host, 'site.test');
  assert.deepEqual(w.list.map((k) => [k.url.slice(S.length), k.depth, k.parent]),
    [['/', 0, -1], ['/a', 1, 0], ['/b', 1, 0], ['/c', 1, 0], ['/a/1', 2, 1], ['/a/2', 2, 1]]);
  assert.deepEqual(w.counts(), { pages: 6, read: 2, reading: 0, waiting: 4, failed: 0, refused: 0, more: 0 });
  assert.equal(w.get(S + '/a').via, 'browser');
  assert.equal(w.get(S + '/a').n, 2, 'the second page read');
  assert.deepEqual(w.cross, [[1, 2]], 'a link to a page already in the web is a thread, not a new knot; the way back home is how /a was found');
  w.apply({ op: 'go', url: S + '/b' });
  assert.equal(w.counts().reading, 1);
  w.apply({ op: 'fail', url: S + '/b', why: 'HTTP 404' });
  w.apply({ op: 'skip', url: S + '/c', why: 'robots.txt says no' });
  const c = w.counts();
  assert.deepEqual([c.read, c.reading, c.failed, c.refused, c.waiting], [2, 0, 1, 1, 2]);
  assert.match(w.summary(), /^2 read · 2 waiting · 1 could not be read · 1 refused/);
  w.apply({ op: 'end', status: 'DONE', read: 2 });
  assert.equal(w.status, 'DONE');
});

test('the spider walks only when Spider starts reading another page, along the threads', () => {
  const w = small();
  assert.equal(w.walks, 1, 'from the hub to /a (the hub itself was where it stood)');
  const r = w.apply({ op: 'go', url: S + '/a/2' });
  assert.deepEqual(r.walk, { from: 1, to: 5, reader: 0 });
  assert.deepEqual(w.route(5, 3), [5, 1, 0, 3], 'from /a/2 back to /a, home, then out to /c');
  assert.deepEqual(w.route(4, 5), [4, 1, 5], 'siblings meet at their page');
  assert.deepEqual(w.route(2, 2), [2]);
  assert.deepEqual(w.route(-1, 2), [2]);
  assert.equal(w.apply({ op: 'go', url: S + '/a/2' }).walk, null, 'reading the page it stands on: no walk');
  assert.equal(w.apply({ op: 'go', url: S + '/not-drawn' }).walk, null, 'a page not in the web: no walk');
  assert.equal(w.apply({ op: 'read', url: S + '/x' }).walk, null);
});

test('the layout: the hub in the middle, depth d on ring d, links inside their page\'s slice, inside the box', () => {
  const w = small();
  const { pos, rings, cx, cy } = w.layout(400, 300, 14);
  assert.deepEqual([pos[0].x, pos[0].y], [200, 150]);
  assert.equal(rings.length, 2, 'one ring for each depth the web has so far (here 2), so the web fills the box');
  assert.equal(rings[1].rx, 186, 'the deepest ring reaches the edge, less the padding');
  for (const k of w.list) {
    const p = pos[k.id];
    assert.ok(p.x >= 13.9 && p.x <= 386.1 && p.y >= 13.9 && p.y <= 286.1, `knot ${k.url} in the box`);
    if (k.depth) {
      const e = ((p.x - cx) / rings[k.depth - 1].rx) ** 2 + ((p.y - cy) / rings[k.depth - 1].ry) ** 2;
      assert.ok(Math.abs(e - 1) < 1e-9, `knot ${k.url} on ring ${k.depth}`);
    }
  }
  // /a's links sit near /a, not across the web
  const near = (i, j) => Math.abs(Math.atan2(Math.sin(pos[i].a - pos[j].a), Math.cos(pos[i].a - pos[j].a)));
  assert.ok(near(4, 1) < near(4, 3) && near(5, 1) < near(5, 3), 'a page\'s links lie in its slice');
  // stable: an event that adds no knots and no links moves nothing
  const before = JSON.stringify(w.layout(400, 300).pos);
  w.apply({ op: 'go', url: S + '/b' });
  w.apply({ op: 'fail', url: S + '/b', why: 'HTTP 500' });
  assert.equal(JSON.stringify(w.layout(400, 300).pos), before);
});

test('past the most knots drawn, links are counted on their page, never drawn: no lag ball', () => {
  const w = new SiteWeb({ most: 10 });
  w.apply({ op: 'start', url: S + '/', pages: 500, depth: 2 });
  w.apply({ op: 'read', url: S + '/', title: 'Home' });
  w.apply({ op: 'links', from: S + '/', to: Array.from({ length: 40 }, (_, i) => `${S}/p${i}`) });
  assert.equal(w.list.length, 10);
  assert.equal(w.more, 31);
  assert.equal(w.get(S + '/').more, 31);
  assert.match(w.summary(), /31 more links not drawn/);
  const big = new SiteWeb({ most: 150 });
  big.apply({ op: 'start', url: S + '/', pages: 500, depth: 3, most: 25 });
  assert.equal(big.most, 25, 'the start event carries the setting');
  const cross = new SiteWeb({ crossMost: 2 });
  cross.apply({ op: 'start', url: S + '/' });
  cross.apply({ op: 'links', from: S + '/', to: [S + '/a', S + '/b', S + '/c'] });
  cross.apply({ op: 'links', from: S + '/a', to: [], cross: [S + '/b', S + '/c'] });
  cross.apply({ op: 'links', from: S + '/b', to: [], cross: [S + '/c', S + '/a'] });
  assert.equal(cross.cross.length, 2, 'cross threads are capped too, and each pair counts once');
});

test('events before a read starts, and a new read, start clean', () => {
  const w = new SiteWeb();
  assert.equal(w.apply({ op: 'links', from: S + '/', to: [S + '/a'] }).walk, null);
  assert.equal(w.list.length, 0, 'SPHERE opened mid-read waits for a snapshot');
  const v = small();
  v.apply({ op: 'start', url: 'https://other.test/start', depth: 2 });
  assert.deepEqual(v.counts(), { pages: 1, read: 0, reading: 0, waiting: 1, failed: 0, refused: 0, more: 0 });
  assert.equal(v.host, 'other.test');
  assert.equal(v.walks, 0);
  const z = small();
  z.apply({ op: 'go', url: S + '/c' });
  z.apply({ op: 'end', status: 'STOPPED' });
  assert.equal(z.counts().reading, 0, 'stopped mid-page: that page is waiting again');
});

test('a snapshot draws the same web elsewhere (SPHERE joins in the middle of a read)', () => {
  const w = small();
  w.apply({ op: 'skip', url: S + '/c', why: 'your Never list' });
  const copy = new SiteWeb();
  assert.equal(copy.load(JSON.parse(JSON.stringify(w.snapshot()))), true);
  assert.deepEqual(copy.counts(), w.counts());
  assert.deepEqual(copy.layout(500, 400).pos, w.layout(500, 400).pos);
  assert.deepEqual(copy.route(5, 3), w.route(5, 3));
  copy.apply({ op: 'go', url: S + '/a/1' });
  assert.equal(copy.get(S + '/a/1').state, 'reading', 'and it carries on from there');
  assert.equal(copy.load({ v: 2 }), false);
});

test('labels and hosts', () => {
  assert.equal(knotLabel({ title: 'Widget   Store', url: S + '/store' }), 'Widget Store');
  assert.equal(knotLabel({ title: '', url: S + '/a/b?x=1' }), '/a/b?x=1');
  assert.equal(knotLabel({ title: 'x'.repeat(50) }, 10), 'xxxxxxxxx…');
  assert.equal(hostOf('not a url'), '');
});

// ------------------------------------------------------------------ the drawing (lib/web-draw.js)
// A stand-in canvas (every drawing call does nothing) and a clock and animation frames the test
// moves by hand, so what the board does between frames can be checked exactly.
const clock = { t: 1000, frames: [] };
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock.t }, configurable: true, writable: true });
globalThis.requestAnimationFrame = (fn) => { clock.frames.push(fn); return clock.frames.length; };
globalThis.cancelAnimationFrame = () => {};
function pump(ms = 16, most = 400) {           // run frames until nothing moves (or most frames)
  let n = 0;
  while (clock.frames.length && n < most) { clock.t += ms; const q = clock.frames.splice(0); for (const f of q) f(clock.t); n++; }
  return n;
}
function fakeCanvas(w = 420, h = 260) {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => grad
      : k === 'measureText' ? (s) => ({ width: String(s).length * 6 }) : noop),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  return { width: 0, height: 0, style: {}, clientWidth: w, clientHeight: h, getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    getContext: () => ctx, addEventListener: noop };
}
const { WebView } = await import('../extension/lib/web-draw.js');
function feed(v, evs) { for (const ev of evs) v.apply(ev); }
const opening = [
  { op: 'start', url: S + '/', pages: 10, depth: 3 },
  { op: 'go', url: S + '/' },
  { op: 'read', url: S + '/', title: 'Home', chars: 900, via: 'light' },
  { op: 'links', from: S + '/', to: [S + '/a', S + '/b', S + '/c'] },
];

test('the board: a walk starts when Spider starts reading a page, even before the next frame, and every walk is drawn to its end', () => {
  clock.frames.length = 0;
  const v = new WebView(fakeCanvas());
  feed(v, opening);                                          // new knots grow out of the hub (no frame has run yet)
  assert.equal(v.state().settling, true);
  v.apply({ op: 'go', url: S + '/a' });
  assert.equal(v.state().walking, true, 'the walk to a page found a moment ago starts at once');
  pump();
  let s = v.state();
  assert.deepEqual([s.walks, s.walked, s.walking, s.settling], [1, 1, false, false]);
  assert.ok(s.frames > 3, 'drawn as it went');
  const p = v.view.pos[s.at];
  assert.ok(Math.abs(s.spider.x - p.x) <= 1 && Math.abs(s.spider.y - p.y) <= 1, 'it stands on the page it reads');
  // two pages in quick succession: the first walk is cut short by the second and still counts
  v.apply({ op: 'read', url: S + '/a', title: 'A', chars: 300 });
  v.apply({ op: 'go', url: S + '/b' });
  clock.t += 16; clock.frames.splice(0).forEach((f) => f(clock.t));
  v.apply({ op: 'fail', url: S + '/b', why: 'HTTP 404' });
  v.apply({ op: 'go', url: S + '/c' });
  pump();
  s = v.state();
  assert.deepEqual([s.walks, s.walked, s.walking], [3, 3, false]);
  // between events nothing moves and nothing is drawn
  const f0 = s.frames;
  v.apply({ op: 'skip', url: S + '/c', why: 'robots.txt says no' });
  assert.equal(pump(), 0);
  assert.equal(v.state().frames, f0, 'an event that moves nothing draws one still picture, no animation');
});

test('the board: when the web gains a deeper ring the knots slide inward and end exactly where the layout puts them', () => {
  clock.frames.length = 0;
  const v = new WebView(fakeCanvas());
  feed(v, opening);
  pump();
  assert.equal(v.state().rings, 1);
  const before = v.view.pos[1];
  v.apply({ op: 'go', url: S + '/a' });
  v.apply({ op: 'read', url: S + '/a', title: 'A', chars: 300 });
  v.apply({ op: 'links', from: S + '/a', to: [S + '/a/1', S + '/a/2'] });
  assert.equal(v.state().rings, 2);
  assert.equal(v.state().settling, true);
  clock.t += 100; clock.frames.splice(0).forEach((f) => f(clock.t));
  const mid = v.view.pos[1], goal = v.lay.pos[1];
  assert.ok(Math.hypot(mid.x - before.x, mid.y - before.y) > 1 && Math.hypot(mid.x - goal.x, mid.y - goal.y) > 1, 'on its way');
  pump();
  assert.deepEqual(v.view.pos, v.lay.pos, 'and then exactly in place');
  assert.equal(v.state().settling, false);
});

test('the board with Less motion: everything is simply where it belongs, with no frames drawn for moving', () => {
  clock.frames.length = 0;
  const v = new WebView(fakeCanvas(), { calm: () => true });
  feed(v, opening);
  v.apply({ op: 'go', url: S + '/a' });
  v.apply({ op: 'read', url: S + '/a', title: 'A' });
  v.apply({ op: 'links', from: S + '/a', to: [S + '/a/1'] });
  v.apply({ op: 'go', url: S + '/a/1' });
  assert.equal(clock.frames.length, 0, 'no animation asked for');
  const s = v.state();
  assert.deepEqual([s.walks, s.walked, s.frames, s.walking, s.settling, s.calm], [2, 2, 0, false, false, true]);
  const p = v.lay.pos[s.at];
  assert.deepEqual([s.spider.x, s.spider.y], [Math.round(p.x), Math.round(p.y)]);
});

test('the board: a click names the knot under it; a new read starts clean', () => {
  clock.frames.length = 0;
  let picked = 'none';
  const v = new WebView(fakeCanvas(), { calm: () => true, onPick: (k) => { picked = k ? k.url : null; } });
  feed(v, opening);
  const p = v.view.pos[2];
  v.clicked({ clientX: p.x + 3, clientY: p.y - 2 });
  assert.equal(picked, S + '/b');
  assert.equal(v.state().pick, 2);
  v.clicked({ clientX: 1, clientY: 1 });
  assert.equal(picked, null);
  v.apply({ op: 'go', url: S + '/a' });
  assert.deepEqual([v.state().walks, v.state().walked], [1, 1]);
  v.apply({ op: 'start', url: 'https://other.test/', depth: 2 });
  const s = v.state();
  assert.deepEqual([s.knots, s.walks, s.walked, s.frames, s.pick, s.host], [1, 0, 0, 0, -1, 'other.test'], 'walks and frames are counted per read');
});

// ------------------------------------------------------------------ what changed since the last read (6.3)
const { changeWords, knotWords } = await import('../extension/lib/web.js');
const SINCE = '2026-12-20T10:31:00.000Z';
const changedRead = [
  { op: 'start', url: S + '/', pages: 10, depth: 3, since: SINCE, remember: true },
  { op: 'go', url: S + '/' },
  { op: 'read', url: S + '/', title: 'Home', chars: 900, via: 'light', change: 'changed', addedN: 1, goneN: 0, first: 'Ponds' },
  { op: 'links', from: S + '/', to: [S + '/a', S + '/b', S + '/c', S + '/new'] },
  { op: 'go', url: S + '/a' },
  { op: 'read', url: S + '/a', title: 'A', chars: 400, change: 'same' },
  { op: 'go', url: S + '/b' },
  { op: 'fail', url: S + '/b', why: 'HTTP 404', change: 'fails', title: 'Bees' },
  { op: 'go', url: S + '/new' },
  { op: 'read', url: S + '/new', title: 'New', chars: 300, change: 'new' },
];

test('the web keeps how each page changed, and says it in words', () => {
  const w = new SiteWeb();
  for (const ev of changedRead) w.apply(ev);
  assert.equal(w.since, SINCE);
  assert.deepEqual(w.changeCounts(), { new: 1, first: 0, changed: 1, same: 1, fails: 1, back: 0, unseen: 0 });
  assert.match(w.changeLine(), /^Since [A-Z][a-z]{2} \d+, \d\d:\d\d: 1 new · 1 changed · 1 now fails · 1 the same$/);
  w.apply({ op: 'end', status: 'DONE', changes: { new: 1, first: 0, changed: 1, same: 1, fails: 1, back: 0, unseen: 3 } });
  assert.match(w.changeLine(), /1 the same · 3 not checked this time$/, 'at the end, Spider\'s own count (it also knows the pages this read did not reach)');
  const home = w.get(S + '/');
  assert.match(changeWords(home, SINCE), /^changed since [A-Z][a-z]{2} \d+, \d\d:\d\d: 1 new line, 0 gone: "Ponds"$/);
  assert.equal(changeWords(w.get(S + '/a'), SINCE), '', 'the same: nothing to say');
  assert.match(knotWords(w.get(S + '/b'), SINCE), /^Bees · https:\/\/site\.test\/b · could not be read: HTTP 404 · now fails \(it was read on /,
    'a page that now fails keeps the name it had when Spider read it');
  assert.match(knotWords(w.get(S + '/new'), SINCE), /^New · https:\/\/site\.test\/new · read \(page 3\), 300 characters · new since /);
  const copy = new SiteWeb();
  copy.load(JSON.parse(JSON.stringify(w.snapshot())));
  assert.equal(copy.changeLine(), w.changeLine(), 'SPHERE, joining late, says the same');
  assert.equal(copy.get(S + '/').first, 'Ponds');
  const first = new SiteWeb();
  first.apply({ op: 'start', url: S + '/', remember: true });
  assert.match(first.changeLine(), /^First read of this site/);
  const off = new SiteWeb();
  off.apply({ op: 'start', url: S + '/' });
  assert.equal(off.changeLine(), '', 'nothing remembered, nothing said');
  const fresh = new SiteWeb();
  fresh.apply({ op: 'start', url: S + '/', remember: true, afresh: true });
  assert.match(fresh.changeLine(), /^First read of this site: .*\(you changed "Ignore numbers when comparing" since the last read, so Spider starts this site afresh\)$/);
  const late = new SiteWeb();
  late.load(JSON.parse(JSON.stringify(fresh.snapshot())));
  assert.equal(late.changeLine(), fresh.changeLine(), 'SPHERE says why too');
});

test('the board: a change rings its knot and pulses once as Spider finds it; with Less motion it only rings', () => {
  clock.frames.length = 0;
  const v = new WebView(fakeCanvas());
  feed(v, changedRead);
  let s = v.state();
  assert.deepEqual([s.marks, s.pulsed], [3, 3], 'changed, now fails and new: three rings, each pulsed once (the same page is not marked)');
  assert.ok(s.pulsing > 0, 'the last pulse is still running');
  pump(16, 400);
  s = v.state();
  assert.deepEqual([s.pulsing, s.walking, s.settling, clock.frames.length], [0, false, false, 0], 'then everything rests: no frames');
  const calm = new WebView(fakeCanvas(), { calm: () => true });
  clock.frames.length = 0;
  feed(calm, changedRead);
  s = calm.state();
  assert.deepEqual([s.marks, s.pulsed, s.pulsing, s.frames, clock.frames.length], [3, 0, 0, 0, 0], 'Less motion: the rings, no pulse, no frames');
  calm.apply({ op: 'start', url: S + '/', remember: true });
  assert.deepEqual([calm.state().marks, calm.state().changes.new], [0, 0], 'counted per read');
});

test('the board: names keep off the resting spider (a crowded web where one landed on it before 6.3)', () => {
  const log = [];
  const noop = () => {};
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: noop })
      : k === 'measureText' ? (x) => ({ width: String(x).length * 6 }) : k === 'fillText' ? (x, px, py) => log.push({ s: String(x), x: px, y: py })
        : k === 'clearRect' ? () => { log.length = 0; } : noop),
    set: (t, k, val) => { t[k] = val; return true; },
  });
  const canvas = { width: 0, height: 0, style: {}, clientWidth: 180, clientHeight: 140, getBoundingClientRect: () => ({ left: 0, top: 0, width: 180, height: 140 }),
    getContext: () => ctx, addEventListener: noop };
  clock.frames.length = 0;
  const v = new WebView(canvas);
  v.apply({ op: 'start', url: S + '/', pages: 20, depth: 3, since: SINCE, remember: true });
  v.apply({ op: 'go', url: S + '/' });
  v.apply({ op: 'read', url: S + '/', title: 'Home', chars: 900, change: 'changed', addedN: 1 });
  const kids = Array.from({ length: 9 }, (_, i) => S + '/page-' + (i + 1));
  v.apply({ op: 'links', from: S + '/', to: kids });
  for (const u of kids.filter((_, i) => i !== 4).concat([kids[4]])) {     // the spider ends on page 5, beside page 4
    v.apply({ op: 'go', url: u });
    v.apply({ op: 'read', url: u, title: 'Page ' + u.slice(-1), chars: 300, change: 'changed', addedN: 1 });
    pump();
  }
  v.apply({ op: 'end', status: 'DONE' });
  pump();
  v.draw();
  const p = v.view.pos[v.web.at], legs = 24 * 0.55;
  const names = log.filter((t) => /^(Page|Home)/.test(t.s));
  assert.ok(names.some((t) => t.s === 'Page 4'), 'page 4 is named (there is room)');
  for (const t of names) {
    if (t.s === 'Page 5') continue;                                         // (the spider's own knot keeps its own distance)
    const r = { x: t.x - 3, y: t.y - 10, w: t.s.length * 6 + 6, h: 13 };
    assert.ok(!(r.x < p.x + legs && p.x - legs < r.x + r.w && r.y < p.y + legs && p.y - legs < r.y + r.h), `"${t.s}" is drawn on the spider`);
  }
});

test('6.4: several readers at once, each with its own place on the web', () => {
  const w = new SiteWeb();
  w.apply({ op: 'start', url: S + '/', pages: 10, depth: 3, readers: 3 });
  assert.equal(w.readers, 3);
  assert.deepEqual(w.crew.map((c) => c.at), [0, 0, 0], 'every reader starts at the hub');
  w.apply({ op: 'go', url: S + '/', reader: 0 });
  w.apply({ op: 'read', url: S + '/', title: 'Home', chars: 900 });
  w.apply({ op: 'links', from: S + '/', to: [S + '/a', S + '/b', S + '/c'] });
  const walks = [S + '/a', S + '/b', S + '/c'].map((u, r) => w.apply({ op: 'go', url: u, reader: r }).walk);
  assert.deepEqual(walks, [{ from: 0, to: 1, reader: 0 }, { from: 0, to: 2, reader: 1 }, { from: 0, to: 3, reader: 2 }], 'each from where it stands');
  assert.deepEqual(w.list.filter((k) => k.state === 'reading').map((k) => k.url), [S + '/a', S + '/b', S + '/c'], 'three pages read at once');
  w.apply({ op: 'read', url: S + '/b', title: 'B', chars: 300 });
  w.apply({ op: 'links', from: S + '/b', to: [S + '/b/1'] });
  assert.deepEqual(w.apply({ op: 'go', url: S + '/b/1', reader: 1 }).walk, { from: 2, to: 4, reader: 1 });
  assert.deepEqual([w.get(S + '/a').state, w.get(S + '/c').state], ['reading', 'reading'], 'one reader moving on leaves the others reading');
  assert.equal(w.apply({ op: 'go', url: S + '/a', reader: 7 }).walk.reader, 7, 'a reader the start did not name joins at the hub');
  assert.equal(w.crew.length, 8);
  const copy = new SiteWeb();
  copy.load(JSON.parse(JSON.stringify(w.snapshot())));
  assert.deepEqual(copy.crew, w.crew, 'SPHERE, joining late, puts each spider where it is');
  assert.equal(copy.readers, 3);
  const old = new SiteWeb();
  old.load(Object.assign(JSON.parse(JSON.stringify(w.snapshot())), { crew: undefined, readers: undefined, at: 2 }));
  assert.deepEqual([old.readers, old.crew], [1, [{ at: 2 }]], 'a 6.2 or 6.3 snapshot: one reader, where the spider was');
});

test('6.4: the board walks every reader\'s spider at once, then they all rest; with Less motion they are simply there', () => {
  clock.frames.length = 0;
  const v = new WebView(fakeCanvas());
  feed(v, [{ op: 'start', url: S + '/', pages: 10, depth: 3, readers: 3 }, { op: 'go', url: S + '/' }, { op: 'read', url: S + '/', title: 'Home', chars: 900 },
    { op: 'links', from: S + '/', to: [S + '/a', S + '/b', S + '/c'] }]);
  pump();
  feed(v, [S + '/a', S + '/b', S + '/c'].map((u, r) => ({ op: 'go', url: u, reader: r })));
  let s = v.state();
  assert.deepEqual([s.readers, s.walkingNow, s.most, s.walking], [3, 3, 3, true], 'three spiders walking at once');
  pump();
  s = v.state();
  assert.deepEqual([s.walkingNow, s.walking, s.walked, s.walks], [0, false, 3, 3], 'every walk drawn to its end');
  const pos = v.view.pos;
  assert.deepEqual(s.spiders, [1, 2, 3].map((id) => ({ x: Math.round(pos[id].x), y: Math.round(pos[id].y) })), 'each on the page it reads');
  const calm = new WebView(fakeCanvas(), { calm: () => true });
  clock.frames.length = 0;
  feed(calm, [{ op: 'start', url: S + '/', pages: 10, depth: 3, readers: 2 }, { op: 'go', url: S + '/' }, { op: 'read', url: S + '/', title: 'Home', chars: 900 },
    { op: 'links', from: S + '/', to: [S + '/a', S + '/b'] }, { op: 'go', url: S + '/a', reader: 0 }, { op: 'go', url: S + '/b', reader: 1 }]);
  s = calm.state();
  assert.deepEqual([s.walkingNow, s.walked, s.frames, clock.frames.length], [0, 2, 0, 0], 'Less motion: no walking, no frames');
  calm.apply({ op: 'start', url: S + '/', readers: 1 });
  assert.deepEqual([calm.state().readers, calm.state().spiders.length, calm.state().most], [1, 1, 0], 'a new read starts clean: one spider, at the hub');
});
