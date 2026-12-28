// remote.js -- remote control (6.0): your phone, any message, and the SPHERE website.
//
// One small command language for every way in:
//   - Your phone, or any message. Spider reads an ntfy.sh topic (Settings, Remote control) and
//     answers on the same topic. Send to it from the ntfy app, a browser, an iPhone Shortcut or
//     Android Tasker ("Hey Siri, Spider stop"), or anything else that can post to a web address.
//   - The SPHERE website (cavemanfocus.si, or your own copy on this PC): its Stop, Pause and Resume buttons.
//   - Spider's own SPHERE page: the same three buttons.
// Spider listens only while its panel is open. Every command, done or refused, goes in the silk
// ledger (actor REMOTE) and in the panel's log, so you always see what came from afar.
//
// As Spider ships, all of it is off. Switched on, the phone and the website can see the state
// word, stop, pause and resume. Answering cards and starting tasks each have their own switch,
// risky cards (send, pay, delete, agree, log in) their own again, and so does working without a PIN.
// Nothing here is looser than at the PC: a task started from afar goes through the same approvals.
// 6.1: "live" sends each step to your phone as it happens (lib/live.js) and "screen" sends a
// picture of the page Spider works on; each has its own switch, off as Spider ships.

import { clean } from './util.js';

// cls: watch (only looks) · brake (stops or pauses: always the safe way) · control (carries on
// with what you started) · answer (answers the card that waits) · start (starts something new) ·
// see (a picture of the page: 6.1). phone: only from your phone (what it sends goes there).
export const COMMANDS = [
  { cmd: 'help', cls: 'watch', words: ['help', 'commands', 'h'], use: 'help', says: 'this list' },
  { cmd: 'status', cls: 'watch', words: ['status', 'state', '?', 'where', 'what'], use: 'status', says: 'what Spider is doing now' },
  { cmd: 'stop', cls: 'brake', words: ['stop', 'halt', 'abort', 'cancel', 'kill', 'enough'], arg: 'number', use: 'stop', says: 'stops everything (every swarm worker too); "stop 2" stops only task #2 of a swarm (6.6)' },
  { cmd: 'pause', cls: 'brake', words: ['pause', 'hold'], arg: 'number', use: 'pause', says: 'pauses at the next safe point; "pause 2" pauses only task #2 of a swarm (6.6.2)' },
  { cmd: 'resume', cls: 'control', words: ['resume', 'continue', 'unpause'], arg: 'number', use: 'resume', says: 'carries on after a pause; "resume 2" carries on only task #2 of a swarm (6.6.2)' },
  { cmd: 'allow', cls: 'answer', words: ['allow', 'yes', 'ok', 'okay', 'approve', 'y'], use: 'allow', says: 'Allow (or Run) on the card that waits' },
  { cmd: 'skip', cls: 'answer', words: ['skip', 'no', 'deny', 'n'], use: 'skip', says: 'Skip (or Cancel) on the card that waits' },
  { cmd: 'pick', cls: 'answer', words: ['pick', 'choose', 'option'], arg: true, use: 'pick 2', says: 'the 2nd button on a card with choices' },
  { cmd: 'answer', cls: 'answer', words: ['answer', 'reply', 'say'], arg: true, use: 'answer <words>', says: 'answers a card that asks you something' },
  { cmd: 'do', cls: 'start', words: ['do', 'task', 'start'], arg: true, use: 'do <task>', says: 'starts a task in a new tab' },
  { cmd: 'swarm', cls: 'start', words: ['swarm'], arg: true, use: 'swarm <task> ; <task>', says: 'starts several tasks at once' },
  { cmd: 'read', cls: 'start', words: ['read', 'crawl'], arg: true, use: 'read <site> look for <words>', says: 'reads a site (Read site); "look for" finds words on every page (6.5.4)' },
  { cmd: 'brain', cls: 'start', words: ['brain', 'use'], arg: 'maybe', use: 'brain <name>', says: 'chooses the AI that plans each step (alone: says which)' },
  { cmd: 'live', cls: 'watch', phone: true, words: ['live', 'feed', 'follow'], use: 'live', says: 'sends each step here as it happens' },
  { cmd: 'quiet', cls: 'brake', phone: true, words: ['quiet', 'mute', 'silence', 'shh'], use: 'quiet', says: 'stops the live feed' },
  { cmd: 'screen', cls: 'see', phone: true, words: ['screen', 'screenshot', 'picture', 'pic', 'photo', 'snap', 'show'], arg: 'maybe', use: 'screen', says: 'a picture of the page Spider works on (screen 2: swarm worker 2)' },
];

const BY_WORD = new Map(COMMANDS.flatMap((c) => c.words.map((w) => [w, c])));
export const CHANNELS = { phone: 'your phone', sphere: 'the SPHERE website', page: 'Spider\'s SPHERE page' };

// "1234 allow", "Spider, stop!", "/status", "hey spider pause", "swarm a ; b", "run" -> one command.
// pin: your PIN (Settings, Remote control), or '' for none. A PIN goes first ("1234 allow", or "pin 1234 allow").
// Returns null for an empty message, { cmd: null, word } for words Spider does not know.
export function parseCommand(text, pin = '') {
  let t = String(text == null ? '' : text).trim();
  if (!t) return null;
  t = t.replace(/^\/+/, '').replace(/^(?:(?:hey|ok|okay)[\s,]+)?spider\b[\s,:!.-]*/i, '').trim();
  let pinGiven = false, pinOk = false;
  const m = /^(pin[\s:]*)?([A-Za-z0-9]{3,12})[\s,:]+([\s\S]+)$/i.exec(t);
  if (m) {
    const want = String(pin || '');
    const next = (m[3].trim().split(/\s+/)[0] || '').toLowerCase().replace(/[.!?,;:]+$/, '');
    const known = BY_WORD.has(next) || next === 'run';
    if (want && m[2] === want) { pinGiven = true; pinOk = true; t = m[3].trim(); }
    else if (m[1] || (/\d/.test(m[2]) && known)) { pinGiven = true; t = m[3].trim(); }   // a PIN (it has a digit, a command follows), but not yours
  }
  if (!t) return null;
  const lines = t.split(/\r?\n/);
  const hm = /^(\S+)\s*([\s\S]*)$/.exec(lines[0].trim()) || ['', '', ''];
  const w0 = hm[1].toLowerCase();
  const word = w0.length > 1 ? w0.replace(/[.!?,;:]+$/, '') : w0;
  const arg = [hm[2], ...lines.slice(1)].join('\n').trim();
  let c = BY_WORD.get(word);
  if (word === 'run') c = BY_WORD.get(arg ? 'do' : 'allow');          // "run" alone: Run the plan; "run <task>": a task
  if (!c) return { cmd: null, word: hm[1] || t, arg, pinGiven, pinOk };
  // 6.6: "stop 2" (or "stop #2", "stop task 2") names one task of a swarm; any other words after stop are dropped,
  // so "stop now please" still stops everything
  const num = c.arg === 'number' ? (/^(?:task|number|no\.?)?\s*#?\s*(\d{1,2})$/i.exec(arg) || [])[1] || '' : null;
  return { cmd: c.cmd, cls: classOf({ cmd: c.cmd, arg }), word, arg: num != null ? num : c.arg ? arg : '', pinGiven, pinOk };
}

export function classOf(c) {
  if (!c || !c.cmd) return '';
  if (c.cmd === 'brain' && !c.arg) return 'watch';                     // "brain" alone only says which
  const d = COMMANDS.find((x) => x.cmd === c.cmd);
  return d ? d.cls : '';
}

// 6.5.4: "read example.com look for refund, returns" -> { site, find }. "find" or "for" work as well as "look for".
export function readArgs(arg) {
  const m = /^(\S+)(?:\s+(?:look(?:ing)?\s+for|find|for)\s+([\s\S]+))?$/i.exec(String(arg || '').trim());
  return m ? { site: m[1], find: (m[2] || '').trim() } : { site: '', find: '' };
}

// The tasks in a swarm command: one per line, or split with ";".
export function swarmLines(arg) {
  return String(arg || '').split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);
}

// May this command run? Every rule is one of your settings (Settings, Remote control).
// ctx: { channel: 'phone' | 'sphere' | 'page', settings, card: { type, risky } | null, locked: bool }
// -> { ok: true, cls } or { ok: false, why, setting }
export function mayRun(c, ctx = {}) {
  const s = ctx.settings || {};
  const ch = ctx.channel;
  const no = (why, setting) => ({ ok: false, why, setting: setting || '' });
  if (!c || !c.cmd) return no('Spider does not know that command (send help)');
  const cls = classOf(c);
  if (!CHANNELS[ch]) return no('it did not come a way Spider listens to');
  if (ch === 'phone' && s.remotePhone !== true) return no('remote control from your phone is off', 'remotePhone');
  if (ch === 'sphere' && s.remoteSphere !== true) return no('commands from the SPHERE website are off', 'remoteSphere');
  if (ch !== 'phone' && (cls === 'answer' || cls === 'start') && s.remoteSphereAll !== true) {
    return no('SPHERE can only see, stop, pause and resume Spider', 'remoteSphereAll');
  }
  const d = COMMANDS.find((x) => x.cmd === c.cmd) || {};
  if (d.phone && ch !== 'phone') return no('that one goes to your phone: send it from there');
  if (ch === 'phone') {
    const pinSet = !!String(s.remotePin || '').trim();
    const free = c.cmd === 'help' || c.cmd === 'stop' || c.cmd === 'quiet';   // stopping (and hushing) is always allowed: the safe way
    if (pinSet && !free && ctx.locked) return no(`too many wrong PINs: remote commands are locked for ${Number(s.remotePinLock) || 10} minutes (stop still works)`, 'remotePinTries');
    if (pinSet && !free && !c.pinOk) return no(c.pinGiven ? 'that PIN is wrong' : `that needs your PIN first, like: 1234 ${c.word || c.cmd}`, 'remotePin');
    if (!pinSet && (cls === 'answer' || cls === 'start' || cls === 'see') && s.remoteNoPin !== true) {
      return no('set a PIN first (Settings, Remote control), then put it before the command', 'remoteNoPin');
    }
  }
  if (c.cmd === 'live' && s.remoteLive !== 'asked' && s.remoteLive !== 'always') return no('the live feed is off', 'remoteLive');
  if (cls === 'see' && s.remoteScreens !== true) return no('pictures of the page are off', 'remoteScreens');
  if (cls === 'answer') {
    if (s.remoteAnswers !== true) return no('answering cards from afar is off', 'remoteAnswers');
    if (ctx.card && ctx.card.risky && c.cmd !== 'skip' && s.remoteRed !== true) {
      return no('that card is a risky step (it sends, pays, deletes, agrees or logs in), so it waits for you at the PC (skip and stop still work)', 'remoteRed');
    }
  }
  if (cls === 'start' && s.remoteTasks !== true) return no('starting tasks from afar is off', 'remoteTasks');
  return { ok: true, cls };
}

const STATE_WORD = { idle: 'idle', thinking: 'thinking', research: 'researching', browser: 'working in the browser', desktop: 'working on the desktop',
  python: 'running Python', tools: 'using tools', waiting: 'waiting for you', paused: 'paused', done: 'done', error: 'stopped with a problem', loop: 'in a work loop' };
const CARD_WORD = { approve: 'a step to allow or skip', plan: 'a plan to run or cancel', ask: 'a question (answer <words>)', choice: 'a choice (pick <number>)' };

// What Spider is doing, in one or two lines. Task, card and page details only with details: true
// (your phone: Settings, Notifications, "Put task details in phone alerts"; the SPHERE website:
// Settings, Connected apps, "Also show the task and next step on the SPHERE website", off as Spider ships).
// snap: { busy, state, tid, step, paused, task, card: { type, risky, title, buttons }, swarm: { working, waiting, done, total }, brain, last }
export function statusText(snap = {}, opts = {}) {
  const details = opts.details === true;
  const out = [];
  if (!snap.busy) out.push(`Spider is idle${snap.last ? ` (last: ${clean(snap.last, 60)})` : ''}`);
  else out.push(`Spider is ${snap.paused ? 'paused' : (STATE_WORD[snap.state] || 'working')}${snap.tid ? ' on ' + snap.tid : ''}${snap.step ? ', step ' + snap.step : ''}`);
  if (snap.card) {
    const c = snap.card;
    const what = c.type === 'approve' && c.risky ? 'a risky step (it waits for you at the PC unless you allowed risky cards from afar)' : (CARD_WORD[c.type] || 'a card');
    out.push(`A card waits for you: ${what}${details && c.title ? ' - ' + clean(c.title, 140) : ''}`);
    if (details && c.type === 'choice' && Array.isArray(c.buttons) && c.buttons.length) out.push('Choices: ' + c.buttons.map((b, i) => `${i + 1} ${clean(b, 30)}`).join(', '));
  }
  if (snap.swarm && snap.swarm.total) out.push(`Swarm: ${snap.swarm.working} working, ${snap.swarm.paused ? `${snap.swarm.paused} paused on ${snap.swarm.paused === 1 ? 'its' : 'their'} own, ` : ''}${snap.swarm.waiting} waiting for you, ${snap.swarm.done} of ${snap.swarm.total} finished`);
  if (snap.input) out.push(String(snap.input).replace(/\.$/, ''));          // 6.6.2: who has the mouse and keyboard
  if (details && snap.busy && snap.task) out.push('Task: ' + clean(snap.task, 160));
  if (opts.brain && snap.brain) out.push('Brain: ' + clean(snap.brain, 40));
  return out.join('. ') + '.';
}

// What Spider understands from here, saying which parts are switched off.
export function helpText(s = {}, channel = 'phone') {
  const on = (cls) => cls === 'watch' || cls === 'brake' || cls === 'control' ||
    ((cls === 'answer' ? s.remoteAnswers === true : s.remoteTasks === true) && (channel === 'phone' || s.remoteSphereAll === true));
  const list = (cls) => COMMANDS.filter((c) => c.cls === cls && !c.phone).map((c) => c.use).join(' · ');
  const parts = [`Spider understands: ${list('watch')} · ${list('brake')} · ${list('control')}`];
  parts.push(on('answer') ? `Cards: ${list('answer')}` : 'Answering cards is off (Settings, Remote control)');
  parts.push(on('start') ? `New work: ${list('start')}` : 'Starting tasks is off (Settings, Remote control)');
  if (channel === 'phone') {
    parts.push(s.remoteLive === 'asked' || s.remoteLive === 'always' ? 'Live feed: live · quiet' : 'The live feed is off (Settings, Remote control)');
    parts.push(s.remoteScreens === true ? 'Pictures: screen · screen 2 (swarm worker 2)' : 'Pictures of the page are off (Settings, Remote control)');
  }
  if (channel === 'phone' && String(s.remotePin || '').trim()) parts.push('Put your PIN first, like: 1234 allow (stop and quiet need none)');
  return parts.join('. ') + '.';
}

// ---------------------------------------------------------------- ntfy.sh (your phone and messages)
// The topic Spider reads: "Command topic" (Settings, Remote control), or your phone-alert address.
export function topicUrl(s = {}) {
  const t = String(s.remoteTopic || s.phoneUrl || '').trim().replace(/\/+$/, '');
  return /^https?:\/\/[^/\s?#]+(\/[^\s?#]+)+$/i.test(t) ? t : '';        // a topic: a path, no query (an ntfy server may sit under a path)
}

export function pollUrl(topic, since) {
  return `${topic}/json?poll=1&since=${encodeURIComponent(since == null ? 'all' : since)}`;
}

// ntfy answers a poll with one JSON message per line. Spider's own messages (its alerts and its
// replies, tagged "spider") are marked own, so it never answers itself.
export function parseNtfy(body) {
  const out = [];
  for (const line of String(body || '').split('\n')) {
    if (!line.trim()) continue;
    let m;
    try { m = JSON.parse(line); } catch (e) { continue; }
    if (!m || m.event !== 'message' || !m.id) continue;
    const tags = Array.isArray(m.tags) ? m.tags.map(String) : [];
    out.push({ id: String(m.id), time: Number(m.time) || 0, text: String(m.message || ''), title: String(m.title || ''), own: tags.includes('spider') });
  }
  return out;
}

export function authHeaders(s = {}) {
  const tok = String(s.phoneToken || '').trim();
  return tok ? { Authorization: 'Bearer ' + tok } : {};
}

// A header carries plain ASCII; other words go in RFC 2047 form, which ntfy reads back.
export function headerWord(v) {
  const t = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
  if (/^[\x20-\x7e]*$/.test(t)) return t;
  let bin = '';
  for (const b of new TextEncoder().encode(t)) bin += String.fromCharCode(b);
  return `=?UTF-8?B?${btoa(bin)}?=`;
}

// The live feed's text: its lines kept, no other control characters, at most 1500 characters.
export function liveText(text) {
  return String(text == null ? '' : text).replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').slice(0, 1500).trim() || '-';
}

// A picture's bytes, from the base64 the browser gives.
export function pictureBytes(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// Listens to your command topic while the panel is open, and answers there.
// hooks: { settings(): object, onCommand(text, channel, meta): Promise<string>, log(icon, text), debug(what, data, lvl), fetch, now,
//          onReplied(text, ok) (6.5.3: the answer went back, or your topic did not take it) }
export class RemoteLink {
  constructor(hooks = {}) {
    this.h = hooks;
    this.fetch = hooks.fetch || ((...a) => fetch(...a));
    this.now = hooks.now || (() => Date.now());
    this.since = null;            // where the next poll starts: a time at first, then the last message's id
    this.seen = new Set();
    this.timer = null;
    this.running = false;
    this.busy = false;
    this.fails = 0;
    this.recent = [];             // when commands came (the "most commands a minute" limit)
    this.info = { on: false, topic: false, polls: 0, handled: 0, refused: 0, ignored: 0, replies: 0, live: 0, pictures: 0, last: '', lastAt: '', error: '', since: null };
  }

  settings() { return (this.h.settings && this.h.settings()) || {}; }
  on() { const s = this.settings(); return s.remotePhone === true && !!topicUrl(s); }

  start() { if (this.running) return; this.running = true; this.schedule(200); }
  stopListening() { this.running = false; clearTimeout(this.timer); this.timer = null; }
  // Settings changed: look again soon (and from now on, if it was just switched on).
  poke() {
    if (!this.on()) { this.since = null; this.info.on = false; }
    if (this.running) this.schedule(200);
  }

  schedule(ms) {
    clearTimeout(this.timer);
    if (!this.running) return;
    this.timer = setTimeout(() => this.tick(), Math.max(50, ms));
  }

  every() {
    const s = this.settings();
    const sec = Math.max(2, Math.min(300, Number(s.remoteEvery) || 10));
    return this.fails ? Math.min(300, sec * 2 ** Math.min(5, this.fails)) * 1000 : sec * 1000;
  }

  async tick() {
    if (!this.running) return;
    if (this.busy) { this.schedule(500); return; }
    if (!this.on()) { this.info.on = false; this.info.topic = !!topicUrl(this.settings()); this.schedule(5000); return; }
    this.busy = true;
    try { await this.poll(); } catch (e) { this.failed(e); } finally { this.busy = false; }
    this.schedule(this.every());
  }

  async poll() {
    const s = this.settings();
    const topic = topicUrl(s);
    this.info.on = true; this.info.topic = true;
    const maxAge = Math.max(10, Math.min(86400, Number(s.remoteMaxAge) || 120));
    // From now on: nothing sent before Spider listened. With "Read commands sent while Spider was
    // closed" on, from as long ago as the oldest command Spider still does.
    if (this.since == null) this.since = Math.floor(this.now() / 1000) - (s.remoteCatchUp === true ? maxAge : 0);
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), 8000) : null;
    let r;
    try { r = await this.fetch(pollUrl(topic, this.since), { headers: authHeaders(s), cache: 'no-store', signal: ctl ? ctl.signal : undefined }); }
    finally { if (t) clearTimeout(t); }
    if (!r || !r.ok) throw new Error(`the command topic answered ${r ? r.status : 'nothing'}${r && (r.status === 401 || r.status === 403) ? ' (check the access token)' : ''}`);
    const msgs = parseNtfy(await r.text());
    this.info.polls++;
    if (this.fails) { this.h.log && this.h.log('📱', 'Remote control: your command topic answers again.'); this.fails = 0; this.info.error = ''; }
    for (const m of msgs) {
      if (this.seen.has(m.id)) continue;
      this.seen.add(m.id);
      if (this.seen.size > 500) this.seen.delete(this.seen.values().next().value);
      this.since = m.id;
      this.info.since = m.id;
      if (m.own || !m.text.trim()) continue;
      const age = this.now() / 1000 - m.time;
      if (m.time && age > maxAge) {
        this.info.ignored++;
        this.debug('old', { id: m.id, age: Math.round(age) }, 1);
        this.h.log && this.h.log('📵', `Remote control: a command from ${Math.round(age)} seconds ago was left alone (older than ${maxAge} seconds: Settings, Remote control).`);
        continue;
      }
      if (!this.allowRate()) {
        this.info.ignored++;
        this.debug('too many', { id: m.id }, 1);
        continue;
      }
      let reply = '';
      try { reply = await this.h.onCommand(m.text, 'phone', { id: m.id, time: m.time }); }
      catch (e) { reply = 'Spider hit a problem with that: ' + String((e && e.message) || e); }
      this.info.handled++;
      this.info.last = clean(m.text, 40);
      this.info.lastAt = new Date(this.now()).toISOString();
      if (reply) {
        const ok = await this.reply(reply);
        try { if (this.h.onReplied) this.h.onReplied(reply, ok); } catch (e) { /* (the picture of it is only a picture) */ }
      }
    }
  }

  allowRate() {
    const per = Math.max(1, Math.min(600, Number(this.settings().remoteRate) || 20));
    const now = this.now();
    this.recent = this.recent.filter((x) => now - x < 60000);
    if (this.recent.length >= per) {
      if (!this.rateSaid || now - this.rateSaid > 60000) {
        this.rateSaid = now;
        this.h.log && this.h.log('📵', `Remote control: more than ${per} commands in a minute, so the rest are left alone for now (Settings, Remote control).`);
      }
      return false;
    }
    this.recent.push(now);
    return true;
  }

  // Everything Spider sends goes to the same topic, tagged "spider" so it is never read back as a command.
  async post(body, headers) {
    const s = this.settings();
    const topic = topicUrl(s);
    if (!topic) return { ok: false, status: 0, why: 'no command topic' };
    try {
      const r = await this.fetch(topic, { method: 'POST', body, headers: Object.assign({}, headers, authHeaders(s)) });
      return { ok: !!(r && r.ok), status: r ? r.status : 0 };
    } catch (e) { return { ok: false, status: 0, why: clean(String((e && e.message) || e), 120) }; }   // no network
  }

  // Spider's answer. No network: the command was still done (or refused), and the ledger says so.
  async reply(text) {
    const r = await this.post(clean(text, 1500), { Title: 'Spider', Tags: 'spider,remote', Priority: 'default' });
    if (r.ok) { this.info.replies++; return true; }
    this.debug('reply failed', { status: r.status }, 1);
    return false;
  }

  // The live feed (6.1, lib/live.js): a few lines at a time, quiet on the phone ("low") unless a
  // card waits for you or a task ends.
  async sendLive(text, urgent) {
    const r = await this.post(liveText(text), { Title: 'Spider live', Tags: 'spider,live', Priority: urgent ? 'default' : 'low' });
    if (r.ok) { this.info.live++; return true; }
    this.debug('live failed', { status: r.status }, 1);
    return false;
  }

  // A picture of the page ("screen", 6.1): the JPEG itself with a line of words; ntfy keeps it as an
  // attachment for a few hours (ntfy.sh: 3 hours) and your phone shows it.
  async sendPicture(bytes, text, name) {
    const r = await this.post(new Blob([bytes], { type: 'image/jpeg' }), { Title: 'Spider', Tags: 'spider,remote,picture', Priority: 'default',
      Filename: headerWord(name || 'spider.jpg'), Message: headerWord(clean(text, 300)) });
    if (r.ok) { this.info.pictures++; return r; }
    this.debug('picture failed', { status: r.status }, 1);
    return r;
  }

  failed(e) {
    this.fails++;
    this.info.error = clean(String((e && e.message) || e), 160);
    this.debug('poll failed', { fails: this.fails, error: this.info.error }, 1);
    if (this.fails === 1 && this.h.log) this.h.log('📵', `Remote control: Spider cannot read your command topic (${this.info.error}). It keeps trying, less often.`);
  }

  debug(what, data, lvl = 2) { if (this.h.debug) this.h.debug(what, data, lvl); }
}
