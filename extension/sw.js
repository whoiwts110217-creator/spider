// sw.js -- background. Tiny on purpose: the real work happens in the Spider
// panel, so nothing runs (or uses memory) when you are not using Spider.
// It also wakes Spider for your schedules, brings Spider forward when you
// click one of its notifications, and keeps the SPHERE website's one yes/no.
import { loadSchedules, saveSchedules, nextRun } from './lib/schedule.js';
import { createWindow } from './lib/util.js';

const PANEL = 'panel.html';

async function openWindow() {
  const url = chrome.runtime.getURL(PANEL);
  const [open] = await chrome.tabs.query({ url });
  if (open) {
    await chrome.windows.update(open.windowId, { focused: true });
    await chrome.tabs.update(open.id, { active: true });
    return;
  }
  await createWindow({ url, type: 'popup', width: 440, height: 860 });      // a screen too small for that: Chrome sizes it
}

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.create({ id: 'spider-window', title: 'Open Spider in its own window', contexts: ['action'] }, () => void chrome.runtime.lastError);
  if (details.reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === 'spider-window') openWindow();
});

// Click the Spider button: open the side panel; if this browser can't (or its
// sidebar is switched off), open Spider in its own small window instead.
chrome.action.onClicked.addListener((tab) => {
  if (chrome.sidePanel && chrome.sidePanel.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => openWindow());
  } else {
    openWindow();
  }
});

// ---------------------------------------------------------------- schedules
async function arm() {
  const list = await loadSchedules();
  const alarms = await chrome.alarms.getAll();
  for (const a of alarms) {
    if (a.name.startsWith('spider-sched:') && !list.some((s) => s.enabled && s.next && 'spider-sched:' + s.id === a.name)) await chrome.alarms.clear(a.name);
  }
  for (const s of list) {
    if (!s.enabled || !s.next) continue;
    const cur = alarms.find((a) => a.name === 'spider-sched:' + s.id);
    if (!cur || Math.abs(cur.scheduledTime - s.next) > 1000) chrome.alarms.create('spider-sched:' + s.id, { when: Math.max(Date.now() + 500, s.next) });
  }
}

async function panelOpen() {
  try {
    if (chrome.runtime.getContexts) {
      const ctx = await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL', 'TAB', 'POPUP'] });
      return ctx.some((c) => /\/panel\.html/.test(c.documentUrl || ''));
    }
  } catch (e) { /* older browser */ }
  return false;
}

chrome.alarms.onAlarm.addListener(async (al) => {
  if (!al.name.startsWith('spider-sched:')) return;
  const id = al.name.slice('spider-sched:'.length);
  const list = await loadSchedules();
  const s = list.find((x) => x.id === id);
  if (!s || !s.enabled) return;
  s.next = s.when && s.when.once ? null : nextRun(s.when);       // keep ticking even if this run fails
  if (!s.next && s.when && s.when.once) s.enabled = false;
  s.due = (s.due || 0) + 1;
  await saveSchedules(list);
  if (await panelOpen()) {
    chrome.runtime.sendMessage({ type: 'run-schedule', id }).catch(() => {});
  } else {
    await createWindow({ url: chrome.runtime.getURL(PANEL + '?run=' + encodeURIComponent(id)), type: 'popup', width: 440, height: 860 });
  }
});

chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.schedules) arm(); });
chrome.runtime.onStartup.addListener(arm);
chrome.runtime.onInstalled.addListener(arm);

// ---------------------------------------------------------------- the SPHERE website
// sphere-bridge.js runs on the SPHERE website, so it never reads your settings.
// It gets one yes or no here ("sphereShare"): whether you let the website see
// what Spider is doing (Settings, Connected apps). Switched off, what the
// website was told ("sphereLive") is taken back.
// Since 6.0 a second yes or no ("sphereCommands"): whether the website's Stop, Pause,
// Resume and Status buttons reach Spider (Settings, Remote control). The panel checks
// every command against your settings again; this only tells the website to show them.
// And a third ("sphereDetails", Settings, Connected apps): whether the task's words and
// the next step may pass too. Switched off, they are taken out of what the website was told.
async function syncSphereShare(settings) {
  try {
    const on = !!(settings && settings.sphereSiteState === true);
    const cmds = !!(settings && settings.remoteSphere === true);
    const details = on && settings.sphereSiteDetails === true;
    const got = await chrome.storage.local.get(['sphereShare', 'sphereCommands', 'sphereDetails', 'sphereLive']);
    if (got.sphereShare !== on) await chrome.storage.local.set({ sphereShare: on });
    if (got.sphereCommands !== cmds) await chrome.storage.local.set({ sphereCommands: cmds });
    if (got.sphereDetails !== details) await chrome.storage.local.set({ sphereDetails: details });
    if (!on) await chrome.storage.local.remove('sphereLive');
    else if (!details && got.sphereLive && (got.sphereLive.task || got.sphereLive.next)) {
      const { task, next, ...rest } = got.sphereLive;
      await chrome.storage.local.set({ sphereLive: rest });
    }
  } catch (e) { /* storage not available */ }
}
const syncSphereShareNow = async () => { try { await syncSphereShare((await chrome.storage.local.get('settings')).settings); } catch (e) { /* */ } };
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.settings) syncSphereShare(ch.settings.newValue); });
chrome.runtime.onStartup.addListener(syncSphereShareNow);
chrome.runtime.onInstalled.addListener(syncSphereShareNow);

// A click on a Spider notification brings Spider forward.
chrome.notifications.onClicked.addListener(async (nid) => {
  chrome.notifications.clear(nid);
  const url = chrome.runtime.getURL(PANEL);
  const tabs = await chrome.tabs.query({});
  const t = tabs.find((x) => (x.url || '').startsWith(url));
  if (t) { await chrome.windows.update(t.windowId, { focused: true }); await chrome.tabs.update(t.id, { active: true }); return; }
  const [w] = await chrome.windows.getAll({ windowTypes: ['normal'] });
  if (w && chrome.sidePanel && chrome.sidePanel.open) { try { await chrome.sidePanel.open({ windowId: w.id }); await chrome.windows.update(w.id, { focused: true }); return; } catch (e) { /* needs a click */ } }
  openWindow();
});
