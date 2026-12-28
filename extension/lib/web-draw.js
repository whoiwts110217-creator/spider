// web-draw.js -- draws Spider's web (lib/web.js) on a canvas (6.2): rings like an orb web's spiral,
// each link a silk thread, each page a knot in the colour of how it went, and Spider's own spider
// (emblem.js drawSpider) walking the threads to the page Spider reads now.
//
// Motion follows real events, never decoration: a walk starts only when Spider starts reading a
// page, and takes at most about a second; new links grow out of the page they were found on, and
// when the web gains a deeper ring the knots slide inward to make room (about half a second).
// Between those nothing moves and nothing is redrawn. With Less motion (or the computer asking for
// less motion) everything is simply where it belongs.
// 6.3: when Spider remembers the site from an earlier read, a ring around a knot says how its page
// changed since then (CHANGE_RING), and the ring pulses once as Spider finds the change (a real event:
// the page was just read). Pages that did not change, or were read for the first time, are only counted.
// 6.4: Read site can read with several readers at once (Settings, "Readers at once"): each reader has
// its own spider, in its own colour, walking to the page that reader starts reading; the page being
// read glows in that colour. At the end they all rest together (green: done).
// Shared by the panel's board and SPHERE's card; clicking a knot names its page.

import { SiteWeb, knotLabel, MARKED } from './web.js';
import { drawSpider, hexA, STATE_COLOR, onScale } from './emblem.js';

const SPEED = 0.34;                       // px per ms while walking
const WALK_MIN = 220, WALK_MAX = 1100;    // ms
const HIT = 10;                           // px: how near a click must be to a knot
const SETTLE_MS = 480;                    // ms: knots sliding to their new places
const PULSE_MS = 900;                     // ms: a ring's one pulse as Spider finds a change
// 6.4: each reader's colour while it works (reader 1 keeps 6.2's violet; none is a knot's or a ring's colour)
export const READER_COLORS = ['', '#4cc9f0', '#ff5d8f', '#c3f584', '#f8a5ff', '#e9ecef'];

// The ring around a changed page (and the words for the legend).
// 6.5.4: Look for: a page where what you looked for was found: a sparkle round its knot.
export const FOUND_MARK = { color: '#fff3bf', glow: '#ffe066', words: 'has what you looked for' };
// 6.6.2: site health: a page the site was slow to answer: a small clock beside its knot.
export const SLOW_MARK = { glyph: '⏱', words: 'slow to answer' };

export const CHANGE_RING = {
  new: { color: '#63e6be', dash: [], words: 'new' },
  changed: { color: '#ff922b', dash: [], words: 'changed' },
  fails: { color: '#ff6b6b', dash: [2.5, 2.5], words: 'now fails' },
  back: { color: '#63e6be', dash: [2.5, 2.5], words: 'works again' },
};

const turn = (d) => Math.atan2(Math.sin(d), Math.cos(d));            // the short way round
function moved(a, b) {
  if (!a || !b || a.pos.length !== b.pos.length || a.rings.length !== b.rings.length) return true;
  for (let i = 0; i < a.pos.length; i++) if (Math.abs(a.pos[i].x - b.pos[i].x) + Math.abs(a.pos[i].y - b.pos[i].y) > 0.5) return true;
  return false;
}

function css(el, name, dflt) {
  try { const v = getComputedStyle(el).getPropertyValue(name).trim(); return v || dflt; } catch (e) { return dflt; }
}

// The line under the web: what changed since the last read (or that this is the first read), and the
// key to the rings drawn. Plain words; nothing here comes from the pages.
export function showChanges(el, W) {
  if (!el || !el.ownerDocument) return;
  const found = W && W.find && W.find.length ? W.foundWords() : '';       // 6.5.4: Look for
  const slow = W && W.slowWords ? W.slowWords() : '';                       // 6.6.2: site health
  const line = [W ? W.changeLine() : '', found ? 'Looked for: ' + found : '', slow ? 'Site health: ' + slow : ''].filter(Boolean).join(' · ');
  el.classList.toggle('hidden', !line);
  el.replaceChildren();
  if (!line) return;
  const doc = el.ownerDocument;
  el.append(doc.createTextNode(line));
  const shown = MARKED.filter((c) => W.list.some((k) => k.change === c));
  const sparkle = found && W.list.some((k) => k.found > 0);
  if (!shown.length && !sparkle && !slow) return;
  const key = doc.createElement('span');
  key.className = 'legend';
  key.append(doc.createTextNode(shown.length ? 'Rings:' : 'Key:'));
  if (sparkle) {
    const dot = doc.createElement('span');
    dot.className = 'ring found';
    dot.style.color = FOUND_MARK.glow;
    dot.textContent = '✦';
    key.append(dot, doc.createTextNode(FOUND_MARK.words));
  }
  if (slow) {
    const dot = doc.createElement('span');
    dot.className = 'ring slow';
    dot.textContent = SLOW_MARK.glyph;
    key.append(dot, doc.createTextNode(SLOW_MARK.words));
  }
  for (const c of shown) {
    const r = CHANGE_RING[c];
    const dot = doc.createElement('span');
    dot.className = 'ring' + (r.dash.length ? ' dash' : '');
    dot.style.color = r.color;
    key.append(dot, doc.createTextNode(r.words));
  }
  el.append(key);
}

export class WebView {
  constructor(canvas, o = {}) {
    this.canvas = canvas;
    this.web = o.web || new SiteWeb({ most: o.most });
    this.calm = o.calm || (() => false);
    this.onPick = o.onPick || null;          // (knot or null) => void
    this.onOpen = o.onOpen || null;          // (knot) => void: a double click
    this.big = !!o.big;                      // SPHERE: a bigger spider, more labels
    this.pick = -1;
    this.hover = -1;
    this.crew = [];                          // one per reader: { spider: { x, y, dir } in CSS pixels, walk: { ids, from: {x, y}, t0, ms } }
    this.walked = 0;                         // walks drawn to their end (or cut short by the next)
    this.most = 0;                           // 6.4: the most spiders walking at once in this read
    this.frames = 0;
    this.raf = 0;
    this.w = 0; this.h = 0;
    this.lay = null;                         // where everything belongs (web.layout)
    this.view = null;                        // where it is drawn now: the same, or on its way there
    this.settle = null;                      // { from, t0 } while knots slide to new places
    this.settles = 0;
    this.pulses = [];                        // 6.3: [{ id, change, t0 }] while a changed page's ring pulses
    this.marks = 0;                          // changes marked this read
    this.pulsed = 0;                         // of them, pulsed (none with Less motion)
    canvas.addEventListener('click', (e) => this.clicked(e));
    canvas.addEventListener('dblclick', (e) => { const k = this.at(e); if (k && this.onOpen) this.onOpen(k); });
    canvas.addEventListener('mousemove', (e) => { const k = this.at(e); const id = k ? k.id : -1; if (id !== this.hover) { this.hover = id; canvas.style.cursor = k ? 'pointer' : ''; this.draw(); } });
    canvas.addEventListener('mouseleave', () => { if (this.hover !== -1) { this.hover = -1; this.draw(); } });
    try { this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas); } catch (e) { this.ro = null; }
    this.offScale = onScale(() => this.resize());            // 6.6.2: a sharper or plainer screen: drawn sharp again
    this.resize();
  }

  // ---------------------------------------------------------------- events in
  apply(ev) {
    const r = this.web.apply(ev);
    const fresh = !!(ev && ev.op === 'start');
    if (fresh) { this.pick = -1; this.hover = -1; this.crew = []; this.walked = 0; this.most = 0; this.frames = 0; this.settles = 0; this.pulses = []; this.marks = 0; this.pulsed = 0; this.founds = 0; }   // counted per read
    this.layout(fresh);
    if (r.mark) {
      this.marks++;
      if (!this.calm()) { this.pulses.push({ id: r.mark.id, change: r.mark.change, t0: performance.now() }); this.pulsed++; }
    }
    if (r.found) {                                                          // 6.5.4: found here: a sparkle grows and fades, once
      this.founds = (this.founds || 0) + 1;
      if (!this.calm()) { this.pulses.push({ id: r.found.id, change: 'found', t0: performance.now() }); this.pulsed++; }
    }
    if (r.walk) this.startWalk(r.walk);
    else if (this.walking() || this.settle || this.pulses.length) this.tick();
    else this.draw();
    return r;
  }

  load(snap) {
    const ok = this.web.load(snap);
    this.crew = [];
    this.layout(true);
    this.draw();
    return ok;
  }

  clear() { this.web.reset(); this.crew = []; this.pick = -1; this.pulses = []; this.layout(true); this.draw(); }

  // 6.4: one spider per reader
  member(r) { return this.crew[r] || (this.crew[r] = { spider: null, walk: null }); }
  walking() { return this.crew.some((c) => c && c.walk); }
  walkingNow() { return this.crew.filter((c) => c && c.walk).length; }

  // ---------------------------------------------------------------- size and place
  resize() {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(60, Math.round(r.width || this.canvas.clientWidth || 300));
    const h = Math.max(60, Math.round(r.height || this.canvas.clientHeight || 220));
    const dpr = Math.min(3, (globalThis.devicePixelRatio || 1));
    if (w === this.w && h === this.h && this.canvas.width === Math.round(w * dpr)) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.layout(true);
    this.draw();
  }

  // Where everything belongs now. A new knot grows out of the page it was found on, and when the web
  // gains a deeper ring the rest slide inward to make room, unless jump (a new read, a resize, a
  // snapshot) or Less motion: then everything is simply there.
  layout(jump) {
    const old = this.lay;
    const lay = this.lay = this.web.layout(this.w || 300, this.h || 220, this.big ? 26 : 16);
    if (jump || !old || !this.view || this.calm()) { this.view = lay; this.settle = null; return lay; }
    if (!moved(old, lay)) { if (!this.settle) this.view = lay; return lay; }
    const v = this.view, last = v.rings[v.rings.length - 1];
    const from = {
      pos: lay.pos.map((p, i) => v.pos[i] || v.pos[this.web.list[i].parent] || p),
      rings: lay.rings.map((r, i) => v.rings[i] || last || r),
    };
    this.settle = { from, t0: performance.now() };
    this.view = { cx: lay.cx, cy: lay.cy, pos: from.pos, rings: from.rings };   // every knot has a place at once (a walk may start before the next frame)
    this.settles++;
    return lay;
  }

  stepSettle(now) {
    const s = this.settle, L = this.lay;
    const f = Math.min(1, (now - s.t0) / SETTLE_MS);
    if (f >= 1) { this.settle = null; this.view = L; return; }
    const e = 1 - (1 - f) ** 3;                                                  // fast, then gently into place
    this.view = {
      cx: L.cx, cy: L.cy,
      pos: L.pos.map((p, i) => { const q = s.from.pos[i] || p; return { x: q.x + (p.x - q.x) * e, y: q.y + (p.y - q.y) * e, a: q.a + turn(p.a - q.a) * e }; }),
      rings: L.rings.map((r, i) => { const q = s.from.rings[i] || r; return { rx: q.rx + (r.rx - q.rx) * e, ry: q.ry + (r.ry - q.ry) * e }; }),
    };
  }

  at(e) {
    if (!this.view) return null;
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = HIT * HIT;
    for (const k of this.web.list) {
      const p = this.view.pos[k.id];
      if (!p) continue;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d <= bd) { bd = d; best = k; }
    }
    return best;
  }

  clicked(e) {
    const k = this.at(e);
    this.pick = k ? k.id : -1;
    this.draw();
    if (this.onPick) this.onPick(k);
  }

  // ---------------------------------------------------------------- the walk
  startWalk({ from, to, reader }) {
    const pos = this.view.pos;
    if (!pos[to]) { if (this.walking() || this.settle || this.pulses.length) this.tick(); else this.draw(); return; }
    const c = this.member(Math.max(0, Number(reader) || 0));
    if (c.walk) this.walked++;                             // a walk cut short by the next one still counts as walked
    const here = c.spider || pos[from] || pos[0] || pos[to];
    const ids = this.web.route(from, to);
    const pts = [here].concat(ids.map((i) => pos[i]).filter(Boolean));
    if (this.calm()) {                                     // Less motion: it is simply there
      c.walk = null;
      const p = pos[to];
      c.spider = { x: p.x, y: p.y, dir: this.dirOf(pts, c) };
      this.walked++;
      if (this.settle || this.pulses.length) this.tick(); else this.draw();
      return;
    }
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    c.walk = { ids, from: { x: here.x, y: here.y }, t0: performance.now(), ms: Math.max(WALK_MIN, Math.min(WALK_MAX, len / SPEED)) };
    if (!c.spider) c.spider = { x: here.x, y: here.y, dir: 0 };
    this.most = Math.max(this.most, this.walkingNow());
    this.tick();
  }

  dirOf(pts, c) {
    for (let i = pts.length - 1; i > 0; i--) {
      const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y;
      if (Math.abs(dx) + Math.abs(dy) > 0.5) return Math.atan2(dy, dx) + Math.PI / 2;
    }
    return c && c.spider ? c.spider.dir : 0;
  }

  tick() {
    if (this.raf) return;
    const step = () => {
      this.raf = 0;
      const now = performance.now();
      if (this.pulses.length) this.pulses = this.pulses.filter((p) => now - p.t0 < PULSE_MS);
      if (!this.walking() && !this.settle && !this.pulses.length) { this.draw(); return; }      // (the last frame shows where everything rests)
      if (this.settle) this.stepSettle(now);
      for (const c of this.crew) if (c && c.walk) this.stepWalk(c, now);
      this.frames++;
      this.draw();
      if (this.walking() || this.settle || this.pulses.length) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  stepWalk(c, now) {
    const wk = c.walk;
    const pos = this.view.pos;
    const pts = [wk.from].concat(wk.ids.map((i) => pos[i]).filter(Boolean));     // the web may grow during a walk
    const segs = [];
    let len = 0;
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); segs.push(d); len += d; }
    const f = Math.min(1, (now - wk.t0) / wk.ms);
    const e = f < 0.5 ? 2 * f * f : 1 - ((-2 * f + 2) ** 2) / 2;                 // ease in and out, like a spider's dash
    let goal = e * len, x = pts[pts.length - 1].x, y = pts[pts.length - 1].y, dir = c.spider.dir;
    for (let i = 0; i < segs.length; i++) {
      if (goal <= segs[i] && segs[i] > 0) {
        const t = goal / segs[i];
        x = pts[i].x + (pts[i + 1].x - pts[i].x) * t;
        y = pts[i].y + (pts[i + 1].y - pts[i].y) * t;
        dir = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x) + Math.PI / 2;
        break;
      }
      goal -= segs[i];
    }
    c.spider = { x, y, dir };
    if (f >= 1) { c.walk = null; this.walked++; }
  }

  // ---------------------------------------------------------------- drawing
  draw() {
    const c = this.canvas, ctx = c.getContext && c.getContext('2d');
    if (!ctx || !this.view) return;
    if (Math.min(3, globalThis.devicePixelRatio || 1) !== this.dpr) { this.w = 0; this.resize(); return; }   // 6.6.2: the scale changed: sharp again (resize draws)
    const { pos, rings, cx, cy } = this.view;
    const W = this.web;
    const ink = css(c, '--cf-ink', '#eef3ff'), line = css(c, '--cf-line', 'rgba(120,160,255,.2)');
    const gold = css(c, '--cf-gold', '#ffd43b'), blue = css(c, '--cf-blue', '#4dabf7'), red = css(c, '--cf-red', '#ff6b6b');
    const gray = css(c, '--cf-gray', '#868e96'), violet = css(c, '--cf-violet', '#9775fa'), green = css(c, '--cf-green', '#51cf66');
    ctx.setTransform(this.dpr || 1, 0, 0, this.dpr || 1, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    if (!W.list.length) return;
    const tint = (r) => READER_COLORS[(r || 0) % READER_COLORS.length] || violet;   // 6.4: each reader's colour while it works (past 6 they repeat)
    const crew = (W.crew && W.crew.length ? W.crew : [{ at: W.at }]).map((m, r) => ({ r, at: m.at, c: this.crew[r] || null }));
    const readingBy = new Map();                                              // knot id -> the reader reading it
    for (const m of crew) if (m.at >= 0 && W.list[m.at] && W.list[m.at].state === 'reading' && !readingBy.has(m.at)) readingBy.set(m.at, m.r);
    ctx.lineCap = 'round';
    // the spiral: one ring per link depth
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    for (const r of rings) { ctx.beginPath(); ctx.ellipse(cx, cy, r.rx, r.ry, 0, 0, Math.PI * 2); ctx.stroke(); }
    // the spokes: from the hub out through each page the start page links to
    const outer = rings[rings.length - 1];
    ctx.strokeStyle = hexA(ink, 0.07);
    for (const k of W.list) {
      if (k.depth !== 1 || !pos[k.id]) continue;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + outer.rx * Math.cos(pos[k.id].a), cy + outer.ry * Math.sin(pos[k.id].a)); ctx.stroke();
    }
    // links to pages already in the web: faint
    ctx.strokeStyle = hexA(ink, 0.13);
    for (const [a, b] of W.cross) {
      if (!pos[a] || !pos[b]) continue;
      ctx.beginPath(); ctx.moveTo(pos[a].x, pos[a].y); ctx.lineTo(pos[b].x, pos[b].y); ctx.stroke();
    }
    // the threads Spider followed (or will): brighter once the page is read
    for (const k of W.list) {
      if (k.parent < 0 || !pos[k.id] || !pos[k.parent]) continue;
      const done = k.state === 'read' || k.state === 'reading';
      ctx.strokeStyle = hexA(ink, done ? 0.62 : 0.2);
      ctx.lineWidth = done ? 1.4 : 1;
      ctx.beginPath(); ctx.moveTo(pos[k.parent].x, pos[k.parent].y); ctx.lineTo(pos[k.id].x, pos[k.id].y); ctx.stroke();
    }
    // the knots
    ctx.font = `${this.big ? 11 : 10}px system-ui, sans-serif`;
    for (const k of W.list) {
      const p = pos[k.id];
      if (!p) continue;
      ctx.lineWidth = 1.2;
      if (k.state === 'read') {
        const r = 2.6 + Math.min(3.4, Math.log10(1 + k.chars) * 0.85);
        ctx.fillStyle = k.via === 'browser' ? blue : gold;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      } else if (k.state === 'reading') {
        const col = tint(readingBy.has(k.id) ? readingBy.get(k.id) : 0);
        ctx.save();
        ctx.shadowColor = col; ctx.shadowBlur = 12;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(p.x, p.y, 5.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (k.state === 'failed') {
        ctx.fillStyle = red;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1b1020';
        ctx.beginPath(); ctx.moveTo(p.x - 2, p.y - 2); ctx.lineTo(p.x + 2, p.y + 2); ctx.moveTo(p.x + 2, p.y - 2); ctx.lineTo(p.x - 2, p.y + 2); ctx.stroke();
      } else if (k.state === 'refused') {
        ctx.strokeStyle = gray;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.6, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p.x - 2.6, p.y + 2.6); ctx.lineTo(p.x + 2.6, p.y - 2.6); ctx.stroke();
      } else {
        ctx.strokeStyle = hexA(ink, 0.5);
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.3, 0, Math.PI * 2); ctx.stroke();
      }
      if (MARKED.includes(k.change)) {                                          // 6.3: how it changed since the last read
        const ring = CHANGE_RING[k.change];
        ctx.save();
        ctx.strokeStyle = ring.color; ctx.lineWidth = 1.6; ctx.setLineDash(ring.dash);
        ctx.beginPath(); ctx.arc(p.x, p.y, k.id === 0 ? 10.5 : 6.4, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      if (k.slow && k.state === 'read') {                                      // 6.6.2: the site was slow to answer: a small clock
        const cr = this.big ? 4.6 : 3.8, r0 = (k.id === 0 ? 10 : 6.8) + cr * 0.6, cx = p.x + r0 * 0.72, cy = p.y - r0 * 0.72;
        ctx.save();
        ctx.strokeStyle = hexA(ink, 0.95); ctx.fillStyle = hexA('#10131c', 0.92); ctx.lineWidth = 1.25; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - cr * 0.62); ctx.moveTo(cx, cy); ctx.lineTo(cx + cr * 0.5, cy + cr * 0.12); ctx.stroke();
        ctx.restore();
      }
      if (k.found > 0) {                                                       // 6.5.4: what you looked for is on this page
        const r0 = k.id === 0 ? 12.5 : 8.6;
        ctx.save();
        ctx.shadowColor = FOUND_MARK.glow; ctx.shadowBlur = 8;
        ctx.fillStyle = FOUND_MARK.color;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {                                           // a four-pointed star behind the knot's top right
          const a = -Math.PI / 4 + (i * Math.PI) / 4, rr = i % 2 ? 1.3 : 4.2;
          const x = p.x + r0 * 0.72 + rr * Math.cos(a), y = p.y - r0 * 0.72 + rr * Math.sin(a);
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = hexA(FOUND_MARK.glow, 0.9); ctx.lineWidth = 1.2; ctx.setLineDash([1.5, 2.2]);
        ctx.beginPath(); ctx.arc(p.x, p.y, r0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      if (k.id === 0) { ctx.strokeStyle = hexA(gold, 0.8); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.stroke(); }
      if (k.id === this.pick || k.id === this.hover) { ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2); ctx.stroke(); }
      if (k.more) { ctx.fillStyle = hexA(ink, 0.6); ctx.fillText('+' + k.more, p.x + 6, p.y - 5); }
    }
    // a change found just now: its ring grows and fades, once
    if (this.pulses.length) {
      const now = performance.now();
      for (const q of this.pulses) {
        const p = pos[q.id], ring = q.change === 'found' ? FOUND_MARK : CHANGE_RING[q.change];
        if (!p || !ring) continue;
        const f = Math.min(1, Math.max(0, (now - q.t0) / PULSE_MS));
        ctx.save();
        ctx.strokeStyle = hexA(ring.color, 0.85 * (1 - f)); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 6.4 + 14 * f, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
    // names: the page being read, the one you picked or point at, and the hub always; SPHERE also names
    // the first ring. A name that would cover another tries the other side, below and above, and a
    // name that is not a must waits for room. Beside the knot the spider stands on, names keep clear of its legs.
    const order = [];
    for (const k of W.list) if (k.state === 'reading') order.push([k.id, true]);
    order.push([this.pick, true], [this.hover, true], [0, true]);
    { let n = 0; for (const k of W.list) if (k.found > 0 && n < (this.big ? 10 : 6)) { order.push([k.id, false]); n++; } }   // 6.5.4: where what you looked for was found
    { let n = 0; for (const k of W.list) if (MARKED.includes(k.change) && n < (this.big ? 10 : 5)) { order.push([k.id, false]); n++; } }   // 6.3: pages that changed, where there is room
    if (this.big) { let n = 0; for (const k of W.list) if (k.depth === 1 && k.state === 'read' && n < 13) { order.push([k.id, false]); n++; } }
    const placed = [], seen = new Set();
    const hits = (r) => placed.some((q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h);
    // the resting spiders: other knots' names keep off their legs too (a spider's own knot's name already keeps its distance)
    const legs = (this.big ? 34 : 24) * 0.55;
    const resting = crew.filter((m) => !(m.c && m.c.walk) && m.at >= 0 && pos[m.at]).map((m) => ({ id: m.at, p: pos[m.at] }));
    const homes = new Set(resting.map((m) => m.id));
    const onSpider = (r, id) => resting.some((m) => m.id !== id && r.x < m.p.x + legs && m.p.x - legs < r.x + r.w && r.y < m.p.y + legs && m.p.y - legs < r.y + r.h);
    for (const [id, must] of order) {
      if (id == null || id < 0 || seen.has(id)) continue;
      seen.add(id);
      const k = W.list[id], p = k && pos[id];
      if (!p) continue;
      const text = id === 0 && !k.title ? W.host : knotLabel(k, this.big ? 34 : 24);
      const tw = ctx.measureText(text).width;
      const gap = homes.has(id) ? (this.big ? 21 : 16) : 9;
      const tries = id === 0
        ? [[p.x - tw / 2, p.y + 20], [p.x - tw / 2, p.y - 13], [p.x + 12, p.y + 4], [p.x - 12 - tw, p.y + 4]]
        : [[p.x + gap, p.y + 4], [p.x - gap - tw, p.y + 4], [p.x - tw / 2, p.y + gap + 9], [p.x - tw / 2, p.y - gap - 2]];
      let spot = null;
      for (const [tx, ty] of tries) {
        const r = { x: tx - 3, y: ty - 10, w: tw + 6, h: 13, tx, ty };
        if (r.x < 1 || r.x + r.w > this.w - 1 || r.y < 1 || r.y + r.h > this.h - 1 || hits(r) || onSpider(r, id)) continue;
        spot = r; break;
      }
      if (!spot && !must) continue;
      if (!spot) {                                                             // a must: as near as fits
        const tx = Math.max(4, Math.min(this.w - tw - 4, tries[0][0])), ty = Math.max(11, Math.min(this.h - 4, tries[0][1]));
        spot = { x: tx - 3, y: ty - 10, w: tw + 6, h: 13, tx, ty };
      }
      placed.push(spot);
      ctx.fillStyle = hexA('#000000', 0.5);
      ctx.fillRect(spot.x, spot.y, spot.w, spot.h);
      ctx.fillStyle = k.state === 'reading' ? tint(readingBy.has(id) ? readingBy.get(id) : 0) : ink;   // (6.4: in its reader's colour)
      ctx.fillText(text, spot.tx, spot.ty);
    }
    // the spiders: one per reader, where it stands, or on its way (6.2: one reader, one spider)
    // done: resting, green; stopped by you: resting, grey; anything else that ended it: hurt, red
    const calmEnd = W.status === 'STOPPED' || W.status === 'CANCELLED';
    for (const m of crew) {
      const c = this.member(m.r);
      const p = c.walk ? c.spider : pos[m.at];                               // between walks it stands on its knot, wherever the knot is now
      if (!p) continue;
      if (!c.spider) c.spider = { x: p.x, y: p.y, dir: 0 };
      else if (!c.walk) Object.assign(c.spider, { x: p.x, y: p.y });
      const kind = c.walk ? 'work' : (W.status ? (W.status === 'DONE' || calmEnd ? 'rest' : 'hurt') : 'still');
      const color = W.status ? (W.status === 'DONE' ? green : calmEnd ? gray : red) : (c.walk || m.r ? tint(m.r) : (STATE_COLOR.research || violet));
      ctx.save();
      ctx.translate(c.spider.x, c.spider.y);
      ctx.rotate(c.spider.dir || 0);
      drawSpider(ctx, 0, 0, this.big ? 34 : 24, { color, kind, t: performance.now(), glow: true });
      ctx.restore();
    }
  }

  // For the panel's facts, the Debug page and the lab: what is drawn, and where the spider is.
  state() {
    const W = this.web;
    return { host: W.host, status: W.status, counts: W.counts(), summary: W.summary(), knots: W.list.length, threads: Math.max(0, W.list.length - 1),
      cross: W.cross.length, walks: W.walks, walked: this.walked, walking: this.walking(), settling: !!this.settle, settles: this.settles,
      readers: W.readers || 1, walkingNow: this.walkingNow(), most: this.most,
      rings: this.lay ? this.lay.rings.length : 0, frames: this.frames, at: W.at,
      since: W.since, remember: W.remember, changes: W.changeCounts(), changeLine: W.changeLine(), marks: this.marks, pulsed: this.pulsed, pulsing: this.pulses.length,
      find: W.find.slice(), found: W.foundPages().map((k) => k.id), foundWords: W.foundWords(), founds: this.founds || 0,   // 6.5.4
      slow: W.slowPages().map((k) => k.id), slowWords: W.slowWords(), slowMs: W.slowMs,                                  // 6.6.2: site health
      readersAt: W.crew.map((c, i) => { const k = W.list[c.at], v = this.crew[i]; return k ? { url: k.url, state: k.state, walking: !!(v && v.walk) } : null; }),   // 6.6.2: one health list
      spider: this.crew[0] && this.crew[0].spider ? { x: Math.round(this.crew[0].spider.x), y: Math.round(this.crew[0].spider.y) } : null,
      spiders: this.crew.map((c) => (c && c.spider ? { x: Math.round(c.spider.x), y: Math.round(c.spider.y) } : null)),
      size: { w: this.w, h: this.h }, pick: this.pick, calm: !!this.calm() };
  }

  dispose() { if (this.ro) this.ro.disconnect(); if (this.offScale) this.offScale(); if (this.raf) cancelAnimationFrame(this.raf); }
}
