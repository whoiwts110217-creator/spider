// millennium.js -- the capability board. Pieces, their dependencies, and the
// evidence behind every colour, for each environment separately. You decide
// what goes into your assembly; Spider only reports what passed where.
// 5.0: every piece shows how many pieces it needs and how many need it. Picking
// one traces its whole chain (what it stands on in gold, what stands on it in
// blue) and the drawer lists what blocks it, worst first.

import { GROUPS, BLOCKS, byId } from './lib/blocks.js';
import { board, counts, environments, MEANING } from './lib/status.js';
import * as ST from './lib/status.js';
import * as CK from './lib/checks.js';
import * as PF from './lib/proof.js';
import { askAgain, AGAIN_WORDS } from './lib/again.js';
import { sha256hex } from './lib/util.js';
import { listen, emit, VERSION } from './lib/records.js';
import * as LOOK from './lib/look.js';
import { Emblem } from './lib/emblem.js';
import * as AB from './lib/abilities.js';          // 6.6.2: abilities made of pieces, and the Forge IDs
import * as AS from './lib/assembly.js';          // 6.6.2: your capabilities, by drag, and the layout file
import * as RP from './lib/replay.js';            // 6.6.2: a recorded failure, replayed on the pieces
import { ioOf } from './lib/piece-io.js';         // 6.6.2: what goes in and what comes out of each piece

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const SVG = 'http://www.w3.org/2000/svg';
let envs = [], cur = 0, boards = [], filter = 'all', selected = null, assembly = {}, peeked = null, emblem = null;
// 6.6: a Prove it run, followed live: { env, nonce, of, i, name, now: [pieces being tested], recs, passed, failed, open, ended }
let live = null;
const liveLog = [];               // each result as it came in, and the colour its piece showed then (for the lab)
const users = Object.fromEntries(BLOCKS.map((b) => [b.id, ST.usersOf(b.id)]));
const shown = new Map();          // "env|piece" -> the colour last shown, so a change can be marked once
const COLORS = ['GREEN', 'YELLOW', 'RED', 'GRAY'];
// 6.6.2: your capabilities (lib/assembly.js), what you had before loading a layout file, and what the last action said
let caps = AS.emptyAssemblies(), before = null, capSaid = '';
const PIECE_IDS = BLOCKS.map((b) => b.id);
const depsOf = (id) => (byId[id] ? byId[id].deps : []);
// 6.6.2: a recorded failure being replayed: { env, label, rp, i, marks: Map(piece -> pass|fail|open), cur, done, timer, delays }
let replay = null;
const replayLog = [];

// ------------------------------------------------------------------ the chain
const chainOf = (id) => ST.chainOf(id);
const chainEdges = (id) => ST.chainEdges(id);
const blockers = (id, bd = boards[cur]) => ST.blockersOf(id, bd);

// ------------------------------------------------------------------ loading
async function load() {
  envs = await environments();
  if (live && !live.ended && !envs.some((e) => e.env.id === live.env.id)) envs.unshift({ env: live.env, records: [], source: 'this PC' });   // 6.6: a run with nothing saved yet
  if (!envs.length) envs = [{ env: { id: 'none', label: 'No tests recorded yet: click "Prove it on this PC"' }, records: [], source: '' }];
  boards = envs.map((e) => board(liveRecords(e)));
  try {
    const st = await chrome.storage.local.get(['assembly', 'assemblies', 'assemblyBefore']);
    assembly = st.assembly || {};
    caps = AS.readStored(st.assemblies, PIECE_IDS);
    before = st.assemblyBefore && typeof st.assemblyBefore === 'object' ? st.assemblyBefore : null;
  } catch (e) { assembly = {}; caps = AS.emptyAssemblies(); before = null; }
  if (cur >= envs.length) cur = 0;
  render();
  if (selected) showDetail(selected);
}

// the records to colour an environment by: what is saved, plus what a live run has sent since it started
function liveRecords(e) { return live && !live.saved && e.env.id === live.env.id ? e.records.concat(live.recs) : e.records; }

function when(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const mins = Math.round((Date.now() - d) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  if (mins < 48 * 60) return `${Math.round(mins / 60)} h ago`;
  return d.toLocaleDateString();
}

// A bar in four colours: how many pieces are green, yellow, red and gray.
function meter(c, total, cls) {
  const bar = el('div', 'meter' + (cls ? ' ' + cls : ''));
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', COLORS.map((k) => `${c[k]} ${k.toLowerCase()}`).join(', ') + ` of ${total}`);
  for (const k of COLORS) {
    if (!c[k]) continue;
    const seg = el('span', 'seg bg-' + k);
    seg.style.flexGrow = String(c[k]);
    seg.title = `${c[k]} ${k}: ${MEANING[k]}`;
    bar.append(seg);
  }
  return bar;
}

// ------------------------------------------------------------------ the board
function render() {
  const bd = boards[cur];
  // environments
  const ev = $('#envs');
  ev.replaceChildren(...envs.map((e, i) => {
    const c = counts(boards[i]);
    const last = e.records.reduce((m, r) => (r.at > m ? r.at : m), '');
    const btn = el('button', i === cur ? 'on' : '');
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', i === cur ? 'true' : 'false');
    btn.append(el('span', '', (e.env.lab ? 'Lab: ' : 'This PC: ') + e.env.label.replace(/^Lab: /, '')),
      el('small', '', `${c.GREEN} green · ${c.YELLOW} yellow · ${c.RED} red · ${c.GRAY} gray${last ? ' · tested ' + when(last) : ''}`),
      meter(c, BLOCKS.length, 'thin'));
    btn.onclick = () => { cur = i; render(); if (selected) showDetail(selected); };
    return btn;
  }));
  // legend
  const ports = el('span', 'key-ports');
  const sample = el('span', 'ports');
  sample.append(el('b', 'pin', '3'), el('i', '', '▸'), el('b', 'pout', '5'));
  ports.append(sample, ' needs 3 pieces, 5 pieces need it');
  const chain = el('span', 'key-chain');
  chain.append(el('i', 'kl up'), ' what it stands on ', el('i', 'kl down'), ' what stands on it (pick a piece)');
  const open = el('span', 'key-open');     // 6.6.2: a link is finished only when the piece it comes from is green here
  open.append(el('i', 'kl done'), ' a finished link ', el('i', 'kl open'), ' unfinished: the piece it comes from is not green here yet');
  $('#legend').replaceChildren(...Object.entries(MEANING).map(([k, v]) => {
    const s = el('span');
    s.append(el('span', 'dot bg-' + k), ' ', el('b', 's-' + k, k), v);
    return s;
  }), ports, chain, open, el('span', '', `Spider ${VERSION}. A lab GREEN is never counted as a GREEN on your PC.`));
  const c = counts(bd);
  $('#summary').replaceChildren(
    el('span', 'sumtext', `${envs[cur].env.label}: ${c.GREEN} of ${BLOCKS.length} pieces proven here, ${c.RED} failing, ${c.YELLOW} not proven here yet, ${c.GRAY} not built.`),
    meter(c, BLOCKS.length, 'big'));
  renderLive();
  renderWork(bd);
  renderAbilities(bd);       // 6.6.2
  renderAssemble(bd);        // 6.6.2
  renderReplay();            // 6.6.2
  // the chain of the picked piece, so the tiles can say where they stand in it
  const ch = selected ? chainOf(selected) : null;
  const near = ch ? {
    up: new Map(ch.up.map((x) => [x.id, x.depth])),
    down: new Map(ch.down.map((x) => [x.id, x.depth])),
  } : null;
  // board
  const main = $('#board');
  main.classList.toggle('tracing', !!selected);
  main.classList.toggle('assembling', filter === 'accepted');
  main.replaceChildren(...GROUPS.map((g) => {
    const blocks = BLOCKS.filter((b) => b.group === g.id);
    const box = el('section', 'group');
    box.style.setProperty('--gcol', g.color);
    const h = el('h2');
    const gc = counts(Object.fromEntries(blocks.map((b) => [b.id, bd[b.id]])));
    h.append(el('span', 'dot', ''), el('span', 'gname', g.name), el('span', 'gc', `${gc.GREEN}/${blocks.length} green`));
    h.firstChild.style.background = g.color;
    const tiles = el('div', 'tiles');
    for (const b of blocks) tiles.append(tile(b, bd[b.id], near));
    box.append(h, meter(gc, blocks.length, 'gmeter'), tiles);
    return box;
  }));
  requestAnimationFrame(drawLinks);
}

// 6.6: what needs work here, failing first, then what the most pieces stand on; each with its next repair
function renderWork(bd) {
  const box = $('#worklist');
  box.classList.toggle('hidden', filter !== 'work');
  if (filter !== 'work') { box.replaceChildren(); return; }
  const list = ST.needsWork(bd);
  const head = el('p', 'wsum', ST.needsWorkWords(bd, envs[cur].env.label));
  const rows = list.slice(0, 40).map((x) => {
    const r = el('button', 'wrow');
    r.dataset.id = x.id;
    r.append(el('span', 'dot bg-' + x.color), el('b', 'mono', x.id), el('span', 'wname', x.name),
      el('span', 'wholds', x.holds ? `${x.holds} stand on it` : ''), el('span', 'wfix', x.repair));
    r.onclick = () => select(x.id);
    return r;
  });
  box.replaceChildren(head, ...rows, ...(list.length > 40 ? [el('p', 'muted', `and ${list.length - 40} more, all on the board below.`)] : []));
}

// 6.6: a Prove it run, as it happens (the colours below change with each result; the evidence is saved at the end)
function renderLive() {
  const bar = $('#live');
  if (!live) { bar.classList.add('hidden'); bar.replaceChildren(); return; }
  bar.classList.remove('hidden');
  bar.classList.toggle('ended', !!live.ended);
  const here = live.env.id === envs[cur].env.id;
  const so = `${live.passed} passed, ${live.failed} failed${live.open ? `, ${live.open} not run` : ''}`;
  const words = live.ended
    ? `Prove it finished on ${live.env.label}: ${so}${live.stopped ? ' (stopped)' : ''}. ${live.saved ? 'The colours below are saved.' : 'Nothing was saved.'}`
    : `Proving it on ${live.env.label}: test ${live.i} of ${live.of}${live.name ? `, now ${live.name}` : ''}${live.now && live.now.length ? ` (${live.now.join(', ')})` : ''}. So far: ${so}.${here ? '' : ' (It runs on another environment: pick it above to watch.)'}`;
  const m = el('div', 'meter thin livemeter');
  const done = el('span', 'seg bg-GREEN'); done.style.flexGrow = String(Math.max(0, live.ended ? live.of : live.i - 1));
  const left = el('span', 'seg'); left.style.flexGrow = String(Math.max(0, live.ended ? 0 : live.of - live.i + 1));
  m.append(done, left);
  bar.replaceChildren(el('span', 'livewords', words), m);
}

function onProve(m) {
  if (m.phase === 'start') {
    live = { env: m.env, nonce: m.nonce, of: m.of, i: 0, name: '', now: [], recs: [], passed: 0, failed: 0, open: 0, ended: false, saved: false };
    let i = envs.findIndex((e) => e.env.id === m.env.id);
    if (i < 0) {
      if (envs.length === 1 && envs[0].env.id === 'none') envs = [];
      envs.unshift({ env: m.env, records: [], source: 'this PC' });
      boards.unshift(board([]));
      i = 0;
    }
    cur = i;                                   // you asked to prove it here: watch it here
    boards[cur] = board(liveRecords(envs[cur]));
    render();
    return;
  }
  if (!live || m.nonce !== live.nonce) return;
  const i = envs.findIndex((e) => e.env.id === live.env.id);
  if (m.phase === 'now') {
    live.i = m.i; live.name = m.name; live.now = m.blocks || [];
    render();
    liveLog.push({ phase: 'now', nonce: live.nonce, test: m.test, i: m.i, of: m.of, testing: outlined(), words: $('#live').innerText, at: Date.now() });
    return;
  }
  if (m.phase === 'rec') {
    live.recs.push({ block: m.block, test: m.test, pass: m.pass, detail: m.detail, ms: m.ms, at: new Date().toISOString(), version: VERSION, env: live.env.id, selftest: live.nonce });
    if (m.pass === true) live.passed++; else if (m.pass === false) live.failed++; else live.open++;
    if (i >= 0) boards[i] = board(liveRecords(envs[i]));
    live.now = (live.now || []).filter((x) => x !== m.block);
    render();
    liveLog.push({ phase: 'rec', nonce: live.nonce, block: m.block, test: m.test, pass: m.pass, color: i >= 0 ? boards[i][m.block].color : '', tile: tileColor(m.block), testing: outlined(), at: Date.now() });
    if (liveLog.length > 400) liveLog.shift();
    if (selected === m.block) showDetail(selected);
    return;
  }
  if (m.phase === 'end') {
    Object.assign(live, { ended: true, now: [], stopped: m.stopped, saved: m.saved, passed: m.passed, failed: m.failed, open: m.open });
    render();                                  // it says so at once
    load();                                    // then the saved evidence: the colours from storage, as they will stay
  }
}

const outlined = () => [...document.querySelectorAll('.tile[data-testing]')].map((t) => t.dataset.id);
const tileColor = (id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); return t ? t.dataset.color : ''; };

function setFilter(f) {
  filter = f;
  for (const g of document.querySelectorAll('.filters button')) g.classList.toggle('on', g.dataset.f === f);
  render();
}

// #needs-work: the Needs work view (Spider, "which parts of you aren't working?"); #piece=ID: that piece, picked
function followHash() {
  const h = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (h === 'needs-work') setFilter('work');
  if (h === 'abilities') setFilter('abilities');        // 6.6.2
  if (h === 'assembly') setFilter('accepted');          // 6.6.2
  const pm = /^piece=([A-Za-z0-9-]+)$/.exec(h);
  const forge = pm && AB.forgeById(pm[1]);              // 6.6.2: a Forge candidate ID opens the piece that does that job
  if (pm && byId[pm[1]]) select(pm[1]);
  else if (forge && forge.piece) select(forge.piece);
  else if (forge) { setFilter('abilities'); const f = document.querySelector('#abilities details.forge'); if (f) { f.open = true; f.scrollIntoView({ block: 'nearest' }); } }
}

function tile(b, s, near) {
  const t = el('button', 'tile' + (b.composite ? ' comp' : ''));
  t.dataset.id = b.id;
  t.dataset.color = s.color;
  t.style.setProperty('--st', `var(--${s.color.toLowerCase()})`);
  const nIn = b.deps.length, nOut = (users[b.id] || []).length;
  const fix = s.color === 'RED' || s.color === 'YELLOW' ? ST.repairFor(b.id, boards[cur]) : '';
  t.title = `${b.name}: ${s.color} - ${s.why || ''}${fix ? '\nNext repair: ' + fix : ''}\nNeeds ${nIn} piece(s); ${nOut} piece(s) need it.`;
  const st = el('div', 'st');
  st.append(el('span', 's-' + s.color, s.color));
  const dots = el('span', 'envdots');
  envs.forEach((e, i) => { const d = el('span', 'dot bg-' + boards[i][b.id].color); d.title = `${e.env.label}: ${boards[i][b.id].color}`; dots.append(d); });
  if (envs.length > 1) st.append(dots);
  const top = el('span', 'ttop');
  const ports = el('span', 'ports');
  ports.title = `It needs ${nIn} piece(s); ${nOut} piece(s) need it`;
  ports.append(el('b', 'pin' + (nIn ? '' : ' none'), String(nIn)), el('i', '', '▸'), el('b', 'pout' + (nOut ? '' : ' none'), String(nOut)));
  top.append(el('span', 'id', b.id), ports);
  t.append(top, el('span', 'nm', b.name), el('span', 'acc', '◆ in my assembly'));
  if (b.composite) t.append(el('span', 'e2e', 'end to end: made of other pieces'));     // 6.6.2: an ability's whole test, apart from one piece
  if (s.color === 'RED' || (filter === 'work' && fix)) t.append(el('span', 'fix', '→ ' + fix));     // 6.6: the next repair, on the piece
  t.append(st);
  if (live && !live.ended && live.env.id === envs[cur].env.id && (live.now || []).includes(b.id)) { t.classList.add('testing'); t.dataset.testing = '1'; }
  const a = assembly[b.id];
  if (a && a.accepted) t.classList.add('accepted');
  const show = filter === 'all' || filter === 'abilities' || (filter === 'accepted' ? a && a.accepted : filter === 'work' ? s.color === 'RED' || s.color === 'YELLOW' : s.color === filter);
  if (!show) t.classList.add('faded');
  if (selected) {
    if (b.id === selected) t.classList.add('sel');
    else if (byId[selected].deps.includes(b.id)) t.classList.add('dep');
    else if ((users[selected] || []).includes(b.id)) t.classList.add('user');
    else if (near && near.up.has(b.id)) t.classList.add('up');
    else if (near && near.down.has(b.id)) t.classList.add('down');
    else t.classList.add('off');
  }
  // a colour that changed since this page last showed it is marked once (not in calm)
  const key = envs[cur].env.id + '|' + b.id;
  const was = shown.get(key);
  if (was && was !== s.color && !LOOK.calm()) {
    t.classList.add('shift');
    t.style.setProperty('--shift', `var(--${s.color.toLowerCase()})`);
  }
  shown.set(key, s.color);
  // 6.6.2: a recorded failure being replayed lights each piece of that run in turn, in the colour its result had then
  if (replay && replay.env === envs[cur].env.id && replay.marks.has(b.id)) {
    t.dataset.replay = replay.marks.get(b.id);
    if (replay.cur === b.id) t.classList.add('replaying');
  }
  // 6.6.2: drag a piece into one of your capabilities (In my assembly)
  t.draggable = true;
  t.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', b.id);
    e.dataTransfer.setData('application/x-spider-piece', b.id);
    e.dataTransfer.effectAllowed = 'copy';
    document.body.classList.add('dragging');
  });
  t.addEventListener('dragend', () => document.body.classList.remove('dragging'));
  t.onclick = () => select(b.id);
  t.onmouseenter = t.onfocus = () => peek(b.id, t);
  t.onmouseleave = t.onblur = () => peek(null);
  return t;
}

function box(id) {
  const t = document.querySelector(`.tile[data-id="${id}"]`);
  if (!t) return null;
  const r = t.getBoundingClientRect();
  return { l: r.left + scrollX, r: r.right + scrollX, y: r.top + r.height / 2 + scrollY };
}

// A line runs from the needed piece to the piece that needs it, by the sides that
// face each other. To a piece on the right it leaves by the tab (the notch on the
// right) and comes in from the left, like pieces snapping together; to a piece on
// the left, the other way round. Between pieces in the same column it bends out
// past the tabs, so no line loops round the board.
function pathEl(from, to, cls) {
  const a = box(from), b = box(to);
  if (!a || !b) return null;
  const d = linkPath(a, b);
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  p.setAttribute('class', cls);
  return p;
}

function linkPath(a, b) {
  let x1, x2, s1, s2;
  if (b.l >= a.r) { x1 = a.r + 5; x2 = b.l; s1 = 1; s2 = -1; }
  else if (b.r <= a.l) { x1 = a.l; x2 = b.r + 5; s1 = -1; s2 = 1; }
  else { x1 = a.r + 5; x2 = b.r + 5; s1 = 1; s2 = 1; }
  const dx = Math.abs(x2 - x1), dy = Math.abs(b.y - a.y);
  const k = s1 === s2 ? Math.max(16, Math.min(34, dy * 0.25)) : Math.max(24, Math.min(160, dx / 2 + dy * 0.12));
  return `M${x1},${a.y} C${x1 + s1 * k},${a.y} ${x2 + s2 * k},${b.y} ${x2},${b.y}`;
}

// The picked piece's whole chain, flowing from what is needed to what needs it,
// and a lighter preview of the piece under the pointer.
function drawLinks() {
  const svg = $('#links');
  svg.setAttribute('width', 0); svg.setAttribute('height', 0);       // (measure the page without this layer: 6.5.2)
  svg.setAttribute('width', document.documentElement.scrollWidth);
  svg.setAttribute('height', document.documentElement.scrollHeight);
  svg.replaceChildren();
  const bd = boards[cur] || {};
  if (selected && byId[selected]) {
    for (const e of chainEdges(selected)) {
      const weak = bd[e.from] && bd[e.from].color !== 'GREEN';
      const p = pathEl(e.from, e.to, `ln ${e.side}${e.direct ? ' direct' : ''}${weak ? ' weak' : ''}`);
      if (p) svg.append(p);
    }
  }
  if (peeked && peeked !== selected && byId[peeked]) {
    for (const d of byId[peeked].deps) { const p = pathEl(d, peeked, 'ln peek up'); if (p) svg.append(p); }
    for (const u of users[peeked] || []) { const p = pathEl(peeked, u, 'ln peek down'); if (p) svg.append(p); }
  }
}

// The small card under the pointer: status, why, and the piece's neighbours.
function peek(id, t) {
  peeked = id;
  const card = $('#peek');
  if (!id || !t) { card.classList.add('hidden'); requestAnimationFrame(drawLinks); return; }
  const b = byId[id], s = boards[cur][id];
  const bl = blockers(id);
  card.replaceChildren(
    el('b', '', b.name),
    el('div', 'pk-st s-' + s.color, s.color + (s.why ? ': ' + String(s.why).slice(0, 140) : '')),
    el('div', 'pk-n', `Needs ${b.deps.length ? b.deps.join(', ') : 'nothing'} · ${(users[id] || []).length} piece(s) need it`),
    el('div', 'pk-bl', bl.length ? `${bl.length} piece(s) under it are not green yet` : (chainOf(id).up.length ? 'Everything under it is green here' : 'It stands on its own')));
  const r = t.getBoundingClientRect();
  card.classList.remove('hidden');
  const w = card.offsetWidth, h = card.offsetHeight;
  let x = r.left + scrollX, y = r.bottom + scrollY + 6;
  if (x + w > scrollX + innerWidth - 8) x = scrollX + innerWidth - w - 8;
  if (r.bottom + h + 10 > innerHeight) y = r.top + scrollY - h - 6;
  card.style.left = Math.max(scrollX + 4, x) + 'px';
  card.style.top = y + 'px';
  requestAnimationFrame(drawLinks);
}

function select(id) {
  if (!byId[id]) return false;
  selected = id;
  peeked = null;
  $('#peek').classList.add('hidden');
  render();
  showDetail(id);
  const t = document.querySelector(`.tile[data-id="${id}"]`);
  if (t) t.scrollIntoView({ block: 'nearest', behavior: LOOK.calm() ? 'auto' : 'smooth' });
  return true;
}

// ------------------------------------------------------------------ the drawer
function showDetail(id) {
  const b = byId[id];
  const s = boards[cur][id];
  const body = $('#dbody');
  body.replaceChildren();
  const add = (n) => { body.append(n); return n; };
  add(el('h3', '', b.name));
  const sub = add(el('div', 'muted'));
  sub.append(el('span', 'mono', b.id), ` · ${GROUPS.find((g) => g.id === b.group).name}`, b.composite ? ' · made of other pieces (all must be green)' : '');
  add(el('p', '', b.does));
  // 6.6.2: the Forge prototype's ID for this piece, what goes in and what comes out, and the abilities it is part of
  for (const f of AB.forgeOf(id)) add(el('p', 'forgeid muted', `Spider Forge ID: ${f.id} (${f.what})${f.note ? `. ${f.note}` : ''}.`));
  const io = ioOf(id);
  if (io) {
    add(el('h4', '', 'What goes in, what comes out'));
    const t = add(el('div', 'io'));
    t.append(el('b', '', 'In'), el('span', '', io.in), el('b', '', 'Out'), el('span', '', io.out));
  }
  const parts = AB.abilitiesOf(id);
  if (parts.length) {
    add(el('h4', '', 'Part of an ability'));
    const list = add(el('div', 'partof'));
    for (const x of parts) {
      const btn = el('button', 'partbtn', AB.partOfWords(x));
      btn.title = 'Show this ability: its pieces in the order they work, and whether it is finished end to end here';
      btn.onclick = () => showAbility(x.ability);
      list.append(btn);
    }
  }
  add(el('h4', '', 'Status in each environment'));
  envs.forEach((e, i) => {
    const x = boards[i][id];
    const row = add(el('div', 'envstat'));
    row.append(el('span', 'dot bg-' + x.color), el('span', 'w s-' + x.color, x.color), el('span', '', `${e.env.label}${i === cur ? ' (shown)' : ''}: ${x.why || ''}`));
  });
  // 5.0: the chain, and what blocks this piece
  const ch = chainOf(id);
  const bl = blockers(id);
  add(el('h4', '', 'What blocks this piece'));
  const upGreen = ch.up.filter((x) => boards[cur][x.id].color === 'GREEN').length;
  add(el('p', 'chainline', ch.up.length
    ? `It stands on ${ch.up.length} piece(s) in ${envs[cur].env.label}: ${upGreen} green, ${ch.up.length - upGreen} not yet.`
    : 'It stands on no other piece.'));
  if (bl.length) {
    const list = add(el('div', 'blockers'));
    for (const x of bl.slice(0, 12)) {
      const row = el('div', 'blk');
      const btn = depBtn(x.id);
      row.append(btn, el('span', 'bwhy', `${x.depth === 1 ? 'needed directly' : x.depth + ' steps down'}${x.why ? ' · ' + String(x.why).slice(0, 120) : ''}`));
      list.append(row);
    }
    if (bl.length > 12) add(el('div', 'muted', `and ${bl.length - 12} more.`));
  } else if (ch.up.length) add(el('div', 's-GREEN', 'Nothing: every piece under it is green here.'));
  if (ch.down.length) {
    add(el('h4', '', 'What it holds up'));
    const waiting = ch.down.filter((x) => boards[cur][x.id].color !== 'GREEN').length;
    add(el('p', 'chainline', `${ch.down.length} piece(s) stand on it${s.color !== 'GREEN' && waiting ? `; ${waiting} of them are not green yet either` : ''}.`));
  }
  if (b.deps.length) {
    add(el('h4', '', 'Depends on'));
    const d = add(el('div', 'deps'));
    for (const x of b.deps) d.append(depBtn(x));
  }
  if ((users[id] || []).length) {
    add(el('h4', '', 'Used by'));
    const d = add(el('div', 'deps'));
    for (const x of users[id]) d.append(depBtn(x));
  }
  add(el('h4', '', `Evidence in ${envs[cur].env.label}`));
  const recs = envs[cur].records.filter((r) => r.block === id).sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 8);
  if (!recs.length) add(el('div', 'muted', 'No test has been recorded for this piece in this environment.'));
  for (const r of recs) {
    const e = add(el('div', 'ev'));
    const w = r.pass === true ? 'PASSED' : r.pass === false ? 'FAILED' : 'NOT RUN';
    const from = r.shipped ? ' · from the lab run shipped with Spider' : envs[cur].env.lab ? ' · run in this browser' : '';   // 6.6.1: where it was earned
    e.append(el('b', r.pass === true ? 's-GREEN' : r.pass === false ? 's-RED' : 's-YELLOW', w), ` ${when(r.at)} · Spider ${r.version} · test "${r.test}"${r.ms ? ` · ${(r.ms / 1000).toFixed(1)}s` : ''}${from}`, el('br'), r.detail || '');
    if (r.pass === false) {          // 6.6.2: what the failure looked like, played back on the pieces from that run's records
      const rb = el('button', 'replaybtn', '▶ Replay this failure');
      rb.title = 'Play back the Prove it run it came from, piece by piece on the board, up to this failure. Nothing runs again.';
      rb.onclick = () => startReplay(r);
      e.append(el('br'), rb);
    }
  }
  // 6.6.1: where its code is, line by line with a hash, what that code touches, and what proves it
  add(el('h4', '', 'Where it lives'));
  const src = PF.SOURCE[id] || [];
  if (src.length) {
    const list = add(el('div', 'srclist'));
    for (const x of src) list.append(srcRow(x));
    const tw = PF.touchWords(id);
    if (tw.length) { const t = add(el('p', 'touches')); t.append(el('b', '', 'What its code touches: '), tw.join('; ') + '.'); }
    add(el('p', 'muted small', 'Read from the code this version shipped (each # is the start of its lines\' SHA-256). Prove it\'s "source" check hashes the same lines in the files Chrome loaded.'));
  } else if (b.src.length) { const pre = add(el('pre', 'code')); pre.textContent = b.src.join('\n'); } else add(el('div', 'muted', 'No code yet.'));
  const pr = PF.proofOf(id);
  if (pr.checks.length || pr.lab.length) {
    add(el('h4', '', 'What proves it'));
    const list = add(el('div', 'srclist'));
    for (const c of pr.checks) list.append(el('div', 'srcline', PF.checkLine(c)));
    for (const x of pr.lab) list.append(el('div', 'srcline', PF.labLine(x)));
  }
  add(el('h4', '', 'What it needs'));
  add(el('p', '', s.color === 'GREEN' ? 'Nothing: it passed here on this version.'
    : s.color === 'RED' ? `It failed here: ${s.why}.${s.blockedBy.length ? ' It also depends on failing pieces: ' + s.blockedBy.join(', ') + '.' : ''}`
      : s.color === 'GRAY' ? b.gray
        : (b.realOnly ? `Proof from real use: ${b.realOnly}.` : 'A passing test here: click "Prove it on this PC" in the Spider panel.')));
  if (s.color === 'RED' || s.color === 'YELLOW') { const nx = add(el('p', 'nextfix')); nx.append(el('b', '', 'Next repair: '), ST.repairFor(id, boards[cur])); }
  // 6.6.1: prove this piece again: only its own checks and what they need; the results add to the rest
  add(el('h4', '', 'Prove this piece again'));
  const plan = CK.planFor({ blocks: id });
  if (plan.only.length) {
    add(el('p', 'againplan', CK.planWords(plan) + ' Every other piece keeps the result it has.'));
    const row = add(el('div', 'againrow'));
    const go = el('button', 'again', 'Prove this piece again');
    const going = !!(live && !live.ended);
    const said = el('span', 'againsaid muted', going ? 'A Prove it run is going: this waits for it to finish.' : '');
    go.disabled = going;
    go.onclick = () => proveAgain(id, go, said);
    row.append(go, said);
  } else {
    add(el('p', 'muted', b.gray ? 'Nothing to prove yet: it is not built.' : `No Prove it check covers this piece yet: its proof is the lab's own test, shipped with Spider${b.realOnly ? `, or real use (${b.realOnly})` : ''}.`));
  }
  // owner assembly
  add(el('h4', '', 'Your assembly (your decision, never Spider\'s)'));
  const a = assembly[id] || {};
  const lab = add(el('label', 'own'));
  const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!a.accepted;
  lab.append(cb, 'Accepted into my assembly');
  const note = add(el('textarea'));
  note.placeholder = 'Your notes on this piece';
  note.value = a.note || '';
  const open = b.deps.filter((d) => !(assembly[d] && assembly[d].accepted));
  if (a.accepted && open.length) add(el('p', 's-YELLOW', `Unresolved connections: ${open.join(', ')} ${open.length > 1 ? 'are' : 'is'} not in your assembly yet.`));
  // 6.6.2: your capabilities: which have this piece, and add it to one (the same as dragging it there)
  const mine = caps.caps.filter((c) => c.pieces.includes(id));
  const capRow = add(el('div', 'capadd'));
  capRow.append(el('span', 'muted', mine.length ? `In your capabilities: ${mine.map((c) => c.name).join(', ')}.` : 'In none of your capabilities yet.'));
  if (caps.caps.length) {
    const sel = el('select', 'capsel');
    sel.setAttribute('aria-label', 'Your capability');
    for (const c of caps.caps) { const o = el('option', '', c.name); o.value = c.id; sel.append(o); }
    const go = el('button', 'capgo', 'Add to this capability');
    go.onclick = () => dropInto(sel.value, id, null);
    capRow.append(sel, go);
  } else {
    const mk = el('button', 'capgo', '+ New capability with this piece');
    mk.onclick = async () => { const c = await capNew(); if (c) dropInto(c.id, id, null); };
    capRow.append(mk);
  }
  const save = async () => {
    assembly[id] = { accepted: cb.checked, note: note.value.slice(0, 2000), at: new Date().toISOString() };
    await chrome.storage.local.set({ assembly });
    emit('record', { kind: 'assembly', from: PAGE_ID });
    render();
    showDetail(id);
  };
  cb.onchange = save;
  note.onchange = save;
  $('#detail').classList.remove('hidden');
}

function depBtn(id) {
  const x = boards[cur][id];
  const btn = el('button');
  btn.append(el('span', 'dot bg-' + (x ? x.color : 'GRAY')), `${id} ${byId[id] ? byId[id].name : ''}`);
  btn.onclick = () => select(id);
  return btn;
}

// 6.6.1: a named piece of code opens into its lines, read from the file Chrome loaded and hashed again (a whole file,
// or a file of the helper's, stays one line: the helper's files are not inside the extension)
function srcRow(x) {
  if (x.kind === 'file' || !String(x.file).startsWith('extension/')) return el('div', 'srcline mono', PF.sourceLine(x));
  const d = el('details', 'srccode');
  d.append(el('summary', 'srcline mono', PF.sourceLine(x)));
  d.addEventListener('toggle', async () => {
    if (!d.open || d.dataset.read) return;
    d.dataset.read = '1';
    const pre = el('pre', 'code');
    pre.textContent = 'Reading…';
    d.append(pre);
    try {
      const r = await fetch(chrome.runtime.getURL(x.file.replace(/^extension\//, '')), { cache: 'no-store' });
      const text = PF.rangeText(PF.linesOf(await r.text()), x);
      const part = text.split('\n'), most = 60;
      pre.textContent = part.slice(0, most).map((l, i) => String(x.from + i).padStart(5) + '  ' + l).join('\n') +
        (part.length > most ? `\n      … ${part.length - most} more lines, to line ${x.to}` : '');
      const now = (await sha256hex(text)).slice(0, 12);
      d.append(el('p', 'small ' + (now === x.hash ? 's-GREEN' : 's-RED'), now === x.hash ? `These lines hash as shown (#${now}).`
        : `These lines now hash #${now}, not #${x.hash}: the file Chrome loaded is not the one this version shipped.`));
      d.dataset.hash = now;
    } catch (e) { pre.textContent = 'Could not read it: ' + String(e.message || e); }
  });
  return d;
}

function closeDetail() { $('#detail').classList.add('hidden'); selected = null; render(); }

// 6.6.1: ask the Spider panel to prove one piece again. The panel shows its plan first (your Run starts it);
// it answers at once, saying whether it is busy.
async function proveAgain(id, btn, said) {
  btn.disabled = true;
  said.textContent = AGAIN_WORDS.asking;
  const how = await askAgain({ blocks: [id] });
  said.textContent = AGAIN_WORDS[how];
  if (how === 'ok') setTimeout(() => { btn.disabled = !!(live && !live.ended); }, 4000);
  else btn.disabled = false;
}

// ------------------------------------------------------------------ 6.6.2: abilities made of pieces
// Each ability is its pieces in the order they work, joined where both sides are green here (dashed where a link is
// not finished yet), and then the whole of it: finished end to end only when the test that runs all of it passed here.
function renderAbilities(bd) {
  const box = $('#abilities');
  box.classList.toggle('hidden', filter !== 'abilities');
  if (filter !== 'abilities') { box.replaceChildren(); return; }
  const states = AB.ABILITIES.map((a) => AB.abilityState(a, bd));
  const fin = states.filter((x) => x.finished).length;
  const head = el('p', 'absum', `${envs[cur].env.label}: ${fin} of ${states.length} abilities finished end to end. A piece that works on its own is not yet a finished ability: an ability counts as finished only when the test that runs all of it passed here and every piece in it is green here.`);
  box.replaceChildren(head, ...states.map(abilityRow), forgeBox(bd));
}

function stepChip(st, n) {
  const c = el('button', 'abstep');
  c.dataset.id = st.id;
  c.dataset.color = st.color;
  c.style.setProperty('--st', `var(--${st.color.toLowerCase()})`);
  c.append(el('span', 'abn', String(n)), el('span', 'abw', st.word), el('span', 'abid', st.id));
  c.title = `${st.id} ${byId[st.id] ? byId[st.id].name : ''}: ${st.color} here`;
  c.onclick = () => select(st.id);
  return c;
}

function abilityRow(x) {
  const row = el('div', 'abrow stage-' + x.stage);
  row.dataset.ability = x.id;
  const top = el('div', 'abtop');
  top.append(el('b', 'abname', x.name), el('span', 'abstage', AB.STAGE_WORDS[x.stage]), el('span', 'abcount', `${x.green} of ${x.of} pieces green here`));
  const strip = el('div', 'abstrip');
  x.steps.forEach((st, i) => {
    if (i) {
      const done = st.color === 'GREEN' && x.steps[i - 1].color === 'GREEN';
      const j = el('i', 'abjoin' + (done ? ' done' : ' open'));
      j.title = done ? 'A finished link: both pieces are green here' : 'Not finished: a piece on one side is not green here yet';
      strip.append(j);
    }
    strip.append(stepChip(st, i + 1));
  });
  strip.append(el('i', 'abjoin whole' + (x.finished ? ' done' : ' open')));
  const end = el(x.end ? 'button' : 'span', 'abend' + (x.finished ? ' done' : '') + (x.end ? '' : ' none'));
  if (x.end) {
    end.dataset.id = x.end.id;
    end.dataset.color = x.end.color;
    end.style.setProperty('--st', `var(--${x.end.color.toLowerCase()})`);
    end.append(el('span', 'abw', x.finished ? '✓ Finished end to end' : 'End to end: not yet'), el('span', 'abid', x.end.id));
    end.title = `${x.end.id} ${byId[x.end.id].name}: the test that runs all of it (${x.end.color} here)`;
    end.onclick = () => select(x.end.id);
  } else end.append(el('span', 'abw', 'No end-to-end test yet'));
  strip.append(end);
  row.append(top, strip, el('p', 'abwords', AB.abilityWords(x)));
  return row;
}

// The Spider Forge prototype's candidate IDs, each on the one piece that does that job (none twice), or saying why none does
function forgeBox(bd) {
  const d = el('details', 'forge');
  const placed = AB.FORGE.filter((f) => f.piece).length, none = AB.FORGE.length - placed;
  d.append(el('summary', '', `Spider Forge prototype IDs: ${AB.FORGE.length}, ${placed} of them on a piece of Spider (none twice)${none ? `, ${none} with none` : ''}`));
  for (const f of AB.FORGE) {
    const r = el('div', 'forgerow');
    r.dataset.forge = f.id;
    r.append(el('b', 'mono', f.id), el('span', 'fwhat', f.what));
    if (f.piece) {
      const c = bd[f.piece] ? bd[f.piece].color : 'GRAY';
      const btn = el('button', 'fpiece');
      btn.append(el('span', 'dot bg-' + c), `${f.piece} ${byId[f.piece].name}`);
      btn.onclick = () => select(f.piece);
      r.append(btn);
    } else r.append(el('span', 'fnone', 'No piece in Spider: ' + f.why + '.'));
    d.append(r);
  }
  d.append(el('p', 'muted small', 'From the Forge hand-off in your notes. A piece keeps its own colour from its own evidence: an ID placed on it proves nothing by itself.'));
  return d;
}

function showAbility(aid) {
  setFilter('abilities');
  const row = document.querySelector(`#abilities .abrow[data-ability="${aid}"]`);
  if (row) {
    row.classList.add('lit');
    row.scrollIntoView({ block: 'nearest', behavior: LOOK.calm() ? 'auto' : 'smooth' });
    setTimeout(() => row.classList.remove('lit'), 1600);
  }
}

// ------------------------------------------------------------------ 6.6.2: your capabilities (In my assembly)
function renderAssemble(bd) {
  const box = $('#assemble');
  const on = filter === 'accepted';
  box.classList.toggle('hidden', !on);
  if (!on) { box.replaceChildren(); return; }
  const accepted = Object.values(assembly).filter((a) => a && a.accepted).length;
  const head = el('div', 'ashead');
  head.append(el('p', 'assum', `Your assembly: ${accepted} piece${accepted === 1 ? '' : 's'} accepted, ${caps.caps.length} capabilit${caps.caps.length === 1 ? 'y' : 'ies'}. ` +
    'Drag a piece from the board into a capability (or use "Add to this capability" in its drawer): the capability shows what its pieces still stand on that is not in it. ' +
    'Putting a piece in a capability accepts it into your assembly. Your decision, never Spider\'s: Spider never adds, moves or removes anything here.'));
  const tools = el('div', 'astools');
  const mk = el('button', 'asnew', '+ New capability');
  mk.onclick = () => capNew();
  const sv = el('button', 'assave', 'Save my layout to a file');
  sv.title = 'Your capabilities, the pieces you accepted and your notes, as a file in your Downloads (it stays on this PC)';
  sv.onclick = saveLayout;
  const ld = el('button', 'asload', 'Load a layout file');
  ld.title = 'Put back an arrangement you saved; what you have now is kept, so "Undo the load" can put it back';
  ld.onclick = () => $('#layoutfile').click();
  tools.append(mk, sv, ld);
  if (before) { const u = el('button', 'asundo', 'Undo the load'); u.onclick = undoLoad; tools.append(u); }
  head.append(tools, el('p', 'assaid', capSaid));
  const list = el('div', 'caps');
  if (!caps.caps.length) list.append(el('p', 'muted asempty', 'No capability yet. "+ New capability" makes one; then drag pieces into it.'));
  for (const c of caps.caps) list.append(capCard(c, bd));
  box.replaceChildren(head, list);
}

const isPieceDrag = (e) => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('application/x-spider-piece'));

function capCard(c, bd) {
  const x = AS.capState(c, bd, depsOf);
  const card = el('section', 'cap' + (x.complete ? ' complete' : ''));
  card.dataset.cap = c.id;
  const h = el('div', 'caph');
  const ren = el('button', 'capbtn', 'Rename');
  ren.onclick = () => { const n = prompt('Name this capability', c.name); if (n != null && AS.renameCap(caps, c.id, n)) saveCaps(`Renamed it "${capOf(c.id).name}".`); };
  const del = el('button', 'capbtn', 'Remove');
  del.onclick = () => { if (confirm(`Remove the capability "${c.name}"? Its pieces stay on the board and in your assembly.`)) { AS.dropCap(caps, c.id); saveCaps(`Removed the capability "${c.name}".`); } };
  h.append(el('b', 'capname', c.name), el('span', 'capcount', `${x.pieces.length} piece${x.pieces.length === 1 ? '' : 's'} · ${x.green} green here`), ren, del);
  const row = el('div', 'capchips');
  for (const p of x.pieces) row.append(capChip(c, p, x));
  row.append(el('div', 'capdrop', x.pieces.length ? 'Drop a piece here' : 'Drop pieces here'));
  const miss = el('div', 'capmiss');
  if (x.pieces.length && x.missing.length) {
    miss.append(el('span', 'capmisshead', `Still missing ${x.missing.length}: what its pieces stand on`));
    for (const m of x.missing.slice(0, 24)) {
      const b = el('button', 'capghost');
      b.dataset.id = m.id;
      b.dataset.color = m.color;
      b.title = `${m.id} ${byId[m.id].name}: ${m.color} here. Needed by ${m.for.join(', ')}${m.depth > 1 ? ` (${m.depth} steps down)` : ''}. Click to put it in.`;
      b.append(el('span', 'dot bg-' + m.color), `+ ${m.id}`);
      b.onclick = () => dropInto(c.id, m.id, null);
      miss.append(b);
    }
    if (x.missing.length > 24) miss.append(el('span', 'muted', `and ${x.missing.length - 24} more`));
  } else if (x.pieces.length) miss.append(el('span', 's-GREEN', 'Nothing missing: everything its pieces stand on is in it.'));
  card.append(h, row, miss, el('p', 'capwords', AS.capWords(x)));
  card.addEventListener('dragover', (e) => { if (isPieceDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; card.classList.add('over'); } });
  card.addEventListener('dragleave', (e) => { if (!card.contains(e.relatedTarget)) card.classList.remove('over'); });
  card.addEventListener('drop', (e) => {
    if (!isPieceDrag(e)) return;
    e.preventDefault();
    card.classList.remove('over');
    const id = e.dataTransfer.getData('application/x-spider-piece') || e.dataTransfer.getData('text/plain');
    const on = e.target && e.target.closest ? e.target.closest('.capchip') : null;
    dropInto(c.id, id, on ? on.dataset.id : null);
  });
  return card;
}

// One piece in a capability: its colour, and whether what it stands on directly is in the capability and green here
function capChip(c, p, x) {
  const ch = el('span', 'capchip');
  ch.dataset.id = p.id;
  ch.dataset.color = p.color;
  ch.style.setProperty('--st', `var(--${p.color.toLowerCase()})`);
  const notIn = depsOf(p.id).filter((d) => !c.pieces.includes(d));
  const notGreen = depsOf(p.id).filter((d) => c.pieces.includes(d) && x.pieces.find((q) => q.id === d).color !== 'GREEN');
  if (notIn.length || notGreen.length) {
    ch.classList.add('open');
    ch.title = `Unfinished: ${[notIn.length ? `it stands on ${notIn.join(', ')}, not in this capability` : '', notGreen.length ? `${notGreen.join(', ')} not green here` : ''].filter(Boolean).join('; ')}`;
  } else ch.title = depsOf(p.id).length ? 'Everything it stands on directly is in this capability and green here' : 'It stands on no other piece';
  ch.draggable = true;
  ch.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', p.id);
    e.dataTransfer.setData('application/x-spider-piece', p.id);
    e.dataTransfer.effectAllowed = 'copyMove';
  });
  const open = el('button', 'capopen');
  open.append(el('b', 'mono', p.id), ' ', byId[p.id] ? byId[p.id].name : '');
  open.onclick = () => select(p.id);
  const out = el('button', 'capx', '×');
  out.title = `Take ${p.id} out of "${c.name}" (it stays in your assembly)`;
  out.setAttribute('aria-label', out.title);
  out.onclick = () => { AS.takePiece(caps, c.id, p.id); saveCaps(`Took ${p.id} out of "${c.name}".`); };
  ch.append(open, out);
  return ch;
}

const capOf = (capId) => AS.capOf(caps, capId);

async function capNew(name) {
  const c = AS.newCap(caps, name || '');
  if (!c) { capSaid = `You have ${AS.CAPS_MOST} capabilities, the most there can be.`; render(); return null; }
  await saveCaps(`Made "${c.name}". Drag pieces into it.`);
  return c;
}

// The owner's drag (or click) puts a piece in a capability; that accepts it into the assembly too
async function dropInto(capId, id, beforeId) {
  const c = capOf(capId);
  if (!c || !byId[id]) return false;
  const had = c.pieces.includes(id);
  if (!AS.putPiece(caps, capId, id, beforeId)) return false;
  if (!(assembly[id] && assembly[id].accepted)) assembly[id] = Object.assign({}, assembly[id] || {}, { accepted: true, at: new Date().toISOString() });
  await saveCaps(had ? `Moved ${id} in "${c.name}".` : `Put ${id} in "${c.name}".`);
  return true;
}

async function saveCaps(said) {
  capSaid = said || '';
  try { await chrome.storage.local.set({ assemblies: caps, assembly }); } catch (e) { capSaid = `${said || ''} It could not be kept for next time: ${String(e.message || e)}.`; }
  emit('record', { kind: 'assembly', from: PAGE_ID });
  render();
  if (selected) showDetail(selected);
}

let lastLayout = null;          // what "Save my layout" last wrote (for the lab)
function saveLayout() {
  const obj = AS.layoutFile(caps, assembly, VERSION);
  const name = `spider-millennium-layout-${obj.saved.slice(0, 19).replace(/[:T]/g, '-')}.json`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2) + '\n'], { type: 'application/json' }));
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  lastLayout = { name, obj };
  capSaid = `Saved ${obj.caps.length} capabilit${obj.caps.length === 1 ? 'y' : 'ies'} and ${obj.accepted.length} accepted piece${obj.accepted.length === 1 ? '' : 's'} as ${name}, in your Downloads. It stays on this PC.`;
  render();
  return obj;
}

async function loadLayout(obj, opts = {}) {
  const r = AS.readLayout(obj, PIECE_IDS);
  if (!r.ok) { capSaid = AS.loadWords(r); render(); return r; }
  const have = caps.caps.length || Object.values(assembly).some((a) => a && (a.accepted || a.note));
  if (have && !opts.yes && !confirm(`Replace your assembly (${caps.caps.length} capabilit${caps.caps.length === 1 ? 'y' : 'ies'}) with the file's (${r.caps.length})? What you have now is kept: "Undo the load" puts it back.`)) {
    capSaid = 'Not loaded: you kept your assembly as it is.';
    render();
    return Object.assign(r, { kept: true });
  }
  const now = new Date().toISOString();
  before = { assembly, assemblies: caps, at: now };
  const next = {};
  for (const id of r.accepted) next[id] = { accepted: true, note: r.notes[id] || '', at: now };
  for (const [id, n] of Object.entries(r.notes)) if (!next[id]) next[id] = { accepted: false, note: n, at: now };
  assembly = next;
  caps = { v: AS.LAYOUT_V, caps: r.caps.map((c) => Object.assign({}, c, { at: now })) };
  capSaid = AS.loadWords(r, true);          // the words change with what they describe
  try { await chrome.storage.local.set({ assembly, assemblies: caps, assemblyBefore: before }); } catch (e) { capSaid += ' (It could not be kept for next time: ' + String(e.message || e) + '.)'; }
  emit('record', { kind: 'assembly', from: PAGE_ID });
  render();
  if (selected) showDetail(selected);
  return r;
}

async function undoLoad() {
  if (!before) return false;
  assembly = before.assembly || {};
  caps = AS.readStored(before.assemblies, PIECE_IDS);
  before = null;
  capSaid = 'Put back what you had before the load.';
  try { await chrome.storage.local.set({ assembly, assemblies: caps }); await chrome.storage.local.remove('assemblyBefore'); } catch (e) { capSaid += ' (It could not be kept for next time: ' + String(e.message || e) + '.)'; }
  emit('record', { kind: 'assembly', from: PAGE_ID });
  render();
  if (selected) showDetail(selected);
  return true;
}

// ------------------------------------------------------------------ 6.6.2: a recorded failure, replayed on the pieces
function startReplay(rec, all = false) {
  stopReplay(false);
  const closing = !!selected;
  if (closing) { selected = null; $('#detail').classList.add('hidden'); }      // the whole board, not hidden behind the drawer
  requestAnimationFrame(() => { const b = $('#replaybar'); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', behavior: 'auto' }); });
  const e = envs[cur];
  const rp = RP.replayOf(e.records, rec, depsOf);
  const calm = LOOK.calm();
  replay = { env: e.env.id, label: e.env.label, rp, i: -1, marks: new Map(), cur: '', done: false, timer: 0, delays: RP.replayPace(rp.rows), calm };
  replayLog.length = 0;
  if (calm || all) { while (!replay.done) stepReplay(false); render(); return replay; }     // calm mode: all at once
  if (closing) render();          // the board without the drawer's lines
  stepReplay(true);
  return replay;
}

function stepReplay(go) {
  const R = replay;
  if (!R || R.done) return;
  R.i++;
  const row = R.rp.rows[R.i];
  R.marks.set(row.block, RP.passMark(row.pass));
  R.cur = row.block;
  R.done = R.i >= R.rp.rows.length - 1;
  replayLog.push({ i: R.i, block: row.block, pass: row.pass, at: Date.now() });
  if (go) {
    if (!R.done) R.timer = setTimeout(() => stepReplay(true), R.delays[R.i + 1]);
    showReplayStep();
  }
}

// One step of the replay: the tiles' marks and the bar, without building the board again
function showReplayStep() {
  if (!replay) return;
  const here = replay.env === envs[cur].env.id;
  for (const t of document.querySelectorAll('.tile')) {
    const m = here ? replay.marks.get(t.dataset.id) : undefined;
    if (m) t.dataset.replay = m; else delete t.dataset.replay;
    t.classList.toggle('replaying', here && replay.cur === t.dataset.id);
  }
  renderReplay();
}

function stopReplay(again = true) {
  if (replay) clearTimeout(replay.timer);
  replay = null;
  if (again) render();
}

function renderReplay() {
  const bar = $('#replaybar');
  if (!replay) { bar.classList.add('hidden'); bar.replaceChildren(); return; }
  const R = replay, rp = R.rp;
  bar.classList.remove('hidden');
  bar.classList.toggle('ended', R.done);
  const here = R.env === envs[cur].env.id;
  const row = rp.rows[Math.max(0, R.i)];
  const name = (id) => (byId[id] ? byId[id].name : '');
  const kids = [el('span', 'livewords', RP.replayHead(rp, R.label) + (here ? '' : ' (It was recorded on another environment: pick it above to see it on the pieces.)'))];
  const m = el('div', 'meter thin livemeter');
  const done = el('span', 'seg ' + (R.done ? 'bg-RED' : 'bg-GREEN')); done.style.flexGrow = String(R.i + 1);
  const left = el('span', 'seg'); left.style.flexGrow = String(Math.max(0, rp.rows.length - R.i - 1));
  m.append(done, left);
  kids.push(m);
  const list = el('div', 'rprows');
  rp.rows.slice(0, R.i + 1).forEach((r) => {
    const c = el('button', 'rprow ' + RP.passMark(r.pass) + (r.it ? ' it' : '') + (r.n === R.i + 1 && !R.done ? ' now' : ''));
    c.textContent = `${r.n}. ${r.block}`;
    c.title = RP.rowWords(r, name(r.block)) + (r.detail ? ' · ' + r.detail : '');
    c.onclick = () => select(r.block);
    list.append(c);
  });
  kids.push(list);
  if (R.done) {
    const it = rp.rows[rp.rows.length - 1];
    const f = el('div', 'rpfail');
    f.append(el('b', 's-RED', `The failure: ${RP.rowWords(it, name(it.block))}`), el('span', 'rpdetail', it.detail || '(no words were recorded with it)'),
      el('span', 'rpstood', RP.stoodWords(rp.stood)));
    const fix = boards[cur] && boards[cur][it.block] && boards[cur][it.block].color !== 'GREEN' ? ST.repairFor(it.block, boards[cur]) : '';
    if (fix && here) { const nx = el('span', 'nextfix'); nx.append(el('b', '', 'Next repair: '), fix); f.append(nx); }
    kids.push(f);
  } else kids.push(el('span', 'rpnow', `Now: ${RP.rowWords(row, name(row.block))}`));
  const btns = el('div', 'rpbtns');
  if (!R.done) { const all = el('button', '', 'Show all at once'); all.onclick = () => { clearTimeout(R.timer); while (!R.done) stepReplay(false); showReplayStep(); }; btns.append(all); }
  else { const again = el('button', '', 'Replay again'); again.onclick = () => { const rec = lastFailed(); if (rec) startReplay(rec); }; btns.append(again); }
  const close = el('button', '', 'Close the replay'); close.onclick = () => stopReplay(true);
  btns.append(close);
  kids.push(btns);
  bar.replaceChildren(...kids);
}

// the record the replay is of (to replay it again)
function lastFailed() {
  if (!replay) return null;
  const it = replay.rp.rows[replay.rp.rows.length - 1];
  const e = envs.find((x) => x.env.id === replay.env);
  return e ? e.records.filter((r) => r.block === it.block && r.pass === false && r.test === it.test).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0] || null : null;
}

// ------------------------------------------------------------------ wiring
for (const f of document.querySelectorAll('.filters button')) f.onclick = () => setFilter(f.dataset.f);
addEventListener('hashchange', followHash);
$('#closedetail').onclick = closeDetail;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && selected) closeDetail(); });
$('#prove').onclick = () => {
  let heard = false;
  const stopListening = listen((m) => { if (m.type === 'ack' && m.cmd === 'selftest') heard = true; });
  emit('cmd', { cmd: 'selftest' });
  setTimeout(() => { stopListening(); if (!heard) alert('Open the Spider panel first (click the Spider icon), then click "Prove it on this PC" there.'); }, 1500);
};
addEventListener('resize', () => requestAnimationFrame(drawLinks));
// 6.6.2: the lines are drawn where the pieces are: when anything above the board grows or shrinks (the replay bar, a
// view, the live bar), they are drawn again
try {
  const ro = new ResizeObserver(() => requestAnimationFrame(drawLinks));
  for (const id of ['live', 'worklist', 'replaybar', 'abilities', 'assemble', 'summary', 'legend']) { const e = document.getElementById(id); if (e) ro.observe(e); }
} catch (e) { /* an older browser: the lines are drawn again on the next change */ }
// 6.6.2: a layout file you saved, loaded back (it replaces your assembly only after you say so; Undo puts it back)
$('#layoutfile').onchange = async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let obj = null;
  try { obj = JSON.parse(await f.text()); } catch (er) { capSaid = 'Not loaded: the file is not a layout file (it is not JSON). Nothing changed.'; render(); return; }
  await loadLayout(obj);
};
const PAGE_ID = Math.random().toString(36).slice(2, 8);             // 6.6.2: this MILLENNIUM page, for the Debug page's health list (and its own assembly messages are not news to it)
listen((m) => {
  if (m.type === 'who?') { emit('here', { n: m.n, page: 'millennium', id: PAGE_ID }); return; }     // 6.6.2: one health list
  if (m.type === 'prove') { onProve(m); return; }
  // 6.6.2: and another page's change to your assembly (never this page's own: it has it already, and reading it back
  // while a second drop is being kept could lose that drop)
  if (m.type === 'record' && (['evidence', 'aichecks'].includes(m.kind) || (m.kind === 'assembly' && m.from !== PAGE_ID))) load();
  if (m.type === 'state' && m.live && emblem) emblem.set(m.live.state);    // the emblem shows what Spider is doing now
});

window.millennium = {
  state: () => ({ env: envs[cur] && envs[cur].env, envs: envs.map((e) => e.env.id), counts: counts(boards[cur]),
    records: envs[cur] ? envs[cur].records.length : 0, shipped: envs[cur] ? envs[cur].records.filter((r) => r.shipped).length : 0,   // 6.6.1
    status: Object.fromEntries(Object.entries(boards[cur]).map(([k, v]) => [k, v.color])) }),
  select, setEnv: (id) => { const i = envs.findIndex((e) => e.env.id === id); if (i >= 0) { cur = i; render(); if (selected) showDetail(selected); } return i >= 0; },
  detailText: () => $('#dbody').innerText,
  reload: load,
  // 5.0: the chain behind a piece, and what blocks it here
  chain: (id) => { const c = chainOf(id); return { up: c.up.map((x) => x.id), down: c.down.map((x) => x.id) }; },
  blockers: (id) => blockers(id).map((x) => ({ id: x.id, color: x.color, depth: x.depth })),
  links: () => [...document.querySelectorAll('#links path')].map((p) => p.getAttribute('class')),
  // 6.6: what needs work, and a Prove it run followed live
  filter: () => filter, setFilter,
  work: () => ST.needsWork(boards[cur]).map((x) => ({ id: x.id, color: x.color, repair: x.repair, holds: x.holds })),
  workWords: () => $('#worklist').innerText,
  live: () => (live ? { nonce: live.nonce, env: live.env.id, of: live.of, i: live.i, name: live.name, now: (live.now || []).slice(), passed: live.passed, failed: live.failed, open: live.open,
    ended: live.ended, saved: live.saved, words: $('#live').innerText, testing: outlined() } : null),
  liveLog: () => liveLog.slice(),
  tileText: (id) => { const t = document.querySelector(`.tile[data-id="${id}"]`); return t ? t.innerText : null; },
  // 6.6.1: prove one piece again (the plan, and pressing its button in the drawer)
  againPlan: (id) => { const p = CK.planFor({ blocks: id }); return { only: p.only, brought: p.brought, words: CK.planWords(p) }; },
  proveAgain: (id) => { select(id); const b = document.querySelector('#dbody button.again'); if (!b || b.disabled) return false; b.click(); return true; },
  againSaid: () => { const x = document.querySelector('#dbody .againsaid'); return x ? x.textContent : null; },
  source: () => envs[cur] && envs[cur].source,
  // 6.6.2: abilities made of pieces, the Forge IDs, what goes in and out, your capabilities and the layout file, a failure replayed
  abilities: () => AB.ABILITIES.map((a) => AB.abilityState(a, boards[cur])),
  abilitiesText: () => $('#abilities').innerText,
  forge: () => AB.FORGE.map((f) => Object.assign({}, f)),
  io: (id) => ioOf(id),
  caps: () => JSON.parse(JSON.stringify(caps)),
  capState: (capId) => { const c = capOf(capId); return c ? AS.capState(c, boards[cur], depsOf) : null; },
  capNew: async (name) => { const c = await capNew(name); return c ? c.id : null; },
  capPut: (capId, id, beforeId) => dropInto(capId, id, beforeId || null),
  capTake: async (capId, id) => { const ok = AS.takePiece(caps, capId, id); if (ok) await saveCaps(`Took ${id} out.`); return ok; },
  capDrop: async (capId) => { const c = AS.dropCap(caps, capId); if (c) await saveCaps(`Removed the capability "${c.name}".`); return !!c; },
  assembleText: () => $('#assemble').innerText,
  capSaid: () => capSaid,
  layout: () => AS.layoutFile(caps, assembly, VERSION),
  saveLayout: () => { saveLayout(); return lastLayout; },
  loadLayout: (obj, yes) => loadLayout(obj, { yes: !!yes }),
  undoLoad,
  hasBefore: () => !!before,
  accepted: () => Object.keys(assembly).filter((k) => assembly[k] && assembly[k].accepted).sort(),
  replay: (id) => {
    const e = envs[cur];
    const rec = e && e.records.filter((r) => r.block === id && r.pass === false).sort((a, b) => String(b.at).localeCompare(String(a.at)))[0];
    if (!rec) return null;
    const R = startReplay(rec);
    return { rows: R.rp.rows.length, run: R.rp.run, after: R.rp.after };
  },
  replayState: () => (replay ? { i: replay.i, rows: replay.rp.rows.map((r) => ({ block: r.block, pass: r.pass, it: r.it })), done: replay.done, cur: replay.cur,
    marks: Object.fromEntries(replay.marks), stood: replay.rp.stood, words: $('#replaybar').innerText,
    tiles: Object.fromEntries([...document.querySelectorAll('.tile[data-replay]')].map((t) => [t.dataset.id, t.dataset.replay])),
    lit: [...document.querySelectorAll('.tile.replaying')].map((t) => t.dataset.id) } : null),
  replayLog: () => replayLog.slice(),
  stopReplay: () => { stopReplay(true); return true; },
};
const PROBE = new URLSearchParams(location.search).get('probe');
if (PROBE) {
  listen(async (m) => {
    if (!m || m.type !== 'probe-ask' || m.nonce !== PROBE || m.page !== 'millennium.html') return;
    await load();
    const ok = window.millennium.setEnv(m.env);
    const out = { nonce: PROBE, page: 'millennium.html', status: ok ? window.millennium.state().status : null };
    if (ok && m.chain && byId[m.chain]) {
      select(m.chain);
      drawLinks();                 // now: a probe page is a background tab, where animation frames never come
      Object.assign(out, { chain: window.millennium.chain(m.chain), blockers: window.millennium.blockers(m.chain),
        drawn: window.millennium.links().length, drawer: window.millennium.detailText().slice(0, 4000) });
    }
    if (ok && m.more) out.more = probeMore(m.more);     // 6.6.2
    emit('probe-answer', out);
  });
}

// 6.6.2 (Prove it, the "views" check): the abilities as drawn, a recorded failure replayed on the pieces (all at once:
// a probe page is a background tab), and a capability made, drawn and written to a layout file and read back. Your own
// assembly is never touched: the capability lives only in this probe.
function probeMore(failed) {
  const bd = boards[cur];
  setFilter('abilities');
  const abil = AB.ABILITIES.map((a) => AB.abilityState(a, bd));
  const shown = [...document.querySelectorAll('#abilities .abrow')].map((r) => r.dataset.ability);
  const joins = { done: document.querySelectorAll('#abilities .abjoin.done').length, open: document.querySelectorAll('#abilities .abjoin.open').length };
  const forgeRows = document.querySelectorAll('#abilities .forgerow').length;
  setFilter('all');
  const out = { abilities: abil.map((x) => ({ id: x.id, stage: x.stage, green: x.green, of: x.of })), shown, joins, forgeRows,
    forge: AB.FORGE.filter((f) => f.piece).length, io: BLOCKS.filter((b) => ioOf(b.id)).length, pieces: BLOCKS.length };
  const rec = envs[cur].records.filter((r) => r.block === failed && r.pass === false).pop();
  if (rec) {
    startReplay(rec, true);
    out.replay = { rows: replay.rp.rows.map((r) => `${r.block}:${RP.passMark(r.pass)}`), tiles: Object.fromEntries([...document.querySelectorAll('.tile[data-replay]')].map((t) => [t.dataset.id, t.dataset.replay])),
      done: replay.done, words: $('#replaybar').innerText.slice(0, 800) };
    stopReplay(true);
  }
  const st = AS.emptyAssemblies();
  const c = AS.newCap(st, 'Probe capability');
  AS.putPiece(st, c.id, 'BR-OPERATE');
  AS.putPiece(st, c.id, 'BR-TAB');
  const x = AS.capState(c, bd, depsOf);
  const card = capCard(c, bd);
  const file = JSON.parse(JSON.stringify(AS.layoutFile(st, { 'BR-TAB': { accepted: true } }, VERSION)));
  const back = AS.readLayout(file, PIECE_IDS);
  out.cap = { missing: x.missing.length, direct: x.missing.filter((m) => m.depth === 1).map((m) => m.id), ghosts: card.querySelectorAll('.capghost').length,
    open: [...card.querySelectorAll('.capchip.open')].map((e) => e.dataset.id), words: card.querySelector('.capwords').textContent,
    roundTrip: back.ok && back.caps.length === 1 && back.caps[0].pieces.join(',') === 'BR-OPERATE,BR-TAB' && back.accepted.join(',') === 'BR-TAB' };
  return out;
}

LOOK.start().catch(() => {});
const ec = $('#emblem');
if (ec) emblem = new Emblem(ec, { size: 22, calm: () => LOOK.calm() });
LOOK.onLook(() => { if (emblem) emblem.kick(); if (boards.length) { render(); if (selected) showDetail(selected); } });
load().then(() => { followHash(); if (PROBE) emit('probe-ready', { nonce: PROBE }); });
