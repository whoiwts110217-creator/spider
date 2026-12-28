// 6.6.2 part E: MILLENNIUM's abilities made of pieces (and the Forge IDs), what goes in and out of each piece, the
// owner's capabilities by drag with the layout file, and a recorded failure replayed. Pure modules, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKS, byId } from '../extension/lib/blocks.js';
import { board } from '../extension/lib/status.js';
import * as AB from '../extension/lib/abilities.js';
import * as AS from '../extension/lib/assembly.js';
import * as RP from '../extension/lib/replay.js';
import { IO, ioOf } from '../extension/lib/piece-io.js';

const V = 'test-version';
const pass = (block) => ({ block, test: 't-' + block, pass: true, detail: 'ok', at: '2026-12-28T10:00:00.000Z', version: V, env: 'e' });
const greenAll = (ids) => board(ids.map(pass), V);
const depsOf = (id) => (byId[id] ? byId[id].deps : []);

test('every piece says what goes in and what comes out, and nothing else is listed', () => {
  for (const b of BLOCKS) {
    const io = ioOf(b.id);
    assert.ok(io, `${b.id}: in and out written`);
    assert.ok(io.in.length >= 6 && io.out.length >= 6, `${b.id}: both said`);
  }
  assert.deepEqual(Object.keys(IO).filter((k) => !byId[k]), [], 'no in and out for a piece that does not exist');
  assert.equal(ioOf('NOPE'), null);
});

test('STOP is a piece of its own, and every ability names real pieces', () => {
  assert.ok(byId['POL-STOP'], 'POL-STOP');
  assert.equal(byId['POL-STOP'].group, 'controls');
  const ids = new Set(BLOCKS.map((b) => b.id));
  for (const a of AB.ABILITIES) {
    for (const [, id] of a.steps) assert.ok(ids.has(id), `${a.id}: ${id}`);
    if (a.end) { assert.ok(ids.has(a.end), `${a.id}: end ${a.end}`); assert.ok(byId[a.end].composite, `${a.end} is made of other pieces`); }
  }
  assert.equal(new Set(AB.ABILITIES.map((a) => a.id)).size, AB.ABILITIES.length);
});

test('a working piece is told apart from a finished ability (Browser interaction)', () => {
  const browse = AB.abilityById('browse');
  assert.deepEqual(browse.steps.map((s) => s[1]), ['BR-TAB', 'BR-READ', 'AG-PLAN', 'POL-APPROVE', 'BR-CLICK', 'AG-VERIFY']);
  // nothing proved: no piece green
  let s = AB.abilityState(browse, board([], V));
  assert.equal(s.stage, 'none');
  assert.equal(s.finished, false);
  // every step green, but not the test that runs all of it
  const steps = browse.steps.map((x) => x[1]);
  s = AB.abilityState(browse, greenAll(steps.concat(['BR-NAV', 'BR-CARD'])));
  assert.equal(s.green, 6);
  assert.equal(s.stage, 'pieces');
  assert.equal(s.finished, false);
  assert.equal(AB.abilityWords(s), 'Browser interaction: all 6 of its pieces work on their own here, but it is not finished end to end yet (BR-OPERATE, the test that runs all of it, is yellow here).');
  // and the whole of it too
  s = AB.abilityState(browse, greenAll(steps.concat(['BR-NAV', 'BR-CARD', 'AI-CHAT', 'BR-OPERATE'])));
  assert.equal(s.finished, true);
  assert.equal(s.stage, 'finished');
  assert.match(AB.abilityWords(s), /and it is finished end to end \(BR-OPERATE, the test that runs all of it, passed here\)\.$/);
  // an ability with no whole test never counts as finished, however green its pieces
  const desk = AB.abilityById('desktop');
  s = AB.abilityState(desk, greenAll(desk.steps.map((x) => x[1])));
  assert.equal(s.finished, false);
  assert.equal(s.stage, 'pieces');
  assert.match(AB.abilityWords(s), /but no single test runs all of it yet, so it is not counted as finished\.$/);
});

test('a piece knows which abilities it is part of', () => {
  assert.deepEqual(AB.abilitiesOf('BR-READ').map(AB.partOfWords), ['Browser interaction: step 2 of 6, "Inspect the page"']);
  assert.deepEqual(AB.abilitiesOf('BR-OPERATE').map(AB.partOfWords), ['Browser interaction: the test that runs all of it (end to end)']);
  assert.deepEqual(AB.abilitiesOf('POL-APPROVE').map((x) => x.ability), ['browse', 'afar']);
  assert.deepEqual(AB.abilitiesOf('UI-LOOK'), []);
});

test('the Forge IDs: each on one piece that exists, none twice, and the one without a piece says why', () => {
  assert.equal(AB.FORGE.length, 9);
  assert.equal(new Set(AB.FORGE.map((f) => f.id)).size, 9, 'no ID twice');
  const placed = AB.FORGE.filter((f) => f.piece);
  assert.equal(new Set(placed.map((f) => f.piece)).size, placed.length, 'no piece holds two IDs');
  for (const f of placed) assert.ok(byId[f.piece], f.piece);
  const none = AB.FORGE.filter((f) => !f.piece);
  assert.deepEqual(none.map((f) => f.id), ['SP-MOUSE-002']);
  assert.ok(none[0].why.length > 40);
  assert.equal(AB.forgeById('sp-safe-001').piece, 'POL-STOP');
  assert.equal(AB.forgeWords(AB.forgeById('SP-LEDGER-001')), 'SP-LEDGER-001 (an append-only receipt of each step) is SK-CHAIN.');
  assert.match(AB.forgeWords(AB.forgeById('SP-MOUSE-002')), /^SP-MOUSE-002 \(a spider that moves toward the mouse pointer\) has no piece in Spider: /);
  assert.deepEqual(AB.forgeOf('DK-FOCUS').map((f) => f.id), ['SP-SAFE-002']);
});

test('your capabilities: put, move, take out, and what is still missing', () => {
  const st = AS.emptyAssemblies();
  const c = AS.newCap(st, '  Browse   shops \n');
  assert.equal(c.id, 'cap-1');
  assert.equal(c.name, 'Browse shops');
  assert.equal(AS.newCap(st, '').name, 'Capability 2');
  assert.ok(AS.putPiece(st, 'cap-1', 'BR-CLICK'));
  assert.ok(AS.putPiece(st, 'cap-1', 'BR-READ'));
  assert.ok(AS.putPiece(st, 'cap-1', 'BR-TAB', 'BR-CLICK'), 'dropped on a piece: goes just before it');
  assert.deepEqual(AS.capOf(st, 'cap-1').pieces, ['BR-TAB', 'BR-CLICK', 'BR-READ']);
  assert.ok(AS.putPiece(st, 'cap-1', 'BR-READ', 'BR-CLICK'), 'a piece already in it moves');
  assert.deepEqual(AS.capOf(st, 'cap-1').pieces, ['BR-TAB', 'BR-READ', 'BR-CLICK']);
  assert.equal(AS.putPiece(st, 'cap-9', 'BR-TAB'), false);
  // what the pieces stand on that is not in it
  assert.ok(AS.putPiece(st, 'cap-2', 'BR-OPERATE'));
  const miss = AS.missingFor(AS.capOf(st, 'cap-2').pieces, depsOf);
  assert.deepEqual(miss.filter((m) => m.depth === 1).map((m) => m.id), ['AG-PLAN', 'BR-CARD', 'BR-CLICK', 'BR-NAV', 'BR-READ', 'POL-APPROVE']);
  assert.ok(miss.some((m) => m.id === 'BR-TAB' && m.depth === 2), 'and further down');
  const x = AS.capState(AS.capOf(st, 'cap-1'), greenAll(['BR-TAB', 'BR-READ']), depsOf);
  assert.equal(x.green, 2);
  assert.deepEqual(x.missing, []);
  assert.equal(x.complete, true);
  assert.equal(AS.capWords(x), 'Browse shops: 3 pieces, 2 green here. Nothing missing: everything they stand on is in it.');
  assert.match(AS.capWords(AS.capState(AS.capOf(st, 'cap-2'), {}, depsOf)), /^Capability 2: 1 piece, 0 green here\. Still missing \d+ pieces they stand on: AG-PLAN, BR-CARD, /);
  assert.ok(AS.takePiece(st, 'cap-1', 'BR-READ'));
  assert.equal(AS.takePiece(st, 'cap-1', 'BR-READ'), false);
  assert.ok(AS.renameCap(st, 'cap-1', 'Shops'));
  assert.equal(AS.renameCap(st, 'cap-1', '   '), false, 'a name cannot be emptied');
  assert.equal(AS.dropCap(st, 'cap-2').name, 'Capability 2');
  assert.deepEqual(st.caps.map((k) => k.id), ['cap-1']);
  assert.equal(AS.newCap(st, 'again').id, 'cap-2', 'ids count on from the highest kept');
});

test('the layout file: written, read back, and nothing taken from a file that is not one', () => {
  const st = AS.emptyAssemblies();
  AS.newCap(st, 'Shops');
  AS.putPiece(st, 'cap-1', 'BR-TAB'); AS.putPiece(st, 'cap-1', 'BR-READ');
  const file = AS.layoutFile(st, { 'BR-TAB': { accepted: true, note: 'mine' }, 'BR-READ': { accepted: false, note: '' }, 'AI-CHAT': { accepted: true } }, '6.6.2', '2026-12-28T12:00:00.000Z');
  assert.deepEqual(file, { kind: 'spider-millennium-layout', v: 1, spider: '6.6.2', saved: '2026-12-28T12:00:00.000Z', caps: [{ name: 'Shops', pieces: ['BR-TAB', 'BR-READ'] }], accepted: ['AI-CHAT', 'BR-TAB'], notes: { 'BR-TAB': 'mine' } });
  const back = AS.readLayout(JSON.parse(JSON.stringify(file)), BLOCKS.map((b) => b.id));
  assert.equal(back.ok, true);
  assert.deepEqual(back.caps.map((c) => [c.id, c.name, c.pieces]), [['cap-1', 'Shops', ['BR-TAB', 'BR-READ']]]);
  assert.deepEqual(back.accepted, ['AI-CHAT', 'BR-TAB']);
  assert.deepEqual(back.dropped, []);
  assert.equal(AS.loadWords(back, true), 'Loaded 1 capability (2 pieces) and 2 accepted pieces, saved by Spider 6.6.2. What you had before is kept: "Undo the load" puts it back.');
  // pieces this Spider does not have are left out, and said
  const odd = AS.readLayout({ kind: 'spider-millennium-layout', v: 1, caps: [{ name: 'X', pieces: ['BR-TAB', 'ZZ-OLD', 'BR-TAB'] }], accepted: ['ZZ-OLD'] }, BLOCKS.map((b) => b.id));
  assert.deepEqual(odd.caps[0].pieces, ['BR-TAB']);
  assert.deepEqual(odd.dropped, ['ZZ-OLD']);
  assert.match(AS.loadWords(odd, false), /Left out 1 this Spider has no piece for: ZZ-OLD\.$/);
  // not a layout
  for (const [x, why] of [[null, 'it is not a layout file'], [{ kind: 'other' }, 'it is not a MILLENNIUM layout (kind "other")'],
    [{ kind: 'spider-millennium-layout', v: 9, caps: [] }, 'it was saved by a newer Spider (layout version 9)'], [{ kind: 'spider-millennium-layout', v: 1 }, 'it has no capabilities in it']]) {
    const r = AS.readLayout(x, ['BR-TAB']);
    assert.equal(r.ok, false);
    assert.equal(r.why, why);
    assert.equal(AS.loadWords(r), `Not loaded: ${why}. Nothing changed.`);
  }
  // what was stored, made safe
  const safe = AS.readStored({ caps: [{ id: 'cap-3', name: 'A\u0007B', pieces: ['BR-TAB', 'nope', 'BR-TAB'] }, { id: 'evil', pieces: [] }, { id: 'cap-3', pieces: [] }] }, ['BR-TAB']);
  assert.deepEqual(safe.caps, [{ id: 'cap-3', name: 'A B', pieces: ['BR-TAB'], at: '' }]);
  assert.deepEqual(AS.readStored(undefined), { v: 1, caps: [] });
});

test('a recorded failure replays from the run it came from, up to the failure, with what it stood on', () => {
  const at = '2026-12-28T09:00:00.000Z';
  const run = [
    { block: 'BR-TAB', test: 'tab', pass: true, detail: 'tab 5', ms: 400, at, env: 'pc', selftest: 'n1' },
    { block: 'BR-READ', test: 'observe', pass: true, detail: '12 controls', ms: 800, at, env: 'pc', selftest: 'n1' },
    { block: 'AI-CHAT', test: 'chat', pass: null, detail: 'not run', ms: 0, at, env: 'pc', selftest: 'n1' },
    { block: 'BR-CLICK', test: 'click', pass: false, detail: 'the click did not land (sample)', ms: 1200, at, env: 'pc', selftest: 'n1' },
    { block: 'BR-TYPE', test: 'type', pass: true, detail: 'typed', ms: 300, at, env: 'pc', selftest: 'n1' },
  ];
  const other = [{ block: 'BR-CLICK', test: 'click', pass: true, detail: 'ok', ms: 100, at: '2026-12-27T09:00:00.000Z', env: 'pc', selftest: 'n0' }];
  const records = other.concat(run);
  const rp = RP.replayOf(records, run[3], depsOf);
  assert.deepEqual(rp.rows.map((r) => [r.n, r.block, r.pass, r.it]), [[1, 'BR-TAB', true, false], [2, 'BR-READ', true, false], [3, 'AI-CHAT', null, false], [4, 'BR-CLICK', false, true]]);
  assert.equal(rp.after, 1);
  assert.equal(rp.run, 5);
  assert.deepEqual(rp.stood, [{ id: 'BR-READ', pass: true, test: 'observe' }]);
  assert.equal(RP.stoodWords(rp.stood), 'What it stood on, in that same run: BR-READ passed.');
  assert.equal(RP.stoodWords([{ id: 'X', pass: undefined }]), 'What it stood on, in that same run: X was not in this run.');
  assert.equal(RP.rowWords(rp.rows[3], 'Click'), '4. FAILED BR-CLICK Click · test "click" · 1.2 s');
  assert.equal(RP.replayHead(rp, 'This PC'), 'Replaying a recorded failure on This PC: the Prove it run n1, 4 results up to the failure (1 more came after it). Nothing runs again: these are the saved results.');
  // paced by the run's own timing, never longer than asked, each row seen
  const pace = RP.replayPace(rp.rows, 7000, 160);
  assert.equal(pace.length, 4);
  assert.ok(pace.every((ms) => ms >= 160));
  assert.ok(pace.reduce((a, b) => a + b, 0) <= 7000);
  assert.ok(pace[3] > pace[0], 'a longer test waits longer');
  // a record from elsewhere (no Prove it nonce) replays alone with what was saved at the same moment
  const lone = { block: 'BR-NAV', test: 'lab', pass: false, detail: 'x', at: '2026-12-01T00:00:00.000Z', env: 'lab' };
  assert.deepEqual(RP.replayOf([lone], lone, depsOf).rows.map((r) => r.block), ['BR-NAV']);
  assert.equal(RP.passMark(true), 'pass');
  assert.equal(RP.passMark(false), 'fail');
  assert.equal(RP.passMark(null), 'open');
});
