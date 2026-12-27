// test_saw.mjs -- 6.5.5: when the AI reader saw nothing (lib/saw.js), and how a move carries it (lib/moves.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newLines, sawPick, sawWhole, sawWords, sawBrief, SAW_WHERE } from '../extension/lib/saw.js';
import { makeMove, MoveLog } from '../extension/lib/moves.js';

const PROMPT = 'Find the price of the blue widget on this store page and reply with one JSON action.\nSPIDER-AB12CD';

test('newLines: what a part of the page shows that it did not show before, its repeated lines too', () => {
  assert.deepEqual(newLines('a\nb', 'a\nb\nc'), ['c']);
  assert.deepEqual(newLines('{\n"x": 1\n}', '{\n"x": 1\n}\n{\n"y": 2\n}'), ['{', '"y": 2', '}'], 'an answer under an older one comes out whole');
  assert.deepEqual(newLines('', '  hello  \n\n world'), ['hello', 'world']);
  assert.deepEqual(newLines('Copy\nCopy', 'Copy\nCopy\nCopy'), ['Copy'], 'each line as often as it is new');
  assert.deepEqual(newLines('same', 'same'), []);
});

test('sawPick: the biggest new text in one place, without Spider\'s own message shown back', () => {
  const deep = { parts: [
    { where: 'shadow', text: 'You\nFind the price of the blue widget on this store page and reply with one JSON action.\nSPIDER-AB12CD\nEdit' },
    { where: 'shadow', text: '{"action": "done", "summary": "The blue widget costs $19"}' },
  ], roots: 3, closed: 1, other: 0 };
  const r = sawPick(deep, [], PROMPT);
  assert.equal(r.where, 'shadow');
  assert.equal(r.text, '{"action": "done", "summary": "The blue widget costs $19"}');
  assert.equal(r.chars, r.text.length);
  assert.equal(r.places, 1, 'the bubble with Spider\'s own message is not counted');
  assert.equal(r.closed, 1);
});

test('sawPick: a frame or a shadow root before the page itself; buttons that came up are not an answer', () => {
  const r = sawPick({ parts: [{ where: 'frame', text: 'The answer is that the bridge opened in 1938 and a second span in 1997.' }] },
    ['Stop', 'This line came up on the page itself and is long enough to count as text'], PROMPT);
  assert.equal(r.where, 'frame');
  assert.equal(r.places, 2);
  assert.ok(r.total > r.chars);
  const none = sawPick({ parts: [{ where: 'shadow', text: 'Copy' }] }, ['Stop', 'Regenerate'], PROMPT);
  assert.equal(none.text, '');
  assert.equal(none.chars, 0);
  assert.equal(sawPick(null, [], PROMPT).text, '', 'no answer from the page at all');
  const page = sawPick({ parts: [] }, ['The page shows this answer away from the message, more than forty characters.'], PROMPT);
  assert.equal(page.where, 'page');
});

test('sawWhole: only a whole answer is ever taken', () => {
  const complete = (t) => /\}\s*$/.test(t) && /"action"/.test(t);
  assert.equal(sawWhole('{"action": "done", "summary": "x"}', complete), true);
  assert.equal(sawWhole('Thinking…', complete), false, 'a slow thinker\'s "Thinking…" is never its answer');
  assert.equal(sawWhole('Thinking…'), false);
  assert.equal(sawWhole('A plain answer in words that is long enough to be one.'), true);
  assert.equal(sawWhole(''), false);
});

test('sawWords: what Spider says, for each case', () => {
  assert.match(sawWords('Alpha', { chars: 57, where: 'shadow', snip: '{"action": "done"}', use: 'say' }),
    /^Alpha: the reader saw nothing, but the page shows 57 new characters inside a part of the page the reader does not look into \(a shadow root\): "\{"action": "done"\}"\. Settings, AI brain: "When the reader sees nothing" can take them\.$/);
  assert.match(sawWords('Alpha', { chars: 57, where: 'frame', used: true }), /so Spider took the 57 characters the page shows inside a frame on the page/);
  assert.match(sawWords('Alpha', { chars: 0, where: '', other: 2, pic: { b64: 'x' } }), /no new text either \(2 frames from another site, which Spider cannot read into\)\. Its picture shows/);
  assert.match(sawWords('Alpha', { chars: 9, where: 'shadow', snip: 'Thinking…', use: 'use' }), /did not read as a whole answer, so Spider did not take them/);
  assert.equal(sawWords('Alpha', null), '');
  assert.ok(SAW_WHERE.shadow && SAW_WHERE.frame && SAW_WHERE.page);
});

test('a move carries only the short form: how much, where, taken or not, the picture\'s name (never the page\'s text)', () => {
  const brief = sawBrief({ chars: 57.9, where: 'shadow', snip: 'secret page text', used: false }, 'saw-abc');
  assert.deepEqual(brief, { chars: 57, where: 'shadow', used: false, pic: 'saw-abc' });
  const m = makeMove('ai', 'noanswer', 'Shadow: answered where the reader does not look', { who: 'Shadow', saw: Object.assign({ snip: 'x' }, brief) });
  assert.deepEqual(m.saw, { chars: 57, where: 'shadow', used: false, pic: 'saw-abc' });
  assert.equal(makeMove('ai', 'answer', 'x', {}).saw, null);
  assert.equal(makeMove('ai', 'noanswer', 'x', { saw: { where: 'elsewhere' } }).saw.where, '', 'a place it does not know is not said');
  const log = new MoveLog();
  log.add(makeMove('', 'start', 'Spider started', { tid: 'T-1' }));
  log.add(makeMove('ai', 'ask', 'Asked Shadow', { who: 'Shadow', tid: 'T-1' }));
  log.add(m);
  log.add(makeMove('ai', 'ask', 'Asked Planner', { who: 'Planner', tid: 'T-1' }));
  log.add(makeMove('ai', 'answer', 'Planner: done', { who: 'Planner', tid: 'T-1', saw: { chars: 40, where: 'frame', used: true, pic: '' } }));
  assert.equal(log.saws.length, 2);
  assert.equal(log.sawPic(), 'saw-abc', 'the newest picture there is');
  assert.match(log.explain('ai'), /The reader saw nothing 2× this task \(Shadow: 57 new characters in a shadow root, not taken, with a picture; Planner: took 40 characters in a frame \(your setting\)\)\./);
  assert.equal(log.state().saws.length, 2);
  log.add(makeMove('', 'start', 'Spider started', { tid: 'T-2' }));
  assert.equal(log.saws.length, 0, 'a new task starts with none');
  assert.equal(log.sawPic(), '');
});
