// selftest.js -- "Prove it on this PC".
// Runs Spider's real parts (the same code your tasks use) against test pages
// the helper serves on 127.0.0.1, and records what passed HERE, in this
// browser on this PC. MILLENNIUM colours come from these records.
// Every check is made by something other than the code being tested: the
// test page itself reports the click it received, Python re-checks the silk,
// the desktop test window reports the keys it got.

import { Tab } from './tab.js';
import { AIChat } from './ai.js';
import * as B from './brain.js';
import * as R from './records.js';
import { sleep, sha256hex, StopError } from './util.js';
import { verifyText, GENESIS } from './silk.js';
import * as SK from './skills.js';
import * as SC from './schedule.js';
import * as G from './guess.js';
import * as B2 from './blocks.js';
import * as SET from './settings.js';
import * as P from './policy.js';
import * as WHO from './whoami.js';
import * as RM from './remote.js';
import { LiveFeed } from './live.js';
import { LocalChat } from './local-ai.js';
import { BUILT_IN_BRAINS } from './ai.js';
import * as WM from './web-memory.js';

// 6.6.1: how much of each result's text is kept (was 400: on a PC with longer folder names, Who am I's result
// lost its Auto Clicker line). The lab keeps the same (tests/test_spider2.py DETAIL_MOST); a Node test holds both.
export const DETAIL_MOST = 1000;

const evaluate = async (tab, expr) => {
  const r = await tab.send('Runtime.evaluate', { expression: expr, returnByValue: true });
  return r && r.result ? r.result.value : undefined;
};
const itemId = (obs, re, role) => {
  const i = (obs.items || []).findIndex((e) => re.test(e.label) && (!role || e.role === role));
  return i >= 0 ? i + 1 : 0;
};
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what} took longer than ${Math.round(ms / 1000)}s`)), ms))]);

// The checks (each kind: auto, click or desktop) and what each needs are in checks.js
export { TESTS, NEEDS, checksFor, planFor, planWords } from './checks.js';
import { TESTS } from './checks.js';
import { InputLock, inputLock, inputWords } from './input.js';

export class SelfTest {
  constructor({ engine, helper, ui, settings, hooks }) {
    this.hooks = hooks || {};
    this.engine = engine;
    this.helper = helper;
    this.ui = ui;
    this.settings = settings;
    this.records = [];
    this.tabs = [];
    this.nonce = Math.random().toString(36).slice(2, 8);
  }

  rec(block, test, pass, detail, ms) {
    this.records.push({ block, test, pass, detail: String(detail || '').slice(0, DETAIL_MOST), ms: ms || 0 });
    // 6.6: MILLENNIUM colours the piece now, as each result comes in (the saved evidence follows at the end)
    if (this.live) R.emit('prove', { phase: 'rec', nonce: this.nonce, env: this.live.env, block, test, pass, detail: String(detail || '').slice(0, DETAIL_MOST), ms: ms || 0 });
  }

  async newTab(path) {
    const [cur] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const opt = { url: this.base + path, active: true };
    if (cur && cur.windowId !== this.engine.brainState.win) opt.windowId = cur.windowId;
    const t = await chrome.tabs.create(opt);
    this.tabs.push(t.id);
    const tab = new Tab(t.id);
    await tab.waitLoad(20000);
    await tab.settle(5000);
    return tab;
  }

  // ---------------------------------------------------------------- the tests
  async t_helper() {
    const i = this.helper.info;
    if (!i || !i.python) return [false, 'no hello from the helper'];
    return [true, `helper ${i.version}, Python ${i.python} at ${i.executable}; workspace ${i.workspace}`];
  }

  // 6.6.2 (DK-INPUT): the mouse and keyboard go to one step at a time, in the order asked; STOP gives them back at
  // once and a step still waiting never gets them (on a lock of its own, so a task running now is never touched);
  // and the helper takes desktop.release (3.4.0), which stops typing asked for before a STOP between its chunks.
  async t_input() {
    const L = new InputLock();
    const order = [];
    const r1 = await L.take('#1', 'typing into "a test window"');
    const p2 = L.take('#2', 'typing into "a test window"').then((r) => { order.push('#2'); return r; });
    const p3 = L.take('#3', 'opening "a test program"').then(() => { order.push('#3 got them'); }, (e) => { order.push('#3 never got them (' + String(e && e.message || e) + ')'); });
    const waited = L.state().waiting.map((q) => q.who).join(', ');
    r1();
    const r2 = await p2;
    const turn = !!L.state().holder && L.state().holder.who === '#2' && L.state().waiting.length === 1;
    const had = L.giveBack('STOP');
    await p3;
    const back = !!had && !L.state().holder && !L.state().waiting.length && /never got them \(STOP\)/.test(order[1] || '');
    const late = r2() === false;                    // the stopped step giving them back later changes nothing
    const words = inputWords({ holder: { who: '#2', what: 'typing into "a test window"', ms: 2000 }, waiting: [{ who: '#3' }] });
    const plain = words === 'Mouse and keyboard: Spider #2 has them, typing into "a test window" (2 s). STOP gives them back at once. Spider #3 waits for them.';
    const i = this.helper.info;
    if (!i || !i.version) return [null, 'the helper is not connected, so its part (stopping the typing) was not tried; the one-at-a-time part ' + (turn && back ? 'worked' : 'did not work')];
    let rel;
    try { rel = await this.helper.call('desktop.release', {}, 5000); } catch (e) { rel = { error: String(e && e.message || e) }; }
    const helperOk = !!(rel && rel.released);
    return [turn && back && late && plain && helperOk,
      `#1 had them while ${waited} waited; then ${order[0] || 'nobody'} had them, in the order asked; STOP gave them back (from ${had ? had.who : 'nobody'}) and #3 ${/never got them/.test(order[1] || '') ? 'never got them' : 'got them'}; ` +
      `${late ? 'giving them back late changed nothing' : 'a late give-back changed the lock'}; the words: "${words}"; ` +
      `helper ${i.version} ${helperOk ? 'took desktop.release (it stops typing asked for before a STOP)' : 'did not take desktop.release: ' + (rel && rel.error || 'no answer') + ' (it needs helper 3.4.0: set the helper up again from this Spider\'s folder)'}; ` +
      `now: "${inputWords(inputLock.state())}"`];
  }

  async t_tab() {
    this.tab = await this.newTab('/selftest');
    await this.tab.attach();
    const info = await this.tab.info();
    return [info.url.startsWith(this.base + '/selftest'), `tab ${this.tab.id} on ${info.url}`];
  }

  async observe() { this.obs = await this.engine.observe(this.tab, { part: 1, show: false }); return this.obs; }

  async t_read() {
    const o = await this.observe();
    const btn = itemId(o, /^press me$/i, 'button');
    const text = (o.screen || '') + (o.text || '');
    return [btn > 0 && /secret test number is 4417/.test(text), `${o.of} controls listed; "Press me" is [${btn}]; sentinel text ${/4417/.test(text) ? 'seen' : 'MISSING'}`];
  }

  async t_find() {
    const r = await this.tab.dom('find', { text: 'secret test number', max: 3 });
    return [!!(r && r.count >= 1 && r.snippets.join(' ').includes('4417')), r ? `found ${r.count} time(s): ...${(r.snippets[0] || '').slice(0, 60)}...` : 'no answer'];
  }

  async t_click() {
    const o = await this.observe();
    const id = itemId(o, /^press me$/i, 'button');
    const r = await this.tab.dom('rect', { id });
    if (!r || !r.ok) return [false, 'could not locate the button: ' + (r && r.why)];
    await this.tab.click(r.x, r.y);
    await sleep(300);
    const out = await evaluate(this.tab, "document.getElementById('out').textContent");
    return [out === 'pressed 1 trusted', `the page says: "${out}"`];
  }

  async t_type() {
    const o = await this.observe();
    const id = itemId(o, /your name/i, 'textbox');
    const r = await this.tab.dom('rect', { id });
    if (!r || !r.ok) return [false, 'could not locate the box'];
    await this.tab.click(r.x, r.y);
    const f = await this.tab.dom('focus', { id });
    if (!f || !f.ok) return [false, 'could not focus the box'];
    await this.tab.insertText('spider test 12');
    await sleep(200);
    const v = await this.tab.dom('value', { id });
    return [v === 'spider test 12', `the box holds "${v}"`];
  }

  async t_key() {
    await this.tab.key('Enter');
    await sleep(300);
    const k = await evaluate(this.tab, "document.getElementById('keys').textContent");
    return [k === 'enter pressed with spider test 12', `the page says: "${k}"`];
  }

  async t_secret() {
    const o = await this.observe();
    const i = (o.items || []).findIndex((e) => e.role === 'password');
    if (i < 0) return [false, 'the password box was not listed'];
    const risk = B.classify({ action: 'type', id: i + 1, text: 'hunter2' }, o.items[i]);
    const f = await this.tab.dom('focus', { id: i + 1 });
    const typed = await evaluate(this.tab, "document.getElementById('pw').value");
    return [risk === 'blocked' && f && !f.ok && f.why === 'password' && typed === '', `classified "${risk}", focus refused (${f && f.why}), box empty: ${typed === ''}`];
  }

  async t_card() {
    const o = await this.observe();
    const id = itemId(o, /^press me$/i, 'button');
    let settled = null;
    const p = this.tab.dom('highlight', { id, title: 'Self-test card: nobody should press this', why: 'the test page will try to press it', risky: true }, { retry: false })
      .then((v) => { settled = v; }, () => { settled = 'error'; });
    await sleep(1800);
    const shown = await this.tab.dom('hascard', {});
    const tries = await evaluate(this.tab, 'window.cardSeen');
    const out = await evaluate(this.tab, "document.getElementById('out').textContent");
    const answered = settled;                      // what the card said BEFORE Spider took it down
    await this.tab.dom('unhighlight', {});
    await withTimeout(p, 5000, 'removing the card').catch(() => {});
    const ok = shown === true && answered === null && tries > 0 && out === 'pressed 1 trusted';
    return [ok, `card shown: ${shown}; the page tried to press it ${tries} times; card answer before removal: ${answered === null ? 'none (good)' : answered}`];
  }

  // 6.5.4: a pop-up (a modal dialog) covers any z-index and takes the clicks from the rest of the page
  async t_popup() {
    const tab = await this.newTab('/popup');
    await tab.attach();
    try {
      const o = await tab.dom('observe', { part: 1, chars: 400, max: 80, screen: true });
      const lines = (o && o.lines) || [];
      const behind = lines.filter((l) => / \(behind a pop-up\)$/.test(l));
      const n = await tab.dom('marks', { max: 80 });
      const marks = await evaluate(tab, "(() => { const h = document.getElementById('spider-marks-host'); return h ? { top: h.matches(':popover-open') } : null; })()");
      await tab.dom('unmarks', {});
      let settled = null;
      const p = tab.dom('highlight', { id: 1, title: 'Self-test card on a pop-up: nobody should press this', why: 'checking where it sits' }, { retry: false })
        .then((v) => { settled = v; }, () => { settled = 'error'; });
      await sleep(700);
      const card = await evaluate(tab, "(() => { const h = document.getElementById('spider-approval-host'); return h ? { inside: !!h.parentNode && h.parentNode.tagName === 'DIALOG' } : null; })()");
      const answered = settled;
      await tab.dom('unhighlight', {});
      await withTimeout(p, 5000, 'removing the card').catch(() => {});
      const topOk = !!(marks && (marks.top || typeof HTMLElement.prototype.showPopover !== 'function'));
      const ok = /"Email"/.test(lines[0] || '') && behind.length === 1 && /Widget Store/.test(behind[0]) && n === 2 && topOk && !!(card && card.inside) && answered === null;
      return [ok, `first in the list: ${lines[0] || 'nothing'}; marked behind the pop-up: ${behind.length ? behind.join(', ') : 'none'}; ` +
        `numbered boxes: ${n}${marks ? (marks.top ? ', above the pop-up' : ', NOT above the pop-up') : ''}; the card ${card ? (card.inside ? 'sat inside the pop-up' : 'sat OUTSIDE the pop-up (clicks cannot reach it)') : 'never showed'}`];
    } finally {
      await tab.detach().catch(() => {});
      this.tabs = this.tabs.filter((x) => x !== tab.id);
      await chrome.tabs.remove(tab.id).catch(() => {});
      if (this.tab) await chrome.tabs.update(this.tab.id, { active: true }).catch(() => {});   // (the next checks work in the self-test's own tab, in front)
    }
  }

  async t_scroll() {
    const r = await this.tab.dom('scroll', { dir: 'down' });
    await sleep(400);
    return [!!(r && r.pct > 0), `now ${r ? r.pct : '?'}% down the page`];
  }

  async t_goto() {
    const e = this.engine;
    e.work = this.tab;
    const ctx = { obs: null, read: { part: 1, show: false } };
    const a = await e.act(ctx, { action: 'goto', url: this.base + '/selftest/2' }, null);
    const o = await this.observe();
    const okA = /^Opened /.test(a) && /Page two/.test(o.screen || o.text || '');
    const b = await e.act(ctx, { action: 'goto', url: this.base + '/nocontent' }, null);
    const okB = /^FAILED: the page did not change/.test(b);
    await e.act(ctx, { action: 'goto', url: this.base + '/selftest' }, null);
    return [okA && okB, `opening page two: "${a.slice(0, 70)}"; a link that goes nowhere: "${b.slice(0, 60)}"`];
  }

  async t_newtab() {
    const e = this.engine;
    e.busy = true;                      // Spider only follows new tabs opened while it is working
    try { return await this.newtabInner(e); } finally { e.busy = false; }
  }

  async newtabInner(e) {
    e.work = this.tab;
    e.spawned = [];
    const o = await this.observe();
    const id = itemId(o, /new tab/i, 'link');
    if (!id) return [false, 'the new-tab link was not listed'];
    const r = await e.act({ obs: o, read: { part: 1, show: false } }, { action: 'click', id }, o.items[id - 1]);
    const moved = await e.followNewTab();
    const info = await e.work.info().catch(() => ({ url: '' }));
    const ok = /Spider is now working in that new tab/.test(moved) && /\/selftest\/3/.test(info.url);
    if (e.work.id !== this.tab.id) { this.tabs.push(e.work.id); await e.work.detach(); e.work = this.tab; }
    return [ok, `${r.slice(0, 40)} ${moved ? '-> ' + info.url : '(no new tab followed)'}`];
  }

  async t_skillmd() {
    await this.tab.navigate(this.base + '/selftest/skill', 20000);
    await this.tab.settle(5000);
    const o = await this.observe();
    const shown = B.formatPage(o, 1, false);
    const ok = !!(o.skill && o.skill.name === 'csv-compare') && /SKILL\.md instruction package/.test(shown);
    return [ok, o.skill ? `recognised "${o.skill.name}": ${o.skill.description}` : 'not recognised'];
  }

  // The shipped rules (Settings: Careful) with auto-allow on: risky kinds never count down.
  async t_policy() {
    const e = this.engine;
    const s = Object.assign(SET.defaults(), { approveOrdinary: 'countdown', approvePlans: 'countdown', autoSecs: Number(e.settings.autoSecs) || 10 });
    const kDel = P.categorize({ action: 'click', id: 1 }, { label: 'Delete everything', role: 'button' });
    const kPy = P.categorize({ action: 'python', code: 'print(1)' });
    const kApp = P.categorize({ action: 'open_app', target: 'notepad' });
    const risky = P.legacyClass(kDel), py = P.legacyClass(kPy), app = P.legacyClass(kApp);
    const dDel = P.decide(kDel, s), dNormal = P.decide('ordinary', s);
    const autoRisky = dDel.mode === 'ask' ? dDel.secs : 'ran', autoNormal = dNormal.mode === 'ask' ? dNormal.secs : null;
    const ok = risky === 'risky' && py === 'risky' && app === 'risky' && autoRisky === null && autoNormal > 0 && dDel.canTrust === false;
    return [ok, `delete=${risky}, python=${py}, open program=${app}; with auto-allow on: risky countdown=${autoRisky}, ordinary=${autoNormal}s`];
  }

  async t_silk() {
    const text = await this.engine.silk.exportText();
    const n = this.engine.silk.count;
    const r = await this.helper.call('silk.verify', { text }, 30000);
    return [r.intact && r.count === n, `${r.msg} (the browser holds ${n})`];
  }

  async t_tamper() {
    let prev = GENESIS;
    const lines = [];
    for (let i = 1; i <= 3; i++) {
      const body = [i, '2026-01-01T00:00:00+00:00', 'SPIDER', 'NOTE', `self-test line ${i}`, prev].join('|');
      const h = await sha256hex(body);
      lines.push(`SILK|${body}|${h}`);
      prev = h;
    }
    const good = lines.join('\n');
    const bad = good.replace('self-test line 2', 'self-test line X');
    const js = [await verifyText(good), await verifyText(bad)];
    const py = [await this.helper.call('silk.verify', { text: good }), await this.helper.call('silk.verify', { text: bad })];
    const ok = js[0].ok && py[0].intact && !js[1].ok && !py[1].intact && js[1].at === 2 && py[1].at === 2;
    return [ok, `browser: ${js[1].msg}; Python: ${py[1].msg}`];
  }

  async t_aichat() {
    const chat = new AIChat('alpha', this.engine.adapters.alpha, this.engine.env());
    try {
      if (!(await chat.open())) return [false, 'the test AI page did not show its chat box'];
      const r = await chat.send(`Self-test ${this.nonce}: what does the Blue Water Bridge connect?`);
      return [r.status === 'OK' && /Port Huron/.test(r.text), `${r.status}: ${String(r.text || r.error || '').slice(0, 90)}`];
    } finally { await chat.release(); }
  }

  // 6.5.5 (AI-SAW): the lab's test AIs "shadow" (the answer inside its own open shadow root) and "closed" (inside a web
  // component's closed one). The reader sees nothing in both.
  // 6.6: Who am I (lib/whoami.js): a half-updated or edited folder is named file by file
  async t_files() {
    if (!this.hooks.whoAmI) return [null, 'not available here'];
    const w = await this.hooks.whoAmI();
    const r = w.report, f = r.files, h = r.helper || {};
    const helperOk = h.state !== 'ready' || (h.files && !h.files.noList && !h.files.differ.length && !h.files.missing.length);
    const ok = !f.noList && !f.differ.length && !f.missing.length && helperOk;
    const hw = h.state === 'ready' ? ` The helper ${h.version}: ${h.files ? WHO.filesWords(h.files, 'Spider ' + (r.spider.list || '')) : 'its files were not checked.'}` :
      ' The helper was not read.';
    // 6.6.1: and where the browser loaded it from, and the Auto Clicker's pairing, both read back (paired or not)
    const readBack = h.state !== 'ready' || (r.profile && !r.profile.error && r.clicker && !r.clicker.error);
    const more = h.state === 'ready' ? ` Loaded from: ${WHO.profileWords(r.profile, r.spider.manifest)} Auto Clicker: ${WHO.clickerWords(r.clicker)}` : '';
    return [ok && !!readBack, `Spider ${r.spider.manifest}: ${WHO.filesWords(f, r.spider.list)}${hw}${more}`];
  }

  async t_saw() {
    const ad = this.engine.adapters;
    if (!ad.shadow || !ad.closed) return [null, 'needs the lab\'s test AIs'];
    const ask = async (name, how) => {
      const chat = new AIChat(name, ad[name], Object.assign(this.engine.env(), { readerMissed: how }));
      try {
        if (!(await chat.open())) return { status: 'NOPAGE', ms: 0 };
        const t0 = Date.now();
        const r = await chat.send(`Self-test ${this.nonce} ${how}: what does the Blue Water Bridge connect?`);
        return Object.assign(r, { ms: Date.now() - t0 });
      } finally { await chat.release(); }
    };
    const say = await ask('shadow', 'say');
    const use = await ask('closed', 'use');
    const okSay = say.status === 'AMBIGUOUS' && !!say.saw && say.saw.chars > 20 && say.saw.where === 'shadow' && !say.saw.used &&
      !!(say.saw.pic && /^\/9j\//.test(say.saw.pic.b64)) && say.ms < 30000;
    const okUse = use.status === 'OK' && /"action"/.test(use.text || '') && !!use.saw && use.saw.used === true && use.method === 'deep-shadow';
    return [okSay && okUse, `as Spider ships: ${say.status}, ${say.saw ? `${say.saw.chars} characters ${say.saw.where === 'shadow' ? 'in a shadow root' : say.saw.where || 'nowhere'}, ` +
      `picture ${say.saw.pic ? 'taken' : 'not taken'}` : 'nothing seen'} after ${Math.round(say.ms / 100) / 10} s (not taken); "Use it" on a closed root: ${use.status}` +
      `${use.saw && use.saw.used ? `, took ${use.saw.chars} characters` : ''} after ${Math.round(use.ms / 100) / 10} s`];
  }

  async t_agent() {
    const tab = await this.newTab('/history');
    const r = await this.engine.runAgent('find test: find the year of the twin span', tab.id, { selftest: true });
    const goal = (document.querySelector('#m_goal') || {}).textContent || '';
    const ok = r.status === 'DONE' && /found 1997/.test(r.note);
    this.agentTid = this.engine.tid;
    this.rec('AG-MISSION', 'agent', ok && /find test/.test(goal) && this.engine.live.state === 'done' ? true : false,
      `mission view showed "${goal.slice(0, 60)}", final state ${this.engine.live.state}`);
    // 5.0: the timeline kept every step; each said where it would go before it ran, and closed with how it went
    const tl = [...document.querySelectorAll('#m_timeline li')];
    const closed = tl.filter((li) => /\bt-(ok|skip|bad)\b/.test(li.className));
    const routed = tl.filter((li) => B.ROUTES[li.dataset.route]);
    this.rec('UI-STEPS', 'agent', ok && tl.length >= 2 && closed.length === tl.length && !tl.some((li) => li.classList.contains('t-bad')),
      `the timeline showed ${tl.length} step(s): ${tl.map((li) => li.className.replace(/^t-/, '')).join(', ') || 'none'}`);
    this.rec('UI-ROUTE', 'agent', ok && routed.length >= 1 && routed.length >= tl.length - 1,
      `each step said where it would go before it ran: ${tl.map((li) => li.dataset.route || '(the finish)').join(', ') || 'none'}`);
    return [ok, `${r.status}: ${r.note}`, ['AG-PLAN', 'AG-VERIFY']];
  }

  async t_boba() {
    const r = await this.engine.runLoop({ bobaUrl: `${this.base}/boba?chat=selftest-${this.nonce}`, project: 'Self-test', note: '', runs: 2, pause: 0, selftest: true });
    for (const x of r.runs) if (x.tabId) this.tabs.push(x.tabId);
    const ok = r.runs.length === 1 && r.runs[0].status === 'DONE' && /found 1997/.test(r.runs[0].note) && /nothing to do/.test(r.endReason);
    return [ok, `${r.runs.length} run(s): ${r.runs.map((x) => x.status + ' ' + x.note).join('; ')} - ended: ${r.endReason}`];
  }

  async py(args) { return this.helper.call('python.run', Object.assign({ task: 'selftest' }, args), 60000); }

  async t_pyrun() {
    const word = 'spider-' + this.nonce;
    const r = await this.py({ name: 'selftest_math', code: `import hashlib\nprint('TOTAL=%d' % sum(range(1, 1001)))\nprint('SHA=' + hashlib.sha256(${JSON.stringify(word)}.encode()).hexdigest())` });
    const want = await sha256hex(word);
    const ok = r.exit_code === 0 && r.stdout.includes('TOTAL=500500') && r.stdout.includes('SHA=' + want);
    return [ok, `run ${r.run}: exit ${r.exit_code}, ${r.seconds}s; sum and sha256 ${ok ? 'match' : 'DO NOT match'} the browser's own numbers`];
  }

  async t_pyerr() {
    const r = await this.py({ name: 'selftest_error', code: "raise ValueError('spider-selftest')" });
    return [r.exit_code !== 0 && /ValueError: spider-selftest/.test(r.stderr), `exit ${r.exit_code}; error shown: ${/ValueError/.test(r.stderr)}`];
  }

  async t_pyfile() {
    const r = await this.py({ name: 'selftest_file', code: "open('out.txt', 'w').write('hello spider')\nprint('READ=' + open('out.txt').read())" });
    const f = (r.files || []).find((x) => x.name === 'out.txt');
    return [!!f && f.size === 12 && r.stdout.includes('READ=hello spider'), `files: ${(r.files || []).map((x) => x.name + ' ' + x.size + 'B').join(', ') || 'none'}`];
  }

  async t_pytimeout() {
    const t0 = Date.now();
    const r = await this.py({ name: 'selftest_slow', code: 'import time\ntime.sleep(30)', timeout: 2 });
    const secs = (Date.now() - t0) / 1000;
    return [r.timed_out && secs < 15, `stopped: ${r.timed_out}, after ${secs.toFixed(1)}s`];
  }

  async t_pysave() {
    const code = "import sys\nn = int(sys.argv[1]) if len(sys.argv) > 1 else 1000\nprint('TOTAL=%d' % sum(range(1, n + 1)))";
    const a = await this.py({ name: 'selftest_sum', code, keep: true, expect: 'TOTAL=500500', purpose: 'self-test: add 1..n' });
    const b = await this.py({ script: 'selftest_sum', args: ['10'], expect: 'TOTAL=55' });
    const ok = !!a.kept && a.passed && b.passed && b.from_script === 'selftest_sum';
    return [ok, `kept ${a.kept ? 'v' + a.kept.version : 'no'}; ran again by name with 10: ${b.passed ? 'TOTAL=55' : 'wrong'}`];
  }

  async t_req() {
    const r = await this.helper.call('requirements.check', { python_modules: ['json', 'spider_no_such_module'], commands: ['spider-no-such-program'] });
    const ok = r.python_modules.json.found && !r.python_modules.spider_no_such_module.found && r.commands['spider-no-such-program'] == null;
    return [ok, `json: ${r.python_modules.json.found ? 'found' : 'missing'}; a made-up module: ${r.python_modules.spider_no_such_module.found ? 'found (wrong)' : 'missing'}`];
  }

  async t_tools() {
    const name = 'selftest-csv-count-' + this.nonce;
    const steps = [];
    try {
      let { rec } = await R.rememberTool({ name, source: 'https://github.com/example/csv-count', type: 'python', purpose: 'Count the rows in a CSV file',
        invocation: 'python csv_count.py file.csv', requirements: { python: ['csv'] }, procedure: 'Run it on the file; it prints ROWS=<n>.' }, 'selftest', this.helper);
      steps.push(R.toolStage(rec));
      const q = await this.helper.call('requirements.check', { python_modules: ['csv'] });
      rec = await R.toolEvidence(name, { kind: q.all_found ? 'available' : 'missing', task: 'selftest' });
      steps.push(R.toolStage(rec));
      const run = await this.py({ name: 'selftest_csv', tool: name, expect: 'ROWS=3', code: "import csv, io\nrows = list(csv.reader(io.StringIO('a,b\\n1,2\\n3,4\\n5,6\\n')))\nprint('ROWS=%d' % (len(rows) - 1))" });
      rec = await R.toolEvidence(name, { kind: run.passed ? 'passed' : 'failed', task: 'selftest', run: run.run });
      steps.push(R.toolStage(rec));
      const c = R.stageChecks(rec);
      const offered = B.knownFor('count the rows of this csv file', { [rec.key]: rec }, [], R.toolStage).some((l) => l.includes(name));
      this.rec('TL-REUSE', 'tools', offered, offered ? 'the brain is offered the tool for a matching task' : 'the tool was not offered for a matching task');
      const ok = steps.join('>') === 'Understood>Available>Reusable' && R.STAGES.every((s) => c[s]);
      return [ok, `stages as it went: ${steps.join(' > ')}`, ['TL-RECORD', 'TL-STAGES']];
    } finally { await R.forgetTool(name, this.helper); }
  }

  // Ask an open SPHERE / MILLENNIUM page something over the live channel.
  async probe(page, ask, ms = 25000) {
    let stop = null;
    try {
      return await withTimeout(new Promise((resolve) => {
        stop = R.listen((m) => {                 // listening before the page exists, so nothing is missed
          if (!m || m.nonce !== this.nonce) return;
          if (m.type === 'probe-ready') R.emit('probe-ask', Object.assign({ nonce: this.nonce, page }, ask));
          if (m.type === 'probe-answer' && m.page === page) resolve(m);
        });
        chrome.tabs.create({ url: chrome.runtime.getURL(page) + '?probe=' + this.nonce, active: false }).then((t) => this.tabs.push(t.id));
      }), ms, 'the ' + page + ' page');
    } finally { if (stop) stop(); }
  }

  async t_views() {
    const tid = this.agentTid;
    if (!tid) return [false, 'no task to look for (the whole-task test did not run)'];
    const sp = await this.probe('sphere.html', { select: 'task:' + tid, selftests: true });
    const okS = sp.selected && /find test/.test(sp.info) && /steps in silk/i.test(sp.info);
    const dc = sp.dohere;
    this.rec('UI-DOHERE', 'views', !!(dc && dc.nodes > 0 && dc.covered === dc.nodes && /what you can do here/i.test(sp.dotext || '')),
      dc ? `${dc.covered} of ${dc.nodes} nodes lead somewhere (${dc.kinds.act} actions, ${dc.kinds.setup} setup steps, ${dc.kinds.missing} say what is missing)` +
        `${dc.none.length ? '; nothing on ' + dc.none.slice(0, 5).join(', ') : ''}; the task's node: ${(sp.dotext || '').split('\n').slice(0, 2).join(' ')}` : 'no answer');
    const envId = 'probe-' + this.nonce;
    await R.addEvidence({ id: envId, label: 'Self-test probe', os: 'test' }, [
      { block: 'BR-CLICK', test: 'probe', pass: true, detail: 'probe pass', selftest: this.nonce }, { block: 'BR-SCROLL', test: 'probe', pass: false, detail: 'probe failure', selftest: this.nonce }]);
    let mi;
    try { mi = await this.probe('millennium.html', { env: envId, chain: 'BR-COMBO', more: 'BR-SCROLL' }); } finally {
      const all = (await chrome.storage.local.get('evidence')).evidence || {};
      delete all[envId];
      await chrome.storage.local.set({ evidence: all });
    }
    const okM = mi.status && mi.status['BR-CLICK'] === 'GREEN' && mi.status['BR-SCROLL'] === 'RED' && mi.status['BR-TYPE'] === 'YELLOW' && mi.status['DK-V3'] === 'GRAY';
    this.rec('UI-MILL', 'views', !!okM, mi.status ? `with one pass and one failure recorded: BR-CLICK ${mi.status['BR-CLICK']}, BR-SCROLL ${mi.status['BR-SCROLL']}, untested BR-TYPE ${mi.status['BR-TYPE']}` : 'no answer');
    const up = (mi.chain && mi.chain.up) || [], bl = mi.blockers || [];
    const okC = ['BR-CLICK', 'BR-KEY', 'BR-READ', 'BR-TAB'].every((x) => up.includes(x)) && !bl.some((x) => x.id === 'BR-CLICK') &&
      bl.some((x) => x.id === 'BR-KEY') && mi.drawn > 0 && /what blocks this piece/i.test(mi.drawer || '');      // on screen the heading is in capitals
    this.rec('UI-CHAIN', 'views', !!okC, mi.chain ? `BR-COMBO stands on ${up.join(', ')}; not green yet: ${bl.map((x) => x.id + ' ' + x.color).join(', ') || 'none'} (the passed BR-CLICK is not listed); ${mi.drawn} chain line(s) drawn` : 'no answer');
    // 6.6.2: MILLENNIUM's abilities (a working piece apart from a finished ability, unfinished links dashed), the Forge
    // IDs, the recorded failure replayed on the pieces, and a capability with what it still needs and its layout file
    const mo = mi.more || {};
    const ab = Object.fromEntries((mo.abilities || []).map((x) => [x.id, x]));
    const okAb = mo.shown && mo.shown.length === 8 && ab.browse && ab.browse.green === 1 && ab.browse.stage === 'some' && !Object.values(ab).some((x) => x.stage === 'finished') &&
      mo.joins && mo.joins.done === 0 && mo.joins.open > 20 && mo.forgeRows === 9 && mo.forge === 8 && mo.io === mo.pieces;
    this.rec('UI-ABILITY', 'views', !!okAb, mo.abilities ? `${(mo.shown || []).length} abilities drawn, none finished end to end with one piece proved (Browser interaction ${ab.browse ? ab.browse.green + ' of ' + ab.browse.of : '?'} green); ` +
      `${mo.joins.done} finished and ${mo.joins.open} unfinished (dashed) links; ${mo.forgeRows} Forge IDs listed, ${mo.forge} on a piece; in and out written for ${mo.io} of ${mo.pieces} pieces` : 'no answer');
    const rp = mo.replay || {};
    const okRp = (rp.rows || []).join(' ') === 'BR-CLICK:pass BR-SCROLL:fail' && rp.tiles && rp.tiles['BR-CLICK'] === 'pass' && rp.tiles['BR-SCROLL'] === 'fail' && rp.done &&
      /The failure: 2\. FAILED BR-SCROLL/.test(rp.words || '') && /probe failure/.test(rp.words || '') && /BR-TAB was not in this run/.test(rp.words || '');
    this.rec('UI-REPLAY', 'views', !!okRp, mo.replay ? `the recorded failure replayed on the pieces: ${(rp.rows || []).join(', ')}; lit: ${Object.entries(rp.tiles || {}).map(([k, v]) => k + ' ' + v).join(', ')}; ` +
      `${(rp.words || '').split('\n').find((l) => /^The failure/.test(l)) || 'no failure line'}` : 'nothing to replay');
    const cp = mo.cap || {};
    const okAs = cp.missing === 7 && (cp.direct || []).join(',') === 'AG-PLAN,BR-CARD,BR-CLICK,BR-NAV,BR-READ,POL-APPROVE' && cp.ghosts === 7 &&
      (cp.open || []).join(',') === 'BR-OPERATE' && cp.roundTrip === true;
    this.rec('UI-ASSEMBLE', 'views', !!okAs, mo.cap ? `a capability of BR-OPERATE and BR-TAB still misses ${cp.missing} pieces (${(cp.direct || []).join(', ')} directly), ` +
      `${cp.ghosts} shown to add; unfinished: ${(cp.open || []).join(', ') || 'none'}; the layout file ${cp.roundTrip ? 'read back the same' : 'did not read back the same'} (your own assembly untouched)` : 'no answer');
    // 6.6.2: every kind of thing and of connection, none guessed, the key drawn, and why two things are linked
    const kd = sp.kinds || {}, rl = sp.rels || {}, need = ['task', 'application', 'requirement', 'document', 'ability'];
    const okK = need.every((k) => kd[k] > 0) && Array.isArray(sp.guesses) && !sp.guesses.length && sp.key >= 11 && sp.related > 0 &&
      ['contains', 'belongs to', 'requires', 'supports'].every((r) => rl[r] > 0) && !!sp.why && sp.why.title === 'Mission Control belongs to Caveman Focus';
    this.rec('UI-KINDS', 'views', !!okK, sp.kinds ? `${Object.values(kd).reduce((a, b) => a + b, 0)} things of ${Object.keys(kd).length} kinds` +
      ` (${need.map((k) => `${kd[k] || 0} ${k}`).join(', ')}); connections: ${Object.entries(rl).map(([k, v]) => `${v} ${k}`).join(', ')}` +
      `; ${(sp.guesses || []).length} guessed; ${sp.key} kinds in the key; the task has ${sp.related} connections; why: ${sp.why ? sp.why.title : 'none'}` : 'no answer');
    // 6.6.2: every place a move can go has its way on this PC's sphere: out from SPIDER along real lines (You: only while
    // Spider waits for you, so it rings SPIDER now)
    const ways = sp.ways || {}, travel = ['page', 'ai', 'tools', 'python', 'windows', 'clock', 'phone'];
    const okW = travel.every((s) => ways[s] && ways[s].path.length >= 2 && ways[s].path[0] === 'spider' && ways[s].dir === 'out') && !!ways.you && ways.you.ring === 'spider';
    this.rec('UI-SPARKS', 'views', okW, sp.ways ? Object.entries(ways).map(([s, w]) => `${s}: ${w ? (w.path.length ? w.path.join(' > ') : 'rings ' + (w.ring || 'nothing')) : 'none'}`).join('; ') : 'no answer');
    return [!!okS, okS ? `selecting ${tid} showed its task text and its ${sp.info.match(/steps in silk \((\d+)\)/i)?.[1] || '?'} silk steps` : 'the task record did not show', ['UI-SPHERE']];
  }

  // 5.0: the mission box's Evidence button, the owner's bay and the shared look, on this panel.
  async t_see() {
    const wait = async (f, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = f(); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
    // Evidence: the ledger opens at the last task's own lines
    const tid = this.engine.live && this.engine.live.tid;
    const btn = document.querySelector('#m_evidence');
    if (tid && btn) {
      btn.click();
      // wait for the list to answer this task's search (data-query), not for whatever rows were there before
      const rows = await wait(() => { const l = document.querySelector('#silklist'); return l && l.dataset.query === tid ? [...l.querySelectorAll('.silkrow')] : null; }) || [];
      const mine = rows.filter((r) => r.textContent.includes(tid)).length;
      this.rec('UI-EVIDENCE', 'see', rows.length > 0 && mine === rows.length, `Evidence opened the ledger at ${tid}: ${rows.length} line(s), ${mine} of them that task's`);
      document.querySelector('#silkbox').classList.add('hidden');
    } else this.rec('UI-EVIDENCE', 'see', false, tid ? 'the Evidence button is missing' : 'no task to look for');
    // The owner's bay: every setting explained, every part on the map with its state in words
    const bay = window.spiderBay;
    if (bay) {
      bay.open('set');
      bay.open('map');
      const rows = await wait(() => { const r = document.querySelectorAll('#bay .bay-set'); return r.length >= SET.SETTINGS.length ? r : null; }) || [];
      const helped = [...rows].filter((r) => r.querySelector('.bay-help')).length;
      const st = await wait(() => { const s = bay.status(); return s && Object.keys(s).length >= bay.nodes().length ? s : null; }, 6000) || {};
      const worded = bay.nodes().filter((id) => st[id] && st[id].word).length;
      this.rec('UI-BAY', 'see', rows.length === SET.SETTINGS.length && helped === rows.length && worded === bay.nodes().length,
        `${rows.length} of ${SET.SETTINGS.length} settings listed, ${helped} explained; ${worded} of ${bay.nodes().length} parts on the map say how they are`);
    } else this.rec('UI-BAY', 'see', false, "the owner's bay is not on this panel");
    // One look: the light theme reaches every derived colour (routes, states), and the emblem shows the state
    const b = document.body, was = b.classList.contains('light');
    const read = () => { const cs = getComputedStyle(b); return ['--route-browser', '--state-waiting', '--bg', '--cf-surface-1'].map((k) => cs.getPropertyValue(k).trim()); };
    const one = read();
    b.classList.toggle('light', !was);
    const two = read();
    b.classList.toggle('light', was);
    const changed = one.filter((v, i) => v && two[i] && v !== two[i]).length;
    const em = document.querySelector('#emblem');
    this.rec('UI-LOOK', 'see', changed >= 3 && !!(em && em.dataset.state), `${changed} of ${one.length} theme colours follow the light theme; the emblem shows "${em ? em.dataset.state || '?' : 'missing'}"`);
    return [true, 'see the three lines above', []];
  }

  // SPHERE is Spider's own page: Spider reads it through the debugger, types the
  // turns and presses Spin like a person, and the SPHERE website (served by the
  // helper on 127.0.0.1, linked by sphere-bridge.js) must show the same spin.
  // Your own spin setting is put back at the end.
  async t_spin() {
    const KEY = 'sphereSpin';
    const before = (await chrome.storage.local.get(KEY))[KEY] || null;
    const spinNow = async () => (await chrome.storage.local.get(KEY))[KEY] || {};
    const t = await chrome.tabs.create({ url: chrome.runtime.getURL('sphere.html'), active: true });
    this.tabs.push(t.id);
    const sp = new Tab(t.id);
    try {
      await sp.waitLoad(20000);
      await sp.settle(5000);
      let o = await this.engine.observe(sp, { part: 1, show: false });
      const turns = itemId(o, /^Turns/i, 'textbox'), spinBtn = itemId(o, /Spin$/, 'button');
      if (!turns || !spinBtn) return [false, `SPHERE could not be read (${o.unreadable ? 'unreadable' : (o.items || []).length + ' controls, no Spin card'})`];
      const typeAt = async (id, text) => {
        const r = await sp.dom('rect', { id });
        await sp.click(r.x, r.y);
        await sp.dom('focus', { id });
        await sp.insertText(text);
      };
      const clickAt = async (id) => { const r = await sp.dom('rect', { id }); await sp.click(r.x, r.y); };
      await typeAt(turns, '2');
      await clickAt(spinBtn);
      let s = {};
      for (let i = 0; i < 20 && !(s.on && s.target === 2); i++) { await sleep(150); s = await spinNow(); }
      if (!(s.on && s.target === 2)) return [false, `pressed Spin with 2 turns, but the spin is ${JSON.stringify(s).slice(0, 120)}`];
      const site = await this.newTab('/sphere-site/index.html');
      const siteSpin = async () => {
        const v = await site.send('Runtime.evaluate', { expression: 'window.sphereSite ? window.sphereSite.spinState() : null', returnByValue: true }).catch(() => null);
        return v && v.result ? v.result.value : null;
      };
      let w = null;
      for (let i = 0; i < 30 && !(w && w.linked && w.on && w.target === 2); i++) { await sleep(200); w = await siteSpin(); }
      if (w && !w.linked) return [false, 'the SPHERE website did not find Spider (sphere-bridge.js did not answer)'];
      if (w && !(w.on && w.target === 2)) return [false, `SPHERE spins 2 turns, the website shows ${JSON.stringify(w).slice(0, 120)}`];
      o = await this.engine.observe(sp, { part: 1, show: false });
      await clickAt(itemId(o, /Stop$/, 'button'));
      for (let i = 0; i < 20 && (await spinNow()).on; i++) await sleep(150);
      if ((await spinNow()).on) return [false, 'pressed Stop on SPHERE, but it kept spinning'];
      if (!w) {          // an update from an older Spider may not have brought the site folder
        await site.detach();
        this.rec('UI-SPHERE', 'spin', null, 'the SPHERE website was not tested: its files are not in the Spider2\\site folder (unzip the whole Spider zip there)');
        return [true, 'typed 2 turns and pressed Spin, then Stop, on SPHERE (the website files are missing, so the link was not tested)'];
      }
      for (let i = 0; i < 30 && w && w.on; i++) { await sleep(200); w = await siteSpin(); }
      await site.detach();
      return [!!(w && !w.on), w && !w.on ? `typed 2 turns and pressed Spin on SPHERE; the website followed, and showed "${w.text}" after Stop` : 'pressed Stop on SPHERE, the website kept spinning'];
    } finally {
      await sp.detach();
      const back = Object.assign({}, before || { on: false, rpm: 12, dir: 1, target: 0, base: 0, since: 0, by: '' }, { at: Date.now() + 1, by: (before && before.by) || '' });
      await chrome.storage.local.set({ [KEY]: back });
    }
  }

  // Spider Desktop, on this PC: it opens (or is already open), answers a ping over
  // the key-checked link, shows a note Spider sends, and the helper's own code
  // checks its ledger. (Typing a message to Spider is yours to do: nothing here
  // pretends to be you.)
  async t_desknote() {
    const info = this.helper.info || {};
    if (!info.desknote) return [null, 'not testable here: this Python has no tkinter (Tcl/Tk), so Spider Desktop cannot open its window'];
    const r = await this.helper.call('note.open', { show: true, greet: true }, 30000);
    const note = `Prove it ${this.nonce}: Spider wrote this note on your desktop.`;
    await this.helper.call('note.send', { msg: { t: 'note', title: 'Spider (Prove it)', text: note } }, 8000);
    const st = (await this.helper.call('note.state', {}, 8000)).state;
    const shown = !!(st && st.note && st.lines.some((l) => l.text === note));
    const v = await this.helper.call('note.verify', { tail: 6 }, 10000);
    const logged = v.ok && v.tail.join('\n').includes(this.nonce);
    const ok = shown && logged;
    return [ok, ok ? `Spider Desktop ${r.version} answered in ${r.ping_ms} ms over the locked link; the note shows Spider's message; its ledger (${v.count} entries) checks out`
      : `${shown ? 'note shown' : 'the note did not show the message'}; ledger ${v.ok ? (logged ? 'ok' : 'missing the message') : 'BROKEN: ' + v.msg}`];
  }

  async t_vision() {
    const tab = await this.newTab('/store');
    const r = await this.engine.runAgent(`vision test: what does this page look like (${this.nonce})`, tab.id, { selftest: true, noLearn: true });
    const how = (await this.engine.silk.entries()).map((e) => e.summary).filter((l) => / picture=/.test(l)).pop() || '';
    return [r.status === 'DONE' && /I saw a picture \d+x\d+/.test(r.note), `${r.status}: ${r.note}${how ? ' (' + how.split(' picture=')[1] + ')' : ''}`];
  }

  async t_skills() {
    const key = 'selftest-csv-compare-' + this.nonce;
    const md = `---\nname: ${key}\ndescription: Compare two CSV files and list the rows that changed (${this.nonce}).\n---\n\n# CSV compare\n1. Open both files.\n2. List each row that differs.\n`;
    const { rec } = await SK.addSkill({ text: md, kind: 'added', source: 'self-test', selftest: true }, this.helper);
    const okAdd = SK.stageOf(rec) !== 'Found';
    const fkey = 'selftest-folder-' + this.nonce;
    await this.helper.call('skills.write', { key: fkey, files: { 'SKILL.md': `---\nname: ${fkey}\ndescription: A skill dropped in as a folder.\n---\nRead the page and write down the total.\n` } });
    const sync = await SK.syncFolder(this.helper);
    const okFolder = sync.added.includes(fkey);
    await SK.setSkill(fkey, { selftest: true });
    await SK.removeSkill(fkey, this.helper);
    const tab = this.tab || await this.newTab('/selftest');
    const r = await this.engine.runAgent(`skill test: compare two CSV files and list what changed (${this.nonce})`, tab.id, { selftest: true, noLearn: true });
    const used = r.status === 'DONE' && r.note.includes(`SKILL "${key}"`);
    this.rec('SKL-USE', 'skills', used, `${r.status}: ${r.note.slice(0, 120)}`);
    return [okAdd && okFolder, `pasted skill: ${SK.stageOf(rec)}; dropped folder ${okFolder ? 'picked up' : 'NOT picked up'}`, ['SKL-ADD']];
  }

  async t_schedule() {
    const rec = await SC.addSchedule({ name: 'Self-test schedule', kind: 'task', text: 'find test: find the year of the twin span', url: this.base + '/history',
      when: { once: Date.now() + 3000 }, selftest: true });
    try {
      let s = null;
      for (const end = Date.now() + 90000; Date.now() < end;) {
        await sleep(1000);
        s = (await SC.loadSchedules()).find((x) => x.id === rec.id);
        if (s && s.last) break;
      }
      const ok = !!(s && s.last && s.last.status === 'DONE' && /found 1997/.test(s.last.note));
      return [ok, s && s.last ? `the alarm fired and the task ran: ${s.last.status} ${s.last.note}` : 'the schedule never ran'];
    } finally {
      await SC.removeSchedule(rec.id);
      const t = await chrome.tabs.query({ url: this.base + '/history*' }).catch(() => []);
      for (const x of t) this.tabs.push(x.id);
    }
  }

  // The panel keeps its newest 30 notifications, each numbered: these tell which came after a moment
  // (counting them would miss every one once the list is full: found by the 6.3 lab).
  noteMark() { return (this.hooks.notes() || []).reduce((m, x) => Math.max(m, Number(x.n) || 0), 0); }
  notesSince(mark) { return (this.hooks.notes() || []).filter((x) => (Number(x.n) || 0) > mark); }

  async t_watch() {
    if (!this.hooks.runSchedule) return [null, 'not available here'];
    const id = 'st' + this.nonce;
    const rec = await SC.addSchedule({ name: 'Self-test watch', kind: 'watch', url: `${this.base}/watch?id=${id}`, phrase: 'Blue widget price', when: { every: 1440 }, selftest: true, enabled: false });
    try {
      const n0 = this.noteMark();
      const a = await this.hooks.runSchedule(rec.id);
      await fetch(`${this.base}/watch/flip?id=${id}`);
      const b = await this.hooks.runSchedule(rec.id);
      const ok = /first look/.test(a.note) && b.status === 'CHANGED' && /\$17/.test(b.note) && /\$19/.test(b.note);
      const notes = this.notesSince(n0).filter((x) => x.kind === 'watch');
      this.rec('NOTE-SEND', 'watch', this.settings.notify === false ? null : notes.length > 0,
        this.settings.notify === false ? 'notifications are off in Settings' : (notes.length ? 'a notification went out: ' + notes[0].title : 'no notification went out'));
      return [ok, `${b.status}: ${b.note}`, ['SCH-WATCH']];
    } finally { await SC.removeSchedule(rec.id); }
  }

  async t_report() {
    if (!this.hooks.makeReport) return [null, 'not available here'];
    const t = await this.hooks.makeReport('self-test report');
    const parts = ['SPIDER PROBLEM REPORT', 'self-test report', '== Panel log', '== Silk (last 250 entries) ==', '== Helper log', '== Settings =='];
    const miss = parts.filter((x) => !t.includes(x));
    // no secret setting (phone address, command topic, access token, PIN) may be in the report
    const leaks = SET.SETTINGS.filter((d) => d.secret && String(this.settings[d.key] || '').length >= 4 && t.includes(String(this.settings[d.key]))).map((d) => d.key);
    const leak = leaks.length > 0;
    return [!miss.length && !leak, miss.length ? 'missing: ' + miss.join(', ') : `${t.length} characters, every section there${leak ? ', BUT these secrets leaked: ' + leaks.join(', ') : ''}`];
  }

  async t_recover() {
    const before = await R.loadCurrent();
    try {
      await R.saveCurrent({ tid: 'T-SELFTEST', task: 'self-test task', steps: ['1. Open the store -> Opened it'], at: new Date().toISOString() });
      const cur = await R.loadCurrent();
      const prompt = B.introPrompt(cur.task, 'PAGE', null, cur.tid, '', { resumed: cur.steps });
      const ok = cur.tid === 'T-SELFTEST' && /THIS TASK WAS CUT OFF/.test(prompt) && prompt.includes('Open the store -> Opened it');
      return [ok, ok ? 'the cut-off task and its steps come back, and the brain is told where it stopped' : 'the task did not come back'];
    } finally {
      if (before) await R.saveCurrent(before); else await R.clearCurrent('T-SELFTEST');
    }
  }

  async t_approve() {
    const tab = await this.newTab('/store');
    this.ui.log('👉', 'Self-test: Spider will ask you twice. Click Allow each time (on the page or in this panel).');
    // 5.0: what the mission box says while Spider waits, read the moment the panel shows it
    // (not on a timer: this panel may be a background tab, where timers run once a second)
    let why = '';
    const ui = this.engine.ui, shown = ui.mission;
    ui.mission = (live) => {
      shown.call(ui, live);
      const w = document.querySelector('#m_why');
      if (!why && live && live.state === 'waiting' && w && !w.classList.contains('hidden')) why = w.textContent;
    };
    let r;
    const walks0 = this.engine.crawlSeq || 0;                          // (6.4: by walk number: the log keeps only the last 20)
    try { r = await this.engine.runAgent(this.approveTask, tab.id, { selftest: true, noReplay: true }); } finally { ui.mission = shown; }
    const allows = (await this.engine.silk.entries()).filter((e) => e.actor === 'KEEPER' && e.summary.startsWith(`STEP ${this.engine.tid}#`) && /ALLOW|TRUST/.test(e.summary)).length;
    if (r.byUser || r.status === 'STOPPED') return [null, 'not finished: you stopped it (no result either way)'];
    this.rec('UI-WHY', 'approve', /^Waiting for your click/.test(why) && why.length > 'Waiting for your click.'.length, why ? `while it waited the panel said: ${why.slice(0, 200)}` : 'the panel never said why it waited');
    // 5.2: the spider on the page went to each thing before Spider clicked it, and left the page at the end
    if (this.engine.settings.pageSpider === false) this.rec('UI-CRAWL', 'approve', null, 'the page spider is switched off on this PC (Settings, Look and feel)');
    else {
      const walks = (this.engine.crawlLog || []).filter((w) => (w.n || 0) > walks0 && w.how === 'click');
      const went = walks.filter((w) => w.walked || w.calm || w.hidden);
      let gone = false;
      for (const end = Date.now() + 5000; !gone && Date.now() < end;) { gone = (await new Tab(r.tabId).crawl('where')) == null; if (!gone) await sleep(250); }
      // 6.5.4: and it never failed to draw (what it said it was doing, each time Spider told it something)
      const st = this.engine.crawlStats || { reports: 0, broken: 0, why: '', low: 0 };
      const drew = st.broken ? `it said ${st.broken} time(s) that it could not be drawn (${st.why}); ` : (st.reports ? `it was drawn each of the ${st.reports} times Spider asked; ` : '');
      this.rec('UI-CRAWL', 'approve', r.status === 'DONE' && walks.length >= 1 && went.length === walks.length && gone && !st.broken,
        drew +
        `before ${walks.length} click(s) the spider ${went.length === walks.length ? 'was' : 'was NOT always'} there first (${walks.map((w) => w.ahead ? `walked ahead, Spider waited ${w.ms} ms` : w.walked ? `walked ${w.ms} ms` : (w.calm ? 'appeared: less motion' : (w.hidden ? 'tab not on screen' : 'no answer'))).join(', ') || 'no clicks'}); ` +
        (gone ? 'it left the page at the end' : 'it was still on the page 5 seconds after the end'));
    }
    const sk = await SK.getSkill('learned-' + SK.slug(this.approveTask));
    this.rec('SKL-LEARN', 'approve', !!(sk && sk.recipe && sk.recipe.steps.length >= 2), sk && sk.recipe ? `learned "${sk.name}" with ${sk.recipe.steps.length} steps` : 'no skill was learned');
    return [r.status === 'DONE' && /\$19/.test(r.note) && allows >= 1, `${r.status}: ${r.note} (${allows} click(s) of yours in silk)`, ['POL-APPROVE', 'BR-OPERATE']];
  }

  async t_replay() {
    const sk = await SK.getSkill('learned-' + SK.slug(this.approveTask));
    if (!sk || !sk.recipe) return [null, 'nothing to replay (the clicks test above did not finish)'];
    const tab = await this.newTab('/store');
    this.ui.log('👉', 'Self-test: the same task again. Spider replays its saved steps; click "Allow + trust this task" once.');
    const r = await this.engine.runAgent(this.approveTask, tab.id, { selftest: true });
    if (r.byUser || r.status === 'STOPPED') return [null, 'not finished: you stopped it'];
    const lines = (await this.engine.silk.entries()).map((e) => e.summary);
    const start = lines.lastIndexOf(lines.filter((l) => l.startsWith(`TASK ${this.engine.tid} START`)).pop());
    const sends = lines.slice(start).filter((l) => l.startsWith('SEND fp=')).length;
    const replayed = lines.slice(start).some((l) => l.startsWith(`TASK ${this.engine.tid} REPLAY skill=`));
    // 4.2: none at all when the page shows the same result as last time (Settings, Skills and learning)
    return [r.status === 'DONE' && /\$19/.test(r.note) && replayed && sends <= 1,
      `${r.status}: ${r.note}; replayed ${sk.recipe.steps.length} saved steps, ${sends} message(s) to the AI` +
        (sends ? ' (only to read the result)' : ' (the page showed the same result as last time, so none)')];
  }

  // 6.6.1: each piece's code is where MILLENNIUM says, as it shipped: every line range MILLENNIUM shows for a piece,
  // and each Prove it check's own, read again from the files Chrome loaded and hashed again
  async t_source() {
    const P = await import('./proof.js');
    const files = {}, bad = [];
    let n = 0, ok = 0, helperRefs = 0;
    const one = async (label, x) => {
      if (!x.file.startsWith('extension/')) { helperRefs++; return; }
      n++;
      const rel = x.file.slice('extension/'.length);
      if (!(rel in files)) {
        try { const r = await fetch(chrome.runtime.getURL(rel), { cache: 'no-store' }); files[rel] = r.ok ? P.linesOf(await r.text()) : null; } catch (e) { files[rel] = null; }
      }
      const lines = files[rel];
      const h = lines ? (await sha256hex(P.rangeText(lines, x))).slice(0, 12) : '';
      if (h === x.hash) ok++; else bad.push(`${label} ${rel} ${x.from}-${x.to}${lines ? '' : ' (file missing)'}`);
    };
    for (const [id, list] of Object.entries(P.SOURCE)) for (const x of list) await one(id, x);
    for (const [id, c] of Object.entries(P.CHECKS)) await one('check ' + id, c);
    return [n > 300 && !bad.length, `${ok} of ${n} line ranges in ${Object.keys(files).length} files hash as MILLENNIUM shows them` +
      `${bad.length ? `; changed: ${bad.slice(0, 4).join(', ')}${bad.length > 4 ? ` and ${bad.length - 4} more` : ''}` : ''}` +
      ` (${helperRefs} more are in the helper's and tools' files: Who am I checks the helper's whole)`];
  }

  // 6.6.1: the Proof page fills your checklist from evidence: a probe environment where two pieces of P13 passed and
  // one piece of P15 failed must give the statuses the checklist rules give (P15 BLOCKED, P13 PARTIAL while its ideas
  // are open), with every check's last proof beside it and the HP test sheet carrying this build's numbers
  async t_checklist() {
    const CL = await import('./checklist.js');
    const { board } = await import('./status.js');
    const envId = 'probe-' + this.nonce + '-list';
    const recs = [['AG-VERIFY', true], ['AI-FAILOVER', true], ['AI-SAW', false], ['UPD-APPLY', true], ['DBG-WHOAMI', true]]
      .map(([block, pass]) => ({ block, test: 'probe', pass, detail: pass ? 'probe pass' : 'probe failure' }));
    await R.addEvidence({ id: envId, label: 'Self-test probe', os: 'test' }, recs);
    let pg;
    try { pg = await this.probe('owner-proof.html', { env: envId }, 40000); } finally {
      const all = (await chrome.storage.local.get('evidence')).evidence || {};
      delete all[envId];
      await chrome.storage.local.set({ evidence: all });
    }
    if (!pg || !pg.ok) return [false, 'the Proof page did not show the probe\'s environment'];
    const na = Object.fromEntries((pg.na || []).map((k) => [k, true]));
    const want = CL.checklist(board(recs.map((r) => Object.assign({ at: new Date().toISOString(), version: R.VERSION }, r))), na);
    const rows = pg.rows || [];
    const wrong = want.filter((r, i) => !rows[i] || rows[i][0] !== r.id || rows[i][1] !== r.status).map((r) => r.id);
    const p15 = rows.find((r) => r[0] === 'P15') || [], p13 = rows.find((r) => r[0] === 'P13') || [];
    const build = Object.fromEntries(pg.build || []);
    const ok = rows.length === 17 && !wrong.length && (na.P15 || (p15[1] === 'BLOCKED' && /^AI-SAW failed its latest test here: probe failure/.test(p15[2] || ''))) &&
      pg.proofRows === TESTS.length && pg.envCols >= 1 &&
      pg.trials === CL.HPRUNS.length && pg.fields === CL.HPRUNS.length * CL.SHEET_FIELDS.length && build.Spider && build.Spider.startsWith(R.VERSION);
    return [ok, `${rows.length} requirements filled from the probe's evidence${wrong.length ? '; not as the rules give: ' + wrong.join(', ') : ', each as the rules give'} ` +
      `(P15 ${p15[1] || '?'}: ${(p15[2] || '').slice(0, 80)}; P13 ${p13[1] || '?'}); every check's last proof: ${pg.proofRows} checks in ${pg.envCols} environments; ` +
      `the HP test sheet: ${pg.trials} trials, ${pg.fields} fields, build lines ${build.Spider ? `Spider ${build.Spider}, helper ${build.Helper}` : 'not filled'}`];
  }

  async t_lego() {
    const L = await import('./lego-data.js');
    const ids = new Set(B2.BLOCKS.map((b) => b.id));
    const bad = L.FLOW.flatMap((f) => f.bricks).filter((id) => !ids.has(id));
    const files = L.FILES.filter((f) => f.lines > 0).length;
    const has = await fetch(chrome.runtime.getURL('lego.html')).then((r) => r.ok).catch(() => false);
    return [!bad.length && files >= 30 && L.LAYERS.length >= 8 && has,
      `${files} code bricks in ${L.LAYERS.length} layers, ${L.FLOW.length} flow steps${bad.length ? '; unknown bricks: ' + bad.join(', ') : ''}${has ? '' : '; the LEGO page is missing'}`];
  }

  async t_pack() {
    const all = await SK.loadSkills();
    const index = await (await fetch(chrome.runtime.getURL('skills/index.json'))).json();
    const have = index.skills.filter((k) => all[k]);
    const removed = (await chrome.storage.local.get('skillsRemoved')).skillsRemoved || [];
    const missing = index.skills.filter((k) => !all[k] && !removed.includes(k));
    const lines = await SK.promptLines('enter a sweepstakes by mail before the deadline in the official rules');
    const offered = lines.some((l) => l.includes('"sweepstakes-entry"')) || removed.includes('sweepstakes-entry');
    return [!missing.length && offered, `${have.length} of ${index.skills.length} starter skills here${removed.length ? ` (${removed.length} you deleted)` : ''}` +
      `${missing.length ? '; MISSING: ' + missing.join(', ') : ''}; for a sweepstakes task the brain is offered ${offered ? 'sweepstakes-entry' : 'something else'}`];
  }

  async t_repo() {
    const keep = Object.assign({}, SK.GH);
    SK.GH.api = this.base + '/gh/api';
    SK.GH.raw = this.base + '/gh/raw';
    const repo = `https://github.com/spider-selftest/skills-${this.nonce}`;
    let got = null;
    try { got = await SK.addRepo(repo, this.helper); } finally { Object.assign(SK.GH, keep); }
    const keys = got ? got.recs.map((r) => r.key) : [];
    for (const k of keys) await SK.setSkill(k, { selftest: true });
    const py = got ? got.recs.reduce((n, r) => n + r.scripts.length, 0) : 0;
    let ran = false;
    if (keys.includes(`st-sum-${this.nonce}`)) {
      const f = await this.helper.call('skills.read', { key: `st-sum-${this.nonce}`, file: 'sum.py' }).catch(() => null);
      ran = !!(f && /print/.test(f.text));
    }
    return [keys.length === 2 && py === 1 && ran, got ? `${keys.length} skills from ${got.repo} (${keys.join(', ')}), ${py} script saved next to its skill` : 'nothing was added'];
  }

  async t_guess() {
    const sk = await SK.getSkill('learned-' + SK.slug(this.approveTask));
    if (!sk || !sk.recipe) return [null, 'nothing to guess from (the clicks test above did not finish)'];
    const tab = await this.newTab('/store');
    this.ui.log('👉', 'Self-test: a similar task (the red widget, not the blue one). Spider guesses from the saved steps; click "Allow + trust this task" once.');
    const task = this.approveTask.replace('blue widget', 'red widget');
    const r = await this.engine.runAgent(task, tab.id, { selftest: true });
    if (r.byUser || r.status === 'STOPPED') return [null, 'not finished: you stopped it'];
    const tid = this.engine.tid;
    const lines = (await this.engine.silk.entries()).map((e) => e.summary);
    const start = lines.lastIndexOf(lines.filter((l) => l.startsWith(`TASK ${tid} START`)).pop());
    const mine = lines.slice(start);
    const guessed = mine.some((l) => l.startsWith(`TASK ${tid} GUESS recipe`));
    const sends = mine.filter((l) => l.startsWith('SEND fp=')).length;
    const g = (await G.loadGuesses()).filter((x) => x.tid === tid && x.kind === 'recipe');
    const scored = g.length === 1 && g[0].outcome === 'right';
    return [r.status === 'DONE' && /\$25/.test(r.note) && guessed && scored && sends === 1,
      `${r.status}: ${r.note}; ${guessed ? `guessed from "${sk.name}" (blue → red)` : 'did NOT guess'}, ${sends} message(s) to the AI, the guess was scored ${g[0] ? g[0].outcome || 'not yet' : 'nowhere'}`];
  }

  async t_pyagent() {
    const tab = this.tab || await this.newTab('/selftest');
    this.ui.log('👉', 'Self-test: the test AI will write a tiny Python script. Read it on the card, then click Allow.');
    const r = await this.engine.runAgent('python test: add 3, 4 and 5 with Python', tab.id, { selftest: true });
    if (r.byUser || r.status === 'STOPPED') return [null, 'not finished: you stopped it'];
    return [r.status === 'DONE' && /SUM=12/.test(r.note), `${r.status}: ${r.note}`];
  }

  async desktop() {
    const blocks = ['DK-WINDOWS', 'DK-FOCUS', 'DK-CURSOR', 'DK-MOUSE', 'DK-KEYS'];
    const H = this.helper;
    const info = H.info || {};
    const all = blocks.concat(['DK-UIA', 'DK-UIA-ACT', 'DK-SHOT', 'DK-OCR']);
    if (!info.desktop) { for (const b of all) this.rec(b, 'desktop', null, `not testable here: ${info.desktop_why || 'no desktop'}`); return; }
    if (!info.tkinter) { for (const b of blocks) this.rec(b, 'desktop', null, "this PC's Python has no tkinter, so the mouse and keyboard test window can't open"); }
    const go = await this.ui.choice('Desktop test',
      'Spider will open a small test window and use your mouse and keyboard in it for about 5 seconds. Please don\'t touch them until it says done.',
      [{ id: 'go', label: 'Start', kind: 'go' }, { id: 'skip', label: 'Skip the desktop test' }]);
    if (go !== 'go') { for (const b of all) this.rec(b, 'desktop', null, 'skipped by you'); return; }
    if (!info.tkinter) { await this.desktopControls(); return; }
    const t0 = Date.now();
    const st = await H.call('desktop.test.start', {}, 15000);
    const state = async () => ((await H.call('desktop.test.state', {}, 5000)).state || {});
    try {
      let win = null;
      for (let i = 0; i < 40 && !win; i++) {
        await sleep(250);
        win = ((await H.call('desktop.windows', {}, 10000)).windows || []).find((w) => w.title === st.title);
      }
      this.rec('DK-WINDOWS', 'desktop', !!win, win ? `found "${win.title}" (${win.program}) at ${win.rect.x},${win.rect.y}` : 'the test window never appeared in the list', Date.now() - t0);
      if (!win) throw new Error('the mouse and keyboard test window never appeared');
      let s = {};
      for (let i = 0; i < 20 && !s.ready; i++) { await sleep(200); s = await state(); }
      const f = await H.call('desktop.focus', { window: st.title }, 10000);
      this.rec('DK-FOCUS', 'desktop', !!f.front, f.front ? 'the test window came to the front' : 'Windows would not bring it to the front');
      const mid = (b) => ({ x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) });
      const bt = mid(s.button), en = mid(s.entry);
      const c0 = await H.call('desktop.cursor', {});
      const c1 = await H.call('desktop.move', bt);
      const moved = Math.abs(c1.x - bt.x) <= 2 && Math.abs(c1.y - bt.y) <= 2;
      this.rec('DK-CURSOR', 'desktop', moved, `cursor read at ${c0.x},${c0.y}, moved to ${c1.x},${c1.y} (aimed at ${bt.x},${bt.y})`);
      await H.call('desktop.click', bt);
      for (let i = 0; i < 15; i++) { await sleep(200); s = await state(); if (s.clicks) break; }
      this.rec('DK-MOUSE', 'desktop', s.clicks >= 1, s.clicks ? `the window got ${s.clicks} click(s) on its button` : 'the window got no click (screen scaling mismatch?)');
      const word = 'spider-ok-' + st.nonce;
      await H.call('desktop.click', en);
      await H.call('desktop.type', { window: st.title, text: word, enter: true }, 20000);
      for (let i = 0; i < 15; i++) { await sleep(200); s = await state(); if (s.text === word && s.enters) break; }
      this.rec('DK-KEYS', 'desktop', s.text === word && s.enters >= 1, `the window received "${s.text}" and ${s.enters} Enter(s)`);
    } catch (e) {
      for (const b of blocks) if (!this.records.some((r) => r.block === b && r.test === 'desktop')) this.rec(b, 'desktop', false, 'stopped by an error: ' + e.message);
    } finally {
      await H.call('desktop.test.stop', {}, 5000).catch(() => {});
    }
    await this.desktopControls();
    this.ui.log('✓', 'Desktop test done - you can use the mouse again.');
  }

  // A small Windows Forms window: its controls are read and used through Windows
  // UI Automation, then it is photographed and its big word read back by OCR.
  async desktopControls() {
    const H = this.helper;
    const blocks = ['DK-UIA', 'DK-UIA-ACT', 'DK-SHOT', 'DK-OCR'];
    if (!this.helper.info.powershell) { for (const b of blocks) this.rec(b, 'desktop', null, 'Windows PowerShell was not found'); return; }
    const t0 = Date.now();
    let f;
    try {
      f = await H.call('desktop.form.start', {}, 20000);
      let st = {};
      for (let i = 0; i < 60 && !st.ready; i++) { await sleep(500); st = (await H.call('desktop.form.state', {}, 5000)).state || {}; }
      if (!st.ready) { for (const b of blocks) this.rec(b, 'desktop', false, 'the control test window did not open'); return; }
      const c = await H.call('desktop.controls', { window: f.title }, 150000);
      const btn = c.controls.find((x) => x.type === 'Button' && x.name === 'Spider click target');
      const box = c.controls.find((x) => x.type === 'Edit');
      this.rec('DK-UIA', 'desktop', !!(btn && box), `${c.controls.length} controls listed${btn ? ', the button' : ', NO button'}${box ? ' and the text box' : ', NO text box'} found`, Date.now() - t0);
      if (btn && box) {
        const u1 = await H.call('desktop.use', { window: f.title, n: btn.n, do: 'click' }, 60000);
        const word = 'uia-ok-' + this.nonce;
        const u2 = await H.call('desktop.use', { window: f.title, n: box.n, do: 'set', text: word }, 60000);
        for (let i = 0; i < 20; i++) { await sleep(300); st = (await H.call('desktop.form.state', {}, 5000)).state || {}; if (st.clicks && st.text === word) break; }
        this.rec('DK-UIA-ACT', 'desktop', st.clicks >= 1 && st.text === word, `button ${u1.how} (window counted ${st.clicks} click), box ${u2.how} (window has "${st.text}")`);
      } else this.rec('DK-UIA-ACT', 'desktop', false, 'nothing to use: the list missed the controls');
      const shot = await H.call('desktop.shot', { window: f.title }, 60000);
      this.rec('DK-SHOT', 'desktop', shot.w > 100 && shot.h > 50 && shot.bytes > 1000, `${shot.w}x${shot.h} picture, ${Math.round(shot.bytes / 1024)} KB`);
      const o = await H.call('desktop.ocr', { window: f.title }, 150000);
      const want = f.word.replace(/\s+/g, '').toUpperCase();
      const got = o.text.replace(/\s+/g, '').toUpperCase();
      this.rec('DK-OCR', 'desktop', got.includes(want), `looked for "${f.word}", Windows read: "${o.text.slice(0, 80)}"`);
    } catch (e) {
      for (const b of blocks) if (!this.records.some((r) => r.block === b && r.test === 'desktop')) this.rec(b, 'desktop', false, 'stopped by an error: ' + e.message);
    } finally {
      await H.call('desktop.form.stop', {}, 5000).catch(() => {});
    }
  }

  // ---------------------------------------------------------------- run them all
  // 6.0: a swarm of two, done by Spider's own brain (no AI needed, so it works on any PC)
  async t_swarm() {
    const e = this.engine;
    const was = e.settings;
    e.settings = Object.assign({}, was, { brain: 'spider', preBrain: 'spider', approveOrdinary: 'auto', swarmMax: 2, swarmTasks: 12, swarmWindows: 'tabs',
      learn: false, replay: false, guess: false });
    try {
      const list = [
        { task: `open ${this.base}/store?st=${this.nonce}1, then click Products`, url: '' },
        { task: `open ${this.base}/products?st=${this.nonce}2, then click Red widget`, url: '' },
      ];
      const r = await e.runSwarm(list, { project: 'Self-test', brain: 'spider' });
      const rows = e.swarmRows || [];
      for (const row of rows) if (row.tab != null && !this.tabs.includes(row.tab)) this.tabs.push(row.tab);
      const own = r.results.filter((x) => x.status === 'DONE' && /^Done by Spider's own brain/.test(x.note || ''));
      const tids = new Set(r.results.map((x) => x.tid).filter(Boolean));
      const tail = (await e.silk.exportText()).split('\n').slice(-80).join('\n');
      const lines = new RegExp(`\\|SWARM ${r.sid} END done=2 failed=0 stopped=0`).test(tail);
      const ok = r.status === 'DONE' && own.length === 2 && tids.size === 2 && lines;
      return [ok, `${r.sid}: ${r.results.map((x) => `#${x.n} ${x.tid || '-'} ${x.status}`).join(', ')}; ${own.length} of 2 done by Spider's own brain; ` +
        `the ledger ${lines ? 'has' : 'is missing'} the SWARM END line`];
    } finally { e.settings = was; }
  }

  // 6.0: remote control, without the internet: the panel's own path (Spider's SPHERE page), then the
  // real listener reading a command topic served by the helper, under the rules Spider ships with.
  async t_remote() {
    const bits = [];
    let ok = true;
    if (this.hooks.remote) {
      const said = String(await this.hooks.remote('status', 'page') || '');
      const tail = (await this.engine.silk.exportText()).split('\n').slice(-8).join('\n');
      const kept = /\|REMOTE\|DECISION\|STATUS from page :: Spider is /.test(tail);
      ok = ok && /^Spider is /.test(said) && kept;
      bits.push(`SPHERE page: "${said.slice(0, 50)}"${kept ? ', in the ledger' : ', NOT in the ledger'}`);
    }
    const topic = `${this.base}/ntfy/selftest-${this.nonce}`;
    const s = Object.assign({}, this.engine.settings, { remotePhone: true, remoteTopic: topic, phoneToken: '', remotePin: '', remoteEvery: 2, remoteRate: 600 });
    const heard = [];
    const link = new RM.RemoteLink({ settings: () => s, log: () => {}, debug: () => {},
      onCommand: async (text, ch) => {
        const c = RM.parseCommand(text, s.remotePin);
        if (!c) return '';
        heard.push(c.cmd || c.word);
        const v = RM.mayRun(c, { channel: ch, settings: s, card: null, locked: false });
        if (!v.ok) return `Not done: ${v.why}.`;
        return c.cmd === 'status' ? RM.statusText({ busy: false }, {}) : RM.helpText(s, ch);
      } });
    try {
      await link.poll();                                                  // listening from now on
      for (const cmd of ['status', 'allow', 'do open example.com']) await fetch(topic, { method: 'POST', body: cmd });
      await link.poll();
      await sleep(300);
      await link.poll();                                                  // its own answers come back: never read as commands
      const all = RM.parseNtfy(await (await fetch(`${topic}/json?poll=1&since=all`, { cache: 'no-store' })).text());
      const answers = all.filter((m) => m.own).map((m) => m.text);
      const good = answers[0] === 'Spider is idle.' && answers.length === 3 && answers.slice(1).every((a) => /^Not done: set a PIN first/.test(a))
        && heard.join(',') === 'status,allow,do' && link.info.handled === 3;
      ok = ok && good;
      bits.push(`command topic: ${heard.length} commands heard, answers: ${answers.map((a) => `"${a.slice(0, 40)}"`).join(', ') || 'none'}`);
    } catch (err) {
      ok = false;
      bits.push('command topic: ' + String((err && err.message) || err));
    } finally { link.stopListening(); }
    return [ok, bits.join('; ')];
  }

  // 6.1: the live wall. A swarm of two in windows of their own, each waiting a few seconds on a test
  // page, and the panel's wall shows a live picture of each (for this test even when the panel is
  // behind another tab: in the lab it is a tab of its own; on your PC it is in front while you watch).
  async t_wall() {
    if (!this.hooks.wall) return [null, 'needs the panel'];
    const e = this.engine;
    const was = e.settings;
    e.settings = Object.assign({}, was, { brain: 'spider', preBrain: 'spider', approveOrdinary: 'auto', swarmMax: 2, swarmTasks: 12, swarmWindows: 'tile',
      liveWall: true, liveWallEvery: 1, waitMaxSecs: 10, learn: false, replay: false, guess: false });
    this.hooks.wall.force(true);
    try {
      const list = [
        { task: `open ${this.base}/store?wall=${this.nonce}1, then wait 5 seconds`, url: '' },
        { task: `open ${this.base}/products?wall=${this.nonce}2, then wait 5 seconds`, url: '' },
      ];
      const r = await e.runSwarm(list, { project: 'Self-test', brain: 'spider' });
      for (const row of e.swarmRows || []) {
        if (row.tab != null && !this.tabs.includes(row.tab)) this.tabs.push(row.tab);
        if (row.win != null) chrome.windows.remove(row.win).catch(() => {});      // its own window: closed again
      }
      const w = this.hooks.wall.state();
      // each worker's page had a picture, and at least one was taken again (live, not a one-off)
      const ok = r.status === 'DONE' && w.tiles === 2 && w.withPicture === 2 && w.shots.every((x) => x >= 1) && Math.max(...w.shots) >= 2;
      return [ok, `${r.sid}: ${r.status}; the wall showed ${w.withPicture} of 2 pages, pictures per page: ${w.shots.join(', ') || 'none'}` +
        `${w.missed ? '; ' + w.missed + ' times no picture (' + w.last + ')' : ''}`];
    } finally { this.hooks.wall.force(false); e.settings = was; }
  }

  // 6.1: live from afar, without the internet. The live feed (lib/live.js) of a short task, told the
  // way the engine tells it, and a picture of a test page (the engine's own livePicture) go to a
  // command topic served by the helper; the stand-in says what arrived. Then the panel's own path:
  // "screen" from Spider's SPHERE page is refused (pictures go to your phone) and the ledger says so.
  async t_live() {
    const bits = [];
    let ok = true;
    const topic = `${this.base}/ntfy/selftest-live-${this.nonce}`;
    const s = Object.assign({}, this.engine.settings, { remotePhone: true, remoteTopic: topic, phoneToken: '', remoteLive: 'always', remoteLiveEvery: 3,
      phoneDetails: false, remoteScreens: true });
    const link = new RM.RemoteLink({ settings: () => s, log: () => {}, debug: () => {}, onCommand: async () => '' });
    const feed = new LiveFeed({ settings: () => s, send: (t, o) => link.sendLive(t, !!(o && o.urgent)) });
    const tid = `T-LIVE-${this.nonce}`;
    let live = {};
    const sig = (p) => { live = Object.assign({}, live, p); feed.see(live, p); };
    const raw = async () => (await (await fetch(`${topic}/json?poll=1&since=all`, { cache: 'no-store' })).text()).split('\n').filter(Boolean).map((l) => JSON.parse(l));
    try {
      sig({ state: 'thinking', tid, task: `buy the private thing ${this.nonce}`, step: 0, next: '', last: '' });
      sig({ state: 'thinking', step: 1 }); sig({ next: 'Click [3] link "Products"' }); sig({ state: 'browser' }); sig({ last: 'Clicked [3] link "Products"' });
      sig({ state: 'thinking', step: 2 }); sig({ next: 'Click [4] button "Buy"' }); sig({ state: 'waiting' });
      await sleep(300);
      sig({ state: 'browser' }); sig({ last: 'Clicked [4] button "Buy"' });
      sig({ state: 'done', cap: 'DONE', result: 'bought' });
      await sleep(500);
      const msgs = (await raw()).filter((m) => (m.tags || []).includes('live'));
      const text = msgs.map((m) => m.message).join('\n');
      const words = ['private thing', 'Products', 'Buy', 'bought'].filter((w) => text.includes(w));
      const good = msgs.length >= 2 && msgs.every((m) => (m.tags || []).includes('spider')) && text.includes(`${tid} started`) && /step 1 click/.test(text)
        && text.includes(`${tid} waits for you`) && /step 2 click/.test(text) && text.includes(`${tid} done`) && !words.length && feed.state().sent === msgs.length;
      ok = ok && good;
      bits.push(`live feed: ${msgs.length} message${msgs.length === 1 ? '' : 's'} (${text.split('\n').length} lines)${words.length ? ', LEAKED task words: ' + words.join(', ') : ', no task words'}`);
    } catch (err) { ok = false; bits.push('live feed: ' + String((err && err.message) || err)); }
    let tab = null;
    try {
      const t = await chrome.tabs.create({ url: `${this.base}/store?live=${this.nonce}`, active: false });
      this.tabs.push(t.id);
      tab = new Tab(t.id);
      await tab.waitLoad(20000);
      await tab.settle(3000);
      const pic = await this.engine.livePicture.call({ work: tab, busy: true, settings: s, tid, live: { step: 2 }, worker: null }, { quality: 50 });
      if (!pic.ok) throw new Error('no picture: ' + pic.why);
      const name = `spider-${tid}-step2.jpg`;
      const r = await link.sendPicture(RM.pictureBytes(pic.b64), `${tid} · step 2`, name);
      const log = await (await fetch(`${this.base}/ntfy-log`, { cache: 'no-store' })).json();
      const got = log.filter((x) => x.file && x.file.name === name).pop();
      const msg = (await raw()).filter((m) => m.attachment && m.attachment.name === name).pop();
      const good = r.ok && got && got.file.jpeg && got.file.size > 1000 && /spider/.test(got.tags) && msg && (msg.tags || []).includes('spider');
      ok = ok && !!good;
      bits.push(`picture: ${got ? `${Math.round(got.file.size / 1024)} KB JPEG${got.file.jpeg ? '' : ' (NOT a JPEG)'}` : 'NOT received'} (${pic.how}), ${msg ? 'on the topic as a file' : 'NOT on the topic'}`);
      const far = await this.engine.livePicture.call({ work: tab, busy: true, settings: Object.assign({}, s, { siteBlock: ['127.0.0.1'] }), tid, live: {}, worker: null }, {});
      ok = ok && !far.ok && /Never work on these sites/.test(far.why || '');
      bits.push(far.ok ? 'a site on your Never list: TAKEN (wrong)' : 'a site on your Never list: refused');
    } catch (err) { ok = false; bits.push('picture: ' + String((err && err.message) || err)); }
    finally { if (tab) await tab.detach().catch(() => {}); }
    if (this.hooks.remote) {
      const said = String(await this.hooks.remote('screen', 'page') || '');
      const tail = (await this.engine.silk.exportText()).split('\n').slice(-8).join('\n');
      const kept = /\|REMOTE\|DECISION\|REFUSED from page: screen :: that one goes to your phone/.test(tail);
      ok = ok && /^Not done: that one goes to your phone/.test(said) && kept;
      bits.push(`"screen" from the SPHERE page: ${said.startsWith('Not done') ? 'refused' : 'NOT refused'}${kept ? ', in the ledger' : ', NOT in the ledger'}`);
    }
    return [ok, bits.join('; ')];
  }

  // 6.2: Spider's web. Read site reads the lab's garden site (among its links a page that is not
  // there, one robots.txt keeps Spider off, a file and another site), and the panel draws it while it
  // reads: a knot for each page in the colour of how it went, the threads Spider followed, and a walk
  // of the spider to each page Spider starts reading. Files and other sites are never drawn.
  async t_web() {
    if (!this.hooks.web) return [null, 'needs the panel'];
    const e = this.engine;
    const was = e.settings;
    e.settings = Object.assign({}, was, { approvePlans: 'auto', crawlDelayMs: 150, crawlDepth: 3, crawlSameSite: true, crawlRobots: true, crawlWeb: true, crawlWebMost: 150, crawlRemember: false });
    try {
      const r = await e.crawl(`${this.base}/garden/`, 9);
      const v = this.hooks.web();
      if (!v) return [false, `${r.status}: the panel drew no web`];
      const s = v.state(), W = v.web, c = s.counts;
      const k = (path) => W.get(this.base + path) || {};
      const gone = c.read + c.failed + c.refused;                   // every page Spider went to (the hub needs no walk)
      const bits = [`${r.status}: ${s.summary}`, `${s.knots} knots, ${s.cross} links between known pages`, `${s.walks} walks`];
      const ok = r.status === 'DONE' && s.status === 'DONE' && c.read === 9 && W.list[0] && W.list[0].title === 'Lakeside Garden Club'
        && k('/garden/old-news').state === 'failed' && k('/private/garden-notes').state === 'refused'
        && !W.list.some((x) => /\.zip$|elsewhere\.invalid/.test(x.url)) && s.cross >= 1 && s.walks === gone - 1
        && s.at >= 0 && W.list[s.at].state === 'read' && W.list.every((x) => x.depth === 0 || x.parent >= 0);
      if (k('/garden/old-news').state !== 'failed') bits.push('the missing page was drawn as ' + (k('/garden/old-news').state || 'nothing'));
      if (k('/private/garden-notes').state !== 'refused') bits.push('the robots.txt page was drawn as ' + (k('/private/garden-notes').state || 'nothing'));
      return [ok, bits.join('; ')];
    } finally { e.settings = was; }
  }

  // 6.6.2: site health. The lab's bike clinic site: the start page links to a page that is missing (404), one robots.txt
  // refuses, one with no title and one the site takes about 1.5 s to answer; with the line at 1 s, exactly those.
  async t_health() {
    if (!this.hooks.web) return [null, 'needs the panel'];
    const e = this.engine;
    const was = e.settings;
    e.settings = Object.assign({}, was, { approvePlans: 'auto', crawlDelayMs: 150, crawlDepth: 2, crawlSameSite: true, crawlRobots: true, crawlWeb: true, crawlWebMost: 150,
      crawlRemember: false, crawlSlowSecs: 1 });
    try {
      const r = await e.crawl(`${this.base}/clinic/`, 10);
      const h = r.health || {};
      const W = this.hooks.web() && this.hooks.web().web;
      const file = this.hooks.lastFile ? this.hooks.lastFile() : '';
      const slow = W ? W.slowPages().map((k) => k.url.replace(this.base, '')) : [];
      const ok = r.status === 'DONE' && h.pages === 5 && h.broken === 1 && h.slow === 1 && h.untitled === 1 && h.skipped === 1 && h.slowMs === 1000
        && JSON.stringify(slow) === '["/clinic/repairs"]'
        && file.startsWith('SITE HEALTH (what Spider saw while it read; nothing is guessed)\nSite health: 1 broken link, 1 slow page (over 1 s), 1 page with no title.')
        && file.includes(`- ${this.base}/clinic/old-offer (HTTP 404), linked from ${this.base}/clinic/`) && file.includes(`Pages with no title (1):\n- ${this.base}/clinic/prices`)
        && !file.includes('/private/clinic-notes (');
      return [ok, `${r.status}: ${h.pages || 0} pages, ${h.broken || 0} broken, ${h.slow || 0} slow (${slow.join(', ') || 'none on the web'}), ${h.untitled || 0} with no title, `
        + `${h.skipped || 0} not read${ok ? '' : '; the file starts: ' + String(file).slice(0, 120).replace(/\n/g, ' | ')}`];
    } finally { e.settings = was; }
  }

  // 6.5.4: Look for. The garden site, 16 pages: "lake" is on the start page (Lakeside, by the lake) and on the
  // Harvest supper page (its words are written by its own script, so Spider reads it in its window); "seed swap"
  // on the Events page and on Seed swap's own page. Then a word that is on no page.
  async t_lookfor() {           // 6.5.5: its own name (in 6.5.4 it was also called t_find, and hid the page's Find test)
    if (!this.hooks.web) return [null, 'needs the panel'];
    const e = this.engine;
    const was = e.settings;
    e.settings = Object.assign({}, was, { approvePlans: 'auto', crawlDelayMs: 150, crawlDepth: 3, crawlSameSite: true, crawlRobots: true, crawlWeb: true, crawlWebMost: 150, crawlRemember: false });
    try {
      const r = await e.crawl(`${this.base}/garden/`, 16, { find: 'lake, "seed swap"' });
      const v = this.hooks.web(), W = v && v.web;
      const file = this.hooks.lastFile ? this.hooks.lastFile() : '';
      const got = W ? W.foundPages().map((k) => k.url.replace(this.base, '')).sort() : [];
      const want = ['/garden/', '/garden/events', '/garden/events/autumn', '/garden/events/spring'];
      const top = W && W.get(this.base + '/garden/');
      const ok1 = r.status === 'DONE' && r.found === 4 && JSON.stringify(got) === JSON.stringify(want) && !!top && top.found >= 10 && /«Lake»side/.test(top.snip)
        && /^LOOKED FOR: "lake", "seed swap"\nFOUND ON 4 OF 16 PAGES READ/.test(file) && file.indexOf('URL: ' + this.base + '/garden/events/autumn') < file.indexOf('=====');
      const r2 = await e.crawl(`${this.base}/garden/`, 4, { find: 'xylophone' });
      const W2 = this.hooks.web() && this.hooks.web().web;
      const ok2 = r2.status === 'DONE' && r2.found === 0 && !!W2 && W2.foundPages().length === 0 && /"xylophone" not found/.test(W2.foundWords());
      return [ok1 && ok2, `${r.status}: found on ${got.join(', ') || 'no page'}${top ? ` (the start page ${top.found} times: ${String(top.snip).slice(0, 70)})` : ''}; `
        + `then "xylophone": ${W2 ? W2.foundWords() : 'no web'}${ok1 ? '' : '; the file starts: ' + String(file).slice(0, 90).replace(/\n/g, ' | ')}`];
    } finally { e.settings = was; }
  }

  // 6.3: what changed since the last read. The garden site read once, changed by the helper (/garden/flip: a new
  // page, a changed page, a page gone), read again: exactly those changes, on the web and at the top of the file.
  // Then a scheduled re-read of the site as it was finds the way back and tells you. Spider forgets the lab's
  // garden before and after (it is not one of your sites).
  async t_changes() {
    if (!this.hooks.web || !this.hooks.runSchedule) return [null, 'needs the panel'];
    const e = this.engine, was = e.settings, origin = new URL(this.base).origin, store = chrome.storage.local;
    e.settings = Object.assign({}, was, { approvePlans: 'auto', crawlDelayMs: 100, crawlDepth: 3, crawlSameSite: true, crawlRobots: true, crawlWeb: true,
      crawlWebMost: 150, crawlRemember: true, crawlRememberSites: Math.max(2, Number(was.crawlRememberSites) || 50), crawlChangeLines: 8 });
    let rec = null;
    try {
      await WM.forgetMemory(store, origin);
      await fetch(`${this.base}/garden/flip?v=0`);
      const r1 = await e.crawl(`${this.base}/garden/`, 16);
      const line1 = this.hooks.web().state().changeLine;
      await fetch(`${this.base}/garden/flip?v=1`);
      const r2 = await e.crawl(`${this.base}/garden/`, 16);
      const v = this.hooks.web(), s = v.state(), W = v.web, c = r2.changes || {};
      const k = (path) => W.get(this.base + path) || {};
      const file = (this.hooks.lastFile && this.hooks.lastFile()) || '';
      const bits = [`first read: ${r1.status} (${line1})`, `after the change: ${r2.status}: ${s.changeLine}`, `${s.marks} rings on the web`];
      let ok = r1.status === 'DONE' && !r1.since && /^First read/.test(line1) && r2.status === 'DONE' && !!r2.since
        && c.new === 1 && c.changed === 2 && c.fails === 1 && c.back === 0 && c.first === 0 && c.same === 14
        && k('/garden/ponds').change === 'new' && k('/garden/roses').change === 'changed' && k('/garden/').change === 'changed'
        && k('/garden/about').change === 'fails' && /Rose pruning day is March 3/.test(k('/garden/roses').first) && s.marks === 4;
      if (file && !/^WHAT CHANGED SINCE /.test(file)) { ok = false; bits.push('the file does not start with what changed'); }
      // the scheduled re-read: the garden goes back (Ponds no longer linked, About works again)
      await fetch(`${this.base}/garden/flip?v=0`);
      rec = await SC.addSchedule({ name: 'Self-test site watch', kind: 'site', url: `${this.base}/garden/`, pages: 16, when: { every: 1440 }, selftest: true, enabled: false });
      const n0 = this.noteMark();
      const a = await this.hooks.runSchedule(rec.id);
      const told = this.notesSince(n0).filter((x) => x.kind === 'site');
      bits.push(`scheduled re-read: ${a.status}: ${a.note}`);
      ok = ok && a.status === 'CHANGED' && /1 working again/.test(a.note) && /1 not checked this time/.test(a.note);
      if (this.settings.notify !== false && !told.length) { ok = false; bits.push('no notification went out'); }
      return [ok, bits.join('; ')];
    } finally {
      e.settings = was;
      if (rec) await SC.removeSchedule(rec.id);
      try { await fetch(`${this.base}/garden/flip?v=0`); } catch (err) { /* the helper went away */ }
      await WM.forgetMemory(store, origin);
    }
  }

  // 6.4: several readers on one site. The garden site read with one reader, then with three at once: three
  // spiders on the web, the same pages read, and the site's pages started at least the pause apart (the
  // readers take turns). The real crawl and the real pause; the test only times them.
  async t_readers() {
    if (!this.hooks.web) return [null, 'needs the panel'];
    const e = this.engine, was = e.settings, gap = 150;
    const base = { approvePlans: 'auto', crawlDelayMs: gap, crawlDepth: 3, crawlSameSite: true, crawlRobots: true, crawlWeb: true, crawlWebMost: 150, crawlRemember: false };
    const starts = [], polite = e.polite, fetchPage = e.fetchPage;
    let now = 0, most = 0;
    e.polite = async function (url) { await polite.call(this, url); starts.push(Date.now()); };
    e.fetchPage = async function (url) { now++; most = Math.max(most, now); try { return await fetchPage.call(this, url); } finally { now--; } };
    const urls = (v) => v.web.list.filter((x) => x.state === 'read').map((x) => x.url).sort().join(' ');
    try {
      await fetch(`${this.base}/garden/flip?v=0`);                       // the garden as it ships
      e.settings = Object.assign({}, was, base, { crawlReaders: 1 });
      const one = await e.crawl(`${this.base}/garden/`, 16);
      const read1 = urls(this.hooks.web()), most1 = most;
      starts.length = 0; most = 0;
      e.settings = Object.assign({}, was, base, { crawlReaders: 3 });
      const r = await e.crawl(`${this.base}/garden/`, 16);
      const v = this.hooks.web(), s = v.state();
      const gaps = starts.slice(1).map((t, i) => t - starts[i]), least = gaps.length ? Math.min(...gaps) : 0;
      const bits = [`one reader: ${one.status}, ${most1} page at a time`, `three readers: ${r.status}: ${s.summary}`, `${most} pages at once`,
        `${(s.spiders || []).length} spiders on the web`, s.calm ? 'Less motion: the spiders do not walk' : `at most ${s.most} walking at once`,
        `the site's pages started at least ${least} ms apart (the pause: ${gap} ms)`];
      const same = urls(v) === read1;
      if (!same) bits.push('three readers read other pages than one reader');
      const ok = one.status === 'DONE' && r.status === 'DONE' && most1 === 1 && most === 3 && s.readers === 3 && (s.spiders || []).length === 3
        && same && s.counts.read === 16 && gaps.length >= 15 && least >= gap - 5 && (s.calm || s.most >= 2);
      return [ok, bits.join('; ')];
    } finally {
      e.settings = was;
      delete e.polite; delete e.fetchPage;                                  // (back to the engine's own)
    }
  }

  // 6.5: Spider at work: every page Read site starts and reads is a move, and the panel draws them all, start to end
  async t_moves() {
    if (!this.hooks.moves || !this.hooks.movesList) return [null, 'needs the panel'];
    if (this.settings && this.settings.movesOn === false) return [null, 'switched off in your settings (Look and feel: "Spider at work")'];
    const e = this.engine, was = e.settings;
    const last = this.hooks.movesList(1)[0], n0 = last ? last.n : -1;           // moves before this read do not count
    try {
      await fetch(`${this.base}/garden/flip?v=0`);                       // the garden as it ships
      e.settings = Object.assign({}, was, { approvePlans: 'auto', crawlDelayMs: 0, crawlDepth: 2, crawlSameSite: true, crawlRobots: true, crawlWeb: true, crawlRemember: false, crawlReaders: 1 });
      const r = await e.crawl(`${this.base}/garden/`, 6);
      const s = this.hooks.moves();
      const since = this.hooks.movesList(400).filter((m) => m.n > n0);
      const start = since.find((m) => m.act === 'start' && !m.station && !m.worker);
      const mine = start ? since.filter((m) => m.tid === start.tid && !m.worker) : [];   // this read's own moves, by its task number
      const acts = mine.map((m) => `${m.station || 'spider'}:${m.act}`), others = since.length - mine.length;
      const reads = acts.filter((a) => a === 'page:read').length, back = acts.filter((a) => a === 'page:result' || a === 'page:failed' || a === 'page:skipped').length;
      // 6.5.1: the light says it is done (and in how long), each page's answer was timed, and the film plays the
      // read again from its start to its end without touching the live moves
      const light = String(s.light || ''), timed = (s.log.stages && s.log.stages.page) ? s.log.stages.page.n : 0;
      // (a panel that is not in front gets its timers slowed by the browser: there the film is started, checked and
      // stopped here, not played to its end; in front, as you see it, it must play to its end by itself)
      let film = 'no film hook';
      if (this.hooks.movesFilm) {
        const total0 = s.log.total, hidden = typeof document !== 'undefined' && document.hidden;
        const played = this.hooks.movesFilm({ seconds: 1, fastest: 20 });
        let most = 0, of = 0, t0 = Date.now();
        while (Date.now() - t0 < 9000) {
          const f = this.hooks.moves().film || {};
          if (f.on) { most = Math.max(most, f.at || 0); of = f.of || of; } else if (Date.now() - t0 > 300) break;
          if (hidden && most >= 1) break;
          await sleep(60);
        }
        if (hidden && (this.hooks.moves().film || {}).on) this.hooks.movesFilm({ stop: true });
        const after = this.hooks.moves();
        const whole = hidden ? most >= 1 : most === of;
        film = played && of === mine.length && whole && !(after.film || {}).on && after.log.total === total0 && after.log.ended && after.log.ended.color === 'done'
          ? (hidden ? `the film started on this read's ${of} moves and handed back to live when stopped (the panel was not in front, so it was not played to its end)`
            : `the film played ${of} moves again and handed back to live`)
          : `the film did NOT play right (${played ? `${most} of ${of} for ${mine.length} moves, on: ${!!(after.film || {}).on}` : 'it would not start'})`;
      }
      const ok = r.status === 'DONE' && acts[0] === 'spider:start' && acts[acts.length - 1] === 'spider:end' && reads >= 5 && back >= reads
        && acts.length === 2 + reads + back && s.shown && s.lines.length > 0 && !!s.log.ended && s.log.ended.color === 'done' && !s.log.gate
        && /^Done in /.test(light) && timed >= reads && /handed back to live/.test(film);
      return [ok, `${r.status}: ${acts.length} moves for ${start ? start.tid : 'no task'} (${reads} pages started, ${back} read, not read or kept out)` +
        `; the light: "${light}"; ${timed} page answers timed (${s.stagesLine || ''}); ${film}` +
        `${others ? `, and ${others} other move${others === 1 ? '' : 's'} at the same time (${since.filter((m) => !mine.includes(m)).map((m) => (m.station || 'spider') + ':' + m.act).slice(0, 4).join(', ')})` : ''}` +
        `, ${s.shown ? 'drawn in the panel' : 'NOT drawn'}; ${s.log.summary}` +
        `${s.calm ? '; Less motion: nothing runs, all drawn at rest' : s.hidden ? '; the panel was not in front: drawn at rest' : `; ${s.beadsRun || 0} beads ran`}`];
    } finally {
      e.settings = was;
    }
  }

  // 6.0: an AI program on this PC (here the helper's stand-in for Ollama); your own local AI, if you chose one, is only reported
  async t_localai() {
    const s = Object.assign({}, this.engine.settings, { localBrainUrl: this.base, localBrainKind: 'ollama', localBrainModel: 'llama3.1', localBrainRemote: false });
    const chat = new LocalChat('local', BUILT_IN_BRAINS.local, this.engine.env(), s);
    if (!(await chat.open())) return [false, 'the stand-in did not answer: ' + chat.why];
    const r = await chat.send(`Self-test ${this.nonce}: answer with one JSON action.`);
    const tail = (await this.engine.silk.exportText()).split('\n').slice(-6).join('\n');
    const sent = new RegExp(`\\|SEND fp=${r.fp} ai=local [^|]*to=this-pc\\|`).test(tail);
    let mine = '';
    const own = this.settings || {};
    if (own.brain === 'local' || own.judge === 'local' || (own.ais || []).includes('local')) {
      const real = new LocalChat('local', BUILT_IN_BRAINS.local, this.engine.env(), own);
      mine = (await real.ready(4000)) ? '; your own local AI answers too' : `; your own local AI does not answer right now (${real.why})`;
    }
    return [r.status === 'OK' && /"action"/.test(r.text || '') && sent, `${r.status}: ${String(r.text || r.error || '').replace(/\s+/g, ' ').slice(0, 80)}${sent ? '; written in the ledger first' : '; NOT in the ledger'}${mine}`];
  }

  async run({ interactive = true, desktop = true, only = null } = {}) {
    const e = this.engine;
    if (e.busy || e.looping) throw new Error('Spider is busy');
    await this.helper.connect();
    if (!this.helper.ready) throw new Error((this.helper.error || 'The helper is not set up.') + ' "Prove it on this PC" needs the helper: it serves the test pages.');
    const env = R.envFrom(this.helper.info, this.settings.labRun);
    this.base = (await this.helper.call('fixtures.start', {}, 20000)).base;
    const testAdapters = await (await fetch(this.base + '/adapters.json')).json();
    const saved = { settings: e.settings, adapters: e.adapters };
    // "Prove it" tests the real code under the rules Spider ships with, whatever your
    // own settings are: every protection, limit and test mode goes back to its default
    // for the run (your settings are untouched and come back after it).
    const shipped = Object.assign({}, e.settings);
    const alsoShipped = ['practiceMode', 'stepMode', 'stepDelayMs', 'useSkills', 'useTools', 'useLook', 'copyButtons', 'pageChars', 'pageItems'];
    for (const d of SET.SETTINGS) if (d.kind === 'protection' || alsoShipped.includes(d.key)) shipped[d.key] = SET.clone(d.default);
    e.settings = Object.assign(shipped, { ais: ['planner'], brain: 'planner', answerTimeout: 45, stableMs: 1200, pollMs: 300,
      loginWaitMs: 6000, maxSteps: 12, approveOrdinary: 'ask', approvePlans: 'ask', closeBrain: false, guess: true, replay: true, labRun: !!e.settings.labRun });
    e.adapters = Object.assign({}, saved.adapters, testAdapters);
    e.stopped = false;
    this.approveTask = `Find the price of the blue widget (self-test ${this.nonce})`;
    const map = { 'py-run': 't_pyrun', 'py-err': 't_pyerr', 'py-file': 't_pyfile', 'py-timeout': 't_pytimeout', 'py-save': 't_pysave', 'py-agent': 't_pyagent' };
    const t00 = Date.now();
    // 6.6: MILLENNIUM follows the run live: which test runs now, and each result as it comes in
    const plan = TESTS.filter((t) => !only || only.includes(t.id));
    this.live = { env: env.id, of: plan.length, i: 0 };
    R.emit('prove', { phase: 'start', nonce: this.nonce, env, of: plan.length, tests: plan.map((t) => ({ id: t.id, name: t.name, blocks: t.blocks })) });
    try {
      for (const t of TESTS) {
        if (only && !only.includes(t.id)) continue;
        this.live.i++;
        R.emit('prove', { phase: 'now', nonce: this.nonce, env: env.id, test: t.id, name: t.name, blocks: t.blocks, i: this.live.i, of: plan.length });
        if (t.kind === 'click' && !interactive) { for (const b of t.blocks) this.rec(b, t.id, null, 'needs your click; not run this time'); continue; }
        if (t.kind === 'desktop') { if (desktop) await this.desktop(); else for (const b of t.blocks) this.rec(b, 'desktop', null, 'not run this time'); continue; }
        if (e.stopped) throw new StopError();
        this.ui.status(`Self-test: ${t.name}`, 'work');
        const t0 = Date.now();
        let pass, detail, blocks = t.blocks;
        try {
          const out = await withTimeout(this[map[t.id] || 't_' + t.id](), t.kind === 'click' ? 300000 : 120000, t.name);
          [pass, detail] = out;
          if (out[2]) blocks = out[2];
        } catch (err) {
          if (err instanceof StopError) throw err;
          pass = false;
          detail = 'error: ' + String(err && err.message || err);
          if (e.busy && !e.looping) e.busy = false;
        }
        for (const b of blocks) this.rec(b, t.id, pass, detail, Date.now() - t0);
        this.ui.log(pass === true ? '✓' : pass === false ? '✗' : '•', `${t.name}: ${detail}`);
      }
    } finally {
      e.settings = saved.settings;
      e.adapters = saved.adapters;
      try { if (this.tab) await this.tab.detach(); } catch (x) { /* gone */ }
      for (const id of this.tabs) { try { await chrome.debugger.detach({ tabId: id }); } catch (x) { /* */ } try { await chrome.tabs.remove(id); } catch (x) { /* */ } }
      await this.helper.call('fixtures.stop', {}, 10000).catch(() => {});
      await SK.clearSelftest(this.helper).catch(() => {});
      await G.clearSelftest().catch(() => {});
      for (const x of await SC.loadSchedules()) if (x.selftest) await SC.removeSchedule(x.id);
      if (this.records.length) {
        await R.addEvidence(env, this.records.map((r) => Object.assign({ selftest: this.nonce }, r)));
        this.helper.call('evidence.save', { env: env.id, data: { env, version: R.VERSION, at: new Date().toISOString(), records: this.records } }, 10000).catch(() => {});
      }
      const k = (v) => this.records.filter((r) => r.pass === v).length;
      R.emit('prove', { phase: 'end', nonce: this.nonce, env: env.id, passed: k(true), failed: k(false), open: k(null), stopped: !!e.stopped, saved: this.records.length > 0 });
      this.live = null;
    }
    const n = (v) => this.records.filter((r) => r.pass === v).length;
    return { env, records: this.records, passed: n(true), failed: n(false), open: n(null), seconds: Math.round((Date.now() - t00) / 1000) };
  }
}
