// sphere.js -- SPHERE: the navigable map of Caveman Focus, drawn only from
// Spider's real records. Every node opens the record behind it. Light and
// movement follow Spider's real state (the live events the engine sends);
// nothing animates to pretend work is happening.

import { Silk } from './lib/silk.js';
import { Helper } from './lib/helper.js';
import { buildGraph } from './lib/graph.js';
import { board, environments, COLORS } from './lib/status.js';
import { byId as blockById } from './lib/blocks.js';
import * as R from './lib/records.js';
import * as SK from './lib/skills.js';
import * as SC from './lib/schedule.js';
import { loadAdapters } from './lib/ai.js';
import * as SP from './lib/spin.js';
import { drawSpider, stateKind, stateColor, STATE_WORD, toRgb } from './lib/emblem.js';
import * as LOOK from './lib/look.js';
import { ROUTES } from './lib/brain.js';
import * as SET from './lib/settings.js';
import { clean } from './lib/util.js';
import { stepKind } from './lib/live.js';
import { SWARM_COLORS } from './lib/engine-swarm.js';
import { WebView, showChanges } from './lib/web-draw.js';
import { knotWords } from './lib/web.js';
import { MovesView, showMoves, movesLegend, showLight } from './lib/moves-draw.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const TYPE = {
  spider: { r: 15, c: '#4dabf7', name: 'Spider' }, project: { r: 11, c: '#ffd43b', name: 'Project' }, hub: { r: 8.5, c: '#a5d8ff', name: 'Part of Spider' },
  loop: { r: 6, c: '#f783ac', name: 'Work loop' }, task: { r: 4.6, c: '#b197fc', name: 'Task' }, site: { r: 4.2, c: '#74c0fc', name: 'Website' },
  ai: { r: 6, c: '#da77f2', name: 'AI brain' }, script: { r: 5.5, c: '#3bc9db', name: 'Python script' }, run: { r: 3.4, c: '#66d9e8', name: 'Python run' },
  tool: { r: 5.8, c: '#ffa94d', name: 'Tool' }, skill: { r: 5.6, c: '#20c997', name: 'Skill' }, schedule: { r: 5.4, c: '#ffd8a8', name: 'Schedule' }, group: { r: 6.2, c: '#91a7ff', name: 'MILLENNIUM pieces' }, block: { r: 5, c: '#ff6b6b', name: 'Failing piece' },
  evidence: { r: 5, c: '#8ce99a', name: 'Evidence' }, action: { r: 6, c: '#ffc078', name: 'Needs you' },
};
const RING = { done: '#51cf66', failed: '#ff6b6b', attention: '#ffc078', active: '#ffd43b' };
const SECTOR = { project: [-60, 0], hub: [0, 0], loop: [-35, 40], task: [-10, 70], site: [20, 150], ai: [-25, -70], script: [35, -120], run: [50, -150],
  tool: [10, -160], skill: [-15, -130], schedule: [25, 40], group: [45, 100], block: [60, 120], evidence: [55, 60], action: [-50, -20] };

let silk, helper, settings = {}, adapters = {};
let G = { nodes: [], edges: [] }, nodeById = new Map(), adj = new Map();
const pos = new Map();                  // id -> {x,y,z}, kept across rebuilds so the map stays put
const born = new Map();                 // id -> time it first appeared (short scale-in)
let yaw = 0.4, pitch = -0.25, zoom = 1, target = null, selected = null, hover = null, history = [], calm = false;
let live = { state: 'idle' }, flash = new Map(), envs = [], myBoard = null, labBoard = null, lastFrame = 0, dirty = true;
const canvas = $('#sky'), ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, R0 = 200;
const sprites = new Map();
// Colours come from theme.css, so SPHERE follows the owner's theme (5.0).
let pal = LOOK.palette();
const rgb = (c) => toRgb(c).join(',');
function shade(c, k) { const f = (v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)); return '#' + toRgb(c).map((v) => f(v).toString(16).padStart(2, '0')).join(''); }
const ink = (c) => (pal.light ? shade(c, -0.4) : c);     // pastel node colours, darkened for Daylight Ops
const LIVE_WORK = ['thinking', 'research', 'python', 'browser', 'desktop', 'tools'];
// Subtle deep-space background stars (deterministic so the backdrop stays calm).
const STARS = Array.from({ length: 110 }, (_, i) => ({
  x: ((i * 73.137) % 100) / 100, y: ((i * 41.913 + 17) % 100) / 100,
  r: 0.5 + (i % 3) * 0.45, a: 0.14 + (i % 5) * 0.08, p: i * 0.7,
}));

function sprite(color) {
  if (sprites.has(color)) return sprites.get(color);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, color); gr.addColorStop(0.25, color + 'cc'); gr.addColorStop(0.6, color + '33'); gr.addColorStop(1, color + '00');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  sprites.set(color, c);
  return c;
}

// ---------------------------------------------------------------- data
async function gather() {
  const out = { entries: [], tools: {}, scripts: [], runs: [], current: null, aiChecks: null };
  try { out.entries = await silk.entries(); } catch (e) { /* no silk yet */ }
  out.tools = await R.loadTools();
  out.skills = await SK.loadSkills();
  out.schedules = await SC.loadSchedules();
  out.current = await R.loadCurrent();
  const checks = await R.loadAiChecks();
  const mine = Object.values(checks).find((c) => !c.env.lab);
  out.aiChecks = mine || null;
  if (helper.ready || helper.state === 'unknown') {
    try {
      await helper.connect();
      if (helper.ready) {
        out.scripts = (await helper.call('scripts.list', {}, 8000)).scripts || [];
        out.runs = (await helper.call('runs.list', { limit: 30 }, 8000)).runs || [];
      }
    } catch (e) { /* helper not set up */ }
  }
  envs = await environments();
  const pc = envs.find((e) => !e.env.lab);
  const lab = envs.find((e) => e.env.lab);
  myBoard = board(pc ? pc.records : []);
  labBoard = lab ? board(lab.records) : null;
  return out;
}

async function rebuild() {
  const d = await gather();
  const g = buildGraph(Object.assign(d, { settings, adapters, board: myBoard, labBoard, envs, live, helper, stageOf: R.toolStage, skillStage: SK.stageOf, showSelftests: $('#selftests').checked }));
  G = g;
  nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  adj = new Map(g.nodes.map((n) => [n.id, []]));
  for (const e of g.edges) { adj.get(e.a).push({ id: e.b, kind: e.kind, out: true }); adj.get(e.b).push({ id: e.a, kind: e.kind, out: false }); }
  layout();
  renderRail();
  renderEvents(d.entries);
  if (selected && !nodeById.has(selected)) selected = null;
  if (selected) showInfo(nodeById.get(selected), false);
  if (!$('#list').classList.contains('hidden')) renderList();
  $('#subtitle').textContent = `${g.nodes.length} things, ${g.edges.length} connections, from silk (${d.entries.length} entries), tools, scripts and evidence`;
  dirty = true;
}

// Related things settle near each other on the sphere (a short force layout,
// started from where each thing was last time).
function layout() {
  const now = performance.now();
  const ns = G.nodes;
  ns.forEach((n, i) => {
    if (pos.has(n.id)) return;
    born.set(n.id, now);
    if (n.id === 'spider') { pos.set(n.id, { x: 0, y: 0, z: 0 }); return; }
    const [lat0, lon0] = SECTOR[n.type] || [0, 0];
    const k = i * 2.39996;
    const lat = (lat0 + Math.sin(k) * 18) * Math.PI / 180, lon = (lon0 + Math.cos(k) * 26) * Math.PI / 180;
    const r = n.type === 'hub' ? 0.62 : 1;
    pos.set(n.id, { x: r * Math.cos(lat) * Math.sin(lon), y: r * Math.sin(lat), z: r * Math.cos(lat) * Math.cos(lon) });
  });
  const P = ns.map((n) => pos.get(n.id));
  const idx = new Map(ns.map((n, i) => [n.id, i]));
  for (let it = 0; it < 90; it++) {
    const F = P.map(() => ({ x: 0, y: 0, z: 0 }));
    for (let i = 0; i < P.length; i++) {
      for (let j = i + 1; j < P.length; j++) {
        const dx = P[i].x - P[j].x, dy = P[i].y - P[j].y, dz = P[i].z - P[j].z;
        const d2 = dx * dx + dy * dy + dz * dz + 0.0004;
        if (d2 > 0.5) continue;
        const f = 0.0016 / d2;
        F[i].x += dx * f; F[i].y += dy * f; F[i].z += dz * f;
        F[j].x -= dx * f; F[j].y -= dy * f; F[j].z -= dz * f;
      }
    }
    for (const e of G.edges) {
      const a = idx.get(e.a), b = idx.get(e.b);
      if (ns[a].id === 'spider' || ns[b].id === 'spider') continue;
      const dx = P[b].x - P[a].x, dy = P[b].y - P[a].y, dz = P[b].z - P[a].z;
      const f = 0.02;
      F[a].x += dx * f; F[a].y += dy * f; F[a].z += dz * f;
      F[b].x -= dx * f; F[b].y -= dy * f; F[b].z -= dz * f;
    }
    ns.forEach((n, i) => {
      if (n.id === 'spider') return;
      const p = P[i];
      p.x += F[i].x; p.y += F[i].y; p.z += F[i].z;
      const r = n.type === 'hub' ? 0.62 : (n.type === 'project' ? 0.85 : 1);
      const len = Math.hypot(p.x, p.y, p.z) || 1;
      p.x *= r / len; p.y *= r / len; p.z *= r / len;
    });
  }
}

// ---------------------------------------------------------------- drawing
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1);
  const r = canvas.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  R0 = Math.min(W, H) * 0.38;
  dirty = true;
}

function project(p) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = p.x * cy + p.z * sy, z1 = -p.x * sy + p.z * cy;
  const y2 = p.y * cp - z1 * sp, z2 = p.y * sp + z1 * cp;
  const D = 3.2, s = D / (D + z2);
  return { x: W / 2 + x1 * s * R0 * zoom, y: H / 2 + y2 * s * R0 * zoom, s, z: z2 };
}

const focusSet = () => {
  if (!selected) return null;
  const f = new Set([selected]);
  for (const n of adj.get(selected) || []) f.add(n.id);
  return f;
};

function liveHost() { try { return live.url ? new URL(live.url).host : ''; } catch (e) { return ''; } }

function draw(t) {
  ctx.clearRect(0, 0, W, H);
  // Subtle deep-space starfield (hidden in Calm and in daylight).
  if (!calm && !pal.light) {
    for (const s of STARS) {
      const tw = 0.65 + 0.35 * Math.sin(t * 0.0012 + s.p);
      ctx.fillStyle = `rgba(195,218,255,${(s.a * tw).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2); ctx.fill();
    }
  }
  // the sphere's shell
  const g0 = ctx.createRadialGradient(W / 2, H / 2, R0 * zoom * 0.2, W / 2, H / 2, R0 * zoom * 1.15);
  g0.addColorStop(0, `rgba(${rgb(pal.blue)},${pal.light ? 0.05 : 0.10})`); g0.addColorStop(0.85, `rgba(${rgb(pal.violet)},${pal.light ? 0.04 : 0.06})`); g0.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g0; ctx.beginPath(); ctx.arc(W / 2, H / 2, R0 * zoom * 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(${rgb(pal.blue)},${pal.light ? 0.18 : 0.12})`; ctx.lineWidth = 1;
  for (let k = -2; k <= 2; k++) {               // a few latitude rings, rotated with the sphere
    ctx.beginPath();
    for (let a = 0; a <= 64; a++) {
      const lat = k * 0.45, lon = a / 64 * Math.PI * 2;
      const q = project({ x: Math.cos(lat) * Math.sin(lon), y: Math.sin(lat), z: Math.cos(lat) * Math.cos(lon) });
      if (a === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
  }
  const P = new Map();
  for (const n of G.nodes) P.set(n.id, project(pos.get(n.id)));
  const F = focusSet();
  const pyOn = live.state === 'python', host = liveHost();
  const tnode = live.tid ? 'task:' + live.tid : null;
  const waiting = live.state === 'waiting';
  // connections
  for (const e of G.edges) {
    const a = P.get(e.a), b = P.get(e.b);
    if (!a || !b) continue;
    const sel = F && (e.a === selected || e.b === selected);
    const liveEdge = (live.tid && (e.a === tnode || e.b === tnode)) && ['thinking', 'research', 'browser', 'python', 'desktop', 'tools', 'waiting'].includes(live.state);
    let alpha = F ? (sel ? 0.9 : 0.05) : (pal.light ? 0.22 : 0.13);
    let col = sel ? rgb(pal.gold) : rgb(pal.blue);
    if (liveEdge) { col = pyOn ? rgb(pal.cyan) : (waiting ? rgb(pal.gold) : rgb(pal.violet)); alpha = Math.max(alpha, 0.55); }
    const depth = Math.min(a.s, b.s);
    ctx.strokeStyle = `rgba(${col},${alpha * Math.min(1, depth)})`;
    ctx.lineWidth = sel || liveEdge ? 1.6 : 1;
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    const mx = (a.x + b.x) / 2 + (H / 2 - (a.y + b.y) / 2) * 0.06, my = (a.y + b.y) / 2 + ((a.x + b.x) / 2 - W / 2) * 0.06;
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
    if (liveEdge && !calm && !waiting) {       // the work travelling to the task (it rests while Spider waits for you)
      const u = ((t * 0.0009) % 1);
      const inv = 1 - u;
      const px = inv * inv * a.x + 2 * inv * u * mx + u * u * b.x;
      const py = inv * inv * a.y + 2 * inv * u * my + u * u * b.y;
      ctx.fillStyle = pyOn ? pal.cyan : pal.gold;
      ctx.beginPath(); ctx.arc(px, py, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // nodes, back to front
  const order = G.nodes.slice().sort((m, n) => P.get(n.id).z - P.get(m.id).z);
  const ring = { done: pal.green, failed: pal.red, attention: pal.amber, active: pal.gold };
  for (const n of order) {
    const p = P.get(n.id);
    const T = TYPE[n.type] || TYPE.task;
    let color = ink(n.type === 'group' && n.data.group ? n.data.group.color : T.c);
    let r = T.r * p.s * (0.75 + 0.25 * zoom);
    const age = t - (born.get(n.id) || 0);
    if (age < 600) r *= Math.max(0.2, age / 600);
    let a = F ? (F.has(n.id) ? 1 : 0.22) : (p.z > 0.3 ? 0.55 : 1);
    if (n.id === 'spider') color = stateColor(live.state || 'idle', document.body);
    const lit = (n.id === 'hub:python' && pyOn) || (n.id === 'hub:browser' && live.state === 'browser') || (n.id === 'hub:desktop' && live.state === 'desktop')
      || (n.id === 'site:' + host && ['browser', 'thinking', 'waiting'].includes(live.state)) || (n.id === tnode && live.state !== 'idle');
    const glow = r * (lit ? 5.2 : 3.4);
    ctx.globalAlpha = a * (pal.light ? 0.5 : 1);
    ctx.drawImage(sprite(color), p.x - glow, p.y - glow, glow * 2, glow * 2);
    ctx.globalAlpha = a;
    if (n.id === 'spider') {                    // Spider itself: the living emblem, its eyes on the task it works on
      const tp = tnode && P.get(tnode);
      const look = tp ? { x: tp.x - p.x, y: tp.y - p.y } : { x: 0, y: -1 };
      drawSpider(ctx, p.x, p.y, r * 4.4, { color, eye: pal.gold, kind: calm ? 'still' : stateKind(live.state || 'idle'), t, look, glow: false, light: pal.light });
    } else {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
    if (n.status && ring[n.status]) {
      ctx.strokeStyle = ring[n.status]; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 2.5, 0, Math.PI * 2); ctx.stroke();
    }
    if (n.id === 'spider' && LIVE_WORK.includes(live.state) && !calm) {   // real work: a scanning arc
      const k = (t / 700) % (Math.PI * 2);
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.4, k, k + 1.6); ctx.stroke();
    }
    // a pulse where something really happens: gold where Spider waits for you, cyan for Python, amber for Windows
    const pulse = (c) => {
      const k = calm ? 0.4 : (Math.sin(t / 240) + 1) / 2;
      ctx.strokeStyle = c; ctx.globalAlpha = a * (0.35 + 0.55 * (1 - k)); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 4 + k * 7, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = a;
    };
    if (waiting && (n.id === tnode || n.type === 'action')) pulse(pal.gold);
    if (n.id === 'hub:python' && pyOn) pulse(pal.cyan);
    if (n.id === 'hub:desktop' && live.state === 'desktop') pulse(pal.amber);
    const fl = flash.get(n.id);
    if (fl && t - fl.at < 2200) {                // a real event just happened here
      const q = (t - fl.at) / 2200;
      ctx.strokeStyle = fl.color; ctx.globalAlpha = a * (1 - q); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 4 + q * 26, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = a;
    }
    if (n.id === selected) { ctx.strokeStyle = pal.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, (n.id === 'spider' ? r * 2.3 : r) + 5, 0, Math.PI * 2); ctx.stroke(); }
    const label = n.hub || n.id === selected || n.id === hover || (F && F.has(n.id)) || zoom > 1.6;
    if (label) {
      ctx.globalAlpha = Math.min(1, a + 0.1);
      ctx.fillStyle = pal.ink; ctx.font = `${n.hub ? 600 : 400} ${n.type === 'spider' ? 13 : 11}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      const txt = n.label.length > 34 ? n.label.slice(0, 33) + '…' : n.label;
      ctx.fillText(txt, p.x, p.y - (n.id === 'spider' ? r * 2.4 : r) - 7);
    }
    ctx.globalAlpha = 1;
    n._p = p; n._r = n.id === 'spider' ? r * 2 : r;
  }
}

function frame(t) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const animating = spin.on || !!target || (!calm && !selected && !dragging) || flash.size || (!calm && (LIVE_WORK.includes(live.state) || live.state === 'waiting'));
  if (!animating && !dirty) return;
  const dt = lastFrame ? Math.min(50, Math.max(8, t - lastFrame)) : 16.67;
  lastFrame = t;
  const turns = SP.turnsDone(spin);
  const spun = turns - spinTurns;           // real turns since the last frame (the count is from the clock)
  spinTurns = turns;
  if (spun && !dragging) yaw += spin.dir * spun * Math.PI * 2;   // the Spin card: you asked for it, so it turns even in Calm
  if (target && spin.on) target.yaw = yaw;  // while it spins, the spin decides the turn; picking a thing only tilts
  if (target) {
    const k = calm ? 1 : Math.min(1, 1 - Math.pow(0.86, dt / 16.67));
    const step = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
    yaw = step(yaw, target.yaw); pitch = step(pitch, target.pitch);
    if (Math.abs(yaw - target.yaw) < 0.002 && Math.abs(pitch - target.pitch) < 0.002) target = null;
  } else if (!spin.on && !calm && !selected && !dragging) {
    yaw += 0.0008 * (dt / 16.67);                // smooth 60fps slow drift while nothing is selected
  }
  if (spin.on) { if (SP.finished(spin)) setSpin({ on: false }, spin.by || 'SPHERE'); else renderSpin(false); }
  for (const [k, v] of flash) if (t - v.at > 2300) flash.delete(k);
  draw(t);
  dirty = false;
}

// ---------------------------------------------------------------- interaction
let dragging = false, downAt = null, moved = 0;
canvas.addEventListener('pointerdown', (e) => { downAt = { x: e.clientX, y: e.clientY, yaw, pitch }; moved = 0; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  if (downAt) {
    const dx = e.clientX - downAt.x, dy = e.clientY - downAt.y;
    moved = Math.max(moved, Math.abs(dx) + Math.abs(dy));
    if (moved > 4) { dragging = true; canvas.classList.add('drag'); target = null; yaw = downAt.yaw + dx * 0.006; pitch = Math.max(-1.4, Math.min(1.4, downAt.pitch + dy * 0.006)); dirty = true; }
    return;
  }
  const n = hit(e.clientX - r.left, e.clientY - r.top);
  const id = n ? n.id : null;
  if (id !== hover) { hover = id; dirty = true; }
  const tip = $('#tip');
  if (n) { tip.textContent = `${(TYPE[n.type] || {}).name || n.type}: ${n.label}`; tip.style.left = (e.clientX - r.left + 12) + 'px'; tip.style.top = (e.clientY - r.top + 12) + 'px'; tip.classList.remove('hidden'); } else tip.classList.add('hidden');
});
canvas.addEventListener('pointerup', (e) => {
  const r = canvas.getBoundingClientRect();
  if (!dragging) { const n = hit(e.clientX - r.left, e.clientY - r.top); if (n) select(n.id); }
  dragging = false; downAt = null; canvas.classList.remove('drag');
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.6, Math.min(3, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); dirty = true; }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'ArrowLeft') yaw -= 0.15; else if (e.key === 'ArrowRight') yaw += 0.15;
  else if (e.key === 'ArrowUp') pitch -= 0.15; else if (e.key === 'ArrowDown') pitch += 0.15;
  else if (e.key === 'Escape') { selected = null; showInfo(null); } else return;
  dirty = true;
});

function hit(x, y) {
  let best = null, bd = 1e9;
  for (const n of G.nodes) {
    if (!n._p) continue;
    const d = Math.hypot(n._p.x - x, n._p.y - y);
    if (d < Math.max(7, n._r + 4) && (d < bd || (best && n._p.z < best._p.z - 0.05))) { best = n; bd = d; }
  }
  return best;
}

function select(id, keep) {
  const n = nodeById.get(id);
  if (!n) return false;
  selected = id;
  if (!keep && history[history.length - 1] !== id) history.push(id);
  if (history.length > 30) history.shift();
  const p = pos.get(id);
  // bring it round to the front, a little left of Spider's core so neither hides the other
  if (id !== 'spider' && p) target = { yaw: Math.atan2(p.x, -p.z) + 0.42, pitch: Math.atan2(-p.y, Math.hypot(p.x, p.z)) };
  showInfo(n, true);
  renderCrumbs();
  dirty = true;
  return true;
}

function renderCrumbs() {
  const ol = $('#crumbs');
  ol.replaceChildren(...history.slice(-8).map((id) => {
    const li = el('li', '', (nodeById.get(id) || { label: id }).label);
    li.onclick = () => select(id, true);
    return li;
  }));
}

// ---------------------------------------------------------------- the real record behind each node
function table(rows) {
  const t = el('table');
  for (const [k, v] of rows) {
    if (v == null || v === '') continue;
    const tr = el('tr'); tr.append(el('td', '', k)); const td = el('td'); if (v instanceof Node) td.append(v); else td.textContent = String(v); tr.append(td); t.append(tr);
  }
  return t;
}
const when = (iso) => (iso ? new Date(iso).toLocaleString() : '');

function relButtons(n) {
  const box = el('div', 'rel');
  const rel = (adj.get(n.id) || []).slice(0, 40);
  for (const r of rel) {
    const m = nodeById.get(r.id);
    if (!m) continue;
    const b = el('button', '', `${r.out ? '' : '← '}${r.kind}: ${m.label.slice(0, 38)}`);
    b.onclick = () => select(m.id);
    box.append(b);
  }
  return box;
}

async function helperButton(label, fn) {
  const b = el('button', '', label);
  b.onclick = async () => {
    b.disabled = true;
    try { await fn(b); } catch (e) { b.textContent = 'Could not load: ' + e.message; }
  };
  return b;
}

// ---------------------------------------------------------------- what you can do here (5.0)
// Every bubble leads somewhere: a working action, a clearly labelled set-up step,
// or words for what is missing. Actions only fill in the Spider panel or open one
// of its sheets: nothing runs until you press Go there.
function askPanel(cmd, extra) {
  return new Promise((resolve) => {
    let heard = false;
    const stop = R.listen((m) => { if (m && m.type === 'ack' && m.cmd === cmd) heard = true; });
    R.emit('cmd', Object.assign({ cmd }, extra || {}));
    setTimeout(() => { stop(); resolve(heard); }, 1200);
  });
}
function panelButton(label, cmd, extra, said) {
  const b = el('button', 'small', label);
  b.onclick = async () => {
    b.disabled = true;
    const ok = await askPanel(cmd, extra);
    b.disabled = false;
    const row = b.closest('.do-act, .do-setup, .do-missing');      // the note sits under the buttons, in the same row
    const note = row && row.querySelector('.donote');
    if (note) note.textContent = ok ? (said || 'Done: look at the Spider panel.') : 'Open the Spider panel first (click the Spider icon), then try again.';
  };
  return b;
}
function pageLink(label, href) { const a = el('a', 'btnlink', label); a.href = href; return a; }
function doHere(n) {
  const d = n.data || {};
  const ready = !!(helper && helper.ready);
  const fill = (mode, text) => ['prefill', { mode, text }, 'Filled in on the Spider panel. Check the words, then press Go there.'];
  const out = [];
  const act = (text, ...btns) => out.push({ kind: 'act', text, btns });
  const setup = (text, ...btns) => out.push({ kind: 'setup', text, btns });
  const missing = (text, ...btns) => out.push({ kind: 'missing', text, btns });
  const B = (label, [cmd, extra, said]) => panelButton(label, cmd, extra, said);
  switch (n.type) {
    case 'spider':
      if (live.state === 'waiting') act('Spider is waiting for your click on its panel (or the note on your desktop).');
      else act('Give Spider a job: the panel opens ready for your words.', B('Write a task', fill('do', '')));
      break;
    case 'project':
      if (!settings.bobaUrl) setup('A Boba loop for this project needs your Boba chat address first (panel, Boba loop).', B('Set it up', fill('loop', '')));
      else act(`Run the Boba work loop for ${n.label}: Boba hands Spider tasks one after another.`, B('Start a Boba loop', fill('loop', '')));
      break;
    case 'task':
      act('See every step, every yes and no, and every result in the ledger, or do the same task again.',
        B('Show its evidence', ['open', { sheet: 'silk', find: (n.id || '').replace(/^task:/, '') }, 'The ledger is open on the Spider panel, filtered to this task.']),
        B('Do it again', fill('do', d.text || '')));
      break;
    case 'loop': act('See this loop\'s lines in the ledger.', B('Show its evidence', ['open', { sheet: 'silk', find: (n.id || '').replace(/^loop:/, '') }, 'The ledger is open on the Spider panel.'])); break;
    case 'site': act(`Do something on ${d.host}: open it in a tab, then give Spider the task.`, B('Write a task for it', fill('do', `On ${d.host}, `))); break;
    case 'ai':
      act(`Ask ${n.label} (and your other AIs) a question, or check that you are signed in.`, B('Ask a question', fill('ask', '')), B('Check AIs', ['checkais', {}, 'Checking your AIs on the Spider panel.']));
      break;
    case 'hub':
      if (n.id === 'hub:python') {
        if (!ready) setup('Python needs the helper on this PC: set it up once.', B('How to set it up', ['open', { sheet: 'helper' }, 'The helper steps are open on the Spider panel.']));
        else act('Write, run and save Python on this PC (every script is shown before it runs).', pageLink('Open the Python workbench', 'workbench.html'));
      } else if (n.id === 'hub:desktop') {
        if (!ready) setup('Windows control needs the helper on this PC: set it up once.', B('How to set it up', ['open', { sheet: 'helper' }, 'The helper steps are open on the Spider panel.']));
        else if (helper.info && !helper.info.desktop) missing('Desktop control is not available here: ' + (helper.info.desktop_why || 'it needs Windows') + '.');
        else act('Give Spider a job on your Windows desktop.', B('Write a task', fill('do', 'On my Windows desktop, ')));
      } else if (n.id === 'hub:silk') act('Search the whole ledger, or have Python check every link of the chain.', B('Open the ledger', ['open', { sheet: 'silk' }, 'The ledger is open on the Spider panel.']));
      else if (n.id === 'hub:boba') {
        if (!settings.bobaUrl) setup('Set your Boba chat address once (panel, Boba loop).', B('Set it up', fill('loop', '')));
        else act('Run the Boba work loop.', B('Start a Boba loop', fill('loop', '')));
      } else if (n.id === 'hub:millennium') act('See what is proven on this PC, piece by piece.', pageLink('Open MILLENNIUM', 'millennium.html'));
      else if (n.id === 'hub:tools') act('Find a tool, a Python package or an AI skill for a job.', B('Find a tool', fill('tools', '')));
      else act('A part of Spider. Its settings are on the Settings page.', pageLink('Open Settings', 'settings.html'));
      break;
    case 'script':
      if (!ready) setup('Saved scripts run through the helper: set it up once.', B('How to set it up', ['open', { sheet: 'helper' }, 'The helper steps are open on the Spider panel.']));
      else act('Use this saved script in a task (it is shown again before it runs).', B('Use it in a task', fill('do', `Use the saved Python script ${d.name} to `)), pageLink('Open the workbench', 'workbench.html'));
      break;
    case 'run': act('Show what ran and what it printed (below), or open the workbench.', pageLink('Open the workbench', 'workbench.html')); break;
    case 'tool': {
      const st = R.toolStage(d);
      if (st === 'Found' || st === 'Understood') missing(`Not ready to use yet (${st}). ${d.requirements ? 'It needs: ' + [...(d.requirements.python || []), ...(d.requirements.commands || [])].join(', ') + '.' : 'Spider has not checked what it needs.'}`, B('Look into it', fill('tools', d.name || n.label)));
      else act(`Use ${d.name || n.label} in a task.`, B('Use it in a task', fill('do', `Use ${d.name || n.label} to `)));
      break;
    }
    case 'skill':
      if (d.enabled === false) setup('This skill is switched off. Switch it on in the panel\'s Skills sheet.', B('Open Skills', ['open', { sheet: 'skills' }, 'Skills are open on the Spider panel.']));
      else act('Use this skill in a task.', B('Use it', fill('do', `Use the skill "${n.label}": `)));
      break;
    case 'schedule': act('See or change your schedules.', B('Open Schedules', ['open', { sheet: 'sched' }, 'Schedules are open on the Spider panel.'])); break;
    case 'group': act('Open these pieces in MILLENNIUM.', pageLink('Open MILLENNIUM', 'millennium.html')); break;
    case 'block': missing(`This piece failed its last check${d.s && d.s.why ? ': ' + d.s.why : ''}.`, B('Prove it on this PC again', ['selftest', {}, 'The self-test plan is on the Spider panel: it asks before it starts.'])); break;
    case 'evidence': act('Open the proof board.', pageLink('Open MILLENNIUM', 'millennium.html')); break;
    case 'action': act('This needs you: answer on the Spider panel (or the note on your desktop).'); break;
    default: break;
  }
  return out;
}
// 5.0: every bubble leads somewhere: a working action, a setup step or what is missing.
function doCoverage() {
  const none = G.nodes.filter((n) => !doHere(n).length).map((n) => n.id);
  const kinds = { act: 0, setup: 0, missing: 0 };
  for (const n of G.nodes) for (const it of doHere(n)) kinds[it.kind]++;
  return { nodes: G.nodes.length, covered: G.nodes.length - none.length, none, kinds };
}
function doBox(n) {
  const items = doHere(n);
  if (!items.length) return null;
  const box = el('div', 'dohere');
  for (const it of items) {
    const row = el('div', 'do-' + it.kind);
    row.append(el('div', 'dok', { act: 'What you can do here', setup: 'Set up first', missing: 'What is missing' }[it.kind]), el('div', 'dot2', it.text));
    if (it.btns.length) { const b = el('div', 'dobtns'); b.append(...it.btns); row.append(b); }
    row.append(el('div', 'donote'));
    box.append(row);
  }
  return box;
}

async function showInfo(n, fresh) {
  const box = $('#info');
  if (!n) { box.replaceChildren(el('div', 'muted', 'Select anything on the sphere to see the real record behind it.')); return; }
  const d = n.data || {};
  const parts = [el('div', 'type', (TYPE[n.type] || {}).name || n.type), el('h3', '', n.label)];
  const doing = doBox(n);
  if (doing) parts.push(doing);
  const T = (rows) => parts.push(table(rows));
  switch (n.type) {
    case 'spider': {
      parts.push(el('p', '', `Spider ${R.VERSION}. Now: ${live.state}${live.task ? ' - ' + live.task : ''}.`));
      T([['Helper', helper.summary()], ['Tasks in silk', G.tasks.length], ['Loops', G.loops.length],
        ['MILLENNIUM here', myBoard ? Object.values(myBoard).filter((s) => s.color === 'GREEN').length + ' green pieces' : '-']]);
      break;
    }
    case 'project': {
      const ts = G.tasks.filter((t) => t.project === n.label).slice(-12).reverse();
      const ls = G.loops.filter((l) => l.project === n.label);
      T([['Work loops', ls.length], ['Last loop', ls.length ? `${ls[ls.length - 1].id}: ${ls[ls.length - 1].endNote || ls[ls.length - 1].status}` : 'none yet'], ['Boba chat', settings.project === n.label ? settings.bobaUrl : '']]);
      parts.push(el('h4', '', 'Recent tasks'));
      const st = el('div', 'steps');
      if (!ts.length) st.append(el('div', 'muted', 'No tasks recorded for this project yet. Boba loops and Find tools tag their tasks with the project.'));
      for (const t of ts) { const r = el('div'); r.append(el('b', '', t.id + ' ' + t.status + ': '), t.text.slice(0, 120)); r.style.cursor = 'pointer'; r.onclick = () => select('task:' + t.id); st.append(r); }
      parts.push(st);
      break;
    }
    case 'task': {
      T([['Task', d.text], ['Status', d.status + (d.note ? ' - ' + d.note : '')], ['Started', when(d.start)], ['Ended', when(d.end)],
        ['Brain', [...d.ais].join(', ')], ['Came from', d.from ? `${d.from} (loop ${d.loop}, run ${d.run})` : (d.selftest ? 'self-test' : 'you')],
        ['Resumed', d.resumes], ['Websites', [...d.sites].join(', ')], ['Python runs', d.runs.map((r) => `${r.run} ${r.name} exit=${r.exit} check=${r.check}`).join('; ')]]);
      parts.push(el('h4', '', `Steps in silk (${d.steps.length})`));
      const st = el('div', 'steps');
      for (const s of d.steps.slice(-40)) st.append(el('div', '', `#${s.n} ${s.actor === 'SPIDER' ? '' : s.actor + ' '}${s.text}`));
      parts.push(st);
      break;
    }
    case 'loop': T([['Project', d.project], ['Runs', d.runs.length + ' of up to ' + d.max], ['Status', d.status], ['Ended', d.endNote], ['Started', when(d.start)]]); break;
    case 'site': {
      const ts = G.tasks.filter((t) => t.sites.has(d.host));
      T([['Website', d.host], ['Tasks that worked on it', ts.length]]);
      break;
    }
    case 'ai': {
      const chk = await R.loadAiChecks();
      const mine = Object.values(chk).find((c) => !c.env.lab);
      const r = mine ? mine.results.find((x) => x.ai === d.name) : null;
      T([['Address', d.url], ['Last check', r ? (r.ready ? 'ready' : 'needs a login') + ' (' + when(mine.at) + ')' : 'not checked yet: Check AIs in the panel'],
        ['Brain for', G.tasks.filter((t) => t.ais.has(d.name)).length + ' task(s)']]);
      break;
    }
    case 'hub': {
      if (n.id === 'hub:python') {
        T([['Helper', helper.summary()], ['Workspace', helper.info && helper.info.workspace], ['Python', helper.info && `${helper.info.python} (${helper.info.executable})`]]);
        const a = el('a', '', 'Open the Python workbench'); a.href = 'workbench.html'; parts.push(a);
      } else if (n.id === 'hub:millennium') {
        const a = el('a', '', 'Open the MILLENNIUM board'); a.href = 'millennium.html'; parts.push(a);
        for (const e of envs) {
          const bd = board(e.records);
          const c = Object.values(bd).reduce((m, s) => (m[s.color]++, m), { GREEN: 0, YELLOW: 0, RED: 0, GRAY: 0 });
          parts.push(el('p', '', `${e.env.label}: ${c.GREEN} green, ${c.YELLOW} yellow, ${c.RED} red, ${c.GRAY} gray`));
        }
      } else if (n.id === 'hub:silk') {
        T([['Entries', silk.count], ['Chain', silk.broken || 'intact (checked in this browser)']]);
        parts.push(await helperButton('Have Python check every code', async (b) => {
          const r = await helper.call('silk.verify', { text: await silk.exportText() }, 30000);
          b.textContent = 'Python says: ' + r.msg;
        }));
      } else if (n.id === 'hub:boba') {
        T([['Boba chat', settings.bobaUrl || 'not set (Boba loop in the panel)'], ['Loops run', G.loops.length]]);
      } else if (n.id === 'hub:desktop') {
        T([['Desktop control', helper.info ? (helper.info.desktop ? 'available on this PC' : helper.info.desktop_why) : 'needs the helper']]);
      } else if (n.id === 'hub:tools') {
        const tools = Object.values(await R.loadTools());
        T([['Tool records', tools.length], ['By stage', R.STAGES.map((s) => `${s}: ${tools.filter((t) => R.toolStage(t) === s).length}`).join(', ')]]);
      }
      break;
    }
    case 'script': {
      T([['Purpose', d.purpose], ['Versions', (d.versions || []).map((v) => `v${v.v}${v.verified ? ' (check passed)' : ''}`).join(', ')],
        ['Runs', `${d.runs || 0} (${d.passes || 0} good, ${d.fails || 0} failed)`], ['Last run', d.last_run ? `${d.last_run} ${d.last_status}` : ''], ['Tool', d.tool]]);
      parts.push(await helperButton('Show the code', async (b) => {
        const g = await helper.call('scripts.get', { name: d.name }, 10000);
        const pre = el('pre', 'code'); pre.textContent = g.code; b.replaceWith(pre);
      }));
      break;
    }
    case 'run': {
      T([['Script', d.name], ['Purpose', d.purpose], ['Result', d.exit_code != null ? `exit ${d.exit_code}${d.timed_out ? ' (too long)' : ''}, ${d.seconds}s` : `exit ${d.exit}`],
        ['Check', d.expect ? `expected "${d.expect}": ${d.passed ? 'found' : 'not found'}` : (d.check || 'none')], ['Files made', (d.files || []).map((f) => f.name).join(', ')],
        ['Task', d.task], ['Folder', d.run_dir], ['When', when(d.at)]]);
      parts.push(await helperButton('Show code and output', async (b) => {
        const g = await helper.call('runs.get', { run: d.run }, 10000);
        const pre = el('pre', 'code'); pre.textContent = `# ${g.run} ${g.name}\n${g.code}\n\n# OUTPUT\n${g.stdout || '(nothing)'}${g.stderr ? '\n\n# ERRORS\n' + g.stderr : ''}`;
        b.replaceWith(pre);
      }));
      break;
    }
    case 'tool': {
      const c = R.stageChecks(d);
      const st = el('div', 'stages');
      for (const s of R.STAGES) st.append(el('span', c[s] ? 'y' : '', (c[s] ? '✓ ' : '✗ ') + s));
      parts.push(st);
      const lastCheck = [...(d.evidence || [])].reverse().find((e) => e.kind === 'available' || e.kind === 'missing');
      T([['Name', d.name], ['Source', d.source], ['Purpose', d.purpose], ['Type', d.type], ['Invocation', d.invocation],
        ['Requirements', d.requirements ? [...(d.requirements.python || []).map((x) => x + ' (Python)'), ...(d.requirements.commands || []).map((x) => x + ' (program)')].join(', ') : ''],
        ['Availability', lastCheck ? `${lastCheck.kind} - ${lastCheck.text || ''} (${when(lastCheck.at)})` : 'not checked yet'],
        ['Evidence', (d.evidence || []).filter((e) => ['passed', 'failed', 'ran'].includes(e.kind)).map((e) => `${e.kind}${e.run ? ' ' + e.run : ''}`).join(', ') || 'never run'],
        ['Reuse', `${(d.missions || []).length} task(s)${d.script ? ', saved script ' + d.script : ''}`], ['Procedure', d.procedure]]);
      break;
    }
    case 'skill': {
      const c = SK.stageChecks(d);
      const st = el('div', 'stages');
      for (const s of SK.STAGES) st.append(el('span', c[s] ? 'y' : '', (c[s] ? '✓ ' : '✗ ') + s));
      parts.push(st);
      T([['Kind', { learned: 'learned by doing', added: 'added by you', folder: 'a folder you dropped in', found: 'found online', written: 'written by the AI' }[d.kind] || d.kind],
        ['Description', d.description], ['Source', d.source], ['Worked / failed', `${d.wins || 0} / ${d.fails || 0}`],
        ['Saved steps', d.recipe ? `${d.recipe.steps.length} (replays on ${d.recipe.host || 'its start page'})` : 'none'], ['Files', (d.files || []).join(', ')], ['On', d.enabled === false ? 'off' : 'on']]);
      const pre = el('pre', 'code'); pre.textContent = String(d.instructions || '').slice(0, 4000); parts.push(pre);
      break;
    }
    case 'schedule': {
      T([['What', { task: 'a task', watch: 'watch a page', site: `read a site again (${d.pages || 20} pages) and say what changed`, loop: 'the Boba loop' }[d.kind]], ['When', SC.describeWhen(d.when)], ['Next', d.enabled && d.next ? new Date(d.next).toLocaleString() : 'off'],
        ['Task', d.text], ['Page', d.url], ['Watching for', d.phrase], ['Last run', d.last ? `${d.last.status}: ${d.last.note} (${when(d.last.at)})` : 'not yet'], ['Runs', d.runs || 0]]);
      break;
    }
    case 'group': {
      parts.push(el('p', 'muted', `This PC: ${d.counts.GREEN} green, ${d.counts.YELLOW} yellow, ${d.counts.RED} red, ${d.counts.GRAY} gray.`));
      for (const b of d.blocks) {
        const row = el('div', 'envstat');
        row.append(el('span', 'dot bg-' + b.s.color), el('b', 's-' + b.s.color, b.s.color), el('span', '', `${b.id} ${b.name}${b.lab ? ' (lab: ' + b.lab.color + ')' : ''}`));
        parts.push(row);
      }
      const a = el('a', '', 'Open these pieces in MILLENNIUM'); a.href = 'millennium.html'; parts.push(a);
      break;
    }
    case 'block': T([['Piece', d.block.name], ['Failed because', d.s.why], ['Depends on', d.block.deps.join(', ')]]); break;
    case 'evidence': T([['Environment', d.env.label], ['Records', d.n], ['Passed', d.pass], ['Failed', d.fail], ['Latest', when(d.last)]]); break;
    case 'action': T([['What', n.label], ['Details', d.why]]); break;
    default: break;
  }
  parts.push(el('h4', '', 'Connected to'), relButtons(n));
  box.replaceChildren(...parts);
  if (fresh) box.scrollTop = 0;
}

function renderRail() {
  const ul = $('#actions');
  const items = G.actions.map((id) => nodeById.get(id)).filter(Boolean);
  if (!items.length) { ul.replaceChildren(el('li', 'none', 'Nothing needs you right now.')); return; }
  ul.replaceChildren(...items.map((n) => {
    const li = el('li');
    li.append(el('b', '', n.label), n.data.why || '');
    li.onclick = () => { const t = n.data.target && nodeById.has(n.data.target) ? n.data.target : n.id; select(t); };
    return li;
  }));
}

function renderEvents(entries) {
  const box = $('#events');
  const last = (entries || []).slice(-10).reverse();
  box.replaceChildren(...last.map((e) => { const s = el('span'); s.append(el('span', 'k', e.timestamp.slice(11, 16)), e.summary.slice(0, 90)); return s; }));
}

function renderList() {
  const box = $('#list');
  const q = $('#search').value.trim().toLowerCase();
  const by = {};
  for (const n of G.nodes) if (!q || n.label.toLowerCase().includes(q)) (by[n.type] = by[n.type] || []).push(n);
  box.replaceChildren(...Object.entries(by).flatMap(([t, ns]) => [el('h5', '', `${(TYPE[t] || {}).name || t} (${ns.length})`),
    ...ns.map((n) => { const b = el('button', '', n.label + (n.status ? ` - ${n.status}` : '') + (n.stage ? ` - ${n.stage}` : '')); b.onclick = () => { select(n.id); }; return b; })]));
}

function renderMission() {
  const st = $('#m_state');
  st.textContent = live.state || 'idle';
  st.className = 'state ' + (live.state || 'idle');
  st.title = STATE_WORD[live.state] || '';
  const rt = live.next && live.route && ROUTES[live.route];
  const rbox = $('#m_route');
  if (rbox) rbox.replaceChildren(rt ? Object.assign(el('span', 'route ' + live.route, rt.word), { title: 'Goes to ' + rt.means }) : document.createTextNode('-'));
  const why = $('#m_why');
  if (why) {
    const d = live.state === 'waiting' && live.waitSetting && SET.def(live.waitSetting);
    why.textContent = live.state === 'waiting' ? (d ? `Waiting for your click, because of your setting "${d.label}".` : 'Waiting for your click.') : '';
    why.classList.toggle('hidden', live.state !== 'waiting');
  }
  $('#m_goal').textContent = live.task || (live.state === 'idle' ? 'Nothing running.' : '');
  $('#m_step').textContent = live.step || '-';
  $('#m_cap').textContent = live.cap || '-';
  $('#m_next').textContent = live.next || '-';
  $('#m_last').textContent = live.result || live.last || '-';
}

// ---------------------------------------------------------------- the swarm and the newest steps (6.1)
// A swarm's workers each say what they do on a line of their own (before 6.1 their events took
// turns in the card above, which flipped between them); the card stays the swarm itself. "Recent
// steps": the newest steps that ran, newest first, from the main task and every worker.
const workers = new Map();                 // worker number -> its live state
let trail = [];                            // { who, tid, step, kind, text, bad, at }
const TRAIL_MOST = 10;
const ENDED = new Set(['done', 'error', 'idle']);
const BAD = /^(FAILED|BLOCKED|SKIPPED|NOT DONE)/;
const asked = new Set();                   // task nodes a rebuild was already asked for
const colorOf = (n) => SWARM_COLORS[(Math.max(1, n) - 1) % SWARM_COLORS.length];

function noteStep(l, who) {
  trail.unshift({ who, tid: l.tid || '', step: l.step || 0, kind: stepKind(l.next), text: clean(l.last, 160), bad: BAD.test(String(l.last || '')), at: l.at || Date.now() });
  if (trail.length > TRAIL_MOST) trail.length = TRAIL_MOST;
  renderTrail();
}

function renderTrail() {
  const box = $('#m_trail');
  if (!box) return;
  $('#m_trailbox').classList.toggle('hidden', !trail.length);
  box.replaceChildren(...trail.map((t) => {
    const li = el('li', t.bad ? 'bad' : '');
    if (t.who) { const b = el('span', 'swn', String(t.who)); b.style.setProperty('--c', colorOf(t.who)); li.append(b); }
    li.append(el('b', '', String(t.step || '?')), document.createTextNode(t.text || t.kind));
    li.title = `${t.who ? 'Worker #' + t.who + ', ' : ''}${t.tid} step ${t.step || '?'}, ${new Date(t.at).toTimeString().slice(0, 8)}: ${t.text}`;
    return li;
  }));
}

// 6.5.3: the AI's plan ahead: the steps it planned in one reply that Spider has not done yet (each one done leaves
// the list; Spider checks each against the page first), and where Spider stopped the rest, with why. From the
// engine's live state only: nothing here is guessed.
function renderPlan(l) {
  const box = $('#m_planbox');
  if (!box) return;
  const ahead = Array.isArray(l.plan) ? l.plan : [], cut = Array.isArray(l.planCut) ? l.planCut : [];
  const ended = ENDED.has(l.state), stopped = !ahead.length && !!l.planStop && cut.length > 0;
  box.classList.toggle('hidden', !ahead.length && !stopped);
  if (!ahead.length && !stopped) return;
  const list = ahead.length ? ahead : cut, off = ended || stopped;
  $('#m_plan').replaceChildren(...list.slice(0, 8).map((t, i) => {
    const li = el('li', off ? 'cut' : '');
    li.append(el('b', '', i === 0 && !off ? 'next' : 'then'), document.createTextNode(clean(t, 160)));
    li.title = String(t);
    return li;
  }), ...(list.length > 8 ? [el('li', off ? 'cut' : '', `and ${list.length - 8} more`)] : []));
  const n = ahead.length;
  $('#m_planwhy').textContent = stopped ? `Spider stopped the AI's plan here: ${clean(l.planStop, 160)}.${ended ? ' The task has ended.' : ' It asks the AI about the page as it is now.'}`
    : ended ? `The task ended before ${n === 1 ? 'this planned step' : `these ${n} planned steps`}.`
    : `${n} step${n === 1 ? '' : 's'} the AI planned in the same reply, not done yet. Spider checks each against the page before doing it.`;
}

function renderWorkers() {
  const box = $('#m_workers');
  if (!box) return;
  const list = [...workers.entries()].sort((a, b) => a[0] - b[0]);
  $('#m_swarm').classList.toggle('hidden', !list.length);
  box.replaceChildren(...list.map(([n, w]) => {
    const li = el('li', ENDED.has(w.state) ? 'ended' : '');
    li.style.setProperty('--c', colorOf(n));
    const st = el('span', 'state ' + (w.state || 'idle'), w.state || 'idle');
    st.title = STATE_WORD[w.state] || '';
    li.append(el('span', 'swn', String(n)), el('b', '', w.tid || '-'), document.createTextNode(w.step ? ` · step ${w.step}` : ''), st);
    // 6.6: stop only this worker's task; the others carry on (it goes to the panel as "stop 2", like Stop above)
    if (!ENDED.has(w.state)) {
      const x = el('button', 'wstop', '■');
      x.title = `Stop only #${n}; the other tasks carry on`;
      x.setAttribute('aria-label', x.title);
      x.dataset.n = String(n);
      x.onclick = async (ev) => {
        ev.stopPropagation();
        x.disabled = true;
        const out = $('#m_reply');
        let r = null;
        try { r = await chrome.runtime.sendMessage({ type: 'sphere-command', command: 'stop ' + n }); } catch (e) { r = null; }
        if (out) out.textContent = r ? String(r.text || '') : 'Spider\'s panel is not open, so nothing heard that.';
      };
      li.append(x);
    }
    const sub = ENDED.has(w.state) ? (w.result || w.cap || '') : (w.next || w.cap || '');
    if (sub) li.append(el('div', 'sub', clean(sub, 140)));
    li.title = `Worker #${n}: ${clean(w.task || '', 200)}`;
    li.onclick = () => { if (w.tid && nodeById.has('task:' + w.tid)) select('task:' + w.tid); };
    return li;
  }));
}

function seeWorker(l, ran) {
  const n = Number(l.worker) || 0;
  if (!n) return;
  const prev = workers.get(n) || {};
  workers.set(n, l);
  if (ran) noteStep(l, n);
  const tnode = l.tid ? 'task:' + l.tid : null;
  if (tnode && l.state !== prev.state && (l.state === 'done' || l.state === 'error')) flash.set(tnode, { at: performance.now(), color: l.state === 'done' ? pal.green : pal.red });
  if (tnode && !nodeById.has(tnode) && !asked.has(tnode)) { asked.add(tnode); soon(300); }
  else if (l.state !== prev.state && ENDED.has(l.state)) soon();
  renderWorkers();
}

// Stop, Pause and Resume from here (6.0): the same as the panel's buttons. They go to Spider's
// panel, which says what it did in the line under them and writes it in the ledger (REMOTE).
function wireCommands() {
  for (const b of document.querySelectorAll('#mission [data-cmd]')) {
    b.addEventListener('click', async () => {
      const out = $('#m_reply');
      out.textContent = '...';
      let r = null;
      try { r = await chrome.runtime.sendMessage({ type: 'sphere-command', command: b.dataset.cmd }); } catch (e) { r = null; }
      out.textContent = r ? String(r.text || '') : 'Spider\'s panel is not open, so nothing heard that.';
    });
  }
}
wireCommands();

// ---------------------------------------------------------------- spin
// One spin for every SPHERE tab, the SPHERE website and Spider: chrome.storage
// holds it (lib/spin.js), and whichever view changes it, all of them follow.
let spin = SP.normSpin(null), spinTurns = 0, spinLine = '';

function applySpin(s) {
  const x = SP.normSpin(s);
  if (x.at < spin.at) return false;              // older than what this page has
  spin = x;
  spinTurns = SP.turnsDone(spin);                // only real progress turns the map, never a jump
  renderSpin(true);
  dirty = true;
  return true;
}

async function setSpin(patch, by = 'SPHERE') {
  const next = SP.change(spin, patch, by);
  applySpin(next);
  try { await chrome.storage.local.set({ [SP.SPIN_KEY]: next }); } catch (e) { /* storage not available */ }
  return next;
}

function renderSpin(full) {
  const line = SP.describeSpin(spin);
  if (line !== spinLine) { spinLine = line; $('#spinstate').textContent = line; }
  const bar = $('#spinbar');
  if (bar) {
    const showBar = spin.target > 0;
    bar.classList.toggle('hidden', !showBar);
    if (showBar) {
      const pct = Math.max(0, Math.min(100, (SP.turnsDone(spin) / spin.target) * 100));
      bar.firstElementChild.style.width = pct.toFixed(1) + '%';
    }
  }
  if (!full) return;
  $('#spin').classList.toggle('on', spin.on);
  $('#spin').setAttribute('aria-pressed', String(spin.on));
  $('#spinstop').disabled = !spin.on;
  $('#spindirname').textContent = spin.dir < 0 ? 'Left' : 'Right';
  if (document.activeElement !== $('#spinspeed')) $('#spinspeed').value = String(spin.rpm);
  $('#spinrpm').textContent = String(spin.rpm);
  if (document.activeElement !== $('#spinturns')) $('#spinturns').value = spin.target ? String(spin.target) : '';
  $('#spinby').textContent = spin.at ? `Last change: ${spin.by || 'SPHERE'}, ${new Date(spin.at).toLocaleTimeString()}` : '';
}

$('#spin').onclick = () => setSpin({ on: true, restart: true, target: SP.parseTurns($('#spinturns').value) });
$('#spinstop').onclick = () => setSpin({ on: false });
$('#spindir').onclick = () => setSpin({ dir: -spin.dir });
let speedTimer = null;
$('#spinspeed').addEventListener('input', () => {
  $('#spinrpm').textContent = String(SP.clampRpm($('#spinspeed').value));
  clearTimeout(speedTimer);
  speedTimer = setTimeout(() => setSpin({ rpm: SP.clampRpm($('#spinspeed').value) }), 120);
});
$('#spinspeed').addEventListener('change', () => { clearTimeout(speedTimer); setSpin({ rpm: SP.clampRpm($('#spinspeed').value) }); });
$('#spinturns').addEventListener('change', () => setSpin({ target: SP.parseTurns($('#spinturns').value) }));
$('#spinturns').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
try {
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[SP.SPIN_KEY]) applySpin(ch[SP.SPIN_KEY].newValue); });
} catch (e) { /* storage not available */ }
// A tab in the background draws nothing, but the spin still has to stop on time.
setInterval(() => { if (SP.finished(spin)) setSpin({ on: false }, spin.by || 'SPHERE'); }, 1000);

// ---------------------------------------------------------------- Spider's web (6.2)
// While Spider reads a site (Read site), the panel sends each thing it does; this card draws the same
// web, bigger. Opened in the middle of a read (or after one), it asks the panel for the web so far.
let web = null, webSeq = -1, webAsked = 0;
function webMake() {
  if (web) return web;
  web = new WebView($('#w_canvas'), { big: true, calm: () => calm, onPick: webPick,
    onOpen: (k) => { const u = k && (k.final || k.url); if (/^https?:/i.test(u || '')) window.open(u, '_blank', 'noopener'); } });
  return web;
}
function webPick(k) {
  const box = $('#w_info');
  if (!k) { const n = web ? web.web.readers : 1; box.textContent = 'Click a knot to see its page; double-click opens it.' + (n > 1 ? ` ${n} readers: each spider is one reader, and the page it reads glows in its colour.` : ''); return; }
  box.textContent = knotWords(k, web ? web.web.since : '');
}
function webShow() {
  const on = !!(web && web.web.list.length);
  $('#webcard').classList.toggle('hidden', !on);
  if (!on) return;
  const W = web.web;
  $('#w_host').textContent = W.host;
  $('#w_sum').textContent = W.summary() + (W.status ? ` · ${W.status === 'DONE' ? 'finished' : W.status.toLowerCase()}` : '');
  showChanges($('#w_chg'), W);                                           // 6.3: what changed since the last read
}
function webSync() {
  if (Date.now() - webAsked < 1500) return;
  webAsked = Date.now();
  R.emit('cmd', { cmd: 'web-sync' });
}
function webHeard(m) {
  if ('snap' in m) {                                   // the web so far (or none)
    if (m.snap) { webMake().load(m.snap); webPick(null); } else if (web) web.clear();     // none: the panel has none (switched off)
    webSeq = Number(m.seq) || 0;
    webShow();
    return;
  }
  if (!m.ev) return;
  if (m.ev.op === 'start' || (web && m.seq === webSeq + 1)) {
    webMake().apply(m.ev);
    if (m.ev.op === 'start') webPick(null);                          // (after the start: it says how many readers)
    webSeq = m.seq;
    webShow();
  } else webSync();                                    // joined late, or missed some: ask for the web so far
}

// 6.5: Spider at work, bigger. The panel sends each move; opened in the middle of a task (or after one),
// this card asks the panel for the moves so far. Only real moves are drawn (lib/moves-draw.js).
let mv = null, mvPick = null, mvAsked = 0, mvTotal = -1, mvOn = true;   // (6.5.5: mvOn, the panel's Spider at work switch)
// 6.5.1: when this page last heard from the panel, and how long without a word before the light says "Unknown"
// (Settings, Look and feel: "Seconds without a word before SPHERE says Unknown"; the panel sends it).
let mvHeardAt = null, mvQuiet = 20000, mvKnown = null;
const FROM_PANEL = new Set(['move', 'moves', 'beat', 'state', 'web', 'record', 'waiting', 'ack', 'moves-known', 'pulse', 'settle']);
const MV_HELP = 'Click a station, or Spider in the middle, to see what it is and its last move.';
function mvMake() {
  if (mv) return mv;
  mv = new MovesView($('#mvs_canvas'), { big: true, calm: () => calm, onPick: (s) => { mvPick = s; mvInfo(); } });
  mv.onFilm = () => mvShow();
  if (mvKnown) for (const [k, v] of Object.entries(mvKnown)) mv.log.know(k, v);
  movesLegend($('#mvs_key'));
  return mv;
}
function mvKnow(known) {
  if (!known || typeof known !== 'object') return;
  mvKnown = known;
  if (mv) { for (const [k, v] of Object.entries(known)) mv.log.know(k, v); if (!mv.film) mv.draw(); }
}
function mvLight() {
  if (!mv) return;
  showLight($('#mvs_light'), mv.light(Date.now(), mvHeardAt, mvQuiet));
  const b = $('#mvs_film');
  const on = !!mv.film;
  b.disabled = !(on || mv.filmOk());
  b.textContent = on ? '■ Stop the film' : '▶ Film';
  b.classList.toggle('on', on);
}
function mvInfo() { $('#mvs_info').textContent = mvPick === null || mvPick === undefined || !mv ? MV_HELP : mv.log.explain(mvPick); }
function mvShow() {
  const on = !!(mv && mvOn);                          // 6.5.5: before the first move, Spider resting (a soft blue glow, drawn once)
  $('#movescard').classList.toggle('hidden', !on);
  mvLight();                                          // its words stay true even while the card is hidden (switched off)
  if (!on) return;
  $('#mvs_sum').textContent = mv.log.summary();
  showMoves($('#mvs_list'), mv.log, 8);
  mvInfo();
}
function mvSync() {
  if (Date.now() - mvAsked < 1500) return;
  mvAsked = Date.now();
  R.emit('cmd', { cmd: 'moves-sync' });
}
function mvHeard(m) {
  if (m.type === 'moves-known') { mvKnow(m.known); return; }
  if (m.type === 'moves') { mvOn = m.on !== false; if (m.quiet) mvQuiet = Math.max(5, Number(m.quiet)) * 1000; mvKnow(m.known); mvMake().load(m.list || []); if (m.told && typeof m.told === 'object') mvMake().log.told = m.told; mvTotal = Number(m.total) || 0; mvShow(); return; }
  if (m.type === 'pulse') { mvMake().pulse(String(m.station || ''), m.what); mvShow(); return; }   // 6.5.2
  if (m.type === 'settle') { mvMake().settle(m.phase, { cap: m.cap, how: m.how, ms: m.ms }); return; }   // 6.5.5: the wait for the page, at Page
  if (!m.m) return;
  if (mvTotal >= 0 && Number(m.total) === mvTotal + 1) { mvMake().add(m.m); mvTotal = Number(m.total); mvShow(); }
  else mvSync();                                       // joined late, or missed one: ask for the moves so far
}

// ---------------------------------------------------------------- live
let rebuildTimer = null;
const soon = (ms = 700) => { clearTimeout(rebuildTimer); rebuildTimer = setTimeout(rebuild, ms); };

R.listen((m) => {
  if (!m) return;
  if (FROM_PANEL.has(m.type)) mvHeardAt = Date.now();                  // 6.5.1: the panel is there (the light's "Unknown" reads it)
  if (m.type === 'beat') { if (m.quiet) mvQuiet = Math.max(5, Number(m.quiet)) * 1000; if (mv && Number(m.total) !== mvTotal) mvSync(); return; }
  if (m.type === 'web') { webHeard(m); return; }
  if (m.type === 'move' || m.type === 'moves' || m.type === 'moves-known' || m.type === 'pulse' || m.type === 'settle') { mvHeard(m); return; }
  if (m.type === 'state' && m.live) {
    if (m.live.worker) { seeWorker(m.live, m.ran); dirty = true; return; }      // a swarm worker: its own line (6.1)
    const prev = live;
    live = m.live;
    if (live.tid && live.tid !== prev.tid && !ENDED.has(live.state)) {         // a new task (or swarm): a fresh list
      workers.clear(); trail = []; asked.clear(); renderWorkers(); renderTrail();
    }
    if (m.ran) noteStep(live, 0);
    renderPlan(live);
    renderMission();
    const tnode = live.tid ? 'task:' + live.tid : null;
    if (live.state === 'done' && prev.state !== 'done' && tnode) flash.set(tnode, { at: performance.now(), color: pal.green });
    if (live.state === 'error' && prev.state !== 'error' && tnode) flash.set(tnode, { at: performance.now(), color: pal.red });
    if (live.state === 'python' && prev.state !== 'python') flash.set('hub:python', { at: performance.now(), color: pal.cyan });
    if (tnode && !nodeById.has(tnode)) soon(300);
    else if (live.state !== prev.state && ['done', 'error', 'idle', 'waiting'].includes(live.state)) soon();
    dirty = true;
  }
  if (m.type === 'record') soon();
  if (m.type === 'waiting') soon(300);
});

// ---------------------------------------------------------------- start
$('#home').onclick = () => { const p = G.nodes.find((n) => n.type === 'project'); if (p) select(p.id); };
$('#back').onclick = () => { if (history.length > 1) { history.pop(); select(history[history.length - 1], true); } };
let pageCalm = false;
$('#calm').onclick = () => { pageCalm = !pageCalm; calm = LOOK.setPageCalm(pageCalm); $('#calm').classList.toggle('on', pageCalm); dirty = true; };
// The owner's Look and feel settings (theme, text size, Reduce motion), from any page.
LOOK.onLook(() => { pal = LOOK.palette(); sprites.clear(); calm = LOOK.calm(); dirty = true; });
$('#listbtn').onclick = () => { const l = $('#list'); l.classList.toggle('hidden'); $('#listbtn').classList.toggle('on', !l.classList.contains('hidden')); if (!l.classList.contains('hidden')) renderList(); };
$('#selftests').onchange = () => rebuild();
$('#search').addEventListener('input', () => { if (!$('#list').classList.contains('hidden')) renderList(); });
$('#search').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  const q = e.target.value.trim().toLowerCase();
  const n = G.nodes.find((x) => x.label.toLowerCase().includes(q));
  if (n) select(n.id);
});
addEventListener('resize', resize);

// "Prove it on this PC" asks this page to open a record and say what it shows.
const PROBE = new URLSearchParams(location.search).get('probe');
if (PROBE) {
  R.listen(async (m) => {
    if (!m || m.type !== 'probe-ask' || m.nonce !== PROBE || m.page !== 'sphere.html') return;
    if (m.selftests) { $('#selftests').checked = true; await rebuild(); }
    const ok = select(m.select);
    await new Promise((r) => setTimeout(r, 300));
    const box = $('#info .dohere');
    R.emit('probe-answer', { nonce: PROBE, page: 'sphere.html', selected: ok, info: $('#info').innerText,
      dohere: doCoverage(), dotext: box ? box.innerText : '' });
  });
}

window.sphere = {
  state: () => ({ nodes: G.nodes.length, edges: G.edges.length, selected, info: $('#info').innerText, live, actions: (G.actions || []).slice(), ids: G.nodes.map((n) => n.id),
    workers: [...workers.entries()].sort((a, b) => a[0] - b[0]).map(([n, w]) => ({ n, tid: w.tid || '', state: w.state || '', step: w.step || 0 })),
    trail: trail.map((t) => Object.assign({}, t)), web: web ? web.state() : null,
    moves: mv ? Object.assign(mv.state(), { shown: !$('#movescard').classList.contains('hidden'), lines: [...document.querySelectorAll('#mvs_list li')].map((li) => li.textContent),
      light: $('#mvs_light').textContent, lightKey: $('#mvs_light').dataset.key || '', heardAgo: mvHeardAt == null ? null : Date.now() - mvHeardAt, quietMs: mvQuiet }) : null }),
  select, rebuild,
  doCoverage,
  find: (q) => G.nodes.filter((n) => n.label.toLowerCase().includes(String(q).toLowerCase())).map((n) => n.id),
  // The spin, for scripts and tests: sphere.spin({ turns: 30, rpm: 20 }), sphere.stopSpin(), sphere.spinState()
  spin: (o = {}) => setSpin({ on: true, restart: true, target: SP.parseTurns(o.turns), ...(o.rpm ? { rpm: o.rpm } : {}), ...(o.dir ? { dir: o.dir } : {}) }, o.by || 'SPHERE'),
  stopSpin: () => setSpin({ on: false }),
  spinState: () => Object.assign(SP.normSpin(spin), { turns: SP.turnsDone(spin), text: SP.describeSpin(spin), yaw }),
};

(async () => {
  try { settings = (await chrome.storage.local.get('settings')).settings || {}; } catch (e) { settings = {}; }
  if (Number(settings.movesQuietSec) >= 5) mvQuiet = Number(settings.movesQuietSec) * 1000;   // 6.5.1 (the panel's beat says it too)
  try { adapters = await loadAdapters(settings.adapterOverrides || {}); } catch (e) { adapters = {}; }
  try { applySpin((await chrome.storage.local.get(SP.SPIN_KEY))[SP.SPIN_KEY]); } catch (e) { renderSpin(true); }
  await LOOK.start();
  pal = LOOK.palette(); calm = LOOK.calm();
  silk = new Silk();
  await silk.init();
  helper = new Helper();
  resize();
  await rebuild();
  renderMission();
  const want = decodeURIComponent((location.hash.match(/^#task=(.+)$/) || [])[1] || '');
  const p = G.nodes.find((n) => n.type === 'project');
  if (want && nodeById.has('task:' + want)) select('task:' + want);    // "See it in SPHERE" on the panel's task card
  else if (p) select(p.id);
  requestAnimationFrame(frame);
  webSync();                                           // a read going on (or just done): its web
  mvSync();                                            // 6.5: Spider at work, the moves so far
  // 6.5.1: the light says the seconds once a second (words only), and "Unknown" when the panel has gone quiet;
  // the film button plays the last task again on this card.
  setInterval(mvLight, 1000);
  $('#mvs_film').onclick = () => { if (!mv) return; if (mv.film) mv.filmStop(); else mv.filmPlay(); mvShow(); };
  if (PROBE) R.emit('probe-ready', { nonce: PROBE });
})().catch((e) => { document.body.prepend(Object.assign(document.createElement('pre'), { textContent: 'SPHERE could not start: ' + (e.stack || e) })); });
