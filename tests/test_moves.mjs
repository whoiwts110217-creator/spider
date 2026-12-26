// Spider at work (6.5): every move as one record (lib/moves.js), and the picture drawn from it
// (lib/moves-draw.js), with a stand-in canvas and a clock the test moves by hand.
//   node --test tests/test_moves.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMove, MoveLog, STATIONS, STATION_IDS, ACTS, stationOfRoute, say, GREY } from '../extension/lib/moves.js';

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
  assert.match(L.explain('page'), /^Page: the web page Spider works on.*2 moves this task; the last: Typed\. Back in [\d.]+ s on average \(1×; the last [\d.]+ s, the longest [\d.]+ s\)\.$/);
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
  L.add(mv('', 'start', 'T-0002 (from Schedule S-001)', { from: 'Schedule S-001' }));
  assert.equal(L.countAt('clock'), 1, 'the schedule is part of the new picture');
  assert.equal(L.countAt('phone'), 0);
  assert.equal(L.task.count, 2);
  assert.equal(L.task.from, 'Schedule S-001');
  // 6.5.1: only what started a task leads into it (6.5 counted anything in the minute before)
  L.add(mv('', 'end', 'T-0002 DONE', { status: 'DONE' }));
  L.add(mv('phone', 'command', 'From the SPHERE website: status', { who: 'the SPHERE website' }));
  L.add(mv('', 'start', 'Read site T-0003', { from: 'panel' }));
  assert.equal(L.countAt('phone'), 0, 'a status check before a task you started is not part of it');
  assert.equal(L.task.count, 1);
  L.add(mv('', 'end', 'T-0003 DONE', { status: 'DONE' }));
  L.add(mv('phone', 'command', 'From your phone: do "check prices"', { who: 'your phone' }));
  L.add(mv('', 'start', 'Task T-0004', { from: 'remote:phone' }));
  assert.equal(L.countAt('phone'), 1, 'the command that started it is');
  L.add(mv('', 'end', 'T-0004 DONE', { status: 'DONE' }));
  L.add(mv('clock', 'due', 'Came due: "Other"', { who: 'S-009' }));
  L.add(mv('', 'start', 'Task T-0005', { from: 'Schedule S-001' }));
  assert.equal(L.countAt('clock'), 0, 'another schedule\'s time is not this one\'s');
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

// ---------------------------------------------------------------- 6.5.1: the light, the stage clock, STOP timing
const at = (t0) => (station, act, text, o = {}) => makeMove(station, act, text, Object.assign({ at: t0.now }, o));

test('6.5.1 the light says what Spider does and for how long, in words and colour, without anything moving', () => {
  const T = { now: 1_000_000 }, m = at(T), L = new MoveLog();
  assert.deepEqual([L.light().key, L.light().word], ['idle', 'Resting: no task']);
  L.add(m('', 'start', 'Task T-0001', { from: 'panel' }));
  assert.equal(L.light(T.now + 1500).word, 'Starting · 1.5 s');
  T.now += 2000; L.add(m('ai', 'ask', 'Asked ChatGPT for step 1', { who: 'ChatGPT' }));
  assert.equal(L.light(T.now + 4000).word, 'Working at AI (ChatGPT) · 4 s');
  assert.equal(L.light(T.now).color, 'thinking');
  T.now += 3000; L.add(m('ai', 'answer', 'ChatGPT: Type "bob"', { who: 'ChatGPT' }));
  T.now += 100; L.add(m('you', 'wait', 'Waiting for your yes'));
  assert.equal(L.light(T.now + 42000).word, 'Waiting for you · 42 s', 'the seconds count from the gate, not from the last move');
  T.now += 5000; L.add(m('you', 'yes', 'Allowed'));
  T.now += 10; L.add(m('page', 'step', 'Type "bob"'));
  assert.equal(L.light(T.now + 600).word, 'Working at Page · 0.6 s');
  T.now += 400; L.add(m('page', 'result', 'Typed'));
  T.now += 10; L.add(m('page', 'step', 'Click "Sign up"'));
  assert.equal(L.light(T.now + 200).word, 'Working at Page · 0.2 s', 'each step counts its own seconds (a slow page shows how slow)');
  T.now += 50; L.add(m('', 'pause', 'Pause pressed'));
  assert.deepEqual([L.light(T.now + 125000).word, L.light(T.now).color], ['Paused · 2 min 5 s', 'paused']);
  T.now += 1000; L.add(m('', 'resume', 'Resumed'));
  T.now += 1000; L.add(m('page', 'result', 'Clicked'));
  T.now += 1000; L.add(m('', 'end', 'Task T-0001 DONE', { status: 'DONE' }));
  assert.deepEqual([L.light().key, L.light().word, L.light().color], ['done', 'Done in 14 s', 'done']);
});

test('6.5.1 the light on a page that hears the panel (SPHERE): no word for a while is "Unknown", never "working"', () => {
  const T = { now: 5_000_000 }, m = at(T), L = new MoveLog();
  L.add(m('', 'start', 'Read site T-0002', { from: 'panel' }));
  L.add(m('page', 'read', 'Reading /garden'));
  const heard = T.now;
  assert.equal(L.light(T.now + 19000, heard, 20000).key, 'work', 'within the quiet time it still says what it last heard');
  const u = L.light(T.now + 31000, heard, 20000);
  assert.deepEqual([u.key, u.word, u.color], ['unknown', 'Unknown: no word from the panel for 31 s', GREY]);
  L.add(m('', 'end', 'Read site T-0002 DONE', { status: 'DONE' }));
  assert.equal(L.light(T.now + 99000, heard, 20000).key, 'done', 'a task that ended is known to have ended');
});

test('6.5.1 STOP: the light counts from the press, and says how long the stop took', () => {
  const T = { now: 9_000_000 }, m = at(T), L = new MoveLog();
  L.add(m('', 'start', 'Task T-0003', { from: 'panel' }));
  L.add(m('page', 'step', 'Click "Next"'));
  T.now += 1000; L.add(m('', 'stop', 'STOP pressed: everything stops'));
  assert.deepEqual([L.light(T.now + 300).word, L.light(T.now).color], ['Stopping · STOP pressed 0.3 s ago', 'error']);
  T.now += 420; L.add(m('', 'end', 'Task T-0003 STOPPED', { status: 'STOPPED' }));
  assert.equal(L.stopTook, 420);
  assert.equal(L.light().word, 'Stopped 0.4 s after STOP · ran 1.4 s');
  assert.equal(L.state().stopTook, 420);
});

test('6.5.1 the stage clock: each answer timed against the move it answers (per AI, per reader), in the words and the state', () => {
  const T = { now: 2_000_000 }, m = at(T), L = new MoveLog();
  L.add(m('', 'start', 'Ask T-0004', { from: 'panel' }));
  L.add(m('ai', 'ask', 'Asked ChatGPT', { who: 'ChatGPT' }));
  L.add(m('ai', 'ask', 'Asked Claude', { who: 'Claude' }));
  T.now += 1200; L.add(m('ai', 'answer', 'Claude: answered (300 characters)', { who: 'Claude' }));
  T.now += 2800; L.add(m('ai', 'answer', 'ChatGPT: answered (420 characters)', { who: 'ChatGPT' }));
  assert.deepEqual(L.stageAt('ai'), { n: 2, avg: 2600, last: 4000, most: 4000 });
  assert.equal(L.tookOf(L.list[L.list.length - 1]), 4000, 'ChatGPT\'s answer is timed against ChatGPT\'s question, not Claude\'s');
  L.add(m('you', 'wait', 'Waiting for your yes'));
  T.now += 3100; L.add(m('you', 'yes', 'Allowed'));
  assert.equal(L.stageAt('you').avg, 3100);
  assert.match(L.explain('ai'), /Back in 2\.6 s on average \(2×; the last 4 s, the longest 4 s\)\.$/);
  assert.equal(L.stagesLine(), 'AI 2× 2.6 s on average (longest 4 s) · You 1× 3.1 s on average (longest 3.1 s)');
  assert.deepEqual(L.state().stages.you, { n: 1, avg: 3100, last: 3100, most: 3100 });
  assert.deepEqual(L.state().whos.ai, ['Claude:answer', 'ChatGPT:answer'], 'each AI its own dot, newest last');
});

test('6.5.1 guesses settle (right or wrong), learned steps used again are counted, a station knows its ones', () => {
  const L = new MoveLog();
  L.add(mv('', 'start', 'Task T-0005', { from: 'panel' }));
  L.add(mv('tools', 'guess', 'A guess (60% sure): the second "Next"'));
  assert.equal(L.guessOpen(), true, 'dotted until it is settled');
  L.add(mv('page', 'step', 'Click "Next"', { reuse: true }));
  L.add(mv('page', 'result', 'Clicked', { reuse: true }));
  L.add(mv('', 'end', 'Task T-0005 DONE', { status: 'DONE' }));
  L.add(mv('tools', 'confirmed', 'That guess was right'));
  assert.equal(L.guessOpen(), false);
  assert.deepEqual(L.guesses, { open: 0, right: 1, wrong: 0 });
  assert.equal(L.reused, 2);
  assert.equal(L.countAt('tools'), 2, 'the verdict after the end stays with its task');
  assert.match(L.explain('tools'), /2 learned steps used again \(no AI asked\)\. Guesses: 1 right, 0 wrong, 0 not settled\.$/);
  assert.equal(ACTS.dropped.color, GREY);
  L.know('clock', ['S-0001', 'S-0002']);
  L.add(mv('', 'start', 'Task T-0006', { from: 'panel' }));
  assert.deepEqual(L.state().known.clock, ['S-0001', 'S-0002'], 'kept across tasks');
  assert.match(L.explain('clock'), /There are 2: S-0001, S-0002\.$/);
});

test('6.5.1 the panel closing is not "STOP pressed"', () => {
  const log = new MoveLog();
  const T = 1_000_000;
  log.add(Object.assign(makeMove('', 'start', 'Task T-0001: x', { from: 'panel' }), { at: T }));
  log.add(Object.assign(makeMove('you', 'wait', 'Waiting for your yes: y'), { at: T + 1000 }));
  log.add(Object.assign(makeMove('', 'stop', 'The panel closed: everything stops (nobody pressed STOP)', { from: 'closing' }), { at: T + 4000 }));
  assert.equal(log.light(T + 6000).word, 'Stopping · the panel closed 2 s ago');
  assert.equal(log.light(T + 6000, T + 4000, 5000).word, 'Stopping · the panel closed 2 s ago');   // heard 2 s ago: not yet Unknown
  assert.match(log.light(T + 10000, T + 4000, 5000).word, /^Unknown: no word from the panel for 6 s$/);
  const pressed = new MoveLog();
  pressed.add(Object.assign(makeMove('', 'start', 'Task T-0002: x', { from: 'panel' }), { at: T }));
  pressed.add(Object.assign(makeMove('', 'stop', 'STOP pressed: everything stops'), { at: T + 1000 }));
  assert.equal(pressed.light(T + 1300).word, 'Stopping · STOP pressed 0.3 s ago');
});

test('6.5.1 times in words', () => {
  assert.deepEqual([say(0), say(420), say(9960), say(12400), say(125000), say(3600000), say(7500000)],
    ['0 s', '0.4 s', '10 s', '12 s', '2 min 5 s', '60 min', '2 h 5 min']);
  // rounded once, so a minute never reads "60 s" and an hour never "60 min"
  assert.deepEqual([say(179600), say(119600), say(7199000), say(7199600), say(10790000), say(9940)], ['3 min', '2 min', '119 min 59 s', '2 h', '3 h', '9.9 s']);
});


test('6.5.2 what leaves this PC is drawn: pictures and live messages are moves, what the website is told is counted', () => {
  assert.equal(ACTS.sent.dir, 'out');
  assert.equal(ACTS.own.dir, '');
  assert.match(STATIONS.phone.means, /pictures and live messages to your phone; what the SPHERE website is told/);
  const L = new MoveLog();
  L.add(mv('', 'start', 'Task T-0007', { from: 'panel' }));
  L.add(mv('', 'own', "Spider's own brain: open the store"));
  L.add(mv('page', 'step', 'Open the store'));
  L.add(mv('page', 'result', 'Opened'));
  L.add(mv('phone', 'sent', 'Live message to your phone: T-0007 step 1', { who: 'live feed' }));
  assert.equal(L.stageAt('phone'), null, 'a message sent opens no wait for an answer (nothing comes back)');
  const before = { kept: L.list.length, total: L.total };
  const t = L.pulse('phone', 'the SPHERE website was told: browser, step 1');
  L.pulse('phone', 'the SPHERE website was told: browser, step 2');
  assert.equal(t.n, 2);
  assert.deepEqual({ kept: L.list.length, total: L.total }, before, 'counted, never a bead or a line of its own');
  assert.equal(L.pulse('nowhere', 'x'), null);
  assert.match(L.explain('phone'), /Told 2× this task without a move of its own \(the last: the SPHERE website was told: browser, step 2\)\./);
  assert.equal(L.state().told.phone.n, 2);
  L.add(mv('', 'end', 'Task T-0007 DONE', { status: 'DONE' }));
  L.add(mv('phone', 'sent', 'Live message to your phone: T-0007 done', { who: 'live feed' }));
  assert.equal(L.countAt('phone'), 2, 'a message about the task that just ended stays with it');
  assert.ok(L.state().acts.includes('spider:own'));
  L.add(mv('', 'start', 'Task T-0008', { from: 'panel' }));
  assert.deepEqual(L.state().told, {}, 'a new task starts its count afresh');
});
