// silk.js -- the ledger, inside the browser.
//
// SAME FORMAT AS THE PYTHON SILK (O.S.S. M0):
//   SILK|seq|timestamp|actor|kind|summary|prev|hash
//   hash = sha256("seq|timestamp|actor|kind|summary|prev")
// "Save silk" exports a silk_ledger.txt that the Python `spider.py silk verify`
// accepts byte for byte.
//
// Stored in IndexedDB, one record per line, keyed by seq. Writes are serialized
// through navigator.locks AND guarded with IndexedDB add() (refusing existing
// seq), so two Spider windows can never fork the chain. Fail-closed: if the
// chain is broken, nothing new is written and Spider refuses to act until a
// human looks.

import { clean, nowIso, sha256hex } from './util.js';

export const GENESIS = '0'.repeat(64);
export const KINDS = ['INTENT', 'RESULT', 'DECISION', 'NOTE', 'SYSTEM'];
const SEND_RE = /^SEND fp=([0-9a-f]{16})\b/;
const CLOSE_RE = /^(GOT|CLEAR|UNSENT) fp=([0-9a-f]{16})\b/;
const lock = (fn) => (globalThis.navigator && navigator.locks ? navigator.locks.request('spider-silk', fn) : fn());

function openDb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('spider', 1);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('silk')) {
        r.result.createObjectStore('silk', { keyPath: 'seq' });
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

// A successful add request is not a committed transaction. Wait for completion.
function committedAdd(tx, rec) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('Silk write transaction aborted'));
    try {
      tx.objectStore('silk').add(rec);
    } catch (e) {
      reject(e);
    }
  });
}

export class SilkBroken extends Error {}

export class Silk {
  constructor() {
    this.db = null;
    this.broken = null;      // message when the chain is broken
    this.tamper = 'lock';    // Settings, Protections: 'lock' | 'warn' | 'off' when the chain is broken
    this.checkChain = true;  // Settings, Security checks: "Check the ledger's hash chain"
    this.unchecked = false;  // the last load skipped the check (your setting)
    this.missed = 0;         // steps not written down because the storage failed and you chose "Keep working"
    this.count = 0;
    this.last = GENESIS;
    this.pending = new Map(); // fingerprints sent with no answer recorded
    this.listeners = [];
  }

  async init() { return this.verify(); }

  _unavailable(error, db = this.db) {
    if (db !== this.db) return;
    this.db = null;
    if (db) { try { db.close(); } catch (e) { /* already closed */ } }
    this.broken = 'UNAVAILABLE: ' + String(error?.message || error) +
      ' — re-verify Silk before starting a new task; do not blindly replay actions';
    this._emit();
  }

  async _connect() {
    const db = await openDb();
    this.db = db;
    db.onversionchange = () => this._unavailable('database version changed', db);
    db.onclose = () => this._unavailable('database connection closed', db);
    return db;
  }

  onChange(fn) { this.listeners.push(fn); }

  async entries() {
    const db = this.db;
    if (!db) throw new SilkBroken(this.broken || 'Silk database unavailable');
    try {
      const tx = db.transaction('silk', 'readonly');
      return await req(tx.objectStore('silk').getAll());
    } catch (e) {
      this._unavailable(e, db);
      throw new SilkBroken(this.broken || 'Silk database unavailable');
    }
  }

  // Latest N entries (newest first) for the in-panel Silk Inspector.
  async recent(limit = 100) {
    const all = await this.entries();
    return all.slice(-Math.max(1, limit)).reverse();
  }

  // Search silk entries by text, kind, or actor (newest first).
  async search({ query = '', kind = '', actor = '', limit = 150 } = {}) {
    const q = String(query || '').trim().toLowerCase();
    const k = String(kind || '').trim().toUpperCase();
    const a = String(actor || '').trim().toUpperCase();
    const all = await this.entries();
    const out = [];
    for (let i = all.length - 1; i >= 0 && out.length < limit; i--) {
      const e = all[i];
      if (k && e.kind !== k) continue;
      if (a && e.actor.toUpperCase() !== a) continue;
      if (q && !(`${e.seq} ${e.timestamp} ${e.actor} ${e.kind} ${e.summary}`.toLowerCase().includes(q))) continue;
      out.push(e);
    }
    return out;
  }

  // force: check the chain even when the setting says not to (you clicked
  // Re-verify, or the Debug page asked).
  async verify({ force = false } = {}) {
    return lock(async () => {
      try {
        if (!this.db) await this._connect();
        const db = this.db;
        const all = await this.entries();
        if (!this.checkChain && !force) return this._loadUnchecked(all, db);
        // In this session, a reopened database must retain the last known head.
        if (this.count && all[this.count - 1]?.hash !== this.last) {
          return this._broke('previously verified ledger head is missing or changed');
        }
        const result = await this._verifyEntries(all, db);
        return result;
      } catch (e) {
        this._unavailable(e);
        return { ok: false, msg: this.broken };
      }
    });
  }

  async _verifyEntries(all, db) {
    let prev = GENESIS;
    let expected = 1;
    for (const e of all) {
      if (e.seq !== expected) return this._broke(`entry ${expected} is missing (found ${e.seq})`);
      if (e.prev !== prev) return this._broke(`entry ${e.seq} points at a code that is not the previous entry's code`);
      const h = await sha256hex([e.seq, e.timestamp, e.actor, e.kind, e.summary, e.prev].join('|'));
      if (h !== e.hash) return this._broke(`entry ${e.seq} was edited (its code does not match its contents)`);
      prev = e.hash;
      expected++;
    }
    if (db !== this.db) throw new SilkBroken('connection closed during verification');
    this.pending = new Map();
    for (const e of all) this._track(e.summary);
    this.broken = null;
    this.unchecked = false;
    this.count = all.length;
    this.last = prev;
    this._emit();
    return { ok: true, msg: `OK: ${all.length} entries, chain intact`, count: all.length };
  }

  // Settings, Security checks, "Check the ledger's hash chain" switched off:
  // load the ledger without checking it, and say so.
  _loadUnchecked(all, db) {
    if (db !== this.db) throw new SilkBroken('connection closed while loading');
    this.pending = new Map();
    for (const e of all) this._track(e.summary);
    this.broken = null;
    this.unchecked = true;
    this.count = all.length;
    this.last = all.length ? all[all.length - 1].hash : GENESIS;
    this._emit();
    return { ok: true, unchecked: true, msg: `NOT CHECKED: ${all.length} entries (checking is switched off in Settings, Security checks)`, count: all.length };
  }

  _broke(msg) {
    this.broken = 'BROKEN: ' + msg;
    this._emit();
    return { ok: false, msg: this.broken };
  }

  _track(summary) {
    let m = SEND_RE.exec(summary);
    if (m) { this.pending.set(m[1], summary); return; }
    m = CLOSE_RE.exec(summary);
    if (m) this.pending.delete(m[2]);
  }

  _emit() { for (const fn of this.listeners) { try { fn(this); } catch (e) { /* ui only */ } } }

  // Settings, Protections ("If the ledger has been tampered with"). An edited
  // chain stops Spider unless you chose to keep working; then new entries
  // carry on after the last stored one and verify() still reports the break.
  // Storage that is not available always stops Spider.
  setTamperRule(v) { this.tamper = ['lock', 'warn', 'off'].includes(v) ? v : 'lock'; }
  setCheckRule(on) { this.checkChain = on !== false; }
  writable() { return !this.broken || (this.broken.startsWith('BROKEN:') && this.tamper !== 'lock'); }
  lockedByTamper() { return !!this.broken && this.broken.startsWith('BROKEN:') && this.tamper === 'lock'; }

  // "Keep working" (Settings, Protections) also covers storage the browser can't
  // write any more: the step goes ahead, is not written down, and the status says so.
  _unrecorded(actor, kind, summary) {
    this.missed++;
    this._emit();
    return { seq: 0, timestamp: nowIso(), actor: clean(actor, 20), kind, summary: clean(summary), prev: '', hash: '', unrecorded: true };
  }

  async append(actor, kind, summary) {
    if (!this.writable() && this.tamper === 'off' && String(this.broken || '').startsWith('UNAVAILABLE:')) {
      await this.verify().catch(() => {});             // try to reach the storage again first
      if (!this.writable()) return this._unrecorded(actor, kind, summary);
    }
    if (!this.writable()) throw new SilkBroken(this.broken);
    if (!KINDS.includes(kind)) throw new Error('bad silk kind ' + kind);
    actor = clean(actor, 20);
    summary = clean(summary);
    return lock(async () => {
      if (!this.writable()) throw new SilkBroken(this.broken);
      const db = this.db;
      if (!db) throw new SilkBroken('Silk database unavailable');
      try {
      for (let attempt = 0; attempt < 5; attempt++) {
        if (!this.writable() || db !== this.db) throw new SilkBroken(this.broken || 'Silk database unavailable');
        const tx0 = db.transaction('silk', 'readonly');
        const cur = await req(tx0.objectStore('silk').openCursor(null, 'prev'));
        const lastRec = cur ? cur.value : null;
        const seq = lastRec ? lastRec.seq + 1 : 1;
        const prev = lastRec ? lastRec.hash : GENESIS;
        const timestamp = nowIso();
        const hash = await sha256hex([seq, timestamp, actor, kind, summary, prev].join('|'));
        const rec = { seq, timestamp, actor, kind, summary, prev, hash };
        try {
          if (!this.writable() || db !== this.db) throw new SilkBroken(this.broken || 'Silk database unavailable');
          const tx = db.transaction('silk', 'readwrite');
          await committedAdd(tx, rec);
          this.count = seq;
          this.last = hash;
          this._track(summary);
          this._emit();
          return rec;
        } catch (e) {
          if (e && e.name === 'ConstraintError') continue;
          throw e;
        }
      }
      throw new Error('silk is busy; try again');
      } catch (e) {
        // Unknown storage outcome: stop, preserve data, require explicit verification
        // (unless you chose "Keep working" for a broken ledger).
        this._unavailable(e, db);
        if (this.tamper === 'off') return this._unrecorded(actor, kind, summary);
        throw new SilkBroken(this.broken || 'Silk database unavailable');
      }
    });
  }

  async exportText() {
    const all = await this.entries();
    return all.map((e) => ['SILK', e.seq, e.timestamp, e.actor, e.kind, e.summary, e.prev, e.hash].join('|'))
      .join('\n') + (all.length ? '\n' : '');
  }

  async today() {
    const all = await this.entries();
    const d = nowIso().slice(0, 10);
    return all.filter((e) => e.timestamp.startsWith(d));
  }
}

// Check an exported silk_ledger.txt (the same rules as verify(), on text).
export async function verifyText(text) {
  let prev = GENESIS, n = 0;
  for (const line of String(text || '').split('\n')) {
    if (!line.trim()) continue;
    const p = line.split('|');
    if (p.length !== 8 || p[0] !== 'SILK') return { ok: false, at: n + 1, msg: `line ${n + 1} is not a silk line` };
    const [, seq, ts, actor, kind, summary, prv, h] = p;
    if (Number(seq) !== n + 1) return { ok: false, at: n + 1, msg: `entry ${n + 1} is missing` };
    if (prv !== prev) return { ok: false, at: n + 1, msg: `entry ${seq} points at a code that is not the previous entry's code` };
    if (await sha256hex([seq, ts, actor, kind, summary, prv].join('|')) !== h) return { ok: false, at: n + 1, msg: `entry ${seq} was edited` };
    prev = h;
    n++;
  }
  return { ok: true, count: n, msg: `OK: ${n} entries, chain intact` };
}
