// debug.js -- Spider's debug trail, for the Debug page.
//
// Any part of Spider calls debug(source, what, data). Events go out live on a
// BroadcastChannel (the Debug page listens) and the last N are kept (Settings,
// Debug: "Debug events kept"), so the Debug page can show them even if it was
// opened later. How much is recorded follows "How much the Debug page
// records" (quiet: problems only ... everything: also every helper message).
//
// Never put page text, typed text, AI answers or secrets in data: only kinds,
// counts, timings, ids and short reasons.

export const CHANNEL = 'spider-debug';
export const LEVELS = { quiet: 0, normal: 1, verbose: 2, trace: 3 };
const KEY = 'debugTrail';

let level = 1;
let keep = 2000;
let ring = [];
let bc = null;
let saveTimer = null;
let seq = 0;
const listeners = new Set();
let storage = null;           // chrome.storage.local, when there is one

try { bc = new BroadcastChannel(CHANNEL); if (bc && bc.unref) bc.unref(); } catch (e) { bc = null; }   // unref: Node only, lets a test exit
try { if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) storage = chrome.storage.local; } catch (e) { storage = null; }

// Called with the settings whenever they change.
export function configure(s) {
  level = LEVELS[(s && s.logLevel) || 'normal'] ?? 1;
  keep = Math.max(100, Math.min(20000, Number(s && s.debugKeep) || 2000));
  if (ring.length > keep) ring = ring.slice(-keep);
}
export function currentLevel() { return level; }

// lvl: 0 = a problem (always kept), 1 = normal, 2 = detail, 3 = everything
export function debug(source, what, data, lvl = 2) {
  if (lvl > level) return null;
  const ev = { n: ++seq, at: Date.now(), source: String(source).slice(0, 30), what: String(what).slice(0, 60), lvl, data: tidy(data) };
  ring.push(ev);
  if (ring.length > keep) ring.splice(0, ring.length - keep);
  try { if (bc) bc.postMessage({ t: 'ev', ev }); } catch (e) { /* channel closed */ }
  for (const f of listeners) { try { f(ev); } catch (e) { /* a listener failed */ } }
  scheduleSave();
  return ev;
}
export function debugError(source, err, data) {
  const msg = String((err && err.message) || err || 'error').slice(0, 300);
  const stack = err && err.stack ? String(err.stack).split('\n').slice(0, 6).join('\n').slice(0, 900) : '';
  return debug(source, 'error', Object.assign({ message: msg, stack }, data || {}), 0);
}
export function onDebug(f) { listeners.add(f); return () => listeners.delete(f); }
export function trail() { return ring.slice(); }
export function clearTrail() { ring = []; cleared = true; return scheduleSave(true); }
export function saveTrailNow() { return scheduleSave(true); }

// Small, safe copies only: strings are cut, nested objects flattened one level.
function tidy(data) {
  if (data == null) return null;
  if (typeof data !== 'object') return String(data).slice(0, 200);
  const out = {};
  for (const [k, v] of Object.entries(data).slice(0, 24)) {
    if (v == null || typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, k === 'stack' ? 900 : 200);
    else out[k] = JSON.stringify(v).slice(0, 200);
  }
  return out;
}

// The panel, the Settings page and the Debug page each keep their own events and
// save them under one key, so a save adds to what the others saved instead of
// replacing it (or the Settings page would wipe the panel's trail, which is what
// you need after a crash). Saves from this page run one at a time.
const keyOf = (e) => `${e.at}|${e.n}|${e.source}|${e.what}`;
let saving = Promise.resolve();
let cleared = false;
function scheduleSave(now) {
  if (!storage) return Promise.resolve();
  if (saveTimer && !now) return saving;
  const run = () => {
    saveTimer = null;
    const wipe = cleared;
    cleared = false;
    saving = saving.then(async () => {
      try {
        const old = wipe ? [] : (((await storage.get(KEY))[KEY] || {}).events || []);
        const mine = new Set(ring.map(keyOf));
        const events = old.filter((e) => e && !mine.has(keyOf(e))).concat(ring)
          .sort((a, b) => a.at - b.at || a.n - b.n).slice(-keep);
        await storage.set({ [KEY]: { saved: Date.now(), events } });
      } catch (e) { /* storage gone */ }
    });
    return saving;
  };
  if (now) { if (saveTimer) clearTimeout(saveTimer); return run(); }
  saveTimer = setTimeout(run, 1500);
  return saving;
}

export async function savedTrail() {
  if (!storage) return [];
  try { const g = await storage.get(KEY); return ((g[KEY] || {}).events) || []; } catch (e) { return []; }
}

// Catch errors on a page (panel, Settings, Debug) into the trail.
export function catchPageErrors(source) {
  if (typeof window === 'undefined') return;
  window.addEventListener('error', (e) => debugError(source, e.error || e.message, { where: `${e.filename || ''}:${e.lineno || ''}` }));
  window.addEventListener('unhandledrejection', (e) => debugError(source, e.reason || 'unhandled promise rejection'));
}

// Time an async job: debug(source, what, { ms, ok }).
export async function timed(source, what, fn, data, lvl = 2) {
  const t0 = Date.now();
  try {
    const r = await fn();
    debug(source, what, Object.assign({ ms: Date.now() - t0, ok: true }, data || {}), lvl);
    return r;
  } catch (e) {
    debug(source, what, Object.assign({ ms: Date.now() - t0, ok: false, error: String((e && e.message) || e).slice(0, 160) }, data || {}), Math.min(lvl, 1));
    throw e;
  }
}
