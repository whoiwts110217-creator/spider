// one-spider.js -- One Spider (6.6): every part of Caveman Focus that belongs with Spider, on one board in the
// owner's bay. Spider in the middle; the parts already in it on the first ring, the programs it talks to on
// the second, and the parts named in the owner's notes that have not joined yet on the outer ring, each with
// what is known, what proves it, and the next step. A part that really talks to Spider blinks when it does
// (the helper, Spider Desktop, the Auto Clicker, Mission Control, Boba, your phone, the SPHERE website): never
// for show. A label alone never counts as joined: "In Spider" needs a piece proved in the lab, and what comes
// only from the owner's notes says so. The owner chooses which part joins next (kept on this PC only).

import { drawSpider, hexA, onScale } from './emblem.js';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- the parts (no private details: the repository is public)
// r: each ring's size on a wide board; rn: on a narrow one (a taller oval, with more room around Spider)
export const RINGS = {
  in: { word: 'In Spider', r: 0.3, rn: 0.36 },
  talks: { word: 'Talks to Spider', r: 0.58, rn: 0.63 },
  apart: { word: 'Not joined yet', r: 0.86, rn: 0.9 },
};
export const NARROW = 600;

export const STATUS = {
  joined: { word: 'In Spider', n: 'in Spider', color: '#7ee081', means: 'part of Spider now, proved in the lab (its piece is in MILLENNIUM)' },
  talks: { word: 'Talks to Spider', n: 'talking to Spider', color: '#4cc9f0', means: 'a program of its own that Spider talks to; it blinks here when it really does' },
  held: { word: 'Held', n: 'held', color: '#ffb347', means: 'connected, but held back on purpose until you decide' },
  separate: { word: 'Separate', n: 'separate', color: '#9aa4b2', means: 'its own program, not joined to Spider yet' },
  target: { word: 'To join', n: 'listed to join', color: '#b388ff', dash: true, means: 'named in your notes as something to join; not a working part of Spider' },
  candidate: { word: 'Candidate', n: 'candidates', one: 'candidate', color: '#ffd166', dash: true, means: 'a prototype or a record that could become a part, once it is tested' },
  missing: { word: 'Missing', n: 'missing', color: '#ff6b6b', dash: true, means: 'named in your notes, but there is nothing to go on yet (its source, or how it connects)' },
};

// from: where the facts come from. 'spider' = Spider's own files and lab; anything else = the owner's notes (Drive),
// which Spider has not checked itself.
export const PARTS = [
  { id: 'helper', ring: 'in', status: 'joined', word: 'Helper', ver: 'ships with each Spider', from: 'spider', live: true,
    what: 'The small Python program that comes with Spider: it runs Python, uses Windows and the Auto Clicker, and proves Spider on this PC.',
    proof: 'PY-HELPER and the helper\'s own tests; Who am I (the Debug page) checks its files.', next: '', set: 'pyInstall', piece: 'PY-HELPER',
    folder: "helper/ in Spider's files (spider_helper.py; install_helper.bat sets it up)", owner: "Spider's own project: built, tested and shipped with Spider" },
  { id: 'desknote', short: 'Desktop', ring: 'in', status: 'joined', word: 'Spider Desktop', ver: 'the note, 1.2.3', from: 'spider', live: true,
    what: 'The note on your Windows screen: what Spider is doing, its cards, Pause and STOP.',
    proof: 'DK-NOTE: proved on Windows only (the lab has no Windows screen, so its lab column stays open).', next: 'The HP test proves it on your PC.', set: 'desktop', piece: 'DK-NOTE',
    folder: "helper/ in Spider's files (Spider Desktop.pyw and spider_desktop.py)", owner: "Spider's own project: ships with Spider" },
  { id: 'silk', short: 'Silk', ring: 'in', status: 'joined', word: 'Silk ledger', ver: 'O.S.S. M0 silk', from: 'spider',
    what: 'Every step, yes and no, hash-chained to the one before; Python checks the same chain byte for byte.',
    proof: 'SK-CHAIN and SK-PYCOMPAT in the lab.', next: '', set: 'tamperLock', piece: 'SK-CHAIN',
    folder: "extension/lib/silk.js in Spider's files (Python checks the same chain)", owner: "Spider's own project" },
  { id: 'sphere', ring: 'in', status: 'joined', word: 'SPHERE', ver: 'in Spider since 5.0', from: 'spider',
    what: 'The live map of your projects, tasks, tools and AIs, with Spider in the middle and every move it makes.',
    proof: 'UI-SPHERE in the lab.', next: '', set: 'reduceMotion', piece: 'UI-SPHERE',
    folder: "extension/sphere.html and sphere.js in Spider's files", owner: "Spider's own project" },
  { id: 'millennium', short: 'MILLENNIUM', ring: 'in', status: 'joined', word: 'MILLENNIUM', ver: 'with LEGO', from: 'spider',
    what: 'What is proved on each PC, piece by piece, and how the code bricks fit together.',
    proof: 'UI-MILL and UI-LEGO in the lab.', next: '', set: '', piece: 'UI-MILL',
    folder: "extension/millennium.html, lego.html and owner-proof.html in Spider's files", owner: "Spider's own project" },
  { id: 'perennial', ring: 'in', status: 'candidate', word: 'Perennial', ver: '', from: 'notes',
    what: 'A task that carries on after an interruption (your notes, P12).',
    proof: 'The candidate in Spider: since 6.5.1 a task cut off by a closed panel is offered again when the panel reopens. Perennial\'s own program has not been seen.',
    next: 'Trace Perennial\'s own source before it counts as joined.', set: '', piece: '',
    folder: 'not seen by Spider: your notes name it', owner: 'its own project (your notes); Spider has not seen it' },
  { id: 'mc', short: 'MC', ring: 'talks', status: 'talks', word: 'Mission Control', ver: 'host 0.56.0; the register says 0.54.0 (your notes, Dec 22)', from: 'notes', live: true,
    what: 'Your always-on local dashboard. Spider checks that it answers and opens it for you; it never drives it.',
    proof: 'The Debug page\'s check, each time it runs (it blinks here).', next: 'Make the register and the host agree (0.54.0 or 0.56.0); then a round-trip receipt.', set: 'missionControlUrl', piece: 'DBG-PAGE',
    folder: 'its own folder on your PC, outside Spider (its CHECK-HP-HOST.cmd says where it runs)', owner: "Mission Control's own project" },
  { id: 'site', short: 'Website', ring: 'talks', status: 'talks', word: 'SPHERE website', ver: 'Rev L waits on its own branch', from: 'spider', live: true,
    what: 'cavemanfocus.si and your local copy: they share the spin with Spider, and show what Spider is doing if you turn that on.',
    proof: 'The lab\'s website tests (the bridge, the spin, the state).', next: 'Rev L goes live only with your yes (the website deploys from its main branch).', set: 'sphereSiteState', piece: 'UI-SPHERE',
    folder: 'the sphere-site repository (it goes live from its main branch)', owner: "the SPHERE website's own project" },
  { id: 'clicker', short: 'Clicker', ring: 'talks', status: 'talks', word: 'Auto Clicker', ver: 'paired Clicker v1.5.25', from: 'notes', live: true,
    what: 'Your Auto Clicker: Spider checks it, loads a preset, runs it within your limits and stops it, through the helper.',
    proof: 'Windows only. Your checklist (P12): test Ask and Do apart; a saved preset proves no click. Who am I (Debug page) reads its pairing back: the file, the address and whether it answers (6.6.1).', next: 'The HP test: refuse first, then save and read back a harmless preset.', set: 'useClicker', piece: '',
    folder: 'its own folder on your PC; Spider reads its pairing file through the helper', owner: "the Auto Clicker's own project" },
  { id: 'boba', ring: 'talks', status: 'held', word: 'Boba', ver: 'its coordinator', from: 'notes', live: true,
    what: 'Your project dispatcher: in a Boba loop it writes the next task, Spider does it and reports back.',
    proof: 'LOOP-BOBA in the lab, with a test Boba. Its coordinator\'s unattended runs are held (BOBA-004, Nov 15).', next: 'Only your decision lifts the hold; Spider never lifts it by itself.', set: 'bobaUrl', piece: 'LOOP-BOBA',
    folder: 'its coordinator, outside Spider', owner: "Boba's own project" },
  { id: 'localai', short: 'Local AI', ring: 'talks', status: 'talks', word: 'Local AI', ver: 'Ollama, or any OpenAI-style server', from: 'spider', live: true,
    what: 'An AI that runs on this PC, chosen like any other brain; nothing goes to a website.',
    proof: 'AI-LOCAL in the lab, with a stand-in.', next: '', set: 'localBrainUrl', piece: 'AI-LOCAL',
    folder: 'its own program on this PC (Ollama, LM Studio or llama.cpp)', owner: 'its makers: Spider only talks to it' },
  { id: 'phone', short: 'Phone', ring: 'talks', status: 'talks', word: 'Your phone', ver: 'your ntfy topic', from: 'spider', live: true,
    what: 'Remote control and the live feed: status, stop, pause and the rest, each with its own switch.',
    proof: 'RC-REMOTE and RC-LIVE in the lab, with a stand-in for ntfy.', next: '', set: 'remotePhone', piece: 'RC-REMOTE',
    folder: 'no folder: your ntfy topic carries the messages', owner: 'you' },
  { id: 'unified', short: 'Unified', ring: 'apart', status: 'separate', word: 'Spider Unified', ver: '1.3.0 "Whole-PC Eyes + Hands"; its map says 1.2.2 (a version conflict)', from: 'notes',
    what: 'Eyes and hands for the whole PC (your notes, the Dec 22 workboard).',
    proof: 'Your notes only: Spider has not seen its files.', next: 'Read its source; join its eyes and hands as tested pieces, keeping Spider\'s own Windows control.', set: '', piece: '',
    folder: 'not seen by Spider (your notes, the Dec 22 workboard)', owner: 'its own project (your notes)' },
  { id: 'brainmgr', short: 'Brains', ring: 'apart', status: 'separate', word: 'Brain Manager', ver: '0.1.0', from: 'notes',
    what: 'Keeps records about brains (your notes).',
    proof: 'Your notes only.', next: 'Show its records here, then fold it into Spider\'s brains (planned for 6.8, Brains you add).', set: '', piece: '',
    folder: 'not seen by Spider (your notes)', owner: 'its own project (your notes)' },
  { id: 'alwayson', short: 'Always-On', ring: 'apart', status: 'separate', word: 'Always-On Engine', ver: '', from: 'notes',
    what: 'An engine that keeps working when nobody is at the PC (your notes, P12).',
    proof: 'Your notes only.', next: 'Planned for 7.0 (Always on): Spider\'s own engine keeps working with the panel closed, held work held.', set: '', piece: '',
    folder: 'not seen by Spider (your notes)', owner: 'its own project (your notes)' },
  { id: 'buddy', short: 'Buddy & Dot', ring: 'apart', status: 'missing', word: 'Buddy and Dot', ver: '', from: 'notes',
    what: 'Named in your notes, with "the missing connection".',
    proof: 'Nothing to go on yet: how they connect is not known.', next: 'Find how they talk to anything; then choose where they join.', set: '', piece: '',
    folder: 'not known: there is nothing to go on yet', owner: 'not known yet' },
  { id: 'linkvault', short: 'Link Vault', ring: 'apart', status: 'target', word: 'Link Vault', ver: '', from: 'notes',
    what: 'Listed to join (your notes, SSM 7); not a working part of Spider.', proof: 'Your notes only.', next: 'Decide what Spider should keep in it.', set: '', piece: '',
    folder: 'not seen by Spider (your notes)', owner: 'not decided: listed to join' },
  { id: 'cf200', short: 'CF-200', ring: 'apart', status: 'target', word: 'CF-200 records', ver: 'task records', from: 'notes',
    what: 'Caveman Focus task records, listed to join (your notes).', proof: 'Your notes only.',
    next: 'Shared task numbers: Spider\'s ledger numbers each task (T-0001) and could carry the CF-200 number too.', set: '', piece: '',
    folder: 'your Caveman Focus task records (your notes)', owner: 'Caveman Focus (your notes)' },
  { id: 'foundry', short: 'Foundry', ring: 'apart', status: 'target', word: 'Skill Foundry', ver: '', from: 'notes',
    what: 'Listed to join (your notes). Spider has its own skills (SKILL.md) and Find tools.', proof: 'Your notes only.', next: 'Planned for 8.0 (Tool discovery).', set: '', piece: '',
    folder: 'not seen by Spider (your notes)', owner: 'its own project (your notes)' },
  { id: 'cartographer', short: 'Cartographer', ring: 'apart', status: 'target', word: 'Skill Cartographer', ver: '', from: 'notes',
    what: 'Listed to join (your notes).', proof: 'Your notes only.', next: 'Planned for 8.0 (Tool discovery).', set: '', piece: '',
    folder: 'not seen by Spider (your notes)', owner: 'its own project (your notes)' },
  { id: 'convvault', short: 'Conv. Vault', ring: 'apart', status: 'separate', word: 'Conversation Vault', ver: 'and the archive importer', from: 'notes',
    what: 'Keeps past conversations (your notes).', proof: 'Your notes only.', next: 'Decide whether Spider reads from it.', set: '', piece: '',
    folder: 'not seen by Spider (your notes)', owner: 'its own project (your notes)' },
  { id: 'forge', short: 'Forge', ring: 'apart', status: 'candidate', word: 'Spider Forge', ver: 'v0.4 prototypes: cursor reader, Hands adapter', from: 'notes',
    what: 'Prototypes from the Nov 13 hand-off (your notes).', proof: 'Your notes; DK-V3 in MILLENNIUM names the older desktop build.',
    next: 'Its candidate IDs sit on Spider\'s own pieces in MILLENNIUM (Abilities, Spider Forge prototype IDs): eight of nine have a piece, none twice; SP-MOUSE-002, a spider that follows your mouse pointer, has none yet. Test each prototype on the HP before it joins.', set: '', piece: 'DK-V3',
    folder: 'your Drive: the Spider Forge v0.4 zip and its hand-off note', owner: "the Forge prototypes' own work (your notes)" },
  { id: 'lifebringer', short: 'Life Bringer', ring: 'apart', status: 'missing', word: 'Life Bringer', ver: '', from: 'notes',
    what: 'Named in your notes (P12).', proof: 'Nothing to go on yet: its source has not been seen.', next: 'Its source first; nothing is claimed before it.', set: '', piece: '',
    folder: 'not known: its source has not been seen', owner: 'not known yet' },
];

export const PART_IDS = PARTS.map((p) => p.id);
export const partOf = (id) => PARTS.find((p) => p.id === id) || null;

// ---------------------------------------------------------------- what an event means here (real traffic only)
// m: a records.js message. Returns [partId, words] for each part that really sent or answered, or [].
export function heardParts(m) {
  if (!m || typeof m !== 'object') return [];
  const out = [];
  if (m.type === 'helper' && m.op) {
    const op = String(m.op);
    const how = m.dir === 'out' ? `${op} sent` : m.ok === false ? `${op}: no good answer${m.ms != null ? ` (${m.ms} ms)` : ''}` :
      `${op} answered${m.ms != null ? ` in ${m.ms} ms` : ''}`;
    out.push(['helper', how]);
    if (/^clicker\./.test(op)) out.push(['clicker', how]);
    if (/^note\./.test(op)) out.push(['desknote', how]);
  } else if (m.type === 'check' && m.what === 'mc') {
    out.push(['mc', m.ok ? `answered ${m.status || ''} in ${m.ms} ms${m.ver ? ` (its page says ${m.ver})` : ''}`.replace(/\s+/g, ' ') : `no answer (${m.status || 'not reached'})`]);
  } else if (m.type === 'move' && m.m) {
    const x = m.m;
    if (x.loop) out.push(['boba', `${x.act || 'move'} in Boba loop ${x.loop}`]);
    if (x.station === 'phone') out.push(['phone', clean(x.words || x.act || 'to your phone', 80)]);
    const from = String(x.from || '');
    if (/^remote:sphere/.test(from)) out.push(['site', 'a command from the SPHERE website']);
    else if (/^remote:phone/.test(from) && x.station !== 'phone') out.push(['phone', 'a command from your phone']);
    if (x.station === 'ai' && /local/i.test(String(x.ai || x.brain || ''))) out.push(['localai', clean(x.words || 'the local AI', 80)]);
  } else if (m.type === 'heard' && m.part && PART_IDS.includes(m.part)) {
    out.push([m.part, clean(m.words || '', 80)]);
  }
  return out;
}
function clean(s, n) { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }

// ---------------------------------------------------------------- words
export function counts() {
  const c = {};
  for (const p of PARTS) c[p.status] = (c[p.status] || 0) + 1;
  return c;
}

export function boardWords(next = []) {
  const c = counts();
  const bits = Object.keys(STATUS).filter((k) => c[k]).map((k) => `${c[k]} ${c[k] === 1 && STATUS[k].one ? STATUS[k].one : STATUS[k].n}`);
  const first = (next || []).map(partOf).filter(Boolean);
  return `${PARTS.length} parts of Caveman Focus: ${bits.join(', ')}.` + (first.length ? ` You chose to join next: ${first.map((p) => p.word).join(', then ')}.` : ' You have not chosen which part joins next (tap a part, then "Join next").');
}

// 6.6.2: what this Spider knows of itself (its file list, FILES.json): the helper's version comes from there, never typed in
// (6.6 said "3.2.0 with 6.6" while 6.6.1 shipped helper 3.3.0). The pages call setFacts once they have read the list.
let FACTS = {};
export function setFacts(f) { FACTS = Object.assign({}, FACTS, f || {}); }
export async function loadFacts() {
  if (FACTS.helper) return FACTS;
  try { const f = await (await fetch(chrome.runtime.getURL('FILES.json'), { cache: 'no-store' })).json(); setFacts({ helper: f.helper || '', spider: f.spider || '' }); } catch (e) { /* no file list here */ }
  return FACTS;
}
export function verOf(p) {
  if (p.id === 'helper' && FACTS.helper) return `${p.ver} (${FACTS.helper} with Spider ${FACTS.spider || 'this one'})`;
  return p.ver || '';
}
export function partLines(p, heard) {
  const s = STATUS[p.status];
  const v = verOf(p);
  // 6.6.2 (idea 191): version, folder, what proves it and when it was last heard, owner, next step
  const lines = [[p.word, `${s.word}${v ? ' · ' + v : ''}`]];
  if (p.folder) lines.push(['Folder', p.folder]);
  lines.push(['What it is', p.what], ['What proves it', p.proof]);
  if (p.from !== 'spider') lines.push(['Where this comes from', 'Your notes (Drive): Spider has not checked this itself.']);
  if (p.live) lines.push(['Last heard', heard ? `${heard.words} · ${agoWords(Date.now() - heard.at)}` : 'Not since this panel opened.']);
  if (p.owner) lines.push(['Owner', p.owner]);
  if (p.next) lines.push(['Next step', p.next]);
  return lines;
}
function agoWords(ms) { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${(s / 3600).toFixed(1)} h ago`; }

// ---------------------------------------------------------------- layout: Spider in the middle, three rings
// The rings are ovals in a narrow panel (names are wide, so the sides get the room). Every name stays on the
// board and off every other name and dot: outward from Spider first, then under its dot, then over it, then its
// short name (the list and the info box always give the whole name). Inner rings choose first. Each ring's own name sits in a clear gap between two of its parts.
// measure(text, small): the text's width in pixels (the browser measures; Node tests pass a stand-in).
export const LABEL_H = 13;
export function dotR(p) { return p.ring === 'in' ? 7 : p.ring === 'talks' ? 6.5 : 6; }
export function boardHeight(w) { return Math.round(w >= NARROW ? w * 0.9 : w >= 420 ? w * 1.1 : w * 1.5); }

export function layout(w, h, measure = (t, small) => t.length * (small ? 5.4 : 6.2)) {
  const cx = w / 2, cy = h / 2, rx = Math.max(60, w / 2 - 64), ry = Math.max(60, h / 2 - 26);
  const k = {};
  for (const ring of Object.keys(RINGS)) k[ring] = w < NARROW ? RINGS[ring].rn : RINGS[ring].r;
  const pos = { spider: { x: cx, y: cy } };
  for (const ring of Object.keys(RINGS)) {
    const list = PARTS.filter((p) => p.ring === ring);
    const off = ring === 'talks' ? Math.PI / list.length : ring === 'apart' ? Math.PI / (2 * list.length) : 0;
    list.forEach((p, i) => {
      const a = -Math.PI / 2 + off + (i / list.length) * TAU;
      pos[p.id] = { x: cx + Math.cos(a) * rx * k[ring], y: cy + Math.sin(a) * ry * k[ring], a, r: dotR(p) };
    });
  }
  const inside = (b) => b.x >= 2 && b.y >= 2 && b.x + b.w <= w - 2 && b.y + b.h <= h - 2;
  const PX = 5, PY = 1;                                 // room kept between two names, or a name and a dot
  const hits = (a, b) => a.x < b.x + b.w + PX && b.x < a.x + a.w + PX && a.y < b.y + b.h + PY && b.y < a.y + a.h + PY;
  const dots = PARTS.map((p) => { const q = pos[p.id]; return { id: p.id, x: q.x - q.r - 1, y: q.y - q.r - 1, w: 2 * q.r + 2, h: 2 * q.r + 2 }; });
  const sp = Math.max(26, Math.min(rx, ry) * 0.26);
  dots.push({ id: 'spider', x: cx - sp * 0.8, y: cy - sp * 0.8, w: sp * 1.6, h: sp * 1.6 });
  const placed = [];
  const clear = (b, own) => inside(b) && !placed.some((x) => hits(b, x)) && !dots.some((d) => d.id !== own && hits(b, d));
  const labels = {};
  for (const p of PARTS) {
    const q = pos[p.id], r = q.r;
    const dx = q.x - cx, dy = q.y - cy, len = Math.hypot(dx, dy) || 1, cos = dx / len, sin = dy / len;
    const texts = [...new Set([p.word, p.short || p.word])];
    const cands = [];
    for (const text of texts) {
      const tw = measure(text, false);
      const ax = q.x + cos * (r + 4), ay = q.y + sin * (r + 4);
      const align = Math.abs(cos) < 0.3 ? 'center' : cos > 0 ? 'left' : 'right';
      const base = Math.abs(sin) < 0.3 ? 'middle' : sin > 0 ? 'top' : 'bottom';
      const bx = align === 'left' ? ax : align === 'right' ? ax - tw : ax - tw / 2;
      const by = base === 'top' ? ay : base === 'bottom' ? ay - LABEL_H : ay - LABEL_H / 2;
      cands.push({ text, x: ax, y: ay, align, base, box: { x: bx, y: by, w: tw, h: LABEL_H } });
      cands.push({ text, x: q.x, y: q.y + r + 3, align: 'center', base: 'top', box: { x: q.x - tw / 2, y: q.y + r + 3, w: tw, h: LABEL_H } });
      cands.push({ text, x: q.x, y: q.y - r - 3, align: 'center', base: 'bottom', box: { x: q.x - tw / 2, y: q.y - r - 3 - LABEL_H, w: tw, h: LABEL_H } });
      cands.push({ text, x: q.x + r + 4, y: q.y, align: 'left', base: 'middle', box: { x: q.x + r + 4, y: q.y - LABEL_H / 2, w: tw, h: LABEL_H } });
      cands.push({ text, x: q.x - r - 4, y: q.y, align: 'right', base: 'middle', box: { x: q.x - r - 4 - tw, y: q.y - LABEL_H / 2, w: tw, h: LABEL_H } });
    }
    let got = cands.find((c) => clear(c.box, p.id));
    if (!got) {                                          // nowhere clear: drawn only when its part is picked or pointed at
      got = Object.assign({}, cands[0]);
      const b = Object.assign({}, got.box);
      const sx = b.x < 2 ? 2 - b.x : b.x + b.w > w - 2 ? (w - 2) - (b.x + b.w) : 0;
      const sy = b.y < 2 ? 2 - b.y : b.y + b.h > h - 2 ? (h - 2) - (b.y + b.h) : 0;
      b.x += sx; b.y += sy; got.x += sx; got.y += sy; got.box = b; got.crowded = true;
    }
    if (!got.crowded) placed.push(got.box);
    labels[p.id] = got;
  }
  const rings = {};
  for (const ring of Object.keys(RINGS)) {
    const list = PARTS.filter((p) => p.ring === ring), n = list.length, text = RINGS[ring].word.toUpperCase();
    const tw = measure(text, true), want = -Math.PI * 0.72;
    const gaps = list.map((p) => pos[p.id].a + Math.PI / n).sort((a, b) => angGap(a, want) - angGap(b, want));
    for (const a of gaps) {
      const x = cx + Math.cos(a) * rx * k[ring], y = cy + Math.sin(a) * ry * k[ring];
      const box = { x: x - tw / 2, y: y - 5, w: tw, h: 10 };
      if (clear(box, '')) { rings[ring] = { text, x, y }; placed.push(box); break; }
    }
  }
  return { cx, cy, rx, ry, R: Math.min(rx, ry), k, pos, labels, rings };
}
function angGap(a, b) { const d = Math.abs(((a - b) % TAU + TAU) % TAU); return Math.min(d, TAU - d); }

// ---------------------------------------------------------------- the board (the owner's bay)
// hooks: { calm(): bool, shown(): bool, open(page), settings(): object, groupOf(key): {id, title}|null, toast(text), listen(fn) }
const NEXT_KEY = 'oneSpiderNext';
const BLINK_MS = 900;
const FONT_NAME = '600 10.5px system-ui, sans-serif';
export function nameFont(w) { return w < 340 ? '600 9.5px system-ui, sans-serif' : FONT_NAME; }
const FONT_RING = '600 9px system-ui, sans-serif';

export class OneBoard {
  constructor(cv, info, list, hooks) {
    this.cv = cv; this.ctx = cv.getContext('2d'); this.info = info; this.list = list; this.h = hooks;
    this.sel = 'mc'; this.hover = null; this.heard = {}; this.blinks = []; this.next = []; this.raf = 0; this.drawn = 0;
    this.lay = layout(300, 300);
    cv.addEventListener('mousemove', (e) => { const id = this.hit(e); if (id !== this.hover) { this.hover = id; cv.style.cursor = id ? 'pointer' : 'default'; this.draw(); } });
    cv.addEventListener('mouseleave', () => { this.hover = null; this.draw(); });
    cv.addEventListener('click', (e) => { const id = this.hit(e); if (id) this.pick(id); });
    hooks.listen((m) => { for (const [id, words] of heardParts(m)) this.heardFrom(id, words); });
    Promise.all([this.loadNext(), loadFacts()]).then(() => { this.size(); this.pick(this.sel); this.words(); });
    onScale(() => this.size());                              // 6.6.2: a sharper or plainer screen: drawn sharp again
  }

  async loadNext() {
    try { const got = await chrome.storage.local.get(NEXT_KEY); this.next = (got[NEXT_KEY] || []).filter((id) => PART_IDS.includes(id)); } catch (e) { this.next = []; }
  }
  async toggleNext(id) {
    this.next = this.next.includes(id) ? this.next.filter((x) => x !== id) : this.next.concat(id);
    try { await chrome.storage.local.set({ [NEXT_KEY]: this.next }); } catch (e) { /* kept for this panel */ }
    this.pick(id); this.words(); this.draw();
  }

  size() {
    const w = Math.max(220, Math.round(this.cv.parentElement.clientWidth || 360)), h = boardHeight(w);
    this.fontName = nameFont(w);
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    this.dpr = dpr;
    this.cv.width = w * dpr; this.cv.height = h * dpr; this.cv.style.width = w + 'px'; this.cv.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.hh = h;
    const ctx = this.ctx;
    this.lay = layout(w, h, (t, small) => { ctx.font = small ? FONT_RING : this.fontName; return ctx.measureText(t).width; });
    this.draw();
  }

  hit(e) {
    const r = this.cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = 18 * 18;
    for (const p of PARTS) { const q = this.lay.pos[p.id], d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = p.id; } }
    if (best) return best;
    for (const p of PARTS) { const b = this.lay.labels[p.id] && this.lay.labels[p.id].box; if (b && x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2) return p.id; }
    return null;
  }

  heardFrom(id, words) {
    this.heard[id] = { at: Date.now(), words: words || 'heard' };
    this.blinks.push({ id, t0: performance.now() });
    if (this.blinks.length > 24) this.blinks.shift();
    if (this.sel === id) this.pick(id, true);
    this.kick();
  }

  kick() {
    if (this.raf || !this.h.shown()) { this.draw(); return; }
    const loop = () => {
      this.raf = 0;
      const now = performance.now();
      this.blinks = this.blinks.filter((b) => now - b.t0 < BLINK_MS);
      this.draw();
      if (this.blinks.length && this.h.shown()) this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  pick(id, quiet) {
    const p = partOf(id);
    if (!p) return;
    this.sel = id;
    const box = this.info;
    box.replaceChildren();
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const lines = partLines(p, this.heard[id]);
    const head = el('div', 'one-head');
    const dot = el('span', 'one-dot'); dot.style.setProperty('--c', STATUS[p.status].color);
    head.append(dot, el('b', '', lines[0][0]), el('span', 'one-st', ' · ' + lines[0][1]));
    box.append(head);
    for (const [k, v] of lines.slice(1)) { const row = el('div', 'one-row'); row.append(el('span', 'one-k', k + ': '), el('span', '', v)); box.append(row); }
    const btns = el('div', 'one-btns');
    const at = this.next.indexOf(id);
    const nx = el('button', 'small' + (at >= 0 ? ' on' : ''), at >= 0 ? `★ Joins next (#${at + 1}): tap to take it off` : '☆ Join next');
    nx.dataset.act = 'next';
    nx.title = 'Your order of assembly: the parts you choose, in the order you choose them (kept on this PC only)';
    nx.onclick = () => this.toggleNext(id);
    btns.append(nx);
    const g = p.set ? this.h.groupOf(p.set) : null;
    if (g) { const b = el('button', 'small', `Its settings: ${g.title}`); b.onclick = () => this.h.open('settings.html#' + g.id); btns.append(b); }
    if (p.piece) { const b = el('button', 'small', `Its piece in MILLENNIUM: ${p.piece}`); b.onclick = () => this.h.open('millennium.html#piece=' + p.piece); btns.append(b); }
    box.append(btns);
    if (!quiet) this.draw();
  }

  words() {
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const out = [el('p', 'one-sum', boardWords(this.next))];
    for (const ring of Object.keys(RINGS)) {
      out.push(el('h5', 'one-ring', RINGS[ring].word));
      const ul = el('ul', 'one-list');
      for (const p of PARTS.filter((x) => x.ring === ring)) {
        const li = el('li');
        li.dataset.part = p.id;
        const dot = el('span', 'one-dot' + (STATUS[p.status].dash ? ' dash' : '')); dot.style.setProperty('--c', STATUS[p.status].color);
        const at = this.next.indexOf(p.id);
        li.append(dot, el('b', '', p.word), document.createTextNode(` · ${STATUS[p.status].word}${verOf(p) ? ' · ' + verOf(p) : ''}${at >= 0 ? ` · ★ joins next (#${at + 1})` : ''}`));
        if (p.next) li.append(el('div', 'one-next', 'Next: ' + p.next));
        li.onclick = () => { this.pick(p.id); this.cv.scrollIntoView({ block: 'nearest' }); };
        ul.append(li);
      }
      out.push(ul);
    }
    this.list.replaceChildren(...out);
  }

  draw() {
    if (!this.w) return;
    if (Math.min(2, globalThis.devicePixelRatio || 1) !== this.dpr) { this.size(); return; }   // 6.6.2: the scale changed: sharp again (size draws)
    const ctx = this.ctx, L = this.lay, now = performance.now(), calm = this.h.calm();
    const cs = getComputedStyle(document.body);
    const ink = cs.getPropertyValue('--cf-ink').trim() || '#e8eef6', ink2 = cs.getPropertyValue('--cf-ink-2').trim() || '#9aa4b2';
    ctx.clearRect(0, 0, this.w, this.hh);
    // the rings and their names
    ctx.lineWidth = 1;
    for (const ring of Object.keys(RINGS)) {
      ctx.strokeStyle = 'rgba(150,170,200,0.16)'; ctx.setLineDash([2, 5]);
      ctx.beginPath(); ctx.ellipse(L.cx, L.cy, L.rx * L.k[ring], L.ry * L.k[ring], 0, 0, TAU); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.font = FONT_RING; ctx.fillStyle = ink2; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const ring of Object.keys(L.rings)) ctx.fillText(L.rings[ring].text, L.rings[ring].x, L.rings[ring].y);
    const lit = {};
    for (const b of this.blinks) lit[b.id] = Math.max(lit[b.id] || 0, 1 - (now - b.t0) / BLINK_MS);
    // a thread from Spider to each part: lit while that part really talks
    for (const p of PARTS) {
      const q = L.pos[p.id], s = STATUS[p.status], k = lit[p.id] || 0;
      ctx.strokeStyle = hexA(s.color, k ? 0.5 + 0.5 * k : (p.id === this.sel ? 0.7 : 0.28));
      ctx.lineWidth = k ? 2.4 : (p.status === 'separate' ? 0.8 : 1.2);
      ctx.setLineDash(s.dash ? [3, 4] : []);
      ctx.beginPath(); ctx.moveTo(L.cx, L.cy); ctx.lineTo(q.x, q.y); ctx.stroke();
      if (k && !calm) {                                   // a bead from the part to Spider: it sent or answered
        const f = 1 - k;
        ctx.setLineDash([]); ctx.fillStyle = s.color;
        ctx.beginPath(); ctx.arc(q.x + (L.cx - q.x) * f, q.y + (L.cy - q.y) * f, 3.2, 0, TAU); ctx.fill();
      }
    }
    ctx.setLineDash([]);
    // Spider in the middle
    drawSpider(ctx, L.cx, L.cy, Math.max(26, L.R * 0.26), { color: '#ffcf5a', eye: '#ffd43b', kind: this.blinks.length && !calm ? 'work' : 'still', t: now / 1000 });
    // the parts
    for (const p of PARTS) {
      const q = L.pos[p.id], s = STATUS[p.status], k = lit[p.id] || 0, r = q.r;
      if (k) { ctx.fillStyle = hexA(s.color, 0.25 * k); ctx.beginPath(); ctx.arc(q.x, q.y, r + 8 * (calm ? 0.6 : k), 0, TAU); ctx.fill(); }
      ctx.fillStyle = s.dash ? hexA(s.color, 0.25) : s.color;
      ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill();
      if (s.dash) { ctx.strokeStyle = s.color; ctx.lineWidth = 1.4; ctx.setLineDash([2, 2]); ctx.stroke(); ctx.setLineDash([]); }
      if (p.id === this.sel || p.id === this.hover) { ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(q.x, q.y, r + 3, 0, TAU); ctx.stroke(); }
      // its name, where the layout found room (whole name outward when it can)
      const lb = L.labels[p.id], near = p.id === this.sel || p.id === this.hover;
      if (!lb.crowded || near) {
        ctx.font = this.fontName || FONT_NAME; ctx.textAlign = lb.align; ctx.textBaseline = lb.base;
        if (lb.crowded) { ctx.fillStyle = 'rgba(8,12,24,0.88)'; ctx.fillRect(lb.box.x - 3, lb.box.y - 1, lb.box.w + 6, lb.box.h + 2); }
        ctx.fillStyle = near ? ink : ink2;
        ctx.fillText(lb.text, lb.x, lb.y);
      }
      const at = this.next.indexOf(p.id);
      if (at >= 0) {                                   // the owner's order of assembly: a gold star and its place
        ctx.font = '700 9px system-ui, sans-serif'; ctx.fillStyle = '#ffd166'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(`★${at + 1}`, q.x + (lb.base === 'bottom' && lb.align === 'center' ? r + 9 : 0), q.y + (lb.base === 'bottom' && lb.align === 'center' ? 0 : -r - 7));
      }
    }
    this.drawn++;
  }

  state() {
    const now = performance.now();
    const at = {};
    for (const id of PART_IDS) at[id] = { x: Math.round(this.lay.pos[id].x), y: Math.round(this.lay.pos[id].y) };
    return { sel: this.sel, next: this.next.slice(), heard: JSON.parse(JSON.stringify(this.heard)), drawn: this.drawn,
      blinking: [...new Set(this.blinks.filter((b) => now - b.t0 < BLINK_MS).map((b) => b.id))], words: boardWords(this.next), parts: PARTS.length, at };
  }
}
