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

test('schedule.js never gives an old id to a new schedule and forgets a removed watch', async () => {
  const old = globalThis.chrome;
  const store = {};
  globalThis.chrome = { storage: { local: {
    get: async (k) => (typeof k === 'string' ? (k in store ? { [k]: store[k] } : {}) : Object.assign({}, store)),
    set: async (o) => { Object.assign(store, JSON.parse(JSON.stringify(o))); },
    remove: async (k) => { for (const x of [].concat(k)) delete store[x]; },
  } } };
  try {
    const a = await SC.addSchedule({ kind: 'watch', name: 'a', url: 'https://example.test/', when: { every: 60 } });
    const b = await SC.addSchedule({ kind: 'task', name: 'b', text: 'x', when: { every: 60 } });
    assert.deepEqual([a.id, b.id], ['S-001', 'S-002']);
    store['watch:' + a.id] = { text: 'old page', at: 'then' };
    store['watch:S-777'] = { text: 'someone else', at: 'then' };
    await SC.removeSchedule(a.id);
    await SC.removeSchedule(b.id);
    assert.equal(('watch:' + a.id) in store, false, 'the removed watch forgets its page snapshot');
    assert.ok('watch:S-777' in store, 'other snapshots stay');
    const c = await SC.addSchedule({ kind: 'watch', name: 'c', url: 'https://example.test/', when: { every: 60 } });
    assert.equal(c.id, 'S-003', 'ids are never used twice, even after removals');
    assert.deepEqual((await SC.loadSchedules()).map((x) => x.id), ['S-003']);
    store[SC.KEY].push({ id: 'S-041', kind: 'task', name: 'imported' });
    assert.equal((await SC.addSchedule({ kind: 'task', name: 'd', text: 'y', when: { every: 5 } })).id, 'S-042', 'a higher id already in the list still wins');
  } finally {
    if (old === undefined) delete globalThis.chrome; else globalThis.chrome = old;
  }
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

// ------------------------------------------------------------------ 5.2: the spider on the page (lib/crawler.js)
test('5.2 page spider: walks take a bounded time, a longer walk is never quicker, and Spider never waits past the longest', async () => {
  const { spiderCrawler } = await import('../extension/lib/crawler.js');
  const L = spiderCrawler('lib');
  assert.equal(spiderCrawler('look'), null, 'no page here: nothing happens');
  for (const sp of ['quick', 'normal', 'show']) {
    let prev = 0;
    for (const d of [5, 40, 120, 300, 600, 1200, 3000]) {
      const ms = L.walkMs(d, sp);
      assert.ok(ms >= L.SPEED[sp].min && ms <= L.SPEED[sp].max, `${sp} ${d}px -> ${ms}`);
      assert.ok(ms >= prev, 'a longer walk is never quicker');
      prev = ms;
      assert.ok(L.walkMs(d, sp, Math.PI) <= L.longestWalk(sp), 'even with a turn on the spot first');
    }
    assert.ok(L.strikeMs(sp) > 0 && L.strikeMs(sp) < 200, 'Spider clicks within a fifth of a second of the tap');
  }
  assert.equal(L.walkMs(0, 'normal'), 0, 'already there: no walk');
  assert.ok(L.longestWalk('quick') < L.longestWalk('normal') && L.longestWalk('normal') < L.longestWalk('show'));
  assert.ok(L.longestWalk('show') < 2000, 'Spider waits under 2 seconds for any walk');
  assert.equal(L.walkMs(300, 'no such speed'), L.walkMs(300, 'normal'));
});

test('5.2 page spider: eight legs in two alternating groups; each knee bends its own way and keeps its length', async () => {
  const { spiderCrawler } = await import('../extension/lib/crawler.js');
  const L = spiderCrawler('lib');
  assert.equal(L.LEGS.length, 8);
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) assert.equal(L.LEGS.filter((g) => g.side === side && g.i === i).length, 1);
  // L1 R2 L3 R4 step together, then R1 L2 R3 L4: two legs a side in each group, never two neighbours on one side
  for (const grp of [0, 1]) {
    const g = L.LEGS.filter((x) => x.group === grp);
    assert.equal(g.length, 4);
    assert.equal(g.filter((x) => x.side < 0).length, 2);
    for (const a of g) for (const b of g) if (a !== b && a.side === b.side) assert.ok(Math.abs(a.i - b.i) >= 2);
  }
  for (const leg of L.LEGS) {
    const hip = { x: leg.hip.x * 22, y: leg.hip.y * 22 }, home = { x: leg.home.x * 22, y: leg.home.y * 22 }, l1 = leg.l1 * 22, l2 = leg.l2 * 22;
    for (const k of [0.55, 0.75, 0.95]) for (const da of [-0.3, 0, 0.3]) {
      const ang = Math.atan2(home.y - hip.y, home.x - hip.x) + da, reach = (l1 + l2) * k;
      const foot = { x: hip.x + Math.cos(ang) * reach, y: hip.y + Math.sin(ang) * reach };
      const kn = L.knee(hip, foot, l1, l2, leg.bend.x, leg.bend.y);
      assert.ok(Math.abs(Math.hypot(kn.x - hip.x, kn.y - hip.y) - l1) < 1e-6, 'the upper leg keeps its length');
      assert.ok(Math.abs(Math.hypot(foot.x - kn.x, foot.y - kn.y) - l2) < 1e-6, 'the lower leg keeps its length');
      const side = (foot.x - hip.x) * (kn.y - hip.y) - (foot.y - hip.y) * (kn.x - hip.x);
      const want = (foot.x - hip.x) * leg.bend.y - (foot.y - hip.y) * leg.bend.x;
      assert.ok(Math.abs(want) < 1e-9 || Math.sign(side) === Math.sign(want), `the knee of leg ${leg.side},${leg.i} flipped`);
    }
  }
});

test('5.2 page spider: it stops just off what Spider uses, never on it or on the thing next to it, and always on the screen', async () => {
  const { spiderCrawler } = await import('../extension/lib/crawler.js');
  const L = spiderCrawler('lib'), s = 22, view = { w: 1280, h: 720 };
  const inside = (p, T, b) => Math.abs(p.x - T.x) <= b.w / 2 && Math.abs(p.y - T.y) <= b.h / 2;
  const T = { x: 400, y: 300 }, btn = { w: 90, h: 30 };
  // a button in a row: above or below it, on the side it comes from, near enough for its front legs to reach the middle
  const fromBelow = L.standAt(T, btn, { x: 700, y: 600 }, s, view, 'click');
  const fromAbove = L.standAt(T, btn, { x: 100, y: 50 }, s, view, 'click');
  assert.ok(fromBelow.y > T.y + btn.h / 2 && fromBelow.x === T.x, JSON.stringify(fromBelow));
  assert.ok(fromAbove.y < T.y - btn.h / 2, JSON.stringify(fromAbove));
  for (const p of [fromBelow, fromAbove]) { assert.ok(!inside(p, T, btn)); assert.ok(Math.hypot(p.x - T.x, p.y - T.y) < 2.5 * s); }
  // a link in a list, with another link right below it: it stands where nothing else is
  const busy = (p) => p.x > 340 && p.x < 460 && p.y > 318 && p.y < 360;
  const inList = L.standAt(T, btn, { x: 700, y: 600 }, s, view, 'click', busy);
  assert.ok(!busy(inList) && !inside(inList, T, btn), JSON.stringify(inList));
  // at the top of the screen there is no room above: below
  const nav = L.standAt({ x: 300, y: 14 }, { w: 60, h: 18 }, { x: 300, y: 5 }, s, view, 'click');
  assert.ok(nav.y > 23, JSON.stringify(nav));
  // a tall thing: beside it
  const tall = L.standAt(T, { w: 24, h: 120 }, { x: 900, y: 300 }, s, view, 'click');
  assert.ok(tall.x > T.x + 12 && tall.y === T.y, JSON.stringify(tall));
  // waiting for you: a little further back than for a click, so its waving legs stay off the thing
  const ask = L.standAt(T, btn, { x: 700, y: 600 }, s, view, 'ask');
  assert.ok(Math.abs(ask.y - T.y) > Math.abs(fromBelow.y - T.y));
  // in a corner: still on the screen
  const corner = L.standAt({ x: 5, y: 715 }, { w: 30, h: 10 }, { x: 600, y: 300 }, s, view, 'click');
  assert.ok(corner.x >= 0 && corner.x <= view.w && corner.y >= 0 && corner.y <= view.h, JSON.stringify(corner));
});

test('6.0 page spider: leaps only far away, never longer than the longest walk; keys get short names', async () => {
  const { spiderCrawler } = await import('../extension/lib/crawler.js');
  const L = spiderCrawler('lib');
  for (const sp of ['quick', 'normal', 'show']) {
    let prev = 0;
    for (const d of [200, 300, 600, 1200, 3000, 9000]) {
      const ms = L.leapMs(d, sp);
      assert.ok(ms >= L.SPEED[sp].min && ms <= L.SPEED[sp].max, `${sp} leap ${d}px -> ${ms}`);
      assert.ok(ms <= L.longestWalk(sp), 'Spider never waits longer for a leap than for the longest walk');
      assert.ok(ms >= prev, 'a longer leap is never quicker');
      prev = ms;
    }
  }
  // past about a third of the screen (and never for a short hop)
  assert.equal(L.leapsAt(22, { w: 1280, h: 800 }), 0.38 * 800);
  assert.equal(L.leapsAt(22, { w: 300, h: 200 }), 9 * 22, 'on a small screen: still not for a short hop');
  assert.equal(L.keyLabel('Enter'), '⏎ Enter');
  assert.equal(L.keyLabel('Escape'), 'Esc');
  assert.equal(L.keyLabel(' '), 'Space');
  assert.equal(L.keyLabel('a'), 'A');
  assert.equal(L.keyLabel('Control+A'), 'Ctrl+A');
  assert.equal(L.keyLabel('Shift+Tab'), 'Shift+Tab');
  assert.equal(L.keyLabel(''), '');
  assert.equal(L.keyLabel(null), '');
  assert.ok(L.keyLabel('x'.repeat(80)).length <= 18, 'a bubble stays small');
});

test('engine bricks: no brick replaces a method of another brick or of the Engine class itself', async () => {
  // 5.2 found this the hard way: the page spider's crawl() replaced "Read a site"'s crawl(), because
  // Object.assign lets the last brick win without a word. Every brick's method names must be its own.
  const lib = path.join(ROOT, 'extension', 'lib');
  const src = fs.readFileSync(path.join(lib, 'engine.js'), 'utf8');
  const mix = src.match(/Object\.assign\(Engine\.prototype,\s*([^)]*)\)/);
  assert.ok(mix, 'engine.js mixes its bricks into Engine.prototype');
  const wanted = mix[1].split(',').map((s) => s.trim()).filter(Boolean);
  const bricks = {};
  for (const f of fs.readdirSync(lib).filter((n) => /^engine-.+\.js$/.test(n))) {
    const m = await import(path.join(lib, f));
    for (const [name, v] of Object.entries(m)) if (wanted.includes(name) && v && typeof v === 'object') bricks[name] = { file: f, keys: Object.keys(v) };
  }
  assert.deepEqual(Object.keys(bricks).sort(), [...wanted].sort(), 'every brick named in engine.js was found in an engine-*.js file');
  const body = src.slice(src.indexOf('export class Engine {'), src.indexOf('\nObject.assign(Engine.prototype'));
  const own = new Set([...body.matchAll(/^ {2}(?:async |static |get |set )?(\w+)\s*\([^)]*\)\s*\{/gm)].map((m) => m[1]).filter((n) => n !== 'constructor'));
  assert.ok(own.size > 20 && own.has('runAgent') && own.has('act'), 'the Engine class\'s own methods were read');
  const where = {};
  for (const [name, b] of Object.entries(bricks)) {
    for (const k of b.keys) {
      assert.ok(!own.has(k), `${name} (${b.file}) replaces Engine.${k}, which is written in engine.js`);
      assert.ok(!where[k], `${name} (${b.file}) and ${where[k]} both have ${k}: the later one silently replaces the other`);
      where[k] = `${name} (${b.file})`;
    }
  }
});

// 6.0: every window Spider opens fits the screen (Chrome refuses one less than half on it).
import * as SW from '../extension/lib/engine-swarm.js';

test('6.0: a window box is cut to the screen and moved onto it', () => {
  const scr = { availWidth: 1366, availHeight: 728, availLeft: 0, availTop: 0 };
  assert.deepEqual(U.fitWindow({ left: 100, top: 50, width: 520, height: 600 }, scr), { left: 100, top: 50, width: 520, height: 600 });
  assert.deepEqual(U.fitWindow({ left: 1200, top: 40, width: 520, height: 760 }, scr), { left: 846, top: 0, width: 520, height: 728 });
  assert.deepEqual(U.fitWindow({ width: 440, height: 860 }, { availWidth: 400, availHeight: 300 }), { left: 0, top: 0, width: 400, height: 300 });
  // a second screen to the right of the first: its own corner
  assert.deepEqual(U.fitWindow({ left: 3000, top: 900, width: 520, height: 760 }, { availWidth: 1280, availHeight: 984, availLeft: 1920, availTop: 0 }),
    { left: 2680, top: 224, width: 520, height: 760 });
});

test('6.0: swarm windows: every one wholly on the screen, 1 to 16 at once, small and scaled screens too', () => {
  const screens = [
    { availWidth: 1920, availHeight: 1040 },                        // a big screen
    { availWidth: 1366, availHeight: 728 },                         // the HP at 100%
    { availWidth: 1093, availHeight: 582 },                         // the HP at 125%
    { availWidth: 910, availHeight: 485 },                          // the HP at 150%
    { availWidth: 400, availHeight: 300 },                          // tiny (the 6.0 demo recording found this)
    { availWidth: 1280, availHeight: 984, availLeft: 1920, availTop: 24 },   // a second screen
  ];
  for (const s of screens) {
    const L = s.availLeft || 0, T = s.availTop || 0;
    for (const reserve of [0, 416, 520]) {
      for (let n = 1; n <= 16; n++) {
        for (let i = 0; i < n; i++) {
          const b = SW.tileFor(i, n, s, reserve);
          const where = `${s.availWidth}x${s.availHeight} reserve ${reserve}, window ${i + 1} of ${n}: ${JSON.stringify(b)}`;
          assert.ok(b.left >= L && b.top >= T, where);
          assert.ok(b.left + b.width <= L + s.availWidth && b.top + b.height <= T + s.availHeight, where);
          assert.ok(b.width >= Math.min(420, s.availWidth) && b.height >= Math.min(360, s.availHeight), where);
        }
      }
    }
  }
  // on a big screen up to 4 tile without overlapping, left of the panel's strip
  const big = { availWidth: 1920, availHeight: 1040 };
  const four = [0, 1, 2, 3].map((i) => SW.tileFor(i, 4, big, 416));
  assert.deepEqual(four, [{ left: 0, top: 0, width: 752, height: 520 }, { left: 752, top: 0, width: 752, height: 520 },
    { left: 0, top: 520, width: 752, height: 520 }, { left: 752, top: 520, width: 752, height: 520 }]);
});

test('6.0: a screen that still refuses the box gets the window anyway; other errors are said', async () => {
  const was = globalThis.chrome;
  const calls = [];
  try {
    globalThis.chrome = { windows: { create: async (o) => {
      calls.push(o);
      if (o.width != null) throw new Error('Invalid value for bounds. Bounds must be at least 50% within visible screen space.');
      return { id: 7, tabs: [{ id: 70 }] };
    } } };
    const w = await U.createWindow({ url: 'about:blank', type: 'popup', focused: false, left: 10, top: 10, width: 520, height: 760 });
    assert.equal(w.id, 7);
    assert.deepEqual(calls[1], { url: 'about:blank', type: 'popup', focused: false }, 'the second try leaves the size and place to Chrome');
    globalThis.chrome = { windows: { create: async () => { throw new Error('No current window'); } } };
    await assert.rejects(U.createWindow({ url: 'about:blank', width: 100 }), /No current window/);
  } finally {
    globalThis.chrome = was;
  }
});

test('6.0: swarm tasks are one per line; the board counts what is done, waiting, queued and working', () => {
  assert.deepEqual(SW.swarmTasks('- open a.com\n\n# a note\n2. click Buy\n  * wait 3 seconds  \n'), ['open a.com', 'click Buy', 'wait 3 seconds']);
  assert.deepEqual(SW.swarmTasks('a\nb\nc', 2), ['a', 'b']);
  assert.deepEqual(SW.swarmCounts([{ status: 'DONE' }, { status: 'FAILED' }, { state: 'waiting' }, { state: 'queued' }, { state: 'thinking' }]),
    { total: 5, done: 2, waiting: 1, queued: 1, paused: 0, working: 1 });
  // 6.6.2: a task paused on its own is counted as paused, from the moment it is asked (held) until it carries on
  assert.deepEqual(SW.swarmCounts([{ state: 'paused', held: true }, { state: 'thinking', held: true }, { state: 'thinking' }, { state: 'waiting', held: true }, { status: 'DONE', held: true }]),
    { total: 5, done: 1, waiting: 1, queued: 0, paused: 2, working: 1 });
});

test('6.6: a swarm row and its end say each title once', () => {
  assert.equal(U.saidOnce('Stopped by you', 'stopped by you (the other tasks carried on)'), 'Stopped by you (the other tasks carried on)');
  assert.equal(U.saidOnce('Stopped by you', 'stopped by you before it started (the other tasks carried on)'),
    'Stopped by you before it started (the other tasks carried on)');
  assert.equal(U.saidOnce('Done', 'Done by Spider\'s own brain (no AI): Waited.'), 'Done by Spider\'s own brain (no AI): Waited.');
  assert.equal(U.saidOnce('Stopped', 'stopped by you'), 'Stopped by you');
  // a different word that only starts the same, or other words, keep the title in front
  assert.equal(U.saidOnce('Done', 'Donegal opened'), 'Done: Donegal opened');
  assert.equal(U.saidOnce('Problem', 'the page did not load'), 'Problem: the page did not load');
  assert.equal(U.saidOnce('Stopped', 'not started'), 'Stopped: not started');
  assert.equal(U.saidOnce('Done', ''), 'Done');
  assert.equal(U.saidOnce('', 'words'), 'words');
});
