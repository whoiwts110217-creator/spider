// 6.6.2: who has this PC's real mouse and keyboard (extension/lib/input.js; ideas 55, 56, 96 and 515).
//   node --test tests/test_input.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { TAKES, takesInput, inputWhat, InputLock, inputWords, inputChip, inputLock } from '../extension/lib/input.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

test('only the steps that really take the mouse or keyboard take them; a dry Clicker run and every browser step do not', () => {
  for (const a of ['desktop_type', 'desktop_key', 'focus_window', 'open_app', 'desktop_click', 'desktop_use']) assert.ok(takesInput({ action: a }), a);
  assert.equal(takesInput({ action: 'clicker_run', live: true }), TAKES.clicker_run);
  assert.equal(takesInput({ action: 'clicker_run', live: false }), '', 'a dry run moves nothing');
  for (const a of ['click', 'type', 'goto', 'scroll', 'read', 'python', 'windows', 'window_text', 'desktop_controls', 'desktop_look', 'desktop_read',
    'clicker_status', 'clicker_stop', 'ask_user', 'done', 'toString', 'constructor', '']) assert.equal(takesInput({ action: a }), '', a);
  assert.equal(takesInput(null), '');
});

test('what Spider does with them names the window, never the words it types', () => {
  assert.equal(inputWhat({ action: 'desktop_type', window: 'Untitled - Notepad', text: 'my secret words' }), 'typing into "Untitled - Notepad"');
  assert.ok(!inputWhat({ action: 'desktop_type', window: 'Notepad', text: 'my secret words' }).includes('secret'));
  assert.equal(inputWhat({ action: 'desktop_key', window: 'Notepad', key: 'ctrl + s' }), 'pressing ctrl+s in "Notepad"');
  assert.equal(inputWhat({ action: 'focus_window', window: 'Calculator' }), 'bringing "Calculator" to the front');
  assert.equal(inputWhat({ action: 'open_app', target: 'notepad' }), 'opening "notepad"');
  assert.equal(inputWhat({ action: 'desktop_click', x: 10.4, y: 20.6 }), 'clicking the screen at 10, 21');
  assert.equal(inputWhat({ action: 'desktop_use', window: 'Settings', n: 3 }), 'using control 3 in "Settings"');
  assert.equal(inputWhat({ action: 'clicker_run', name: 'practice1', live: true }), 'running the Auto Clicker preset "practice1" (live)');
  assert.equal(inputWhat({ action: 'desktop_type', window: 'x'.repeat(80) }).length, 'typing into ""'.length + 40, 'a long window name is cut short');
  assert.equal(inputWhat({ action: 'click' }), '');
});

test('one at a time: the next one waits its turn, in the order they asked, and gets them the moment they are given back', async () => {
  const L = new InputLock();
  const seen = [];
  L.on((s) => seen.push(s.holder ? s.holder.who : 'yours'));
  const r1 = await L.take('#1', 'typing into "A"');
  assert.equal(L.state().holder.who, '#1');
  let got2 = null, got3 = null;
  const p2 = L.take('#2', 'typing into "B"').then((r) => { got2 = r; return r; });
  const p3 = L.take('#3', 'opening "c"').then((r) => { got3 = r; return r; });
  await tick(5);
  assert.equal(got2, null, '#2 waits while #1 has them');
  assert.deepEqual(L.state().waiting.map((q) => q.who), ['#2', '#3']);
  r1();
  await p2;
  assert.equal(L.state().holder.who, '#2', 'the first in line gets them');
  assert.equal(got3, null);
  assert.equal(r1(), false, 'giving them back twice changes nothing');
  got2();
  await p3;
  assert.equal(L.state().holder.who, '#3');
  got3();
  assert.equal(L.state().holder, null, 'yours again');
  assert.deepEqual(L.state().history.map((h) => [h.who, h.how]), [['#1', 'done'], ['#2', 'done'], ['#3', 'done']]);
  assert.ok(L.state().history.every((h) => h.took >= h.asked && h.gave >= h.took));
  assert.deepEqual(seen.filter((x, i) => x !== seen[i - 1]), ['#1', '#2', '#3', 'yours'], 'every change is told');
});

test('STOP gives them back at once and nobody waiting gets them; one task stopped on its own gives back only its turn', async () => {
  const L = new InputLock();
  await L.take('Spider', 'typing into "A"');
  const waiting = L.take('#2', 'typing into "B"');
  const had = L.giveBack('STOP');
  assert.deepEqual({ who: had.who, what: had.what }, { who: 'Spider', what: 'typing into "A"' });
  assert.equal(L.state().holder, null);
  await assert.rejects(waiting, /STOP/, 'the one waiting never gets them');
  assert.deepEqual(L.state().history.map((h) => h.how), ['STOP', 'never had them: STOP']);
  assert.equal(L.giveBack('STOP'), null, 'nothing to give back');
  // a swarm task stopped on its own (■): its turn ends, the next one in line gets them
  const r1 = await L.take('#1', 'typing into "A"');
  const p2 = L.take('#2', 'typing into "B"');
  const p3 = L.take('#3', 'typing into "C"');
  L.giveBackFrom('#2', 'stopped');
  await assert.rejects(p2, /stopped/);
  assert.equal(L.state().holder.who, '#1', 'the others are not touched');
  const back = L.giveBackFrom('#1', 'stopped');
  assert.equal(back.who, '#1');
  const r3 = await p3;
  assert.equal(L.state().holder.who, '#3', 'the next in line has them');
  assert.equal(r1(), false, 'the stopped step giving them back later changes nothing');
  r3();
});

test('a task stopped while it waits stops waiting, and the line moves on without it', async () => {
  const L = new InputLock();
  const r1 = await L.take('#1', 'a');
  let stopped = false;
  const p2 = L.take('#2', 'b', () => stopped);
  const p3 = L.take('#3', 'c');
  stopped = true;
  await assert.rejects(p2, /stopped while it waited/);
  assert.deepEqual(L.state().waiting.map((q) => q.who), ['#3']);
  r1();
  const r3 = await p3;
  assert.equal(L.state().holder.who, '#3');
  r3();
});

test('in plain words: yours, or who has them doing what (only with details), and who waits', async () => {
  const L = new InputLock();
  assert.equal(inputWords(L.state()), 'Mouse and keyboard: yours (Spider is not using them).');
  assert.equal(inputChip(L.state()), 'Yours');
  const r = await L.take('#2', 'typing into "Notepad"');
  const p = L.take('Spider', 'opening "calc"');
  const s = L.state(Date.now() + 3200);
  assert.equal(inputWords(s), 'Mouse and keyboard: Spider #2 has them, typing into "Notepad" (3 s). STOP gives them back at once. Spider waits for them.');
  assert.equal(inputWords(s, { details: false }), 'Mouse and keyboard: Spider #2 has them (3 s). STOP gives them back at once. Spider waits for them.',
    'a phone without task details never hears the window\'s name');
  assert.equal(inputChip(s), 'Spider #2');
  r();
  (await p)();
  assert.equal(inputWords(null), 'Mouse and keyboard: yours (Spider is not using them).');
  assert.ok(inputLock instanceof InputLock, 'one for the panel, shared by a swarm\'s workers');
});

test('a picture that breaks never stops a turn, and the history keeps the newest 20', async () => {
  const L = new InputLock();
  L.on(() => { throw new Error('a broken picture'); });
  for (let i = 0; i < 25; i++) (await L.take('#1', 'turn ' + i))();
  const h = L.state().history;
  assert.equal(h.length, 20);
  assert.equal(h[19].what, 'turn 24');
});
