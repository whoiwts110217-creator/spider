// proof.js -- 6.6.1 "Proof you can hold": each piece traced to its code and to what proves it, in words. The
// data comes from proof-data.js (made by tools/make_lego.py from the real code); MILLENNIUM's drawer and the
// Proof page show it, and Prove it's "source" check hashes the same lines in the files Chrome loaded.

import { SOURCE, CHECKS, LAB } from './proof-data.js';
import { TESTS, checksFor } from './checks.js';

export { SOURCE, CHECKS, LAB };

// What a piece's code touches, read from the code itself, with the permission it needs where there is one
export const TOUCH_WORDS = {
  debugger: 'Chrome\'s debugger: trusted clicks and keys (permission "debugger"; Chrome shows a bar while Spider holds a tab)',
  tabs: 'your tabs (permission "tabs")',
  windows: 'browser windows',
  scripting: 'scripts in web pages (permission "scripting")',
  storage: 'Spider\'s own storage on this PC (permission "storage")',
  alarms: 'wake-up alarms (permission "alarms")',
  notifications: 'notifications (permission "notifications")',
  downloads: 'downloads',
  management: 'its own install details (chrome.management)',
  sidePanel: 'the side panel (permission "sidePanel")',
  nativeMessaging: 'the helper on this PC (permission "nativeMessaging")',
  programs: 'starts programs on this PC (the helper)',
  winapi: 'the Windows API (the helper, through ctypes)',
  files: 'writes files (the helper\'s workspace or its own folder)',
  network: 'network connections (the helper: its test pages, the Auto Clicker on 127.0.0.1, a local AI)',
};

const KIND_WORDS = { definition: '', branch: 'branch', operation: 'helper operation', setting: 'setting', mention: 'named here', file: 'whole file' };
const short = (f) => String(f || '').replace(/^extension\//, '');
const span = (x) => (x.from === x.to ? `line ${x.from}` : `lines ${x.from}-${x.to}`);

// One line of code reference, as words: "lib/tab.js · Tab.attach · lines 105-116 · #5af76f2ad6de"
export function sourceLine(x) {
  const k = KIND_WORDS[x.kind] || '';
  return [short(x.file), x.name ? x.name + (k ? ` (${k})` : '') : (k || ''), span(x), '#' + x.hash].filter(Boolean).join(' · ');
}

// Everything a piece's code touches, once each, and the helper operations it calls
export function touchesOf(id) {
  const t = new Set(), ops = new Set();
  for (const x of SOURCE[id] || []) { for (const k of x.touches || []) t.add(k); for (const o of x.ops || []) ops.add(o); }
  return { touches: [...t], ops: [...ops].sort() };
}
export function touchWords(id) {
  const { touches, ops } = touchesOf(id);
  const words = touches.map((k) => TOUCH_WORDS[k] || k);
  if (ops.length) words.push(`helper operations: ${ops.join(', ')}`);
  return words;
}

// What proves a piece: its Prove it checks (with where their code is) and the lab tests (with theirs)
export function proofOf(id) {
  const byId = Object.fromEntries(TESTS.map((t) => [t.id, t]));
  const checks = checksFor(id).map((c) => Object.assign({ id: c, name: byId[c].name, kind: byId[c].kind }, CHECKS[c] || {}));
  const lab = (LAB[id] || []).map((x) => Object.assign({}, x));
  return { checks, lab };
}
export function checkLine(c) {
  return `Prove it check "${c.id}"${c.kind === 'click' ? ' (needs your click)' : c.kind === 'desktop' ? ' (Windows)' : ''}: ${c.name}` +
    (c.from ? ` · ${short(c.file)} ${c.fn} · ${span(c)} · #${c.hash}` : '');
}
export function labLine(x) {
  return `Lab test ${x.test}` + (x.from ? ` · ${x.file} · ${span(x)} · #${x.hash}` : '');
}

// The lines of a file, as Prove it's "source" check and the Node tests read them (CRLF as LF)
export function linesOf(text) { return String(text).replace(/\r\n/g, '\n').split('\n'); }
export function rangeText(lines, x) { return lines.slice(x.from - 1, x.to).join('\n'); }
