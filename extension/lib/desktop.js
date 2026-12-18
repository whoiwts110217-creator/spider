// desktop.js -- Spider in the browser, talking with Spider Desktop: the note on
// your screen (helper/spider_desktop.py). Everything goes through the helper.
//   * Every few seconds it tells the note what Spider is really doing. The note
//     says "Connected" only while this news keeps coming.
//   * A message you type into the note arrives here as yours. It can only come
//     from the note's own box, through the helper: never from a web page. It is
//     written to silk, and the note is told which silk entry it became.
//   * With "Spider's brain" chosen, the question goes to your AI the way Ask AIs
//     sends it, one question at a time, and the answer goes back to the note,
//     labelled with the AI that gave it.
//   * STOP on the note (or Ctrl+Alt+End) stops Spider here, and the note is
//     told when it has really stopped. Pause / Resume on the note work like the
//     panel's: Spider holds at the next safe point.
//   * With "Spider, do it" chosen, what you type runs as a task, the same as Go.
//   * Cards (Allow / Skip / Stop, questions, choices) also show on the note. A
//     button pressed there answers only the card showing right now (its id must
//     match), and only with one of that card's own buttons.

import { clean, sleep } from './util.js';
import * as R from './records.js';

const BEAT_MS = 5000;

export class Desktop {
  // opts: { helper, engine, silk, log(icon, text), settings: () => settings, waiting: () => card, onStop(how),
  //         onPause(from, want), press(cid, label, text), runTask(text) }
  constructor(opts) {
    Object.assign(this, opts);
    this.connected = false;
    this.info = null;
    this.timer = null;
    this.soon = null;
    this.lastTry = 0;
    this.opening = null;
    this.ever = false;            // reconnect only after it was opened once on purpose
  }

  get wanted() { return this.settings().desktop !== false; }

  // Connect (starting Spider Desktop when needed) and, if show, put the note on the screen.
  open(show = true) {
    if (this.opening) return this.opening;
    this.lastTry = Date.now();
    this.opening = (async () => {
      const r = await this.helper.call('note.open', { show: false, greet: false, need_key: this.settings().noteNeedsKey !== false }, 30000);
      this.connected = true;
      this.ever = true;
      this.info = r;
      await this.config();                       // your corner, opacity, greeting... before it shows
      if (show) await this.send({ t: 'show', greet: this.settings().noteGreeting !== false });
      clearInterval(this.timer);
      this.timer = setInterval(() => this.beat(), BEAT_MS);
      await this.beat();
      return r;
    })().catch((e) => { this.connected = false; throw e; }).finally(() => { this.opening = null; });
    return this.opening;
  }

  // The helper came back (or started): link up again quietly, at most every 30 s.
  reconnect() {
    if (!this.ever || !this.wanted || this.connected || this.opening || Date.now() - this.lastTry < 30000) return;
    this.open(false).catch(() => {});
  }

  stopBeating() {
    clearInterval(this.timer);
    this.timer = null;
  }

  status() {
    const e = this.engine, live = e.live || {};
    const busy = !!(e.busy || e.looping);
    const card = this.waiting ? this.waiting() : null;
    const name = e.order(this.settings().brain)[0];
    return {
      version: R.VERSION, panel: true, busy,
      state: busy ? (live.state || 'thinking') : 'idle',
      task: busy && live.tid ? { tid: live.tid, text: clean(live.task || '', 160), step: live.step || 0, cap: clean(live.cap || '', 60) } : null,
      waiting: card ? clean(card.title || card.type || 'a card', 120) : '',
      paused: !!e.paused,
      brain: name ? e.label(name) : '',
    };
  }

  async beat() {
    if (!this.connected || !this.helper.ready) return;
    try { await this.helper.call('note.status', { spider: this.status() }, 5000); } catch (e) { this.connected = false; }
  }

  // Something changed (a task started, a card is waiting): tell the note within a second.
  beatSoon() {
    if (!this.connected || this.soon) return;
    this.soon = setTimeout(() => { this.soon = null; this.beat(); }, 300);
  }

  send(msg) {
    return this.helper.call('note.send', { msg }, 8000).catch(() => null);
  }

  // Your settings for the note (Settings: Spider on your desktop): corner, how solid,
  // on top, greeting, desktop keys. The note keeps them for its next start too.
  config() {
    if (!this.connected) return Promise.resolve(null);
    const s = this.settings();
    return this.send({ t: 'config', settings: { noteCorner: s.noteCorner, noteOpacity: s.noteOpacity, noteOnTop: s.noteOnTop !== false,
      noteGreeting: s.noteGreeting !== false, noteHotkeys: s.noteHotkeys !== false,
      noteNeedsKey: s.noteNeedsKey !== false, noteOwnerOnly: s.noteOwnerOnly !== false } });       // Settings, Security checks
  }

  async onEvent(kind, d) {
    if (kind !== 'desktop' || !d) return;
    if (d.t === 'owner') await this.owner(d);
    else if (d.t === 'not-taken') this.log('ℹ', 'The note did not take a message "from you" sent by a program: ' + (d.why || 'its setting says no') + '.');
    else if (d.t === 'stop') await this.stop(d);
    else if (d.t === 'answer') await this.answer(d);
    else if (d.t === 'pause' || d.t === 'resume') {
      const done = this.onPause ? await this.onPause('your desktop', d.t) : false;
      if (!done) await this.send({ t: 'note', title: 'Spider in the browser', text: d.t === 'pause' ? 'Nothing to pause: Spider is not working on anything.' : 'Nothing to resume: Spider is not paused.' });
      await this.beat();
    }
    else if (d.t === 'gone' || d.t === 'closed') {
      const was = this.connected;
      this.connected = false;
      this.stopBeating();
      if (was) this.log('🖥', d.t === 'closed' ? 'Spider Desktop was closed on your desktop.' : 'Spider Desktop is no longer connected.');
    }
  }

  // A message you typed into the note.
  async owner(d) {
    const id = clean(d.id || '?', 24);
    const to = ['brain', 'task'].includes(d.to) ? d.to : 'desktop';
    const text = String(d.text || '').slice(0, 4000);
    this.log('🖥', `You, on your desktop (to ${{ brain: "Spider's brain", task: 'Spider, as a task' }[to] || 'Spider Desktop'}): ${text}`);
    const rec = await this.silk.append('KEEPER', 'NOTE', `DESKTOP MESSAGE ${id} to=${to} :: ${clean(text, 300)}`);
    await this.send({ t: 'ack', id, seq: rec.seq });
    if (to === 'brain') await this.ask(id, text);
    if (to === 'task') await this.task(id, text);
  }

  // A task you typed into the note: the same as typing it here and pressing Go.
  async task(id, text) {
    const e = this.engine;
    if (!this.runTask || e.busy || e.looping) {
      await this.send({ t: 'reply', id, from: 'browser', label: 'Spider in the browser',
        text: `I'm working on ${e.tid || 'something'} right now, so I did not start this task. Ask again when it finishes, or press STOP.` });
      await this.silk.append('SPIDER', 'RESULT', `DESKTOP TASK ${id} not started: Spider was busy`);
      return;
    }
    let r;
    try { r = await this.runTask(text); } catch (err) { r = { status: 'FAILED', note: String((err && err.message) || err) }; }
    if (r.status === 'BUSY') {
      await this.send({ t: 'reply', id, from: 'browser', label: 'Spider in the browser', text: 'Spider is busy, so the task did not start.' });
      return;
    }
    const words = { DONE: 'done', STOPPED: 'stopped', FAILED: 'did not finish', LIMIT: 'hit its step limit', ASK: 'has a question' }[r.status] || r.status;
    const body = (r.note || r.status) + (r.question ? `\n\nQuestion: ${r.question}` : '');
    await this.send({ t: 'reply', id, from: 'browser', label: `Spider in the browser · task ${r.tid || ''} ${words}`.replace(/\s+/g, ' '), text: body.slice(0, 8000), tid: r.tid });
    await this.silk.append('SPIDER', 'RESULT', `DESKTOP TASK ${id} ${r.tid || ''} ${r.status}`);
  }

  // A card in the panel: the note shows the same card (and pops up: Spider needs you).
  cardShown(c) {
    if (!this.connected) return;
    this.send({ t: 'card', cid: c.cid, kind: c.type, head: clean(c.head || '', 80), title: String(c.title || '').slice(0, 300),
      text: String(c.text || '').slice(0, 1500), code: String(c.code || '').slice(0, 4000), buttons: (c.buttons || []).slice(0, 8),
      risky: !!c.risky, input: !!c.input, auto: !!c.auto });
  }

  cardDone(cid) {
    if (this.connected && cid) this.send({ t: 'card-done', cid });
  }

  // A button pressed on the note's copy of a card.
  async answer(d) {
    const cid = clean(d.cid || '', 40), label = clean(d.label || '', 60);
    const ok = this.press ? this.press(cid, label, typeof d.text === 'string' ? d.text.slice(0, 4000) : undefined) : false;
    if (ok) {
      this.log('🖥', `You answered "${label}" on your desktop.`);
      await this.silk.append('KEEPER', 'DECISION', `DESKTOP ANSWER ${cid} "${label}" (pressed on your desktop)`);
    } else {
      await this.send({ t: 'card-done', cid });
      await this.send({ t: 'note', title: 'Spider in the browser', text: 'That card was already answered (or has gone), so your click there changed nothing.' });
    }
  }

  async ask(id, text) {
    const e = this.engine;
    if (e.busy || e.looping) {
      await this.send({ t: 'reply', id, from: 'browser', label: 'Spider in the browser',
        text: `I'm working on ${e.tid || 'a task'} right now, so your question did not go to the brain. Ask again when it finishes, or press STOP.` });
      await this.silk.append('SPIDER', 'RESULT', `DESKTOP REPLY ${id} not asked: Spider was busy with ${e.tid || 'a task'}`);
      return;
    }
    let r;
    try { r = await e.askFromDesktop(text); } catch (err) { r = { ok: false, error: String((err && err.message) || err) }; }
    if (r.ok) {
      const first = e.order(this.settings().brain)[0];
      const label = `Spider's brain · ${r.label}` + (r.ai && r.ai !== first ? ` (your first AI could not answer: ${r.tried[0] || '?'})` : '');
      await this.send({ t: 'reply', id, from: 'brain', ai: r.ai, label, text: r.text.slice(0, 8000), tid: r.tid });
      await this.silk.append('SPIDER', 'RESULT', `DESKTOP REPLY ${id} from=brain ai=${r.ai} chars=${r.text.length} task=${r.tid}`);
      this.log('🖥', `${r.label}'s answer went to your desktop.`);
    } else {
      await this.send({ t: 'reply', id, from: 'browser', label: 'Spider in the browser', text: 'No answer from your AIs: ' + (r.error || r.status || 'unknown') });
      await this.silk.append('SPIDER', 'RESULT', `DESKTOP REPLY ${id} no answer: ${clean(r.error || r.status || '', 200)}`);
    }
  }

  // STOP from the desktop: the same STOP as the panel's button.
  async stop(d) {
    const e = this.engine;
    const was = !!(e.busy || e.looping);
    if (this.onStop) this.onStop('your desktop (' + clean(d.how || 'STOP', 40) + ')');
    await this.silk.append('KEEPER', 'DECISION', `DESKTOP STOP pressed on your desktop (${clean(d.how || 'STOP', 40)})${was ? '' : '; nothing was running'}`);
    for (let i = 0; i < 80 && (e.busy || e.looping); i++) await sleep(250);
    await this.send({ t: 'stopped', busy: !!(e.busy || e.looping) });
    await this.beat();
  }

  // What the note shows now (read-only; for "Prove it" and tests).
  async state() {
    return (await this.helper.call('note.state', {}, 8000)).state;
  }
}
