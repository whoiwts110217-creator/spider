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
import { drawSpider, stateKind, stateColor, STATE_WORD, toRgb, onScale } from './lib/emblem.js';
import * as LOOK from './lib/look.js';
import { ROUTES } from './lib/brain.js';
import * as SET from './lib/settings.js';
import { clean } from './lib/util.js';
import { stepKind } from './lib/live.js';
import { SWARM_COLORS } from './lib/engine-swarm.js';
import { WebView, showChanges } from './lib/web-draw.js';
import { knotWords } from './lib/web.js';
import { MovesView, showMoves, movesLegend, showLight, moveColor, stationColor, drawKnot } from './lib/moves-draw.js';
import { GREY } from './lib/moves.js';
import * as SM from './lib/sphere-moves.js';
import * as KD from './lib/kinds.js';
import { PARTS as ONE_PARTS, partLines, STATUS as ONE_STATUS, setFacts as oneFacts } from './lib/one-spider.js';
import { checklist as ownerChecklist } from './lib/checklist.js';
import { SOURCES as DOCS, IDEAS, OWNER, DOCIDEAS } from './lib/proof-data.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const TYPE = {
  spider: { r: 15, c: '#4dabf7', name: 'Spider' }, project: { r: 11, c: '#ffd43b', name: 'Project' }, hub: { r: 8.5, c: '#a5d8ff', name: 'Part of Spider' },
  loop: { r: 6, c: '#f783ac', name: 'Work loop' }, task: { r: 4.6, c: '#b197fc', name: 'Task' }, site: { r: 4.2, c: '#74c0fc', name: 'Website' },
  ai: { r: 6, c: '#da77f2', name: 'AI brain' }, script: { r: 5.5, c: '#3bc9db', name: 'Python script' }, run: { r: 3.4, c: '#66d9e8', name: 'Python run' },
  tool: { r: 5.8, c: '#ffa94d', name: 'Tool' }, skill: { r: 5.6, c: '#20c997', name: 'Skill' }, schedule: { r: 5.4, c: '#ffd8a8', name: 'Schedule' }, group: { r: 6.2, c: '#91a7ff', name: 'MILLENNIUM pieces' }, block: { r: 5, c: '#ff6b6b', name: 'Failing piece' },
  evidence: { r: 5, c: '#8ce99a', name: 'Evidence' }, action: { r: 6, c: '#ffc078', name: 'Needs you' },
  // 6.6.2: the applications of Caveman Focus, your checklist, your documents and the repositories tools came from
  application: { r: 6.4, c: '#63e6be', name: 'Application' }, requirement: { r: 5.6, c: '#ffec99', name: 'Your requirement' },
  document: { r: 5.2, c: '#fcc2d7', name: 'Your document' }, repository: { r: 5.2, c: '#c0eb75', name: 'Repository' },
};
const RING = { done: '#51cf66', failed: '#ff6b6b', attention: '#ffc078', active: '#ffd43b' };
const SECTOR = { project: [-60, 0], hub: [0, 0], loop: [-35, 40], task: [-10, 70], site: [20, 150], ai: [-25, -70], script: [35, -120], run: [50, -150],
  tool: [10, -160], skill: [-15, -130], schedule: [25, 40], group: [45, 100], block: [60, 120], evidence: [55, 60], action: [-50, -20],
  application: [-5, -95], requirement: [30, -40], document: [42, -75], repository: [0, 175] };
// 6.6.2: the kinds you hid with the key (kept on this PC); Spider itself is never hidden, nor what you selected
const HIDE_KEY = 'spider.sphere.hide';
let hiddenKinds = new Set((() => { try { return JSON.parse(localStorage.getItem(HIDE_KEY) || '[]'); } catch (e) { return []; } })());
let selEdge = null;                     // the connection you clicked: { a, b }
const shownNode = (id) => { const n = nodeById.get(id); return !!n && (n.id === 'spider' || n.id === selected || !hiddenKinds.has(KD.kindOf(n))); };
const labelOf = (id) => (nodeById.get(id) || { label: id }).label;
const edgeOf = (a, b) => G.edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a)) || null;
// the words of the link from one thing to the next ("contains", "belongs to"...), '' when they are not linked
const viaWord = (from, to) => { const e = from && to ? edgeOf(from, to) : null; return e ? KD.relWord(e, from) : ''; };

let silk, helper, settings = {}, adapters = {};
let G = { nodes: [], edges: [] }, nodeById = new Map(), adj = new Map();
const pos = new Map();                  // id -> {x,y,z}, kept across rebuilds so the map stays put
const born = new Map();                 // id -> time it first appeared (short scale-in)
let yaw = 0.4, pitch = -0.25, zoom = 1, target = null, selected = null, hover = null, history = [], calm = false;
let live = { state: 'idle' }, flash = new Map(), envs = [], myBoard = null, labBoard = null, lastFrame = 0, dirty = true;
// 6.6.2: Spider's moves on the sphere (idea 344): each a spark along the sphere's own lines, in the move's colour, and
// the lines it used keep that colour for a moment (lib/sphere-moves.js says the way; nothing moves without a move)
const sparks = [], traces = new Map();
let sparksRun = 0, sparksDone = 0, sparkLast = null;
const sparkMade = [];                  // the newest 60 sparks made (what the lab and the self-test read back)
const edgeKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
let cutIds = new Set();                // 6.6.2: the task cut off when Spider closed (drawn grey, with its Resume knot)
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
  const g = buildGraph(Object.assign(d, { settings, adapters, board: myBoard, labBoard, envs, live, helper, stageOf: R.toolStage, skillStage: SK.stageOf, showSelftests: $('#selftests').checked,
    parts: ONE_PARTS, reqs: ownerChecklist(myBoard || {}), docs: DOCS, docIdeas: DOCIDEAS, ideas: IDEAS, owner: OWNER }));
  G = g;
  nodeById = new Map(g.nodes.map((n) => [n.id, n]));
  adj = new Map(g.nodes.map((n) => [n.id, []]));
  for (const e of g.edges) { adj.get(e.a).push({ id: e.b, kind: e.kind, out: true, e }); adj.get(e.b).push({ id: e.a, kind: e.kind, out: false, e }); }
  cutIds = new Set(g.nodes.filter((n) => n.cut).map((n) => n.id));
  if (selEdge && !edgeOf(selEdge.a, selEdge.b)) selEdge = null;
  layout();
  renderRail();
  renderEvents(d.entries);
  if (selected && !nodeById.has(selected)) selected = null;
  if (selEdge) showEdge(edgeOf(selEdge.a, selEdge.b), false); else if (selected) showInfo(nodeById.get(selected), false);
  if (!$('#list').classList.contains('hidden')) renderList();
  silkCount = d.entries.length;
  renderKey();
  dirty = true;
}
let silkCount = 0;
function subtitle() {
  const hid = G.nodes.filter((n) => !shownNode(n.id));
  const kinds = [...new Set(hid.map((n) => (KD.KINDS[KD.kindOf(n)] || {}).word))].join(', ');
  $('#subtitle').textContent = `${G.nodes.length} things, ${G.edges.length} connections, from silk (${silkCount} entries), tools, scripts, evidence, One Spider and your documents`
    + (hid.length ? ` · ${hid.length} hidden by the key (${kinds})` : '');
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
  if (selEdge) return new Set([selEdge.a, selEdge.b]);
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
    e._q = null;
    const a = P.get(e.a), b = P.get(e.b);
    if (!a || !b || !shownNode(e.a) || !shownNode(e.b)) continue;
    const isSel = !!selEdge && ((selEdge.a === e.a && selEdge.b === e.b) || (selEdge.a === e.b && selEdge.b === e.a));
    const sel = isSel || (!selEdge && F && (e.a === selected || e.b === selected));
    const RS = KD.RELS[e.rel] || KD.RELS.supports;
    const liveEdge = (live.tid && (e.a === tnode || e.b === tnode)) && ['thinking', 'research', 'browser', 'python', 'desktop', 'tools', 'waiting'].includes(live.state);
    let alpha = F ? (sel ? 0.9 : 0.05) : (pal.light ? 0.22 : 0.13);
    let col = isSel ? rgb(pal.gold) : sel ? rgb(ink(pal[RS.tone] || pal.gold)) : rgb(pal.blue);
    if (liveEdge) { col = pyOn ? rgb(pal.cyan) : (waiting ? rgb(pal.gold) : rgb(pal.violet)); alpha = Math.max(alpha, 0.55); }
    const cutEdge = !sel && (cutIds.has(e.a) || cutIds.has(e.b));            // 6.6.2: the cut-off task's web, grey
    if (cutEdge) { col = rgb(GREY); alpha = Math.max(alpha, F ? 0.12 : 0.5); }
    const tr = traces.get(edgeKey(e.a, e.b));                                 // 6.6.2: a move just used this line
    const trA = tr && t - tr.at < SM.TRACE_MS && t >= tr.at ? 0.85 * (1 - (t - tr.at) / SM.TRACE_MS) : 0;
    if (trA > alpha) { col = rgb(tr.color); alpha = trA; }
    const depth = Math.min(a.s, b.s);
    ctx.strokeStyle = `rgba(${col},${alpha * Math.min(1, depth)})`;
    ctx.lineWidth = isSel ? 2.8 : sel ? 1.1 + 0.5 * RS.w : liveEdge ? 1.6 : trA > 0.2 ? 1.9 : 1;
    ctx.setLineDash(sel && !liveEdge ? RS.dash : cutEdge && trA <= alpha * 0.5 ? [3, 3] : []);
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    const mx = (a.x + b.x) / 2 + (H / 2 - (a.y + b.y) / 2) * 0.06, my = (a.y + b.y) / 2 + ((a.x + b.x) / 2 - W / 2) * 0.06;
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!F || sel) e._q = { ax: a.x, ay: a.y, mx, my, bx: b.x, by: b.y };     // a connection you can see, you can click
    if (sel) {                                  // which way it reads: a small arrow towards the second end ("A contains B")
      const [p0, p1] = e.flip ? [b, a] : [a, b];
      const u = 0.56, v = 0.5;
      const at = (q) => ({ x: (1 - q) * (1 - q) * p0.x + 2 * (1 - q) * q * mx + q * q * p1.x, y: (1 - q) * (1 - q) * p0.y + 2 * (1 - q) * q * my + q * q * p1.y });
      const h = at(u), t0 = at(v);
      const ang = Math.atan2(h.y - t0.y, h.x - t0.x), k = isSel ? 6 : 4.5;
      ctx.fillStyle = `rgba(${col},${Math.min(1, alpha + 0.1)})`;
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x - k * Math.cos(ang - 0.45), h.y - k * Math.sin(ang - 0.45)); ctx.lineTo(h.x - k * Math.cos(ang + 0.45), h.y - k * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
    }
    if (liveEdge && !calm && !waiting) {       // the work travelling to the task (it rests while Spider waits for you)
      const u = ((t * 0.0009) % 1);
      const inv = 1 - u;
      const px = inv * inv * a.x + 2 * inv * u * mx + u * u * b.x;
      const py = inv * inv * a.y + 2 * inv * u * my + u * u * b.y;
      ctx.fillStyle = pyOn ? pal.cyan : pal.gold;
      ctx.beginPath(); ctx.arc(px, py, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  // 6.6.2: Spider's moves, on their way along the lines
  drawSparks(P, t);
  // nodes, back to front
  const order = G.nodes.slice().sort((m, n) => P.get(n.id).z - P.get(m.id).z);
  const ring = { done: pal.green, failed: pal.red, attention: pal.amber, active: pal.gold };
  const labels = [];                            // 6.6.2: names are placed after the symbols, so they never sit on each other
  const knots = [];                             // 6.6.2: a Resume knot's place: no name sits on it
  for (const n of order) {
    const p = P.get(n.id);
    if (!shownNode(n.id)) { n._p = null; continue; }
    const T = TYPE[n.type] || TYPE.task;
    let color = ink(n.type === 'group' && n.data.group ? n.data.group.color : T.c);
    let r = T.r * p.s * (0.75 + 0.25 * zoom);
    const age = t - (born.get(n.id) || 0);
    if (age < 600) r *= Math.max(0.2, age / 600);
    let a = F ? (F.has(n.id) ? 1 : 0.22) : (p.z > 0.3 ? 0.55 : 1);
    if (n.id === 'spider') color = stateColor(live.state || 'idle', document.body);
    if (n.cut) color = GREY;                    // 6.6.2: the cut-off task, grey (its Resume knot is drawn beside it)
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
      KD.drawKind(ctx, KD.kindOf(n), p.x, p.y, r * 1.08, color, pal.bg);     // 6.6.2: each kind its own symbol (the key)
      if (n.dashed) {                            // a part of Caveman Focus not joined yet: dashed, as on One Spider
        ctx.setLineDash([3, 3]); ctx.strokeStyle = color; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(p.x, p.y, r + 3.6, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (n.status && ring[n.status] && !n.cut) {
      ctx.strokeStyle = ring[n.status]; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, r + 2.5, 0, Math.PI * 2); ctx.stroke();
    }
    if (n.cut) {                                // 6.6.2: the Resume knot where it stopped (idea 321): its card's button shows the panel's offer
      const ks = Math.max(5, r * 0.95);
      n._knot = { x: p.x + r + ks * 1.15, y: p.y + ks * 0.15, s: ks };   // beside the bubble, clear of its name above or below
      knots.push({ x: n._knot.x - ks - 1, y: n._knot.y - ks - 1, w: ks * 2 + 2, h: ks * 2 + 2 });
      drawKnot(ctx, n._knot.x, n._knot.y, ks, pal.gold, n.id === selected ? pal.ink : '');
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
      const pri = n.id === selected ? 0 : n.id === hover ? 1 : F && F.has(n.id) ? (n.hub ? 2 : 3) : n.hub ? 4 : 5;
      const most = n.type === 'document' ? 24 : 34;          // a document's whole title is in its card and its tip
      labels.push({ n, p, r, a, pri, txt: n.label.length > most ? n.label.slice(0, most - 1) + '…' : n.label });
    }
    ctx.globalAlpha = 1;
    n._p = p; n._r = n.id === 'spider' ? r * 2 : r;
  }
  // 6.6.2: the names, most wanted first (what you selected, what is under the pointer, what is connected to it), each
  // above its symbol, else under it; a name that would sit on another waits for the pointer or a zoom
  const placed = knots.slice();
  const free = (b) => !placed.some((q) => b.x < q.x + q.w && q.x < b.x + b.w && b.y < q.y + q.h && q.y < b.y + b.h);
  labels.sort((x, y) => x.pri - y.pri || x.p.z - y.p.z);
  ctx.textAlign = 'center';
  for (const L of labels) {
    const big = L.n.type === 'spider';
    ctx.font = `${L.n.hub ? 600 : 400} ${big ? 13 : 11}px "Segoe UI", system-ui, sans-serif`;
    const w = ctx.measureText(L.txt).width + 4, hgt = big ? 15 : 13;
    const up = L.p.y - (big ? L.r * 2.4 : L.r) - 7, down = L.p.y + (big ? L.r * 2.4 : L.r) + 5 + hgt;
    const cx = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, L.p.x));       // inside the map, never cut at its edge
    let y = null;
    for (const yy of [up, down]) { const b = { x: cx - w / 2, y: yy - hgt + 2, w, h: hgt }; if (free(b)) { y = yy; placed.push(b); break; } }
    if (y === null && L.pri <= 1) { y = up; placed.push({ x: cx - w / 2, y: up - hgt + 2, w, h: hgt }); }
    if (y === null) continue;
    ctx.globalAlpha = Math.min(1, L.a + 0.1);
    ctx.fillStyle = pal.ink;
    ctx.fillText(L.txt, cx, y);
  }
  ctx.globalAlpha = 1;
}

function frame(t) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  if (Math.min(2, devicePixelRatio || 1) !== DPR) resize();   // 6.6.2: the scale changed (its media event can be missed): sharp again
  const animating = spin.on || !!target || (!calm && !selected && !dragging) || flash.size || (!calm && (LIVE_WORK.includes(live.state) || live.state === 'waiting'))
    || sparks.length > 0 || tracesLive(t);                                   // 6.6.2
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
  for (const [k, v] of traces) if (t - v.at > SM.TRACE_MS) traces.delete(k);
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
  const ed = n ? null : hitEdge(e.clientX - r.left, e.clientY - r.top);
  canvas.classList.toggle('overedge', !!ed);
  const say = n ? `${(TYPE[n.type] || {}).name || n.type}: ${n.label}` : ed ? `${edgeTitle(ed)} · click: why they are linked` : '';
  if (say) { tip.textContent = say; tip.style.left = (e.clientX - r.left + 12) + 'px'; tip.style.top = (e.clientY - r.top + 12) + 'px'; tip.classList.remove('hidden'); } else tip.classList.add('hidden');
});
canvas.addEventListener('pointerup', (e) => {
  const r = canvas.getBoundingClientRect();
  if (!dragging) {
    const n = hit(e.clientX - r.left, e.clientY - r.top);
    if (n) select(n.id);
    else { const ed = hitEdge(e.clientX - r.left, e.clientY - r.top); if (ed) selectEdge(ed); }
  }
  dragging = false; downAt = null; canvas.classList.remove('drag');
});
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.6, Math.min(3, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); dirty = true; }, { passive: false });
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'ArrowLeft') yaw -= 0.15; else if (e.key === 'ArrowRight') yaw += 0.15;
  else if (e.key === 'ArrowUp') pitch -= 0.15; else if (e.key === 'ArrowDown') pitch += 0.15;
  else if (e.key === 'Escape') { selected = null; selEdge = null; showInfo(null); } else return;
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

// 6.6.2: a connection under the pointer (the curve as drawn, a few pixels either side)
function hitEdge(x, y) {
  let best = null, bd = 6;
  for (const e of G.edges) {
    const q = e._q;
    if (!q) continue;
    if (x < Math.min(q.ax, q.mx, q.bx) - 6 || x > Math.max(q.ax, q.mx, q.bx) + 6 || y < Math.min(q.ay, q.my, q.by) - 6 || y > Math.max(q.ay, q.my, q.by) + 6) continue;
    for (let i = 1; i < 20; i++) {
      const u = i / 20, v = 1 - u;
      const d = Math.hypot(v * v * q.ax + 2 * v * u * q.mx + u * u * q.bx - x, v * v * q.ay + 2 * v * u * q.my + u * u * q.by - y);
      if (d < bd) { bd = d; best = e; }
    }
  }
  return best;
}
function edgeTitle(e) {
  const r = KD.RELS[e.rel] || KD.RELS.supports;
  const [s0, o0] = e.flip ? [e.b, e.a] : [e.a, e.b];
  return `${labelOf(s0)} ${r.word} ${labelOf(o0)}`;
}
function selectEdge(e) {
  if (!e) return false;
  selEdge = { a: e.a, b: e.b };
  showEdge(e, true);
  dirty = true;
  return true;
}
// The connection's card: what kind it is, both ends, and why they are linked (the record's own words)
function showEdge(e, fresh) {
  const box = $('#info');
  if (!e) { selEdge = null; showInfo(selected ? nodeById.get(selected) : null, false); return; }
  const r = KD.RELS[e.rel] || KD.RELS.supports;
  const parts = [el('div', 'type', `Connection · ${r.word}`), el('h3', '', edgeTitle(e))];
  const why = el('div', 'whybox');
  KD.whyWords(e, labelOf).forEach((t, i) => why.append(el('p', i ? 'muted' : '', t)));
  parts.push(why);
  const ends = el('div', 'rel');
  for (const id of [e.a, e.b]) {
    const m = nodeById.get(id);
    if (!m) continue;
    const b = el('button', '', `${(KD.KINDS[KD.kindOf(m)] || {}).word || m.type}: ${m.label.slice(0, 40)}`);
    b.onclick = () => { selEdge = null; select(id, false, selected ? viaWord(selected, id) : ''); };
    ends.append(b);
  }
  parts.push(el('h4', '', 'Its two ends'), ends);
  const back = el('button', 'small', selected ? `Back to ${labelOf(selected).slice(0, 30)}` : 'Close');
  back.onclick = () => { selEdge = null; showInfo(selected ? nodeById.get(selected) : null, true); dirty = true; };
  parts.push(back);
  box.replaceChildren(...parts);
  if (fresh) box.scrollTop = 0;
}

function select(id, keep, via) {
  const n = nodeById.get(id);
  if (!n) return false;
  const from = selected;
  selected = id;
  selEdge = null;
  if (!keep && (!history.length || history[history.length - 1].id !== id)) history.push({ id, via: via != null ? via : viaWord(from, id) });
  if (history.length > 30) history.splice(1, 1);      // the start stays (6.6.2): the one after it goes
  const p = pos.get(id);
  // bring it round to the front, a little left of Spider's core so neither hides the other
  if (id !== 'spider' && p) target = { yaw: Math.atan2(p.x, -p.z) + 0.42, pitch: Math.atan2(-p.y, Math.hypot(p.x, p.z)) };
  showInfo(n, true);
  renderCrumbs();
  dirty = true;
  return true;
}

// 6.6.2: where you started stays first; each step says how you got there ("contains", "belongs to"...)
function renderCrumbs() {
  const ol = $('#crumbs');
  const h = history;
  const idx = h.length <= 8 ? h.map((_, i) => i) : [0, -1, ...h.slice(-6).map((_, k) => h.length - 6 + k)];
  ol.replaceChildren(...idx.map((i) => {
    if (i < 0) return el('li', 'gap', `… ${h.length - 7} more`);
    const c = h[i];
    const li = el('li', i === 0 ? 'start' : (c.id === selected ? 'here' : ''));
    if (i === 0) li.append(el('span', 'via', 'Started at '));
    else if (c.via) li.append(el('span', 'via', c.via + ' '));
    li.append(el('span', 'nm', labelOf(c.id)));
    li.onclick = () => select(c.id, true);
    return li;
  }));
  const b = $('#tostart');
  if (b) { b.disabled = h.length < 2 || h[0].id === selected; b.title = h.length ? `Back to where you started: ${labelOf(h[0].id)}` : 'Back to where you started'; }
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

// 6.6.2: what it is connected to, by kind of connection ("Caveman Focus contains 21"), each with the record's words
// and a Why? that says why the two are linked
function relButtons(n) {
  const box = el('div', 'rels');
  const by = new Map();
  for (const r of adj.get(n.id) || []) {
    const m = nodeById.get(r.id);
    if (!m) continue;
    const w = KD.relWord(r.e, n.id);
    by.set(w, (by.get(w) || []).concat({ r, m }));
  }
  const MOST = 40;
  for (const [w, list] of [...by].sort((x, y) => y[1].length - x[1].length)) {
    const RS = KD.RELS[w] || Object.values(KD.RELS).find((x) => x.back === w) || KD.RELS.supports;
    const sec = el('div', 'relgroup');
    const h = el('h5', '');
    const sw = el('span', 'relsw'); sw.style.borderTopColor = ink(pal[RS.tone] || pal.blue); sw.style.borderTopStyle = RS.dash.length ? 'dashed' : 'solid';
    h.append(sw, `${n.label.length > 28 ? n.label.slice(0, 27) + '…' : n.label} ${w} (${list.length})`);
    sec.append(h);
    for (const { r, m } of list.slice(0, MOST)) {
      const row = el('div', 'relrow');
      const go = el('button', 'relgo', m.label.length > 44 ? m.label.slice(0, 43) + '…' : m.label);
      go.title = `${(KD.KINDS[KD.kindOf(m)] || {}).word || m.type}: ${m.label}`;
      go.onclick = () => select(m.id, false, w);
      const words = el('span', 'relwords', r.kind);
      const y = el('button', 'relwhy', 'Why?');
      y.title = 'Why these two are linked';
      y.setAttribute('aria-expanded', 'false');
      const why = el('div', 'whyline hidden');
      y.onclick = () => {
        const open = why.classList.toggle('hidden') === false;
        y.setAttribute('aria-expanded', String(open));
        if (open) why.replaceChildren(...KD.whyWords(r.e, labelOf).map((t) => el('div', '', t)));
      };
      row.append(go, words, y, why);
      sec.append(row);
    }
    if (list.length > MOST) sec.append(el('div', 'muted', `and ${list.length - MOST} more (the List shows everything)`));
    box.append(sec);
  }
  if (!by.size) box.append(el('div', 'muted', 'Connected to nothing yet.'));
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
    let heard = false;                                  // (6.6.2: the panel's own words when it says something back)
    const stop = R.listen((m) => { if (m && m.type === 'ack' && m.cmd === cmd) heard = typeof m.said === 'string' && m.said ? m.said : true; });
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
    if (note) note.textContent = ok ? (typeof ok === 'string' ? ok : said || 'Done: look at the Spider panel.') : 'Open the Spider panel first (click the Spider icon), then try again.';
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
      if (n.cut) act('It was cut off when Spider closed: the Spider panel offers to carry on from where it stopped (you click Resume it there).',
        B('Show the Resume offer', ['resume-show', { tid: (n.id || '').replace(/^task:/, '') }]));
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
    case 'action':
      if (n.id === 'action:resume') act('Carry on from where it stopped: the Spider panel offers it (you click Resume it there).', B('Show the Resume offer', ['resume-show', { tid: String((d.target || '').replace(/^task:/, '')) }]));
      else act('This needs you: answer on the Spider panel (or the note on your desktop).');
      break;
    // 6.6.2
    case 'application': {
      const pt = d.part || {};
      if (pt.ring === 'apart') missing(`Not joined to Spider yet (${(ONE_STATUS[pt.status] || {}).word || pt.status})${pt.next ? ': ' + pt.next.replace(/\.$/, '') : ''}.`);
      else if (pt.set) act(`${pt.word} ${pt.ring === 'in' ? 'is in Spider' : 'talks to Spider'}: its setting is on the Settings page.`, pageLink('Open its setting', 'settings.html#' + pt.set));
      else act(`${pt.word} is in Spider: One Spider (the owner's bay, in the Spider panel) shows it with the other parts.`);
      break;
    }
    case 'requirement': {
      const ids = (d.pieces || []).map((x) => x.id);
      act('See it filled from evidence on your checklist, or prove its pieces again on this PC (the panel shows the plan and asks before it starts).',
        pageLink('Open your checklist', 'owner-proof.html'),
        B('Prove its pieces again', ['selftest', { blocks: ids, label: `${d.id}, ${d.title}` }, 'The plan is on the Spider panel: it asks before it starts.']));
      break;
    }
    case 'document': act('See which of its ideas are in Spider, partly there or still to do: your checklist lists them under each requirement.', pageLink('Open your checklist', 'owner-proof.html')); break;
    case 'repository': act(`Find tools or skills in ${d.repo}: the panel opens ready, and nothing is fetched until you press Go.`, B('Find tools in it', fill('tools', `https://github.com/${d.repo}`))); break;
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
      // 6.6.2: its abilities, what it works on now, and how it is connected (by kind)
      parts.push(el('h4', '', 'Abilities'), nodeButtons(G.nodes.filter((x) => x.type === 'hub' && x.id !== 'selftests')));
      const now = [];
      if (live.tid && nodeById.has('task:' + live.tid) && !ENDED.has(live.state)) now.push(nodeById.get('task:' + live.tid));
      for (const l of G.loops.filter((x) => x.status === 'RUNNING')) if (nodeById.has('loop:' + l.id)) now.push(nodeById.get('loop:' + l.id));
      parts.push(el('h4', '', 'Working on now'), now.length ? nodeButtons(now) : el('div', 'muted', live.state === 'idle' || !live.state ? 'Nothing: Spider is idle.' : `${live.state}${live.task ? ': ' + live.task : ''}`));
      parts.push(el('h4', '', 'Relationships'), el('p', '', relSummary(n)));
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
      // 6.6.2: its applications (One Spider's parts) and its missions (work loops and schedules)
      const apps = (adj.get(n.id) || []).map((r) => nodeById.get(r.id)).filter((m) => m && (m.type === 'application' || (m.data && m.data.part)));
      if (apps.length) {
        parts.push(el('h4', '', `Projects and applications in ${n.label} (${apps.length})`));
        for (const ring of ['in', 'talks', 'apart']) {
          const mine = apps.filter((m) => m.data.part.ring === ring);
          if (mine.length) parts.push(el('div', 'ringname', `${{ in: 'In Spider', talks: 'Talks to Spider', apart: 'Not joined yet' }[ring]} (${mine.length})`), nodeButtons(mine));
        }
      }
      const others = G.nodes.filter((m) => m.type === 'project' && m.id !== n.id);
      if (others.length) parts.push(el('h4', '', 'Other projects Spider works on'), nodeButtons(others));
      const active = ls.filter((l) => l.status === 'RUNNING').map((l) => nodeById.get('loop:' + l.id)).filter(Boolean);
      const sched = G.nodes.filter((m) => m.type === 'schedule' && m.data.enabled);
      parts.push(el('h4', '', 'Active missions'));
      parts.push(active.length ? nodeButtons(active) : el('div', 'muted', `No work loop is running for ${n.label} now${ls.length ? ` (${ls.length} ran: the newest is ${ls[ls.length - 1].id})` : ''}.`));
      if (sched.length) parts.push(el('div', 'ringname', `Missions that run by themselves (${sched.length} schedules on; a schedule's record names no project)`), nodeButtons(sched));
      break;
    }
    case 'application': {
      const pt = d.part || {};
      T(partLines(pt, null).filter(([k]) => k !== 'Last heard').concat([['Ring on One Spider', (OS_RINGS[pt.ring] || pt.ring)], ['Its setting', pt.set || '']]));
      break;
    }
    case 'requirement': {
      T([['Status', `${d.status}: ${d.why}`], ['What it means', d.what], ['Proved here', `${d.proved} of ${d.of} pieces`], ['Ideas in Spider', `${(d.done || []).length} of ${(d.ideas || []).length}`],
        ['Next', d.next ? `idea ${d.next.n}: ${d.next.t}` : ''], ['Latest proof', d.at ? `${when(d.at)}${d.atVersion ? ' (Spider ' + d.atVersion + ')' : ''}` : 'none here yet']]);
      for (const pc of d.pieces || []) {
        const row = el('div', 'envstat');
        row.append(el('span', 'dot bg-' + pc.color), el('b', 's-' + pc.color, pc.color), el('span', '', `${pc.id} ${pc.name}`));
        parts.push(row);
      }
      break;
    }
    case 'document': {
      const k = d.ideas || {};
      T([['Document', d.title], ['Its code in IDEAS.md', d.code], ['Ideas that name it', d.n],
        ['Where they stand', d.n ? `${k.done || 0} in Spider, ${k.partial || 0} partly there, ${k.planned || 0} planned, ${k.hp || 0} for your HP, ${k.owner || 0} need you` : 'none yet']]);
      break;
    }
    case 'repository': {
      const from = (adj.get(n.id) || []).map((r) => nodeById.get(r.id)).filter((m) => m && (m.type === 'tool' || m.type === 'skill'));
      T([['Repository', d.repo], ['Address', d.url], ['Tools and skills from it', from.length]]);
      break;
    }
    case 'task': {
      T([['Task', d.text], ['Status', d.status + (d.note ? ' - ' + d.note : '')], ['Started', when(d.start)], ['Ended', when(d.end)],
        ['Brain', [...d.ais].join(', ')], ['Came from', d.from ? `${d.from} (loop ${d.loop}, run ${d.run})` : (d.selftest ? 'self-test' : 'you')],
        ['Resumed', d.resumes], ['Websites', [...d.sites].join(', ')], ['Python runs', d.runs.map((r) => `${r.run} ${r.name} exit=${r.exit} check=${r.check}`).join('; ')]]);
      if (n.cut && d.cut) parts.push(el('p', 'warnline cutline', `Cut off when Spider closed${d.cut.steps ? `, after ${d.cut.steps} step${d.cut.steps === 1 ? '' : 's'}` : ''}` +
        `${d.cut.at ? ` (saved ${when(d.cut.at)})` : ''}. Drawn grey, with the Resume knot: the Spider panel offers to carry on from there` +
        `${d.cut.moves ? `, and Spider at work draws its ${d.cut.moves} moves grey` : ''}.`));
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
      if (d.part) { parts.push(el('h4', '', 'On One Spider')); T(partLines(d.part, null).filter(([k]) => k !== 'Last heard')); }    // 6.6.2: Silk, MILLENNIUM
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
  const nRel = (adj.get(n.id) || []).length;
  parts.push(el('h4', '', `Connected to (${nRel})`));
  if (nRel) parts.push(el('div', 'muted', `Everything connected to ${n.label.length > 40 ? n.label.slice(0, 39) + '…' : n.label} is bright on the sphere; the rest fades back. Click a line between two things to see why they are linked.`));
  parts.push(relButtons(n));
  box.replaceChildren(...parts);
  if (fresh) box.scrollTop = 0;
}
const OS_RINGS = { in: 'In Spider', talks: 'Talks to Spider', apart: 'Not joined yet' };
function nodeButtons(list) {
  const box = el('div', 'rel');
  for (const m of list.slice(0, 40)) { const b = el('button', '', m.label.length > 40 ? m.label.slice(0, 39) + '…' : m.label); b.title = m.label; b.onclick = () => select(m.id); box.append(b); }
  if (list.length > 40) box.append(el('span', 'muted', ` and ${list.length - 40} more`));
  return box;
}
// "Spider contains 12, works on 2, is supported by 25 ..." (from this thing, by kind of connection)
function relSummary(n) {
  const c = new Map();
  for (const r of adj.get(n.id) || []) { const w = KD.relWord(r.e, n.id); c.set(w, (c.get(w) || 0) + 1); }
  if (!c.size) return 'None yet.';
  return `${n.label === 'SPIDER' ? 'Spider' : n.label} ` + [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))   // the most first; a tie always in the same order
    .map(([w, k]) => `${w} ${k}`).join(', ') + '.';
}

// ---------------------------------------------------------------- 6.6.2: the key (each kind's symbol, each connection's line)
function keySymbol(kind, color) {
  const cv = document.createElement('canvas');
  const k = 2;
  cv.width = 18 * k; cv.height = 18 * k; cv.className = 'keysym';
  const c = cv.getContext('2d');
  c.scale(k, k);
  if (kind === 'spider') drawSpider(c, 9, 9, 15, { color, eye: pal.gold, kind: 'still', t: 0, look: { x: 0, y: -1 }, glow: false, light: pal.light });
  else KD.drawKind(c, kind, 9, 9, 5.6, color, pal.bg);
  return cv;
}
const KIND_COLOR = { spider: '#4dabf7', project: TYPE.project.c, mission: TYPE.loop.c, task: TYPE.task.c, application: TYPE.application.c, repository: TYPE.repository.c,
  skill: TYPE.skill.c, script: TYPE.script.c, run: TYPE.run.c, block: TYPE.group.c, document: TYPE.document.c, requirement: TYPE.requirement.c, evidence: TYPE.evidence.c,
  action: TYPE.action.c, website: TYPE.site.c, ai: TYPE.ai.c, tool: TYPE.tool.c, ability: TYPE.hub.c };
function renderKey() {
  const kbox = $('#key_kinds'), rbox = $('#key_rels');
  if (!kbox || !rbox) return;
  const count = {};
  for (const x of G.nodes) { const k = KD.kindOf(x); count[k] = (count[k] || 0) + 1; }
  const order = [...KD.OWNER_KINDS, ...Object.keys(KD.KINDS).filter((k) => !KD.OWNER_KINDS.includes(k) && k !== 'spider')];
  kbox.replaceChildren(...order.map((k) => {
    const K = KD.KINDS[k];
    const b = el('button', 'keykind' + (hiddenKinds.has(k) ? ' off' : '') + (KD.OWNER_KINDS.includes(k) ? ' own' : ''));
    b.type = 'button';
    b.dataset.kind = k;
    b.setAttribute('aria-pressed', String(!hiddenKinds.has(k)));
    b.title = `${K.word}: ${K.means}. ${hiddenKinds.has(k) ? 'Hidden on the sphere: click to show.' : 'Click to hide it on the sphere (the List still lists it).'}`;
    b.append(keySymbol(k, ink(KIND_COLOR[k] || TYPE.task.c)), el('span', 'kw', K.word), el('span', 'kn', String(count[k] || 0)));
    b.onclick = () => {
      if (hiddenKinds.has(k)) hiddenKinds.delete(k); else hiddenKinds.add(k);
      try { localStorage.setItem(HIDE_KEY, JSON.stringify([...hiddenKinds])); } catch (e) { /* kept for this visit */ }
      renderKey(); dirty = true;
    };
    return b;
  }));
  const rc = {};
  for (const e of G.edges) rc[e.rel] = (rc[e.rel] || 0) + 1;
  rbox.replaceChildren(...KD.REL_KINDS.map((w) => {
    const RS = KD.RELS[w];
    const row = el('div', 'keyrel');
    row.title = `${RS.word} / ${RS.back}: ${RS.means}`;
    const sw = el('span', 'relsw'); sw.style.borderTopColor = ink(pal[RS.tone] || pal.blue); sw.style.borderTopStyle = RS.dash.length ? (RS.dash[0] > 3 ? 'dashed' : 'dotted') : 'solid'; sw.style.borderTopWidth = (1 + RS.w) + 'px';
    row.append(sw, el('span', 'kw', RS.word), el('span', 'kn', String(rc[w] || 0)));
    return row;
  }));
  subtitle();
}

// ---------------------------------------------------------------- 6.6.2: "Show me everything connected to Caveman Focus"
function focusByName(name) {
  const n = KD.findNode(G.nodes, name);
  if (!n) {
    showInfo(null);
    $('#info').prepend(el('p', 'warnline', `Nothing on the sphere is called "${String(name).slice(0, 60)}". The List shows every name.`));
    return false;
  }
  history = [];
  select(n.id, false, '');
  return true;
}
function focusFromHash() {
  const f = decodeURIComponent((location.hash.match(/^#focus=(.+)$/) || [])[1] || '');
  return f ? focusByName(f) : null;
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
  if (rbox) {
    const chip = rt ? Object.assign(el('span', 'route ' + live.route, rt.word), { title: 'Goes to ' + rt.means + (live.to ? ': ' + String(live.to) : '') }) : null;
    if (chip && live.to) chip.append(el('span', 'rto', ' · ' + String(live.to)));       // 6.6.2: which one (the site, the window, the preset)
    rbox.replaceChildren(chip || document.createTextNode('-'));
  }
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
    // 6.6: stop only this worker's task; the others carry on (it goes to the panel as "stop 2", like Stop above).
    // 6.6.2: pause only this worker's task, or carry it on ("pause 2", "resume 2")
    if (!ENDED.has(w.state)) {
      const tell = (b, command) => async (ev) => {
        ev.stopPropagation();
        b.disabled = true;
        const out = $('#m_reply');
        let r = null;
        try { r = await chrome.runtime.sendMessage({ type: 'sphere-command', command }); } catch (e) { r = null; }
        if (out) out.textContent = r ? String(r.text || '') : 'Spider\'s panel is not open, so nothing heard that.';
      };
      const x = el('button', 'wstop', '■');
      x.title = `Stop only #${n}; the other tasks carry on`;
      x.setAttribute('aria-label', x.title);
      x.dataset.n = String(n);
      x.onclick = tell(x, 'stop ' + n);
      li.append(x);
      if (w.tid) {
        const p = el('button', 'wpause', w.alone ? '▶' : '⏸');
        p.title = w.alone ? `Carry on #${n} (paused on its own)` : `Pause only #${n}; the other tasks carry on`;
        p.setAttribute('aria-label', p.title);
        p.dataset.n = String(n);
        p.onclick = tell(p, (w.alone ? 'resume ' : 'pause ') + n);
        li.append(p);
      }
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
// 6.6.2: who has this PC's mouse and keyboard, as the panel says it (lib/input.js): "Yours", or "Spider #2" in gold,
// with the whole sentence (what Spider does with them, who waits) under the pointer
function inputHeard(m) {
  const box = $('#m_input');
  if (!box) return;
  box.textContent = String(m.chip || 'Yours');
  box.title = String(m.words || '');
  box.classList.toggle('held', !!m.held);
  mvHeardAt = Date.now();
}
function mvSync() {
  if (Date.now() - mvAsked < 1500) return;
  mvAsked = Date.now();
  R.emit('cmd', { cmd: 'moves-sync' });
  R.emit('cmd', { cmd: 'input-sync' });                               // 6.6.2
}
function mvHeard(m) {
  if (m.type === 'moves-known') { mvKnow(m.known); return; }
  if (m.type === 'moves') {
    const cutWas = mv && mv.log.cut ? mv.log.cut.tid : '';
    mvOn = m.on !== false; if (m.quiet) mvQuiet = Math.max(5, Number(m.quiet)) * 1000; mvKnow(m.known); mvMake().load(m.list || []); mvMake().log.setCut(m.cut || null);
    if ((mv.log.cut ? mv.log.cut.tid : '') !== cutWas) soon(300);      // 6.6.2: a cut-off task offered, or let go: the sphere draws it again
    if (m.told && typeof m.told === 'object') mvMake().log.told = m.told; mvTotal = Number(m.total) || 0; mvShow(); return; }
  if (m.type === 'pulse') { mvMake().pulse(String(m.station || ''), m.what); mvShow(); sparkTold(String(m.station || '')); return; }   // 6.5.2 (6.6.2: a thin ring on the sphere)
  if (m.type === 'settle') { mvMake().settle(m.phase, { cap: m.cap, how: m.how, ms: m.ms }); return; }   // 6.5.5: the wait for the page, at Page
  if (!m.m) return;
  if (mvTotal >= 0 && Number(m.total) === mvTotal + 1) { mvMake().add(m.m); mvTotal = Number(m.total); mvShow(); spark3d(m.m); }
  else mvSync();                                       // joined late, or missed one: ask for the moves so far
}

// ---------------------------------------------------------------- 6.6.2: Spider's moves on the sphere itself (idea 344)
// Each new move the panel sends travels the sphere's own lines in its colour (the colour Spider at work gives it):
// out from SPIDER to the ability and on to the thing itself, or back for an answer. With Calm (or Reduce motion)
// nothing travels: the lines it used light up and the place rings. A page you are not looking at draws nothing
// (the move is counted, never replayed later as if it were live).
function sparkWays() {
  const ais = new Map(), sch = new Map();
  for (const n of G.nodes) {
    if (n.type === 'ai') { ais.set(String(n.label).toLowerCase(), n.id); if (n.data && n.data.name) ais.set(String(n.data.name).toLowerCase(), n.id); }
    if (n.type === 'schedule') sch.set(String(n.id).replace(/^sched:/, ''), n.id);
  }
  const host = liveHost();
  return { has: shownNode, edge: (a, b) => !!edgeOf(a, b), ai: (who) => ais.get(String(who).toLowerCase()) || '', sched: (id) => sch.get(String(id)) || '',
    site: host && nodeById.has('site:' + host) ? 'site:' + host : '' };
}
function spark3d(m) {
  const way = SM.sparkPath(m, sparkWays());
  if (!way) return null;
  const color = moveColor(m, document.body), now = performance.now();
  sparkLast = { n: m.n, act: m.act, station: m.station || '', dir: way.dir, path: way.path.slice(), ring: way.ring, color, calm: !!calm };
  sparkMade.push(sparkLast); if (sparkMade.length > 60) sparkMade.shift();
  sparksRun++;
  if (document.hidden) { sparksDone++; return sparkLast; }
  if (!way.path.length) {                               // Spider itself, or a place the sphere does not show: SPIDER rings
    if (way.ring) flash.set(way.ring, { at: now, color });
    sparksDone++; dirty = true; return sparkLast;
  }
  if (calm) {                                           // nothing travels: the lines it used and where it went, at once
    for (let i = 0; i + 1 < way.path.length; i++) traces.set(edgeKey(way.path[i], way.path[i + 1]), { color, at: now });
    flash.set(way.path[way.path.length - 1], { at: now, color });
    sparksDone++; dirty = true; return sparkLast;
  }
  sparks.push({ path: way.path, color, t0: now, lit: 0, m: { n: m.n, act: m.act, station: m.station } });
  while (sparks.length > SM.SPARKS_MOST) sparkEnd(sparks.shift(), now);
  dirty = true;
  return sparkLast;
}
function sparkEnd(s, now) {                             // arrived: the last line keeps its colour, the place rings
  for (let i = s.lit; i + 1 < s.path.length; i++) traces.set(edgeKey(s.path[i], s.path[i + 1]), { color: s.color, at: now });
  flash.set(s.path[s.path.length - 1], { at: now, color: s.color });
  sparksDone++;
}
function sparkTold(station) {                           // 6.5.2's "told without a move of its own": a ring there, nothing travels
  const id = SM.STATION_NODE[station];
  if (!id || !shownNode(id) || document.hidden) return;
  flash.set(id, { at: performance.now(), color: stationColor(station, document.body) });
  dirty = true;
}
const tracesLive = (t) => { for (const v of traces.values()) if (t - v.at < SM.TRACE_MS) return true; return false; };
// Calm turned on (or this page was hidden): the sparks on their way arrive at once, nothing keeps moving
function sparksRest() { const now = performance.now(); while (sparks.length) sparkEnd(sparks.shift(), now); dirty = true; }
document.addEventListener('visibilitychange', () => { if (document.hidden) sparksRest(); });
function drawSparks(P, t) {
  for (let k = sparks.length - 1; k >= 0; k--) {
    const s = sparks[k];
    const at = SM.sparkAt(s.path, t - s.t0);
    for (; s.lit < at.i; s.lit++) traces.set(edgeKey(s.path[s.lit], s.path[s.lit + 1]), { color: s.color, at: t });   // a line passed
    if (at.done || t - s.t0 > SM.SPARK_MS * s.path.length + 1500) { sparks.splice(k, 1); sparkEnd(s, t); continue; }
    const a = P.get(s.path[at.i]), b = P.get(s.path[at.i + 1]);
    if (!a || !b) { sparks.splice(k, 1); sparksDone++; continue; }       // its place went (a rebuild): it simply ends
    const mx = (a.x + b.x) / 2 + (H / 2 - (a.y + b.y) / 2) * 0.06, my = (a.y + b.y) / 2 + ((a.x + b.x) / 2 - W / 2) * 0.06;   // the line's own curve
    const on = (u) => ({ x: (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * mx + u * u * b.x, y: (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * my + u * u * b.y });
    const u = 1 - (1 - at.u) ** 2, depth = Math.min(1, (a.s + b.s) / 2);
    for (let j = 4; j >= 1; j--) {                      // a short tail, fading
      const q = on(Math.max(0, u - j * 0.045));
      ctx.fillStyle = `rgba(${rgb(s.color)},${(0.5 - j * 0.1) * depth})`;
      ctx.beginPath(); ctx.arc(q.x, q.y, (3.2 - j * 0.45) * depth, 0, Math.PI * 2); ctx.fill();
    }
    const h = on(u), g = 10 * depth;
    ctx.drawImage(sprite(s.color), h.x - g, h.y - g, g * 2, g * 2);
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.arc(h.x, h.y, 3.4 * depth, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------------------------------------------------------------- live
let rebuildTimer = null;
const soon = (ms = 700) => { clearTimeout(rebuildTimer); rebuildTimer = setTimeout(rebuild, ms); };

const PAGE_ID = Math.random().toString(36).slice(2, 8);             // 6.6.2: this SPHERE page, for the Debug page's health list
R.listen((m) => {
  if (!m) return;
  if (m.type === 'who?') {                                             // 6.6.2: one health list: this page answers for itself
    R.emit('here', { n: m.n, page: 'sphere', id: PAGE_ID, heardAgo: mvHeardAt == null ? null : Date.now() - mvHeardAt,
      what: `${G.nodes.length} things on the map${web && web.web.list.length ? ', the site\'s web drawn' : ''}` });
    return;
  }
  if (FROM_PANEL.has(m.type)) mvHeardAt = Date.now();                  // 6.5.1: the panel is there (the light's "Unknown" reads it)
  if (m.type === 'beat') { if (m.quiet) mvQuiet = Math.max(5, Number(m.quiet)) * 1000; if (mv && Number(m.total) !== mvTotal) mvSync(); return; }
  if (m.type === 'web') { webHeard(m); return; }
  if (m.type === 'input') { inputHeard(m); return; }                  // 6.6.2: who has the mouse and keyboard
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
$('#back').onclick = () => { if (history.length > 1) { history.pop(); select(history[history.length - 1].id, true); } };
$('#tostart').onclick = () => { if (history.length) select(history[0].id, true); };          // 6.6.2: the trail stays
let pageCalm = false;
$('#calm').onclick = () => { pageCalm = !pageCalm; calm = LOOK.setPageCalm(pageCalm); $('#calm').classList.toggle('on', pageCalm); if (calm) sparksRest(); dirty = true; };
// The owner's Look and feel settings (theme, text size, Reduce motion), from any page.
LOOK.onLook(() => { pal = LOOK.palette(); sprites.clear(); calm = LOOK.calm(); if (calm) sparksRest(); dirty = true; });
$('#listbtn').onclick = () => { const l = $('#list'); l.classList.toggle('hidden'); $('#listbtn').classList.toggle('on', !l.classList.contains('hidden')); if (!l.classList.contains('hidden')) renderList(); };
$('#selftests').onchange = () => rebuild();
$('#search').addEventListener('input', () => { if (!$('#list').classList.contains('hidden')) renderList(); });
$('#search').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  // 6.6.2: "everything connected to Caveman Focus" opens on that thing (and starts the trail there)
  const asked = KD.connectedAsk(e.target.value, G.nodes.map((x) => x.label));
  if (asked) { focusByName(asked); return; }
  const q = e.target.value.trim().toLowerCase();
  const n = G.nodes.find((x) => x.label.toLowerCase().includes(q));
  if (n) select(n.id);
});
addEventListener('hashchange', () => { if (/^#focus=/.test(location.hash)) focusFromHash(); });
addEventListener('resize', resize);
onScale(resize);                                   // 6.6.2: a sharper or plainer screen: the map is drawn sharp again

// "Prove it on this PC" asks this page to open a record and say what it shows.
const PROBE = new URLSearchParams(location.search).get('probe');
if (PROBE) {
  R.listen(async (m) => {
    if (!m || m.type !== 'probe-ask' || m.nonce !== PROBE || m.page !== 'sphere.html') return;
    if (m.selftests) { $('#selftests').checked = true; await rebuild(); }
    const ok = select(m.select);
    await new Promise((r) => setTimeout(r, 300));
    const box = $('#info .dohere');
    // 6.6.2: the kinds and connections too (Prove it's "views" proves UI-KINDS with them)
    const mc = edgeOf('app:mc', 'project:Caveman Focus');
    R.emit('probe-answer', { nonce: PROBE, page: 'sphere.html', selected: ok, info: $('#info').innerText,
      dohere: doCoverage(), dotext: box ? box.innerText : '', kinds: window.sphere.kinds(), rels: window.sphere.rels(), guesses: window.sphere.guesses(),
      key: document.querySelectorAll('#key_kinds .keykind canvas.keysym').length, why: mc ? { title: edgeTitle(mc), lines: KD.whyWords(mc, labelOf) } : null,
      related: window.sphere.related('task:' + String(m.select || '').replace(/^task:/, '')).length,
      ways: Object.fromEntries(Object.keys(SM.STATION_NODE).map((s) => [s, window.sphere.sparkWay({ station: s, act: 'step', dir: 'out' })])) });   // 6.6.2: UI-SPARKS
  });
}

window.sphere = {
  state: () => ({ nodes: G.nodes.length, edges: G.edges.length, selected, edge: selEdge, info: $('#info').innerText, live, actions: (G.actions || []).slice(), ids: G.nodes.map((n) => n.id),
    workers: [...workers.entries()].sort((a, b) => a[0] - b[0]).map(([n, w]) => ({ n, tid: w.tid || '', state: w.state || '', step: w.step || 0 })),
    trail: trail.map((t) => Object.assign({}, t)), web: web ? web.state() : null,
    moves: mv ? Object.assign(mv.state(), { shown: !$('#movescard').classList.contains('hidden'), lines: [...document.querySelectorAll('#mvs_list li')].map((li) => li.textContent),
      light: $('#mvs_light').textContent, lightKey: $('#mvs_light').dataset.key || '', heardAgo: mvHeardAt == null ? null : Date.now() - mvHeardAt, quietMs: mvQuiet }) : null }),
  select, rebuild,
  // 6.6.2: Spider's moves on the sphere, and the cut-off task
  sparks: () => ({ run: sparksRun, done: sparksDone, now: sparks.map((s) => ({ path: s.path.slice(), color: s.color, act: s.m.act, station: s.m.station })), last: sparkLast,
    made: sparkMade.map((x) => Object.assign({}, x)),
    traces: [...traces.entries()].filter(([, v]) => performance.now() - v.at < SM.TRACE_MS).map(([k, v]) => ({ line: k, color: v.color })) }),
  sparkWay: (m) => SM.sparkPath(m, sparkWays()),
  cut: () => G.nodes.filter((n) => n.cut).map((n) => ({ id: n.id, knot: n._knot ? { x: Math.round(n._knot.x), y: Math.round(n._knot.y) } : null, steps: n.data.cut ? n.data.cut.steps : 0 })),
  doCoverage,
  find: (q) => G.nodes.filter((n) => n.label.toLowerCase().includes(String(q).toLowerCase())).map((n) => n.id),
  // 6.6.2: kinds, connections and why, for scripts and tests
  kinds: () => G.nodes.reduce((m, n) => { const k = KD.kindOf(n); m[k] = (m[k] || 0) + 1; return m; }, {}),
  rels: () => G.edges.reduce((m, e) => { m[e.rel] = (m[e.rel] || 0) + 1; return m; }, {}),
  guesses: () => G.edges.filter((e) => e.guess).map((e) => `${e.a} ${e.kind} ${e.b}`),
  why: (a, b) => { const e = edgeOf(a, b); return e ? { title: edgeTitle(e), rel: e.rel, kind: e.kind, lines: KD.whyWords(e, labelOf) } : null; },
  relWord: (from, to) => viaWord(from, to),
  selectEdge: (a, b) => selectEdge(edgeOf(a, b)),
  edgeAt: (a, b, u = 0.5) => { const e = edgeOf(a, b); if (!e || !e._q) return null; const q = e._q, v = 1 - u; return { x: v * v * q.ax + 2 * v * u * q.mx + u * u * q.bx, y: v * v * q.ay + 2 * v * u * q.my + u * u * q.by }; },
  hitAt: (x, y) => { const n = hit(x, y); const e = n ? null : hitEdge(x, y); return { node: n ? n.id : null, edge: e ? { a: e.a, b: e.b } : null }; },
  nodeAt: (id) => { const n = nodeById.get(id); return n && n._p ? { x: n._p.x, y: n._p.y, r: n._r } : null; },
  crumbs: () => history.map((c) => ({ id: c.id, via: c.via, label: labelOf(c.id) })),
  focus: (name) => focusByName(name),
  hidden: () => [...hiddenKinds],
  related: (id) => (adj.get(id) || []).map((r) => ({ id: r.id, word: KD.relWord(r.e, id), kind: r.kind })),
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
  try { const f = await (await fetch(chrome.runtime.getURL('FILES.json'), { cache: 'no-store' })).json(); oneFacts({ helper: f.helper || '', spider: f.spider || '' }); } catch (e) { /* no file list: One Spider says less */ }
  silk = new Silk();
  await silk.init();
  helper = new Helper();
  resize();
  await rebuild();
  renderMission();
  const want = decodeURIComponent((location.hash.match(/^#task=(.+)$/) || [])[1] || '');
  const p = G.nodes.find((n) => n.type === 'project');
  if (want && nodeById.has('task:' + want)) select('task:' + want);    // "See it in SPHERE" on the panel's task card
  else if (/^#focus=/.test(location.hash)) focusFromHash();            // 6.6.2: "Show me everything connected to ..."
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
