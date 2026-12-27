// test_names.mjs -- every self-test has its own id and its own method (6.5.5). In 6.5.4 the new "Look for" self-test
// was given the id and method name of the older "Find words anywhere on the page" test: a class keeps only the last
// method of a name, so the older test never ran and its piece was credited with the newer test's result. Read from the
// source text, so it needs no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../extension/lib/selftest.js', import.meta.url), 'utf8');
// 6.6.1: the list of checks lives in checks.js (MILLENNIUM and the Proof page read it); the methods stay in selftest.js
const list = readFileSync(new URL('../extension/lib/checks.js', import.meta.url), 'utf8');
const dups = (list) => [...new Set(list.filter((x, i) => list.indexOf(x) !== i))];

test('each self-test in the list has its own id', () => {
  const ids = [...list.matchAll(/^ {2}\{ id: '([^']+)', kind: '/gm)].map((m) => m[1]);
  assert.ok(ids.length > 50, `found ${ids.length} self-tests`);
  assert.deepEqual(dups(ids), [], 'two self-tests share an id: give each its own');
});

test('each self-test method is defined once (a second one of the same name hides the first)', () => {
  const names = [...src.matchAll(/^ {2}async (t_[A-Za-z0-9_]+)\(\)/gm)].map((m) => m[1]);
  assert.ok(names.length > 40, `found ${names.length} self-test methods`);
  assert.deepEqual(dups(names), [], 'a self-test method is defined twice');
});

test('each self-test in the list has a method to run (its own, or one named in the map)', () => {
  const ids = [...list.matchAll(/^ {2}\{ id: '([^']+)', kind: '(auto|click)'/gm)].map((m) => m[1]);
  const names = new Set([...src.matchAll(/^ {2}async (t_[A-Za-z0-9_]+)\(\)/gm)].map((m) => m[1]));
  const map = Object.fromEntries([...(/const map = \{([^}]*)\}/.exec(src) || ['', ''])[1].matchAll(/'([^']+)': '([^']+)'/g)].map((m) => [m[1], m[2]]));
  const missing = ids.filter((id) => !names.has(map[id] || 't_' + id));
  assert.deepEqual(missing, [], 'a self-test has no method to run');
});
