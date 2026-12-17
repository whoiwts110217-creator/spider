// test_js_units.mjs -- fast Node ESM unit tests for Spider 3.0 core JS modules.
//   node --test tests/test_js_units.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.dirname(HERE);

import * as B from '../extension/lib/brain.js';
import * as SK from '../extension/lib/skills.js';
import * as SP from '../extension/lib/spin.js';
import * as SC from '../extension/lib/schedule.js';
import * as U from '../extension/lib/util.js';
import * as SL from '../extension/lib/silk.js';
import { keyName, parseKeyCombo } from '../extension/lib/tab.js';
import { parseSilk, buildGraph } from '../extension/lib/graph.js';

test('site/spin.js is byte-for-byte identical to extension/lib/spin.js', () => {
  const a = fs.readFileSync(path.join(ROOT, 'extension', 'lib', 'spin.js'));
  const b = fs.readFileSync(path.join(ROOT, 'site', 'spin.js'));
  assert.equal(Buffer.compare(a, b), 0, 'site/spin.js drifted from extension/lib/spin.js');
});

test('brain.js repairs broken LLM JSON (trailing comma & multi-line raw string)', () => {
  const trailing = '```json\n{"action":"click","id":12,"why":"open menu",}\n```';
  const a1 = B.parseAction(trailing);
  assert.equal(a1.action, 'click');
  assert.equal(a1.id, 12);

  const multilinePy = '```json\n{"action":"python","name":"calc","code":"x = 1\nprint(x + 2)","expect":"3"}\n```';
  const a2 = B.parseAction(multilinePy);
  assert.equal(a2.action, 'python');
  assert.equal(a2.code, 'x = 1\nprint(x + 2)');
  assert.equal(a2.expect, '3');
});

test('brain.js supports hover, double_click, right_click and preserves safety classification', () => {
  assert.equal(B.parseAction('{"action":"mouseover","id":4}').action, 'hover');
  assert.equal(B.parseAction('{"action":"dblclick","id":5}').action, 'double_click');
  assert.equal(B.parseAction('{"action":"context_menu","id":6}').action, 'right_click');

  assert.equal(B.classify({ action: 'hover', id: 4 }, { label: 'Delete account', role: 'button' }), 'auto');
  assert.equal(B.classify({ action: 'double_click', id: 5 }, { label: 'Open folder', role: 'button' }), 'confirm');
  assert.equal(B.classify({ action: 'double_click', id: 5 }, { label: 'Delete item', role: 'button' }), 'risky');
  assert.equal(B.classify({ action: 'right_click', id: 6 }, { label: 'Buy now', role: 'button' }), 'risky');
  assert.equal(B.classify({ action: 'key', key: 'Ctrl+A' }), 'confirm');
  assert.equal(B.classify({ action: 'key', key: 'Ctrl+Enter' }), 'risky');
  assert.equal(B.classify({ action: 'key', key: 'Alt+F4' }), 'risky');
  assert.equal(B.classify({ action: 'type', text: 'secret', id: 1 }, { label: 'Password', role: 'password' }), 'blocked');
  assert.equal(B.classify({ action: 'python', code: 'print(1)' }), 'risky');

  assert.match(B.describe({ action: 'hover', id: 4 }, { role: 'button', label: 'Menu' }), /Hover over \[4\] button "Menu"/);
  assert.match(B.describe({ action: 'double_click', id: 5 }, { role: 'link', label: 'Doc' }), /Double-click \[5\] link "Doc"/);
  assert.match(B.describe({ action: 'right_click', id: 6 }, { role: 'button', label: 'Row' }), /Right-click \[6\] button "Row"/);
});

test('brain.js stemmed crosscheck detects agreement across word forms', () => {
  const cc = B.crosscheck({
    A: 'YouTube monetization requires thousand subscribers and watch hours consistently.',
    B: 'Monetizing on YouTube requires thousand subscribers and consistent watch hours.',
  });
  assert.ok(cc.score >= 70, `expected high agreement score, got ${cc.score}`);
  assert.ok(cc.agreed.length >= 1, 'expected at least 1 agreed sentence');
});

test('tab.js parses single keys, function keys, and modifier chords', () => {
  assert.equal(keyName('esc'), 'Escape');
  assert.equal(keyName('f5'), 'F5');
  assert.equal(keyName('pgdn'), 'PageDown');

  const ca = parseKeyCombo('Ctrl+A');
  assert.deepEqual(ca, { key: 'a', code: 'KeyA', vk: 65, text: '', modifiers: 2 });

  const st = parseKeyCombo('Shift+Tab');
  assert.deepEqual(st, { key: 'Tab', code: 'Tab', vk: 9, text: '', modifiers: 8 });

  const ce = parseKeyCombo('Ctrl+Enter');
  assert.deepEqual(ce, { key: 'Enter', code: 'Enter', vk: 13, text: '', modifiers: 2 });

  const f12 = parseKeyCombo('F12');
  assert.deepEqual(f12, { key: 'F12', code: 'F12', vk: 123, text: '', modifiers: 0 });

  assert.equal(parseKeyCombo('NotAKey'), null);
});

test('skills.js fixes select/scroll stepWords and includes drag/double_click/right_click in REPLAYABLE', () => {
  assert.equal(SK.replayable('drag'), true);
  assert.equal(SK.replayable('double_click'), true);
  assert.equal(SK.replayable('right_click'), true);

  const s1 = SK.stepWords({ action: { action: 'select', option: 'Michigan' }, target: { label: 'State', role: 'select' } });
  assert.equal(s1, 'Choose "Michigan" in "State" (select)');

  const s2 = SK.stepWords({ action: { action: 'scroll', direction: 'up' }, target: null });
  assert.equal(s2, 'Scroll up');

  const s3 = SK.stepWords({ action: { action: 'drag', dx: 200, dy: 0 }, target: { label: 'Sphere', role: 'canvas' } });
  assert.equal(s3, 'Drag "Sphere" (canvas) by 200, 0px');
});

test('skills.js guessing swaps and closest control matching work accurately', () => {
  const sw = SK.taskSwaps('buy blue widget from shop', 'buy red widget from shop');
  assert.deepEqual(sw.swaps, [['blue', 'red']]);
  assert.ok(sw.share >= 0.75);
  assert.equal(SK.swapText('Search Blue Widget', sw.swaps), 'Search Red Widget');

  const pick = SK.closest('Blue widget', [
    { id: 1, label: 'Blue widget (new)' },
    { id: 2, label: 'Contact us' },
  ]);
  assert.ok(pick && pick.item.id === 1);
});

test('spin.js tracks turns deterministically from the clock', () => {
  const s0 = SP.change(SP.SPIN_DEFAULT, { on: true, rpm: 60, target: 5, dir: 1 }, 'test', 1000);
  assert.equal(SP.turnsDone(s0, 1000), 0);
  assert.equal(SP.turnsDone(s0, 3500), 2.5);
  assert.equal(SP.finished(s0, 5999), false);
  assert.equal(SP.finished(s0, 6000), true);
  assert.match(SP.describeSpin(s0, 3500), /Spinning right, 60 turns a minute: 2 of 5 turns\./);
});

test('silk.js verifyText validates valid hash-chained ledgers and catches tampering', async () => {
  const ts = U.nowIso();
  const h1 = await U.sha256hex(['1', ts, 'SPIDER', 'NOTE', 'hello world', SL.GENESIS].join('|'));
  const h2 = await U.sha256hex(['2', ts, 'KEEPER', 'DECISION', 'ALLOW', h1].join('|'));
  const text = `SILK|1|${ts}|SPIDER|NOTE|hello world|${SL.GENESIS}|${h1}\nSILK|2|${ts}|KEEPER|DECISION|ALLOW|${h1}|${h2}\n`;

  const ok = await SL.verifyText(text);
  assert.equal(ok.ok, true);
  assert.equal(ok.count, 2);

  const bad = await SL.verifyText(text.replace('ALLOW', 'SKIP'));
  assert.equal(bad.ok, false);
  assert.equal(bad.at, 2);
});

test('schedule.js computes next runs and line diffs', () => {
  const now = Date.parse('2026-11-26T10:00:00Z');
  assert.equal(SC.nextRun({ every: 30 }, now), now + 30 * 60000);
  const diff = SC.diffLines('Price: $10\nIn stock', 'Price: $12\nIn stock');
  assert.deepEqual(diff, { added: ['Price: $12'], removed: ['Price: $10'] });
});

test('graph.js parses silk tasks and builds connected graph', () => {
  const entries = [
    { seq: 1, timestamp: '2026-11-26T10:00:00-05:00', actor: 'SPIDER', kind: 'INTENT', summary: 'TASK T-0001 START mode=do brain=chatgpt project=Caveman_Focus :: Find pricing' },
    { seq: 2, timestamp: '2026-11-26T10:00:10-05:00', actor: 'SPIDER', kind: 'RESULT', summary: 'TASK T-0001 DONE :: $19/mo' },
  ];
  const parsed = parseSilk(entries);
  assert.equal(parsed.tasks.length, 1);
  assert.equal(parsed.tasks[0].status, 'DONE');
  const g = buildGraph({ entries, settings: { project: 'Caveman Focus', ais: ['chatgpt'] } });
  assert.ok(g.nodes.some((n) => n.id === 'task:T-0001'));
  assert.ok(g.edges.some((e) => e.b === 'task:T-0001'));
});


test('Silk storage lifecycle: commit, abort, closed connection and verified recovery', async () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const rows = [];
  let db, write, failNextRead = false;
  const makeDb = () => ({
    close() {},
    transaction(_store, mode) {
      if (failNextRead) {
        failNextRead = false;
        throw new DOMException('The database connection is closing.', 'InvalidStateError');
      }
      const tx = {
        objectStore() {
          return {
            getAll() {
              const req = { result: rows.slice() };
              queueMicrotask(() => req.onsuccess());
              return req;
            },
            openCursor() {
              const req = { result: rows.length ? { value: rows.at(-1) } : null };
              queueMicrotask(() => req.onsuccess());
              return req;
            },
            add(rec) {
              assert.equal(mode, 'readwrite');
              write = {
                complete() { rows.push(rec); tx.oncomplete(); },
                abort() { tx.error = new DOMException('write aborted', 'AbortError'); tx.onabort(); }
              };
              return {};
            }
          };
        }
      };
      return tx;
    }
  });
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: {
    open() {
      db = makeDb();
      const req = { result: db };
      queueMicrotask(() => req.onsuccess());
      return req;
    }
  }});
  const untilWrite = async () => {
    for (let i = 0; i < 100 && !write; i++) await new Promise(r => setTimeout(r, 1));
    assert.ok(write, 'write transaction was created');
  };
  try {
    const silk = new SL.Silk();
    assert.equal((await silk.init()).ok, true);
    const first = silk.append('SPIDER', 'NOTE', 'committed');
    await untilWrite();
    assert.equal(silk.count, 0, 'request must not advance the ledger before commit');
    write.complete();
    await first;
    assert.equal(silk.count, 1);
    const head = silk.last;
    write = null;
    const second = silk.append('SPIDER', 'NOTE', 'aborted');
    const rejected = assert.rejects(second, /UNAVAILABLE/);
    await untilWrite();
    write.abort();
    await rejected;
    assert.equal(silk.count, 1);
    assert.equal(silk.last, head);
    await assert.rejects(silk.append('SPIDER', 'NOTE', 'must not replay'), /UNAVAILABLE/);
    assert.equal((await silk.verify()).ok, true);
    assert.equal(silk.count, 1);
    db.onclose();
    await assert.rejects(silk.append('SPIDER', 'NOTE', 'closed'), /UNAVAILABLE/);
    assert.equal((await silk.verify()).ok, true);
    failNextRead = true;
    await assert.rejects(silk.append('SPIDER', 'NOTE', 'closing'), /UNAVAILABLE/);
    assert.equal((await silk.verify()).ok, true);
    db.onversionchange();
    rows.length = 0;
    assert.equal((await silk.verify()).ok, false, 'missing known head must not be accepted');
    assert.match(silk.broken, /previously verified ledger head/);
    assert.equal(silk.count, 1);
  } finally {
    if (old) Object.defineProperty(globalThis, 'indexedDB', old);
    else delete globalThis.indexedDB;
  }
});

test('debug trail: one Spider page saving never wipes what another page saved', async () => {
  // The panel, the Settings page and the Debug page each keep their own events and save
  // them under one key. A Settings change must not erase the panel's trail (after a crash
  // it is the only record of what happened).
  const store = {};
  const old = globalThis.chrome, oldBC = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = class { postMessage() {} close() {} };   // a real one keeps Node running
  globalThis.chrome = { storage: { local: {
    get: async (k) => ({ [k]: store[k] && JSON.parse(JSON.stringify(store[k])) }),
    set: async (o) => { Object.assign(store, JSON.parse(JSON.stringify(o))); } } } };
  try {
    const panel = await import('../extension/lib/debug.js?page=panel');
    const page = await import('../extension/lib/debug.js?page=settings');
    for (const m of [panel, page]) m.configure({ logLevel: 'normal', debugKeep: 2000 });
    for (let i = 0; i < 5; i++) panel.debug('engine', 'step', { i }, 1);
    await panel.saveTrailNow();
    page.debug('settings', 'change', { key: 'logLevel' }, 1);
    await page.saveTrailNow();
    panel.debug('engine', 'step', { i: 5 }, 1);
    await panel.saveTrailNow();                          // the panel saves again: the Settings event stays too
    const saved = await page.savedTrail();
    assert.equal(saved.filter((e) => e.source === 'engine').length, 6);
    assert.equal(saved.filter((e) => e.source === 'settings').length, 1);
    assert.ok(saved.every((e, i) => i === 0 || saved[i - 1].at <= e.at), 'oldest first');
    await page.clearTrail();
    assert.deepEqual(await panel.savedTrail(), []);
  } finally {
    if (old === undefined) delete globalThis.chrome; else globalThis.chrome = old;
    globalThis.BroadcastChannel = oldBC;
  }
});

test('read a site: "this site only" means the same origin, not a look-alike address', async () => {
  const { sameOrigin } = await import('../extension/lib/engine-research.js');
  assert.equal(sameOrigin('https://example.com/about', 'https://example.com'), true);
  assert.equal(sameOrigin('https://example.com.other.net/', 'https://example.com'), false);   // starts the same, another site
  assert.equal(sameOrigin('https://example.com:8443/', 'https://example.com'), false);
  assert.equal(sameOrigin('javascript:alert(1)', 'https://example.com'), false);
});
