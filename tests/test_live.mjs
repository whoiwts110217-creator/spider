// The live feed (6.1, extension/lib/live.js): what goes to your phone as Spider works, when, and
// what never does. A fake clock stands in for time; a list stands in for ntfy.
// Run: node --test tests/test_live.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { LiveFeed, stepKind, composeLive } from '../extension/lib/live.js';
import * as RM from '../extension/lib/remote.js';
import * as SET from '../extension/lib/settings.js';

// A feed with a fake clock; sent: what reached the "phone"; notes: what the ledger heard.
function rig(settings, more = {}) {
  const s = Object.assign({ remoteLive: 'asked', remoteLiveEvery: 10 }, settings);
  const sent = [], notes = [], timers = [];
  let now = 1_000_000, busy = false;
  const feed = new LiveFeed(Object.assign({
    settings: () => s,
    send: async (text, o) => {
      if (more.slow) await new Promise((res) => setTimeout(res, 20));            // the network takes its time
      sent.push({ text, urgent: !!(o && o.urgent), at: now });
      return more.fail ? false : true;
    },
    canSend: () => (more.canSend ? more.canSend() : true),
    busy: () => busy,
    note: (what, data) => notes.push({ what, data }),
    now: () => now,
    later: (fn, ms) => { const t = { fn, at: now + ms, done: false }; timers.push(t); return t; },
    cancel: (t) => { if (t) t.done = true; },
  }, more.hooks || {}));
  const tick = async (ms) => {
    const end = now + ms;
    for (;;) {
      const due = timers.filter((t) => !t.done && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      now = Math.max(now, due.at); due.done = true; due.fn();
      await new Promise((r) => setImmediate(r));
    }
    now = end;
    await new Promise((r) => setImmediate(r));
  };
  // what engine.signal does: the whole state, and what changed now
  let main = {};
  const sig = (patch, worker) => {
    const live = worker ? Object.assign({}, worker.live, patch, { worker: worker.n }) : Object.assign({}, main, patch);
    if (worker) worker.live = live; else main = live;
    feed.see(live, patch);
    return live;
  };
  const settle = () => new Promise((r) => setImmediate(r));
  return { feed, s, sent, notes, sig, tick, settle, setBusy: (b) => { busy = b; }, now: () => now };
}

// One plain task: start, two steps, a card that waits, the end.
async function oneTask(r, tid = 'T-0007', words = {}) {
  r.setBusy(true);
  r.sig({ state: 'thinking', tid, task: words.task || 'find the price of the blue widget', step: 0, cap: 'Starting', next: '', last: '' });
  r.sig({ state: 'thinking', step: 1 });
  r.sig({ next: 'Click [3] link "Products"', route: 'page' });
  r.sig({ state: 'browser', cap: 'Clicking' });
  r.sig({ last: words.last1 || 'Clicked [3] link "Products"' });
  r.sig({ state: 'thinking', step: 2 });
  r.sig({ next: words.next2 || 'Type [5] "4111 1111 1111 1111"', route: 'page' });
  r.sig({ state: 'waiting', cap: 'Waiting for you' });
  await r.settle();
  r.sig({ state: 'browser', cap: 'Typing' });
  r.sig({ last: 'FAILED: there is no [5] on this page.' });
  await r.tick(20000);
  r.sig({ state: 'done', cap: 'DONE', result: words.result || 'The blue widget costs $19', next: '' });
  r.setBusy(false);
  await r.settle(); await r.settle();
}

test('step kinds and messages: the kind of each step, newest lines kept', () => {
  assert.equal(stepKind('Click [3] link "Buy"'), 'click');
  assert.equal(stepKind('Open https://example.com'), 'open');
  assert.equal(stepKind('  type [2] "x"'), 'type');
  assert.equal(stepKind(''), 'step');
  assert.equal(stepKind('{weird}'), 'weird');
  assert.equal(composeLive(['a', 'b']), 'a\nb');
  const many = Array.from({ length: 200 }, (_, i) => `line ${i} ${'x'.repeat(20)}`);
  const c = composeLive(many);
  assert.ok(c.length <= 1500, 'one message stays short');
  assert.match(c, /^\(\d+ earlier lines left out\)\n/);
  assert.ok(c.endsWith('line 199 ' + 'x'.repeat(20)), 'the newest line is kept');
});

test('off as Spider ships: the setting, its risk, and nothing goes', async () => {
  const d = SET.defaults();
  assert.equal(d.remoteLive, 'off');
  assert.equal(SET.def('remoteLive').kind, 'protection');
  assert.ok(SET.def('remoteLive').offMeans, 'it says what switching it on means');
  assert.equal(SET.riskOf('remoteLive', 'asked'), 'caution');
  assert.equal(SET.riskOf('remoteLive', 'always'), 'caution');
  assert.equal(d.remoteLiveEvery, 10);
  assert.equal(SET.validate('remoteLiveEvery', 2).ok, false, 'at most one message every 3 seconds');
  assert.equal(d.remoteScreens, false);
  assert.equal(SET.riskOf('remoteScreens', true), 'danger');
  const r = rig({ remoteLive: 'off' });
  assert.match(r.feed.start(), /The live feed is off/);
  await oneTask(r);
  assert.equal(r.sent.length, 0, 'off: not one message');
  assert.equal(r.feed.state().mode, 'off');
});

test('"When you send live": nothing until you ask, then each step, and it ends with the task', async () => {
  const r = rig({ remoteLive: 'asked' });
  await oneTask(r, 'T-0006');
  assert.equal(r.sent.length, 0, 'not asked: nothing goes');
  const said = r.feed.start();
  assert.match(said, /Live feed on for the next task/);
  assert.match(said, /Steps say only their kind/, 'it says task details are off');
  await oneTask(r, 'T-0007');
  const all = r.sent.map((m) => m.text).join('\n');
  assert.match(all, /T-0007 started/);
  assert.match(all, /step 1 click/);
  assert.match(all, /T-0007 waits for you \(your PIN if you set one, then allow, skip or status\)/);
  assert.match(all, /step 2 type \(did not work\)/);
  assert.match(all, /T-0007 done/);
  assert.match(all, /The live feed is off now: send live again/);
  // coarse: no task words, no step words, no result words
  for (const w of ['blue widget', 'Products', '4111', '$19']) assert.ok(!all.includes(w), 'never without details: ' + w);
  // the card and the end went at once (urgent), the rest gathered
  const card = r.sent.find((m) => /waits for you/.test(m.text));
  assert.ok(card.urgent && /started/.test(card.text) && /step 1 click/.test(card.text), 'the steps before the card go with it');
  assert.ok(r.sent[r.sent.length - 1].urgent, 'the end goes at once');
  assert.equal(r.feed.wanted, false, 'the feed ended with the task');
  await oneTask(r, 'T-0008');
  assert.ok(!r.sent.some((m) => /T-0008/.test(m.text)), 'the next task: not without asking again');
  const led = r.notes.filter((n) => n.what === 'task');
  assert.deepEqual(led.map((n) => n.data.tid), ['T-0007']);
  assert.equal(led[0].data.messages, r.sent.length, 'the ledger line counts the messages');
});

test('details on: the steps own words, with card numbers and passwords hidden', async () => {
  const r = rig({ remoteLive: 'asked', phoneDetails: true });
  r.feed.start();
  await oneTask(r, 'T-0009', { task: 'log in with password hunter2 and find the price', next2: 'Type [5] "4111 1111 1111 1111"' });
  const all = r.sent.map((m) => m.text).join('\n');
  assert.match(all, /T-0009 started: log in with password •••• and find the price/);
  assert.match(all, /step 1 click: Clicked \[3\] link "Products"/);
  assert.match(all, /waits for you: Type \[5\] "••••"/);
  assert.match(all, /T-0009 done: The blue widget costs \$19/);
  assert.ok(!all.includes('hunter2') && !all.includes('4111'), 'secrets never go');
});

test('"Every task": from start to end; quiet mutes this task only; live brings it back', async () => {
  const r = rig({ remoteLive: 'always', remoteLiveEvery: 5 });
  assert.match(r.feed.start(), /with every task/);
  r.feed.wanted = false;                              // ("always" does not need it)
  await oneTask(r, 'T-0010');
  assert.ok(r.sent.some((m) => /T-0010 done/.test(m.text)));
  assert.ok(!r.sent.some((m) => /live feed is off now/i.test(m.text)), '"Every task" keeps going');
  const before = r.sent.length;
  r.setBusy(true);
  r.sig({ state: 'thinking', tid: 'T-0011', task: 'x', step: 0, next: '', last: '' });
  assert.match(r.feed.quiet(), /muted for the rest of this task/);
  r.sig({ state: 'thinking', step: 1 }); r.sig({ next: 'Scroll down' }); r.sig({ last: 'Scrolled' });
  r.sig({ state: 'done', cap: 'DONE', result: 'ok' });
  r.setBusy(false);
  await r.tick(30000);
  assert.equal(r.sent.length, before, 'muted: nothing about T-0011');
  assert.equal(r.feed.state().dropped >= 1, true, 'the line waiting when you said quiet was dropped');
  await oneTask(r, 'T-0012');
  assert.ok(r.sent.some((m) => /T-0012 started/.test(m.text)), 'the next task flows again');
  assert.match(r.feed.quiet(), /Nothing is being sent now/);
});

test('quiet in the middle of a task: the rest stays quiet, and the ledger still counts what went', async () => {
  const r = rig({ remoteLive: 'asked' });
  r.feed.start();
  r.setBusy(true);
  r.sig({ state: 'thinking', tid: 'T-0015', task: 'x', step: 0, next: '', last: '' });
  await r.tick(1000);
  assert.equal(r.sent.length, 1, 'the start went');
  assert.equal(r.feed.quiet(), 'Live feed stopped.');
  r.sig({ state: 'thinking', step: 1 }); r.sig({ next: 'Scroll down' }); r.sig({ last: 'Scrolled' });
  r.sig({ state: 'done', cap: 'DONE', result: 'ok' });
  r.setBusy(false);
  await r.tick(30000);
  assert.equal(r.sent.length, 1, 'nothing after quiet, not even the end');
  assert.deepEqual(r.notes.filter((n) => n.what === 'task').map((n) => [n.data.tid, n.data.messages]), [['T-0015', 1]]);
  assert.equal(r.feed.quiet(), 'The live feed was not on.');
});

test('one message at most every N seconds; the card and the end do not wait', async () => {
  const r = rig({ remoteLive: 'always', remoteLiveEvery: 10 });
  r.setBusy(true);
  r.sig({ state: 'thinking', tid: 'T-0020', task: 'x', step: 0, next: '', last: '' });
  for (let i = 1; i <= 6; i++) {
    r.sig({ state: 'thinking', step: i }); r.sig({ next: 'Scroll down' }); r.sig({ last: 'Scrolled ' + i });
    await r.tick(1500);
  }
  await r.tick(30000);
  const at = r.sent.map((m) => m.at);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= 10000, 'at most one every 10 seconds');
  const all = r.sent.map((m) => m.text).join('\n');
  for (let i = 1; i <= 6; i++) assert.match(all, new RegExp(`step ${i} scroll`), 'no step left out');
  assert.ok(r.sent.length <= 3, 'six steps in nine seconds: a few messages, not six');
});

test('a swarm: each worker says its number; the swarm says its start and end once', async () => {
  const r = rig({ remoteLive: 'always', remoteLiveEvery: 3 });
  const w1 = { n: 1, live: {} }, w2 = { n: 2, live: {} };
  r.setBusy(true);
  r.sig({ state: 'thinking', tid: 'S-0001', task: 'Swarm: 2 tasks', step: 0, next: '', last: '' });
  r.sig({ state: 'thinking', tid: 'T-0031', task: 'a', step: 0, next: '', last: '' }, w1);
  r.sig({ state: 'thinking', tid: 'T-0032', task: 'b', step: 0, next: '', last: '' }, w2);
  r.sig({ state: 'thinking', step: 1 }, w1); r.sig({ next: 'Open https://a.test' }, w1); r.sig({ last: 'Opened' }, w1);
  r.sig({ state: 'thinking', step: 1 }, w2); r.sig({ next: 'Click [2] "Go"' }, w2);
  r.sig({ state: 'waiting' }, w2);
  r.sig({ state: 'waiting', step: 0, cap: 'Swarm: 1 working, 1 waiting for you, 0 of 2 finished' });   // the swarm's own line
  await r.settle();
  r.sig({ state: 'done', cap: 'DONE', result: 'a done' }, w1);
  r.sig({ state: 'done', cap: 'DONE', result: 'b done' }, w2);
  const urgentBeforeEnd = r.sent.filter((m) => m.urgent).length;
  r.sig({ state: 'done', cap: 'Swarm done', result: '2 of 2 done' });
  r.setBusy(false);
  await r.tick(10000);
  const all = r.sent.map((m) => m.text).join('\n');
  assert.match(all, /S-0001 started/);
  assert.match(all, /#1 T-0031 started/);
  assert.match(all, /#1 step 1 open/);
  assert.match(all, /#2 T-0032 waits for you/);
  assert.equal((all.match(/waits for you/g) || []).length, 1, 'the swarm itself does not say it again');
  assert.match(all, /#1 T-0031 done/);
  assert.match(all, /#2 T-0032 done/);
  assert.match(all, /S-0001 done/);
  assert.equal(urgentBeforeEnd, 1, 'a worker that finishes waits for the next message; only the card went at once');
  assert.ok(r.sent[r.sent.length - 1].urgent, 'the swarm end goes at once');
  assert.deepEqual(r.notes.filter((n) => n.what === 'task').map((n) => n.data.tid), ['S-0001'], 'one ledger line for the swarm');
});

test('never from a panel that does not listen; switched off meanwhile: what waits is dropped', async () => {
  let can = false;
  const r = rig({ remoteLive: 'always' }, { canSend: () => can });
  await oneTask(r, 'T-0040');
  assert.equal(r.sent.length, 0, 'not the listening panel (or the phone is off): nothing goes');
  can = true;
  r.setBusy(true);
  r.sig({ state: 'thinking', tid: 'T-0041', task: 'x', step: 0, next: '', last: '' });
  r.sig({ state: 'thinking', step: 1 }); r.sig({ next: 'Scroll down' }); r.sig({ last: 'Scrolled' });
  r.s.remoteLive = 'off';                                 // you switched it off before the message went
  await r.tick(30000);
  assert.equal(r.sent.length, 0, 'switched off: the waiting lines never go');
  assert.ok(r.feed.state().dropped >= 2);
});

test('a phone alert to the same topic says the card: the feed does not say it twice', async () => {
  const r = rig({ remoteLive: 'always' }, { hooks: { alertCovers: () => true } });
  await oneTask(r, 'T-0050');
  const all = r.sent.map((m) => m.text).join('\n');
  assert.ok(!/waits for you/.test(all), 'the alert says it');
  assert.match(all, /T-0050 started/, 'the steps before the card still went');
  const firstAt = r.sent[0].at;
  assert.ok(firstAt <= 1_000_000 + 1000, 'and they went at once, before the alert');
});

test('the ledger counts every message, even one still on its way when the task ends', async () => {
  const r = rig({ remoteLive: 'always', remoteLiveEvery: 3 }, { slow: true });
  const w1 = { n: 1, live: {} };
  r.setBusy(true);
  r.sig({ state: 'thinking', tid: 'S-0009', task: 'Swarm: 1 task', step: 0, next: '', last: '' });
  r.sig({ state: 'thinking', tid: 'T-0091', task: 'a', step: 0, next: '', last: '' }, w1);
  await r.tick(1000);
  await new Promise((res) => setTimeout(res, 60));
  r.sig({ state: 'idle', cap: 'STOPPED', result: 'stopped by you' }, w1);
  r.sig({ state: 'idle', cap: 'Swarm stopped', result: '0 of 1 done' });
  r.setBusy(false);
  await new Promise((res) => setTimeout(res, 120));
  assert.equal(r.sent.length, 2);
  assert.deepEqual(r.notes.filter((n) => n.what === 'task').map((n) => [n.data.tid, n.data.messages]), [['S-0009', 2]]);
});

test('a message that does not go is counted, and Spider carries on', async () => {
  const r = rig({ remoteLive: 'always' }, { fail: true });
  await oneTask(r, 'T-0060');
  assert.ok(r.feed.state().failed >= 1);
  assert.equal(r.feed.state().sent, 0);
  assert.equal(r.notes.filter((n) => n.what === 'task').length, 0, 'no ledger line for messages that never went');
});

test('remote commands: live, quiet and screen; their rules and the help', () => {
  const P = (t, pin) => RM.parseCommand(t, pin);
  for (const [t, cmd] of [['live', 'live'], ['follow', 'live'], ['quiet', 'quiet'], ['mute', 'quiet'], ['screen', 'screen'], ['screenshot', 'screen'], ['picture', 'screen']]) {
    assert.equal(P(t).cmd, cmd, t);
  }
  assert.equal(P('screen 2').arg, '2');
  assert.equal(P('1234 screen #3', '1234').arg, '#3');
  assert.equal(P('screen').cls, 'see');
  const d = SET.defaults();
  const on = { ...d, remotePhone: true };
  const M = (t, s, ch = 'phone') => RM.mayRun(P(t, s.remotePin), { channel: ch, settings: s });
  assert.equal(M('live', on).setting, 'remoteLive', 'the live feed is off as Spider ships');
  assert.equal(M('live', { ...on, remoteLive: 'asked' }).ok, true, 'no PIN set: live is a watch command, like status');
  assert.equal(M('quiet', on).ok, true, 'quiet always works');
  const pin = { ...on, remotePin: '12ab', remoteLive: 'always', remoteScreens: true };
  assert.equal(M('live', pin).setting, 'remotePin', 'with a PIN set, live needs it');
  assert.equal(M('12ab live', pin).ok, true);
  assert.equal(M('quiet', pin).ok, true, 'quiet needs no PIN (like stop)');
  assert.equal(M('quiet', { ...pin }, 'sphere').ok, false, 'phone only');
  assert.equal(M('screen', on).setting, 'remoteNoPin', 'a picture with no PIN set needs the no-PIN switch');
  assert.equal(M('screen', { ...on, remoteNoPin: true }).setting, 'remoteScreens', 'then its own switch');
  assert.equal(M('screen', { ...on, remoteNoPin: true, remoteScreens: true }).ok, true);
  assert.equal(M('screen', pin).setting, 'remotePin');
  assert.equal(M('12ab screen', { ...pin, remoteScreens: false }).setting, 'remoteScreens');
  assert.equal(M('12ab screen 2', pin).ok, true);
  assert.match(M('screen', { ...pin, remoteSphere: true }, 'sphere').why, /goes to your phone/);
  assert.match(M('live', { ...pin, remoteSphere: true }, 'page').why, /goes to your phone/);
  const h = RM.helpText(d);
  assert.match(h, /The live feed is off/);
  assert.match(h, /Pictures of the page are off/);
  assert.match(h, /status · stop · pause · resume/, 'the old list stays as it was');
  const h2 = RM.helpText({ remoteLive: 'asked', remoteScreens: true, remotePin: '12ab' });
  assert.match(h2, /Live feed: live · quiet/);
  assert.match(h2, /Pictures: screen · screen 2/);
  assert.match(h2, /stop and quiet need none/);
  assert.ok(!/live/.test(RM.helpText({ remoteLive: 'always', remoteSphere: true }, 'sphere')), 'the website is not told about phone-only commands');
});

test('the topic gets the live text and the picture the way ntfy takes them', async () => {
  const posts = [];
  const link = new RM.RemoteLink({ settings: () => ({ remotePhone: true, remoteTopic: 'https://ntfy.test/t1', phoneToken: 'tk' }),
    fetch: async (url, o) => { posts.push({ url, o }); return { ok: true, status: 200 }; } });
  assert.equal(await link.sendLive('T-1 started\nstep 1 click', false), true);
  assert.equal(posts[0].o.body, 'T-1 started\nstep 1 click', 'its lines kept');
  assert.equal(posts[0].o.headers.Priority, 'low', 'quiet on the phone');
  assert.equal(posts[0].o.headers.Tags, 'spider,live', 'tagged spider: never read back as a command');
  assert.equal(posts[0].o.headers.Authorization, 'Bearer tk');
  await link.sendLive('T-1 waits for you', true);
  assert.equal(posts[1].o.headers.Priority, 'default', 'a card or an end: the phone sounds');
  const jpeg = RM.pictureBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64'));
  assert.deepEqual([...jpeg.slice(0, 3)], [0xff, 0xd8, 0xff]);
  const r = await link.sendPicture(jpeg, '#2 · T-0032 · step 4 · Café', 'spider-T-0032-2-step4.jpg');
  assert.equal(r.ok, true);
  const h = posts[2].o.headers;
  assert.equal(h.Filename, 'spider-T-0032-2-step4.jpg');
  assert.match(h.Message, /^=\?UTF-8\?B\?.+\?=$/, 'words that are not ASCII go RFC 2047');
  assert.equal(Buffer.from(h.Message.slice(10, -2), 'base64').toString('utf8'), '#2 · T-0032 · step 4 · Café');
  assert.equal(h.Tags, 'spider,remote,picture');
  assert.ok(posts[2].o.body instanceof Blob && posts[2].o.body.type === 'image/jpeg');
  assert.equal(link.info.live, 2);
  assert.equal(link.info.pictures, 1);
  const off = new RM.RemoteLink({ settings: () => ({}), fetch: async () => { throw new Error('never'); } });
  assert.equal(await off.sendLive('x'), false, 'no topic: nothing goes');
});
