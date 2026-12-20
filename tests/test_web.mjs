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
  assert.deepEqual(r.walk, { from: 1, to: 5 });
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
