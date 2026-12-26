// settings.js (the page) -- every Spider setting and limit, each with a switch.
//
// Built from lib/settings.js, so nothing can be on Spider's list and missing
// here. Every change is checked, saved, and written in silk ("SETTING ...").
// Loosening a protection asks first: one click for "take care", typing YES for
// "risky" (Security checks: "Ask me to confirm before a change loosens a
// protection" switches that off). Going back to safe never asks. The Spider panel follows the changes
// within a moment (it listens to storage).

import * as SET from './lib/settings.js';
import { SettingsStore } from './lib/settings-store.js';
import { loadAdapters, brainChoices } from './lib/ai.js';
import { catchPageErrors } from './lib/debug.js';

const $ = (s) => document.querySelector(s);
const PRESETS_KEY = 'settingsPresets';
const store = new SettingsStore();
let cur = null;               // the settings now (complete, checked)
let adapters = {};
let mine = [];                // your own presets
let pendingPreview = null;    // { title, patch, changes }

catchPageErrors('settings');

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast' + (bad ? ' bad' : '');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.add('hidden'), 3800);
}
function plain(o) { return JSON.parse(JSON.stringify(o)); }

// ---------------------------------------------------------------- loading
async function load() {
  cur = await store.open();
  const got = await chrome.storage.local.get([PRESETS_KEY]);
  mine = Array.isArray(got[PRESETS_KEY]) ? got[PRESETS_KEY] : [];
  try { adapters = await loadAdapters(cur.adapterOverrides); } catch (e) { adapters = {}; }
  applyLook();
}

function applyLook() {
  const scale = (Number(cur.textSize) || 100) / 100;
  document.documentElement.style.setProperty('--scale', String(scale));
  document.body.classList.toggle('light', cur.theme === 'light');
  document.body.classList.toggle('calm', cur.reduceMotion === true);
}

// ---------------------------------------------------------------- saving
// One place every change goes through. where: words for the ledger.
async function commit(patch, where) {
  const r = await store.commit(patch, where);
  if (!r.ok) { toast(r.errors.map((e) => e.error).join('; '), true); render(); return false; }
  cur = store.get();
  if (!r.changes.length) { render(); return true; }
  if (r.changes.some((c) => c.key === 'adapterOverrides')) { try { adapters = await loadAdapters(cur.adapterOverrides); } catch (e) { /* keep */ } }
  applyLook();
  render();
  renderHistory();
  const words = r.changes.length === 1 ? `${SET.def(r.changes[0].key).label}: ${SET.show(r.changes[0].key, r.changes[0].to)}` : `${r.changes.length} settings changed`;
  toast(r.written === r.changes.length ? `Saved. ${words}` : `Saved. ${words}. (The ledger is locked, so this change could not be written down there.)`, r.written !== r.changes.length);
  return true;
}

// Ask first when a change loosens a protection. Resolves true to go ahead.
function confirmChanges(changes, title) {
  const ups = changes.map((c) => ({ c, need: SET.confirmFor(c.key, c.from, c.to) })).filter((x) => x.need);
  if (!ups.length) return Promise.resolve(true);
  if (cur.confirmLoosening === false) return Promise.resolve(true);     // your setting (Security checks): no second question
  const typed = ups.some((x) => x.need === 'type');
  return new Promise((resolve) => {
    $('#modaltitle').textContent = title || (typed ? 'This loosens a protection' : 'Take care with this change');
    const body = $('#modalbody');
    body.replaceChildren();
    for (const { c } of ups) {
      const d = SET.def(c.key);
      const p = el('p');
      const b = el('b', '', d.label + ': ');
      const r = SET.riskOf(c.key, c.to);
      p.append(b, document.createTextNode(`${SET.show(c.key, c.from)} → ${SET.show(c.key, c.to)} `), el('span', 'risk ' + r, r === 'danger' ? 'Risky' : 'Take care'));
      body.append(p);
      if (d.offMeans) body.append(el('p', 'muted', 'What this means: ' + d.offMeans));
    }
    body.append(el('p', 'muted', 'You can switch it back here at any time. The change is written in Spider\'s ledger.'));
    $('#modaltype').classList.toggle('hidden', !typed);
    $('#modalword').value = '';
    $('#modal').classList.remove('hidden');
    (typed ? $('#modalword') : $('#modalyes')).focus();
    const done = (ok) => {
      $('#modal').classList.add('hidden');
      $('#modalyes').onclick = null; $('#modalno').onclick = null; $('#modalword').onkeydown = null;
      resolve(ok);
    };
    const yes = (trusted) => {
      if (!trusted && cur.realClicksOnly !== false) return;   // only your own click or key (Security checks: real clicks only)
      if (typed && $('#modalword').value.trim().toUpperCase() !== 'YES') { $('#modalword').focus(); toast('Type YES to confirm, or Cancel.', true); return; }
      done(true);
    };
    $('#modalyes').onclick = (ev) => yes(ev.isTrusted);
    $('#modalno').onclick = () => done(false);
    $('#modalword').onkeydown = (e) => { if (e.key === 'Enter') yes(e.isTrusted); if (e.key === 'Escape') done(false); };
  });
}

async function change(key, value) {
  const r = SET.validate(key, value);
  if (!r.ok) { toast(r.error, true); render(); return; }
  const changes = [{ key, from: cur[key], to: r.value }];
  if (SET.same(cur[key], r.value)) return;
  if (!(await confirmChanges(changes))) { render(); return; }
  await commit({ [key]: r.value }, 'Settings page');
}

async function applyPreset(title, values, where) {
  const r = SET.applyPatch(cur, values);
  if (r.errors.length) { toast(r.errors.map((e) => e.error).join('; '), true); return; }
  if (!r.changes.length) { toast(`${title}: nothing to change, your settings already match.`); return; }
  pendingPreview = { title, patch: values, changes: r.changes, where };
  renderPreview();
  $('#preview').scrollIntoView({ block: 'start', behavior: cur.reduceMotion ? 'auto' : 'smooth' });
}

// ---------------------------------------------------------------- rendering
function render() {
  renderSummary();
  renderPresets();
  renderGroups();
  renderNav();
  renderEvery();
  filter();
}

function renderSummary() {
  const box = $('#summary');
  const loose = SET.loosened(cur);
  const real = loose.filter((x) => x.risk !== 'info');
  const head = el('div', 'sumhead');
  if (!real.length) head.append(el('span', 'big ok', '✓ Every protection is at its safest'));
  else head.append(el('span', 'big', `⚠ ${real.length} protection${real.length === 1 ? ' is' : 's are'} loosened`));
  const nchanged = SET.diff(SET.defaults(), cur).length;
  head.append(el('span', 'muted', `· ${SET.SETTINGS.length} settings · ${nchanged} changed from how Spider ships`));
  box.replaceChildren(el('h2', '', 'Safety at a glance'), head);
  if (loose.length) {
    const ul = el('ul', 'loose');
    for (const x of loose) {
      const li = el('li', x.risk === 'danger' ? '' : 'caution');
      li.append(el('span', '', `${x.label}: ${x.value}`));
      const b = el('button', 'small', x.risk === 'info' ? 'Turn off' : 'Put back');
      b.onclick = () => commit({ [x.key]: SET.def(x.key).default }, 'Settings page, safety summary');
      li.append(b);
      ul.append(li);
    }
    box.append(ul);
    if (real.length > 1) {
      const all = el('button', 'go', 'Put every protection back (Careful preset)');
      all.onclick = () => applyPreset('Careful (recommended)', SET.PRESETS.find((p) => p.id === 'careful').values, 'preset Careful');
      const row = el('div', 'row'); row.append(all); box.append(row);
    }
  }
}

// A preset's "Not changed" list (settings.js AUTONOMOUS_LEAVES), with a link to each setting it names, so you can
// see how each one is set now and change it yourself.
function leavesList(p) {
  const d = el('details', 'leaves');
  d.append(el('summary', '', `What it leaves as it is (${p.leaves.length}), each with its own switch`));
  const ul = el('ul');
  for (const l of p.leaves) {
    const li = el('li');
    li.append(el('span', '', l.say.charAt(0).toUpperCase() + l.say.slice(1)));
    const keys = SET.SETTINGS.filter((s) => SET.leavesNames(l, s.key));
    if (keys.length) {
      const links = el('span', 'keys');
      for (const s of keys) {
        const a = el('a', '', s.label);
        a.href = '#set-' + s.key;
        a.onclick = (e) => { e.preventDefault(); jump('set-' + s.key); };
        links.append(a);
      }
      li.append(links);
    }
    ul.append(li);
  }
  d.append(ul);
  return d;
}

function renderPresets() {
  const list = $('#presetlist');
  list.replaceChildren(...SET.PRESETS.map((p) => {
    const c = el('div', 'preset' + (p.featured ? ' featured' : ''));
    c.append(el('b', '', p.name), el('p', '', p.blurb));
    if (p.leaves) c.append(leavesList(p));             // 6.5.2: what it leaves as it is, each one a link to its setting
    const b = el('button', 'small', 'See what it changes');
    b.dataset.preset = p.id;
    b.onclick = () => applyPreset(p.name, p.values, 'preset ' + p.name);
    c.append(b);
    return c;
  }));
  const box = $('#mypresets');
  box.replaceChildren();
  if (mine.length) {
    box.append(el('h3', '', 'Your presets'));
    const grid = el('div', 'presetlist');
    for (const m of mine) {
      const c = el('div', 'preset mine');
      const when = m.at ? new Date(m.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';
      c.append(el('b', '', m.name), el('p', '', `Saved ${when} · ${Object.keys(m.values || {}).length} settings`));
      const row = el('div', 'row');
      const a = el('button', 'small', 'See what it changes');
      a.onclick = () => applyPreset(m.name, m.values || {}, 'my preset ' + m.name);
      const d = el('button', 'small danger', 'Delete');
      d.onclick = async () => {
        if (!confirm(`Delete your preset "${m.name}"? Your current settings stay as they are.`)) return;
        mine = mine.filter((x) => x.id !== m.id);
        await chrome.storage.local.set({ [PRESETS_KEY]: mine });
        renderPresets();
      };
      row.append(a, d);
      c.append(row);
      grid.append(c);
    }
    box.append(grid);
  }
}

function renderPreview() {
  const box = $('#preview');
  if (!pendingPreview) { box.classList.add('hidden'); box.replaceChildren(); return; }
  const { title, changes } = pendingPreview;
  box.classList.remove('hidden');
  box.replaceChildren(el('h2', '', `${title}: what it changes`));
  const ul = el('ul', 'diff');
  for (const c of changes) {
    const li = el('li');
    const r = SET.riskOf(c.key, c.to);
    const left = el('span', '', SET.def(c.key).label);
    const right = el('span');
    right.append(el('span', 'arrow', SET.show(c.key, c.from) + ' → '), document.createTextNode(SET.show(c.key, c.to)));
    if (r !== 'safe') right.append(document.createTextNode(' '), el('span', 'risk ' + r, r === 'danger' ? 'Risky' : 'Take care'));
    li.append(left, right);
    ul.append(li);
  }
  box.append(el('p', 'muted', `${changes.length} setting${changes.length === 1 ? '' : 's'} will change. Everything else stays as it is.`), ul);
  const row = el('div', 'row end');
  const no = el('button', '', 'Cancel');
  no.onclick = () => { pendingPreview = null; renderPreview(); };
  const yes = el('button', 'go', 'Apply these changes');
  yes.id = 'applypreview';
  yes.onclick = async () => {
    const p = pendingPreview;
    if (!p) return;
    if (!(await confirmChanges(p.changes, `${p.title}: this loosens protections`))) return;
    pendingPreview = null;
    renderPreview();
    await commit(p.patch, p.where || 'Settings page');
  };
  row.append(no, yes);
  box.append(row);
}

function renderNav() {
  const nav = $('#nav');
  nav.replaceChildren(...SET.GROUPS.map((g) => {
    const a = el('a');
    a.href = '#' + g.id;
    const items = SET.SETTINGS.filter((d) => d.group === g.id);
    const loose = items.filter((d) => d.kind === 'protection' && SET.riskOf(d.key, cur[d.key]) !== 'safe').length;
    a.append(el('span', '', g.title), el('span', loose ? 'n warn' : 'n', loose ? `${loose} ⚠` : String(items.length)));
    a.onclick = (e) => { e.preventDefault(); jump(g.id); };
    return a;
  }));
}

function jump(id) {
  const t = document.getElementById('g-' + id) || document.getElementById(id);
  const one = !!t && t.classList.contains('set');          // one setting (a group goes to the top)
  if (t) t.scrollIntoView({ block: one ? 'center' : 'start', behavior: cur && cur.reduceMotion ? 'auto' : 'smooth' });
  if (one) outline(t);
  history.replaceState(null, '', '#' + id);
}

// Which one: the setting keeps its outline until the page has finished scrolling to it, then 1.8 s more. (6.5.2: a
// long scroll used to use the outline up on the way.)
function outline(t) {
  t.classList.add('flash');
  let off = false;
  const later = () => { if (off) return; off = true; setTimeout(() => t.classList.remove('flash'), 1800); };
  document.addEventListener('scrollend', later, { once: true });
  setTimeout(later, 2000);                                  // no scroll needed (it was in view already)
}

function renderGroups() {
  const box = $('#groups');
  const keepScroll = window.scrollY;
  box.replaceChildren(...SET.GROUPS.map((g) => {
    const sec = el('section', 'card group');
    sec.id = 'g-' + g.id;
    const h = el('h2', '', g.title);
    h.append(el('small', '', g.blurb));
    sec.append(h);
    for (const d of SET.SETTINGS.filter((x) => x.group === g.id)) sec.append(row(d));
    return sec;
  }));
  window.scrollTo(0, keepScroll);
}

function row(d) {
  const v = cur[d.key];
  const changed = !SET.same(v, d.default);
  const r = el('div', 'set' + (changed ? ' changed' : ''));
  r.dataset.key = d.key;
  r.id = 'set-' + d.key;                           // (a link to one setting: settings.html#set-<key>, 6.5.2)
  r.dataset.text = `${d.label} ${d.help} ${d.key} ${d.offMeans || ''}`.toLowerCase();
  const words = el('div');
  words.append(el('div', 'lbl', d.label));
  if (d.help) words.append(el('div', 'help', d.help));
  const ctl = el('div', 'ctl');
  ctl.append(control(d, v));
  r.append(words, ctl);
  const meta = el('div', 'meta');
  const risk = SET.riskOf(d.key, v);
  if (risk !== 'safe') meta.append(el('span', 'risk ' + risk, risk === 'danger' ? 'Risky' : 'Take care'));
  meta.append(el('span', 'risk kind', d.kind === 'protection' ? 'protection' : (d.kind === 'limit' ? 'limit' : 'your choice')));
  meta.append(el('span', '', 'As shipped: ' + SET.show(d.key, d.default)));
  if (changed) {
    const b = el('button', 'small', '↺ Back to how Spider ships');
    b.onclick = () => change(d.key, SET.clone(d.default));
    meta.append(b);
  }
  if (risk !== 'safe' && d.offMeans) meta.append(el('span', '', '· ' + d.offMeans));
  r.append(meta);
  return r;
}

function control(d, v) {
  const id = 's-' + d.key;
  switch (d.type) {
    case 'toggle': {
      const lab = el('label', 'switch');
      const c = document.createElement('input');
      c.type = 'checkbox'; c.id = id; c.checked = !!v;
      c.setAttribute('aria-label', d.label);
      c.onchange = () => change(d.key, c.checked);
      lab.append(c, el('span', 'track'), el('span', '', v ? 'On' : 'Off'));
      return lab;
    }
    case 'choice': {
      const s = document.createElement('select');
      s.id = id; s.setAttribute('aria-label', d.label);
      for (const o of d.options) s.append(new Option(o.label + (o.risk === 'danger' ? '  (risky)' : (o.risk === 'caution' ? '  (take care)' : '')), o.value, false, o.value === v));
      s.onchange = () => change(d.key, s.value);
      return s;
    }
    case 'number': {
      const w = el('div', 'numrow');
      const n = document.createElement('input');
      n.type = 'number'; n.id = id; n.min = d.min; n.max = d.max; n.step = d.step || 1; n.value = v;
      n.setAttribute('aria-label', d.label);
      n.onchange = () => change(d.key, n.value);
      w.append(n, el('span', 'unit', `${d.unit || ''} (${d.min}–${d.max})`));
      return w;
    }
    case 'text': {
      const t = document.createElement('input');
      t.type = 'text'; t.id = id; t.value = d.secret && v ? '' : v; t.spellcheck = false;
      if (d.secret && v) t.placeholder = '(set, not shown: type a new one to change it)';
      t.setAttribute('aria-label', d.label);
      t.onchange = () => change(d.key, t.value);
      if (d.secret && v) {
        const w = el('div');
        const clear = el('button', 'small', 'Remove it');
        clear.onclick = () => change(d.key, '');
        w.append(t, clear);
        return w;
      }
      return t;
    }
    case 'list': {
      const w = el('div');
      const t = document.createElement('textarea');
      t.id = id; t.value = (v || []).join('\n'); t.rows = 3; t.spellcheck = false;
      t.placeholder = 'One per line, e.g. example.com';
      t.setAttribute('aria-label', d.label);
      const b = el('button', 'small', 'Save this list');
      b.onclick = () => change(d.key, t.value);
      w.append(t, b);
      return w;
    }
    case 'json': {
      const w = el('div');
      const t = document.createElement('textarea');
      t.id = id; t.value = v && Object.keys(v).length ? JSON.stringify(v, null, 1) : ''; t.rows = 4; t.spellcheck = false;
      t.setAttribute('aria-label', d.label);
      const b = el('button', 'small', 'Save');
      b.onclick = () => change(d.key, t.value);
      w.append(t, b);
      return w;
    }
    case 'ais': return aiList(d, v);
    case 'ai': {
      const s = document.createElement('select');
      s.id = id; s.setAttribute('aria-label', d.label);
      if (d.allowNone) s.append(new Option('Nobody (Spider compares them itself)', '', false, !v));
      const c = brainChoices(adapters, cur.ais, d.key === 'brain' ? 'plan' : 'judge');
      for (const n of c.web) s.append(new Option(label(n), n, false, n === v));
      if (c.built.length) {                       // 6.0: the brains built into Spider
        const g = document.createElement('optgroup'); g.label = 'Built into Spider';
        for (const n of c.built) g.append(new Option(label(n), n, false, n === v));
        s.append(g);
      }
      s.onchange = () => change(d.key, s.value);
      return s;
    }
    default: return el('span', 'muted', SET.show(d.key, v));
  }
}

function label(n) { return (adapters[n] && adapters[n].label) || n; }

function aiList(d, v) {
  const box = el('div', 'ailist');
  // Spider's own brain is not an AI to fall back on (it is chosen as the brain, below), so it is not listed here
  const all = v.concat(Object.keys(adapters).filter((n) => !v.includes(n) && n !== 'boba' && !n.startsWith('_') && (adapters[n] || {}).builtin !== 'spider'));
  const order = all.slice();
  const save = () => change(d.key, order.filter((n) => box.querySelector(`input[value="${n}"]`).checked));
  order.forEach((n, i) => {
    const r = el('div', 'ai');
    const c = document.createElement('input'); c.type = 'checkbox'; c.value = n; c.checked = v.includes(n);
    c.setAttribute('aria-label', 'Use ' + label(n));
    c.onchange = save;
    const up = el('button', 'small', '↑'); up.title = 'Earlier';
    up.onclick = () => { if (i > 0) { [order[i - 1], order[i]] = [order[i], order[i - 1]]; save(); } };
    const dn = el('button', 'small', '↓'); dn.title = 'Later';
    dn.onclick = () => { if (i < order.length - 1) { [order[i + 1], order[i]] = [order[i], order[i + 1]]; save(); } };
    r.append(c, el('span', '', label(n)), up, dn);
    box.append(r);
  });
  return box;
}

function renderEvery() {
  const tb = $('#everytable tbody');
  tb.replaceChildren(...SET.SETTINGS.map((d) => {
    const tr = document.createElement('tr');
    const code = el('code', '', d.key);
    const k = el('td'); k.append(code);
    tr.append(el('td', '', d.label), k, el('td', '', SET.show(d.key, cur[d.key])), el('td', '', SET.show(d.key, d.default)),
      el('td', '', d.kind === 'protection' ? 'protection' : (d.kind === 'limit' ? 'limit' : 'your choice')));
    return tr;
  }));
}

function renderFixed() {
  $('#alwayslist').replaceChildren(...SET.HOW_IT_WORKS.map((x) => { const li = el('li'); li.append(el('b', '', x.what + '. '), document.createTextNode(x.why)); return li; }));
  $('#notbuiltlist').replaceChildren(...SET.NOT_BUILT.map((x) => { const li = el('li'); li.append(el('b', '', x.what + '. '), document.createTextNode(x.why)); return li; }));
}

async function renderHistory() {
  const ol = $('#historylist');
  const silk = store.silk;
  if (!silk) { ol.replaceChildren(el('li', 'muted', 'The ledger could not be opened here.')); return; }
  try {
    const all = await silk.entries();
    const rows = all.filter((e) => /^SETTING |^PRESET /.test(e.summary)).slice(-80).reverse();
    ol.replaceChildren(...(rows.length ? rows.map((e) => el('li', '', `${e.timestamp.slice(0, 16).replace('T', ' ')}  ${e.summary}`)) : [el('li', 'muted', 'No changes yet.')]));
  } catch (e) { ol.replaceChildren(el('li', 'muted', 'The ledger could not be read: ' + e.message)); }
}

function filter() {
  const q = $('#find').value.trim().toLowerCase();
  for (const r of document.querySelectorAll('.set')) {
    const hit = !q || r.dataset.text.includes(q);
    r.classList.toggle('hidden', !hit);
    r.classList.toggle('hit', !!q && hit);
  }
  for (const g of document.querySelectorAll('.group')) g.classList.toggle('hidden', !!q && !g.querySelector('.set:not(.hidden)'));
}

// ---------------------------------------------------------------- start
async function main() {
  if (typeof chrome === 'undefined' || !chrome.storage) {
    $('#fatal').textContent = 'Open this page from Spider (the Settings button in the Spider panel).';
    $('#fatal').classList.remove('hidden');
    return;
  }
  await load();
  $('#vers').textContent = `Spider ${chrome.runtime.getManifest().version} · every setting and every limit, each with a switch`;
  renderFixed();
  render();
  await renderHistory();
  $('#find').addEventListener('input', filter);
  $('#export').addEventListener('click', () => {
    const text = SET.exportJson(cur, { withSecrets: $('#withsecrets').checked });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = `spider-settings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Saved to your Downloads folder.');
  });
  $('#import').addEventListener('click', () => $('#importfile').click());
  $('#importfile').addEventListener('change', async () => {
    const f = $('#importfile').files[0];
    $('#importfile').value = '';
    if (!f) return;
    const r = SET.importJson(await f.text());
    if (r.errors.length) toast(r.errors.slice(0, 3).join('; ') + (r.errors.length > 3 ? ` (and ${r.errors.length - 3} more)` : ''), true);
    if (Object.keys(r.patch).length) await applyPreset(`The file ${f.name}`, r.patch, 'loaded from ' + f.name.slice(0, 60));
  });
  $('#resetall').addEventListener('click', () => applyPreset('How Spider ships', SET.defaults(), 'reset to how Spider ships'));
  $('#savepreset').addEventListener('click', async () => {
    const name = $('#presetname').value.trim();
    if (!name) { $('#presetname').focus(); toast('Give your preset a name first.', true); return; }
    const values = plain(cur);
    mine = mine.filter((m) => m.name !== name).concat([{ id: 'p' + Date.now().toString(36), name: name.slice(0, 40), values, at: new Date().toISOString() }]);
    await chrome.storage.local.set({ [PRESETS_KEY]: mine });
    $('#presetname').value = '';
    renderPresets();
    toast(`Saved your preset "${name}".`);
  });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === 'local' && ch[PRESETS_KEY]) { mine = ch[PRESETS_KEY].newValue || []; renderPresets(); }
  });
  store.onChange((s, from) => {
    if (from !== 'elsewhere') return;
    cur = s;
    applyLook();
    render();
    renderHistory();
  });
  if (location.hash) setTimeout(() => jump(location.hash.slice(1)), 50);
  window.addEventListener('hashchange', () => jump(location.hash.slice(1)));
  window.spiderSettings = { get: () => plain(cur), change, commit, applyPreset, presets: () => mine.slice() };   // for the tests
  document.body.dataset.ready = '1';
}

main().catch((e) => {
  $('#fatal').textContent = 'Settings could not open: ' + (e && e.message ? e.message : e);
  $('#fatal').classList.remove('hidden');
});
