// live.js -- the live feed (6.1): what Spider does, sent to your phone as it happens.
//
// Settings, Remote control, "Live feed of each step to your phone" (off as Spider ships):
//   "When you send live": your phone sends "live" (after your PIN, if you set one); the feed runs
//   until you send "quiet" or the task (or swarm) ends.
//   "Every task": from each task's start to its end; "quiet" mutes the rest of that task, "live"
//   brings it back.
// It goes to your command topic, the one Spider reads and answers on (Settings, Remote control),
// so it needs "Take commands from your phone" on, and it goes only from the panel that listens.
// One message carries a few steps ("Live feed: at most one message every N seconds"); a card that
// waits for you and the end of a task go at once. Without "Put task details in phone alerts" a
// line says only task numbers, step numbers and the kind of each step (click, type, open...);
// with it, the steps' own words too, cut short, with card numbers and passwords hidden (siteWords,
// the same rule as the SPHERE website's). Swarm workers say their number (#2).
//
// Pure module: no chrome.* here, so Node tests load it. The panel gives it the settings, a way to
// send (remote.js posts to the topic) and, in tests, the clock.

import { siteWords } from './util.js';

const ENDS = { done: 'done', error: 'stopped with a problem', idle: 'stopped' };
const CAP_WORD = { DONE: 'done', FAILED: 'stopped with a problem', STOPPED: 'stopped', LIMIT: 'hit its step limit' };
const MAX_TEXT = 1500;

// The kind of a step, from the words Spider shows for it: 'Click [3] link "Buy"' -> "click".
export function stepKind(desc) {
  const w = (String(desc || '').trim().split(/\s+/)[0] || '').toLowerCase().replace(/[^a-z-]/g, '');
  return w ? w.slice(0, 14) : 'step';
}

// The lines of one message as the phone shows them, newest last; past the most, the oldest go.
export function composeLive(lines, most = MAX_TEXT) {
  const out = (lines || []).map((l) => String(l)).filter(Boolean);
  let cut = 0;
  while (out.length > 1 && out.join('\n').length > most - 40) { out.shift(); cut++; }
  const text = out.join('\n');
  return (cut ? `(${cut} earlier line${cut === 1 ? '' : 's'} left out)\n` : '') + (text.length > most ? text.slice(0, most - 1) + '…' : text);
}

// A swarm's own number (S-0001): its workers say their steps, so it says only its start and end.
const isSwarm = (tid) => /^S-\d+$/.test(String(tid || ''));

export class LiveFeed {
  // hooks: { settings(): object, send(text, { urgent }): Promise<bool>, canSend(): bool, busy(): bool,
  //          alertCovers(): bool (a phone alert about the card goes to the same topic now),
  //          note(what, data) (the ledger and the debug trail), now(), later(fn, ms), cancel(t) }
  constructor(hooks = {}) {
    this.h = hooks;
    this.now = hooks.now || (() => Date.now());
    this.later = hooks.later || ((fn, ms) => setTimeout(fn, ms));
    this.cancel = hooks.cancel || ((t) => clearTimeout(t));
    this.wanted = false;          // "live" came from your phone ("When you send live")
    this.muted = '';              // "quiet" during this task (its number), with "Every task"
    this.current = '';            // the task (or swarm) Spider itself is on
    this.prev = new Map();        // the state seen last: '' for Spider, '#n' for swarm worker n
    this.lines = [];
    this.hurry = false;           // a line that goes at once waits in lines (a card that waits for you, an end)
    this.timer = null;
    this.lastSent = 0;
    this.counts = new Map();      // messages sent for each task (the ledger says it at the task's end)
    this.sending = new Set();     // messages on their way (the count waits for them)
    this.info = { sent: 0, failed: 0, dropped: 0, lines: 0, last: '', lastAt: '' };
  }

  settings() { return (this.h.settings && this.h.settings()) || {}; }
  mode() { const m = this.settings().remoteLive; return m === 'asked' || m === 'always' ? m : 'off'; }
  every() { return Math.max(3, Math.min(600, Number(this.settings().remoteLiveEvery) || 10)) * 1000; }
  details() { return this.settings().phoneDetails === true; }
  canSend() { return this.h.canSend ? !!this.h.canSend() : true; }
  busy() { return this.h.busy ? !!this.h.busy() : !!this.current; }

  // Is the feed sending now?
  flowing() {
    const m = this.mode();
    if (m === 'off' || !this.canSend()) return false;
    if (m === 'asked') return this.wanted;
    return !(this.muted && this.muted === this.current);
  }

  // What the Debug page shows.
  state() {
    return { mode: this.mode(), flowing: this.flowing(), wanted: this.wanted, muted: !!(this.muted && this.muted === this.current),
      current: this.current, waiting: this.lines.length, every: Math.round(this.every() / 1000), canSend: this.canSend(),
      sent: this.info.sent, failed: this.info.failed, dropped: this.info.dropped, lines: this.info.lines, last: this.info.last, lastAt: this.info.lastAt };
  }

  // "live" from your phone: what Spider answers.
  start() {
    const m = this.mode();
    if (m === 'off') return 'The live feed is off (Settings, Remote control: "Live feed of each step to your phone").';
    this.wanted = true;
    this.muted = '';
    const secs = Math.round(this.every() / 1000);
    const when = this.busy() ? (m === 'asked' ? ' until this task ends' : '') : (m === 'asked' ? ' for the next task' : ' with every task');
    return `Live feed on${when}: what Spider does comes here, a message at most every ${secs} seconds (a card that waits for you and the end go at once). ` +
      `Send quiet to stop it.${this.details() ? '' : ' Steps say only their kind: task details are off (Settings, Notifications).'}`;
  }

  // "quiet" from your phone.
  quiet() {
    const m = this.mode();
    const was = this.flowing();
    this.wanted = false;
    this.drop();
    if (m === 'always') {
      if (!this.busy()) return 'Nothing is being sent now. With "Every task", the live feed starts again with the next task (send live to have it now; Settings, Remote control to change it).';
      this.muted = this.current;
      return 'Live feed muted for the rest of this task; it starts again with the next one (send live to bring it back).';
    }
    return was ? 'Live feed stopped.' : 'The live feed was not on.';
  }

  drop() {
    if (this.lines.length) this.info.dropped += this.lines.length;
    this.lines = [];
    this.hurry = false;
    if (this.timer) { this.cancel(this.timer); this.timer = null; }
  }

  // Every change of Spider's live state (engine.signal), from Spider and from each swarm worker.
  // l: the whole live state; patch: what changed now.
  see(l, patch) {
    if (!l) return;
    const p = patch || l;
    const key = l.worker ? '#' + l.worker : '';
    const who = l.worker ? `#${l.worker} ` : '';
    const prev = this.prev.get(key) || {};
    this.prev.set(key, { tid: l.tid || '', state: l.state || '' });
    const newTask = !!(p.tid && p.tid !== prev.tid && !ENDS[l.state]);
    const ended = !!(p.state && ENDS[p.state] && prev.state && !ENDS[prev.state] && l.tid);
    if (!l.worker && newTask) { this.current = p.tid; this.muted = ''; }         // Spider starts a task (or a swarm)
    if (!this.flowing() || !l.tid) {
      if (ended && !l.worker) this.taskEnded(l.tid).catch(() => {});           // quiet: the ledger still hears what went before
      return;
    }
    const det = this.details();
    const words = (t, n) => (det ? siteWords(t, n) : '');
    if (newTask) { this.add(`${who}${l.tid} started${words(l.task, 140) ? ': ' + words(l.task, 140) : ''}`); return; }
    if (p.last) {
      const bad = /^(FAILED|BLOCKED|SKIPPED|NOT DONE)/.test(String(p.last));
      const w = words(p.last, 140);
      this.add(`${who}step ${l.step || '?'} ${stepKind(l.next)}${bad ? ' (did not work)' : ''}${w ? ': ' + w : ''}`);
    }
    if (!l.worker && p.paused === true) this.add(`${l.tid} pausing at the next safe point`);
    if (!l.worker && p.paused === false) this.add(`${l.tid} carrying on`);
    if (p.state === 'waiting' && prev.state !== 'waiting' && !isSwarm(l.tid)) {
      if (this.h.alertCovers && this.h.alertCovers()) { this.flush(); return; }    // the phone alert says it (same topic), right after
      const w = words(l.next, 140);
      this.add(`${who}${l.tid} waits for you${w ? ': ' + w : ''} (your PIN if you set one, then allow, skip or status)`, true);
    }
    if (ended) {
      const w = words(l.result, 160);
      this.add(`${who}${l.tid} ${CAP_WORD[l.cap] || ENDS[p.state]}${w ? ': ' + w : ''}`, !l.worker);
      if (!l.worker) this.taskEnded(l.tid).catch(() => {});
    }
  }

  async taskEnded(tid) {
    if (this.mode() === 'asked' && this.wanted) {
      this.wanted = false;                        // "When you send live": the feed ends with the task
      this.lines.push('(The live feed is off now: send live again for the next task.)');
      this.hurry = true;
    }
    this.current = '';
    await this.flush(tid);
    await Promise.all([...this.sending]);          // the end's own message may still be on its way
    const n = this.counts.get(tid) || 0;
    this.counts.delete(tid);
    if (n && this.h.note) this.h.note('task', { tid, messages: n });
  }

  add(line, urgent) {
    this.lines.push(line);
    this.info.lines++;
    if (urgent) { this.hurry = true; this.flush(); return; }
    if (this.timer) return;
    const wait = Math.max(400, this.lastSent + this.every() - this.now());   // steps close together go as one message
    this.timer = this.later(() => { this.timer = null; this.flush(); }, wait);
  }

  flush(tid) {
    const job = this.send(tid);
    this.sending.add(job);
    job.then(() => this.sending.delete(job));
    return job;
  }

  async send(tid) {
    if (this.timer) { this.cancel(this.timer); this.timer = null; }
    if (!this.lines.length) return false;
    if (this.mode() === 'off' || !this.canSend()) { this.drop(); return false; }   // switched off meanwhile: nothing goes
    const urgent = this.hurry || !!tid;
    this.hurry = false;
    const text = composeLive(this.lines.splice(0));
    const forTask = tid || this.current;
    this.lastSent = this.now();
    let ok = false;
    try { ok = !!(this.h.send && await this.h.send(text, { urgent })); } catch (e) { ok = false; }
    if (ok) { this.info.sent++; if (forTask) this.counts.set(forTask, (this.counts.get(forTask) || 0) + 1); } else this.info.failed++;
    this.info.last = text.split('\n').pop().slice(0, 80);
    this.info.lastAt = new Date(this.now()).toISOString();
    if (this.h.note) this.h.note(ok ? 'sent' : 'failed', { chars: text.length, urgent });
    return ok;
  }
}
