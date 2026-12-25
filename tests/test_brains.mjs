// test_brains.mjs -- Spider 6.0's extra brains, without a browser:
//   Spider's own brain (lib/instinct.js): which tasks it does by itself, and where it hands over;
//   the local AI (lib/local-ai.js): where it may talk, and what it writes to the ledger.
//   node --test tests/test_brains.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

import * as I from '../extension/lib/instinct.js';
import { localTarget, LocalChat } from '../extension/lib/local-ai.js';
import { BUILT_IN_BRAINS, brainChoices } from '../extension/lib/ai.js';
import { fitBrains, applyPatch, defaults } from '../extension/lib/settings.js';

const item = (id, role, label, extra) => Object.assign({ id, role, label, stable: '', disabled: false }, extra || {});
const page = (items, extra) => Object.assign({ url: 'https://shop.test/', items, scrollPct: 0 }, extra || {});
const run = (task) => Object.assign({ i: 0, n: 0, off: false }, I.understand(task));

test('own brain: a task is split into its plain steps', () => {
  assert.deepEqual(I.clauses('open example.com, then click Sign in and type bob into Email'),
    ['open example.com', 'click Sign in', 'type bob into Email']);
  assert.deepEqual(I.clauses('Go to shop.test; search for blue widgets. Then press Enter'),
    ['Go to shop.test', 'search for blue widgets', 'press Enter']);
  assert.deepEqual(I.clauses('please click Products then wait 2 seconds'), ['click Products', 'wait 2 seconds']);
  assert.deepEqual(I.clauses('   '), []);
});

test('own brain: each plain step, in the words people use', () => {
  const P = I.parseClause;
  assert.deepEqual(P('open example.com'), { do: 'goto', url: 'https://example.com' });
  assert.deepEqual(P('go to https://a.test/x?y=1'), { do: 'goto', url: 'https://a.test/x?y=1' });
  assert.deepEqual(P('visit the website www.example.org'), { do: 'goto', url: 'https://www.example.org' });
  assert.deepEqual(P('open localhost:3000/admin'), { do: 'goto', url: 'http://localhost:3000/admin' });   // this PC: http
  assert.deepEqual(P('go to 127.0.0.1:8123/store'), { do: 'goto', url: 'http://127.0.0.1:8123/store' });
  assert.deepEqual(P('open 10.0.0.1'), { do: 'goto', url: 'http://10.0.0.1' });
  assert.deepEqual(P('go back'), { do: 'back' });
  assert.deepEqual(P('refresh the page'), { do: 'reload' });
  assert.deepEqual(P('scroll down'), { do: 'scroll', direction: 'down' });
  assert.deepEqual(P('scroll to the bottom of the page'), { do: 'scroll', direction: 'down', all: true });
  assert.deepEqual(P('scroll to the top'), { do: 'scroll', direction: 'up', all: true });
  assert.deepEqual(P('wait 3 seconds'), { do: 'wait', seconds: 3 });
  assert.deepEqual(P('wait for 9999 s'), { do: 'wait', seconds: 600 });          // at most 10 minutes
  assert.deepEqual(P('press Enter'), { do: 'key', key: 'Enter' });
  assert.deepEqual(P('hit the escape key'), { do: 'key', key: 'Escape' });
  assert.deepEqual(P('press page down'), { do: 'key', key: 'PageDown' });
  assert.deepEqual(P('find "Opening hours"'), { do: 'find', text: 'Opening hours' });
  assert.deepEqual(P('search for blue widgets'), { do: 'search', text: 'blue widgets', site: '' });
  assert.deepEqual(P('search for spiders on wikipedia.org'), { do: 'search', text: 'spiders', site: 'https://wikipedia.org' });
  assert.deepEqual(P('type bob@example.com into Email'), { do: 'type', text: 'bob@example.com', target: 'Email' });
  assert.deepEqual(P('type "hello there" into the Message box'), { do: 'type', text: 'hello there', target: 'Message' });
  assert.deepEqual(P('fill in Name with Ada Lovelace'), { do: 'type', text: 'Ada Lovelace', target: 'Name' });
  assert.deepEqual(P('select Blue in the Color menu'), { do: 'select', option: 'Blue', target: 'Color' });
  assert.deepEqual(P('click Sign in'), { do: 'click', target: 'Sign in', role: '' });
  assert.deepEqual(P('click the Products link'), { do: 'click', target: 'Products', role: 'link' });
  assert.deepEqual(P('open Products'), { do: 'click', target: 'Products', role: '' });
});

test('own brain: anything that needs judgement is left to the AI', () => {
  for (const c of ['click the cheapest product', 'click it', 'click the first result', 'tell me the price',
    'sign me up for the newsletter', 'click whatever looks best', 'click the button that says what my order is',
    'find the year of the twin span', 'search for x on the left', 'search for spiders on notes.txt',
    'Fill in my delivery address: Ada Lovelace, 12 Lake Road, Port Huron, ZIP 48060, and save it']) {
    assert.equal(I.parseClause(c), null, c);
  }
  assert.equal(I.parseClause('search for cat in the hat').text, 'cat in the hat');   // a query may say "in the"
  assert.equal(I.parseClause('open notes.txt').do, 'click');                       // a file name is never taken for a website
  assert.equal(I.parseClause('open sphere.html').do, 'click');
  const u = I.understand('open the store and tell me the price of the blue widget');
  assert.equal(u.all, false);
  assert.equal(u.steps.length, 0);
  const v = I.understand('open shop.test, then tell me the price of the blue widget');
  assert.deepEqual(v.steps.map((s) => s.do), ['goto']);
  assert.equal(v.all, false);
  assert.equal(v.stuck, 'tell me the price of the blue widget');
});

test('own brain: the self-test and lab tasks are left to the AI', () => {
  for (const t of ['find test: find the year of the twin span', 'vision test: what does this page look like (x)',
    'skill test: compare two CSV files and list what changed (x)', 'Find the price of the blue widget (self-test x)',
    'python test: add 3, 4 and 5 with Python', 'moves test: show every move', 'goto test: open the store page',
    'Sign me up for the newsletter with bob@example.com']) {
    assert.equal(I.understand(t).steps.length, 0, t);
  }
});

test('own brain: fit and pick choose one thing, or say why not', () => {
  assert.equal(I.fit('Sign in', 'sign in'), 100);
  assert.equal(I.fit('Search Wikipedia', 'search'), 80);
  assert.equal(I.fit('Go to the Products page', 'products'), 65);
  assert.equal(I.fit('Terms and Conditions of sale', 'conditions terms'), 55);
  assert.equal(I.fit('Signing', 'sign'), 0);
  const items = [item(1, 'link', 'Home'), item(2, 'button', 'Sign in'), item(3, 'link', 'Sign in'), item(4, 'button', 'Save', { disabled: true })];
  const CLICK = new Set(['link', 'button']);
  assert.match(I.pick(items, 'Sign in', CLICK).why, /2 things on the page fit "Sign in" \(with the same name\)/);
  assert.equal(I.pick(items, 'Sign in', CLICK, 'link').item.id, 3);              // "the Sign in link"
  assert.match(I.pick(items, 'Save', CLICK).why, /nothing on the page is called "Save"/);   // a disabled control is never picked
  assert.equal(I.pick(items, 'Home', CLICK).item.id, 1);
});

test('own brain: next() does a whole plain task, then says done', () => {
  const st = run('type bob@example.com into Email, then click Subscribe');
  assert.equal(st.all, true);
  const obs = page([item(1, 'textbox', 'Email'), item(2, 'button', 'Subscribe'), item(3, 'link', 'Unsubscribe')]);
  let n = I.next(st, obs, '');
  assert.deepEqual([n.action.action, n.action.id, n.action.text], ['type', 1, 'bob@example.com']);
  assert.match(n.action.why, /^Spider's own brain \(no AI\): the task says "type bob@example.com into Email"$/);
  n = I.next(st, obs, 'OK: Typed "bob@example.com" into Email');
  assert.deepEqual([n.action.action, n.action.id], ['click', 2]);
  n = I.next(st, obs, 'OK: Clicked Subscribe');
  assert.deepEqual(n, { done: true });
  assert.equal(I.summary(['1. Type "bob@example.com" into Email -> Typed it', '2. Click Subscribe -> Thanks for subscribing']),
    "Done by Spider's own brain (no AI): Typed it; Thanks for subscribing");
});

test('own brain: it hands over when a step fails or the page is unclear', () => {
  let st = run('click Sign in, then click Profile');
  const two = page([item(1, 'button', 'Sign in'), item(2, 'link', 'Sign in')]);
  assert.match(I.next(st, two, '').handoff, /for "click Sign in": 2 things on the page fit "Sign in"/);
  st = run('click Sign in, then click Profile');
  const one = page([item(1, 'button', 'Sign in')]);
  assert.equal(I.next(st, one, '').action.id, 1);
  assert.match(I.next(st, one, 'FAILED: the button did nothing').handoff, /its last step did not work \(FAILED: the button did nothing\)/);
  st = run('open shop.test/store, then tell me the price');
  assert.equal(I.next(st, page([]), '').action.action, 'goto');                // (the page shows shop.test/, not /store)
  assert.match(I.next(st, page([]), 'OK').handoff, /it is not sure what to do for "tell me the price"/);
});

test('own brain: search finds the one search box; scroll to the bottom stops at the bottom', () => {
  let st = run('go to wikipedia.org and search for spiders');
  assert.equal(I.next(st, page([]), '').action.url, 'https://wikipedia.org');
  const n = I.next(st, page([item(1, 'link', 'Main page'), item(2, 'searchbox', 'Search Wikipedia')]), 'OK');
  assert.deepEqual([n.action.action, n.action.id, n.action.text, n.action.submit], ['type', 2, 'spiders', true]);
  st = run('search for widgets');
  assert.match(I.next(st, page([item(1, 'link', 'Search tips')]), '').handoff, /could not tell which box is the search box/);
  st = run('scroll to the bottom');
  let steps = 0;
  for (let pct = 0; ; pct += 40) {
    const r = I.next(st, page([], { scrollPct: Math.min(100, pct) }), steps ? 'OK' : '');
    if (r.done) break;
    assert.equal(r.action.action, 'scroll');
    steps++;
  }
  assert.equal(steps, 3);                                                     // 0%, 40%, 80%: then 100% is the bottom
  st = run('scroll to the bottom');
  for (let k = 0; k < 12; k++) assert.equal(I.next(st, page([], { scrollPct: 10 }), k ? 'OK' : '').action.action, 'scroll');
  assert.match(I.next(st, page([], { scrollPct: 10 }), 'OK').handoff, /scroll limit/);   // a page that never ends: 12 screens at most
});

test('own brain: a page that is already showing is not opened again', () => {
  assert.equal(I.samePage('https://shop.test/store?x=1', 'https://www.shop.test/store/?x=1#top'), true);
  assert.equal(I.samePage('http://shop.test/store', 'https://shop.test/store'), true);
  assert.equal(I.samePage('https://shop.test/store?x=1', 'https://shop.test/store?x=2'), false);
  assert.equal(I.samePage('https://shop.test/a', 'nonsense'), false);
  const st = run('open shop.test/store, then click Products');
  const r = I.next(st, page([item(1, 'link', 'Products')], { url: 'https://shop.test/store' }), '');
  assert.deepEqual([r.action.action, r.action.id], ['click', 1]);
  assert.equal(st.skipped, 1);
});

test('own brain: reload, back, keys, waits and choosing from a list', () => {
  const st = run('reload the page; go back; press Enter; wait 2 seconds; select Blue from Colour');
  const obs = page([item(1, 'select', 'Colour')], { url: 'https://shop.test/p?x=1' });
  const seen = [];
  for (let k = 0; k < 6; k++) {
    const r = I.next(st, obs, k ? 'OK' : '');
    if (r.done) break;
    seen.push(r.action);
  }
  assert.deepEqual(seen.map((a) => a.action), ['goto', 'back', 'key', 'wait', 'select']);
  assert.equal(seen[0].url, 'https://shop.test/p?x=1');
  assert.equal(seen[2].key, 'Enter');
  assert.equal(seen[3].seconds, 2);
  assert.deepEqual([seen[4].id, seen[4].option], [1, 'Blue']);
});

test('local AI: only this PC unless the owner says otherwise', () => {
  let t = localTarget({});
  assert.deepEqual([t.ok, t.local, t.kind, t.model, t.chat, t.list],
    [true, true, 'ollama', 'llama3.1', 'http://127.0.0.1:11434/api/chat', 'http://127.0.0.1:11434/api/tags']);
  t = localTarget({ localBrainUrl: 'http://localhost:1234/v1/', localBrainKind: 'openai', localBrainModel: 'qwen' });
  assert.deepEqual([t.ok, t.chat, t.list, t.model], [true, 'http://localhost:1234/v1/chat/completions', 'http://localhost:1234/v1/models', 'qwen']);
  t = localTarget({ localBrainUrl: 'http://127.0.0.1:8080', localBrainKind: 'openai' });
  assert.equal(t.chat, 'http://127.0.0.1:8080/v1/chat/completions');
  assert.equal(t.model, 'local-model');
  for (const url of ['http://[::1]:11434', 'http://box.localhost:11434', 'http://127.1.2.3:9']) assert.equal(localTarget({ localBrainUrl: url }).ok, true, url);
  t = localTarget({ localBrainUrl: 'http://192.168.1.20:11434' });
  assert.equal(t.ok, false);
  assert.match(t.why, /192\.168\.1\.20:11434 is not this PC/);
  assert.equal(localTarget({ localBrainUrl: 'http://192.168.1.20:11434', localBrainRemote: true }).ok, true);
  assert.equal(localTarget({ localBrainUrl: 'http://ai.example.com', localBrainRemote: 'yes' }).ok, false);   // only a real true
  assert.match(localTarget({ localBrainUrl: 'http://me:pw@127.0.0.1:11434' }).why, /may not hold a name or password/);
  assert.match(localTarget({ localBrainUrl: 'ftp://127.0.0.1' }).why, /must start with http/);
  assert.match(localTarget({ localBrainUrl: 'not a url' }).why, /is not a web address/);
});

test('local AI and Spider\'s own brain are built in', () => {
  assert.equal(BUILT_IN_BRAINS.local.builtin, 'local');
  assert.equal(BUILT_IN_BRAINS.spider.builtin, 'spider');
});

test('brain pickers: the AIs you ticked, then the brains built into Spider', () => {
  const ad = { chatgpt: { label: 'ChatGPT' }, claude: { label: 'Claude' }, local: BUILT_IN_BRAINS.local, spider: BUILT_IN_BRAINS.spider };
  assert.deepEqual(brainChoices(ad, ['claude', 'local', 'gone'], 'plan'), { web: ['claude'], built: ['local', 'spider'] });
  assert.deepEqual(brainChoices(ad, ['claude'], 'judge'), { web: ['claude'], built: ['local'] });   // Spider's own brain answers no questions
  assert.deepEqual(fitBrains({ ais: ['claude'], brain: 'spider', judge: 'local' }), { ais: ['claude'], brain: 'spider', judge: 'local' });
  assert.deepEqual(fitBrains({ ais: ['claude'], brain: 'gone', judge: 'spider' }), { ais: ['claude'], brain: 'claude', judge: '' });
  const r = applyPatch(defaults(), { brain: 'local' });
  assert.equal(r.settings.brain, 'local');
  assert.deepEqual(r.errors, []);
  assert.equal(applyPatch(defaults(), { brain: 'spider' }).settings.brain, 'spider');
  assert.equal(defaults().preBrain, 'spider');                                // the own brain goes first as Spider ships
  assert.equal(defaults().localBrainRemote, false);                           // and the local AI stays on this PC
  assert.equal(defaults().localBrainImages, false);
});

function fakeSilk() {
  const lines = [];
  return { lines, pending: new Set(), append: async (who, kind, text) => { lines.push(`${who}|${kind}|${text}`); } };
}

test('local AI: a send is written to the ledger first and the talk goes on', async () => {
  const silk = fakeSilk();
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    calls.push({ url, body: init.body ? JSON.parse(init.body) : null, credentials: init.credentials });
    if (/\/api\/tags$/.test(url)) return new Response(JSON.stringify({ models: [{ name: 'llama3.1:latest' }] }), { status: 200 });
    return new Response(JSON.stringify({ message: { role: 'assistant', content: `answer ${calls.length}` } }), { status: 200 });
  };
  try {
    const chat = new LocalChat('local', BUILT_IN_BRAINS.local, { silk, check: () => {}, timeout: 5000 }, {});
    assert.equal(await chat.open(), true);
    assert.equal(chat.label(), 'Local AI (on this PC) (llama3.1)');
    const r1 = await chat.send('first', { image: { b64: 'AAAA', mime: 'image/png' } });
    assert.equal(r1.status, 'OK');
    assert.equal(r1.text, 'answer 2');
    assert.equal(calls[1].credentials, 'omit');
    assert.equal(calls[1].body.messages.length, 1);
    assert.equal(calls[1].body.messages[0].images, undefined);                 // pictures are off as Spider ships
    assert.match(calls[1].body.messages[0].content, /Spider did not send the screenshot/);
    const r2 = await chat.send('second');
    assert.equal(r2.status, 'OK');
    assert.deepEqual(calls[2].body.messages.map((m) => m.role), ['user', 'assistant', 'user']);
    assert.match(silk.lines[0], /^SPIDER\|INTENT\|SEND fp=[0-9a-f]{16} ai=local chars=5 to=this-pc$/);
    assert.match(silk.lines[1], /^SPIDER\|RESULT\|GOT fp=[0-9a-f]{16} ai=local chars=8 sha=[0-9a-f]{16} secs=\d+ via=local$/);
    // a message sent before with no answer is not sent again by itself
    silk.pending.add(r1.fp);
    const r3 = await chat.send('first');
    assert.equal(r3.status, 'BLOCKED');
    assert.equal(calls.length, 3);
  } finally { globalThis.fetch = realFetch; }
});

test('local AI: not running, no model, or no answer: said plainly, never resent', async () => {
  const silk = fakeSilk();
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
    const chat = new LocalChat('local', BUILT_IN_BRAINS.local, { silk, check: () => {}, timeout: 5000 }, {});
    assert.equal(await chat.open(), false);
    assert.match(chat.why, /nothing answers at 127\.0\.0\.1:11434/);
    const r = await chat.send('hello');
    assert.equal(r.status, 'AMBIGUOUS');
    assert.match(silk.lines.at(-1), /AMBIGUOUS fp=[0-9a-f]{16} ai=local no answer after \d+s \(not reachable\); not resent/);
    globalThis.fetch = async () => new Response(JSON.stringify({ models: [{ name: 'mistral:7b' }] }), { status: 200 });
    assert.equal(await chat.ready(), false);
    assert.match(chat.why, /no model called "llama3\.1" \(it has mistral:7b\)/);
    globalThis.fetch = async () => new Response('forbidden', { status: 403 });
    assert.equal(await chat.ready(), false);
    assert.match(chat.why, /OLLAMA_ORIGINS=chrome-extension:\/\/\*/);
    const far = new LocalChat('local', BUILT_IN_BRAINS.local, { silk, check: () => {} }, { localBrainUrl: 'http://10.0.0.9:11434' });
    const r2 = await far.send('hello');
    assert.equal(r2.status, 'FAIL');
    assert.match(r2.error, /is not this PC/);
  } finally { globalThis.fetch = realFetch; }
});
