// emblem.js -- Spider's living emblem: eight legs, a body in the colour of what
// Spider is doing, gold eyes that look where the work is. It moves only when the
// engine says Spider is working or waiting for you (motion follows real events,
// never decoration), stands still when idle, and never moves in Calm.

// The engine's live states (lib/engine.js signal) and how the emblem shows each.
export const STATES = ['idle', 'thinking', 'research', 'browser', 'desktop', 'python', 'tools', 'waiting', 'paused', 'done', 'error', 'loop'];

const KIND = {
  idle: 'still', paused: 'still',
  thinking: 'work', research: 'work', browser: 'work', desktop: 'work', python: 'work', tools: 'work', loop: 'work',
  waiting: 'alert', done: 'rest', error: 'hurt',
};
export function stateKind(state) { return KIND[state] || 'still'; }

// Fallback colours when there is no stylesheet (theme.css --state-* wins on a page).
export const STATE_COLOR = {
  idle: '#4dabf7', thinking: '#9775fa', research: '#9775fa', browser: '#4dabf7', desktop: '#ffa94d', python: '#3bc9db',
  tools: '#20c997', waiting: '#ffd43b', paused: '#ffd43b', done: '#51cf66', error: '#ff6b6b', loop: '#f783ac',
};
export function stateColor(state, el) {
  if (el && typeof getComputedStyle === 'function') {
    const v = getComputedStyle(el).getPropertyValue('--state-' + (STATE_COLOR[state] ? state : 'idle')).trim();
    if (v) return v;
  }
  return STATE_COLOR[state] || STATE_COLOR.idle;
}

// Words for each state, for people who cannot tell colours apart (and screen readers).
export const STATE_WORD = {
  idle: 'Idle', thinking: 'Thinking', research: 'Researching', browser: 'Working in the browser', desktop: 'Working on Windows',
  python: 'Running Python', tools: 'Using a skill or tool', waiting: 'Waiting for you', paused: 'Paused', done: 'Done',
  error: 'Stopped with a problem', loop: 'Boba loop',
};

// The eight legs: [base angle from the side (radians, + toward the back), bend at the knee].
const LEGS = [[-0.95, -0.55], [-0.35, -0.25], [0.25, 0.3], [0.85, 0.6]];

// Leg angles at time t (ms): pure, so tests can check that idle never moves.
export function legAngles(kind, t = 0) {
  const out = [];
  const w = (2 * Math.PI * 1.6) / 1000;                 // 1.6 steps a second while working
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i < 4; i++) {
      let [base, bend] = LEGS[i];
      let reach = 1;
      if (kind === 'work') base += 0.13 * Math.sin(w * t + ((i + side) % 2 ? Math.PI : 0));
      else if (kind === 'alert') { if (i === 0) { base -= 0.28; bend -= 0.15; } base += 0.03 * Math.sin(w * 2.2 * t + i); }
      else if (kind === 'hurt') { reach = 0.82; base *= 0.8; bend *= 1.3; }
      else if (kind === 'rest') { base *= 1.08; bend *= 0.85; }
      out.push({ side: side ? -1 : 1, i, base, bend, reach });
    }
  }
  return out;
}

export function moves(kind) { return kind === 'work' || kind === 'alert'; }

// Draw the spider centred at (x, y), `size` across, facing up.
export function drawSpider(ctx, x, y, size, o = {}) {
  const color = o.color || STATE_COLOR.idle;
  const eye = o.eye || '#ffd43b';
  const kind = o.kind || 'still';
  const s = size;
  const lk = o.look || { x: 0, y: -1 };
  ctx.save();
  ctx.translate(x, y);
  if (o.glow !== false) {
    const g = ctx.createRadialGradient(0, 0, s * 0.05, 0, 0, s * 0.62);
    g.addColorStop(0, hexA(color, o.light ? 0.22 : 0.38));
    g.addColorStop(1, hexA(color, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.62, 0, Math.PI * 2); ctx.fill();
  }
  // legs
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, s * 0.05);
  const attachY = [-0.2, -0.12, -0.04, 0.04];
  for (const L of legAngles(kind, o.t || 0)) {
    const ax = L.side * s * 0.08, ay = attachY[L.i] * s;
    const f = s * 0.26 * L.reach, ti = s * 0.3 * L.reach;
    const a1 = L.base, a2 = L.base + L.bend;
    const kx = ax + L.side * Math.cos(a1) * f, ky = ay + Math.sin(a1) * f;
    const tx = kx + L.side * Math.cos(a2) * ti, ty = ky + Math.sin(a2) * ti;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(kx, ky - s * 0.04); ctx.lineTo(tx, ty); ctx.stroke();
  }
  // abdomen and head
  const body = ctx.createLinearGradient(0, -s * 0.3, 0, s * 0.45);
  body.addColorStop(0, shade(color, o.light ? -0.05 : 0.18));
  body.addColorStop(1, shade(color, -0.35));
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, s * 0.17, s * 0.17, s * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -s * 0.13, s * 0.12, s * 0.115, 0, 0, Math.PI * 2); ctx.fill();
  // a small gold mark on the back: the Caveman Focus spider
  ctx.fillStyle = hexA(eye, 0.75);
  ctx.beginPath(); ctx.moveTo(0, s * 0.08); ctx.lineTo(s * 0.045, s * 0.17); ctx.lineTo(0, s * 0.26); ctx.lineTo(-s * 0.045, s * 0.17); ctx.closePath(); ctx.fill();
  // eyes, looking toward the work
  const len = Math.hypot(lk.x, lk.y) || 1;
  const px = (lk.x / len) * s * 0.014, py = (lk.y / len) * s * 0.014;
  for (const ex of [-0.048, 0.048]) {
    ctx.fillStyle = eye;
    ctx.beginPath(); ctx.arc(ex * s, -s * 0.17, s * 0.034, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(10,12,24,.85)';
    ctx.beginPath(); ctx.arc(ex * s + px, -s * 0.17 + py, s * 0.015, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// "#4dabf7" or "rgb(...)" with alpha a.
// 6.6.2: the screen's scale changed (the window moved to a sharper or plainer screen, or the page zoom changed):
// fn runs, so a picture is drawn sharp again at the new scale. A size watcher misses this: the size stays the same.
// Nothing happens where there is no screen (the Node tests). Returns a function that stops listening.
export function onScale(fn) {
  if (typeof matchMedia !== 'function') return () => {};
  let mq = null, off = false;
  const fire = () => { if (off) return; arm(); try { fn(); } catch (e) { /* the next draw tries again */ } };
  const arm = () => {
    if (mq) mq.removeEventListener('change', fire);
    mq = matchMedia(`(resolution: ${globalThis.devicePixelRatio || 1}dppx)`);
    mq.addEventListener('change', fire);
  };
  arm();
  return () => { off = true; if (mq) mq.removeEventListener('change', fire); };
}

export function hexA(c, a) {
  const rgb = toRgb(c);
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}
function shade(c, k) {
  const [r, g, b] = toRgb(c);
  const f = (v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export function toRgb(c) {
  const s = String(c || '').trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) return m[1].split('').map((h) => parseInt(h + h, 16));
  m = /^#([0-9a-f]{6})/i.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = /^rgba?\(([^)]+)\)/i.exec(s);
  if (m) return m[1].split(',').slice(0, 3).map((v) => Math.round(Number(v.trim()) || 0));
  return [77, 171, 247];
}

// The emblem in a small canvas (the panel's header). Draws once per change;
// runs frames only while Spider works or waits, at most ~24 a second.
export class Emblem {
  constructor(canvas, opts = {}) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = opts.size || 28;
    this.state = 'idle';
    canvas.dataset.state = 'idle';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Spider: ' + STATE_WORD.idle);
    canvas.title = 'Spider: ' + STATE_WORD.idle;
    this.look = { x: 0, y: -1 };
    this.calm = () => (opts.calm ? opts.calm() : false);
    this.raf = 0;
    this.last = 0;
    const dpr = Math.min(2, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1);
    canvas.width = Math.round(this.size * dpr); canvas.height = Math.round(this.size * dpr);
    canvas.style.width = canvas.style.height = this.size + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.tick = (t) => {
      this.raf = 0;
      if (!this.animating()) { this.draw(0); return; }
      if (t - this.last >= 40) { this.last = t; this.draw(t); }
      this.raf = requestAnimationFrame(this.tick);
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => this.kick());
    this.draw(0);
  }
  animating() { return moves(stateKind(this.state)) && !this.calm() && !(typeof document !== 'undefined' && document.hidden); }
  set(state) {
    const s = STATE_COLOR[state] ? state : 'idle';
    if (s === this.state) return;
    this.state = s;
    this.c.dataset.state = s;
    this.c.setAttribute('aria-label', 'Spider: ' + STATE_WORD[s]);
    this.c.title = 'Spider: ' + STATE_WORD[s];
    this.kick();
  }
  lookAt(x, y) { this.look = { x, y }; if (!this.raf) this.draw(this.last); }
  kick() { if (this.animating()) { if (!this.raf) this.raf = requestAnimationFrame(this.tick); } else this.draw(0); }
  draw(t) {
    const light = typeof document !== 'undefined' && document.body && document.body.classList.contains('light');
    this.ctx.clearRect(0, 0, this.size, this.size);
    drawSpider(this.ctx, this.size / 2, this.size / 2 + 1, this.size * 0.92, {
      color: stateColor(this.state, this.c), eye: light ? '#b07800' : '#ffd43b', kind: stateKind(this.state), t, look: this.look, light,
    });
  }
}
