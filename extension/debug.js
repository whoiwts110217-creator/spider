// debug.js (the page) -- health checks, the live debug trail, what Spider is
// doing right now, quick modes, page tools, the ledger and storage.
//
// It talks to the Spider panel over a BroadcastChannel (lib/debug.js CHANNEL):
// the panel answers "what is going on?" and does the few owner actions you
// click here (allow resends, check the helper, make a report, STOP). Nothing on
// this page can be clicked by Spider's AI (Settings, Protections: own pages).

import * as SET from './lib/settings.js';
import * as B from './lib/brain.js';
import * as R from './lib/records.js';
import { SettingsStore } from './lib/settings-store.js';
import { CHANNEL, LEVELS, savedTrail, catchPageErrors } from './lib/debug.js';
import { Tab } from './lib/tab.js';
import { LocalChat, localTarget } from './lib/local-ai.js';
import { topicUrl } from './lib/remote.js';
import * as WM from './lib/web-memory.js';
import * as WHO from './lib/whoami.js';
import { workerRows } from './lib/health.js';

const $ = (s) => document.querySelector(s);
const store = new SettingsStore();
let cur = null;
let bc = null;
let n = 0;
const waits = new Map();
let events = [];
const seen = new Set();
let livePaused = false;
let panelState = null;

catchPageErrors('debug');

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function toast(msg, bad) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : '');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.add('hidden'), 3800);
}
function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const hhmmss = (t) => new Date(t).toTimeString().slice(0, 8);

// ---------------------------------------------------------------- talking to the panel
function ask(msg, ms = 1500) {
  return new Promise((resolve) => {
    if (!bc) { resolve(null); return; }
    const id = ++n;
    const timer = setTimeout(() => { waits.delete(id); resolve(null); }, ms);
    waits.set(id, (r) => { clearTimeout(timer); resolve(r); });
    bc.postMessage(Object.assign({ n: id }, msg));
  });
}
function listen() {
  try { bc = new BroadcastChannel(CHANNEL); } catch (e) { bc = null; return; }
  bc.onmessage = (ev) => {
    const m = ev.data || {};
    if (m.t === 'ev' && m.ev) { addEvents([m.ev]); return; }
    if (m.n && waits.has(m.n)) { const f = waits.get(m.n); waits.delete(m.n); f(m); }
  };
}

// ---------------------------------------------------------------- health
async function timedFetch(url, ms) {
  const ctl = new AbortController();
  const t0 = performance.now();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store', credentials: 'omit' });
    const text = await r.text().catch(() => '');
    return { ok: r.ok, status: r.status, ms: Math.round(performance.now() - t0), title: (/<title>([^<]{0,120})<\/title>/i.exec(text) || [])[1] || '' };
  } catch (e) {
    return { ok: false, status: 0, ms: Math.round(performance.now() - t0), error: e.name === 'AbortError' ? `no answer in ${Math.round(ms / 1000)} s` : String(e.message || e) };
  } finally { clearTimeout(timer); }
}

// 6.6.2: one health list: every other Spider page that is open (SPHERE, MILLENNIUM, Proof) answers for itself.
function whoIsOpen(ms = 600) {
  return new Promise((resolve) => {
    const n = 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const got = new Map();
    const stop = R.listen((m) => { if (m && m.type === 'here' && m.n === n && m.id && !got.has(m.id)) got.set(m.id, m); });
    R.emit('who?', { n });
    setTimeout(() => { stop(); resolve([...got.values()]); }, ms);
  });
}

async function runChecks() {
  const rows = [];
  const add = (name, st, words) => rows.push([name, st, words]);
  cur = store.get();
  add('Spider', 'good', `Version ${chrome.runtime.getManifest().version}`);
  const snap = await ask({ t: 'state?' });
  panelState = snap && snap.state;
  if (panelState) add('Spider panel', 'good', `Open · ${panelState.status}${panelState.busy ? ' · working' : ''}${panelState.paused ? ' · paused' : ''}`);
  else add('Spider panel', 'off', 'Not open. Tasks only run while the Spider panel is open (click the orange spider).');
  if (panelState) {
    const h = await ask({ t: 'cmd', cmd: 'ping' }, 8000);
    if (h && h.ok) add('Helper (Python and desktop)', 'good', `Answered in ${h.ms} ms · helper ${h.version || '?'} · Python ${h.python || '?'}${h.desktop ? ' · desktop control available' : ''}`);
    else add('Helper (Python and desktop)', 'bad', 'No answer: ' + ((h && h.msg) || 'the panel could not reach it') + '. INSTRUCTIONS.txt, PART 5 sets it up.');
    if (cur.desktop === false) add('Spider on your desktop', 'off', 'Switched off in Settings.');
    else {
      const d = await ask({ t: 'cmd', cmd: 'note' }, 8000);
      if (d && d.ok) add('Spider on your desktop', 'good', `The note answers · ${d.note ? 'showing' : 'hidden'} · ${d.entries} entries in its own ledger${d.hotkeys ? ' · ' + d.hotkeys : ''}`);
      else add('Spider on your desktop', 'warn', 'Not connected: ' + ((d && d.msg) || 'no answer') + '.');
    }
    if (cur.useClicker === false || cur.useDesktop === false) add('Auto Clicker', 'off', 'Switched off in Settings (What Spider may use).');
    else {
      const c = await ask({ t: 'cmd', cmd: 'clicker' }, 12000);
      if (c && c.ok) add('Auto Clicker', 'good', `Paired · ${c.running ? 'running' : 'idle'}${c.error ? ' · last error: ' + c.error : ''}`);
      else add('Auto Clicker', 'off', 'Not paired or not running: ' + ((c && c.msg) || 'no answer') + '.');
    }
  } else {
    add('Helper (Python and desktop)', 'off', 'Checked through the panel: open the Spider panel first.');
  }
  if (store.silk) {
    const v = await store.silk.verify({ force: true });               // the Debug page always really checks
    add('Silk ledger', v.ok ? 'good' : 'bad', v.ok ? v.msg : `${v.msg} · Settings: "${SET.show('tamperLock', cur.tamperLock)}"`);
  } else add('Silk ledger', 'bad', 'Could not be opened in this browser.');
  const loose = SET.loosened(cur).filter((x) => x.risk !== 'info');
  add('Protections', loose.length ? (loose.some((x) => x.risk === 'danger') ? 'bad' : 'warn') : 'good',
    loose.length ? `${loose.length} loosened: ${loose.map((x) => `${x.label} (${x.value})`).join('; ')}` : 'Every protection is at its safest.');
  if (cur.practiceMode || cur.stepMode) add('Test modes', 'warn', [cur.practiceMode ? 'Practice mode is on: nothing is done for real' : '', cur.stepMode ? 'Step by step is on: every step asks' : ''].filter(Boolean).join(' · '));
  if (panelState && panelState.notes && panelState.notes.length) add('Settings notes', 'warn', panelState.notes.join(' · '));
  try {
    const bytes = await chrome.storage.local.getBytesInUse(null);
    add('Browser storage', bytes > 50e6 ? 'warn' : 'good', `${(bytes / 1048576).toFixed(2)} MB used by Spider`);
  } catch (e) { add('Browser storage', 'warn', 'Could not be measured: ' + e.message); }
  {
    const sysCalm = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
    const still = cur.reduceMotion === true ? ' Less motion is on, so it appears where the work is instead of walking.'
      : (cur.pageSpiderSystemCalm !== false && sysCalm ? ' This computer asks for less motion, so it appears where the work is instead of walking ' +
        '(Settings, Look and feel: switch off "Keep the page spider still when the computer asks for less motion" to let it walk).' : '');
    const speed = ({ pace: 'it keeps pace', quick: 'quick walks', normal: 'normal walks', show: 'slow walks' })[cur.pageSpiderSpeed] || 'it keeps pace';
    const ahead = cur.pageSpiderAhead === false ? '' : ', it walks ahead to the next thing';
    add('Page spider', cur.pageSpider === false ? 'off' : (still ? 'warn' : 'good'), cur.pageSpider === false
      ? 'Switched off: no spider on the page while Spider works (Settings, Look and feel).'
      : `On: it walks to each link, button or box before Spider uses it (${speed}${ahead}, ${Number(cur.pageSpiderSize) || 100}%, ${cur.pageSpiderLook || 'living'} look` +
        `${cur.pageSpiderSilk === false ? '' : ', with silk'}).${still} Try it: the owner's bay in the panel, Developer tools, Test walk.`);
  }
  // ---- 6.0: brains, the local AI, the swarm and remote control
  {
    const b = panelState && panelState.brains;
    const name = (n) => ({ spider: 'Spider\'s own brain (no AI)', local: 'Local AI (on this PC)' })[n] || n;
    add('Brains', 'good', `Plans with ${b ? b.brainLabel : name(cur.brain)}${(b ? b.judgeLabel : cur.judge) ? ', compared by ' + (b ? b.judgeLabel : name(cur.judge)) : ''}` +
      ` · Spider's own brain first: ${cur.preBrain === false ? 'off (every step goes to the AI)' : 'on (plain steps without any AI; the AI takes over when it is not sure)'}`);
    const usesLocal = cur.brain === 'local' || cur.judge === 'local' || (cur.ais || []).includes('local');
    if (!usesLocal) add('Local AI', 'off', 'Not chosen as the brain or the judge (Settings, AI brain; or tick it in the panel).');
    else {
      const t = localTarget(cur);
      const c = new LocalChat('local', { label: 'Local AI' }, {}, cur);
      const ok = t.ok ? await c.ready(4000) : false;
      add('Local AI', ok ? 'good' : 'bad', ok ? `Answers at ${t.host} · ${t.kind === 'ollama' ? 'Ollama' : 'OpenAI-style'} · model ${t.model}${(c.models || []).length ? ' · it has ' + c.models.slice(0, 5).join(', ') : ''}`
        : `Not ready: ${t.ok ? c.why : t.why}.`);
    }
    const sw = panelState && panelState.swarm;
    add('Swarm', 'good', `${cur.swarmMax} at once, up to ${cur.swarmTasks} tasks in one swarm, ${cur.swarmWindows === 'tabs' ? 'a tab each' : 'a window each, side by side'}` +
      (sw ? ` · now: ${sw.working} working, ${sw.paused ? sw.paused + ' paused on its own, ' : ''}${sw.waiting} waiting for you, ${sw.done} of ${sw.total} finished` : ' · none running'));
    // 6.6.2: one health list: each worker on its own row (each swarm task, each Read site reader, who has the mouse
    // and keyboard, the spiders on pages, and every other Spider page, each answering for itself)
    for (const [name, st, words] of workerRows(panelState, await whoIsOpen())) add(name, st, words);
    const r = panelState && panelState.remote;
    if (cur.remotePhone !== true && cur.remoteSphere !== true) {
      add('Remote control', 'off', 'Off: no commands from your phone or the SPHERE website (Settings, Remote control). Spider\'s own SPHERE page always has Stop, Pause and Resume.');
    } else {
      const bits = [];
      let st = 'good';
      if (cur.remotePhone === true) {
        if (!topicUrl(cur)) { st = 'bad'; bits.push('Phone: on, but there is no command topic (set "Command topic", or your phone-alert address)'); }
        else if (!r) { st = 'warn'; bits.push('Phone: on, but the panel is not open, so nothing listens'); }
        else {
          bits.push(`Phone: ${r.holder ? 'listening' : 'another open panel listens'} · ${r.polls} checks, ${r.handled} commands, ${r.ignored} left alone, ${r.replies} replies` +
            `${r.error ? ' · last problem: ' + r.error : ''}${r.locked ? ` · LOCKED after wrong PINs (${r.lockedMins} min left; stop still works)` : ''}`);
          if (r.error || r.locked) st = 'warn';
        }
      }
      if (cur.remoteSphere === true) bits.push('SPHERE website: Stop, Pause, Resume and Status buttons on');
      bits.push(`Cards from afar: ${cur.remoteAnswers === true ? (cur.remoteRed === true ? 'on, risky ones too' : 'on (risky ones wait for you)') : 'off'}`);
      bits.push(`Tasks from afar: ${cur.remoteTasks === true ? (cur.remoteHere === true ? 'on, may use the tab you left open' : 'on, in a new tab') : 'off'}`);
      if (cur.remoteCatchUp === true) bits.push(`reads commands sent while Spider was closed (up to ${cur.remoteMaxAge} seconds old)`);
      bits.push(String(cur.remotePin || '').trim() ? 'PIN set' : (cur.remoteNoPin === true ? 'no PIN needed (loosened)' : 'no PIN: only status, stop, pause and resume'));
      if (cur.remotePhone === true) {                   // 6.1: the live feed and pictures
        const lv = panelState && panelState.live;
        const mode = { always: 'every task', asked: 'when you send live' }[cur.remoteLive] || 'off';
        bits.push(`Live feed: ${mode}${lv && mode !== 'off' ? ` (${lv.flowing ? 'sending now' : 'not sending now'}, ${lv.sent} message${lv.sent === 1 ? '' : 's'} sent` +
          `${lv.failed ? ', ' + lv.failed + ' failed' : ''}, at most one every ${lv.every} seconds)` : ''}`);
        bits.push(`Pictures (screen): ${cur.remoteScreens === true ? `on (loosened)${r && r.pictures ? ', ' + r.pictures + ' sent' : ''}` : 'off'}`);
      }
      if (st === 'good' && (cur.remoteRed === true || cur.remoteNoPin === true || cur.remoteSphereAll === true || cur.remoteScreens === true)) st = 'warn';
      add('Remote control', st, bits.join(' · '));
    }
  }
  const siteDetails = cur.sphereSiteDetails === true;
  add('SPHERE website', cur.sphereSiteState === true ? (siteDetails ? 'warn' : 'good') : 'off', cur.sphereSiteState === true
    ? (siteDetails
      ? 'Shares the spin, Spider\'s state word, step and next route, and the task and next step (loosened: "Also show the task and next step"; card numbers and passwords hidden; never the page or anything typed).'
      : 'Shares the spin, and Spider\'s state word, step and next route; never the task, the page or anything typed (Settings, Connected apps).')
    : 'Shares the spin only (Settings, Connected apps).' + (siteDetails ? ' "Also show the task and next step" is on, but does nothing while sharing is off.' : ''));
  if (cur.missionControlCheck === false || !cur.missionControlUrl) add('Mission Control', 'off', 'Not checked (Settings, Connected apps).');
  else {
    const r = await timedFetch(cur.missionControlUrl, 4000);
    // 6.5.5: the owner's bay map blinks; 6.6: One Spider shows the version Mission Control's page names, if it names one
    R.emit('check', { what: 'mc', ok: !!r.ok, status: r.status || 0, ms: r.ms || 0, ver: (/\b(\d+\.\d+\.\d+)\b/.exec(r.title || '') || [])[1] || '' });
    add('Mission Control', r.ok ? 'good' : 'warn', r.ok ? `Answered ${r.status} in ${r.ms} ms${r.title ? ' · "' + r.title + '"' : ''} · ${cur.missionControlUrl}`
      : `No dashboard at ${cur.missionControlUrl} (${r.error || 'HTTP ' + r.status}). If it should be running, its own CHECK-HP-HOST.cmd tells you why.`);
  }
  try {
    const all = await R.loadAiChecks();
    const latest = Object.values(all).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    if (latest) {
      const ready = (latest.results || []).filter((x) => x.ready === true).map((x) => x.label || x.ai);
      add('AI websites', ready.length ? 'good' : 'warn', `Last "Check AIs" ${String(latest.at).slice(0, 16).replace('T', ' ')}: ${ready.length ? 'ready: ' + ready.join(', ') : 'none ready'}`);
    } else add('AI websites', 'off', 'Never checked. Click "Check AIs" in the panel.');
  } catch (e) { /* none */ }
  const tb = $('#checks');
  tb.replaceChildren(...rows.map(([name, st, words]) => {
    const tr = el('tr');
    const s = el('span', 'st ' + st, { good: 'OK', warn: 'LOOK', bad: 'PROBLEM', off: 'OFF' }[st]);
    const td = el('td'); td.append(s, document.createTextNode(' ' + words));
    tr.append(el('td', '', name), td);
    return tr;
  }));
  $('#checkedat').textContent = 'Checked at ' + new Date().toTimeString().slice(0, 8);
  document.body.dataset.checked = String(Date.now());
}

// ---------------------------------------------------------------- who am I (6.6)
// Read through the panel when it is open (it holds the helper); otherwise this page reads Spider's own part.
let who = null;
async function whoAmI(o = {}) {
  $('#who_verdict').textContent = 'Reading back…';
  $('#who_verdict').className = 'who-verdict';
  const r = o.local ? null : await ask({ t: 'cmd', cmd: 'whoami' }, 30000);
  let report = r && r.ok && r.report ? r.report : null;
  if (!report) {
    report = await WHO.readSelf(o.list ? { list: o.list } : {});
    report.helper = { state: 'off', why: 'Read through the Spider panel: open it to read back the helper and the other Spider copies.' };
    report.others = [];
  }
  const verdict = WHO.verdict(report), lines = WHO.whoLines(report);
  $('#who_verdict').textContent = verdict.line;
  $('#who_verdict').className = 'who-verdict ' + verdict.tone;
  $('#who_lines').replaceChildren(...lines.map(([k, v]) => { const tr = el('tr'); tr.append(el('td', '', k), el('td', '', v)); return tr; }));
  $('#who_at').textContent = 'Read back at ' + new Date().toTimeString().slice(0, 8);
  who = { report, verdict, lines };
  document.body.dataset.who = String(Date.now());
  return who;
}

// ---------------------------------------------------------------- live log
function addEvents(list) {
  let added = 0;
  for (const ev of list) {
    const key = `${ev.at}|${ev.n}|${ev.source}|${ev.what}`;
    if (seen.has(key)) continue;
    seen.add(key);
    events.push(ev);
    added++;
    const src = $('#fsource');
    if (![...src.options].some((o) => o.value === ev.source)) src.append(new Option(ev.source, ev.source));
  }
  if (!added) return;
  events.sort((a, b) => a.at - b.at || a.n - b.n);
  const keep = Math.max(100, Number(cur && cur.debugKeep) || 2000);
  if (events.length > keep) events = events.slice(-keep);
  renderChips();
  if (!livePaused) renderLive();
}
// The parts that recorded something, with how many lines each: click one to see only it (again: all).
let chipsTimer = null;
function renderChips() {
  clearTimeout(chipsTimer);
  chipsTimer = setTimeout(() => {
    const box = $('#livechips');
    if (!box) return;
    const counts = {};
    for (const e of events) counts[e.source] = (counts[e.source] || 0) + 1;
    const on = $('#fsource').value;
    box.replaceChildren(...Object.keys(counts).sort().map((k) => {
      const b = el('button', k === on ? 'on' : '', k);
      b.append(el('b', '', String(counts[k])));
      b.title = `${counts[k]} line(s) from ${k}: click to see only these`;
      b.onclick = () => { $('#fsource').value = k === on ? '' : k; renderLive(); renderChips(); };
      return b;
    }));
  }, 150);
}

function details(d) {
  if (d == null) return '';
  if (typeof d !== 'object') return String(d);
  return Object.entries(d).map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`).join('  ');
}

// 6.5.4: what the page spider last said it is doing, in words, and what it mended to stay on the screen
const SEEN_WORD = { moving: 'moving', waiting: 'waiting with Spider', resting: 'resting (drawn, still)', hidden: 'hidden for a moment', background: 'in a tab you are not looking at',
  leaving: 'climbing away', broken: 'NOT DRAWN' };
const FIX_WORD = { raised: 'put back above a pop-up', reattached: 'put back on a page that took it away', back: 'came back with the page (Back or Forward)',
  relined: 'asked Spider again whether to stay', slept: 'slept with the computer', lost: 'drawing surface lost', restored: 'drawn again after that',
  unhid: 'showed itself again after a screenshot', drawErrors: 'drawing errors' };
function spiderSeen(p) {
  const m = p.mended || p.fixes || {};                    // (over the whole task: every page's spider)
  const fixes = Object.keys(m).filter((k) => m[k]).map((k) => `${FIX_WORD[k] || k} ×${m[k]}`).join(', ');
  const odd = ['broken', 'hidden', 'background', 'leaving'].includes(p.seen);
  return `${SEEN_WORD[p.seen] || p.seen}${odd ? ': ' + p.why : (p.why ? ' · ' + p.why : '')} · told ${p.ago}s ago` +
    `${p.top ? ' · above everything on the page' : ''}${p.line ? '' : ' · no line to the panel'}${fixes ? ' · mended this task: ' + fixes : ''}`;
}

function renderLive() {
  const src = $('#fsource').value, lvl = Number($('#flevel').value), q = $('#ftext').value.trim().toLowerCase();
  const rows = events.filter((e) => (!src || e.source === src) && e.lvl <= lvl && (!q || `${e.source} ${e.what} ${details(e.data)}`.toLowerCase().includes(q)));
  const shown = rows.slice(-1500);
  const body = $('#livebody');
  body.replaceChildren(...shown.map((e) => {
    const tr = el('tr', 'l' + e.lvl);
    tr.append(el('td', '', hhmmss(e.at)), el('td', '', e.source), el('td', '', e.what), el('td', '', details(e.data)));
    return tr;
  }));
  $('#livecount').textContent = `${rows.length} shown of ${events.length}`;
  const wrap = body.closest('.logwrap');
  wrap.scrollTop = wrap.scrollHeight;
}

// ---------------------------------------------------------------- what Spider is doing
async function renderNow() {
  const r = await ask({ t: 'state?' });
  const s = r && r.state;
  panelState = s;
  const dl = $('#nowfacts');
  if (!s) { $('#nowsrc').textContent = 'The Spider panel is not open, so nothing is running.'; dl.replaceChildren(); $('#nowlog').replaceChildren(); return; }
  $('#nowsrc').textContent = 'From the Spider panel, ' + new Date(s.at).toTimeString().slice(0, 8);
  const facts = [
    ['Status', s.status], ['Mode', s.mode], ['Working', s.busy ? 'yes' : 'no'], ['Paused', s.paused ? 'yes' : 'no'],
    ['Task', s.task ? `${s.task.tid} step ${s.task.step} · ${s.task.cap}` : 'none'], ['Trusted this task', s.trusted ? 'yes (steps set to "ask" go ahead)' : 'no'],
    ['Waiting for you', s.waiting ? `${s.waiting.type}: ${s.waiting.title}${s.waiting.auto ? ` (countdown ${s.waiting.auto}s)` : ''}` : 'no'],
    ['Brain order', (s.brain || []).join(' → ') || '?'], ['Helper', `${s.helper.state}${s.helper.version ? ' ' + s.helper.version : ''}`],
    ['Desktop note', s.desktop.wanted ? (s.desktop.connected ? 'connected' : 'not connected') : 'switched off'],
    ['Silk', `${s.silk.count} entries${s.silk.broken ? ' · ' + s.silk.broken : (s.silk.unchecked ? ' · not checked when the panel opened (your setting)' : ' · chain intact')}` +
      `${s.silk.missed ? ` · ${s.silk.missed} step(s) not written down` : ''}${s.silk.pending ? ` · ${s.silk.pending} unanswered AI message(s)` : ''}`],
    ['Protections loosened', s.loosened.filter((x) => x.risk !== 'info').length || 'none'],
    // 6.0
    ['Brains', s.brains ? `${s.brains.brainLabel}${s.brains.judgeLabel ? ' · judge ' + s.brains.judgeLabel : ''} · own brain first: ${s.brains.pre ? 'on' : 'off'}` : '?'],
    ['Swarm', s.swarm ? `${s.swarm.working} working, ${s.swarm.waiting} waiting for you, ${s.swarm.done} of ${s.swarm.total} finished` : 'none running'],
    ...(s.swarm ? s.swarm.rows.map((w) => [`  Worker #${w.n}`, `${w.status || w.state}${w.tid ? ' · ' + w.tid : ''}${w.step ? ' step ' + w.step : ''}${w.cap ? ' · ' + w.cap : ''}`]) : []),
    ['Spiders on pages', String(s.pageSpiders == null ? '?' : s.pageSpiders)],
    ['The page spider', s.pageSpider ? spiderSeen(s.pageSpider) : 'not on a page now'],   // 6.5.4
    ['Remote control', s.remote ? (s.remote.on ? `listening${s.remote.holder ? '' : ' (another panel)'} · ${s.remote.polls} checks · ${s.remote.handled} commands` +
      `${s.remote.last ? ` · last: "${s.remote.last}" ${String(s.remote.lastAt).slice(11, 19)}` : ''}${s.remote.error ? ' · problem: ' + s.remote.error : ''}${s.remote.locked ? ' · LOCKED' : ''}`
      : 'phone off') : '?'],
    // 6.1
    ['Live feed', s.live ? (s.live.mode === 'off' ? 'off' : `${s.live.mode === 'always' ? 'every task' : 'when you send live'} · ${s.live.flowing ? 'sending' : 'not sending'}` +
      `${s.live.muted ? ' (muted for this task)' : ''} · ${s.live.sent} sent${s.live.failed ? ', ' + s.live.failed + ' failed' : ''}${s.live.waiting ? ` · ${s.live.waiting} line(s) waiting to go` : ''}` +
      `${s.live.last ? ` · last: "${s.live.last}" ${String(s.live.lastAt).slice(11, 19)}` : ''}`) : '?'],
    ['Pictures to your phone', s.remote ? `${s.remote.pictures || 0} sent` : '?'],
    ['Live wall', s.wall ? (s.wall.on ? `on, each page every ${s.wall.every} s · ${s.wall.running ? 'taking pictures' : 'resting (no swarm, or the panel is hidden)'} · ` +
      `${s.wall.tiles} on the board · ${s.wall.taken} taken${s.wall.missed ? ', ' + s.wall.missed + ' not drawn' : ''}${s.wall.last ? ` · last: ${s.wall.last} ${String(s.wall.lastAt).slice(11, 19)}` : ''}`
      : 'off (words only)') : '?'],
    // 6.2
    ["Spider's web", s.web ? (!s.web.on ? 'off (Read site draws nothing)' : !(s.web.view && s.web.view.knots) ? `on, at most ${s.web.most} pages drawn · nothing read yet`
      : `${s.web.view.host} · ${s.web.view.summary} · ${s.web.view.status ? (s.web.view.status === 'DONE' ? 'finished' : s.web.view.status.toLowerCase()) : 'reading'} · ` +
        `${s.web.view.knots} knots (at most ${s.web.most}) · ${s.web.view.walks} walks${s.web.view.calm ? ' (Less motion: no walking)' : ''}` +
        (s.web.view.changeLine ? ` · ${s.web.view.changeLine}` : '')) : '?'],
    // 6.3
    ['What changed', s.web ? (s.web.remember === false ? 'off (Spider keeps nothing of the sites it reads)'
      : `on: Spider remembers up to ${s.web.sites} sites${s.web.numbers ? ', and ignores numbers when comparing' : ''} (Storage tab: how many now, and "Forget the sites' webs")`) : '?'],
    // 6.4
    ['Readers at once', s.web ? (Number(s.web.readers) > 1 ? `${s.web.readers}: Read site reads ${s.web.readers} pages at a time, each reader with its own spider; they take turns at each site, so the pause between pages still holds`
      : '1: Read site reads one page at a time (Settings, Research and reading: "Readers at once")') : '?'],
    // 6.5
    ['Spider at work', s.moves ? (!s.moves.on ? 'off (no picture of the moves, and the engine says none; Settings, Look and feel)'
      : `on · ${s.moves.summary} · ${s.moves.total} moves since the panel opened, ${s.moves.kept} kept (at most ${s.moves.keep}) · ` +
        `${s.moves.calm ? 'Less motion: drawn at rest' : `${s.moves.beadsRun} beads ran, ${s.moves.beadsDone} arrived`}${s.moves.hidden ? ' · the panel is not in front, so nothing runs' : ''}` +
        `${s.moves.gate ? ' · the gate is shut: Spider waits for you' : ''}`) : '?'],
    // 6.5.1: the light, the stage clock (how long each station took to answer) and the Stop timing
    ['Spider at work: the light', s.moves && s.moves.on ? `${s.moves.light || 'nothing yet'}${s.moves.film && s.moves.film.on ? ` · a film is playing (move ${s.moves.film.at} of ${s.moves.film.of})` : ''}` +
      ` · SPHERE says "Unknown" after ${s.moves.quietSec || 20} s without a word from the panel` : '?'],
    ['Spider at work: how long each answer took', s.moves && s.moves.on ? `${s.moves.stages || 'nothing answered yet'}` +
      `${s.moves.stopTook != null ? ` · stopped ${(s.moves.stopTook / 1000).toFixed(1)} s after STOP` : ''}` +
      `${s.moves.reused ? ` · ${s.moves.reused} learned step${s.moves.reused === 1 ? '' : 's'} used again` : ''}` +
      `${s.moves.guesses && (s.moves.guesses.right + s.moves.guesses.wrong + s.moves.guesses.open) ? ` · guesses: ${s.moves.guesses.right} right, ${s.moves.guesses.wrong} wrong, ${s.moves.guesses.open} not settled` : ''}` +
      `${s.moves.frozen ? ` · ${s.moves.frozen} bead${s.moves.frozen === 1 ? '' : 's'} frozen by STOP` : ''}` : '?'],
  ];
  dl.replaceChildren(...facts.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('#nowlog').replaceChildren(...(s.log || []).slice().reverse().map((l) => el('li', '', typeof l === 'string' ? l : `${l.icon || ''} ${l.text || JSON.stringify(l)}`)));
}

// ---------------------------------------------------------------- tips under each tab (6.0)
const TIPS = {
  health: ['OK, LOOK, PROBLEM and OFF are in words beside each part: OFF only means you switched it off (or it is not set up).',
    'Nothing on this tab changes anything. "Run all checks again" after you change a setting or start the helper.',
    'Remote control (6.0): send help to your command topic for the list; stop always works, even without the PIN.',
    'Live (6.1): live sends each step to your phone, quiet stops it, screen sends a picture of the page; each has its own switch in Settings, Remote control.',
    'Local AI: Ollama must be started with OLLAMA_ORIGINS=chrome-extension://* or it refuses Spider (403).'],
  live: ['Click a part (a chip above the log) to see only its lines: remote, swarm, brain and crawl are new in 6.0.',
    'More detail: Modes, "How much to record" to verbose or trace. Lines are kept in this browser only.',
    'Pause freezes the view while lines keep arriving; "Save to a file" keeps everything you can see.',
    'Never in the log: page text, typed text, AI answers, your PIN or your topic address.'],
  now: ['This refreshes every 2 seconds while you look at it.', 'A swarm lists each worker with its number, task number, step and words.',
    '"Spiders on pages" counts the page spiders holding a line to the panel: one per working tab.',
    'Remote control shows the last command that came in and when, and LOCKED after too many wrong PINs.'],
  modes: ['Practice mode plans and asks as usual but does nothing for real.', 'Step by step makes every step ask, even ones you set to just happen.',
    'Each switch here is written in the ledger, like on the Settings page.'],
  page: ['"Show what the AI sees" reads the tab exactly the way a task would, without doing anything.',
    'A CSS selector outlines what it matches for 3 seconds: a quick way to check a site changed.'],
  ledger: ['Every step, every yes and no, and every remote command (REMOTE) is in the ledger, chained so an edit shows.',
    'An unanswered AI message is never sent again by itself: allow it here if you are sure.'],
  storage: ['Secrets (your phone address, command topic, access token and PIN) show as "(set, not shown)".',
    'Deleting an item needs a typed YES and cannot be undone.'],
  report: ['The report holds what Spider was doing, its log, the ledger and errors; never passwords or your secrets.',
    'With the panel closed, this page makes a shorter report on its own.'],
};
function renderTips(name) {
  const ul = $('#tiplist');
  if (ul) ul.replaceChildren(...(TIPS[name] || []).map((t) => el('li', '', t)));
}

// ---------------------------------------------------------------- modes
const MODE_KEYS = ['practiceMode', 'stepMode', 'logLevel', 'traceHelper', 'debugKeep', 'stepDelayMs', 'showProtectionBar', 'labRun'];
function renderModes() {
  const box = $('#modes');
  box.replaceChildren(...MODE_KEYS.map((k) => {
    const d = SET.def(k), v = cur[k];
    const r = el('div', 'set');
    const words = el('div'); words.append(el('div', 'lbl', d.label), el('div', 'help', d.help || ''));
    const ctl = el('div', 'ctl');
    if (d.type === 'toggle') {
      const lab = el('label', 'switch');
      const c = document.createElement('input'); c.type = 'checkbox'; c.id = 'm-' + k; c.checked = !!v; c.setAttribute('aria-label', d.label);
      c.onchange = () => setMode(k, c.checked);
      lab.append(c, el('span', 'track'), el('span', '', v ? 'On' : 'Off'));
      ctl.append(lab);
    } else if (d.type === 'choice') {
      const s = document.createElement('select'); s.id = 'm-' + k;
      for (const o of d.options) s.append(new Option(o.label, o.value, false, o.value === v));
      s.onchange = () => setMode(k, s.value);
      ctl.append(s);
    } else {
      const i = document.createElement('input'); i.type = 'number'; i.id = 'm-' + k; i.min = d.min; i.max = d.max; i.value = v;
      i.onchange = () => setMode(k, i.value);
      ctl.append(i);
    }
    r.append(words, ctl);
    return r;
  }));
  $('#levelword').textContent = SET.show('logLevel', cur.logLevel);
}
async function setMode(k, v) {
  const r = await store.commit({ [k]: v }, 'Debug page');
  if (!r.ok) toast(r.errors.map((e) => e.error).join('; '), true);
  else if (r.changes.length) toast(`Saved. ${SET.def(k).label}: ${SET.show(k, store.get()[k])}`);
  cur = store.get();
  renderModes();
}

// ---------------------------------------------------------------- page tools
async function fillTabs() {
  const tabs = (await chrome.tabs.query({})).filter((t) => /^https?:/i.test(t.url || ''));
  const pick = $('#tabpick');
  pick.replaceChildren(...tabs.map((t) => new Option(`${(t.title || t.url).slice(0, 70)} · ${new URL(t.url).host}`, String(t.id))));
  if (!tabs.length) pick.append(new Option('(no website tabs are open)', ''));
}
async function spiderIdle() {
  const r = await ask({ t: 'state?' });
  return !(r && r.state && r.state.busy);
}
async function observeTab() {
  const id = Number($('#tabpick').value);
  if (!id) return;
  if (!(await spiderIdle())) { toast('Spider is working on a task: try again when it is done (or press STOP).', true); return; }
  const t0 = performance.now();
  try {
    const tab = new Tab(id);
    const o = await tab.dom('observe', { part: 1, chars: Number(cur.pageChars) || 2500, max: Number(cur.pageItems) || 120, screen: true,
      screenChars: Number(cur.pageChars) || 2500, showSecrets: cur.secretsHideFromAI === false, secretsOk: (cur.secretsTyping || 'never') !== 'never' });
    const text = B.formatPage(o || { unreadable: true, items: [], lines: [] }, 1, false);
    $('#obsout').textContent = text;
    $('#obsout').classList.remove('hidden');
    $('#obsinfo').textContent = `${(o && o.items || []).length} items · ${text.length} letters · ${Math.round(performance.now() - t0)} ms`;
  } catch (e) { toast('Could not read that tab: ' + e.message, true); }
}
async function testSelector() {
  const id = Number($('#tabpick').value), sel = $('#selector').value.trim();
  if (!id || !sel) return;
  if (!(await spiderIdle())) { toast('Spider is working on a task: try again when it is done.', true); return; }
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId: id }, args: [sel], func: (s) => {
      let els;
      try { els = [...document.querySelectorAll(s)]; } catch (e) { return { error: 'not a valid selector' }; }
      for (const e of els.slice(0, 200)) {
        const old = e.style.outline;
        e.style.outline = '3px solid #f76707';
        setTimeout(() => { e.style.outline = old; }, 3000);
      }
      return { count: els.length, first: els[0] ? (els[0].innerText || els[0].value || els[0].tagName).slice(0, 80) : '' };
    } });
    const v = r && r.result;
    $('#selinfo').textContent = v.error ? v.error : `${v.count} match${v.count === 1 ? '' : 'es'} (outlined in orange for 3 seconds)${v.first ? ` · first: "${v.first}"` : ''}`;
  } catch (e) { toast('Could not test it on that tab: ' + e.message, true); }
}

// ---------------------------------------------------------------- ledger
async function renderLedger() {
  const silk = store.silk;
  if (!silk) { $('#silkfacts').replaceChildren(el('dd', '', 'The ledger could not be opened.')); return; }
  const all = await silk.entries();
  const byKind = {}, byActor = {};
  for (const e of all) { byKind[e.kind] = (byKind[e.kind] || 0) + 1; byActor[e.actor] = (byActor[e.actor] || 0) + 1; }
  const settingsLines = all.filter((e) => e.summary.startsWith('SETTING ')).length;
  const facts = [['Entries', all.length], ['Head', silk.last ? silk.last.slice(0, 16) + '…' : '-'], ['Chain', silk.broken || 'intact'],
    ['By kind', Object.entries(byKind).map(([k, v]) => `${k} ${v}`).join(' · ')], ['By who', Object.entries(byActor).map(([k, v]) => `${k} ${v}`).join(' · ')],
    ['Settings changes recorded', settingsLines], ['If tampered', SET.show('tamperLock', cur.tamperLock)]];
  $('#silkfacts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', String(v))]));
  $('#silklast').replaceChildren(...all.slice(-50).reverse().map((e) => el('li', '', `${e.seq} ${e.timestamp.slice(11, 19)} ${e.actor} ${e.kind} ${e.summary}`)));
  const p = silk.pending.size;
  $('#pendinginfo').textContent = p ? `${p} message(s) to an AI never got an answer, so Spider will not resend them.` : 'None: every message to an AI got an answer (or was closed).';
  $('#clearpending').classList.toggle('hidden', !p);
}

// ---------------------------------------------------------------- storage
// every setting marked secret (phone address, command topic, access token, PIN) is never shown here
const SECRET_KEYS = { settings: SET.SETTINGS.filter((d) => d.secret).map((d) => d.key) };
async function renderStorage() {
  renderWebMemory();
  const all = await chrome.storage.local.get(null);
  const rows = Object.keys(all).sort().map((k) => [k, new Blob([JSON.stringify(all[k])]).size]);
  const total = rows.reduce((a, [, b]) => a + b, 0);
  $('#storetotal').textContent = `${rows.length} items · ${(total / 1024).toFixed(1)} KB`;
  $('#storelist').replaceChildren(...rows.map(([k, size]) => {
    const tr = el('tr');
    const act = el('td');
    const view = el('button', 'small', 'View');
    view.onclick = () => {
      let v = JSON.parse(JSON.stringify(all[k]));
      for (const s of SECRET_KEYS[k] || []) if (v && v[s]) v[s] = '(set, not shown)';
      if (k === 'debugTrail' && v && v.events) v = { saved: v.saved, events: `${v.events.length} events (see the Live log tab)` };
      $('#storeview').textContent = `${k}\n` + JSON.stringify(v, null, 1).slice(0, 60000);
      $('#storeview').classList.remove('hidden');
    };
    const del = el('button', 'small danger', 'Delete');
    del.onclick = async () => {
      const w = prompt(`Delete "${k}" from Spider's storage? This cannot be undone.${k === 'settings' ? ' Your settings go back to how Spider ships the next time the panel opens.' : ''}\n\nType YES to delete it.`);
      if (!w || w.trim().toUpperCase() !== 'YES') return;
      await chrome.storage.local.remove(k);
      try { if (store.silk && store.silk.writable()) await store.silk.append('KEEPER', 'DECISION', `STORAGE DELETED ${k} (Debug page)`); } catch (e) { /* locked */ }
      toast(`Deleted "${k}".`);
      renderStorage();
    };
    act.append(view, del);
    tr.append(el('td', '', k), el('td', '', size < 1024 ? `${size} B` : `${(size / 1024).toFixed(1)} KB`), act);
    return tr;
  }));
}

// 6.3: what Spider remembers of the sites Read site read (fingerprints, never words), and a way to forget it
async function renderWebMemory() {
  const idx = await WM.memoryIndex(chrome.storage.local);
  const pages = idx.reduce((n, x) => n + (Number(x.pages) || 0), 0);
  const host = (o) => { try { return new URL(o).host; } catch (e) { return o; } };
  $('#webmeminfo').textContent = idx.length
    ? `Sites' webs (to show what changed): ${idx.length} site${idx.length === 1 ? '' : 's'}, ${pages} pages: addresses, titles and codes, never the words · newest: ${host(idx[0].origin)}, ${WM.sinceWords(idx[0].at)}`
    : 'Sites\' webs (to show what changed): none remembered yet';
  $('#webmemforget').classList.toggle('hidden', !idx.length);
}

async function forgetWebs() {
  const idx = await WM.memoryIndex(chrome.storage.local);
  if (!idx.length) return;
  const w = prompt(`Forget the webs of ${idx.length} site${idx.length === 1 ? '' : 's'}? The next Read site of each then starts afresh (nothing to compare with). This cannot be undone.\n\nType YES to forget them.`);
  if (!w || w.trim().toUpperCase() !== 'YES') return;
  const n = await WM.forgetMemory(chrome.storage.local);
  try { if (store.silk && store.silk.writable()) await store.silk.append('KEEPER', 'DECISION', `WEBS FORGOTTEN ${n} site(s) (Debug page)`); } catch (e) { /* locked */ }
  toast(`Forgot the webs of ${n} site${n === 1 ? '' : 's'}.`);
  renderStorage();
}

// ---------------------------------------------------------------- report
async function localReport() {
  const L = [`Spider ${chrome.runtime.getManifest().version} problem report (made on the Debug page; the panel was not open)`, new Date().toString(), ''];
  L.push('== Settings (secrets not shown) ==', SET.exportJson(cur), '');
  const loose = SET.loosened(cur);
  L.push('== Protections loosened ==', ...(loose.length ? loose.map((x) => `${x.label}: ${x.value} (${x.risk})`) : ['none']), '');
  if (store.silk) {
    const v = await store.silk.verify({ force: true });
    L.push('== Silk ==', v.msg, ...(await store.silk.entries()).slice(-150).map((e) => `${e.seq} ${e.timestamp} ${e.actor} ${e.kind} ${e.summary}`), '');
  }
  L.push('== Debug trail ==', ...events.slice(-800).map((e) => `${new Date(e.at).toISOString()} L${e.lvl} ${e.source} ${e.what} ${details(e.data)}`));
  return L.join('\n');
}

// ---------------------------------------------------------------- start
function showTab(name) {
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === name);
  for (const s of document.querySelectorAll('.tab')) s.classList.toggle('hidden', s.id !== 't-' + name);
  history.replaceState(null, '', '#' + name);
  renderTips(name);
  if (name === 'now') renderNow();
  if (name === 'ledger') renderLedger();
  if (name === 'storage') renderStorage();
  if (name === 'page') fillTabs();
  if (name === 'modes') renderModes();
  if (name === 'live') { renderLive(); renderChips(); }
}

async function main() {
  cur = await store.open();
  document.body.classList.toggle('light', cur.theme === 'light');
  document.body.classList.toggle('calm', cur.reduceMotion === true);
  document.documentElement.style.setProperty('--scale', String((Number(cur.textSize) || 100) / 100));
  listen();
  store.onChange((s) => { cur = s; if (!$('#t-modes').classList.contains('hidden')) renderModes(); });
  $('#vers').textContent = `Spider ${chrome.runtime.getManifest().version} · health checks, live log, and tools for finding problems`;
  for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => showTab(b.dataset.tab));
  $('#runchecks').addEventListener('click', runChecks);
  for (const id of ['#fsource', '#flevel']) $(id).addEventListener('change', renderLive);
  $('#ftext').addEventListener('input', renderLive);
  $('#livepause').addEventListener('click', () => { livePaused = !livePaused; $('#livepause').textContent = livePaused ? 'Resume' : 'Pause'; if (!livePaused) renderLive(); });
  $('#liveclear').addEventListener('click', () => { events = []; seen.clear(); renderLive(); });
  $('#livesave').addEventListener('click', () => download(`spider-debug-trail-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`,
    events.map((e) => `${new Date(e.at).toISOString()} L${e.lvl} ${e.source} ${e.what} ${details(e.data)}`).join('\n')));
  $('#savetrail').addEventListener('click', () => $('#livesave').click());
  $('#tabsreload').addEventListener('click', fillTabs);
  $('#observe').addEventListener('click', observeTab);
  $('#seltest').addEventListener('click', testSelector);
  $('#verify').addEventListener('click', async () => {
    const r = await ask({ t: 'cmd', cmd: 'verifySilk' }, 30000);
    const v = r || (store.silk ? await store.silk.verify({ force: true }) : { ok: false, msg: 'the ledger could not be opened' });
    $('#verifyinfo').className = 'st ' + (v.ok ? 'good' : 'bad');
    $('#verifyinfo').textContent = v.ok ? 'Chain intact' + (v.msg ? ': ' + v.msg : '') : (v.msg || 'Broken');
    renderLedger();
  });
  $('#clearpending').addEventListener('click', async () => {
    const r = await ask({ t: 'cmd', cmd: 'clearPending' }, 10000);
    if (r && r.ok) toast(`Spider may send ${r.cleared} message(s) again.`);
    else toast('Open the Spider panel first: it keeps the list of unanswered messages.', true);
    setTimeout(renderLedger, 400);
  });
  $('#storereload').addEventListener('click', renderStorage);
  $('#webmemforget').addEventListener('click', forgetWebs);
  $('#makereport').addEventListener('click', async () => {
    $('#reportinfo').textContent = 'Making the report...';
    const r = await ask({ t: 'cmd', cmd: 'report' }, 60000);
    if (r && r.ok) { $('#reportinfo').textContent = 'Saved in your Downloads folder by the Spider panel (and in SpiderWorkspace\\reports).'; return; }
    download(`spider-report-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`, await localReport());
    $('#reportinfo').textContent = 'The panel is not open, so this page made a shorter report. Saved in your Downloads folder.';
  });
  $('#stopall').addEventListener('click', async () => {
    const r = await ask({ t: 'cmd', cmd: 'stop' }, 4000);
    toast(r && r.ok ? 'STOP sent: Spider stops everything.' : 'The Spider panel is not open, so nothing is running.');
  });
  addEvents(await savedTrail());
  const t = await ask({ t: 'trail?' }, 1500);
  if (t && t.events) addEvents(t.events);
  setInterval(() => { if (!$('#t-now').classList.contains('hidden') && !document.hidden) renderNow(); }, 2000);
  const first = (location.hash || '#health').slice(1);
  showTab(['health', 'live', 'now', 'modes', 'page', 'ledger', 'storage', 'report'].includes(first) ? first : 'health');
  $('#who_again').addEventListener('click', () => whoAmI());
  whoAmI().catch((e) => { $('#who_verdict').textContent = 'Could not read back: ' + String((e && e.message) || e); });
  await runChecks();
  window.spiderDebug = { runChecks, events: () => events.slice(), ask, setMode, renderLedger, observeTab, testSelector, renderNow,     // for the tests
    whoAmI, who: () => who };
  document.body.dataset.ready = '1';
}

main().catch((e) => { document.body.prepend(Object.assign(document.createElement('pre'), { className: 'fatal', textContent: 'Debug could not open: ' + (e.stack || e) })); });
