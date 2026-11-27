// millennium.js -- the capability board. Pieces, their dependencies, and the
// evidence behind every colour, for each environment separately. You decide
// what goes into your assembly; Spider only reports what passed where.

import { GROUPS, BLOCKS, byId } from './lib/blocks.js';
import { board, counts, environments, MEANING } from './lib/status.js';
import { listen, emit, VERSION } from './lib/records.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let envs = [], cur = 0, boards = [], filter = 'all', selected = null, assembly = {};
const users = {};
for (const b of BLOCKS) for (const d of b.deps) (users[d] = users[d] || []).push(b.id);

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

function render() {
  const bd = boards[cur];
  // environments
  const ev = $('#envs');
  ev.replaceChildren(...envs.map((e, i) => {
    const c = counts(boards[i]);
    const last = e.records.reduce((m, r) => (r.at > m ? r.at : m), '');
    const btn = el('button', i === cur ? 'on' : '');
    btn.setAttribute('role', 'tab');
    btn.append(el('span', '', (e.env.lab ? 'Lab: ' : 'This PC: ') + e.env.label.replace(/^Lab: /, '')),
      el('small', '', `${c.GREEN} green · ${c.YELLOW} yellow · ${c.RED} red · ${c.GRAY} gray${last ? ' · tested ' + when(last) : ''}`));
    btn.onclick = () => { cur = i; render(); if (selected) showDetail(selected); };
    return btn;
  }));
  // legend
  $('#legend').replaceChildren(...Object.entries(MEANING).map(([k, v]) => {
    const s = el('span');
    s.append(el('span', 'dot bg-' + k), ' ', el('b', 's-' + k, k), v);
    return s;
  }), el('span', '', `Spider ${VERSION}. A lab GREEN is never counted as a GREEN on your PC.`));
  const c = counts(bd);
  $('#summary').textContent = `${envs[cur].env.label}: ${c.GREEN} of ${BLOCKS.length} pieces proven here, ${c.RED} failing, ${c.YELLOW} not proven here yet, ${c.GRAY} not built.`;
  // board
  const main = $('#board');
  main.replaceChildren(...GROUPS.map((g) => {
    const blocks = BLOCKS.filter((b) => b.group === g.id);
    const box = el('section', 'group');
    const h = el('h2');
    const gc = counts(Object.fromEntries(blocks.map((b) => [b.id, bd[b.id]])));
    h.append(el('span', 'dot', ''), g.name, el('span', 'gc', `${gc.GREEN}/${blocks.length} green`));
    h.firstChild.style.background = g.color;
    const tiles = el('div', 'tiles');
    for (const b of blocks) tiles.append(tile(b, bd[b.id]));
    box.append(h, tiles);
    return box;
  }));
  requestAnimationFrame(drawLinks);
}

function tile(b, s) {
  const t = el('button', 'tile' + (b.composite ? ' comp' : ''));
  t.dataset.id = b.id;
  t.style.setProperty('--st', `var(--${s.color.toLowerCase()})`);
  t.title = `${b.name}: ${s.color} - ${s.why || ''}`;
  const st = el('div', 'st');
  st.append(el('span', 's-' + s.color, s.color));
  const dots = el('span', 'envdots');
  envs.forEach((e, i) => { const d = el('span', 'dot bg-' + boards[i][b.id].color); d.title = `${e.env.label}: ${boards[i][b.id].color}`; dots.append(d); });
  if (envs.length > 1) st.append(dots);
  t.append(el('span', 'id', b.id), el('span', 'nm', b.name), el('span', 'acc', '◆ in my assembly'), st);
  const a = assembly[b.id];
  if (a && a.accepted) t.classList.add('accepted');
  const show = filter === 'all' || (filter === 'accepted' ? a && a.accepted : s.color === filter);
  if (!show) t.classList.add('faded');
  if (selected) {
    if (b.id === selected) t.classList.add('sel');
    else if (byId[selected].deps.includes(b.id)) t.classList.add('dep');
    else if ((users[selected] || []).includes(b.id)) t.classList.add('user');
  }
  t.onclick = () => select(b.id);
  return t;
}

function center(id) {
  const t = document.querySelector(`.tile[data-id="${id}"]`);
  if (!t) return null;
  const r = t.getBoundingClientRect();
  return { x: r.left + r.width / 2 + scrollX, y: r.top + r.height / 2 + scrollY };
}

function drawLinks() {
  const svg = $('#links');
  svg.setAttribute('width', document.documentElement.scrollWidth);
  svg.setAttribute('height', document.documentElement.scrollHeight);
  svg.replaceChildren();
  if (!selected) return;
  const from = center(selected);
  if (!from) return;
  const line = (id, color, dash) => {
    const to = center(id);
    if (!to) return;
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const mx = (from.x + to.x) / 2, my = Math.min(from.y, to.y) - 30;
    p.setAttribute('d', `M${from.x},${from.y} Q${mx},${my} ${to.x},${to.y}`);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', color);
    p.setAttribute('stroke-width', '1.6');
    p.setAttribute('opacity', '.85');
    if (dash) p.setAttribute('stroke-dasharray', '5 4');
    svg.append(p);
  };
  for (const d of byId[selected].deps) line(d, '#ffd43b', boards[cur][d] && boards[cur][d].color !== 'GREEN');
  for (const u of users[selected] || []) line(u, '#4dabf7', true);
}

function select(id) {
  selected = id;
  render();
  showDetail(id);
  const t = document.querySelector(`.tile[data-id="${id}"]`);
  if (t) t.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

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

for (const f of document.querySelectorAll('.filters button')) {
  f.onclick = () => { filter = f.dataset.f; for (const g of document.querySelectorAll('.filters button')) g.classList.toggle('on', g === f); render(); };
}
$('#closedetail').onclick = () => { $('#detail').classList.add('hidden'); selected = null; render(); };
$('#prove').onclick = () => {
  let heard = false;
  const stopListening = listen((m) => { if (m.type === 'ack' && m.cmd === 'selftest') heard = true; });
  emit('cmd', { cmd: 'selftest' });
  setTimeout(() => { stopListening(); if (!heard) alert('Open the Spider panel first (click the Spider icon), then click "Prove it on this PC" there.'); }, 1500);
};
addEventListener('resize', () => requestAnimationFrame(drawLinks));
listen((m) => { if (m.type === 'record' && ['evidence', 'aichecks'].includes(m.kind)) load(); });

window.millennium = {
  state: () => ({ env: envs[cur] && envs[cur].env, envs: envs.map((e) => e.env.id), counts: counts(boards[cur]),
    status: Object.fromEntries(Object.entries(boards[cur]).map(([k, v]) => [k, v.color])) }),
  select, setEnv: (id) => { const i = envs.findIndex((e) => e.env.id === id); if (i >= 0) { cur = i; render(); } return i >= 0; },
  detailText: () => $('#dbody').innerText,
  reload: load,
};
const PROBE = new URLSearchParams(location.search).get('probe');
if (PROBE) {
  listen(async (m) => {
    if (!m || m.type !== 'probe-ask' || m.nonce !== PROBE || m.page !== 'millennium.html') return;
    await load();
    const ok = window.millennium.setEnv(m.env);
    emit('probe-answer', { nonce: PROBE, page: 'millennium.html', status: ok ? window.millennium.state().status : null });
  });
}
load().then(() => { if (PROBE) emit('probe-ready', { nonce: PROBE }); });
