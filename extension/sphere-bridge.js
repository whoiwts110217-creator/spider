// sphere-bridge.js -- connects the SPHERE website to Spider, so the spin you set
// on the website and the spin on Spider's SPHERE page stay the same.
// A content script: it only wakes up on a page that says it is the SPHERE
// website (<meta name="spider-sphere-site">). It passes the spin record
// (chrome.storage.local "sphereSpin") back and forth, and since 5.1 two more
// things, one way: whether you let the website see what Spider is doing
// ("sphereShare", one yes or no; Settings, Connected apps; off as Spider
// ships) and, only on a yes, Spider's state word, step number, where the next
// step goes and when it said so ("sphereLive"). Never the task, the page or
// anything typed, and it never reads your settings. Since 6.0 one more, only
// on a yes ("sphereCommands": Settings, Remote control, "Take commands from the
// SPHERE website", off as Spider ships): the website's Stop, Pause, Resume and
// Status buttons. A command goes to Spider's panel, which checks it against
// your switches again and answers in a line the website shows. And one more yes
// or no ("sphereDetails": Settings, Connected apps, "Also show the task and next
// step on the SPHERE website", off as Spider ships): only then do the task's
// words and the next step (cut short, secrets hidden by Spider) pass. Nothing else.
// The site and Spider both keep the NEWEST change ("at"), so updates never loop.
(() => {
  if (!document.querySelector('meta[name="spider-sphere-site"]')) return;
  const KEY = 'sphereSpin';
  const SHARE = 'sphereShare';
  const LIVE = 'sphereLive';
  const CMDS = 'sphereCommands';
  const DETAILS = 'sphereDetails';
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
  // Only the four coarse fields, in known words, reach the website; the task and
  // next step too only on the details yes, as one short line of plain text each.
  const words = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  const cleanLive = (v, details) => {
    if (!v || typeof v !== 'object') return null;
    const out = {
      state: STATES.includes(v.state) ? v.state : 'idle',
      step: Math.floor(num(v.step, 0, 999, 0)),
      route: ROUTES.includes(v.route) ? v.route : '',
      at: num(v.at, 0, Date.now(), 0),
    };
    if (details === true) {
      const task = words(v.task), next = words(v.next);
      if (task) out.task = task;
      if (next) out.next = next;
    }
    // a swarm (6.1): how many of its tasks are working, waiting for you, finished; numbers only
    const sw = v.swarm && typeof v.swarm === 'object' ? v.swarm : null;
    const total = sw ? Math.floor(num(sw.total, 0, 99, 0)) : 0;
    if (total > 0) {
      const done = Math.min(total, Math.floor(num(sw.done, 0, 99, 0)));
      const waiting = Math.min(total - done, Math.floor(num(sw.waiting, 0, 99, 0)));
      const working = Math.min(total - done - waiting, Math.floor(num(sw.working, 0, 99, 0)));
      out.swarm = { working, waiting, done, total };
    }
    return out;
  };
  const post = (type, state, extra) => {
    try { window.postMessage(Object.assign({ channel: CH, from: 'spider', type, state, version: chrome.runtime.getManifest().version }, extra), location.origin); } catch (e) { /* Spider was reloaded: refresh the page */ }
  };
  const read = async () => { try { return (await chrome.storage.local.get(KEY))[KEY] || null; } catch (e) { return null; } };
  const readLive = async () => {
    try {
      const got = await chrome.storage.local.get([SHARE, LIVE, CMDS, DETAILS]);
      const sharing = got[SHARE] === true;
      const details = sharing && got[DETAILS] === true;
      return { sharing, details, live: sharing ? cleanLive(got[LIVE], details) : null, commands: got[CMDS] === true };
    } catch (e) { return { sharing: false, details: false, live: null, commands: false }; }
  };
  // A button on the website: one short command, to Spider's panel, which answers in one line.
  const command = async (m) => {
    const id = String(m.id || '').slice(0, 40);
    const text = String(m.command || '').trim().slice(0, 300);
    const { commands } = await readLive();
    if (!commands) { post('reply', null, { id, ok: false, commands: false, text: 'Commands from the SPHERE website are off (in Spider: Settings, Remote control).' }); return; }
    if (!text) return;
    let r = null;
    try { r = await chrome.runtime.sendMessage({ type: 'sphere-command', command: text }); } catch (err) { r = null; }
    post('reply', null, { id, ok: !!(r && r.ok), commands: true,
      text: r ? String(r.text || '').slice(0, 600) : 'Spider\'s panel is not open, so nothing heard that. Open Spider and try again.' });
  };

  window.addEventListener('message', async (e) => {
    const m = e.data;
    if (e.source !== window || !m || m.channel !== CH || m.from !== 'site') return;
    if (m.type === 'hello') post('state', await read(), await readLive());
    if (m.type === 'command') command(m);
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
      else if (ch[SHARE] || ch[LIVE] || ch[CMDS] || ch[DETAILS]) post('live', null, await readLive());
    });
  } catch (e) { /* Spider was reloaded */ }
  post('ready', null);
})();
