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

import { clean } from './util.js';

// cls: watch (only looks) · brake (stops or pauses: always the safe way) · control (carries on
// with what you started) · answer (answers the card that waits) · start (starts something new).
export const COMMANDS = [
  { cmd: 'help', cls: 'watch', words: ['help', 'commands', 'h'], use: 'help', says: 'this list' },
  { cmd: 'status', cls: 'watch', words: ['status', 'state', '?', 'where', 'what'], use: 'status', says: 'what Spider is doing now' },
  { cmd: 'stop', cls: 'brake', words: ['stop', 'halt', 'abort', 'cancel', 'kill', 'enough'], use: 'stop', says: 'stops everything (every swarm worker too)' },
  { cmd: 'pause', cls: 'brake', words: ['pause', 'hold'], use: 'pause', says: 'pauses at the next safe point' },
  { cmd: 'resume', cls: 'control', words: ['resume', 'continue', 'unpause'], use: 'resume', says: 'carries on after a pause' },
  { cmd: 'allow', cls: 'answer', words: ['allow', 'yes', 'ok', 'okay', 'approve', 'y'], use: 'allow', says: 'Allow (or Run) on the card that waits' },
  { cmd: 'skip', cls: 'answer', words: ['skip', 'no', 'deny', 'n'], use: 'skip', says: 'Skip (or Cancel) on the card that waits' },
  { cmd: 'pick', cls: 'answer', words: ['pick', 'choose', 'option'], arg: true, use: 'pick 2', says: 'the 2nd button on a card with choices' },
  { cmd: 'answer', cls: 'answer', words: ['answer', 'reply', 'say'], arg: true, use: 'answer <words>', says: 'answers a card that asks you something' },
  { cmd: 'do', cls: 'start', words: ['do', 'task', 'start'], arg: true, use: 'do <task>', says: 'starts a task in a new tab' },
  { cmd: 'swarm', cls: 'start', words: ['swarm'], arg: true, use: 'swarm <task> ; <task>', says: 'starts several tasks at once' },
  { cmd: 'brain', cls: 'start', words: ['brain', 'use'], arg: 'maybe', use: 'brain <name>', says: 'chooses the AI that plans each step (alone: says which)' },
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
  return { cmd: c.cmd, cls: classOf({ cmd: c.cmd, arg }), word, arg: c.arg ? arg : '', pinGiven, pinOk };
}

export function classOf(c) {
  if (!c || !c.cmd) return '';
  if (c.cmd === 'brain' && !c.arg) return 'watch';                     // "brain" alone only says which
  const d = COMMANDS.find((x) => x.cmd === c.cmd);
  return d ? d.cls : '';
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
  if (ch === 'phone') {
    const pinSet = !!String(s.remotePin || '').trim();
    const free = c.cmd === 'help' || c.cmd === 'stop';                 // stopping is always allowed: it is the safe way
    if (pinSet && !free && ctx.locked) return no(`too many wrong PINs: remote commands are locked for ${Number(s.remotePinLock) || 10} minutes (stop still works)`, 'remotePinTries');
    if (pinSet && !free && !c.pinOk) return no(c.pinGiven ? 'that PIN is wrong' : `that needs your PIN first, like: 1234 ${c.word || c.cmd}`, 'remotePin');
    if (!pinSet && (cls === 'answer' || cls === 'start') && s.remoteNoPin !== true) {
      return no('set a PIN first (Settings, Remote control), then put it before the command', 'remoteNoPin');
    }
  }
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
  if (snap.swarm && snap.swarm.total) out.push(`Swarm: ${snap.swarm.working} working, ${snap.swarm.waiting} waiting for you, ${snap.swarm.done} of ${snap.swarm.total} finished`);
  if (details && snap.busy && snap.task) out.push('Task: ' + clean(snap.task, 160));
  if (opts.brain && snap.brain) out.push('Brain: ' + clean(snap.brain, 40));
  return out.join('. ') + '.';
}

// What Spider understands from here, saying which parts are switched off.
export function helpText(s = {}, channel = 'phone') {
  const on = (cls) => cls === 'watch' || cls === 'brake' || cls === 'control' ||
    ((cls === 'answer' ? s.remoteAnswers === true : s.remoteTasks === true) && (channel === 'phone' || s.remoteSphereAll === true));
  const list = (cls) => COMMANDS.filter((c) => c.cls === cls).map((c) => c.use).join(' · ');
  const parts = [`Spider understands: ${list('watch')} · ${list('brake')} · ${list('control')}`];
  parts.push(on('answer') ? `Cards: ${list('answer')}` : 'Answering cards is off (Settings, Remote control)');
  parts.push(on('start') ? `New work: ${list('start')}` : 'Starting tasks is off (Settings, Remote control)');
  if (channel === 'phone' && String(s.remotePin || '').trim()) parts.push('Put your PIN first, like: 1234 allow (stop needs none)');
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

// Listens to your command topic while the panel is open, and answers there.
// hooks: { settings(): object, onCommand(text, channel, meta): Promise<string>, log(icon, text), debug(what, data, lvl), fetch, now }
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
    this.info = { on: false, topic: false, polls: 0, handled: 0, refused: 0, ignored: 0, replies: 0, last: '', lastAt: '', error: '', since: null };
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
      if (reply) await this.reply(reply);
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

  // Spider's answer goes to the same topic, tagged "spider" so it is never read back as a command.
  async reply(text) {
    const s = this.settings();
    const topic = topicUrl(s);
    if (!topic) return false;
    try {
      const r = await this.fetch(topic, { method: 'POST', body: clean(text, 1500), headers: Object.assign({ Title: 'Spider', Tags: 'spider,remote', Priority: 'default' }, authHeaders(s)) });
      if (r && r.ok) { this.info.replies++; return true; }
    } catch (e) { /* no network: the command was still done (or refused), and the ledger says so */ }
    this.debug('reply failed', {}, 1);
    return false;
  }

  failed(e) {
    this.fails++;
    this.info.error = clean(String((e && e.message) || e), 160);
    this.debug('poll failed', { fails: this.fails, error: this.info.error }, 1);
    if (this.fails === 1 && this.h.log) this.h.log('📵', `Remote control: Spider cannot read your command topic (${this.info.error}). It keeps trying, less often.`);
  }

  debug(what, data, lvl = 2) { if (this.h.debug) this.h.debug(what, data, lvl); }
}
