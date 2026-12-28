// records.js -- what Spider keeps on this PC besides silk:
//   * tool records: tools and skills Spider found, how to run them, and the
//     proof that they worked (Found -> Understood -> Available -> Tested -> Reusable)
//   * evidence: which capability passed which test, in which environment
//     (MILLENNIUM colours come only from these records)
//   * the task in progress, so a task cut off by a closed browser can resume
//   * live events, so SPHERE and MILLENNIUM show what Spider is really doing
// Silk stays the authoritative ledger; these are the working records it
// points to. All in chrome.storage.local (this PC only).

import { oneAtATime } from './util.js';

export const VERSION = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest) ? chrome.runtime.getManifest().version : '6.6.2';

// ---------------------------------------------------------------- live events
let bus = null;
try { bus = new BroadcastChannel('spider'); if (bus && bus.unref) bus.unref(); } catch (e) { bus = null; }
export function emit(type, data) {
  try { if (bus) bus.postMessage(Object.assign({ type, at: Date.now() }, data || {})); } catch (e) { /* no listeners */ }
}
export function listen(fn) {
  let ch = null;
  try { ch = new BroadcastChannel('spider'); ch.onmessage = (e) => fn(e.data); } catch (e) { /* not available */ }
  return () => { if (ch) ch.close(); };
}

async function get(key, dflt) {
  try { const s = await chrome.storage.local.get(key); return s[key] == null ? dflt : s[key]; } catch (e) { return dflt; }
}
async function put(key, value) { await chrome.storage.local.set({ [key]: value }); }
// A stored list is read, changed and written back one change at a time, even with several
// tasks at once (a swarm, 6.0) or another Spider page writing too: none is lost.
const one = fn => oneAtATime('spider-records', fn);

// ---------------------------------------------------------------- environment
// "Simulator GREEN is not Windows HP GREEN": every piece of evidence says where it came from.
export function envFrom(helperInfo, labRun) {
  const ua = navigator.userAgentData;
  let brand = 'Chrome', ver = (navigator.userAgent.match(/Chrome\/(\d+)/) || [])[1] || '';
  if (/Edg\//.test(navigator.userAgent)) { brand = 'Edge'; ver = (navigator.userAgent.match(/Edg\/(\d+)/) || [])[1] || ver; }
  if (ua && ua.brands) {
    const b = ua.brands.find((x) => /edge/i.test(x.brand)) || ua.brands.find((x) => /chrome/i.test(x.brand)) || null;
    if (b) { brand = /edge/i.test(b.brand) ? 'Edge' : b.brand.replace(/^Google /, ''); ver = b.version; }
  }
  const p = String((helperInfo && helperInfo.platform) || (ua && ua.platform) || navigator.platform || '').toLowerCase();
  const os = /win/.test(p) ? 'Windows' : /linux/.test(p) ? 'Linux' : /mac|darwin/.test(p) ? 'Mac' : (p || 'unknown OS');
  const hostname = (helperInfo && helperInfo.hostname) || '';
  if (labRun) {
    return { id: 'lab', label: `Lab: Claude's ${os} test machine, ${brand} ${ver}`, os, browser: `${brand} ${ver}`, hostname, lab: true };
  }
  const id = `${os}-${hostname || 'this-pc'}-${brand}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return { id, label: `${os}${hostname ? ' ' + hostname : ''}, ${brand} ${ver}`, os, browser: `${brand} ${ver}`, hostname, lab: false };
}

// ---------------------------------------------------------------- evidence
// One record: { block, test, pass: true|false|null, detail, at, ms, env, version }
export async function loadEvidence() { return get('evidence', {}); }

// Over the limit the oldest records go first, but (6.6.1) each piece's newest result always stays, so a piece
// proven once keeps its colour however many runs of other pieces come after it.
export const EVIDENCE_MOST = 600;
export function trimEvidence(records, most = EVIDENCE_MOST) {
  if (records.length <= most) return records;
  const newest = new Map();
  records.forEach((r, i) => { const c = newest.get(r.block); if (c == null || String(r.at) >= String(records[c].at)) newest.set(r.block, i); });
  const keep = new Set(newest.values());
  for (let i = records.length - 1, room = most - keep.size; i >= 0 && room > 0; i--) if (!keep.has(i)) { keep.add(i); room--; }
  return records.filter((r, i) => keep.has(i));
}

export async function addEvidence(env, records) {
  return one(async () => {
    const all = await loadEvidence();
    const slot = all[env.id] || { env, records: [] };
    slot.env = env;
    slot.records = trimEvidence(slot.records.concat(records.map((r) => Object.assign({ at: new Date().toISOString(), version: VERSION, env: env.id }, r))), EVIDENCE_MOST);
    all[env.id] = slot;
    await put('evidence', all);
    emit('record', { kind: 'evidence', env: env.id });
    return slot;
  });
}

export async function labEvidence() {
  try {
    const r = await fetch(chrome.runtime.getURL('evidence/lab.json'));
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

// ---------------------------------------------------------------- tools and skills
export const STAGES = ['Found', 'Understood', 'Available', 'Tested', 'Reusable'];
export const toolKey = (name) => String(name || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

export async function loadTools() { return get('tools', {}); }

async function saveTools(tools, helper) {
  await put('tools', tools);
  emit('record', { kind: 'tools' });
  if (helper && helper.ready) helper.call('tools.save', { tools }, 10000).catch(() => {});   // a plain-file copy in the workspace
}

// Which of the five readiness steps this record has actually reached.
export function stageChecks(rec) {
  const ev = rec.evidence || [];
  const lastCheck = [...ev].reverse().find((e) => e.kind === 'available' || e.kind === 'missing');
  const tested = ev.some((e) => e.kind === 'passed');
  return {
    Found: !!rec.name,
    Understood: !!(rec.purpose && rec.invocation),
    Available: !!(lastCheck && lastCheck.kind === 'available') || tested,
    Tested: tested,
    Reusable: tested && !!(rec.procedure || rec.script),
  };
}

export function toolStage(rec) {
  const c = stageChecks(rec);
  let s = 'Found';
  for (const k of STAGES) if (c[k]) s = k;
  return s;
}

const FIELDS = ['source', 'purpose', 'type', 'invocation', 'procedure', 'notes', 'script'];

export async function rememberTool(input, task, helper) {
  return one(async () => {
    const key = toolKey(input.name);
    if (!key) throw new Error('a tool needs a name');
    const tools = await loadTools();
    const created = !tools[key];
    const rec = tools[key] || { key, name: String(input.name).slice(0, 80), found: new Date().toISOString(), evidence: [], missions: [] };
    for (const f of FIELDS) if (input[f] != null && String(input[f]).trim()) rec[f] = String(input[f]).trim().slice(0, f === 'procedure' || f === 'notes' ? 1500 : 400);
    const req = input.requirements || {};
    const list = (x) => (Array.isArray(x) ? x : (x ? String(x).split(/[,\s]+/) : [])).map((v) => String(v).trim()).filter(Boolean).slice(0, 20);
    if (req.python || req.commands || Array.isArray(req)) {
      rec.requirements = { python: list(Array.isArray(req) ? req : req.python), commands: list(req.commands) };
    } else if (!rec.requirements) rec.requirements = { python: [], commands: [] };
    if (task && !rec.missions.includes(task)) rec.missions.push(task);
    rec.updated = new Date().toISOString();
    rec.evidence.push({ kind: 'noted', at: rec.updated, task: task || '', text: created ? 'recorded' : 'updated' });
    if (rec.evidence.length > 40) rec.evidence = rec.evidence.slice(-40);
    tools[key] = rec;
    await saveTools(tools, helper);
    return { rec, created };
  });
}

export async function toolEvidence(name, ev, helper) {
  return one(async () => {
    const key = toolKey(name);
    const tools = await loadTools();
    const rec = tools[key];
    if (!rec) return null;
    rec.evidence.push(Object.assign({ at: new Date().toISOString() }, ev));
    if (rec.evidence.length > 40) rec.evidence = rec.evidence.slice(-40);
    if (ev.task && !rec.missions.includes(ev.task)) rec.missions.push(ev.task);
    if (ev.script) rec.script = ev.script;
    rec.updated = new Date().toISOString();
    tools[key] = rec;
    await saveTools(tools, helper);
    return rec;
  });
}

export async function forgetTool(name, helper) {
  return one(async () => {
    const tools = await loadTools();
    delete tools[toolKey(name)];
    await saveTools(tools, helper);
  });
}

// ---------------------------------------------------------------- the task in progress
export async function saveCurrent(cur) {
  try { await one(() => put('current', cur)); return true; } catch (e) { return false; }
}
export async function loadCurrent() { return get('current', null); }
export async function clearCurrent(tid) {
  return one(async () => {
    const cur = await loadCurrent();
    if (cur && (!tid || cur.tid === tid)) { try { await chrome.storage.local.remove('current'); } catch (e) { /* */ } }
  });
}

// ---------------------------------------------------------------- AI site checks
export async function saveAiChecks(env, results) {
  return one(async () => {
    const all = await get('aiChecks', {});
    all[env.id] = { env, at: new Date().toISOString(), results };
    await put('aiChecks', all);
    emit('record', { kind: 'aichecks' });
  });
}
export async function loadAiChecks() { return get('aiChecks', {}); }

// ---------------------------------------------------------------- recent task history (for 1-click recall)
export async function loadTaskHistory() { return get('taskHistory', []); }
export async function addTaskHistory(mode, text) {
  return one(async () => {
    const cleanText = String(text || '').trim().slice(0, 400);
    if (!cleanText) return [];
    const list = (await loadTaskHistory()).filter((x) => !(x.mode === mode && x.text === cleanText));
    list.unshift({ mode, text: cleanText, at: new Date().toISOString() });
    const next = list.slice(0, 20);
    await put('taskHistory', next);
    return next;
  });
}
export async function clearTaskHistory() { await put('taskHistory', []); }
