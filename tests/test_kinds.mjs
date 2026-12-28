// 6.6.2 "Everything connected": SPHERE's kinds of thing and of connection (lib/kinds.js), and the map lib/graph.js
// makes from real records with them: every link has a kind and reads both ways, says why, and the owner's
// applications, checklist, documents and repositories join in.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const KD = await import(path.join(ROOT, 'extension/lib/kinds.js'));
const { buildGraph, repoName, docsOf } = await import(path.join(ROOT, 'extension/lib/graph.js'));
const { board } = await import(path.join(ROOT, 'extension/lib/status.js'));
const { BLOCKS } = await import(path.join(ROOT, 'extension/lib/blocks.js'));
const CL = await import(path.join(ROOT, 'extension/lib/checklist.js'));
const OS = await import(path.join(ROOT, 'extension/lib/one-spider.js'));
const PD = await import(path.join(ROOT, 'extension/lib/proof-data.js'));

const at = (s) => `2026-12-28T10:00:${String(s).padStart(2, '0')}-05:00`;
const line = (seq, summary, kind = 'INTENT') => ({ seq, timestamp: at(seq), actor: 'SPIDER', kind, summary });
// a small but whole day of records: a work loop whose run used a skill, a task that ran Python, a schedule
const ENTRIES = [
  line(1, 'LOOP L-0001 START project=Caveman Focus runs<=3'),
  line(2, 'LOOP L-0001 RUN 1 TASK :: Find the price'),
  line(3, 'TASK T-0001 START mode=do brain=chatgpt loop=L-0001 run=1 project=Caveman_Focus :: Find the price'),
  line(4, 'TASK T-0001 START PAGE https://shop.example.com/a'),
  line(5, 'STEP T-0001#1 SKILL used price-reader', 'RESULT'),
  line(6, 'STEP T-0001#2 PYTHON R-0001 name=add exit=0 check=passed', 'RESULT'),
  line(7, 'TASK T-0001 DONE :: $19'),
  line(8, 'LOOP L-0001 END :: done'),
  line(9, 'TASK T-0002 START mode=do brain=chatgpt sched=S-001 :: Watch the page'),
  line(10, 'STEP T-0002#1 SKILL used price-reader', 'RESULT'),
  line(11, 'TASK T-0002 ASK :: Which size?'),
  line(12, 'TASK T-0003 START mode=do brain=chatgpt :: Learn a recipe'),
  line(13, 'TASK T-0003 DONE :: learned'),
];
const TOOLS = { 'csv-count': { key: 'csv-count', name: 'csv-count', source: 'https://github.com/acme/csv-tools/tree/main/count', type: 'python', missions: ['T-0001'], requirements: { python: ['csv'] } } };
const SKILLS = {
  'price-reader': { key: 'price-reader', name: 'price reader', kind: 'found', source: 'https://github.com/acme/skills/blob/main/price/SKILL.md', wins: 2 },
  'learned-recipe': { key: 'learned-recipe', name: 'learned recipe', kind: 'learned', source: 'learned:T-0003', recipe: { host: 'shop.example.com', steps: [] } },
};
const SCHEDULES = [{ id: 'S-001', name: 'Watch the price', kind: 'watch', url: 'https://shop.example.com/a', enabled: true, when: { every: 60 } }];
const SCRIPTS = [{ name: 'add', purpose: 'add numbers', passes: 1 }];
const RUNS = [{ run: 'R-0001', name: 'add', exit_code: 0, passed: true, from_script: 'add', task: 'T-0001' }];
const BOARD = board([]);
function graph(extra = {}) {
  return buildGraph(Object.assign({
    entries: ENTRIES, tools: TOOLS, skills: SKILLS, schedules: SCHEDULES, scripts: SCRIPTS, runs: RUNS, settings: { project: 'Caveman Focus', ais: ['chatgpt'] },
    board: BOARD, envs: [{ env: { id: 'pc', label: 'this PC', hostname: 'pc' }, records: [{ at: at(1), pass: true }] }],
    live: { state: 'waiting', tid: 'T-0002', next: 'a card' }, current: { tid: 'T-0002' }, helper: { ready: false },
    aiChecks: { results: { chatgpt: { ready: false, label: 'ChatGPT', ai: 'chatgpt' } } }, update: { version: '9.9' },
    parts: OS.PARTS, reqs: CL.checklist(BOARD), docs: PD.SOURCES, docIdeas: PD.DOCIDEAS, ideas: PD.IDEAS, owner: PD.OWNER,
  }, extra));
}

test('SPHERE\'s kinds are the owner\'s eleven (SPHERE brief §4), each with its own symbol, and every node type has one', () => {
  assert.deepEqual(KD.OWNER_KINDS, ['project', 'mission', 'task', 'application', 'repository', 'skill', 'script', 'block', 'document', 'evidence', 'action']);
  const shapes = Object.values(KD.KINDS).map((k) => k.shape);
  assert.equal(new Set(shapes).size, shapes.length, 'no two kinds share a symbol');
  for (const s of shapes) assert.ok(KD.SHAPES.includes(s), s);
  for (const [k, v] of Object.entries(KD.KINDS)) assert.ok(v.word && v.means, k);
  const g = graph();
  for (const n of g.nodes) assert.ok(KD.kindOf(n), `${n.id} (${n.type}) has a kind`);
  for (const k of KD.OWNER_KINDS) assert.ok(g.nodes.some((n) => KD.kindOf(n) === k), `the map has a ${k}`);
});

test('the seven kinds of connection (SPHERE brief §4), and every link the map makes has one, from words SPHERE knows', () => {
  assert.deepEqual(KD.REL_KINDS, ['contains', 'belongs to', 'requires', 'produces', 'supports', 'depends on', 'blocks']);
  for (const [w, r] of Object.entries(KD.RELS)) assert.ok(r.word === w && r.back && r.means && r.tone && Array.isArray(r.dash), w);
  const g = graph({ showSelftests: true });
  for (const e of g.edges) {
    assert.ok(KD.REL_KINDS.includes(e.rel), `${e.a} ${e.kind} ${e.b}`);
    assert.ok(KD.knownWords(e.kind) || g.nodes.find((n) => n.id === e.a).type === 'hub', `SPHERE knows the words "${e.kind}" (${e.a} -> ${e.b})`);
    assert.ok(!e.guess, `no guessed kind: ${e.a} ${e.kind} ${e.b}`);
  }
  const used = new Set(g.edges.map((e) => e.rel));
  for (const r of KD.REL_KINDS) assert.ok(used.has(r), `a day of records uses "${r}"`);
  // words SPHERE has never seen are said as a guess, never dressed up as known
  assert.deepEqual(KD.relFor('glued to', 'task', 'site'), { rel: 'supports', flip: false, guess: true });
});

test('a connection reads both ways, and says why the two are linked', () => {
  const g = graph();
  const L = (id) => (g.nodes.find((n) => n.id === id) || { label: id }).label;
  const e = g.edges.find((x) => x.a === 'app:mc' && x.b === 'project:Caveman Focus');
  assert.equal(KD.relWord(e, 'app:mc'), 'belongs to');
  assert.equal(KD.relWord(e, 'project:Caveman Focus'), 'contains');
  const why = KD.whyWords(e, L);
  assert.equal(why[0], 'Mission Control belongs to Caveman Focus (one is part of the other).');
  assert.equal(why[1], 'The record calls it "part of Caveman Focus" (from Mission Control to Caveman Focus).');
  assert.match(why[2], /^One Spider, from your notes: Mission Control is a part of Caveman Focus \(talks to Spider\)\.$/);
  // "learned from" (skill -> task) reads as the task producing the skill
  const l = g.edges.find((x) => x.a === 'skill:learned-recipe' && x.b === 'task:T-0003');
  assert.equal(l.rel, 'produces');
  assert.equal(KD.relWord(l, 'task:T-0003'), 'produces');
  assert.equal(KD.relWord(l, 'skill:learned-recipe'), 'is produced by');
  // what needs you blocks what it is about
  const b = g.edges.find((x) => x.a === 'action:T-0002' && x.b === 'task:T-0002');
  assert.equal(KD.relWord(b, 'action:T-0002'), 'blocks');
  assert.match(KD.whyWords(b, L).join(' '), /Which size\?/);
});

test('a mission and a skill: the link says which run used it (the brief\'s "tap a connection between a mission and a skill")', () => {
  const g = graph();
  const e = g.edges.find((x) => x.a === 'loop:L-0001' && x.b === 'skill:price-reader');
  assert.ok(e, 'the work loop is linked to the skill its run used');
  assert.equal(e.rel, 'requires');
  assert.equal(e.why, 'Run 1 of L-0001 (T-0001) used it: a step says SKILL used price-reader.');
  const s = g.edges.find((x) => x.a === 'sched:S-001' && x.b === 'skill:price-reader');
  assert.ok(s && /T-0002, started by S-001, used it/.test(s.why), 'and the schedule whose task used it');
  assert.equal(KD.kindOf(g.nodes.find((n) => n.id === 'loop:L-0001')), 'mission');
  assert.equal(KD.kindOf(g.nodes.find((n) => n.id === 'sched:S-001')), 'mission');
});

test('Caveman Focus holds its applications (One Spider\'s 23 parts) and Spider holds its abilities', () => {
  const g = graph();
  const cf = g.edges.filter((e) => e.b === 'project:Caveman Focus' && e.kind === 'part of Caveman Focus');
  assert.equal(cf.length, OS.PARTS.length);
  assert.ok(cf.some((e) => e.a === 'hub:silk') && cf.some((e) => e.a === 'hub:millennium'), 'Silk and MILLENNIUM are the parts of Spider already drawn');
  assert.equal(g.nodes.filter((n) => n.type === 'application').length, OS.PARTS.length - 2);
  const apart = g.nodes.filter((n) => n.type === 'application' && n.data.part.ring === 'apart');
  assert.ok(apart.length && apart.every((n) => n.dashed), 'a part not joined yet is drawn dashed');
  assert.ok(g.edges.some((e) => e.a === 'spider' && e.b === 'app:desknote' && e.kind === 'in Spider'));
  assert.ok(g.edges.some((e) => e.a === 'app:phone' && e.b === 'spider' && e.kind === 'talks to Spider'));
  assert.ok(g.edges.some((e) => e.a === 'hub:python' && e.b === 'app:helper' && e.rel === 'requires'));
  const abilities = g.edges.filter((e) => e.a === 'spider' && e.kind === 'part of Spider').map((e) => e.b);
  assert.equal(abilities.length, 10);
});

test('your checklist and your documents: D19 lists P00-P16, each needs its pieces, ideas come from documents', () => {
  const g = graph();
  const reqs = g.nodes.filter((n) => n.type === 'requirement');
  assert.deepEqual(reqs.map((n) => n.id), CL.REQS.map((r) => 'req:' + r.id));
  assert.equal(g.edges.filter((e) => e.a === 'doc:D19' && e.kind === 'lists').length, 17);
  for (const q of CL.REQS) {
    const groups = new Set(q.pieces.map((p) => BLOCKS.find((b) => b.id === p).group));
    const got = g.edges.filter((e) => e.a === 'req:' + q.id && e.kind === 'needs pieces').map((e) => e.b);
    assert.deepEqual(new Set(got), new Set([...groups].map((x) => 'group:' + x)), q.id);
  }
  const docs = g.nodes.filter((n) => n.type === 'document');
  assert.equal(docs.length, Object.keys(PD.SOURCES).length);
  for (const d of docs) assert.ok(g.edges.some((e) => e.a === d.id && e.b === 'spider' && e.kind === 'ideas for Spider'), d.id);
  const all = Object.values(PD.DOCIDEAS).reduce((m, k) => m + Object.values(k).reduce((a, b) => a + b, 0), 0);
  assert.ok(all >= Object.values(PD.TOTALS).reduce((a, b) => a + b, 0), 'every idea in IDEAS.md names a document');
  const from = g.edges.find((e) => e.a === 'doc:DM' && e.b === 'req:P01');
  assert.equal(from && from.why, 'Ideas 314, 319 of P01 come from it.', 'two ideas of P01 came from the owner\'s own messages');
  assert.equal(from.rel, 'supports');
});

test('repositories: from tools\' and skills\' sources, kept on GitHub', () => {
  const g = graph();
  assert.ok(g.nodes.some((n) => n.id === 'repo:acme/csv-tools' && n.type === 'repository'));
  assert.ok(g.edges.some((e) => e.a === 'tool:csv-count' && e.b === 'repo:acme/csv-tools' && e.rel === 'belongs to'));
  assert.ok(g.edges.some((e) => e.a === 'skill:price-reader' && e.b === 'repo:acme/skills'));
  assert.ok(g.edges.some((e) => e.a === 'repo:acme/csv-tools' && e.b === 'site:github.com' && e.kind === 'kept on'));
  assert.equal(repoName('https://github.com/a-b/c.d/tree/main/x'), 'a-b/c.d');
  assert.equal(repoName('https://github.com/acme/tool.git'), 'acme/tool');
  assert.equal(repoName('https://github.com/search?q=x'), '');
  assert.equal(repoName('https://github.com/topics/python'), '');
  assert.equal(repoName('https://gitlab.com/a/b'), '');
});

test('the documents an idea names, including Spider\'s own releases', () => {
  const codes = Object.keys(PD.SOURCES);
  assert.deepEqual(docsOf('D19 P03, D22 P03', codes), ['D19', 'D22']);
  assert.deepEqual(docsOf('SSM §3, RH, FG', codes), ['SSM', 'RH', 'FG']);
  assert.deepEqual(docsOf('C631, D19 P05', codes), ['D19', 'C631']);
  assert.deepEqual(docsOf('6.5 plan (earlier)', codes), ['6.x, Rev L']);
  assert.deepEqual(docsOf('Rev L', codes), ['6.x, Rev L']);
  assert.deepEqual(docsOf('nothing known', codes), []);
});

test('"Show me everything connected to Caveman Focus": only a name SPHERE has, else a task as before', () => {
  const names = ['Spider', 'Caveman Focus', 'Python', 'Mission Control', 'P04', 'D19'];
  const yes = { 'Show me everything connected to Caveman Focus': 'Caveman Focus', 'show me everything connected to caveman focus.': 'Caveman Focus',
    'Spider, show me everything that is connected to Mission Control?': 'Mission Control', 'what is connected to python': 'Python',
    'everything related to P04': 'P04', 'show me all linked to D19 in SPHERE': 'D19', 'Show me everything connected to the Caveman Focus': 'Caveman Focus' };
  for (const [t, want] of Object.entries(yes)) assert.equal(KD.connectedAsk(t, names), want, t);
  for (const t of ['show me everything related to dinosaurs', 'Find everything connected to Caveman Focus on example.com', 'connected to https://x.com',
    'Go to example.com and show me everything connected to Python\nthen stop', 'show me the price of the blue widget', '']) {
    assert.equal(KD.connectedAsk(t, names), '', t);
  }
  assert.equal(KD.looksConnected('show me everything related to dinosaurs'), true, 'the shape alone is cheap to check; the names decide');
});

test('finding a thing by name: an exact name first, Spider\'s own kinds before records', () => {
  const g = graph();
  assert.equal(KD.findNode(g.nodes, 'Caveman Focus').id, 'project:Caveman Focus');
  assert.equal(KD.findNode(g.nodes, 'spider').id, 'spider');
  assert.equal(KD.findNode(g.nodes, 'Mission Control').id, 'app:mc');
  assert.equal(KD.findNode(g.nodes, 'P04').id, 'req:P04');
  assert.equal(KD.findNode(g.nodes, 'D19').id, 'doc:D19');
  assert.equal(KD.findNode(g.nodes, 'MILLENNIUM').id, 'hub:millennium');
  assert.equal(KD.findNode(g.nodes, 'no such thing'), null);
});

test('every symbol draws on a canvas, and stays in its box', () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (o, k) => (k in o ? o[k] : (...a) => { calls.push([k, a]); }),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  for (const k of Object.keys(KD.KINDS)) {
    calls.length = 0;
    KD.drawKind(ctx, k, 50, 50, 10, '#fff', '#000');
    assert.ok(calls.some(([f]) => f === 'fill' || f === 'stroke'), `${k} draws something`);
    for (const [f, a] of calls) {
      if (!['moveTo', 'lineTo', 'arc', 'ellipse', 'fillRect', 'quadraticCurveTo'].includes(f)) continue;
      const pts = f === 'quadraticCurveTo' ? [a.slice(0, 2), a.slice(2, 4)] : [a.slice(0, 2)];
      for (const [x, y] of pts) assert.ok(Math.abs(x - 50) <= 12 && Math.abs(y - 50) <= 12, `${k}: ${f} at ${x},${y}`);
    }
  }
});

test('One Spider: the helper\'s version comes from the file list Spider shipped with, never typed in', () => {
  const helper = OS.partOf('helper');
  assert.equal(helper.ver, 'ships with each Spider');
  assert.doesNotMatch(OS.partLines(helper, null)[0][1], /\d\.\d\.\d/, 'no version typed in');
  OS.setFacts({ helper: '3.3.0', spider: '6.6.2' });
  assert.equal(OS.verOf(helper), 'ships with each Spider (3.3.0 with Spider 6.6.2)');
  assert.match(OS.partLines(helper, null)[0][1], /· ships with each Spider \(3\.3\.0 with Spider 6\.6\.2\)$/);
  assert.equal(OS.verOf(OS.partOf('desknote')), 'the note, 1.2.3', 'the other parts keep their words');
});
