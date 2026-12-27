// util.js -- small shared helpers.

// Waits run on a tiny worker thread. Browsers slow normal page timers to
// about once a MINUTE when a window has been hidden or covered for a while;
// worker timers keep their pace, so Spider doesn't crawl when you look away.
let worker = null;
let seq = 0;
const waits = new Map();
function timerWorker() {
  if (worker === null) {
    try {
      worker = new Worker(new URL('./timer-worker.js', import.meta.url));
      worker.onmessage = (e) => { const r = waits.get(e.data); if (r) { waits.delete(e.data); r(); } };
      worker.onerror = () => { worker = false; for (const r of waits.values()) r(); waits.clear(); };
    } catch (e) { worker = false; }
  }
  return worker;
}
// One at a time, across every Spider page and every task (navigator.locks, by name): for work that
// reads something, then writes what follows from it (a task number, a stored list).
const lockTails = new Map();
export async function oneAtATime(name, fn) {
  if (globalThis.navigator?.locks?.request) return navigator.locks.request(name, fn);
  // Local fallback for tests or contexts without browser locks. Do not overlap same-key writes.
  const tail = (lockTails.get(name) || Promise.resolve()).then(fn);
  const barrier = tail.catch(() => {});
  lockTails.set(name, barrier);
  try { return await tail; }
  finally { if (lockTails.get(name) === barrier) lockTails.delete(name); }
}

export const sleep = (ms) => new Promise((r) => {
  const w = typeof Worker !== 'undefined' ? timerWorker() : false;
  if (!w) { setTimeout(r, ms); return; }
  const id = ++seq;
  waits.set(id, r);
  w.postMessage([id, ms]);
});

export class StopError extends Error {
  constructor(msg) { super(msg || 'stopped by you'); this.name = 'StopError'; }
}

export const norm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

// One legal silk summary: one line, no pipes, bounded length.
// 6.6: a title and its words, said once: "Stopped by you (the other tasks carried on)", not "Stopped by you: stopped
// by you (...)"; "Done by Spider's own brain ...", not "Done: Done by ..." (a swarm's rows and its end)
export function saidOnce(title, text) {
  const t = String(title || ''), x = String(text || '');
  if (!x) return t;
  if (!t) return x;
  const same = x.slice(0, t.length).toLowerCase() === t.toLowerCase() && !/[\p{L}\p{N}]/u.test(x.charAt(t.length));
  return same ? t + x.slice(t.length) : `${t}: ${x}`;
}

export function clean(text, limit = 400) {
  let t = norm(String(text == null ? '' : text).replace(/\|/g, '/'));
  if (t.length > limit) t = t.slice(0, limit - 3) + '...';
  return t || '-';
}

// Local time with offset, seconds precision -- same as Python isoformat:
// 2026-11-19T08:31:00-05:00
export function nowIso(d = new Date()) {
  const p = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:` +
    `${p(d.getMinutes())}:${p(d.getSeconds())}${sign}${p(off / 60)}:${p(off % 60)}`;
}

export async function sha256hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function isWebUrl(u) {
  return /^https?:\/\//i.test(u || '');
}

// Spider's own pages that a task may work in. As shipped only the two views;
// Settings, Protections ("Let Spider's AI work on Spider's own control pages")
// adds Settings, Debug, MILLENNIUM, the Python workbench and the welcome page.
export const SPIDER_PAGES = ['sphere.html', 'lego.html'];
// The panel is never one of them: opening it in a tab would start a second Spider.
// Settings, Protections: "Let Spider's AI work on Spider's own control pages".
// On: also Settings, Debug, MILLENNIUM and the Workbench (never the panel itself).
export const CONTROL_PAGES = ['settings.html', 'debug.html', 'millennium.html', 'workbench.html', 'welcome.html'];
let controlPagesOk = false;
export function setOwnPagesAllowed(on) { controlPagesOk = on === true; }
function ownPagesNow() { return controlPagesOk ? SPIDER_PAGES.concat(CONTROL_PAGES) : SPIDER_PAGES; }

function ownBase() {
  try { return chrome.runtime.getURL(''); } catch (e) { return ''; }
}

// The real address of one of those pages, from what a task or an AI wrote:
// chrome-extension://<id>/sphere.html (from this copy of Spider or another
// copy), sphere.html, or just SPHERE / LEGO. '' when it is not one of them.
export function spiderPage(u) {
  const s = String(u || '').trim();
  const base = ownBase();
  if (!base || !s) return '';
  let page = '', rest = '';
  const m = /^chrome-extension:\/\/[a-p]{32}\/([^?#\s]*)([?#][^\s]*)?$/i.exec(s);
  if (m) { page = m[1].toLowerCase(); rest = m[2] || ''; } else {
    const w = /^(sphere|lego|settings|debug|millennium|workbench|welcome)(\.html)?$/i.exec(s);
    if (w) page = w[1].toLowerCase() + '.html';
  }
  return ownPagesNow().includes(page) ? base + page + rest : '';
}

// Is this tab one of the Spider pages above, in THIS copy of Spider?
export function isSpiderPage(u) {
  const base = ownBase();
  if (!base || !String(u || '').startsWith(base)) return false;
  return ownPagesNow().includes(String(u).slice(base.length).split(/[?#]/)[0].toLowerCase());
}

// A tab Spider can work in: a website, or one of its own view pages.
export function workable(u) {
  return isWebUrl(u) || isSpiderPage(u);
}

// The page a task names: a full address in the text, or SPHERE / LEGO by name.
export function pageInTask(text) {
  const t = String(text || '');
  const m = /(?:https?|chrome-extension):\/\/[^\s"'<>)\]]+/i.exec(t);
  if (m) {
    const u = m[0].replace(/[.,;:!?]+$/, '');
    return spiderPage(u) || (isWebUrl(u) ? u : '') || (/^chrome-extension:/i.test(u) ? u : '');
  }
  if (/\bSPHERE\b/.test(t) || /\bsphere (tab|page|map|view)\b/i.test(t)) return spiderPage('sphere');
  if (/\blego (tab|page|manual|view)\b/i.test(t)) return spiderPage('lego');   // not bare "LEGO": people buy LEGO sets
  return '';
}

// Same page address? (ignores #fragments and a trailing slash)
export function sameUrl(a, b) {
  const n = (u) => String(u || '').split('#')[0].replace(/\/+$/, '');
  return n(a) === n(b);
}

// 6.4 (blended from the 6.3.1 candidate, which compared addresses exactly): the same page AND the same
// route after '#', because a one-page app's #/inbox and #/sent are different screens and a click planned
// on one must not land on the other. A trailing slash still makes no difference (example.com is
// example.com/), so going to the page you are on is never mistaken for a page that would not change.
export function sameRoute(a, b) {
  const hash = (u) => { const t = String(u || ''), i = t.indexOf('#'); return i < 0 || i === t.length - 1 ? '' : t.slice(i); };
  return sameUrl(a, b) && hash(a) === hash(b);
}

export function host(u) {
  try { return new URL(u).host; } catch (e) { return ''; }
}

export function download(filename, text, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// A window box Chrome accepts: no bigger than the screen and wholly on it. Chrome refuses a window
// that is less than half on the screen ("Bounds must be at least 50% within visible screen space"),
// which a small or scaled screen (Windows at 125% or 150%) can hit. scr: window.screen.
export function fitWindow(box, scr) {
  const s = scr || {};
  const SW = Math.max(100, s.availWidth || 1280), SH = Math.max(100, s.availHeight || 800);
  const L = s.availLeft || 0, T = s.availTop || 0;
  const b = box || {};
  const width = Math.max(100, Math.min(SW, Math.round(b.width || SW)));
  const height = Math.max(100, Math.min(SH, Math.round(b.height || SH)));
  const left = Math.max(L, Math.min(L + SW - width, Math.round(b.left == null ? L : b.left)));
  const top = Math.max(T, Math.min(T + SH - height, Math.round(b.top == null ? T : b.top)));
  return { left, top, width, height };
}

// chrome.windows.create, but a screen that still refuses the box (a monitor unplugged, scaling
// changed) gets the window anyway: Chrome then places and sizes it itself.
export async function createWindow(opts) {
  try {
    return await chrome.windows.create(opts);
  } catch (e) {
    if (!/bounds/i.test(String((e && e.message) || e))) throw e;
    const o = Object.assign({}, opts);
    delete o.left; delete o.top; delete o.width; delete o.height;
    return chrome.windows.create(o);
  }
}

// Words for the SPHERE website (6.0, only with "Also show the task and next step"):
// one line, at most 120 characters, card numbers and whatever follows "password",
// "PIN" or "code" hidden.
export function siteWords(text, most = 120) {
  let t = String(text || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  t = t.replace(/\b(?:\d[ -]?){13,19}\b/g, '••••');
  t = t.replace(/\b(pass(?:word|code|phrase)?|pin|cvv|cvc|code|otp|token|secret)\b(\s*(?:is|:|=)?\s*)(\S+)/gi, (m, w, gap) => `${w}${gap || ' '}••••`);
  return t.length > most ? t.slice(0, most - 1) + '…' : t;
}

// Keep a live marker until the terminal ledger write. Closing a browser context drops
// its Web Lock automatically. Without Web Locks this marker covers only the current realm.
const activeJobs = new Set();
export async function retainJob(id) {
  const name = 'spider-active-' + id;
  if (!globalThis.navigator?.locks?.request) {
    if (activeJobs.has(name)) return null;
    activeJobs.add(name);
    return () => activeJobs.delete(name);
  }
  return new Promise((resolve, reject) => {
    navigator.locks.request(name, { ifAvailable: true }, lock => {
      if (!lock) { resolve(null); return; }
      return new Promise(release => resolve(release));
    }).catch(reject);
  });
}
