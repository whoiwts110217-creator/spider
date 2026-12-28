// graph.js -- builds SPHERE's map from Spider's real records: the silk ledger
// (tasks, loops, steps, sites, AIs, Python runs), the helper's scripts and
// runs, tool records, MILLENNIUM evidence and the live state. Nothing here is
// invented: every node points to a record, and SPHERE shows that record.
// 6.6.2: also the applications of Caveman Focus (One Spider's parts), the owner's checklist P00-P16, the owner's
// documents and the code repositories tools and skills came from; every link gets its kind (lib/kinds.js:
// contains, requires, produces, supports, depends on, blocks, belongs to) and, where the record says more, why.

import { GROUPS, BLOCKS } from './blocks.js';
import { relFor } from './kinds.js';

const END = /^(DONE|STOPPED|FAILED|LIMIT|ASK|INTERRUPTED)\b/;
const hostOf = (u) => { try { const h = new URL(u).host; return h || ''; } catch (e) { return ''; } };
const URL_RE = /https?:\/\/[^\s)"'<>]+/g;
// "owner/name" of a GitHub repository address ('' for any other address, and for GitHub's own pages)
export function repoName(u) {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/#?].*)?$/i.exec(String(u || '').trim());
  return m && !/^(?:search|orgs|topics|settings|marketplace|features|about|login|apps|sponsors|explore|notifications)$/i.test(m[1]) ? `${m[1]}/${m[2]}` : '';
}
// the documents an idea's source names (codes of IDEAS.md's table; "6.4", "Rev L": Spider's own releases)
export function docsOf(src, codes) {
  const s = String(src || '');
  const esc = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hit = codes.filter((c) => new RegExp('(?:^|[\\s,(])' + esc(c) + '(?=$|[\\s,);\u00a7])').test(s));
  const own = codes.find((c) => /^6\.x/.test(c));
  return hit.length ? hit : own && /^(?:\d+\.\d|Rev L)/.test(s) ? [own] : [];
}

export function parseSilk(entries) {
  const tasks = new Map(), loops = new Map();
  let cur = null;
  for (const e of entries) {
    const s = e.summary;
    let m = /^TASK (T-\d+) START mode=(\S+)(.*?) :: (.*)$/.exec(s);
    if (m) {
      const kv = Object.fromEntries([...m[3].matchAll(/(\w+)=(\S+)/g)].map((x) => [x[1], x[2]]));
      cur = { id: m[1], mode: m[2], brain: kv.brain || '', loop: kv.loop || '', run: kv.run || '', from: kv.from || '', resumes: kv.resumes || '',
        selftest: kv.selftest === '1', sched: kv.sched || '', project: (kv.project || '').replace(/_/g, ' '), text: m[4], status: 'RUNNING', note: '',
        start: e.timestamp, end: '', steps: [], sites: new Set(), ais: new Set(kv.brain && kv.brain !== '-' ? [kv.brain] : []), runs: [], tools: new Set(), seq: e.seq };
      tasks.set(cur.id, cur);
      continue;
    }
    m = /^TASK (T-\d+) (DONE|STOPPED|FAILED|LIMIT|ASK|INTERRUPTED)\b(?: :: )?(.*)$/.exec(s);
    if (m && tasks.has(m[1])) {
      const t = tasks.get(m[1]);
      t.status = m[2]; t.note = m[3] || ''; t.end = e.timestamp;
      if (cur && cur.id === m[1]) cur = null;
      continue;
    }
    m = /^TASK (T-\d+) START PAGE (\S+)/.exec(s);
    if (m && tasks.has(m[1])) { const h = hostOf(m[2]); if (h) tasks.get(m[1]).sites.add(h); continue; }
    m = /^TASK (T-\d+) BRAIN now (\S+)/.exec(s);
    if (m && tasks.has(m[1])) { tasks.get(m[1]).ais.add(m[2]); continue; }
    m = /^STEP (T-\d+)#(\d+) (.*)$/.exec(s);
    if (m && tasks.has(m[1])) {
      const t = tasks.get(m[1]);
      t.steps.push({ n: +m[2], actor: e.actor, kind: e.kind, text: m[3], at: e.timestamp });
      if (e.kind === 'RESULT') {
        for (const u of m[3].match(URL_RE) || []) { const h = hostOf(u); if (h) t.sites.add(h); }
        const py = /^(?:FAILED: )?PYTHON (R-\d+) name=(\S+)(.*)$/.exec(m[3]);
        if (py) {
          const kv = Object.fromEntries([...py[3].matchAll(/(\w+)=(\S+)/g)].map((x) => [x[1], x[2]]));
          t.runs.push({ run: py[1], name: py[2], exit: kv.exit, check: kv.check, kept: kv.kept || '', tool: kv.tool || '' });
          if (kv.tool) t.tools.add(kv.tool);
        }
        const tl = /^TOOL (?:noted|updated|checked) (\S+)/.exec(m[3]);
        if (tl) t.tools.add(tl[1]);
      }
      continue;
    }
    m = /^SEND fp=\w+ ai=(\S+)/.exec(s);
    if (m && cur) { cur.ais.add(m[1]); continue; }
    m = /^LOOP (L-\d+) START project=(.*?) runs<=(\d+)/.exec(s);
    if (m) { loops.set(m[1], { id: m[1], project: m[2], runs: [], start: e.timestamp, end: '', endNote: '', status: 'RUNNING', max: +m[3] }); continue; }
    m = /^LOOP (L-\d+) RUN (\d+) (TASK|NO TASK)(.*)$/.exec(s);
    if (m && loops.has(m[1])) { loops.get(m[1]).runs.push({ n: +m[2], kind: m[3], text: m[4].replace(/^ :: /, '') }); continue; }
    m = /^LOOP (L-\d+) (END|INTERRUPTED)\b(?: :: )?(.*)$/.exec(s);
    if (m && loops.has(m[1])) { const l = loops.get(m[1]); l.end = e.timestamp; l.endNote = m[3] || ''; l.status = m[2] === 'END' ? 'ENDED' : 'INTERRUPTED'; continue; }
  }
  for (const t of tasks.values()) if (t.loop && loops.has(t.loop)) t.project = t.project || loops.get(t.loop).project;
  return { tasks: [...tasks.values()], loops: [...loops.values()] };
}

// The map. opts: { entries, tools, scripts, runs, settings, adapters, board (this PC), labBoard, envs, aiChecks, live, current, helper, showSelftests }
export function buildGraph(o) {
  const nodes = new Map(), edges = [], seen = new Set();
  const add = (id, type, label, data, extra) => { if (!nodes.has(id)) nodes.set(id, Object.assign({ id, type, label, data: data || {} }, extra || {})); return nodes.get(id); };
  const link = (a, b, kind, why) => {
    if (!nodes.has(a) || !nodes.has(b) || a === b || seen.has(a + '|' + b) || seen.has(b + '|' + a)) return;
    seen.add(a + '|' + b);
    const r = relFor(kind, nodes.get(a).type, nodes.get(b).type);
    edges.push(Object.assign({ a, b, kind, rel: r.rel, flip: r.flip }, r.guess ? { guess: true } : {}, why ? { why: String(why) } : {}));
  };
  const { tasks, loops } = parseSilk(o.entries || []);
  const project = (o.settings && o.settings.project) || 'Caveman Focus';

  add('spider', 'spider', 'SPIDER', { live: o.live || {} }, { hub: true });
  add('project:' + project, 'project', project, {}, { hub: true });
  link('spider', 'project:' + project, 'works on', 'It is the project in Settings (Boba chat and tasks are tagged with it).');
  const hubs = [['hub:browser', 'Browser'], ['hub:python', 'Python'], ['hub:desktop', 'Desktop'], ['hub:brains', 'AI brains'],
    ['hub:boba', 'Boba'], ['hub:tools', 'Tools'], ['hub:skills', 'Skills'], ['hub:schedules', 'Schedules'], ['hub:millennium', 'MILLENNIUM'], ['hub:silk', 'Silk ledger']];
  for (const [id, label] of hubs) { add(id, 'hub', label, {}, { hub: true }); link('spider', id, 'part of Spider'); }
  link('hub:boba', 'project:' + project, 'dispatches for');
  if (o.showSelftests) { add('selftests', 'hub', 'Self-tests', {}, { hub: true }); link('hub:millennium', 'selftests', 'proven by'); }

  // AIs
  const ais = new Set((o.settings && o.settings.ais) || []);
  for (const t of tasks) for (const a of t.ais) if (a !== '-' && a !== 'boba') ais.add(a);
  for (const a of ais) {
    if (!o.showSelftests && ['planner', 'alpha', 'beta', 'gamma', 'hang', 'locked'].includes(a) && !((o.settings && o.settings.ais) || []).includes(a)) continue;
    const ad = (o.adapters || {})[a] || {};
    add('ai:' + a, 'ai', ad.label || a, { name: a, url: ad.url || '' });
    link('hub:brains', 'ai:' + a, 'brain');
  }
  // loops and tasks (most recent first)
  const visibleTask = (t) => o.showSelftests || !t.selftest;
  const recentLoops = loops.filter((l) => o.showSelftests || l.project !== 'Self-test').slice(-20);
  for (const l of recentLoops) {
    add('project:' + l.project, 'project', l.project, {}, { hub: true });
    add('loop:' + l.id, 'loop', `${l.id} (${l.runs.length} runs)`, l, { status: l.status === 'RUNNING' ? 'active' : '' });
    link('spider', 'project:' + l.project, 'works on', `${l.id} worked for it (silk: LOOP ${l.id} START project=${l.project}).`);
    link('project:' + l.project, 'loop:' + l.id, 'work loop', `Silk: LOOP ${l.id} START project=${l.project}.`);
    link('hub:boba', 'loop:' + l.id, 'dispatched', `Boba dispatched ${l.runs.length} run${l.runs.length === 1 ? '' : 's'} (up to ${l.max}).`);
  }
  const shown = tasks.filter(visibleTask).slice(-60);
  // 6.6.2: the task cut off when Spider closed, offered again in the panel (idea 321): drawn grey with its Resume knot.
  // It is on the map even when it is older than the newest 60 (the saved task is its record). The task in progress
  // is saved too, while it runs: it is cut off only when silk says so (INTERRUPTED: the panel reopened and found it),
  // or, with no silk line for it, when it is not the task Spider works on now (5.0 to 6.6.1 called a running task cut off).
  const saved = o.current && o.current.tid ? o.current : null;
  const savedTask = saved ? tasks.find((t) => t.id === saved.tid) : null;
  const cur = saved && (savedTask ? savedTask.status === 'INTERRUPTED' : /^T-\d+$/.test(saved.tid) && !(o.live && o.live.tid === saved.tid)) ? saved : null;
  if (cur && !shown.some((t) => t.id === cur.tid)) {
    const old = tasks.find((t) => t.id === cur.tid);
    shown.push(old || { id: cur.tid, mode: 'do', brain: '', loop: '', run: '', from: cur.source || '', resumes: '', selftest: false, sched: '', project: '',
      text: String(cur.task || ''), status: 'INTERRUPTED', note: 'saved when it was cut off', start: String(cur.at || ''), end: '', steps: [], sites: new Set(),
      ais: new Set(), runs: [], tools: new Set(), seq: 0, saved: true });       // (the same shape as a task read from silk: parseSilk)
  }
  for (const t of shown) {
    const st = t.status === 'DONE' ? 'done' : ['FAILED'].includes(t.status) ? 'failed' : ['ASK', 'LIMIT', 'INTERRUPTED'].includes(t.status) ? 'attention' : t.status === 'RUNNING' ? 'active' : '';
    const cutHere = !!cur && cur.tid === t.id;
    if (cutHere) t.cut = { steps: Array.isArray(cur.steps) ? cur.steps.length : 0, at: String(cur.at || ''), moves: Array.isArray(cur.trail) ? cur.trail.length : 0 };
    add('task:' + t.id, 'task', `${t.id} ${String(t.text || '').slice(0, 40)}`, t, cutHere ? { status: st, cut: true } : { status: st });
    if (t.selftest && nodes.has('selftests')) link('selftests', 'task:' + t.id, 'self-test', 'A Prove it check started it (silk: selftest=1).');
    else if (t.loop && nodes.has('loop:' + t.loop)) link('loop:' + t.loop, 'task:' + t.id, 'run ' + t.run, `Run ${t.run} of ${t.loop} (silk: loop=${t.loop} run=${t.run}).`);
    else if (t.project) { add('project:' + t.project, 'project', t.project, {}, { hub: true }); link('project:' + t.project, 'task:' + t.id, 'task', `Silk: TASK ${t.id} START ... project=${t.project.replace(/ /g, '_')}.`); }
    else link('spider', 'task:' + t.id, 'task you gave', 'Started with no project.');
    for (const a of t.ais) link('task:' + t.id, 'ai:' + a, 'thought with', `The silk ledger names ${a} as a brain of ${t.id}.`);
    for (const h of t.sites) {
      if (!o.showSelftests && /^127\.0\.0\.1|^localhost/.test(h)) continue;
      add('site:' + h, 'site', h, { host: h });
      link('hub:browser', 'site:' + h, 'visited', 'A task of Spider\'s opened or named a page of it.');
      link('task:' + t.id, 'site:' + h, 'worked on', `${t.id} opened or named a page of ${h} (silk ledger).`);
    }
    for (const r of t.runs) {
      add('run:' + r.run, 'run', `${r.run} ${r.name}`, { run: r.run, name: r.name, exit: r.exit, check: r.check, task: t.id },
        { status: r.exit === '0' ? (r.check === 'failed' ? 'failed' : 'done') : 'failed' });
      link('task:' + t.id, 'run:' + r.run, 'ran', `Silk: PYTHON ${r.run} name=${r.name} exit=${r.exit}${r.check ? ' check=' + r.check : ''}.`);
      link('hub:python', 'run:' + r.run, 'Python run', 'The helper ran it.');
    }
  }
  // the helper's scripts and runs
  for (const s of o.scripts || []) {
    if (!o.showSelftests && /^selftest_/.test(s.name)) continue;
    add('script:' + s.name, 'script', s.name, s, { status: s.fails && !s.passes ? 'failed' : '' });
    link('hub:python', 'script:' + s.name, 'saved script');
  }
  for (const r of (o.runs || []).slice(0, 30)) {
    if (!o.showSelftests && (r.task === 'selftest' || /^selftest_/.test(r.name))) continue;
    const n = add('run:' + r.run, 'run', `${r.run} ${r.name}`, {}, {});
    n.data = Object.assign({}, n.data, r);
    n.status = r.exit_code === 0 && !r.timed_out ? (r.passed === false ? 'failed' : 'done') : 'failed';
    link('hub:python', 'run:' + r.run, 'Python run', 'The helper ran it.');
    const sname = r.from_script || (r.kept && r.kept.name);
    if (sname) link('run:' + r.run, 'script:' + sname, r.from_script ? 'ran script' : 'saved as', r.from_script ? `The helper's run record: from_script=${sname}.` : `The helper kept its code as the script ${sname}.`);
    if (r.task && nodes.has('task:' + r.task)) link('task:' + r.task, 'run:' + r.run, 'ran', `The helper's run record names ${r.task}.`);
  }
  // tools and skills
  for (const t of Object.values(o.tools || {})) {
    if (!o.showSelftests && /^selftest-/.test(t.key)) continue;
    add('tool:' + t.key, 'tool', t.name, t, { stage: o.stageOf ? o.stageOf(t) : '' });
    link('hub:tools', 'tool:' + t.key, 'known tool', 'Spider keeps a record of it (Tools).');
    const h = hostOf(t.source || '');
    if (h) { add('site:' + h, 'site', h, { host: h }); link('tool:' + t.key, 'site:' + h, 'source', `The tool record's source: ${t.source}`); }
    const rp = repoName(t.source);
    if (rp) {
      add('repo:' + rp, 'repository', rp, { repo: rp, url: 'https://github.com/' + rp });
      link('tool:' + t.key, 'repo:' + rp, 'comes from', `The tool record's source: ${t.source}`);
      if (h) link('repo:' + rp, 'site:' + h, 'kept on', `${rp} is a repository on ${h}.`);
    }
    if (t.script) link('tool:' + t.key, 'script:' + t.script, 'saved script', `The tool record names the script ${t.script}.`);
    for (const m of t.missions || []) link('tool:' + t.key, 'task:' + m, 'used in', `The tool record lists ${m} among the tasks that used it.`);
    if ((t.requirements && t.requirements.python && t.requirements.python.length) || t.type === 'python') {
      link('tool:' + t.key, 'hub:python', 'needs Python', t.type === 'python' ? 'The tool record says it is a Python tool.' : `The tool record needs ${t.requirements.python.join(', ')} (Python).`);
    }
  }
  for (const t of shown) for (const k of t.tools) link('task:' + t.id, 'tool:' + k, 'used tool', `A step of ${t.id} used it (silk ledger).`);
  // skills: what Spider learned or was given, and where each came from
  for (const k of Object.values(o.skills || {})) {
    if (k.selftest && !o.showSelftests) continue;
    add('skill:' + k.key, 'skill', k.name, k, { status: (k.wins || 0) > 0 ? 'done' : '', stage: o.skillStage ? o.skillStage(k) : '' });
    link('hub:skills', 'skill:' + k.key, k.kind || 'skill', `Spider keeps it as a skill (${k.kind || 'skill'}).`);
    const m = /^learned:(T-\d+)/.exec(k.source || '');
    if (m) link('skill:' + k.key, 'task:' + m[1], 'learned from', `The skill's source says learned:${m[1]}.`);
    if (k.recipe && k.recipe.updatedFrom) link('skill:' + k.key, 'task:' + k.recipe.updatedFrom, 'last updated by', `Its saved steps were last updated by ${k.recipe.updatedFrom}.`);
    if (k.recipe && k.recipe.host) link('skill:' + k.key, 'site:' + k.recipe.host, 'works on', `Its saved steps replay on ${k.recipe.host}.`);
    const rp = repoName(k.source);
    if (rp) { add('repo:' + rp, 'repository', rp, { repo: rp, url: 'https://github.com/' + rp }); link('skill:' + k.key, 'repo:' + rp, 'comes from', `The skill's source: ${k.source}`); }
  }
  const usedSkills = new Map();      // task id -> the skills its steps used or learned
  for (const t of shown) {
    const used = t.steps.map((s) => /^(?:SKILL used|SKILL learned) (\S+)/.exec(s.text)).filter(Boolean).map((x) => x[1]);
    usedSkills.set(t.id, used);
    for (const k of used) link('task:' + t.id, 'skill:' + k, 'used skill', `A step of ${t.id} says: SKILL used ${k}.`);
  }
  // schedules: what runs by itself, and the runs it made
  for (const s of o.schedules || []) {
    if (s.selftest && !o.showSelftests) continue;
    add('sched:' + s.id, 'schedule', s.name, s, { status: s.last ? (/DONE|CHANGED/.test(s.last.status) ? 'done' : 'failed') : (s.enabled ? 'active' : '') });
    link('hub:schedules', 'sched:' + s.id, s.kind);
    const h = hostOf(s.url || '');
    if (h) { add('site:' + h, 'site', h, { host: h }); link('sched:' + s.id, 'site:' + h, ({ watch: 'watches', site: 'reads' })[s.kind] || 'starts on', `The schedule's page: ${s.url}`); }
  }
  for (const t of shown) if (t.sched) link('sched:' + t.sched, 'task:' + t.id, 'ran', `Silk: TASK ${t.id} START ... sched=${t.sched}.`);
  // 6.6.2: a mission (a work loop or a schedule) and the skills its runs used or learned
  for (const t of shown) {
    for (const k of usedSkills.get(t.id) || []) {
      if (t.loop) link('loop:' + t.loop, 'skill:' + k, 'skill used in a run', `Run ${t.run} of ${t.loop} (${t.id}) used it: a step says SKILL used ${k}.`);
      if (t.sched) link('sched:' + t.sched, 'skill:' + k, 'skill used in a run', `${t.id}, started by ${t.sched}, used it: a step says SKILL used ${k}.`);
    }
  }
  for (const k of Object.values(o.skills || {})) {
    const m = /^learned:(T-\d+)/.exec(k.source || '');
    const t = m && tasks.find((x) => x.id === m[1]);
    if (t && t.loop) link('loop:' + t.loop, 'skill:' + k.key, 'skill learned in a run', `Run ${t.run} of ${t.loop} (${t.id}) taught it: the skill's source says learned:${t.id}.`);
  }
  // MILLENNIUM: groups, and every failing piece on its own
  if (o.board) {
    for (const g of GROUPS) {
      const blocks = BLOCKS.filter((b) => b.group === g.id);
      const c = { GREEN: 0, YELLOW: 0, RED: 0, GRAY: 0 };
      for (const b of blocks) c[o.board[b.id].color]++;
      add('group:' + g.id, 'group', `${g.name} ${c.GREEN}/${blocks.length}`, { group: g, counts: c, blocks: blocks.map((b) => ({ id: b.id, name: b.name, s: o.board[b.id], lab: o.labBoard ? o.labBoard[b.id] : null })) },
        { status: c.RED ? 'failed' : c.GREEN === blocks.length ? 'done' : '' });
      link('hub:millennium', 'group:' + g.id, 'pieces', `MILLENNIUM's group ${g.name}: ${blocks.length} pieces.`);
    }
    const hubFor = { browser: 'hub:browser', python: 'hub:python', desktop: 'hub:desktop', brain: 'hub:brains', loop: 'hub:boba', tools: 'hub:tools', memory: 'hub:silk' };
    for (const [g, h] of Object.entries(hubFor)) link(h, 'group:' + g, 'proven by', 'These pieces prove this part of Spider (their tests are in the evidence).');
    for (const b of BLOCKS) {
      if (o.board[b.id].color !== 'RED') continue;
      add('block:' + b.id, 'block', `${b.id} failing`, { block: b, s: o.board[b.id] }, { status: 'failed' });
      link('group:' + b.group, 'block:' + b.id, 'failing piece', `${b.id} failed its latest test here: ${o.board[b.id].why || 'see MILLENNIUM'}`);
    }
  }
  for (const e of o.envs || []) {
    if (!e.records.length) continue;
    const last = e.records.reduce((m, r) => (r.at > m ? r.at : m), '');
    const pass = e.records.filter((r) => r.pass === true).length, fail = e.records.filter((r) => r.pass === false).length;
    add('env:' + e.env.id, 'evidence', e.env.lab ? 'Lab evidence' : 'Evidence: ' + (e.env.hostname || 'this PC'), { env: e.env, last, pass, fail, n: e.records.length },
      { status: fail ? 'failed' : 'done' });
    link('hub:millennium', 'env:' + e.env.id, 'evidence', `${e.records.length} test results kept for ${e.env.lab ? 'the lab' : e.env.hostname || 'this PC'}.`);
  }
  // 6.6.2: the applications of Caveman Focus (One Spider's parts). Silk and MILLENNIUM are drawn already as parts of
  // Spider: their One Spider record joins those. A part not joined yet is drawn dashed, as on One Spider.
  const CF = 'project:Caveman Focus';
  const RING_WORDS = { in: 'in Spider', talks: 'talks to Spider', apart: 'not joined yet' };
  const PART_NODE = { silk: 'hub:silk', millennium: 'hub:millennium' };
  if ((o.parts || []).length) add(CF, 'project', 'Caveman Focus', {}, { hub: true });
  for (const p of o.parts || []) {
    const id = PART_NODE[p.id] || 'app:' + p.id;
    if (PART_NODE[p.id]) { const n = nodes.get(id); if (n) n.data = Object.assign({}, n.data, { part: p }); } else {
      add(id, 'application', p.word, { part: p }, { status: p.status === 'joined' ? 'done' : p.status === 'held' ? 'attention' : '', dashed: p.ring === 'apart' });
    }
    const where = p.from === 'spider' ? 'One Spider' : 'One Spider, from your notes';
    link(id, CF, 'part of Caveman Focus', `${where}: ${p.word} is a part of Caveman Focus (${RING_WORDS[p.ring]}).`);
    if (p.ring === 'in' && !PART_NODE[p.id]) link('spider', id, 'in Spider', `${where}: ${p.word} is in Spider${p.piece ? ' (proved by ' + p.piece + ')' : ''}.`);
    if (p.ring === 'talks') link(id, 'spider', 'talks to Spider', `${where}: ${p.word} talks to Spider${p.set ? ' (its setting: ' + p.set + ')' : ''}.`);
  }
  if (nodes.has('app:helper')) {
    link('hub:python', 'app:helper', 'needs the helper', 'Python runs in the helper on this PC.');
    link('hub:desktop', 'app:helper', 'needs the helper', 'The mouse and keyboard are driven through the helper.');
  }
  // 6.6.2: your checklist P00-P16, each needing MILLENNIUM pieces, and the documents its ideas came from
  for (const q of o.reqs || []) {
    const ps = (q.pieces || []).map((x) => (typeof x === 'string' ? { id: x } : x));
    const st = q.status === 'VERIFIED' ? 'done' : q.status === 'BLOCKED' ? (ps.some((x) => x.color === 'RED') ? 'failed' : 'attention') : '';
    add('req:' + q.id, 'requirement', `${q.id} ${q.title}`, q, { status: st });
    const byGroup = new Map();
    for (const x of ps) { const b = BLOCKS.find((y) => y.id === x.id); if (b) byGroup.set(b.group, (byGroup.get(b.group) || []).concat(x.id)); }
    for (const [g, ids] of byGroup) link('req:' + q.id, 'group:' + g, 'needs pieces', `${q.id} is proved by ${ids.join(', ')} (your checklist).`);
  }
  const codes = Object.keys(o.docs || {});
  for (const c of codes) {
    const k = (o.docIdeas || {})[c] || {}, n = Object.values(k).reduce((m, v) => m + v, 0);
    add('doc:' + c, 'document', `${c}: ${o.docs[c]}`, { code: c, title: o.docs[c], ideas: k, n });
    const said = n ? `${n} idea${n === 1 ? '' : 's'} in IDEAS.md name${n === 1 ? 's' : ''} it: ${k.done || 0} in Spider, ${k.partial || 0} partly, ${(k.planned || 0)} planned, ${(k.hp || 0)} for your HP, ${(k.owner || 0)} need you.`
      : 'No idea in IDEAS.md names it yet; IDEAS.md lists it among your documents.';
    link('doc:' + c, 'spider', 'ideas for Spider', said);
  }
  for (const q of o.reqs || []) {
    if (nodes.has('doc:D19')) link('doc:D19', 'req:' + q.id, 'lists', `Your priority review of Dec 19 lists ${q.id} (${q.title}).`);
    const from = new Map();
    for (const i of (o.owner || {})[q.id] || []) {
      const idea = (o.ideas || {})[i];
      if (idea) for (const c of docsOf(idea.src, codes)) from.set(c, (from.get(c) || []).concat(i));
    }
    for (const [c, ns] of from) link('doc:' + c, 'req:' + q.id, 'ideas from', `Idea${ns.length === 1 ? '' : 's'} ${ns.slice(0, 8).join(', ')}${ns.length > 8 ? ' and ' + (ns.length - 8) + ' more' : ''} of ${q.id} come${ns.length === 1 ? 's' : ''} from it.`);
  }
  // things that need you
  const actions = [];
  const act = (id, label, why, target) => { add(id, 'action', label, { why, target }, { status: 'attention' }); actions.push(id); if (target) link(id, target, 'about', why); link('spider', id, 'needs you', why); };
  if (o.live && o.live.state === 'waiting') act('action:waiting', 'Waiting for your OK', o.live.next || 'Spider is waiting on a card in its panel', o.live.tid ? 'task:' + o.live.tid : 'spider');
  if (cur) act('action:resume', `${cur.tid} was cut off`, 'Open the Spider panel and click "Resume it"', 'task:' + cur.tid);     // (6.6.2: never the task running now)
  for (const t of shown.slice(-15)) {
    if (t.status === 'ASK') act('action:' + t.id, `${t.id} needs an answer`, t.note, 'task:' + t.id);
    if (t.status === 'LIMIT') act('action:' + t.id, `${t.id} hit its step limit`, t.note, 'task:' + t.id);
  }
  if (o.helper && !o.helper.ready) act('action:helper', 'Set up the helper', 'Python, the desktop and "Prove it on this PC" need it: in the panel click Helper', 'hub:python');
  for (const [name, r] of Object.entries((o.aiChecks && o.aiChecks.results) || {})) if (!r.ready) act('action:login:' + name, `Log in to ${r.label}`, 'Check AIs found its login page', 'ai:' + r.ai);
  if (o.board) for (const b of BLOCKS) if (o.board[b.id].color === 'RED') act('action:block:' + b.id, `${b.id} is failing here`, o.board[b.id].why, 'block:' + b.id);
  if (o.update) act('action:update', `Spider ${o.update.version} is ready to install`, 'In the Spider panel, click "Install update"', 'spider');

  return { nodes: [...nodes.values()], edges, tasks, loops, actions };
}
