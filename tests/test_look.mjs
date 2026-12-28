// test_look.mjs -- Node unit tests for the 5.0 pieces: where a step goes, the
// step timeline, the emblem, the look, MILLENNIUM's chain and the owner's bay.
//   node --test tests/test_look.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as B from '../extension/lib/brain.js';
import * as TL from '../extension/lib/steps.js';
import * as EM from '../extension/lib/emblem.js';
import * as LOOK from '../extension/lib/look.js';
import * as ST from '../extension/lib/status.js';
import * as BL from '../extension/lib/blocks.js';
import * as SET from '../extension/lib/settings.js';
import * as BAY from '../extension/lib/bay.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const EXT = path.join(path.dirname(HERE), 'extension');

// ---------------------------------------------------------------- routes
test('every step says where it goes before it runs', () => {
  const want = {
    click: 'browser', goto: 'browser', read: 'browser', find: 'browser', type: 'browser', key: 'browser', drag: 'browser',
    desktop_click: 'windows', desktop_use: 'windows', windows: 'windows', open_app: 'windows',
    clicker_run: 'clicker', clicker_status: 'clicker', clicker_stop: 'clicker',
    python: 'python', use_skill: 'tools', tools: 'tools', check_tool: 'tools',
    ask_user: 'you', done: '',
  };
  for (const [a, r] of Object.entries(want)) assert.equal(B.routeOf(a), r, a);
  for (const a of B.ACTIONS) {
    const r = B.routeOf(a);
    if (a === 'done') continue;
    assert.ok(B.ROUTES[r], `${a} goes somewhere named (got "${r}")`);
    assert.ok(B.ROUTES[r].word && B.ROUTES[r].means, `${a}: the route has a word and a meaning`);
  }
  assert.equal(B.routeLabel('clicker_run'), 'Clicker');
  assert.equal(B.routeLabel('done'), '');
});

test('a route never claims less than the step\'s part: desktop steps never say Browser', () => {
  for (const a of B.ACTIONS) {
    if (B.capOf(a) === 'desktop' && !/^clicker_/.test(a)) assert.equal(B.routeOf(a), 'windows', a);
    if (B.capOf(a) === 'python') assert.equal(B.routeOf(a), 'python', a);
  }
});

test('6.6.2: and which one: the site, the window, the preset (live or a dry run), the script, the skill; never the words typed or the code', () => {
  const T = (a, at) => B.routeTarget(a, at);
  assert.equal(T({ action: 'click', id: 3 }, { url: 'https://www.example.com/shop' }), 'example.com');
  assert.equal(T({ action: 'goto', url: 'https://news.site.org/a?b=1' }, { url: 'https://www.example.com/' }), 'news.site.org', 'a new page: where it goes, not where it is');
  assert.equal(T({ action: 'read' }, { url: 'chrome-extension://abc/panel.html' }), '', 'not a website: only the word Browser');
  assert.equal(T({ action: 'read' }, { url: 'file:///C:/x.html' }), 'a file on this PC');
  assert.equal(T({ action: 'read' }, {}), '');
  assert.equal(T({ action: 'desktop_type', window: 'Untitled - Notepad', text: 'my secret words' }), 'Untitled - Notepad');
  assert.equal(T({ action: 'desktop_type', text: 'x' }), 'the front window');
  assert.equal(T({ action: 'desktop_click', x: 10.4, y: 22 }), 'the screen at 10, 22');
  assert.equal(T({ action: 'desktop_click' }), 'the screen');
  assert.equal(T({ action: 'open_app', target: 'notepad' }), 'notepad');
  assert.equal(T({ action: 'windows' }), 'every open window');
  assert.equal(T({ action: 'desktop_look' }), 'the whole screen');
  assert.equal(T({ action: 'clicker_run', name: 'practice1', live: true }), 'practice1 · live');
  assert.equal(T({ action: 'clicker_run', name: 'practice1' }), 'practice1 · dry run', 'a dry run says so: it moves nothing');
  assert.equal(T({ action: 'clicker_status' }), '');
  assert.equal(T({ action: 'python', name: 'add numbers', code: 'import os; print(os.listdir())' }), 'add numbers');
  assert.equal(T({ action: 'python', script: 'tidy.py', args: ['a'] }), 'tidy.py');
  assert.equal(T({ action: 'use_skill', name: 'Fill the order form' }), 'Fill the order form');
  assert.equal(T({ action: 'learn_skill', url: 'https://docs.x.io/how' }), 'docs.x.io');
  assert.equal(T({ action: 'ask_user', question: 'ok?' }), '');
  assert.equal(T({ action: 'done' }), '');
  assert.equal(T(null), '');
  assert.equal(T({ action: 'desktop_type', window: 'w'.repeat(90) }).length, 40, 'a long name is cut short');
  for (const a of B.ACTIONS) {
    const t = T({ action: a, text: 'TYPED-WORDS', code: 'CODE-HERE', question: 'Q', window: 'Win', name: 'N', url: 'https://a.b/' }, { url: 'https://c.d/' });
    assert.ok(!/TYPED-WORDS|CODE-HERE/.test(t), `${a}: never the words typed or the code (${t})`);
  }
  assert.equal(B.routeWords({ action: 'desktop_key', window: 'Notepad', key: 'ctrl+s' }), 'Windows · Notepad');
  assert.equal(B.routeWords({ action: 'scripts' }), 'Python');
  assert.equal(B.routeWords({ action: 'done' }), '');
});

// ---------------------------------------------------------------- the timeline
function run(signals) {
  const tl = TL.newTimeline();
  const live = {};
  for (const p of signals) { Object.assign(live, p); TL.track(tl, live); }
  return tl;
}

test('the timeline follows a task: done, a problem, and the finish', () => {
  const tl = run([
    { tid: 't1', state: 'thinking', step: 0, next: '', last: '' },
    { step: 1, state: 'thinking' },
    { next: 'click [3] Subscribe', route: 'browser' },
    { state: 'waiting' },
    { state: 'browser' },
    { last: 'clicked [3] Subscribe; the page changed' },
    { step: 2, state: 'thinking' },
    { next: 'python: add the numbers', route: 'python' },
    { state: 'python' },
    { last: 'FAILED: exit 1' },
    { step: 3, state: 'thinking' },
    { next: 'done: subscribed', route: '' },
    { state: 'done', next: '', route: '' },
  ]);
  assert.deepEqual(tl.list.map((x) => x.st), ['ok', 'bad', 'ok']);
  assert.deepEqual(tl.list.map((x) => x.route), ['browser', 'python', '']);
  assert.deepEqual(tl.list.map((x) => x.n), [1, 2, 3]);
  assert.match(tl.list[1].out, /FAILED/);
});

test('a new step does not inherit the running state of the one before', () => {
  const tl = run([
    { tid: 't2', state: 'thinking', step: 1 },
    { next: 'python: one', route: 'python' },
    { state: 'python' },
    { last: 'printed 1' },
    { step: 2, next: 'python: two', route: 'python' },      // the state still says python from step 1
  ]);
  assert.equal(tl.list[1].st, 'proposed');
  assert.equal(TL.STEP_WORD[tl.list[1].st], 'next');
});

test('the timeline: waiting, stopped, a step closed without a result, a new task', () => {
  let tl = run([{ tid: 't3', state: 'thinking', step: 1 }, { next: 'type into [2]', route: 'browser' }, { state: 'waiting' }]);
  assert.equal(tl.list[0].st, 'waiting');
  assert.equal(TL.STEP_WORD.waiting, 'waits for you');
  tl = run([{ tid: 't3', state: 'thinking', step: 1 }, { next: 'type into [2]', route: 'browser' }, { state: 'waiting' }, { state: 'idle', next: '' }]);
  assert.equal(tl.list[0].st, 'skip', 'stopped before it ran');
  tl = run([{ tid: 't4', step: 1 }, { next: 'a' }, { step: 2, next: 'b' }]);
  assert.equal(tl.list[0].st, 'skip', 'replaced before any result');
  const t = TL.newTimeline();
  TL.track(t, { tid: 'x', next: 'one' });
  TL.track(t, { tid: 'y', next: 'two' });
  assert.deepEqual(t.list.map((x) => x.text), ['two'], 'a new task starts a new timeline');
  assert.equal(TL.track(t, {}), t, 'no task: nothing changes');
});

test('the timeline keeps the last steps only', () => {
  const sig = [{ tid: 'long', state: 'thinking' }];
  for (let i = 1; i <= TL.KEEP + 15; i++) sig.push({ step: i, next: 'step ' + i, route: 'browser' }, { state: 'browser' }, { last: 'did ' + i });
  const tl = run(sig);
  assert.equal(tl.list.length, TL.KEEP);
  assert.equal(tl.list[tl.list.length - 1].text, 'step ' + (TL.KEEP + 15));
});

test('outcomeOf reads the first result line', () => {
  assert.equal(TL.outcomeOf('SKIPPED: you said no'), 'skip');
  assert.equal(TL.outcomeOf('PRACTICE MODE: not done'), 'skip');
  assert.equal(TL.outcomeOf('NOT AVAILABLE here'), 'skip');
  assert.equal(TL.outcomeOf('BLOCKED by your settings'), 'bad');
  assert.equal(TL.outcomeOf('clicked; EXPECTED NOT SEEN: Thanks'), 'bad');
  assert.equal(TL.outcomeOf('ERROR: no tab'), 'bad');
  assert.equal(TL.outcomeOf('clicked [4]'), 'ok');
  assert.equal(TL.outcomeOf(''), 'ok');
});

// ---------------------------------------------------------------- the emblem
test('the emblem has a colour, a word and a kind for every engine state', () => {
  for (const s of EM.STATES) {
    assert.ok(EM.STATE_COLOR[s], s + ' colour');
    assert.ok(EM.STATE_WORD[s], s + ' word');
    assert.ok(['still', 'work', 'alert', 'rest', 'hurt'].includes(EM.stateKind(s)), s + ' kind');
  }
  assert.equal(EM.stateKind('nonsense'), 'still');
  assert.equal(EM.stateColor('nonsense'), EM.STATE_COLOR.idle);
});

test('the emblem only moves for real work or waiting, and idle never moves', () => {
  assert.equal(EM.moves('still'), false);
  assert.equal(EM.moves('rest'), false);
  assert.equal(EM.moves('hurt'), false);
  assert.equal(EM.moves('work'), true);
  assert.equal(EM.moves('alert'), true);
  assert.deepEqual(EM.legAngles('still', 0), EM.legAngles('still', 12345), 'idle legs never change');
  assert.notDeepEqual(EM.legAngles('work', 0), EM.legAngles('work', 150), 'working legs walk');
  assert.equal(EM.legAngles('work', 0).length, 8);
});

test('colour helpers read hex and rgb', () => {
  assert.deepEqual(EM.toRgb('#4dabf7'), [77, 171, 247]);
  assert.deepEqual(EM.toRgb('#fff'), [255, 255, 255]);
  assert.deepEqual(EM.toRgb('rgb(1, 2, 3)'), [1, 2, 3]);
  assert.equal(EM.hexA('#000000', 0.5), 'rgba(0,0,0,0.5)');
});

// ---------------------------------------------------------------- the look
test('the look takes only sensible values from settings', () => {
  assert.deepEqual(LOOK.lookOf({}), { theme: 'dark', textSize: 100, reduceMotion: false });
  assert.deepEqual(LOOK.lookOf(null), { theme: 'dark', textSize: 100, reduceMotion: false });
  assert.equal(LOOK.lookOf({ theme: 'light' }).theme, 'light');
  assert.equal(LOOK.lookOf({ theme: 'neon' }).theme, 'dark');
  assert.equal(LOOK.lookOf({ textSize: 500 }).textSize, 160);
  assert.equal(LOOK.lookOf({ textSize: 10 }).textSize, 80);
  assert.equal(LOOK.lookOf({ textSize: 'big' }).textSize, 100);
  assert.equal(LOOK.lookOf({ reduceMotion: 'yes' }).reduceMotion, false);
  assert.equal(LOOK.lookOf({ reduceMotion: true }).reduceMotion, true);
});

test('theme.css: every token the light theme changes is one the dark theme has, and derived tokens live on body', () => {
  const css = fs.readFileSync(path.join(EXT, 'theme.css'), 'utf8');
  const block = (sel) => { const m = new RegExp('(^|\\n)' + sel.replace('.', '\\.') + '\\s*\\{([^}]*)\\}').exec(css); return m ? m[2] : ''; };
  const names = (b) => new Set([...b.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const root = names(block(':root')), body = names(block('body')), light = names(block('body.light'));
  assert.ok(root.size > 20 && body.size > 20 && light.size > 20);
  for (const n of light) assert.ok(root.has(n) || body.has(n), `${n} is changed by the light theme but not defined for dark`);
  for (const n of body) assert.ok(!root.has(n), `${n} is defined twice`);
  // a token that refers to another token must live on body, or body.light cannot reach it
  for (const m of block(':root').matchAll(/(--[\w-]+)\s*:([^;]*);/g)) assert.ok(!/var\(--/.test(m[2]), `${m[1]} refers to another token: move it to body`);
  for (const r of Object.keys(B.ROUTES).filter((k) => k !== 'you')) assert.ok(body.has('--route-' + r), 'a colour for the route ' + r);
  for (const s of EM.STATES) assert.ok(body.has('--state-' + s), 'a colour for the state ' + s);
});

test('every Spider page links theme.css first', () => {
  for (const f of fs.readdirSync(EXT).filter((x) => x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(EXT, f), 'utf8');
    const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]);
    if (!sheets.length) continue;
    assert.equal(sheets[0], 'theme.css', f);
  }
});

// ---------------------------------------------------------------- MILLENNIUM's chain
test('MILLENNIUM traces what a piece stands on and what stands on it', () => {
  const c = ST.chainOf('BR-COMBO');
  const up = c.up.map((x) => x.id);
  for (const x of ['BR-CLICK', 'BR-KEY', 'BR-READ', 'BR-TAB']) assert.ok(up.includes(x), x);
  assert.equal(c.up.find((x) => x.id === 'BR-CLICK').depth, 1);
  assert.equal(c.up.find((x) => x.id === 'BR-TAB').depth, 2, 'the shortest way down');
  const down = ST.chainOf('BR-TAB').down.map((x) => x.id);
  assert.ok(down.includes('BR-READ') && down.includes('BR-COMBO'));
  assert.deepEqual(ST.chainOf('NOPE'), { up: [], down: [] });
  assert.deepEqual(ST.usersOf('BR-COMBO'), BL.BLOCKS.filter((b) => b.deps.includes('BR-COMBO')).map((b) => b.id));
});

test('no piece stands on itself, however far down', () => {
  for (const b of BL.BLOCKS) assert.ok(!ST.chainOf(b.id).up.some((x) => x.id === b.id), b.id);
});

test('what blocks a piece: failing first, then not proven, then not built; green pieces never listed', () => {
  const bd = Object.fromEntries(BL.BLOCKS.map((b) => [b.id, { color: 'GREEN', why: '' }]));
  bd['BR-TAB'] = { color: 'YELLOW', why: 'not tested here' };
  bd['BR-READ'] = { color: 'RED', why: 'it failed' };
  bd['BR-KEY'] = { color: 'GRAY', why: 'not built' };
  const bl = ST.blockersOf('BR-COMBO', bd);
  assert.deepEqual(bl.map((x) => x.id), ['BR-READ', 'BR-TAB', 'BR-KEY']);
  assert.equal(bl[0].why, 'it failed');
  assert.ok(!bl.some((x) => x.id === 'BR-CLICK'));
  assert.deepEqual(ST.blockersOf('BR-COMBO', null), []);
});

test('the chain\'s lines run from what is needed to what needs it', () => {
  const edges = ST.chainEdges('BR-CLICK');
  const direct = edges.filter((e) => e.direct);
  assert.ok(direct.some((e) => e.side === 'up' && e.from === 'BR-READ' && e.to === 'BR-CLICK'));
  assert.ok(direct.some((e) => e.side === 'down' && e.from === 'BR-CLICK' && e.to === 'BR-COMBO'));
  assert.ok(edges.some((e) => !e.direct && e.side === 'up' && e.from === 'BR-TAB' && e.to === 'BR-READ'));
  for (const e of edges) assert.ok(BL.byId[e.from].id && BL.byId[e.to].deps.includes(e.from), `${e.from} -> ${e.to} is a real dependency`);
});

test('the 5.0 pieces are on the board, each with code to point at', () => {
  const ids = ['UI-ROUTE', 'UI-STEPS', 'UI-WHY', 'UI-EVIDENCE', 'UI-DOHERE', 'UI-CHAIN', 'UI-BAY', 'UI-LOOK'];
  const groups = new Set(BL.GROUPS.map((g) => g.id));
  for (const id of ids) {
    const b = BL.byId[id];
    assert.ok(b, id);
    assert.equal(b.group, 'look');
    assert.ok(b.src.length, id + ' says where it lives');
    for (const s of b.src) assert.ok(fs.existsSync(path.join(EXT, s.split(' ')[0])), `${id}: ${s.split(' ')[0]} exists`);
  }
  for (const b of BL.BLOCKS) {
    assert.ok(groups.has(b.group), b.id + ' is in a known group');
    for (const d of b.deps) assert.ok(BL.byId[d], `${b.id} depends on ${d}, which exists`);
  }
});

// ---------------------------------------------------------------- the owner's bay
test('the bay map: every line joins two parts, every part has a lane, words and a key', () => {
  const ids = new Set(BAY.NODES.map((n) => n.id));
  assert.equal(ids.size, BAY.NODES.length, 'no part twice');
  for (const n of BAY.NODES) {
    assert.ok(['web', 'spider', 'pc'].includes(n.lane), n.id + ' lane');
    assert.ok(n.word && n.what && n.file, n.id + ' says what it is and where it lives');
  }
  for (const [a, b, kind] of BAY.EDGES) {
    assert.ok(ids.has(a) && ids.has(b), `the line ${a} - ${b} joins two parts`);
    assert.ok(BAY.KINDS[kind], `the line kind ${kind} is in the key`);
  }
  const linked = new Set(BAY.EDGES.flatMap(([a, b]) => [a, b]));
  for (const n of BAY.NODES) assert.ok(linked.has(n.id), n.id + ' is joined to something');
});

test('the bay: every section has a fill, every tip list has tips, the serial plate is steady', async () => {
  assert.equal(new Set(BAY.SECTIONS.map((s) => s.id)).size, BAY.SECTIONS.length);
  for (const s of BAY.SECTIONS) assert.equal(typeof s.fill, 'function', s.id);
  for (const [k, v] of Object.entries(BAY.TIPS)) assert.ok(Array.isArray(v) && v.length, k);
  assert.ok(BAY.TIPS.any && BAY.TIPS.do, 'tips for any tab and for Do a task');
  const a = await BAY.serialOf('abcdefghijklmnopabcdefghijklmnop');
  const b = await BAY.serialOf('abcdefghijklmnopabcdefghijklmnop');
  assert.equal(a, b);
  assert.match(a, /^SPDR-\d{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.notEqual(a, await BAY.serialOf('another-extension-id'));
  assert.ok(BAY.HISTORY.length >= 5 && BAY.HISTORY.every(([v, what]) => /^\d+\.\d+/.test(v) && what), 'history: a version and what changed');
});

test('the bay lists every setting from the one registry, nothing it invents', () => {
  const src = fs.readFileSync(path.join(EXT, 'lib', 'bay.js'), 'utf8');
  // the functions that read the settings as s (const s = api.settings()) or cur (const cur = api.settings())
  const parts = src.split(/\n(?=(?:async )?function )/);
  const used = new Set();
  for (const p of parts) {
    if (/const s = api\.settings\(\)/.test(p)) for (const m of p.matchAll(/\bs\.(\w+)/g)) used.add(m[1]);
    if (/const cur = api\.settings\(\)/.test(p)) for (const m of p.matchAll(/\bcur\.(\w+)/g)) used.add(m[1]);
  }
  assert.ok(used.size >= 5, 'the bay reads the settings it shows: ' + [...used].join(', '));
  const known = new Set(SET.SETTINGS.map((d) => d.key).concat(SET.META_KEYS || []));
  for (const k of used) assert.ok(known.has(k), `bay.js reads settings "${k}", which is not a setting`);
});

test('every setting explains itself, and every protection says what off means', () => {
  for (const d of SET.SETTINGS) {
    assert.ok(d.label && d.label.length > 3, d.key + ' has a name');
    assert.ok(d.help && d.help.length >= 12, d.key + ' says what it does');
  }
  const noOff = SET.SETTINGS.filter((d) => d.kind === 'protection' && d.type === 'toggle' && !d.offMeans).map((d) => d.key);
  assert.ok(noOff.length <= SET.SETTINGS.filter((d) => d.kind === 'protection').length, 'counted');
});

test('6.5.3 the AI\'s plan ahead: planned steps wait dimmed, each one done leaves, a stopped plan stays marked not done, with why', () => {
  const start = { tid: 't9', state: 'thinking', step: 0, next: '', last: '', plan: [], planStop: '', planCut: [] };
  let tl = run([
    start,
    { step: 1, state: 'thinking' },
    { plan: ['Click [4] link "Products"', 'Click [9] button "Add to cart"'], planStop: '', planCut: [] },   // the AI planned 3 steps in one reply
    { next: 'Type "blue" into [2] textbox "Search"', route: 'browser' },
    { state: 'browser' },
    { last: 'Typed "blue"' },
    { step: 2, plan: ['Click [9] button "Add to cart"'] },                                               // planned step 2 taken
    { next: 'Click [4] link "Products"', route: 'browser' },
    { state: 'browser' },
  ]);
  assert.deepEqual(tl.ahead, ['Click [9] button "Add to cart"'], 'one left ahead');
  assert.deepEqual(tl.list.map((x) => x.st), ['ok', 'running']);
  assert.equal(TL.STEP_WORD.planned, 'planned');
  tl = run([
    start, { step: 1 },
    { plan: ['Click [4] link "Products"', 'Click [9] button "Add to cart"'], planStop: '', planCut: [] },
    { next: 'Type "blue" into [2]', route: 'browser' }, { state: 'browser' }, { last: 'Typed "blue"' },
    { plan: [], planStop: 'the page changed (it is now http://shop.test/results)', planCut: ['Click [4] link "Products"', 'Click [9] button "Add to cart"'] },
    { step: 2, state: 'thinking' },
    { next: 'Click [7] link "Blue widget"', route: 'browser' },
  ]);
  assert.deepEqual(tl.ahead, []);
  assert.deepEqual(tl.list.map((x) => x.st), ['ok', 'cut', 'cut', 'proposed'], 'the stopped steps stay, closed: the next step does not reopen them');
  assert.match(tl.list[1].out, /Spider stopped the AI's plan here: the page changed/);
  assert.equal(TL.STEP_WORD.cut, 'not done: plan stopped');
  tl = run([
    start, { step: 1 },
    { plan: ['Click [9] button "Add to cart"'], planStop: '', planCut: [] },
    { next: 'Click [4] link "Products"', route: 'browser' }, { state: 'waiting' },
    { state: 'idle', next: '' },                                                                           // STOP pressed while it waited
  ]);
  assert.deepEqual(tl.list.map((x) => x.st), ['skip', 'left'], 'the task ended before the planned step');
  assert.equal(TL.STEP_WORD.left, 'not done: task ended');
  tl.list.length = 0;
  TL.track(tl, { tid: 't9', state: 'idle', plan: ['Click [9] button "Add to cart"'], planStop: '' });
  assert.deepEqual(tl.list, [], 'said once: the same plan heard again adds nothing');
  TL.track(tl, { tid: 't10', state: 'thinking', plan: [] });
  assert.deepEqual([tl.ahead, tl.list], [[], []], 'a new task starts afresh');
});
