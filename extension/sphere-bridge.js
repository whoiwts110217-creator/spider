// sphere-bridge.js -- connects the SPHERE website to Spider, so the spin you set
// on the website and the spin on Spider's SPHERE page stay the same.
// A content script: it only wakes up on a page that says it is the SPHERE
// website (<meta name="spider-sphere-site">), and it only passes the spin
// record (chrome.storage.local "sphereSpin") back and forth: nothing else.
// The site and Spider both keep the NEWEST change ("at"), so updates never loop.
(() => {
  if (!document.querySelector('meta[name="spider-sphere-site"]')) return;
  const KEY = 'sphereSpin';
  const CH = 'spider-sphere';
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
  const post = (type, state) => window.postMessage({ channel: CH, from: 'spider', type, state, version: chrome.runtime.getManifest().version }, location.origin);
  const read = async () => { try { return (await chrome.storage.local.get(KEY))[KEY] || null; } catch (e) { return null; } };

  window.addEventListener('message', async (e) => {
    const m = e.data;
    if (e.source !== window || !m || m.channel !== CH || m.from !== 'site') return;
    if (m.type === 'hello') post('state', await read());
    if (m.type === 'set') {
      const next = clean(m.state);
      const cur = await read();
      if (next && (!cur || next.at > (Number(cur.at) || 0))) {
        try { await chrome.storage.local.set({ [KEY]: next }); } catch (err) { /* Spider was reloaded: refresh the page */ }
      }
    }
  });
  try {
    chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[KEY]) post('state', ch[KEY].newValue || null); });
  } catch (e) { /* Spider was reloaded */ }
  post('ready', null);
})();
