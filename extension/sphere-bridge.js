// sphere-bridge.js -- connects the SPHERE website to Spider, so the spin you set
// on the website and the spin on Spider's SPHERE page stay the same.
// A content script: it only wakes up on a page that says it is the SPHERE
// website (<meta name="spider-sphere-site">). It passes the spin record
// (chrome.storage.local "sphereSpin") back and forth, and since 5.1 two more
// things, one way: whether you let the website see what Spider is doing
// ("sphereShare", one yes or no; Settings, Connected apps; off as Spider
// ships) and, only on a yes, Spider's state word, step number, where the next
// step goes and when it said so ("sphereLive"). Never the task, the page or
// anything typed, and it never reads your settings. Nothing else.
// The site and Spider both keep the NEWEST change ("at"), so updates never loop.
(() => {
  if (!document.querySelector('meta[name="spider-sphere-site"]')) return;
  const KEY = 'sphereSpin';
  const SHARE = 'sphereShare';
  const LIVE = 'sphereLive';
  const CH = 'spider-sphere';
  const STATES = ['idle', 'thinking', 'research', 'browser', 'desktop', 'python', 'tools', 'waiting', 'paused', 'done', 'error', 'loop'];
  const ROUTES = ['browser', 'windows', 'clicker', 'python', 'tools', 'ai', 'you'];
  const num = (v, lo, hi, d) => { const n = Number(v); return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
  // Only a well-formed spin record goes into Spider's storage.
  const clean = (s) => (s && typeof s === 'object' ? {
    on: s.on === true,
    rpm: Math.round(num(s.rpm, 1, 120, 12)),
    dir: Number(s.dir) < 0 ? -1 : 1,
    target: Math.floor(num(s.target, 0, 9999, 0)),
    base: num(s.base, 0, 1e7, 0),
    since: num(s.since, 0, 1e15, 0),
    at: num(s.at, 0, 1e15, 0),
    by: String(s.by || 'SPHERE website').slice(0, 40),
  } : null);
  // Only the four coarse fields, in known words, ever reach the website.
  const cleanLive = (v) => (v && typeof v === 'object' ? {
    state: STATES.includes(v.state) ? v.state : 'idle',
    step: Math.floor(num(v.step, 0, 999, 0)),
    route: ROUTES.includes(v.route) ? v.route : '',
    at: num(v.at, 0, Date.now(), 0),
  } : null);
  const post = (type, state, extra) => {
    try { window.postMessage(Object.assign({ channel: CH, from: 'spider', type, state, version: chrome.runtime.getManifest().version }, extra), location.origin); } catch (e) { /* Spider was reloaded: refresh the page */ }
  };
  const read = async () => { try { return (await chrome.storage.local.get(KEY))[KEY] || null; } catch (e) { return null; } };
  const readLive = async () => {
    try {
      const got = await chrome.storage.local.get([SHARE, LIVE]);
      const sharing = got[SHARE] === true;
      return { sharing, live: sharing ? cleanLive(got[LIVE]) : null };
    } catch (e) { return { sharing: false, live: null }; }
  };

  window.addEventListener('message', async (e) => {
    const m = e.data;
    if (e.source !== window || !m || m.channel !== CH || m.from !== 'site') return;
    if (m.type === 'hello') post('state', await read(), await readLive());
    if (m.type === 'set') {
      const next = clean(m.state);
      const cur = await read();
      if (next && (!cur || next.at > (Number(cur.at) || 0))) {
        try { await chrome.storage.local.set({ [KEY]: next }); } catch (err) { /* Spider was reloaded: refresh the page */ }
      }
    }
  });
  try {
    chrome.storage.onChanged.addListener(async (ch, area) => {
      if (area !== 'local') return;
      if (ch[KEY]) post('state', ch[KEY].newValue || null, await readLive());
      else if (ch[SHARE] || ch[LIVE]) post('live', null, await readLive());
    });
  } catch (e) { /* Spider was reloaded */ }
  post('ready', null);
})();
