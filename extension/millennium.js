// millennium.js -- the capability board. Pieces, their dependencies, and the
// evidence behind every colour, for each environment separately. You decide
// what goes into your assembly; Spider only reports what passed where.
// 5.0: every piece shows how many pieces it needs and how many need it. Picking
// one traces its whole chain (what it stands on in gold, what stands on it in
// blue) and the drawer lists what blocks it, worst first.

import { GROUPS, BLOCKS, byId } from './lib/blocks.js';
import { board, counts, environments, MEANING } from './lib/status.js';
import * as ST from './lib/status.js';
import { listen, emit, VERSION } from './lib/records.js';
import * as LOOK from './lib/look.js';
import { Emblem } from './lib/emblem.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const SVG = 'http://www.w3.org/2000/svg';
let envs = [], cur = 0, boards = [], filter = 'all', selected = null, assembly = {}, peeked = null, emblem = null;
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
  if (!envs.length) envs = [{ env: { id: 'none', label: 'No tests recorded yet: click "Prove it on this PC"' }, records: [], source: '' }];
  boards = envs.map((e) => board(e.records));
  try { assembly = (await chrome.storage.local.get('assembly')).assembly || {}; } catch (e) { assembly = {}; }
  if (cur >= envs.length) cur = 0;
  render();
  if (selected) showDetail(selected);
}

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

function tile(b, s, near) {
  const t = el('button', 'tile' + (b.composite ? ' comp' : ''));
  t.dataset.id = b.id;
  t.dataset.color = s.color;
  t.style.setProperty('--st', `var(--${s.color.toLowerCase()})`);
  const nIn = b.deps.length, nOut = (users[b.id] || []).length;
  t.title = `${b.name}: ${s.color} - ${s.why || ''}\nNeeds ${nIn} piece(s); ${nOut} piece(s) need it.`;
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
  t.append(top, el('span', 'nm', b.name), el('span', 'acc', '◆ in my assembly'), st);
  const a = assembly[b.id];
  if (a && a.accepted) t.classList.add('accepted');
  const show = filter === 'all' || (filter === 'accepted' ? a && a.accepted : s.color === filter);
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
    e.append(el('b', r.pass === true ? 's-GREEN' : r.pass === false ? 's-RED' : 's-YELLOW', w), ` ${when(r.at)} · Spider ${r.version} · test "${r.test}"${r.ms ? ` · ${(r.ms / 1000).toFixed(1)}s` : ''}`, el('br'), r.detail || '');
  }
  add(el('h4', '', 'Where it lives'));
  if (b.src.length) { const pre = add(el('pre', 'code')); pre.textContent = b.src.join('\n'); } else add(el('div', 'muted', 'No code yet.'));
  add(el('h4', '', 'What it needs'));
  add(el('p', '', s.color === 'GREEN' ? 'Nothing: it passed here on this version.'
    : s.color === 'RED' ? `It failed here: ${s.why}. After a fix, run "Prove it on this PC" again.${s.blockedBy.length ? ' It also depends on failing pieces: ' + s.blockedBy.join(', ') + '.' : ''}`
      : s.color === 'GRAY' ? b.gray
        : (b.realOnly ? `Proof from real use: ${b.realOnly}.` : 'A passing test here: click "Prove it on this PC" in the Spider panel.')));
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

function closeDetail() { $('#detail').classList.add('hidden'); selected = null; render(); }

// ------------------------------------------------------------------ wiring
for (const f of document.querySelectorAll('.filters button')) {
  f.onclick = () => { filter = f.dataset.f; for (const g of document.querySelectorAll('.filters button')) g.classList.toggle('on', g === f); render(); };
}
$('#closedetail').onclick = closeDetail;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && selected) closeDetail(); });
$('#prove').onclick = () => {
  let heard = false;
  const stopListening = listen((m) => { if (m.type === 'ack' && m.cmd === 'selftest') heard = true; });
  emit('cmd', { cmd: 'selftest' });
  setTimeout(() => { stopListening(); if (!heard) alert('Open the Spider panel first (click the Spider icon), then click "Prove it on this PC" there.'); }, 1500);
};
addEventListener('resize', () => requestAnimationFrame(drawLinks));
listen((m) => {
  if (m.type === 'record' && ['evidence', 'aichecks'].includes(m.kind)) load();
  if (m.type === 'state' && m.live && emblem) emblem.set(m.live.state);    // the emblem shows what Spider is doing now
});

window.millennium = {
  state: () => ({ env: envs[cur] && envs[cur].env, envs: envs.map((e) => e.env.id), counts: counts(boards[cur]),
    status: Object.fromEntries(Object.entries(boards[cur]).map(([k, v]) => [k, v.color])) }),
  select, setEnv: (id) => { const i = envs.findIndex((e) => e.env.id === id); if (i >= 0) { cur = i; render(); if (selected) showDetail(selected); } return i >= 0; },
  detailText: () => $('#dbody').innerText,
  reload: load,
  // 5.0: the chain behind a piece, and what blocks it here
  chain: (id) => { const c = chainOf(id); return { up: c.up.map((x) => x.id), down: c.down.map((x) => x.id) }; },
  blockers: (id) => blockers(id).map((x) => ({ id: x.id, color: x.color, depth: x.depth })),
  links: () => [...document.querySelectorAll('#links path')].map((p) => p.getAttribute('class')),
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
load().then(() => { if (PROBE) emit('probe-ready', { nonce: PROBE }); });
