// test_promises.mjs -- the owner's agreement, checked on every change (6.5.1): nothing that works is
// silently removed, nothing is silently re-restricted, and a new limit ships switched off.
//
// tests/promises/baseline.json is the last release (tools/make_promises.mjs wrote it from that code).
// tests/promises/changes.json says, with why, each change since then that would otherwise be silent:
// a new setting, a default changed, a range narrowed, an option taken away, a value made riskier to
// choose, or a setting, LEGO piece, self-test or page control taken away (only for a tested better one).
// A change it does not list fails here, and so does an entry that no longer matches the code.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { snapshot } from '../tools/make_promises.mjs';

const base = JSON.parse(readFileSync(new URL('./promises/baseline.json', import.meta.url), 'utf8'));
const changes = JSON.parse(readFileSync(new URL('./promises/changes.json', import.meta.url), 'utf8'));
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const now = await snapshot();
const RANK = { safe: 0, caution: 1, danger: 2 };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const said = (x) => x && typeof x.why === 'string' && x.why.trim().length >= 10;
const ver = (v) => String(v).split('.').map((n) => Number(n) || 0);
const newer = (a, b) => { const x = ver(a), y = ver(b); for (let i = 0; i < 4; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
const both = Object.keys(base.settings).filter((k) => now.settings[k]);

test('the baseline is an earlier release, and the changes are said against it', () => {
  assert.ok(base.version === now.version || newer(now.version, base.version), `baseline ${base.version}, code ${now.version}`);
  assert.equal(changes.since, base.version, 'changes.json says what changed since the baseline\'s release');
  for (const k of ['added', 'defaults', 'ranges', 'options', 'risks', 'removed', 'pieces', 'tests', 'controls']) assert.equal(typeof changes[k], 'object', k);
});

test('no setting is taken away (a renamed one keeps its old name working)', () => {
  for (const key of Object.keys(base.settings)) {
    if (now.settings[key]) continue;
    const c = changes.removed[key];
    assert.ok(said(c) && now.settings[c.replacedBy], `setting "${key}" is gone: say in changes.json what replaces it and why (removed.${key}: {replacedBy, why})`);
  }
  for (const a of base.aliases) assert.ok(now.aliases.includes(a), `the old name "${a}" no longer works`);
});

test('no default is changed without saying so', () => {
  for (const key of both) {
    const b = base.settings[key].default, n = now.settings[key].default;
    if (same(b, n)) { assert.ok(!changes.defaults[key], `changes.json lists a default change for "${key}" that the code does not have`); continue; }
    const c = changes.defaults[key];
    assert.ok(said(c), `"${key}" ships with ${JSON.stringify(n)} instead of ${JSON.stringify(b)}: say it in changes.json (defaults.${key}: {from, to, why})`);
    assert.ok(same(c.from, b) && same(c.to, n), `changes.json's defaults.${key} does not match the code`);
  }
});

test('no range is narrowed without saying so (a wider one is fine)', () => {
  for (const key of both) {
    const b = base.settings[key], n = now.settings[key];
    if (b.type !== 'number' || n.type !== 'number') continue;
    const lower = b.max == null ? n.max != null : (n.max != null && n.max < b.max);
    const higher = b.min == null ? n.min != null : (n.min != null && n.min > b.min);
    if (!lower && !higher) continue;
    const c = changes.ranges[key];
    assert.ok(said(c), `"${key}" may now go only from ${n.min} to ${n.max} (was ${b.min} to ${b.max}): say it in changes.json (ranges.${key})`);
    assert.ok(same(c.from, [b.min, b.max]) && same(c.to, [n.min, n.max]), `changes.json's ranges.${key} does not match the code`);
  }
});

test('no choice is taken away from a setting', () => {
  for (const key of both) {
    const gone = base.settings[key].options.filter((v) => !now.settings[key].options.some((o) => same(o, v)));
    if (!gone.length) continue;
    const c = changes.options[key];
    assert.ok(said(c) && same(c.removed, gone), `"${key}" no longer offers ${JSON.stringify(gone)}: say it in changes.json (options.${key}: {removed, why})`);
  }
});

test('no value is made riskier to choose (one more click, or a typed word, where there was none)', () => {
  for (const key of both) {
    for (const [v, r] of Object.entries(base.settings[key].risks)) {
      const nr = now.settings[key].risks[v];
      if (!nr || RANK[nr] <= RANK[r]) continue;
      const c = changes.risks[key] && changes.risks[key][v];
      assert.ok(said(c) && c.from === r && c.to === nr, `choosing ${v} for "${key}" is now "${nr}" (was "${r}"): say it in changes.json (risks.${key})`);
    }
  }
});

test('every new setting is said in changes.json and in the notes; a new limit or protection ships switched off', () => {
  const added = Object.keys(now.settings).filter((k) => !base.settings[k]);
  for (const key of added) {
    const s = now.settings[key], c = changes.added[key];
    assert.ok(said(c), `new setting "${key}": say it in changes.json (added.${key}: {why, kind})`);
    assert.equal(c.kind, s.kind, `changes.json's added.${key} says kind "${c.kind}", the code "${s.kind}"`);
    if ((s.kind === 'limit' || s.kind === 'protection') && 'wasFixed' in c) {
      // a limit that was already fixed in the code, now a setting: its default must be the value it always had (6.5.2)
      assert.ok(same(s.default, c.wasFixed), `"${key}" was fixed at ${JSON.stringify(c.wasFixed)} in the code: as a setting it must ship with that value, not ${JSON.stringify(s.default)}`);
    } else if (s.kind === 'limit' || s.kind === 'protection') {
      assert.ok('offValue' in c, `new ${s.kind} "${key}": say in changes.json which value means off (added.${key}.offValue)`);
      assert.ok(same(s.default, c.offValue), `new ${s.kind} "${key}" must ship switched off (${JSON.stringify(c.offValue)}), not ${JSON.stringify(s.default)}: the owner decides`);
    }
    assert.ok(readme.includes(s.label) || readme.includes('`' + key + '`'), `new setting "${key}" ("${s.label}") is not in the version notes (README.md)`);
  }
  for (const key of Object.keys(changes.added)) assert.ok(added.includes(key), `changes.json lists "${key}" as new, but the baseline already had it (or the code has no such setting)`);
});

test('no LEGO piece, self-test or page control is taken away', () => {
  const gone = (list, have) => list.filter((x) => !have.includes(x));
  for (const id of gone(base.pieces, now.pieces)) { const c = changes.pieces[id]; assert.ok(said(c) && now.pieces.includes(c.replacedBy), `the piece ${id} is gone: say what replaces it (pieces.${id})`); }
  for (const id of gone(base.tests, now.tests)) { const c = changes.tests[id]; assert.ok(said(c) && now.tests.includes(c.replacedBy), `the self-test "${id}" is gone: say what replaces it (tests.${id})`); }
  for (const [page, ids] of Object.entries(base.controls)) {
    for (const id of gone(ids, now.controls[page] || [])) {
      const c = changes.controls[page + '#' + id];
      assert.ok(said(c), `${page} lost #${id}: say what replaces it and why (controls["${page}#${id}"])`);
    }
  }
});

test('what changed since the baseline, in words', () => {
  const added = Object.keys(now.settings).filter((k) => !base.settings[k]);
  const pieces = now.pieces.filter((x) => !base.pieces.includes(x)), tests = now.tests.filter((x) => !base.tests.includes(x));
  const controls = Object.entries(now.controls).reduce((n, [p, ids]) => n + ids.filter((i) => !(base.controls[p] || []).includes(i)).length, 0);
  const said = `compared with ${base.version}: ${Object.keys(base.settings).length - both.length} settings taken away, ` +
    `${both.filter((k) => !same(base.settings[k].default, now.settings[k].default)).length} defaults changed, ` +
    `${added.length} settings added (${added.join(', ') || 'none'}), ${pieces.length} pieces added, ${tests.length} self-tests added, ${controls} page controls added`;
  console.log('# promises: ' + said);
  assert.ok(said.length > 0);
});
