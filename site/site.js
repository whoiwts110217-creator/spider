// site.js -- the SPHERE website: a sphere you can spin, and the same spin as
// Spider's SPHERE page. With Spider installed (and this site's address in its
// bridge list), a change made here shows in Spider, and a change made in Spider
// shows here. Without Spider the spin is kept in this browser and shared by
// all its tabs of this site. Newest change wins everywhere ("at" in spin.js).

import * as SP from './spin.js';

const $ = (s) => document.querySelector(s);
const CH = 'spider-sphere';
const LOCAL = 'sphereSpin';

// ---------------------------------------------------------------- the spin, kept in step
let spin = SP.normSpin(readLocal()), spinTurns = SP.turnsDone(spin), spinLine = '', linked = false;

function readLocal() { try { return JSON.parse(localStorage.getItem(LOCAL)); } catch (e) { return null; } }
function writeLocal(s) { try { localStorage.setItem(LOCAL, JSON.stringify(s)); } catch (e) { /* private mode */ } }
const post = (type, state) => window.postMessage({ channel: CH, from: 'site', type, state }, location.origin);

function applySpin(s) {
  const x = SP.normSpin(s);
  if (x.at < spin.at) return false;              // older than what this page has
  spin = x;
  spinTurns = SP.turnsDone(spin);                // only real progress turns the sphere, never a jump
  writeLocal(spin);
  renderSpin(true);
  return true;
}

function setSpin(patch, by = 'SPHERE website') {
  const next = SP.change(spin, patch, by);
  applySpin(next);
  post('set', next);                             // Spider's bridge passes it on (if Spider is here)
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

function showLink(version) {
  const l = $('#link');
  l.className = 'link ' + (linked ? 'on' : 'off');
  l.textContent = linked ? `Linked to Spider ${version || ''}: the spin is the same as on Spider's SPHERE`.replace('  ', ' ')
    : 'Spider not found here: the spin stays in this browser (see the README to link it)';
}

// ---------------------------------------------------------------- Spider's buttons (Spider 6.0)
// Stop, Pause, Resume and Status, shown only when you said yes in Spider (Settings, Remote
// control). Spider checks every press against your settings again and answers in one line.
let cmdSeq = 0, lastReply = '';
function showCommands(on) { $('#remotecard').classList.toggle('hidden', !on); }
function sendCommand(cmd) {
  const id = 'c' + (++cmdSeq);
  $('#rc_reply').textContent = `Sent "${cmd}" to Spider...`;
  window.postMessage({ channel: CH, from: 'site', type: 'command', command: String(cmd), id }, location.origin);
  return id;
}
document.querySelectorAll('#remotecard [data-cmd]').forEach((b) => { b.onclick = () => sendCommand(b.dataset.cmd); });

// Spider's bridge (sphere-bridge.js) talks to this page with window messages.
window.addEventListener('message', (e) => {
  const m = e.data;
  if (e.source !== window || !m || m.channel !== CH || m.from !== 'spider') return;
  if (m.type === 'ready') { post('hello'); return; }
  if ('commands' in m) showCommands(m.commands === true);
  if (m.type === 'reply') { lastReply = String(m.text || ''); $('#rc_reply').textContent = lastReply; return; }
  if (m.type === 'state') {
    const first = !linked;
    linked = true;
    showLink(m.version);
    if (!applySpin(m.state) && first) post('set', spin);   // this page's spin is newer: give it to Spider
  }
});
// Other tabs of this site, without Spider.
window.addEventListener('storage', (e) => { if (e.key === LOCAL && e.newValue) { try { applySpin(JSON.parse(e.newValue)); } catch (err) { /* bad value */ } } });

$('#spin').onclick = () => setSpin({ on: true, restart: true, target: SP.parseTurns($('#spinturns').value) });
$('#spinstop').onclick = () => setSpin({ on: false });
$('#spindir').onclick = () => setSpin({ dir: -spin.dir });
$('#spinreset').onclick = () => setSpin({ reset: true });
let speedTimer = null;
$('#spinspeed').addEventListener('input', () => {
  $('#spinrpm').textContent = String(SP.clampRpm($('#spinspeed').value));
  clearTimeout(speedTimer);
  speedTimer = setTimeout(() => setSpin({ rpm: SP.clampRpm($('#spinspeed').value) }), 120);
});
$('#spinspeed').addEventListener('change', () => { clearTimeout(speedTimer); setSpin({ rpm: SP.clampRpm($('#spinspeed').value) }); });
$('#spinturns').addEventListener('change', () => setSpin({ target: SP.parseTurns($('#spinturns').value) }));
$('#spinturns').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
setInterval(() => { if (SP.finished(spin)) setSpin({ on: false }, spin.by || 'SPHERE website'); }, 1000);

// ---------------------------------------------------------------- drawing
const canvas = $('#globe'), ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, yaw = 0.4, pitch = -0.35, drag = null;
const COLORS = ['#4dabf7', '#ffd43b', '#f783ac', '#b197fc', '#3bc9db', '#ffa94d', '#20c997', '#da77f2', '#8ce99a'];
const lines = [];
const P = (lat, lon) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; };
for (let lat = -60; lat <= 60; lat += 30) { const r = []; for (let lon = 0; lon <= 360; lon += 6) r.push(P(lat, lon)); lines.push(r); }
for (let lon = 0; lon < 180; lon += 30) {                 // meridians: great circles through both poles
  const l = lon * Math.PI / 180, r = [];
  for (let a = 0; a <= 360; a += 6) { const t = a * Math.PI / 180; r.push([Math.cos(t) * Math.sin(l), Math.sin(t), Math.cos(t) * Math.cos(l)]); }
  lines.push(r);
}
const N_DOTS = 28;                                        // spread evenly (a Fibonacci sphere)
const dots = Array.from({ length: N_DOTS }, (_, i) => ({ p: P(Math.asin(2 * (i + 0.5) / N_DOTS - 1) * 180 / Math.PI, i * 137.508), c: COLORS[i % COLORS.length], r: 2.5 + (i % 4) }));

function resize() {
  DPR = Math.min(2, devicePixelRatio || 1);
  const r = canvas.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

function project([x, y, z]) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x1 = x * cy - z * sy, z1 = x * sy + z * cy;
  const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
  return [x1, y2, z2];
}

const STARS = Array.from({ length: 90 }, (_, i) => ({
  x: ((i * 73.137) % 100) / 100, y: ((i * 41.913 + 17) % 100) / 100,
  r: 0.5 + (i % 3) * 0.45, a: 0.14 + (i % 5) * 0.08, p: i * 0.7,
}));

function draw(t = 0) {
  const R = Math.min(W, H) * 0.38, cx = W / 2, cy = H / 2;
  ctx.clearRect(0, 0, W, H);
  for (const s of STARS) {
    const tw = 0.65 + 0.35 * Math.sin(t * 0.0012 + s.p);
    ctx.fillStyle = `rgba(195,218,255,${(s.a * tw).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2); ctx.fill();
  }
  const glow = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.25);
  glow.addColorStop(0, 'rgba(77,171,247,.10)'); glow.addColorStop(1, 'rgba(77,171,247,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.lineWidth = 1;
  for (const ring of lines) {
    for (let i = 1; i < ring.length; i++) {
      const a = project(ring[i - 1]), b = project(ring[i]);
      ctx.strokeStyle = `rgba(165,216,255,${(0.05 + 0.35 * (((a[2] + b[2]) / 2 + 1) / 2)).toFixed(3)})`;
      ctx.beginPath(); ctx.moveTo(cx + a[0] * R, cy - a[1] * R); ctx.lineTo(cx + b[0] * R, cy - b[1] * R); ctx.stroke();
    }
  }
  const ds = dots.map((d) => ({ d, q: project(d.p) })).sort((u, v) => u.q[2] - v.q[2]);
  for (const { d, q } of ds) {
    const k = (q[2] + 1) / 2;
    ctx.globalAlpha = 0.25 + 0.75 * k;
    ctx.fillStyle = d.c;
    ctx.shadowColor = d.c; ctx.shadowBlur = 12 * k;
    ctx.beginPath(); ctx.arc(cx + q[0] * R, cy - q[1] * R, d.r * (0.7 + 0.5 * k), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.shadowBlur = 18; ctx.shadowColor = '#4dabf7'; ctx.fillStyle = '#4dabf7';
  ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}

function frame(t) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const turns = SP.turnsDone(spin);
  const spun = turns - spinTurns;
  spinTurns = turns;
  if (!drag) yaw += spin.dir * spun * Math.PI * 2;
  if (spin.on) renderSpin(false);
  draw(t);
}

canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw, pitch }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('drag'); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  yaw = drag.yaw + (e.clientX - drag.x) * 0.006;
  pitch = Math.max(-1.4, Math.min(1.4, drag.pitch + (e.clientY - drag.y) * 0.006));
});
const endDrag = () => { drag = null; canvas.classList.remove('drag'); };
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
addEventListener('resize', resize);

// For scripts, tests and Spider: sphereSite.spin({ turns: 30, rpm: 20 })
window.sphereSite = {
  spin: (o = {}) => setSpin({ on: true, restart: true, target: SP.parseTurns(o.turns), ...(o.rpm ? { rpm: o.rpm } : {}), ...(o.dir ? { dir: o.dir } : {}) }),
  stopSpin: () => setSpin({ on: false }),
  spinState: () => Object.assign(SP.normSpin(spin), { turns: SP.turnsDone(spin), text: SP.describeSpin(spin), linked, yaw }),
  command: (cmd) => sendCommand(cmd),
  commandsShown: () => !$('#remotecard').classList.contains('hidden'),
  lastReply: () => lastReply,
};

resize();
renderSpin(true);
showLink();
post('hello');                                   // the bridge may already be listening
requestAnimationFrame(frame);
