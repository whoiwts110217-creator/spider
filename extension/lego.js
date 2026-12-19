// lego.js -- LEGO: Spider, brick by brick. Three kinds of bricks, each with one job and the
// bricks it snaps onto: code bricks (the files), capability bricks (what Spider can do,
// coloured by proof, the same pieces MILLENNIUM shows) and skill bricks. The map is made
// from the real code by tools/make_lego.py, so it cannot drift from it.

import('./lib/look.js').then((m) => m.start()).catch(() => {});   // theme, text size and calm, as set
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const COLORS = { GREEN: '#51cf66', YELLOW: '#fcc419', RED: '#ff6b6b', GRAY: '#868e96' };
const SAYS = { GREEN: 'proven', YELLOW: 'built, not proven here yet', RED: 'its last test failed', GRAY: 'not built yet' };
let D = null, tab = 'flow', want = '', selected = null;

async function load() {
  if (window.LEGO_DATA) {                                  // the standalone copy (for reading on a phone)
    const d = window.LEGO_DATA;
    $('#jump').classList.add('hidden');
    return Object.assign({}, d, { status: labStatus(d.blocks, d.lab), env: `${d.lab.env.label}, Spider ${d.lab.version}` });
  }
  const [B, L, St, S] = await Promise.all([import('./lib/blocks.js'), import('./lib/lego-data.js'), import('./lib/status.js'), import('./lib/skills.js')]);
  let status = {}, env = '';
  try {
    const envs = await St.environments();
    if (envs.length) { status = St.board(envs[0].records); env = envs[0].env.label; }
  } catch (e) { /* no evidence yet */ }
  let skills = [], categories = [];
  try {
    skills = Object.values(await S.loadSkills()).filter((k) => !k.selftest);
    categories = (await (await fetch('skills/index.json')).json()).categories || [];
  } catch (e) { /* no skills yet */ }
  return { groups: B.GROUPS, blocks: B.BLOCKS, layers: L.LAYERS, files: L.FILES, flow: L.FLOW, status, env, skills, categories };
}

// The lab results that ship with Spider, for the standalone copy.
function labStatus(blocks, lab) {
  const last = {};
  for (const r of (lab && lab.records) || []) last[r.block] = r;
  const out = {};
  for (const b of blocks) {
    const r = last[b.id];
    const color = !b.src.length ? 'GRAY' : r ? (r.pass === true ? 'GREEN' : r.pass === false ? 'RED' : 'YELLOW') : 'YELLOW';
    out[b.id] = { color, why: r ? r.detail : (b.src.length ? 'no lab test for it' : 'not built yet') };
  }
  return out;
}

// How high a brick sits: the foundation (no dependencies) is level 0.
function levels(blocks) {
  const by = Object.fromEntries(blocks.map((b) => [b.id, b]));
  const memo = {};
  const lv = (id, seen = new Set()) => {
    if (memo[id] != null) return memo[id];
    if (seen.has(id) || !by[id]) return 0;
    seen.add(id);
    const deps = by[id].deps.filter((d) => by[d]);
    memo[id] = deps.length ? 1 + Math.max(...deps.map((d) => lv(d, seen))) : 0;
    return memo[id];
  };
  for (const b of blocks) lv(b.id);
  return memo;
}

function matches(...texts) {
  if (!want) return true;
  return texts.join(' ').toLowerCase().includes(want);
}

// ---------------------------------------------------------------- bricks
const groupOf = (id) => D.groups.find((g) => g.id === id) || { name: id, color: '#ced4da' };
const blockOf = (id) => D.blocks.find((b) => b.id === id);
const fileOf = (p) => D.files.find((f) => f.path === p);
const skillOf = (k) => D.skills.find((s) => s.key === k);

function capBrick(b, small) {
  const x = el('button', 'brick' + (small ? ' small' : ''));
  x.style.setProperty('--c', groupOf(b.group).color);
  const st = D.status[b.id];
  const dot = el('span', 'dot');
  dot.style.setProperty('--s', COLORS[st ? st.color : 'YELLOW']);
  dot.title = st ? SAYS[st.color] : '';
  x.append(dot, document.createTextNode(b.name));
  x.title = `${b.id}: ${b.does}`;
  x.dataset.id = b.id;
  if (want && !matches(b.id, b.name, b.does, b.src.join(' '))) x.classList.add('dim');
  else if (want) x.classList.add('hit');
  if (selected === 'b:' + b.id) x.classList.add('sel');
  x.onclick = () => showBlock(b.id);
  return x;
}

function fileBrick(f, small) {
  const x = el('button', 'brick code' + (small ? ' small' : ''));
  const shade = { foundation: '#adb5bd', hands: '#74c0fc', brains: '#b197fc', engine: '#ffd43b', learning: '#63e6be', own: '#ffc078', helper: '#66d9e8', proof: '#8ce99a', views: '#91a7ff' }[f.layer];
  if (shade) x.style.setProperty('--c', shade);
  x.append(document.createTextNode(f.name));
  if (!small) x.append(el('small', '', f.lines ? `${f.lines}` : 'data'));
  x.style.minWidth = small ? '' : Math.round(Math.min(240, 70 + Math.sqrt(f.lines) * 4)) + 'px';
  x.title = f.role;
  if (want && !matches(f.path, f.role, f.bricks.join(' '))) x.classList.add('dim');
  else if (want) x.classList.add('hit');
  if (selected === 'f:' + f.path) x.classList.add('sel');
  x.onclick = () => showFile(f.path);
  return x;
}

function skillBrick(s, small) {
  const x = el('button', 'brick' + (small ? ' small' : ''));
  const cat = D.categories.find(([c]) => c === s.category);
  x.style.setProperty('--c', s.kind === 'learned' ? '#20c997' : cat ? ({ 'AIs & tools': '#74c0fc', Money: '#8ce99a', 'Build & grow': '#ffa94d', 'Spider itself': '#e599f7' }[cat[0]] || '#ffd43b') : '#ffd43b');
  x.append(document.createTextNode(s.key));
  x.title = s.description || '';
  if (want && !matches(s.key, s.description, s.category)) x.classList.add('dim');
  else if (want) x.classList.add('hit');
  if (selected === 's:' + s.key) x.classList.add('sel');
  x.onclick = () => showSkill(s.key);
  return x;
}

// ---------------------------------------------------------------- the four views
// While you search, each tab says how many matches it has.
function found() {
  const n = (list, f) => list.filter(f).length;
  return {
    flow: n(D.flow, (st) => matches(st.title, st.text, st.bricks.join(' '), st.files.join(' '), st.bricks.map((id) => (blockOf(id) || {}).name).join(' '))),
    can: n(D.blocks, (b) => matches(b.id, b.name, b.does, b.src.join(' '))),
    made: n(D.files, (f) => matches(f.path, f.role, f.bricks.join(' '))),
    skills: n(D.skills, (s) => matches(s.key, s.description, s.category)),
  };
}

function render() {
  const hits = want ? found() : null;
  for (const b of document.querySelectorAll('.tabs button')) {
    b.classList.toggle('on', b.dataset.tab === tab);
    if (!b.dataset.label) b.dataset.label = b.textContent;
    b.textContent = b.dataset.label + (hits ? ` (${hits[b.dataset.tab]})` : '');
    b.classList.toggle('none', !!hits && !hits[b.dataset.tab]);
  }
  const v = $('#view');
  v.replaceChildren(...({ flow: viewFlow, can: viewCan, made: viewMade, skills: viewSkills }[tab])());
}

function viewFlow() {
  const out = [el('p', 'hint', 'Follow one task through Spider, like the pages of a building booklet. Click a brick or a file.')];
  const steps = el('div', 'steps');
  for (const st of D.flow) {
    const s = el('div', 'step');
    if (want && !matches(st.title, st.text, st.bricks.join(' '), st.files.join(' '), st.bricks.map((id) => (blockOf(id) || {}).name).join(' '))) s.classList.add('dim');
    s.append(el('h3', '', st.title), el('p', '', st.text));
    const row = el('div');
    for (const id of st.bricks) { const b = blockOf(id); if (b) row.append(capBrick(b, true)); }
    const files = el('div', 'files', 'Lives in: ');
    for (const p of st.files) { const c = el('code', '', p.split('/').pop()); c.onclick = () => showFile(p); files.append(c); }
    s.append(row, files);
    steps.append(s);
  }
  out.push(steps);
  return out;
}

function viewCan() {
  const lv = levels(D.blocks);
  const legend = el('div', 'legend');
  for (const [k, c] of Object.entries(COLORS)) { const s = el('span', '', SAYS[k]); s.style.setProperty('--s', c); legend.append(s); }
  const out = [el('p', 'hint', `Each set is built like a wall: bricks that need nothing else sit at the bottom, and each brick sits above the ones it snaps onto. The dot on each brick: proof in ${D.env || 'no environment yet'}.`), legend];
  for (const g of D.groups) {
    const bs = D.blocks.filter((b) => b.group === g.id);
    if (!bs.length) continue;
    const proven = bs.filter((b) => D.status[b.id] && D.status[b.id].color === 'GREEN').length;
    const set = el('section', 'set');
    set.style.setProperty('--c', g.color);
    const h = el('h3');
    h.append(el('i'), document.createTextNode(g.name), el('small', '', `${bs.length} bricks · ${proven} proven`));
    const wall = el('div', 'wall');
    const rows = {};
    for (const b of bs) (rows[lv[b.id] || 0] = rows[lv[b.id] || 0] || []).push(b);
    for (const k of Object.keys(rows).map(Number).sort((a, b) => a - b)) {
      const r = el('div', 'row');
      r.style.setProperty('--lvl', Math.min(k, 6));
      r.append(...rows[k].map((b) => capBrick(b)));
      wall.append(r);
    }
    set.append(h, wall);
    out.push(set);
  }
  return out;
}

function viewMade() {
  const out = [el('p', 'hint', 'Spider is built in layers, the foundation at the bottom. Each brick is a file; its width grows with its size. Click one to see its job and what it snaps onto.')];
  const stack = el('div', 'stack');
  D.layers.forEach((l, i) => {
    const fs = D.files.filter((f) => f.layer === l.id);
    if (!fs.length) return;
    const box = el('section', 'layer');
    const h = el('h3', '', l.name);
    h.append(el('small', '', `${fs.length} brick${fs.length === 1 ? '' : 's'} · ${fs.reduce((n, f) => n + f.lines, 0).toLocaleString()} lines`));
    box.append(el('span', 'lvl', `layer ${i + 1}`), h, el('p', '', l.about));
    const row = el('div');
    row.append(...fs.map((f) => fileBrick(f)));
    box.append(row);
    stack.prepend(box);                                        // the foundation ends up at the bottom
  });
  out.push(stack);
  return out;
}

function viewSkills() {
  const out = [el('p', 'hint', 'Procedures Spider follows. Starter skills came with it, learned ones come from tasks that worked, and they snap onto each other ("uses").')];
  const groups = new Map();
  for (const s of D.skills) {
    const g = s.kind === 'learned' ? '📚 Learned by doing' : s.category ? `${(D.categories.find(([c]) => c === s.category) || [])[1] || '⭐'} ${s.category}` : '✍️ Added by you';
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(s);
  }
  if (!groups.size) out.push(el('p', 'hint', 'No skills yet.'));
  const order = D.categories.map(([c, i]) => `${i} ${c}`).concat(['✍️ Added by you', '📚 Learned by doing']);
  for (const g of [...groups.keys()].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))) {
    const box = el('section', 'cat');
    box.append(el('h3', '', `${g} · ${groups.get(g).length}`));
    const row = el('div');
    row.append(...groups.get(g).sort((a, b) => a.key.localeCompare(b.key)).map((s) => skillBrick(s)));
    box.append(row);
    out.push(box);
  }
  return out;
}

// ---------------------------------------------------------------- the brick card
function card(kind, title, color, parts) {
  const c = $('#card');
  c.replaceChildren();
  const x = el('button', 'x', '×');
  x.onclick = () => { c.classList.add('hidden'); selected = null; render(); };
  const h = el('h2');
  if (color) { const sw = el('span', 'swatch'); sw.style.setProperty('--c', color); h.append(sw); }
  h.append(document.createTextNode(title));
  c.append(x, el('div', 'kind', kind), h, ...parts.filter(Boolean));
  c.classList.remove('hidden');
  render();
}

function section(title, items, none) {
  const box = el('div');
  box.append(el('h4', '', title));
  if (items.length) { const row = el('div'); row.append(...items); box.append(row); } else box.append(el('div', 'none', none || 'none'));
  return box;
}

function showBlock(id) {
  const b = blockOf(id);
  if (!b) return;
  selected = 'b:' + id;
  const g = groupOf(b.group);
  const st = D.status[id] || { color: 'YELLOW', why: '' };
  const s = el('p');
  const tag = el('span', 'status');
  const dot = el('i'); dot.style.setProperty('--s', COLORS[st.color]);
  tag.append(dot, document.createTextNode(SAYS[st.color]));
  s.append(tag);
  if (st.why) s.append(el('div', 'none', st.why));
  const users = D.blocks.filter((x) => x.deps.includes(id));
  const steps = D.flow.map((f, i) => [f, i]).filter(([f]) => f.bricks.includes(id)).map(([f, i]) => el('div', 'none', `Step ${i + 1}: ${f.title}`));
  const files = b.src.map((src) => {
    const p = (src.split(' ')[0].startsWith('helper/') ? '' : 'extension/') + src.split(' ')[0];
    const f = fileOf(p);
    const line = el('div', 'none');
    const c = el('code', '', src);
    if (f) { c.style.cursor = 'pointer'; c.onclick = () => showFile(p); }
    line.append(c);
    return line;
  });
  card(`capability brick · ${g.name} · ${id}`, b.name, g.color, [el('p', '', b.does), s,
    section('Lives in', files, 'not built yet'),
    section('Snaps onto', b.deps.map((d) => blockOf(d)).filter(Boolean).map((x) => capBrick(x, true)), 'nothing: it is a foundation brick'),
    section('Holds up', users.map((x) => capBrick(x, true)), 'nothing yet: it is a top brick'),
    steps.length ? section('In the task flow', steps) : null]);
}

function showFile(p) {
  const f = fileOf(p);
  if (!f) return;
  selected = 'f:' + p;
  const layer = D.layers.find((l) => l.id === f.layer);
  card(`code brick · ${layer ? layer.name : f.layer}`, f.name, null, [
    el('p', '', f.role || ''), el('p', 'none', `${f.path} · ${f.lines ? f.lines.toLocaleString() + ' lines' : 'data, rewritten by each test run'}`),
    section('Snaps onto (uses)', f.snaps.map(fileOf).filter(Boolean).map((x) => fileBrick(x, true)), 'nothing: it stands on its own'),
    section('Held by (used by)', f.holds.map(fileOf).filter(Boolean).map((x) => fileBrick(x, true)), 'nothing in the extension uses it directly'),
    section('Capabilities inside', f.bricks.map(blockOf).filter(Boolean).map((b) => capBrick(b, true)), `none of the ${D.blocks.length} capability bricks name it`)]);
}

function showSkill(key) {
  const s = skillOf(key);
  if (!s) return;
  selected = 's:' + key;
  const uses = (s.snaps || []).map(skillOf).filter(Boolean);
  const by = D.skills.filter((x) => (x.snaps || []).includes(key));
  card(`skill brick · ${s.kind === 'learned' ? 'learned by doing' : s.category || 'yours'}`, key, null, [
    el('p', '', s.description || ''),
    s.recipe ? el('p', 'none', `${s.recipe.steps.length} saved steps it can replay`) : null,
    section('Snaps onto (uses)', uses.map((x) => skillBrick(x, true)), 'no other skills'),
    section('Held by (used by)', by.map((x) => skillBrick(x, true)), 'no other skills')]);
}

// ---------------------------------------------------------------- start
async function main() {
  D = await load();
  const lines = D.files.reduce((n, f) => n + f.lines, 0);
  const proven = D.blocks.filter((b) => D.status[b.id] && D.status[b.id].color === 'GREEN').length;
  const cnt = $('#counts');
  for (const [n, what] of [[D.files.length, 'code bricks'], [D.layers.length, 'layers'], [D.blocks.length, 'capability bricks'], [proven, `proven (${D.env || 'no tests yet'})`], [D.skills.length, 'skill bricks'], [lines.toLocaleString(), 'lines of code']]) {
    const s = el('span'); s.append(el('b', '', String(n)), document.createTextNode(' ' + what)); cnt.append(s);
  }
  for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => { tab = b.dataset.tab; render(); };
  $('#find').addEventListener('input', (e) => { want = e.target.value.trim().toLowerCase(); render(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('#card').classList.add('hidden'); selected = null; render(); } });
  const hash = location.hash.slice(1);
  if (['flow', 'can', 'made', 'skills'].includes(hash)) tab = hash;
  render();
  window.lego = { data: () => D, show: { block: showBlock, file: showFile, skill: showSkill }, tab: (t) => { tab = t; render(); } };
}

main().catch((e) => { document.body.prepend(el('pre', '', 'LEGO could not start: ' + (e.stack || e))); });
