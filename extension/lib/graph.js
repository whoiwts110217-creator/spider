// graph.js -- builds SPHERE's map from Spider's real records: the silk ledger
// (tasks, loops, steps, sites, AIs, Python runs), the helper's scripts and
// runs, tool records, MILLENNIUM evidence and the live state. Nothing here is
// invented: every node points to a record, and SPHERE shows that record.

import { GROUPS, BLOCKS } from './blocks.js';

const END = /^(DONE|STOPPED|FAILED|LIMIT|ASK|INTERRUPTED)\b/;
const hostOf = (u) => { try { const h = new URL(u).host; return h || ''; } catch (e) { return ''; } };
const URL_RE = /https?:\/\/[^\s)"'<>]+/g;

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
  const link = (a, b, kind) => {
    if (!nodes.has(a) || !nodes.has(b) || a === b || seen.has(a + '|' + b) || seen.has(b + '|' + a)) return;
    seen.add(a + '|' + b);
    edges.push({ a, b, kind });
  };
  const { tasks, loops } = parseSilk(o.entries || []);
  const project = (o.settings && o.settings.project) || 'Caveman Focus';

  add('spider', 'spider', 'SPIDER', { live: o.live || {} }, { hub: true });
  add('project:' + project, 'project', project, {}, { hub: true });
  link('spider', 'project:' + project, 'works on');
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
    link('spider', 'project:' + l.project, 'works on');
    add('loop:' + l.id, 'loop', `${l.id} (${l.runs.length} runs)`, l, { status: l.status === 'RUNNING' ? 'active' : '' });
    link('project:' + l.project, 'loop:' + l.id, 'work loop');
    link('hub:boba', 'loop:' + l.id, 'dispatched');
  }
  const shown = tasks.filter(visibleTask).slice(-60);
  for (const t of shown) {
    const st = t.status === 'DONE' ? 'done' : ['FAILED'].includes(t.status) ? 'failed' : ['ASK', 'LIMIT', 'INTERRUPTED'].includes(t.status) ? 'attention' : t.status === 'RUNNING' ? 'active' : '';
    add('task:' + t.id, 'task', `${t.id} ${t.text.slice(0, 40)}`, t, { status: st });
    if (t.selftest && nodes.has('selftests')) link('selftests', 'task:' + t.id, 'self-test');
    else if (t.loop && nodes.has('loop:' + t.loop)) link('loop:' + t.loop, 'task:' + t.id, 'run ' + t.run);
    else if (t.project) { add('project:' + t.project, 'project', t.project, {}, { hub: true }); link('project:' + t.project, 'task:' + t.id, 'task'); }
    else link('spider', 'task:' + t.id, 'task you gave');
    for (const a of t.ais) link('task:' + t.id, 'ai:' + a, 'thought with');
    for (const h of t.sites) {
      if (!o.showSelftests && /^127\.0\.0\.1|^localhost/.test(h)) continue;
      add('site:' + h, 'site', h, { host: h });
      link('hub:browser', 'site:' + h, 'visited');
      link('task:' + t.id, 'site:' + h, 'worked on');
    }
    for (const r of t.runs) {
      add('run:' + r.run, 'run', `${r.run} ${r.name}`, { run: r.run, name: r.name, exit: r.exit, check: r.check, task: t.id },
        { status: r.exit === '0' ? (r.check === 'failed' ? 'failed' : 'done') : 'failed' });
      link('task:' + t.id, 'run:' + r.run, 'ran');
      link('hub:python', 'run:' + r.run, 'Python run');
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
    link('hub:python', 'run:' + r.run, 'Python run');
    const sname = r.from_script || (r.kept && r.kept.name);
    if (sname) link('run:' + r.run, 'script:' + sname, r.from_script ? 'ran script' : 'saved as');
    if (r.task && nodes.has('task:' + r.task)) link('task:' + r.task, 'run:' + r.run, 'ran');
  }
  // tools and skills
  for (const t of Object.values(o.tools || {})) {
    if (!o.showSelftests && /^selftest-/.test(t.key)) continue;
    add('tool:' + t.key, 'tool', t.name, t, { stage: o.stageOf ? o.stageOf(t) : '' });
    link('hub:tools', 'tool:' + t.key, 'known tool');
    const h = hostOf(t.source || '');
    if (h) { add('site:' + h, 'site', h, { host: h }); link('tool:' + t.key, 'site:' + h, 'source'); }
    if (t.script) link('tool:' + t.key, 'script:' + t.script, 'saved script');
    for (const m of t.missions || []) link('tool:' + t.key, 'task:' + m, 'used in');
    if ((t.requirements && t.requirements.python && t.requirements.python.length) || t.type === 'python') link('tool:' + t.key, 'hub:python', 'needs Python');
  }
  for (const t of shown) for (const k of t.tools) link('task:' + t.id, 'tool:' + k, 'used tool');
  // skills: what Spider learned or was given, and where each came from
  for (const k of Object.values(o.skills || {})) {
    if (k.selftest && !o.showSelftests) continue;
    add('skill:' + k.key, 'skill', k.name, k, { status: (k.wins || 0) > 0 ? 'done' : '', stage: o.skillStage ? o.skillStage(k) : '' });
    link('hub:skills', 'skill:' + k.key, k.kind || 'skill');
    const m = /^learned:(T-\d+)/.exec(k.source || '');
    if (m) link('skill:' + k.key, 'task:' + m[1], 'learned from');
    if (k.recipe && k.recipe.updatedFrom) link('skill:' + k.key, 'task:' + k.recipe.updatedFrom, 'last updated by');
    if (k.recipe && k.recipe.host) link('skill:' + k.key, 'site:' + k.recipe.host, 'works on');
  }
  for (const t of shown) {
    const used = t.steps.map((s) => /^(?:SKILL used|SKILL learned) (\S+)/.exec(s.text)).filter(Boolean).map((x) => x[1]);
    for (const k of used) link('task:' + t.id, 'skill:' + k, 'used skill');
  }
  // schedules: what runs by itself, and the runs it made
  for (const s of o.schedules || []) {
    if (s.selftest && !o.showSelftests) continue;
    add('sched:' + s.id, 'schedule', s.name, s, { status: s.last ? (/DONE|CHANGED/.test(s.last.status) ? 'done' : 'failed') : (s.enabled ? 'active' : '') });
    link('hub:schedules', 'sched:' + s.id, s.kind);
    const h = hostOf(s.url || '');
    if (h) { add('site:' + h, 'site', h, { host: h }); link('sched:' + s.id, 'site:' + h, ({ watch: 'watches', site: 'reads' })[s.kind] || 'starts on'); }
  }
  for (const t of shown) if (t.sched) link('sched:' + t.sched, 'task:' + t.id, 'ran');
  // MILLENNIUM: groups, and every failing piece on its own
  if (o.board) {
    for (const g of GROUPS) {
      const blocks = BLOCKS.filter((b) => b.group === g.id);
      const c = { GREEN: 0, YELLOW: 0, RED: 0, GRAY: 0 };
      for (const b of blocks) c[o.board[b.id].color]++;
      add('group:' + g.id, 'group', `${g.name} ${c.GREEN}/${blocks.length}`, { group: g, counts: c, blocks: blocks.map((b) => ({ id: b.id, name: b.name, s: o.board[b.id], lab: o.labBoard ? o.labBoard[b.id] : null })) },
        { status: c.RED ? 'failed' : c.GREEN === blocks.length ? 'done' : '' });
      link('hub:millennium', 'group:' + g.id, 'pieces');
    }
    const hubFor = { browser: 'hub:browser', python: 'hub:python', desktop: 'hub:desktop', brain: 'hub:brains', loop: 'hub:boba', tools: 'hub:tools', memory: 'hub:silk' };
    for (const [g, h] of Object.entries(hubFor)) link(h, 'group:' + g, 'proven by');
    for (const b of BLOCKS) {
      if (o.board[b.id].color !== 'RED') continue;
      add('block:' + b.id, 'block', `${b.id} failing`, { block: b, s: o.board[b.id] }, { status: 'failed' });
      link('group:' + b.group, 'block:' + b.id, 'failing piece');
    }
  }
  for (const e of o.envs || []) {
    if (!e.records.length) continue;
    const last = e.records.reduce((m, r) => (r.at > m ? r.at : m), '');
    const pass = e.records.filter((r) => r.pass === true).length, fail = e.records.filter((r) => r.pass === false).length;
    add('env:' + e.env.id, 'evidence', e.env.lab ? 'Lab evidence' : 'Evidence: ' + (e.env.hostname || 'this PC'), { env: e.env, last, pass, fail, n: e.records.length },
      { status: fail ? 'failed' : 'done' });
    link('hub:millennium', 'env:' + e.env.id, 'evidence');
  }
  // things that need you
  const actions = [];
  const act = (id, label, why, target) => { add(id, 'action', label, { why, target }, { status: 'attention' }); actions.push(id); if (target) link(id, target, 'about'); link('spider', id, 'needs you'); };
  if (o.live && o.live.state === 'waiting') act('action:waiting', 'Waiting for your OK', o.live.next || 'Spider is waiting on a card in its panel', o.live.tid ? 'task:' + o.live.tid : 'spider');
  if (o.current && o.current.tid) act('action:resume', `${o.current.tid} was cut off`, 'Open the Spider panel and click "Resume it"', 'task:' + o.current.tid);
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
