// owner-proof.js -- 6.6.1 "Proof you can hold": the owner checklist P00-P16 filled from evidence (never typed in),
// every Prove it check's last proof in each environment (the HP column), and a printable HP test sheet with this
// build's numbers filled in. It reads; it changes nothing but your own "not applicable" marks and the sheet you
// type into (both kept on this PC). "Prove again" asks the Spider panel, which shows its plan first.

import { board, environments, COLORS, MEANING } from './lib/status.js';
import { byId } from './lib/blocks.js';
import { TESTS, planFor, planWords } from './lib/checks.js';
import * as CL from './lib/checklist.js';
import * as WHO from './lib/whoami.js';
import { listen, emit, VERSION } from './lib/records.js';
import { CHANNEL } from './lib/debug.js';
import { askAgain, AGAIN_WORDS } from './lib/again.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NA_KEY = 'ownerChecklistNA', SHEET_KEY = 'hpSheetDraft';
const MARK = { done: '✅', partial: '🟡', planned: '🔜', hp: '🖥', owner: '👤' };
const STATUS_CLASS = { VERIFIED: 'v', PARTIAL: 'p', MISSING: 'm', BLOCKED: 'b', 'NOT APPLICABLE': 'na' };

let envs = [], boards = [], cur = 0, na = {}, who = null, list = [], draft = {}, proving = null;

function ago(at) {
  const ms = Date.now() - Date.parse(at);
  if (!(ms >= 0)) return '';
  const s = Math.round(ms / 1000);
  if (s < 90) return 'just now';
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 2 * 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}
const day = (at) => String(at || '').slice(0, 10);

async function get(key, dflt) { try { const s = await chrome.storage.local.get(key); return s[key] == null ? dflt : s[key]; } catch (e) { return dflt; } }
async function put(key, value) { try { await chrome.storage.local.set({ [key]: value }); } catch (e) { /* storage unavailable */ } }

// ------------------------------------------------------------------ Who am I (through the panel when it is open)
function askPanel(msg, ms) {
  return new Promise((resolve) => {
    let bc;
    try { bc = new BroadcastChannel(CHANNEL); } catch (e) { resolve(null); return; }
    const n = Date.now() + Math.random();
    const t = setTimeout(() => { bc.close(); resolve(null); }, ms);
    bc.onmessage = (ev) => { const m = ev.data || {}; if (m.n === n) { clearTimeout(t); bc.close(); resolve(m); } };
    bc.postMessage(Object.assign({ n }, msg));
  });
}
async function readWho() {
  const r = await askPanel({ t: 'cmd', cmd: 'whoami' }, 30000);
  let report = r && r.ok && r.report ? r.report : null;
  if (!report) {
    report = await WHO.readSelf({});
    report.helper = { state: 'off', why: 'read through the Spider panel: open it, then press Read back again' };
    report.others = [];
  }
  who = { report, verdict: WHO.verdict(report), at: Date.now() };
  drawBuild();
  drawSheet();
  document.body.dataset.who = String(who.at);
}

function drawBuild() {
  if (!who) return;
  $('#whoverdict').textContent = who.verdict.line;
  $('#whoverdict').className = 'who-verdict ' + who.verdict.tone;
  $('#buildlines').replaceChildren(...CL.buildLines(who.report).map(([k, v]) => { const tr = el('tr'); tr.append(el('td', '', k), el('td', '', v)); return tr; }));
  const again = el('button', 'small', 'Read back again');
  again.onclick = () => { $('#whoverdict').textContent = 'Reading back…'; readWho(); };
  $('#who_at').replaceChildren(document.createTextNode(`read back at ${new Date(who.at).toTimeString().slice(0, 8)} `), again);
}

// ------------------------------------------------------------------ environments and the tally
function envWord(e) {
  if (e.env.lab) return e.source === 'shipped' ? 'Lab (shipped with Spider)' : 'Lab and this browser';
  return e.env.label || e.env.id;
}
function drawEnvs() {
  $('#envs').replaceChildren(...envs.map((e, i) => {
    const b = el('button', i === cur ? 'on' : '', envWord(e));
    b.dataset.env = e.env.id;
    b.title = `${e.env.label || e.env.id} · ${e.source}${e.generated ? ' · made ' + day(e.generated) : ''}`;
    b.onclick = () => { cur = i; render(); };
    return b;
  }));
  if (!envs.length) $('#envs').append(el('span', 'muted', 'No evidence yet: press Prove it in the Spider panel.'));
}
function drawTally() {
  const t = CL.tally(list);
  const bar = el('div', 'tbar');
  for (const s of CL.STATUSES) {
    if (!t[s]) continue;
    const seg = el('span', 'seg ' + STATUS_CLASS[s]);
    seg.style.flex = String(t[s]);
    seg.title = `${t[s]} ${s}: ${CL.STATUS_MEANS[s]}`;
    bar.append(seg);
  }
  const words = el('div', 'twords');
  for (const s of CL.STATUSES) {
    const w = el('span', 'tw ' + STATUS_CLASS[s]);
    w.append(el('b', '', String(t[s])), document.createTextNode(' ' + s));
    words.append(w);
  }
  $('#tally').replaceChildren(bar, words);
}

// ------------------------------------------------------------------ the checklist
function ideaLine(x) {
  const li = el('li', 'idea s-' + x.s);
  li.dataset.n = String(x.n);
  li.append(el('span', 'mk', MARK[x.s] || ''), el('b', '', String(x.n)), document.createTextNode(' ' + x.t + ' '));
  const when = x.s === 'partial' ? `${x.v ? ' in ' + x.v : ''}${x.r ? ' · the rest planned for ' + x.r : ''}` : x.v ? ' · ' + x.v : '';   // 6.6.1
  li.append(el('span', 'muted', `${CL.STATE_WORDS[x.s]}${when} · ${x.src}`));
  li.title = 'Where it stands: ' + x.at;
  return li;
}
function reqCard(r) {
  const c = el('article', 'req st-' + STATUS_CLASS[r.status]);
  c.dataset.p = r.id;
  const head = el('div', 'rhead');
  const chip = el('span', 'status ' + STATUS_CLASS[r.status], r.status);
  chip.dataset.status = r.status;
  chip.title = CL.STATUS_MEANS[r.status];
  head.append(el('span', 'pid mono', r.id), el('h3', '', r.title), chip);
  c.append(head, el('p', 'what', r.what), el('p', 'why', r.why));

  // pieces: their colours here, and when each was last proved
  const pcs = el('div', 'pieces');
  for (const p of r.pieces) {
    const a = el('a', 'pc');
    a.href = 'millennium.html#piece=' + encodeURIComponent(p.id);
    a.dataset.id = p.id;
    a.dataset.color = p.color;
    const dot = el('span', 'dot bg-' + p.color);
    a.append(dot, el('span', 'mono', p.id));
    a.title = `${p.name}: ${p.color} (${MEANING[p.color]})${p.at ? ` · last proved ${day(p.at)} by test "${p.test}"${p.shipped ? ' in the lab, shipped with Spider' : ''}` : ''}${p.why ? '\n' + p.why : ''}`;
    pcs.append(a);
  }
  c.append(pcs);

  // two small bars: pieces proved here, ideas in Spider
  const meters = el('div', 'meters');
  const meter = (label, n, of, cls) => {
    const m = el('div', 'meter ' + cls);
    const fill = el('span', 'fill');
    fill.style.width = of ? `${Math.round((n / of) * 100)}%` : '0%';
    const track = el('span', 'track');
    track.append(fill);
    m.append(el('span', 'ml', label), track, el('span', 'mn mono', `${n}/${of}`));
    return m;
  };
  meters.append(meter('pieces proved here', r.proved, r.of, 'pm'), meter('ideas in Spider', r.done.length, r.ideas.length, 'im'));
  c.append(meters);

  const src = `Source: ${r.id} in ${CL.SOURCE_D19.replace(/ \(P00–P16\)$/, '')}.`;
  if (r.at) c.append(el('p', 'dated small muted', `Dated test: the newest test of its pieces here is from ${day(r.at)} (${ago(r.at)}${r.atVersion && r.atVersion !== VERSION ? `, on Spider ${r.atVersion}` : ''}). ${src}`));
  else c.append(el('p', 'dated small muted', `No dated test of its pieces here yet. ${src}`));

  // the ideas still open, and those in Spider
  if (r.open.length) {
    const d = el('details', 'open-ideas');
    d.append(el('summary', '', `${r.open.length} idea${r.open.length === 1 ? '' : 's'} still open`));
    const ul = el('ul', 'ideas');
    for (const x of r.open) ul.append(ideaLine(x));
    d.append(ul);
    c.append(d);
  }
  if (r.done.length) {
    const d = el('details', 'done-ideas');
    d.append(el('summary', '', `${r.done.length} in Spider`));
    const ul = el('ul', 'ideas');
    for (const x of r.done) ul.append(ideaLine(x));
    d.append(ul);
    c.append(d);
  }

  // prove it again here (only its pieces' checks, and what they need), and your own "not applicable"
  const act = el('div', 'act noprint');
  const blocks = r.pieces.filter((p) => p.checks.length).map((p) => p.id);
  const plan = planFor({ blocks });
  const said = el('span', 'againsaid small');
  if (plan.only.length) {
    const b = el('button', 'again', `Prove ${r.id} again`);
    b.disabled = !!proving;
    b.title = planWords(plan) + ' Every other piece keeps the result it has.';
    b.onclick = async () => {
      b.disabled = true;
      said.textContent = AGAIN_WORDS.asking;
      const how = await askAgain({ blocks, label: `${r.id}, ${r.title}` });
      said.textContent = AGAIN_WORDS[how];
      if (how !== 'ok') b.disabled = false;
    };
    act.append(b);
  } else {
    act.append(el('span', 'small muted', 'No Prove it check covers its pieces: the lab\'s own tests prove them, shipped with Spider.'));
  }
  const nb = el('button', 'na small', na[r.id] ? 'Count it' : 'Not applicable');
  nb.title = na[r.id] ? 'Count this requirement again' : 'Only you can mark a requirement not applicable; it is kept on this PC and Spider never sets it';
  nb.onclick = async () => {
    if (na[r.id]) delete na[r.id];
    else na[r.id] = new Date().toISOString();
    await put(NA_KEY, na);
    render();
  };
  act.append(nb, said);
  c.append(act);
  return c;
}
function drawList() {
  $('#reqs').replaceChildren(...list.map(reqCard));
  const e = envs[cur];
  $('#listsrc').textContent = e ? `in ${envWord(e)}` : '';
  $('#listnote').textContent = e
    ? `Filled from the evidence of ${e.env.label || e.env.id} (${e.source}) and from the owner's ideas behind each requirement (IDEAS.md, ${Object.values(CL.TOTALS).reduce((a, b) => a + b, 0)} ideas). A status is earned, never typed: ${CL.STATUSES.map((s) => `${s}, ${CL.STATUS_MEANS[s]}`).join('; ')}.`
    : 'No evidence in this browser yet.';
}

// ------------------------------------------------------------------ every check's last proof, per environment
function drawProofs() {
  const rows = CL.lastProofs(TESTS, envs);
  const t = $('#prooftable');
  const head = el('tr');
  head.append(el('th', '', 'Check'), el('th', '', 'Pieces'));
  for (const e of envs) { const th = el('th', 'envcol', envWord(e)); th.title = e.env.label || e.env.id; head.append(th); }
  head.append(el('th', 'noprint', ''));
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  for (const row of rows) {
    const tr = el('tr');
    tr.dataset.check = row.id;
    const name = el('td', 'cname');
    name.append(el('b', 'mono', row.id), document.createTextNode(' ' + row.name));
    if (row.kind === 'click') name.append(el('span', 'kind', ' · needs your click'));
    if (row.kind === 'desktop') name.append(el('span', 'kind', ' · Windows'));
    tr.append(name, el('td', 'mono small', row.blocks.join(' ')));
    for (const e of envs) {
      const r = row.by[e.env.id];
      const td = el('td', 'cell');
      if (!r) { td.append(el('span', 'none', '—')); td.title = 'Not run in this environment'; }
      else {
        const res = r.pass === true ? 'ok' : r.pass === false ? 'bad' : 'open';
        td.classList.add(res);
        if (r.version !== VERSION) td.classList.add('old');
        td.append(el('span', 'res', res === 'ok' ? '✓ passed' : res === 'bad' ? '✗ failed' : '… not finished'));
        td.append(el('span', 'when small', ` ${ago(r.at)}${r.version !== VERSION ? ' · on ' + r.version : ''}${r.suite ? ' · its pieces in the whole lab run' : r.shipped ? ' · shipped' : ''}`));
        td.title = `${r.at} · Spider ${r.version} · ${r.detail || ''}`;   // 6.6.1: whole (the self-test keeps up to 1000 characters)
      }
      tr.append(td);
    }
    const act = el('td', 'noprint');
    const b = el('button', 'again small', 'Prove again');
    b.disabled = !!proving;
    b.title = planWords(planFor({ checks: [row.id] }));
    b.onclick = async () => {
      b.disabled = true;
      const how = await askAgain({ checks: [row.id], label: `the check "${row.id}"` });
      b.textContent = how === 'ok' ? 'Plan is up' : how === 'busy' ? 'Busy' : 'No panel';
      b.title = AGAIN_WORDS[how];
      if (how !== 'ok') b.disabled = false;
    };
    act.append(b);
    tr.append(act);
    tbody.append(tr);
  }
  t.replaceChildren(thead, tbody);
}

// ------------------------------------------------------------------ the printable HP test sheet
function prefill(field, run) {
  if (!who) return '';
  const lines = Object.fromEntries(CL.buildLines(who.report));
  if (field === 'Build') return `Spider ${lines.Spider} · ID ${lines['Extension ID']}`;
  if (field === 'Helper') return lines.Helper;
  if (field === 'Profile') return lines['Profile folder'];
  if (field === 'Wanted') return run.t;
  return '';
}
let saveTimer = 0;
function drawSheet() {
  const lines = who ? CL.buildLines(who.report) : [];
  $('#sheetbuild').replaceChildren(...lines.map(([k, v]) => { const tr = el('tr'); tr.append(el('td', '', k), el('td', '', v)); return tr; }));
  const runs = CL.hpRuns();
  $('#trials').replaceChildren(...runs.map((run) => {
    const box = el('section', 'trial');
    box.dataset.n = String(run.n);
    const h = el('h3');
    h.append(el('span', 'mono', `Trial ${run.n}`), document.createTextNode(' ' + run.t));
    box.append(h, el('p', 'small muted stands', `Where it stands in Spider: ${run.at}`));
    const grid = el('div', 'fields');
    for (const f of CL.SHEET_FIELDS) {
      const lab = el('label', 'field' + (['Observed', 'Missing evidence', 'Wanted', 'Next test'].includes(f) ? ' wide' : ''));
      lab.append(el('span', '', f));
      const mine = (draft[run.n] || {})[f];
      const input = el(['Observed', 'Missing evidence'].includes(f) ? 'textarea' : 'input');
      input.value = mine != null ? mine : prefill(f, run);
      input.dataset.field = f;
      input.oninput = () => {
        (draft[run.n] = draft[run.n] || {})[f] = input.value;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(async () => { await put(SHEET_KEY, draft); $('#sheetsaved').textContent = 'Kept on this PC at ' + new Date().toTimeString().slice(0, 8); }, 400);
      };
      lab.append(input);
      grid.append(lab);
    }
    const verdict = el('div', 'verdict');
    verdict.append(el('span', '', 'Result:'));
    for (const v of CL.VERDICTS) {
      const lab = el('label', 'vbox');
      const cb = el('input');
      cb.type = 'radio';
      cb.name = 'v' + run.n;
      cb.value = v;
      cb.checked = (draft[run.n] || {}).verdict === v;
      cb.onchange = async () => { (draft[run.n] = draft[run.n] || {}).verdict = v; await put(SHEET_KEY, draft); };
      lab.append(cb, document.createTextNode(' ' + v));
      verdict.append(lab);
    }
    grid.append(verdict);
    box.append(grid);
    return box;
  }));
}

// ------------------------------------------------------------------ what this version answers, and the key
function drawAnswers() {
  const mine = Object.values(CL.IDEAS).filter((x) => x.v === VERSION).sort((a, b) => a.n - b.n);
  $('#answerlist').replaceChildren(...(mine.length ? mine.map(ideaLine) : [el('li', 'muted', `No idea in IDEAS.md is marked for ${VERSION}.`)]));
}
function drawKey() {
  const li = (cls, label, words) => { const x = el('li'); if (cls) x.append(el('span', cls)); x.append(el('b', '', label), document.createTextNode(' ' + words)); return x; };
  $('#key_status').replaceChildren(...CL.STATUSES.map((s) => li('status mini ' + STATUS_CLASS[s], s, CL.STATUS_MEANS[s])));
  $('#key_colors').replaceChildren(...Object.keys(COLORS).map((c) => li('dot bg-' + c, c, MEANING[c])));
  $('#key_marks').replaceChildren(...Object.entries(MARK).map(([s, m]) => li('', m, CL.STATE_WORDS[s])));
  $('#key_map').replaceChildren(
    li('', 'Statuses', 'from lib/checklist.js: the pieces behind each requirement, judged in the environment you chose.'),
    li('', 'Colours and dates', 'from the evidence Prove it and real use left (the same as MILLENNIUM).'),
    li('', 'Ideas', 'from IDEAS.md, read into lib/proof-data.js by tools/make_lego.py when this version was made.'),
    li('', 'This build', 'from Who am I (the Debug page): read back from the files Chrome loaded, and the helper.'),
    li('', 'The HP column', 'one column per environment with evidence: run Prove it on your HP and it appears.'),
    li('', 'Trials', 'from IDEAS.md section Z, the HP acceptance runs; the fields are your sign-off sheet (D22 section 6).'));
  $('#key_tips').replaceChildren(
    ...['Prove again proves only that row\'s pieces and what they need; every other piece keeps the result it has.',
      'A piece links to its MILLENNIUM drawer: its code line by line, its tests and what blocks it.',
      '"Not applicable" is yours alone: Spider never sets it, and "Count it" undoes it.',
      'Print the HP test sheet prints only the sheet: the buttons and the rest of the page stay on screen.',
      'What you type into the sheet is kept on this PC until you clear it; nothing leaves the PC.',
      'Choose an environment at the top: this PC\'s own results, or the lab\'s shipped with Spider.'].map((t) => el('li', '', t)));
  const used = new Set();
  for (const x of Object.values(CL.IDEAS)) for (const code of Object.keys(CL.SOURCES)) if (new RegExp(`(^|[ ,])${code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(x.src)) used.add(code);
  $('#key_sources').replaceChildren(...[...used].map((code) => li('', code, CL.SOURCES[code])));
  const t = CL.TOTALS, all = Object.values(t).reduce((a, b) => a + b, 0);
  $('#serial').textContent = `Spider ${VERSION} · ${all} ideas: ${t.done || 0} in Spider, ${t.partial || 0} partly, ${t.planned || 0} planned, ${t.hp || 0} for your HP, ${t.owner || 0} need you · ${TESTS.length} Prove it checks · 17 requirements`;
}

// ------------------------------------------------------------------ live: a run in progress, results landing
function drawLive() {
  const bar = $('#live');
  if (!proving) { bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  bar.textContent = `Prove it is running here: check ${proving.i || 1} of ${proving.of}${proving.name ? ` (${proving.name.slice(0, 90)})` : ''}. The checklist fills in when it ends.`;
}

function render() {
  const e = envs[cur];
  list = CL.checklist(e ? boards[cur] : {}, na);
  drawEnvs();
  drawTally();
  drawList();
  drawProofs();
  drawLive();
  document.body.dataset.rendered = String(Date.now());
}

// The environment you chose stays chosen when another one appears (your HP's first Prove it adds one and the list
// is re-sorted), and a slower reload never overwrites a newer one (results land in bursts during Prove it).
let loads = 0;
async function load() {
  const mine = ++loads, was = envs[cur] ? envs[cur].env.id : null;
  const got = await environments(), marks = await get(NA_KEY, {});
  if (mine !== loads) return;
  envs = got;
  boards = envs.map((e) => board(e.records));
  const i = was ? envs.findIndex((e) => e.env.id === was) : -1;
  cur = i >= 0 ? i : cur < envs.length ? cur : 0;
  na = marks;
  render();
}

$('#printsheet').onclick = () => { document.body.dataset.print = 'sheet'; window.print(); };
$('#printlist').onclick = () => { document.body.dataset.print = 'list'; window.print(); };
addEventListener('afterprint', () => { delete document.body.dataset.print; });
$('#clearsheet').onclick = async () => { draft = {}; await put(SHEET_KEY, draft); drawSheet(); $('#sheetsaved').textContent = 'Cleared.'; };

const PAGE_ID = Math.random().toString(36).slice(2, 8);             // 6.6.2: this Proof page, for the Debug page's health list
listen((m) => {
  if (!m) return;
  if (m.type === 'who?') { emit('here', { n: m.n, page: 'proof', id: PAGE_ID }); return; }          // 6.6.2: one health list
  if (m.type === 'record' && ['evidence', 'aichecks'].includes(m.kind)) load();
  if (m.type === 'prove') {
    const was = !!proving;
    if (m.phase === 'start') proving = { of: m.of || 0, i: 0, name: '' };
    else if (m.phase === 'now' && proving) Object.assign(proving, { i: m.i || 0, name: m.name || m.test || '' });
    else if (m.phase === 'end') proving = null;
    if (was !== !!proving) render();               // the Prove again buttons wait while a run is going
    else drawLive();
  }
});

window.spiderProof = {
  state: () => ({ env: envs[cur] ? envs[cur].env.id : '', envs: envs.map((e) => e.env.id), tally: CL.tally(list), who: !!who,
    rows: list.map((r) => ({ id: r.id, status: r.status, why: r.why, proved: r.proved, of: r.of, open: r.open.length, ideas: r.ideas.length, at: r.at })) }),
  setEnv: (id) => { const i = envs.findIndex((e) => e.env.id === id); if (i >= 0) { cur = i; render(); } return i >= 0; },
  reload: () => load(),
  sheet: () => ({ build: who ? CL.buildLines(who.report) : [], trials: CL.hpRuns().map((r) => r.n) }),
};

// a self-test probe ("checklist"): show its environment and answer with what the page shows
const PROBE = new URLSearchParams(location.search).get('probe');
if (PROBE) {
  listen(async (m) => {
    if (!m || m.type !== 'probe-ask' || m.nonce !== PROBE || m.page !== 'owner-proof.html') return;
    await load();
    const ok = window.spiderProof.setEnv(m.env);
    for (let i = 0; i < 80 && !who; i++) await new Promise((r) => setTimeout(r, 250));     // the build lines come from Who am I
    emit('probe-answer', { nonce: PROBE, page: 'owner-proof.html', ok, na: Object.keys(na),
      rows: [...document.querySelectorAll('#reqs .req')].map((c) => [c.dataset.p, c.querySelector('.status').dataset.status, c.querySelector('.why').textContent]),
      proofRows: document.querySelectorAll('#prooftable tbody tr').length, envCols: document.querySelectorAll('#prooftable th.envcol').length,
      trials: document.querySelectorAll('#trials .trial').length, fields: document.querySelectorAll('#trials .trial .field').length,
      build: who ? CL.buildLines(who.report) : [] });
  });
}

draft = await get(SHEET_KEY, {});
drawAnswers();
drawKey();
drawSheet();
await load();
document.body.dataset.ready = '1';
if (PROBE) emit('probe-ready', { nonce: PROBE });
readWho();
