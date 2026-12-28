// Remote control (6.0, extension/lib/remote.js): the command language, the rules (every one a
// setting), what Spider says back, and the ntfy.sh link, with a stand-in for ntfy.
// Run: node --test tests/test_remote.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as RM from '../extension/lib/remote.js';
import * as SET from '../extension/lib/settings.js';
import { replyHint } from '../extension/lib/notify.js';

const P = (t, pin) => RM.parseCommand(t, pin);

test('commands: words, aliases, a PIN first, and words Spider does not know', () => {
  assert.equal(P(''), null);
  assert.equal(P('   '), null);
  for (const [t, cmd] of [['stop', 'stop'], ['Spider, stop!', 'stop'], ['/status', 'status'], ['?', 'status'], ['status?', 'status'],
    ['hey spider pause', 'pause'], ['HALT', 'stop'], ['cancel', 'stop'], ['continue', 'resume'], ['yes', 'allow'], ['no', 'skip'],
    ['run', 'allow'], ['run find milk', 'do'], ['help', 'help'], ['brain', 'brain']]) {
    assert.equal(P(t).cmd, cmd, t);
  }
  assert.deepEqual(P('do find the price of milk on example.com'), { cmd: 'do', cls: 'start', word: 'do', arg: 'find the price of milk on example.com', pinGiven: false, pinOk: false });
  assert.equal(P('stop now please').arg, '', 'a command without words takes none');
  // 6.6: "stop 2" names one task of a swarm; any other words after stop are dropped (stop still stops everything)
  for (const [t, n] of [['stop 2', '2'], ['stop #3', '3'], ['Spider, stop task 4', '4'], ['halt number 12', '12'], ['stop no. 5', '5'],
    ['stop', ''], ['stop!', ''], ['stop it', ''], ['stop 2 and 3', ''], ['stop 123', ''], ['stop everything now', '']]) {
    const c = P(t);
    assert.deepEqual([c.cmd, c.cls, c.arg], ['stop', 'brake', n], t);
  }
  assert.deepEqual([P('1234 stop 2', '1234').cmd, P('1234 stop 2', '1234').arg, P('1234 stop 2', '1234').pinOk], ['stop', '2', true]);
  assert.match(RM.COMMANDS.find((c) => c.cmd === 'stop').says, /"stop 2" stops only task #2 of a swarm/);
  assert.equal(P('answer blue sky').arg, 'blue sky');
  assert.equal(P('swarm\nfind a\nfind b').arg, 'find a\nfind b');
  assert.deepEqual(RM.swarmLines('find a ; find b\nfind c'), ['find a', 'find b', 'find c']);
  assert.equal(P('brain').cls, 'watch', 'brain alone only says which');
  assert.equal(P('brain claude').cls, 'start');
  const u = P('hello there');
  assert.equal(u.cmd, null);
  assert.equal(u.word, 'hello');
  // a PIN goes first
  assert.deepEqual([P('1234 allow', '1234').pinGiven, P('1234 allow', '1234').pinOk], [true, true]);
  assert.deepEqual([P('9999 allow', '1234').pinGiven, P('9999 allow', '1234').pinOk, P('9999 allow', '1234').cmd], [true, false, 'allow']);
  assert.deepEqual([P('pin ab12 allow', 'ab12').pinOk, P('pin zz99 allow', 'ab12').pinGiven, P('pin zz99 allow', 'ab12').pinOk], [true, true, false]);
  assert.equal(P('allow', '1234').pinGiven, false);
  assert.equal(P('task buy milk', '1234').cmd, 'do', 'a command word is never taken for a PIN');
  assert.equal(P('task buy milk', '1234').pinGiven, false);
  assert.equal(P('AB12 allow', 'ab12').pinOk, false, 'the PIN is exact');
  assert.deepEqual([P('99zz status', '12ab').pinGiven, P('99zz status', '12ab').cmd], [true, 'status'], 'a wrong PIN with letters');
  assert.deepEqual([P('2024 was great', '12ab').pinGiven, P('2024 was great', '12ab').cmd], [false, null], 'a number before words that are no command is no PIN');
});

test('the rules: off as Spider ships, and every rule is a setting', () => {
  const d = SET.defaults();
  for (const k of ['remotePhone', 'remoteNoPin', 'remoteAnswers', 'remoteRed', 'remoteTasks', 'remoteSphere', 'remoteSphereAll']) {
    assert.equal(d[k], false, k + ' is off as Spider ships');
    assert.equal(SET.def(k).kind, 'protection', k);
    assert.ok(SET.def(k).offMeans, k + ' says what switching it on means');
  }
  assert.equal(SET.riskOf('remoteRed', true), 'danger');
  assert.equal(SET.riskOf('remoteNoPin', true), 'danger');
  assert.equal(SET.riskOf('remoteSphereAll', true), 'danger');
  assert.equal(SET.riskOf('remotePhone', true), 'caution');
  for (const k of ['remoteTopic', 'remotePin', 'phoneToken', 'phoneUrl']) assert.equal(SET.def(k).secret, true, k + ' is never shown');
  assert.equal(SET.validate('remotePin', '12ab').ok, true);
  assert.equal(SET.validate('remotePin', 'abcd').ok, false, 'a PIN has a digit');
  assert.equal(SET.validate('remotePin', '12').ok, false, 'and at least 4 characters');
  assert.equal(SET.validate('remotePin', '').ok, true, 'or none');
  assert.equal(SET.validate('remoteEvery', 1).ok, false);
  const M = (t, ctx) => RM.mayRun(P(t, ctx.settings && ctx.settings.remotePin), ctx);
  // switched off: nothing from the phone, nothing from the website
  assert.deepEqual([M('stop', { channel: 'phone', settings: d }).ok, M('stop', { channel: 'phone', settings: d }).setting], [false, 'remotePhone']);
  assert.equal(M('stop', { channel: 'sphere', settings: d }).setting, 'remoteSphere');
  assert.equal(M('stop', { channel: 'nowhere', settings: d }).ok, false);
  assert.equal(M('stop', { channel: 'page', settings: d }).ok, true, "Spider's own SPHERE page always stops");
  const on = { ...d, remotePhone: true };
  for (const t of ['status', 'help', 'stop', 'pause', 'resume', 'brain']) assert.equal(M(t, { channel: 'phone', settings: on }).ok, true, t);
  // answering and starting need a PIN (or the no-PIN switch), then their own switch
  assert.equal(M('allow', { channel: 'phone', settings: on }).setting, 'remoteNoPin');
  assert.equal(M('do buy milk', { channel: 'phone', settings: on }).setting, 'remoteNoPin');
  const pin = { ...on, remotePin: '12ab' };
  assert.equal(M('allow', { channel: 'phone', settings: pin }).setting, 'remotePin', 'no PIN given');
  assert.equal(M('status', { channel: 'phone', settings: pin }).setting, 'remotePin', 'with a PIN set, status needs it too');
  assert.equal(M('stop', { channel: 'phone', settings: pin }).ok, true, 'stop never needs a PIN');
  assert.equal(M('help', { channel: 'phone', settings: pin }).ok, true);
  assert.match(M('99zz status', { channel: 'phone', settings: pin }).why, /wrong/);
  assert.equal(M('12ab status', { channel: 'phone', settings: pin }).ok, true);
  assert.equal(M('12ab allow', { channel: 'phone', settings: pin }).setting, 'remoteAnswers');
  assert.equal(M('12ab do x', { channel: 'phone', settings: pin }).setting, 'remoteTasks');
  assert.equal(M('12ab status', { channel: 'phone', settings: pin, locked: true }).setting, 'remotePinTries', 'locked after wrong PINs');
  assert.equal(M('stop', { channel: 'phone', settings: pin, locked: true }).ok, true, 'stop still works while locked');
  const ans = { ...pin, remoteAnswers: true, remoteTasks: true };
  assert.equal(M('12ab allow', { channel: 'phone', settings: ans, card: { type: 'approve', risky: false } }).ok, true);
  assert.equal(M('12ab do x', { channel: 'phone', settings: ans }).ok, true);
  // a risky card waits for you, unless that switch is on too; skipping it is always fine
  assert.equal(M('12ab allow', { channel: 'phone', settings: ans, card: { type: 'approve', risky: true } }).setting, 'remoteRed');
  assert.equal(M('12ab pick 1', { channel: 'phone', settings: ans, card: { type: 'choice', risky: true } }).setting, 'remoteRed');
  assert.equal(M('12ab skip', { channel: 'phone', settings: ans, card: { type: 'approve', risky: true } }).ok, true);
  assert.equal(M('12ab allow', { channel: 'phone', settings: { ...ans, remoteRed: true }, card: { type: 'approve', risky: true } }).ok, true);
  assert.equal(M('allow', { channel: 'phone', settings: { ...on, remoteNoPin: true, remoteAnswers: true } }).ok, true, 'no PIN, switched on');
  // SPHERE: see, stop, pause, resume; more only with its own switch (and the same switches as the phone)
  const sph = { ...ans, remoteSphere: true };
  for (const t of ['status', 'stop', 'pause', 'resume']) assert.equal(M(t, { channel: 'sphere', settings: sph }).ok, true, t);
  assert.equal(M('allow', { channel: 'sphere', settings: sph }).setting, 'remoteSphereAll');
  assert.equal(M('do x', { channel: 'page', settings: sph }).setting, 'remoteSphereAll');
  assert.equal(M('allow', { channel: 'sphere', settings: { ...sph, remoteSphereAll: true } }).ok, true, 'no PIN for the website: it is in this browser');
  assert.equal(M('allow', { channel: 'sphere', settings: { ...sph, remoteSphereAll: true, remoteAnswers: false } }).setting, 'remoteAnswers');
  assert.match(RM.mayRun(P('hello'), { channel: 'phone', settings: on }).why, /does not know/);
});

test('what Spider says: coarse unless you asked for details; never the brain or task to the website', () => {
  const snap = { busy: true, state: 'browser', tid: 'T-0042', step: 3, paused: false, task: 'buy milk at shop.test',
    card: { type: 'approve', risky: false, title: 'Click [3] button "Buy"', buttons: ['Allow', 'Skip', 'Stop'] }, swarm: null, brain: 'ChatGPT' };
  const coarse = RM.statusText(snap, {});
  assert.equal(coarse, 'Spider is working in the browser on T-0042, step 3. A card waits for you: a step to allow or skip.');
  assert.ok(!coarse.includes('milk') && !coarse.includes('Buy') && !coarse.includes('ChatGPT'));
  const full = RM.statusText(snap, { details: true, brain: true });
  assert.ok(full.includes('Click [3] button "Buy"') && full.includes('Task: buy milk at shop.test') && full.includes('Brain: ChatGPT'), full);
  assert.match(RM.statusText({ ...snap, paused: true }, {}), /^Spider is paused on T-0042/);
  assert.match(RM.statusText({ ...snap, card: { type: 'approve', risky: true } }, {}), /a risky step/);
  assert.match(RM.statusText({ ...snap, card: { type: 'choice', buttons: ['Use another AI', 'Stop'] } }, { details: true }), /Choices: 1 Use another AI, 2 Stop/);
  assert.equal(RM.statusText({ busy: false, last: 'T-0041 DONE' }, {}), 'Spider is idle (last: T-0041 DONE).');
  assert.match(RM.statusText({ busy: true, state: 'thinking', tid: 'S-0002', swarm: { total: 4, working: 2, waiting: 1, done: 1 } }, {}), /Swarm: 2 working, 1 waiting for you, 1 of 4 finished/);
  assert.match(RM.statusText({ busy: true, state: 'thinking', tid: 'S-0002', swarm: { total: 4, working: 1, paused: 1, waiting: 1, done: 1 } }, {}),
    /Swarm: 1 working, 1 paused on its own, 1 waiting for you, 1 of 4 finished/);         // 6.6.2
  // 6.6.2: who has the mouse and keyboard, only while Spider has them
  assert.match(RM.statusText({ busy: true, state: 'acting', input: 'Mouse and keyboard: Spider #2 has them (3 s). STOP gives them back at once.' }, {}),
    /Mouse and keyboard: Spider #2 has them \(3 s\)\. STOP gives them back at once\.$/);
  assert.doesNotMatch(RM.statusText({ busy: true, state: 'acting' }, {}), /Mouse and keyboard/);
  const h = RM.helpText({});
  assert.match(h, /status · stop · pause · resume/);
  assert.match(h, /Answering cards is off/);
  assert.match(h, /Starting tasks is off/);
  const h2 = RM.helpText({ remoteAnswers: true, remoteTasks: true, remotePin: '12ab' });
  assert.match(h2, /Cards: allow · skip · pick 2 · answer <words>/);
  assert.match(h2, /New work: do <task>/);
  assert.match(h2, /Put your PIN first/);
  assert.match(RM.helpText({ remoteAnswers: true }, 'sphere'), /Answering cards is off/, 'the website needs its own switch for more');
});

test('ntfy: the topic, the poll address, and Spider never reads its own messages back', () => {
  assert.equal(RM.topicUrl({ remoteTopic: 'https://ntfy.sh/my-long-topic/' }), 'https://ntfy.sh/my-long-topic');
  assert.equal(RM.topicUrl({ phoneUrl: 'https://ntfy.sh/alerts' }), 'https://ntfy.sh/alerts', 'empty: the phone-alert address');
  assert.equal(RM.topicUrl({ remoteTopic: 'http://127.0.0.1:8080/ntfy/t1' }), 'http://127.0.0.1:8080/ntfy/t1');
  assert.equal(RM.topicUrl({ remoteTopic: 'https://ntfy.sh/' }), '', 'a server is not a topic');
  assert.equal(RM.topicUrl({ remoteTopic: 'https://ntfy.sh/t?x=1' }), '');
  assert.equal(RM.topicUrl({ remoteTopic: 'ntfy.sh/t' }), '');
  assert.equal(RM.pollUrl('https://ntfy.sh/t', 1700000000), 'https://ntfy.sh/t/json?poll=1&since=1700000000');
  assert.equal(RM.pollUrl('https://ntfy.sh/t', 'abc123'), 'https://ntfy.sh/t/json?poll=1&since=abc123');
  const body = [
    JSON.stringify({ id: 'a1', time: 100, event: 'open', topic: 't' }),
    JSON.stringify({ id: 'a2', time: 101, event: 'message', topic: 't', message: 'stop' }),
    'not json',
    JSON.stringify({ id: 'a3', time: 102, event: 'message', topic: 't', message: 'Spider is idle.', title: 'Spider', tags: ['spider', 'remote'] }),
    JSON.stringify({ id: 'a4', time: 103, event: 'keepalive' }),
    '',
  ].join('\n');
  assert.deepEqual(RM.parseNtfy(body), [
    { id: 'a2', time: 101, text: 'stop', title: '', own: false },
    { id: 'a3', time: 102, text: 'Spider is idle.', title: 'Spider', own: true }]);
  assert.deepEqual(RM.authHeaders({ phoneToken: ' tk_abc ' }), { Authorization: 'Bearer tk_abc' });
  assert.deepEqual(RM.authHeaders({}), {});
});

// A stand-in for ntfy.sh: posts become messages; polls return them.
function fakeNtfy() {
  const topics = {}, calls = [];
  let seq = 0, clock = 1700000000000;
  const f = async (url, opts = {}) => {
    calls.push({ url, opts });
    const u = new URL(url);
    if ((opts.method || 'GET') === 'POST') {
      const tags = String((opts.headers || {}).Tags || '').split(',').filter(Boolean);
      (topics[u.pathname] = topics[u.pathname] || []).push({ id: 'm' + (++seq), time: Math.floor(clock / 1000), event: 'message', message: String(opts.body), tags });
      return { ok: true, status: 200, text: async () => '{}' };
    }
    if (f.down) throw new Error('network down');
    if (f.status) return { ok: false, status: f.status, text: async () => '' };
    const topic = u.pathname.replace(/\/json$/, '');
    const since = u.searchParams.get('since');
    const all = topics[topic] || [];
    const ids = all.map((m) => m.id);
    const out = /^\d+$/.test(since) ? all.filter((m) => m.time >= +since) : (ids.includes(since) ? all.slice(ids.indexOf(since) + 1) : all);
    return { ok: true, status: 200, text: async () => out.map((m) => JSON.stringify(m)).join('\n') };
  };
  f.topics = topics; f.calls = calls; f.now = () => clock; f.tick = (ms) => { clock += ms; };
  f.send = (topic, text, ageSec = 0) => (topics[topic] = topics[topic] || []).push({ id: 'm' + (++seq), time: Math.floor(clock / 1000) - ageSec, event: 'message', message: text });
  return f;
}

test('the link: reads from now on, answers on the topic, skips its own words, old commands and floods', async () => {
  const f = fakeNtfy();
  const settings = { remotePhone: true, remoteTopic: 'https://ntfy.test/cmds', phoneToken: 'tk_1', remoteMaxAge: 120, remoteRate: 3 };
  const got = [], logs = [];
  const link = new RM.RemoteLink({ settings: () => settings, fetch: f, now: f.now, log: (i, t) => logs.push(t),
    onCommand: async (text, ch) => { got.push([text, ch]); return `did ${text}`; } });
  f.send('/cmds', 'stop', 30);                      // sent before Spider listened: never done
  await link.poll();
  assert.deepEqual(got, [], 'nothing from before it listened');
  assert.match(f.calls[0].url, /\/cmds\/json\?poll=1&since=1700000000$/);
  assert.equal(f.calls[0].opts.headers.Authorization, 'Bearer tk_1', 'the access token goes with every check');
  f.tick(5000);
  f.send('/cmds', 'status');
  await link.poll();
  assert.deepEqual(got, [['status', 'phone']]);
  const post = f.calls.find((c) => c.opts.method === 'POST');
  assert.equal(post.url, 'https://ntfy.test/cmds');
  assert.equal(post.opts.body, 'did status');
  assert.equal(post.opts.headers.Tags, 'spider,remote');
  assert.equal(post.opts.headers.Authorization, 'Bearer tk_1');
  f.tick(5000);
  await link.poll();                                // its own reply comes back: never answered
  assert.deepEqual(got, [['status', 'phone']]);
  assert.equal(link.info.replies, 1);
  f.send('/cmds', 'pause', 600);                    // ten minutes old: left alone
  await link.poll();
  assert.equal(got.length, 1);
  assert.equal(link.info.ignored, 1);
  assert.ok(logs.some((l) => /left alone/.test(l)));
  for (const t of ['a', 'b', 'c', 'd', 'e']) f.send('/cmds', t);   // a flood: 3 a minute here
  await link.poll();
  assert.deepEqual(got.slice(1).map((x) => x[0]), ['a', 'b'], 'with one already this minute, two more fit');
  assert.ok(logs.some((l) => /more than 3 commands in a minute/.test(l)));
  f.tick(61000);
  f.send('/cmds', 'resume');
  await link.poll();
  assert.equal(got[got.length - 1][0], 'resume', 'a minute later it listens again');
  assert.equal(link.info.handled, got.length);
});

test('the link: off, no topic, a broken topic, and switched back on starts from then', async () => {
  const f = fakeNtfy();
  const settings = { remotePhone: false, remoteTopic: 'https://ntfy.test/cmds' };
  const logs = [];
  const link = new RM.RemoteLink({ settings: () => settings, fetch: f, now: f.now, log: (i, t) => logs.push(t), onCommand: async () => 'x' });
  assert.equal(link.on(), false);
  settings.remotePhone = true; settings.remoteTopic = '';
  assert.equal(link.on(), false, 'no topic, no phone address: nothing to read');
  settings.remoteTopic = 'https://ntfy.test/cmds';
  assert.equal(link.on(), true);
  f.down = true;
  await link.poll().catch((e) => link.failed(e));
  await link.poll().catch((e) => link.failed(e));
  assert.equal(link.fails, 2);
  assert.equal(logs.filter((l) => /cannot read your command topic/.test(l)).length, 1, 'said once');
  assert.ok(link.every() > 10000, 'and it tries less often');
  f.down = false; f.status = 401;
  await link.poll().catch((e) => link.failed(e));
  assert.match(link.info.error, /401 \(check the access token\)/);
  f.status = 0;
  await link.poll();
  assert.equal(link.fails, 0);
  assert.ok(logs.some((l) => /answers again/.test(l)));
  settings.remotePhone = false;
  link.poke();
  assert.equal(link.since, null, 'switched off: the next time starts from then');
  link.stopListening();
});

test('6.0: "Read commands sent while Spider was closed" catches up, but never past the age limit', async () => {
  const f = fakeNtfy();
  const settings = { remotePhone: true, remoteTopic: 'https://ntfy.test/cmds', remoteMaxAge: 120, remoteCatchUp: true };
  const got = [];
  const link = new RM.RemoteLink({ settings: () => settings, fetch: f, now: f.now, log: () => {},
    onCommand: async (text) => { got.push(text); return 'ok'; } });
  f.send('/cmds', 'do find the price of milk', 90);      // sent on the way home, 90 seconds before Spider opened
  f.send('/cmds', 'stop', 600);                          // ten minutes old: older than the limit
  await link.poll();
  assert.match(f.calls[0].url, /since=1699999880$/, 'from as long ago as the oldest command Spider still does');
  assert.deepEqual(got, ['do find the price of milk'], 'the recent one is done, the old one is not');
  assert.equal(link.info.ignored, 0, 'the old one was never even fetched');
  // off (as Spider ships): from the moment it listened
  const g = fakeNtfy(); const got2 = [];
  const off = new RM.RemoteLink({ settings: () => Object.assign({}, settings, { remoteCatchUp: false }), fetch: g, now: g.now, log: () => {},
    onCommand: async (text) => { got2.push(text); return 'ok'; } });
  g.send('/cmds', 'status', 30);
  await off.poll();
  assert.deepEqual(got2, []);
  assert.equal(SET.riskOf('remoteCatchUp', true), 'caution', 'turning it on asks for one more click');
});

test('6.0: words for the SPHERE website are one short line, with card numbers and passwords hidden', async () => {
  const { siteWords } = await import('../extension/lib/engine.js');
  assert.equal(siteWords('Log in with password hunter2 and pay 4111 1111 1111 1111'), 'Log in with password •••• and pay ••••');
  assert.equal(siteWords('PIN: 1234 for the door'), 'PIN: •••• for the door');
  assert.equal(siteWords('my code is 998877'), 'my code is ••••');
  assert.equal(siteWords('a pinch of salt, passing the codes'), 'a pinch of salt, passing the codes', 'only whole words');
  assert.equal(siteWords('line one\n\tline two'), 'line one line two');
  assert.equal(siteWords('x'.repeat(300)).length, 120);
  assert.equal(siteWords(null), '');
});

test("a waiting card's phone alert says how to answer it, only when you can", () => {
  const base = { remotePhone: true, remoteAnswers: true, phoneUrl: 'https://ntfy.sh/alerts' };
  assert.equal(replyHint('waiting', base), '\nReply here: allow, skip or status');
  assert.equal(replyHint('waiting', { ...base, remotePin: '12ab' }), '\nReply here: your PIN, then allow, skip or status');
  assert.equal(replyHint('waiting', { ...base, remoteTopic: 'https://ntfy.sh/cmds' }), '\nAnswer on your command topic: allow, skip or status');
  assert.equal(replyHint('done', base), '');
  assert.equal(replyHint('waiting', { ...base, remoteAnswers: false }), '');
  assert.equal(replyHint('waiting', { ...base, remotePhone: false }), '');
  assert.equal(replyHint('waiting', { remotePhone: true, remoteAnswers: true }), '', 'no topic at all');
});

test('6.5.3 the answer going back is heard by the panel (a move of its own), and a broken hook never stops the link', async () => {
  const f = fakeNtfy();
  const settings = { remotePhone: true, remoteTopic: 'https://ntfy.test/cmds', remoteMaxAge: 120, remoteRate: 30 };
  const replied = [];
  const link = new RM.RemoteLink({ settings: () => settings, fetch: f, now: f.now, log: () => {},
    onCommand: async (text) => (text === 'quiet' ? '' : `did ${text}`), onReplied: (text, ok) => replied.push([text, ok]) });
  await link.poll();
  f.tick(5000);
  f.send('/cmds', 'status');
  f.send('/cmds', 'quiet');                          // nothing to answer: nothing goes back, nothing is drawn
  await link.poll();
  assert.deepEqual(replied, [['did status', true]]);
  const g = fakeNtfy();
  const broken = new RM.RemoteLink({ settings: () => settings, fetch: g, now: g.now, log: () => {},
    onCommand: async (text) => `did ${text}`, onReplied: () => { throw new Error('a picture that broke'); } });
  await broken.poll();
  g.tick(5000);
  g.send('/cmds', 'pause');
  await broken.poll();
  assert.equal(broken.info.replies, 1, 'the answer still went');
  assert.equal(broken.info.handled, 1);
});
