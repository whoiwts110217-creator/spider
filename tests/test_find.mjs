// Look for words on a whole site (6.5.4, extension/lib/find.js): what Read site does with the panel's Look for
// box on every page it reads, the web's sparkle (lib/web.js) and "read <site> look for <words>" from afar.
// Run: node --test tests/test_find.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../extension/lib/find.js';
import { SiteWeb, knotWords } from '../extension/lib/web.js';
import { readArgs, parseCommand, mayRun } from '../extension/lib/remote.js';

test('what you typed becomes what Spider looks for: trimmed, quotes left out, each once, at most 8', () => {
  assert.deepEqual(F.findTerms(' lake ,  "Seed swap", LAKE, , “harvest”  '), ['lake', 'Seed swap', 'harvest']);
  assert.deepEqual(F.findTerms(''), []);
  assert.deepEqual(F.findTerms(null), []);
  assert.deepEqual(F.findTerms('a,b,c,d,e,f,g,h,i,j').length, F.TERMS_MOST);
  assert.equal(F.findTerms('x'.repeat(200))[0].length, F.TERM_CHARS);
  assert.equal(F.termsWords(['lake', 'seed swap']), '"lake", "seed swap"');
});

test('like Ctrl+F: any letters, upper or lower case, spaces folded; every time counted, the words around the first few marked', () => {
  const text = 'The Lakeside Garden Club meets by the lake.\n\nMembers   share seeds.  Spring brings the seed\nswap.';
  const f = F.findIn(text, ['lake', 'seed swap']);
  assert.equal(f.n, 3);
  assert.deepEqual(f.by, { lake: 2, 'seed swap': 1 });
  assert.equal(f.snips.length, 2, 'the two lakes are close: one snippet holds both, marked');
  assert.match(f.snips[0].text, /«Lake»side Garden Club meets by the «lake»/);
  assert.match(f.snips[1].text, /brings the «seed swap»\.$/, 'spaces and line breaks fold, as on the page');
  assert.ok(!/\n/.test(f.snips[0].text + f.snips[1].text));
  assert.deepEqual(F.findIn('nothing here', ['lake']), { n: 0, by: {}, snips: [] });
  assert.deepEqual(F.findIn('lake', []), { n: 0, by: {}, snips: [] });
});

test('snippets never overlap, start and end near a space, and stop at the most asked', () => {
  const text = ('Words before the thing. The lake is wide. Words after it. ').repeat(20);
  const f = F.findIn(text, ['lake'], 4);
  assert.equal(f.n, 20);
  assert.equal(f.snips.length, 4);
  for (const s of f.snips) {
    assert.ok(s.text.length <= 2 * F.SNIP_CHARS + 30, s.text);
    assert.match(s.text, /«lake»/);
  }
  const marks = f.snips.map((s) => (s.text.match(/«lake»/g) || []).length).reduce((a, b) => a + b, 0);
  assert.ok(marks >= 4 && marks <= 20, 'each lake shown once at most');
  assert.equal(F.findIn('lake '.repeat(50), ['lake'], 0).snips.length, 0);
});

test('the result says where, or that it is nowhere; the file starts with every page and snippet', () => {
  const a = F.findIn('by the lake', ['lake']), b = F.findIn('lake and lake', ['lake']);
  assert.equal(F.findSay(['lake'], [a, b], 16), 'Found "lake" on 2 of 16 pages read (3 times)');
  assert.equal(F.findSay(['lake'], [a], 1), 'Found "lake" on 1 of 1 page read (1 time)');
  assert.equal(F.findSay(['xylophone'], [], 16), '"xylophone": not found on any of the 16 pages read');
  assert.equal(F.findSay(['xylophone'], [], 1), '"xylophone": not found on the page read');
  const rep = F.findReport(['lake'], [{ url: 'https://site.test/', title: 'Home', f: b }], 16);
  assert.match(rep, /^LOOKED FOR: "lake"\nFOUND ON 1 OF 16 PAGES READ \(2 TIMES\)\n\nURL: https:\/\/site\.test\/\nTITLE: Home\nFOUND: "lake" 2 times\n {2}«lake» and «lake»$/);
  assert.equal(F.findReport(['lake'], [], 3), 'LOOKED FOR: "lake"\nNOT FOUND ON ANY OF THE 3 PAGES READ');
});

test('the web: what was looked for, a sparkle on each page where it was found, and in the knot\'s words', () => {
  const S = 'https://site.test';
  const w = new SiteWeb();
  w.apply({ op: 'start', url: S + '/', pages: 5, depth: 2, find: ['lake'] });
  assert.equal(w.foundWords(), '"lake" not found yet');
  w.apply({ op: 'go', url: S + '/' });
  const r = w.apply({ op: 'read', url: S + '/', title: 'Home', chars: 500, found: 3, snip: 'by the «lake»' });
  assert.deepEqual(r.found, { id: 0, n: 3 }, 'the board can make it sparkle when it is found');
  w.apply({ op: 'links', from: S + '/', to: [S + '/a'] });
  w.apply({ op: 'go', url: S + '/a' });
  const r2 = w.apply({ op: 'read', url: S + '/a', title: 'A', chars: 300 });
  assert.equal(r2.found, undefined);
  assert.deepEqual(w.foundPages().map((k) => k.id), [0]);
  assert.equal(w.foundWords(), '"lake" found on 1 page');
  assert.match(w.summary(), /^2 read · "lake" found on 1 page/);
  assert.match(knotWords(w.list[0], ''), /✦ what you looked for is here 3 times: by the «lake»$/);
  assert.ok(!/looked for/.test(knotWords(w.list[1], '')));
  w.apply({ op: 'end', status: 'DONE' });
  const back = new SiteWeb();
  assert.ok(back.load(w.snapshot()), 'SPHERE loads the snapshot');
  assert.deepEqual(back.find, ['lake']);
  assert.equal(back.foundPages().length, 1);
  const none = new SiteWeb();
  none.apply({ op: 'start', url: S + '/', pages: 1, find: ['xylophone'] });
  none.apply({ op: 'end', status: 'DONE' });
  assert.equal(none.foundWords(), '"xylophone" not found');
  const plain = new SiteWeb();
  plain.apply({ op: 'start', url: S + '/', pages: 1 });
  assert.equal(plain.foundWords(), '', 'a read that looks for nothing says nothing about it');
  assert.ok(!/found/.test(plain.summary()));
});

test('from afar: "read <site> look for <words>", a task like any other (the same switches, nothing looser)', () => {
  assert.deepEqual(readArgs('example.com look for refund, returns'), { site: 'example.com', find: 'refund, returns' });
  assert.deepEqual(readArgs('https://example.com/shop find gift card'), { site: 'https://example.com/shop', find: 'gift card' });
  assert.deepEqual(readArgs('example.com looking for "opening hours"'), { site: 'example.com', find: '"opening hours"' });
  assert.deepEqual(readArgs('example.com'), { site: 'example.com', find: '' });
  assert.deepEqual(readArgs(''), { site: '', find: '' });
  const c = parseCommand('12ab read example.com look for lake', '12ab');
  assert.equal(c.cmd, 'read');
  assert.equal(c.cls, 'start');
  assert.equal(c.arg, 'example.com look for lake');
  assert.equal(parseCommand('crawl example.com').cmd, 'read');
  const on = { remotePhone: true, remotePin: '12ab' };
  assert.equal(mayRun(c, { channel: 'phone', settings: on }).ok, false, 'starting tasks from afar is off as Spider ships');
  assert.equal(mayRun(c, { channel: 'phone', settings: Object.assign({ remoteTasks: true }, on) }).ok, true);
  assert.equal(mayRun(c, { channel: 'sphere', settings: { remoteSphere: true, remoteTasks: true } }).ok, false, 'the website only sees, stops, pauses and resumes');
});
