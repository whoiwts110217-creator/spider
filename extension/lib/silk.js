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

export class SilkBroken extends Error {}

export class Silk {
  constructor() {
    this.db = null;
    this.broken = null;      // message when the chain is broken
    this.count = 0;
    this.last = GENESIS;
    this.pending = new Map(); // fingerprints sent with no answer recorded
    this.listeners = [];
  }

  async init() {
    this.db = await openDb();
    return this.verify();
  }

  onChange(fn) { this.listeners.push(fn); }

  async entries() {
    const tx = this.db.transaction('silk', 'readonly');
    return req(tx.objectStore('silk').getAll());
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

  async verify() {
    const all = await this.entries();
    let prev = GENESIS;
    let expected = 1;
    this.pending = new Map();
    for (const e of all) {
      if (e.seq !== expected) return this._broke(`entry ${expected} is missing (found ${e.seq})`);
      if (e.prev !== prev) return this._broke(`entry ${e.seq} points at a code that is not the previous entry's code`);
      const h = await sha256hex([e.seq, e.timestamp, e.actor, e.kind, e.summary, e.prev].join('|'));
      if (h !== e.hash) return this._broke(`entry ${e.seq} was edited (its code does not match its contents)`);
      this._track(e.summary);
      prev = e.hash;
      expected++;
    }
    this.broken = null;
    this.count = all.length;
    this.last = prev;
    this._emit();
    return { ok: true, msg: `OK: ${all.length} entries, chain intact`, count: all.length };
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

  async append(actor, kind, summary) {
    if (this.broken) throw new SilkBroken(this.broken);
    if (!KINDS.includes(kind)) throw new Error('bad silk kind ' + kind);
    actor = clean(actor, 20);
    summary = clean(summary);
    return lock(async () => {
      if (this.broken) throw new SilkBroken(this.broken);
      for (let attempt = 0; attempt < 5; attempt++) {
        const tx0 = this.db.transaction('silk', 'readonly');
        const cur = await req(tx0.objectStore('silk').openCursor(null, 'prev'));
        const lastRec = cur ? cur.value : null;
        const seq = lastRec ? lastRec.seq + 1 : 1;
        const prev = lastRec ? lastRec.hash : GENESIS;
        const timestamp = nowIso();
        const hash = await sha256hex([seq, timestamp, actor, kind, summary, prev].join('|'));
        const rec = { seq, timestamp, actor, kind, summary, prev, hash };
        try {
          const tx = this.db.transaction('silk', 'readwrite');
          await req(tx.objectStore('silk').add(rec));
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
