// engine.js -- the Web: Spider's kernel, inside your browser.
//
// DO IT (agent):  look at the page -> ask the brain AI for ONE action ->
//                 ask YOU (Allow / Skip / Stop) -> do it -> write silk -> repeat.
// ASK AIs:        same question to several AIs, cross-checked on this PC.
// RESEARCH:       search, read pages, send only the best excerpts, cross-check.
// READ A SITE:    crawl one site into a text file. No AI involved.
//
// Rules (Spider 4): what may happen by itself is decided only by YOUR
// settings (lib/settings.js, the Settings page), through lib/policy.js. The
// safe defaults are the Spider 3 rules: read-only steps run on their own,
// clicks and typing ask first unless you trusted the task, risky steps (send,
// buy, delete, post, log in...) always ask, secrets are never typed. Every step
// leaves silk, and so does every settings change.

import { Tab, onUserCancel } from './tab.js';
import { AIChat } from './ai.js';
import { LocalChat } from './local-ai.js';
import * as I from './instinct.js';
import * as B from './brain.js';
import { sleep, norm, clean, StopError, isWebUrl, host, sameUrl, sameRoute, sha256hex, spiderPage, workable, oneAtATime, retainJob, fitWindow, createWindow, siteWords } from './util.js';
import * as R from './records.js';
import * as S from './skills.js';
import * as G from './guess.js';
import { Replay } from './engine-replay.js';
import { Actions } from './engine-actions.js';
import { Loop } from './engine-loop.js';
import { Research } from './engine-research.js';
import { Crawl } from './engine-crawl.js';
import { Swarm, swarmCounts } from './engine-swarm.js';
import { resolveControl, targetFrom } from './semantic-controls.js';
import * as P from './policy.js';
import { debug } from './debug.js';
import { makeMove, stationOfRoute } from './moves.js';
import { sawWords, sawBrief } from './saw.js';
import { CHANNELS as FROM_AFAR } from './remote.js';
import { inputLock, takesInput, inputWhat } from './input.js';

const MODE_WORD = { ask: 'Question', research: 'Research', crawl: 'Read site', do: 'Task' };   // (6.5: the start and end moves)

// Steps that can open a new tab (Spider looks for one after them), and steps whose effect
// on the page Spider watches load (the quick page check, Settings, Limits and speed).
const OPENS_TABS = new Set(['click', 'double_click', 'key', 'select', 'type']);
const WATCHED = new Set(['click', 'double_click', 'right_click', 'type', 'drag', 'key', 'select']);

// (siteWords: in util.js since 6.1, so the live feed uses the same rule; still exported from here.)
export { siteWords };

export class Engine {
  // worker: a swarm worker (engine-swarm.js), { n, color, host }: one of several tasks at once
  constructor({ silk, ui, settings, adapters, helper, worker }) {
    this.helper = helper || null;                 // the Python helper on this PC (may be missing)
    this.pyToken = null;                          // the Python run going on right now
    this.live = { state: 'idle' };                // what Spider is doing, for the panel, SPHERE and MILLENNIUM
    this.silk = silk;
    this.ui = ui;
    this.settings = settings;
    this.adapters = adapters;
    this.busy = false;
    this.stopped = false;
    this.brainState = { win: null, tab: null };   // Spider's ONE brain window and tab
    this.work = null;                             // the tab Spider is working in
    this.spawned = [];                            // new tabs opened by the work tab
    this.robots = new Map();
    this.lastFetch = new Map();
    this.worker = worker || null;
    if (!this.worker) {                           // (a worker is stopped by the Spider that started it)
      onUserCancel(() => {
        if (this.busy) { this.ui.log('■', 'You pressed Cancel on the browser bar - stopping.'); this.stop(); }
      });
    }
    // A link that opens a NEW tab: remember it, so Spider can follow it.
    this.onTabCreated = (t) => {
      if (this.busy && this.work && t.openerTabId === this.work.id) this.spawned.push(t.id);
    };
    // The browser sometimes swaps a tab for a new one (prerender, sleeping tabs).
    this.onTabReplaced = (added, removed) => {
      if (this.work && this.work.id === removed) this.work.id = added;
      if (this.brainState.tab === removed) { this.brainState.tab = added; this.saveBrain(); }
    };
    chrome.tabs.onCreated.addListener(this.onTabCreated);
    chrome.tabs.onReplaced.addListener(this.onTabReplaced);
  }

  // A swarm worker lets go of the browser's events when its task is over.
  dispose() {
    try { chrome.tabs.onCreated.removeListener(this.onTabCreated); chrome.tabs.onReplaced.removeListener(this.onTabReplaced); } catch (e) { /* gone */ }
  }

  // ---------------------------------------------------------------- the brain window
  // Made once, then reused for every task and every AI. Remembered for the
  // whole browser session, so reopening the Spider panel finds it again.
  async loadBrain() {
    if (this.worker) return;                      // a worker has a tab of its own in that window
    try { const s = await chrome.storage.session.get('brain'); if (s && s.brain) this.brainState = s.brain; } catch (e) { /* not available */ }
  }

  async saveBrain() {
    if (this.worker) return;
    try { await chrome.storage.session.set({ brain: this.brainState }); } catch (e) { /* not available */ }
  }

  async brainHost() {
    if (this.worker) {                            // a swarm worker: its own tab in the Spider window (engine-swarm.js)
      const h = await this.worker.host();
      this.brainState = { win: h.win, tab: h.tab };
      return h;
    }
    let { win } = this.brainState;
    let tab = null;
    if (win != null) {
      try {
        await chrome.windows.get(win);
        const tabs = await chrome.tabs.query({ windowId: win });
        tab = tabs.length ? (tabs.find((t) => t.id === this.brainState.tab) || tabs[0]).id : null;
      } catch (e) { win = null; }
    }
    let created = false;
    if (win == null || tab == null) {
      // near the top right, wholly on the screen (5.2's demo found a short screen refusing 520 by 760)
      const scr = globalThis.screen || {};
      const w = await createWindow(Object.assign({ url: 'about:blank', type: 'popup', focused: false },
        fitWindow({ width: 520, height: 760, left: (scr.availLeft || 0) + (scr.availWidth || 1400) - 540, top: (scr.availTop || 0) + 40 }, scr)));
      win = w.id;
      tab = w.tabs[0].id;
      created = true;
    }
    this.brainState = { win, tab };
    await this.saveBrain();
    return { win, tab, created };
  }

  // ---------------------------------------------------------------- basics
  check() { if (this.stopped) throw new StopError(); }

  // ---------------------------------------------------------------- PAUSE (pauseTask / resumeTask:
  // pause(ms) is the Boba loop's wait between runs, in engine-loop.js)
  // Pause takes hold at the next safe point: before Spider looks at the page for
  // its next step, before it asks an AI, between AIs and between loop runs. Nothing
  // is cut off half-way, and STOP still works while paused.
  pauseTask(from) {
    if (!(this.busy || this.looping) || this.paused) return false;
    this.paused = true;
    this.pausedFrom = from || 'panel';
    for (const w of this.workers || []) w.pauseTask(from);    // a swarm: every worker pauses at its next safe point
    this.signal({ paused: true });
    if (!this.worker) this.move('', 'pause', `Pause pressed (${from || 'panel'}): Spider holds at its next safe point`);
    return true;
  }

  resumeTask() {
    if (!this.paused) return false;
    this.paused = false;
    for (const w of this.workers || []) if (!w.alone) w.resumeTask();   // (6.6.2: a swarm task paused on its own stays paused)
    this.signal({ paused: false });
    if (!this.worker) this.move('', 'resume', 'Resumed: Spider carries on');
    return true;
  }

  async holdIfPaused() {
    if (!this.paused) return;
    const was = { state: this.live.state, cap: this.live.cap };
    this.ui.status('Paused', 'wait');
    this.signal({ state: 'paused', cap: this.alone ? 'Paused on its own: ▶ on its row carries it on (the other tasks carry on)' : 'Paused: press Resume to carry on' });
    await this.silk.append('SPIDER', 'NOTE', `${this.tid ? 'TASK ' + this.tid + ' ' : ''}PAUSED at a safe point (asked from ${this.pausedFrom || 'the panel'}` +
      `${this.alone ? ', this task alone' : ''})`);
    while (this.paused) { this.check(); await sleep(250); }
    this.check();
    await this.silk.append('SPIDER', 'NOTE', `${this.tid ? 'TASK ' + this.tid + ' ' : ''}RESUMED`);
    this.ui.status('Working', 'work');
    this.signal({ state: was.state && was.state !== 'paused' ? was.state : 'thinking', cap: was.cap });
  }

  // by: 'closing' when the panel itself is closing (nobody pressed STOP: the picture says so, 6.5.1)
  stop(by = '') {
    if (!this.worker && (this.busy || this.looping) && !this.stopped) {
      this.move('', 'stop', by === 'closing' ? 'The panel closed: everything stops (nobody pressed STOP)' : 'STOP pressed: everything stops', by ? { from: by } : {});
    }
    this.paused = false;
    this.stopped = true;
    for (const w of this.workers || []) w.stop();   // a swarm: STOP stops every worker
    if (this.ui.cancelWaiting) this.ui.cancelWaiting();
    if (this.pyToken && this.helper) this.helper.call('python.stop', { token: this.pyToken }, 5000).catch(() => {});
    if (this.clickerRunning && this.helper) this.helper.call('clicker.stop', {}, 15000).catch(() => {});
    this.inputBack(by);
  }

  // 6.6.2: the PC's real mouse and keyboard, one step at a time (lib/input.js). A desktop step that takes them waits
  // while another has them (a swarm worker), and says so; every other kind of step carries on meanwhile.
  async takeInput(action) {
    const who = this.worker ? '#' + this.worker.n : 'Spider';
    const h = inputLock.holder;
    if (h) {
      this.ui.log('⌨', `Waiting for the mouse and keyboard: ${h.who === 'Spider' ? 'Spider' : 'Spider ' + h.who} has them (${h.what}).`);
      this.signal({ cap: `Waiting for the mouse and keyboard (${h.who === 'Spider' ? 'Spider' : h.who} has them)` });
    }
    try { return await inputLock.take(who, inputWhat(action), () => this.stopped); } catch (e) { this.check(); throw e; }
  }

  // STOP gives them back at once and says so (idea 55). The helper also stops typing what it has not typed yet
  // (helper 3.4.0: an older helper finishes the words it was given, then stops). A worker stopped on its own gives back
  // only its own turn.
  inputBack(by) {
    try {
      const had = this.worker ? inputLock.giveBackFrom('#' + this.worker.n, 'stopped') : inputLock.giveBack(by === 'closing' ? 'the panel closed' : 'STOP');
      if (!had) return;
      if (this.helper) this.helper.call('desktop.release', {}, 5000).catch(() => {});
      this.ui.log('⌨', `${this.worker ? `#${this.worker.n} stopped` : 'STOP'}: the mouse and keyboard are yours again (Spider was ${had.what || 'using them'}).`);
      this.silk.append('SPIDER', 'NOTE', `${this.tid ? 'TASK ' + this.tid + ' ' : ''}INPUT given back at once (${this.worker ? 'stopped' : 'STOP'})`).catch(() => {});
    } catch (e) { /* never in STOP's way */ }
  }

  // Tell the panel, SPHERE and MILLENNIUM what Spider is really doing now.
  signal(patch) {
    this.live = Object.assign({}, this.live, patch, { at: Date.now() }, this.worker ? { worker: this.worker.n } : {});
    if (this.ui.mission) this.ui.mission(this.live);
    if (this.ui.feed) this.ui.feed(this.live, patch);   // the live feed to your phone (6.1, lib/live.js)
    R.emit('state', { live: this.live, ran: !!patch.last });   // ran: a step just ran (SPHERE's "Recent steps", 6.1)
    if (!this.worker) this.shareSphere();         // (the SPHERE website hears the swarm as one Spider)
    this.crawlState();                            // the spider on the page (engine-crawl.js), during a task
  }

  // 6.5: one move, for the pictures of everything Spider does (lib/moves.js, lib/moves-draw.js): the panel's
  // "Spider at work" board, SPHERE's card and the Debug page draw it. A swarm worker's moves carry its number.
  // A picture never breaks a task: anything wrong here is dropped.
  // 6.5.5: Spider waits for the page to settle after a step (no fixed waits, since 4.3). The board shows the wait at
  // Page and closes it the moment the page settles, early (the usual case) or at the longest wait. Spider itself only:
  // a swarm worker's waits are its own.
  settleShow(phase, o) {
    try { if (this.ui && this.ui.settle && !(this.settings && this.settings.movesOn === false)) this.ui.settle(phase, o || {}); } catch (e) { /* only a picture */ }
  }
  async settleSeen(cap, wait) {
    const t0 = Date.now();
    let how = 'stopped';
    this.settleShow('start', { cap });
    try { how = await wait(); return how; } finally { this.settleShow('end', { how: how || 'done', ms: Date.now() - t0 }); }
  }

  // 6.5.2: something left this PC that is counted, not drawn as a bead (MovesLog.pulse): what the SPHERE website is told.
  pulse(station, what) {
    try { if (this.ui && this.ui.pulse && !(this.settings && this.settings.movesOn === false)) this.ui.pulse(station, what); } catch (e) { /* the picture is only a picture */ }
  }

  move(station, act, text, o = {}) {
    try {
      if (!this.ui || !this.ui.move || (this.settings && this.settings.movesOn === false)) return null;
      const m = makeMove(station, act, text, Object.assign({ tid: this.tid || '', worker: this.worker ? this.worker.n : 0 }, o));
      if (m) this.ui.move(m);
      if (m && m.tid && !this.worker) {             // 6.6.2: this task's moves (where, what, colour; never the words), saved with
        if (this.trailTid !== m.tid) { this.trailTid = m.tid; this.trail = []; }      // each step, so a cut-off task is drawn from them
        this.trail.push({ s: m.station, a: m.act, c: m.color });
        if (this.trail.length > 60) this.trail.shift();
      }
      return m;
    } catch (e) { return null; }
  }

  // The SPHERE website may show what Spider is doing, only if you turned that on
  // (Settings, Connected apps; off as Spider ships). It gets the state word,
  // the step number, where the next step goes and when that was said; in a
  // swarm, how many of its tasks are working, waiting for you and finished
  // (numbers only, 6.1). Never the page or anything typed, and the task and next step only
  // with a second yes ("Also show the task and next step", 6.0; off as Spider
  // ships), cut short with card numbers and passwords hidden. sphere-bridge.js
  // passes them to that website only; the panel takes them back when you switch it off.
  shareSphere(again) {
    if (!this.settings || this.settings.sphereSiteState !== true) { this.sphereSaid = ''; return; }
    const l = this.live || {};
    const rec = { state: l.state || 'idle', step: Math.min(999, Math.max(0, Math.floor(Number(l.step) || 0))),
      route: l.next && B.ROUTES[l.route] ? l.route : '', at: l.at || Date.now() };
    if (this.settings.sphereSiteDetails === true) {
      const task = siteWords(l.task), next = siteWords(l.next);
      if (task) rec.task = task;
      if (next) rec.next = next;
    }
    if (/^S-\d+$/.test(String(l.tid || '')) && (this.swarmRows || []).length) {
      const c = swarmCounts(this.swarmRows);
      rec.swarm = { working: c.working, waiting: c.waiting, done: c.done, total: c.total };
    }
    const said = rec.state + '|' + rec.step + '|' + rec.route + '|' + (rec.task || '') + '|' + (rec.next || '') +
      '|' + (rec.swarm ? [rec.swarm.working, rec.swarm.waiting, rec.swarm.done, rec.swarm.total].join(',') : '');
    if (said === this.sphereSaid && !again) return;        // nothing new to say
    this.sphereSaid = said;
    try { chrome.storage.local.set({ sphereLive: rec }).catch(() => {}); } catch (e) { /* not in Spider's panel */ }
    this.pulse('phone', `the SPHERE website was told: ${rec.state}${rec.step ? ', step ' + rec.step : ''}${rec.task ? ' (with the task)' : ''}`);   // 6.5.2
  }

  // What the brain should know about this PC: Python, the desktop, and the
  // tools and scripts that already worked here.
  async promptExtras(task, resumed) {
    const st = this.settings;
    let python = null, desktop = false, known = [];
    if (this.helper) {
      try { await this.helper.connect(); } catch (e) { /* not set up */ }
      if (this.helper.ready) {
        python = st.usePython === false ? null : this.helper.info;          // switched off: not offered to the AI
        desktop = st.useDesktop !== false && !!this.helper.info.desktop;
      }
    }
    if (st.useTools !== false || python) {
      try {
        const tools = st.useTools === false ? {} : await R.loadTools();
        const scripts = python ? ((await this.helper.call('scripts.list', {}, 8000)).scripts || []) : [];
        known = B.knownFor(task, tools, scripts, R.toolStage);
      } catch (e) { /* no records yet */ }
    }
    let skills = [], skillIndex = '';
    if (st.useSkills !== false) {
      try { skills = await S.promptLines(task); skillIndex = await S.indexLine(); } catch (e) { /* no skills yet */ }
    }
    return { python, desktop, clicker: desktop && st.useClicker !== false, useSkills: st.useSkills !== false, useTools: st.useTools !== false,
      useLook: st.useLook !== false, secrets: st.secretsTyping || 'never', secretsWhere: st.secretsWhere || 'task-site', copy: st.copyButtons || 'skip',
      pageRule: st.pageInstructions || 'never', trustedPages: (st.trustedPages || []).slice(), guessSensitive: st.guessSensitive === true,
      pyInstall: st.pyInstall || 'task', historySteps: Number(st.historySteps) || 12, batch: this.batchMax(), planDone: st.planDone !== false,
      known, skills, skillIndex, resumed: resumed || null };
  }

  label(name) { return (this.adapters[name] && this.adapters[name].label) || name; }

  env() {
    return {
      silk: this.silk,
      check: () => this.check(),
      host: () => this.brainHost(),
      timeout: (this.settings.answerTimeout || 240) * 1000,
      stable: this.settings.stableMs || 3000,
      loginWait: this.settings.loginWaitMs || 20000,
      poll: this.settings.pollMs || 1000,
      noStart: (this.settings.noStartSecs || 30) * 1000,
      agree: this.settings.agreeNotices || 'ask',
      resend: this.settings.resendUnanswered || 'never',
      dismiss: this.settings.dismissNotices !== false,                 // Settings, AI brain: close harmless pop-ups
      quick: this.settings.quickFinish !== false,                      // Settings, AI brain: take a complete answer at once
      quickPage: this.settings.quickSettle !== false,                  // Settings, Limits and speed: quick page check
      stuck: (Number(this.settings.stuckSecs) || 45) * 1000,          // Settings, Advanced
      readerMissed: this.settings.readerMissed || 'say',              // 6.5.5 Settings, AI brain: "When the reader sees nothing"
    };
  }

  // 6.5.5: an AI's reader saw nothing (lib/saw.js). Say what the AI's page showed, with its picture (the panel keeps the
  // newest few, nothing is saved or sent), and give the short form a move carries, so "Spider at work" marks the AI.
  sawSay(label, saw) {
    if (!saw) return null;
    const pic = saw.pic && saw.pic.b64 ? `saw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` : '';
    try {
      this.ui.log('🔍', sawWords(label, saw), pic ? { pic: { id: pic, b64: saw.pic.b64, mime: saw.pic.mime || 'image/jpeg', title: `${label}: the AI's page when the reader saw nothing` } } : undefined);
    } catch (e) { /* the log is only words */ }
    debug('ai', 'saw-nothing', { ai: label, chars: saw.chars, where: saw.where || '-', used: !!saw.used, picture: !!pic, why: saw.why || '' }, 0);
    return sawBrief(saw, pic);
  }

  async closeWindow() {
    if (this.worker) {                            // a worker closes its own tab, never the Spider window
      const { tab } = this.brainState;
      this.brainState = { win: null, tab: null };
      if (tab != null) { try { await chrome.tabs.remove(tab); } catch (e) { /* closed */ } }
      return;
    }
    const { win } = this.brainState;
    this.brainState = { win: null, tab: null };
    await this.saveBrain();
    if (win == null) return;
    try { await chrome.windows.remove(win); } catch (e) { /* closed */ }
  }

  // End of a task: keep the brain window for next time (unless you asked
  // Spider to close it), just let go of its tab.
  async endBrain() {
    if (this.settings.closeBrain === true) { await this.closeWindow(); return; }
    if (this.brainState.tab != null) { try { await chrome.debugger.detach({ tabId: this.brainState.tab }); } catch (e) { /* not attached */ } }
  }

  async nextTaskId() {
    let n = 0;
    for (const e of await this.silk.entries()) {
      const m = /^TASK T-(\d+) START/.exec(e.summary);
      if (m) n = Math.max(n, +m[1]);
    }
    return 'T-' + String(n + 1).padStart(4, '0');
  }

  async begin(mode, text, extra, from = '') {
    if (this.busy) throw new Error('Spider is already working on something');
    if (!this.silk.writable()) throw new Error(this.silk.broken + ' - Spider will not act until this is looked at (Settings, Protections).');
    if (!this.looping && !this.worker) { this.stopped = false; this.paused = false; }
    this.check();
    this.busy = true;
    this.trusted = false;
    try {
      // the number and the START line together, one task at a time: two tasks starting at once
      // (a swarm) never get the same number
      await oneAtATime('spider-task-id', async () => {
        this.tid = await this.nextTaskId();
        this.releaseTask = await retainJob(this.tid);
        if (!this.releaseTask) throw new Error('That job ID is still active');
        await this.silk.append('SPIDER', 'INTENT', `TASK ${this.tid} START mode=${mode}${extra ? ' ' + extra : ''} :: ${clean(text, 250)}`);
      });
    } catch (e) { this.releaseTask?.(); this.releaseTask = null; this.busy = false; throw e; }
    this.taskMode = mode;
    if (mode !== 'do') this.move('', 'start', `${MODE_WORD[mode] || mode} ${this.tid}: ${clean(text, 160)}`, { from: from || 'panel' });   // (Do it says its own, with where the task came from)
    return this.tid;
  }

  async end(status, note, finalize) {
    if (this.taskMode && this.taskMode !== 'do') this.move('', 'end', `${MODE_WORD[this.taskMode] || this.taskMode} ${this.tid} ${status}${note ? ': ' + note : ''}`, { status });
    try {
      await this.silk.append('SPIDER', 'RESULT', `TASK ${this.tid} ${status}${note ? ' :: ' + clean(note, 300) : ''}`);
      if (finalize) await finalize();
    }
    finally { this.releaseTask?.(); this.releaseTask = null; this.busy = false; }
  }

  // Close out tasks that were cut off (browser or panel closed mid-task).
  async markInterrupted() {
    return oneAtATime('spider-task-id', () => this.reconcileJobs());
  }

  async reconcileJobs() {
    const open = new Map();
    for (const e of await this.silk.entries()) {
      const m = /^(?:TASK|LOOP|SWARM) ([TLS]-\d+) (START|DONE|STOPPED|FAILED|LIMIT|ASK|END|INTERRUPTED)\b/.exec(e.summary);
      if (!m) continue;
      if (m[2] === 'START') open.set(m[1], e); else open.delete(m[1]);
    }
    const cuts = [];
    for (const id of open.keys()) {
      const release = await retainJob(id);
      if (!release) continue;
      try {
        // A job may have completed between our snapshot and the marker acquisition.
        const ended = new RegExp('^(?:TASK|LOOP|SWARM) ' + id + ' (DONE|STOPPED|FAILED|LIMIT|ASK|END|INTERRUPTED)\\b');
        if ((await this.silk.entries()).some(e => ended.test(e.summary))) continue;
        await this.silk.append('SPIDER', 'SYSTEM', `${id.startsWith('L-') ? 'LOOP' : (id.startsWith('S-') ? 'SWARM' : 'TASK')} ${id} INTERRUPTED (Spider was closed while working)`);
        cuts.push(id);
      } finally { release(); }
    }
    return cuts;
  }

  failed(e) {
    if (e instanceof StopError) {
      this.ui.result({ title: 'Stopped', text: 'Spider stopped. Nothing else will happen until you press Go again.' });
      return ['STOPPED', 'stopped by you'];
    }
    const msg = String((e && e.message) || e);
    this.ui.result({ title: 'Spider hit a problem', text: msg });
    return ['FAILED', msg];
  }

  finish(status) {
    const map = { DONE: ['Done', 'idle'], STOPPED: ['Stopped', 'stop'], FAILED: ['Problem', 'error'], LIMIT: ['Step limit', 'idle'], ASK: ['Needs an answer', 'idle'] };
    const [t, k] = map[status] || ['Idle', 'idle'];
    this.lastEnd = { tid: this.tid || '', status: status || '', at: Date.now() };   // (for "status" from afar: lib/remote.js)
    this.ui.status(t, k);
  }

  // ---------------------------------------------------------------- brains
  order(prefer, list) {
    const names = (list || this.settings.ais || []).filter((n) => this.adapters[n]);
    if (prefer && this.adapters[prefer]) return [prefer, ...names.filter((n) => n !== prefer)];
    return names;
  }

  // The chat for a brain: an AI website in the Spider window (AIChat), or an AI program on
  // this PC (LocalChat). Spider's own brain is not a chat: null.
  makeChat(name, env) {
    const ad = this.adapters[name] || {};
    if (ad.builtin === 'spider') return null;
    if (ad.builtin === 'local') return new LocalChat(name, ad, env || this.env(), this.settings);
    return new AIChat(name, ad, env || this.env());
  }

  // Open an AI chat in the Spider window. If it needs a login, pause and let
  // YOU log in (in your own browser), instead of hitting a wall.
  async openChat(name) {
    const chat = this.makeChat(name);
    if (!chat) { this.ui.log('ℹ', `${this.label(name)} cannot answer questions in words: it only does plain steps on a page.`); return null; }
    let ok = await chat.open();
    if (chat instanceof LocalChat) {
      this.ui.log('🧠', ok ? `Using ${chat.label()} (an AI program on this PC; no website)` : `${chat.label()} is not ready: ${chat.why}`);
      while (!ok) {
        const pick = await this.ui.choice(`${chat.label()} is not answering`,
          `Spider could not use the AI program on this PC: ${chat.why}. Start it (or fix the address in Settings, AI brain), then click "Try again".`,
          [{ id: 'retry', label: 'Try again', kind: 'go' }, { id: 'skip', label: 'Use another AI' }, { id: 'stop', label: 'Stop', kind: 'stop' }]);
        if (pick === 'stop') throw new StopError();
        if (pick === 'skip') { this.ui.log('↷', `Skipped ${chat.label()}`); return null; }
        ok = await chat.reload();
      }
      return chat;
    }
    this.ui.log('🧠', chat.created ? `Opened ${chat.label()} in the Spider window` : `Using ${chat.label()} (same Spider window)`);
    while (!ok) {
      await chat.show();
      const pick = await this.ui.choice(`Log in to ${chat.label()}`,
        `Spider opened ${chat.label()} in its own window but can't find the chat box. If you see a login page, ` +
        `log in there yourself (Spider never sees or types your password). Then click "I'm logged in".`,
        [{ id: 'retry', label: "I'm logged in", kind: 'go' }, { id: 'skip', label: 'Use another AI' }, { id: 'stop', label: 'Stop', kind: 'stop' }]);
      if (pick === 'stop') { await chat.release(); throw new StopError(); }
      if (pick === 'skip') { await chat.release(); this.ui.log('↷', `Skipped ${chat.label()}`); return null; }
      ok = await chat.reload();
    }
    return chat;
  }

  // Settings, Limits and speed: the quick page check after a step (see Tab.settle).
  settleOpts(from) {
    const s = this.settings;
    const n = (v, d) => (v == null || v === '' || !isFinite(Number(v)) ? d : Number(v));
    return { quick: s.quickSettle !== false, from: from || Date.now(), still: n(s.pageStillMs, 400), cap: n(s.loadingWaitSecs, 5) * 1000 };
  }

  async loadStartPage(startUrl) {
    const cur = await this.work.info().catch(() => ({ url: '' }));
    await this.holdIfPaused(); this.check();
    if (sameRoute(cur.url, startUrl)) return;
    const from = Date.now();
    await this.settleSeen(this.loadMs() + 9000, async () => {
      await this.work.navigate(startUrl, this.loadMs());
      return this.work.settle(9000, () => this.check(), this.settleOpts(from));
    });
    this.ui.log('🧭', `Opened the start page: ${startUrl}`);
    await this.silk.append('SPIDER', 'RESULT', `TASK ${this.tid} START PAGE ${clean(startUrl, 200)}`);
  }

  async nextBrain(ctx) {
    if (ctx.chat) { try { await ctx.chat.release(); } catch (e) { /* gone */ } ctx.chat = null; }
    while (++ctx.idx < ctx.order.length) {
      this.check();
      if ((this.adapters[ctx.order[ctx.idx]] || {}).builtin === 'spider') continue;   // Spider's own brain is not a chat (instinct.js)
      const c = await this.openChat(ctx.order[ctx.idx]);
      if (c) {
        ctx.chat = c;
        if (ctx.started) {
          this.ui.log('🧠', `Switched the brain to ${c.label()}`);
          await this.silk.append('SPIDER', 'SYSTEM', `TASK ${this.tid} BRAIN now ${c.name}`);
        }
        ctx.started = true;
        return c;
      }
    }
    return null;
  }

  // Ask the brain; if it fails, move to the next AI with the full picture.
  async think(msg, ctx) {
    for (;;) {
      this.check();
      await this.holdIfPaused();                  // Pause: before asking the AI
      const image = ctx.image || null;
      const r = await ctx.chat.send(msg, { image, complete: B.isCompleteReply });     // a whole step at the end = done writing
      ctx.image = null;                       // a picture goes with one message only
      if (r.status === 'OK') {
        const name = ctx.chat.label();
        ctx.sawBrief = r.saw ? this.sawSay(name, r.saw) : null;    // 6.5.5: taken from where the reader does not look ("Use it")
        if (r.notes && r.notes.length) this.ui.log('ℹ', `${name}: ${r.notes.join('; ')}`);
        if (r.sentBy && !['button', 'enter', 'local'].includes(r.sentBy)) this.ui.log('ℹ', `${name} only took the message on a later try (${r.sentBy}).`);
        if (r.stuckBusy) this.ui.log('ℹ', `${name}'s "still writing" sign never went away, so Spider took the answer once it stopped changing.`);
        return r.text;
      }
      this.ui.log('⚠', `${ctx.chat.label()}: ${r.error || r.status}`);
      // 6.5.5: no answer from this AI, drawn at its own thread (before, its question stayed lit until the task ended),
      // with what the page showed when the reader saw nothing
      this.move('ai', 'noanswer', `${ctx.chat.label()}: ${r.error || r.status}`, { who: ctx.chat.label(), saw: r.saw ? this.sawSay(ctx.chat.label(), r.saw) : null });
      if (r.status === 'NEEDS_YOU') {
        // A notice that may mean agreeing to something: only you click that.
        await ctx.chat.show();
        this.ui.status('Waiting for you', 'wait');
        const pick = await this.ui.choice(`${ctx.chat.label()} needs you`,
          `${r.error}. Spider did not click it for you, because it may mean agreeing to something. ` +
          'Read it in the Spider window, click its button yourself if you agree, then click "Send again". Nothing was sent yet.',
          [{ id: 'retry', label: 'Send again', kind: 'go' }, { id: 'skip', label: 'Use another AI' }, { id: 'stop', label: 'Stop', kind: 'stop' }]);
        if (pick === 'stop') throw new StopError();
        this.check();
        if (pick === 'retry') {
          ctx.image = image;
          this.ui.status(`Thinking (${ctx.chat.label()})`, 'work');
          this.ui.log('↻', `Sending the same message to ${ctx.chat.label()} again.`);
          continue;
        }
      }
      if (!(await this.nextBrain(ctx))) throw new Error('none of your AIs could answer. Log in to one (Check AIs) and try again.');
      this.ui.status(`Thinking (${ctx.chat.label()})`, 'work');       // the badge names the AI really working now
      this.signal({ state: 'thinking', cap: `Thinking (${ctx.chat.label()})` });
      msg = B.introPrompt(ctx.task, ctx.pageText, ctx.history, this.tid, ctx.source, ctx.extras);
    }
  }

  // ---------------------------------------------------------------- DO IT
  // opts (work loop): { loop: 'L-0001', run: 3, startUrl, source: 'Boba' }
  // opts.resume: { tid, steps } for a task that was cut off; opts.selftest: a self-test run
  async runAgent(task, tabId, opts = {}) {
    await this.begin('do', task, `brain=${this.order(opts.brain || this.settings.brain)[0] || '-'}` + (opts.from ? ` from=${opts.from}` : '') +
      (opts.loop ? ` loop=${opts.loop} run=${opts.run} from=${(opts.source || '').toLowerCase()}` : '') +
      (opts.resume ? ` resumes=${opts.resume.tid}` : '') + (opts.selftest ? ' selftest=1' : '') +
      (/^(Schedule|Watch) S-\d+/.test(opts.source || '') ? ` sched=${opts.source.split(' ')[1]}` : '') +
      (opts.project ? ` project=${clean(opts.project, 40).replace(/\s+/g, '_')}` : '') + (opts.swarm ? ` swarm=${opts.swarm}` : ''));
    const taskTab = this.work = new Tab(tabId);
    this.spawned = [];
    this.crawlStart();                            // the spider on the page follows this task's steps (Settings, Look and feel)
    const ctx = { task, order: this.order(opts.brain || this.settings.brain), idx: -1, chat: null, history: [], pageText: '', started: false,
      read: { part: 1, show: false }, obs: null, source: opts.source || '', made: [], silkNote: '',
      trace: [], aiTurns: 0, recipe: null, replayedLines: [], usedSkills: new Set(), desk: null, image: null,
      site: '', selftest: !!opts.selftest, aiGuess: null, stepGuess: null, openGuesses: [], recipeGuess: null, controlGuess: null, recipeDone: false,
      queue: [], planFrom: null, planStop: '', finishTried: false, finishMarks: null, t0: Date.now() };
    let status = 'DONE', note = '', question = '', byUser = false;
    let warnedRecovery = false;
    const remember = async (url) => {
      if (opts.selftest || this.worker) return;
      const saved = await R.saveCurrent({ tid: this.tid, task, source: ctx.source, loop: opts.loop || '',
      url: url || '', steps: (opts.resume ? opts.resume.steps : []).concat(ctx.history).slice(-(Number(this.settings.historySteps) || 12)), at: new Date().toISOString(),
      trail: this.trailTid === this.tid ? (this.trail || []).slice(-60) : [] });     // 6.6.2: its moves so far (a cut-off task is drawn from them)
      if (!saved && !warnedRecovery) {
        warnedRecovery = true;
        this.ui.log('⚠', 'Could not save the current step. Recovery may be incomplete.');
      }
    };
    this.signal({ state: 'thinking', tid: this.tid, task, step: 0, cap: 'Starting', next: '', last: '', made: [], route: '', to: '', waitWhy: '', waitSetting: '', plan: [], planStop: '', planCut: [], source: ctx.source, selftest: !!opts.selftest });
    const fromWord = ctx.source && ctx.source !== 'panel' ? ctx.source : opts.from ? FROM_AFAR[opts.from] || opts.from : '';   // 6.5.3: a task from afar says so
    this.move('', 'start', `Task ${this.tid}${fromWord ? ' (from ' + fromWord + ')' : ''}: ${task}`,
      { from: ctx.source || (opts.from ? 'remote:' + opts.from : 'panel'), loop: opts.loop || '', run: opts.run || 0 });   // 6.5.1: only what started a task counts into its picture (6.5.3: a loop's run says which)
    try {
      await this.holdIfPaused(); this.check();
      this.ui.status('Starting', 'work');
      ctx.extras = await this.promptExtras(task, opts.resume ? opts.resume.steps : null);
      await remember('');
      const startUrl = spiderPage(opts.startUrl) || (isWebUrl(opts.startUrl) ? opts.startUrl : '');
      // A task Spider has done before can finish without the AI (Skills and learning): then the AI's
      // page is only opened if the replay ends up needing it.
      // Spider's own brain (instinct.js) takes the plain steps first; a task it understands all
      // the way through (or with no AI chosen at all) opens no AI unless it turns out to need one.
      ctx.own = this.ownBrain(task, ctx.order, opts);
      const lazyBrain = (ctx.own && (ctx.own.all || ctx.own.only)) || (this.settings.replay !== false && this.settings.replayFinish !== false && !opts.noReplay &&
        !!(await S.recipeFor(task, startUrl || (await this.work.info().catch(() => ({ url: '' }))).url).catch(() => null)));
      // With the quick page check on, the start page loads while the AI's page opens (both take a moment).
      await this.holdIfPaused(); this.check();
      const startP = startUrl && this.settings.quickSettle !== false ? this.loadStartPage(startUrl).then(() => null, (e) => e || new Error('start page')) : null;
      if (!lazyBrain) {
        let brain = null;
        try { brain = await this.nextBrain(ctx); } finally { if (startP && !brain) await startP; }   // nothing left running
        if (!brain) throw new Error('no AI is ready. Click "Check AIs", log in to one, and try again.');
      }
      if (startP) { const e = await startP; if (e) throw e; } else if (startUrl) await this.loadStartPage(startUrl);
      await this.holdIfPaused(); this.check();
      await this.work.front();
      const startInfo = await this.work.info().catch(() => ({ url: '' }));
      const startOk = P.siteAllowed(startInfo.url, this.settings);
      if (!startOk.ok) throw new Error(startOk.why + '. Open another page and try again');
      ctx.startUrl = startInfo.url;
      ctx.site = host(startInfo.url) || '';
      ctx.extras.guess = this.settings.guess !== false;
      ctx.extras.guessLine = ctx.extras.guess ? await G.promptLine(ctx.site).catch(() => '') : '';
      ctx.mayGuessControl = (await G.mayGuess('control', ctx.site, this.settings)).ok;
      if (this.settings.replay !== false && !opts.noReplay) {
        const sk = await S.recipeFor(task, startInfo.url);
        if (sk) this.startRecipe(ctx, sk, 'Spider has done this exact task before');
        else await this.guessRecipe(ctx, task, startInfo.url);
      }
      let result = '', step = 0, lastUrl = '', maxSteps = this.settings.maxSteps || 30;
      const sigs = [];
      for (;;) {
        this.check();
        await this.holdIfPaused();                // Pause: before looking at the page for the next step
        if (ctx.stepGuess) {                      // the AI's guessed step: wrong if it failed or you said no
          if (/^(FAILED|NOT DONE|BLOCKED|SKIPPED)/.test(result)) await this.settleGuess(ctx, ctx.stepGuess, 'wrong', result.split('\n')[0].slice(0, 120));
          else ctx.openGuesses.push(ctx.stepGuess);
          ctx.stepGuess = null;
        }
        if (step >= maxSteps && opts.loop) {   // a loop never stalls on this: report back instead
          status = 'LIMIT';
          note = `used all ${step} steps without finishing`;
          break;
        }
        if (step >= maxSteps) {
          const p = await this.ui.choice('Keep going?', `Spider has taken ${step} steps on this task.`,
            [{ id: 'more', label: '15 more steps', kind: 'go' }, { id: 'stop', label: 'Stop here', kind: 'stop' }]);
          if (p !== 'more') { status = 'STOPPED'; note = `stopped after ${step} steps`; this.ui.result({ title: 'Stopped', text: note }); break; }
          maxSteps += 15;
        }
        step++;
        // the step number goes out as each step starts, whoever plans it (6.1: steps by Spider's own brain or
        // a replay said no number before; the panel, SPHERE and your phone's live feed show it)
        if (!this.live || this.live.step !== step) this.signal({ step });
        let info = await this.work.info().catch(() => null);
        const back = lastUrl || ctx.startUrl || '';
        if (!info && !ctx.reopened && workable(back)) {
          // The tab went away under Spider (closed by mistake, or it crashed): open the same
          // page again, once, and carry on. To stop a task, press STOP.
          ctx.reopened = true;
          const t = await chrome.tabs.create({ url: back, active: true });
          this.work = new Tab(t.id);
          await this.work.waitLoad(20000);
          await this.work.settle(6000, () => this.check(), this.settleOpts());
          this.ui.log('↻', `The tab Spider was working in closed, so it opened ${back} again and kept going.`);
          await this.silk.append('SPIDER', 'SYSTEM', `TASK ${this.tid} TAB REOPENED ${clean(back, 200)}`);
          info = await this.work.info().catch(() => null);
          lastUrl = '';
        }
        if (!info) throw new Error('the tab Spider was working in was closed');
        if (!sameUrl(info.url, lastUrl)) { ctx.read = { part: 1, show: false }; lastUrl = info.url; }   // new page: back to part 1
        const siteOk = P.siteAllowed(info.url, this.settings);
        const tObs = Date.now();
        if (step === 1) debug('engine', 'ready', { ms: tObs - (ctx.t0 || tObs) });     // task start until the first look at the page
        if (siteOk.ok) this.crawlTell('look');          // Spider reads the page: the spider scans it (Spider does not wait for it)
        const obs = siteOk.ok ? await this.observe(this.work, ctx.read) : { unreadable: true, url: info.url, items: [], lines: [], parts: 1 };
        debug('engine', 'observe', { step, ms: Date.now() - tObs, items: (obs.items || []).length, blocked: !siteOk.ok });
        ctx.obs = obs;
        if (ctx.read.show && obs.part) ctx.read.part = obs.part;   // the page may have shrunk; stay in range
        ctx.pageText = siteOk.ok ? B.formatPage(obs, step, ctx.read.show)
          : `STEP ${step}\nPAGE: ${host(info.url)} -- the user's settings block this site: Spider does not read it or act on it here (${siteOk.why}). Use goto to go to another site, or done.`;
        // A saved recipe supplies the next step when it still fits this page; the AI only
        // comes in where it does not (and at the end, to read the result and finish).
        let action = null, replaying = false, from = '';
        if (ctx.recipe) {
          const m = this.recipeNext(ctx, obs, info);
          if (m.action) { action = m.action; replaying = true; from = 'skill'; if (m.guess) await this.noteControlGuess(ctx, m.guess); }
          else await this.stopRecipe(ctx, m.fail);
        }
        // Spider's own brain: the task's plain steps, without the AI, until it is not sure.
        if (!action && ctx.own && !ctx.own.off && !ctx.recipeKey && !ctx.queue.length && ctx.aiTurns === 0) {   // (not after a saved skill ran)
          const n = I.next(ctx.own, obs, ctx.own.n ? result : '');
          if (n.action) { action = n.action; replaying = true; from = 'own'; ctx.own.n++; debug('brain', 'own-step', { step, action: n.action.action }); }
          else if (n.done) { action = { action: 'done', summary: I.summary(ctx.history.slice(ctx.own.from)), why: 'every step the task named is done' }; replaying = true; }
          else await this.ownHandoff(ctx, n.handoff);
        }
        // The rest of a plan the AI sent: each step is checked against the page as it is now.
        if (!action && ctx.queue.length) {
          const q = this.nextPlanned(ctx, obs, info, result);
          if (q.action && q.action.action === 'done') {        // the plan's own done: only with proof on the page
            const why = this.settings.planDone === false ? 'finishing in the same reply as a plan is switched off' : await this.plannedFinish(ctx, task, q.action);
            if (why) { delete q.action; q.why = why; }
          }
          if (q.action) { action = q.action; this.signal({ plan: ctx.queue.map((x) => x.desc), planStop: '', planCut: [] }); }   // 6.5.3: the plan ahead, one less
          else {
            ctx.planStop = q.why;
            this.signal({ plan: [], planStop: q.why, planCut: [q.desc].concat(ctx.queue.map((x) => x.desc)) });   // 6.5.3: the steps it stopped, not done
            ctx.queue = [];
            this.ui.log('🧩', `Stopped the AI's plan before its step ${q.n}: ${q.why}. Asking it about the page as it is now.`);
            await this.silk.append('SPIDER', 'NOTE', `TASK ${this.tid} PLAN STOPPED before step ${q.n} :: ${clean(q.why, 150)}`);
          }
        }
        // Saved steps all done: finish without the AI when the page shows the same result as last time.
        if (!action && ctx.recipeDone && !ctx.finishTried && this.settings.replayFinish !== false) {
          ctx.finishTried = true;
          const f = await this.localFinish(ctx, task, info);
          if (f) { action = { action: 'done', summary: f.summary, why: f.why }; replaying = true; }
        }
        if (!action) {
          if (!ctx.chat) {                         // the first time this task needs the AI (a replay that could not finish by itself)
            this.ui.status('Opening the AI', 'work');
            if (!(await this.nextBrain(ctx))) throw new Error('no AI is ready. Click "Check AIs", log in to one, and try again.');
          }
          let said = result;
          if (ctx.planFrom != null) {                // what happened to the AI's plan, step by step
            const lines = ctx.history.slice(ctx.planFrom);
            said = `YOUR PLAN (${lines.length} step${lines.length === 1 ? '' : 's'} done):\n${lines.join('\n')}` +
              (ctx.planStop ? `\nSpider stopped the rest of the plan: ${ctx.planStop}.` : '') + `\nLAST RESULT: ${result}`;
            ctx.planFrom = null;
            ctx.planStop = '';
          }
          const batch = this.batchMax();
          const msg = ctx.aiTurns === 0 ? B.introPrompt(task, ctx.pageText, null, this.tid, ctx.source, Object.assign({}, ctx.extras, { replayed: ctx.replayedLines, last: result }))
            : B.followPrompt(said, ctx.pageText, this.loopHint(sigs), batch);
          ctx.aiTurns++;
          this.ui.status(`Thinking (${ctx.chat.label()})`, 'work');
          this.signal({ state: 'thinking', step, cap: `Thinking (${ctx.chat.label()})`, url: info.url });
          this.move('ai', 'ask', `Asked ${ctx.chat.label()} for step ${step}`, { who: ctx.chat.label() });
          from = 'ai';
          const tThink = Date.now();
          let reply = await this.think(msg, ctx);
          debug('engine', 'think', { step, ms: Date.now() - tThink });
          const pOpts = { finish: this.settings.planDone !== false };
          let plan = B.parseSteps(reply, batch, pOpts);
          for (let t = 1; !plan.length && t <= 2; t++) {
            this.ui.log('↻', `${ctx.chat.label()}'s reply had no action in it - asking it once more.`);
            reply = await this.think(`${B.BAD_JSON} (turn ${step}, try ${t})`, ctx);
            plan = B.parseSteps(reply, batch, pOpts);
          }
          if (!plan.length) throw new Error(`${ctx.chat.label()} did not reply with an action Spider understands`);
          action = plan[0];
          if (plan.length > 1) {
            ctx.queue = plan.slice(1).map((a, i) => this.planItem(a, obs, info, i + 2));
            ctx.planFrom = ctx.history.length;
            this.signal({ plan: ctx.queue.map((x) => x.desc), planStop: '', planCut: [] });   // 6.5.3: the plan ahead, in the panel and on SPHERE
            this.ui.log('🧩', `${ctx.chat.label()} planned ${plan.length} steps at once. Spider checks each one against the page before doing it.`);
            await this.silk.append('SPIDER', 'NOTE', `TASK ${this.tid} PLAN ${plan.length} steps from one reply`);
          }
        }
        ctx.aiGuess = !replaying && this.settings.guess !== false && (action.guess || (action.sure != null && action.sure < 80))
          ? { sure: action.sure, what: action.guess || '' } : null;
        // A saved step that is not carried out (skipped, blocked, could not start) ends the replay;
        // the AI is told what happened to it in its first message.
        const notDone = async (line, why) => {
          if (!replaying || !ctx.recipe) return;
          ctx.replayedLines.push(`${ctx.replayedLines.length + 1}. ${line}`);
          await this.stopRecipe(ctx, why);
        };
        // Resolve a requested semantic target using only the current observation.
        // Keep normal approval classification and execution unchanged.
        if (action.target && typeof action.target === 'object' && ['click','double_click','right_click','hover','type','select','desktop_use'].includes(action.action)) {
          const desk = action.action === 'desktop_use';
          const list = desk ? (ctx.desk && ctx.desk.window === action.window ? ctx.desk.controls : []) : obs.items;
          const pick = resolveControl(list, action.target);
          const key = desk ? 'n' : 'id';
          if (!pick.ok || (Number.isFinite(action[key]) && action[key] !== pick.id)) {
            result = 'FAILED: ' + (pick.ok ? 'target and numbered control disagree' : pick.reason) + '. Refresh the inventory or choose a unique control.';
            this.ui.log('✗', result);
            ctx.history.push(step + '. semantic target -> ' + result);
            sigs.push(result);
            continue;
          }
          action[key] = pick.id;
        }
        const off = B.OFF_PAGE.has(action.action);
        const el = action.id && !off ? (obs.items || [])[action.id - 1] : (action.action === 'desktop_use' ? this.deskEl(ctx, action) : null);
        if (action.action === 'python') {
          const bad = await this.preparePython(action);
          if (bad) {
            await notDone(`${B.describe(action, el)} -> ${bad.split('\n')[0].slice(0, 100)}`, bad.slice(0, 80));
            result = bad;
            this.ui.log('✗', result);
            ctx.history.push(`${step}. ${B.describe(action, el)} -> ${bad.slice(0, 100)}`);
            sigs.push(B.describe(action, el) + '|prep');
            continue;
          }
        }
        if (action.action === 'drag' && action.to) action.toLabel = ((obs.items || [])[action.to - 1] || {}).label || '';   // where it lands counts for the risk
        const kind = P.categorize(action, el);
        const risk = P.legacyClass(kind);
        // A secret the AI wanted typed is never written down or shown, only blanked (Settings, Protections).
        const desc = B.describe(kind === 'secret' && this.settings.secretsOutOfRecords !== false ? Object.assign({}, action, { text: '••••••' }) : action, el);
        const sid = `${this.tid}#${step}`;
        await this.silk.append('SPIDER', 'INTENT', `STEP ${sid} PROPOSE ${clean(desc, 200)}${action.why ? ' :: ' + clean(action.why, 150) : ''}`);
        this.ui.log('→', desc + (action.why ? ' - ' + action.why : ''));
        this.signal({ next: desc, route: B.routeOf(action.action), to: kind === 'secret' ? '' : B.routeTarget(action, { url: (info && info.url) || (ctx.obs && ctx.obs.url) || '' }) });   // where it goes, before it runs (6.6.2: and which one)
        if (from === 'ai') { this.move('ai', 'answer', `${ctx.chat ? ctx.chat.label() : 'The AI'}: ${desc}`, { who: ctx.chat ? ctx.chat.label() : '', saw: ctx.sawBrief || null }); ctx.sawBrief = null; }
        else if (from === 'skill') this.move('tools', 'replay', `A learned step: ${desc}`);
        else if (from === 'own') this.move('', 'own', `Spider's own brain: ${desc}`);   // 6.5.2: no AI asked, and you see it
        if (ctx.aiGuess && action.action !== 'done') {
          const g = await this.addGuess(ctx, 'ai-step', ctx.aiGuess.sure, ctx.aiGuess.what || desc);
          ctx.stepGuess = g.id;                    // (its move on "Spider at work": addGuess)
          this.ui.log('🤔', `${ctx.chat ? ctx.chat.label() : 'The AI'} is guessing${g.sure != null ? ` (${g.sure}% sure)` : ''}: ${ctx.aiGuess.what || desc}`);
        }

        if (action.action === 'done') {
          note = action.summary || 'done';
          if (this.settings.learn !== false && !opts.noLearn) {       // what the page shows now, saved with what Spider learns
            const now = await this.work.dom('body').catch(() => '');
            ctx.finishMarks = { marks: this.finishMarksFrom(ctx.bodyBefore || '', now, note), url: info.url };
          }
          let guess = null;
          if (ctx.aiGuess) {
            const g = await this.addGuess(ctx, 'ai-answer', ctx.aiGuess.sure, note);
            guess = { id: g.id, sure: g.sure, what: ctx.aiGuess.what };
            this.ui.log('🤔', `That answer is a guess${g.sure != null ? ` (${g.sure}% sure)` : ''}. Tell Spider on the result card if it was right: that is how it learns to guess better.`);
          }
          await this.holdIfPaused(); this.check();
          ctx.doneFailed = !!action.failed;          // the AI said it could not be done: nothing to learn from it
          if (ctx.doneFailed) status = 'FAILED';
          this.ui.result({ title: ctx.doneFailed ? 'Could not be done' : 'Done', text: note, guess });
          break;
        }
        if (action.action === 'ask_user' && opts.loop && this.settings.loopQuestions !== 'me'
          && (this.settings.loopHumanQuestions === 'dispatcher' || !B.HUMAN_ONLY.test(action.question || ''))) {
          // In a work loop, project questions go back to the dispatcher (it knows the
          // project); things a person must do (logins, checks) come to you unless
          // you chose otherwise (Settings, Boba work loop).
          status = 'ASK';
          question = action.question || '';
          note = 'Spider needs an answer: ' + question;
          this.ui.log('❓', `Question for ${opts.source || 'the dispatcher'}: ${question}`);
          break;
        }
        if (action.action === 'ask_user') {
          await this.work.front();
          this.ui.status('Waiting for you', 'wait');
          const ans = await this.ui.ask(action.question || 'Spider has a question for you.');
          if (ans == null) throw new StopError();
          await this.silk.append('KEEPER', 'DECISION', `STEP ${sid} ANSWER :: ${clean(ans, 200)}`);
          result = 'USER ANSWERED: ' + ans;
          ctx.read = { part: 1, show: false };
          ctx.history.push(`${step}. asked the user "${action.question}" -> ${ans}`);
          this.signal({ last: 'You answered Spider\'s question.' });     // the timeline closes the step; your words stay in the log
          continue;
        }
        if (['click', 'double_click', 'right_click', 'hover', 'type', 'select', 'drag'].includes(action.action) && !el) {
          result = `FAILED: there is no [${action.id}] on this page. Use an id from the latest list.`;
          await notDone(`${desc} -> FAILED (not on the page)`, 'a saved step has no control here');
          this.ui.log('✗', result);
          ctx.history.push(`${step}. ${desc} -> no such id`);
          sigs.push(desc + '|noid'); this.signal({ last: result.split('\n')[0].slice(0, 220) });
          continue;
        }
        // Copy buttons put text on the clipboard, which Spider can't read. Don't
        // waste a click (and your OK) on them; point the AI at read/find instead.
        if (action.action === 'click' && el && /^copy\b/i.test(el.label) && !/\b(copy|clipboard)\b/i.test(task) && this.settings.copyButtons !== 'click') {
          result = 'NOT DONE: Spider cannot read the clipboard, so Copy buttons do not help it. To see text, use read ("part":"last" for the end of the page), find, or scroll.';
          await this.silk.append('SPIDER', 'RESULT', `STEP ${sid} NOT DONE copy button (Spider reads the page instead)`);
          this.ui.log('ℹ', 'Skipped a Copy button - Spider reads the page directly instead.');
          await notDone(`${desc} -> not done (Copy button)`, 'a saved step is a Copy button');
          ctx.history.push(`${step}. ${desc} -> not done (clipboard)`);
          sigs.push(desc + '|copy'); this.signal({ last: result.split('\n')[0].slice(0, 220) });
          continue;
        }
        const offAbility = P.abilityOff(action.action, this.settings);
        if (offAbility) {
          result = `NOT DONE: ${offAbility}. Do it another way, or use done.`;
          await this.silk.append('SPIDER', 'RESULT', `STEP ${sid} NOT AVAILABLE ${clean(offAbility, 160)}`);
          this.ui.log('⛔', offAbility + '.');
          await notDone(`${desc} -> not available (switched off)`, 'that ability is switched off');
          ctx.history.push(`${step}. ${desc} -> not available (switched off in Settings)`);
          sigs.push(desc + '|off'); this.signal({ last: result.split('\n')[0].slice(0, 220) });
          continue;
        }
        if (!off && !['done', 'ask_user', 'back'].includes(action.action)) {
          const where = P.siteAllowed(action.action === 'goto' ? action.url : info.url, this.settings);
          if (!where.ok) {
            result = `BLOCKED: ${where.why}. Choose another site, or use done.`;
            await this.silk.append('SPIDER', 'RESULT', `STEP ${sid} BLOCKED site rule: ${clean(where.why, 160)}`);
            this.ui.log('⛔', 'Blocked: ' + where.why + '.');
            await notDone(`${desc} -> BLOCKED (site rule)`, 'a saved step is on a site your settings block');
            ctx.history.push(`${step}. ${desc} -> blocked (site rule)`);
            sigs.push(desc + '|site'); this.signal({ last: result.split('\n')[0].slice(0, 220) });
            continue;
          }
        }
        const pol = P.decide(kind, this.settings, { trusted: this.trusted });
        debug('policy', 'decide', { step, kind, mode: pol.mode, setting: pol.setting, secs: pol.secs, trusted: this.trusted });
        if (pol.mode === 'refuse') {
          result = 'BLOCKED: Spider never types passwords, card numbers or other secrets (the user\'s setting). Use ask_user so the user does it themselves.';
          await this.silk.append('SPIDER', 'RESULT', `STEP ${sid} BLOCKED secret field, nothing typed`);
          this.ui.log('⛔', 'Blocked: your setting says Spider does not type passwords or card numbers (Settings, Protections).');
          await notDone(`${desc} -> BLOCKED (secret field, nothing typed)`, 'a saved step would type into a secret field');
          ctx.history.push(`${step}. ${desc} -> blocked (secret)`);
          sigs.push(desc + '|blocked'); this.signal({ last: result.split('\n')[0].slice(0, 220) });
          continue;
        }
        if (pol.mode === 'run' && !off && !this.settings.practiceMode) this.crawlAheadTo(this.work, action);   // 6.5.2: it sets off while Spider writes the step down
        if (pol.mode === 'run' && kind !== 'read') {
          await this.silk.append('AUTO', 'DECISION', `STEP ${sid} ALLOW without asking (${pol.setting}: ${clean(pol.why, 80)})`);
        }
        if (pol.mode === 'ask') {
          this.ui.status('Waiting for you', 'wait');
          this.signal({ state: 'waiting', cap: 'Waiting for you', waitWhy: pol.why || '', waitSetting: pol.setting || '' });   // why it waits, in words
          this.move('you', 'wait', `Waiting for your yes: ${desc}${pol.why ? ' (' + pol.why + ')' : ''}`);
          const d = await this.approve(this.work, action, desc, pol);
          this.move('you', d === 'stop' || d === 'skip' ? 'no' : 'yes', d === 'auto' ? `Allowed after the countdown: ${desc}` : d === 'skip' ? `Skipped: ${desc}`
            : d === 'stop' ? 'You pressed Stop' : `${this.approvedBy === 'page' ? 'A script on the page' : 'You'} said yes${d === 'trust' ? ' (trusted for this task)' : ''}: ${desc}`);
          if (d === 'auto') {
            const secs = pol.secs;
            await this.silk.append('AUTO', 'DECISION', `STEP ${sid} ALLOW auto-allowed after ${secs}s (Keeper's setting ${pol.setting})`);
            this.ui.log('⏱', `Auto-allowed after ${secs}s.`);
          } else if (this.approvedBy === 'page') {
            await this.silk.append('PAGE', 'DECISION', `STEP ${sid} ${d.toUpperCase()} pressed by a script on the page ("Only real clicks count" is off in Settings)`);
            this.ui.log('⚠', `A script on the page pressed ${d === 'trust' ? 'Trust task' : d[0].toUpperCase() + d.slice(1)} on Spider's card (your setting allows it).`);
          } else {
            await this.silk.append('KEEPER', 'DECISION', `STEP ${sid} ${d.toUpperCase()}`);
          }
          if (d === 'stop') throw new StopError();
          if (d === 'skip') {
            await notDone(`${desc} -> SKIPPED by the user`, 'you skipped a saved step');
            result = 'SKIPPED: the user said no to that. Choose something else, or use ask_user to ask what they want.';
            this.ui.log('↷', 'You skipped that.');
            ctx.history.push(`${step}. ${desc} -> user skipped`);
            sigs.push(desc + '|skip'); this.signal({ last: result.split('\n')[0].slice(0, 220) });
            continue;
          }
          if (d === 'trust') { this.trusted = true; this.ui.log('✓', 'Trusted for the rest of this task (steps set to "always ask" still ask).'); }
        }
        this.ui.status('Working', 'work');
        this.signal({ state: B.capOf(action.action), cap: B.capLabel(action.action), waitWhy: '', waitSetting: '' });
        const station = action.action === 'done' ? '' : stationOfRoute(B.routeOf(action.action));
        // 6.5.3: each tool found or checked is a dot of its own at Tools (Find tools)
        const toolWho = (action.action === 'remember_tool' || action.action === 'check_tool') && action.name ? clean(String(action.name), 40) : '';
        if (station) this.move(station, 'step', desc, { reuse: from === 'skill', who: toolWho });     // 6.5.1: a learned step used again carries a gold star
        this.spawned = [];
        if (!off && ((this.settings.learn !== false && !opts.noLearn) || ctx.queue.length || ctx.recipe)) ctx.bodyBefore = await this.work.dom('body').catch(() => '');   // to see what this step makes appear
        const tAct = Date.now();
        if (this.settings.practiceMode && kind !== 'read') {
          // Practice mode (Settings, Debug): everything up to here happened for real
          // (the AI chose, you were asked); the step itself is not carried out.
          result = 'PRACTICE MODE: this step was approved but not carried out (the user is practising). Carry on as if it worked, or use done.';
          ctx.silkNote = 'PRACTICE not carried out';
          this.ui.log('🎭', 'Practice mode: not done for real.');
        } else {
          try {
            await this.holdIfPaused(); this.check();
            const release = off && takesInput(action) ? await this.takeInput(action) : null;     // 6.6.2: one at a time
            try { result = off ? await this.actOff(ctx, action) : await this.act(ctx, action, el); } finally { if (release) release(); }
          } catch (e) {
            if (e instanceof StopError) throw e;
            result = 'FAILED: ' + String((e && e.message) || e).slice(0, 200);
          }
        }
        debug('engine', 'act', { step, action: action.action, kind, ms: Date.now() - tAct, ok: !/^(FAILED|BLOCKED|NOT )/.test(result) });
        if (/^FAILED/.test(result) && !off) this.crawlTell('oops');   // the step did not work: the spider flinches
        if (action.action !== 'read') ctx.read = { part: 1, show: false };   // anything but read: show the screen again
        const tNew = Date.now();
        const canOpen = OPENS_TABS.has(action.action) && (action.action !== 'type' || !!action.submit);
        const moved = await this.followNewTab(this.settings.quickSettle !== false && (this.settledAt >= tAct || !canOpen));
        debug('engine', 'newtab', { step, ms: Date.now() - tNew });
        if (moved) { result += ' ' + moved; lastUrl = ''; }
        // The AI said what the page should show afterwards: look (Settings, AI brain).
        if (action.expect && !off && action.action !== 'python' && this.settings.expectCheck !== false && !this.settings.practiceMode
          && !/^(FAILED|BLOCKED|NOT |SKIPPED)/.test(result)) {
          const tExp = Date.now();
          const seen = await this.pageShows(this.work, action.expect);
          debug('engine', 'expect', { step, ms: Date.now() - tExp, seen });
          result += seen ? ` (the page shows "${clean(action.expect, 60)}", as expected)` : `\nEXPECTED NOT SEEN: "${clean(action.expect, 80)}" is not on the page.`;
          if (!seen) this.ui.log('🔎', `The page does not show "${clean(action.expect, 60)}", which the AI expected. Spider tells it.`);
        }
        // no page text and no program output in silk: just what happened
        const forSilk = ctx.silkNote || (action.action === 'find' ? result.split(' (1)')[0] : (off ? result.split('\n')[0] : result));
        ctx.silkNote = '';
        await this.silk.append('SPIDER', 'RESULT', `STEP ${sid} ${clean(forSilk, 250)}`);
        this.ui.log(result.startsWith('FAILED') ? '✗' : '✓', result.length > 300 ? result.slice(0, 300) + '...' : result);
        ctx.history.push(`${step}. ${desc} -> ${result.split('\n')[0].slice(0, 120)}`);
        sigs.push(desc + '|' + result.slice(0, 60));
        this.signal({ last: result.split('\n')[0].slice(0, 220), made: ctx.made.slice(-6) });
        if (station) {
          const bad = /^FAILED|^BLOCKED|^ERROR/.test(result);
          // 6.5.3: a checked tool is green when everything it needs is on this PC, amber when it needs something first
          const checked = action.action === 'check_tool' && !bad ? (/: AVAILABLE\b/.test(result) ? 'done' : /: MISSING\b/.test(result) ? 'waiting' : '') : '';
          this.move(station, bad ? 'failed' : 'result', result.split('\n')[0], { reuse: from === 'skill', who: toolWho, color: checked || undefined });
        }
        await this.afterStep(ctx, action, el, obs, info, result, desc, replaying);
        await remember(info.url);
        const gap = Number(this.settings.stepDelayMs) || 0;
        if (gap > 0) { this.ui.status(`Pausing ${Math.round(gap / 100) / 10}s between steps`, 'work'); await this.waitChecked(gap); }
      }
    } catch (e) {
      byUser = e instanceof StopError;
      [status, note] = this.failed(e);
    } finally {
      try { await this.work.dom('unhighlight', {}, { retry: false }); } catch (e) { /* page gone */ }
      await this.work.detach();
      if (ctx.chat) await ctx.chat.release();
      if (!opts.loop) await this.endBrain();
      // The final state goes out BEFORE Spider says it is free, so nothing (SPHERE, the
      // panel, a test) ever sees "thinking" on a task that has already ended.
      this.signal({ state: status === 'DONE' ? 'done' : (status === 'FAILED' ? 'error' : 'idle'), cap: status, result: note.slice(0, 300), next: '', route: '', to: '', waitWhy: '', waitSetting: '' });
      this.move('', 'end', `Task ${this.tid} ${status}${note ? ': ' + note : ''}`, { status, loop: opts.loop || '', run: opts.run || 0 });
      this.crawlStop();                           // (the spider has its last word: done, a problem, or stopped, and leaves)
      // 6.4: guesses settled, what the task taught saved and the cut-off record cleared BEFORE Spider says it
      // is free, so a task started the moment this one ends finds the skill this one taught (before 6.4 they
      // came just after). (Blended from the 6.3.1 candidate: end() runs them, then lets the job go.)
      await this.end(status, note, async () => {
        await this.settleAtEnd(ctx, status).catch(() => {});
        await this.learnFrom(ctx, task, status, note, opts).catch(() => {});
        if (!opts.selftest && !this.worker) await R.clearCurrent(this.tid);
      });
      // Only now, with the job let go, the panel shows Done and its Go button comes back (it reads
      // engine.busy when the status changes). Inside end() the button stayed off after a task from a
      // schedule or from afar: the full 6.4 lab caught it (test 59 found Go dead after test 55's schedule).
      this.finish(status);
    }
    const info = await taskTab.info().catch(() => ({ url: '', title: '' }));
    return { status, note, question, byUser, tabId: taskTab.id, url: info.url, title: info.title, history: ctx.history.slice(-(Number(this.settings.historySteps) || 12)) };
  }

  // Spider's own brain (instinct.js) for this task: null when it is switched off (Settings,
  // AI brain), when it understands nothing of the task, or for a task that resumes. When it
  // is the brain itself ("Spider's own brain (no AI)"), no AI is used at all.
  ownBrain(task, order, opts) {
    const only = (this.adapters[order[0]] || {}).builtin === 'spider';
    if (!only && (this.settings.preBrain === 'off' || opts.noOwnBrain || opts.resume)) return null;
    const u = I.understand(task);
    if (!u.steps.length && !only) return null;
    debug('brain', 'own', { steps: u.steps.length, all: u.all, only }, 1);
    return Object.assign({ i: 0, n: 0, from: 0, off: false, only }, u);
  }

  // Spider's own brain is not sure: the AI takes over, told what was already done and why it stopped.
  async ownHandoff(ctx, why) {
    const o = ctx.own;
    o.off = true;
    debug('brain', 'handoff', { steps: o.n, why }, 1);
    if (o.only) {
      throw new Error(`Spider's own brain could not go on: ${why}. It does plain steps only (open a site, click, type, search, choose, press a key, scroll, wait, find). ` +
        'Choose an AI as the brain (Settings, AI brain), or say the task as plain steps');
    }
    // the AI already open for this task, else the next one in your list (it opens when it is first needed)
    const next = (ctx.chat && ctx.chat.name) || ctx.order.find((n, i) => i > ctx.idx && (this.adapters[n] || {}).builtin !== 'spider') || '';
    const who = next ? this.label(next) : 'the AI';
    ctx.extras = Object.assign({}, ctx.extras, { ownSteps: ctx.history.slice(o.from), ownWhy: why });
    if (!o.n) { this.ui.log('🧠', `Spider's own brain is not sure (${why}), so ${who} plans this task.`); return; }
    this.ui.log('🧠', `Spider's own brain did ${o.n} step${o.n === 1 ? '' : 's'} without an AI, then stopped: ${why}. ${who} takes over from here.`);
    this.crawlTell('say', { text: '→ ' + who, ms: 2200 });
    await this.silk.append('SPIDER', 'NOTE', `TASK ${this.tid} OWN BRAIN did ${o.n} step${o.n === 1 ? '' : 's'}, then ${next || 'the AI'} :: ${clean(why, 150)}`);
  }

  loopHint(sigs) {
    const n = sigs.length;
    if (n >= 3 && sigs[n - 1] === sigs[n - 2] && sigs[n - 2] === sigs[n - 3]) {
      return 'You did the same thing 3 times with the same result. Try something different, or use ask_user.';
    }
    return '';
  }

  async observe(tab, read) {
    try {
      const st = this.settings || {};
      const o = await tab.dom('observe', { part: read && read.show ? read.part : 1, chars: Number(st.pageChars) || 2500, max: Number(st.pageItems) || 120,
        screen: !(read && read.show), screenChars: Number(st.pageChars) || 2500, showSecrets: st.secretsHideFromAI === false,
        secretsOk: (st.secretsTyping || 'never') !== 'never' });
      if (o && o.lines) { o.secrets = st.secretsTyping || 'never'; return o; }
    } catch (e) { /* not scriptable */ }
    const info = await tab.info().catch(() => ({ url: '?' }));
    return { unreadable: true, url: info.url, items: [], lines: [], parts: 1 };
  }

  // If the last action opened a NEW tab (a link with target=_blank, a pop-up),
  // follow it: that is where the page the AI wanted now is.
  // waited: the step already waited for the page (a new tab would have shown up by now),
  // or it was a step that can't open one.
  async followNewTab(waited) {
    if (!this.spawned.length) { if (waited) return ''; await sleep(250); if (!this.spawned.length) return ''; }
    const id = this.spawned[this.spawned.length - 1];
    this.spawned = [];
    try { await chrome.tabs.get(id); } catch (e) { return ''; }
    const old = this.work;
    this.work = new Tab(id);
    this.crawlMoved(old);                         // the spider leaves the old tab and carries on in the new one
    await old.detach();
    await this.work.waitLoad(20000);
    await this.work.settle(6000, () => this.check(), this.settleOpts());
    await this.work.front();
    const info = await this.work.info().catch(() => ({ url: '?' }));
    return `That opened a new tab (${info.url}). Spider is now working in that new tab.`;
  }

  // The countdown for a kind of step under your settings, or null (no countdown).
  // autoSecs(false): an ordinary step; autoSecs(true): a risky one (sending).
  autoSecs(risky, kind) {
    const d = P.decide(kind || (risky ? 'send' : 'ordinary'), this.settings, { trusted: false });
    return d.mode === 'ask' ? d.secs : null;
  }

  // How a plan (Ask AIs, Research, Read a site) is handled: { skip, auto }.
  planRule() {
    const d = P.decide('plans', this.settings, { trusted: false });
    return { skip: d.mode === 'run', auto: d.mode === 'ask' ? d.secs : null };
  }

  // Settings, Advanced: longest wait for a page to load.
  loadMs() { return (Number(this.settings.pageLoadSecs) || 30) * 1000; }

  // Settings, AI brain: "Steps the AI may plan in one reply" (1 = one step per reply).
  batchMax() { return Math.max(1, Math.min(20, Math.round(Number(this.settings.batchSteps) || 1))); }

  // A planned step, with the control it means (found again by its role and words, never by number).
  // 6.5.3: with its words as planned (a secret the AI would type is blanked, as everywhere: Settings, Protections).
  planItem(a, obs, info, n) {
    const it = { action: a, n, url: info.url, target: null, bad: '' };
    let el = null;
    if (a.id != null && Number.isFinite(a.id) && !B.OFF_PAGE.has(a.action)) {
      el = (obs.items || []).find((e) => e.id === a.id) || null;
      if (el) it.target = targetFrom(el); else it.bad = `there was no [${a.id}] on the page`;
    }
    const secret = P.categorize(a, el) === 'secret' && this.settings.secretsOutOfRecords !== false;
    it.desc = clean(B.describe(secret ? Object.assign({}, a, { text: '••••••' }) : a, el), 160);
    return it;
  }

  // The next planned step, if it still fits the page as it is now; else why the plan stops here.
  nextPlanned(ctx, obs, info, result) {
    const q = ctx.queue.shift();
    const stop = (why) => ({ why, n: q.n, desc: q.desc });
    if (/^(FAILED|NOT DONE|BLOCKED|SKIPPED)/.test(result)) return stop('the step before it did not work');
    if (/EXPECTED NOT SEEN/.test(result)) return stop('the page did not show what you expected');
    if (q.bad) return stop(q.bad);
    // (a planned done is checked by what the page shows, wherever the plan ended up: plannedFinish)
    if (q.action.action !== 'done' && !sameRoute(info.url, q.url)) return stop(`the page changed (it is now ${clean(info.url, 120)})`);
    const a = JSON.parse(JSON.stringify(q.action));
    if (q.target) {
      const pick = resolveControl(obs.items || [], q.target);
      if (!pick.ok) return stop(`"${clean(q.target.label, 60)}" (${q.target.role}) is not on the page the same way any more: ${pick.reason}`);
      a.id = pick.id;
    }
    a.why = `${a.why || 'part of the plan'} (planned step ${q.n})`;
    return { action: a, n: q.n, desc: q.desc };
  }

  // Does the page show this text (or a box hold it)? Looks for up to about 2 seconds.
  async pageShows(tab, text) {
    for (let i = 0; i < 6; i++) {
      if (await tab.dom('hasText', { text }).catch(() => false)) return true;
      if (i < 5) await this.waitChecked(350);
    }
    return false;
  }

  // Wait, but stop at once on STOP (checked every 200 ms).
  async waitChecked(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) { this.check(); await sleep(Math.min(200, end - Date.now())); }
    this.check();
  }

  // Ask YOU. The same question appears in the Spider panel and on the page
  // (with the target outlined). Whichever you click first wins. With
  // auto-allow on, an ordinary step goes ahead by itself after the countdown.
  async approve(tab, action, desc, rule) {
    await tab.front();
    // rule: what your settings say for this step (policy.decide), or the 3.x boolean "risky".
    const pol = typeof rule === 'object' && rule ? rule : P.decide(rule ? 'send' : 'ordinary', this.settings, { trusted: false });
    const risky = !!pol.risky;
    const auto = pol.secs || null;
    const code = action.action === 'python' ? (action.shownCode || action.code || '') : '';
    const pageWhy = (action.why || '') + (code ? (action.why ? ' - ' : '') + 'the code is shown in the Spider panel' : '');
    const onPageCard = (secs, autoNote) => tab.dom('highlight', { id: B.OFF_PAGE.has(action.action) ? 0 : (action.id || 0), title: desc, why: pageWhy, risky, auto: secs, autoNote,
      anyClicks: this.settings.realClicksOnly === false },
      { retry: false }).catch(() => 'gone');
    let pageRaw = onPageCard(auto);
    if (!B.OFF_PAGE.has(action.action) && action.id && tab === this.work) this.crawlTell('go', { id: action.id, how: 'ask' });   // the spider waits beside it
    const inPanel = this.ui.approve({ title: desc, why: action.why || '', risky, canTrust: !!pol.canTrust, auto, code, rule: pol.setting, route: B.routeOf(action.action), to: (this.live && this.live.to) || '',
      onPause: () => { tab.dom('autopause', {}, { retry: false }).catch(() => {}); } });
    this.approvedBy = 'you';
    for (;;) {
      // 'allow:script': a script on the page pressed it (only possible with "Only real clicks count" switched off)
      const onPage = pageRaw.then((v) => (['allow', 'trust', 'skip', 'stop', 'wait'].includes(String(v).split(':')[0]) ? v : new Promise(() => {})));
      let d = await Promise.race([inPanel, onPage]);
      if (typeof d === 'string' && d.endsWith(':script')) { d = d.split(':')[0]; this.approvedBy = 'page'; } else this.approvedBy = 'you';
      if (d === 'wait') {                 // "Wait" on the page card: stop the countdown, keep asking
        this.ui.pauseAuto();
        pageRaw = onPageCard(null, 'Countdown stopped. Click Allow when you are ready.');
        continue;
      }
      this.ui.clearWaiting();
      try { await tab.dom('unhighlight', {}, { retry: false }); } catch (e) { /* page changed */ }
      return d;
    }
  }

  // Did the click reach its target? ms: keep looking this long (quick page check) before saying no.
  async clickLanded(tab, token, ms = 0) {
    for (const end = Date.now() + ms; ;) {
      try {
        const c = await tab.dom('clicked', {}, { retry: false });
        if (!c || c.token !== token) return true;   // a new page loaded: the click worked
        if (c.clicked || Date.now() >= end) return c.clicked;
      } catch (e) {
        return true;                                // page is navigating: the click worked
      }
      await sleep(30);
    }
  }

  // STOP can arrive during a cursor animation, a focus change or a retry.
  // A pause here invalidates the measured target. Let the next observation refresh it.
  checkInput() {
    this.check();
    if (this.paused) throw new Error('Paused before input. Check the page again before continuing.');
  }

  async act(ctx, action, el) {
    if (action.action === 'look') return this.look(ctx);
    const tab = this.work;
    const so = this.settleOpts();               // quick page check (Settings, Limits and speed)
    // The debugger banner may resize the viewport on first attachment.
    // Attach BEFORE measuring target rectangles, not during the first click.
    if (['click','double_click','right_click','hover','type','drag'].includes(action.action) ||
        (so.quick && ['key', 'select'].includes(action.action))) {
      if (await tab.attach()) await sleep(120);
      if (so.quick && WATCHED.has(action.action)) await tab.watchNet();   // to see what the step makes the page load
      this.check();
    }
    const before = (await tab.info()).url;
    so.from = Date.now();
    const after = async (verb) => {
      const tS = Date.now();
      this.crawlAhead(tab, ctx, before);         // the spider walks to the next step's thing while the page settles (6.5.2)
      const how = await this.settleSeen(9000, () => tab.settle(9000, () => this.check(), so));
      this.settledAt = Date.now();
      debug('engine', 'settle', { action: action.action, ms: Date.now() - tS, how });
      const now = (await tab.info().catch(() => ({ url: before }))).url;
      return !sameUrl(now, before) ? `${verb}. The page changed to ${now}` : `${verb}.`;
    };
    const name = el ? `"${el.label}"` : '';
    switch (action.action) {
      case 'click': {
        const r = await this.crawlBefore(tab, await tab.dom('rect', { id: action.id }), action, 'click', so);   // the spider walks there first
        if (!r || !r.ok) return 'FAILED: ' + (r ? r.why : 'could not find it');
        await this.crawlTap(r);
        this.checkInput();
        await tab.click(r.x, r.y);
        let ok = await this.clickLanded(tab, r.token, so.quick ? 200 : 0);
        if (!so.quick) { await sleep(200); ok = await this.clickLanded(tab, r.token); }
        if (!ok) {
          const z = await chrome.tabs.getZoom(tab.id).catch(() => 1);
          if (Math.abs(z - 1) > 0.01) {
            const r2 = await tab.dom('rect', { id: action.id });
            this.checkInput();
            if (r2 && r2.ok) { await tab.click(r2.x * z, r2.y * z); await sleep(200); ok = await this.clickLanded(tab, r2.token); }
          }
        }
        if (!ok) {
          this.checkInput();
          const j = await tab.dom('jsclick', { id: action.id }).catch(() => null);
          if (!j || !j.ok) return 'FAILED: the click did not reach it' + (r.covered ? ` (something covers it: "${r.covered}")` : '');
        }
        return after(`Clicked ${name}`.trim());
      }
      case 'double_click': {
        const r = await this.crawlBefore(tab, await tab.dom('rect', { id: action.id }), action, 'click', so);
        if (!r || !r.ok) return 'FAILED: ' + (r ? r.why : 'could not find it');
        await this.crawlTap(r, 'double');
        this.checkInput();
        await tab.doubleClick(r.x, r.y);
        return after(`Double-clicked ${name}`.trim());
      }
      case 'right_click': {
        const r = await this.crawlBefore(tab, await tab.dom('rect', { id: action.id }), action, 'click', so);
        if (!r || !r.ok) return 'FAILED: ' + (r ? r.why : 'could not find it');
        await this.crawlTap(r, 'right');
        this.checkInput();
        await tab.rightClick(r.x, r.y);
        return after(`Right-clicked ${name}`.trim());
      }
      case 'hover': {
        const r = await this.crawlBefore(tab, await tab.dom('rect', { id: action.id }), action, 'hover', so);
        if (!r || !r.ok) return 'FAILED: ' + (r ? r.why : 'could not find it');
        this.crawlTell('feel', { x: r.x, y: r.y });   // its front legs reach over it
        this.checkInput();
        await tab.hover(r.x, r.y);
        await sleep(300);
        return `Hovered over ${name || `[${action.id}]`}.`;
      }
      case 'type': {
        const r = await this.crawlBefore(tab, await tab.dom('rect', { id: action.id }), action, 'type', so);
        if (!r || !r.ok) return 'FAILED: ' + (r ? r.why : 'could not find it');
        await this.crawlTap(r);
        this.checkInput();
        await tab.click(r.x, r.y);
        await sleep(so.quick ? 30 : 150);
        // A secret only gets this far when your settings allow typing secrets (policy.decide).
        const secret = P.categorize(action, el) === 'secret';
        const allowSecret = secret && (this.settings.secretsTyping || 'never') !== 'never';
        this.checkInput();
        let f = await tab.dom('focus', { id: action.id, allowSecret });
        if (so.quick && (!f || !f.ok) && !(f && f.why === 'password')) { await sleep(150); this.checkInput(); f = await tab.dom('focus', { id: action.id, allowSecret }); }
        if (!f || !f.ok) return 'FAILED: ' + (f && f.why === 'password' ? 'that is a password field, and your setting says Spider does not type there (Settings, Protections)' : (f ? f.why : 'could not focus it'));
        this.crawlTell('type', { x: r.x, y: r.y, n: secret ? 8 : String(action.text || '').length });   // it drums on the box (a secret: never its length)
        this.checkInput();
        await tab.insertText(action.text);
        const want = norm(action.text).slice(0, 20);
        let v = '';
        for (const end = Date.now() + 200; ;) {          // the box shows the text (quick: as soon as it does)
          if (!so.quick) await sleep(200);
          v = norm(await tab.dom('value', { id: action.id }).catch(() => ''));
          if (!so.quick || v.includes(want) || Date.now() >= end) break;
          await sleep(30);
        }
        if (!v.includes(want)) {
          this.checkInput();
          await tab.dom('setvalue', { id: action.id, text: action.text });
          v = norm(await tab.dom('value', { id: action.id }).catch(() => ''));
        }
        if (!v.includes(want)) return 'FAILED: the text did not go into that box';
        const shown = secret && this.settings.secretsOutOfRecords !== false ? '••••••' : action.text.slice(0, 60);
        this.checkInput();
        if (action.submit) { await tab.key('Enter'); return after(`Typed "${shown}" into ${name} and pressed Enter`); }
        this.crawlAhead(tab, ctx, before);         // (no settle after typing: it walks while Spider looks at the page again)
        return `Typed "${shown}" into ${name}.`;
      }
      case 'select': {
        if (this.crawlOn()) await this.crawlTap(await this.crawlBefore(tab, await tab.dom('rect', { id: action.id }).catch(() => null), action, 'click', so));
        this.checkInput();
        const r = await tab.dom('select', { id: action.id, option: action.option });
        if (!r || !r.ok) return 'FAILED: ' + (r ? r.why : 'could not choose');
        this.crawlTell('say', { text: '▾ ' + r.chose, ms: 1600 });   // what it chose, in a bubble on your screen
        return after(`Chose "${r.chose}" in ${name}`);
      }
      case 'key': {
        await this.crawlKey(action.key);              // it stomps, with the key's name
        this.checkInput();
        try { await tab.key(action.key); } catch (e) { return `FAILED: Spider doesn't know the key "${action.key}"`; }
        return after(`Pressed ${action.key}`);
      }
      case 'drag': {
        const r = await this.crawlBefore(tab, await tab.dom('rect', { id: action.id }), action, 'drag', so);
        if (!r || !r.ok) return 'FAILED: ' + (r ? r.why : 'could not find it');
        let x2 = r.x + (action.dx || 0), y2 = r.y + (action.dy || 0), onto = '';
        if (action.to) {
          const t = await tab.dom('rect', { id: action.to, noScroll: true });
          if (!t || !t.ok) return `FAILED: there is no [${action.to}] to drop it on. Use an id from the latest list.`;
          const vp = await tab.send('Runtime.evaluate', { expression: '[innerWidth, innerHeight]', returnByValue: true }).catch(() => null);
          const [vw, vh] = (vp && vp.result && vp.result.value) || [1e9, 1e9];
          if (t.x < 0 || t.y < 0 || t.x > vw || t.y > vh) return `FAILED: [${action.to}] is not on the screen together with [${action.id}]. Scroll so both show, then drag again.`;
          x2 = t.x; y2 = t.y; onto = ` onto [${action.to}]`;
        }
        this.crawlTell('drag', { x: r.x, y: r.y, x2, y2, ms: 360 });   // it rides along
        this.checkInput();
        await tab.drag(r.x, r.y, x2, y2);
        await sleep(300);
        return after(`Dragged ${name || `[${action.id}]`}${onto || ` by ${Math.round(x2 - r.x)}, ${Math.round(y2 - r.y)} pixels`}`);
      }
      case 'scroll': {
        this.crawlTell('scroll', { dir: action.direction });   // it holds on while the page moves under it
        this.checkInput();
        const r = await tab.dom('scroll', { dir: action.direction });
        if (so.quick) await this.settleSeen(1500, () => tab.settle(1500, () => this.check(), Object.assign({}, so, { from: Date.now(), still: Math.min(so.still, 250) })));
        else await sleep(400);
        return `Scrolled ${action.direction} (now ${r ? r.pct : '?'}% down the page).`;
      }
      case 'goto': {
        let url = String(action.url || '').trim();
        const own = spiderPage(url);
        if (own) url = own;
        else if (/^chrome-extension:/i.test(url)) {
          return 'FAILED: Spider can open its own SPHERE and LEGO pages ({"action":"goto","url":"sphere.html"} or "lego.html")' +
            (this.settings.ownPages === true ? ', and (the user allows it) settings.html, debug.html, millennium.html, workbench.html and welcome.html' : '') +
            '. Browsers keep extensions off other extensions\' pages, and Spider never works on its own panel. Use ask_user if the user must do something there.';
        } else if (!isWebUrl(url)) url = /^[\w-]+(\.[\w-]+)+/.test(url) ? 'https://' + url : '';
        if (!url) return 'FAILED: that is not a web address. Use a full address like https://example.com';
        await this.crawlClimb();                       // it climbs out, and drops onto the new page
        await this.holdIfPaused(); this.check();
        if (sameRoute(url, before)) {
          await chrome.tabs.reload(tab.id);
          await tab.waitLoad(this.loadMs());
          return after(`That page was already open, so Spider reloaded it`);
        }
        await this.settleSeen(this.loadMs() + 9000, async () => {
          await tab.navigate(url, this.loadMs());
          return tab.settle(9000, () => this.check(), so);
        });
        this.settledAt = Date.now();
        const now = (await tab.info().catch(() => ({ url: before }))).url;
        if (sameRoute(now, before)) {
          return `FAILED: the page did not change - this tab is still on ${before}. The site may be asking "Leave this site?", ` +
            'or refusing the visit. Try a link on the page instead, or use ask_user.';
        }
        return `Opened ${url}. The page is now ${now}`;
      }
      case 'back': {
        await this.crawlClimb();
        if (!(await tab.back())) return 'FAILED: there is no page to go back to';
        await tab.waitLoad(15000);
        return after('Went back a page');
      }
      case 'read': {
        const parts = (ctx.obs && ctx.obs.parts) || 1;
        const current = ctx.read.show ? ctx.read.part : 0;
        let want = action.part === 'last' ? parts : (typeof action.part === 'number' ? action.part : current + 1);
        if (want > parts) {
          ctx.read = { part: parts, show: true };
          return `There is no more page text: part ${parts} of ${parts} is the last part (shown below). Use find to search the page, or move on.`;
        }
        want = Math.max(1, want);
        ctx.read = { part: want, show: true };
        this.crawlTell('look');
        return `Showing part ${want} of ${parts} of the page text.`;
      }
      case 'find': {
        const q = String(action.text || '').trim();
        if (!q) return 'FAILED: find needs some words to look for, like {"action":"find","text":"order number"}';
        const r = await tab.dom('find', { text: q, max: Number(this.settings.findResults) || 6 });
        if (!r || !r.count) return `No "${q}" on this page.`;
        this.crawlTell('look');
        await sleep(300);
        return `Found "${q}" ${r.count} time(s); the first one is now on the screen. ` + r.snippets.map((x, i) => `(${i + 1}) ...${x}...`).join(' ');
      }
      case 'wait': {                                   // Settings, Limits: longest wait in one step (STOP still stops it)
        const most = Number(this.settings.waitMaxSecs) || 10;
        const secs = Math.max(0, Math.min(most, Number(action.seconds) || 3));
        this.crawlTell('wait', { ms: secs * 1000 });  // a ring fills around it until the wait is over
        await this.waitChecked(secs * 1000);
        return Number(action.seconds) > most ? `Waited ${most}s (the most for one step in Settings).` : 'Waited.';
      }
      default: return `FAILED: Spider doesn't know the action "${action.action}"`;
    }
  }

  // A screenshot of the page with numbered boxes, sent with the next message to the AI.
  async look(ctx) {
    const tab = this.work;
    const hid = await this.crawlTell('hide', {}, { wait: 400 });     // the AI sees the page, not the spider on it
    if (hid) debug('crawl', 'hide', { hidden: !!hid.hidden });
    const n = await tab.dom('marks', { max: Number(this.settings.lookMarks) || 80 }).catch(() => 0);
    await sleep(150);
    let shot;
    try { shot = await tab.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); } finally {
      await tab.dom('unmarks', {}).catch(() => {});
      this.crawlTell('unhide');
      this.crawlTell('look');
    }
    if (!shot || !shot.data) return 'FAILED: the browser would not take a screenshot of this page';
    const img = { b64: shot.data, mime: 'image/jpeg', name: `look-${this.tid}-${Date.now() % 100000}.jpg` };
    if (this.helper && this.helper.ready) {
      try { img.path = (await this.helper.call('image.save', { b64: img.b64, mime: img.mime, name: img.name.replace(/\.jpg$/, '') }, 20000)).path; } catch (e) { /* paste instead */ }
    }
    ctx.image = img;
    ctx.silkNote = `LOOK screenshot ${Math.round(shot.data.length * 0.75 / 1024)}KB with ${n} numbered boxes`;
    return `Screenshot taken with ${n} numbered boxes. It goes with my next message: the yellow numbers match the [n] list.`;
  }
}

// A picture of the page Spider works on now (6.1): for your phone ("screen", Settings, Remote
// control, off as Spider ships) and the live wall of a swarm's windows in the panel. Only while a
// task runs, only a web page, never a site your lists keep Spider off (Settings, Websites). While
// Spider holds the tab, the browser draws it without bringing it forward; otherwise the tab must
// be the one showing in its window, or Spider holds it for the picture (a task running behind
// another tab: the debugger is on its tab for clicks anyway) and lets go if the task ended meanwhile.
// Nothing is saved: the picture goes where it was asked for, and the ledger says only that it went.
async function within(p, ms) {
  let t;
  try { return await Promise.race([p, new Promise((resolve) => { t = setTimeout(() => resolve(null), ms); })]); } finally { clearTimeout(t); }
}

Engine.prototype.livePicture = async function livePicture(opts = {}) {
  const tab = this.work;
  if (!this.busy) return { ok: false, why: 'Spider is not working on a page now' };
  if (!tab) return { ok: false, why: 'it has no page yet' };
  let t;
  try { t = await chrome.tabs.get(tab.id); } catch (e) { return { ok: false, why: 'its tab is closed' }; }
  if (!isWebUrl(t.url)) return { ok: false, why: 'it is not on a web page now' };
  const site = P.siteAllowed(t.url, this.settings || {});
  if (!site.ok) return { ok: false, why: site.why };
  const quality = Math.max(20, Math.min(90, Math.round(Number(opts.quality) || 60)));
  let data = '', how = '';
  const viaDebugger = async () => {
    const shot = await within(chrome.debugger.sendCommand({ tabId: tab.id }, 'Page.captureScreenshot', { format: 'jpeg', quality }), opts.wait || 4000);
    return shot && shot.data ? shot.data : '';
  };
  try { if (tab.held()) { data = await viaDebugger(); how = 'held'; } } catch (e) { /* let go meanwhile */ }
  if (!data && t.active) {
    try {
      const w = await chrome.windows.get(t.windowId);
      if (w && w.state !== 'minimized') {
        const url = await within(chrome.tabs.captureVisibleTab(t.windowId, { format: 'jpeg', quality }), opts.wait || 4000);
        data = url ? String(url).split(',')[1] || '' : '';
        how = 'shown';
      }
    } catch (e) { /* the browser said no (too many pictures a second, or the window is gone) */ }
  }
  if (!data && opts.hold !== false && this.busy) {
    let mine = false;
    try {
      mine = await tab.attach();
      data = await viaDebugger();
      how = 'held for it';
    } catch (e) { /* the browser said no */ }
    if (mine && !this.busy) await tab.detach();              // the task ended meanwhile: let go, as its end would have
  }
  if (!data) return { ok: false, why: !t.active && opts.hold === false ? 'its tab is behind another one just now' : 'the browser would not draw it just now (try again in a moment)' };
  return { ok: true, b64: data, mime: 'image/jpeg', how, url: t.url, title: t.title || '', tid: this.tid || '', step: (this.live && this.live.step) || 0,
    worker: this.worker ? this.worker.n : 0, kb: Math.round(data.length * 0.75 / 1024) };
};

// The Engine's other bricks snap on here (each file says what it does).
Object.assign(Engine.prototype, Replay, Actions, Loop, Research, Crawl, Swarm);
