// settings-store.js -- reading and changing settings from a Spider page that is
// not the panel (the Settings page, the Debug page).
//
// Every change goes through here: checked against lib/settings.js, saved, and
// written in silk as KEEPER DECISION "SETTING key: old -> new (where)". The
// panel follows the change within a moment (it listens to storage).

import * as SET from './settings.js';
import { Silk } from './silk.js';
import { debug } from './debug.js';

export class SettingsStore {
  constructor() {
    this.cur = null;
    this.silk = null;
    this.lastWritten = '';
    this.listeners = new Set();
  }

  async open() {
    const got = await chrome.storage.local.get(['settings', 'spiderMeta']);
    const mig = SET.migrate(got.settings || {}, got.spiderMeta || {});
    this.cur = SET.resolve(mig.stored).settings;
    try {
      this.silk = new Silk(); this.silk.setTamperRule(this.cur.tamperLock); this.silk.setCheckRule(this.cur.ledgerCheck !== false);
      await this.silk.init();
    } catch (e) { this.silk = null; }
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local' || !ch.settings || !ch.settings.newValue) return;
      if (JSON.stringify(ch.settings.newValue) === this.lastWritten) return;
      this.cur = SET.resolve(ch.settings.newValue).settings;
      if (this.silk) this.silk.setTamperRule(this.cur.tamperLock);
      for (const f of this.listeners) { try { f(this.cur, 'elsewhere'); } catch (e) { /* page only */ } }
    });
    return this.cur;
  }

  get() { return this.cur; }
  onChange(f) { this.listeners.add(f); return () => this.listeners.delete(f); }

  // Returns { ok, changes, errors, written } -- written: how many went into silk.
  async commit(patch, where) {
    const r = SET.applyPatch(this.cur, patch);
    if (r.errors.length) return { ok: false, changes: [], errors: r.errors, written: 0 };
    if (!r.changes.length) return { ok: true, changes: [], errors: [], written: 0 };
    this.cur = r.settings;
    this.lastWritten = JSON.stringify(this.cur);
    await chrome.storage.local.set({ settings: JSON.parse(this.lastWritten) });
    let written = 0;
    for (const c of r.changes) {
      debug('settings', 'change', { key: c.key, from: SET.show(c.key, c.from), to: SET.show(c.key, c.to), where }, 1);
      try {
        if (this.silk && this.silk.writable()) {
          await this.silk.append('KEEPER', 'DECISION', `SETTING ${c.key}: ${SET.show(c.key, c.from)} -> ${SET.show(c.key, c.to)} (${where})`);
          written++;
        }
      } catch (e) { /* the ledger is locked: the change still stands */ }
    }
    if (this.silk) this.silk.setTamperRule(this.cur.tamperLock);
    for (const f of this.listeners) { try { f(this.cur, 'here'); } catch (e) { /* page only */ } }
    return { ok: true, changes: r.changes, errors: [], written };
  }
}
