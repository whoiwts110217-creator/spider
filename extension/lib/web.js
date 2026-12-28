// web.js -- Spider's web (6.2): the site "Read site" reads, drawn as an orb web that grows while
// Spider reads it. The start page is the hub, each link depth a ring, each page a knot and each
// link a thread; the spider walks the threads to the page Spider reads now.
//
// Read site (engine-research.js crawl) says what really happens, one event at a time:
//   start {url, pages, depth}             a new read: the start page is the hub
//   links {from, to: [urls], cross: [urls]} links Spider will follow from a page it read (to), and
//                                         links from it to pages already in the web (cross)
//   go    {url, reader}                   Spider starts reading this page: that reader's spider walks to it
//                                         (6.4: Read site can read with several readers at once, 0, 1, 2...)
//   read  {url, final, title, chars, via} read ('light': fetched; 'browser': opened in Spider's window)
//                                         6.6.2: ms (how long the site took to answer) and slow (Read site
//                                         decided it, lib/site-health.js isSlow; start says slowMs, the line)
//   fail  {url, why}                      could not be read (HTTP 404, a timeout, not a web page...)
//   skip  {url, why}                      refused: robots.txt, or your Never / Only lists
//   end   {status, changes}
// 6.3: when Spider remembers the site from an earlier read (lib/web-memory.js), start says since
// (when that read was), and read and fail say how each page changed: change new | first | changed |
// same | fails | back, with addedN / goneN lines and the first new line. end gives the counts.
// Nothing here decides anything: the web only shows what Spider did (motion follows real events).
// Past the most knots drawn, more links are counted on their page ("+12") instead of drawn, so a
// big site never makes a lag ball.
//
// Pure module (no DOM, no chrome.*): Node tests load it; lib/web-draw.js draws it.

import { sinceWords, sayChanges, AFRESH } from './web-memory.js';
import { secsOf } from './site-health.js';

export const KNOT_STATES = ['queued', 'reading', 'read', 'failed', 'refused'];
export const MARKED = ['new', 'changed', 'fails', 'back'];        // changes drawn on the web (the rest are only counted)
const TAU = Math.PI * 2;

export function hostOf(u) { try { return new URL(u).host; } catch (e) { return ''; } }

// A short name for a knot: its title, else the page's address without the site.
export function knotLabel(k, most = 30) {
  let s = (k && k.title) || '';
  if (!s && k && k.url) {
    try { const u = new URL(k.url); s = (u.pathname || '/') + (u.search || ''); } catch (e) { s = String(k.url); }
  }
  s = String(s).replace(/\s+/g, ' ').trim();
  return s.length > most ? s.slice(0, most - 1) + '…' : s;
}

// How a page changed since the last read, in words ('' when it did not, or nothing is remembered).
export function changeWords(k, since) {
  if (!k || !k.change || k.change === 'same') return '';
  const when = since ? ' since ' + sinceWords(since) : '';
  const n = (x, one) => `${x} ${one}${x === 1 ? '' : 's'}`;
  return {
    new: `new${when}`,
    first: 'read for the first time',
    back: `works again${when}`,
    fails: `now fails${since ? ` (it was read on ${sinceWords(since)})` : ''}`,
    changed: `changed${when}: ${n(k.addedN || 0, 'new line')}, ${k.goneN || 0} gone${k.titleWas ? `, title was "${k.titleWas}"` : ''}${k.first ? `: "${k.first}"` : ''}`,
  }[k.change] || '';
}

// One knot in words, for the panel's and SPHERE's line under the web.
export function knotWords(k, since, o = {}) {
  if (!k) return '';
  const how = { queued: 'waiting to be read', reading: 'reading now',
    read: `read${k.n ? ' (page ' + k.n + ')' : ''}, ${k.chars} characters${o.via && k.via === 'browser' ? ', opened in Spider\'s window' : ''}` +
      (k.slow ? ` · ⏱ slow: the site took ${secsOf(k.ms)} to answer` : ''),                    // 6.6.2: site health
    failed: 'could not be read: ' + (k.why || '?'), refused: 'refused: ' + (k.why || '?') }[k.state] || k.state;
  const ch = changeWords(k, since);
  const found = k.found ? ` · ✦ what you looked for is here ${k.found === 1 ? 'once' : k.found + ' times'}${k.snip ? ': ' + k.snip : ''}` : '';   // 6.5.4
  return `${knotLabel(k, 60)} · ${k.final || k.url} · ${how}${o.more && k.more ? ` · ${k.more} more links not drawn` : ''}${ch ? ' · ' + ch : ''}${found}`;
}

export class SiteWeb {
  constructor(o = {}) {
    this.most = Math.max(5, Math.min(5000, Number(o.most) || 150));        // knots drawn at most
    this.crossMost = o.crossMost == null ? 300 : Math.max(0, Number(o.crossMost));
    this.reset();
  }

  reset() {
    this.nodes = new Map();          // address -> knot
    this.list = [];                  // knots in the order they appeared (index = id)
    this.cross = [];                 // [a, b]: a link between two knots that is not how b was found
    this.crossKeys = new Set();
    this.root = null;
    this.at = -1;                    // where a spider went last (a knot id)
    this.readers = 1;                // 6.4: readers at once, each with its own spider
    this.crew = [];                  // ... where each reader's spider stands: [{ at }]
    this.depthMax = 3;
    this.slowMs = 0;                 // 6.6.2: site health: a page counts as slow past this (0: not said)
    this.pages = 0;                  // the most pages this read may read
    this.host = '';
    this.more = 0;                   // links counted, not drawn
    this.find = [];                  // 6.5.4: what Read site looks for on every page (Look for), as you typed it
    this.readN = 0;
    this.status = '';                // '' while reading; DONE, STOPPED... when it ended
    this.events = 0;
    this.walks = 0;
    this.since = '';                 // 6.3: when the read compared with was ('' when none)
    this.remember = false;           // Spider remembers this read (to compare the next one)
    this.afresh = false;             // ... afresh: you changed how Spider compares since the last read
    this.ended = null;               // the read's change counts, from its end
  }

  knot(url, parent, depth) {
    const had = this.nodes.get(url);
    if (had) return had;
    if (this.list.length >= this.most) return null;
    const k = { id: this.list.length, url, depth, parent: parent ? parent.id : -1, kids: [], more: 0,
      state: 'queued', title: '', final: '', chars: 0, via: '', why: '', n: 0,
      change: '', addedN: 0, goneN: 0, first: '', titleWas: '',
      found: 0, snip: '' };                                                   // 6.5.4: what you looked for, how often on this page, and where
    this.nodes.set(url, k);
    this.list.push(k);
    if (parent) parent.kids.push(k.id);
    return k;
  }

  get(url) { return this.nodes.get(url) || null; }

  // One event from Read site. Returns { walk: {from, to, reader} | null }: the walk that reader's spider takes.
  apply(ev) {
    const out = { walk: null };
    if (!ev || !ev.op) return out;
    this.events++;
    if (ev.op === 'start') {
      this.reset();
      this.events = 1;
      if (ev.most) this.most = Math.max(5, Math.min(5000, Number(ev.most) || this.most));     // Settings: the most pages drawn
      this.depthMax = Math.max(1, Math.min(50, Number(ev.depth) || 3));
      this.pages = Math.max(0, Number(ev.pages) || 0);
      this.host = hostOf(ev.url);
      this.since = String(ev.since || '');
      this.remember = !!ev.remember;
      this.afresh = !!ev.afresh;
      this.root = this.knot(String(ev.url || ''), null, 0);
      this.at = this.root ? this.root.id : -1;
      this.readers = Math.max(1, Math.min(16, Number(ev.readers) || 1));
      this.crew = Array.from({ length: this.readers }, () => ({ at: this.at }));      // every reader starts at the hub
      this.find = Array.isArray(ev.find) ? ev.find.slice(0, 8).map((t) => String(t).slice(0, 80)) : [];   // 6.5.4
      this.slowMs = Math.max(0, Number(ev.slowMs) || 0);                       // 6.6.2: site health
      return out;
    }
    if (!this.root) return out;                       // events of a read that started before we listened
    const k = ev.url != null ? this.get(String(ev.url)) : null;
    if (ev.op === 'links') {
      const from = this.get(String(ev.from || ''));
      if (!from) return out;
      for (const u of ev.to || []) {
        const url = String(u);
        const had = this.get(url);
        if (had) { this.thread(from, had); continue; }
        const kid = this.knot(url, from, from.depth + 1);
        if (!kid) { from.more++; this.more++; }
      }
      for (const u of ev.cross || []) { const to = this.get(String(u)); if (to) this.thread(from, to); }
    } else if (ev.op === 'go') {
      if (!k) return out;
      const r = Math.max(0, Math.min(15, Number(ev.reader) || 0));
      while (this.crew.length <= r) this.crew.push({ at: this.root.id });
      const c = this.crew[r];
      // the page this reader was on, if no read or fail came for it, waits again (unless another reader is on it)
      const was = c.at >= 0 ? this.list[c.at] : null;
      if (was && was !== k && was.state === 'reading' && !this.crew.some((o, i) => i !== r && o.at === was.id)) was.state = 'queued';
      k.state = 'reading';
      if (c.at !== k.id) { out.walk = { from: c.at, to: k.id, reader: r }; this.walks++; }
      c.at = k.id;
      this.at = k.id;
    } else if (ev.op === 'read') {
      if (!k) return out;
      k.state = 'read';
      k.title = String(ev.title || '').slice(0, 200);
      k.final = String(ev.final || '');
      k.chars = Math.max(0, Number(ev.chars) || 0);
      k.via = ev.via === 'browser' ? 'browser' : 'light';
      k.ms = Math.max(0, Math.round(Number(ev.ms) || 0));                   // 6.6.2: site health (how long the site took)
      k.slow = !!ev.slow && k.ms > 0;
      k.n = ++this.readN;
      this.changed(k, ev, out);
      k.found = Math.max(0, Math.min(9999, Number(ev.found) || 0));             // 6.5.4: Look for: found here, how often
      k.snip = k.found ? String(ev.snip || '').slice(0, 200) : '';
      if (k.found) out.found = { id: k.id, n: k.found };
    } else if (ev.op === 'fail' || ev.op === 'skip') {
      if (!k) return out;
      k.state = ev.op === 'fail' ? 'failed' : 'refused';
      k.why = String(ev.why || '').slice(0, 160);
      if (ev.op === 'fail' && ev.title && !k.title) k.title = String(ev.title).slice(0, 200);    // 6.3: the name it had when Spider read it
      if (ev.op === 'fail') this.changed(k, ev, out);
    } else if (ev.op === 'end') {
      this.status = String(ev.status || 'DONE');
      this.ended = ev.changes && typeof ev.changes === 'object' ? Object.assign({}, ev.changes) : null;
      for (const x of this.list) if (x.state === 'reading') x.state = 'queued';
    }
    return out;
  }

  // 6.3: how a page changed since the last read. out.mark: a change the web shows (new, changed, now
  // fails, works again), so the board can mark the knot when it happens.
  changed(k, ev, out) {
    const c = ev.change && ['new', 'first', 'changed', 'same', 'fails', 'back'].includes(ev.change) ? ev.change : '';
    k.change = c;
    k.addedN = Math.max(0, Number(ev.addedN) || 0);
    k.goneN = Math.max(0, Number(ev.goneN) || 0);
    k.first = String(ev.first || '').slice(0, 140);
    k.titleWas = String(ev.titleWas || '').slice(0, 120);
    if (MARKED.includes(c)) out.mark = { id: k.id, change: c };
  }

  // Changes drawn so far (pages past the most drawn are counted at the end, from Spider's own count).
  changeCounts() {
    const c = { new: 0, first: 0, changed: 0, same: 0, fails: 0, back: 0, unseen: 0 };
    for (const k of this.list) if (k.change && c[k.change] != null) c[k.change]++;
    return this.ended ? Object.assign(c, this.ended) : c;
  }

  // "Since Dec 20, 10:31: 1 new · 2 changed · ...", the first read's words, or '' (nothing remembered).
  changeLine() {
    if (this.since) return sayChanges(this.changeCounts(), this.since);
    return this.remember ? sayChanges(null, '') + (this.afresh ? AFRESH : '') : '';
  }

  // A link between two knots that is not how the second was found (drawn fainter).
  thread(a, b) {
    if (!a || !b || a === b || b.parent === a.id || a.parent === b.id) return;
    const key = Math.min(a.id, b.id) + '|' + Math.max(a.id, b.id);
    if (this.crossKeys.has(key) || this.cross.length >= this.crossMost) return;
    this.crossKeys.add(key);
    this.cross.push([a.id, b.id]);
  }

  counts() {
    const c = { pages: this.list.length, read: 0, reading: 0, waiting: 0, failed: 0, refused: 0, more: this.more };
    for (const k of this.list) {
      if (k.state === 'read') c.read++;
      else if (k.state === 'reading') c.reading++;
      else if (k.state === 'failed') c.failed++;
      else if (k.state === 'refused') c.refused++;
      else c.waiting++;
    }
    return c;
  }

  // In words, for the board and for screen readers.
  summary() {
    const c = this.counts();
    const parts = [`${c.read} read`];
    if (this.find.length) parts.push(this.foundWords());                // 6.5.4
    if (c.reading) parts.push(`${c.reading} reading now`);
    if (c.waiting) parts.push(`${c.waiting} waiting`);
    if (c.failed) parts.push(`${c.failed} could not be read`);
    if (c.refused) parts.push(`${c.refused} refused (robots.txt or your lists)`);
    if (c.more) parts.push(`${c.more} more links not drawn`);
    if (this.readers > 1) parts.push(`${this.readers} readers`);       // 6.4: readers at once, each with its own spider
    return parts.join(' · ');
  }

  // 6.6.2: site health: the pages drawn that the site was slow to answer, in words ('1 slow page (over 3 s)').
  slowPages() { return this.list.filter((k) => k.slow); }
  slowWords() {
    const n = this.slowPages().length;
    return n ? `${n} slow page${n === 1 ? '' : 's'}${this.slowMs ? ' (over ' + secsOf(this.slowMs) + ')' : ''}` : '';
  }

  // 6.5.4: Look for: the pages drawn where it was found, in words ('found "lake" on 2 pages', or not yet).
  foundPages() { return this.list.filter((k) => k.found > 0); }
  foundWords() {
    if (!this.find.length) return '';
    const n = this.foundPages().length, what = this.find.map((t) => `"${t}"`).join(', ');
    return n ? `${what} found on ${n} page${n === 1 ? '' : 's'}` : `${what} not found${this.status ? '' : ' yet'}`;
  }

  deepest() { let d = 0; for (const k of this.list) d = Math.max(d, k.depth); return d; }

  // Where each knot goes in a w x h box: the hub in the middle, depth d on ring d of D (an ellipse;
  // D is the deepest ring the web has so far, so the web always fills the box), and a page's links
  // inside the slice of the web its page holds. A slice is as wide as its part of the web needs
  // (damped, so a page with many links does not push the rest around much). Only new links change
  // it; an event that adds no knot moves nothing. When a deeper ring appears the rings tighten,
  // and web-draw.js slides the knots to their new places instead of jumping.
  layout(w, h, pad = 14) {
    const n = this.list.length;
    const pos = new Array(n);
    if (!n) return { pos, rings: [], cx: w / 2, cy: h / 2 };
    const D = Math.max(1, this.deepest());
    const cx = w / 2, cy = h / 2;
    const RX = Math.max(8, w / 2 - pad), RY = Math.max(8, h / 2 - pad);
    const wt = new Array(n).fill(1);
    for (let i = n - 1; i >= 0; i--) {                // kids always come after their page
      const k = this.list[i];
      if (k.kids.length) { let s = 0; for (const c of k.kids) s += wt[c]; wt[i] = 1 + Math.sqrt(s) * 1.6; }
    }
    const ang = new Array(n), span = new Array(n);
    const root = this.list[0];
    ang[root.id] = -Math.PI / 2; span[root.id] = TAU;
    for (const k of this.list) {                      // pages before their links: top-down
      if (!k.kids.length) continue;
      const total = k.kids.reduce((s, c) => s + wt[c], 0) || 1;
      let a = k.id === root.id ? -Math.PI / 2 : ang[k.id] - span[k.id] / 2;
      for (const c of k.kids) {
        const sp = span[k.id] * (wt[c] / total);
        ang[c] = a + sp / 2;
        span[c] = sp;
        a += sp;
      }
    }
    for (const k of this.list) {
      const r = k.depth / D;
      pos[k.id] = { x: cx + r * RX * Math.cos(ang[k.id]), y: cy + r * RY * Math.sin(ang[k.id]), a: ang[k.id] };
    }
    const rings = [];
    for (let d = 1; d <= D; d++) rings.push({ rx: (d / D) * RX, ry: (d / D) * RY });
    return { pos, rings, cx, cy };
  }

  // The way the spider walks from one knot to another: back along the threads to the page both were
  // found from, then out to the new one (the way a crawler goes: back to the page with the link, and
  // along it). A list of knot ids, from first to last.
  route(from, to) {
    if (to == null || to < 0 || !this.list[to]) return [];
    if (from == null || from < 0 || !this.list[from] || from === to) return [to];
    const up = (id) => { const p = []; for (let x = id; x >= 0; x = this.list[x].parent) p.push(x); return p; };
    const a = up(from), b = up(to);
    const inB = new Set(b);
    const meet = a.find((x) => inB.has(x));
    const down = b.slice(0, b.indexOf(meet)).reverse();
    return a.slice(0, a.indexOf(meet) + 1).concat(down);
  }

  // Everything needed to draw it again elsewhere (SPHERE joins in the middle of a read).
  snapshot() {
    return { v: 1, most: this.most, depthMax: this.depthMax, pages: this.pages, host: this.host, more: this.more, readN: this.readN,
      status: this.status, at: this.at, walks: this.walks, events: this.events, cross: this.cross.slice(),
      readers: this.readers, crew: this.crew.map((c) => ({ at: c.at })),
      since: this.since, remember: this.remember, afresh: this.afresh, ended: this.ended, find: this.find.slice(), slowMs: this.slowMs,
      list: this.list.map((k) => Object.assign({}, k, { kids: k.kids.slice() })) };
  }

  load(s) {
    this.reset();
    if (!s || s.v !== 1 || !Array.isArray(s.list)) return false;
    this.most = Math.max(5, Number(s.most) || this.most);
    Object.assign(this, { depthMax: s.depthMax || 3, pages: s.pages || 0, host: s.host || '', more: s.more || 0, readN: s.readN || 0,
      status: s.status || '', at: s.at == null ? -1 : s.at, walks: s.walks || 0, events: s.events || 0,
      readers: Math.max(1, Math.min(16, Number(s.readers) || 1)),
      crew: Array.isArray(s.crew) && s.crew.length ? s.crew.map((c) => ({ at: Number(c && c.at) >= 0 ? Number(c.at) : -1 })) : [{ at: s.at == null ? -1 : s.at }],
      since: s.since || '', remember: !!s.remember, afresh: !!s.afresh, ended: s.ended || null,
      find: Array.isArray(s.find) ? s.find.slice(0, 8).map(String) : [], slowMs: Math.max(0, Number(s.slowMs) || 0) });
    for (const k of s.list) {
      const c = Object.assign({}, k, { kids: (k.kids || []).slice() });
      this.list.push(c);
      this.nodes.set(c.url, c);
    }
    this.root = this.list[0] || null;
    for (const [a, b] of s.cross || []) { this.cross.push([a, b]); this.crossKeys.add(Math.min(a, b) + '|' + Math.max(a, b)); }
    return true;
  }
}
