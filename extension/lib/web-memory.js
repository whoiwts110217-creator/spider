// web-memory.js -- Spider remembers the web of each site it reads (6.3), so the next Read site of the
// same site shows what changed: pages that are new, pages whose words changed (and which lines are
// new), pages that now fail, and pages that work again.
//
// What is kept, on this PC only (chrome.storage.local, one record per site): for each page its
// address, its title, a short code for its words and one short code per line, and the addresses of
// the links Spider found but did not read. Never the words themselves: the new lines a change report
// shows come from the page as Spider reads it now.
// A code is FNV-1a (32 bits, in base 36): two different lines can share one, rarely; then a changed
// line can go unnoticed, never a page that did not change be called changed (the page's own code
// covers all of its words).
//
// Pure module (no DOM, no chrome.*): Node tests load it. The few functions that store and load take
// the store as an argument (chrome.storage.local in Spider, a stand-in in the tests).

import { oneAtATime } from './util.js';
const write = fn => oneAtATime('spider-site-memory', fn);
export const MEM_V = 1;
export const KEY = 'webmem:';                    // + the site's origin
export const INDEX = 'webmem:index';             // [{ origin, at, pages }], newest first
export const PAGES_MOST = 3000;                  // pages kept per site at most, as shipped (Settings: "Pages remembered per site", 6.5.2)
export const LINES_MOST = 400;                   // line codes kept per page at most, as shipped (Settings: "Lines remembered per page", 6.5.2)

// new: a page Spider never met, linked from a page it had read (so the link is new);
// first: a page Spider never read before, but not new to the site (it was only linked, or linked
//   from a page Spider had not read): read for the first time;
// changed, same; fails: it was read before and now cannot be; back: it failed before and works now.
export const CHANGES = ['new', 'first', 'changed', 'same', 'fails', 'back'];

export function fnv(s) {
  let h = 0x811c9dc5;
  const t = String(s);
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

// A page's lines as Spider compares them: spaces folded, empty lines dropped.
export function linesOf(text) {
  return String(text || '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

// How Spider compares (Settings, "Ignore numbers when comparing"): '' every change counts; 'numbers': a
// line's numbers are left out, so "Updated 10:31" and "Updated 10:32" are the same line (and so are
// "$19" and "$17"). Codes made one way cannot be compared with codes made the other way.
export function cmpOf(o) { return o && (o.ignoreNumbers || o.cmp === 'numbers') ? 'numbers' : ''; }
export function lineKey(l, cmp = '') {
  return cmp === 'numbers' ? String(l).replace(/\d+(?:[.,:/-]\d+)*/g, '#') : String(l);
}

// What Spider keeps of one page it tried. ok: read; else it failed (why) - a page refused by
// robots.txt or your lists is never read, so it is never remembered.
// most: line codes kept (Settings: "Lines remembered per page"); n: how many different lines the page had,
// so a later comparison knows whether this record covers the whole page (6.5.2).
export function memo(p, now = Date.now(), cmp = '', most = LINES_MOST) {
  const a = Math.round(now / 1000);
  if (!p || !p.ok) return { ok: false, e: String((p && p.error) || '').slice(0, 80), a };
  const lines = linesOf(p.text);
  const k = [];
  const seen = new Set();
  const cap = Math.max(1, Number(most) || LINES_MOST);
  for (const l of lines) {
    const c = fnv(lineKey(l, cmp));
    if (seen.has(c)) continue;
    seen.add(c);
    if (k.length < cap) k.push(c);
  }
  return { ok: true, t: String(p.title || '').replace(/\s+/g, ' ').trim().slice(0, 120), h: fnv(lines.map((l) => lineKey(l, cmp)).join('\n')), k, n: seen.size, c: lines.join('\n').length, a };
}

// Did this record keep fewer line codes than the page had? (Records from before 6.5.2 have no n: they were
// cut at 400.)
export function cutShort(m) { const k = (m && m.k) || []; return m && m.n != null ? m.n > k.length : k.length >= LINES_MOST; }

// A link Spider found and did not read: only that Spider knows it.
export function seen(now = Date.now()) { return { q: 1, a: Math.round(now / 1000) }; }

// How one page changed since the last read. before: its memo then (undefined: Spider never met it;
// {q}: only seen as a link); now: its memo now; text: what it says now (for the new lines); most: new
// lines kept; parentRead: Spider had read, last time, the page this one was found on now; cmp: how
// both memos were made (cmpOf). { change, added: [lines], addedN, goneN, title: {was, now} | null, why }
export function pageChange(before, now, text, most = 8, parentRead = true, cmp = '') {
  const out = { change: 'same', added: [], addedN: 0, goneN: 0, title: null, why: '' };
  if (!now) return out;
  if (!now.ok) out.why = now.e || '';
  if (!before) { out.change = now.ok ? (parentRead ? 'new' : 'first') : 'same'; return out; }
  if (before.q) { out.change = now.ok ? 'first' : 'same'; return out; }
  if (!now.ok) { out.change = before.ok ? 'fails' : 'same'; return out; }
  if (!before.ok) { out.change = 'back'; return out; }
  if (lineKey(before.t || '', cmp) !== lineKey(now.t || '', cmp)) out.title = { was: before.t || '', now: now.t || '' };
  if (before.h === now.h && !out.title) return out;
  out.change = 'changed';
  // Compare only the lines both records cover: the first R different lines when either was cut short
  // (Settings: "Lines remembered per page"), else all of them (6.5.2).
  const bk = before.k || [], nk = now.k || [];
  const R = Math.min(cutShort(before) ? bk.length : Infinity, cutShort(now) ? nk.length : Infinity);
  const had = new Set(Number.isFinite(R) ? bk.slice(0, R) : bk), has = new Set(Number.isFinite(R) ? nk.slice(0, R) : nk);
  if (Number.isFinite(R)) out.range = R;
  const seen = new Set();
  for (const l of linesOf(text)) {
    const c = fnv(lineKey(l, cmp));
    // Only compare the range represented by both bounded memos.
    if (!has.has(c) || had.has(c) || seen.has(c)) continue;
    seen.add(c);
    out.addedN++;
    if (out.added.length < most) out.added.push(l.length > 300 ? l.slice(0, 299) + '…' : l);
  }
  for (const c of had) if (!has.has(c)) out.goneN++;
  // Changed, yet no line is new or gone and the title is the same: say why, rather than "0 new lines, 0 gone"
  if (!out.addedN && !out.goneN && !out.title) out.quiet = Number.isFinite(R) ? 'past' : 'order';
  return out;
}

// The words for a changed page that shows no new or gone line (pageChange's quiet).
export function quietWords(ch) {
  if (!ch || !ch.quiet) return '';
  return ch.quiet === 'past' ? `the change is past the first ${ch.range} lines Spider compares (Settings, Research and reading sites: "Lines remembered per page")`
    : 'the same lines, in a different order (or a line repeated)';
}

// A site's record: what Spider knew before, with this read's pages laid over it (a page this read
// did not reach keeps what Spider knew of it; it is "not checked this time", never "gone").
export function merge(before, origin, pages, now = Date.now(), cmp = '', most = PAGES_MOST) {
  const rec = { v: MEM_V, origin, at: new Date(now).toISOString(), reads: ((before && before.reads) || 0) + 1, cmp: cmp || '', pages: {} };
  const all = Object.assign({}, (before && before.pages) || {});
  for (const [u, m] of Object.entries(pages || {})) if (!(m && m.q && all[u] && !all[u].q)) all[u] = m;    // a link seen never hides a page read
  let urls = Object.keys(all);
  const cap = Math.max(1, Number(most) || PAGES_MOST);              // (Settings: "Pages remembered per site", 6.5.2)
  if (urls.length > cap) urls = urls.sort((x, y) => (all[y].a || 0) - (all[x].a || 0)).slice(0, cap);
  for (const u of urls) rec.pages[u] = all[u];
  return rec;
}

// Counts of a read's changes. changes: { url: change }; before: the record compared with; tried:
// the pages this read tried. unseen: pages Spider had read before that this read did not try.
export function tally(changes, before, tried) {
  const c = { new: 0, first: 0, changed: 0, same: 0, fails: 0, back: 0, unseen: 0 };
  for (const ch of Object.values(changes || {})) if (c[ch.change] != null) c[ch.change]++;
  if (before && before.pages) for (const [u, m] of Object.entries(before.pages)) if (m.ok && !(tried && tried.has(u))) c.unseen++;
  return c;
}

export function sinceWords(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return 'the last read';
  const mo = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()];
  return `${mo} ${d.getDate()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// "Since Dec 20, 10:31: 2 new · 1 changed · 1 now fails · 12 the same", or the first read's words.
export function sayChanges(c, since) {
  if (!since) return 'First read of this site: Spider remembers it, to show what changed next time';
  const parts = [];
  if (c.new) parts.push(`${c.new} new`);
  if (c.changed) parts.push(`${c.changed} changed`);
  if (c.fails) parts.push(`${c.fails} now ${c.fails === 1 ? 'fails' : 'fail'}`);
  if (c.back) parts.push(`${c.back} working again`);
  parts.push(`${c.same || 0} the same`);
  if (c.first) parts.push(`${c.first} read for the first time`);
  if (c.unseen) parts.push(`${c.unseen} not checked this time`);
  return `Since ${sinceWords(since)}: ${parts.join(' · ')}`;
}

// Said after the first read's words when "Ignore numbers when comparing" changed since the last read.
export const AFRESH = ' (you changed "Ignore numbers when comparing" since the last read, so Spider starts this site afresh)';

export function anyChange(c) { return !!(c && (c.new || c.changed || c.fails || c.back)); }

// The "What changed" part of the file Read site gives you. rows: [{ url, title, change, ... }].
export function changeReport(rows, c, since) {
  const L = [`WHAT CHANGED ${since ? 'SINCE ' + sinceWords(since).toUpperCase() : ''}`.trim(), '', sayChanges(c, since), ''];
  if (!since) return L.join('\n');
  const of = (kind) => rows.filter((r) => r.change === kind);
  const name = (r) => (r.title ? `${r.title} (${r.url})` : r.url);
  if (of('new').length) L.push('New pages:', ...of('new').map((r) => '+ ' + name(r)), '');
  if (of('changed').length) {
    L.push('Changed pages:');
    for (const r of of('changed')) {
      L.push('* ' + name(r) + `: ${r.addedN} new line${r.addedN === 1 ? '' : 's'}, ${r.goneN} gone` + (r.quiet ? ` (${quietWords(r)})` : ''));
      if (r.titleWas != null) L.push(`    title was: ${r.titleWas || '(none)'}`);
      for (const l of r.added || []) L.push('    + ' + l);
      if (r.addedN > (r.added || []).length) L.push(`    (and ${r.addedN - r.added.length} more new lines)`);
    }
    L.push('');
  }
  if (of('fails').length) L.push('Pages that now fail:', ...of('fails').map((r) => '- ' + name(r) + (r.why ? ` (${r.why})` : '')), '');
  if (of('back').length) L.push('Pages that work again:', ...of('back').map((r) => '+ ' + name(r)), '');
  if (of('first').length) L.push('Read for the first time (not new to the site: Spider had not read them before):', ...of('first').map((r) => '  ' + name(r)), '');
  return L.join('\n');
}

// ---------------------------------------------------------------- storing (store = chrome.storage.local)
export async function loadMemory(store, origin, strict = false) {
  try {
    const r = (await store.get(KEY + origin))[KEY + origin];
    return r && r.v === MEM_V && r.pages ? r : null;
  } catch (error) {
    if (strict) throw error;
    return null;
  }
}

// Saves a site's record and forgets the oldest sites past `keep`. Returns the index.
export async function saveMemory(store, rec, keep = 50) {
  return write(() => saveRecord(store, rec, keep));
}

async function saveRecord(store, rec, keep) {
  let index = (await store.get(INDEX))[INDEX] ?? [];
  index = [{ origin: rec.origin, at: rec.at, pages: Object.keys(rec.pages || {}).length }].concat(index.filter((x) => x.origin !== rec.origin));
  const drop = index.slice(Math.max(1, Number(keep) || 50));
  index = index.slice(0, Math.max(1, Number(keep) || 50));
  await store.set({ [KEY + rec.origin]: rec, [INDEX]: index });
  if (drop.length) await store.remove(drop.map((x) => KEY + x.origin));
  return index;
}

export async function memoryIndex(store) {
  try { return (await store.get(INDEX))[INDEX] || []; } catch (e) { return []; }
}

// Forget one site (origin) or every site (no origin). Returns how many were forgotten.
export async function forgetMemory(store, origin) {
  return write(() => removeRecords(store, origin));
}

async function removeRecords(store, origin) {
  const index = (await store.get(INDEX))[INDEX] ?? [];
  const gone = origin ? index.filter((x) => x.origin === origin) : index;
  const keys = gone.map((x) => KEY + x.origin);
  if (origin && !keys.includes(KEY + origin)) keys.push(KEY + origin);
  if (!origin && store.getKeys) {
    for (const key of await store.getKeys()) {
      if (key.startsWith(KEY) && key !== INDEX && !keys.includes(key)) keys.push(key);
    }
  }
  await store.remove(keys);
  await store.set({ [INDEX]: origin ? index.filter((x) => x.origin !== origin) : [] });
  return gone.length;
}
