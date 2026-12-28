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
  try { assembly = (await chrome.storage.local.get('assembly')).assembly || {}; } catch (e) { assembly = {}; }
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
  $('#legend').replaceChildren(...Object.entries(MEANING).map(([k, v]) => {
    const s = el('span');
    s.append(el('span', 'dot bg-' + k), ' ', el('b', 's-' + k, k), v);
    return s;
  }), ports, chain, el('span', '', `Spider ${VERSION}. A lab GREEN is never counted as a GREEN on your PC.`));
  const c = counts(bd);
  $('#summary').replaceChildren(
    el('span', 'sumtext', `${envs[cur].env.label}: ${c.GREEN} of ${BLOCKS.length} pieces proven here, ${c.RED} failing, ${c.YELLOW} not proven here yet, ${c.GRAY} not built.`),
    meter(c, BLOCKS.length, 'big'));
  renderLive();
  renderWork(bd);
  // the chain of the picked piece, so the tiles can say where they stand in it
  const ch = selected ? chainOf(selected) : null;
  const near = ch ? {
    up: new Map(ch.up.map((x) => [x.id, x.depth])),
    down: new Map(ch.down.map((x) => [x.id, x.depth])),
  } : null;
  // board
  const main = $('#board');
  main.classList.toggle('tracing', !!selected);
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
  const pm = /^piece=([A-Z0-9-]+)$/.exec(h);
  if (pm && byId[pm[1]]) select(pm[1]);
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
  if (s.color === 'RED' || (filter === 'work' && fix)) t.append(el('span', 'fix', '→ ' + fix));     // 6.6: the next repair, on the piece
  t.append(st);
  if (live && !live.ended && live.env.id === envs[cur].env.id && (live.now || []).includes(b.id)) { t.classList.add('testing'); t.dataset.testing = '1'; }
  const a = assembly[b.id];
  if (a && a.accepted) t.classList.add('accepted');
  const show = filter === 'all' || (filter === 'accepted' ? a && a.accepted : filter === 'work' ? s.color === 'RED' || s.color === 'YELLOW' : s.color === filter);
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
  const save = async () => {
    assembly[id] = { accepted: cb.checked, note: note.value.slice(0, 2000), at: new Date().toISOString() };
    await chrome.storage.local.set({ assembly });
    emit('record', { kind: 'assembly' });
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
const PAGE_ID = Math.random().toString(36).slice(2, 8);             // 6.6.2: this MILLENNIUM page, for the Debug page's health list
listen((m) => {
  if (m.type === 'who?') { emit('here', { n: m.n, page: 'millennium', id: PAGE_ID }); return; }     // 6.6.2: one health list
  if (m.type === 'prove') { onProve(m); return; }
  if (m.type === 'record' && ['evidence', 'aichecks'].includes(m.kind)) load();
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
    emit('probe-answer', out);
  });
}

LOOK.start().catch(() => {});
const ec = $('#emblem');
if (ec) emblem = new Emblem(ec, { size: 22, calm: () => LOOK.calm() });
LOOK.onLook(() => { if (emblem) emblem.kick(); if (boards.length) { render(); if (selected) showDetail(selected); } });
load().then(() => { followHash(); if (PROBE) emit('probe-ready', { nonce: PROBE }); });
