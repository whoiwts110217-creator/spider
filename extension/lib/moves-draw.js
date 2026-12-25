// moves-draw.js -- draws "Spider at work" (6.5): Spider in the middle of its web, a thread to each place a
// move can go (lib/moves.js STATIONS), and each move as a bead of light running along its thread, out to
// the station or back to Spider, in the move's colour. The station a move reaches rings once. Spider turns
// to face where it works; the thread it works on now is lit; a gate stands on the You thread while Spider
// waits for you; two bars show a pause.
//
// Motion follows real events, never decoration: a bead runs only when the engine says a move happened, and
// takes under a second; between moves nothing moves and nothing is redrawn. With Less motion (or the
// computer asking for less motion) nothing runs at all: the lit thread, the gate, the counts and the words
// under the picture say the same. Shared by the panel's board and SPHERE's card; clicking a station (or
// Spider) says what it is and its last move ("what am I looking at").

import { MoveLog, STATIONS, STATION_IDS, ACTS } from './moves.js';
import { drawSpider, hexA, stateColor, stateKind } from './emblem.js';

const BEAD_MS = 650, BEAD_IN_MS = 520;      // ms: a move's bead along its thread
const RING_MS = 460;                         // ms: a station's one ring as a move arrives
const TURN_MS = 260;                         // ms: Spider turning to face where it works
const MOST_BEADS = 24;                       // beads at once (the oldest finish at once past it)
const TAU = Math.PI * 2;
const ease = (f) => 1 - (1 - f) ** 3;
// A page you are not looking at (another tab in front, a minimised window) animates nothing: its moves are
// counted and drawn at rest, so coming back shows where things are, never old moves replayed as if live.
const hidden = () => typeof document !== 'undefined' && document.hidden === true;

export function stationColor(id, el) {
  const S = STATIONS[id];
  if (!S) return stateColor('idle', el);
  return S.color.startsWith('#') ? S.color : stateColor(S.color, el);
}
export function moveColor(m, el) {
  const c = (m && m.color) || 'idle';
  if (String(c).startsWith('#')) return c;
  if (!c && m && m.station) return stationColor(m.station, el);
  return stateColor(c, el);
}

// The words under the picture: the newest moves, newest last (the picture's text twin).
export function showMoves(el, log, n = 6) {
  if (!el || !el.ownerDocument) return;
  const doc = el.ownerDocument;
  el.replaceChildren();
  for (const m of log.recent(n)) {
    const li = doc.createElement('li');
    const dot = doc.createElement('span');
    dot.className = 'mvdot';
    dot.style.background = moveColor(m, el);
    const when = doc.createElement('span');
    when.className = 'mvwhen';
    when.textContent = new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const where = doc.createElement('b');
    where.textContent = (m.worker ? `#${m.worker} ` : '') + (m.station ? STATIONS[m.station].word : 'Spider');
    li.append(dot, when, where, doc.createTextNode(' ' + m.text));
    li.dataset.station = m.station || 'spider';
    li.dataset.act = m.act;
    el.append(li);
  }
}

// The key to the picture: every station's colour and what each mark means ("a key ON EVERYTHING").
export function movesLegend(el) {
  if (!el || !el.ownerDocument) return;
  const doc = el.ownerDocument;
  el.replaceChildren();
  for (const id of STATION_IDS) {
    const s = doc.createElement('span');
    s.className = 'mvkey';
    s.title = STATIONS[id].means;
    const dot = doc.createElement('span');
    dot.className = 'mvdot';
    dot.style.background = stationColor(id, el);
    s.append(dot, doc.createTextNode(STATIONS[id].word));
    el.append(s);
  }
  const marks = doc.createElement('span');
  marks.className = 'mvmarks';
  marks.textContent = 'Bead: a move (out to a station, or back to Spider) · ring: it arrived · bright thread: working there now · gate: waiting for you · two bars: paused · red: did not work, green: went well, grey: a rule said no (robots.txt, your lists).';
  el.append(marks);
}

export class MovesView {
  constructor(canvas, o = {}) {
    this.canvas = canvas;
    this.log = o.log || new MoveLog({ keep: o.keep });
    this.calm = o.calm || (() => false);
    this.big = !!o.big;
    this.onPick = o.onPick || null;          // (station id, '' for Spider, or null) => void
    this.beads = [];                         // [{ m, t0, ms }]
    this.rings = [];                         // [{ station, color, t0 }]   (station '' = Spider)
    this.face = -Math.PI / 2;                // the way Spider faces (radians; up to start)
    this.turn = null;                        // { from, to, t0 }
    this.pick = null;
    this.hover = null;
    this.frames = 0;                         // frames drawn while something moved
    this.beadsRun = 0;                       // beads started
    this.beadsDone = 0;                      // beads that reached their end (or were finished early)
    this.ringsRun = 0;
    this.raf = 0;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.pos = null;
    canvas.addEventListener('click', (e) => { this.pick = this.at(e); this.draw(); if (this.onPick) this.onPick(this.pick); });
    canvas.addEventListener('mousemove', (e) => { const s = this.at(e); if (s !== this.hover) { this.hover = s; canvas.style.cursor = s === null ? '' : 'pointer'; this.draw(); } });
    canvas.addEventListener('mouseleave', () => { if (this.hover !== null) { this.hover = null; this.draw(); } });
    try { this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas); } catch (e) { this.ro = null; }
    try { document.addEventListener('visibilitychange', () => { if (hidden()) this.rest(); }); } catch (e) { /* no page around it (tests) */ }
    this.resize();
  }

  // Beads on their way finish at once (counted as finished: beadsDone always catches up with beadsRun).
  cut() { this.beadsDone += this.beads.length; this.beads = []; this.rings = []; }

  // Everything where it ends, at once (the page was hidden mid-move).
  rest() {
    this.cut();
    if (this.turn) { this.face = Math.atan2(Math.sin(this.turn.to), Math.cos(this.turn.to)); this.turn = null; }
    this.draw();
  }

  // ---------------------------------------------------------------- moves in
  add(m) {
    const r = this.log.add(m);
    if (!r) return null;
    const now = performance.now();
    const calm = this.calm() || hidden();
    if (r.station && ['step', 'read', 'ask', 'wait', 'guess', 'due', 'command', 'alert'].includes(r.act)) this.faceTo(r.station, now, calm);
    if (r.act === 'start' && !r.worker) this.cut();                  // a new task: the last one's beads finish at once
    if (!calm) {
      if (r.station) {
        this.beads.push({ m: r, t0: now, ms: r.dir === 'in' ? BEAD_IN_MS : BEAD_MS });
        this.beadsRun++;
        if (this.beads.length > MOST_BEADS) { this.beadsDone += this.beads.length - MOST_BEADS; this.beads.splice(0, this.beads.length - MOST_BEADS); }
      } else {
        this.rings.push({ station: '', color: r.color, t0: now });
        this.ringsRun++;
      }
      this.tick();
    } else this.draw();
    return r;
  }

  load(list) {
    this.log.load(list);
    this.cut(); this.turn = null;
    const last = [...this.log.list].reverse().find((m) => m.station && m.act !== 'result' && m.act !== 'answer');
    if (last) this.face = this.angleOf(last.station);
    this.draw();
    return this.log.list.length;
  }

  clear() { this.log.reset(); this.cut(); this.turn = null; this.pick = null; this.draw(); }

  faceTo(station, now, calm) {
    const to = this.angleOf(station);
    if (calm) { this.face = to; this.turn = null; return; }
    let d = to - this.face;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) < 0.01) return;
    this.turn = { from: this.face, to: this.face + d, t0: now };
  }

  // ---------------------------------------------------------------- size and place
  resize() {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(80, Math.round(r.width || this.canvas.clientWidth || 300));
    const h = Math.max(80, Math.round(r.height || this.canvas.clientHeight || 200));
    const dpr = Math.min(3, (globalThis.devicePixelRatio || 1));
    if (w === this.w && h === this.h && this.canvas.width === Math.round(w * dpr)) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.layout();
    this.draw();
  }

  layout() {
    const w = this.w || 300, h = this.h || 200;
    const r = this.big ? 22 : 13;
    const cx = w / 2, cy = h / 2;
    const rx = Math.max(40, w / 2 - r - (this.big ? 46 : 30)), ry = Math.max(30, h / 2 - r - (this.big ? 26 : 16));
    const pos = {};
    for (const id of STATION_IDS) {
      const a = (STATIONS[id].deg - 90) * Math.PI / 180;
      pos[id] = { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, a };
    }
    this.pos = { cx, cy, rx, ry, r, st: pos, spider: this.big ? 64 : 40 };
    return this.pos;
  }

  angleOf(station) {
    const L = this.pos || this.layout();
    const p = L.st[station];
    return p ? Math.atan2(p.y - L.cy, p.x - L.cx) : this.face;
  }

  at(e) {
    const L = this.pos;
    if (!L) return null;
    const b = this.canvas.getBoundingClientRect();
    const x = e.clientX - b.left, y = e.clientY - b.top;
    let best = null, bd = (L.r + 8) ** 2;
    for (const id of STATION_IDS) {
      const p = L.st[id];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d <= bd) { bd = d; best = id; }
    }
    if (best === null && (L.cx - x) ** 2 + (L.cy - y) ** 2 <= (L.spider * 0.55) ** 2) best = '';
    return best;
  }

  // ---------------------------------------------------------------- motion
  busy() { return this.beads.length > 0 || this.rings.length > 0 || !!this.turn; }

  tick() {
    if (this.raf) return;
    const step = () => {
      this.raf = 0;
      const now = performance.now();
      this.advance(now);
      this.frames++;
      this.draw(now);
      if (this.busy()) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  advance(now) {
    if (this.turn) {
      const f = Math.min(1, (now - this.turn.t0) / TURN_MS);
      this.face = this.turn.from + (this.turn.to - this.turn.from) * ease(f);
      if (f >= 1) { this.face = Math.atan2(Math.sin(this.turn.to), Math.cos(this.turn.to)); this.turn = null; }
    }
    const left = [];
    for (const b of this.beads) {
      if (now - b.t0 >= b.ms) {
        this.beadsDone++;
        if (b.m.dir === 'out') { this.rings.push({ station: b.m.station, color: b.m.color, t0: now, m: b.m }); this.ringsRun++; }
        else { this.rings.push({ station: '', color: b.m.color, t0: now, m: b.m, small: true }); this.ringsRun++; }
      } else left.push(b);
    }
    this.beads = left;
    this.rings = this.rings.filter((r) => now - r.t0 < RING_MS);
  }

  // ---------------------------------------------------------------- drawing
  draw(now = performance.now()) {
    const c = this.canvas, ctx = c.getContext && c.getContext('2d');
    if (!ctx || !this.pos) return;
    const L = this.pos, log = this.log, big = this.big;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    const ink = css(c, '--ink', '#e7eef8'), dim = css(c, '--muted', '#93a1b8');
    // the web behind: two rings of silk, as on an orb web
    ctx.lineWidth = 1;
    ctx.strokeStyle = hexA(dim, 0.12);
    for (const k of [0.42, 0.78]) { ctx.beginPath(); ctx.ellipse(L.cx, L.cy, L.rx * k, L.ry * k, 0, 0, TAU); ctx.stroke(); }
    // threads: faint; used this task, a little brighter; working there now, lit
    for (const id of STATION_IDS) {
      const p = L.st[id], col = stationColor(id, c);
      const used = log.countAt(id) > 0, nowHere = log.now === id && !log.ended;
      ctx.save();
      ctx.strokeStyle = hexA(col, nowHere ? 0.95 : used ? 0.38 : 0.16);
      ctx.lineWidth = nowHere ? (big ? 3 : 2.2) : 1;
      if (nowHere) { ctx.shadowColor = col; ctx.shadowBlur = big ? 12 : 8; }
      if (id === 'tools' && log.lastAt('tools') && log.lastAt('tools').act === 'guess') ctx.setLineDash([3, 3]);   // a guess: dotted until confirmed
      ctx.beginPath(); ctx.moveTo(L.cx, L.cy); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.restore();
    }
    // the gate on the You thread while Spider waits for you
    if (log.gate) this.drawGate(ctx, L, c);
    // stations
    for (const id of STATION_IDS) this.drawStation(ctx, id, L, now, ink, dim);
    // beads
    for (const b of this.beads) this.drawBead(ctx, b, L, now);
    // rings as moves arrive
    for (const r of this.rings) {
      const f = Math.min(1, (now - r.t0) / RING_MS);
      const p = r.station ? L.st[r.station] : { x: L.cx, y: L.cy };
      const base = r.station ? L.r : L.spider * (r.small ? 0.32 : 0.45);
      ctx.strokeStyle = hexA(moveColor(r.m || { color: r.color }, c), (1 - f) * 0.9);
      ctx.lineWidth = big ? 2.5 : 1.8;
      ctx.beginPath(); ctx.arc(p.x, p.y, base + (big ? 16 : 10) * ease(f), 0, TAU); ctx.stroke();
    }
    // Spider, facing where it works, in the colour of what it does
    const st = log.doing;
    const look = { x: Math.cos(this.face), y: Math.sin(this.face) };
    ctx.save();
    ctx.translate(L.cx, L.cy);
    ctx.rotate(this.face + Math.PI / 2);
    drawSpider(ctx, 0, 0, L.spider, { color: stateColor(st, c), kind: stateKind(st), t: this.busy() ? now / 1000 : 0, look: { x: 0, y: -1 } });
    ctx.restore();
    void look;
    if (log.paused) {                       // two bars: paused
      ctx.fillStyle = stateColor('paused', c);
      const s = L.spider * 0.12;
      ctx.fillRect(L.cx - s * 1.6, L.cy - L.spider * 0.62, s, s * 3.2);
      ctx.fillRect(L.cx + s * 0.6, L.cy - L.spider * 0.62, s, s * 3.2);
    }
    if (this.pick === '' || this.hover === '') {
      ctx.strokeStyle = hexA(ink, this.pick === '' ? 0.8 : 0.4);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(L.cx, L.cy, L.spider * 0.55, 0, TAU); ctx.stroke();
    }
  }

  drawGate(ctx, L, c) {
    const p = L.st.you;
    const gx = L.cx + (p.x - L.cx) * 0.55, gy = L.cy + (p.y - L.cy) * 0.55;
    const a = Math.atan2(p.y - L.cy, p.x - L.cx) + Math.PI / 2;
    const s = this.big ? 14 : 9;
    const col = stateColor('waiting', c);
    ctx.save();
    ctx.translate(gx, gy); ctx.rotate(a);
    ctx.strokeStyle = col; ctx.lineWidth = this.big ? 3 : 2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.7); ctx.lineTo(-s, s * 0.7);        // posts
    ctx.moveTo(s, -s * 0.7); ctx.lineTo(s, s * 0.7);
    ctx.moveTo(-s, -s * 0.15); ctx.lineTo(s, -s * 0.15);      // bars
    ctx.moveTo(-s, s * 0.35); ctx.lineTo(s, s * 0.35);
    ctx.stroke();
    ctx.restore();
  }

  drawStation(ctx, id, L, now, ink, dim) {
    const c = this.canvas, p = L.st[id], r = L.r, col = stationColor(id, c), log = this.log;
    const n = log.countAt(id), last = log.lastAt(id);
    const nowHere = log.now === id && !log.ended;
    ctx.save();
    ctx.fillStyle = hexA(col, nowHere ? 0.3 : n ? 0.18 : 0.08);
    ctx.strokeStyle = hexA(col, nowHere || n ? 1 : 0.45);
    ctx.lineWidth = nowHere ? 2.2 : 1.3;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); ctx.stroke();
    if (this.pick === id || this.hover === id) {
      ctx.strokeStyle = hexA(ink, this.pick === id ? 0.85 : 0.45);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 3.5, 0, TAU); ctx.stroke();
    }
    drawIcon(ctx, id, p.x, p.y, r * 0.62, n || nowHere ? col : hexA(col, 0.6));
    // how its last move went: a small dot, green or red
    if (last && (last.color === 'done' || last.color === 'error')) {
      ctx.fillStyle = stateColor(last.color, c);
      ctx.beginPath(); ctx.arc(p.x + r * 0.72, p.y - r * 0.72, this.big ? 4.5 : 3, 0, TAU); ctx.fill();
    }
    // each AI, schedule or channel its own small dot around the station
    const whos = log.whos.get(id);
    if (whos && whos.size > 1) {
      let i = 0;
      for (const m of whos.values()) {
        const a = -Math.PI / 2 + (i - (whos.size - 1) / 2) * 0.55;
        const dx = Math.cos(a) * (r + (this.big ? 9 : 6)), dy = Math.sin(a) * (r + (this.big ? 9 : 6));
        ctx.fillStyle = m.act === 'ask' ? hexA(col, 0.5) : moveColor(m.act === 'answer' ? { color: 'done' } : m, c);
        ctx.beginPath(); ctx.arc(p.x + dx, p.y + dy, this.big ? 3.5 : 2.4, 0, TAU); ctx.fill();
        i++;
      }
    }
    // its name, and how many moves went there this task
    ctx.font = `${this.big ? 600 : 600} ${this.big ? 13 : 10}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = n || nowHere ? ink : dim;
    const word = STATIONS[id].word + (n ? ` ${n}` : '');
    const below = p.y + r + 3 + (this.big ? 13 : 10) < this.h;
    ctx.fillText(word, p.x, below ? p.y + r + 3 : p.y - r - (this.big ? 16 : 13));
    ctx.restore();
  }

  drawBead(ctx, b, L, now) {
    const p = L.st[b.m.station];
    if (!p) return;
    const f = ease(Math.min(1, (now - b.t0) / b.ms));
    const out = b.m.dir !== 'in';
    const from = out ? { x: L.cx, y: L.cy } : p, to = out ? p : { x: L.cx, y: L.cy };
    const col = moveColor(b.m, this.canvas);
    const big = this.big;
    for (let k = 3; k >= 0; k--) {                         // a short tail of fading light
      const g = Math.max(0, f - k * 0.05);
      const x = from.x + (to.x - from.x) * g, y = from.y + (to.y - from.y) * g;
      ctx.fillStyle = hexA(col, k ? 0.22 / k : 1);
      ctx.beginPath(); ctx.arc(x, y, (big ? 5.5 : 3.6) * (k ? 0.8 : 1), 0, TAU); ctx.fill();
    }
    if (b.m.worker && big) {
      const x = from.x + (to.x - from.x) * f, y = from.y + (to.y - from.y) * f;
      ctx.font = '600 11px system-ui, sans-serif'; ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText('#' + b.m.worker, x + 6, y - 4);
    }
  }

  // ---------------------------------------------------------------- for scripts and tests
  state() {
    return { size: { w: this.w, h: this.h }, hidden: hidden(), beads: this.beads.length, rings: this.rings.length, frames: this.frames,
      beadsRun: this.beadsRun, beadsDone: this.beadsDone, ringsRun: this.ringsRun, turning: !!this.turn,
      face: Math.round(((this.face * 180 / Math.PI) + 450) % 360), pick: this.pick, calm: !!this.calm(), log: this.log.state(),
      stations: this.pos ? Object.fromEntries(STATION_IDS.map((id) => [id, { x: Math.round(this.pos.st[id].x), y: Math.round(this.pos.st[id].y) }])) : null,
      spider: this.pos ? { x: Math.round(this.pos.cx), y: Math.round(this.pos.cy) } : null };
  }
}

void ACTS;

function css(el, name, dflt) {
  try { const v = getComputedStyle(el).getPropertyValue(name).trim(); return v || dflt; } catch (e) { return dflt; }
}

// Small drawn signs, one per station (no emoji: the same on every computer).
export function drawIcon(ctx, id, x, y, s, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = col; ctx.fillStyle = col;
  ctx.lineWidth = Math.max(1.1, s * 0.16); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  if (id === 'page') {                                  // a page with a folded corner
    const w = s * 0.75, h = s;
    ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(w / 4, -h / 2); ctx.lineTo(w / 2, -h / 4); ctx.lineTo(w / 2, h / 2); ctx.lineTo(-w / 2, h / 2); ctx.closePath();
    ctx.moveTo(w / 4, -h / 2); ctx.lineTo(w / 4, -h / 4); ctx.lineTo(w / 2, -h / 4);
    ctx.stroke();
  } else if (id === 'ai') {                             // a four-point spark
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      ctx.moveTo(0, 0); ctx.quadraticCurveTo(Math.cos(a + 0.6) * s * 0.18, Math.sin(a + 0.6) * s * 0.18, Math.cos(a) * s * 0.62, Math.sin(a) * s * 0.62);
    }
    ctx.stroke();
  } else if (id === 'tools') {                          // a gear
    ctx.arc(0, 0, s * 0.3, 0, TAU);
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8; ctx.moveTo(Math.cos(a) * s * 0.36, Math.sin(a) * s * 0.36); ctx.lineTo(Math.cos(a) * s * 0.58, Math.sin(a) * s * 0.58); }
    ctx.stroke();
  } else if (id === 'python') {                         // a prompt: >_
    ctx.moveTo(-s * 0.5, -s * 0.32); ctx.lineTo(-s * 0.12, 0); ctx.lineTo(-s * 0.5, s * 0.32);
    ctx.moveTo(s * 0.02, s * 0.36); ctx.lineTo(s * 0.5, s * 0.36);
    ctx.stroke();
  } else if (id === 'you') {                            // a person
    ctx.arc(0, -s * 0.22, s * 0.22, 0, TAU);
    ctx.moveTo(-s * 0.48, s * 0.55); ctx.quadraticCurveTo(0, -s * 0.12, s * 0.48, s * 0.55);
    ctx.stroke();
  } else if (id === 'windows') {                        // a window with four panes
    const h = s * 0.5;
    ctx.rect(-h, -h, 2 * h, 2 * h); ctx.moveTo(0, -h); ctx.lineTo(0, h); ctx.moveTo(-h, 0); ctx.lineTo(h, 0);
    ctx.stroke();
  } else if (id === 'clock') {                          // a clock
    ctx.arc(0, 0, s * 0.5, 0, TAU); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 0.32); ctx.moveTo(0, 0); ctx.lineTo(s * 0.24, s * 0.12);
    ctx.stroke();
  } else if (id === 'phone') {                          // a phone
    const w = s * 0.34, h = s * 0.56;
    ctx.moveTo(-w + 2, -h); ctx.lineTo(w - 2, -h); ctx.quadraticCurveTo(w, -h, w, -h + 2); ctx.lineTo(w, h - 2); ctx.quadraticCurveTo(w, h, w - 2, h);
    ctx.lineTo(-w + 2, h); ctx.quadraticCurveTo(-w, h, -w, h - 2); ctx.lineTo(-w, -h + 2); ctx.quadraticCurveTo(-w, -h, -w + 2, -h);
    ctx.moveTo(-s * 0.08, h - s * 0.16); ctx.lineTo(s * 0.08, h - s * 0.16);
    ctx.stroke();
  }
  ctx.restore();
}
