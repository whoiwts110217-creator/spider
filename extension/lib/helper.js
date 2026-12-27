// helper.js -- talks to the Spider helper: a small Python program on this PC
// (helper/spider_helper.py) that the browser starts through its own channel
// for extensions ("native messaging"). It is what lets Spider run Python, use
// the Windows desktop, and serve the "Prove it on this PC" test pages.
// Spider works without it; those parts just say the helper is missing.

import { debug } from './debug.js';
import { emit, VERSION } from './records.js';

export const HOST = 'com.cavemanfocus.spider';

function explain(msg) {
  const m = String(msg || '');
  if (/not found/i.test(m)) return ['missing', 'The helper is not set up on this PC yet.'];
  if (/forbidden/i.test(m)) return ['forbidden', 'The helper is set up, but not for this copy of Spider. Run the install command again (it includes this Spider\'s ID).'];
  if (/exited|failed to start|crash/i.test(m)) return ['broken', 'The helper started and then stopped. Check that Python is installed, then run the install command again.'];
  return ['broken', m || 'The helper is not answering.'];
}

export class Helper {
  constructor() {
    this.port = null;
    this.n = 0;
    this.waits = new Map();
    this.info = null;           // its hello: python version, workspace, desktop...
    this.state = 'unknown';     // unknown | ready | missing | forbidden | broken | closed
    this.error = '';
    this.listeners = [];
    this.eventListeners = [];   // messages the helper sends by itself (from Spider Desktop)
    this.connecting = null;
  }

  get ready() { return this.state === 'ready' && !!this.port; }
  onChange(fn) { this.listeners.push(fn); }
  onEvent(fn) { this.eventListeners.push(fn); }
  emit() { for (const f of this.listeners) { try { f(this); } catch (e) { /* ui only */ } } }

  connect() {
    if (this.ready) return Promise.resolve(this.info);
    if (this.connecting) return this.connecting;
    this.connecting = (async () => {
      let port;
      try {
        port = chrome.runtime.connectNative(HOST);
      } catch (e) {
        [this.state, this.error] = explain(e && e.message);
        this.emit();
        return null;
      }
      this.port = port;
      port.onMessage.addListener((m) => {
        if (m && m.event && m.id == null) {         // not an answer: news the helper passes on (Spider Desktop)
          for (const f of this.eventListeners) { try { f(m.event, m.data || {}); } catch (e) { /* one listener */ } }
          return;
        }
        const w = this.waits.get(m && m.id);
        if (!w) return;
        this.waits.delete(m.id);
        clearTimeout(w.timer);
        if (m.ok) w.resolve(m); else w.reject(new Error(m.error || 'the helper could not do that'));
      });
      port.onDisconnect.addListener(() => {
        const why = (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'the helper closed';
        const wasReady = this.state === 'ready';
        if (this.port === port) this.port = null;
        if (wasReady) { this.state = 'closed'; this.error = 'The helper stopped (' + why + '). Spider will start it again when it needs it.'; } else { [this.state, this.error] = explain(why); }
        for (const w of this.waits.values()) { clearTimeout(w.timer); w.reject(new Error('the helper stopped: ' + why)); }
        this.waits.clear();
        this.emit();
      });
      try {
        this.info = await this.send('hello', { spider: VERSION }, 20000);     // 6.6: the helper keeps which Spider copies call it (Who am I)
        this.state = 'ready';
        this.error = '';
      } catch (e) {
        if (this.state === 'unknown' || this.state === 'closed') [this.state, this.error] = explain(e.message);
        try { port.disconnect(); } catch (x) { /* gone */ }
        if (this.port === port) this.port = null;
      }
      this.emit();
      return this.state === 'ready' ? this.info : null;
    })().finally(() => { this.connecting = null; });
    return this.connecting;
  }

  send(op, args, ms) {
    return new Promise((resolve, reject) => {
      if (!this.port) { reject(new Error('the helper is not connected')); return; }
      const id = ++this.n;
      const timer = setTimeout(() => {
        if (this.waits.delete(id)) reject(new Error(`the helper did not answer "${op}" in ${Math.round(ms / 1000)}s`));
      }, ms);
      this.waits.set(id, { resolve, reject, timer });
      try { this.port.postMessage({ id, op, args: args || {} }); } catch (e) { this.waits.delete(id); clearTimeout(timer); reject(e); }
    });
  }

  // Call the helper; starts it first if needed. Throws a plain-words error.
  // With "Record every message to the helper" on (Settings, Debug), each call
  // goes on the debug trail: which job, how long, whether it worked. Never the contents.
  async call(op, args, ms = 60000) {
    if (!this.ready) {
      await this.connect();
      if (!this.ready) throw new Error(this.error || 'the helper is not set up on this PC');
    }
    const t0 = Date.now();
    this.tell(op, 'out', null, 0);
    try {
      const r = await this.send(op, args, ms);
      if (this.trace) debug('helper', op, { ms: Date.now() - t0, ok: true }, 1);
      this.tell(op, 'in', true, Date.now() - t0);
      return r;
    } catch (e) {
      if (this.trace) debug('helper', op, { ms: Date.now() - t0, ok: false, error: String((e && e.message) || e).slice(0, 160) }, 0);
      this.tell(op, 'in', false, Date.now() - t0);
      throw e;
    }
  }

  // 6.5.5: each real message to the helper, and each reply, said on Spider's own channel inside this browser (the
  // owner's bay draws it: the Helper blinks on its map). Only the operation's name and how long it took: never what
  // was sent or answered.
  tell(op, dir, ok, ms) {
    const page = typeof location === 'object' && location.pathname ? location.pathname.split('/').pop() : '';
    emit('helper', { op: String(op).slice(0, 40), dir, ok, ms, page });
  }

  // Let go of the helper (it exits). The next call starts it again.
  close() {
    const p = this.port;
    this.port = null;
    this.state = 'unknown';
    this.info = null;
    if (p) { try { p.disconnect(); } catch (e) { /* gone */ } }
    for (const w of this.waits.values()) { clearTimeout(w.timer); w.reject(new Error('the helper was closed')); }
    this.waits.clear();
    this.emit();
  }

  installCommand() {
    const id = chrome.runtime.id;
    const py = (this.info && this.info.helper) || 'C:\\Spider3\\helper\\spider_helper.py';
    return `python "${py}" install --id ${id}`;
  }

  summary() {
    if (this.ready) {
      const i = this.info || {};
      return `Helper ready - Python ${i.python || '?'}${i.desktop ? ', desktop on' : ''}`;
    }
    if (this.state === 'unknown') return 'Helper: checking...';
    return 'Helper: ' + ({ missing: 'not set up', forbidden: 'set up for another copy', broken: 'not working', closed: 'stopped' }[this.state] || this.state);
  }
}
