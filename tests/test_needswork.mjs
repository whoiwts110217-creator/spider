// What needs work (6.6, extension/lib/status.js): the next repair for every piece that is not green, the
// Needs work list in the right order, its words, and the narrow check for "which parts of you aren't working?".
// Run: node --test tests/test_needswork.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as ST from '../extension/lib/status.js';
import { BLOCKS, byId } from '../extension/lib/blocks.js';

const V = 'T-1';
const rec = (block, pass, detail = '', version = V) => ({ block, test: 'x', pass, detail, at: '2026-12-27T10:00:00Z', version });

test('the next repair: from the test\'s own words, or the failing piece furthest down', () => {
  const bd = ST.board([
    rec('UI-MILL', false, 'error: the board never drew'),
    rec('UI-LEGO', false, 'error: no bricks'),
    rec('PY-RUN', false, 'The helper is not set up. "Prove it on this PC" needs the helper'),
    rec('DK-NOTE', false, 'this Python has no tkinter (Tcl/Tk)'),
    rec('SK-CHAIN', false, 'error: Reading the ledger timed out after 120000 ms'),
    rec('RC-REMOTE', false, 'Chrome refused: Cannot access a chrome:// URL'),
    rec('BR-NAV', true, 'ok'),
    rec('BR-CLICK', false, 'error: no button'), rec('BR-READ', false, 'error: no page'),
  ], V);
  assert.equal(ST.repairFor('UI-LEGO', bd), 'First repair UI-MILL (MILLENNIUM evidence): it fails here too, and this piece stands on it.');
  assert.deepEqual(ST.rootsUnder('UI-LEGO', bd), ['UI-MILL']);
  assert.match(ST.repairFor('UI-MILL', bd), /^Its test said: "error: the board never drew"\. Fix that, then Prove it on this PC again/);
  assert.equal(ST.repairFor('PY-RUN', bd), 'Set up the helper (Settings, Python helper: Install), then Prove it on this PC again.');
  assert.match(ST.repairFor('DK-NOTE', bd), /^Repair Python: re-run its installer, choose Modify, tick "tcl\/tk and IDLE"/);
  assert.match(ST.repairFor('SK-CHAIN', bd), /^It ran out of time/);
  assert.match(ST.repairFor('RC-REMOTE', bd), /^Something refused it \("Chrome refused: Cannot access a chrome:\/\/ URL"\)/);
  assert.match(ST.repairFor('BR-CLICK', bd), /^First repair BR-READ \(/, 'a failing piece under it comes first');
  assert.match(ST.repairFor('AI-LOCAL', bd), /^Prove it on this PC/, 'a yellow piece over a red one: still its own next step');
  assert.equal(ST.repairFor('BR-NAV', bd), '', 'a green piece needs no repair');
  assert.match(ST.repairFor('DK-V3', bd), /^Not built yet: /);
  assert.equal(ST.repairFor('NOT-A-PIECE', bd), '');
});

test('the next step for a yellow piece says why it is yellow', () => {
  const bd = ST.board([
    rec('UI-MILL', true, 'ok', 'T-0'),                                     // passed, on an older Spider
    rec('UI-SPHERE', null, 'needs your click; not run this time'),
    ...byId['TL-OPERATE'].deps.slice(1).map((d) => rec(d, true, 'ok')),
    rec('TL-OPERATE', true, 'ok'),                                          // its own test passed, one piece under it is not green
  ], V);
  assert.equal(ST.repairFor('UI-MILL', bd), 'Prove it on this PC again: its last test was on an older Spider.');
  assert.equal(ST.repairFor('UI-SPHERE', bd), 'Prove it on this PC and stay to click when it asks: its test needs your click.');
  assert.equal(bd['TL-OPERATE'].color, 'YELLOW');
  assert.equal(ST.repairFor('TL-OPERATE', bd), `Its own test passed; make ${byId['TL-OPERATE'].deps[0]} green first.`);
  assert.match(ST.repairFor('TL-GITHUB', bd), /^Proof from real use: /);
  assert.equal(ST.repairFor('AG-PLAN', bd), 'Prove it on this PC (the Spider panel) to test it here.');
});

test('the Needs work list: failing first, then what the most pieces stand on; never green or not built', () => {
  const bd = ST.board([rec('UI-LEGO', false, 'no bricks'), rec('PY-RUN', false, 'The helper is not set up.'), rec('UI-MILL', true, 'ok')], V);
  const list = ST.needsWork(bd);
  assert.deepEqual(list.slice(0, 2).map((x) => [x.id, x.color]), [['PY-RUN', 'RED'], ['UI-LEGO', 'RED']], 'the red one more pieces stand on comes first');
  assert.ok(list.every((x) => x.color === 'RED' || x.color === 'YELLOW'));
  assert.ok(!list.some((x) => x.id === 'UI-MILL' || x.id === 'DK-V3'));
  const yellow = list.filter((x) => x.color === 'YELLOW');
  for (let i = 1; i < yellow.length; i++) assert.ok(yellow[i - 1].holds >= yellow[i].holds, 'yellow: the most pieces stand on it first');
  assert.ok(list.every((x) => x.repair && x.name));
  const words = ST.needsWorkWords(bd, 'Lab');
  assert.match(words, /^On Lab: 2 pieces fail \(red\) and \d+ are not proven here yet \(yellow\)\. First: PY-RUN \(/);
  assert.match(words, /Set up the helper \(Settings, Python helper: Install\)/);
});

test('when every built piece is green, it says so', () => {
  const all = ST.board(BLOCKS.filter((b) => !b.gray).map((b) => rec(b.id, true, 'ok')), V);
  assert.deepEqual(ST.needsWork(all), []);
  assert.equal(ST.needsWorkWords(all, 'this PC'), 'On this PC: every built piece is green: nothing needs work.');
  assert.equal(ST.needsWorkWords(ST.board([rec('UI-MILL', false, 'x')], V)).split(':')[0], '1 piece fails (red) and ' + (ST.needsWork(ST.board([rec('UI-MILL', false, 'x')], V)).length - 1) + ' are not proven here yet (yellow). First');
});

test('"which parts of you aren\'t working?": a question about Spider itself, and only that', () => {
  for (const t of ['Spider, show me which parts of you aren\'t working', 'Which parts of your system need work?', 'which pieces of yours are red',
    'what parts of Spider are broken?', 'What parts of you need fixing', 'Are any of your parts failing?', 'what\'s broken in you', 'is anything wrong with you?',
    'which of your pieces are not proven']) assert.ok(ST.isNeedsWorkAsk(t), t);
  for (const t of ['which parts of the car aren\'t working', 'check which parts of your order failed to ship', 'do you know which parts of the engine are broken',
    'find what\'s broken on spider-man\'s suit', 'open example.com and see if the login is broken', 'what do you think of red shoes', 'find your parts list on example.com',
    'which parts of you aren\'t working\nand also buy milk', 'https://example.com/which-parts-of-you-are-broken', '', null]) assert.ok(!ST.isNeedsWorkAsk(t), String(t));
});
