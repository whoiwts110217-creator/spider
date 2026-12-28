// One Spider (6.6, extension/lib/one-spider.js): every part of Caveman Focus on one board. The parts' facts are
// honest (In Spider needs a piece proved in the lab; what comes from the owner's notes says so), only real
// traffic makes a part blink, every name stays on the board and off the others, and no private detail is in it.
// Run: node --test tests/test_one.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ONE from '../extension/lib/one-spider.js';
import * as SET from '../extension/lib/settings.js';
import { byId as PIECES } from '../extension/lib/blocks.js';

test('the parts: known rings and statuses, words for each, every setting and piece they name exists', () => {
  const ids = ONE.PARTS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length, 'one entry per part');
  for (const p of ONE.PARTS) {
    assert.ok(ONE.RINGS[p.ring], `${p.id}: ring ${p.ring}`);
    assert.ok(ONE.STATUS[p.status], `${p.id}: status ${p.status}`);
    for (const k of ['word', 'what', 'proof']) assert.ok(String(p[k] || '').length > 3, `${p.id}: ${k}`);
    assert.ok(['spider', 'notes'].includes(p.from), `${p.id}: where its facts come from`);
    if (p.set) assert.ok(SET.SETTINGS.some((d) => d.key === p.set), `${p.id}: setting ${p.set} exists`);
    if (p.piece) assert.ok(PIECES[p.piece], `${p.id}: piece ${p.piece} is in MILLENNIUM`);
    if (p.short) assert.ok(p.short.length < p.word.length || p.short === p.word, `${p.id}: its short name is shorter`);
  }
  for (const s of Object.values(ONE.STATUS)) assert.ok(s.word && s.color && s.means && s.n, 'every status has its words');
});

test('a label alone never counts as joined: In Spider needs a piece proved in the lab, from Spider itself', () => {
  for (const p of ONE.PARTS.filter((x) => x.status === 'joined')) {
    assert.equal(p.ring, 'in', `${p.id} sits on the first ring`);
    assert.equal(p.from, 'spider', `${p.id}: its facts come from Spider's own lab`);
    assert.ok(p.piece && PIECES[p.piece], `${p.id}: a piece in MILLENNIUM proves it`);
  }
  for (const p of ONE.PARTS.filter((x) => ['target', 'missing', 'candidate', 'separate'].includes(x.status))) {
    assert.ok(p.next, `${p.id}: a part that has not joined says what comes next`);
  }
  // the facts the owner's notes give, as they give them (a version conflict is shown as one)
  assert.match(ONE.partOf('mc').ver, /0\.56\.0.*0\.54\.0/);
  assert.match(ONE.partOf('unified').ver, /1\.3\.0.*1\.2\.2 \(a version conflict\)/);
  assert.equal(ONE.partOf('boba').status, 'held');
  assert.match(ONE.partOf('boba').proof, /BOBA-004/);
});

test('words: the board in one sentence, each part line by line, notes and last heard only where they apply', () => {
  assert.equal(ONE.PARTS.length, 23);
  assert.equal(ONE.boardWords([]), '23 parts of Caveman Focus: 5 in Spider, 5 talking to Spider, 1 held, 4 separate, 4 listed to join, 2 candidates, 2 missing. You have not chosen which part joins next (tap a part, then "Join next").');
  assert.match(ONE.boardWords(['unified', 'mc', 'nope']), /You chose to join next: Spider Unified, then Mission Control\.$/);
  const mc = ONE.partLines(ONE.partOf('mc'), null);
  assert.deepEqual(mc.map((l) => l[0]), ['Mission Control', 'Folder', 'What it is', 'What proves it', 'Where this comes from', 'Last heard', 'Owner', 'Next step']);   // 6.6.2: folder and owner (idea 191)
  assert.equal(mc[5][1], 'Not since this panel opened.');
  assert.match(ONE.partLines(ONE.partOf('mc'), { at: Date.now() - 5000, words: 'answered 200 in 4 ms' })[5][1], /^answered 200 in 4 ms · [456] s ago$/);
  assert.equal(mc[1][1], 'its own folder on your PC, outside Spider (its CHECK-HP-HOST.cmd says where it runs)');
  assert.equal(mc[6][1], "Mission Control's own project");
  for (const p of ONE.PARTS) assert.ok(p.folder && p.owner, `${p.id}: a folder and an owner`);
  const silk = ONE.partLines(ONE.partOf('silk'), null).map((l) => l[0]);
  assert.ok(!silk.includes('Where this comes from'), 'Spider\'s own parts need no note about where the facts come from');
  assert.ok(!silk.includes('Last heard'), 'a part that sends nothing has no "last heard"');
});

test('only real traffic: which part each message comes from, and nothing for anything else', () => {
  const ids = (m) => ONE.heardParts(m).map((x) => x[0]);
  assert.deepEqual(ONE.heardParts({ type: 'helper', op: 'ping', dir: 'in', ok: true, ms: 3 }), [['helper', 'ping answered in 3 ms']]);
  assert.deepEqual(ONE.heardParts({ type: 'helper', op: 'ping', dir: 'out' }), [['helper', 'ping sent']]);
  assert.deepEqual(ONE.heardParts({ type: 'helper', op: 'clicker.status', dir: 'in', ok: false, ms: 9 }),
    [['helper', 'clicker.status: no good answer (9 ms)'], ['clicker', 'clicker.status: no good answer (9 ms)']]);
  assert.deepEqual(ids({ type: 'helper', op: 'note.show', dir: 'in', ok: true, ms: 2 }), ['helper', 'desknote']);
  assert.deepEqual(ONE.heardParts({ type: 'check', what: 'mc', ok: true, status: 200, ms: 12, ver: '0.56.0' }), [['mc', 'answered 200 in 12 ms (its page says 0.56.0)']]);
  assert.deepEqual(ONE.heardParts({ type: 'check', what: 'mc', ok: false, status: 0 }), [['mc', 'no answer (not reached)']]);
  assert.deepEqual(ids({ type: 'move', m: { act: 'send', station: 'ai', loop: 'L-3' } }), ['boba']);
  assert.deepEqual(ids({ type: 'move', m: { act: 'alert', station: 'phone', words: 'Done' } }), ['phone']);
  assert.deepEqual(ids({ type: 'move', m: { act: 'cmd', station: 'you', from: 'remote:sphere' } }), ['site']);
  assert.deepEqual(ids({ type: 'move', m: { act: 'cmd', station: 'you', from: 'remote:phone' } }), ['phone']);
  assert.deepEqual(ids({ type: 'move', m: { act: 'cmd', station: 'phone', from: 'remote:phone' } }), ['phone'], 'one blink for one message');
  assert.deepEqual(ids({ type: 'heard', part: 'perennial', words: 'resumed T-0007' }), ['perennial']);
  for (const m of [null, 'x', {}, { type: 'move', m: { act: 'click', station: 'page', from: 'panel' } }, { type: 'check', what: 'other' }, { type: 'heard', part: 'not-a-part' }, { type: 'record' }]) {
    assert.deepEqual(ONE.heardParts(m), [], `nothing blinks for ${JSON.stringify(m)}`);
  }
});

test('layout: every name on the board and off every other name and dot; from 330 px wide up, every one fits', () => {
  // a stand-in for the browser's measure, a little wider than the real fonts (9.5 px names under 340 px, 10.5 px above)
  const measureFor = (w) => (t, small) => t.length * (small ? 5.6 : ONE.nameFont(w).includes('9.5px') ? 5.9 : 6.4);
  for (const w of [220, 250, 280, 300, 330, 360, 400, 460, 520, 599, 600, 700, 900, 1200]) {
    const h = ONE.boardHeight(w), L = ONE.layout(w, h, measureFor(w));
    const shown = ONE.PARTS.filter((p) => !L.labels[p.id].crowded).map((p) => ({ id: p.id, b: L.labels[p.id].box }));
    const crowded = ONE.PARTS.filter((p) => L.labels[p.id].crowded).map((p) => p.id);
    if (w >= 330) assert.deepEqual(crowded, [], `${w}px: every name found room`);
    else assert.ok(crowded.length <= (w < 300 ? 8 : 4), `${w}px: only a few names wait for a tap (${crowded}); the list below has them all`);
    for (const { id, b } of shown) {
      assert.ok(b.x >= 2 && b.y >= 2 && b.x + b.w <= w - 2 && b.y + b.h <= h - 2, `${w}px: ${id}'s name is on the board`);
      for (const p of ONE.PARTS) {
        const q = L.pos[p.id];
        if (p.id !== id) assert.ok(!(q.x + q.r > b.x && q.x - q.r < b.x + b.w && q.y + q.r > b.y && q.y - q.r < b.y + b.h), `${w}px: ${id}'s name is off ${p.id}'s dot`);
      }
    }
    for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) {
      const a = shown[i].b, b = shown[j].b;
      assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `${w}px: ${shown[i].id} and ${shown[j].id} do not overlap`);
    }
    if (w >= 460) assert.ok(Object.keys(L.rings).length >= 2, `${w}px: the rings are named on the board`);
    if (w >= 400) assert.ok(ONE.PARTS.every((p) => L.labels[p.id].text === p.word), `${w}px: every whole name fits`);
  }
  assert.ok(ONE.boardHeight(380) > 380, 'a narrow board is taller than wide');
  assert.ok(ONE.boardHeight(800) < 800, 'a wide one is not');
});

test('nothing private: no email address in the parts, nor any word of this PC\'s private list (Spider\'s repository is public)', () => {
  const all = JSON.stringify([ONE.PARTS, ONE.STATUS, ONE.RINGS]);
  assert.doesNotMatch(all, /@[a-z0-9-]+\.[a-z]{2,}/i, 'an email address');
  // Names and account words are never written in Spider's files, this test included. Each PC that builds Spider can keep
  // its own list of them, one per line, in tests/private-words.txt (git leaves it out); when it is there, it is checked.
  const own = path.join(path.dirname(fileURLToPath(import.meta.url)), 'private-words.txt');
  if (!fs.existsSync(own)) return;
  const words = fs.readFileSync(own, 'utf8').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const found = words.filter((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(all));
  assert.equal(found.length, 0, `${found.length} word(s) from this PC's private list are in the parts (not printed here)`);
});
