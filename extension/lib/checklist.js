// checklist.js -- 6.6.1: the owner checklist P00-P16 (the owner's priority review of Dec 19, "D19"), each
// requirement filled from evidence and never typed in: the MILLENNIUM pieces that prove it (their colours in one
// environment) and the owner's ideas behind it that still stand (from IDEAS.md, made into proof-data.js by
// tools/make_lego.py). A status is earned:
//   VERIFIED        every piece passed its latest test in this environment, and no idea of it is left open
//   PARTIAL         some of it is proved here, some is not yet
//   MISSING         nothing of it is in Spider yet
//   BLOCKED         a piece's latest test failed here, or what is left can only be proved on your HP or needs you
//   NOT APPLICABLE  only when you say so (kept on this PC; press again to count it)

import { IDEAS, OWNER, HPRUNS, SOURCES, TOTALS } from './proof-data.js';
import { byId } from './blocks.js';
import { checksFor } from './checks.js';

export const REQS = [
  { id: 'P00', title: 'Layered Language Intelligence', what: 'Understands what you mean before acting: the plausible readings, and one question only when the action would change.',
    pieces: ['AG-PLAN', 'AI-OWN', 'UI-ROUTE'] },
  { id: 'P01', title: 'Visible Spider and animation', what: 'A spider you can see working: on the page, on the web it reads and in every move, driven by real events only.',
    pieces: ['UI-CRAWL', 'UI-MOVES', 'UI-WEB', 'UI-LOOK'] },
  { id: 'P02', title: 'Performance and intelligent waiting', what: 'Fast, and waits only as long as a page or an AI really needs.',
    pieces: ['FAST-SETTLE', 'FAST-QUICK', 'FAST-PLAN', 'FAST-PLANDONE', 'FAST-EXPECT', 'FAST-FINISH'] },
  { id: 'P03', title: 'Thought/status bubble', what: 'What Spider is doing, what it waits for and why: facts, never invented thoughts.',
    pieces: ['AG-MISSION', 'UI-WHY', 'UI-STEPS', 'UI-DOHERE'] },
  { id: 'P04', title: 'One Spider, synchronized interfaces', what: 'One Spider across the panel, SPHERE, the desktop note, the phone and Mission Control.',
    pieces: ['UI-ONE', 'DK-NOTE', 'DK-CONFIG', 'UI-SPHERE', 'UI-TRAIL', 'RC-LIVE'] },
  { id: 'P05', title: 'Owner hover tab and voice input', what: 'Your own tab within reach, and voice input that never pretends to listen.',
    pieces: ['UI-BAY', 'DK-NOTE'] },
  { id: 'P06', title: 'Always receptive, multitasking and command batching', what: 'Takes new work while busy: several tasks at once, each with its own spider, from here or from afar.',
    pieces: ['AG-SWARM', 'AG-READERS', 'UI-WALL', 'RC-REMOTE'] },
  { id: 'P07', title: 'Contextual gear shortcuts and intuitive UI', what: 'Controls where you need them: plain errors that name their setting, and layers of detail with a way down.',
    pieces: ['UI-EVIDENCE', 'UI-WHY', 'UI-CHAIN', 'UI-LOOK', 'DBG-PAGE'] },
  { id: 'P08', title: 'Live settings and user-editable links', what: 'Every setting live, with a switch, a preset, your own site lists and a written record of each change.',
    pieces: ['SET-CENTER', 'SET-POLICY', 'SET-CONFIRM', 'SET-LEDGER', 'SET-PRESET', 'SET-SITES', 'SEC-SWITCH'] },
  { id: 'P09', title: 'Brain Manager / extensible brains', what: 'Choose a brain, add a brain: your web AIs, Spider\'s own and an AI program on this PC, with failover.',
    pieces: ['AI-CHAT', 'AI-SITES', 'AI-FAILOVER', 'AI-OWN', 'AI-LOCAL', 'AI-CROSSCHECK'] },
  { id: 'P10', title: 'Real-time intelligence / reflex path', what: 'Reacts quickly: a reflex for what needs no AI, and watchers instead of polling.',
    pieces: ['SCH-WATCH', 'FAST-SETTLE', 'FAST-FINISH', 'SKL-REPLAY'] },
  { id: 'P11', title: 'Always-On Engine', what: 'Keeps working without babysitting: loops, schedules, recovery after a stop, and word when something needs you.',
    pieces: ['LOOP-BOBA', 'LOOP-REAL', 'SCH-RUN', 'SCH-SITE', 'AG-RECOVER', 'NOTE-SEND'] },
  { id: 'P12', title: 'Prior-project merge and integration audit', what: 'The projects that belong together, each marked integrated, separate or missing, with its evidence.',
    pieces: ['UI-ONE', 'PY-HELPER', 'DK-NOTE', 'DK-V3', 'SK-PYCOMPAT'] },
  { id: 'P13', title: 'Built-in update workflow and updater regression', what: 'Updates without breaking working software, and always knows which build is loaded.',
    pieces: ['UPD-APPLY', 'DBG-WHOAMI'] },
  { id: 'P14', title: 'Min-Max Intelligence', what: 'The most result for the least: reuse before asking an AI, and light on a 4 GB HP.',
    pieces: ['AI-OWN', 'TL-REUSE', 'SKL-REPLAY', 'FAST-FINISH', 'AI-LOCAL'] },
  { id: 'P15', title: 'Reliability evidence and owner acceptance', what: 'Proof it holds when things go wrong: failover, time limits, recovery and true outcomes.',
    pieces: ['AG-VERIFY', 'AI-FAILOVER', 'AI-SAW', 'AG-RECOVER', 'PY-TIMEOUT', 'UI-MILL'] },
  { id: 'P16', title: 'Evidence checklist', what: 'Proof you can inspect: each requirement\'s status, its dated test and where its code is.',
    pieces: ['UI-MILL', 'UI-EVIDENCE', 'SK-CHAIN', 'SK-TAMPER', 'UI-SOURCE', 'UI-AGAIN', 'UI-PROOF'] },
];

export const STATUSES = ['VERIFIED', 'PARTIAL', 'MISSING', 'BLOCKED', 'NOT APPLICABLE'];
export const STATUS_MEANS = {
  VERIFIED: 'every piece passed its latest test in this environment, and no idea of it is left open',
  PARTIAL: 'some of it is proved here, some is not yet',
  MISSING: 'nothing of it is in Spider yet',
  BLOCKED: 'a piece failed its latest test here, or what is left can only be proved on your HP or needs you',
  'NOT APPLICABLE': 'only when you say so',
};
export const STATE_WORDS = { done: 'in Spider', partial: 'partly there', planned: 'planned', hp: 'only your HP can prove the rest', owner: 'needs you first' };
export const SOURCE_D19 = SOURCES.D19 || 'the owner\'s priority review of Dec 19';
export { IDEAS, HPRUNS, SOURCES, TOTALS };

// "6.7" < "7.0" < "7.x" < "8.5"; an idea with no version comes last
function verRank(v) {
  if (!v) return 99;
  const [a, b] = String(v).split('.');
  return Number(a) + (b === 'x' ? 0.95 : Number('0.' + (b || '0')) * 0.9);
}

export function ideasOf(id) { return (OWNER[id] || []).map((n) => IDEAS[n]).filter(Boolean); }

// when an open idea is planned: a planned one's version; a partly-done one's rest (6.6.1: not the version that did a part)
export const planOf = (x) => (x.s === 'partial' ? x.r || '' : x.s === 'planned' ? x.v || '' : '');

// the next idea to build: the soonest planned version, then the lowest number
export function nextIdea(open) {
  const todo = open.filter((x) => x.s === 'planned' || x.s === 'partial');
  return todo.slice().sort((a, b) => verRank(planOf(a)) - verRank(planOf(b)) || a.n - b.n)[0] || null;
}

const few = (list, n = 3) => list.length <= n ? list.join(', ') : `${list.slice(0, n).join(', ')} and ${list.length - n} more`;

// One requirement in one environment. bd: status.js board(); na: { P05: true } (your "not applicable")
export function judge(req, bd, na = {}, ideas = ideasOf(req.id)) {
  const pieces = req.pieces.map((id) => {
    const b = byId[id] || {}, s = (bd && bd[id]) || { color: 'GRAY', why: 'not on the board' };
    const rec = s.rec || null;
    return { id, name: b.name || id, color: s.color, why: s.why || '', at: rec ? rec.at : '', version: rec ? rec.version : '',
      test: rec ? rec.test : '', shipped: !!(rec && rec.shipped), checks: checksFor(id) };
  });
  const open = ideas.filter((x) => x.s !== 'done'), done = ideas.filter((x) => x.s === 'done');
  const green = pieces.filter((p) => p.color === 'GREEN'), red = pieces.filter((p) => p.color === 'RED');
  const built = pieces.filter((p) => p.color !== 'GRAY');
  const hp = open.filter((x) => x.s === 'hp'), you = open.filter((x) => x.s === 'owner');
  const next = nextIdea(open);
  const newest = pieces.filter((p) => p.at).sort((a, b) => String(a.at).localeCompare(String(b.at))).pop() || null;
  const out = { id: req.id, title: req.title, what: req.what, pieces, ideas, open, done, next, hp, you,
    proved: green.length, of: pieces.length, at: newest ? newest.at : '', atVersion: newest ? newest.version : '' };
  const plan = next ? planOf(next) : '';
  const nextWords = next ? ` Next: idea ${next.n}, ${next.t.replace(/\.$/, '')}${plan ? ` (${next.s === 'partial' ? 'the rest ' : ''}planned for ${plan})` : ''}.` : '';
  if (na[req.id]) return Object.assign(out, { status: 'NOT APPLICABLE', why: 'You marked it not applicable (kept on this PC). Press "Count it" to count it again.' });
  if (red.length) {
    return Object.assign(out, { status: 'BLOCKED', why: `${red.map((p) => p.id).join(', ')} failed ${red.length === 1 ? 'its' : 'their'} latest test here: ${red[0].why}`.replace(/\s+$/, '') });
  }
  if (!built.length && !done.length) {
    return Object.assign(out, { status: 'MISSING', why: `Nothing of it is in Spider yet: ${open.length} idea${open.length === 1 ? '' : 's'} planned.${nextWords}` });
  }
  const allGreen = green.length === pieces.length;
  if (allGreen && !open.length) {
    return Object.assign(out, { status: 'VERIFIED', why: `Every piece passed its latest test here (${pieces.length} of ${pieces.length}), and all ${ideas.length} of its ideas are in Spider.` });
  }
  if (allGreen && open.length === hp.length + you.length) {
    const bits = [];
    if (hp.length) bits.push(`your HP (idea${hp.length === 1 ? '' : 's'} ${few(hp.map((x) => x.n))})`);
    if (you.length) bits.push(`you first (idea${you.length === 1 ? '' : 's'} ${few(you.map((x) => x.n))})`);
    return Object.assign(out, { status: 'BLOCKED', why: `Proved here, every piece; what is left needs ${bits.join(' and ')}.` });
  }
  // a yellow piece either passed on an older Spider (prove it again on this one) or was never tested here
  const older = pieces.filter((p) => p.color === 'YELLOW' && p.version && /^last tested on Spider /.test(p.why));
  const olderV = [...new Set(older.map((p) => p.version))];
  const notHere = pieces.filter((p) => p.color === 'YELLOW' && !older.includes(p)).map((p) => p.id), notBuilt = pieces.filter((p) => p.color === 'GRAY').map((p) => p.id);
  const bits = [`${green.length} of ${pieces.length} pieces proved here`];
  if (older.length) bits.push(`${few(older.map((p) => p.id))} last tested on Spider ${olderV.join(' and ')}`);
  if (notHere.length) bits.push(`${few(notHere)} not proved here yet`);
  if (notBuilt.length) bits.push(`${few(notBuilt)} not built`);
  bits.push(`${done.length} of ${ideas.length} ideas in Spider`);
  return Object.assign(out, { status: 'PARTIAL', why: bits.join('; ') + '.' + nextWords });
}

export function checklist(bd, na = {}) { return REQS.map((r) => judge(r, bd, na)); }

export function tally(list) {
  const c = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const r of list) c[r.status]++;
  return c;
}

// "Every check's last proof in each environment": [{ id, name, kind, blocks, by: { envId: record|null } }]
// Results shipped before 6.6.1 hold one "lab suite" record per piece (everything that covers it, together): with no
// record of the check itself, those of its pieces stand in, marked suite.
export function lastProofs(tests, envs) {
  return tests.map((t) => {
    const by = {};
    for (const e of envs) {
      let best = null;
      const suite = {};
      for (const r of e.records || []) {
        if (!t.blocks.includes(r.block)) continue;
        if (r.test === 'lab suite') { if (!suite[r.block] || String(r.at) >= String(suite[r.block].at)) suite[r.block] = r; continue; }
        if (r.test !== t.id) continue;
        if (!best || String(r.at) >= String(best.at)) best = r;
      }
      if (!best && t.blocks.every((b) => suite[b])) {
        const rs = t.blocks.map((b) => suite[b]);
        const pass = rs.some((r) => r.pass === false) ? false : rs.every((r) => r.pass === true) ? true : null;
        best = Object.assign({}, rs[0], { pass, suite: true, detail: rs.map((r) => `${r.block}: ${r.detail}`).join(' | ') });
      }
      by[e.env.id] = best;
    }
    return { id: t.id, name: t.name, kind: t.kind, blocks: t.blocks, by };
  });
}

// The HP test sheet's build lines, filled from Who am I (report) and this browser: [label, value]
export function buildLines(report, now = new Date()) {
  const r = report || {}, sp = r.spider || {}, h = r.helper || {}, f = r.files;
  const mine = ((r.profile && r.profile.found) || []).find((x) => x.me);
  const files = !f ? 'not checked' : f.noList ? 'no file list (FILES.json missing)' : `${f.same} of ${f.count} files as shipped` + (f.differ.length + f.missing.length ? `; ${f.differ.length} differ, ${f.missing.length} missing` : '');
  const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return [
    ['Spider', sp.manifest ? `${sp.manifest}${sp.list && sp.list !== sp.manifest ? ` (its file list says ${sp.list})` : ''}` : '?'],
    ['Helper', h.state === 'ready' ? `${h.version || '?'}${r.list && r.list.helper && h.version && r.list.helper !== h.version ? ` (Spider shipped with ${r.list.helper})` : ''}` : 'not read (open the Spider panel)'],
    ['Extension ID', sp.id || '?'],
    ['Files', files],
    ['Loaded from', mine ? `${mine.path} (${mine.loaded || 'loaded'})` : 'not read'],
    ['Profile folder', mine ? mine.profile : 'not read'],
    ['Browser', sp.chrome || '?'],
    ['Date', day(now)],
  ];
}

// The fields every HP trial gets on the sheet (the owner's sign-off sheet, D22 section 6), and its verdicts
export const SHEET_FIELDS = ['Job', 'Date', 'Build', 'Helper', 'Profile', 'Operator', 'Wanted', 'Observed', 'Missing evidence', 'Next test'];
export const VERDICTS = ['PASS', 'FAIL', 'INCONCLUSIVE'];
export function hpRuns() { return HPRUNS.map((n) => IDEAS[n]).filter(Boolean); }
