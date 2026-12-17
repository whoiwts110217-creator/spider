// tab.js -- one browser tab, driven the way a person drives it.
//
// Reading and small page edits go through chrome.scripting (isolated world).
// Clicks, hover, drag, typing and keyboard shortcuts go through chrome.debugger,
// which makes them real, trusted input -- the page cannot tell them apart from
// your own mouse and keyboard, so they work on any site. While Spider holds a
// tab, the browser shows a "Spider started debugging this browser" bar.
// Pressing Cancel on that bar is an emergency stop.

import { sleep, isSpiderPage } from './util.js';
import { spiderDom } from './dom.js';

const attached = new Set();
let cancelHandler = null;

if (typeof chrome !== 'undefined' && chrome.debugger && chrome.debugger.onDetach) {
  chrome.debugger.onDetach.addListener((src, reason) => {
    attached.delete(src.tabId);
    if (reason === 'canceled_by_user' && cancelHandler) cancelHandler(src.tabId);
  });
}

export function onUserCancel(fn) { cancelHandler = fn; }

const KEYS = {
  Enter: [13, '\r', 'Enter'], Tab: [9, '', 'Tab'], Escape: [27, '', 'Escape'],
  Backspace: [8, '', 'Backspace'], Delete: [46, '', 'Delete'], Insert: [45, '', 'Insert'],
  ArrowDown: [40, '', 'ArrowDown'], ArrowUp: [38, '', 'ArrowUp'],
  ArrowLeft: [37, '', 'ArrowLeft'], ArrowRight: [39, '', 'ArrowRight'],
  Space: [32, ' ', 'Space'], PageDown: [34, '', 'PageDown'], PageUp: [33, '', 'PageUp'],
  Home: [36, '', 'Home'], End: [35, '', 'End'],
};
for (let i = 1; i <= 12; i++) KEYS['F' + i] = [111 + i, '', 'F' + i];

const MOD_BITS = { alt: 1, ctrl: 2, control: 2, meta: 4, cmd: 4, command: 4, win: 4, shift: 8 };
const KEY_ALIASES = {
  esc: 'Escape', escape: 'Escape', enter: 'Enter', return: 'Enter', tab: 'Tab', space: 'Space',
  down: 'ArrowDown', up: 'ArrowUp', left: 'ArrowLeft', right: 'ArrowRight',
  arrowdown: 'ArrowDown', arrowup: 'ArrowUp', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight',
  backspace: 'Backspace', del: 'Delete', delete: 'Delete', ins: 'Insert', insert: 'Insert',
  pagedown: 'PageDown', pgdn: 'PageDown', pageup: 'PageUp', pgup: 'PageUp', home: 'Home', end: 'End',
};

export function keyName(k) {
  const s = String(k || '').trim();
  const low = s.toLowerCase();
  if (KEY_ALIASES[low]) return KEY_ALIASES[low];
  if (KEYS[s]) return s;
  if (/^f([1-9]|1[0-2])$/i.test(s)) return s.toUpperCase();
  return null;
}

// Parse a single key or modifier chord ("Ctrl+A", "Shift+Tab", "Ctrl+Enter", "F5").
// Returns { key, code, vk, text, modifiers } or null when unknown.
export function parseKeyCombo(combo) {
  const parts = String(combo || '').trim().split('+').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  let modifiers = 0;
  while (parts.length > 1 && MOD_BITS[parts[0].toLowerCase()] != null) {
    modifiers |= MOD_BITS[parts.shift().toLowerCase()];
  }
  if (parts.length !== 1) return null;
  const raw = parts[0];
  const named = keyName(raw);
  if (named) {
    const [vk, text, code] = KEYS[named];
    return { key: named === 'Space' ? ' ' : named, code, vk, text: modifiers ? '' : text, modifiers };
  }
  if (raw.length === 1 && /[a-zA-Z0-9]/.test(raw)) {
    const up = raw.toUpperCase();
    const isDigit = /[0-9]/.test(raw);
    const key = modifiers & 8 ? up : raw.toLowerCase();
    return { key, code: isDigit ? 'Digit' + raw : 'Key' + up, vk: up.charCodeAt(0), text: modifiers & 7 ? '' : key, modifiers };
  }
  return null;
}

export class Tab {
  constructor(id) { this.id = id; }

  async attach() {
    if (attached.has(this.id)) return false;
    try {
      await chrome.debugger.attach({ tabId: this.id }, '1.3');
    } catch (e) {
      if (!/already attached/i.test(String(e && e.message))) throw e;
    }
    attached.add(this.id);
    try { await chrome.debugger.sendCommand({ tabId: this.id }, 'Emulation.setFocusEmulationEnabled', { enabled: true }); } catch (e) { /* optional */ }
    return true;
  }

  async send(method, params) {
    await this.attach();
    return chrome.debugger.sendCommand({ tabId: this.id }, method, params || {});
  }

  async dom(op, a, opts) {
    const retry = !opts || opts.retry !== false;
    try {
      const r = await chrome.scripting.executeScript({ target: { tabId: this.id }, func: spiderDom, args: [op, a || {}] });
      return r && r[0] ? r[0].result : undefined;
    } catch (e) {
      // Chrome never lets an extension script its own pages, but the debugger can
      // see them: that is how Spider reads and works SPHERE and LEGO.
      if (await this.onSpiderPage()) return this.domByDebugger(op, a);
      if (!retry) throw e;
      await sleep(600);           // page was probably between two documents
      return this.dom(op, a, { retry: false });
    }
  }

  async onSpiderPage() {
    try { return isSpiderPage((await chrome.tabs.get(this.id)).url); } catch (e) { return false; }
  }

  // The same spiderDom code, run through the debugger on one of Spider's own
  // pages (only SPHERE and LEGO: see SPIDER_PAGES in util.js).
  async domByDebugger(op, a) {
    const expression = `(${spiderDom.toString()})(${JSON.stringify(op)}, ${JSON.stringify(a || {})})`;
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r && r.exceptionDetails) {
      const d = r.exceptionDetails;
      throw new Error((d.exception && d.exception.description) || d.text || 'script error on the Spider page');
    }
    return r && r.result ? r.result.value : undefined;
  }

  info() { return chrome.tabs.get(this.id); }

  async waitLoad(ms = 20000) {
    const end = Date.now() + ms;
    await sleep(250);
    while (Date.now() < end) {
      try { const t = await chrome.tabs.get(this.id); if (t.status === 'complete') return true; } catch (e) { return false; }
      await sleep(250);
    }
    return false;
  }

  // Wait until the page stops changing (navigation finished, content drawn).
  async settle(ms = 9000, check) {
    const end = Date.now() + ms;
    let last = '', since = Date.now();
    await sleep(300);
    while (Date.now() < end) {
      if (check) check();
      let s;
      try { s = await this.dom('sig', {}, { retry: false }); } catch (e) { s = 'loading'; }
      if (s !== last) { last = s; since = Date.now(); } else if (s.includes('|complete|') && Date.now() - since > 700) return;
      await sleep(250);
    }
  }

  // Load a page in THIS tab, and wait until the navigation has really started
  // (the address changed or the tab began loading) and then finished.
  // Returns false if the page never even started to change.
  async navigate(url, ms = 30000) {
    const before = await chrome.tabs.get(this.id);
    await chrome.tabs.update(this.id, { url });
    let started = false;
    for (const end = Date.now() + Math.min(ms, 10000); Date.now() < end;) {
      let t;
      try { t = await chrome.tabs.get(this.id); } catch (e) { return false; }
      if (t.status === 'loading' || t.url !== before.url || (t.pendingUrl && t.pendingUrl !== before.url)) { started = true; break; }
      await sleep(100);
    }
    await this.waitLoad(ms);
    return started;
  }

  async goto(url) { return this.navigate(url); }

  async hover(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  }

  async click(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  }

  async doubleClick(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 2 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 2 });
  }

  async rightClick(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'right', buttons: 2, clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'right', buttons: 0, clickCount: 1 });
  }

  // Press at (x1, y1), move to (x2, y2) in small steps with the button held, let go:
  // turning a 3-D view or a map, moving a slider, dragging a card.
  async drag(x1, y1, x2, y2, steps = 16) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= steps; i++) {
      const x = x1 + ((x2 - x1) * i) / steps, y = y1 + ((y2 - y1) * i) / steps;
      await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
      await sleep(16);
    }
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', buttons: 0, clickCount: 1 });
  }

  async insertText(text) {
    await this.send('Input.insertText', { text });
  }

  async key(name) {
    const spec = parseKeyCombo(name);
    if (!spec) throw new Error('unknown key ' + name);
    const base = {
      key: spec.key, code: spec.code,
      windowsVirtualKeyCode: spec.vk, nativeVirtualKeyCode: spec.vk,
      modifiers: spec.modifiers,
    };
    await this.send('Input.dispatchKeyEvent', Object.assign({}, base, spec.text ? { type: 'keyDown', text: spec.text } : { type: 'rawKeyDown' }));
    await this.send('Input.dispatchKeyEvent', Object.assign({}, base, { type: 'keyUp' }));
  }

  async front() {
    try {
      const t = await chrome.tabs.get(this.id);
      await chrome.windows.update(t.windowId, { focused: true });
      await chrome.tabs.update(this.id, { active: true });
    } catch (e) { /* tab may be gone */ }
  }

  async detach() {
    if (!attached.has(this.id)) return;
    attached.delete(this.id);
    try { await chrome.debugger.detach({ tabId: this.id }); } catch (e) { /* already gone */ }
  }

  async close() {
    await this.detach();
    try { await chrome.tabs.remove(this.id); } catch (e) { /* already closed */ }
  }
}
