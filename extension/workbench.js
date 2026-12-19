// workbench.js -- the Python workbench: every script Spider saved, every run,
// the exact code, what it printed, its errors and the files it made.
// "Run again" here is you running it yourself, so your click is the OK.
import { Helper } from './lib/helper.js';
import * as R from './lib/records.js';
import * as LOOK from './lib/look.js';

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const helper = new Helper();
let current = null;

const verdict = (r) => (r.timed_out ? ['bad', 'TOO LONG'] : r.exit_code !== 0 ? ['bad', 'ERROR'] : r.passed === true ? ['ok', 'PASSED'] : r.passed === false ? ['bad', 'WRONG OUTPUT'] : ['meh', 'RAN (not checked)']);

async function load() {
  await helper.connect();
  if (!helper.ready) {
    $('#envbar').textContent = (helper.error || 'The helper is not set up.') + ' Open the Spider panel and click Helper to set it up.';
    $('#scripts').replaceChildren(el('div', 'muted', 'No helper, no Python.'));
    return;
  }
  const i = helper.info;
  $('#envbar').replaceChildren('Python ', el('b', '', i.python), ` at ${i.executable} · workspace ${i.workspace} · files you give Spider go in `, el('b', '', i.files), ` · helper ${i.version}`);
  const scripts = (await helper.call('scripts.list', {}, 10000)).scripts || [];
  const runs = (await helper.call('runs.list', { limit: 40 }, 10000)).runs || [];
  $('#scripts').replaceChildren(...(scripts.length ? scripts.map((s) => {
    const b = el('button', current === 'script:' + s.name ? 'on' : '');
    b.append(s.name, el('small', '', `v${s.versions.length} · ${s.passes || 0} good / ${s.fails || 0} failed runs · ${s.purpose || ''}`));
    b.onclick = () => showScript(s.name);
    return b;
  }) : [el('div', 'muted', 'None yet. A Python run that works, with "keep", is saved here.')]));
  $('#runs').replaceChildren(...(runs.length ? runs.map((r) => {
    const [cls, word] = verdict(r);
    const b = el('button', current === 'run:' + r.run ? 'on' : '');
    b.append(`${r.run} ${r.name} `, el('span', cls, word), el('small', '', `${new Date(r.at).toLocaleString()} · ${r.seconds}s${r.task ? ' · task ' + r.task : ''}`));
    b.onclick = () => showRun(r.run);
    return b;
  }) : [el('div', 'muted', 'No runs yet.')]));
}

async function showScript(name) {
  current = 'script:' + name;
  const g = await helper.call('scripts.get', { name }, 10000);
  const rec = g.record || {};
  const v = $('#view');
  const args = el('input'); args.placeholder = 'arguments (optional)';
  const expect = el('input'); expect.placeholder = 'output must contain (optional)';
  const run = el('button', '', 'Run again');
  const out = el('div');
  run.onclick = async () => {
    run.disabled = true; run.textContent = 'Running...';
    try {
      const r = await helper.call('python.run', { script: name, args: args.value.trim() ? args.value.trim().split(/\s+/) : [], expect: expect.value, task: 'workbench' }, 330000);
      out.replaceChildren(...runView(r));
      R.emit('record', { kind: 'run', run: r.run });
    } catch (e) { out.replaceChildren(el('p', 'bad', e.message)); }
    run.disabled = false; run.textContent = 'Run again';
    load();
  };
  const row = el('div', 'row'); row.append(args, expect, run);
  v.replaceChildren(el('h3', '', name), el('p', '', rec.purpose || ''),
    el('p', 'muted', `Version ${g.version} of ${rec.versions.length}: ${rec.versions.map((x) => `v${x.v}${x.verified ? ' (check passed)' : ''} from ${x.run}`).join(', ')}. ${rec.runs || 0} runs, ${rec.passes || 0} good, ${rec.fails || 0} failed.`),
    el('h4', '', 'Code'), Object.assign(el('pre', 'code'), { textContent: g.code }), el('h4', '', 'Run it yourself'), row, out);
  load();
}

function runView(r) {
  const [cls, word] = verdict(r);
  const parts = [el('p', '', ''), el('h4', '', 'Result')];
  const p = el('p'); p.append(el('span', cls, word), ` exit ${r.exit_code}, ${r.seconds}s${r.expect ? `, expected "${r.expect}"` : ''}${r.kept ? `, saved as ${r.kept.name} v${r.kept.version}` : ''}`);
  parts.push(p, el('h4', '', 'Output'), Object.assign(el('pre', 'code'), { textContent: r.stdout || '(nothing printed)' }));
  if (r.stderr) parts.push(el('h4', '', 'Errors'), Object.assign(el('pre', 'code'), { textContent: r.stderr }));
  if ((r.files || []).length) parts.push(el('h4', '', `Files it made (in ${r.run_dir})`), el('p', '', r.files.map((f) => `${f.name} (${f.size} bytes)`).join(', ')));
  return parts;
}

async function showRun(id) {
  current = 'run:' + id;
  const r = await helper.call('runs.get', { run: id }, 10000);
  $('#view').replaceChildren(el('h3', '', `${r.run} ${r.name}`), el('p', '', r.purpose || ''), el('p', 'muted', `${new Date(r.at).toLocaleString()}${r.task ? ' · task ' + r.task : ''}${r.from_script ? ' · saved script ' + r.from_script + ' v' + r.version : ''} · code ${r.code_sha}`),
    el('h4', '', 'Code'), Object.assign(el('pre', 'code'), { textContent: r.code }), ...runView(r));
  load();
}

$('#refresh').onclick = load;
R.listen((m) => { if (m && m.type === 'record' && m.kind === 'run') load(); });
window.workbench = { state: () => ({ ready: helper.ready, current, text: document.body.innerText }), showScript, showRun, reload: load };
LOOK.start().catch(() => {});      // theme, text size and calm, as set
load().catch((e) => { $('#envbar').textContent = 'Could not load: ' + e.message; });
