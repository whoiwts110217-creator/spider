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

test('6.5.3 Research on the board: the search and each site a dot of their own at Page, the passages kept tied to their page', async () => {
  const { satellite } = await import('../extension/lib/moves-draw.js');
  assert.equal(ACTS.kept.dir, 'in');
  assert.equal(ACTS.kept.color, 'done');
  const L = new MoveLog();
  L.add(mv('', 'start', 'Research T-0009: best tea', { from: 'panel' }));
  L.add(mv('page', 'read', 'Searching the web for "best tea"', { who: 'search' }));
  L.add(mv('page', 'result', 'The search found 4 results', { who: 'search' }));
  L.add(mv('page', 'skipped', 'Not read blocked.test: on your list of sites Spider must not use', { who: 'blocked.test' }));
  L.add(mv('page', 'read', 'Reading a.test: Tea guide', { who: 'a.test' }));
  L.add(mv('page', 'result', 'Read "Tea guide" (5200 characters)', { who: 'a.test' }));
  L.add(mv('page', 'read', 'Reading thin.test: Thin', { who: 'thin.test' }));
  L.add(mv('page', 'result', 'Too little text on thin.test to use (40 characters)', { who: 'thin.test', color: GREY }));
  L.add(mv('page', 'read', 'Reading gone.test: Gone', { who: 'gone.test' }));
  L.add(mv('page', 'failed', 'Could not read gone.test: HTTP 404', { who: 'gone.test' }));
  L.add(mv('page', 'kept', 'Kept 2 passages from a.test for the AIs', { who: 'a.test', count: 2 }));
  const w = L.whos.get('page');
  assert.deepEqual([...w.keys()].sort(), ['a.test', 'blocked.test', 'gone.test', 'search', 'thin.test']);
  assert.deepEqual(Object.fromEntries([...w].map(([k, m]) => [k, satellite(m)])),
    { search: 'ok', 'blocked.test': 'grey', 'thin.test': 'grey', 'gone.test': 'bad', 'a.test': 'ok' }, 'how each site went, at a glance');
  assert.equal(L.state().keptFrom['a.test'], 2);
  assert.equal(L.state().kept, L.list.length, '(kept: the moves the log keeps, as before)');
  assert.match(L.explain('page'), /Passages kept for the AIs: 2 from 1 page \(a\.test\)\./);
  assert.equal(L.stageAt('page').n, 4, 'each read answered by its own site (the stage clock)');
  L.add(mv('', 'start', 'Research T-0010', { from: 'panel' }));
  assert.deepEqual(L.state().keptFrom, {}, 'a new task counts afresh');
});

test('6.5.3 Find tools on the board: each tool a dot at Tools, in the Tools colour until checked, then green or amber', async () => {
  const { satellite } = await import('../extension/lib/moves-draw.js');
  const L = new MoveLog();
  L.add(mv('', 'start', 'Task T-0011: find a tool for PDFs', { from: 'panel' }));
  L.add(mv('tools', 'step', 'Remember the tool pdfkit', { who: 'pdfkit' }));
  L.add(mv('tools', 'result', 'Tool "pdfkit" saved (stage: noted).', { who: 'pdfkit' }));
  L.add(mv('tools', 'step', 'Remember the tool camelot', { who: 'camelot' }));
  L.add(mv('tools', 'result', 'Tool "camelot" saved (stage: noted).', { who: 'camelot' }));
  const w = L.whos.get('tools');
  assert.equal(satellite(w.get('pdfkit')), 'found', 'found, not checked yet: the Tools colour');
  assert.match(L.explain('tools'), /Tools this task: pdfkit \(found, not checked yet\), camelot \(found, not checked yet\)\./);
  L.add(mv('tools', 'step', 'Check the tool pdfkit', { who: 'pdfkit' }));
  L.add(mv('tools', 'result', 'pdfkit: AVAILABLE (everything it lists is installed)', { who: 'pdfkit', color: 'done' }));
  L.add(mv('tools', 'step', 'Check the tool camelot', { who: 'camelot' }));
  L.add(mv('tools', 'result', 'camelot: MISSING ghostscript (program). Ask the user before installing anything.', { who: 'camelot', color: 'waiting' }));
  assert.equal(satellite(w.get('pdfkit')), 'ok');
  assert.equal(satellite(w.get('camelot')), 'needs');
  assert.match(L.explain('tools'), /pdfkit \(ready to run\), camelot \(needs something first\)/);
  assert.equal(satellite(mv('you', 'wait', 'Waiting for your yes')), 'lit', 'a wait for you is still a wait (out), not "needs"');
  assert.equal(satellite(mv('tools', 'result', 'Replayed', {})), 'found', '(a Tools answer without a check)');
});

test('6.5.3 the Boba loop: each run a part of a ring that stays across the runs\' own tasks, the light between runs, where STOP stopped it', async () => {
  const { RUN_WORD } = await import('../extension/lib/moves.js');
  const L = new MoveLog();
  const lr = (run) => ({ loop: 'L-0004', run, of: 5 });
  let t = 1000;
  const at = (o) => Object.assign({ at: (t += 1000) }, o);
  L.add(mv('ai', 'ask', 'Run 1: asked Boba for the next task', at(Object.assign({ who: 'Boba' }, lr(1)))));
  assert.equal(L.light(t).word, 'Boba loop: asking Boba for run 1 of 5 · 0 s', 'before any task: the light speaks for the loop');
  L.add(mv('ai', 'answer', 'Boba: open the store', at(Object.assign({ who: 'Boba' }, lr(1)))));
  L.add(mv('', 'start', 'Task T-0012 (from Boba): open the store', at(Object.assign({ from: 'Boba' }, lr(1)))));
  assert.equal(L.countAt('ai'), 2, "Boba's ask and answer lead into the run's own picture (6.5.1)");
  assert.deepEqual(L.state().loop.runs, ['1:working']);
  L.add(mv('page', 'step', 'Open the store', at({})));
  assert.match(L.light(t).word, /^Working at Page/, 'during a run, the run\'s own light');
  L.add(mv('', 'end', 'Task T-0012 DONE', at(Object.assign({ status: 'DONE' }, lr(1)))));
  assert.equal(L.light(t + 3000).word, 'Boba loop: run 1 of 5 done; next check-in with Boba · 3 s', 'between runs: not "Done", the loop goes on');
  L.add(mv('ai', 'ask', 'Run 2: asked Boba for the next task', at(Object.assign({ who: 'Boba' }, lr(2)))));
  L.add(mv('ai', 'answer', 'Boba: buy the widget', at(Object.assign({ who: 'Boba' }, lr(2)))));
  L.add(mv('', 'start', 'Task T-0013 (from Boba): buy the widget', at(Object.assign({ from: 'Boba' }, lr(2)))));
  assert.equal(L.task.tid, '', '(the moves carry no task id here)');
  assert.deepEqual(L.state().loop.runs, ['1:done', '2:working'], 'the ring stays across the new run\'s task');
  L.add(mv('', 'stop', 'STOP pressed', at({})));
  L.add(mv('', 'end', 'Task T-0013 STOPPED', at(Object.assign({ status: 'STOPPED' }, lr(2)))));
  L.add(mv('ai', 'result', 'Boba loop L-0004 STOPPED: 2 runs, 1 done (stopped by you)', at({ who: 'Boba', loop: 'L-0004', run: 0, status: 'STOPPED', color: 'done' })));
  let s = L.state().loop;
  assert.deepEqual(s.runs, ['1:done', '2:stopped']);
  assert.equal(s.ended, 'STOPPED');
  assert.equal(L.light(t).word, 'Boba loop stopped at run 2 · 2 runs, 1 done');
  assert.equal(L.light(t).color, 'error');
  assert.match(L.explain('ai'), /Boba loop L-0004: ended \(STOPPED\) after 2 runs; 1 done, 1 stopped\./);
  L.add(mv('', 'start', 'Task T-0014', at({ from: 'panel' })));
  assert.equal(L.state().loop, null, 'a task that is no run of the loop: the ring goes');
  // Boba had nothing to do on the first check-in: no task at all, the loop ends
  const N = new MoveLog();
  N.add(mv('ai', 'ask', 'Run 1: asked Boba for the next task', { who: 'Boba', loop: 'L-0005', run: 1, of: 10 }));
  N.add(mv('ai', 'answer', 'Boba: nothing to do right now', { who: 'Boba', loop: 'L-0005', run: 1, of: 10, status: 'NONE', color: GREY }));
  N.add(mv('ai', 'result', 'Boba loop L-0005 DONE: 0 runs, 0 done', { who: 'Boba', loop: 'L-0005', run: 0, status: 'DONE', color: 'done' }));
  assert.deepEqual(N.state().loop.runs, ['1:nothing']);
  assert.equal(N.light().word, 'Boba loop ended: Boba had nothing to do');
  // a run that never got its task (Boba gave none): did not finish; the loop's end closes nothing more
  const F = new MoveLog();
  F.add(mv('ai', 'ask', 'Run 1', { who: 'Boba', loop: 'L-0006', run: 1 }));
  F.add(mv('ai', 'noanswer', 'Boba gave no task', { who: 'Boba', loop: 'L-0006', run: 1 }));
  F.add(mv('ai', 'result', 'Boba loop L-0006 FAILED', { who: 'Boba', loop: 'L-0006', run: 0, status: 'FAILED', color: 'error' }));
  assert.deepEqual(F.state().loop.runs, ['1:failed']);
  assert.equal(F.light().word, 'Boba loop ended (FAILED) · 0 runs, 0 done', '(a run is a task Boba gave, as the loop counts them)');
  const D = new MoveLog();
  for (const [run, act, o] of [[1, 'ask', {}], [1, 'start', {}], [1, 'end', { status: 'DONE' }], [2, 'ask', {}], [2, 'answer', { status: 'NONE' }]]) D.add(mv(act === 'start' || act === 'end' ? '' : 'ai', act, 'x', Object.assign({ who: act === 'start' || act === 'end' ? '' : 'Boba', loop: 'L-0008', run }, o)));
  D.add(mv('ai', 'result', 'Boba loop L-0008 DONE', { who: 'Boba', loop: 'L-0008', run: 0, status: 'DONE', color: 'done' }));
  assert.equal(D.light().word, 'Boba loop done · 1 run, 1 done, then Boba had nothing to do');
  assert.match(D.explain('ai'), /Boba loop L-0008: ended \(DONE\) after 1 run; 1 done, 1 nothing to do\./);
  for (const k of ['asking', 'working', 'done', 'failed', 'stopped', 'nothing', 'needs']) assert.ok(RUN_WORD[k], k);
});

test('6.5.3 the ring is drawn: one part for each run, the runs to come faint, nothing moves', () => {
  clock.frames.length = 0;
  const arcs = [];
  const cv = fakeCanvas();
  const ctx = cv.getContext();
  ctx.arc = (x, y, r, a0, a1) => arcs.push({ x: Math.round(x), y: Math.round(y), r, a0, a1, col: ctx.strokeStyle });
  const v = new MovesView(cv, { calm: () => true });
  v.add(mv('ai', 'ask', 'Run 1', { who: 'Boba', loop: 'L-0007', run: 1, of: 4 }));
  v.add(mv('', 'start', 'Task T-0015', { from: 'Boba', loop: 'L-0007', run: 1 }));
  arcs.length = 0;
  v.draw();
  const ai = v.state().stations.ai;
  const ring = arcs.filter((a) => a.x === ai.x && a.y === ai.y && a.a1 - a.a0 < 6);
  assert.equal(ring.length, 4, 'four parts: run 1 and three to come');
  assert.equal(new Set(ring.map((a) => a.col)).size, 2, 'run 1 lit, the three to come faint');
  assert.equal(pump(), 0, 'Less motion: nothing moves');
});

// ------------------------------------------------------------------ 6.5.5: the wait for the page to settle, at Page
test('6.5.5: the waits for the page to settle are counted: early ones apart from the longest wait; STOP is not counted', () => {
  const L = new MoveLog();
  L.add(mv('', 'start', 'T-0007'));
  assert.equal(L.settleLine(), '');
  L.settle('start', { cap: 9000 }); assert.deepEqual(L.settle('end', { how: 'still', ms: 300 }), { ms: 300, how: 'still', cap: 9000, early: true });
  L.settle('start', { cap: 9000 }); L.settle('end', { how: 'steady', ms: 900 });
  L.settle('start', { cap: 9000 }); L.settle('end', { how: 'timeout', ms: 9050 });
  L.settle('start', { cap: 9000 }); assert.equal(L.settle('end', { how: 'stopped', ms: 120 }).how, 'stopped');
  assert.equal(L.settle('end', { how: 'still', ms: 5 }), null, 'an end with no start is nothing');
  const s = L.state().settles;
  assert.deepEqual([s.n, s.early, s.timeouts, s.avgEarly, s.open], [3, 2, 1, 600, false]);
  assert.equal(L.settleLine(), 'The page settled 2× after a step, on average after 0.6 s (the longest 0.9 s): Spider went on as soon as it did, never after a fixed time; ' +
    '1× the page did not settle, and Spider went on at the longest wait (9 s).');
  assert.match(L.explain('page'), /The page settled 2× after a step/);
  assert.doesNotMatch(L.explain('ai'), /settled/);
  L.add(mv('', 'start', 'T-0008'));
  assert.equal(L.state().settles.n, 0, 'a new task starts again');
});

test('6.5.5: the picture: a slow ripple at Page while Spider waits; it snaps shut when the page settles, then nothing moves', () => {
  clock.frames.length = 0;
  const v = new MovesView(fakeCanvas());
  v.add(mv('', 'start', 'T-0009'));
  pump();
  const f0 = v.state().frames;
  v.settle('start', { cap: 9000 });
  assert.equal(v.state().settling, true);
  pump(16, 60);                                   // about a second of waiting: it ripples (frames are drawn)
  assert.ok(v.state().frames - f0 >= 50, 'it ripples while Spider waits');
  v.settle('end', { how: 'still', ms: 1000 });
  let s = v.state();
  assert.deepEqual([s.settling, s.snaps, s.snapsRun], [false, 1, 1]);
  const n = pump();
  assert.ok(n >= 10 && n <= 20, 'the snap takes about a fifth of a second: ' + n);
  assert.equal(v.state().snaps, 0);
  assert.equal(pump(), 0, 'then nothing moves');
  assert.equal(v.state().log.settles.early, 1);
  // the longest wait: the ring fades at its widest (longer than a snap)
  v.settle('start', { cap: 1500 }); pump(16, 30);
  v.settle('end', { how: 'timeout', ms: 1500 });
  const m = pump();
  assert.ok(m >= 35 && m <= 45, 'the fade takes about two thirds of a second: ' + m);
  assert.equal(v.state().log.settles.timeouts, 1);
  // STOP during a wait: no snap, not counted
  v.settle('start', { cap: 9000 }); pump(16, 5);
  v.settle('end', { how: 'stopped', ms: 80 });
  assert.equal(v.state().snapsRun, 2);
  assert.equal(v.state().log.settles.n, 2);
  pump();
});

test('6.5.5: with Less motion the wait is one still ring: no ripple, no snap, the same count', () => {
  clock.frames.length = 0;
  const v = new MovesView(fakeCanvas(), { calm: () => true });
  v.add(mv('', 'start', 'T-0010'));
  v.settle('start', { cap: 9000 });
  assert.equal(pump(), 0, 'nothing moves while it waits');
  v.settle('end', { how: 'still', ms: 700 });
  assert.equal(pump(), 0, 'and nothing moves when it ends');
  assert.deepEqual([v.state().snapsRun, v.state().log.settles.early], [0, 1]);
});

test('6.5.5: no task yet: a soft presence behind Spider, drawn once (nothing moves); gone when a task starts', () => {
  clock.frames.length = 0;
  const v = new MovesView(fakeCanvas());
  assert.equal(v.state().resting, true);
  assert.equal(v.log.light().word, 'Resting: no task');
  assert.equal(pump(), 0, 'resting: nothing moves');
  v.add(mv('', 'start', 'T-0011'));
  assert.equal(v.state().resting, false);
  pump();
  v.add(mv('', 'end', 'Done', { status: 'DONE' }));
  assert.equal(v.state().resting, false, 'after a task the picture shows how it ended, not rest');
});
