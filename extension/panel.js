// panel.js -- the Spider panel: where you give jobs, say yes or no, and see
// everything Spider does. The engine runs here, so closing the panel is also
// a full stop.

import { Silk } from './lib/silk.js';
import { Engine } from './lib/engine.js';
import { loadAdapters } from './lib/ai.js';
import { download, isWebUrl, sleep, clean, workable, pageInTask, sameUrl, spiderPage } from './lib/util.js';
import * as SC from './lib/schedule.js';
import { notify } from './lib/notify.js';
import { board } from './lib/status.js';
import { Helper } from './lib/helper.js';
import * as R from './lib/records.js';
import { SelfTest } from './lib/selftest.js';
import * as SK from './lib/skills.js';
import * as G from './lib/guess.js';

const $ = (s) => document.querySelector(s);
const DEFAULTS = {
  ais: ['chatgpt', 'claude', 'gemini'],
  brain: 'chatgpt',
  judge: '',
  maxSteps: 30,
  answerTimeout: 240,
  pages: 6,
  closeBrain: false,               // keep ONE Spider window and reuse it
  searchUrl: 'https://html.duckduckgo.com/html/?q={q}',
  adapterOverrides: {},
  autoAllow: false,                // your toggle: allow ordinary steps by themselves after a countdown
  autoSecs: 10,
  bobaUrl: '',                     // your Boba chat (the dispatcher for work loops)
  project: 'Caveman Focus',
  loopRuns: 10,
  loopPause: 5,
  pyTimeout: 300,                  // longest a Python run may take (seconds)
  learn: true,                     // learn a skill from each task that works
  replay: true,                    // replay saved steps when the same task comes again
  notify: true,                    // notifications when Spider needs you or finishes
  notifyWhen: 'away',              // 'away': only when you're not looking at Spider; 'always'
  phoneUrl: '',                    // ntfy.sh address for phone alerts (optional)
  theme: 'dark',                   // 'dark' (Caveman Focus) or 'light'
  version: 3,
};
const HINTS = {
  do: 'Spider works in the tab you are looking at, using your own logins. It shows that page to the brain AI to pick each step, and asks you before every click or typing. Risky steps (send, buy, delete, log in) always ask. It never types passwords.',
  ask: 'Sends your question to the AIs you tick and cross-checks their answers. Spider shows you the plan first.',
  research: 'Searches the web, reads the best pages, and has your AIs answer from them with sources. Spider shows you the plan first.',
  crawl: 'Reads one website (that site only) into a single text file you can save. No AI is involved.',
  tools: 'Spider looks for a tool, Python package or AI skill that fits what you describe: first in what it already knows, then on GitHub. It reads the README or SKILL.md and records what it learned (Found, Understood, Available). It does not install or run anything. Opening pages asks you like any other step.',
  loop: 'Boba writes the work, Spider does it, back to back: Spider checks in with Boba, runs the task Boba hands back (with the brain you pick), reports the result, and asks for the next one, until Boba says there is nothing to do or the run limit is reached. Tasks start without asking you. Risky steps (send, buy, delete, post, log in) still wait for your click, and Spider never types passwords. Turn on Auto-allow for hands-free ordinary steps.',
};
const PLACEHOLDERS = {
  do: 'Tell Spider what to do here, e.g. "Find the price of the 3/8 drill bit on this page" or "Open my Google Drive and list my newest files"',
  ask: 'Your question for the AIs',
  research: 'What should Spider research?',
  crawl: 'https://example.com',
  loop: 'Optional note for Boba, e.g. "today, focus on the signup page"',
  tools: 'What should the tool do? e.g. "compare two spreadsheets and list the changed rows"',
};

let settings, adapters, silk, engine;
const helper = new Helper();
let selftesting = false;
let mode = 'do';
let pending = null;            // the card waiting for you
const state = { status: 'Starting', kind: 'idle', waiting: null, log: [], result: null };

// ---------------------------------------------------------------- the UI the engine talks to
function setStatus(text, kind) {
  state.status = text; state.kind = kind || 'idle';
  const el = $('#status');
  el.textContent = text;
  el.className = 'status ' + (kind || 'idle');
  $('#go').disabled = !!(engine && (engine.busy || engine.looping));
}

function toast(text, kind = 'good') {
  const t = el('div', 'toast ' + kind, text);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3200);
}

function log(icon, text) {
  if (/^Learned: /.test(text)) toast('📚 New skill learned');
  else if (/^Guessing/.test(text)) toast('🎯 Taking an educated guess', 'info');
  else if (/^That guess was wrong/.test(text)) toast('🎯 Guess missed: Spider noted it', 'warn');
  else if (/^\d+ skills added: /.test(text)) toast('📚 ' + text.split(':')[0]);
  const t = new Date();
  state.log.push({ icon, text, at: t.toISOString() });
  if (state.log.length > 300) state.log.shift();
  const li = document.createElement('li');
  const i = document.createElement('span'); i.className = 'i'; i.textContent = icon;
  const x = document.createElement('span'); x.textContent = text;
  const tm = document.createElement('span'); tm.className = 'tm'; tm.textContent = t.toTimeString().slice(0, 5);
  li.append(i, x, tm);
  const ol = $('#log');
  ol.append(li);
  while (ol.children.length > 200) ol.firstChild.remove();
  ol.scrollTop = ol.scrollHeight;
}

function clearWaiting() {
  pending = null;
  state.waiting = null;
  const w = $('#waiting');
  w.className = 'hidden';
  w.replaceChildren();
}

// Show a card and wait for one of its buttons. stopValue is what STOP returns.
// auto = seconds: count down, then answer autoValue by itself (your toggle).
// "Wait" (or turning the toggle off) pauses the countdown for this card.
function card({ type, head, title, text, lines, risky, buttons, input, stopValue, auto, autoValue, onPause, note, code }) {
  clearWaiting();
  const w = $('#waiting');
  w.className = risky ? 'risky' : '';
  const add = (cls, txt, tag = 'div') => { const d = document.createElement(tag); d.className = cls; d.textContent = txt; w.append(d); return d; };
  if (head) add('wh', head);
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
  state.waiting = { type, title: title || head, text, buttons: buttons.map((b) => b.label), auto: !!auto, autoLeft: auto || 0, paused: false, code: code || '' };
  if (!auto) tell('waiting', 'Spider needs you', title || head || 'A card is waiting', { tid: engine && engine.tid });
  R.emit('waiting', { title: title || head, type });
  try { w.scrollIntoView({ block: 'nearest' }); } catch (e) { /* */ }
  if (box) setTimeout(() => box.focus(), 50);
  return new Promise((resolve) => {
    const me = { resolve, stopValue, pause: null };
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

const ui = {
  status: setStatus,
  log,
  clearWaiting,
  cancelWaiting() { if (pending) { const p = pending; clearWaiting(); p.resolve(p.stopValue); } },
  pauseAuto() { if (pending && pending.pause) pending.pause(); },
  approve({ title, why, risky, canTrust, auto, onPause, code }) {
    const buttons = [{ label: 'Allow', value: 'allow', kind: 'go' }];
    if (canTrust) buttons.push({ label: 'Allow + trust this task', value: 'trust', kind: 'trust' });
    buttons.push({ label: 'Skip', value: 'skip' }, { label: 'Stop', value: 'stop', kind: 'stop' });
    return card({ type: 'approve', head: risky ? 'Spider wants to do this - check carefully:' : 'Spider wants to:', title,
      text: why ? 'Why: ' + why : '', risky, buttons, stopValue: 'stop', auto, autoValue: 'auto', onPause, code,
      note: risky && settings.autoAllow ? 'Risky steps always wait for your click, even with auto-allow on.' : '' });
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
    const box = $('#mission');
    if (!live || !live.tid) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    $('#m_tid').textContent = live.tid + (live.source ? ' · from ' + live.source : '');
    const cap = $('#m_cap');
    cap.textContent = live.cap || '';
    cap.className = 'cap ' + (live.state || '');
    $('#m_step').textContent = live.step ? 'step ' + live.step : '';
    $('#m_goal').textContent = live.task || '';
    $('#m_next').textContent = live.next || (live.state === 'done' ? 'finished' : '-');
    $('#m_last').textContent = live.state === 'done' || live.state === 'error' ? (live.result || live.last || '-') : (live.last || '-');
    const made = (live.made || []).join(', ');
    $('#m_maderow').classList.toggle('hidden', !made);
    $('#m_made').textContent = made;
    state.mission = { tid: live.tid, state: live.state, cap: live.cap, goal: live.task, next: live.next || '', last: live.last || '' };
  },
  result({ title, text, report, file, guess }) {
    state.result = { title, text, report: report || null, file: file ? file.name : null, guess: guess ? { id: guess.id, sure: guess.sure, said: null } : null };
    const r = $('#result');
    r.className = /problem|stopped/i.test(title) ? 'bad' : '';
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

// ---------------------------------------------------------------- settings
async function loadSettings() {
  const got = await chrome.storage.local.get('settings');
  const stored = got.settings || {};
  settings = Object.assign({}, DEFAULTS, stored);
  if ((stored.version || 1) < 2) {
    // Spider 2.0 closed its window after every task, so the next task had to
    // open a new one. Now one window is kept and reused.
    settings.closeBrain = false;
    settings.version = 2;
    await chrome.storage.local.set({ settings });
  }
  adapters = await loadAdapters(settings.adapterOverrides);
  settings.ais = settings.ais.filter((n) => adapters[n] && n !== 'boba');
  if (!settings.ais.length) settings.ais = DEFAULTS.ais.slice();
}

async function saveSettings(patch) {
  Object.assign(settings, patch || {});
  await chrome.storage.local.set({ settings });
  adapters = await loadAdapters(settings.adapterOverrides);
  if (engine) { engine.settings = settings; engine.adapters = adapters; }
  fillSelectors();
  if (document.querySelector('#autoallow')) showAuto();
  if (patch && 'project' in patch && document.activeElement !== $('#project')) $('#project').value = settings.project || '';
}

function fillSelectors() {
  const label = (n) => (adapters[n] && adapters[n].label) || n;
  const brain = $('#brain');
  brain.replaceChildren(...settings.ais.map((n) => new Option(label(n), n, false, n === settings.brain)));
  const judge = $('#judge');
  judge.replaceChildren(new Option('nobody', ''), ...settings.ais.map((n) => new Option(label(n), n, false, n === settings.judge)));
  const pick = $('#aipick');
  pick.replaceChildren(...settings.ais.map((n) => {
    const l = document.createElement('label');
    const c = document.createElement('input'); c.type = 'checkbox'; c.value = n; c.checked = true;
    l.append(c, document.createTextNode(label(n)));
    return l;
  }));
}

function chosenAIs() {
  return [...document.querySelectorAll('#aipick input:checked')].map((c) => c.value);
}

function renderSettings() {
  const box = $('#aiorder');
  const order = settings.ais.concat(Object.keys(adapters).filter((n) => !settings.ais.includes(n) && n !== 'boba'));
  box.replaceChildren(...order.map((n) => {
    const d = document.createElement('div');
    const c = document.createElement('input'); c.type = 'checkbox'; c.value = n; c.checked = settings.ais.includes(n);
    const lbl = el('span', 'ainame', (adapters[n] && adapters[n].label) || n);
    const up = document.createElement('button'); up.textContent = '↑'; up.title = 'Move up';
    up.onclick = () => { if (d.previousElementSibling) box.insertBefore(d, d.previousElementSibling); };
    const dn = document.createElement('button'); dn.textContent = '↓'; dn.title = 'Move down';
    dn.onclick = () => { if (d.nextElementSibling) box.insertBefore(d.nextElementSibling, d); };
    d.append(c, lbl, up, dn);
    return d;
  }));
  $('#s_maxsteps').value = settings.maxSteps;
  $('#s_autosecs').value = settings.autoSecs;
  $('#s_looppause').value = settings.loopPause;
  $('#s_timeout').value = settings.answerTimeout;
  $('#s_pages').value = settings.pages;
  $('#s_pytimeout').value = settings.pyTimeout;
  $('#s_notify').checked = settings.notify !== false;
  $('#s_phone').value = settings.phoneUrl || '';
  $('#s_close').checked = settings.closeBrain !== false;
  $('#s_search').value = settings.searchUrl;
  $('#s_adapters').value = Object.keys(settings.adapterOverrides || {}).length ? JSON.stringify(settings.adapterOverrides, null, 1) : '';
  const n = silk.pending.size;
  $('#pendingtxt').textContent = n ? `${n} message(s) to an AI never got an answer, so Spider won't resend them.` : 'No unanswered AI messages.';
  $('#clearpending').classList.toggle('hidden', !n);
}

async function saveSettingsFromForm() {
  let overrides = {};
  const raw = $('#s_adapters').value.trim();
  if (raw) {
    try {
      const o = JSON.parse(raw);
      for (const [k, v] of Object.entries(o)) {
        const base = adapters[k] || {};
        overrides[k] = Object.assign({}, base, v);
      }
    } catch (e) { alert('The AI site fixes are not valid JSON: ' + e.message); return; }
  }
  const ais = [...document.querySelectorAll('#aiorder input')].filter((c) => c.checked).map((c) => c.value);
  if (!ais.length) { alert('Tick at least one AI.'); return; }
  await saveSettings({
    ais,
    brain: ais.includes(settings.brain) ? settings.brain : ais[0],
    maxSteps: Math.max(5, +$('#s_maxsteps').value || 30),
    autoSecs: Math.max(3, Math.min(120, Math.round(+$('#s_autosecs').value || 10))),
    loopPause: Math.max(0, Math.min(600, Math.round(+$('#s_looppause').value || 0))),
    answerTimeout: Math.max(30, +$('#s_timeout').value || 240),
    pages: Math.max(1, Math.min(20, +$('#s_pages').value || 6)),
    pyTimeout: Math.max(10, Math.min(1800, Math.round(+$('#s_pytimeout').value || 300))),
    notify: $('#s_notify').checked,
    phoneUrl: /^https?:\/\//.test($('#s_phone').value.trim()) ? $('#s_phone').value.trim() : '',
    closeBrain: $('#s_close').checked,
    searchUrl: $('#s_search').value.trim() || DEFAULTS.searchUrl,
    adapterOverrides: overrides,
  });
  $('#settings').classList.add('hidden');
  showAuto();
  log('⚙', 'Settings saved.');
}

// ---------------------------------------------------------------- silk status
function showSilk() {
  const s = $('#silkstat');
  if (silk.broken) {
    s.className = 'silkstat bad';
    s.textContent = 'Silk ' + silk.broken;
    $('#silkbad').textContent = 'Spider\'s silk ledger is damaged, so Spider will not act. Click "Save silk" to keep a copy, and look at it before using Spider again.';
    $('#silkbad').classList.remove('hidden');
  } else {
    s.className = 'silkstat ok';
    s.textContent = `Silk: ${silk.count} entries, chain intact`;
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
  let [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (ok(active)) return active;
  const tabs = (await chrome.tabs.query({})).filter((t) => ok(t) && isWebUrl(t.url)).sort(recent);
  if (tabs[0]) return tabs[0];
  log('ℹ', 'No website tab was open, so Spider opened a search page (DuckDuckGo) to start from.');
  return chrome.tabs.create({ url: 'https://duckduckgo.com/', active: true });
}

// ---------------------------------------------------------------- modes and Go
function showAuto() {
  $('#autoallow').checked = !!settings.autoAllow;
  $('#autosecs').textContent = settings.autoSecs;
  $('#autobadge').classList.toggle('hidden', !settings.autoAllow);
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

async function renderSilkSheet() {
  const box = $('#silklist');
  const v = $('#silkverifytxt');
  v.className = 'silkverify ' + (silk.broken ? 'bad' : 'ok');
  v.textContent = silk.broken || `Chain intact · ${silk.count} entries · head ${silk.last.slice(0, 12)}…`;
  const rows = await silk.search({ query: $('#silkfind').value, kind: $('#silkkind').value, limit: 150 });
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

function setMode(m) {
  mode = m;
  for (const b of document.querySelectorAll('#modes button')) b.classList.toggle('on', b.dataset.mode === m);
  $('#hint').textContent = HINTS[m];
  $('#task').placeholder = PLACEHOLDERS[m];
  $('#brainrow').classList.toggle('hidden', !(m === 'do' || m === 'loop' || m === 'tools'));
  $('#looprow').classList.toggle('hidden', m !== 'loop');
  $('#go').textContent = m === 'loop' ? 'Start work loop' : 'Go';
  $('#aipick').classList.toggle('hidden', !(m === 'ask' || m === 'research'));
  $('#judgerow').classList.toggle('hidden', !(m === 'ask' || m === 'research'));
  $('#pagesrow').classList.toggle('hidden', m !== 'crawl');
  $('#projrow').classList.toggle('hidden', !(m === 'do' || m === 'loop' || m === 'tools'));
  renderRecent();
}

async function go() {
  const text = $('#task').value.trim();
  if (!text && mode !== 'loop') { $('#task').focus(); log('✎', 'Type what you want first.'); return; }
  if (engine.busy || engine.looping || selftesting) return;
  if (silk.broken) { showSilk(); return; }
  $('#result').className = 'hidden';
  state.result = null;
  setStatus('Starting', 'work');
  if (text) R.addTaskHistory(mode, text).then(renderRecent).catch(() => {});
  try {
    if (mode === 'do') {
      await saveSettings({ brain: $('#brain').value || settings.brain, project: $('#project').value.trim() || settings.project });
      const tab = await workTab(text);
      log('▶', `Task: ${text}`);
      log('🗂', `Working in: ${tab.title || tab.url}`);
      await engine.runAgent(text, tab.id, { project: settings.project });
    } else if (mode === 'ask' || mode === 'research') {
      const ais = chosenAIs();
      if (!ais.length) { log('✎', 'Tick at least one AI.'); setStatus('Idle'); return; }
      const judge = $('#judge').value || '';
      log('▶', `${mode === 'ask' ? 'Question' : 'Research'}: ${text}`);
      const r = mode === 'ask' ? await engine.askAll(text, ais, judge) : await engine.research(text, ais, judge);
      if (r.status === 'CANCELLED') { log('↷', 'Cancelled.'); setStatus('Idle'); }
    } else if (mode === 'loop') {
      const bobaUrl = $('#bobaurl').value.trim();
      const project = $('#project').value.trim() || 'my project';
      const runs = Math.max(1, Math.min(100, +$('#loopruns').value || 10));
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
      const r = await engine.crawl(url, Math.max(1, Math.min(200, +$('#crawlpages').value || 20)));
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
function showHelper() {
  const s = $('#helperstat');
  s.textContent = helper.summary();
  s.className = 'silkstat ' + (helper.ready ? 'ok' : (helper.state === 'unknown' ? '' : 'bad'));
  $('#helpertxt').textContent = helper.ready
    ? `Ready: helper ${helper.info.version}, Python ${helper.info.python}. Workspace: ${helper.info.workspace}. Desktop: ${helper.info.desktop ? 'on' : 'off (' + (helper.info.desktop_why || '') + ')'}.`
    : (helper.error || 'Checking...');
  $('#helpersteps').classList.toggle('hidden', helper.ready);
  $('#helpercmd').textContent = helper.installCommand();
}

function openView(page) {
  chrome.tabs.create({ url: chrome.runtime.getURL(page) });
}

async function proveIt(opts = {}) {
  if (engine.busy || engine.looping || selftesting) return null;
  const ok = opts.skipPlan ? true : await ui.plan('Prove it on this PC', [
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
    const t = new SelfTest({ engine, helper, ui, settings, hooks: { runSchedule, makeReport, notes: () => state.notes || [] } });
    const r = await t.run({ interactive: opts.interactive !== false, desktop: opts.desktop !== false, only: opts.only || null });
    const bad = r.records.filter((x) => x.pass === false);
    ui.result({ title: 'Self-test finished', text: `${r.env.label}\n${r.passed} passed, ${r.failed} failed, ${r.open} not run, in ${r.seconds}s.` +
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
  if (!cur || !cut.includes(cur.tid)) { if (cur) await R.clearCurrent(); return; }
  $('#resumetxt').textContent = `${cur.tid} was cut off${cur.steps.length ? ` after ${cur.steps.length} step(s)` : ''}: "${cur.task.slice(0, 160)}"` +
    (cur.source ? ` (from ${cur.source}${cur.loop ? ' loop ' + cur.loop : ''})` : '');
  $('#resume').classList.remove('hidden');
  state.resume = { tid: cur.tid, task: cur.task };
}

async function resume() {
  const cur = await R.loadCurrent();
  $('#resume').classList.add('hidden');
  state.resume = null;
  if (!cur || engine.busy || engine.looping) return;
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
async function tell(kind, title, message, extra) {
  if (!settings || settings.notify === false) return;
  if (kind === 'waiting' && !away()) return;
  const r = await notify(kind, title, message, settings, extra || {});
  state.notes = (state.notes || []).concat([{ kind, title, message: String(message || '').slice(0, 200), phone: !!(r && r.phone) }]).slice(-30);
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
      try { got = await SK.addRepo(v, helper); } catch (e) { why = String(e.message || e); }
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
  let ok = false;
  const doit = async () => {
    const list = await SC.loadSchedules();
    const s = list.find((x) => x.id === id);
    if (s && s.due > 0) { s.due -= 1; await SC.saveSchedules(list); ok = true; }
  };
  if (navigator.locks) await navigator.locks.request('spider-schedules', doit); else await doit();
  return ok;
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
      await runSchedule(q.id);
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

async function runSchedule(id) {
  const s = (await SC.loadSchedules()).find((x) => x.id === id);
  if (!s) return { status: 'GONE' };
  log('⏰', `Running "${s.name}" (${s.id}, ${SC.describeWhen(s.when)}).`);
  let res;
  try {
    if (s.kind === 'watch') res = await watchOnce(s);
    else if (s.kind === 'loop') {
      if (!isWebUrl(settings.bobaUrl)) throw new Error('set up the Boba loop first (Boba loop tab)');
      const r = await engine.runLoop({ bobaUrl: settings.bobaUrl, project: s.project || settings.project, note: s.text || '', runs: s.runs || settings.loopRuns, pause: settings.loopPause });
      res = { status: 'DONE', note: r.endReason };
      await tell('loop', 'Spider: work loop ended', r.endReason);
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
  const cur = (await SC.loadSchedules()).find((x) => x.id === id);
  await SC.updateSchedule(id, { last: { at: new Date().toISOString(), status: res.status, note: String(res.note || '').slice(0, 200) }, runs: ((cur && cur.runs) || 0) + 1 });
  await silk.append('SPIDER', 'NOTE', `SCHEDULE ${s.id} ran ${s.kind} -> ${res.status} :: ${clean(res.note || '', 150)}`);
  state.lastSchedule = Object.assign({ id }, res);
  renderSchedules();
  return res;
}

async function renderSchedules() {
  const list = await SC.loadSchedules();
  const box = $('#schedlist');
  if (!list.length) { box.replaceChildren(el('p', 'small', 'No schedules yet.')); return; }
  box.replaceChildren(...list.map((s) => {
    const d = el('div', 'sitem');
    d.append(el('b', '', `${s.name} (${s.id})`),
      el('div', 'muted', `${{ task: 'Task', watch: 'Watch', loop: 'Boba loop' }[s.kind]} · ${SC.describeWhen(s.when)} · next: ${s.enabled && s.next ? new Date(s.next).toLocaleString() : 'off'}`),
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
  $('#sc_textrow').classList.toggle('hidden', k === 'watch');
  $('#sc_urlrow').classList.toggle('hidden', k === 'loop');
  $('#sc_hererow').classList.toggle('hidden', k === 'loop');
  $('#sc_phraserow').classList.toggle('hidden', k !== 'watch');
  $('#sc_thenrow').classList.toggle('hidden', k !== 'watch');
  $('#sc_timerow').classList.toggle('hidden', !(w === 'daily' || w === 'weekdays'));
}

async function addScheduleFromForm() {
  const kind = $('#sc_kind').value, w = $('#sc_when').value, url = $('#sc_url').value.trim();
  const text = $('#sc_text').value.trim();
  if (kind === 'task' && !text) { alert('Type the task.'); return null; }
  if (kind === 'watch' && !isWebUrl(url)) { alert('Give the address of the page to watch.'); return null; }
  if (kind === 'loop' && !isWebUrl(settings.bobaUrl)) { alert('Set up the Boba loop first (Boba loop tab).'); return null; }
  const when = w === 'daily' ? { at: $('#sc_time').value || '08:00', days: [] } : w === 'weekdays' ? { at: $('#sc_time').value || '08:00', days: [1, 2, 3, 4, 5] } : { every: Number(w) };
  const name = $('#sc_name').value.trim() || (kind === 'watch' ? 'Watch ' + url.replace(/^https?:\/\//, '').slice(0, 40) : (kind === 'loop' ? 'Boba loop' : text.slice(0, 40)));
  const rec = await SC.addSchedule({ name, kind, text, url, phrase: $('#sc_phrase').value.trim(), then: $('#sc_then').value.trim(), when, project: settings.project });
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
  try { L.push('', '== Silk (last 250 entries) ==', ...(await silk.entries()).slice(-250).map((e) => `${e.seq} ${e.timestamp} ${e.actor} ${e.kind} ${e.summary}`)); } catch (e) { /* */ }
  const sk = Object.values(await SK.loadSkills()), sc = await SC.loadSchedules();
  L.push('', '== Skills and schedules ==', `${sk.length} skills: ${sk.map((x) => `${x.key}(${x.kind},${SK.stageOf(x)})`).slice(0, 60).join(', ')}`,
    ...sc.map((x) => `${x.id} ${x.kind} ${SC.describeWhen(x.when)} last=${x.last ? x.last.status + ' ' + x.last.note : '-'}`));
  const safe = Object.assign({}, settings, { phoneUrl: settings.phoneUrl ? '(set, not shown)' : '' });
  L.push('', '== Settings ==', JSON.stringify(safe));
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
    const z = (r.zips || []).find((x) => x.newer);
    state.update = z || null;
    $('#update').classList.toggle('hidden', !z);
    if (z) $('#updatetxt').textContent = `Spider ${z.version} is in your Downloads (${z.name}). You have ${r.current}. Install it? The current version is kept as a backup.`;
    return z || null;
  } catch (e) { return null; }
}

async function installUpdate(opts = {}) {
  const z = state.update;
  if (!z) return null;
  if (engine.busy || engine.looping || selftesting) { log('✎', 'Finish or stop the current job first.'); return null; }
  log('⬇', `Installing Spider ${z.version}...`);
  const r = await helper.call('update.apply', { path: z.path }, 180000);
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
  if (settings.lastVersion && settings.lastVersion !== v) {
    log('✓', `Updated: Spider ${settings.lastVersion} -> ${v}.`);
    R.addEvidence(R.envFrom(helper.info, settings.labRun), [{ block: 'UPD-APPLY', test: 'real use', pass: true, detail: `updated ${settings.lastVersion} -> ${v} on this PC` }]).catch(() => {});
  }
  if (settings.lastVersion !== v) await saveSettings({ lastVersion: v });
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

async function main() {
  cleanUp();
  await loadSettings();
  silk = new Silk();
  silk.onChange(showSilk);
  await silk.init();
  engine = new Engine({ silk, ui, settings, adapters, helper });
  helper.onChange(showHelper);
  showHelper();
  helper.connect().then(async () => {
    await noteVersion().catch(() => {});
    await installStarter().catch((e) => log('ℹ', 'Could not add the starter skills: ' + String(e.message || e)));
    if (!helper.ready) return;
    await syncSkills(true).catch(() => {});        // skill folders you dropped in while Spider was closed
    await checkUpdate();
  }).catch(() => {});
  await engine.loadBrain();
  showSilk();
  if (!silk.broken) {
    const cut = await engine.markInterrupted();
    if (cut.length) log('ℹ', `Last time, ${cut.join(', ')} was cut off when Spider closed. It is marked in silk.`);
    await offerResume(cut);
  }
  fillSelectors();
  applyTheme(settings.theme);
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
    const v = await silk.verify();
    renderSilkSheet();
    toast(v.ok ? `Silk intact (${v.count} entries)` : 'Silk chain broken!', v.ok ? 'good' : 'warn');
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
      for (const id of ['#helperbox', '#silkbox', '#skillsbox', '#schedbox', '#settings']) $(id).classList.add('hidden');
    }
  });
  $('#autoallow').addEventListener('change', async (e) => {
    const on = e.target.checked;
    await saveSettings({ autoAllow: on });
    showAuto();
    await silk.append('KEEPER', 'DECISION', on
      ? `SETTING auto-allow ON after ${settings.autoSecs}s (ordinary steps and plans; risky steps still wait)`
      : 'SETTING auto-allow OFF');
    log('⏱', on ? `Auto-allow is ON: ordinary steps go ahead after ${settings.autoSecs}s unless you click Skip, Stop or Wait.` : 'Auto-allow is OFF: Spider waits for your click.');
    if (!on) ui.pauseAuto();     // a countdown running right now stops
  });

  for (const b of document.querySelectorAll('#modes button')) b.addEventListener('click', () => setMode(b.dataset.mode));
  for (const b of document.querySelectorAll('#views button[data-view]')) b.addEventListener('click', () => openView(b.dataset.view));
  // SPHERE and MILLENNIUM can ask for a self-test; it still shows its plan here first.
  R.listen((m) => { if (m && m.type === 'cmd' && m.cmd === 'selftest') { R.emit('ack', { cmd: 'selftest' }); proveIt(); } });
  $('#proveit').addEventListener('click', () => proveIt());
  $('#resumego').addEventListener('click', resume);
  $('#resumeno').addEventListener('click', async () => { $('#resume').classList.add('hidden'); state.resume = null; await R.clearCurrent(); });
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
  $('#stop').addEventListener('click', () => {
    if (engine.busy || engine.looping || pending) { engine.stop(); log('■', 'STOP pressed.'); setStatus('Stopping', 'stop'); }
  });
  $('#savesilk').addEventListener('click', async () => download('silk_ledger.txt', await silk.exportText()));
  $('#checkais').addEventListener('click', async () => {
    if (engine.busy) return;
    log('🔎', 'Checking your AIs (nothing is sent)...');
    await engine.checkAIs(settings.ais);
  });
  $('#popout').addEventListener('click', () => chrome.windows.create({ url: chrome.runtime.getURL('panel.html'), type: 'popup', width: 440, height: 860 }));
  $('#settingsbtn').addEventListener('click', () => { renderSettings(); $('#settings').classList.toggle('hidden'); });
  $('#closesettings').addEventListener('click', () => $('#settings').classList.add('hidden'));
  $('#savesettings').addEventListener('click', saveSettingsFromForm);
  $('#clearpending').addEventListener('click', async () => {
    for (const fp of [...silk.pending.keys()]) await silk.append('KEEPER', 'DECISION', `CLEAR fp=${fp} resend allowed`);
    renderSettings();
    log('✓', 'Spider may resend those messages now.');
  });
  window.addEventListener('beforeunload', () => { if (engine.busy || engine.looping) engine.stop(); });
  // ---- Boba loop fields
  $('#bobaurl').value = settings.bobaUrl || '';
  $('#project').value = settings.project || '';
  $('#loopruns').value = settings.loopRuns || 10;
  $('#bobaurl').addEventListener('change', () => saveSettings({ bobaUrl: $('#bobaurl').value.trim() }));
  $('#project').addEventListener('change', () => saveSettings({ project: $('#project').value.trim() }));
  $('#loopruns').addEventListener('change', () => saveSettings({ loopRuns: Math.max(1, Math.min(100, +$('#loopruns').value || 10)) }));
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

  // ================================================================
  // DEV TOOLS, DEBUG, SYSTEM MAP, ALL SETTINGS, SERIAL & FUN
  // ================================================================
  const panelOpenedAt = new Date();

  // ---- section open/close wiring
  const devSections = [
    ['devtoolsbtn', 'devtools', 'closedevtools'],
    ['debugbtn', 'debugconsole', 'closedebug'],
    ['mapbtn', 'systemmap', 'closemap'],
    ['allsetbtn', 'allset', 'closeallset'],
    ['serialbtn', 'serial', 'closeserial'],
  ];
  for (const [btn, id, close] of devSections) {
    $('#' + btn).addEventListener('click', () => {
      $('#' + id).classList.toggle('hidden');
      if (id === 'devtools') fillDevTools();
      if (id === 'systemmap') fillSystemMap();
      if (id === 'allset') fillAllSettings();
      if (id === 'serial') fillSerial();
      if (id === 'debugconsole') fillDebug();
    });
    $('#' + close).addEventListener('click', () => $('#' + id).classList.add('hidden'));
  }

  // ---- DEV TOOLS ----
  function fillDevTools() {
    try {
      const m = chrome.runtime.getManifest();
      $('#dt_extid').textContent = chrome.runtime.id || '—';
      $('#dt_version').textContent = m.version || '—';
      $('#dt_manifest').textContent = 'MV' + (m.manifest_version || '?');
      $('#dt_profile').textContent = navigator.userAgent.match(/Chrome\/(\S+)/)?.[1] || '—';
      $('#dt_perms').textContent = (m.permissions || []).join(', ');
      $('#dt_cs').textContent = (m.content_scripts || []).map((cs) => cs.matches.join(', ')).join('; ') || 'none';
      chrome.management.getSelf((info) => {
        if (info) $('#dt_installtype').textContent = info.installType || '—';
      });
    } catch (e) { /* not available */ }
  }

  $('#dt_copyid')?.addEventListener('click', () => {
    navigator.clipboard.writeText(chrome.runtime.id).then(() => toast('Extension ID copied'));
  });
  $('#dt_manifest_view')?.addEventListener('click', () => {
    const pre = $('#dt_cdpresult');
    pre.textContent = JSON.stringify(chrome.runtime.getManifest(), null, 2);
  });

  // CDP commander
  $('#dt_cdpsend')?.addEventListener('click', async () => {
    const tab = $('#dt_cdptab').value;
    const method = $('#dt_cdpmethod').value.trim();
    const pre = $('#dt_cdpresult');
    if (!tab || !method) { pre.textContent = 'Pick a tab and enter a method.'; return; }
    let params = {};
    try { params = JSON.parse($('#dt_cdpparams').value.trim() || '{}'); } catch (e) { pre.textContent = 'Invalid JSON: ' + e.message; return; }
    try {
      const r = await chrome.debugger.sendCommand({ tabId: +tab }, method, params);
      pre.textContent = JSON.stringify(r, null, 2);
    } catch (e) { pre.textContent = 'Error: ' + (e.message || e); }
  });
  $('#dt_cdpattach')?.addEventListener('click', async () => {
    const tab = $('#dt_cdptab').value;
    if (!tab) return;
    try { await chrome.debugger.attach({ tabId: +tab }, '1.3'); toast('Debugger attached'); } catch (e) { toast(e.message, 'warn'); }
  });
  $('#dt_cdpdetach')?.addEventListener('click', async () => {
    const tab = $('#dt_cdptab').value;
    if (!tab) return;
    try { await chrome.debugger.detach({ tabId: +tab }); toast('Debugger detached'); } catch (e) { toast(e.message, 'warn'); }
  });

  // Storage browser
  $('#dt_storload')?.addEventListener('click', async () => {
    const all = await chrome.storage.local.get(null);
    const keys = Object.keys(all).sort();
    const list = $('#dt_storlist');
    list.replaceChildren();
    for (const k of keys) {
      const sz = JSON.stringify(all[k]).length;
      const d = el('div', 'ditem');
      d.append(el('span', 'dk', k), el('span', 'dv', typeof all[k] === 'object' ? JSON.stringify(all[k]).slice(0, 120) : String(all[k]).slice(0, 120)), el('span', 'ds', (sz / 1024).toFixed(1) + ' KB'));
      list.append(d);
    }
    $('#dt_storcount').textContent = keys.length + ' keys, ' + (JSON.stringify(all).length / 1024).toFixed(0) + ' KB total';
  });
  $('#dt_storexport')?.addEventListener('click', async () => {
    const all = await chrome.storage.local.get(null);
    download('spider-storage-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(all, null, 2));
    toast('Storage exported');
  });

  // Tab manager
  async function refreshTabs() {
    const tabs = await chrome.tabs.query({});
    const targets = await chrome.debugger.getTargets().catch(() => []);
    const attached = new Set(targets.filter((t) => t.attached && t.tabId).map((t) => t.tabId));
    const list = $('#dt_tablist');
    list.replaceChildren();
    const sel = $('#dt_cdptab');
    sel.replaceChildren();
    for (const t of tabs) {
      const d = el('div', 'ditem');
      const dot = el('span', 'dot ' + (attached.has(t.id) ? 'green' : 'gray'), '');
      d.append(dot, el('span', 'dk', '#' + t.id), el('span', 'dv', (t.title || '').slice(0, 60)), el('span', 'ds', t.status));
      list.append(d);
      const o = document.createElement('option');
      o.value = t.id; o.textContent = '#' + t.id + ' ' + (t.title || '').slice(0, 30);
      sel.append(o);
    }
  }
  $('#dt_tabload')?.addEventListener('click', refreshTabs);
  $('#dt_tabjson')?.addEventListener('click', async () => {
    const tabs = await chrome.tabs.query({});
    navigator.clipboard.writeText(JSON.stringify(tabs, null, 2)).then(() => toast('Tabs JSON copied'));
  });

  // Message inspector
  const msgLog = [];
  $('#dt_msglog')?.addEventListener('change', (e) => {
    if (e.target.checked) {
      helper._devLog = (dir, msg) => {
        msgLog.push({ dir, msg: JSON.stringify(msg).slice(0, 200), at: new Date().toISOString().slice(11, 23) });
        if (msgLog.length > 500) msgLog.shift();
        const d = el('div', 'ditem');
        d.append(el('span', 'dk', dir), el('span', 'dv mono', JSON.stringify(msg).slice(0, 200)), el('span', 'ds', new Date().toISOString().slice(11, 19)));
        $('#dt_msglist').append(d);
        if ($('#dt_msglist').children.length > 200) $('#dt_msglist').firstChild.remove();
      };
      toast('Message logging on', 'info');
    } else {
      helper._devLog = null;
      toast('Message logging off');
    }
  });
  $('#dt_msgclear')?.addEventListener('click', () => { msgLog.length = 0; $('#dt_msglist').replaceChildren(); });
  $('#dt_msgsend')?.addEventListener('click', () => $('#dt_msgrawrow').classList.toggle('hidden'));

  // Broadcast channel monitor
  let bcMonitor = null;
  $('#dt_bclog')?.addEventListener('change', (e) => {
    if (e.target.checked) {
      try {
        bcMonitor = new BroadcastChannel('spider');
        bcMonitor.onmessage = (ev) => {
          const d = el('div', 'ditem');
          d.append(el('span', 'dk', ev.data?.type || '?'), el('span', 'dv mono', JSON.stringify(ev.data).slice(0, 200)), el('span', 'ds', new Date().toISOString().slice(11, 19)));
          $('#dt_bclist').append(d);
          if ($('#dt_bclist').children.length > 100) $('#dt_bclist').firstChild.remove();
        };
        toast('BC monitor on', 'info');
      } catch (e) { /* not available */ }
    } else {
      if (bcMonitor) { bcMonitor.close(); bcMonitor = null; }
    }
  });
  $('#dt_bcclear')?.addEventListener('click', () => $('#dt_bclist').replaceChildren());
  $('#dt_bcemit')?.addEventListener('click', () => { R.emit('dev-test', { from: 'devtools', at: Date.now() }); toast('Test event sent'); });

  // ---- DEBUG CONSOLE ----
  function fillDebug() {
    const errList = $('#dbg_errors');
    errList.replaceChildren();
    for (const e of errors.slice(-50)) {
      const d = el('div', 'ditem'); d.append(el('span', 'dv mono', e)); errList.append(d);
    }
  }

  // JS eval console
  $('#dbg_run')?.addEventListener('click', async () => {
    const code = $('#dbg_input').value.trim();
    if (!code) return;
    try {
      const result = await eval('(async () => { ' + code + ' })()');
      $('#dbg_output').textContent = result === undefined ? '(undefined)' : typeof result === 'object' ? JSON.stringify(result, null, 2) : String(result);
    } catch (e) { $('#dbg_output').textContent = 'Error: ' + (e.stack || e.message || e); }
  });
  $('#dbg_input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); $('#dbg_run').click(); } });
  $('#dbg_clear')?.addEventListener('click', () => { $('#dbg_output').textContent = ''; });

  // Error history
  $('#dbg_errclear')?.addEventListener('click', () => { errors.length = 0; $('#dbg_errors').replaceChildren(); });
  $('#dbg_errexport')?.addEventListener('click', () => { navigator.clipboard.writeText(errors.join('\n')).then(() => toast('Errors copied')); });

  // DOM snapshot
  $('#dbg_domsnap')?.addEventListener('click', async () => {
    try {
      const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!active) { $('#dbg_domresult').textContent = 'No active tab'; return; }
      const [{ result: html }] = await chrome.scripting.executeScript({ target: { tabId: active.id }, func: () => document.documentElement.outerHTML });
      $('#dbg_domresult').textContent = html.slice(0, 8000) + (html.length > 8000 ? '\n... (' + html.length + ' chars total)' : '');
    } catch (e) { $('#dbg_domresult').textContent = 'Error: ' + e.message; }
  });
  $('#dbg_domcopy')?.addEventListener('click', () => {
    const t = $('#dbg_domresult').textContent;
    if (t) navigator.clipboard.writeText(t).then(() => toast('HTML copied'));
  });

  // Quick diagnostics
  $('#dbg_chkhelper')?.addEventListener('click', async () => {
    const start = Date.now();
    try { await helper.call('self.test', {}, 5000); $('#dbg_chkhelper_r').textContent = 'OK (' + (Date.now() - start) + 'ms)'; }
    catch (e) { $('#dbg_chkhelper_r').textContent = 'FAIL: ' + e.message; }
  });
  $('#dbg_chkstorage')?.addEventListener('click', async () => {
    try {
      const bytes = await chrome.storage.local.getBytesInUse(null);
      $('#dbg_chkstorage_r').textContent = (bytes / 1024).toFixed(0) + ' KB / 10 MB';
    } catch (e) { $('#dbg_chkstorage_r').textContent = e.message; }
  });
  $('#dbg_chksilk')?.addEventListener('click', async () => {
    try { const v = await silk.verify(); $('#dbg_chksilk_r').textContent = v.ok ? 'intact (' + v.count + ')' : 'BROKEN'; }
    catch (e) { $('#dbg_chksilk_r').textContent = e.message; }
  });
  $('#dbg_chktabs')?.addEventListener('click', async () => {
    const tabs = await chrome.tabs.query({});
    $('#dbg_chktabs_r').textContent = tabs.length + ' tabs';
  });
  $('#dbg_chkmem')?.addEventListener('click', async () => {
    try {
      if (performance.measureUserAgentSpecificMemory) {
        const m = await performance.measureUserAgentSpecificMemory();
        $('#dbg_chkmem_r').textContent = (m.bytes / 1048576).toFixed(1) + ' MB';
      } else {
        $('#dbg_chkmem_r').textContent = 'API not available';
      }
    } catch (e) { $('#dbg_chkmem_r').textContent = e.message; }
  });
  // AI event log
  $('#dbg_aiclear')?.addEventListener('click', () => $('#dbg_ailog').replaceChildren());
  $('#dbg_aiexport')?.addEventListener('click', () => {
    const items = [...$('#dbg_ailog').querySelectorAll('.ditem')].map((d) => d.textContent);
    if (items.length) download('spider-ai-trace.txt', items.join('\n'));
  });
  // Event stream export
  $('#dbg_evexport')?.addEventListener('click', () => download('spider-log.json', JSON.stringify(state.log, null, 2)));
  $('#dbg_evcsv')?.addEventListener('click', () => {
    const rows = ['icon,text,at', ...state.log.map((e) => `"${e.icon}","${(e.text || '').replace(/"/g, '""')}","${e.at}"`)];
    download('spider-log.csv', rows.join('\n'));
  });

  // ---- SYSTEM MAP ----
  function fillSystemMap() {
    // component status
    const extVer = R.VERSION;
    const hReady = helper.ready;
    const hInfo = helper.info;
    const setDot = (id, text, color) => {
      const el = $('#' + id);
      if (el) { el.textContent = text; el.className = 'devval'; el.style.color = `var(--${color})`; }
      const label = document.querySelector(`[data-comp="${id.replace('map_', '')}"]`);
      if (label) label.style.setProperty('--dot-color', `var(--${color})`);
    };
    setDot('map_ext', 'v' + extVer + ' loaded', 'green');
    setDot('map_helper', hReady ? 'v' + (hInfo?.version || '?') + ' connected' : 'not connected', hReady ? 'green' : 'red');
    setDot('map_desktop', hInfo?.desktop ? 'v' + hInfo.desktop : 'unknown', hInfo?.desktop ? 'green' : 'muted');
    setDot('map_mc', hInfo?.mc ? 'v' + hInfo.mc : 'check HP', hInfo?.mc ? 'green' : 'muted');
    setDot('map_clicker', hInfo?.clicker ? 'paired' : 'check HP', hInfo?.clicker ? 'green' : 'muted');
    setDot('map_sphere', 'view available', 'green');
    setDot('map_millennium', 'view available', 'green');
    setDot('map_lego', 'view available', 'green');
    setDot('map_silk', silk.count + ' entries, ' + (silk.broken ? 'BROKEN' : 'intact'), silk.broken ? 'red' : 'green');
    setDot('map_boba', settings.bobaUrl ? 'configured' : 'not set', settings.bobaUrl ? 'yellow' : 'muted');
    for (const ai of ['chatgpt', 'claude', 'gemini']) {
      const inList = settings.ais.includes(ai);
      setDot('map_' + ai, inList ? 'in AI list' : 'not selected', inList ? 'yellow' : 'muted');
    }
    const skCount = Object.keys(SK._cache || {}).length;
    setDot('map_skills', skCount + ' loaded', skCount ? 'green' : 'yellow');
    setDot('map_sched', 'engine ready', 'green');
    setDot('map_spin', 'bridge active', 'green');
    setDot('map_workbench', hReady ? 'Python ready' : 'needs helper', hReady ? 'green' : 'muted');

    // canvas map
    drawSystemMap();
  }

  function drawSystemMap() {
    const c = document.getElementById('map_canvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#070b18';
    ctx.fillRect(0, 0, W, H);

    const nodes = [
      { x: 200, y: 50,  r: 28, label: 'Spider\nExtension', color: '#4dabf7', sub: 'v' + R.VERSION },
      { x: 80,  y: 150, r: 20, label: 'Engine', color: '#f76707', sub: '813 lines' },
      { x: 200, y: 150, r: 20, label: 'Brain', color: '#ffd43b', sub: settings.brain },
      { x: 320, y: 150, r: 20, label: 'Silk', color: '#40c057', sub: silk.count + ' entries' },
      { x: 60,  y: 260, r: 18, label: 'Helper', color: '#3bc9db', sub: helper.ready ? 'connected' : 'off' },
      { x: 180, y: 260, r: 18, label: 'Skills', color: '#9775fa', sub: 'engine' },
      { x: 300, y: 260, r: 18, label: 'CDP', color: '#ff6b6b', sub: 'debugger' },
      { x: 60,  y: 370, r: 16, label: 'Desktop', color: '#e599f7', sub: 'Windows' },
      { x: 160, y: 370, r: 16, label: 'Clicker', color: '#74c0fc', sub: '1.5.25' },
      { x: 260, y: 370, r: 16, label: 'Mission\nControl', color: '#fcc419', sub: '0.56' },
      { x: 350, y: 370, r: 16, label: 'Python\nWorkbench', color: '#38d9a9', sub: 'scripts' },
      { x: 120, y: 460, r: 22, label: 'SPHERE', color: '#4dabf7', sub: '3D galaxy' },
      { x: 260, y: 460, r: 22, label: 'MILLENNIUM', color: '#40c057', sub: 'evidence' },
    ];
    const edges = [
      [0,1],[0,2],[0,3],[0,6], [1,4],[1,5],[1,6], [4,7],[4,8],[4,9],[4,10], [0,11],[0,12], [3,12],
    ];
    // draw edges
    ctx.lineWidth = 1.5;
    for (const [a, b] of edges) {
      ctx.strokeStyle = nodes[a].color + '44';
      ctx.beginPath(); ctx.moveTo(nodes[a].x, nodes[a].y); ctx.lineTo(nodes[b].x, nodes[b].y); ctx.stroke();
    }
    // draw nodes
    for (const n of nodes) {
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = n.color + '22'; ctx.fill();
      ctx.strokeStyle = n.color; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#eef3ff'; ctx.font = 'bold 10px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center';
      const lines = n.label.split('\n');
      for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], n.x, n.y - 2 + i * 12 - (lines.length - 1) * 5);
      ctx.fillStyle = n.color + 'aa'; ctx.font = '9px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(n.sub, n.x, n.y + n.r + 12);
    }
  }

  $('#map_refresh')?.addEventListener('click', fillSystemMap);
  $('#map_export')?.addEventListener('click', () => {
    const c = document.getElementById('map_canvas');
    if (!c) return;
    const link = document.createElement('a');
    link.download = 'spider-system-map.png';
    link.href = c.toDataURL();
    link.click();
    toast('Map saved');
  });
  $('#map_text')?.addEventListener('click', () => {
    const text = [
      '┌─────────────────────────────────────┐',
      '│        SPIDER SYSTEM MAP            │',
      '├─────────────────────────────────────┤',
      '│  Spider Extension (browser) v' + R.VERSION + '    │',
      '│    ├── Engine (engine.js, 813 ln)   │',
      '│    ├── Brain (' + settings.brain + ')          │',
      '│    ├── Silk (' + silk.count + ' entries)       │',
      '│    ├── CDP (chrome.debugger)        │',
      '│    ├── Skills engine                │',
      '│    └── Schedule engine              │',
      '│                                     │',
      '│  Helper (native msg) ' + (helper.ready ? 'CONNECTED' : 'OFFLINE') + '    │',
      '│    ├── Desktop (tkinter, Windows)   │',
      '│    ├── Auto Clicker 1.5.25          │',
      '│    ├── Mission Control 0.56         │',
      '│    └── Python Workbench             │',
      '│                                     │',
      '│  Views                              │',
      '│    ├── SPHERE (3D galaxy map)       │',
      '│    ├── MILLENNIUM (evidence)        │',
      '│    └── LEGO (block viewer)          │',
      '├─────────────────────────────────────┤',
      '│  Boba: ' + (settings.bobaUrl ? 'configured' : 'not set') + '                     │',
      '│  AIs: ' + settings.ais.join(', ') + '             │',
      '└─────────────────────────────────────┘',
    ].join('\n');
    navigator.clipboard.writeText(text).then(() => toast('Text map copied'));
  });

  // ---- ALL SETTINGS (unrestricted) ----
  function fillAllSettings() {
    // Load current values into every field
    const s = settings;
    const v = (id, val) => { const el = $('#' + id); if (el) { if (el.type === 'checkbox') el.checked = !!val; else el.value = val ?? ''; } };
    v('as_ais', (s.ais || []).join(', '));
    v('as_brain', s.brain); v('as_judge', s.judge); v('as_timeout', s.answerTimeout);
    v('as_closebrain', s.closeBrain); v('as_autoallow', s.autoAllow); v('as_autosecs', s.autoSecs);
    v('as_maxsteps', s.maxSteps); v('as_quickpage', s.quickPageCheck); v('as_pagestill', s.pageStillMs);
    v('as_pageloadmax', s.pageLoadMaxS); v('as_pages', s.pages); v('as_pytimeout', s.pyTimeout);
    v('as_learn', s.learn); v('as_replay', s.replay); v('as_guess', s.guess);
    v('as_aifinish', s.aiFinishInPlan); v('as_nolearnfail', s.noLearnFailed);
    v('as_notify', s.notify); v('as_notifywhen', s.notifyWhen); v('as_phone', s.phoneUrl);
    v('as_bobaurl', s.bobaUrl); v('as_loopruns', s.loopRuns); v('as_looppause', s.loopPause);
    v('as_project', s.project); v('as_search', s.searchUrl); v('as_theme', s.theme);
    v('as_adapters', s.adapterOverrides ? JSON.stringify(s.adapterOverrides, null, 2) : '');
  }

  // Auto-save on change for all settings fields
  for (const id of ['as_ais','as_brain','as_judge','as_timeout','as_closebrain','as_autoallow','as_autosecs',
    'as_maxsteps','as_quickpage','as_pagestill','as_pageloadmax','as_pages','as_pytimeout',
    'as_learn','as_replay','as_guess','as_aifinish','as_nolearnfail',
    'as_notify','as_notifywhen','as_phone','as_bobaurl','as_loopruns','as_looppause',
    'as_project','as_search','as_theme']) {
    const el = $('#' + id);
    if (!el) continue;
    el.addEventListener('change', async () => {
      const map = {
        as_ais: 'ais', as_brain: 'brain', as_judge: 'judge', as_timeout: 'answerTimeout',
        as_closebrain: 'closeBrain', as_autoallow: 'autoAllow', as_autosecs: 'autoSecs',
        as_maxsteps: 'maxSteps', as_quickpage: 'quickPageCheck', as_pagestill: 'pageStillMs',
        as_pageloadmax: 'pageLoadMaxS', as_pages: 'pages', as_pytimeout: 'pyTimeout',
        as_learn: 'learn', as_replay: 'replay', as_guess: 'guess',
        as_aifinish: 'aiFinishInPlan', as_nolearnfail: 'noLearnFailed',
        as_notify: 'notify', as_notifywhen: 'notifyWhen', as_phone: 'phoneUrl',
        as_bobaurl: 'bobaUrl', as_loopruns: 'loopRuns', as_looppause: 'loopPause',
        as_project: 'project', as_search: 'searchUrl', as_theme: 'theme',
      };
      const key = map[id];
      if (!key) return;
      let val = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value;
      if (id === 'as_ais') val = el.value.split(',').map((s) => s.trim()).filter(Boolean);
      await saveSettings({ [key]: val });
      if (key === 'theme') applyTheme(val);
      if (key === 'autoAllow') { showAuto(); if (!val) ui.pauseAuto(); }
      toast(key + ' saved');
    });
  }

  $('#as_reset')?.addEventListener('click', async () => {
    if (!confirm('Reset ALL settings to defaults? Your AI logins and silk are not affected.')) return;
    await saveSettings(DEFAULTS);
    fillAllSettings();
    toast('All settings reset to defaults');
  });
  $('#as_export')?.addEventListener('click', () => {
    const safe = Object.assign({}, settings, { phoneUrl: settings.phoneUrl ? '(set)' : '' });
    download('spider-settings.json', JSON.stringify(safe, null, 2));
    toast('Settings exported');
  });
  $('#as_import')?.addEventListener('click', () => $('#as_diff_file').click());
  $('#as_diff_file')?.addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const imported = JSON.parse(reader.result);
        await saveSettings(imported);
        fillAllSettings();
        toast('Settings imported');
      } catch (err) { alert('Invalid JSON: ' + err.message); }
    };
    reader.readAsText(file);
  });
  $('#as_diff')?.addEventListener('click', () => {
    const diffs = [];
    for (const [k, v] of Object.entries(DEFAULTS)) {
      if (JSON.stringify(settings[k]) !== JSON.stringify(v)) diffs.push(k + ': ' + JSON.stringify(v) + ' → ' + JSON.stringify(settings[k]));
    }
    alert(diffs.length ? 'Changed from defaults:\n\n' + diffs.join('\n') : 'All settings are at defaults.');
  });
  $('#as_adapters_save')?.addEventListener('click', async () => {
    try {
      const val = JSON.parse($('#as_adapters').value.trim() || '{}');
      await saveSettings({ adapterOverrides: val });
      toast('Adapters saved');
    } catch (e) { alert('Invalid JSON: ' + e.message); }
  });
  $('#as_adapters_reset')?.addEventListener('click', async () => { await saveSettings({ adapterOverrides: {} }); $('#as_adapters').value = ''; toast('Adapters reset'); });
  $('#as_adapters_view')?.addEventListener('click', () => { $('#as_adapters').value = JSON.stringify(adapters || {}, null, 2); });

  // ---- SERIAL & FUN ----
  function fillSerial() {
    const extId = chrome.runtime.id || '—';
    const hash = extId.split('').reduce((h, c) => ((h << 5) - h + c.charCodeAt(0)) | 0, 0);
    const serial = 'CF0-SPD-' + Math.abs(hash).toString(16).toUpperCase().padStart(8, '0');
    $('#sr_serial').textContent = serial;
    $('#sr_version').textContent = R.VERSION;
    $('#sr_branch').textContent = 'spider/' + R.VERSION.replace(/\.\d+$/, '') + '.x';
    $('#sr_helperv').textContent = helper.info?.version || '—';
    $('#sr_desktopv').textContent = helper.info?.desktop || '—';
    $('#sr_setcount').textContent = Object.keys(settings).length;
    $('#sr_extid').textContent = extId;
    $('#sr_install').textContent = settings.installDate || 'unknown';
    $('#sr_opened').textContent = panelOpenedAt.toLocaleString();
    // uptime ticker
    const uptick = () => {
      const ms = Date.now() - panelOpenedAt.getTime();
      const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000);
      $('#sr_uptime').textContent = h + 'h ' + m + 'm ' + s + 's';
    };
    uptick(); setInterval(uptick, 1000);
    // stats
    $('#sr_tasks').textContent = settings.taskCount || '0';
    $('#sr_steps').textContent = settings.stepCount || '0';
    SK.loadSkills().then((sk) => {
      const all = Object.values(sk);
      $('#sr_skills').textContent = all.length;
      $('#sr_replayed').textContent = all.filter((s) => s.replayed).length;
    }).catch(() => {});
    const gs = G.stats ? G.stats() : { total: 0, correct: 0 };
    $('#sr_guesses').textContent = gs.total;
    $('#sr_guessacc').textContent = gs.total ? Math.round(100 * gs.correct / gs.total) + '%' : '—';
    SC.loadSchedules().then((sc) => {
      $('#sr_schedruns').textContent = sc.reduce((n, s) => n + (s.runs || 0), 0);
    }).catch(() => {});
    $('#sr_silkcount').textContent = silk.count;
    chrome.storage.local.getBytesInUse(null).then((b) => {
      $('#sr_storage').textContent = (b / 1024).toFixed(0) + ' KB';
    }).catch(() => {});
    // MILLENNIUM stats
    R.loadEvidence().then((ev) => {
      const bd = board(Object.values(ev)[0]?.records || []);
      const green = Object.values(bd).filter((v) => v.color === 'GREEN').length;
      const red = Object.values(bd).filter((v) => v.color === 'RED').length;
      $('#sr_mgreen').textContent = green;
      $('#sr_mred').textContent = red;
    }).catch(() => {});
  }
}

// Hooks for the automated tests (and for curious Keepers in DevTools).
window.spider = {
  state: () => JSON.parse(JSON.stringify(state)),
  press: (label) => {
    const b = [...document.querySelectorAll('#waiting .btns button')].find((x) => x.textContent === label);
    if (!b) return false;
    b.click();
    return true;
  },
  answer: (text) => { const t = document.querySelector('#waiting textarea'); if (!t) return false; t.value = text; return window.spider.press('Send answer'); },
  setSettings: (patch) => saveSettings(patch),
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
