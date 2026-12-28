// panel.js -- the Spider panel: where you give jobs, say yes or no, and see
// everything Spider does. The engine runs here, so closing the panel is also
// a full stop.

import { Silk } from './lib/silk.js';
import { Engine } from './lib/engine.js';
import { loadAdapters, brainChoices } from './lib/ai.js';
import { download, isWebUrl, sleep, clean, saidOnce, workable, pageInTask, sameUrl, spiderPage, createWindow, siteWords } from './lib/util.js';
import * as SC from './lib/schedule.js';
import { notify } from './lib/notify.js';
import { board } from './lib/status.js';
import * as ST from './lib/status.js';
import { Helper } from './lib/helper.js';
import * as R from './lib/records.js';
import { SelfTest, planFor, planWords } from './lib/selftest.js';
import * as SK from './lib/skills.js';
import * as G from './lib/guess.js';
import { Desktop } from './lib/desktop.js';
import * as SET from './lib/settings.js';
import { debug, debugError, configure as configureDebug, catchPageErrors, trail, CHANNEL as DEBUG_CHANNEL } from './lib/debug.js';
import { setOwnPagesAllowed } from './lib/util.js';
import { swarmTasks, swarmCounts } from './lib/engine-swarm.js';
import * as RM from './lib/remote.js';
import { LiveFeed } from './lib/live.js';
import * as B from './lib/brain.js';
import { Emblem, STATE_WORD } from './lib/emblem.js';
import { prefersCalm } from './lib/look.js';
import * as TL from './lib/steps.js';
import { WebView, showChanges } from './lib/web-draw.js';
import { MoveLog } from './lib/moves.js';
import { MovesView, showMoves, movesLegend, showLight } from './lib/moves-draw.js';
import { knotWords, hostOf } from './lib/web.js';
import * as WM from './lib/web-memory.js';
import * as WHO from './lib/whoami.js';
import * as KD from './lib/kinds.js';
import { inputLock, inputWords, inputChip } from './lib/input.js';

const $ = (s) => document.querySelector(s);
// Every setting, its safe default and its words live in lib/settings.js (the
// Settings page is built from it). Nothing here sets anything silently.
const DEFAULTS = SET.defaults();
const HINTS = {
  do: 'Spider works in the tab you are looking at, using your own logins. It shows that page to the brain AI to pick each step.',
  ask: 'Sends your question to the AIs you tick and cross-checks their answers. Spider shows you the plan first.',
  research: 'Searches the web, reads the best pages, and has your AIs answer from them with sources. Spider shows you the plan first.',
  crawl: 'Reads one website (that site only) into a single text file you can save. No AI is involved.',
  tools: 'Spider looks for a tool, Python package or AI skill that fits what you describe: first in what it already knows, then on GitHub. It reads the README or SKILL.md and records what it learned (Found, Understood, Available). It does not install or run anything. Opening pages asks you like any other step.',
  swarm: 'Several tasks at once, one per line. Each works in its own window with its own numbered spider; your Allow is asked for each step as usual, ' +
    'one card at a time (each says whose it is), and STOP stops them all. A task that names a page starts there; the others start on the page you are looking at.',
  loop: 'Boba writes the work, Spider does it, back to back: Spider checks in with Boba, runs the task Boba hands back (with the brain you pick), reports the result, and asks for the next one, until Boba says there is nothing to do or the run limit is reached.',
};
const PLACEHOLDERS = {
  do: 'Tell Spider what to do here, e.g. "Find the price of the 3/8 drill bit on this page" or "Open my Google Drive and list my newest files"',
  ask: 'Your question for the AIs',
  research: 'What should Spider research?',
  crawl: 'https://example.com',
  loop: 'Optional note for Boba, e.g. "today, focus on the signup page"',
  swarm: 'One task per line, e.g.\nopen example.com, then click About\nFind the price of the blue widget on this site\nsearch for spiders on wikipedia.org',
  tools: 'What should the tool do? e.g. "compare two spreadsheets and list the changed rows"',
};

let settings, adapters, silk, engine, desk;
let meta = {};                 // Spider's bookkeeping (not settings): the last version seen, the settings schema
let lastSaved = '';            // what this panel last wrote, so its own writes are not read back as news
const ownWrites = new Set();   // every settings value this panel wrote that storage has not echoed back yet
let wasDesktop = null;         // "Show Spider on my desktop" before the last change (to open the note when it is switched back on)
const startNotes = [];         // what changed when settings were loaded (said in the log, never silent)
const helper = new Helper();
let selftesting = false;
let mode = 'do';
let pending = null;            // the card waiting for you
let cardSeq = 0;
const state = { status: 'Starting', kind: 'idle', waiting: null, log: [], result: null, swarm: null, web: null };
let emblem = null;             // the living emblem in the header (lib/emblem.js)
const steps = TL.newTimeline();   // the mission card's timeline, built from the engine's live signals (lib/steps.js)
const STATE_VAR = { idle: '--state-idle', thinking: '--state-thinking', research: '--state-research', browser: '--state-browser', desktop: '--state-desktop',
  python: '--state-python', tools: '--state-tools', waiting: '--state-waiting', paused: '--state-paused', done: '--state-done', error: '--state-error', loop: '--state-loop' };

// ---------------------------------------------------------------- the UI the engine talks to
function setStatus(text, kind) {
  state.status = text; state.kind = kind || 'idle';
  const el = $('#status');
  el.textContent = text;
  el.className = 'status ' + (kind || 'idle');
  $('#go').disabled = !!(engine && (engine.busy || engine.looping));
  showPause();
}

// Pause / Resume (the panel's button and Spider Desktop's): takes hold at the next safe point.
function showPause() {
  const b = $('#pausebtn');
  if (!b) return;
  const can = !!(engine && (engine.busy || engine.looping));
  b.disabled = !can;
  b.textContent = engine && engine.paused ? 'Resume' : 'Pause';
  b.classList.toggle('on', !!(engine && engine.paused));
}

async function pauseOrResume(from, want) {
  if (!engine) return false;
  const doResume = want ? want === 'resume' : engine.paused;
  let done = false;
  if (doResume) {
    done = engine.resumeTask();
    if (done) { log('▶', `Resumed (${from}).`); await silk.append('KEEPER', 'DECISION', `RESUME from ${from}`); }
  } else {
    done = engine.pauseTask(from);
    if (done) { log('⏸', `Pause pressed (${from}): Spider stops at the next safe point. Resume carries on; STOP still stops.`); setStatus('Pausing', 'wait'); await silk.append('KEEPER', 'DECISION', `PAUSE from ${from}`); }
  }
  showPause();
  if (desk) desk.beatSoon();
  return done;
}

function toast(text, kind = 'good') {
  const t = el('div', 'toast ' + kind, text);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3200);
}

// 6.5.5: pictures of an AI's page, taken when its reader saw nothing (name -> data URL), the newest 8. Only here, in
// this window: never saved, never sent anywhere.
const pics = new Map();
function keepPic(p) {
  if (!p || !p.b64 || !p.id) return false;
  pics.set(p.id, { url: `data:${p.mime || 'image/jpeg'};base64,${p.b64}`, title: p.title || 'A picture of the AI\'s page' });
  while (pics.size > 8) pics.delete(pics.keys().next().value);
  return true;
}
function picImg(id, cls) {
  const p = pics.get(id);
  if (!p) return null;
  const im = document.createElement('img');
  im.className = cls; im.src = p.url; im.alt = p.title; im.title = `${p.title} (click to see it bigger)`;
  im.addEventListener('click', (e) => { e.stopPropagation(); showPic(id); });
  return im;
}
function showPic(id) {
  const p = pics.get(id);
  if (!p) return;
  const box = document.createElement('div');
  box.className = 'lightbox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', p.title); box.tabIndex = -1;
  const im = document.createElement('img'); im.src = p.url; im.alt = p.title;
  const cap = document.createElement('div'); cap.className = 'lightcap'; cap.textContent = `${p.title} · click anywhere or press Esc to close`;
  box.append(im, cap);
  const close = () => { box.remove(); document.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  box.addEventListener('click', close);
  document.addEventListener('keydown', esc);
  document.body.append(box);
  box.focus();
}

function log(icon, text, o) {
  if (/^Learned: /.test(text)) toast('📚 New skill learned');
  else if (/^Guessing/.test(text)) toast('🎯 Taking an educated guess', 'info');
  else if (/^That guess was wrong/.test(text)) toast('🎯 Guess missed: Spider noted it', 'warn');
  else if (/^\d+ skills added: /.test(text)) toast('📚 ' + text.split(':')[0]);
  const t = new Date();
  const pic = o && o.pic && keepPic(o.pic) ? o.pic.id : '';         // 6.5.5: a picture with it (the AI's page)
  state.log.push(Object.assign({ icon, text, at: t.toISOString() }, pic ? { pic } : {}));
  if (state.log.length > 300) state.log.shift();
  const li = document.createElement('li');
  const i = document.createElement('span'); i.className = 'i'; i.textContent = icon;
  const x = document.createElement('span'); x.textContent = text;
  const tm = document.createElement('span'); tm.className = 'tm'; tm.textContent = t.toTimeString().slice(0, 5);
  if (pic) { const im = picImg(pic, 'logpic'); if (im) x.append(im); }
  li.append(i, x, tm);
  const ol = $('#log');
  ol.append(li);
  while (ol.children.length > 200) ol.firstChild.remove();
  ol.scrollTop = ol.scrollHeight;
  const lc = $('#logcount'); if (lc) lc.textContent = `${state.log.length} line${state.log.length === 1 ? '' : 's'}`;
}

function clearWaiting() {
  const cid = state.waiting && state.waiting.cid;
  pending = null;
  state.waiting = null;
  if (desk) { desk.beatSoon(); if (cid) desk.cardDone(cid); }
  const w = $('#waiting');
  w.className = 'hidden';
  w.replaceChildren();
}

// Show a card and wait for one of its buttons. stopValue is what STOP returns.
// auto = seconds: count down, then answer autoValue by itself (your toggle).
// "Wait" (or turning the toggle off) pauses the countdown for this card.
function card({ type, head, title, text, lines, risky, buttons, input, stopValue, auto, autoValue, onPause, note, code, route, to }) {
  clearWaiting();
  const w = $('#waiting');
  w.className = risky ? 'risky' : '';
  const add = (cls, txt, tag = 'div') => { const d = document.createElement(tag); d.className = cls; d.textContent = txt; w.append(d); return d; };
  if (head) add('wh', head);
  const rt = route && B.ROUTES[route];
  if (rt) {                            // where this step goes, before it runs (Browser, Windows, Clicker, Python, Tools)
    const r = add('wroute', 'Goes to ');
    const chip = document.createElement('span'); chip.className = 'route ' + route; chip.textContent = rt.word;
    r.append(chip, document.createTextNode(' ' + rt.means));
    if (to) { const t = document.createElement('b'); t.className = 'wto'; t.textContent = to; r.append(document.createTextNode(': '), t); }   // 6.6.2: which one
  }
  if (title) add('wt', title);
  if (text) add('ww', text);
  if (code) {
    const pre = document.createElement('pre'); pre.className = 'code'; pre.textContent = code; w.append(pre);
  }
  if (lines && lines.length) {
    const ul = document.createElement('ul');
    for (const l of lines) { const li = document.createElement('li'); li.textContent = l; ul.append(li); }
    w.append(ul);
  }
  let box = null;
  if (input) { box = document.createElement('textarea'); box.rows = 3; box.placeholder = 'Type your answer'; w.append(box); }
  const row = document.createElement('div'); row.className = 'btns';
  w.append(row);
  const autoLine = auto ? add('autoline', '') : null;
  if (note) add('wnote', note);
  const cid = 'c' + (++cardSeq) + '-' + Math.random().toString(36).slice(2, 7);     // this card, and only this card
  state.waiting = { cid, type, title: title || head, text, lines: (lines || []).slice(), buttons: buttons.map((b) => b.label), auto: !!auto, autoLeft: auto || 0, paused: false, code: code || '', route: rt ? route : '', risky: !!risky };
  if (!auto) tell('waiting', 'Spider needs you', title || head || 'A card is waiting', { tid: engine && engine.tid });
  R.emit('waiting', { title: title || head, type });
  if (desk) desk.beatSoon();                       // the note on your desktop shows Spider is waiting for you
  try { w.scrollIntoView({ block: 'nearest' }); } catch (e) { /* */ }
  if (box) setTimeout(() => box.focus(), 50);
  return new Promise((resolve) => {
    const me = { resolve, stopValue, pause: null, type, buttons, risky: !!risky };     // (buttons: for answers from afar, lib/remote.js)
    pending = me;
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.textContent = b.label;
      if (b.kind) btn.className = 'k-' + b.kind;
      btn.addEventListener('click', () => {
        const v = typeof b.value === 'function' ? b.value(box) : b.value;
        clearWaiting();
        resolve(v);
      });
      row.append(btn);
    }
    if (desk) setTimeout(() => { if (pending === me) desk.cardShown(Object.assign({ head, risky: !!risky, input: !!input }, state.waiting)); }, 0);
    if (auto) {
      let left = auto, paused = false;
      const waitBtn = document.createElement('button');
      waitBtn.textContent = 'Wait';
      waitBtn.title = 'Stop the countdown for this step';
      row.append(waitBtn);
      state.waiting.buttons.push('Wait');
      me.pause = () => {
        if (paused) return;
        paused = true;
        if (state.waiting) state.waiting.paused = true;
        autoLine.textContent = 'Countdown stopped for this step. Click Allow when you are ready.';
        waitBtn.remove();
        if (onPause) onPause();
      };
      waitBtn.addEventListener('click', me.pause);
      (async () => {
        while (!paused && pending === me && left > 0) {
          autoLine.textContent = `Auto-allow in ${left}s (Skip, Stop or Wait to cancel)`;
          if (state.waiting) state.waiting.autoLeft = left;
          await sleep(1000);
          left--;
        }
        if (!paused && pending === me) { clearWaiting(); resolve(autoValue); }
      })();
    }
  });
}

// ---------------------------------------------------------------- the live view (5.0)
// The header's emblem and the line under it follow what the engine says Spider
// is really doing (motion follows real events only, and never in Calm).
function showLive(live) {
  const st = live && live.tid ? (STATE_VAR[live.state] ? live.state : 'idle') : 'idle';
  if (emblem) emblem.set(st);
  const bar = $('#statebar');
  if (bar) {
    bar.style.setProperty('--sb', `var(${STATE_VAR[st]})`);
    bar.classList.toggle('moving', ['thinking', 'research', 'browser', 'desktop', 'python', 'tools', 'loop'].includes(st));
    if (st === 'idle') bar.style.setProperty('--sb', 'transparent');
  }
}

// "Waiting for your click. Because of your setting ..." in words.
function whyWaiting(live) {
  if (settings && settings.stepMode) return 'Waiting for your click: Step by step is on (Settings, Debug), so every step asks.';
  const d = live.waitSetting && SET.def(live.waitSetting);
  if (d) return `Waiting for your click, because of your setting "${d.label}": ${SET.show(live.waitSetting, settings[live.waitSetting])}.`;
  return live.waitWhy ? 'Waiting for your click: ' + String(live.waitWhy).replace(/^your setting: /, 'your setting says ') + '.' : 'Waiting for your click.';
}

function trackSteps(live) { TL.track(steps, live); renderSteps(); }

// 6.5.3: after the steps, the AI's plan ahead (the steps it planned in one reply, not done yet), dimmed; a planned
// step Spider stopped, or one the task ended before, stays in the list marked not done.
const AHEAD_SHOWN = 4;
function renderSteps() {
  const ol = $('#m_timeline');
  if (!ol) return;
  const row = (x) => {
    const li = el('li', 't-' + x.st);
    li.dataset.route = x.route || '';
    const rt = B.ROUTES[x.route];
    li.title = (rt ? rt.word + ': ' : '') + x.text + (x.out ? '\n' + x.out : '') + (x.st === 'planned' ? "\nPlanned by the AI in the same reply: Spider checks it against the page before doing it." : '');
    li.append(el('span', 'tn', x.n ? '#' + x.n : '·'), el('span', 'tt', x.text), el('span', 'to', TL.STEP_WORD[x.st] || x.st));
    return li;
  };
  const ahead = steps.ahead.slice(0, AHEAD_SHOWN).map((text) => row({ n: 0, text, route: '', st: 'planned', out: '' }));
  if (steps.ahead.length > AHEAD_SHOWN) ahead.push(el('li', 't-planned more', `and ${steps.ahead.length - AHEAD_SHOWN} more planned`));
  ol.replaceChildren(...steps.list.slice(-6).map(row), ...ahead);
}

// The task's evidence: its lines in the silk ledger (every step, every yes and no, every result).
// The rows on screen belong to the last search until this one answers, so they go
// at once: a long ledger never shows another task's lines as this task's evidence.
function showEvidence(tid) {
  $('#silkbox').classList.remove('hidden');
  $('#silkfind').value = tid || '';
  $('#silkkind').value = '';
  $('#silklist').replaceChildren(el('p', 'small', tid ? `Finding the lines of ${tid}...` : 'Finding the newest lines...'));
  renderSilkSheet();
}

const ui = {
  status: setStatus,
  log,
  clearWaiting,
  cancelWaiting() { if (pending) { const p = pending; clearWaiting(); p.resolve(p.stopValue); } },
  pauseAuto() { if (pending && pending.pause) pending.pause(); },
  approve({ title, why, risky, canTrust, auto, onPause, code, rule, route, to }) {
    const buttons = [{ label: 'Allow', value: 'allow', kind: 'go' }];
    if (canTrust) buttons.push({ label: 'Allow + trust this task', value: 'trust', kind: 'trust' });
    buttons.push({ label: 'Skip', value: 'skip' }, { label: 'Stop', value: 'stop', kind: 'stop' });
    // Which of your settings made Spider ask (Settings, Asking you first).
    const d = rule && SET.def(rule);
    const ruleNote = d ? `Asking because of your setting "${d.label}": ${SET.show(rule, settings[rule])}.` : '';
    const autoNote = risky && settings.autoAllow && !auto ? 'Risky steps always wait for your click, even with auto-allow on.' : '';
    return card({ type: 'approve', head: risky ? 'Spider wants to do this - check carefully:' : 'Spider wants to:', title,
      text: why ? 'Why: ' + why : '', risky, buttons, stopValue: 'stop', auto, autoValue: 'auto', onPause, code, route, to,
      note: [autoNote, settings.practiceMode ? 'Practice mode is on: even if you allow it, this step is not done for real.' : '', ruleNote].filter(Boolean).join(' ') });
  },
  ask(question) {
    return card({ type: 'ask', head: 'Spider is asking you:', title: question, input: true, stopValue: null,
      buttons: [{ label: 'Send answer', kind: 'go', value: (box) => (box.value.trim() || 'done') }, { label: 'Stop', kind: 'stop', value: null }] });
  },
  choice(title, text, buttons) {
    return card({ type: 'choice', head: title, text, stopValue: 'stop',
      buttons: buttons.map((b) => ({ label: b.label, value: b.id, kind: b.kind })) });
  },
  plan(title, lines, opts) {
    return card({ type: 'plan', head: 'Spider will:', title, lines, stopValue: false,
      auto: opts && opts.auto, autoValue: 'auto',
      buttons: [{ label: 'Run', value: true, kind: 'go' }, { label: 'Cancel', value: false }] });
  },
  mission(live) {
    if (desk) desk.beatSoon();
    showPause();
    showLive(live);
    const box = $('#mission');
    if (!live || !live.tid) { box.classList.add('hidden'); return; }
    box.className = 'st-' + (STATE_VAR[live.state] ? live.state : 'idle');
    $('#m_tid').textContent = live.tid + (live.source ? ' · from ' + live.source : '');
    const cap = $('#m_cap');
    cap.textContent = live.cap || STATE_WORD[live.state] || '';
    cap.className = 'cap ' + (live.state || '');
    $('#m_dot').className = 'state-dot st-' + (live.state || 'idle');
    $('#m_step').textContent = live.step ? 'step ' + live.step : '';
    $('#m_goal').textContent = live.task || '';
    $('#m_next').textContent = live.next || (live.state === 'done' ? 'finished' : '-');
    $('#m_last').textContent = live.state === 'done' || live.state === 'error' ? (live.result || live.last || '-') : (live.last || '-');
    const made = (live.made || []).join(', ');
    $('#m_maderow').classList.toggle('hidden', !made);
    $('#m_made').textContent = made;
    // Where the next step goes, shown before it runs.
    const rt = live.next && live.route && B.ROUTES[live.route];
    const route = $('#m_route');
    const to = rt && live.to ? String(live.to) : '';            // 6.6.2: which one (the site, the window, the preset)
    route.className = rt ? 'route ' + live.route : 'route hidden';
    route.replaceChildren(...(rt ? [rt.word] : []), ...(to ? [Object.assign(document.createElement('span'), { className: 'rto', textContent: ' · ' + to })] : []));
    route.title = rt ? 'The next step goes to ' + rt.means + (to ? ': ' + to : '') : '';
    // Why Spider is waiting, in words: the setting that made it ask.
    const why = live.state === 'waiting' ? whyWaiting(live) : '';
    $('#m_why').classList.toggle('hidden', !why);
    $('#m_why').textContent = why;
    trackSteps(live);
    state.mission = { tid: live.tid, state: live.state, cap: live.cap, goal: live.task, next: live.next || '', last: live.last || '',
      route: rt ? live.route : '', to, why, steps: steps.list.map((x) => ({ n: x.n, text: x.text, route: x.route, st: x.st })) };
  },
  // Every change of what Spider does goes to the live feed (6.1, lib/live.js: your phone, when you ask for it).
  feed(live, patch) { if (liveFeed) liveFeed.see(live, patch); },
  // Spider's web (6.2): what Read site does, drawn as it does it.
  web(ev) { webEvent(ev); },
  move(m) { onMove(m); },                    // 6.5: Spider at work
  pulse(station, what) { onPulse(station, what); },   // 6.5.2: counted at a station, rung once (what the SPHERE website is told)
  settle(phase, o) { onSettle(phase, o); },            // 6.5.5: the wait for the page to settle, at Page
  // The swarm board (6.0): one row per task, in its worker's colour. Clicking a row shows its window.
  swarm(rows) {
    state.swarm = rows;
    const box = $('#swarm');
    if (!box) return;
    box.classList.toggle('hidden', !rows || !rows.length);
    wallRows(rows);                                  // 6.1: the live wall under the board
    if (!rows || !rows.length) return;
    const fin = rows.filter((r) => r.status).length;
    $('#sw_sum').textContent = `${fin} of ${rows.length} finished`;
    $('#sw_rows').replaceChildren(...rows.map((r) => {
      const li = el('li', 'sw st-' + (STATE_VAR[r.state] ? r.state : 'idle') + (r.status ? ' end-' + r.status.toLowerCase() : ''));
      const b = el('span', 'swbadge', String(r.n));
      b.style.setProperty('--c', r.color);
      const body = el('span', 'swbody');
      body.append(el('span', 'swtask', r.task), el('span', 'swcap', r.result && r.status ? saidOnce(r.result.title, clean(r.result.text || '', 140)) :
        [r.tid, r.cap || r.words, r.step ? 'step ' + r.step : ''].filter(Boolean).join(' · ')));
      li.append(b, body);
      li.title = r.task;
      // 6.6: stop only this task (or skip it before it starts); the others carry on. STOP still stops them all.
      if (!r.status && !r.byYou && engine && engine.swarmOn && engine.swarmOn() && !engine.stopped) {
        const queued = r.state === 'queued';
        const x = el('button', 'swstop', '■');
        x.title = queued ? `Skip #${r.n}: it will not start; the other tasks carry on` : `Stop only #${r.n}; the other tasks carry on`;
        x.setAttribute('aria-label', x.title);
        x.dataset.n = String(r.n);
        x.onclick = (ev) => { ev.stopPropagation(); x.disabled = true; engine.stopOne(r.n, 'you'); };
        // 6.6.2: pause only this task (it holds at its next safe point), or carry it on; the others carry on
        if (!queued && r.tid) {
          const p = el('button', 'swpause', r.held ? '▶' : '⏸');
          p.title = r.held ? `Carry on #${r.n} (paused on its own)` : `Pause only #${r.n}; the other tasks carry on`;
          p.setAttribute('aria-label', p.title);
          p.dataset.n = String(r.n);
          p.onclick = (ev) => { ev.stopPropagation(); p.disabled = true; if (r.held) engine.resumeOne(r.n, 'you'); else engine.pauseOne(r.n, 'you'); };
          li.append(p);
        }
        li.append(x);
      }
      if (r.win != null || r.tab != null) {
        li.classList.add('go');
        li.onclick = () => {
          if (r.win != null) chrome.windows.update(r.win, { focused: true }).catch(() => {});
          if (r.tab != null) chrome.tabs.update(r.tab, { active: true }).catch(() => {});
        };
      }
      return li;
    }));
  },
  result({ title, text, report, file, guess, changes, health }) {
    state.result = { title, text, report: report || null, file: file ? file.name : null, guess: guess ? { id: guess.id, sure: guess.sure, said: null } : null,
      changes: changes || null,                                     // (6.3: Read site's "what changed since the last read")
      health: health || null };                                     // (6.6.2: Read site's "Site health": counts)
    const r = $('#result');
    r.className = /problem|stopped|could not/i.test(title) ? 'bad' : '';
    r.replaceChildren();
    const t = document.createElement('div'); t.className = 'rt'; t.textContent = title;
    const x = document.createElement('div'); x.className = 'rx'; x.textContent = text || '';
    r.append(t, x);
    if (guess && guess.id) {             // a guessed answer: your Right / Wrong is how Spider learns to guess
      const q = document.createElement('div'); q.className = 'guessq';
      q.append(document.createTextNode(`This answer is a guess${guess.sure != null ? ` (${guess.sure}% sure)` : ''}${guess.what ? ': ' + guess.what : ''}. Was it right?`));
      const say = (outcome) => async () => {
        await G.settle(guess.id, outcome, 'you said so on the result card', 'you');
        await silk.append('KEEPER', 'DECISION', `GUESS ${outcome.toUpperCase()} id=${guess.id} (on the result card)`);
        state.result.guess.said = outcome;
        q.replaceChildren(document.createTextNode(outcome === 'right' ? 'Thanks: noted as right.' : 'Thanks: noted as wrong. Spider will be less sure of guesses like this.'));
      };
      const yes = document.createElement('button'); yes.textContent = 'Right'; yes.onclick = say('right');
      const no = document.createElement('button'); no.textContent = 'Wrong'; no.onclick = say('wrong');
      const row = document.createElement('div'); row.className = 'btns'; row.append(yes, no);
      q.append(row);
      r.append(q);
    }
    const row = document.createElement('div'); row.className = 'btns';
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const copyWithFeedback = (btn, val) => () => {
      navigator.clipboard.writeText(val).then(() => {
        const orig = btn.textContent;
        btn.textContent = 'Copied ✓';
        setTimeout(() => { btn.textContent = orig; }, 1600);
      }).catch(() => toast('Could not copy to clipboard', 'warn'));
    };
    if (report) {
      const b = document.createElement('button'); b.textContent = 'Save full report';
      b.onclick = () => download(`spider-report-${stamp}.md`, report);
      const c = document.createElement('button'); c.textContent = 'Copy';
      c.onclick = copyWithFeedback(c, report);
      row.append(b, c);
    }
    lastFile = file || null;                                        // (6.3: "Prove it" and the lab read the file a read gave)
    if (file) {
      const b = document.createElement('button'); b.textContent = 'Save text file';
      b.onclick = () => download(file.name, file.text);
      row.append(b);
    }
    if (!report && !file && text) {
      const c = document.createElement('button'); c.textContent = 'Copy';
      c.onclick = copyWithFeedback(c, text);
      row.append(c);
    }
    if (row.children.length) r.append(row);
  },
};

// ---------------------------------------------------------------- Spider's web (6.2)
// Read site draws the site as an orb web while it reads it (lib/web.js, lib/web-draw.js): the start
// page in the middle, a ring for each link depth, and the spider walking the real thread to each page
// as Spider starts reading it. SPHERE hears the same events and draws a bigger one (a snapshot when it
// joins late). Settings, Research and reading: "Draw the site's web while Spider reads it".
let webView = null, webSeq = 0, lastFile = null;
const WEB_HELP = 'Click a knot to see its page; double-click opens it. Gold: read · blue: read in Spider\'s window · red: could not be read · grey: refused (robots.txt or your lists)';
// 6.4: with several readers (Settings, "Readers at once") each reader has its own spider, in its own colour
const WEB_HELP_READERS = (n) => ` · ${n} readers: each spider is one reader, and the page it reads glows in its colour`;
function webCalm() { return (settings && settings.reduceMotion === true) || ((!settings || settings.pageSpiderSystemCalm !== false) && prefersCalm()); }
function webShow(on) { const b = $('#webboard'); if (b) b.classList.toggle('hidden', !on); if (!on) state.web = null; }
function webEvent(ev) {
  if (!ev || !ev.op || (settings && settings.crawlWeb === false)) return;
  if (!webView) {
    const cv = $('#web_canvas');
    if (!cv) return;
    webView = new WebView(cv, { most: Number(settings.crawlWebMost) || 150, calm: webCalm, onPick: webInfo,
      onOpen: (k) => { const u = k && (k.final || k.url); if (isWebUrl(u)) chrome.tabs.create({ url: u, active: true }).catch(() => {}); } });
  }
  if (ev.op === 'start') { webShow(true); $('#web_host').textContent = hostOf(ev.url); }
  webView.apply(ev);
  if (ev.op === 'start') webInfo(null);                                   // (after the start: it says how many readers)
  const W = webView.web;
  $('#web_sum').textContent = W.summary() + (W.status ? ` · ${W.status === 'DONE' ? 'finished' : W.status.toLowerCase()}` : '');
  showChanges($('#web_chg'), W);                                         // 6.3: what changed since the last read
  state.web = { host: W.host, status: W.status, counts: W.counts(), summary: W.summary(), since: W.since, changes: W.changeCounts(), changeLine: W.changeLine(), readers: W.readers || 1,
    slow: W.slowPages().length };                                     // (6.6.2: site health: pages drawn with the slow clock)
  webSeq++;
  R.emit('web', { ev, seq: webSeq });
  if (ev.op === 'start' || ev.op === 'end') debug('web', ev.op, { host: W.host, counts: W.counts() }, 2);
}
function webInfo(k) {
  const box = $('#web_info');
  if (!box) return;
  if (!k) { const n = webView ? webView.web.readers : 1; box.textContent = WEB_HELP + (n > 1 ? WEB_HELP_READERS(n) : ''); return; }
  box.textContent = knotWords(k, webView ? webView.web.since : '', { via: true, more: true });
}
function webSnapshot() { return { snap: webView && webView.web.list.length ? webView.web.snapshot() : null, seq: webSeq }; }

// ---------------------------------------------------------------- Spider at work (6.5)
// Every move Spider makes, drawn as it happens (lib/moves.js, lib/moves-draw.js): Spider in the middle,
// a thread to each place a move can go, a bead of light for each move. The words under it say the
// same (the picture's text twin), and clicking a station says what it is and its last move. SPHERE
// hears the same moves and draws a bigger one (the moves so far when it joins late). Settings, Look and
// feel: "Spider at work: a picture of every move" (on as Spider ships) and "Moves kept".
const movesLog = new MoveLog({ keep: () => Number(settings && settings.movesKeep) || 200 });
let movesView = null, movesPick = null;
const MOVES_HELP = 'Click a station, or Spider in the middle, to see what it is and its last move.';
function movesOn() { return !settings || settings.movesOn !== false; }
function movesShow(on) { const b = $('#moves'); if (b) b.classList.toggle('hidden', !on); }
// 6.5.5: Spider at work follows its switch; before the first task it shows Spider resting ("Resting: no task", a soft
// blue glow behind Spider, drawn once). SPHERE is told the switch, so its board does the same.
let movesRestOn = null;
function movesRest() {
  const on = movesOn();
  movesShow(on);
  if (on !== movesRestOn) { const told = movesRestOn !== null; movesRestOn = on; if (told) movesSend(); }
  if (!on || movesLog.list.length) return;
  const v = movesBoard();
  if (v && !v.film) v.draw();
  movesWords();
}
function movesBoard() {
  if (movesView) return movesView;
  const cv = $('#mv_canvas');
  if (!cv) return null;
  movesView = new MovesView(cv, { log: movesLog, calm: webCalm, onPick: (s) => {
    if (s === 'knot') { movesPick = null; movesInfo(); resume(); return; }          // 6.6.2: the Resume knot is Resume it
    movesPick = s; movesInfo();
  } });
  movesView.onFilm = () => { movesWords(); movesTicker(); };       // 6.5.1: the film of the last task
  movesLegend($('#mv_key'));
  return movesView;
}
// The log the picture shows now: the live one, or the film's while a film plays (6.5.1).
function movesShown() { return movesView ? movesView.log : movesLog; }
function movesInfo() {
  const box = $('#mv_info');
  if (!box) return;
  box.textContent = movesPick === null || movesPick === undefined ? MOVES_HELP : movesShown().explain(movesPick);
  // 6.5.5: at AI, the newest picture of an AI's page when its reader saw nothing, this task
  const id = movesPick === 'ai' && movesShown().sawPic ? movesShown().sawPic() : '';
  const im = id ? picImg(id, 'mvpic') : null;
  if (im) box.append(im);
}
// 6.5.1: the light (what Spider does now, for how long: never needs anything to move) and the film button.
function movesLight() {
  showLight($('#mv_light'), movesView ? movesView.light() : movesLog.light());
  const b = $('#mv_film');
  if (!b) return;
  const on = !!(movesView && movesView.film);
  b.disabled = !(on || (movesView && movesView.filmOk()));
  b.textContent = on ? '■ Stop the film' : '▶ Film';
  b.classList.toggle('on', on);
}
// The words under the picture, from the log it shows (the film's while one plays).
function movesWords() {
  const log = movesShown();
  $('#mv_sum').textContent = log.summary();
  showMoves($('#mv_list'), log, Math.max(1, Math.min(30, Number(settings.movesLines) || 6)));
  movesInfo();
  movesLight();
}
// A clock for the light while a task runs or a film plays: once a second it says the seconds again (words only:
// the picture is not redrawn), and while a task runs it tells SPHERE the panel is still here ("beat"), so SPHERE
// can say "Unknown" instead of "working" when the panel goes quiet (closed, asleep). Stops when neither runs.
let movesTimer = 0, movesBeatAt = 0, movesWorker = null;
const movesNeed = () => movesOn() && (movesLog.active || !!(movesView && movesView.film) || !!(movesLog.loop && !movesLog.loop.ended && engine && engine.looping));   // (6.5.3: between a Boba loop's runs the light keeps counting)
// The beat comes well within SPHERE's wait (Settings: "Seconds without a word ..."): a third of it, 1 to 5 s, on the
// once-a-second tick (every 5 s as Spider ships, every 2 s at the 5 s minimum).
const movesBeatEvery = () => Math.max(1000, Math.min(5000, (Number(settings.movesQuietSec) || 20) * 1000 / 3));
function movesTicker() {
  if (!movesNeed() || movesTimer) return;
  try {                                    // a worker's timer keeps time while this window is hidden (lib/tick-worker.js)
    movesWorker = movesWorker || new Worker('lib/tick-worker.js');
    movesWorker.onmessage = movesTick;
    movesWorker.postMessage('start');
    movesTimer = -1;
  } catch (e) { movesTimer = setInterval(movesTick, 1000); }
}
function movesTick() {
  movesLight();
  if (movesLog.active && Date.now() - movesBeatAt >= movesBeatEvery()) movesBeat();
  if (!movesNeed()) {
    if (movesTimer === -1) movesWorker.postMessage('stop'); else clearInterval(movesTimer);
    movesTimer = 0;
    movesLight();
  }
}
// The moves so far, to every SPHERE (it asked, or this panel has just opened and a cut-off task's moves are history).
function movesSend() {
  R.emit('moves', { list: movesLog.snapshot(80), total: movesLog.total, known: Object.fromEntries(movesLog.known), quiet: Number(settings.movesQuietSec) || 20, told: movesLog.told, on: movesOn(),
    cut: movesLog.cut });                                    // 6.6.2: a cut-off task offered again (grey, with its Resume knot)
}
// 6.6.2: who has this PC's mouse and keyboard, at every moment (lib/input.js; ideas 55, 56, 96, 515): the chip in the
// task card ("Yours", or "Spider #2"), a line while Spider has them or a step waits for them, SPHERE's card and
// "status" from afar. The line counts the seconds only while Spider has them.
let inputTick = 0, labInput = null;
function showInput(s = inputLock.state()) {
  state.input = { holder: s.holder ? { who: s.holder.who, what: s.holder.what, since: s.holder.since } : null, waiting: s.waiting.map((q) => q.who),
    history: s.history.slice(-10).map((h) => ({ who: h.who, what: h.what, how: h.how, took: h.took, gave: h.gave })) };
  const chip = $('#m_input'), line = $('#m_inputline');
  if (chip) {
    chip.textContent = '⌨ ' + inputChip(s);
    chip.className = 'inchip' + (s.holder ? ' held' : '');
    chip.title = inputWords(s);
  }
  if (line) {
    line.classList.toggle('hidden', !s.holder && !s.waiting.length);
    line.textContent = s.holder || s.waiting.length ? inputWords(s) : '';
  }
  if (s.holder && !inputTick) inputTick = setInterval(() => showInput(), 1000);
  if (!s.holder && inputTick) { clearInterval(inputTick); inputTick = 0; }
  R.emit('input', { held: !!s.holder, chip: inputChip(s), words: inputWords(s) });
}
inputLock.on((s) => showInput(s));
showInput();

// 6.6.2: the cut-off task on Spider at work (idea 321): its moves grey, the Resume knot where it stopped (clicked:
// Resume it). SPHERE draws it too. It goes when you resume or dismiss it, or another task starts.
function cutShow(cur) {
  movesLog.setCut(cur || null);
  const v = movesBoard();
  if (v && !v.film) v.draw();
  movesWords();
  movesSend();
}
function movesBeat() {
  movesBeatAt = Date.now();
  R.emit('beat', { total: movesLog.total, active: movesLog.active, quiet: Number(settings.movesQuietSec) || 20 });
}
// The clock's face: the schedules Spider has, a dot each (bright when one comes due).
async function movesKnow() {
  try {
    const ids = (await SC.loadSchedules()).filter((s) => s.enabled !== false).map((s) => s.id);
    movesLog.know('clock', ids);
    if (movesView && !movesView.film) movesView.draw();
    R.emit('moves-known', { known: Object.fromEntries(movesLog.known) });
  } catch (e) { /* no schedules yet */ }
}
// The film of the last task (the ▶ Film button; the self-test plays it fast).
function movesFilm(o = {}) {
  const v = movesBoard();
  if (o.stop) { if (v) v.filmStop(); movesWords(); return true; }
  const ok = v ? v.filmPlay(o) : false;
  movesWords(); movesTicker();
  return ok;
}
function movesState() {
  return Object.assign(movesView ? movesView.state() : { log: movesLog.state() }, { shown: !$('#moves').classList.contains('hidden'),
    lines: [...document.querySelectorAll('#mv_list li')].map((li) => li.textContent), info: $('#mv_info').textContent,
    light: $('#mv_light') ? $('#mv_light').textContent : '', lightKey: $('#mv_light') ? $('#mv_light').dataset.key || '' : '',
    film: movesView ? movesView.filmState() : { on: false }, filmOk: !!(movesView && movesView.filmOk()), stagesLine: movesLog.stagesLine(),
    ticker: movesTimer === -1 ? 'worker' : movesTimer ? 'timer' : 'off' });   // 6.5.1: what keeps the light's seconds (a worker keeps time hidden)
}
function onPulse(station, what) {
  if (!movesOn()) return;
  const v = movesBoard();
  if (v) v.pulse(station, what); else movesLog.pulse(station, what);
  R.emit('pulse', { station, what });
  debug('moves', 'pulse', { station }, 3);
}
// 6.5.5: Spider waits for the page to settle after a step: the board's Page shows it, and SPHERE's does too.
function onSettle(phase, o = {}) {
  if (!movesOn()) return;
  const v = movesBoard();
  const r = v ? v.settle(phase, o) : movesLog.settle(phase, o);
  R.emit('settle', { phase, cap: o.cap || 0, how: o.how || '', ms: o.ms == null ? null : o.ms });
  if (phase === 'end' && r && r.how !== 'stopped') debug('moves', 'settle', { ms: r.ms, how: r.how }, 3);
  if (phase === 'end' && movesPick === 'page') movesInfo();
}
function onMove(m) {
  if (!m || !movesOn()) return;
  const v = movesBoard();
  if (v) v.add(m); else movesLog.add(m);
  movesShow(true);
  state.moves = { total: movesLog.total, summary: movesLog.summary(), now: movesLog.now, gate: movesLog.gate, light: movesLog.light().word };   // (the owner's bay reads it)
  movesWords();
  movesTicker();
  R.emit('move', { m, total: movesLog.total });
  debug('moves', m.act, { station: m.station || 'spider', worker: m.worker || 0 }, 3);
}

// ---------------------------------------------------------------- the live wall (6.1)
// A small, live picture of each swarm worker's page under the swarm board, taken in turn while you
// look at the panel (Settings, Swarm: "Live pictures of each worker's page in the panel", on as
// Spider ships). Chrome takes at most two pictures a second, so Spider takes one at a time, at most
// one every 0.6 seconds, and each page again every few seconds ("Live pictures: a new one of each
// page every"). Only pages Spider may show (a web page, not on your "Never" list), and never by
// taking hold of a tab just for a picture: a worker behind another tab shows words instead. A new
// picture shows only when Spider took one; the pictures stay in this panel and are never kept.
const wall = { timer: null, at: new Map(), busy: false, sid: '', taken: 0, missed: 0, last: '', lastAt: 0, force: false };
const wallSettings = () => (engine && engine.settings) || settings || {};   // (the same object, but for "Prove it", which runs on the shipped rules)

function wallWanted() {
  // force: "Prove it on this PC" checks the wall even when the panel is behind another tab (the lab)
  return !!(wallSettings().liveWall !== false && engine && (engine.workers || []).length && (!document.hidden || wall.force));
}

function wallSoon(ms = 600) {
  if (wall.timer || !wallWanted()) return;
  wall.timer = setTimeout(() => { wall.timer = null; wallTick().catch((e) => debugError('wall', e)); }, ms);
}

// The board changed: a new swarm clears the wall; a finished one keeps its last pictures, dimmed.
function wallRows(rows) {
  const box = $('#sw_wall');
  if (!box) return;
  const sid = engine && engine.swarmRows && engine.swarmRows.length ? String(engine.tid || '') : '';
  const off = wallSettings().liveWall === false;
  if (!rows || !rows.length || off || (sid && sid !== wall.sid)) {
    box.replaceChildren();
    wall.at.clear();
    if (sid) wall.sid = sid;
  }
  box.classList.toggle('hidden', !rows || !rows.length || off || !box.children.length);
  for (const r of rows || []) {
    const fig = box.querySelector(`figure[data-n="${r.n}"]`);
    if (fig) fig.classList.toggle('ended', !!r.status);
  }
  wallSoon();
}

function wallTile(n) {
  const box = $('#sw_wall');
  let fig = box.querySelector(`figure[data-n="${n}"]`);
  if (fig) return fig;
  fig = el('figure', 'swtile');
  fig.dataset.n = String(n);
  const img = el('img');
  img.alt = `Worker #${n}'s page`;
  img.decoding = 'async';
  const cap = el('figcaption');
  fig.append(img, cap);
  fig.onclick = () => {                              // like its row: shows that worker's window
    const r = (state.swarm || []).find((x) => x.n === n);
    if (r && r.win != null) chrome.windows.update(r.win, { focused: true }).catch(() => {});
    if (r && r.tab != null) chrome.tabs.update(r.tab, { active: true }).catch(() => {});
  };
  const after = [...box.children].find((x) => Number(x.dataset.n) > n);
  box.insertBefore(fig, after || null);
  return fig;
}

async function wallTick() {
  if (!wallWanted() || wall.busy) return;
  const ws = wallSettings();
  const every = Math.max(1, Math.min(60, Number(ws.liveWallEvery) || 3)) * 1000;
  const now = Date.now();
  const age = (w) => now - (wall.at.get(w.worker.n) || 0);
  const due = (engine.workers || []).filter((w) => w.worker && age(w) >= every).sort((a, b) => age(b) - age(a))[0];
  if (due) {
    const n = due.worker.n;
    wall.busy = true;
    wall.at.set(n, now);
    const sid = wall.sid;
    try {
      const pic = await due.livePicture({ quality: 45, hold: false, wait: 2500 });
      // its task ended meanwhile: its last picture stays as it is (the board dims it), nothing missed
      if (!pic.ok && !due.busy) { wall.at.delete(n); return; }
      // switched off, or a new swarm, while the picture was on its way: it is not shown
      if (wallSettings().liveWall === false || wall.sid !== sid) return;
      const box = $('#sw_wall');
      const fig = wallTile(n);
      const row = (state.swarm || []).find((x) => x.n === n) || {};
      fig.style.setProperty('--c', (due.badge && due.badge.color) || row.color || '');
      const cap = fig.querySelector('figcaption');
      const badge = el('span', 'swn', String(n));
      if (pic.ok) {
        fig.querySelector('img').src = 'data:image/jpeg;base64,' + pic.b64;
        fig.dataset.shots = String((Number(fig.dataset.shots) || 0) + 1);
        fig.classList.remove('none');
        cap.replaceChildren(badge, document.createTextNode([pic.tid, pic.step ? 'step ' + pic.step : ''].filter(Boolean).join(' · ')));
        fig.title = `Worker #${n}: ${pic.title || pic.tid} (a picture from ${new Date().toTimeString().slice(0, 8)}). Click: show its window.`;
        if (!(ws.reduceMotion === true || prefersCalm())) { fig.classList.remove('fresh'); void fig.offsetWidth; fig.classList.add('fresh'); }
        wall.taken++;
        wall.last = `#${n} ${pic.how}`;
      } else {
        // no new picture: an older one shows grey (never passed off as live), with the reason
        fig.classList.add('none');
        cap.replaceChildren(badge, document.createTextNode(pic.why));
        fig.title = `Worker #${n}: no new picture just now (${pic.why}).${fig.dataset.shots ? ' The grey one is older.' : ''}`;
        wall.missed++;
        wall.last = `#${n} none: ${pic.why}`;
      }
      wall.lastAt = Date.now();
      box.classList.remove('hidden');
      debug('wall', pic.ok ? 'picture' : 'none', { n, how: pic.how || '', kb: pic.kb || 0, why: pic.ok ? '' : pic.why }, 3);
    } finally { wall.busy = false; wallSoon(600); }
    return;
  }
  wallSoon(600);
}

document.addEventListener('visibilitychange', () => wallSoon(150));

function wallState() {
  const box = $('#sw_wall');
  const figs = box ? [...box.querySelectorAll('figure')] : [];
  const pictured = figs.filter((f) => /^data:image\/jpeg;base64,./.test(f.querySelector('img').src || ''));
  return { tiles: figs.length, withPicture: pictured.length, liveNow: pictured.filter((f) => !f.classList.contains('none')).length,
    shots: figs.map((f) => Number(f.dataset.shots) || 0), shown: !!(box && !box.classList.contains('hidden')),
    taken: wall.taken, missed: wall.missed, last: wall.last, captions: figs.map((f) => f.querySelector('figcaption').textContent) };
}

// ---------------------------------------------------------------- settings
function plain(o) { return JSON.parse(JSON.stringify(o)); }

// autoAllow is no longer stored: it reads as "ordinary steps use the countdown".
function derived(s) {
  Object.defineProperty(s, 'autoAllow', { get() { return this.approveOrdinary === 'countdown'; }, enumerable: false, configurable: true });
  return s;
}

async function loadSettings() {
  const got = await chrome.storage.local.get(['settings', 'spiderMeta']);
  const mig = SET.migrate(got.settings || {}, got.spiderMeta || {});
  const r = SET.resolve(mig.stored);
  settings = derived(r.settings);
  meta = mig.meta;
  startNotes.push(...mig.notes, ...r.problems.map((p) => `Setting "${p.key}": ${p.why}.`));
  adapters = await loadAdapters(settings.adapterOverrides);
  settings.ais = settings.ais.filter((n) => adapters[n] && n !== 'boba');
  if (!settings.ais.length) settings.ais = DEFAULTS.ais.slice();
  SET.fitBrains(settings);
  lastSaved = JSON.stringify(plain(settings));
  await chrome.storage.local.set({ settings: plain(settings), spiderMeta: meta });
}

// A change made in this panel (your click here, or an automation hook). Every real
// change is written in silk as a KEEPER DECISION "SETTING ..." line, unless the
// caller writes its own line (quiet). Bad values are refused and said, never guessed.
async function saveSettings(patch, opts = {}) {
  const r = SET.applyPatch(settings, patch || {});
  if (r.errors.length) {
    const msg = r.errors.map((e) => e.error).join('; ');
    log('✎', 'Not saved: ' + msg);
    if (opts.strict) throw new Error(msg);
  }
  settings = derived(r.settings);
  lastSaved = JSON.stringify(plain(settings));
  ownWrites.add(lastSaved);
  await chrome.storage.local.set({ settings: plain(settings) });
  await applySettings();
  await followRemoteLock(r.changes);
  if (!opts.quiet && r.changes.length) await noteSettingChanges(r.changes, opts.where || 'panel');
  return r;
}

async function noteSettingChanges(changes, where) {
  for (const c of changes) {
    debug('settings', 'change', { key: c.key, from: SET.show(c.key, c.from), to: SET.show(c.key, c.to), where }, 1);
    try { if (silk && silk.writable()) await silk.append('KEEPER', 'DECISION', `SETTING ${c.key}: ${SET.show(c.key, c.from)} -> ${SET.show(c.key, c.to)} (${where})`); } catch (e) { /* silk locked */ }
  }
}

// The SPHERE website sees Spider's state word, step and route only while you
// allow it (Settings, Connected apps), and the task and next step only with a second
// yes there. Switched off, what it was told is taken back.
function syncSphere() {
  if (!settings) return;
  if (settings.sphereSiteState === true) { if (engine) engine.shareSphere(true); }
  else chrome.storage.local.remove('sphereLive').catch(() => {});
}

// Make every part of Spider follow the current settings.
async function applySettings() {
  adapters = await loadAdapters(settings.adapterOverrides);
  if (engine) { engine.settings = settings; engine.adapters = adapters; }
  syncSphere();
  configureDebug(settings);
  helper.trace = settings.traceHelper === true;
  if (silk) { silk.setTamperRule(settings.tamperLock); silk.setCheckRule(settings.ledgerCheck !== false); }
  setOwnPagesAllowed(settings.ownPages === true);
  G.setKeep(settings.guessKeep);
  syncHelperIds().catch(() => {});
  applyLook();
  if ($('#brain')) fillSelectors();
  if (remote) remote.poke();             // remote control follows its switches at once (lib/remote.js)
  wallRows(state.swarm || []);           // the live wall too (6.1): off clears it at once, on starts again
  if (typeof movesRest === 'function') movesRest();       // 6.5: Spider at work follows its switch at once (6.5.5: resting before the first task)
  if (settings.crawlWeb === false) {                   // Spider's web (6.2): off hides it at once, here and on SPHERE
    webShow(false);
    if (webView && webView.web.list.length) { webView.clear(); R.emit('web', { snap: null, seq: ++webSeq }); }
  }
  if (document.querySelector('#autoallow')) showAuto();
  if ($('#project') && document.activeElement !== $('#project')) $('#project').value = settings.project || '';
  if ($('#loopruns') && document.activeElement !== $('#loopruns')) $('#loopruns').value = settings.loopRuns;
  if ($('#crawlpages') && document.activeElement !== $('#crawlpages')) $('#crawlpages').value = settings.crawlPages;   // Settings, Research: the starting number
  if ($('#bobaurl') && document.activeElement !== $('#bobaurl')) $('#bobaurl').value = settings.bobaUrl || '';
  showProtections();
  if (desk) {
    desk.beatSoon();          // the note on your desktop shows the brain you chose
    desk.config().catch(() => {});
    if (settings.desktop === false && desk.connected) { desk.stopBeating(); await desk.send({ t: 'hide' }); desk.connected = false; }
    else if (settings.desktop !== false && wasDesktop === false && !desk.connected && helper.ready) await openDesktop(true);   // switched back on
  }
  wasDesktop = settings.desktop;
}

// Text size, less motion, theme.
function applyLook() {
  const scale = (Number(settings.textSize) || 100) / 100;
  document.documentElement.style.setProperty('--scale', String(scale));
  document.documentElement.style.fontSize = `${Math.round(14 * scale)}px`;
  document.body.classList.toggle('calm', settings.reduceMotion === true);
  applyTheme(settings.theme);
  if (emblem) emblem.kick();           // the emblem follows the theme and Calm
}

// The bar that says when protections are loosened, and the PRACTICE / STEP badges.
function showProtections() {
  const bar = $('#protbar');
  if (!bar) return;
  $('#practicebadge').classList.toggle('hidden', !settings.practiceMode);
  $('#stepbadge').classList.toggle('hidden', !settings.stepMode);
  const loose = SET.loosened(settings).filter((x) => x.risk !== 'info');
  if (!loose.length || settings.showProtectionBar === false) { bar.classList.add('hidden'); bar.replaceChildren(); return; }
  const danger = loose.some((x) => x.risk === 'danger');
  bar.className = 'protbar ' + (danger ? 'danger' : 'caution');
  const t = document.createElement('span');
  t.className = 'prottxt';
  t.textContent = `${loose.length} protection${loose.length === 1 ? ' is' : 's are'} loosened: ` +
    loose.slice(0, 3).map((x) => `${x.label} (${x.value})`).join('; ') + (loose.length > 3 ? `; and ${loose.length - 3} more` : '');
  const b = document.createElement('button'); b.className = 'small'; b.textContent = 'Review';
  b.onclick = () => openSettingsPage('#protections');
  bar.replaceChildren(t, b);
}

async function openSettingsPage(hash = '') {
  return openOwnPage('settings.html' + hash);
}
// 6.6: what needs work on this PC, in one line, and MILLENNIUM filtered to it (each piece with its next repair)
// 6.6.2: the names SPHERE draws that a sentence can ask about (the big lists load only when a sentence asks)
async function sphereNames() {
  const names = ['Spider', 'Caveman Focus', settings.project || '', 'Browser', 'Python', 'Desktop', 'AI brains', 'Boba', 'Tools', 'Skills', 'Schedules', 'MILLENNIUM', 'Silk ledger'];
  try {
    const [os, cl] = await Promise.all([import('./lib/one-spider.js'), import('./lib/checklist.js')]);
    names.push(...os.PARTS.map((p) => p.word));
    for (const q of cl.REQS) names.push(q.id, q.title);
    names.push(...Object.keys(cl.SOURCES || {}));
  } catch (e) { debugError('panel', e, { part: 'sphere names' }); }
  try { names.push(...Object.values(await R.loadTools()).map((t) => t.name)); } catch (e) { /* no tools yet */ }
  try { names.push(...Object.values(await SK.loadSkills()).map((k) => k.name)); } catch (e) { /* no skills yet */ }
  try { names.push(...(await SC.loadSchedules()).map((x) => x.name)); } catch (e) { /* no schedules yet */ }
  return names.filter(Boolean);
}

async function needsWorkAnswer() {
  const envs = await ST.environments();
  let mine = '';
  try { mine = R.envFrom(helper.info, settings.labRun).id; } catch (e) { /* no helper yet */ }
  const e = envs.find((x) => x.env.id === mine) || envs.find((x) => !x.env.lab) || envs[0];
  const words = ST.needsWorkWords(board(e ? e.records : []), e ? e.env.label : 'this PC (no test recorded here yet)');
  log('🧩', `${words} MILLENNIUM shows every one, each with its next repair.`);
  state.needsWork = { at: Date.now(), env: e ? e.env.id : '', words };
  await openOwnPage('millennium.html#needs-work');
  return words;
}

async function openOwnPage(page) {
  const url = chrome.runtime.getURL(page);
  const base = chrome.runtime.getURL(page.split('#')[0]);
  const [open] = (await chrome.tabs.query({})).filter((t) => (t.url || '').startsWith(base));
  if (open) { await chrome.tabs.update(open.id, { active: true, url }); await chrome.windows.update(open.windowId, { focused: true }).catch(() => {}); return open; }
  return chrome.tabs.create({ url, active: true });
}

// Settings changed somewhere else (the Settings page, an import): follow them.
chrome.storage.onChanged.addListener(async (ch, area) => {
  if (area !== 'local' || !ch.settings || !ch.settings.newValue || !settings) return;
  const raw = JSON.stringify(ch.settings.newValue);
  if (ownWrites.has(raw)) { ownWrites.delete(raw); return; }   // our own write coming back
  if (raw === lastSaved) return;
  const r = SET.resolve(ch.settings.newValue);
  const changes = SET.diff(settings, r.settings);
  settings = derived(r.settings);
  lastSaved = JSON.stringify(plain(settings));
  await applySettings();
  await followRemoteLock(changes);
  if (changes.length) log('⚙', `Settings changed outside the panel (Settings or Debug page): ${changes.slice(0, 4).map((c) => SET.def(c.key).label).join('; ')}${changes.length > 4 ? ` and ${changes.length - 4} more` : ''}.`);
});

function fillSelectors() {
  const label = (n) => (adapters[n] && adapters[n].label) || n;
  const opts = (names, sel) => names.map((n) => new Option(label(n), n, false, n === sel));
  const built = (names, sel) => { const g = document.createElement('optgroup'); g.label = 'Built into Spider'; g.append(...opts(names, sel)); return g; };
  // the website AIs you ticked, then the brains built into Spider (6.0): a local AI on this PC,
  // and Spider's own brain (plain steps only, so it plans tasks but answers no questions)
  const p = brainChoices(adapters, settings.ais, 'plan');
  $('#brain').replaceChildren(...opts(p.web, settings.brain), built(p.built, settings.brain));
  const j = brainChoices(adapters, settings.ais, 'judge');
  $('#judge').replaceChildren(new Option('nobody', ''), ...opts(j.web, settings.judge), built(j.built, settings.judge));
  const pick = $('#aipick');
  pick.replaceChildren(...j.web.concat(j.built).map((n) => {
    const l = document.createElement('label');
    const c = document.createElement('input'); c.type = 'checkbox'; c.value = n; c.checked = !adapters[n].builtin;   // a local AI only when you tick it
    l.append(c, document.createTextNode(label(n)));
    return l;
  }));
}

function chosenAIs() {
  return [...document.querySelectorAll('#aipick input:checked')].map((c) => c.value);
}

// ---------------------------------------------------------------- silk status
function showSilk() {
  const s = $('#silkstat');
  if (silk.broken) {
    s.className = 'silkstat bad';
    s.textContent = 'Silk ' + silk.broken;
    $('#silkbad').textContent = silk.broken.startsWith('UNAVAILABLE:')
      ? 'Silk storage is unavailable. Stop the current task, re-verify Silk in the ledger inspector, and review interrupted actions before starting again. Do not clear browser data.'
      : (silk.lockedByTamper()
        ? 'Spider\'s silk ledger is damaged, so Spider will not act. Click "Save silk" to keep a copy, and look at it before using Spider again. (Settings, Protections: "If the ledger has been tampered with".)'
        : 'Spider\'s silk ledger is damaged. Your setting lets Spider keep working; new entries carry on after the last one, and the break stays visible.');
    $('#silkbad').classList.toggle('hidden', !silk.broken.startsWith('UNAVAILABLE:') && settings.tamperLock === 'off');
  } else {
    s.className = 'silkstat ' + (silk.unchecked || silk.missed ? 'warn' : 'ok');
    s.textContent = `Silk: ${silk.count} entries, ` + (silk.unchecked ? 'not checked (your setting)' : 'chain intact') +
      (silk.missed ? ` · ${silk.missed} step(s) not written down (storage failed; your setting kept Spider working)` : '');
    $('#silkbad').classList.add('hidden');
  }
}

// ---------------------------------------------------------------- picking the tab to work in
// 1. The page the task names (its address, or SPHERE / LEGO), in ANY window:
//    the tab that already shows it, or a new tab for a Spider page.
// 2. The tab you are looking at, if Spider can work there.
// 3. The website tab you used last. 4. A new search page.
// Never the brain window or the brain tab: those belong to the AI.
async function workTab(task) {
  const brain = engine.brainState || {};
  const ok = (t) => t && workable(t.url) && t.windowId !== brain.win && t.id !== brain.tab;
  const recent = (a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0);
  const want = pageInTask(task);
  if (want && workable(want)) {
    const open = (await chrome.tabs.query({})).filter((t) => ok(t) && sameUrl(t.url, want)).sort(recent);
    if (open[0]) {
      await chrome.windows.update(open[0].windowId, { focused: true }).catch(() => {});
      return chrome.tabs.update(open[0].id, { active: true });
    }
    if (spiderPage(want)) return chrome.tabs.create({ url: want, active: true });
  } else if (want && /^chrome-extension:/i.test(want)) {
    log('ℹ', 'Spider can work in its own SPHERE and LEGO pages, but not in that extension page. Working in a website tab instead.');
  }
  const here = await lookingAt();
  if (here) return here;
  // (6.6.1: says what it saw, so a search page opened when you expected your tab can be explained)
  const all = await chrome.tabs.query({}).catch(() => []);
  const web = all.filter((t) => isWebUrl(t.url));
  const saw = !web.length ? `${all.length} tab${all.length === 1 ? '' : 's'} open, none of them a website`
    : `${web.length} website tab${web.length === 1 ? '' : 's'}, only in Spider's own AI window`;
  log('ℹ', `No website tab was open (${saw}), so Spider opened a search page (DuckDuckGo) to start from.`);
  return chrome.tabs.create({ url: 'https://duckduckgo.com/', active: true });
}

// The page you are looking at: the active tab of the window you used last, but never Spider's own
// AI window (its chats, the swarm's too); if that is where you were, the website tab you used last.
// Go and the swarm both start a task that names no page here. (6.0: the swarm took the AI window's
// chat page when that window was the last one used; the full lab run found it.)
async function lookingAt() {
  const brain = engine.brainState || {};
  const ok = (t) => t && workable(t.url) && t.windowId !== brain.win && t.id !== brain.tab;
  const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (ok(active)) return active;
  const recent = (a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0);
  return (await chrome.tabs.query({})).filter((t) => ok(t) && isWebUrl(t.url)).sort(recent)[0] || null;
}

// ---------------------------------------------------------------- modes and Go
// The quick switch shows what "Ordinary steps" really is in Settings:
// the countdown, or "just do it" (set on the Settings page).
function showAuto() {
  const v = settings.approveOrdinary;
  const lbl = $('#autolabel');
  $('#autoallow').checked = v === 'countdown' || v === 'auto';
  if (v === 'auto') lbl.replaceChildren(document.createTextNode('Ordinary steps go ahead without asking (Settings)'));
  else {
    const n = document.createElement('span'); n.id = 'autosecs'; n.textContent = settings.autoSecs;
    lbl.replaceChildren(document.createTextNode('Auto-allow after '), n, document.createTextNode('s'));
  }
  $('#autobadge').classList.toggle('hidden', !(v === 'countdown' || v === 'auto'));
  $('#autobadge').title = v === 'auto' ? 'Ordinary steps go ahead without asking' : 'Auto-allow is on';
  if ($('#hint')) $('#hint').textContent = hintFor(mode);
}

function applyTheme(theme) {
  const light = theme === 'light';
  document.body.classList.toggle('light', light);
  const btn = $('#themebtn');
  if (btn) {
    btn.textContent = light ? '☾' : '☀';
    btn.title = light ? 'Switch to dark Caveman Focus theme' : 'Switch to light theme';
  }
}

async function renderRecent() {
  const box = $('#recentrow');
  if (!box) return;
  const items = (await R.loadTaskHistory()).filter((x) => x.mode === mode).slice(0, 4);
  box.classList.toggle('hidden', !items.length);
  box.replaceChildren(...items.map((x) => {
    const b = el('button', 'recentchip', x.text);
    b.title = 'Click to reuse: ' + x.text;
    b.onclick = () => { $('#task').value = x.text; $('#task').focus(); };
    return b;
  }));
}

// Searches can overlap (typing, the Evidence button): only the newest one draws, and the
// list says which search its rows answer (data-query), dimmed while a newer one runs.
let silkAsk = 0;
async function renderSilkSheet() {
  const box = $('#silklist');
  const v = $('#silkverifytxt');
  v.className = 'silkverify ' + (silk.broken ? 'bad' : 'ok');
  v.textContent = silk.broken || `${silk.unchecked ? 'Not checked (Settings, Security checks)' : 'Chain intact'} · ${silk.count} entries · head ${silk.last.slice(0, 12)}…`;
  const query = $('#silkfind').value, kind = $('#silkkind').value, ask = ++silkAsk;
  box.setAttribute('aria-busy', 'true');
  const rows = await silk.search({ query, kind, limit: 150 });
  if (ask !== silkAsk) return;
  box.removeAttribute('aria-busy');
  box.dataset.query = query;
  box.dataset.kind = kind;
  if (!rows.length) { box.replaceChildren(el('p', 'small', 'No matching silk entries.')); return; }
  box.replaceChildren(...rows.map((e) => {
    const d = el('div', 'silkrow');
    const h = el('div', 'sh');
    h.append(el('b', '', `#${e.seq}`), el('span', 'sk sk-' + e.kind, e.kind), el('span', '', e.actor),
      el('span', '', e.timestamp.slice(0, 19).replace('T', ' ')), el('span', 'shash', e.hash.slice(0, 10)));
    d.append(h, el('div', 'ss', e.summary));
    return d;
  }));
}

// The hint under the task box describes the rules as Spider ships; when your
// settings change them, it says so (nothing pretends).
// Every step kind set to "Just do it" (the Fully autonomous preset, or your own choice).
function allAuto(s) {
  return !!s && ['approveOrdinary', 'approveSend', 'approveMoney', 'approveDelete', 'approveAgree', 'approveKeys', 'approvePython', 'approveApps']
    .every((k) => s[k] === 'auto');
}

function hintFor(m) {
  const loose = settings ? SET.loosened(settings).filter((x) => x.risk !== 'info') : [];
  let h = HINTS[m] || '';
  if ((m === 'do' || m === 'loop') && allAuto(settings)) {
    h += ' Your settings let every step happen without asking you' + (settings.secretsTyping === 'auto' ? ', including typing the secrets your task gives it.' : '.');
  } else if (m === 'do' || m === 'loop') {
    h += m === 'do' ? ' As Spider ships, it asks you before every click or typing, risky steps (send, buy, delete, log in) always ask, and it never types passwords.'
      : ' Tasks start without asking you. As Spider ships, risky steps (send, buy, delete, post, log in) still wait for your click, and Spider never types passwords. Turn on Auto-allow for hands-free ordinary steps.';
    if (loose.length) h += ` Your Settings change ${loose.length} of these rules (see the bar above).`;
  }
  if (m === 'loop' && settings && settings.loopAskTask) h += ' You asked to approve each task Boba hands over.';
  if (settings && settings.practiceMode) h += ' Practice mode is on: nothing is done for real.';
  return h;
}

function setMode(m) {
  mode = m;
  for (const b of document.querySelectorAll('#modes button')) b.classList.toggle('on', b.dataset.mode === m);
  $('#hint').textContent = hintFor(m);
  $('#task').placeholder = PLACEHOLDERS[m];
  $('#brainrow').classList.toggle('hidden', !(m === 'do' || m === 'loop' || m === 'tools' || m === 'swarm'));
  $('#looprow').classList.toggle('hidden', m !== 'loop');
  $('#go').textContent = m === 'loop' ? 'Start work loop' : 'Go';
  $('#aipick').classList.toggle('hidden', !(m === 'ask' || m === 'research'));
  $('#judgerow').classList.toggle('hidden', !(m === 'ask' || m === 'research'));
  $('#pagesrow').classList.toggle('hidden', m !== 'crawl');
  $('#projrow').classList.toggle('hidden', !(m === 'do' || m === 'loop' || m === 'tools' || m === 'swarm'));
  $('#task').rows = m === 'swarm' ? 6 : 3;
  renderRecent();
}

async function go(opts = {}) {
  const from = opts && opts.from ? opts.from : '';            // '' (this panel), or a remote channel (lib/remote.js)
  const text = $('#task').value.trim();
  if (!text && mode !== 'loop') { $('#task').focus(); log('✎', 'Type what you want first.'); return; }
  if (engine.busy || engine.looping || selftesting) return;
  // 6.6: "Spider, which parts of you aren't working?" is about Spider itself: answered here, never sent as a task
  if (!from && ST.isNeedsWorkAsk(text)) { await needsWorkAnswer(); return; }
  // 6.6.2: "Show me everything connected to Caveman Focus" is about SPHERE's map: it opens SPHERE on that thing. Only
  // for a name SPHERE has (a project, a part of Spider or of Caveman Focus, a requirement, a document, a tool...);
  // anything else is a task as before
  if (!from && (mode === 'do' || mode === 'ask') && KD.looksConnected(text)) {
    const name = KD.connectedAsk(text, await sphereNames());
    if (name) {
      openView('sphere.html#focus=' + encodeURIComponent(name));
      log('◎', `SPHERE opens on ${name}: everything connected to it is bright, the rest fades back. Click a line between two things to see why they are linked.`);
      return;
    }
  }
  if (!silk.writable()) { showSilk(); return; }
  if (silk.broken) log('⚠', 'The silk ledger was changed by someone: Spider keeps working because of your setting (Settings, Protections). ' + silk.broken);
  $('#result').className = 'hidden';
  state.result = null;
  if (mode !== 'crawl') webShow(false);                       // Spider's web belongs to the read it drew
  setStatus('Starting', 'work');
  if (text) R.addTaskHistory(mode, text).then(renderRecent).catch(() => {});
  try {
    if (mode === 'do') {
      await saveSettings({ brain: $('#brain').value || settings.brain, project: $('#project').value.trim() || settings.project });
      const tab = from && settings.remoteHere !== true ? await remoteTab(text) : await workTab(text);   // Settings, Remote control
      log('▶', `${from ? 'Task from ' + (RM.CHANNELS[from] || from) : 'Task'}: ${text}`);
      log('🗂', `Working in: ${tab.title || tab.url || tab.pendingUrl || 'a new tab'}`);
      await engine.runAgent(text, tab.id, { project: settings.project, from: from || undefined });
    } else if (mode === 'swarm') {
      await saveSettings({ brain: $('#brain').value || settings.brain, project: $('#project').value.trim() || settings.project });
      const lines = swarmTasks(text, 1000);
      const max = Number(settings.swarmTasks) || 12;
      if (lines.length > max) log('ℹ', `Only the first ${max} tasks run in one swarm (Settings, Swarm: "Tasks in one swarm"); ${lines.length - max} were left out.`);
      // the page you are looking at, found the way Go finds it (from afar: none, so nothing you left
      // open is used, unless Settings, Remote control, "Tasks from afar may use the tab you left open" is on)
      const here = !from || settings.remoteHere === true ? await lookingAt() : null;
      const start = here && isWebUrl(here.url) ? here.url : '';
      const list = lines.slice(0, max).map((t) => {
        const want = pageInTask(t);                 // the page the task names, else the page you are looking at
        return { task: t, url: want && (isWebUrl(want) || spiderPage(want)) ? want : start };
      });
      log('▶', `Swarm: ${list.length} task${list.length === 1 ? '' : 's'}`);
      await engine.runSwarm(list, { project: settings.project, brain: $('#brain').value || settings.brain });
    } else if (mode === 'ask' || mode === 'research') {
      const ais = chosenAIs();
      if (!ais.length) { log('✎', 'Tick at least one AI.'); setStatus('Idle'); return; }
      const judge = $('#judge').value || '';
      log('▶', `${mode === 'ask' ? 'Question' : 'Research'}: ${text}`);
      const how = { from: from ? 'remote:' + from : 'panel' };                  // 6.5.1: where the task came from (its picture counts only what started it)
      const r = mode === 'ask' ? await engine.askAll(text, ais, judge, how) : await engine.research(text, ais, judge, how);
      if (r.status === 'CANCELLED') { log('↷', 'Cancelled.'); setStatus('Idle'); }
    } else if (mode === 'loop') {
      const bobaUrl = $('#bobaurl').value.trim();
      const project = $('#project').value.trim() || 'my project';
      const runs = Math.max(1, Math.min(SET.def('loopRuns').max, +$('#loopruns').value || 10));      // as many as Settings allows
      if (!isWebUrl(bobaUrl)) { log('✎', 'Paste your Boba chat address first, or open it in a tab and click "Use my open Boba tab".'); setStatus('Idle'); return; }
      await saveSettings({ bobaUrl, project, loopRuns: runs, brain: $('#brain').value || settings.brain });
      log('▶', `Work loop on ${project}: Boba dispatches, ${engine.label(settings.brain)} is the brain, up to ${runs} runs.`);
      await engine.runLoop({ bobaUrl, project, note: text, runs, pause: settings.loopPause });
    } else if (mode === 'tools') {
      await saveSettings({ brain: $('#brain').value || settings.brain });
      const words = text.replace(/[^\w\s+#.-]/g, ' ').split(/\s+/).filter((w) => w.length > 2).slice(0, 6).join(' ');
      const start = 'https://github.com/search?q=' + encodeURIComponent(words || text) + '&type=repositories';
      const tab = await chrome.tabs.create({ url: 'about:blank', active: true });
      log('▶', `Find a tool for: ${text}`);
      const r = await engine.runAgent(toolsTask(text), tab.id, { startUrl: start, project: settings.project });
      const tid = engine.tid;
      const found = Object.values(await R.loadTools()).filter((t) => (t.missions || []).includes(tid) && /github\.com/i.test(t.source || ''));
      if (r.status === 'DONE' && found.length) {
        await R.addEvidence(R.envFrom(helper.info, settings.labRun), [{ block: 'TL-GITHUB', test: 'find tools', pass: true,
          detail: `${tid}: recorded ${found.map((t) => t.name).join(', ')} from GitHub` }]);
      }
    } else if (mode === 'crawl') {
      let url = text;
      if (!isWebUrl(url)) url = 'https://' + url.replace(/^\/+/, '');
      log('▶', `Read the site: ${url}`);
      const find = String($('#crawlfind').value || '').trim();             // 6.5.4: Look for (optional)
      const r = await engine.crawl(url, Math.max(1, Math.min(SET.def('crawlPages').max, +$('#crawlpages').value || 20)), { from: from ? 'remote:' + from : 'panel', find });
      if (r.status === 'CANCELLED') { log('↷', 'Cancelled.'); setStatus('Idle'); }
    }
  } catch (e) {
    log('✗', String(e.message || e));
    ui.result({ title: 'Spider hit a problem', text: String(e.message || e) });
    setStatus('Problem', 'error');
  }
  $('#go').disabled = false;
}

function toolsTask(goal) {
  return `Find software (a GitHub tool, a Python package or an AI skill) that can help with: ${goal}
1. If THINGS SPIDER ALREADY KNOWS lists one that fits, say so and finish.
2. Otherwise use the GitHub search that is open, open the 2 or 3 most promising results, and read their README or SKILL.md.
3. For each good candidate, record it with remember_tool: name, source (its GitHub address), purpose, type, invocation (how it is run), requirements (Python modules and programs it needs) and a short procedure.
4. Then use check_tool on each one you recorded.
Do not install, download or run anything. Finish with done: which one fits best and why, and what it would still need.`;
}

// ---------------------------------------------------------------- the helper, the views, the self-test
// Settings, Security checks: other extensions that may use the helper. The
// helper writes them into its browser registration (they count from its next start).
let helperIdsSent = null;
async function syncHelperIds() {
  if (!helper || !helper.ready || !settings) return;
  const want = JSON.stringify(settings.helperExtraIds || []);
  if (want === helperIdsSent) return;
  helperIdsSent = want;
  try {
    const r = await helper.call('helper.allow', { extra: settings.helperExtraIds || [] }, 10000);
    if (r && r.changed) {
      log('🔑', `The helper now lets ${r.allowed.length} extension(s) start it (Settings, Security checks). This counts from the helper's next start.`);
      await silk.append('KEEPER', 'DECISION', `HELPER ALLOWED ${r.allowed.length} extension(s): ${r.allowed.join(', ')}`).catch(() => {});
    }
  } catch (e) {
    helperIdsSent = null;
    if ((settings.helperExtraIds || []).length) log('ℹ', 'The helper could not update its list of allowed extensions: ' + String(e.message || e));
  }
}

function showHelper() {
  if (helper.ready) syncHelperIds().catch(() => {});
  const s = $('#helperstat');
  s.textContent = helper.summary();
  s.className = 'silkstat ' + (helper.ready ? 'ok' : (helper.state === 'unknown' ? '' : 'bad'));
  $('#helpertxt').textContent = helper.ready
    ? `Ready: helper ${helper.info.version}, Python ${helper.info.python}. Workspace: ${helper.info.workspace}. Desktop: ${helper.info.desktop ? 'on' : 'off (' + (helper.info.desktop_why || '') + ')'}.` +
      ` Spider Desktop (the note on your screen): ${desk && desk.connected ? 'connected' : (helper.info.desknote ? 'not connected' : 'not available (this Python has no tkinter)')}.`
    : (helper.error || 'Checking...');
  $('#helpersteps').classList.toggle('hidden', helper.ready);
  $('#helpercmd').textContent = helper.installCommand();
}

function openView(page) {
  chrome.tabs.create({ url: chrome.runtime.getURL(page) });
}

async function proveIt(opts = {}) {
  if (engine.busy || engine.looping || selftesting) return null;
  // 6.6.1: proving some pieces again (MILLENNIUM's "Prove this piece again"): only their checks, and what those need
  const part = opts.blocks || opts.checks ? planFor({ blocks: opts.blocks, checks: opts.checks }) : null;
  if (part && !part.only.length) { ui.result({ title: 'Nothing to prove again', text: `No Prove it check covers ${[].concat(opts.blocks || opts.checks).join(', ')}.` }); return null; }
  if (part) opts = Object.assign({}, opts, { only: part.only });
  // a request may name what it proves (the Proof page: "P03, Thought/status bubble"); else the pieces' IDs
  const what = !part ? '' : opts.label ? String(opts.label).slice(0, 80) : opts.blocks ? [].concat(opts.blocks).join(', ') : '';
  const ok = opts.skipPlan ? true : part ? await ui.plan(what ? `Prove ${what} again` : `Prove ${part.only.length} checks again`, [
    planWords(part),
    'Opens test pages that the helper serves on this PC only (127.0.0.1)',
    'Adds to MILLENNIUM: each piece keeps its newest result, and every piece not tested now keeps the one it has',
  ]) : await ui.plan('Prove it on this PC', [
    'Opens test pages that the helper serves on this PC only (127.0.0.1)',
    'Tests reading, clicking, typing, keys, scrolling, new tabs and the approval card (the test page tries to press it by itself)',
    'Runs a whole task and a work loop with a test AI (nothing goes to your real AIs or Boba)',
    'Tests Python: running, output, errors, files, time limit, saving scripts; tool records; the silk ledger',
    'Tests skills: adding one, using one, learning a task and replaying it; screenshots for the AI; a schedule, a page watch, a notification and the problem report',
    'A few steps need your click on Allow. On Windows, two small test windows check the mouse, keyboard and window controls (you can skip them)',
    'Takes about 4 minutes. Results go into MILLENNIUM, marked as this PC',
  ]);
  if (!ok) return null;
  selftesting = true;
  engine.selftesting = true;
  $('#go').disabled = true;
  log('🧪', 'Self-test started.');
  try {
    const t = new SelfTest({ engine, helper, ui, settings, hooks: { runSchedule, makeReport, notes: () => state.notes || [], remote: (text, ch) => runRemote(text, ch), whoAmI,
      wall: { force: (on) => { wall.force = !!on; if (on) wallSoon(100); }, state: wallState }, web: () => webView, lastFile: () => (lastFile ? lastFile.text : ''), moves: movesState, movesList: (n) => movesLog.snapshot(n), movesFilm } });
    const r = await t.run({ interactive: opts.interactive !== false, desktop: opts.desktop !== false, only: opts.only || null });
    const bad = r.records.filter((x) => x.pass === false);
    const mine = !what ? [] : opts.blocks ? r.records.filter((x) => [].concat(opts.blocks).includes(x.block)) : r.records.filter((x) => [].concat(opts.checks || []).includes(x.test));
    const said = mine.map((x) => `${opts.blocks ? x.block : `${x.block} (check "${x.test}")`} ${x.pass === true ? 'passed' : x.pass === false ? 'failed' : 'was not run'}`).join(', ');
    ui.result({ title: what ? `Proved ${what} again` : 'Self-test finished', text: `${r.env.label}\n${said ? said + '. All: ' : ''}${r.passed} passed, ${r.failed} failed, ${r.open} not run, in ${r.seconds}s.` +
      (bad.length ? '\n\nFailed:\n' + bad.map((x) => `${x.block}: ${x.detail}`).join('\n') : '') + '\n\nOpen MILLENNIUM to see every piece.' });
    setStatus(r.failed ? 'Self-test: problems' : 'Self-test passed', r.failed ? 'error' : 'idle');
    return r;
  } catch (e) {
    ui.result({ title: 'Self-test could not run', text: String(e.message || e) });
    setStatus('Problem', 'error');
    return { error: String(e.message || e) };
  } finally {
    selftesting = false;
    engine.selftesting = false;
    $('#go').disabled = false;
  }
}

// A task that was cut off (browser or panel closed) can carry on.
async function offerResume(cut) {
  const cur = await R.loadCurrent();
  if (!cur || !cut.includes(cur.tid)) return;   // another panel may still be working
  $('#resumetxt').textContent = `${cur.tid} was cut off${cur.steps.length ? ` after ${cur.steps.length} step(s)` : ''}: "${cur.task.slice(0, 160)}"` +
    (cur.source ? ` (from ${cur.source}${cur.loop ? ' loop ' + cur.loop : ''})` : '');
  $('#resume').classList.remove('hidden');
  state.resume = { tid: cur.tid, task: cur.task };
  cutShow(cur);
}

async function resume() {
  const offered = state.resume?.tid;
  if (!offered || engine.busy || engine.looping) return;
  state.resume = null;
  const cur = await R.loadCurrent();
  $('#resume').classList.add('hidden');
  cutShow(null);
  if (cur?.tid !== offered) { log('ℹ', `${offered} can no longer be resumed: ${cur ? `another task (${cur.tid}) was saved since` : 'it is no longer saved'}.`); return; }
  if (engine.busy || engine.looping) return;
  let tab = null;
  if (cur.url && workable(cur.url)) tab = await chrome.tabs.create({ url: cur.url, active: true });
  else tab = await workTab(cur.task);
  log('▶', `Resuming ${cur.tid}: ${cur.task}`);
  await R.clearCurrent(cur.tid);
  try {
    await engine.runAgent(cur.task, tab.id, { resume: { tid: cur.tid, steps: cur.steps || [] }, source: cur.source || '' });
  } catch (e) { log('✗', String(e.message || e)); }
}


// ---------------------------------------------------------------- notifications
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function away() { return settings.notifyWhen === 'always' || !document.hasFocus() || document.hidden; }
const NOTE_WORD = { waiting: 'Spider is waiting for your OK', done: 'a task finished', failed: 'a task did not finish', watch: 'a page you watch changed', site: 'a site Spider reads for you changed', loop: 'a work loop ended' };
async function tell(kind, title, message, extra) {
  if (!settings || settings.notify === false) return;
  if (kind === 'waiting' && !away()) return;
  const r = await notify(kind, title, message, settings, extra || {});
  if (/^https?:\/\//.test(settings.phoneUrl || '')) {                  // 6.5: the phone alert as a move (its kind and task number only, as the alert)
    engine.move('phone', 'alert', `Alert to your phone: ${NOTE_WORD[kind] || kind}${extra && extra.tid ? ' (' + extra.tid + ')' : ''}`, { who: 'alerts' });
    engine.move('phone', r && r.phone ? 'accepted' : 'refused', r && r.phone ? 'The alert service took it (whether the phone shows it, only the phone knows)' : 'The alert service did not take it (no network, or the address or token is wrong)', { who: 'alerts' });
  }
  // (the newest 30 are kept; each has a number, so a check can tell which came after a moment even when the list is full)
  state.noteN = (state.noteN || 0) + 1;
  state.notes = (state.notes || []).concat([{ n: state.noteN, kind, title, message: String(message || '').slice(0, 200), phone: !!(r && r.phone) }]).slice(-30);
}

// ---------------------------------------------------------------- skills
let skillGroups = null;
async function starterGroups() {
  if (skillGroups) return skillGroups;
  try { skillGroups = (await (await fetch(chrome.runtime.getURL('skills/index.json'))).json()).categories || []; } catch (e) { skillGroups = []; }
  return skillGroups;
}

async function renderSkills() {
  $('#k_learn').checked = settings.learn !== false;
  $('#k_replay').checked = settings.replay !== false;
  $('#k_guess').checked = settings.guess !== false;
  if (helper.info) $('#skillfolder').textContent = helper.info.workspace + (helper.info.platform === 'win32' ? '\\skills' : '/skills');
  // the guess scoreboard
  const gs = await G.summary();
  const t = gs.total;
  const board = $('#guessboard');
  board.replaceChildren();
  if (t.right + t.wrong) {
    const pct = Math.round(100 * t.rate);
    const bar = el('div', 'meter');
    const fill = el('div', 'fill'); fill.style.width = pct + '%';
    bar.append(fill);
    board.append(el('div', 'gtitle', `🎯 Guesses: ${pct}% right`), bar,
      el('div', 'small', `${t.right} right, ${t.wrong} wrong${t.open ? `, ${t.open} not known yet` : ''}.` +
        (gs.stopped.length ? ` Not guessing for now: ${gs.stopped.join('; ')}.` : '')));
  } else {
    board.append(el('div', 'small', t.open ? `🎯 ${t.open} guess(es) so far, none scored yet.` : '🎯 No guesses yet. When Spider isn’t sure, it guesses and keeps score here.'));
  }
  $('#guessstats').textContent = board.textContent;
  // the skills, in groups
  const want = ($('#skillfind').value || '').trim().toLowerCase();
  let all = Object.values(await SK.loadSkills()).filter((x) => !x.selftest).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const total = all.length;
  if (want) all = all.filter((k) => `${k.name} ${k.description} ${k.category || ''}`.toLowerCase().includes(want));
  const box = $('#skilllist');
  $('#skillcount').textContent = total ? `${total} skills` : '';
  if (!all.length) { box.replaceChildren(el('p', 'small', total ? 'No skill matches that.' : 'No skills yet. Do a task that works, or add one above.')); return; }
  const icons = new Map((await starterGroups()).map(([name, icon]) => [name, icon]));
  const groupOf = (k) => (k.kind === 'learned' ? 'Learned by doing' : k.category || (k.kind === 'bundled' ? 'Starter' : 'Added by you'));
  icons.set('Learned by doing', '📚'); icons.set('Added by you', '✍️'); icons.set('Starter', '⭐');
  const order = [...icons.keys()];
  const groups = new Map();
  for (const k of all) { const g = groupOf(k); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k); }
  const names = [...groups.keys()].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  box.replaceChildren(...names.map((g) => {
    const d = el('details', 'sgroup');
    d.open = !!want || names.length === 1;          // folded for a tidy overview; open when searching
    const sum = el('summary', '', `${icons.get(g) || '📁'} ${g}`);
    sum.append(el('span', 'gcount', String(groups.get(g).length)));
    d.append(sum, ...groups.get(g).map(skillItem));
    return d;
  }));
}

function skillItem(k) {
  const d = el('div', 'sitem');
  const b = el('b', '', k.name);
  const stage = SK.stageOf(k);
  b.append(el('span', 'stage s-' + stage.toLowerCase(), stage));
  if (k.kind === 'bundled') b.append(el('span', 'badge', 'starter'));
  if (k.enabled === false) b.append(el('span', 'badge off', 'off'));
  d.append(b, el('div', 'muted', `worked ${k.wins || 0}, failed ${k.fails || 0}${k.recipe ? ` · ${k.recipe.steps.length} saved steps` : ''}${k.files && k.files.length ? ` · ${k.files.length} file(s)` : ''}`),
    el('div', 'muted', k.description || ''));
  if (k.snaps && k.snaps.length) d.append(el('div', 'snaps', '🧱 snaps onto: ' + k.snaps.join(', ')));
  const row = el('div', 'row');
  const view = el('button', 'small', 'View');
  view.onclick = () => { const pre = d.querySelector('pre') || d.appendChild(el('pre', 'code')); pre.textContent = SK.toSkillMd(k); };
  const onoff = el('button', 'small', k.enabled === false ? 'Turn on' : 'Turn off');
  onoff.onclick = async () => { await SK.setSkill(k.key, { enabled: k.enabled === false }); renderSkills(); };
  const del = el('button', 'small', 'Delete');
  del.onclick = async () => { if (confirm(`Delete the skill "${k.name}"? (Its folder is moved to skills\\_removed.)`)) { await SK.removeSkill(k.key, helper); renderSkills(); } };
  row.append(view, onoff, del);
  d.append(row);
  return d;
}

// Returns the skills added: one for a SKILL.md, all of them for a repo link.
async function addSkillFrom(v) {
  v = String(v || '').trim();
  if (!v) return [];
  if (/^https?:\/\//.test(v) && !/\n/.test(v)) {
    if (SK.repoOf(v)) {
      let got = null, why = '';
      try { got = await SK.addRepo(v, helper, { maxSkills: settings.repoMaxSkills, maxFiles: settings.repoFilesPerSkill, maxBytes: settings.repoFileBytes }); } catch (e) { why = String(e.message || e); }
      if (got && got.recs.length) {
        const py = got.recs.reduce((n, r) => n + r.scripts.length, 0);
        if (py && !helper.ready) log('ℹ', `${py} Python file(s) came with these skills. They need the helper (Helper button) to be saved and run.`);
        if (got.more) log('ℹ', `That repo has ${got.more} more skills than Spider adds at once (40).`);
        return got.recs;
      }
      try { const { text, url } = await SK.fetchSkillText(v); return [(await SK.addSkill({ text, kind: 'added', source: url }, helper)).rec]; }
      catch (e) { throw new Error(`no skills found at that link${why ? ' (' + why + ')' : ''}`); }
    }
    const { text, url } = await SK.fetchSkillText(v);
    return [(await SK.addSkill({ text, kind: 'added', source: url }, helper)).rec];
  }
  return [(await SK.addSkill({ text: v, kind: 'added', source: 'pasted in the panel' }, helper)).rec];
}

async function installStarter() {
  const r = await SK.installBundled(helper);
  if (r.added.length) log('📚', `${r.added.length} starter skill(s) added: ${r.added.join(', ')}. See them under Skills.`);
  if (r.updated.length) log('📚', `Starter skills updated: ${r.updated.join(', ')}.`);
  if (r.retired && r.retired.length) log('📚', `Starter skills merged: ${r.retired.join(', ')}.`);
  return r;
}

async function syncSkills(quiet) {
  if (!helper.ready) { if (!quiet) log('✎', 'The skills folder needs the helper (Helper button).'); return null; }
  const r = await SK.syncFolder(helper);
  if (r.added.length || r.updated.length) log('📚', `Skills folder: ${r.added.length ? 'new ' + r.added.join(', ') : ''}${r.added.length && r.updated.length ? '; ' : ''}${r.updated.length ? 'changed ' + r.updated.join(', ') : ''}.`);
  else if (!quiet) log('📚', 'No new skills in the folder.');
  return r;
}

// ---------------------------------------------------------------- schedules
const queue = [];
let pumping = false;
async function claim(id) {
  return SC.claimDue(id);
}
function queueSchedule(id, now) {
  if (!queue.some((q) => q.id === id)) queue.push({ id, now: !!now });
  pump();
}
async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    while (queue.length) {
      if (engine.busy || engine.looping) { await sleep(2000); continue; }
      if (selftesting) {                                    // during "Prove it", only its own test schedule runs
        const s0 = (await SC.loadSchedules()).find((x) => x.id === queue[0].id);
        if (!(s0 && s0.selftest)) { await sleep(2000); continue; }
      }
      const q = queue.shift();
      if (!q.now && !(await claim(q.id))) continue;        // another Spider window already took it
      await runSchedule(q.id, !q.now);
    }
  } finally { pumping = false; }
}

async function waitTab(id, ms = 30000) {
  for (const end = Date.now() + ms; Date.now() < end;) {
    const t = await chrome.tabs.get(id).catch(() => null);
    if (!t) throw new Error('the tab closed');
    if (t.status === 'complete') return t;
    await sleep(300);
  }
  return chrome.tabs.get(id);
}

async function watchOnce(s) {
  const tab = await chrome.tabs.create({ url: s.url, active: false });
  try {
    await waitTab(tab.id);
    await sleep(800);
    const [{ result: text }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => (document.body ? document.body.innerText : '') });
    const snip = SC.snippet(text, s.phrase);
    const key = 'watch:' + s.id;
    const prev = (await chrome.storage.local.get(key))[key];
    await chrome.storage.local.set({ [key]: { text: snip, at: new Date().toISOString() } });
    if (!prev) return { status: 'DONE', note: 'first look: Spider remembered how the page is now' };
    if (prev.text === snip) return { status: 'DONE', note: 'no change' };
    const d = SC.diffLines(prev.text, snip);
    const msg = `${d.added.length ? 'Now: ' + d.added.slice(0, 3).join(' | ') : ''}${d.removed.length ? (d.added.length ? ' - ' : '') + 'Was: ' + d.removed.slice(0, 3).join(' | ') : ''}`;
    log('👀', `"${s.name}" changed. ${msg}`);
    await tell('watch', `Spider: ${s.name} changed`, msg);
    if (s.then) {
      const t2 = await chrome.tabs.create({ url: s.url, active: true });
      const r = await engine.runAgent(s.then, t2.id, { source: 'Watch ' + s.id, project: s.project || settings.project });
      return { status: 'CHANGED', note: `${msg.slice(0, 120)}; then: ${r.status} ${r.note}`.slice(0, 200) };
    }
    return { status: 'CHANGED', note: msg.slice(0, 200) };
  } finally { chrome.tabs.remove(tab.id).catch(() => {}); }
}

// 6.3: read a site again (Read site, with its plan card as your settings say) and tell you only when
// something changed since the last read: new pages, changed pages, pages that now fail or work again.
async function siteOnce(s) {
  if (!isWebUrl(s.url)) throw new Error('give the address of the site to read');
  if ((engine.settings || settings).crawlRemember === false) throw new Error('Remember each site\'s web is off (Settings, Research and reading), so Spider cannot tell what changed');
  const r = await engine.crawl(s.url, Math.max(1, Number(s.pages) || 20), { from: 'Schedule ' + s.id });
  if (r.status !== 'DONE') return { status: r.status, note: r.note || 'the read did not finish' };
  if (!r.since) return { status: 'DONE', note: `first read: Spider remembered ${hostOf(s.url)}, to tell you what changes` };
  const words = WM.sayChanges(r.changes, r.since);
  if (!WM.anyChange(r.changes)) return { status: 'DONE', note: 'no change: ' + words };
  // the changed pages, the ones that matter most first (a new page, one that works again, one that now fails, then one whose words changed)
  const rank = (l) => (/ \(new\)$/.test(l) ? 0 : / \(works again\)$/.test(l) ? 1 : /^✕ /.test(l) ? 2 : 3);
  const named = ((state.result && state.result.text) || '').split('\n').filter((l) => / \((new|changed[^)]*|works again)\)$|^✕ /.test(l))
    .map((l, i) => [rank(l), i, l]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, 3).map((x) => x[2].replace(/^• /, ''));
  const msg = words + (named.length ? ' - ' + named.join('; ') : '');
  log('👀', `"${s.name}" changed. ${msg}`);
  await tell('site', `Spider: ${hostOf(s.url)} changed`, msg);
  return { status: 'CHANGED', note: msg.slice(0, 200) };
}

async function runSchedule(id, automatic = false) {
  const s = (await SC.loadSchedules()).find((x) => x.id === id);
  if (!s) return { status: 'GONE' };
  if (automatic && !s.enabled && !s.when?.once) return { status: 'STOPPED', note: 'schedule disabled' };
  log('⏰', `Running "${s.name}" (${s.id}, ${SC.describeWhen(s.when)}).`);
  engine.move('clock', 'due', `${automatic ? 'Came due' : 'Run now'}: "${s.name}" (${s.id}, ${SC.describeWhen(s.when)})`, { who: s.id });   // 6.5: Spider at work
  let res;
  try {
    if (s.kind === 'watch') res = await watchOnce(s);
    else if (s.kind === 'site') res = await siteOnce(s);
    else if (s.kind === 'loop') {
      if (!isWebUrl(settings.bobaUrl)) throw new Error('set up the Boba loop first (Boba loop tab)');
      const r = await engine.runLoop({ bobaUrl: settings.bobaUrl, project: s.project || settings.project, note: s.text || '', runs: settings.loopRuns, pause: settings.loopPause });
      res = { status: r.status || (r.endReason === 'stopped by you' ? 'STOPPED' : 'FAILED'), note: r.endReason };
      await tell('loop', 'Spider: work loop ' + res.status, res.status + ' — ' + r.endReason);
    } else {
      const start = spiderPage(s.url) || (isWebUrl(s.url) ? s.url : '');
      const tab = await chrome.tabs.create({ url: start || 'about:blank', active: true });
      if (start) await waitTab(tab.id).catch(() => {});
      const r = await engine.runAgent(s.text, tab.id, { source: 'Schedule ' + s.id, project: s.project || settings.project, selftest: !!s.selftest });
      res = { status: r.status, note: r.note };
      await tell(r.status === 'DONE' ? 'done' : 'failed', `Spider: ${s.name}`, `${r.status}: ${r.note}`, { tid: engine.tid });
    }
  } catch (e) {
    res = { status: 'FAILED', note: String(e.message || e) };
    await tell('failed', `Spider: ${s.name}`, res.note);
  }
  await SC.updateSchedule(id, cur => ({ last: { at: new Date().toISOString(), status: res.status, note: String(res.note || '').slice(0, 200) }, runs: (Number(cur.runs) || 0) + 1 }));
  await silk.append('SPIDER', 'NOTE', `SCHEDULE ${s.id} ran ${s.kind} -> ${res.status} :: ${clean(res.note || '', 150)}`);
  state.lastSchedule = Object.assign({ id }, res);
  renderSchedules();
  return res;
}

async function renderSchedules() {
  const list = await SC.loadSchedules();
  movesKnow();                                               // 6.5.1: the clock's face on "Spider at work" follows your schedules
  const box = $('#schedlist');
  if (!list.length) { box.replaceChildren(el('p', 'small', 'No schedules yet.')); return; }
  box.replaceChildren(...list.map((s) => {
    const d = el('div', 'sitem');
    d.append(el('b', '', `${s.name} (${s.id})`),
      el('div', 'muted', `${{ task: 'Task', watch: 'Watch', loop: 'Boba loop', site: `Read a site (${s.pages || 20} pages)` }[s.kind]} · ${SC.describeWhen(s.when)} · next: ${s.enabled && s.next ? new Date(s.next).toLocaleString() : 'off'}`),
      el('div', 'muted', s.last ? `last: ${s.last.status} - ${s.last.note}` : 'not run yet'));
    const row = el('div', 'row');
    const now = el('button', 'small go', 'Run now');
    now.onclick = () => { $('#schedbox').classList.add('hidden'); queueSchedule(s.id, true); };
    const onoff = el('button', 'small', s.enabled ? 'Turn off' : 'Turn on');
    onoff.onclick = async () => { await SC.updateSchedule(s.id, { enabled: !s.enabled }); renderSchedules(); };
    const del = el('button', 'small', 'Delete');
    del.onclick = async () => { await SC.removeSchedule(s.id); renderSchedules(); };
    row.append(now, onoff, del);
    d.append(row);
    return d;
  }));
}

function schedFormKind() {
  const k = $('#sc_kind').value, w = $('#sc_when').value;
  $('#sc_textrow').classList.toggle('hidden', k === 'watch' || k === 'site');
  $('#sc_urlrow').classList.toggle('hidden', k === 'loop');
  $('#sc_hererow').classList.toggle('hidden', k === 'loop');
  $('#sc_pagesrow').classList.toggle('hidden', k !== 'site');
  $('#sc_phraserow').classList.toggle('hidden', k !== 'watch');
  $('#sc_thenrow').classList.toggle('hidden', k !== 'watch');
  $('#sc_timerow').classList.toggle('hidden', !(w === 'daily' || w === 'weekdays'));
}

async function addScheduleFromForm() {
  const kind = $('#sc_kind').value, w = $('#sc_when').value, url = $('#sc_url').value.trim();
  const text = $('#sc_text').value.trim();
  if (kind === 'task' && !text) { alert('Type the task.'); return null; }
  if (kind === 'watch' && !isWebUrl(url)) { alert('Give the address of the page to watch.'); return null; }
  if (kind === 'site' && !isWebUrl(url)) { alert('Give the address of the site to read.'); return null; }
  if (kind === 'loop' && !isWebUrl(settings.bobaUrl)) { alert('Set up the Boba loop first (Boba loop tab).'); return null; }
  const when = w === 'daily' ? { at: $('#sc_time').value || '08:00', days: [] } : w === 'weekdays' ? { at: $('#sc_time').value || '08:00', days: [1, 2, 3, 4, 5] } : { every: Number(w) };
  const name = $('#sc_name').value.trim() || (kind === 'watch' ? 'Watch ' + url.replace(/^https?:\/\//, '').slice(0, 40)
    : kind === 'site' ? 'Changes on ' + hostOf(url) : (kind === 'loop' ? 'Boba loop' : text.slice(0, 40)));
  const rec = await SC.addSchedule({ name, kind, text: kind === 'site' ? '' : text, url, phrase: $('#sc_phrase').value.trim(), then: $('#sc_then').value.trim(), when, project: settings.project,
    pages: kind === 'site' ? Math.max(1, Math.min(10000, Number($('#sc_pages').value) || 20)) : undefined });
  log('⏰', `Schedule added: ${rec.name} (${SC.describeWhen(rec.when)}).`);
  await silk.append('KEEPER', 'DECISION', `SCHEDULE ${rec.id} added ${kind} ${SC.describeWhen(rec.when)} :: ${clean(name, 100)}`);
  for (const id of ['sc_name', 'sc_text', 'sc_phrase', 'sc_then']) $('#' + id).value = '';
  renderSchedules();
  return rec;
}

// ---------------------------------------------------------------- report a problem
const errors = [];
addEventListener('error', (e) => errors.push(`${new Date().toISOString()} ${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`));
addEventListener('unhandledrejection', (e) => errors.push(`${new Date().toISOString()} ${String((e.reason && e.reason.message) || e.reason)}`));

async function makeReport(note) {
  const env = R.envFrom(helper.info, settings.labRun);
  const L = ['SPIDER PROBLEM REPORT', `Made: ${new Date().toString()}`, `Spider ${R.VERSION} - ${env.label}`,
    `Helper: ${helper.summary()}${helper.info ? ` (helper ${helper.info.version}, ${helper.info.os})` : ''}`];
  if (note) L.push('', '== What went wrong (your words) ==', note);
  L.push('', '== Right now ==', `status: ${state.status}`, `mission: ${JSON.stringify(state.mission || {})}`,
    `result: ${state.result ? state.result.title + ': ' + state.result.text : '-'}`, `waiting: ${state.waiting ? state.waiting.title : '-'}`);
  L.push('', '== Panel log (last 150) ==', ...state.log.slice(-150).map((e) => `${e.icon} ${e.text}`));
  try {
    const ev = await R.loadEvidence();
    const slot = Object.values(ev).find((x) => !x.env.lab);
    if (slot) {
      const bd = board(slot.records);
      const red = Object.entries(bd).filter(([, v]) => v.color === 'RED');
      L.push('', `== MILLENNIUM on this PC (${slot.env.label}) ==`, `${Object.values(bd).filter((v) => v.color === 'GREEN').length} green, ${red.length} red`,
        ...red.map(([k, v]) => `RED ${k}: ${v.why}`));
    }
  } catch (e) { L.push('(MILLENNIUM status unavailable: ' + e.message + ')'); }
  L.push('', '== Problems Spider caught in this panel ==', ...(errors.length ? errors.slice(-50) : ['none']));
  try { const t = await helper.call('log.tail', { lines: 120 }, 8000); L.push('', '== Helper log (last 120) ==', ...t.lines); } catch (e) { L.push('', '(helper log unavailable: ' + e.message + ')'); }
  try {
    const v = await helper.call('note.verify', { tail: 40 }, 8000);
    const t = await helper.call('log.tail', { lines: 60, which: 'desktop' }, 8000);
    L.push('', `== Spider Desktop (the note on your screen): ${desk && desk.connected ? 'connected' : 'not connected'}; its ledger: ${v.msg} ==`, ...v.tail,
      '', '== Spider Desktop log (last 60) ==', ...(t.lines.length ? t.lines : ['(empty)']));
  } catch (e) { L.push('', '(Spider Desktop details unavailable: ' + e.message + ')'); }
  L.push('', '== Debug trail (last 600 events) ==', ...trail().slice(-600).map((e) => `${new Date(e.at).toISOString()} L${e.lvl} ${e.source} ${e.what} ${e.data ? JSON.stringify(e.data) : ''}`));
  try { L.push('', '== Silk (last 250 entries) ==', ...(await silk.entries()).slice(-250).map((e) => `${e.seq} ${e.timestamp} ${e.actor} ${e.kind} ${e.summary}`)); } catch (e) { /* */ }
  const sk = Object.values(await SK.loadSkills()), sc = await SC.loadSchedules();
  L.push('', '== Skills and schedules ==', `${sk.length} skills: ${sk.map((x) => `${x.key}(${x.kind},${SK.stageOf(x)})`).slice(0, 60).join(', ')}`,
    ...sc.map((x) => `${x.id} ${x.kind} ${SC.describeWhen(x.when)} last=${x.last ? x.last.status + ' ' + x.last.note : '-'}`));
  const loose = SET.loosened(settings);
  L.push('', '== Settings ==', '(every setting; secrets are not shown)', SET.exportJson(settings),
    '', '== Protections loosened ==', ...(loose.length ? loose.map((x) => `${x.label}: ${x.value} (${x.risk})`) : ['none: every protection is at its safest']));
  return L.join('\n');
}

async function report(note, opts = {}) {
  const text = await makeReport(note);
  const name = 'spider-report-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  if (!opts.noDownload) download(name + '.txt', text);
  if (helper.ready) helper.call('report.save', { name, text }, 10000).catch(() => {});
  log('🧾', 'Report saved in your Downloads folder (and in SpiderWorkspace\\reports). Attach it wherever you get help.');
  return text;
}

// ---------------------------------------------------------------- updates (a newer Spider zip in Downloads)
async function checkUpdate() {
  if (!helper.ready) return null;
  try {
    const r = await helper.call('update.find', {}, 20000);
    // Settings, Updates: "Offer older Spider zips too" lets you go back a version.
    const z = (r.zips || []).find((x) => x.newer || (settings.updateAnyVersion === true && x.version !== r.current));
    state.update = z || null;
    $('#update').classList.toggle('hidden', !z);
    const keep = Number(settings.updateBackups) === 0 ? 'No backup is kept (your setting).' : 'The current version is kept as a backup.';
    if (z) $('#updatetxt').textContent = `Spider ${z.version} is in your Downloads (${z.name}). You have ${r.current}${z.newer ? '' : ' (that one is older)'}. Install it? ${keep}`;
    return z || null;
  } catch (e) { return null; }
}

async function installUpdate(opts = {}) {
  const z = state.update;
  if (!z) return null;
  if (engine.busy || engine.looping || selftesting) { log('✎', 'Finish or stop the current job first.'); return null; }
  log('⬇', `Installing Spider ${z.version}...`);
  const r = await helper.call('update.apply', { path: z.path, inside_only: settings.updatesInFolder !== false,       // Settings, Security checks
    keep_setup: settings.updateKeepSetup !== false, backups: settings.updateBackups == null ? 3 : Number(settings.updateBackups) }, 180000);   // Settings, Updates
  await silk.append('KEEPER', 'DECISION', `UPDATE ${r.from} -> ${r.to} (${r.files} files, backup ${clean(r.backup, 120)})`);
  $('#update').classList.add('hidden');
  state.update = null;
  state.updated = r;
  log('✓', `Spider ${r.to} is installed. Spider restarts now: open it again with the Spider button.`);
  if (!opts.noReload) setTimeout(() => chrome.runtime.reload(), 1500);
  return r;
}

async function noteVersion() {
  const v = R.VERSION;
  if (meta.lastVersion && meta.lastVersion !== v) {
    log('✓', `Updated: Spider ${meta.lastVersion} -> ${v}.`);
    if (/^([0-3]\.|4\.0\.)/.test(meta.lastVersion)) {
      log('⚙', 'New in 4.1: every security check has a switch now, and a "Fully autonomous" preset turns off all asking at once (Settings, Presets). Nothing changed by itself: your settings are as you left them.');
    }
    if (/^([0-3]\.|4\.[01]\.)/.test(meta.lastVersion)) {
      log('⚡', 'New in 4.2: Spider takes the AI\'s answer the moment it is complete, lets the AI plan a few obvious steps at once (each one checked), and can finish a task it has done before without the AI when the page shows the same result. All in Settings, AI brain and Skills and learning.');
    }
    if (/^([0-3]\.|4\.[012]\.)/.test(meta.lastVersion)) {
      log('⚡', 'New in 4.3: no more fixed waits. After each step Spider goes on as soon as the page is still and nothing it asked for is still loading, and it waits for slow pages it can see loading. The AI can also finish a task in the same reply as its plan, but only when the page proves it. Settings: Limits and speed, and AI brain. Your own settings are as you left them.');
    }
    R.addEvidence(R.envFrom(helper.info, settings.labRun), [{ block: 'UPD-APPLY', test: 'real use', pass: true, detail: `updated ${meta.lastVersion} -> ${v} on this PC` }]).catch(() => {});
  }
  if (meta.lastVersion !== v) { meta.lastVersion = v; await chrome.storage.local.set({ spiderMeta: meta }); }
}

// ---------------------------------------------------------------- the Debug page
// The Debug page is its own tab. It asks this panel for a snapshot of what is
// going on, and can ask for a few owner actions you click there.
function snapshot() {
  const live = (engine && engine.live) || {};
  return {
    version: R.VERSION, at: Date.now(), mode, status: state.status, kind: state.kind,
    busy: !!(engine && (engine.busy || engine.looping)), paused: !!(engine && engine.paused), trusted: !!(engine && engine.trusted),
    task: live.tid ? { tid: live.tid, step: live.step || 0, cap: live.cap || '', state: live.state || '' } : null,
    waiting: state.waiting ? { type: state.waiting.type, title: String(state.waiting.title || '').slice(0, 160), auto: state.waiting.auto || null } : null,
    silk: { count: silk ? silk.count : 0, broken: silk ? silk.broken : null, pending: silk ? silk.pending.size : 0, writable: silk ? silk.writable() : false,
      unchecked: silk ? silk.unchecked : false, missed: silk ? silk.missed : 0 },
    helper: { state: helper.state, ready: !!helper.ready, version: helper.info && helper.info.version, python: helper.info && helper.info.python,
      desktop: !!(helper.info && helper.info.desktop), trace: !!helper.trace },
    desktop: { wanted: settings.desktop !== false, connected: !!(desk && desk.connected) },
    brain: engine ? engine.order(settings.brain).slice(0, 3) : [],
    // 6.0: the brains, the swarm board, remote control and the spiders on pages (the Debug page shows them live)
    brains: { brain: settings.brain, brainLabel: engine ? engine.label(settings.brain) : settings.brain, judge: settings.judge || '',
      judgeLabel: settings.judge ? (engine ? engine.label(settings.judge) : settings.judge) : '', pre: settings.preBrain !== false },
    swarm: state.swarm && state.swarm.length ? Object.assign(swarmCounts(state.swarm),
      { rows: state.swarm.map((r) => ({ n: r.n, state: r.state, tid: r.tid || '', step: r.step || 0, status: r.status || '', cap: String(r.cap || '').slice(0, 80), held: !!r.held })) }) : null,
    input: state.input || null,                                // 6.6.2: who has the mouse and keyboard (never what is typed)
    remote: remote ? Object.assign({}, remote.info, { holder: remoteHolder, locked: pinLocked(), lockedMins: pinLocked() ? Math.ceil((pinLockUntil - Date.now()) / 60000) : 0 }) : null,
    live: liveFeed ? liveFeed.state() : null,                  // 6.1: the live feed to your phone
    wall: { on: settings.liveWall !== false, every: Number(settings.liveWallEvery) || 3, running: !!wall.timer || wall.busy,
      tiles: ($('#sw_wall') || { children: [] }).children.length, taken: wall.taken, missed: wall.missed, last: wall.last,
      lastAt: wall.lastAt ? new Date(wall.lastAt).toISOString() : '' },
    web: { on: settings.crawlWeb !== false, most: Number(settings.crawlWebMost) || 150, view: webView ? webView.state() : null,
      remember: settings.crawlRemember !== false, sites: Number(settings.crawlRememberSites) || 50, numbers: settings.crawlChangeIgnoreNumbers === true,
      readers: Math.max(1, Number(settings.crawlReaders) || 1) },   // 6.2: Spider's web (6.3: what changed; 6.4: readers at once)
    pageSpiders: crawlPorts.size,
    // 6.5.4: what the page spider last said it is doing (while a task runs, or just after)
    pageSpider: engine && engine.crawlSeen && (anyCrawling() || Date.now() - engine.crawlSeen.at < 10000)
      ? Object.assign({}, engine.crawlSeen, { ago: Math.round((Date.now() - engine.crawlSeen.at) / 1000) }) : null,
    moves: (() => { const v = movesState(); return { on: movesOn(), keep: Number(settings.movesKeep) || 200, lines: Number(settings.movesLines) || 6,   // Spider at work (6.5)
      total: v.log.total, kept: v.log.kept, task: v.log.task.count, now: v.log.now, gate: v.log.gate, paused: v.log.paused, summary: v.log.summary,
      shown: v.shown, beadsRun: v.beadsRun || 0, beadsDone: v.beadsDone || 0, calm: !!v.calm, hidden: !!v.hidden,
      light: v.light, lightKey: v.lightKey, stages: v.stagesLine, stopTook: v.log.stopTook, guesses: v.log.guesses, reused: v.log.reused,   // 6.5.1
      film: v.film, frozen: v.frozen || 0, quietSec: Number(settings.movesQuietSec) || 20 }; })(),
    loosened: SET.loosened(settings), notes: startNotes.slice(), log: state.log.slice(-40),
  };
}

// 6.6: Who am I. This Spider's own part (its version, ID, how it was loaded, every file against FILES.json) and the
// helper's (its version, folder, its own files, and the Spider copies that called it). The Debug page shows it;
// the self-test "files" checks it. o.list stands in for FILES.json (the lab checks that a changed file is named).
async function whoHelper(list) {
  try { await helper.connect(); } catch (e) { /* said below */ }
  if (!helper.ready) return { helper: { state: helper.state || 'missing', why: `Not answering: ${helper.error || 'the helper is not set up on this PC'} (INSTRUCTIONS.txt, PART 5).` }, callers: [], others: [] };
  const info = helper.info || {};
  let files = null, dir = '', callers = [];
  try {
    const f = await helper.call('files.check', {}, 15000);
    dir = f.dir || '';
    files = list && list.helperFiles ? WHO.compare(list.helperFiles, f.files || {}) : { noList: true, count: 0, same: 0, differ: [], missing: [] };
  } catch (e) { files = null; }
  try { callers = (await helper.call('callers.list', {}, 8000)).callers || []; } catch (e) { callers = []; }
  // 6.6.1: where the browser loaded this Spider from (and other Spiders there), and the Auto Clicker's pairing
  const unknownOp = (e) => /does not know/.test(String(e && e.message || e));
  const ids = WHO.otherCopies(callers, chrome.runtime.id, Date.now(), 30 * 86400000).map((c) => c.id);
  let profile, clicker;
  try { profile = await helper.call('browser.profile', { ids }, 15000); } catch (e) {
    profile = { error: unknownOp(e) ? `Needs helper 3.3.0 or newer (this one is ${info.version || 'older'}): set the helper up again from this Spider's folder (Settings, Python helper).` : 'Not read: ' + String(e.message || e) };
  }
  if (settings.useClicker === false || settings.useDesktop === false) clicker = { off: true };
  else {
    try { clicker = await helper.call('clicker.pairing', {}, 12000); } catch (e) {
      if (!unknownOp(e)) clicker = { error: 'Not read: ' + String(e.message || e) };
      else { try { clicker = { legacy: true, answering: true, state: await helper.call('clicker.status', {}, 10000) }; } catch (x) { clicker = { legacy: true, why: String(x.message || x) }; } }
    }
  }
  return { helper: { state: 'ready', version: info.version || '', python: info.python || '', folder: dir || (info.helper ? String(info.helper).replace(/[\\/][^\\/]*$/, '') : ''),
    files: files || undefined, why: files ? '' : 'its files were not checked (a helper before 3.2.0 cannot)' }, callers, others: WHO.otherCopies(callers, chrome.runtime.id), profile, clicker };
}
async function whoAmI(o = {}) {
  const self = await WHO.readSelf(o.list ? { list: o.list } : {});
  const h = await whoHelper(self.list);
  const report = Object.assign(self, h, { at: Date.now() });
  const verdict = WHO.verdict(report);
  state.whoami = { at: report.at, tone: verdict.tone, line: verdict.line };
  debug('whoami', 'read', { tone: verdict.tone, files: report.files.same + '/' + report.files.count, helper: h.helper.state, others: h.others.length }, 1);
  return { report, verdict, lines: WHO.whoLines(report) };
}
// 6.6: two Spiders loaded at once both act on your pages: said once, when this panel first reaches the helper
let copiesSaid = false;
async function warnOtherCopies() {
  if (copiesSaid || !helper.ready) return;
  copiesSaid = true;
  let callers = [];
  try { callers = (await helper.call('callers.list', {}, 8000)).callers || []; } catch (e) { return; }
  const near = WHO.otherCopies(callers, chrome.runtime.id, Date.now(), 15 * 60000);
  if (!near.length) return;
  const c = near[0];
  log('⚠', `Another Spider copy called the helper ${Math.max(1, Math.round((Date.now() - c.last) / 60000))} min ago (ID ${c.id}${c.version ? ', version ' + c.version : ''}). ` +
    `Two Spiders loaded at once both act on your pages: keep one on in chrome://extensions. Debug page, Who am I, says more.`);
}

function listenForDebugPage() {
  let bc;
  try { bc = new BroadcastChannel(DEBUG_CHANNEL); } catch (e) { return; }
  bc.onmessage = async (ev) => {
    const m = ev.data || {};
    try {
      if (m.t === 'state?') bc.postMessage({ t: 'state', n: m.n, state: snapshot() });
      else if (m.t === 'trail?') bc.postMessage({ t: 'trail', n: m.n, events: trail() });
      else if (m.t === 'cmd' && m.cmd === 'whoami') {                                  // 6.6: Who am I
        const w = await whoAmI();
        bc.postMessage({ t: 'done', n: m.n, ok: true, report: w.report });
      }
      else if (m.t === 'cmd' && m.cmd === 'clearPending') {
        const n = silk.pending.size;
        for (const fp of [...silk.pending.keys()]) await silk.append('KEEPER', 'DECISION', `CLEAR fp=${fp} resend allowed (Debug page)`);
        log('✓', `Spider may resend ${n} unanswered AI message(s) now (you allowed it on the Debug page).`);
        bc.postMessage({ t: 'done', n: m.n, ok: true, cleared: n });
      } else if (m.t === 'cmd' && m.cmd === 'verifySilk') {
        const v = await silk.verify({ force: true });
        showSilk();
        bc.postMessage({ t: 'done', n: m.n, ok: v.ok, msg: v.msg || '' });
      } else if (m.t === 'cmd' && m.cmd === 'stop') {
        stopAll('the Debug page');
        bc.postMessage({ t: 'done', n: m.n, ok: true });
      } else if (m.t === 'cmd' && m.cmd === 'ping') {
        const t0 = Date.now();
        await helper.call('ping', {}, 6000);
        bc.postMessage({ t: 'done', n: m.n, ok: true, ms: Date.now() - t0, version: helper.info && helper.info.version,
          python: helper.info && helper.info.python, desktop: !!(helper.info && helper.info.desktop) });
      } else if (m.t === 'cmd' && m.cmd === 'note') {
        const st = await helper.call('note.state', {}, 6000);
        const x = st.state || {};
        bc.postMessage({ t: 'done', n: m.n, ok: true, note: !!x.note, entries: x.entries, hotkeys: x.hotkeys || '', cfg: x.cfg || {} });
      } else if (m.t === 'cmd' && m.cmd === 'clicker') {
        const c = await helper.call('clicker.status', {}, 10000);
        bc.postMessage({ t: 'done', n: m.n, ok: true, running: !!c.running, error: c.error || '' });
      } else if (m.t === 'cmd' && m.cmd === 'report') {
        await report('made from the Debug page');
        bc.postMessage({ t: 'done', n: m.n, ok: true });
      }
    } catch (e) { bc.postMessage({ t: 'done', n: m.n, ok: false, msg: String(e.message || e) }); debugError('panel', e); }
  };
}

// ---------------------------------------------------------------- start up
// If Spider was closed mid-task, let go of any tab it still holds and take
// down any approval card it left on a page.
async function cleanUp() {
  try {
    for (const t of await chrome.debugger.getTargets()) {
      if (t.attached && t.tabId != null) { try { await chrome.debugger.detach({ tabId: t.tabId }); } catch (e) { /* not ours */ } }
    }
  } catch (e) { /* no debugger access */ }
  try {
    const { spiderDom } = await import('./lib/dom.js');
    for (const t of await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] })) {
      chrome.scripting.executeScript({ target: { tabId: t.id }, func: spiderDom, args: ['unhighlight', {}] }).catch(() => {});
    }
  } catch (e) { /* best effort */ }
}

// ---------------------------------------------------------------- STOP and Spider Desktop
// One STOP for the panel's button and for Spider Desktop (its STOP button and Ctrl+Alt+End).
function stopAll(from) {
  if (engine.busy || engine.looping || pending) {
    engine.stop();
    log('■', from === 'panel' ? 'STOP pressed.' : `STOP pressed on ${from}.`);
    setStatus('Stopping', 'stop');
  }
}

// A button pressed on Spider Desktop's copy of the card: only the card showing now,
// and only one of its own buttons; it works exactly like your click here.
function pressFromDesktop(cid, label, text) {
  if (!pending || !state.waiting || state.waiting.cid !== cid) return false;
  if (typeof text === 'string' && state.waiting.type === 'ask') { const t = document.querySelector('#waiting textarea'); if (t) t.value = text; }
  const b = [...document.querySelectorAll('#waiting .btns button')].find((x) => x.textContent === label);
  if (!b) return false;
  b.click();
  return true;
}

// A task you typed into Spider Desktop with "Spider, do it" chosen: the same as Go in this panel.
async function taskFromDesktop(text) {
  if (engine.busy || engine.looping || selftesting) return { status: 'BUSY' };
  const tab = await workTab(text);
  log('▶', `Task from your desktop: ${text}`);
  log('🗂', `Working in: ${tab.title || tab.url}`);
  const r = await engine.runAgent(text, tab.id, { project: settings.project, from: 'desktop' });
  return Object.assign({ tid: engine.tid }, r);
}

// ---------------------------------------------------------------- remote control (6.0, lib/remote.js)
// Your phone (an ntfy.sh topic), the SPHERE website and Spider's own SPHERE page send commands
// here. Each goes through the same rules (Settings, Remote control), shows in the log with where
// it came from, and goes in the silk ledger as REMOTE, done or refused.
let remote = null;
let liveFeed = null;           // 6.1: each step to your phone as it happens (lib/live.js; Settings, Remote control)
let remoteHolder = false;      // only one open panel listens (the first; another takes over when it closes)
const pinMisses = [];          // when wrong PINs came
let pinLockUntil = 0;
const CHANNEL_ICON = { phone: '📱', sphere: '🌐', page: '🕸' };

function remoteSnapshot(details = false) {
  const live = (engine && engine.live) || {};
  const busy = !!(engine && (engine.busy || engine.looping));
  const w = state.waiting;
  const rows = state.swarm || [];
  const end = engine && engine.lastEnd;
  return {
    busy, state: live.state || '', tid: busy ? (engine.tid || live.tid || '') : '', step: live.step || 0, paused: !!(engine && engine.paused),
    task: busy ? (live.task || '') : '',
    card: w ? { type: w.type, risky: !!w.risky, title: w.title || '', buttons: (w.buttons || []).filter((b) => b !== 'Wait') } : null,
    swarm: busy && rows.length ? swarmCounts(rows) : null,
    brain: engine ? engine.label(settings.brain) : String(settings.brain || ''),
    last: !busy && end && end.tid ? `${end.tid} ${end.status}` : '',
    input: inputLock.holder ? inputWords(inputLock.state(), { details }) : '',     // 6.6.2: only while Spider has them (the window only with details)
  };
}

function pinLocked() { return Date.now() < pinLockUntil; }

// A wrong PIN counts; too many in 10 minutes and remote commands lock (stop still works).
async function notePin(c) {
  if (!String(settings.remotePin || '').trim() || !c || !c.pinGiven || c.pinOk) return;
  const now = Date.now();
  const mins = Math.max(1, Number(settings.remotePinLock) || 10);         // Settings, Remote control
  pinMisses.push(now);
  while (pinMisses.length && now - pinMisses[0] > mins * 60000) pinMisses.shift();
  const most = Math.max(1, Number(settings.remotePinTries) || 5);
  if (pinMisses.length >= most && !pinLocked()) {
    pinLockUntil = now + mins * 60000;
    pinMisses.length = 0;
    log('🔒', `Remote control: ${most} wrong PIN${most === 1 ? '' : 's'} in ${mins} minutes, so commands from afar are locked for ${mins} minutes (stop still works).`);
    debug('remote', 'locked', { tries: most, minutes: mins }, 1);
    await silkRemote(`LOCKED for ${mins} minutes after ${most} wrong PIN(s)`);
  }
}

// The person at the PC can lift the lock (6.1): a new PIN (the wrong guesses were at the old one), or
// remote control from the phone switched off. Only from Settings: never by a command from afar.
async function followRemoteLock(changes) {
  const pin = (changes || []).some((c) => c.key === 'remotePin');
  const off = (changes || []).some((c) => c.key === 'remotePhone' && c.to !== true);
  if (!(pin || off) || (!pinLocked() && !pinMisses.length)) return;
  const was = pinLocked();
  pinMisses.length = 0;
  pinLockUntil = 0;
  if (!was) return;
  const why = pin ? 'the PIN changed' : 'remote control from your phone was switched off';
  log('🔓', `Remote control: unlocked at the PC (${why}).`);
  debug('remote', 'unlocked', { why }, 1);
  await silkRemote(`UNLOCKED at the PC: ${why}`);
}

async function silkRemote(summary) {
  try { if (silk && silk.writable()) { await silk.append('REMOTE', 'DECISION', summary); return true; } } catch (e) { /* the ledger is locked: the log still says it */ }
  return false;
}

// 6.5.3: a command from afar, as four moves told apart: heard (the command, in from Phone), written (the ledger
// line, at Spider), started (the task's own start, "from your phone") and answered (the reply going back, out to
// Phone: it says Spider started, not that the task is done; the task's end and its alert say how it went).
function noteWritten(ok, what, where) {
  if (ok) engine.move('', 'noted', `Written in the ledger: ${what} from ${where}`);
}
function noteAnswered(channel, text, ok) {
  if (channel === 'page') return;                    // (Spider's own SPHERE page: the answer stays on this PC, nothing travels)
  const where = RM.CHANNELS[channel] || channel;
  engine.move('phone', 'sent', ok ? `Answered ${where}: ${clean(String(text || '').split('\n')[0], 120)}` : `An answer ${where} did not take`,
    { who: where, color: ok ? '' : 'error' });
}

// What came in, said safely: an answer's words are never written down, only how long it was.
function remoteSaid(c) {
  if (!c.cmd) return `"${clean(c.word, 30)}"`;
  if (c.cmd === 'answer') return `answer (${c.arg.length} character${c.arg.length === 1 ? '' : 's'})`;
  return c.arg ? `${c.cmd} "${clean(c.arg, 120)}"` : c.cmd;
}

async function runRemote(text, channel) {
  const c = RM.parseCommand(text, channel === 'phone' ? settings.remotePin : '');
  if (!c) return '';
  const where = RM.CHANNELS[channel] || channel;
  const w = state.waiting;
  const verdict = RM.mayRun(c, { channel, settings, card: w ? { type: w.type, risky: !!w.risky } : null, locked: pinLocked() });
  if (channel === 'phone') await notePin(c);
  const said = remoteSaid(c);
  engine.move('phone', 'command', `From ${where}: ${said}${verdict.ok ? '' : ' (not done: ' + verdict.why + ')'}`, { who: where, color: verdict.ok ? '' : 'error' });   // 6.5
  if (!verdict.ok) {
    const d = verdict.setting && SET.def(verdict.setting);
    log('📵', `From ${where}: ${said} - not done: ${verdict.why}.`);
    debug('remote', 'refused', { channel, cmd: c.cmd || c.word, why: verdict.why, setting: verdict.setting || '' }, 1);
    noteWritten(await silkRemote(`REFUSED from ${channel}: ${said} :: ${verdict.why}`), 'a refused command', where);
    return `Not done: ${verdict.why}.` + (d ? ` (Settings, Remote control: "${d.label}")` : '');
  }
  let out;
  try { out = await doRemote(c, channel); } catch (e) { out = 'Spider hit a problem with that: ' + String((e && e.message) || e); }
  log(CHANNEL_ICON[channel] || '📱', `From ${where}: ${said} - ${out}`);
  debug('remote', 'done', { channel, cmd: c.cmd, out: clean(out, 160) }, 1);
  noteWritten(await silkRemote(`${c.cmd.toUpperCase()} from ${channel}${c.arg && c.cmd !== 'answer' ? ': ' + clean(c.arg, 160) : ''} :: ${clean(out, 200)}`), c.cmd, where);
  return out;
}

// Task, card and brain details: your phone with "Put task details in phone alerts"; Spider's
// own SPHERE page always (it is Spider's); the SPHERE website only with Settings, Connected
// apps, "Also show the task and next step on the SPHERE website" (off as Spider ships).
function remoteDetails(channel) {
  if (channel === 'page') return true;
  if (channel === 'phone') return settings.phoneDetails === true;
  return channel === 'sphere' && settings.sphereSiteDetails === true;
}

// 6.6.2: "pause 2" and "resume 2" from afar: one task of a swarm, the others carry on (pause alone pauses them all)
function swarmHold(want, n, where) {
  const rows = engine.swarmRows || [];
  const row = rows.find((r) => r.n === n);
  if (!row) return `The swarm has no task #${n} (it has ${rows.length}); nothing changed (${want} alone ${want === 'pause' ? 'pauses' : 'carries on'} them all).`;
  if (row.status || row.byYou) return `Task #${n} of the swarm has already ${row.byYou ? 'been stopped' : 'finished'}; nothing changed.`;
  if (want === 'pause') {
    if (row.held) return `Task #${n} of the swarm is already paused on its own ("resume ${n}" carries it on).`;
    if (engine.pauseOne(n, where)) return `Pausing only task #${n} of the swarm at its next safe point; the other tasks carry on ("resume ${n}" carries it on).`;
    return row.state === 'queued' ? `Task #${n} of the swarm has not started yet, so there is nothing to pause ("stop ${n}" skips it).` : `Task #${n} of the swarm could not be paused just now; nothing changed.`;
  }
  if (!row.held) return `Task #${n} of the swarm is not paused on its own; nothing changed${engine.paused ? ' ("resume" carries on the whole swarm)' : ''}.`;
  const swarmPaused = !!engine.paused;
  if (engine.resumeOne(n, where)) return swarmPaused ? `Task #${n} is no longer paused on its own, but the whole swarm is paused ("resume" carries them all on).` : `Carrying on task #${n} of the swarm.`;
  return `Task #${n} of the swarm could not be carried on just now; nothing changed.`;
}

async function doRemote(c, channel) {
  const details = remoteDetails(channel);
  const where = RM.CHANNELS[channel] || channel;
  switch (c.cmd) {
    case 'help': return RM.helpText(settings, channel);
    case 'status': return RM.statusText(remoteSnapshot(details), { details, brain: channel !== 'sphere' || details });
    case 'stop': {
      const n = Number(c.arg || 0);                      // 6.6: "stop 2" stops only task #2 of a swarm
      if (n && engine.swarmOn && engine.swarmOn()) {
        const rows = engine.swarmRows || [];
        const row = rows.find((r) => r.n === n);
        if (row && engine.stopOne(n, where)) return `Stopping only task #${n} of the swarm; the other tasks carry on (stop alone stops them all).`;
        if (row) return `Task #${n} of the swarm has already ${row.byYou ? 'been stopped' : 'finished'}; nothing else was stopped (stop alone stops them all).`;
        return `The swarm has no task #${n} (it has ${rows.length}); nothing was stopped (stop alone stops them all).`;
      }
      const was = !!(engine.busy || engine.looping || pending);
      stopAll(where);
      return was ? 'Stopping everything Spider was doing.' : 'Spider was not doing anything.';
    }
    case 'pause': {
      const n = Number(c.arg || 0);                      // 6.6.2: "pause 2" pauses only task #2 of a swarm
      if (n && engine.swarmOn && engine.swarmOn()) return swarmHold('pause', n, where);
      if (await pauseOrResume(where, 'pause')) return 'Pausing at the next safe point (resume carries on, stop still stops).';
      return engine.paused ? 'Spider is already paused.' : 'Nothing to pause: Spider is idle.';
    }
    case 'resume': {
      const n = Number(c.arg || 0);                      // 6.6.2: "resume 2" carries on only task #2 of a swarm
      if (n && engine.swarmOn && engine.swarmOn()) return swarmHold('resume', n, where);
      if (await pauseOrResume(where, 'resume')) return 'Carrying on.';
      return 'Nothing to resume: Spider is not paused.';
    }
    case 'allow': case 'skip': case 'pick': case 'answer': return answerFromAfar(c.cmd, c.arg, details);
    case 'do': case 'swarm': return remoteStart(c.cmd, c.arg, channel, details);
    case 'read': return remoteStart('crawl', c.arg, channel, details);           // 6.5.4: Read site from afar (and Look for)
    case 'brain': return c.arg ? remoteBrain(c.arg, channel) : brainWords();
    case 'live': {                                   // 6.1: the live feed (lib/live.js)
      const said = liveFeed.start();
      return engine.busy || engine.looping ? `${said} Now: ${RM.statusText(remoteSnapshot(details), { details })}` : said;
    }
    case 'quiet': return liveFeed.quiet();
    case 'screen': return remoteScreen(c.arg, details);
    default: return 'Spider does not know that command (send help).';
  }
}

// The card that waits, answered as if you pressed its button.
function answerFromAfar(cmd, arg, details) {
  const w = state.waiting, me = pending;
  if (!w || !me) return 'No card is waiting.';
  const press = (v) => { clearWaiting(); me.resolve(v); };
  const choices = () => (me.buttons || []).map((b, i) => `${i + 1} ${b.label}`).join(', ');
  if (cmd === 'allow') {
    if (w.type === 'approve') { press('allow'); return `Allowed${details && w.title ? ': ' + clean(w.title, 120) : ''}.`; }
    if (w.type === 'plan') { press(true); return 'Running the plan.'; }
    if (w.type === 'choice') return `That card has choices: send pick <number>${details ? ' (' + choices() + ')' : ''}.`;
    return 'That card asks you something: send answer <words>.';
  }
  if (cmd === 'skip') {
    if (w.type === 'approve') { press('skip'); return 'Skipped that step.'; }
    if (w.type === 'plan') { press(false); return 'Cancelled the plan.'; }
    return w.type === 'ask' ? 'That card asks you something: send answer <words>, or stop.' : `That card has choices: send pick <number>, or stop${details ? ' (' + choices() + ')' : ''}.`;
  }
  if (cmd === 'pick') {
    if (w.type !== 'choice') return 'Pick is for a card with choices; this one takes allow or skip' + (w.type === 'ask' ? ' (it asks you something: answer <words>)' : '') + '.';
    const n = parseInt(String(arg || ''), 10);
    const b = Number.isFinite(n) ? (me.buttons || [])[n - 1] : null;
    if (!b) return `Send a number from 1 to ${(me.buttons || []).length}${details ? ' (' + choices() + ')' : ''}.`;
    press(typeof b.value === 'function' ? b.value(null) : b.value);
    return `Picked ${n}${details ? ' (' + b.label + ')' : ''}.`;
  }
  if (cmd === 'answer') {
    if (w.type !== 'ask') return 'No card is asking you anything.';
    if (!String(arg || '').trim()) return 'Answer what? Like: answer blue';
    press(String(arg).trim());
    return 'Answered.';
  }
  return 'Spider does not know that command (send help).';
}

// A task from afar: the same as Go here, but in a new tab (never the one you left open,
// unless Settings, Remote control, "Tasks from afar may use the tab you left open" is on).
function remoteStart(kind, text, channel, details) {
  if (kind === 'crawl') {                                                    // 6.5.4: "read <site> look for <words>"
    const rd = RM.readArgs(text);
    if (!rd.site) return 'Read which site? Like: read example.com look for refund policy';
    if (engine.busy || engine.looping || selftesting) return 'Spider is busy: send stop first, or wait until it finishes.';
    if (!silk.writable()) return 'Spider will not act until its ledger is looked at (at the PC).';
    setMode('crawl');
    $('#task').value = rd.site;
    $('#crawlfind').value = rd.find;
    go({ from: channel }).catch((e) => log('✗', String((e && e.message) || e)));
    return `Reading ${details ? clean(rd.site, 120) : 'the site'}${rd.find ? `, looking for ${details ? clean(rd.find, 120) : 'your words'} on every page` : ''}. Its plan asks for your Allow as usual.`;
  }
  const lines = kind === 'swarm' ? RM.swarmLines(text) : [String(text || '').trim()].filter(Boolean);
  if (!lines.length) return kind === 'swarm' ? 'Swarm what? Like: swarm find the price of milk ; find the price of eggs' : 'Do what? Like: do find the price of milk on example.com';
  if (engine.busy || engine.looping || selftesting) return 'Spider is busy: send stop first, or wait until it finishes.';
  if (!silk.writable()) return 'Spider will not act until its ledger is looked at (at the PC).';
  setMode(kind);
  $('#task').value = lines.join('\n');
  go({ from: channel }).catch((e) => log('✗', String((e && e.message) || e)));    // the answer goes now; you hear again when it ends (Notifications)
  return kind === 'swarm'
    ? `Starting a swarm of ${lines.length} task${lines.length === 1 ? '' : 's'}${details ? ': ' + clean(lines.join(' · '), 200) : ''}. Each asks for your Allow as usual.`
    : `Starting the task${details ? ': ' + clean(lines[0], 160) : ''}. ${settings.remoteHere === true ? 'It picks its tab the way Go does at the PC' : 'It works in a new tab'} and asks for your Allow as usual.`;
}

// "screen" (6.1): a picture of the page each running task works on, to your phone. In a swarm,
// one for each worker that works now (at most 4 for one command; "screen 2": worker 2 only).
// The ledger says how many pictures went, never what they show.
async function remoteScreen(arg, details) {
  if (!(engine.busy || engine.looping)) return 'Spider is idle: there is no page to show.';
  const n = parseInt(String(arg || '').replace(/^#/, ''), 10);
  const workers = engine.workers || [];
  let list = workers.length ? workers.filter((w) => !Number.isFinite(n) || (w.worker && w.worker.n === n)) : [engine];
  if (!workers.length && Number.isFinite(n) && n !== 1) return 'No swarm runs now: send screen alone for the page Spider works on.';
  if (!list.length) return `No swarm worker #${n} works now.`;
  list = list.slice().sort((a, b) => ((a.worker && a.worker.n) || 0) - ((b.worker && b.worker.n) || 0));
  const more = list.length > 4 ? list.length - 4 : 0;
  const sent = [], not = [];
  for (const e of list.slice(0, 4)) {
    const who = e.worker ? `#${e.worker.n}` : '';
    const pic = await e.livePicture({ quality: 60 });
    if (!pic.ok) { not.push(`${who ? who + ': ' : ''}${pic.why}`); continue; }
    const words = [who, pic.tid, pic.step ? 'step ' + pic.step : ''].filter(Boolean).join(' · ') + (details && pic.title ? ` · ${siteWords(pic.title, 100)}` : '');
    const r = await remote.sendPicture(RM.pictureBytes(pic.b64), words, `spider-${pic.tid || 'page'}${who ? '-' + e.worker.n : ''}-step${pic.step || 0}.jpg`);
    // 6.5.2: what leaves this PC is drawn: a move out to Phone, red when your topic did not take it
    engine.move('phone', 'sent', r.ok ? `Picture of ${who ? 'worker ' + who + "'s page" : 'the page'} to your phone (${[pic.tid, pic.step ? 'step ' + pic.step : ''].filter(Boolean).join(', ') || 'now'})`
      : `A picture your topic did not take${r.status ? ' (it answered ' + r.status + ')' : ''}`, { who: 'pictures', color: r.ok ? '' : 'error', worker: e.worker ? e.worker.n : 0 });
    if (r.ok) sent.push(who || pic.tid || 'the page');
    else not.push(`${who ? who + ': ' : ''}your topic did not take the picture${r.status ? ` (it answered ${r.status}${r.status === 413 ? ': too big for it' : ''})` : ''}`);
    debug('remote', 'picture', { worker: e.worker ? e.worker.n : 0, tid: pic.tid, kb: pic.kb, how: pic.how, ok: !!r.ok, status: r.status || 0 }, 1);
  }
  const out = [];
  if (sent.length) out.push(`Sent ${sent.length} picture${sent.length === 1 ? '' : 's'}${workers.length ? ' (' + sent.join(', ') + ')' : ''}.`);
  if (not.length) out.push(`No picture: ${not.join('; ')}.`);
  if (more) out.push(`${more} more worker${more === 1 ? '' : 's'}: send screen <number> for one of them.`);
  return out.join(' ');
}

async function remoteTab(task) {
  const want = pageInTask(task);
  const url = want && (isWebUrl(want) || spiderPage(want)) ? want : 'https://duckduckgo.com/';
  const brain = engine.brainState || {};
  const wins = await chrome.windows.getAll({ windowTypes: ['normal'] }).catch(() => []);
  const win = wins.find((x) => x.id !== brain.win && x.focused) || wins.find((x) => x.id !== brain.win);
  return chrome.tabs.create(Object.assign({ url, active: true }, win ? { windowId: win.id } : {}));
}

function brainList() {
  const p = brainChoices(adapters, settings.ais, 'plan');
  return p.web.concat(p.built);
}
function brainWords() {
  return `The brain is ${engine.label(settings.brain)}. Choices: ${brainList().map((n) => engine.label(n)).join(', ')}.`;
}

async function remoteBrain(arg, channel) {
  const want = String(arg || '').trim().toLowerCase();
  const all = brainList();
  const alias = { own: 'spider', 'spider': 'spider', "spider's own brain": 'spider', 'no ai': 'spider', none: 'spider', local: 'local', 'local ai': 'local', 'this pc': 'local' };
  const label = (n) => String(engine.label(n)).toLowerCase();
  const pick = (alias[want] && all.includes(alias[want]) && alias[want])
    || all.find((n) => n.toLowerCase() === want || label(n) === want)
    || all.find((n) => n.toLowerCase().startsWith(want) || label(n).startsWith(want));
  if (!pick) return `No brain called "${clean(arg, 30)}". Choices: ${all.map((n) => engine.label(n)).join(', ')}.`;
  if (engine.busy || engine.looping) return 'Spider is busy: the brain changes between tasks (send stop first, or wait).';
  if (pick === settings.brain) return `The brain is already ${engine.label(pick)}.`;
  await saveSettings({ brain: pick }, { where: 'remote: ' + (RM.CHANNELS[channel] || channel) });
  return `The brain is now ${engine.label(pick)}.`;
}

// Who sent a SPHERE command: Spider's own SPHERE page, or the bridge on the SPHERE website
// (the addresses sphere-bridge.js runs on: this PC, and cavemanfocus.si). Nobody else.
function sphereChannel(sender) {
  if (!sender || sender.id !== chrome.runtime.id) return '';
  const url = String(sender.url || (sender.tab && sender.tab.url) || '');
  if (url.startsWith(chrome.runtime.getURL('sphere.html'))) return 'page';
  try {
    const u = new URL(url);
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return 'sphere';
    if (u.protocol === 'https:' && (u.hostname === 'cavemanfocus.si' || u.hostname === 'www.cavemanfocus.si')) return 'sphere';
  } catch (e) { /* not a web page */ }
  return '';
}

function startRemote() {
  remote = new RM.RemoteLink({ settings: () => settings, onCommand: (text, ch) => runRemote(text, ch), log,
    onReplied: (text, ok) => noteAnswered('phone', text, ok),            // 6.5.3: the answer going back, a move of its own
    debug: (what, data, lvl) => debug('remote', what, data, lvl) });
  // The live feed (6.1): only from the panel that listens, only to your command topic, only while
  // "Take commands from your phone" is on and "Live feed of each step to your phone" says so.
  liveFeed = new LiveFeed({
    settings: () => settings,
    send: (text, o) => remote.sendLive(text, !!(o && o.urgent)).then((ok) => {
      // 6.5.2: each live message is a move out to Phone (the words are the step you see here anyway)
      engine.move('phone', 'sent', ok ? `Live message to your phone: ${String(text || '').split('\n')[0].slice(0, 90)}` : 'A live message your topic did not take',
        { who: 'live feed', color: ok ? '' : 'error' });
      return ok;
    }),
    canSend: () => remoteHolder && remote.on(),
    busy: () => !!(engine && (engine.busy || engine.looping)),
    // a card's phone alert goes to the same topic now (Settings, Notifications): it says the card, the feed need not
    alertCovers: () => settings.notify !== false && /^https?:\/\//.test(String(settings.phoneUrl || '')) &&
      RM.topicUrl({ phoneUrl: settings.phoneUrl }) === RM.topicUrl(settings) && away(),
    note: (what, data) => {
      debug('live', what, data, 1);                      // (everything that leaves this PC shows in the Debug page's log)
      if (what === 'task') silkRemote(`LIVE ${data.tid} :: ${data.messages} message${data.messages === 1 ? '' : 's'} to your phone`);
    },
  });
  const listen = () => { remoteHolder = true; remote.start(); return new Promise(() => {}); };     // held while this panel is open
  if (globalThis.navigator && navigator.locks) navigator.locks.request('spider-remote-listener', listen).catch(() => {});
  else listen();
  chrome.runtime.onMessage.addListener((m, sender, reply) => {
    if (!m || m.type !== 'sphere-command' || !remoteHolder) return undefined;
    const ch = sphereChannel(sender);
    if (!ch) return undefined;
    runRemote(String(m.command || '').slice(0, 300), ch)
      .then((text) => { reply({ ok: true, text: text || '' }); if (text) noteAnswered(ch, text, true); }, (e) => reply({ ok: false, text: String((e && e.message) || e) }));
    return true;                                   // the answer comes later
  });
}

async function openDesktop(show) {
  try {
    const r = await desk.open(show);
    log('🖥', `Spider is on your desktop: Spider Desktop ${r.version} answered in ${r.ping_ms} ms${r.started ? ' (it was just started)' : ''}.`);
    showHelper();
    return r;
  } catch (e) {
    log('ℹ', 'Spider Desktop could not open: ' + String(e.message || e));
    showHelper();
    return null;
  }
}

// A task filled in from SPHERE: the words wait in the box until you press Go.
function prefillFrom(where, m, text) {
  if (Object.prototype.hasOwnProperty.call(HINTS, m) && m !== mode && !(engine && (engine.busy || engine.looping))) setMode(m);
  const box = $('#task');
  if (typeof text === 'string' && text) box.value = text.slice(0, 2000);
  box.focus();
  try { box.setSelectionRange(box.value.length, box.value.length); } catch (e) { /* */ }
  toast(engine && (engine.busy || engine.looping) ? `From ${where}: Spider is busy; your words wait in the box` : `From ${where}: check the words, then press Go`, 'info');
}
function openSheet(which, find) {
  if (which === 'silk') return showEvidence(find || '');
  const btn = { helper: '#helperbtn', skills: '#skillsbtn', sched: '#schedbtn' }[which];
  if (btn) $(btn).click();
}

// The owner's bay (lib/bay.js): the map and key, developer tools, every setting,
// serial and fun. Optional: if lib/bay.js is left out of a build, the panel works the same.
let bayMod = null;            // 6.5.5: the lab reads what the bay's map drew (window.spider.bayMap)
function mountBay() {
  import('./lib/bay.js').then((m) => (bayMod = m).mount($('#bay'), {
    settings: () => settings, save: (patch) => saveSettings(patch, { where: "owner's bay" }),
    silk: () => silk, helper, engine: () => engine, desk: () => desk, state: () => state, mode: () => mode,
    toast, log, openView, openOwnPage, showEvidence, renderSilkSheet,
  })).catch((e) => { debugError('panel', e, { part: 'bay' }); $('#bay').classList.add('hidden'); });
}

async function main() {
  catchPageErrors('panel');
  cleanUp();
  await loadSettings();
  emblem = new Emblem($('#emblem'), { size: 34, calm: () => (settings && settings.reduceMotion === true) || prefersCalm() });
  configureDebug(settings);
  helper.trace = settings.traceHelper === true;
  setOwnPagesAllowed(settings.ownPages === true);
  silk = new Silk();
  silk.setTamperRule(settings.tamperLock);
  silk.setCheckRule(settings.ledgerCheck !== false);
  silk.onChange(showSilk);
  await silk.init();
  movesKnow();                                               // 6.5.1: the clock's face on "Spider at work" (your schedules)
  movesSend();                                               // 6.5.1: a SPHERE already open starts again from this panel's moves (none yet)
  movesRest();                                               // 6.5.5: Spider at work shows Spider resting until the first task
  listenForDebugPage();
  engine = new Engine({ silk, ui, settings, adapters, helper });
  syncSphere();
  startRemote();                       // your phone, messages and SPHERE (Settings, Remote control: all off as Spider ships)
  // Closing the panel stops Spider's work here, so the website hears "idle" (if it may hear anything).
  addEventListener('pagehide', () => {
    if (settings && settings.sphereSiteState === true) chrome.storage.local.set({ sphereLive: { state: 'idle', step: 0, route: '', at: Date.now() } }).catch(() => {});
  });
  desk = new Desktop({ helper, engine, silk, log, settings: () => settings, waiting: () => state.waiting, onStop: stopAll,
    onPause: (from, want) => pauseOrResume(from, want), press: pressFromDesktop, runTask: taskFromDesktop });
  helper.onEvent((kind, data) => { desk.onEvent(kind, data).catch((e) => log('ℹ', 'Spider Desktop: ' + String(e.message || e))); });
  helper.onChange(showHelper);
  helper.onChange(() => { if (helper.ready) desk.reconnect(); });
  helper.onChange(() => { if (helper.ready) warnOtherCopies(); });     // 6.6
  showHelper();
  helper.connect().then(async () => {
    await noteVersion().catch(() => {});
    await installStarter().catch((e) => log('ℹ', 'Could not add the starter skills: ' + String(e.message || e)));
    if (!helper.ready) return;
    if (settings.desktop !== false) await openDesktop(true);    // Spider's note on your desktop
    await syncSkills(true).catch(() => {});        // skill folders you dropped in while Spider was closed
    await checkUpdate();
  }).catch(() => {});
  await engine.loadBrain();
  showSilk();
  for (const n of startNotes) log('⚙', n);
  debug('panel', 'start', { version: R.VERSION, notes: startNotes.length, loosened: SET.loosened(settings).length }, 1);
  if (!silk.broken) {
    const cut = await engine.markInterrupted();
    if (cut.length) log('ℹ', `Last time, ${cut.join(', ')} was cut off when Spider closed. It is marked in silk.`);
    await offerResume(cut);
  }
  fillSelectors();
  applyLook();
  showProtections();
  const vb = $('#verbadge'); if (vb) vb.textContent = R.VERSION;
  setMode('do');
  setStatus('Idle');
  showAuto();
  const due = new URLSearchParams(location.search).get('run');      // opened by a schedule
  if (due) setTimeout(() => queueSchedule(due), 1500);
  $('#themebtn').addEventListener('click', async () => {
    const next = settings.theme === 'light' ? 'dark' : 'light';
    await saveSettings({ theme: next });
    applyTheme(next);
  });
  $('#silkbtn').addEventListener('click', () => { $('#silkbox').classList.remove('hidden'); renderSilkSheet(); });
  $('#closesilk').addEventListener('click', () => $('#silkbox').classList.add('hidden'));
  $('#silkfind').addEventListener('input', () => renderSilkSheet());
  $('#silkkind').addEventListener('change', () => renderSilkSheet());
  $('#silkreverify').addEventListener('click', async () => {
    const v = await silk.verify({ force: true });               // you asked: check it whatever the setting
    if (silk.db) await renderSilkSheet().catch(e => { $('#silkverifytxt').textContent = e.message; });
    toast(v.ok ? `Silk intact (${v.count} entries)` : (v.msg || 'Silk verification failed'), v.ok ? 'good' : 'warn');
  });
  $('#silkpycheck').addEventListener('click', async () => {
    if (!helper.ready) { toast('Helper is not set up yet', 'warn'); return; }
    try {
      const r = await helper.call('silk.verify', { text: await silk.exportText() }, 30000);
      $('#silkverifytxt').className = 'silkverify ' + (r.intact ? 'ok' : 'bad');
      $('#silkverifytxt').textContent = 'Python verifier: ' + r.msg;
      toast(r.intact ? 'Python verified silk ✓' : 'Python found a break!', r.intact ? 'good' : 'warn');
    } catch (e) { toast('Verify failed: ' + e.message, 'warn'); }
  });
  $('#silkexport').addEventListener('click', async () => download('silk_ledger.txt', await silk.exportText()));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      for (const id of ['#helperbox', '#silkbox', '#skillsbox', '#schedbox']) $(id).classList.add('hidden');
    }
  });
  $('#autoallow').addEventListener('change', async (e) => {
    const on = e.target.checked;
    await saveSettings({ autoAllow: on }, { quiet: true });
    showAuto();
    await silk.append('KEEPER', 'DECISION', on
      ? `SETTING auto-allow ON after ${settings.autoSecs}s (ordinary steps and plans; risky steps still wait)`
      : 'SETTING auto-allow OFF');
    log('⏱', on ? `Auto-allow is ON: ordinary steps go ahead after ${settings.autoSecs}s unless you click Skip, Stop or Wait.` : 'Auto-allow is OFF: Spider waits for your click.');
    if (!on) ui.pauseAuto();     // a countdown running right now stops
  });

  for (const b of document.querySelectorAll('#modes button')) b.addEventListener('click', () => setMode(b.dataset.mode));
  for (const b of document.querySelectorAll('#views button[data-view]')) b.addEventListener('click', () => openView(b.dataset.view));
  $('#m_evidence').addEventListener('click', () => showEvidence(engine && engine.live && engine.live.tid));
  $('#m_sphere').addEventListener('click', () => openView('sphere.html' + (engine && engine.live && engine.live.tid ? '#task=' + encodeURIComponent(engine.live.tid) : '')));
  mountBay();
  // SPHERE and MILLENNIUM can ask for a self-test; it still shows its plan here first.
  // SPHERE's "What you can do here" can also fill in a task or open a sheet (5.0):
  // never run anything; your Go is still the start.
  R.listen((m) => {
    if (!m || m.type !== 'cmd') return;
    if (m.cmd === 'selftest') {
      // 6.6.1: a piece (or a few checks) proven again; "busy" goes back so the page asking can say so
      const busy = !!(engine.busy || engine.looping || selftesting);
      R.emit('ack', { cmd: 'selftest', busy, blocks: m.blocks || null });
      if (!busy) proveIt(m.blocks || m.checks ? { blocks: m.blocks || undefined, checks: m.checks || undefined, label: m.label || undefined } : {});
    }
    else if (m.cmd === 'prefill') { R.emit('ack', { cmd: 'prefill' }); prefillFrom('SPHERE', m.mode, m.text); }
    else if (m.cmd === 'open') { R.emit('ack', { cmd: 'open' }); openSheet(m.sheet, m.find); }
    else if (m.cmd === 'checkais') { R.emit('ack', { cmd: 'checkais' }); $('#checkais').click(); }
    else if (m.cmd === 'resume-show') {                       // 6.6.2: SPHERE's cut-off task: the panel shows its offer (you click Resume it here)
      const on = !!state.resume && (!m.tid || state.resume.tid === m.tid) && !$('#resume').classList.contains('hidden');
      R.emit('ack', { cmd: 'resume-show', said: on ? `The Spider panel shows the offer: click "Resume it" there (or the knot on Spider at work).`
        : `The Spider panel has no offer for ${m.tid || 'it'} now: it was resumed or dismissed, or another task started since.` });
      if (on) { const b = $('#resume'); b.scrollIntoView({ block: 'nearest' }); b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); }
    }
    else if (m.cmd === 'web-sync') R.emit('web', webSnapshot());          // SPHERE joined late: the web so far
    else if (m.cmd === 'moves-sync') movesSend();            // 6.5: SPHERE joined late: the moves so far
    else if (m.cmd === 'input-sync') showInput();            // 6.6.2: SPHERE joined late: who has the mouse and keyboard
  });
  $('#proveit').addEventListener('click', () => proveIt());
  // 6.5.1: the film of the last task (Spider at work): play it again, or stop it
  $('#mv_film').addEventListener('click', () => {
    const v = movesBoard();
    if (!v) return;
    if (v.film) v.filmStop(); else v.filmPlay();
    movesWords(); movesTicker();
  });
  $('#resumego').addEventListener('click', resume);
  $('#resumeno').addEventListener('click', async () => { $('#resume').classList.add('hidden'); const id = state.resume?.tid; state.resume = null; cutShow(null); if (id) await R.clearCurrent(id); });
  $('#helperbtn').addEventListener('click', () => { showHelper(); $('#helperbox').classList.remove('hidden'); });
  $('#closehelper').addEventListener('click', () => $('#helperbox').classList.add('hidden'));
  $('#helperretry').addEventListener('click', async () => { $('#helpertxt').textContent = 'Checking...'; await helper.connect(); showHelper(); });
  $('#copycmd').addEventListener('click', () => navigator.clipboard.writeText(helper.installCommand()).then(() => log('✓', 'Install line copied. Paste it into PowerShell.')));
  $('#skillsbtn').addEventListener('click', async () => { $('#skillsbox').classList.remove('hidden'); await syncSkills(true); renderSkills(); });
  $('#closeskills').addEventListener('click', () => $('#skillsbox').classList.add('hidden'));
  $('#skilladdgo').addEventListener('click', async () => {
    try {
      const recs = await addSkillFrom($('#skilladd').value);
      if (recs.length === 1) log('📚', `Skill added: ${recs[0].name} (${SK.stageOf(recs[0])}).`);
      else if (recs.length) log('📚', `${recs.length} skills added: ${recs.map((r) => r.name).join(', ')}.`);
      if (recs.length) $('#skilladd').value = '';
    }
    catch (e) { log('✗', String(e.message || e)); alert(String(e.message || e)); }
    renderSkills();
  });
  $('#skillsync').addEventListener('click', async () => { await syncSkills(false); renderSkills(); });
  $('#skillfind').addEventListener('input', () => renderSkills());
  $('#k_learn').addEventListener('change', (e) => saveSettings({ learn: e.target.checked }));
  $('#k_replay').addEventListener('change', (e) => saveSettings({ replay: e.target.checked }));
  $('#k_guess').addEventListener('change', async (e) => {
    await saveSettings({ guess: e.target.checked });
    await silk.append('KEEPER', 'DECISION', `SETTING guessing ${e.target.checked ? 'ON' : 'OFF'}`);
  });
  $('#schedbtn').addEventListener('click', () => { $('#schedbox').classList.remove('hidden'); schedFormKind(); renderSchedules(); });
  $('#closesched').addEventListener('click', () => $('#schedbox').classList.add('hidden'));
  $('#sc_kind').addEventListener('change', schedFormKind);
  $('#sc_when').addEventListener('change', schedFormKind);
  $('#sc_add').addEventListener('click', addScheduleFromForm);
  $('#sc_here').addEventListener('click', async () => { const t = await workTab(); if (t && workable(t.url)) $('#sc_url').value = t.url; });
  $('#reportbtn').addEventListener('click', async () => {
    const note = await ui.ask('What went wrong? A few words help (or leave it empty). Spider makes one file with what it was doing, its log, silk and any errors. Passwords are never in it.');
    if (note == null) { clearWaiting(); setStatus('Idle'); return; }
    await report(note);
    setStatus('Idle');
  });
  $('#updatego').addEventListener('click', () => installUpdate().catch((e) => log('✗', 'The update did not install: ' + e.message)));
  $('#updateno').addEventListener('click', () => { $('#update').classList.add('hidden'); });
  chrome.runtime.onMessage.addListener((m, sender, reply) => { if (m && m.type === 'run-schedule') { queueSchedule(m.id); reply && reply({ ok: true }); } });
  $('#go').addEventListener('click', go);
  $('#task').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go(); });
  $('#stop').addEventListener('click', () => stopAll('panel'));
  $('#pausebtn').addEventListener('click', () => pauseOrResume('the panel'));
  $('#deskbtn').addEventListener('click', () => openDesktop(true));
  $('#savesilk').addEventListener('click', async () => download('silk_ledger.txt', await silk.exportText()));
  $('#checkais').addEventListener('click', async () => {
    if (engine.busy) return;
    log('🔎', 'Checking your AIs (nothing is sent)...');
    // your AIs, and a brain built into Spider when it is your brain or judge (6.0)
    await engine.checkAIs([...new Set(settings.ais.concat([settings.brain, settings.judge].filter((n) => n && (adapters[n] || {}).builtin)))]);
  });
  $('#popout').addEventListener('click', () => createWindow({ url: chrome.runtime.getURL('panel.html'), type: 'popup',
    width: Math.min(440, screen.availWidth || 440), height: Math.min(860, screen.availHeight || 860) }));   // never taller than the screen
  $('#settingsbtn').addEventListener('click', () => openSettingsPage());
  $('#debugbtn').addEventListener('click', () => openOwnPage('debug.html'));
  window.addEventListener('beforeunload', () => { if (engine.busy || engine.looping) engine.stop('closing'); });
  // ---- Boba loop fields
  $('#bobaurl').value = settings.bobaUrl || '';
  $('#project').value = settings.project || '';
  $('#loopruns').value = settings.loopRuns || 10;
  $('#bobaurl').addEventListener('change', () => saveSettings({ bobaUrl: $('#bobaurl').value.trim() }));
  $('#project').addEventListener('change', () => saveSettings({ project: $('#project').value.trim() }));
  $('#loopruns').max = String(SET.def('loopRuns').max);                 // the panel's boxes allow what Settings allows
  $('#crawlpages').max = String(SET.def('crawlPages').max);
  $('#loopruns').addEventListener('change', () => saveSettings({ loopRuns: Math.max(1, Math.min(SET.def('loopRuns').max, +$('#loopruns').value || 10)) }));
  $('#bobahere').addEventListener('click', async () => {
    // Copy the exact address of the Boba chat you have open (no retyping, no I-vs-l mix-ups).
    const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    let tab = active && /boba/i.test(active.url || '') && active.windowId !== engine.brainState.win ? active : null;
    if (!tab) {
      // the Boba tab you used most recently, in any of your windows (not Spider's own)
      const found = (await chrome.tabs.query({}))
        .filter((t) => t.windowId !== engine.brainState.win && /boba/i.test(t.url || '') && /^https?:/.test(t.url || ''))
        .sort((a, b) => (/[?&]chat=/.test(b.url) - /[?&]chat=/.test(a.url)) || ((b.lastAccessed || 0) - (a.lastAccessed || 0)));
      tab = found[0] || null;
    }
    if (!tab) { log('✎', 'Open your Boba chat in a tab first, then click "Use my open Boba tab" again.'); return; }
    $('#bobaurl').value = tab.url;
    await saveSettings({ bobaUrl: tab.url });
    log('✓', `Boba chat set: ${tab.url}`);
  });
  $('#bobacheck').addEventListener('click', async () => {
    const url = $('#bobaurl').value.trim();
    if (!isWebUrl(url)) { log('✎', 'Paste your Boba chat address first.'); return; }
    if (engine.busy || engine.looping) return;
    await saveSettings({ bobaUrl: url });
    log('🔎', 'Checking Boba (nothing is sent)...');
    try { await engine.checkBoba(url); } catch (e) { log('✗', String(e.message || e)); }
  });
}

// Hooks for the automated tests (and for curious Keepers in DevTools).
// The spider on the page (lib/crawler.js) holds a line to the panel that runs the task:
// when this panel closes or Spider is reloaded, the line drops and it leaves the page at
// once. A panel that is not running a task lets go of the line straight away. In a swarm the
// workers run the tasks (each with its own spider), so a line is held while any of them is.
const crawlPorts = new Set();
const anyCrawling = () => !!engine && (!!engine.crawling || (engine.workers || []).some((w) => w && w.crawling));
// 6.5.4: and only for a tab where one of those tasks has its spider (a page brought back by Back or Forward asks again)
const crawlsIn = (tabId) => !!engine && [engine].concat(engine.workers || []).some((w) => w && w.crawlHas && w.crawlHas(tabId));
chrome.runtime.onConnect.addListener((port) => {
  if (!port || port.name !== 'spider-crawler') return;
  const tabId = port.sender && port.sender.tab ? port.sender.tab.id : null;
  if (!anyCrawling() || (tabId != null && !crawlsIn(tabId))) {
    debug('crawl', 'line refused', { tab: tabId, why: anyCrawling() ? 'no task of Spider works in that tab now' : 'no task is running' });
    try { port.disconnect(); } catch (e) { /* gone */ }
    return;
  }
  crawlPorts.add(port);
  port.onDisconnect.addListener(() => crawlPorts.delete(port));
});

window.spider = {
  state: () => JSON.parse(JSON.stringify(state)),
  remote: () => (remote ? Object.assign(JSON.parse(JSON.stringify(remote.info)), { holder: remoteHolder, locked: pinLocked() }) : null),
  remoteCommand: (text, channel = 'phone') => runRemote(String(text), channel),
  whoAmI: (o) => whoAmI(o || {}),                                     // 6.6: Who am I
  // 6.6.2: the lab holds the mouse and keyboard the way a slow typing step would (the lab is not Windows: it cannot type)
  inputHold: async (who) => {
    if (labInput) { labInput(); labInput = null; }
    if (who) labInput = await inputLock.take(String(who), 'holding them for a lab test');
    return !!labInput;
  },
  pageSpiders: () => crawlPorts.size,
  web: () => (webView ? webView.state() : null),          // Spider's web (6.2)
  moves: () => movesState(),                               // Spider at work (6.5)
  movesFilm: (o) => movesFilm(o),                          // 6.5.1: the film of the last task
  movesList: (n = 80) => movesLog.snapshot(n),
  pics: () => [...pics.entries()].map(([id, p]) => ({ id, title: p.title, size: p.url.length, jpeg: p.url.startsWith('data:image/jpeg;base64,/9j/') })),   // 6.5.5
  bayMap: () => (bayMod && bayMod.mapState ? bayMod.mapState() : null),                                  // 6.5.5
  webView: () => webView,
  webMemory: {                                              // 6.3: what Spider remembers of each site (codes, never words)
    index: () => WM.memoryIndex(chrome.storage.local),
    load: (origin) => WM.loadMemory(chrome.storage.local, origin),
    forget: (origin) => WM.forgetMemory(chrome.storage.local, origin),
  },
  webSnapshot,
  lastFile: () => (lastFile ? { name: lastFile.name, text: lastFile.text } : null),
  desktop: () => desk,
  openDesktop,
  press: (label) => {
    const b = [...document.querySelectorAll('#waiting .btns button')].find((x) => x.textContent === label);
    if (!b) return false;
    b.click();
    return true;
  },
  answer: (text) => { const t = document.querySelector('#waiting textarea'); if (!t) return false; t.value = text; return window.spider.press('Send answer'); },
  setSettings: (patch) => saveSettings(patch, { where: 'automation' }),
  getSettings: () => plain(settings),
  settingsInfo: () => ({ loosened: SET.loosened(settings), meta: Object.assign({}, meta), notes: startNotes.slice() }),
  debugTrail: () => trail(),
  setMode,
  exportSilk: () => silk.exportText(),
  silkCount: () => silk.count,
  get engine() { return engine; },
  get silk() { return silk; },
  get helper() { return helper; },
  schedules: SC,
  runSchedule: (id) => runSchedule(id),
  queueSchedule,
  report,
  makeReport,
  checkUpdate,
  installUpdate,
  syncSkills,
  addSkillFrom,
  installStarter,
  guesses: G,
  selftest: (opts) => proveIt(Object.assign({ skipPlan: true }, opts || {})),
  resume,
  records: R,
  skills: SK,
};

main().catch((e) => {
  document.body.prepend(Object.assign(document.createElement('pre'), { textContent: 'Spider could not start: ' + (e.stack || e) }));
});
