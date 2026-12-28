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
//
// 6.5.1, every move everywhere: each AI, reader or channel its own small dot on a thread of its own at its
// station (lit while it works, green when it answered, red when it did not, grey when a rule said no); the
// Clock as a clock face, one dot per schedule that brightens when it comes due; a learned step used again
// runs fast with a gold star; STOP freezes every bead where it is; a command your settings refuse stops at
// a gate halfway and never reaches Spider; a guess stays dotted until it is settled; and the film of the last
// task plays its moves again, said as a film (never as live). The light (showLight) says the same in words.

import { MoveLog, STATIONS, STATION_IDS, ACTS, GREY, say } from './moves.js';
import { drawSpider, hexA, stateColor, stateKind, onScale } from './emblem.js';

const BEAD_MS = 650, BEAD_IN_MS = 520;      // ms: a move's bead along its thread
const RING_MS = 460;                         // ms: a station's one ring as a move arrives
const TURN_MS = 260;                         // ms: Spider turning to face where it works
const MOST_BEADS = 24;                       // beads at once (the oldest finish at once past it)
const REUSE_PACE = 0.55;                     // a learned step used again runs this much faster (a known path)
const GOLD = '#f59f00';                      // the gold star of a learned step used again
const GATE_AT = 0.5;                         // where a refused command stops: halfway, at your settings' gate
const KNOT_AT = 0.8;                         // 6.6.2: where the Resume knot sits on the free part of the cut-off task's last thread
const FAN_MOST = 8, FACE_MOST = 12;          // dots around a station: a fan of threads, or the clock's face
const TAU = Math.PI * 2;
// 6.5.5: the wait for the page to settle after a step, at Page
const SETTLE_SHOW_MS = 400;                  // a wait shorter than this only snaps a small ring shut
const SETTLE_RIPPLE_MS = 1300;               // one slow ripple while Spider waits
const SNAP_MS = 220, FADE_MS = 650;          // it settled: the ring snaps shut; it never did: the ring fades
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
  marks.textContent = 'Bead: a move (out to a station, or back to Spider) · ring: it arrived · bright thread: working there now · gate: waiting for you · two bars: paused · red: did not work, green: went well, amber: needs something first, grey: a rule said no (robots.txt, your lists) or nothing there to use.';
  const more = doc.createElement('span');
  more.className = 'mvmarks';
  more.textContent = 'Small dots on threads of their own: each AI, reader or channel (lit while it works) · dots around the Clock: your schedules, bright when one comes due · gold star: a learned step used again (it runs fast: no AI asked) · dotted Tools thread: a guess not settled yet · a bead stopped halfway from the Phone: a command your settings refused · frozen beads: where everything was when you pressed STOP · the light above says the state in words, with the seconds.';
  const left = doc.createElement('span');                               // 6.5.2
  left.className = 'mvmarks';
  left.textContent = 'What leaves this PC: a bead out to Phone for each alert, picture or live message to your phone, and each answer to a command from afar; a thin ring at Phone each time the SPHERE website is told something (counted there, not a bead) · a ring on Spider itself: a step its own brain chose (no AI asked), or a command from afar written in the ledger (green).';
  const modes = doc.createElement('span');                              // 6.5.3
  modes.className = 'mvmarks';
  modes.textContent = 'Research: a dot at Page for the search and for each site it reads; a green bead back from Page: passages kept from that page for the AIs · Find tools: a dot at Tools for each tool found (in the Tools colour until it is checked), green when everything it needs is on this PC, amber when it needs something first · Boba loop: a ring around AI, one part for each run (lit while it runs, green done, red did not finish, a bar across where STOP stopped it, grey Boba had nothing to do, faint still to come).';
  const saw = doc.createElement('span');                                // 6.5.5
  saw.className = 'mvmarks';
  saw.textContent = 'An eye at AI: an AI\'s reader saw nothing on its page (red and crossed out: Spider did not take what the page shows ' +
    'where the reader does not look; green: it took it, as your setting says). Click AI for the words; the picture is in the log.';
  el.append(marks, more, left, modes, saw);
}

// 6.5.1: the light, in words and colour (L from MoveLog.light or MovesView.light): what Spider does now and for
// how long, whether anything moves or not. Never says "working" when the page has not heard from the panel.
export function showLight(el, L) {
  if (!el || !el.ownerDocument || !L) return;
  const doc = el.ownerDocument;
  el.dataset.key = L.key;
  const lamp = doc.createElement('i');
  lamp.className = 'mvlamp' + (L.key === 'unknown' ? ' unknown' : '');
  lamp.style.background = moveColor({ color: L.color }, el);
  el.replaceChildren(lamp, doc.createTextNode(L.word));
  el.title = L.key === 'unknown' ? 'Spider\'s panel has not been heard from: it may be closed, asleep or busy. This page does not guess.' : 'What Spider is doing now, and for how long';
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
    this.frozen = [];                        // 6.5.1: beads stopped where they were when STOP was pressed [{ m, f }]
    this.film = null;                        // 6.5.1: { log, list, i, timer, live, tid }: the last task played again
    this.waitAt = null;                      // 6.5.5: { t0, cap }: Spider waits for the page to settle now
    this.snaps = [];                         // 6.5.5: [{ t0, wide, early }]: waits that just ended
    this.snapsRun = 0;
    this.raf = 0;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.pos = null;
    canvas.addEventListener('click', (e) => { this.pick = this.at(e); this.draw(); if (this.onPick) this.onPick(this.pick); });
    canvas.addEventListener('mousemove', (e) => {
      const s = this.at(e);
      if (s === this.hover) return;
      this.hover = s; canvas.style.cursor = s === null ? '' : 'pointer';
      canvas.title = s === 'knot' && this.log.cut ? `Resume ${this.log.cut.tid}: carry on from where it stopped` : '';   // 6.6.2
      this.draw();
    });
    canvas.addEventListener('mouseleave', () => { if (this.hover !== null) { this.hover = null; this.draw(); } });
    try { this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas); } catch (e) { this.ro = null; }
    this.offScale = onScale(() => this.resize());            // 6.6.2: a sharper or plainer screen: drawn sharp again
    try { document.addEventListener('visibilitychange', () => { if (hidden()) this.rest(); }); } catch (e) { /* no page around it (tests) */ }
    this.resize();
  }

  // Beads on their way finish at once (counted as finished: beadsDone always catches up with beadsRun).
  cut() { this.beadsDone += this.beads.length; this.beads = []; this.rings = []; this.frozen = []; this.snaps = []; }

  // Everything where it ends, at once (the page was hidden mid-move).
  rest() {
    this.cut();
    if (this.turn) { this.face = Math.atan2(Math.sin(this.turn.to), Math.cos(this.turn.to)); this.turn = null; }
    this.draw();
  }

  // STOP: every bead stops where it is (counted as finished), Spider stops turning, and the frozen beads stay
  // drawn until the next task: where everything was when you pressed STOP.
  freeze(now = performance.now()) {
    for (const b of this.beads) this.frozen.push({ m: b.m, f: Math.min(b.stopAt || 1, ease(Math.min(1, (now - b.t0) / b.ms)) * (b.stopAt || 1)) });
    this.beadsDone += this.beads.length;
    this.beads = []; this.rings = [];
    if (this.turn) { this.face = Math.atan2(Math.sin(this.turn.to), Math.cos(this.turn.to)); this.turn = null; }
    this.draw();
  }

  // ---------------------------------------------------------------- the film of the last task (6.5.1)
  // Its moves again, from the start to the end (and what came just after), on a log of its own: the live log
  // is never touched, a live move ends the film at once, and the light says "film" the whole time.
  lastTask() {
    const L = this.log.list;
    let i = -1;
    for (let k = L.length - 1; k >= 0; k--) if (L[k].act === 'start' && !L[k].worker) { i = k; break; }
    return i < 0 ? [] : L.slice(i);
  }

  filmOk() { return !this.film && !this.log.active && this.lastTask().length > 1; }

  filmPlay(o = {}) {
    if (!this.filmOk()) return false;
    const list = this.lastTask();
    const live = this.log;
    const log = new MoveLog({ keep: 5000 });
    for (const [k, v] of live.known) log.known.set(k, v);
    const pace = Math.max(o.fastest || 180, Math.min(o.slowest || 700, Math.round((o.seconds || 30) * 1000 / list.length)));   // ms a move
    this.film = { log, list, i: 0, timer: 0, live, pace, tid: list[0].tid || '', frozen: this.frozen, face: this.face };
    this.log = log;
    this.cut(); this.turn = null;
    const next = () => {
      const F = this.film;
      if (!F) return;
      if (F.i >= F.list.length) { F.timer = setTimeout(() => this.filmStop(), Math.max(1200, F.pace * 3)); return; }
      this.show(F.list[F.i++]);
      if (this.onFilm) this.onFilm(this.filmState());
      F.timer = setTimeout(next, F.pace);
    };
    next();
    return true;
  }

  filmStop() {
    const F = this.film;
    if (!F) return;
    clearTimeout(F.timer);
    this.film = null;
    this.log = F.live;
    this.cut(); this.turn = null;
    this.frozen = F.frozen || [];                    // the live picture as it was: where STOP froze things stays drawn
    this.face = F.face;
    this.draw();
    if (this.onFilm) this.onFilm(this.filmState());
  }

  filmState() { const F = this.film; return F ? { on: true, at: F.i, of: F.list.length, tid: F.tid, pace: F.pace } : { on: false }; }

  // The light (moves.js MoveLog.light), or the film's, said as a film.
  light(now = Date.now(), heardAt = null, quietMs = 20000) {
    const F = this.film;
    if (F) return { key: 'film', word: `Film of ${F.tid || 'the last task'}: move ${F.i} of ${F.list.length} (played again, not live)`, color: 'idle', since: 0 };
    return this.log.light(now, heardAt, quietMs);
  }

  // ---------------------------------------------------------------- moves in
  add(m) {
    if (this.film) this.filmStop();                                   // a live move ends the film at once: live always wins
    return this.show(m);
  }

  show(m) {
    const r = this.log.add(m);
    if (!r) return null;
    const now = performance.now();
    const calm = this.calm() || hidden();
    const refusedHere = r.act === 'command' && r.color === 'error';      // stopped at the gate: Spider never turns to it
    if (r.station && ['step', 'read', 'ask', 'wait', 'guess', 'due', 'command', 'alert'].includes(r.act) && !refusedHere) this.faceTo(r.station, now, calm);
    if (r.act === 'start' && !r.worker) this.cut();                  // a new task: the last one's beads finish at once
    if (r.act === 'stop' && !r.worker) { this.freeze(now); return r; }   // STOP: everything freezes where it is
    if (!calm) {
      if (r.station) {
        const refused = r.act === 'command' && r.color === 'error';
        let ms = r.dir === 'in' ? BEAD_IN_MS : BEAD_MS;
        if (r.reuse) ms = Math.round(ms * REUSE_PACE);
        if (refused) ms = Math.round(ms * GATE_AT);
        this.beads.push({ m: r, t0: now, ms, stopAt: refused ? GATE_AT : 1 });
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

  // 6.5.2: counted at the station (MovesLog.pulse) and rung once, small: no bead, so the steps stay readable.
  pulse(station, what) {
    const t = (this.film ? this.film.live : this.log).pulse(station, what);   // (during a film: counted live, not rung on the film)
    if (!t || this.film || this.calm() || hidden()) { if (t && !this.film) this.draw(); return t; }
    this.rings.push({ station, color: '', t0: performance.now(), m: { station, color: '' }, told: true });
    this.ringsRun++;
    this.tick();
    return t;
  }

  load(list) {
    if (this.film) this.filmStop();
    this.log.load(list);
    this.cut(); this.turn = null;
    const last = [...this.log.list].reverse().find((m) => m.station && m.act !== 'result' && m.act !== 'answer');
    if (last) this.face = this.angleOf(last.station);
    this.draw();
    return this.log.list.length;
  }

  clear() { if (this.film) this.filmStop(); this.log.reset(); this.cut(); this.turn = null; this.pick = null; this.draw(); }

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

  // Where a refused command stops: halfway along the Phone thread (your remote-control settings' gate).
  gatePoint(station) {
    const L = this.pos || this.layout();
    const p = L.st[station] || { x: L.cx, y: L.cy };
    return { x: p.x + (L.cx - p.x) * GATE_AT, y: p.y + (L.cy - p.y) * GATE_AT };
  }

  // 6.6.2: where the Resume knot sits: on the cut-off task's last thread, most of the way out (where it stopped);
  // beside that station when a short thread has no room between Spider's legs and the station's name; under Spider
  // when none of its moves was kept. word: where its word goes ('below' it, or 'right'/'left' of it on an
  // up-and-down thread, where below it is the next thing).
  knotPoint() {
    const L = this.pos || this.layout(), c = this.log.cut, s = this.big ? 13 : 9;
    const p = c && c.last ? L.st[c.last] : null;
    if (!p) return { x: L.cx, y: L.cy + L.spider * 0.82, s, word: 'below' };
    const dx = p.x - L.cx, dy = p.y - L.cy, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const from = L.spider * 0.62 + s + 2;                               // clear of Spider's legs
    let to = d - L.r - s - 4;                                           // clear of the station
    if (uy < -0.5) to -= this.big ? 16 : 13;                            // a station above Spider has its name on the thread
    const side = p.x > L.cx + 1 ? 'left' : 'right';
    if (to >= from) {
      const f = from + (to - from) * KNOT_AT;
      return { x: L.cx + ux * f, y: L.cy + uy * f, s, word: Math.abs(uy) >= 0.5 ? side : 'below' };
    }
    return { x: p.x + (side === 'left' ? -1 : 1) * (L.r + s + 8), y: p.y, s, word: side };
  }

  at(e) {
    const L = this.pos;
    if (!L) return null;
    const b = this.canvas.getBoundingClientRect();
    const x = e.clientX - b.left, y = e.clientY - b.top;
    if (this.log.cut && !this.film) {                  // 6.6.2: the Resume knot, before the station under it
      const k = this.knotPoint();
      if ((k.x - x) ** 2 + (k.y - y) ** 2 <= (k.s + 6) ** 2) return 'knot';
    }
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
  busy() { return this.beads.length > 0 || this.rings.length > 0 || !!this.turn || this.snaps.length > 0 || (!!this.waitAt && !this.calm() && !hidden()); }

  // 6.5.5: Spider waits for the page to settle after each step (no fixed waits, since 4.3). At Page: from 0.4 s on, a
  // slow ripple, with the seconds from 1 s on. It snaps shut the moment the page settles (the usual case: proof that
  // Spider waited no fixed time), or fades at its widest, amber, when Spider went on at the longest wait. A wait under
  // 0.4 s snaps a small ring shut. With Reduce motion: one ring while it waits, gone when it ends.
  settle(phase, o = {}) {
    const r = (this.film ? this.film.live : this.log).settle(phase, o);
    if (this.film) return r;
    const now = performance.now();
    if (phase === 'start') {
      this.waitAt = { t0: now, cap: Number(o.cap) || 9000 };
      if (this.calm() || hidden()) { clearTimeout(this.waitShow); this.waitShow = setTimeout(() => this.draw(), SETTLE_SHOW_MS + 20); }
      else this.tick();
      return r;
    }
    const w = this.waitAt;
    this.waitAt = null;
    clearTimeout(this.waitShow);
    if (w && r && r.how !== 'stopped' && !this.calm() && !hidden()) {
      this.snaps.push({ t0: now, wide: now - w.t0 >= SETTLE_SHOW_MS, early: r.early });
      this.snapsRun++;
      this.tick();
    } else this.draw();
    return r;
  }

  drawSettle(ctx, L, now, ink) {
    const c = this.canvas, p = L.st.page, big = this.big, base = L.r + (big ? 5 : 3), wide = big ? 16 : 10;
    const col = stationColor('page', c);
    ctx.save();
    const w = this.waitAt;
    if (w && now - w.t0 >= SETTLE_SHOW_MS) {
      const held = now - w.t0;
      ctx.lineWidth = big ? 1.6 : 1.2;
      if (this.calm()) {                     // still: one ring, drawn, not moving
        ctx.strokeStyle = hexA(col, 0.55);
        ctx.beginPath(); ctx.arc(p.x, p.y, base + wide * 0.6, 0, TAU); ctx.stroke();
      } else {
        for (const k of [0, 0.5]) {          // two rings, each widening and fading
          const f = (((held - SETTLE_SHOW_MS) / SETTLE_RIPPLE_MS) + k) % 1;
          ctx.strokeStyle = hexA(col, 0.6 * (1 - f));
          ctx.beginPath(); ctx.arc(p.x, p.y, base + wide * f, 0, TAU); ctx.stroke();
        }
      }
      if (held >= 1000) {                    // the seconds, beside the station
        ctx.fillStyle = hexA(ink, 0.85);
        ctx.font = `600 ${big ? 12 : 9.5}px system-ui, sans-serif`;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(`${(held / 1000).toFixed(1)} s`, p.x + base + wide + 3, p.y);
      }
    }
    for (const s of this.snaps) {
      const f = Math.min(1, (now - s.t0) / (s.early ? SNAP_MS : FADE_MS));
      ctx.lineWidth = big ? 2 : 1.5;
      if (s.early) {                         // the page settled: the ring snaps shut onto the station
        const from = s.wide ? base + wide : base + wide * 0.45;
        ctx.strokeStyle = hexA(stateColor('done', c), 0.9 * (1 - f * 0.5));
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(L.r, from - (from - L.r) * ease(f)), 0, TAU); ctx.stroke();
      } else {                               // it never settled: the ring fades at its widest
        ctx.strokeStyle = hexA(stateColor('waiting', c), 0.85 * (1 - f));
        ctx.beginPath(); ctx.arc(p.x, p.y, base + wide, 0, TAU); ctx.stroke();
      }
    }
    ctx.restore();
  }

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
        if ((b.stopAt || 1) < 1) { const g = this.gatePoint(b.m.station); this.rings.push({ station: '', x: g.x, y: g.y, color: b.m.color, t0: now, m: b.m, small: true, gate: true }); }
        else if (b.m.dir === 'out') this.rings.push({ station: b.m.station, color: b.m.color, t0: now, m: b.m });
        else this.rings.push({ station: '', color: b.m.color, t0: now, m: b.m, small: true });
        this.ringsRun++;
      } else left.push(b);
    }
    this.beads = left;
    this.rings = this.rings.filter((r) => now - r.t0 < RING_MS);
    this.snaps = this.snaps.filter((s) => now - s.t0 < (s.early ? SNAP_MS : FADE_MS));
  }

  // ---------------------------------------------------------------- drawing
  draw(now = performance.now()) {
    const c = this.canvas, ctx = c.getContext && c.getContext('2d');
    if (!ctx || !this.pos) return;
    if (Math.min(3, globalThis.devicePixelRatio || 1) !== this.dpr) { this.w = 0; this.resize(); return; }   // 6.6.2: the scale changed: sharp again (resize draws)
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
      if (id === 'tools' && log.guessOpen()) ctx.setLineDash([3, 3]);   // a guess: dotted until it is settled (right or wrong)
      ctx.beginPath(); ctx.moveTo(L.cx, L.cy); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.restore();
    }
    // 6.6.2: a task cut off when Spider closed: its threads grey, a grey knot for each of its moves, the Resume knot
    if (log.cut && !this.film) this.drawCut(ctx, L, c, ink);
    // the gate on the You thread while Spider waits for you
    if (log.gate) this.drawGate(ctx, L, c);
    // each AI, reader or channel on a thread of its own; the clock's face (6.5.1)
    for (const id of STATION_IDS) this.drawSatellites(ctx, id, L, ink);
    // stations
    for (const id of STATION_IDS) this.drawStation(ctx, id, L, now, ink, dim);
    // 6.5.3: a Boba loop's runs, a ring around the AI station that stays across each run's own task
    if (log.loop) this.drawLoop(ctx, L, dim);
    // 6.5.5: the wait for the page to settle, at Page
    if (this.waitAt || this.snaps.length) this.drawSettle(ctx, L, now, ink);
    // beads frozen by STOP, then the beads on their way
    for (const fz of this.frozen) this.drawFrozen(ctx, fz, L);
    for (const b of this.beads) this.drawBead(ctx, b, L, now);
    // rings as moves arrive
    for (const r of this.rings) {
      const f = Math.min(1, (now - r.t0) / RING_MS);
      const p = r.x != null ? { x: r.x, y: r.y } : r.station ? L.st[r.station] : { x: L.cx, y: L.cy };
      const base = r.station ? L.r : L.spider * (r.small ? 0.32 : 0.45);
      ctx.strokeStyle = hexA(moveColor(r.m || { color: r.color }, c), (1 - f) * 0.9);
      ctx.lineWidth = r.told ? (big ? 1.4 : 1) : big ? 2.5 : 1.8;                // (told: a thin ring, nothing travels)
      ctx.beginPath(); ctx.arc(p.x, p.y, base + (r.told ? (big ? 9 : 6) : big ? 16 : 10) * ease(f), 0, TAU); ctx.stroke();
    }
    // 6.5.5: no task yet ("Resting: no task"): a soft blue presence behind Spider, drawn once, never moving
    if (!this.film && log.lightNow() === 'idle') {
      const col = stateColor('idle', c), R2 = L.spider * 1.7;
      const g = ctx.createRadialGradient(L.cx, L.cy, L.spider * 0.2, L.cx, L.cy, R2);
      g.addColorStop(0, hexA(col, 0.22)); g.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(L.cx, L.cy, R2, 0, TAU); ctx.fill();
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

  // 6.6.2: the cut-off task (idea 321), never moving: what it did, drawn grey, and where it stopped, the Resume knot.
  drawCut(ctx, L, c, ink) {
    const cut = this.log.cut, big = this.big;
    ctx.save();
    for (const id of STATION_IDS) {
      const n = cut.per[id] || 0;
      if (!n) continue;
      const p = L.st[id];
      ctx.strokeStyle = hexA(GREY, 0.8); ctx.lineWidth = big ? 2.2 : 1.6; ctx.setLineDash(big ? [6, 4] : [4, 3]);
      ctx.beginPath(); ctx.moveTo(L.cx, L.cy); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = hexA(GREY, 0.95);
      const k = Math.min(8, n);
      for (let i = 0; i < k; i++) {                      // its moves there, side by side on the thread (up to 8)
        const f = 0.24 + 0.3 * (k === 1 ? 0.5 : i / (k - 1));
        ctx.beginPath(); ctx.arc(L.cx + (p.x - L.cx) * f, L.cy + (p.y - L.cy) * f, big ? 3.2 : 2.3, 0, TAU); ctx.fill();
      }
    }
    const q = this.knotPoint(), col = stateColor('waiting', c);
    drawKnot(ctx, q.x, q.y, q.s, col, this.pick === 'knot' || this.hover === 'knot' ? hexA(ink, 0.85) : '');
    ctx.font = `600 ${big ? 12 : 10}px system-ui, sans-serif`; ctx.fillStyle = col;
    const word = big ? `Resume ${cut.tid}` : 'Resume';
    if (q.word === 'below') { ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(word, q.x, q.y + q.s * 1.55 + 2); }
    else {
      ctx.textBaseline = 'middle'; ctx.textAlign = q.word === 'left' ? 'right' : 'left';
      ctx.fillText(word, q.x + (q.word === 'left' ? -1 : 1) * (q.s * 1.3 + 3), q.y);
    }
    ctx.restore();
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
    // a learned step used again this task: a gold star at Tools (6.5.1)
    if (id === 'tools' && log.reused > 0) star(ctx, p.x - r * 0.72, p.y - r * 0.72, this.big ? 6 : 4, GOLD);
    // 6.5.5: an AI's reader saw nothing this task: an eye at AI, red and crossed out, or green when its text was taken
    if (id === 'ai' && log.saws && log.saws.length) {
      const sw = log.saws[log.saws.length - 1], col2 = stateColor(sw.used ? 'done' : 'error', c);
      eye(ctx, p.x - r * 0.72, p.y - r * 0.72, this.big ? 7 : 4.6, col2, !sw.used);
      if (this.big) {
        ctx.font = '600 10px system-ui, sans-serif'; ctx.fillStyle = col2; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillText(sw.used ? 'read deeper' : `saw nothing${log.saws.length > 1 ? ' ×' + log.saws.length : ''}`, p.x - r * 0.72 - 10, p.y - r * 0.72);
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
    const from = out ? { x: L.cx, y: L.cy } : p;
    const to = (b.stopAt || 1) < 1 ? this.gatePoint(b.m.station) : out ? p : { x: L.cx, y: L.cy };   // a refused command stops at the gate
    const col = moveColor(b.m, this.canvas);
    const big = this.big;
    for (let k = 3; k >= 0; k--) {                         // a short tail of fading light
      const g = Math.max(0, f - k * 0.05);
      const x = from.x + (to.x - from.x) * g, y = from.y + (to.y - from.y) * g;
      ctx.fillStyle = hexA(col, k ? 0.22 / k : 1);
      ctx.beginPath(); ctx.arc(x, y, (big ? 5.5 : 3.6) * (k ? 0.8 : 1), 0, TAU); ctx.fill();
    }
    if (b.m.reuse) star(ctx, from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f - (big ? 9 : 6), big ? 4.5 : 3, GOLD);   // a known path, run fast
    if (b.m.worker && big) {
      const x = from.x + (to.x - from.x) * f, y = from.y + (to.y - from.y) * f;
      ctx.font = '600 11px system-ui, sans-serif'; ctx.fillStyle = col; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText('#' + b.m.worker, x + 6, y - 4);
    }
  }

  // A bead STOP caught on its way: drawn where it stopped, hollow, in its colour, with a red edge.
  drawFrozen(ctx, fz, L) {
    const p = L.st[fz.m.station];
    if (!p) return;
    const out = fz.m.dir !== 'in';
    const from = out ? { x: L.cx, y: L.cy } : p, to = out ? p : { x: L.cx, y: L.cy };
    const x = from.x + (to.x - from.x) * fz.f, y = from.y + (to.y - from.y) * fz.f;
    const s = this.big ? 5.5 : 3.6;
    ctx.save();
    ctx.fillStyle = hexA(moveColor(fz.m, this.canvas), 0.45);
    ctx.strokeStyle = stateColor('error', this.canvas);
    ctx.lineWidth = this.big ? 2 : 1.4;
    ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // Each AI, reader or channel its own dot on a thread of its own, fanned out away from Spider: lit while it
  // works, green when it answered, red when it did not, grey when a rule said no. The Clock is a clock face:
  // a dot per schedule (the ones Spider has, and any that came due), bright when one came due this task.
  // One part of the ring for each run: lit while it runs (asking Boba, or working on its task), green done, red
  // did not finish, amber needs you, grey Boba had nothing to do; a stopped run is red with a bar across it (where
  // STOP stopped the loop); the runs still to come, faint. At most 24 parts: a longer loop shows its newest 24.
  drawLoop(ctx, L, dim) {
    const lp = this.log.loop, c = this.canvas, p = L.st.ai, big = this.big;
    const runs = lp.runs.slice(-24);
    const first = runs.length ? runs[0].n : 1;
    const parts = Math.max(runs.length, Math.min(24, lp.ended ? runs.length : (lp.of || runs.length + 1) - first + 1));
    if (!parts) return;
    const rad = L.r + (big ? 7 : 4.5), gap = parts > 1 ? Math.min(0.12, TAU / parts / 4) : 0, w = big ? 3.2 : 2.2;
    ctx.save();
    ctx.lineCap = 'butt';
    for (let i = 0; i < parts; i++) {
      const r = runs[i];
      const a0 = -Math.PI / 2 + i * TAU / parts + gap / 2, a1 = a0 + TAU / parts - gap;
      const lit = r && (r.state === 'asking' || r.state === 'working') && !lp.ended;
      const col = !r ? hexA(dim, 0.25) : lit ? stationColor('ai', c) : r.state === 'done' ? stateColor('done', c)
        : r.state === 'failed' || r.state === 'stopped' ? stateColor('error', c) : r.state === 'needs' ? stateColor('waiting', c) : GREY;
      ctx.strokeStyle = col;
      ctx.lineWidth = lit ? w * 1.35 : w;
      if (lit) { ctx.shadowColor = col; ctx.shadowBlur = big ? 10 : 6; }
      ctx.beginPath(); ctx.arc(p.x, p.y, rad, a0, a1); ctx.stroke();
      ctx.shadowBlur = 0;
      if (r && r.state === 'stopped') {                     // where STOP stopped it: a bar across the ring
        const a = a1, s = big ? 6 : 4;
        ctx.lineWidth = big ? 2.2 : 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x + Math.cos(a) * (rad - s), p.y + Math.sin(a) * (rad - s));
        ctx.lineTo(p.x + Math.cos(a) * (rad + s), p.y + Math.sin(a) * (rad + s));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawSatellites(ctx, id, L, ink) {
    const log = this.log, c = this.canvas, p = L.st[id], r = L.r, col = stationColor(id, c), big = this.big;
    const whos = log.whos.get(id) || new Map();
    const known = log.known.get(id) || [];
    const face = id === 'clock';
    if (face ? !known.length && !whos.size : whos.size < 2) return;
    const list = face ? [...new Set([...known, ...whos.keys()])].slice(0, FACE_MOST) : [...whos.keys()].slice(-FAN_MOST);
    const n = list.length, dist = r + (face ? (big ? 9 : 6) : (big ? 20 : 13)), spread = big ? 0.42 : 0.5;
    // fanned out away from Spider; where that leaves the picture (a station at its edge), fanned sideways instead
    const fits = (a0) => list.every((_, i) => { const a = a0 + (i - (n - 1) / 2) * spread, x = p.x + Math.cos(a) * dist, y = p.y + Math.sin(a) * dist; return x > 6 && x < this.w - 6 && y > 6 && y < this.h - 6; });
    const away = Math.atan2(p.y - L.cy, p.x - L.cx);
    const side = Math.cos(away + Math.PI / 2) * (L.cx - p.x) >= 0 ? away + Math.PI / 2 : away - Math.PI / 2;   // the side facing the middle
    const out = face || fits(away) ? away : fits(side) ? side : fits(2 * away - side) ? 2 * away - side : away;
    ctx.save();
    list.forEach((who, i) => {
      const a = face ? -Math.PI / 2 + i * TAU / Math.max(12, n) : out + (i - (n - 1) / 2) * spread;
      const x = p.x + Math.cos(a) * dist, y = p.y + Math.sin(a) * dist;
      const m = whos.get(who);
      let how = !m ? 'idle' : face ? 'lit' : satellite(m);
      if (how === 'lit' && log.ended && !face) how = 'idle';          // the task ended: nothing works there now
      const dot = how === 'idle' ? hexA(col, 0.35) : how === 'lit' ? col : how === 'ok' ? stateColor('done', c) : how === 'bad' ? stateColor('error', c)
        : how === 'needs' ? stateColor('waiting', c) : how === 'found' ? col : GREY;
      if (!face) {                                          // its own thread
        ctx.strokeStyle = hexA(dot, how === 'lit' ? 0.9 : 0.45);
        ctx.lineWidth = how === 'lit' ? (big ? 2 : 1.4) : 1;
        ctx.beginPath(); ctx.moveTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); ctx.lineTo(x, y); ctx.stroke();
      }
      ctx.fillStyle = dot;
      if (how === 'lit') { ctx.shadowColor = col; ctx.shadowBlur = big ? 10 : 6; }
      ctx.beginPath(); ctx.arc(x, y, (big ? 4 : 2.6) * (how === 'lit' ? 1.15 : 1), 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      // 6.5.5: this AI's reader saw nothing (its last move): its own small eye, beyond the dot
      if (m && m.saw && !face) eye(ctx, x + Math.cos(a) * (big ? 11 : 7), y + Math.sin(a) * (big ? 11 : 7), big ? 4.5 : 3, stateColor(m.saw.used ? 'done' : 'error', c), !m.saw.used);
      if (big && !face) {                                   // its name, beyond the dot (the clock's face has none: a click lists them)
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillStyle = hexA(ink, how === 'idle' ? 0.5 : 0.85);
        ctx.textAlign = Math.cos(a) > 0.3 ? 'left' : Math.cos(a) < -0.3 ? 'right' : 'center';
        ctx.textBaseline = Math.sin(a) > 0.3 ? 'top' : Math.sin(a) < -0.3 ? 'bottom' : 'middle';
        const word = String(who).replace(/^reader /, '#').slice(0, 10);
        ctx.fillText(word, x + Math.cos(a) * 7, y + Math.sin(a) * 7);
      }
    });
    ctx.restore();
  }

  // ---------------------------------------------------------------- for scripts and tests
  state() {
    return { size: { w: this.w, h: this.h }, hidden: hidden(), beads: this.beads.length, rings: this.rings.length, frames: this.frames,
      frozen: this.frozen.length, film: this.filmState(), filmOk: this.filmOk(),
      beadsRun: this.beadsRun, beadsDone: this.beadsDone, ringsRun: this.ringsRun, turning: !!this.turn,
      settling: !!this.waitAt, snaps: this.snaps.length, snapsRun: this.snapsRun,                         // 6.5.5
      resting: !this.film && this.log.lightNow() === 'idle', running: !!this.raf,                          // 6.5.5
      face: Math.round(((this.face * 180 / Math.PI) + 450) % 360), pick: this.pick, calm: !!this.calm(), log: this.log.state(),
      knot: this.log.cut && this.pos ? (({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }))(this.knotPoint()) : null,   // 6.6.2
      stations: this.pos ? Object.fromEntries(STATION_IDS.map((id) => [id, { x: Math.round(this.pos.st[id].x), y: Math.round(this.pos.st[id].y) }])) : null,
      spider: this.pos ? { x: Math.round(this.pos.cx), y: Math.round(this.pos.cy) } : null };
  }
}

void ACTS; void say;

// 6.6.2: the Resume knot (idea 321): where a cut-off task stopped. A knot tied on a thread, with "carry on" (a play
// mark) in it, in the colour of what needs you. SPHERE draws the same knot on the cut-off task's bubble.
export function drawKnot(ctx, x, y, s, col, ring) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.2, s * 0.17);
  for (const k of [-1, 1]) {                         // the two thread ends
    ctx.beginPath(); ctx.moveTo(x + k * s * 0.6, y + s * 0.6); ctx.quadraticCurveTo(x + k * s * 1.05, y + s * 0.95, x + k * s * 1.2, y + s * 1.45); ctx.stroke();
  }
  ctx.fillStyle = hexA(col, 0.24);
  ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(x - s * 0.3, y - s * 0.46); ctx.lineTo(x + s * 0.5, y); ctx.lineTo(x - s * 0.3, y + s * 0.46); ctx.closePath(); ctx.fill();
  if (ring) { ctx.strokeStyle = ring; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, s + 3.5, 0, TAU); ctx.stroke(); }
  ctx.restore();
}

function css(el, name, dflt) {
  try { const v = getComputedStyle(el).getPropertyValue(name).trim(); return v || dflt; } catch (e) { return dflt; }
}

// How a satellite's last move went: lit (working there), ok, bad, needs (6.5.3: a tool that needs something
// first) or grey (a rule said no, or nothing there to use).
export function satellite(m) {
  if (!m) return 'idle';
  if (m.color === 'error') return 'bad';
  if (m.color === GREY) return 'grey';
  if (m.color === 'waiting' && m.dir === 'in') return 'needs';
  if (m.station === 'tools' && m.dir === 'in' && m.color === 'tools') return 'found';     // 6.5.3: a tool found, not checked yet
  if (m.dir === 'out' || m.act === 'due') return 'lit';
  return 'ok';
}

// A small four-point star (the gold of a learned step used again).
// 6.5.5: an eye (an AI's reader), crossed out when it saw nothing and nothing was taken.
function eye(ctx, x, y, s, col, crossed) {
  ctx.save();
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(1, s * 0.24); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - s, y);
  ctx.quadraticCurveTo(x, y - s * 0.95, x + s, y);
  ctx.quadraticCurveTo(x, y + s * 0.95, x - s, y);
  ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, s * 0.32, 0, TAU); ctx.fill();
  if (crossed) { ctx.beginPath(); ctx.moveTo(x - s * 0.95, y + s * 0.8); ctx.lineTo(x + s * 0.95, y - s * 0.8); ctx.stroke(); }
  ctx.restore();
}

function star(ctx, x, y, s, col) {
  ctx.save();
  ctx.fillStyle = col;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 4, rr = i % 2 ? s * 0.38 : s;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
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
