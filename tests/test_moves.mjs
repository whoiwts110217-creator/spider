// Spider at work (6.5): every move as one record (lib/moves.js), and the picture drawn from it
// (lib/moves-draw.js), with a stand-in canvas and a clock the test moves by hand.
//   node --test tests/test_moves.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMove, MoveLog, STATIONS, STATION_IDS, ACTS, stationOfRoute } from '../extension/lib/moves.js';

const mv = (station, act, text, o = {}) => makeMove(station, act, text, o);

test('the map: eight stations, each with words, a colour, a place on the ring and what it means; every act has words', () => {
  assert.deepEqual(STATION_IDS, ['page', 'ai', 'tools', 'python', 'you', 'windows', 'clock', 'phone']);
  const degs = new Set();
  for (const id of STATION_IDS) {
    const s = STATIONS[id];
    assert.ok(s.word && s.color && s.means.length > 20, id);
    degs.add(s.deg);
  }
  assert.equal(degs.size, 8, 'no two stations in the same place');
  for (const [k, a] of Object.entries(ACTS)) assert.ok(a.words, k);
  assert.equal(stationOfRoute('browser'), 'page');
  assert.equal(stationOfRoute('windows'), 'windows');
  assert.equal(stationOfRoute('clicker'), 'windows');
  assert.equal(stationOfRoute('python'), 'python');
  assert.equal(stationOfRoute('tools'), 'tools');
  assert.equal(stationOfRoute('ai'), 'ai');
  assert.equal(stationOfRoute('you'), 'you');
  assert.equal(stationOfRoute('???'), 'page');
});

test('a move: nothing is guessed (an unknown station or act is no move), colours follow what happened', () => {
  assert.equal(mv('kitchen', 'step', 'x'), null);
  assert.equal(mv('page', 'dance', 'x'), null);
  const a = mv('page', 'step', 'Click [3] "Subscribe"', { tid: 'T-0007', worker: 2 });
  assert.equal(a.station, 'page'); assert.equal(a.act, 'step'); assert.equal(a.dir, 'out');
  assert.equal(a.color, 'browser'); assert.equal(a.tid, 'T-0007'); assert.equal(a.worker, 2);
  assert.equal(mv('page', 'failed', 'FAILED: gone').color, 'error');
  assert.equal(mv('page', 'result', 'ok').dir, 'in');
  assert.equal(mv('you', 'yes', '').color, 'done');
  assert.equal(mv('you', 'yes', '').text, 'You: you said yes', 'words of its own when none are given');
  assert.equal(mv('', 'end', 'x', { status: 'FAILED' }).color, 'error');
  assert.equal(mv('', 'end', 'x', { status: 'DONE' }).color, 'done');
  assert.equal(mv('', 'end', 'x').dir, '', 'Spider itself: no thread');
  assert.equal(mv('phone', 'command', 'x', { color: 'error' }).color, 'error', 'a command refused is red');
  assert.equal(mv('page', 'step', 'y'.repeat(400)).text.length, 220);
  assert.equal(mv('page', 'step', '  two\n lines ').text, 'two lines');
  assert.ok(mv('page', 'step', 'a').n < mv('page', 'step', 'b').n, 'numbered in order');
});

test('the log: the station working now, the gate while Spider waits, and the end', () => {
  const L = new MoveLog();
  L.add(mv('', 'start', 'Task T-0001: sign up'));
  assert.equal(L.doing, 'thinking');
  L.add(mv('ai', 'ask', 'Asked ChatGPT for step 1', { who: 'ChatGPT' }));
  assert.equal(L.now, 'ai');
  L.add(mv('ai', 'answer', 'ChatGPT: Type', { who: 'ChatGPT' }));
  L.add(mv('you', 'wait', 'Waiting for your yes'));
  assert.equal(L.gate, true); assert.equal(L.doing, 'waiting'); assert.equal(L.now, 'you');
  L.add(mv('you', 'yes', 'You said yes'));
  assert.equal(L.gate, false);
  L.add(mv('page', 'step', 'Type "bob"'));
  assert.equal(L.now, 'page'); assert.equal(L.doing, 'browser');
  L.add(mv('page', 'result', 'Typed'));
  assert.equal(L.countAt('page'), 2); assert.equal(L.countAt('you'), 2); assert.equal(L.countAt('clock'), 0);
  L.add(mv('', 'pause', 'Pause pressed'));
  assert.equal(L.doing, 'paused');
  L.add(mv('', 'resume', 'Resumed'));
  assert.equal(L.paused, false);
  L.add(mv('', 'end', 'Task T-0001 DONE', { status: 'DONE' }));
  assert.equal(L.now, ''); assert.equal(L.gate, false); assert.equal(L.doing, 'done');
  assert.equal(L.ended.act, 'end');
  const s = L.state();
  assert.deepEqual(s.acts.slice(0, 3), ['spider:start', 'ai:ask', 'ai:answer']);
  assert.equal(s.per.page.count, 2); assert.equal(s.per.you.ok, 1);
  assert.match(L.summary(), /^10 moves this task, finished/);
  assert.match(L.summary(), /Page 2/);
  assert.match(L.explain('page'), /^Page: the web page Spider works on.*2 moves this task; the last: Typed$/);
  assert.match(L.explain('clock'), /No move there this task\.$/);
  assert.match(L.explain(''), /^Spider itself: done\./);
  assert.equal(L.whos.get('ai').size, 1, 'each AI its own dot');
});

test('the log: STOP shows at once; a swarm worker\'s gate stays until that worker answers; a new task starts a fresh picture', () => {
  const L = new MoveLog();
  L.add(mv('', 'start', 'Swarm S-001'));
  L.add(mv('you', 'wait', '#2 waits', { worker: 2 }));
  L.add(mv('you', 'wait', '#3 waits', { worker: 3 }));
  L.add(mv('you', 'yes', '#3 yes', { worker: 3 }));
  assert.equal(L.gate, true, 'worker 2 still waits');
  L.add(mv('', 'end', 'T-0004 DONE', { worker: 2, status: 'DONE' }));
  assert.equal(L.gate, false, 'a worker that ended waits no more');
  assert.equal(L.ended, null, 'a worker\'s end is not the swarm\'s');
  L.add(mv('', 'stop', 'STOP pressed'));
  assert.equal(L.doing, 'error'); assert.equal(L.stopping, true);
  L.add(mv('you', 'no', 'You pressed Stop'));
  assert.equal(L.task.count, 7, 'moves after STOP stay in the same picture');
  L.add(mv('', 'end', 'Swarm S-001: 1 of 2 done', { status: 'STOPPED' }));
  assert.equal(L.doing, 'error'); assert.equal(L.stopping, false);
  L.add(mv('', 'start', 'Task T-0005'));
  assert.equal(L.task.count, 1); assert.equal(L.countAt('you'), 0); assert.equal(L.ended, null);
});

test('the log: a schedule that came due (or a command from afar) leads into its task; an alert after a task stays with it', () => {
  const L = new MoveLog();
  L.add(mv('', 'start', 'T-0001'));
  L.add(mv('', 'end', 'T-0001 DONE', { status: 'DONE' }));
  L.add(mv('phone', 'alert', 'Alert to your phone: a task finished'));
  L.add(mv('phone', 'accepted', 'taken'));
  assert.equal(L.countAt('phone'), 2, 'the alert belongs to the task that ended');
  L.add(mv('clock', 'due', 'Came due: "Price check"', { who: 'S-001' }));
  L.add(mv('', 'start', 'T-0002 (from Schedule S-001)'));
  assert.equal(L.countAt('clock'), 1, 'the schedule is part of the new picture');
  assert.equal(L.countAt('phone'), 0);
  assert.equal(L.task.count, 2);
});

test('the log keeps the newest moves only (Settings, "Moves kept")', () => {
  let keep = 20;
  const L = new MoveLog({ keep: () => keep });
  for (let i = 0; i < 30; i++) L.add(mv('page', 'step', 'step ' + i));
  assert.equal(L.list.length, 20);
  assert.equal(L.list[0].text, 'step 10');
  assert.equal(L.total, 30);
  keep = 5;                                   // (never fewer than 20)
  L.add(mv('page', 'step', 'one more'));
  assert.equal(L.list.length, 20);
  assert.equal(L.load(L.snapshot(8)), 8, 'a snapshot loads back');
});

// ------------------------------------------------------------------ the drawing (lib/moves-draw.js)
const clock = { t: 1000, frames: [] };
Object.defineProperty(globalThis, 'performance', { value: { now: () => clock.t }, configurable: true, writable: true });
globalThis.requestAnimationFrame = (fn) => { clock.frames.push(fn); return clock.frames.length; };
globalThis.cancelAnimationFrame = () => {};
function pump(ms = 16, most = 400) {
  let n = 0;
  while (clock.frames.length && n < most) { clock.t += ms; const q = clock.frames.splice(0); for (const f of q) f(clock.t); n++; }
  return n;
}
function fakeCanvas(w = 420, h = 240) {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : k === 'createRadialGradient' || k === 'createLinearGradient' ? () => grad
      : k === 'measureText' ? (s) => ({ width: String(s).length * 6 }) : noop),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const ls = {};
  return { width: 0, height: 0, style: {}, clientWidth: w, clientHeight: h, getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
    getContext: () => ctx, addEventListener: (k, f) => { ls[k] = f; }, ls };
}
const { MovesView, showMoves, movesLegend } = await import('../extension/lib/moves-draw.js');
// the way from Spider to a station, in degrees (0 = up, clockwise), as state() gives Spider's face
const toward = (s, id) => { const p = s.stations[id], c = s.spider; return Math.round(((Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI) + 450) % 360); };

test('the picture: a bead runs only when a move happens, reaches its station, rings once, and then nothing moves', () => {
  clock.frames.length = 0;
  const v = new MovesView(fakeCanvas());
  assert.equal(pump(), 0, 'no move, no frame');
  v.add(mv('', 'start', 'T-0001'));
  pump();
  const f0 = v.state().frames;
  v.add(mv('tools', 'step', 'Use the skill "sign-up"'));
  let s = v.state();
  assert.equal(s.beads, 1, 'the bead starts at once'); assert.equal(s.beadsRun, 1); assert.equal(s.turning, true, 'Spider turns to face its tools');
  const n = pump();
  assert.ok(n >= 30 && n <= 80, 'under a second at 60 frames a second: ' + n);
  s = v.state();
  assert.equal(s.beads, 0); assert.equal(s.beadsDone, 1); assert.equal(s.rings, 0); assert.ok(s.ringsRun >= 2);
  assert.equal(s.face, 90, 'Spider faces its tools (right)');
  assert.ok(s.frames > f0);
  assert.equal(pump(), 0, 'then nothing moves');
  v.add(mv('you', 'wait', 'Waiting'));
  pump();
  assert.equal(v.state().face, 180, 'and turns to you (down) when it waits for you');
  assert.equal(v.state().log.gate, true);
});

test('the picture with Less motion: no bead, no ring, no turn; the same record', () => {
  clock.frames.length = 0;
  const v = new MovesView(fakeCanvas(), { calm: () => true });
  v.add(mv('', 'start', 'T-0001'));
  v.add(mv('python', 'step', 'Run script.py'));
  const s = v.state();
  assert.equal(s.beads, 0); assert.equal(s.rings, 0); assert.equal(s.beadsRun, 0); assert.equal(s.turning, false);
  assert.ok(Math.abs(s.face - toward(s, 'python')) <= 2, 'already facing Python: ' + s.face);
  assert.equal(pump(), 0);
  assert.equal(s.log.now, 'python'); assert.equal(s.log.per.python.count, 1);
});

test('the picture: at most 24 beads at once (the oldest finish at once), a new task clears them, a snapshot draws without motion', () => {
  clock.frames.length = 0;
  const v = new MovesView(fakeCanvas());
  for (let i = 0; i < 30; i++) v.add(mv('page', 'read', 'page ' + i));
  let s = v.state();
  assert.equal(s.beads, 24); assert.equal(s.beadsRun, 30); assert.equal(s.beadsDone, 6);
  v.add(mv('', 'start', 'T-0002'));
  assert.equal(v.state().beads, 0);
  assert.equal(v.state().beadsDone, v.state().beadsRun, 'the beads a new task cut short count as finished');
  pump();
  const w = new MovesView(fakeCanvas());
  w.load(v.log.snapshot(80).concat([mv('ai', 'ask', 'Asked Claude')]));
  s = w.state();
  assert.equal(s.beads, 0); assert.equal(s.beadsRun, 0); assert.ok(Math.abs(s.face - toward(s, 'ai')) <= 2, 'facing the station of the last move: ' + s.face);
});

test('the picture: a click names a station, Spider in the middle, or nothing', () => {
  const cv = fakeCanvas();
  const picked = [];
  const v = new MovesView(cv, { onPick: (s) => picked.push(s) });
  const st = v.state().stations;
  cv.ls.click({ clientX: st.clock.x, clientY: st.clock.y });
  cv.ls.click({ clientX: v.state().spider.x, clientY: v.state().spider.y });
  cv.ls.click({ clientX: 2, clientY: 2 });
  assert.deepEqual(picked, ['clock', '', null]);
  assert.equal(v.state().pick, null);
});

test('the words under the picture and its key', () => {
  const doc = { createElement: (tag) => el(tag), createTextNode: (s) => ({ text: String(s) }) };
  function el(tag) {
    const e = { tag, kids: [], style: {}, dataset: {}, className: '', textContent: '', ownerDocument: doc,
      append(...k) { this.kids.push(...k); }, replaceChildren() { this.kids = []; } };
    return e;
  }
  const text = (e) => (e.text != null ? e.text : (e.textContent || '') + (e.kids || []).map(text).join(''));
  const L = new MoveLog();
  L.add(mv('', 'start', 'Task T-0001: sign up'));
  L.add(mv('you', 'wait', 'Waiting for your yes: Click "Subscribe"'));
  L.add(mv('page', 'step', 'Click "Subscribe"', { worker: 3 }));
  const list = el('ol');
  showMoves(list, L, 2);
  assert.equal(list.kids.length, 2, 'the newest n');
  assert.match(text(list.kids[0]), /You Waiting for your yes/);
  assert.match(text(list.kids[1]), /#3 Page Click "Subscribe"/);
  assert.equal(list.kids[1].dataset.station, 'page');
  const key = el('div');
  movesLegend(key);
  const k = text(key);
  for (const id of STATION_IDS) assert.ok(k.includes(STATIONS[id].word), id);
  assert.match(k, /gate: waiting for you/);
});

test('the engine says each move once, with its task and worker; switched off, it says none', async () => {
  globalThis.chrome = globalThis.chrome || { storage: { local: { get: async () => ({}), set: async () => {} } }, tabs: { onCreated: { addListener() {} }, onReplaced: { addListener() {} } } };
  const { Engine } = await import('../extension/lib/engine.js');
  const got = [];
  const me = { ui: { move: (m) => got.push(m) }, settings: {}, tid: 'T-0009', worker: null };
  const m = Engine.prototype.move.call(me, 'page', 'step', 'Click');
  assert.equal(got.length, 1); assert.equal(m.tid, 'T-0009'); assert.equal(m.worker, 0);
  Engine.prototype.move.call(Object.assign({}, me, { worker: { n: 4 } }), 'you', 'wait', 'w');
  assert.equal(got[1].worker, 4);
  assert.equal(Engine.prototype.move.call(Object.assign({}, me, { settings: { movesOn: false } }), 'page', 'step', 'x'), null);
  assert.equal(Engine.prototype.move.call({ ui: {}, settings: {} }, 'page', 'step', 'x'), null, 'no picture to draw: no move');
  assert.equal(Engine.prototype.move.call(Object.assign({}, me, { ui: { move: () => { throw new Error('drawing broke'); } } }), 'page', 'step', 'x'), null, 'a picture never breaks a task');
  assert.equal(got.length, 2);
});

test('Read site: each page Spider walks to is a bead out and one back: read, could not be read, or kept out by robots.txt (grey)', async () => {
  const { Research } = await import('../extension/lib/engine-research.js');
  const got = [];
  const me = { ui: {}, settings: {}, crawlReadersNow: 1, move: (st, act, text, o) => { const m = makeMove(st, act, text, o); got.push(m); return m; } };
  const say = (ev) => Research.webSay.call(me, ev);
  const S = 'https://garden.test';
  say({ op: 'go', url: S + '/roses', reader: 0 });
  say({ op: 'read', url: S + '/roses', title: 'Roses', chars: 419, reader: 0 });
  say({ op: 'go', url: S + '/old-news', reader: 0 });
  say({ op: 'fail', url: S + '/old-news', why: 'HTTP 404', reader: 0 });
  say({ op: 'go', url: S + '/private/notes', reader: 0 });
  say({ op: 'skip', url: S + '/private/notes', why: 'robots.txt says no', reader: 0 });
  say({ op: 'skip', url: 'https://elsewhere.test/', why: 'your Never / Only lists' });     // never walked to: no move
  say({ op: 'links', from: S + '/roses', to: [S + '/tulips'] });                            // not a move
  assert.deepEqual(got.map((m) => m.act), ['read', 'result', 'read', 'failed', 'read', 'skipped']);
  assert.equal(got[1].text, 'Read "Roses" (419 characters)');
  assert.equal(got[3].color, 'error');
  assert.equal(got[5].text, 'Not read /private/notes: robots.txt says no');
  assert.equal(got[5].color, '#868e96', 'grey: a rule said no, not an error');
  const L = new MoveLog();
  L.add(mv('', 'start', 'Read site T-0002'));
  for (const m of got) L.add(m);
  assert.equal(L.state().per.page.bad, 1, 'only the page that failed is red');
  assert.equal(L.state().per.page.ok, 0);
  const me3 = Object.assign({}, me, { crawlReadersNow: 3 });
  got.length = 0;
  Research.webSay.call(me3, { op: 'go', url: S + '/tulips', reader: 2 });
  assert.equal(got[0].text, 'Reader 3 reads /tulips');
  assert.equal(got[0].who, 'reader 3', 'with several readers, each reader its own dot');
});
