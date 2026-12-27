// engine-loop.js -- a brick of the Engine: The Boba work loop: check in with Boba for the next task, run it with the chosen brain, report back, and keep going.
// It snaps onto the Engine class in engine.js (Object.assign onto its prototype), so
// every method here works exactly as if it were written inside the class.

import { AIChat } from './ai.js';
import * as B from './brain.js';
import * as R from './records.js';
import { sleep, clean, StopError, isWebUrl, host, oneAtATime, retainJob } from './util.js';
import { def } from './settings.js';
import { GREY } from './moves.js';

export const Loop = {
  // ---------------------------------------------------------------- WORK LOOP (Boba dispatches)
  // Boba writes the work, Spider does it: check in with Boba -> run Boba's task
  // with your brain AI -> report back -> repeat. Ends when Boba says there is
  // nothing to do, at the run limit, after N failed runs in a row (Settings, Boba work loop), or on STOP.
  bobaAdapter(url) {
    const base = {
      label: 'Boba', url, marker: true, pick: 'SPIDER TASK|NO TASK', stable_ms: 5000, timeout_s: 300,
      input: ['textarea', "div[contenteditable='true']", "[role='textbox']", "input[type='text']"],
      send: ["button[aria-label*='send' i]", "button[type='submit']", "[data-testid*='send' i]"],
      answer: [], busy: ["button[aria-label*='stop' i]", "[data-testid*='stop' i]"],
    };
    return Object.assign(base, (this.adapters && this.adapters.boba) || {}, { url });
  },

  async nextLoopId() {
    let n = 0;
    for (const e of await this.silk.entries()) {
      const m = /^LOOP L-(\d+) START/.exec(e.summary);
      if (m) n = Math.max(n, +m[1]);
    }
    return 'L-' + String(n + 1).padStart(4, '0');
  },

  async loadLastRun(project) {
    try { const s = await chrome.storage.local.get('loopLast'); return (s.loopLast || {})[project] || null; } catch (e) { return null; }
  },

  async saveLastRun(project, run) {
    try {
      const s = await chrome.storage.local.get('loopLast');
      const all = s.loopLast || {};
      all[project] = { task: run.task, status: run.status, note: run.note, question: run.question, history: run.history, url: run.url };
      await chrome.storage.local.set({ loopLast: all });
    } catch (e) { /* best effort */ }
  },

  // How this Spider is set up, in one sentence for the dispatcher (it plans better knowing).
  rulesForBoba() {
    const s = this.settings;
    const kinds = ['approveOrdinary', 'approveSend', 'approveMoney', 'approveDelete', 'approveAgree', 'approveKeys', 'approvePython', 'approveApps'];
    const asks = kinds.filter((k) => s[k] !== 'auto');
    const secrets = (s.secretsTyping || 'never') === 'never' ? 'I never type passwords' : 'I may type passwords or codes the task gives me';
    if (!asks.length) return `The user set me to work without asking them first, so every step just happens; ${secrets}.`;
    const risky = ['approveSend', 'approveMoney', 'approveDelete', 'approveAgree'].filter((k) => s[k] !== 'auto');
    return risky.length ? `The user approves risky steps (send, buy, delete, post, log in) and ${secrets}.` : `Most steps happen without asking the user; ${secrets}.`;
  },

  async pause(ms) {
    for (const end = Date.now() + ms; Date.now() < end;) { this.check(); await sleep(250); }
  },

  // Open your Boba chat in the Spider window, send the check-in, and read
  // Boba's task off the page.
  async checkInWithBoba(boba, info) {
    const chat = new AIChat('boba', boba, this.env());
    let ok = await chat.open();
    while (!ok) {
      await chat.show();
      const pick = await this.ui.choice('Log in to Boba',
        'Spider opened your Boba chat in its window but cannot find the message box. If you see a login page, log in there ' +
        'yourself (Spider has no password for it). Then click "I\'m logged in". If the chat address is wrong, Stop and fix it.',
        [{ id: 'retry', label: "I'm logged in", kind: 'go' }, { id: 'stop', label: 'Stop', kind: 'stop' }]);
      if (pick !== 'retry') { await chat.release(); throw new StopError(); }
      ok = await chat.reload();
    }
    try {
      let msg = B.bobaMessage(info);
      let lastText = '';
      for (let attempt = 1; attempt <= 2; attempt++) {
        this.check();
        const r = await chat.send(msg);
        const saw = r.saw && this.sawSay ? this.sawSay('Boba', r.saw) : null;      // 6.5.5: the reader saw nothing on Boba's page
        if (r.status !== 'OK') throw Object.assign(new Error(`Boba did not answer (${r.error || r.status})`), { saw });
        lastText = r.text;
        const p = B.parseBoba(r.text);
        if (p) return p;
        this.ui.log('↻', "Boba's reply had no task block - asking once more.");
        msg = B.BOBA_NUDGE;
      }
      // Still no block: Boba's reply is the task, as-is.
      if (B.norm(lastText).length > 20) return { none: false, task: lastText.trim(), url: B.firstUrl(lastText), raw: true };
      throw new Error("Boba's reply had no task in it");
    } finally {
      await chat.release();
    }
  },

  async runLoop({ bobaUrl, project, note, runs, pause, selftest }) {
    if (this.busy || this.looping) throw new Error('Spider is already working on something');
    if (!this.silk.writable()) throw new Error(this.silk.broken + ' - Spider will not act until this is looked at (Settings, Protections).');
    if (!isWebUrl(bobaUrl)) throw new Error('Paste your Boba chat address first (or click "Use my open Boba tab").');
    this.looping = true;
    this.stopped = this.paused = false;
    try { return await this.executeLoop({ bobaUrl, project, note, runs, pause, selftest }); }
    finally { this.releaseLoop?.(); this.releaseLoop = null; this.looping = false; this.paused = false; }
  },

  async executeLoop({ bobaUrl, project, note, runs, pause, selftest }) {
    project = project || 'my project';
    runs = Math.max(1, Math.min(def('loopRuns').max, Number(runs) || 10));               // the most Settings allows
    const maxFails = Math.max(1, Math.min(1000, Number(this.settings.loopMaxFails) || 3));
    pause = Number.isFinite(Number(pause)) && pause !== '' && pause != null ? Math.max(0, Number(pause)) : 5;
    let lid, status = 'DONE';
    const boba = this.bobaAdapter(bobaUrl);
    const results = [];
    let endReason = '', fails = 0, last = null, workTabId = null;
    const prev = await this.loadLastRun(project);
    await oneAtATime('spider-task-id', async () => {
      lid = await this.nextLoopId();
      this.releaseLoop = await retainJob(lid);
      if (!this.releaseLoop) throw new Error('That job ID is still active');
      await this.silk.append('SPIDER', 'INTENT', `LOOP ${lid} START project=${clean(project, 60)} runs<=${runs} ` +
        `brain=${this.order(this.settings.brain)[0] || '-'} dispatcher=boba`);
    });
    try {
      // Spider's own work tab: your tabs (including your Boba tab) are never taken over.
      const [cur] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const opt = { url: 'about:blank', active: true };
      if (cur && cur.windowId !== this.brainState.win) opt.windowId = cur.windowId;
      await this.holdIfPaused(); this.check();
      workTabId = (await chrome.tabs.create(opt)).id;
      for (let n = 1; n <= runs; n++) {
        this.check();
        this.ui.status(`Loop ${n}/${runs}: asking Boba`, 'work');
        this.ui.log('📮', n === 1 ? `Checking in with Boba about ${project}...` : `Reporting run ${n - 1} to Boba and asking what's next...`);
        const page = await chrome.tabs.get(workTabId).then((x) => ({ url: x.url, title: x.title })).catch(() => null);
        await this.holdIfPaused(); this.check();
        const lr = { loop: lid, run: n, of: runs };            // 6.5.3: each run drawn as a part of the loop's ring
        this.move?.('ai', 'ask', `Run ${n}: asked Boba for the next task`, Object.assign({ who: 'Boba' }, lr));
        let reply;
        try { reply = await this.checkInWithBoba(boba, { project, note, prev: n === 1 ? prev : null, last, n, runs, page, rules: this.rulesForBoba() }); }
        catch (e) {                                            // 6.5.5: Boba gave no answer: this run's part of the ring says so at once
          if (!(e instanceof StopError)) this.move?.('ai', 'noanswer', `Boba: ${B.oneLine(String((e && e.message) || e), 160)}`, Object.assign({ who: 'Boba', saw: (e && e.saw) || null }, lr));
          throw e;
        }
        this.move?.('ai', reply && (reply.task || reply.none) ? 'answer' : 'noanswer', reply && reply.none ? `Boba: nothing to do right now${reply.reason ? ' (' + B.oneLine(reply.reason, 80) + ')' : ''}`
          : reply && reply.task ? `Boba: ${B.oneLine(reply.task, 160)}` : 'Boba gave no task', Object.assign({ who: 'Boba', status: reply && reply.none ? 'NONE' : '', color: reply && reply.none ? GREY : '' }, lr));
        await this.holdIfPaused(); this.check();
        if (reply.none) {
          endReason = 'Boba says there is nothing to do' + (reply.reason ? ': ' + reply.reason : '');
          await this.silk.append('SPIDER', 'RESULT', `LOOP ${lid} RUN ${n} NO TASK :: ${clean(reply.reason || '-', 200)}`);
          this.ui.log('🏁', `Boba: no task right now${reply.reason ? ' (' + reply.reason + ')' : ''}`);
          break;
        }
        await this.silk.append('SPIDER', 'RESULT', `LOOP ${lid} RUN ${n} TASK from boba (${reply.task.length} chars)` +
          `${reply.url ? ' url=' + clean(reply.url, 150) : ''}${reply.raw ? ' (whole reply)' : ''}`);
        this.ui.log('📋', `Boba's task ${n}: ${B.oneLine(reply.task, 240)}`);
        this.signal({ state: 'loop', loop: lid, run: n, project });
        if (this.settings.loopAskTask === true) {                // Settings, Boba work loop: ask me before each task
          const ok = await this.ui.plan(`Boba's task ${n}`, [B.oneLine(reply.task, 400), reply.url ? 'Start page: ' + reply.url : ''].filter(Boolean), { auto: null });
          await this.silk.append('KEEPER', 'DECISION', `LOOP ${lid} RUN ${n} TASK ${ok ? 'ALLOW' : 'STOP'}`);
          if (!ok) { status = 'STOPPED'; endReason = 'you said no to a task from Boba'; break; }
        }
        const r = await this.runAgent(reply.task, workTabId, { loop: lid, run: n, startUrl: reply.url, source: 'Boba', project, selftest });
        workTabId = r.tabId || workTabId;
        last = Object.assign({ task: reply.task }, r);
        results.push(last);
        await this.saveLastRun(project, last);
        this.ui.log(r.status === 'DONE' ? '✓' : '•', `Run ${n}: ${r.status}${r.note ? ' - ' + B.oneLine(r.note, 160) : ''}`);
        if (r.byUser || r.status === 'STOPPED' || this.stopped) { status = 'STOPPED'; endReason = 'stopped by you'; break; }
        fails = r.status === 'FAILED' ? fails + 1 : 0;
        if (fails >= maxFails) { endReason = `${maxFails} run${maxFails === 1 ? '' : 's'} in a row hit a problem`; break; }
        if (n === runs) { endReason = `did ${runs} runs, the most you allowed (Start again to keep going)`; break; }
        if (pause) { this.ui.status(`Loop: next check-in in ${pause}s`, 'work'); await this.pause(pause * 1000); }
        await this.holdIfPaused();                  // Pause (pauseTask): between loop runs
      }
    } catch (e) {
      status = e instanceof StopError ? 'STOPPED' : 'FAILED';
      endReason = e instanceof StopError ? 'stopped by you' : String((e && e.message) || e);
      if (!(e instanceof StopError)) this.ui.log('✗', endReason);
    } finally {
      if (this.stopped) status = 'STOPPED';
      if (status === 'DONE' && results.some(r => r.status !== 'DONE')) {
        status = results.some(r => r.status === 'FAILED') ? 'FAILED' : results.find(r => r.status !== 'DONE').status;
      }
      const ok = results.filter((r) => r.status === 'DONE').length;
      try {
        await this.silk.append('SPIDER', 'RESULT', `LOOP ${lid} END :: ${results.length} runs, ${ok} done - ${clean(endReason || 'ended', 200)} [${status}]`);
      } catch (e) { /* silk broken */ }
      // 6.5.3: the loop's own end, back from Boba's thread (run 0): the ring's open run closes, stopped where STOP stopped it
      if (lid) this.move?.('ai', 'result', `Boba loop ${lid} ${status}: ${results.length} run${results.length === 1 ? '' : 's'}, ${ok} done${endReason ? ' (' + B.oneLine(endReason, 90) + ')' : ''}`,
        { who: 'Boba', loop: lid, run: 0, status, color: status === 'DONE' ? 'done' : 'error' });
      await this.endBrain();
      // The loop is over before the panel hears it (as in 6.3): the status below re-enables Go only
      // when looping is false. (runLoop's finally lets the job marker go and says it again.)
      this.looping = false;
      const lines = results.map((r, i) => `${i + 1}. ${r.status} - ${B.oneLine(r.task, 90)}${r.note ? '\n   ' + B.oneLine(r.note, 160) : ''}`);
      this.ui.result({ title: 'Work loop finished', text: `${status} — ${results.length} run(s), ${ok} done. ${endReason}.\n\n${lines.join('\n')}`,
        report: this.loopReport(lid, project, results, endReason) });
      this.ui.status(status === 'STOPPED' ? 'Stopped' : status === 'DONE' ? 'Idle' : status, status === 'STOPPED' ? 'stop' : status === 'DONE' ? 'idle' : 'error');
    }
    return { lid, runs: results, endReason, status };
  },

  loopReport(lid, project, results, endReason) {
    const L = [`# SPIDER WORK LOOP  ${lid}`, '', `Project: ${project}`, 'Dispatcher: Boba', `Ended: ${endReason}`, `Written: ${new Date().toString()}`, ''];
    results.forEach((r, i) => {
      L.push(`## Run ${i + 1}: ${r.status}`, '', 'Task from Boba:', '', r.task, '', `Result: ${r.note || '-'}`);
      if (r.history && r.history.length) L.push('', 'Steps:', ...r.history.map((h) => '- ' + h));
      L.push('');
    });
    L.push('## Silk', '', `Every step is in Spider's silk ledger under ${lid}. "Save silk" exports it.`, '');
    return L.join('\n');
  },

  // Open the Boba chat and look for its message box. Sends nothing.
  async checkBoba(url) {
    if (this.busy || this.looping) throw new Error('Spider is busy');
    this.busy = true;
    this.stopped = false;
    try {
      const chat = new AIChat('boba', this.bobaAdapter(url), Object.assign(this.env(), { loginWait: 12000 }));
      const ok = await chat.open();
      await chat.release();
      if (!ok) await chat.show();
      this.ui.log(ok ? '✓' : '✗', ok ? 'Boba: ready (Spider can see the message box)' : 'Boba: Spider cannot see the message box. Log in there, or check the chat address.');
      try {
        await R.addEvidence(R.envFrom(this.helper && this.helper.info, this.settings.labRun),
          [{ block: 'LOOP-REAL', test: 'check-boba', pass: ok ? true : null, detail: ok ? `message box found at ${host(url)}` : `no message box at ${host(url)} (login?)` }]);
      } catch (e) { /* best effort */ }
      return ok;
    } finally {
      this.busy = false;
      this.ui.status('Idle', 'idle');
    }
  },
};
