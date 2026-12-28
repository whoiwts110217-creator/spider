// engine-swarm.js -- a brick of the Engine: the swarm (6.0), several tasks at once.
// It snaps onto the Engine class in engine.js (Object.assign onto its prototype), so
// every method here works exactly as if it were written inside the class.
//
// You write several tasks, one per line, in the Swarm mode. Each task gets a worker of its own:
// an Engine with its own work tab (in a window of its own, tiled so you can watch them all, or a
// tab: Settings, Swarm), its own spider on the page wearing its number in its own colour, and
// its own AI chat tab in the Spider window (Spider's own brain and a local AI need none). Up to
// "Tasks at once" run together; the others wait for a free worker.
//
// Nothing is looser in a swarm. Every worker goes through the same approvals, protections and
// ledger as a single task. The panel shows one card at a time, so the workers' cards take turns,
// each saying whose it is (the card on the page itself shows at once, in that worker's window).
// STOP stops every worker; Pause pauses every worker at its next safe point. The ledger has one
// SWARM line at the start and one at the end, and each task its own TASK lines as always.

import { sleep, clean, saidOnce, StopError, oneAtATime, retainJob, fitWindow, createWindow } from './util.js';
import { debug } from './debug.js';
import { def } from './settings.js';

// The most your settings allow (Settings, Swarm): no other cap.
const most = (key, v, d) => Math.max(1, Math.min(def(key).max, Number(v) || d));

// The workers' colours: the badge on each spider, and its row in the panel.
export const SWARM_COLORS = ['#ff8a3d', '#4cc9f0', '#b388ff', '#7ee081', '#ffd166', '#ff5d8f', '#5ce1e6', '#c3f584'];

// The tasks in what you typed: one per line. Blank lines and lines starting with # are left out,
// and a list mark in front ("-", "*", "1.") is not part of the task.
export function swarmTasks(text, max = 12) {
  return String(text || '').split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter((l) => l && !l.startsWith('#'))
    .slice(0, Math.max(1, max));
}

// Where window i of n goes: a grid over the screen, left to right and top to bottom, leaving
// the strip on the right where the Spider panel usually is (reserve, in pixels). Every window
// stays wholly on the screen (fitWindow): on a small or scaled screen the tiles overlap instead.
// (Before, a fourth row or a narrow screen put windows mostly off it, and Chrome refused them.)
export function tileFor(i, n, scr, reserve = 0) {
  const s = scr || {};
  const SW = Math.max(100, s.availWidth || 1280), SH = Math.max(100, s.availHeight || 800);
  const W = Math.min(SW, Math.max(640, SW - Math.max(0, reserve))), H = SH;
  const L = s.availLeft || 0, T = s.availTop || 0;
  const count = Math.max(1, n);
  const cols = Math.ceil(Math.sqrt(count)), rows = Math.ceil(count / cols);
  const w = Math.floor(W / cols), h = Math.floor(H / rows);
  const k = ((i % count) + count) % count;
  const c = k % cols, r = Math.floor(k / cols);
  return fitWindow({ left: L + c * w, top: T + r * h, width: Math.max(420, w), height: Math.max(360, h) }, s);
}

const WORD = { DONE: 'Done', FAILED: 'Problem', STOPPED: 'Stopped', LIMIT: 'Step limit', ASK: 'Needs an answer' };
const BY_YOU = 'Stopped by you';                  // 6.6: one task stopped on its own row; the others carried on

// The board in numbers: finished, waiting for you, still queued, and working (the rest).
export function swarmCounts(rows) {
  const list = rows || [];
  const by = (f) => list.filter(f).length;
  const done = by((r) => !!WORD[r.status]);
  const waiting = by((r) => !WORD[r.status] && r.state === 'waiting');
  const queued = by((r) => !WORD[r.status] && r.state === 'queued');
  const paused = by((r) => !WORD[r.status] && r.state !== 'waiting' && r.state !== 'queued' && (r.state === 'paused' || !!r.held));   // 6.6.2
  return { total: list.length, done, waiting, queued, paused, working: list.length - done - waiting - queued - paused };
}

export const Swarm = {
  // list: [{ task, url }] (url: the page that task starts on, or ''). opts: { project, brain }
  async runSwarm(list, opts = {}) {
    if (this.busy || this.looping) throw new Error('Spider is already working on something');
    if (!this.silk.writable()) throw new Error(this.silk.broken + ' - Spider will not act until this is looked at (Settings, Protections).');
    const st = this.settings;
    const atOnce = most('swarmMax', st.swarmMax, 3);
    const tasks = (list || []).filter((t) => t && String(t.task || '').trim()).slice(0, most('swarmTasks', st.swarmTasks, 12));
    if (!tasks.length) throw new Error('there are no tasks: write one task per line');
    this.busy = true;
    this.stopped = false;
    this.paused = false;
    this.workers = [];
    this.cards = [];
    this.cardOn = null;
    this.swarmRows = tasks.map((t, i) => ({ n: i + 1, color: SWARM_COLORS[i % SWARM_COLORS.length], task: t.task, tid: '', state: 'queued',
      cap: 'Waiting for a free worker', step: 0, next: '', words: '', status: '', result: null }));
    const lanes = Array.from({ length: Math.min(atOnce, tasks.length) }, (_, i) => ({ i, win: null, tab: null }));
    const results = [];
    let sid = '';
    try {
      await oneAtATime('spider-task-id', async () => {
        sid = await this.nextSwarmId();
        this.releaseSwarm = await retainJob(sid);
        if (!this.releaseSwarm) throw new Error('That job ID is still active');
        await this.silk.append('SPIDER', 'INTENT', `SWARM ${sid} START n=${tasks.length} at_once=${lanes.length}` +
          `${opts.project ? ' project=' + clean(opts.project, 40).replace(/\s+/g, '_') : ''} :: ${clean(tasks.map((t) => t.task).join(' · '), 400)}`);
      });
      this.tid = sid;
      this.ui.log('🕸', `Swarm ${sid}: ${tasks.length} task${tasks.length === 1 ? '' : 's'}, ${lanes.length} at once. Each works in its own ` +
        `${st.swarmWindows === 'tabs' ? 'tab' : 'window'} with its own numbered spider; cards wait their turn here; STOP stops them all, ` +
        `the ■ on a task's row stops only that one.`);
      debug('swarm', 'start', { sid, tasks: tasks.length, atOnce: lanes.length, where: st.swarmWindows || 'tile' }, 1);
      this.move?.('', 'start', `Swarm ${sid}: ${tasks.length} task${tasks.length === 1 ? '' : 's'}, ${lanes.length} at once (each worker's moves carry its number)`);
      this.signal({ state: 'thinking', tid: sid, task: `Swarm: ${tasks.length} tasks`, step: 0, cap: `Swarm: ${tasks.length} tasks, ${lanes.length} at once`,
        next: '', last: '', made: [], route: '', to: '', waitWhy: '', waitSetting: '', source: 'Swarm' });
      this.showSwarm();
      let next = 0;
      // every lane runs to its end before the swarm ends, even if one of them breaks
      const ends = await Promise.allSettled(lanes.map(async (lane) => {
        while (next < tasks.length && !this.stopped) {
          const i = next++;
          results[i] = await this.swarmOne(sid, tasks[i], this.swarmRows[i], lane, opts);
          this.showSwarm();
          this.swarmLive();
        }
      }));
      for (const e of ends) if (e.status === 'rejected') this.ui.log('✗', `Swarm: ${String((e.reason && e.reason.message) || e.reason)}`);
    } catch (e) {
      if (!(e instanceof StopError)) this.ui.log('✗', `Swarm: ${String(e.message || e)}`);
    } finally {
      this.cancelCards(null);
      for (const w of this.workers) { try { w.stop(); } catch (e) { /* gone */ } }
      // tasks that never started (STOP): said so, in their rows and in the ledger line
      this.swarmRows.forEach((row, i) => {
        if (!results[i]) { results[i] = { n: row.n, tid: '', status: 'STOPPED', note: 'not started' }; if (row.state === 'queued') { row.state = 'idle'; row.cap = 'Not started (stopped)'; } }
      });
      const count = (s) => results.filter((r) => r.status === s).length;
      const done = count('DONE'), failed = results.length - done - count('STOPPED');
      // 6.6: a task you stopped on its own row is not a problem: the swarm is done when every other task is
      const byYou = results.filter((r) => r.status === 'STOPPED' && r.byYou).length;
      if (sid) {
        await this.silk.append('SPIDER', 'RESULT', `SWARM ${sid} END done=${done} failed=${failed} stopped=${count('STOPPED')}` +
          `${byYou ? ' by_you=' + byYou : ''} :: ` +
          clean(results.map((r) => `#${r.n} ${r.tid || '-'} ${r.status}`).join(', '), 400)).catch(() => {});
      }
      this.releaseSwarm?.();
      this.releaseSwarm = null;
      const all = done === results.length;
      const fine = !all && byYou > 0 && done + byYou === results.length;
      const title = this.stopped ? 'Swarm stopped' : (all ? 'Swarm done' : fine ? (done ? `Swarm done (${byYou} stopped by you)` :
        'Swarm stopped (you stopped each task)') : 'Swarm finished with problems');
      this.ui.result({ title, text: results.map((r) => `#${r.n}${r.tid ? ' ' + r.tid : ''} ` +
        saidOnce(r.byYou ? BY_YOU : (WORD[r.status] || r.status), clean(r.note || '', 160))).join('\n') });
      this.signal({ state: this.stopped ? 'idle' : (all || (fine && done) ? 'done' : fine ? 'idle' : 'error'), cap: title,
        result: `${done} of ${results.length} done${byYou ? `, ${byYou} stopped by you` : ''}`, next: '', route: '', to: '' });
      if (sid) this.move?.('', 'end', `Swarm ${sid}: ${done} of ${results.length} done${count('STOPPED') ? `, ${count('STOPPED')} stopped` : ''}` +
        `${byYou ? ` (${byYou} by you)` : ''}`, { status: this.stopped ? 'STOPPED' : (all || (fine && done) ? 'DONE' : fine ? 'STOPPED' : 'FAILED') });
      debug('swarm', 'end', { sid, done, failed, stopped: count('STOPPED') }, 1);
      this.showSwarm();
      this.workers = [];
      this.busy = false;
      this.finish(this.stopped ? 'STOPPED' : (all || (fine && done) ? 'DONE' : fine ? 'STOPPED' : 'FAILED'));
    }
    const ok = (r) => r.status === 'DONE' || (r.status === 'STOPPED' && r.byYou);
    return { status: this.stopped ? 'STOPPED' : (results.every(ok) && results.some((r) => r.status === 'DONE') ? 'DONE' :
      results.every(ok) ? 'STOPPED' : 'FAILED'), sid, results };
  },

  // 6.6: stop one task of a swarm from its row (■ in the panel); the others carry on. A task that has not started
  // yet is skipped: its turn goes to the next one. STOP still stops them all. Says so in the log and the ledger.
  stopOne(n, by = 'you') {
    const row = (this.swarmRows || []).find((r) => r.n === Number(n));
    if (!row || row.status || row.byYou || this.stopped || !this.swarmOn()) return false;
    row.byYou = true;
    row.held = false;                               // (6.6.2: a task paused on its own stops too)
    const w = (this.workers || []).find((x) => x.badge && x.badge.n === row.n);
    const before = !w && row.state === 'queued';
    if (before) { row.state = 'idle'; row.cap = 'Skipped: stopped by you before it started'; }
    else row.cap = 'Stopping: stopped by you (the other tasks carry on)';
    if (w) w.stop();                                // its cards answer "stop" too (its ui.cancelWaiting)
    this.cancelCards(row.n);
    this.silk.append('KEEPER', 'DECISION', `SWARM ${this.tid} #${row.n}${row.tid ? ' ' + row.tid : ''} STOP_ONE by=${clean(by, 20).replace(/\s+/g, '_')}` +
      `${before ? ' before_start' : ''} :: the other tasks carry on`).catch(() => {});
    this.ui.log('■', `#${row.n} ${before ? 'skipped: stopped by you before it started' : 'stopped by you'}. The other tasks carry on.`);
    debug('swarm', 'stop-one', { sid: this.tid, n: row.n, before, by }, 1);
    this.showSwarm();
    this.swarmLive();
    return true;
  },

  // 6.6.2: pause one task of a swarm (⏸ on its row or its line on SPHERE, or "pause 2" from afar): its worker holds at
  // its next safe point and the others carry on; ▶ (or "resume 2") carries it on. Pause alone still pauses them all,
  // Resume alone carries on all but a task paused on its own, and STOP stops them all. Says so in the log and the
  // ledger. Only a task that has a worker: one still waiting for a free worker can be skipped (■), not paused.
  pauseOne(n, by = 'you') {
    const row = (this.swarmRows || []).find((r) => r.n === Number(n));
    const w = row && (this.workers || []).find((x) => x.badge && x.badge.n === row.n);
    if (!row || !w || row.status || row.byYou || row.held || this.stopped || !this.swarmOn()) return false;
    row.held = true;
    w.alone = true;
    w.pauseTask(by);                                // (already held by Pause alone: it stays held when Resume is pressed)
    w.signal({ alone: true });
    row.cap = 'Pausing on its own: it holds at its next safe point (the other tasks carry on)';
    this.silk.append('KEEPER', 'DECISION', `SWARM ${this.tid} #${row.n}${row.tid ? ' ' + row.tid : ''} PAUSE_ONE by=${clean(by, 20).replace(/\s+/g, '_')}` +
      ' :: the other tasks carry on').catch(() => {});
    this.ui.log('⏸', `#${row.n} paused by you: it holds at its next safe point. The other tasks carry on (▶ on its row carries it on).`);
    this.move?.('', 'pause', `#${row.n} paused on its own (${by}): the other tasks carry on`);
    debug('swarm', 'pause-one', { sid: this.tid, n: row.n, by }, 1);
    this.showSwarm();
    this.swarmLive();
    return true;
  },

  resumeOne(n, by = 'you') {
    const row = (this.swarmRows || []).find((r) => r.n === Number(n));
    if (!row || !row.held || row.status || row.byYou || this.stopped || !this.swarmOn()) return false;
    const w = (this.workers || []).find((x) => x.badge && x.badge.n === row.n);
    row.held = false;
    if (w) {
      w.alone = false;
      w.signal({ alone: false });
      if (!this.paused) w.resumeTask();             // a swarm paused as a whole stays paused: Resume carries them all on
    }
    row.cap = this.paused ? 'Paused with the swarm: Resume carries them all on' : 'Carrying on';
    this.silk.append('KEEPER', 'DECISION', `SWARM ${this.tid} #${row.n}${row.tid ? ' ' + row.tid : ''} RESUME_ONE by=${clean(by, 20).replace(/\s+/g, '_')}` +
      `${this.paused ? ' swarm_paused' : ''}`).catch(() => {});
    this.ui.log('▶', this.paused ? `#${row.n} is no longer paused on its own; the swarm is still paused (Resume carries them all on).` : `#${row.n} carries on.`);
    this.move?.('', 'resume', this.paused ? `#${row.n} no longer paused on its own (the swarm is still paused)` : `#${row.n} carries on (${by})`);
    debug('swarm', 'resume-one', { sid: this.tid, n: row.n, by, swarmPaused: !!this.paused }, 1);
    this.showSwarm();
    this.swarmLive();
    return true;
  },

  async nextSwarmId() {
    let n = 0;
    for (const e of await this.silk.entries()) {
      const m = /^SWARM S-(\d+) START/.exec(e.summary);
      if (m) n = Math.max(n, +m[1]);
    }
    return 'S-' + String(n + 1).padStart(4, '0');
  },

  // One task, start to end, by a worker of its own.
  async swarmOne(sid, t, row, lane, opts) {
    while (this.paused && !this.stopped && !row.byYou) await sleep(250);       // paused: a new task waits too
    if (this.stopped) return { n: row.n, tid: '', status: 'STOPPED', note: 'not started' };
    if (row.byYou) return this.byYouEnd(row, { n: row.n, tid: '', status: 'STOPPED', note: 'stopped by you before it started (the other tasks carried on)' });
    const slot = { tab: null };
    const w = new this.constructor({ silk: this.silk, ui: this.workerUi(row), settings: this.settings, adapters: this.adapters, helper: this.helper,
      worker: { n: row.n, color: row.color, host: () => this.swarmHost(slot) } });
    // the worker reads your settings and AI list live, from the Spider that started it
    Object.defineProperty(w, 'settings', { get: () => this.settings, set() { /* the panel's */ }, configurable: true });
    Object.defineProperty(w, 'adapters', { get: () => this.adapters, set() { /* the panel's */ }, configurable: true });
    w.badge = { n: row.n, color: row.color };
    this.workers.push(w);
    row.state = 'thinking';
    row.cap = 'Starting';
    this.showSwarm();
    let r;
    try {
      const tab = await this.swarmTab(lane);
      while ((this.paused || row.held) && !this.stopped && !row.byYou && !w.stopped) await sleep(50);     // (6.6.2: or this task alone)
      if (this.stopped || w.stopped || row.byYou) throw new StopError();
      row.win = lane.win;
      row.tab = tab.id;
      debug('swarm', 'worker', { sid, n: row.n, tab: tab.id, lane: lane.i }, 1);
      r = await w.runAgent(t.task, tab.id, { project: opts.project, brain: opts.brain || '', source: `Swarm ${sid} #${row.n}`, swarm: `${sid}#${row.n}`, startUrl: t.url || '' });
    } catch (e) {
      r = { status: e instanceof StopError ? 'STOPPED' : 'FAILED', note: String((e && e.message) || e) };
      if (!(e instanceof StopError)) w.ui.log('✗', r.note);
    } finally {
      this.workers = this.workers.filter((x) => x !== w);
      w.dispose();
      if (slot.tab != null) chrome.tabs.remove(slot.tab).catch(() => {});      // its AI chat tab in the Spider window
    }
    row.tid = w.tid || row.tid;
    if (row.byYou && r.status === 'STOPPED') {
      return this.byYouEnd(row, { n: row.n, tid: w.tid || '', status: 'STOPPED', note: 'stopped by you (the other tasks carried on)' +
        (r.note && !/^stopped\b/i.test(r.note) ? `: ${r.note}` : '') });
    }
    row.status = r.status;
    if (!row.result) row.result = { title: WORD[r.status] || r.status, text: r.note || '' };
    return { n: row.n, tid: w.tid || '', status: r.status, note: r.note || '' };
  },

  // 6.6: a swarm is running now (its rows stay on show after it ends, and a task may run after it)
  swarmOn() { return !!(this.busy && this.releaseSwarm && this.swarmRows && this.swarmRows.length); },

  // 6.6: the end of a task you stopped on its own row (or skipped before it started)
  byYouEnd(row, res) {
    row.status = 'STOPPED';
    row.state = 'idle';
    row.cap = res.tid ? 'Stopped by you' : 'Skipped: stopped by you before it started';
    row.result = { title: BY_YOU, text: res.note };
    return Object.assign(res, { byYou: true });
  },

  // A worker's tab: one window per lane, tiled over the screen (or a tab), reused by the lane's next task.
  async swarmTab(lane) {
    if (lane.tab != null) {
      try { const t = await chrome.tabs.get(lane.tab); if (t) return t; } catch (e) { /* closed: make another */ }
    }
    let t;
    if (this.settings.swarmWindows === 'tabs') {
      t = await chrome.tabs.create({ url: 'about:blank', active: false });
    } else {
      const n = most('swarmMax', this.settings.swarmMax, 3);
      const box = tileFor(lane.i, Math.min(n, (this.swarmRows || []).length || n), globalThis.screen, Math.min(520, (globalThis.innerWidth || 0) + 16));
      const win = await createWindow(Object.assign({ url: 'about:blank', focused: false, type: 'normal' }, box));   // refused anyway: Chrome places it
      t = win.tabs[0];
      lane.win = win.id;
    }
    lane.tab = t.id;
    return t;
  },

  // A worker's AI chat: a tab of its own in the Spider window (made one at a time).
  async swarmHost(slot) {
    return oneAtATime('spider-brain-window', async () => {
      const main = await this.brainHost();
      if (slot.tab != null) {
        try { const t = await chrome.tabs.get(slot.tab); if (t && t.windowId === main.win) return { win: main.win, tab: slot.tab, created: false }; } catch (e) { /* closed */ }
      }
      const t = await chrome.tabs.create({ windowId: main.win, url: 'about:blank', active: false });
      slot.tab = t.id;
      return { win: main.win, tab: t.id, created: true };
    });
  },

  // What a worker shows: its lines in the panel's log (with its number), its own row in the
  // swarm board, and its cards one at a time with everyone else's.
  workerUi(row) {
    const main = this.ui;
    const tag = `#${row.n}`;
    const card = (stopValue, show) => new Promise((resolve) => {
      if (this.stopped) { resolve(stopValue); return; }
      this.cards.push({ n: row.n, stopValue, resolve, show, done: false });
      this.pumpCards();
    });
    const mine = () => this.cardOn && this.cardOn.n === row.n;
    return {
      status: (text) => { row.words = text; this.showSwarm(); },
      log: (icon, text, o) => main.log(icon, `${tag} ${text}`, o),        // (6.5.5: a picture with it)
      clearWaiting: () => {                       // the page's own card was answered: this one goes
        if (mine()) { const job = this.cardOn; main.clearWaiting(); this.endCard(job, job.stopValue); }
        this.cards = this.cards.filter((j) => { if (j.n !== row.n) return true; this.endCard(j, j.stopValue); return false; });
      },
      cancelWaiting: () => this.cancelCards(row.n),
      pauseAuto: () => { if (mine() && main.pauseAuto) main.pauseAuto(); },
      approve: (o) => card('stop', () => main.approve(Object.assign({}, o, { title: `${tag} · ${o.title}` }))),
      ask: (q) => card(null, () => main.ask(`${tag} · ${q}`)),
      choice: (title, text, buttons) => card('stop', () => main.choice(`${tag} · ${title}`, text, buttons)),
      plan: (title, lines, o) => card(false, () => main.plan(`${tag} · ${title}`, lines, o)),
      mission: (live) => {
        row.state = live.state || row.state;
        row.tid = live.tid || row.tid;
        row.step = live.step || 0;
        row.cap = live.cap || row.cap;
        row.next = live.next || '';
        this.showSwarm();
        this.swarmLive();
      },
      result: (r) => { row.result = { title: r.title, text: r.text || '' }; this.showSwarm(); },
      feed: (live, patch) => { if (main.feed) main.feed(live, patch); },       // each worker's steps in the live feed (6.1)
      move: (m) => { if (main.move) main.move(m); },
      pulse: (s, w) => { if (main.pulse) main.pulse(s, w); },                    // (6.5.2)                            // each worker's moves on "Spider at work" (6.5: they carry its number)
    };
  },

  pumpCards() {
    if (this.cardOn) return;
    const job = this.cards.shift();
    if (!job) return;
    if (job.done) { this.pumpCards(); return; }
    this.cardOn = job;
    let shown;
    try { shown = Promise.resolve(job.show()); } catch (e) { shown = Promise.resolve(job.stopValue); }
    shown.then((v) => this.endCard(job, v), () => this.endCard(job, job.stopValue));
  },

  endCard(job, v) {
    if (!job.done) { job.done = true; job.resolve(v); }
    if (this.cardOn === job) { this.cardOn = null; setTimeout(() => this.pumpCards(), 0); }
  },

  // Worker n's cards answer "stop" (all workers' when n is null): the one on screen goes too.
  cancelCards(n) {
    this.cards = (this.cards || []).filter((j) => { if (n != null && j.n !== n) return true; this.endCard(j, j.stopValue); return false; });
    if (this.cardOn && (n == null || this.cardOn.n === n)) {
      const job = this.cardOn;
      if (this.ui.cancelWaiting) this.ui.cancelWaiting();
      this.endCard(job, job.stopValue);
    }
  },

  // The coordinator's line in the panel: how many are working, waiting for you, done.
  swarmLive() {
    const c = swarmCounts(this.swarmRows);
    this.signal({ state: c.waiting ? 'waiting' : 'thinking', step: c.done,
      cap: `Swarm: ${c.working} working, ${c.paused ? `${c.paused} paused, ` : ''}${c.waiting} waiting for you, ${c.done} of ${c.total} finished` });
  },

  showSwarm() {
    if (this.ui.swarm) this.ui.swarm((this.swarmRows || []).map((r) => Object.assign({}, r, { result: r.result ? Object.assign({}, r.result) : null })));
  },
};
