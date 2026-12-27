// crawler.js -- the spider you can watch on the page while Spider works.
//
// spiderCrawler() is injected with chrome.scripting.executeScript into the
// extension's ISOLATED world, like spiderDom (dom.js), and keeps its state on
// globalThis.__spiderCrawler between calls. The engine tells it what Spider is
// really about to do (lib/engine.js, crawl*): it walks to the link, button or
// box Spider is about to use BEFORE the click, taps what Spider clicks, drums
// while Spider types, scans while Spider reads, waits beside what Spider is
// asking you about, and climbs away when the task ends. It never wanders on
// its own: every walk is a real step. Silk ties together the things Spider
// used on the page, so you can see the path it took.
//
// 6.0: more moves, each tied to a real step: a double tap for a double-click, one
// leg held down for a right-click, a stomp (with the key's name) for a key press,
// a reach for a hover, a leap across long distances, a climb up its thread before
// Spider opens another page and a drop onto the new one, a ring that fills while
// Spider waits, a flinch when a step fails, bubbles for thinking, asking and
// pausing, a numbered badge for each spider of a swarm, a free spot to drop in
// on, and a step off the result when the task is done, so you can read it.
//
// It is only a picture:
// - one empty box (#spider-crawler-host) holds a CLOSED shadow root with a
//   canvas; clicks and the mouse pass straight through it (pointer-events:
//   none) and elementFromPoint never returns it, so it can never cover a target;
// - once that box is added, nothing in the page's own document changes (all
//   drawing happens on the canvas), so the page cannot watch it move, and
//   Spider's "has the page gone still?" check (dom.js) leaves it out;
// - it hides for the screenshots Spider sends to an AI (engine look());
// - Less motion (Settings, Look and feel): it does not walk or animate, it
//   just appears where the work is;
// - it holds a port to Spider's panel: if the panel closes or Spider is
//   reloaded, it leaves at once (and after ten quiet minutes in any case).
//
// The spider stands on the screen (viewport pixels); the silk is tied to the
// page (page pixels), so its threads scroll with the things they are tied to.
//
// This function must stay self-contained: it is serialized and sent into the
// page, so it may not use anything from outside its own body.

export function spiderCrawler(op, a) {
  a = a || {};

  // ------------------------------------------------------------ pure helpers
  // (op 'lib' returns them, so tests can check the walking without a page)
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (p, q, t) => p + (q - p) * t;
  const easeInOut = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t, 0, 1));
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeIn = (t) => Math.pow(clamp(t, 0, 1), 2.2);
  const angDiff = (from, to) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const dist = (p, q) => Math.hypot(q.x - p.x, q.y - p.y);

  // How fast it walks (Settings, Look and feel: "How fast the page spider walks").
  // pps: pixels a second; min/max: the shortest and longest walk (ms); turn: ms per radian of turning on the spot.
  // tap: how long a tap takes (ms); its front leg strikes about a quarter of the way in.
  // pace (6.5.2, "Keeps pace"): when Spider waits for it, it darts; when it walks ahead (Spider is busy anyway)
  // it walks at the normal speed, and the moment Spider is ready it covers the rest in HURRY_MS.
  const SPEED = {
    pace: { pps: 3000, min: 50, max: 110, turn: 20, tap: 120 },
    quick: { pps: 2400, min: 110, max: 280, turn: 55, tap: 260 },
    normal: { pps: 900, min: 260, max: 700, turn: 80, tap: 420 },
    show: { pps: 520, min: 450, max: 1500, turn: 140, tap: 640 },
  };
  const speedOf = (s) => SPEED[s] || SPEED.normal;
  const turnMsOf = (turn, speed) => (Math.abs(turn) > 1.3 ? Math.min(220, Math.abs(turn) * speedOf(speed).turn) : 0);
  // How long a walk of `d` pixels takes, turning `turn` radians first (big turns happen on the spot).
  const walkMs = (d, speed, turn = 0) => {
    const s = speedOf(speed), tms = turnMsOf(turn, speed);
    if (d < 3) return Math.round(tms);
    return Math.round(tms + clamp((d / s.pps) * 1000, s.min, s.max));
  };
  // The longest a walk can take: what the engine waits for at most.
  const longestWalk = (speed) => speedOf(speed).max + 220;
  // When the first front leg strikes in a tap: Spider clicks then, so you see the tap.
  const strikeMs = (speed) => Math.round(speedOf(speed).tap * 0.27);
  // A leap: past this distance it jumps instead of walking (Settings, Look and feel: "Leaps
  // across long distances"); a leap is never longer than the longest walk.
  const leapsAt = (s, view) => Math.max(9 * s, 0.38 * Math.min(view.w || 0, view.h || 0));
  const leapMs = (d, speed) => { const s = speedOf(speed); return Math.round(clamp((d / (s.pps * 1.7)) * 1000 + 140, s.min, s.max)); };
  // The name it shows when Spider presses a key (in a small bubble, on your screen only).
  const KEYS = { enter: '⏎ Enter', return: '⏎ Enter', tab: '⇥ Tab', escape: 'Esc', esc: 'Esc', backspace: '⌫ Back', delete: 'Del',
    arrowdown: '↓', arrowup: '↑', arrowleft: '←', arrowright: '→', ' ': 'Space', space: 'Space', pagedown: 'Page ↓', pageup: 'Page ↑',
    home: 'Home', end: 'End', control: 'Ctrl', meta: 'Cmd', alt: 'Alt', shift: 'Shift' };
  const keyLabel = (k) => {
    const raw = String(k == null ? '' : k);
    if (!raw) return '';
    const parts = raw.split('+').map((x) => x.trim()).filter(Boolean);
    const one = (x) => KEYS[x.toLowerCase()] || (x.length === 1 ? x.toUpperCase() : x);
    const out = parts.length > 1 ? parts.map((x) => (KEYS[x.toLowerCase()] || x).replace(/^[^A-Za-z0-9]+\s/, '')).join('+') : one(raw === ' ' ? ' ' : raw.trim() || raw);
    return out.slice(0, 18);
  };
  // A cubic Bezier point, and its direction.
  const bez = (p, t) => {
    const u = 1 - t;
    return { x: u * u * u * p[0].x + 3 * u * u * t * p[1].x + 3 * u * t * t * p[2].x + t * t * t * p[3].x,
      y: u * u * u * p[0].y + 3 * u * u * t * p[1].y + 3 * u * t * t * p[2].y + t * t * t * p[3].y };
  };
  const bezDir = (p, t) => {
    const u = 1 - t;
    return { x: 3 * u * u * (p[1].x - p[0].x) + 6 * u * t * (p[2].x - p[1].x) + 3 * t * t * (p[3].x - p[2].x),
      y: 3 * u * u * (p[1].y - p[0].y) + 6 * u * t * (p[2].y - p[1].y) + 3 * t * t * (p[3].y - p[2].y) };
  };
  // A two-part leg: hip h, foot f, upper and lower lengths, and (bx, by), the
  // side the knee bends toward. Returns where the knee is.
  const knee = (h, f, l1, l2, bx, by) => {
    const dx = f.x - h.x, dy = f.y - h.y, raw = Math.hypot(dx, dy) || 1;
    const d = clamp(raw, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
    const ux = dx / raw, uy = dy / raw;
    const ang = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const s = (-uy * bx + ux * by) >= 0 ? 1 : -1;            // the knee goes to the side (bx, by) points to
    const c = Math.cos(ang * s), sn = Math.sin(ang * s);
    return { x: h.x + (ux * c - uy * sn) * l1, y: h.y + (ux * sn + uy * c) * l1 };
  };
  // The eight legs, in the body's frame (x forward, y to its right), in units of
  // the body size. side -1 left, +1 right; i 0 front .. 3 back. bend: the side its
  // knee bows to (front and back legs outward, the middle ones forward and back).
  // Gait groups alternate like a real spider's: L1 R2 L3 R4 step together, then R1 L2 R3 L4.
  const LEGS = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const hipA = [0.5, 1.15, 1.85, 2.5][i], homeA = [0.42, 1.2, 1.98, 2.62][i];
      const l1 = [1.12, 0.96, 0.92, 1.06][i], l2 = [1.4, 1.14, 1.06, 1.3][i];
      const hip = { x: 0.32 + Math.cos(hipA) * 0.32, y: side * Math.sin(hipA) * 0.3 };
      const reach = 0.74 * (l1 + l2);
      const b = [[0.5, 1], [1, 0.25], [-1, 0.25], [-0.5, 1]][i];
      LEGS.push({ side, i, l1, l2, hip, home: { x: hip.x + Math.cos(homeA) * reach, y: hip.y + side * Math.sin(homeA) * reach },
        bend: { x: b[0], y: b[1] * side }, group: (i + (side > 0 ? 1 : 0)) % 2 });
    }
  }
  // Where it stops for the thing at T (its box: w, h), coming from `from`, on a screen of
  // view.w x view.h, at body size s:
  // - a link, button or box: just off its edge, facing it, so its front legs reach in and
  //   neither the thing nor what is next to it is covered: of the four sides, one with room
  //   for its whole body and no other link, button or box under it (busy(point) says, on a
  //   page), above or below a wide thing and beside a tall one, the side it comes from first;
  // - a big area (a text area, a map) or a bare spot: a little short of the spot Spider will use;
  // - waiting for you ('ask'): the same, a little further back, so its waving legs stay off the thing.
  const standAt = (T, box, from, s, view, how, busy) => {
    const bw = box && box.w > 0 ? box.w : 0, bh = box && box.h > 0 ? box.h : 0, W = view.w, VH = view.h;
    if (!bw || !bh || (bw > 6 * s && bh > 4 * s)) {
      const dx = T.x - from.x, dy = T.y - from.y, d = Math.hypot(dx, dy) || 1, back = Math.min(d, (how === 'ask' ? 2.2 : 1.6) * s);
      return { x: T.x - (dx / d) * back, y: T.y - (dy / d) * back };
    }
    const gap = (how === 'ask' ? 1.5 : 1.05) * s, tail = 1.7 * s, legs = 1.1 * s;   // its head to the edge; room behind it for its body, beside it for its legs
    const wide = bw >= bh * 1.2;
    const opts = [
      { x: T.x, y: T.y - bh / 2 - gap, ux: 0, uy: 1, room: T.y - bh / 2 - gap - tail, near: from.y < T.y, along: wide },
      { x: T.x, y: T.y + bh / 2 + gap, ux: 0, uy: -1, room: VH - (T.y + bh / 2 + gap + tail), near: from.y >= T.y, along: wide },
      { x: T.x - bw / 2 - gap, y: T.y, ux: 1, uy: 0, room: T.x - bw / 2 - gap - tail, near: from.x < T.x, along: !wide },
      { x: T.x + bw / 2 + gap, y: T.y, ux: -1, uy: 0, room: W - (T.x + bw / 2 + gap + tail), near: from.x >= T.x, along: !wide },
    ];
    // its body: head, middle and abdomen (u points from it to the thing)
    const covers = (o) => !!busy && [0.45, 0, -0.8].some((k) => busy({ x: o.x + o.ux * k * s, y: o.y + o.uy * k * s }));
    const score = (o) => (o.room >= 0 ? 0 : 100 - Math.max(-99, o.room / s)) + (covers(o) ? 10 : 0) + (o.along ? 0 : 3) + (o.near ? 0 : 2);
    let pick = opts[0], best = Infinity;
    for (const o of opts) { const sc = score(o); if (sc < best) { best = sc; pick = o; } }
    return { x: clamp(pick.x, legs, Math.max(legs, W - legs)), y: clamp(pick.y, legs, Math.max(legs, VH - legs)) };
  };
  // A walk ahead (6.5.2) counts as the walk Spider then asks for when it ends this close to the same thing.
  const AHEAD_NEAR = 6;
  const HURRY_MS = 25;
  // 6.5.4: how it walks. Its feet stay where they are put: one group of four legs on the ground while the other
  // swings ahead (the way spiders walk), a stride longer and quicker as it speeds up, up to STRIDE_MOST body
  // lengths and STEPS_MOST strides a second; past that (a dash) its legs are drawn as a blur close to its body.
  // SWING: the share of a stride a foot is in the air.
  const STRIDE_MOST = 2.8, STRIDE_LEAST = 1.0, STEPS_MOST = 12, SWING = 0.42;
  const plantMost = (s) => STEPS_MOST * STRIDE_MOST * s;          // the fastest it walks with planted feet (px a second)
  const frac = (v) => v - Math.floor(v);
  // 6.5.4: a walk ahead keeping pace plans to take this share of the time Spider took before such a step
  // (a little under it, so that it is there as Spider is ready, more often than not).
  const GAP_SHARE = 0.9;
  const PACE_WAIT = 40;                 // keeping pace, Spider waits at most this for a walk (the tap brings it the rest of the way)
  // 6.5.4: hidden for a screenshot at most this long, even if Spider never says 'unhide' (a screenshot takes well under a second)
  const HIDE_MOST = 5000;
  // 6.5.4: asleep (the computer, or the browser froze its tab) longer than this between two of its 30-second checks:
  // that time is not counted as quiet ("Leaves a quiet page after" counts only time Spider could have spoken)
  const ASLEEP_MS = 150000;
  const lib = { SPEED, AHEAD_NEAR, HURRY_MS, PACE_WAIT, HIDE_MOST, ASLEEP_MS, GAP_SHARE, STRIDE_MOST, STEPS_MOST, SWING, plantMost, walkMs, longestWalk, strikeMs, standAt, turnMsOf, bez, bezDir, knee, LEGS, angDiff, easeInOut, clamp, leapsAt, leapMs, keyLabel };
  if (op === 'lib') return lib;
  if (typeof document === 'undefined' || !document.documentElement) return null;

  // Which of these listed things (dom.js ids) are wholly on the screen now? Only reads the page.
  if (op === 'inview') {
    const els = (globalThis.__spider && globalThis.__spider.els) || [];
    return (Array.isArray(a.ids) ? a.ids : []).filter((id) => {
      const el = els[id - 1];
      if (!el || !el.isConnected) return false;
      const r = el.getBoundingClientRect();
      return r.width >= 4 && r.height >= 4 && r.left >= 4 && r.top >= 4 && r.right <= window.innerWidth - 4 && r.bottom <= window.innerHeight - 4;
    });
  }

  // ------------------------------------------------------------ the spider on this page
  const V = 10;                                  // bump when an older copy on a page must be replaced
  let C = globalThis.__spiderCrawler;
  if (C && C.v !== V) { try { C.destroy(); } catch (e) { /* */ } C = null; }
  if (op === 'gone') { if (C) C.destroy(); return true; }
  if (op === 'where') return C ? C.where() : null;
  if (!C) {
    // 6.5.4: a page that loaded while Spider waits for you, is paused or thinks: it comes back, waiting with Spider
    if (op === 'here' && a.back) { C = build(); return C.cmd('back', a); }
    if (['leave', 'hide', 'unhide', 'state', 'opts', 'climb', 'oops', 'say', 'here'].includes(op)) return null;   // no spider here: nothing to tell
    C = build();
  }
  return C.cmd(op, a);

  function build() {
    const old = document.getElementById('spider-crawler-host');
    if (old) old.remove();
    const host = document.createElement('div');
    host.id = 'spider-crawler-host';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'all:initial !important;position:fixed !important;inset:0 !important;z-index:2147483645 !important;' +
      'pointer-events:none !important;display:block !important;contain:strict !important;visibility:visible !important;opacity:1 !important;';
    // 6.5.4: it lives in the browser's top layer (a popover), above everything a page can show: a pop-up (a modal
    // dialog), a page's own popover or a video in full screen cover any z-index, and used to hide it. A page that dims
    // what is behind its pop-ups (CSS ::backdrop) would dim the whole page behind the spider too: its own is never drawn.
    const guard = document.createElement('style');
    guard.textContent = '#spider-crawler-host::backdrop{display:none !important}';
    host.appendChild(guard);
    const POP = typeof host.showPopover === 'function';
    if (POP) host.popover = 'manual';
    const root = host.attachShadow({ mode: 'closed' });
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;display:block;';
    root.appendChild(cv);
    document.documentElement.appendChild(host);
    const ctx = cv.getContext('2d');
    try { if (POP) host.showPopover(); } catch (e) { /* the page's rules win: it stays a layer with the highest z-index */ }

    const S0 = 22;                                  // body size at 100%, in CSS pixels
    const K = {
      v: V, dpr: 1, w: 0, h: 0,
      o: { size: 1, look: 'living', silk: true, speed: 'normal', calm: false, color: '#4dabf7', state: 'browser' },
      pos: { x: 0, y: 0 }, heading: Math.PI / 2, want: null, vel: { x: 0, y: 0 },
      legs: LEGS.map((L) => ({ L, foot: { x: 0, y: 0 }, from: null, to: null, t: 0, dur: 0.1, lift: 0 })),
      path: null, resolve: null, enter: null, leaving: null, mode: 'rest', modeAt: 0, modeFor: 0, target: null,
      anchors: [], drop: null, ripples: [], webs: [], hidden: false, raf: 0, last: 0, drawn: 0, lastCmd: Date.now(),
      shake: 0, port: null, timer: 0, later: 0, idle: 0, walks: 0, gait: 0, phase: 0,
      air: 0, crouch: 0, say: null, tapKind: 'click', lean: 0, leaps: 0, asides: 0,
      // 6.5.4: what it did to stay on the screen (where() reports these, the Debug page shows them)
      fixes: { raised: 0, reattached: 0, back: 0, relined: 0, slept: 0, lost: 0, restored: 0, unhid: 0, drawErrors: 0 },
      ctxLost: false, drawErr: '', drawErrAt: 0, kickAt: 0, tick: Date.now(), hideT: 0, lineAt: 0,
      uid: Math.random().toString(36).slice(2, 10),                         // (this spider, not the next page's: its mends are its own)
    };
    const S = () => S0 * clamp(Number(K.o.size) || 1, 0.4, 3);
    const scroll = () => ({ x: window.scrollX || 0, y: window.scrollY || 0 });
    const toPage = (p) => { const s = scroll(); return { x: p.x + s.x, y: p.y + s.y }; };
    const toView = (p) => { const s = scroll(); return { x: p.x - s.x, y: p.y - s.y }; };
    // body frame (x forward, y right, in units of S) -> screen pixels
    const bodyPt = (bx, by, at = K.pos, hd = K.heading) => {
      const s = S(), c = Math.cos(hd), sn = Math.sin(hd);
      return { x: at.x + (bx * c - by * sn) * s, y: at.y + (bx * sn + by * c) * s };
    };
    const inView = (p, m = 0) => p.x > -m && p.y > -m && p.x < K.w + m && p.y < K.h + m;

    function resize() {
      K.dpr = Math.min(2, window.devicePixelRatio || 1);
      K.w = window.innerWidth; K.h = window.innerHeight;
      cv.width = Math.max(1, Math.round(K.w * K.dpr)); cv.height = Math.max(1, Math.round(K.h * K.dpr));
      if (K.legs[0].foot.x || K.legs[0].foot.y) {                             // keep it on the screen
        const p = { x: clamp(K.pos.x, 20, Math.max(20, K.w - 20)), y: clamp(K.pos.y, 20, Math.max(20, K.h - 20)) };
        if (p.x !== K.pos.x || p.y !== K.pos.y) { K.pos = p; plantFeet(); }
      }
      kick();
    }
    const onScroll = () => kick();
    // 6.5.4: back on the page if the page took it away, and above whatever the page put in the top layer after it.
    // (Spider's own card and numbered boxes, also on top, are not the page's: it does not climb over them.)
    function onTop() {
      try {
        if (!host.isConnected) { (document.documentElement || document.body).appendChild(host); K.fixes.reattached++; }
        if (!POP) return;
        if (!host.matches(':popover-open')) { host.showPopover(); return; }
        if (document.querySelector(':modal, :fullscreen, :popover-open:not([id^="spider-"])')) { host.hidePopover(); host.showPopover(); K.fixes.raised++; }
      } catch (e) { /* the page's rules win: it stays as it is */ }
    }
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });

    function plantFeet() {
      for (const g of K.legs) { g.foot = bodyPt(g.L.home.x, g.L.home.y); g.to = null; g.from = null; g.lift = 0; }
    }
    function setMode(m, ms = 0) { K.mode = m; K.modeAt = performance.now(); K.modeFor = ms; kick(); }
    function settle(r) { if (K.resolve) { const f = K.resolve; K.resolve = null; f(r); } }
    function cancelLater() { clearTimeout(K.later); K.later = 0; }

    function spawn(at) {
      resize();
      const s = S();
      cancelLater();
      K.leaving = null;
      const onScreen = at && at.x > 0 && at.y > 0 && at.x < K.w && at.y < K.h;
      if (onScreen && !at.drop) {                                         // the same task on a new page: it carries on from there
        K.pos = { x: at.x, y: at.y };
        K.heading = typeof at.h === 'number' ? at.h : -Math.PI / 2;
        plantFeet();
        K.enter = K.o.calm ? null : { t0: performance.now(), dur: 200 };
      } else {                                                            // a new task, or a new page after it climbed out: it drops in on a thread
        K.heading = Math.PI / 2;
        let p = null;
        if (onScreen) {                                                   // where it climbed out, unless a link, button or box is there now
          const q = { x: clamp(at.x, 40, Math.max(40, K.w - 40)), y: clamp(at.y, 60, Math.max(60, K.h - 60)) };
          p = spotClear(q, Math.PI / 2, false) ? q : (clearNear(q, false) || q);
        } else {                                                          // a spot with nothing under it: no link, button, box or (if it can) text
          const spots = [[0.8, 0.24], [0.88, 0.42], [0.7, 0.16], [0.9, 0.64], [0.6, 0.3], [0.88, 0.86], [0.12, 0.84], [0.4, 0.2]]
            .map(([fx, fy]) => ({ x: clamp(K.w * fx, 70, Math.max(70, K.w - 70)), y: clamp(K.h * fy, 80, Math.max(80, K.h - 80)) }));
          p = spots.find((q) => spotClear(q, Math.PI / 2, true)) || spots.find((q) => spotClear(q, Math.PI / 2, false)) || spots[0];
        }
        K.pos = p;
        plantFeet();
        K.drop = toPage({ x: K.pos.x, y: -8 });                            // where its first thread is tied
        if (!K.o.calm) K.enter = { t0: performance.now(), dur: 520, from: -3 * s, to: K.pos.y };
      }
      setMode('rest');
    }

    // ---------------- walking
    function walkTo(tx, ty, how, box, el, ahead, gap) {
      const s = S();
      settle({ ok: false, interrupted: true });
      if (!ahead) K.ahead = null;                                           // (any other walk ends a walk ahead's claim)
      cancelLater();
      if (K.enter) { K.enter = null; plantFeet(); }                           // still dropping in: land now
      if (!inView(K.pos, 2 * s)) { K.pos = { x: clamp(K.pos.x, 10, K.w - 10), y: clamp(K.pos.y, 10, K.h - 10) }; plantFeet(); }
      if (!inView({ x: tx, y: ty })) {                                       // not on the screen: it goes to the edge nearest to it
        const m = 1.5 * s;
        tx = clamp(tx, m, Math.max(m, K.w - m)); ty = clamp(ty, m, Math.max(m, K.h - m));
        if (how !== 'ask') how = 'hover';                                    // (no silk tied to a spot that is not the thing)
        box = null;
      }
      const T = { x: tx, y: ty }, aside = how === 'aside';
      const end = aside ? { x: T.x, y: T.y } : standAt(T, box, K.pos, s, { w: K.w, h: K.h }, how, busyFor(el));
      const d = dist(K.pos, end);
      const ang = d > 2 ? Math.atan2(end.y - K.pos.y, end.x - K.pos.x) : Math.atan2(T.y - K.pos.y, T.x - K.pos.x);
      const turn = angDiff(K.heading, ang);
      if (!aside) K.target = { x: T.x, y: T.y, how, face: T, page: toPage(T) };   // stepping aside: it still looks at what it finished
      K.walks++;
      if (K.o.calm || document.hidden) {                                    // Less motion (or nobody can see this tab): it is simply there
        K.pos = end; if (!aside) K.heading = Math.atan2(T.y - end.y, T.x - end.x) || K.heading; plantFeet();
        arrive(how); draw(performance.now());
        return Promise.resolve({ ok: true, ms: 0, calm: !!K.o.calm, hidden: !!document.hidden });
      }
      const leap = !aside && K.o.leap !== false && d > leapsAt(s, { w: K.w, h: K.h });   // far away: it jumps
      const sp = ahead && K.o.speed === 'pace' ? 'normal' : K.o.speed;     // (keeping pace, it walks ahead at the normal speed)
      let ms = leap ? leapMs(d, sp) : walkMs(d, sp, turn);
      let turnMs = leap ? 0 : turnMsOf(turn, sp);
      // 6.5.4: keeping pace, a walk ahead takes about as long as Spider took the last times before such a step, so it
      // arrives as Spider is ready, in one even walk (it used to set off at the normal speed and dash the rest at the end).
      // Never slower than the normal speed, never quicker than its dart.
      let timed = 0;
      if (ahead && K.o.speed === 'pace' && gap > 0) {
        const lo = leap ? leapMs(d, 'pace') : walkMs(d, 'pace', turn);
        const want = Math.round(clamp(gap * GAP_SHARE, lo, ms));
        if (want < ms) { turnMs = Math.round(turnMs * want / Math.max(1, ms)); ms = want; }
        timed = ms;
      }
      const ux = (end.x - K.pos.x) / (d || 1), uy = (end.y - K.pos.y) / (d || 1);
      const bend = leap ? 0 : (Math.random() * 2 - 1) * Math.min(0.2 * d, 70);   // spiders don't walk on rails (but leap straight)
      const p0 = { x: K.pos.x, y: K.pos.y };
      const pts = [p0, { x: p0.x + ux * d / 3 - uy * bend, y: p0.y + uy * d / 3 + ux * bend },
        { x: end.x - ux * d / 3 - uy * bend * 0.5, y: end.y - uy * d / 3 + ux * bend * 0.5 }, end];
      if (leap) K.leaps++;
      if (aside) K.asides++;
      K.path = { pts, t0: performance.now(), turnMs, moveMs: Math.max(0, ms - turnMs), ang, startHeading: K.heading, d, how, leap, ahead: !!ahead, timed };
      setMode(leap ? 'leap' : 'walk');
      return new Promise((res) => {
        K.resolve = res;
        clearTimeout(K.timer);
        K.timer = setTimeout(() => { if (K.path && K.path.pts === pts) finishWalk(); }, ms + 15);   // on time even if no frame is drawn
      });
    }
    // 6.5.2: Spider is ready and waits for this walk (keeping pace): cover the rest within ms, from where it is now.
    function hurry(ms) {
      const P = K.path;
      if (!P) return 0;
      const now = performance.now(), el = now - P.t0;
      const turning = !P.leap && el < P.turnMs;
      const u = P.moveMs > 0 ? clamp((el - (P.leap ? 0 : P.turnMs)) / P.moveMs, 0, 1) : 1;
      const rest = (turning ? P.turnMs - el : 0) + (1 - u) * P.moveMs;
      if (rest <= ms) return rest;                                        // (6.5.4: what it had left: more than ms is a dash)
      const m2 = ms / Math.max(0.02, 1 - u);
      if (!P.leap) P.turnMs = 0;                                          // (a turn still going finishes as it walks)
      P.t0 = now - u * m2; P.moveMs = m2;
      clearTimeout(K.timer);
      K.timer = setTimeout(() => { if (K.path === P) finishWalk(); }, ms + 15);
      return rest;
    }
    // 6.5.4: keeping pace, Spider may act while the spider is on its last steps there: those first (within HURRY_MS:
    // nobody waits for them), then fn (its tap, stomp or typing). It used to jump the rest of the way.
    function thenThere(fn) {
      const P = K.path;
      if (!P || P.drag || K.o.calm || document.hidden) { if (P) finishWalk(); return fn(); }
      const left = hurry(HURRY_MS);
      if (!(left > 1)) { finishWalk(); return fn(); }
      return new Promise((res) => setTimeout(() => {
        if (K.path === P) finishWalk();
        res(K.path ? true : fn());                                          // (already walking on to the next thing: that goes on)
      }, Math.min(left, HURRY_MS) + 4));
    }
    function finishWalk() {
      if (!K.path) return;
      const P = K.path;
      K.pos = { x: P.pts[3].x, y: P.pts[3].y };
      if (P.turnMs && P.d <= 3) K.heading = P.ang;
      K.path = null; K.vel = { x: 0, y: 0 }; K.air = 0; K.crouch = 0;
      if (P.leap) ripple(toPage(K.pos), 'land', 380);
      else if (P.d > 0.8 * S() && !P.drag && !K.o.calm) { K.settle = { t0: performance.now(), dur: 170 }; kick(); }   // (6.5.4)
      arrive(P.how || (K.target ? K.target.how : ''), P.ahead);
      settle({ ok: true, ms: Math.round(performance.now() - P.t0), leap: !!P.leap });
    }
    function arrive(how, ahead) {
      const t = K.target, f = t ? (how === 'aside' ? toView(t.page) : t.face) : null;   // (stepped aside: the thing may have scrolled since)
      if (f) K.want = Math.atan2(f.y - K.pos.y, f.x - K.pos.x);
      // its silk is tied to what Spider uses; arriving ahead, it waits until Spider really does (the next go)
      if (t && !ahead && !['ask', 'hover', 'aside'].includes(how) && K.o.silk !== false) anchor(t.page);
      setMode(how === 'ask' ? 'ask' : 'rest');
    }
    function anchor(p) {
      const last = K.anchors[K.anchors.length - 1];
      if (last && Math.hypot(last.x - p.x, last.y - p.y) < 6) { last.at = Date.now(); return; }
      K.anchors.push({ x: p.x, y: p.y, at: Date.now() });
      if (K.anchors.length > 30) K.anchors.shift();
    }
    function ripple(p, kind, ms) { if (!K.o.calm) { K.ripples.push({ x: p.x, y: p.y, kind, t0: performance.now(), dur: ms }); kick(); } }

    // Is another link, button or box under this point (not the thing itself)? Only reads the page.
    const CONTROL = 'a[href],button,input,select,textarea,label,summary,[role=button],[role=link],[role=checkbox],[role=radio],' +
      '[role=tab],[role=menuitem],[role=option],[role=switch],[contenteditable=""],[contenteditable="true"]';
    function busyFor(el) {
      return (p) => {
        try {
          if (p.x < 0 || p.y < 0 || p.x >= K.w || p.y >= K.h) return false;
          const hit = document.elementFromPoint(p.x, p.y);
          if (!hit || hit === document.body || hit === document.documentElement) return false;
          if (el && (hit === el || el.contains(hit) || hit.contains(el))) return false;
          return !!(hit.closest && hit.closest(CONTROL));
        } catch (e) { return false; }
      };
    }
    // Is anything worth seeing under this point: a link, button or box, or (strict) text or a picture? Only reads the page.
    const MEDIA = 'img,svg,video,canvas,picture,iframe';
    function seen(p, strict) {
      try {
        if (p.x < 0 || p.y < 0 || p.x >= K.w || p.y >= K.h) return true;     // off the screen: not a place to stand
        const hit = document.elementFromPoint(p.x, p.y);
        if (!hit || hit === document.body || hit === document.documentElement) return false;
        if (hit.closest && hit.closest(CONTROL)) return true;
        if (!strict) return false;
        if (hit.closest && hit.closest(MEDIA)) return true;
        for (const n of hit.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) return true;
        return false;
      } catch (e) { return false; }
    }
    // Its body and where its feet go, standing at p facing hd: does it cover nothing?
    // (its body, then where its eight feet stand: LEGS' home spots)
    const FOOTPRINT = [[0, 0], [0.6, 0], [-0.9, 0], [-1.4, 0]].concat(LEGS.map((L) => [L.home.x, L.home.y]));
    function spotClear(p, hd, strict) {
      const s = S(), c = Math.cos(hd), sn = Math.sin(hd);
      return FOOTPRINT.every(([bx, by]) => !seen({ x: p.x + (bx * c - by * sn) * s, y: p.y + (bx * sn + by * c) * s }, strict));
    }
    // The nearest spot around p where it covers nothing (null: there is none close by), facing
    // `face` once it is there (or the way it walked).
    function clearNear(p, strict, face) {
      const s = S();
      for (const r of [2.4, 3.6, 5, 6.6, 8.5]) {
        for (let k = 0; k < 12; k++) {
          const an = (k / 12) * TAU + 0.3, q = { x: p.x + Math.cos(an) * r * s, y: p.y + Math.sin(an) * r * s };
          if (q.x < 1.6 * s || q.y < 1.6 * s || q.x > K.w - 1.6 * s || q.y > K.h - 1.6 * s) continue;
          const hd = face ? Math.atan2(face.y - q.y, face.x - q.x) : Math.atan2(q.y - p.y, q.x - p.x);
          if (spotClear(q, hd, strict)) return q;
        }
      }
      return null;
    }
    function say(text, ms) {
      const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 26);
      K.say = t ? { text: t, t0: performance.now(), dur: clamp(Number(ms) || 1500, 400, 6000) } : null;
      clearTimeout(K.sayT);
      if (K.say) K.sayT = setTimeout(() => kick(), K.say.dur + 30);       // drawn once more when it is gone
      kick();
    }
    function elOf(id) {
      const el = id && globalThis.__spider && globalThis.__spider.els && globalThis.__spider.els[id - 1];
      return el && el.isConnected ? el : null;
    }
    // the box of an element Spider listed (dom.js keeps that list in this same private world)
    function boxOf(id) {
      try {
        const el = globalThis.__spider && globalThis.__spider.els && globalThis.__spider.els[id - 1];
        if (!el || !el.isConnected) return null;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return null;
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
      } catch (e) { return null; }
    }

    // ---------------- commands from the engine
    function cmd(o, x) {
      K.lastCmd = Date.now();
      if (x.o) Object.assign(K.o, x.o);
      if (o !== 'hide' && o !== 'here') onTop();
      if (!K.w || K.leaving) { if (['state', 'opts', 'leave', 'hide', 'unhide', 'climb', 'oops', 'say', 'here'].includes(o)) return where(); spawn(x.at); }
      switch (o) {
        case 'here': return where();                                        // Spider is still there (6.5.4: it says so while a task runs)
        case 'back': {                                                      // (6.5.4) back on a page that loaded meanwhile: as Spider is now
          const st = K.o.state;
          if (st === 'waiting') setMode('ask'); else if (st === 'paused') setMode('paused'); else if (st === 'thinking') setMode('think');
          return Object.assign(where(), { back: true });
        }
        case 'show': kick(); return where();
        case 'opts': kick(); return where();
        case 'look':                                                        // Spider is reading the page
          cancelLater();
          if (K.mode !== 'walk') setMode('scan', K.o.calm ? 0 : 1500);
          return where();
        case 'go': {
          let tx = Number(x.x), ty = Number(x.y), box = x.box || null;
          if (x.id && (!Number.isFinite(tx) || !Number.isFinite(ty) || x.how === 'ask')) {
            const b = boxOf(x.id);
            if (b) { tx = b.x; ty = b.y; box = b; }
          }
          if (!Number.isFinite(tx) || !Number.isFinite(ty)) return where();
          const how = x.how || 'click';
          // 6.5.2: Spider knows what it uses next (a plan, or a saved task), so the spider sets off now, while
          // the page settles. Nobody waits for this walk. A walk Spider waits for is never cut short for it.
          if (x.ahead) {
            const was = K.ahead;
            if (was && was.how === how && Math.hypot(was.x - tx, was.y - ty) <= AHEAD_NEAR && !(was.done && !was.done.ok)) return Object.assign(where(), { ahead: true, same: true });   // (already going there)
            const mine = K.ahead && !K.ahead.done;                          // (its own earlier walk ahead may be replaced)
            if ((K.resolve && !mine) || K.o.calm || document.hidden) return Object.assign(where(), { ahead: false });
            const A = { x: tx, y: ty, how, t0: performance.now(), done: null };
            K.ahead = A;
            A.p = walkTo(tx, ty, how, box, elOf(x.id), true, Number(x.gap) || 0).then((r) => { A.done = r || { ok: false }; return A.done; });
            return Object.assign(where(), { ahead: true });
          }
          // Spider now sends it to the thing it walked ahead to: it carries on, or it is there already
          const A = K.ahead;
          K.ahead = null;
          if (A && A.how === how && Math.hypot(A.x - tx, A.y - ty) <= AHEAD_NEAR && performance.now() - A.t0 < 20000 && !(A.done && !A.done.ok)) {
            const t0 = performance.now();
            const tie = () => { if (!['ask', 'hover', 'aside'].includes(how) && K.o.silk !== false && K.target) anchor(K.target.page); };
            if (A.done) { tie(); return Object.assign(where(), { ok: true, ms: 0, ahead: true, walkedMs: A.done.ms || 0 }); }
            if (K.path && K.path.ahead) {
              if (K.o.speed === 'pace') { const left = hurry(HURRY_MS); tie(); return Object.assign(where(), { ok: true, ms: 0, ahead: true, pace: true, left: Math.round(left) }); }   // keeping pace: no wait
              return A.p.then((r) => {
                if (!r || !r.ok) return walkTo(tx, ty, how, box, elOf(x.id)).then((r2) => Object.assign(where(), r2));   // (cut short: walk now)
                tie();
                return Object.assign(where(), { ok: true, ms: Math.max(1, Math.round(performance.now() - t0)), ahead: true, walkedMs: r.ms || 0 });
              });
            }
          }
          const walk = walkTo(tx, ty, how, box, elOf(x.id)).then((r) => Object.assign(where(), r));
          if (K.o.speed !== 'pace' || !K.path) return walk;
          // keeping pace (6.5.2): Spider goes on after PACE_WAIT at most; the tap (or typing) that follows brings it there
          const t0 = performance.now();
          return Promise.race([walk, new Promise((res) => setTimeout(() => res(Object.assign(where(), { ok: true, ms: Math.round(performance.now() - t0), pace: true })), PACE_WAIT))]);
        }
        case 'tap': {                                                       // resolves when its leg strikes: Spider clicks then
          const b = x.x == null && x.id ? boxOf(x.id) : null;
          const p = b ? { x: b.x, y: b.y } : { x: Number(x.x) || 0, y: Number(x.y) || 0 };
          cancelLater();
          return thenThere(() => {                                          // (keeping pace, it may still be on its way: its last steps first, 6.5.4)
            K.target = { x: p.x, y: p.y, how: 'click', face: p, page: toPage(p) };
            K.tapKind = x.kind === 'double' || x.kind === 'right' ? x.kind : 'click';   // a double-click: both legs twice; a right-click: one leg, held
            const fa = Math.atan2(p.y - K.pos.y, p.x - K.pos.x), off = angDiff(K.heading, fa), near = Math.hypot(p.x - K.pos.x, p.y - K.pos.y) < 4;
            if (K.o.calm || document.hidden) { if (!near) K.heading = fa; setMode('tap', 0); return true; }
            const dur = speedOf(K.o.speed).tap * (K.tapKind === 'double' ? 1.3 : 1);
            setMode('tap', dur);
            // 6.5.4: not facing it yet (keeping pace, it may have just got there): it turns to it before its leg strikes
            K.want = null;
            K.spin = !near && Math.abs(off) > 0.08 ? { from: K.heading, to: K.heading + off, t0: performance.now(), dur: Math.max(16, strikeMs(K.o.speed) * 0.85) } : null;
            return new Promise((res) => setTimeout(() => {
              ripple(toPage(p), K.tapKind === 'right' ? 'right' : 'tap', 520);
              if (K.tapKind === 'double') setTimeout(() => ripple(toPage(p), 'tap', 420), Math.round(dur * 0.34));
              res(true);
            }, strikeMs(K.o.speed)));
          });
        }
        case 'key': {                                                       // a stomp, with the key's name: resolves when its legs land
          cancelLater();
          const label = keyLabel(x.key);
          if (label) say(label, 1400);
          return thenThere(() => {                                          // (its last steps first, 6.5.4)
            if (K.o.calm || document.hidden) { setMode('stomp', 0); return true; }
            setMode('stomp', speedOf(K.o.speed).tap);
            return new Promise((res) => setTimeout(() => { ripple(toPage(bodyPt(1.15, 0)), 'land', 420); res(true); }, strikeMs(K.o.speed)));
          });
        }
        case 'feel': {                                                      // Spider points at it (hover): its front legs reach over it
          cancelLater();
          const p = { x: Number(x.x) || 0, y: Number(x.y) || 0 };
          K.target = { x: p.x, y: p.y, how: 'hover', face: p, page: toPage(p) };
          setMode('feel', K.o.calm ? 0 : 750);
          return true;
        }
        case 'wait': cancelLater(); setMode('wait', clamp(Number(x.ms) || 1000, 200, 3600000)); return true;   // a ring fills while Spider waits
        case 'say': say(x.text, x.ms); return where();
        case 'oops':                                                        // a step did not work: it flinches
          cancelLater();
          K.shake = performance.now();
          setMode('oops', 900);
          return true;
        case 'climb': {                                                     // Spider is about to open another page: it climbs out (and drops onto the next one)
          const w = Object.assign(where(), { on: true, drop: true });
          if (K.o.calm || document.hidden) { destroy(); return w; }
          leave(false, 520);
          return new Promise((res) => setTimeout(() => res(w), 540));
        }
        case 'type': {
          cancelLater();
          const typed = () => {
            if (x.x != null) { const p = { x: Number(x.x) || 0, y: Number(x.y) || 0 }; K.target = { x: p.x, y: p.y, how: 'type', face: p, page: toPage(p) }; }
            setMode('type', K.o.calm ? 0 : clamp(260 + (Number(x.n) || 4) * 28, 320, 1100));
            if (K.target) for (let k = 0; k < 4; k++) setTimeout(() => ripple(K.target.page, 'type', 240), 60 + k * 120);
            return true;
          };
          const r = thenThere(typed);                                       // (its last steps first, 6.5.4; Spider types meanwhile)
          return r instanceof Promise ? true : r;
        }
        case 'drag': {                                                      // it rides along with what Spider drags
          cancelLater();
          const p1 = { x: Number(x.x) || 0, y: Number(x.y) || 0 }, p2 = { x: Number(x.x2) || 0, y: Number(x.y2) || 0 };
          const e = { x: K.pos.x + (p2.x - p1.x), y: K.pos.y + (p2.y - p1.y) };
          K.target = { x: p2.x, y: p2.y, how: 'drag', face: p2, page: toPage(p2) };
          if (K.o.calm) { K.pos = e; plantFeet(); draw(performance.now()); return true; }
          const d = dist(p1, p2) || 1, ux = (p2.x - p1.x) / d, uy = (p2.y - p1.y) / d, s0 = { x: K.pos.x, y: K.pos.y };
          K.path = { pts: [s0, { x: s0.x + ux * d / 3, y: s0.y + uy * d / 3 }, { x: e.x - ux * d / 3, y: e.y - uy * d / 3 }, e],
            t0: performance.now(), turnMs: 0, moveMs: clamp(Number(x.ms) || 300, 120, 2000), ang: K.heading, startHeading: K.heading, d, drag: true };
          setMode('walk');
          clearTimeout(K.timer);
          K.timer = setTimeout(() => finishWalk(), K.path.moveMs + 15);
          return true;
        }
        case 'scroll':                                                      // it holds on while the page moves under it, leaning against it
          cancelLater();
          K.lean = x.dir === 'up' ? -1 : (x.dir === 'down' ? 1 : 0);
          setMode('brace', K.o.calm ? 0 : 420);
          return true;
        case 'state': {
          const st = K.o.state;
          const away = { python: '🐍 Python', desktop: '🖥 Desktop', tools: '🧰 Tools', research: '🔎 Research' }[st];
          if (away) say(away, 2600);                                       // Spider works off this page for a moment: where
          if (['thinking', 'browser', 'desktop', 'python', 'tools', 'research', 'loop', 'waiting', 'paused'].includes(st)) cancelLater();
          if (st === 'waiting') { if (K.mode !== 'walk' && K.mode !== 'ask') setMode('ask'); }
          else if (st === 'paused') setMode('paused');
          else if (st === 'thinking') {                                    // (a move still running finishes first, then it thinks: update())
            const timed = ['scan', 'tap', 'type', 'brace', 'stomp', 'feel', 'oops', 'wait'].includes(K.mode);
            if (['rest', 'paused', 'ask'].includes(K.mode) || (timed && !K.path && K.modeFor === 0)) setMode('think');
          }
          else if (st === 'done') done();
          else if (st === 'error') { K.shake = performance.now(); setMode('hurt', 700); cancelLater(); K.later = setTimeout(() => leave(false), 2200); }
          else if (st === 'idle') leave(false);
          else if (K.mode === 'paused' || K.mode === 'think' || K.mode === 'ask') setMode('rest');
          kick();
          return true;
        }
        case 'hide':                                                        // gone from the screen before Spider takes a screenshot
          K.hidden = true; cv.style.visibility = 'hidden';
          clearTimeout(K.hideT);                                            // 6.5.4: never hidden for long, even if 'unhide' never comes
          K.hideT = setTimeout(() => { if (K.hidden) { K.hidden = false; cv.style.visibility = 'visible'; K.fixes.unhid++; kick(); } }, HIDE_MOST);
          return new Promise((res) => { let n = 0; const f = () => (++n >= 2 ? res(where()) : requestAnimationFrame(f)); requestAnimationFrame(f); setTimeout(() => res(where()), 150); });
        case 'unhide': clearTimeout(K.hideT); K.hidden = false; cv.style.visibility = 'visible'; kick(); return true;
        case 'leave': leave(!!x.quick); return true;
        default: return where();
      }
    }
    function done() {
      cancelLater();
      if (K.o.calm) { leave(false); return; }
      const party = () => {
        cancelLater(); clearTimeout(K.safety);
        setMode('happy', 900);
        K.webs.push({ ...toPage(K.pos), t0: performance.now(), r: 2.6 * S() });
        K.later = setTimeout(() => leave(false), 1800);
      };
      // Standing on what the page shows now (often the result)? It steps off it first, so you can read it.
      const face = K.target ? toView(K.target.page) : null;               // it still looks at what it finished
      const spot = K.o.aside !== false && !K.path && !K.hidden && !spotClear(K.pos, K.heading, true) ? clearNear(K.pos, true, face) : null;
      if (!spot) { party(); return; }
      walkTo(spot.x, spot.y, 'aside', null, null).then((r) => {
        if (!r || !r.ok) { if (!K.leaving) leave(false); return; }
        const t0 = performance.now();                                     // it turns to look at its work, then celebrates
        const turned = () => { if (K.want == null || performance.now() - t0 > 700) party(); else K.later = setTimeout(turned, 40); };
        turned();
      });
      clearTimeout(K.safety);
      K.safety = setTimeout(() => leave(false), longestWalk(K.o.speed) + 3200);   // never left behind
    }
    function leave(quick, dur) {
      if (K.leaving) return;
      K.ahead = null;
      settle({ ok: false, leaving: true });
      cancelLater();
      if (K.o.calm || quick || !K.w || document.hidden) { destroy(); return; }   // (6.5.4: nobody can see its tab: it goes at once)
      K.path = null; K.enter = null; K.air = 0;
      K.leaving = { t0: performance.now(), dur: dur || 650, y0: K.pos.y, top: -4 * S(), x: K.pos.x };
      setMode('leave');
      // 6.5.4: its climb always ends, even if no frame is drawn (its tab went out of sight on the way up)
      clearTimeout(K.timer);
      K.timer = setTimeout(() => { if (globalThis.__spiderCrawler === K) destroy(); }, K.leaving.dur + 400);
    }
    function where() {
      return { x: Math.round(K.pos.x), y: Math.round(K.pos.y), h: Math.round(K.heading * 1000) / 1000, mode: K.mode,
        on: !K.leaving, walks: K.walks, leaps: K.leaps, asides: K.asides, hidden: K.hidden,
        say: K.say && performance.now() - K.say.t0 < K.say.dur ? K.say.text : '',
        badge: K.o && K.o.badge && K.o.badge.n ? K.o.badge.n : 0,             // a swarm worker's number (6.0)
        ...seenNow(), top: POP && host.isConnected && host.matches(':popover-open'), line: !!K.port,
        drawnAgo: K.drawn ? Math.round(performance.now() - K.drawn) : -1, fixes: Object.assign({}, K.fixes), uid: K.uid,
        size: Math.round(S()), calm: !!K.o.calm, speed: K.o.speed, state: K.o.state, bubble: K.bubble ? Object.assign({}, K.bubble) : null };
    }
    // 6.5.4: moving, resting, hidden (for a screenshot), in a tab you are not looking at, leaving, or broken (a real
    // failure to draw, with why). Lets the Debug page and the lab tell an unexplained disappearance from a normal one.
    const WAITING = { think: 'Spider is thinking (the AI is working)', ask: 'Spider waits for you', wait: 'Spider waits for the page' };
    const MOVE_WORD = { tap: 'a tap', type: 'typing', scan: 'reading the page', brace: 'holding on while the page scrolls', happy: 'done: a little dance',
      hurt: 'a step failed', stomp: 'a key press', feel: 'pointing at something', oops: 'a flinch', leave: 'climbing away' };
    function seenNow() {
      const now = performance.now();
      if (K.leaving) return { seen: 'leaving', why: 'it climbs away on its thread' };
      if (!host.isConnected) return { seen: 'broken', why: 'the page took its layer away' };
      if (K.ctxLost) return { seen: 'broken', why: 'the browser lost its drawing surface (it comes back by itself)' };
      if (K.drawErr && now - K.drawErrAt < 5000) return { seen: 'broken', why: 'drawing failed: ' + K.drawErr };
      if (!K.w || !K.h) return { seen: 'broken', why: 'the page has no size' };
      if (K.hidden) return { seen: 'hidden', why: 'for a moment, while Spider takes a screenshot' };
      if (document.hidden) return { seen: 'background', why: 'its tab is not on the screen now' };
      if (K.raf && K.kickAt && now - K.kickAt > 1500) return { seen: 'broken', why: 'no frame drawn for ' + Math.round((now - K.kickAt) / 100) / 10 + ' s while it should move' };
      if (K.path || K.enter) return { seen: 'moving', why: K.path && K.path.leap ? 'a leap' : (K.enter ? 'arriving on the page' : 'a walk') };
      const loop = WAITING[K.mode];
      if (loop && (animating() || K.o.calm)) return { seen: 'waiting', why: loop };  // (a quiet loop, not a move; 6.5.4: with less motion it still waits, standing still)
      if (animating()) return { seen: 'moving', why: MOVE_WORD[K.mode] || K.mode };
      return { seen: 'resting', why: K.mode === 'paused' ? 'Spider is paused' : 'standing still' };
    }
    function destroy() {
      cancelAnimationFrame(K.raf); clearTimeout(K.timer); clearTimeout(K.sayT); clearTimeout(K.safety); cancelLater(); clearInterval(K.idle); clearTimeout(K.hideT);
      settle({ ok: false, gone: true });
      window.removeEventListener('resize', resize, { passive: true });
      window.removeEventListener('scroll', onScroll, { passive: true, capture: true });
      for (const [t, e, f] of watch) t.removeEventListener(e, f, true);
      try { if (K.port) { const p = K.port; K.port = null; p.disconnect(); } } catch (e) { /* */ }
      try { host.remove(); } catch (e) { /* */ }
      if (globalThis.__spiderCrawler === K) delete globalThis.__spiderCrawler;
    }

    // ---------------- every frame
    function animating() {
      if (K.hidden) return false;
      if (K.path || K.enter || K.leaving || K.ripples.length || K.webs.length) return true;
      if (K.o.calm) return false;
      if (K.legs.some((g) => g.to)) return true;
      if (K.want != null && Math.abs(angDiff(K.heading, K.want)) > 0.01) return true;
      const busy = ['tap', 'type', 'scan', 'brace', 'happy', 'hurt', 'stomp', 'feel', 'oops', 'wait'].includes(K.mode) && performance.now() - K.modeAt < K.modeFor;
      return busy || K.mode === 'think' || K.mode === 'ask';
    }
    function kick() { if (!K.raf && !K.hidden) { K.kickAt = performance.now(); K.raf = requestAnimationFrame(frame); } }
    function frame() {
      const now = performance.now();                                        // one clock for walks, timers and frames
      K.raf = 0;
      const slow = (K.mode === 'think' || K.mode === 'ask' || K.mode === 'wait') && !K.path && !K.legs.some((g) => g.to) && !K.ripples.length && !K.webs.length;
      if (slow && now - K.drawn < 45) { K.raf = requestAnimationFrame(frame); return; }   // ~20 frames a second while it waits
      const dt = Math.min(0.05, Math.max(0.001, (now - (K.last || now - 16)) / 1000));
      K.last = now;
      try {
        update(now, dt);
        if (globalThis.__spiderCrawler !== K) return;                         // it just left
        if (!host.isConnected) onTop();                                    // (the page took its layer away: back on the page)
        draw(now);
        K.drawn = now;
      } catch (e) { K.fixes.drawErrors++; K.drawErr = String((e && e.message) || e).slice(0, 80); K.drawErrAt = now; }
      if (animating()) { K.kickAt = now; K.raf = requestAnimationFrame(frame); }
      else K.last = 0;
    }

    function update(now, dt) {
      const s = S();
      const prev = { x: K.pos.x, y: K.pos.y }, prevH = K.heading;
      if (K.enter) {
        const E = K.enter, u = clamp((now - E.t0) / E.dur, 0, 1);
        if (E.from != null) { K.pos.y = lerp(E.from, E.to, easeOut(u)); plantFeet(); }
        if (u >= 1) { K.enter = null; if (E.from != null) ripple(toPage(K.pos), 'land', 380); }
      } else if (K.leaving) {
        const L = K.leaving, u = clamp((now - L.t0) / L.dur, 0, 1);
        K.pos.y = lerp(L.y0, L.top, easeIn(u));
        plantFeet();
        if (u >= 1) { destroy(); return; }
      } else if (K.path && K.path.leap) {                                    // a leap: crouch and turn, fly, land
        const P = K.path, u = P.moveMs > 0 ? clamp((now - P.t0) / P.moveMs, 0, 1) : 1, crouch = 0.18, land = 0.86;
        K.heading = P.startHeading + angDiff(P.startHeading, P.ang) * easeInOut(u / crouch);
        const f = clamp((u - crouch) / (land - crouch), 0, 1);
        K.pos = bez(P.pts, easeInOut(f));
        K.air = Math.sin(Math.PI * f) * Math.min(1.7 * s, 0.16 * P.d);
        K.crouch = u < crouch ? Math.sin(Math.PI * u / crouch) : (u > land ? Math.sin(Math.PI * (u - land) / (1 - land)) : 0);
        if (u >= 1) finishWalk();
      } else if (K.path) {
        const P = K.path, el = now - P.t0;
        if (el < P.turnMs) {                                                  // a big turn happens on the spot
          K.heading = P.startHeading + angDiff(P.startHeading, P.ang) * easeInOut(el / P.turnMs);
        } else {
          const u = P.moveMs > 0 ? clamp((el - P.turnMs) / P.moveMs, 0, 1) : 1;
          const e = easeInOut(u);
          K.pos = bez(P.pts, e);
          if (!P.drag && P.d > 3) {
            const dv = bezDir(P.pts, Math.min(0.999, Math.max(0.001, e)));
            let want = Math.atan2(dv.y, dv.x);
            // 6.5.4: coming up to the thing, it turns to face it, so it is ready when it gets there (stepping aside, it
            // walks away from it and turns once it stands)
            const f = K.target && P.how !== 'aside' ? K.target.face : null;
            if (f && e > 0.6 && Math.hypot(f.x - K.pos.x, f.y - K.pos.y) > 2) want += angDiff(want, Math.atan2(f.y - K.pos.y, f.x - K.pos.x)) * easeInOut((e - 0.6) / 0.4);
            K.heading += angDiff(K.heading, want) * (1 - Math.exp(-dt * Math.max(16, 5000 / Math.max(30, P.moveMs))));   // (a short walk turns within its few frames)
          }
          if (u >= 1) finishWalk();
        }
      } else if (K.spin) {                                                  // 6.5.4: it turns to the thing before its leg strikes
        const W = K.spin, u = clamp((now - W.t0) / W.dur, 0, 1);
        K.heading = W.from + (W.to - W.from) * easeInOut(u);
        if (u >= 1) K.spin = null;
      } else if (K.want != null) {
        K.heading += angDiff(K.heading, K.want) * (1 - Math.exp(-dt * 12));
        if (Math.abs(angDiff(K.heading, K.want)) < 0.01) { K.heading = K.want; K.want = null; }
      }
      // A move that has run its time ends in what Spider is doing now: thinking (the AI is
      // working on the next step), paused, or resting.
      if (!K.path && !K.enter && !K.leaving && K.modeFor > 0 && now - K.modeAt >= K.modeFor &&
        ['scan', 'tap', 'type', 'brace', 'stomp', 'feel', 'oops', 'wait'].includes(K.mode)) {
        K.mode = K.o.state === 'thinking' ? 'think' : (K.o.state === 'paused' ? 'paused' : 'rest');
        K.modeAt = now; K.modeFor = 0;
      }
      if (K.settle && !K.path) {                                            // 6.5.4: arriving, its legs give a little, and it stands
        const u = (now - K.settle.t0) / K.settle.dur;
        K.crouch = u >= 1 ? 0 : 0.55 * Math.sin(Math.PI * u);
        if (u >= 1) K.settle = null;
      }
      K.vel = { x: (K.pos.x - prev.x) / dt, y: (K.pos.y - prev.y) / dt };
      K.omega = angDiff(prevH, K.heading) / Math.max(dt, 1e-3);             // (6.5.4: how fast it turns: its feet go round with it)
      stepLegs(dt, s);
      K.ripples = K.ripples.filter((r) => now - r.t0 < r.dur);
      K.webs = K.webs.filter((w) => now - w.t0 < 4200);
      const cut = Date.now() - 120000;
      if (K.anchors.length && K.anchors[0].at < cut) K.anchors = K.anchors.filter((p) => p.at > cut);
    }

    // The legs: a planted foot stays where it is. Walking (6.5.4), its two groups of four legs take turns: one
    // group on the ground while the other swings ahead and is put down half a stride in front of where it rests.
    // Standing, a foot the body has moved away from steps back under it.
    function stepLegs(dt, s) {
      if (K.enter || K.leaving) return;
      if (K.path && K.path.leap) {                                          // crouching and in the air: its legs go with its body
        K.gait = 0;
        for (const g of K.legs) { g.foot = bodyPt(g.L.home.x, g.L.home.y); g.to = null; g.from = null; g.lift = 0; }
        return;
      }
      const speed = Math.hypot(K.vel.x, K.vel.y);
      // A dash (faster than feet can be put down one by one): its legs cycle as a blur close to its body, and slow
      // down into planted strides.
      const most = plantMost(s), eff = speed + Math.abs(K.omega || 0) * 1.9 * s;   // (a quick pivot counts: its feet turn with it)
      const want = (K.path || K.spin) && !K.o.calm ? clamp((eff - most) / (0.6 * most), 0, 1) : 0;
      K.gait = lerp(K.gait || 0, want, 1 - Math.exp(-dt * (want > (K.gait || 0) ? 18 : 26)));   // (6.5.4: slowing down, its feet are put down again quickly)
      if (K.gait > 0.02) {
        K.phase = (K.phase || 0) + TAU * Math.min(14, speed / (2 * s)) * dt;
        for (const g of K.legs) {
          const ps = K.phase + g.L.group * Math.PI + g.L.i * 0.18;
          const amp = 0.45 + 0.2 * clamp(speed / 1400, 0, 1);              // longer strides when it runs
          g.proc = bodyPt(g.L.home.x + amp * Math.sin(ps), g.L.home.y + g.L.side * 0.07 * Math.cos(ps));
          g.procLift = Math.max(0, Math.cos(ps));
          if (K.gait > 0.5) { g.foot = g.proc; g.to = null; g.from = null; g.lift = 0; }
        }
        if (K.gait > 0.5) return;
      }
      if ((K.spin || K.path) && !K.o.calm && (speed > 1 || Math.abs(K.omega || 0) > 0.05)) { walkLegs(dt, s, speed); return; }
      const stepDur = clamp(0.13 - speed / 26000, 0.055, 0.13);
      const lead = clamp(speed * 0.06, 0, 1.1 * s);
      const vx = speed > 1 ? K.vel.x / speed : 0, vy = speed > 1 ? K.vel.y / speed : 0;
      const busy = [0, 0];
      for (const g of K.legs) if (g.to) busy[g.L.group]++;
      const still = !K.path;
      for (const g of K.legs) {
        const ideal = bodyPt(g.L.home.x, g.L.home.y);
        const tgt = { x: ideal.x + vx * lead, y: ideal.y + vy * lead };
        if (g.to) {
          g.t += dt / g.dur;
          if (g.t >= 1) { g.foot = { x: g.to.x, y: g.to.y }; g.to = null; g.from = null; g.lift = 0; busy[g.L.group]--; }
          else {
            const e = easeInOut(g.t);
            g.foot = { x: lerp(g.from.x, g.to.x, e), y: lerp(g.from.y, g.to.y, e) };
            g.lift = Math.sin(Math.PI * g.t);
            if (!still) g.to = { x: lerp(g.to.x, tgt.x, 0.25), y: lerp(g.to.y, tgt.y, 0.25) };   // keep aiming as the body moves
          }
          continue;
        }
        const off = dist(g.foot, ideal);
        const need = still ? 0.2 * s : 0.62 * s;
        if (off > need && busy[1 - g.L.group] === 0) {
          if (off > 4.5 * s) { g.foot = ideal; continue; }                    // left far behind: just put it down
          g.from = { x: g.foot.x, y: g.foot.y };
          g.to = still ? ideal : tgt;
          g.t = 0; g.dur = still ? 0.09 : stepDur;
          busy[g.L.group]++;
        }
      }
    }

    // 6.5.4: walking (and turning): the phase of its stride (one stride: both groups have stepped once) goes with the
    // distance its feet travel, so they never slide: a foot on the ground stays exactly where it was put, and a foot in
    // the air is put down under where the body will be halfway through that foot's time on the ground.
    function walkLegs(dt, s, speed) {
      const om = K.omega || 0, eff = speed + Math.abs(om) * 1.9 * s;       // (turning, its outer feet travel round it)
      const stride = clamp(eff / STEPS_MOST, STRIDE_LEAST * s, STRIDE_MOST * s);
      K.stride = (K.stride || 0) + (eff * dt) / stride;
      const stance = ((1 - SWING) * stride) / eff;                           // (seconds a foot is on the ground)
      let rem = 0.9;                                                         // (it turns no further than it is turning to)
      if (K.spin) rem = Math.min(rem, Math.abs(K.spin.to - K.heading));
      else if (K.path && K.path.turnMs && performance.now() - K.path.t0 < K.path.turnMs) rem = Math.min(rem, Math.abs(angDiff(K.heading, K.path.ang)));
      const reach = (0.5 * STRIDE_MOST + 1.3) * s;
      for (const g of K.legs) {
        const off = g.L.group * 0.5 + g.L.i * 0.035;                         // (the groups half a stride apart, a ripple along each side)
        const ph = frac(K.stride + off);
        if (ph < SWING) {                                                   // in the air: it swings ahead
          if (!g.from || g.planted) { g.from = { x: g.foot.x, y: g.foot.y }; g.planted = false; }
          const u = ph / SWING, tm = ((SWING - ph) * stride) / eff + stance / 2;
          g.to = bodyPt(g.L.home.x, g.L.home.y, { x: K.pos.x + K.vel.x * tm, y: K.pos.y + K.vel.y * tm }, K.heading + clamp(om * tm, -rem, rem));
          const e = easeInOut(u);
          g.foot = { x: lerp(g.from.x, g.to.x, e), y: lerp(g.from.y, g.to.y, e) };
          g.lift = Math.sin(Math.PI * u);
          g.t = u; g.dur = Math.max(0.04, (SWING * stride) / eff);           // (if it stops now, the step finishes as it stands)
          continue;
        }
        if (g.to && g.from && g.t < 1 && g.dur) {                           // on the ground: a step still on its way finishes first
          g.t = Math.min(1, g.t + dt / g.dur);
          const e = easeInOut(g.t);
          g.foot = { x: lerp(g.from.x, g.to.x, e), y: lerp(g.from.y, g.to.y, e) };
          g.lift = Math.sin(Math.PI * g.t);
          if (g.t < 1) continue;
        }
        if (g.to) { g.foot = { x: g.to.x, y: g.to.y }; g.to = null; }
        g.from = null; g.lift = 0; g.planted = true;                         // and then it stays
        const ideal = bodyPt(g.L.home.x, g.L.home.y);
        if (dist(g.foot, ideal) > reach) { g.from = { x: g.foot.x, y: g.foot.y }; g.to = ideal; g.t = 0; g.dur = 0.06; g.planted = false; }   // (left behind: a quick step)
      }
    }

    // ---------------- drawing
    const hexOf = (c, fb) => (/^#[0-9a-f]{6}$/i.test(String(c || '').trim()) ? String(c).trim() : fb);
    const rgbOf = (hex) => { const n = parseInt(hexOf(hex, '#4dabf7').slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const shade = (hex, k) => '#' + rgbOf(hex).map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, '0')).join('');
    const alpha = (hex, al) => { const [r, g, b] = rgbOf(hex); return `rgba(${r},${g},${b},${clamp(al, 0, 1)})`; };
    function palette() {
      const c = hexOf(K.o.color, '#4dabf7');
      switch (K.o.look) {
        case 'bright': return { top: shade(c, 0.3), bot: shade(c, -0.5), leg: shade(c, -0.4), rim: shade(c, 0.5), mark: '#ffffff', markA: 0.6, gem: '#ffd43b', eye: '#ffd43b', glow: c };
        case 'gold': return { top: '#ffd76a', bot: '#5e3d00', leg: '#3a2700', rim: '#ffe9a3', mark: '#3d2a00', markA: 0.85, gem: '#fff8e1', eye: '#ffffff', glow: '#ffd43b' };
        default: return { top: '#26406e', bot: '#050a17', leg: '#0a1330', rim: c, mark: c, markA: 0.95, gem: '#ffd43b', eye: '#ffd43b', glow: c };
      }
    }

    function draw(now) {
      const g = ctx;
      g.setTransform(K.dpr, 0, 0, K.dpr, 0, 0);
      g.clearRect(0, 0, K.w, K.h);
      if (K.hidden || !K.w) return;
      const s = S(), pal = palette();
      g.save();
      if (K.o.look === 'ghost') g.globalAlpha = 0.5;
      g.lineCap = 'round'; g.lineJoin = 'round';
      let at = { x: K.pos.x, y: K.pos.y - K.air }, leanY = 0;                // in the air: the body is up, its shadow stays down
      if (K.shake && now - K.shake < 450) at = { x: at.x + Math.sin(now / 18) * 0.12 * s, y: at.y };
      if (K.mode === 'brace' && K.lean && !K.o.calm && now - K.modeAt < K.modeFor) {
        leanY = Math.sin(Math.PI * (now - K.modeAt) / K.modeFor) * 0.16 * s * K.lean;
        at = { x: at.x, y: at.y + leanY };
      }
      drawSilk(g, now, s, pal, at);
      drawRipples(g, now, s, pal);
      if (inView(K.pos, 6 * s)) {
        if (K.mode === 'wait' && now - K.modeAt < K.modeFor) drawRing(g, now, s, pal, at);
        if (K.mode === 'scan' && !K.o.calm && now - K.modeAt < K.modeFor) drawScan(g, now, s, pal, at);
        drawSpider(g, now, s, pal, at, K.air, leanY);
        drawBubble(g, now, s, pal, at);
      }
      g.restore();
    }

    // Spider waits: a ring around it fills until the wait is over.
    function drawRing(g, now, s, pal, at) {
      const u = clamp((now - K.modeAt) / (K.modeFor || 1), 0, 1), r = 2.05 * S();
      g.lineWidth = Math.max(1.2, 0.1 * s);
      g.strokeStyle = 'rgba(234,243,255,.18)'; g.beginPath(); g.arc(at.x, at.y, r, 0, TAU); g.stroke();
      g.strokeStyle = alpha(pal.glow, 0.85); g.beginPath(); g.arc(at.x, at.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * u); g.stroke();
    }

    // A small bubble over it: what it says (a key, a choice), or that it thinks, asks, waits paused, or hit a problem.
    function drawBubble(g, now, s, pal, at) {
      K.bubble = null;                                                      // (6.5.4: where the last frame drew it, for the Debug page and the lab)
      if (K.o.bubbles === false || K.leaving || K.enter) return;
      const live = K.modeFor === 0 || now - K.modeAt < K.modeFor;
      let text = '', kind = '';
      if (K.say && now - K.say.t0 < K.say.dur) { text = K.say.text; kind = 'say'; }
      else if (K.mode === 'think') kind = 'think';
      else if (K.mode === 'ask') { text = '?'; kind = 'ask'; }
      else if (K.mode === 'paused') { text = '❚❚'; kind = 'paused'; }
      else if (K.mode === 'oops' && live) { text = '?'; kind = 'oops'; }
      else if (K.mode === 'hurt') { text = '!'; kind = 'hurt'; }
      if (!kind) return;
      const fs = Math.max(10, Math.round(0.56 * s));
      g.save();
      g.font = `600 ${fs}px system-ui,-apple-system,"Segoe UI",sans-serif`;
      const w = kind === 'think' ? fs * 2.7 : Math.max(fs * 1.6, g.measureText(text).width + fs * 1.1), h = fs * 1.75;
      const head = bodyPt(0.6, 0, at);
      let cx = at.x + 0.6 * s, cy = at.y - 2.2 * s - h / 2;
      if (cy - h / 2 < 4) cy = at.y + 2.2 * s + h / 2;                     // no room above: below it
      cx = clamp(cx, w / 2 + 4, Math.max(w / 2 + 4, K.w - w / 2 - 4));
      K.bubble = { kind, x: Math.round(cx), y: Math.round(cy), w: Math.round(w), h: Math.round(h) };
      if (kind === 'say') g.globalAlpha *= clamp((K.say.t0 + K.say.dur - now) / 250, 0, 1);
      const edge = alpha(kind === 'hurt' ? '#ff6b6b' : pal.glow, 0.9);
      const tipY = cy + (cy < at.y ? h / 2 : -h / 2);
      if (kind === 'think') {                                               // a thought: little circles up to a cloud
        g.fillStyle = 'rgba(8,14,30,.9)'; g.strokeStyle = edge; g.lineWidth = Math.max(1, 0.05 * s);
        for (const [k, r] of [[0.3, 0.1], [0.62, 0.16]]) {
          g.beginPath(); g.arc(lerp(head.x, cx, k), lerp(head.y, tipY, k), r * s, 0, TAU); g.fill(); g.stroke();
        }
      } else {                                                              // speech: a small tail toward its head
        g.fillStyle = 'rgba(8,14,30,.9)';
        g.beginPath(); g.moveTo(cx - 0.22 * s, tipY); g.lineTo(lerp(cx, head.x, 0.55), lerp(tipY, head.y, 0.55)); g.lineTo(cx + 0.22 * s, tipY); g.closePath(); g.fill();
      }
      g.beginPath();
      if (g.roundRect) g.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); else g.rect(cx - w / 2, cy - h / 2, w, h);
      g.fillStyle = 'rgba(8,14,30,.9)'; g.fill();
      g.strokeStyle = edge; g.lineWidth = Math.max(1, 0.055 * s); g.stroke();
      if (kind === 'think') {                                               // three dots, one after another
        for (let k = 0; k < 3; k++) {
          const on = K.o.calm ? 0.8 : 0.35 + 0.65 * Math.max(0, Math.sin(now / 160 - k * 0.9));
          g.fillStyle = `rgba(234,243,255,${on})`;
          g.beginPath(); g.arc(cx + (k - 1) * fs * 0.62, cy, fs * 0.13, 0, TAU); g.fill();
        }
      } else {
        g.fillStyle = kind === 'hurt' ? '#ffb3b3' : '#eaf3ff';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, cx, cy + 0.5);
      }
      g.restore();
    }

    function silkLine(g, p, q, al, w, pal, sag = true) {
      const len = dist(p, q);
      if (len < 1) return;
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2 + (sag ? Math.min(26, len * 0.07) : 0);
      g.beginPath(); g.moveTo(p.x, p.y); g.quadraticCurveTo(mx, my, q.x, q.y);
      g.strokeStyle = alpha(pal.glow, al * 0.3); g.lineWidth = w * 3.4; g.stroke();
      g.strokeStyle = `rgba(234,243,255,${al})`; g.lineWidth = w; g.stroke();
    }
    function drawSilk(g, now, s, pal, at) {
      if (K.o.silk === false) return;
      const w = Math.max(0.7, 0.05 * s);
      const A = K.anchors.map((p) => ({ ...toView(p), at: p.at })), t = Date.now();
      for (let i = 1; i < A.length; i++) {
        const age = (t - A[i].at) / 1000;
        silkLine(g, A[i - 1], A[i], clamp(0.55 - age / 150, 0.14, 0.55), w, pal);
      }
      g.strokeStyle = 'rgba(234,243,255,.6)'; g.lineWidth = w;
      for (const p of A) {                                                  // where a thread is tied: a small disc
        g.beginPath();
        for (let k = 0; k < 4; k++) { const an = k * Math.PI / 4, r = 0.2 * s; g.moveTo(p.x - Math.cos(an) * r, p.y - Math.sin(an) * r); g.lineTo(p.x + Math.cos(an) * r, p.y + Math.sin(an) * r); }
        g.stroke();
      }
      // the thread it is spinning now: from where it was tied last to its spinnerets
      const from = A.length ? A[A.length - 1] : (K.drop ? toView(K.drop) : null);
      if (from && !K.leaving && !(K.enter && K.enter.from != null)) silkLine(g, from, bodyPt(-1.43, 0, at), K.path ? 0.8 : 0.62, w, pal, !K.path);
      if (K.leaving) silkLine(g, { x: K.leaving.x, y: -20 }, bodyPt(0.15, 0, at), 0.85, w, pal, false);
      else if (K.enter && K.enter.from != null) silkLine(g, { x: K.pos.x, y: -20 }, bodyPt(0.15, 0, at), 0.85, w, pal, false);
      for (const wb of K.webs) {                                            // done: a small orb web where it finished
        const c = toView(wb), u = clamp((now - wb.t0) / 800, 0, 1), fade = clamp(1 - (now - wb.t0 - 2400) / 1800, 0, 1);
        g.strokeStyle = `rgba(234,243,255,${0.6 * fade})`; g.lineWidth = w;
        g.beginPath();
        const n = 10;
        for (let k = 0; k < n; k++) { const an = (k / n) * TAU; g.moveTo(c.x, c.y); g.lineTo(c.x + Math.cos(an) * wb.r * u, c.y + Math.sin(an) * wb.r * u); }
        g.stroke();
        g.beginPath();
        const steps = Math.floor(4.5 * n * u);
        for (let q = 0; q <= steps; q++) {
          const an = (q / n) * TAU, rr = wb.r * (0.16 + 0.84 * (q / (4.5 * n)));
          const x = c.x + Math.cos(an) * rr, y = c.y + Math.sin(an) * rr;
          if (q === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      }
    }

    function drawRipples(g, now, s, pal) {
      for (const r of K.ripples) {
        const c = toView(r), u = clamp((now - r.t0) / r.dur, 0, 1);
        const big = r.kind === 'tap' ? 1.7 * s : (r.kind === 'land' ? 1.3 * s : (r.kind === 'right' ? 1.25 * s : 0.55 * s));
        const al = (1 - u) * (r.kind === 'type' ? 0.6 : 0.9);
        g.strokeStyle = alpha(pal.glow, al);
        g.lineWidth = Math.max(1, 0.09 * s * (1 - u * 0.6));
        for (const k of r.kind === 'tap' ? [1, 0.6] : [1]) { g.beginPath(); g.arc(c.x, c.y, 0.15 * s + big * easeOut(u) * k, 0, TAU); g.stroke(); }
        if (r.kind === 'tap') {                                              // the threads shiver where it touched
          g.strokeStyle = `rgba(234,243,255,${al * 0.7})`; g.lineWidth = Math.max(0.6, 0.045 * s);
          g.beginPath();
          for (let k = 0; k < 6; k++) { const an = k * TAU / 6 + 0.3, r0 = 0.25 * s, r1 = r0 + big * 0.85 * easeOut(u); g.moveTo(c.x + Math.cos(an) * r0, c.y + Math.sin(an) * r0); g.lineTo(c.x + Math.cos(an) * r1, c.y + Math.sin(an) * r1); }
          g.stroke();
        }
        if (r.kind === 'right') {                                            // a right-click: three dots, like the menu it opens (seen on light and dark pages)
          g.fillStyle = alpha(pal.glow, al); g.strokeStyle = `rgba(5,10,23,${al * 0.8})`; g.lineWidth = Math.max(1, 0.04 * s);
          for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(c.x + 0.95 * s, c.y + (0.3 + k * 0.34) * s, 0.11 * s, 0, TAU); g.fill(); g.stroke(); }
        }
      }
    }

    function drawScan(g, now, s, pal, at) {
      const u = (now - K.modeAt) / 1500;
      const a0 = K.heading + Math.sin(u * TAU) * 0.55;
      const eye = bodyPt(0.68, 0, at), len = 7 * s;
      const gr = g.createRadialGradient(eye.x, eye.y, 0, eye.x, eye.y, len);
      gr.addColorStop(0, alpha(pal.glow, 0.24 * (1 - u * 0.5)));
      gr.addColorStop(1, alpha(pal.glow, 0));
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(eye.x, eye.y); g.arc(eye.x, eye.y, len, a0 - 0.32, a0 + 0.32); g.closePath(); g.fill();
    }

    // one leg: where its knee and its ankle go
    function legJoints(L, hip, foot, s, hd) {
      const c = Math.cos(hd), sn = Math.sin(hd);
      const bx = L.bend.x * c - L.bend.y * sn, by = L.bend.x * sn + L.bend.y * c;
      const kn = knee(hip, foot, L.l1 * s, L.l2 * s, bx, by);
      const ax = lerp(kn.x, foot.x, 0.64), ay = lerp(kn.y, foot.y, 0.64);   // the shin-foot joint, a little in from the line
      const nx = -(foot.y - kn.y), ny = foot.x - kn.x, nl = Math.hypot(nx, ny) || 1;
      const sd = (nx * bx + ny * by) > 0 ? -1 : 1;
      return { kn, ank: { x: ax + (nx / nl) * 0.07 * s * sd, y: ay + (ny / nl) * 0.07 * s * sd } };
    }
    function taper(g, p, q, w1, w2) {
      const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, an = Math.atan2(ny, nx);
      g.beginPath();
      g.moveTo(p.x + nx * w1 / 2, p.y + ny * w1 / 2); g.lineTo(q.x + nx * w2 / 2, q.y + ny * w2 / 2);
      g.arc(q.x, q.y, w2 / 2, an, an + Math.PI);
      g.lineTo(p.x - nx * w1 / 2, p.y - ny * w1 / 2);
      g.arc(p.x, p.y, w1 / 2, an + Math.PI, an + TAU);
      g.closePath(); g.fill();
    }

    function drawSpider(g, now, s, pal, at, air = 0, leanY = 0) {
      const t = now / 1000, mode = K.mode, live = K.modeFor === 0 || now - K.modeAt < K.modeFor, calm = K.o.calm;
      const lightX = -0.55, lightY = -0.83;                                // light from the top left of the screen
      const sh = { x: 0.24 * s, y: 0.38 * s };
      let hd = K.heading;                                                   // it swivels on its feet while it reads
      if (!calm && mode === 'scan' && live) hd += Math.sin(((now - K.modeAt) / 1500) * TAU) * 0.16;
      let tuck = 0;
      if (K.enter) tuck = 1 - easeOut((now - K.enter.t0) / K.enter.dur);
      if (K.leaving) tuck = Math.min(1, ((now - K.leaving.t0) / K.leaving.dur) * 2.2);
      if (air > 0) tuck = Math.max(tuck, clamp(air / (0.9 * s), 0, 0.75));    // legs drawn in while it flies
      if (K.crouch > 0) tuck = Math.max(tuck, K.crouch * 0.3);               // and bent as it crouches and lands
      if (K.gait > 0.02 && K.path && !K.path.leap) tuck = Math.max(tuck, K.gait * 0.22);   // (6.5.4: dashing, closer to its body)
      const T = K.target && K.target.face;
      const feet = K.legs.map((G) => {
        const L = G.L, hip = bodyPt(L.hip.x, L.hip.y, at, hd);
        const gk = K.gait > 0.02 && G.proc ? K.gait : 0;
        const base = gk ? { x: lerp(G.foot.x, G.proc.x, gk), y: lerp(G.foot.y, G.proc.y, gk) } : G.foot;
        let foot = { x: base.x + (at.x - K.pos.x), y: base.y + (at.y - K.pos.y) - leanY };   // (leaning: its feet stay put)
        let lift = lerp(G.lift, G.procLift || 0, gk) * 0.55 * s;
        const pull = (k) => { const p = bodyPt(L.hip.x + (L.home.x - L.hip.x) * k, L.hip.y + (L.home.y - L.hip.y) * k, at, hd); return p; };
        if (tuck > 0) { const p = pull(0.42); foot = { x: lerp(foot.x, p.x, tuck), y: lerp(foot.y, p.y, tuck) }; lift += tuck * 0.5 * s; }
        if (mode === 'paused' || (mode === 'wait' && live)) { const p = pull(0.72); const k = mode === 'paused' ? 0.6 : 0.3; foot = { x: lerp(foot.x, p.x, k), y: lerp(foot.y, p.y, k) }; }
        if (!calm && T && L.i === 0 && live && mode === 'tap') {
          // a click: both front legs strike, one then the other; a double-click: both, twice; a right-click: one leg, held down
          const u = (now - K.modeAt) / K.modeFor;
          let hit;
          if (K.tapKind === 'double') hit = Math.max(Math.sin(Math.PI * clamp((u - 0.02) / 0.38, 0, 1)), Math.sin(Math.PI * clamp((u - 0.36) / 0.38, 0, 1)));
          else if (K.tapKind === 'right') hit = L.side < 0 ? 0 : (u < 0.275 ? Math.sin(Math.PI * clamp((u - 0.05) / 0.45, 0, 1)) : (u < 0.62 ? 1 : clamp(1 - (u - 0.62) / 0.38, 0, 1)));
          else hit = Math.sin(Math.PI * (L.side < 0 ? clamp((u - 0.05) / 0.45, 0, 1) : clamp((u - 0.42) / 0.45, 0, 1)));
          const aim = { x: T.x - L.side * 0.12 * s * Math.sin(hd), y: T.y + L.side * 0.12 * s * Math.cos(hd) };
          foot = { x: lerp(foot.x, aim.x, hit), y: lerp(foot.y, aim.y, hit) }; lift = Math.max(lift, (1 - hit) * hit * 1.6 * s);
        }
        if (!calm && L.i === 0 && live && mode === 'stomp') {                 // a key press: both front legs up, and down in front of it
          const u = (now - K.modeAt) / K.modeFor, aim = bodyPt(L.hip.x + 0.95, L.hip.y + L.side * 0.42, at, hd);
          const w = u < 0.8 ? clamp(u / 0.12, 0, 1) : clamp(1 - (u - 0.8) / 0.2, 0, 1);
          foot = { x: lerp(foot.x, aim.x, w), y: lerp(foot.y, aim.y, w) };
          lift = Math.max(lift, u < 0.27 ? Math.sin(Math.PI * u / 0.27) * 1.25 * s : 0);
        }
        if (!calm && T && L.i === 0 && live && mode === 'feel') {             // pointing at it (hover): front legs over it, not touching
          const u = clamp((now - K.modeAt) / K.modeFor, 0, 1), w = Math.sin(Math.PI * u);
          const aim = { x: T.x - L.side * 0.3 * s * Math.sin(hd) - Math.cos(hd) * 0.25 * s, y: T.y + L.side * 0.3 * s * Math.cos(hd) - Math.sin(hd) * 0.25 * s };
          foot = { x: lerp(foot.x, aim.x, 0.8 * w), y: lerp(foot.y, aim.y, 0.8 * w) };
          lift = Math.max(lift, (0.35 + 0.12 * Math.sin(t * 14 + L.side)) * s * w);
        }
        if (!calm && T && L.i === 0 && live && mode === 'type') {             // drumming on the box
          const ph = Math.sin(t * 22 + (L.side < 0 ? 0 : Math.PI));
          const aim = { x: T.x - Math.cos(hd) * 0.2 * s - L.side * 0.25 * s * Math.sin(hd), y: T.y - Math.sin(hd) * 0.2 * s + L.side * 0.25 * s * Math.cos(hd) };
          foot = { x: lerp(foot.x, aim.x, 0.85), y: lerp(foot.y, aim.y, 0.85) }; lift = Math.max(0, ph) * 0.45 * s;
        }
        if (!calm && L.i < 2 && mode === 'ask') {                           // front legs up and waving: "over here"
          const wave = Math.sin(t * 5 + (L.side < 0 ? 0 : 1.3) + L.i);
          const up = L.i === 0 ? bodyPt(L.hip.x + 1.05 + 0.18 * wave, L.hip.y + L.side * (0.95 + 0.22 * wave), at, hd)
            : bodyPt(L.hip.x + 0.55, L.hip.y + L.side * 1.35, at, hd);
          foot = { x: lerp(foot.x, up.x, 0.85), y: lerp(foot.y, up.y, 0.85) }; lift = (L.i === 0 ? 1.1 : 0.4) * s;
        }
        if (!calm && mode === 'happy' && live) lift += Math.max(0, Math.sin((now - K.modeAt) / 90 + L.i)) * 0.25 * s;
        if (!calm && mode === 'brace' && live) lift = Math.max(lift, Math.max(0, Math.sin(t * 30 + L.i * 1.7 + (L.side < 0 ? 0 : 2))) * 0.18 * s);
        return { L, hip, ground: foot, foot: { x: foot.x + lightX * lift * 0.6, y: foot.y + lightY * lift * 0.6 }, lift };
      });
      const bob = calm ? 0 : (mode === 'happy' && live ? Math.abs(Math.sin((now - K.modeAt) / 110)) * 0.35 * s : 0) +
        (K.path ? Math.abs(Math.sin(t * 26)) * 0.05 * s : 0) + (tuck * 0.2 * s);
      const breathe = calm ? 1 : 1 + 0.025 * Math.sin(t * (mode === 'think' ? 5 : 2.4));

      // shadows: legs, then the body
      g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = Math.max(1, 0.075 * s);
      for (const F of feet) {
        const hip = { x: F.hip.x + sh.x, y: F.hip.y + sh.y + air }, gf = { x: F.ground.x + sh.x * 0.35, y: F.ground.y + sh.y * 0.35 + air };
        const { kn, ank } = legJoints(F.L, hip, gf, s, hd);
        g.beginPath(); g.moveTo(hip.x, hip.y); g.lineTo(kn.x + sh.x * 0.5, kn.y + sh.y * 0.5); g.lineTo(ank.x, ank.y); g.lineTo(gf.x, gf.y); g.stroke();
      }
      const blobShadow = (bx, r) => {                                       // (the higher it flies, the wider and fainter its shadow)
        const c = bodyPt(bx, 0, at, hd), x = c.x + sh.x + bob * 0.4, y = c.y + sh.y + bob * 0.8 + air;
        const rr = r * s * (1 + air / (5 * s)), a = 0.34 * (1 - Math.min(0.6, air / (3 * s)));
        const gr = g.createRadialGradient(x, y, 0, x, y, rr);
        gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, TAU); g.fill();
      };
      blobShadow(-0.7, 0.98); blobShadow(0.32, 0.64);

      // glow, in the colour of what Spider is doing
      if (K.o.look !== 'ghost') {
        const c = bodyPt(-0.25, 0, at, hd);
        const pulse = calm ? 0.22 : 0.2 + (mode === 'think' ? 0.1 * (0.5 + 0.5 * Math.sin(t * 5)) : 0) + (mode === 'ask' ? 0.14 * (0.5 + 0.5 * Math.sin(t * 6)) : 0);
        const gh = g.createRadialGradient(c.x, c.y - bob, 0, c.x, c.y - bob, 2.4 * s);
        gh.addColorStop(0, alpha(pal.glow, pulse)); gh.addColorStop(1, alpha(pal.glow, 0));
        g.fillStyle = gh; g.beginPath(); g.arc(c.x, c.y - bob, 2.4 * s, 0, TAU); g.fill();
      }

      // legs: back pairs first, so the front ones are on top
      for (const i of [3, 2, 1, 0]) {
        for (const F of feet) {
          if (F.L.i !== i) continue;
          const hip = { x: F.hip.x, y: F.hip.y - bob };
          const { kn, ank } = legJoints(F.L, hip, F.foot, s, hd);
          const kup = { x: kn.x + lightX * (0.12 * s + F.lift * 0.3), y: kn.y + lightY * (0.12 * s + F.lift * 0.3) - bob * 0.5 };
          g.fillStyle = pal.leg;
          taper(g, hip, kup, 0.19 * s, 0.135 * s);
          taper(g, kup, ank, 0.125 * s, 0.08 * s);
          taper(g, ank, F.foot, 0.075 * s, 0.032 * s);
          g.strokeStyle = alpha(pal.rim, 0.6); g.lineWidth = Math.max(0.6, 0.032 * s);       // a lit edge, so the legs look round
          g.beginPath(); g.moveTo(hip.x + lightX * 0.035 * s, hip.y + lightY * 0.035 * s); g.lineTo(kup.x + lightX * 0.035 * s, kup.y + lightY * 0.035 * s);
          g.lineTo(ank.x + lightX * 0.022 * s, ank.y + lightY * 0.022 * s); g.stroke();
          g.fillStyle = alpha(pal.rim, 0.95);
          g.beginPath(); g.arc(kup.x, kup.y, 0.048 * s, 0, TAU); g.fill();
        }
      }

      // body: abdomen, waist, head and thorax, in the body's own frame
      const c = Math.cos(hd), sn = Math.sin(hd);
      g.save();
      g.translate(at.x, at.y - bob);
      g.rotate(hd);
      const lx = lightX * c + lightY * sn, ly = -lightX * sn + lightY * c;     // the light, turned into the body's frame
      const blob = (bx, rx, ry) => {
        const gr = g.createRadialGradient((bx + lx * rx * 0.45) * s, ly * ry * 0.45 * s, 0.04 * s, bx * s, 0, Math.max(rx, ry) * 1.15 * s);
        gr.addColorStop(0, pal.top); gr.addColorStop(1, pal.bot);
        g.fillStyle = gr;
        g.beginPath(); g.ellipse(bx * s, 0, rx * s, ry * s, 0, 0, TAU); g.fill();
        g.strokeStyle = alpha(pal.rim, 0.9); g.lineWidth = Math.max(0.8, 0.05 * s); g.stroke();
      };
      g.save(); g.translate(-0.7 * s, 0); g.scale(breathe, breathe); g.translate(0.7 * s, 0);
      blob(-0.7, 0.74, 0.56);
      g.save();                                                             // markings: glowing chevrons and the gold gem of the Caveman Focus spider
      g.shadowColor = pal.glow; g.shadowBlur = calm ? 0 : 6 * (s / 22);
      g.strokeStyle = alpha(pal.mark, pal.markA); g.lineWidth = Math.max(0.8, 0.065 * s);
      for (const [x0, w] of [[-0.92, 0.31], [-1.15, 0.2]]) { g.beginPath(); g.moveTo((x0 - 0.11) * s, -w * s); g.lineTo(x0 * s, 0); g.lineTo((x0 - 0.11) * s, w * s); g.stroke(); }
      g.beginPath(); g.moveTo(-0.16 * s, 0); g.lineTo(-0.38 * s, 0); g.stroke();
      g.shadowColor = pal.gem; g.shadowBlur = calm ? 0 : 5 * (s / 22);
      g.fillStyle = pal.gem;
      g.beginPath(); g.moveTo(-0.41 * s, 0); g.lineTo(-0.57 * s, -0.125 * s); g.lineTo(-0.74 * s, 0); g.lineTo(-0.57 * s, 0.125 * s); g.closePath(); g.fill();
      const led = calm ? 0.8 : 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * (mode === 'think' ? 6 : 3)));
      g.shadowColor = pal.glow; g.fillStyle = alpha(pal.glow, led);
      for (const y of [-0.31, 0.31]) { g.beginPath(); g.arc(-0.48 * s, y * s, 0.052 * s, 0, TAU); g.fill(); }
      g.restore();
      g.fillStyle = pal.bot; g.beginPath(); g.ellipse(-1.43 * s, 0, 0.09 * s, 0.08 * s, 0, 0, TAU); g.fill();   // spinnerets
      g.restore();
      g.fillStyle = pal.bot; g.beginPath(); g.ellipse(-0.03 * s, 0, 0.11 * s, 0.12 * s, 0, 0, TAU); g.fill();   // waist
      blob(0.32, 0.48, 0.4);
      g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = Math.max(0.6, 0.035 * s);
      g.beginPath(); g.moveTo(0.1 * s, 0); g.lineTo(0.28 * s, 0); g.stroke();
      // pedipalps: they tap while Spider types and twitch while it thinks
      const palp = calm ? 0 : (mode === 'type' && live ? Math.sin(t * 26) * 0.08 : (mode === 'think' ? Math.sin(t * 3) * 0.03 : 0));
      g.strokeStyle = pal.leg; g.lineWidth = 0.08 * s;
      for (const sd of [-1, 1]) { const p = palp * sd; g.beginPath(); g.moveTo(0.66 * s, sd * 0.19 * s); g.lineTo((0.93 + p) * s, sd * 0.3 * s); g.lineTo((1.08 + p * 1.5) * s, sd * 0.22 * s); g.stroke(); }
      g.fillStyle = pal.bot;                                                // fangs
      for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(0.79 * s, sd * 0.085 * s, 0.095 * s, 0.062 * s, 0, 0, TAU); g.fill(); }
      let lkx = 1, lky = 0;                                                 // eyes, looking at the work
      if (T) { const dx = T.x - at.x, dy = T.y - at.y, l = Math.hypot(dx, dy) || 1; lkx = (dx * c + dy * sn) / l; lky = (-dx * sn + dy * c) / l; }
      g.save();
      g.shadowColor = pal.eye; g.shadowBlur = calm ? 0 : 6 * (s / 22);
      g.fillStyle = pal.eye;
      for (const [ex, ey, er] of [[0.64, 0.085, 0.076], [0.58, 0.2, 0.05], [0.51, 0.1, 0.04], [0.46, 0.235, 0.04]]) {
        for (const sd of [-1, 1]) { g.beginPath(); g.arc(ex * s, sd * ey * s, er * s, 0, TAU); g.fill(); }
      }
      g.restore();
      for (const sd of [-1, 1]) {
        g.fillStyle = 'rgba(8,10,22,.9)';
        g.beginPath(); g.arc((0.64 + lkx * 0.025) * s, (sd * 0.085 + lky * 0.025) * s, 0.036 * s, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,.92)';
        g.beginPath(); g.arc((0.64 + lx * 0.034) * s, (sd * 0.085 + ly * 0.034) * s, 0.016 * s, 0, TAU); g.fill();
      }
      g.restore();
      if (K.o.badge && K.o.badge.n != null) {                               // a swarm: which spider this is (its number, in its colour)
        const b = bodyPt(-0.95, 0, at, hd), r = 0.36 * s;
        g.fillStyle = hexOf(K.o.badge.color, '#ffd43b');
        g.beginPath(); g.arc(b.x, b.y - bob, r, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(5,10,23,.9)'; g.lineWidth = Math.max(1, 0.06 * s); g.stroke();
        g.fillStyle = '#050a17'; g.font = `700 ${Math.max(8, Math.round(0.46 * s))}px system-ui,sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(K.o.badge.n).slice(0, 2), b.x, b.y - bob + 0.5);
      }
    }

    K.host = host; K.cmd = cmd; K.where = where; K.destroy = destroy;
    K.clearHere = () => spotClear(K.pos, K.heading, true);               // (for the lab: is it standing on nothing?)
    // A line back to Spider's panel: if the panel closes or Spider is reloaded, the spider leaves at once.
    // The panel holds the line only while a task of its own works in this tab (panel.js).
    function line() {
      try {
        if (!(globalThis.chrome && chrome.runtime && chrome.runtime.connect && chrome.runtime.id)) { K.port = null; return; }
        const p = chrome.runtime.connect({ name: 'spider-crawler' });
        K.port = p; K.lineAt = Date.now();
        p.onDisconnect.addListener(() => {
          void (chrome.runtime && chrome.runtime.lastError);
          if (K.port !== p) return;                                         // (a line it already replaced)
          K.port = null;
          // refused at once when it asked again (6.5.4: the task it walked for is over): it climbs away, as at the end of a task
          leave(!(K.fixes.relined && Date.now() - K.lineAt < 1500));
        });
      } catch (e) { K.port = null; }
    }
    // Is the line still there? (a page kept by the browser for Back and Forward loses it without being told)
    function lineAlive() {
      if (!K.port) return false;
      try { K.port.postMessage({ t: 'here' }); return true; } catch (e) { return false; }
    }
    // 6.5.4: ask the panel again: it says yes while a task of Spider's still works in this tab; otherwise the spider goes
    function reline() {
      const old = K.port;
      K.port = null;
      try { if (old) old.disconnect(); } catch (e) { /* already gone */ }
      K.fixes.relined++;
      line();
      if (!K.port) leave(true);                                             // (Spider was reloaded or its panel closed)
    }
    line();
    // Never left behind: after ten quiet minutes it goes (Settings, Look and feel: "Leaves a quiet page after"; 0: only when the task ends).
    // 6.5.4: while a task runs Spider tells it every few seconds that it is still there ('here'), so a long wait for you
    // is never quiet; and the time the computer slept is not counted.
    const idleTick = () => {
      const t = Date.now(), gap = t - K.tick;
      K.tick = t;
      if (gap > ASLEEP_MS) { K.lastCmd += gap - 30000; K.fixes.slept++; }
      if (K.port && !lineAlive()) reline();
      if (K.leaving || globalThis.__spiderCrawler !== K) return;
      onTop();
      const m = K.o.idleMins == null || K.o.idleMins === '' ? 10 : Number(K.o.idleMins);
      if (Number.isFinite(m) && m > 0 && t - K.lastCmd > m * 60000) leave(false);
    };
    K.idle = setInterval(idleTick, 30000);
    K.idleTick = idleTick; K.cv = cv;                                       // (for the lab: run the check now; the drawing surface)
    // 6.5.4: what used to make it vanish without a word, each watched for and mended
    const watch = [];
    const on = (t, e, f) => { t.addEventListener(e, f, true); watch.push([t, e, f]); };
    // the page comes back from the browser's Back/Forward cache: the line to Spider was cut while it was away
    on(window, 'pageshow', (e) => { if (!e.persisted) return; K.fixes.back++; reline(); if (globalThis.__spiderCrawler === K && !K.leaving) { onTop(); resize(); } });
    // its tab is shown again (or the computer woke up): drawn where it really is now (walks finish while nobody can see)
    on(document, 'visibilitychange', () => { if (document.hidden) return; if (K.port && !lineAlive()) reline(); onTop(); kick(); });
    on(document, 'resume', () => { if (K.port && !lineAlive()) reline(); onTop(); kick(); });
    // the graphics card was reset (often after sleep): the drawing comes back by itself, and it is drawn again at once
    on(cv, 'contextlost', () => { K.ctxLost = true; K.fixes.lost++; });
    on(cv, 'contextrestored', () => { K.ctxLost = false; K.fixes.restored++; resize(); draw(performance.now()); K.drawn = performance.now(); });
    // something of the page's own went into the top layer after it (a pop-up, a popover, full screen): back on top
    const later = () => setTimeout(() => { if (globalThis.__spiderCrawler === K && !K.leaving) onTop(); }, 0);
    on(document, 'toggle', (e) => { const t = e.target; if (t !== host && !(t && typeof t.id === 'string' && t.id.startsWith('spider-'))) later(); });
    on(document, 'fullscreenchange', later);
    globalThis.__spiderCrawler = K;
    return K;
  }
}
