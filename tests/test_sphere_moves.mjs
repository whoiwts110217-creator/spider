// 6.6.2: Spider's moves on SPHERE's sphere itself (lib/sphere-moves.js, idea 344), and a task cut off when Spider
// closed, drawn grey with its Resume knot (lib/moves.js cutOff and MoveLog, lib/moves-draw.js drawKnot, idea 321).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SM = await import(path.join(ROOT, 'extension/lib/sphere-moves.js'));
const MV = await import(path.join(ROOT, 'extension/lib/moves.js'));
const { buildGraph } = await import(path.join(ROOT, 'extension/lib/graph.js'));

// the sphere, as far as a move needs it: what it shows and which lines join what
const SHOWN = new Set(['spider', 'hub:browser', 'hub:brains', 'hub:tools', 'hub:python', 'hub:desktop', 'hub:schedules', 'app:phone',
  'site:shop.example.com', 'ai:chatgpt', 'sched:S-0001', 'action:waiting']);
const key = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
const LINES = new Set([['spider', 'hub:browser'], ['spider', 'hub:brains'], ['spider', 'hub:tools'], ['spider', 'hub:python'], ['spider', 'hub:desktop'],
  ['spider', 'hub:schedules'], ['app:phone', 'spider'], ['hub:browser', 'site:shop.example.com'], ['ai:chatgpt', 'hub:brains'], ['hub:schedules', 'sched:S-0001'],
  ['action:waiting', 'spider']].map(([a, b]) => key(a, b)));
const way = (extra = {}) => Object.assign({
  has: (id) => SHOWN.has(id),
  edge: (a, b) => LINES.has(key(a, b)),
  ai: (who) => ({ chatgpt: 'ai:chatgpt' })[String(who).toLowerCase()] || '',
  sched: (id) => (id === 'S-0001' ? 'sched:S-0001' : ''),
  site: 'site:shop.example.com',
}, extra);
const move = (station, act, o = {}) => MV.makeMove(station, act, o.text || '', o);

test('every station of Spider at work has its place on the sphere, and only real places', () => {
  assert.deepEqual(Object.keys(SM.STATION_NODE).sort(), MV.STATION_IDS.slice().sort(), 'each station, no more');
  const src = fs.readFileSync(path.join(ROOT, 'extension/lib/graph.js'), 'utf8');
  for (const [st, id] of Object.entries(SM.STATION_NODE)) {
    const made = id.startsWith('app:') ? /'app:' \+ p\.id/.test(src) : src.includes(`'${id}'`);
    assert.ok(made, `${st}: lib/graph.js makes ${id}`);
  }
});

test('a move travels the real lines: out from SPIDER and on to the thing itself, back for an answer', () => {
  assert.deepEqual(SM.sparkPath(move('page', 'step'), way()), { path: ['spider', 'hub:browser', 'site:shop.example.com'], dir: 'out', ring: '' });
  assert.deepEqual(SM.sparkPath(move('page', 'result'), way()), { path: ['site:shop.example.com', 'hub:browser', 'spider'], dir: 'in', ring: '' });
  assert.deepEqual(SM.sparkPath(move('ai', 'ask', { who: 'ChatGPT' }), way()).path, ['spider', 'hub:brains', 'ai:chatgpt'], 'the AI by its name');
  assert.deepEqual(SM.sparkPath(move('ai', 'answer', { who: 'Gemini' }), way()).path, ['hub:brains', 'spider'], 'an AI the sphere does not show: as far as AI brains');
  assert.deepEqual(SM.sparkPath(move('clock', 'due', { who: 'S-0001' }), way()).path, ['sched:S-0001', 'hub:schedules', 'spider'], 'the schedule that came due');
  assert.deepEqual(SM.sparkPath(move('python', 'step'), way()).path, ['spider', 'hub:python']);
  assert.deepEqual(SM.sparkPath(move('windows', 'step'), way()).path, ['spider', 'hub:desktop']);
  assert.deepEqual(SM.sparkPath(move('tools', 'replay'), way()).path, ['hub:tools', 'spider']);
  assert.deepEqual(SM.sparkPath(move('phone', 'alert', { who: 'alerts' }), way()).path, ['spider', 'app:phone'], 'One Spider\'s phone');
  assert.deepEqual(SM.sparkPath(move('you', 'wait'), way()).path, ['spider', 'action:waiting'], 'waiting for you: to "Waiting for your OK"');
  assert.deepEqual(SM.sparkPath(move('you', 'yes'), way()).path, ['action:waiting', 'spider']);
  assert.deepEqual(SM.sparkPath(move('page', 'step'), way({ site: '' })).path, ['spider', 'hub:browser'], 'no work tab site: as far as Browser');
});

test('Spider itself, or a place the sphere does not show, rings SPIDER: a spark never leaves a line', () => {
  assert.deepEqual(SM.sparkPath(move('', 'start'), way()), { path: [], dir: '', ring: 'spider' });
  assert.deepEqual(SM.sparkPath(move('', 'end', { status: 'DONE' }), way()), { path: [], dir: '', ring: 'spider' });
  const noPhone = way({ has: (id) => id !== 'app:phone' && SHOWN.has(id) });
  assert.deepEqual(SM.sparkPath(move('phone', 'alert'), noPhone), { path: [], dir: '', ring: 'spider' }, 'hidden by the key, or not on the sphere');
  assert.deepEqual(SM.sparkPath(move('you', 'wait'), way({ has: (id) => id !== 'action:waiting' && SHOWN.has(id) })), { path: [], dir: '', ring: 'spider' }, 'not drawn yet');
  const noLine = way({ edge: () => false });
  assert.deepEqual(SM.sparkPath(move('page', 'step'), noLine), { path: [], dir: '', ring: 'spider' }, 'no line, no spark');
  assert.equal(SM.sparkPath({ station: 'mars', act: 'step' }, way()), null, 'not a station: nothing');
  assert.equal(SM.sparkPath(null, way()), null);
  assert.deepEqual(SM.sparkPath(move('', 'start'), way({ has: () => false })), { path: [], dir: '', ring: '' }, 'no sphere yet: nothing rings');
});

test('a spark crosses each line in the same time, and arrives', () => {
  assert.deepEqual(SM.sparkAt(['a', 'b'], 0), { i: 0, u: 0, done: false });
  assert.deepEqual(SM.sparkAt(['a', 'b'], SM.SPARK_MS / 2), { i: 0, u: 0.5, done: false });
  assert.deepEqual(SM.sparkAt(['a', 'b', 'c'], SM.SPARK_MS * 1.5), { i: 1, u: 0.5, done: false });
  assert.deepEqual(SM.sparkAt(['a', 'b', 'c'], SM.SPARK_MS * 2), { i: 1, u: 1, done: true });
  assert.ok(SM.TRACE_MS > SM.SPARK_MS * 2 && SM.SPARKS_MOST >= 8);
});

test('a cut-off task: its saved moves, where it stopped, never its words', () => {
  const cur = { tid: 'T-0012', task: 'Find the price\nof the red mug', steps: ['1. Opened the shop -> ok', '2. Clicked "Mugs" -> ok'], at: '2026-12-28T10:00:00Z',
    trail: [{ s: '', a: 'start', c: 'thinking' }, { s: 'ai', a: 'ask', c: 'thinking' }, { s: 'ai', a: 'answer', c: 'thinking' }, { s: 'page', a: 'step', c: 'browser' },
      { s: 'page', a: 'result', c: 'done' }, { s: 'mars', a: 'step', c: 'x' }, { s: 'page', a: 'teleport', c: 'x' }, 'junk', null] };
  const c = MV.cutOff(cur);
  assert.equal(c.tid, 'T-0012');
  assert.equal(c.task, 'Find the price of the red mug', 'one line');
  assert.equal(c.steps, 2);
  assert.equal(c.trail.length, 5, 'only real stations and moves');
  assert.deepEqual(c.per, { ai: 2, page: 2 });
  assert.equal(c.last, 'page', 'where it stopped');
  assert.ok(c.trail.every((x) => Object.keys(x).join() === 's,a,c'), 'where, what and colour: no words');
  assert.equal(MV.cutOff({ tid: 'nope' }), null);
  assert.equal(MV.cutOff(null), null);
  assert.deepEqual(MV.cutOff(c), c, 'the panel sends it on as it is (SPHERE reads the same)');
  const bare = MV.cutOff({ tid: 'T-0013', task: 'x', steps: [] });
  assert.equal(bare.last, '', 'no saved moves: the knot sits at Spider');
  assert.equal(MV.cutOff(Object.assign({}, cur, { trail: Array.from({ length: 90 }, () => ({ s: 'page', a: 'step', c: '' })) })).trail.length, 60, 'the newest 60');
});

test('Spider at work offers the cut-off task until a task starts, and says it in words', () => {
  const log = new MV.MoveLog();
  log.setCut({ tid: 'T-0012', task: 'Find the price', steps: ['1. a', '2. b', '3. c'], trail: [{ s: 'ai', a: 'ask', c: '' }, { s: 'page', a: 'step', c: '' }] });
  assert.match(log.summary(), /^Nothing yet this time: T-0012 was cut off when Spider closed\. Its moves are drawn grey, with a Resume knot where it stopped\.$/);
  assert.equal(log.explain('knot'), 'T-0012 was cut off when Spider closed, after 3 steps, at Page: "Find the price". Its 2 moves are drawn grey (Page 1, AI 1). The knot is where it stopped: Resume it carries on from there.');
  assert.deepEqual(log.state().cut, { tid: 'T-0012', steps: 3, per: { ai: 1, page: 1 }, last: 'page', moves: 2, line: log.cutLine() });
  log.add(MV.makeMove('', 'start', 'Task T-0014: something else', { tid: 'T-0014' }));
  assert.equal(log.cut, null, 'a new task: no longer offered here');
  assert.equal(log.explain('knot'), '');
  assert.equal(log.state().cut, null);
  const off = new MV.MoveLog();
  off.setCut({ tid: 'T-0015', task: 'x', steps: [] });
  assert.match(off.explain('knot'), /Its moves were not kept \(Spider at work was off, or it stopped before its first move\)\./);
  off.setCut(null);
  assert.equal(off.cut, null, 'resumed or dismissed');
});

test('the cut-off task is on SPHERE\'s map, grey with its knot, even when it is older than the newest tasks', () => {
  const at = (s) => `2026-12-28T10:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}-05:00`;
  const entries = [];
  let seq = 0;
  for (let i = 1; i <= 70; i++) {
    const id = 'T-' + String(i).padStart(4, '0');
    entries.push({ seq: ++seq, timestamp: at(seq), actor: 'SPIDER', kind: 'INTENT', summary: `TASK ${id} START mode=do brain=chatgpt :: Job ${i}` });
    entries.push({ seq: ++seq, timestamp: at(seq), actor: 'SPIDER', kind: i === 3 ? 'SYSTEM' : 'RESULT', summary: i === 3 ? `TASK ${id} INTERRUPTED (Spider was closed while working)` : `TASK ${id} DONE :: ok` });
  }
  const current = { tid: 'T-0003', task: 'Job 3', steps: ['1. a -> ok', '2. b -> ok'], at: '2026-12-28T15:00:00Z', trail: [{ s: 'page', a: 'step', c: '' }] };
  const g = buildGraph({ entries, current, settings: { ais: [] } });
  const t = g.nodes.find((n) => n.id === 'task:T-0003');
  assert.ok(t, 'older than the newest 60, and still on the map');
  assert.equal(t.cut, true);
  assert.deepEqual(t.data.cut, { steps: 2, at: '2026-12-28T15:00:00Z', moves: 1 });
  assert.equal(g.nodes.filter((n) => n.cut).length, 1, 'only the cut-off task');
  const act = g.nodes.find((n) => n.id === 'action:resume');
  assert.ok(act && act.data.target === 'task:T-0003');
  assert.ok(g.edges.some((e) => e.a === 'action:resume' && e.b === 'task:T-0003'), 'what needs you points at it');
  const saved = buildGraph({ entries: [], current: { tid: 'T-0099', task: 'Only saved', steps: [] }, settings: { ais: [] } });
  const s = saved.nodes.find((n) => n.id === 'task:T-0099');
  assert.ok(s && s.cut && s.data.saved, 'with no silk lines yet, the saved task is its record');
  assert.equal(buildGraph({ entries, settings: { ais: [] } }).nodes.filter((n) => n.cut).length, 0, 'nothing saved: nothing grey');
  // the task in progress is saved too, while it runs: never grey, and never "was cut off" (5.0 to 6.6.1 said so)
  const running = entries.concat([{ seq: 999, timestamp: at(999), actor: 'SPIDER', kind: 'INTENT', summary: 'TASK T-0071 START mode=do brain=chatgpt :: Job 71' }]);
  const now = buildGraph({ entries: running, current: { tid: 'T-0071', task: 'Job 71', steps: [] }, live: { state: 'browser', tid: 'T-0071' }, settings: { ais: [] } });
  assert.equal(now.nodes.filter((n) => n.cut).length, 0, 'running: not cut off');
  assert.ok(!now.nodes.some((n) => n.id === 'action:resume'));
  const closed = buildGraph({ entries: running, current: { tid: 'T-0071', task: 'Job 71', steps: [] }, settings: { ais: [] } });
  assert.equal(closed.nodes.filter((n) => n.cut).length, 0, 'not marked INTERRUPTED yet (the panel has not reopened): not offered, so not grey');
  const notReal = buildGraph({ entries: [], current: { tid: 'T-SELFTEST', task: 'self-test task', steps: [] }, settings: { ais: [] } });
  assert.equal(notReal.nodes.filter((n) => n.cut).length, 0, 'Prove it\'s own stand-in is no task of yours');
});

test('the Resume knot draws on a canvas, near where it is put', async () => {
  const D = await import(path.join(ROOT, 'extension/lib/moves-draw.js'));
  const calls = [];
  const ctx = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : (...a) => { calls.push([k, a]); }),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  D.drawKnot(ctx, 50, 50, 10, '#f59f00', '#ffffff');
  assert.ok(calls.some(([f]) => f === 'fill') && calls.some(([f]) => f === 'stroke'));
  for (const [f, a] of calls) {
    if (!['moveTo', 'lineTo', 'arc', 'quadraticCurveTo'].includes(f)) continue;
    const pts = f === 'quadraticCurveTo' ? [a.slice(0, 2), a.slice(2, 4)] : [a.slice(0, 2)];
    for (const [x, y] of pts) assert.ok(Math.abs(x - 50) <= 16 && Math.abs(y - 50) <= 16, `${f} at ${x},${y}`);
  }
});

test('the Resume knot on Spider at work sits clear of Spider\'s legs, every station and its name, on every board', async () => {
  globalThis.requestAnimationFrame ||= () => 1;
  globalThis.cancelAnimationFrame ||= () => {};
  const D = await import(path.join(ROOT, 'extension/lib/moves-draw.js'));
  const { STATIONS, MoveLog } = await import(path.join(ROOT, 'extension/lib/moves.js'));
  const canvas = (w, h) => {
    const noop = () => {};
    const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? (s) => ({ width: String(s).length * 6 }) : k.startsWith('create') ? () => ({ addColorStop: noop }) : noop),
      set: (t, k, v) => { t[k] = v; return true; } });
    return { width: 0, height: 0, style: {}, clientWidth: w, clientHeight: h, getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }), getContext: () => ctx, addEventListener: noop };
  };
  const ids = Object.keys(STATIONS);
  for (const [w, h, big] of [[746, 250, false], [420, 240, false], [300, 200, false], [1200, 640, true], [700, 380, true]]) {
    for (const last of ids) {
      const v = new D.MovesView(canvas(w, h), { big });
      v.w = w; v.h = h;
      v.log.setCut({ tid: 'T-0042', task: 'a task', steps: 3, trail: [{ s: last, a: 'step', c: '' }], per: { [last]: 1 }, last, at: 1 });
      const L = v.layout(), q = v.knotPoint(), where = `${w}x${h}${big ? ' big' : ''} at ${last}`;
      assert.ok(q.x - q.s >= 0 && q.x + q.s <= w && q.y - q.s >= 0 && q.y + q.s <= h, 'on the board: ' + where);
      assert.ok(Math.hypot(q.x - L.cx, q.y - L.cy) >= L.spider * 0.62 + q.s, 'clear of Spider\'s legs: ' + where);
      for (const id of ids) {
        const p = L.st[id];
        assert.ok(Math.hypot(q.x - p.x, q.y - p.y) >= L.r + q.s + 2, `clear of ${id}: ${where}`);
        const nh = big ? 16 : 13, nw = (STATIONS[id].word.length + 2) * (big ? 8 : 6.5);       // its name, under its circle
        const nx = p.x - nw / 2, ny = p.y + L.r + 3;
        const inName = q.x + q.s > nx && q.x - q.s < nx + nw && q.y + q.s > ny && q.y - q.s < ny + nh;
        assert.ok(!inName, `clear of ${id}'s name: ${where}`);
      }
      assert.ok(['below', 'left', 'right'].includes(q.word), where);
    }
  }
  assert.equal(new MoveLog().cut, null);
});

test('a sharper or plainer screen: the pictures hear it and are drawn again at the new scale, until told to stop', async () => {
  const { onScale } = await import(path.join(ROOT, 'extension/lib/emblem.js'));
  const asked = [], live = new Set();
  const had = { mm: globalThis.matchMedia, dpr: globalThis.devicePixelRatio };
  globalThis.devicePixelRatio = 1;
  globalThis.matchMedia = (q) => {
    asked.push(q);
    const mq = { q, addEventListener: (k, f) => { assert.equal(k, 'change'); mq.f = f; live.add(mq); }, removeEventListener: () => live.delete(mq) };
    return mq;
  };
  try {
    let n = 0;
    const off = onScale(() => { n++; });
    assert.deepEqual(asked, ['(resolution: 1dppx)'], 'it listens for the scale it has now');
    globalThis.devicePixelRatio = 2;
    [...live][0].f();
    assert.equal(n, 1, 'heard once');
    assert.equal(asked.at(-1), '(resolution: 2dppx)', 'and listens again, for the new scale');
    assert.equal(live.size, 1, 'one listener at a time');
    globalThis.devicePixelRatio = 1.5;
    [...live][0].f();
    assert.equal(n, 2);
    off();
    assert.equal(live.size, 0, 'stopped: nothing listens');
    const none = onScale(() => { throw new Error('a broken picture'); });
    globalThis.devicePixelRatio = 3;
    assert.doesNotThrow(() => [...live][0].f(), 'a picture that fails does not stop the page');
    none();
  } finally {
    globalThis.matchMedia = had.mm; globalThis.devicePixelRatio = had.dpr;
  }
  assert.equal(typeof onScale(() => {}), 'function', 'no screen (Node): nothing to hear, still safe to call');
});
