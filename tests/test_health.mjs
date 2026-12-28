// 6.6.2: one health list, each worker on its own row (extension/lib/health.js; idea 167).
//   node --test tests/test_health.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { workerRows, swarmRow, readerRows, inputRow, pageSpiderRow, pageRows } from '../extension/lib/health.js';

test('each swarm task is its own row, in its own words', () => {
  assert.deepEqual(swarmRow({ n: 1, state: 'working', tid: 'T-12', step: 3, cap: 'Typing into the search box' }),
    ['Swarm task #1', 'good', 'Working · T-12 · step 3 · Typing into the search box']);
  assert.deepEqual(swarmRow({ n: 2, state: 'paused', tid: 'T-13', step: 5, held: true }),
    ['Swarm task #2', 'warn', 'Paused on its own (▶ on its row carries it on) · T-13 · step 5']);
  assert.deepEqual(swarmRow({ n: 3, state: 'waiting', tid: 'T-14', step: 1, cap: 'Waiting for your OK' }),
    ['Swarm task #3', 'warn', 'Waiting for you · T-14 · step 1 · Waiting for your OK']);
  assert.deepEqual(swarmRow({ n: 4, state: 'queued', cap: 'Not started' }), ['Swarm task #4', 'off', 'Not started yet · Not started']);
  assert.deepEqual(swarmRow({ n: 5, state: 'idle', status: 'DONE', tid: 'T-15', step: 7 }), ['Swarm task #5', 'good', 'Finished · T-15 · step 7']);
  assert.deepEqual(swarmRow({ n: 6, state: 'idle', status: 'FAILED', tid: 'T-16', step: 2, cap: 'The page did not answer' }),
    ['Swarm task #6', 'bad', 'Ended: failed · T-16 · step 2 · The page did not answer']);
  assert.deepEqual(swarmRow({ n: 7, state: 'idle', status: 'STOPPED', tid: 'T-17' }), ['Swarm task #7', 'warn', 'Ended: stopped · T-17']);
  const long = swarmRow({ n: 8, state: 'working', cap: 'x'.repeat(200) })[2];
  assert.ok(long.length < 120 && long.endsWith('…'), 'a long caption is cut');
});

test('Read site: a row for each reader while it reads, one row after', () => {
  const v = { knots: 9, status: '', readers: 2, host: 'lab.test', readersAt: [
    { url: 'http://lab.test/clinic/repairs', state: 'reading', walking: false }, { url: 'http://lab.test/clinic/hours', state: 'read', walking: false }] };
  assert.deepEqual(readerRows(v), [['Read site reader 1', 'good', 'Reading /clinic/repairs'], ['Read site reader 2', 'good', 'Between pages (last at /clinic/hours)']]);
  v.readersAt[0].walking = true;
  assert.equal(readerRows(v)[0][2], 'Walking to /clinic/repairs');
  assert.deepEqual(readerRows({ knots: 1, status: '', readers: 1, readersAt: [null] }), [['Read site reader', 'good', 'Waiting for its first page']]);
  assert.deepEqual(readerRows({ knots: 5, status: 'DONE', readers: 1, host: 'lab.test', summary: '4 read · 1 could not be read' }),
    [['Read site readers', 'good', '1 reader · the last read done (lab.test): 4 read · 1 could not be read']]);
  assert.deepEqual(readerRows(null), []);
  assert.deepEqual(readerRows({ knots: 0 }), [], 'no read yet: no row');
});

test('the mouse and keyboard: yours, or who has them, for how long, and who waits; never what is typed', () => {
  assert.deepEqual(inputRow({ holder: null, waiting: [] }), ['Mouse and keyboard', 'good', 'Yours']);
  const now = 100000;
  assert.deepEqual(inputRow({ holder: { who: '#2', what: 'typing into "Lab Notepad"', since: now - 4000 }, waiting: ['#3'] }, now),
    ['Mouse and keyboard', 'warn', 'Spider #2 has them: typing into "Lab Notepad" for 4 s · waiting: Spider #3 · STOP gives them back at once']);
  assert.equal(inputRow({ holder: { who: 'Spider', what: 'a key: Enter' }, waiting: [] }, now)[2], 'Spider has them: a key: Enter · STOP gives them back at once');
  assert.equal(inputRow({ holder: null, waiting: ['#1', 'Spider'] }, now)[2], 'Yours · waiting: Spider #1, Spider');
  assert.equal(inputRow(null), null);
});

test('page spiders and the other Spider pages, each answering for itself', () => {
  assert.equal(pageSpiderRow({ pageSpiders: 0 }), null);
  assert.deepEqual(pageSpiderRow({ pageSpiders: 1, pageSpider: { seen: 'moving', ago: 2 } }), ['Page spider on pages', 'good', '1 connected now · the last said: moving, 2 s ago']);
  assert.deepEqual(pageSpiderRow({ pageSpiders: 2, pageSpider: { seen: 'broken', why: 'its picture was removed', ago: 1 } }),
    ['Page spiders on pages', 'bad', '2 connected now · the last said: broken (its picture was removed), 1 s ago']);
  assert.deepEqual(pageRows([]), [['Other Spider pages', 'off', 'None open (SPHERE, MILLENNIUM, Proof). Each one answers here for itself while it is open.']]);
  const rows = pageRows([{ page: 'millennium', id: 'b' }, { page: 'sphere', id: 'a', heardAgo: 800, what: '40 things on the map' },
    { page: 'sphere', id: 'c', heardAgo: null }, { page: 'proof', id: 'd' }, { page: 'somewhere', id: 'x' }]);
  assert.deepEqual(rows, [
    ['SPHERE page 1', 'good', 'Answers · heard from the panel just now · 40 things on the map'],
    ['SPHERE page 2', 'warn', 'Answers, but has not heard from the panel yet'],
    ['MILLENNIUM page', 'good', 'Answers'],
    ['Proof page', 'good', 'Answers']]);
  assert.equal(pageRows([{ page: 'sphere', heardAgo: 42000 }])[0][2], 'Answers · heard from the panel 42 s ago');
  assert.equal(pageRows([{ page: 'sphere', heardAgo: 600000 }])[0][2], 'Answers · heard from the panel 10 min ago');
});

test('every worker in one list, in order: swarm tasks, readers, the mouse and keyboard, page spiders, pages', () => {
  const snap = { swarm: { rows: [{ n: 1, state: 'working', tid: 'T-1', step: 1 }, { n: 2, state: 'paused', held: true }] },
    web: { view: { knots: 3, status: 'DONE', readers: 1, host: 'lab.test', summary: '3 read' } },
    input: { holder: null, waiting: [] }, pageSpiders: 1, pageSpider: { seen: 'resting', ago: 0 } };
  const names = workerRows(snap, [{ page: 'sphere', heardAgo: 100 }]).map((r) => r[0]);
  assert.deepEqual(names, ['Swarm task #1', 'Swarm task #2', 'Read site readers', 'Mouse and keyboard', 'Page spider on pages', 'SPHERE page']);
  assert.deepEqual(workerRows(null, []).map((r) => r[0]), ['Other Spider pages'], 'the panel closed: only what answered');
});
