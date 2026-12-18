// skills.js -- Spider's skills: procedures it can follow, and learn.
//
// A skill is a SKILL.md (name + description + instructions, the same format
// Claude and Agent Skills use), sometimes with a replay recipe (the exact steps
// that worked) and Python files. Skills arrive four ways, all while Spider is
// running:
//   * you add one: paste a SKILL.md or a link to one (GitHub works)
//   * you drop a skill folder into SpiderWorkspace\skills
//   * Spider finds one on a page (learn_skill) or the brain writes one (save_skill)
//   * Spider learns one by itself from every task that worked (with a recipe,
//     so the same task next time replays without asking the AI at each step)
// Stages, earned by evidence: Found > Understood > Available > Tested > Reusable.

import { bm25Top } from './brain.js';
import { targetFrom } from './semantic-controls.js';
import { emit } from './records.js';
import { norm } from './util.js';

const KEY = 'skills';
// One change at a time: two updates at once (a task and a click in the panel) must not lose one.
const lock = (fn) => (globalThis.navigator && navigator.locks ? navigator.locks.request('spider-skills', fn) : fn());
const GONE = 'skillsRemoved';         // starter skills you deleted
export const STAGES = ['Found', 'Understood', 'Available', 'Tested', 'Reusable'];
export const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'skill';
export const normTask = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}$%.]+/gu, ' ').trim();
const hostOf = (u) => { try { return new URL(u).host; } catch (e) { return ''; } };
const pageOf = (u) => { try { const x = new URL(u); return x.origin + x.pathname.replace(/\/+$/, ''); } catch (e) { return String(u || ''); } };
export { pageOf };

// ---------------------------------------------------------------- SKILL.md
// The few YAML forms skills use: key: value, "quoted" or 'quoted' values, folded (>) and
// literal (|) blocks. Nested maps (metadata:) and lists (allowed-tools:) are skipped.
function parseMeta(lines) {
  const meta = {};
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z_][\w-]*):[ \t]*(.*)$/.exec(lines[i]);
    if (!kv) continue;
    const key = kv[1].toLowerCase();
    let v = kv[2].trim();
    if (v === '' || /^[>|][+-]?\d*$/.test(v)) {
      const block = [];
      while (i + 1 < lines.length && (/^[ \t]+\S/.test(lines[i + 1]) || lines[i + 1].trim() === '')) block.push(lines[++i].trim());
      if (v === '' && block.some((b) => /^[\w-]+:/.test(b) || /^- /.test(b))) continue;     // a nested map or list
      v = v.startsWith('|') ? block.join('\n').trim() : block.filter(Boolean).join(' ').trim();
    }
    if (/^".*"$/.test(v)) { try { v = JSON.parse(v); } catch (e) { v = v.slice(1, -1); } }
    else if (/^'.*'$/.test(v)) v = v.slice(1, -1).replace(/''/g, "'");
    if (!(key in meta)) meta[key] = String(v);
  }
  return meta;
}

export function parseSkillMd(text) {
  const t = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').trim();
  let meta = {}, body = t;
  const m = /^---[ \t]*\n([\s\S]*?)\n?---[ \t]*(?:\n|$)([\s\S]*)$/.exec(t);
  if (m) { meta = parseMeta(m[1].split('\n')); body = m[2].trim(); }
  // Some files put the fields after an empty --- --- pair, or have no --- at all: read the leading
  // "key: value" lines (only when one of them is name:).
  if (!meta.name) {
    const lines = body.split('\n');
    let n = 0;
    while (n < lines.length && (/^[A-Za-z_][\w-]*:(\s|$)/.test(lines[n]) || (n > 0 && /^[ \t]+\S/.test(lines[n])))) n++;
    if (n && lines.slice(0, n).some((l) => /^name:/i.test(l))) {
      meta = Object.assign(parseMeta(lines.slice(0, n)), meta);
      body = lines.slice(n).join('\n').replace(/^\s*---[ \t]*\n/, '').trim();
    }
  }
  let name = meta.name || '';
  let description = meta.description || '';
  if (!name) { const h = /^#\s+(.+)$/m.exec(body); name = h ? h[1].trim() : ''; }
  if (!description) {
    const para = body.split(/\n\s*\n/).map((p) => p.replace(/^#.*$/gm, '').trim()).find((p) => p.length > 20);
    description = para ? para.replace(/\s+/g, ' ').slice(0, 300) : '';
  }
  return { name: name.slice(0, 80), description: description.replace(/\s+/g, ' ').trim().slice(0, 500), body: body.slice(0, 20000), meta };
}

export function toSkillMd(rec) {
  return `---\nname: ${rec.name}\ndescription: ${String(rec.description || '').replace(/\n/g, ' ')}\n` +
    (rec.category ? `category: ${rec.category}\n` : '') + (rec.snaps && rec.snaps.length ? `uses: ${rec.snaps.join(', ')}\n` : '') +
    `---\n\n${rec.instructions || ''}\n`;
}

// ---------------------------------------------------------------- the registry
export async function loadSkills() {
  try { return (await chrome.storage.local.get(KEY))[KEY] || {}; } catch (e) { return {}; }
}

async function saveAll(all, helper, changed) {
  await chrome.storage.local.set({ [KEY]: all });
  emit('record', { kind: 'skills' });
  if (helper && helper.ready && changed) {                     // a plain folder copy you can open and edit
    const files = { 'SKILL.md': toSkillMd(changed) };
    if (changed.recipe) files['recipe.json'] = JSON.stringify(changed.recipe, null, 1);
    helper.call('skills.write', { key: changed.key, files }, 10000).catch(() => {});
  }
}

export function stageChecks(rec) {
  const wins = rec.wins || 0;
  return {
    Found: !!rec.name,
    Understood: !!(rec.description && String(rec.instructions || '').length >= 30),
    Available: rec.available !== false,
    Tested: wins >= 1,
    Reusable: wins >= 2 || (wins >= 1 && !!rec.recipe),
  };
}
export function stageOf(rec) {
  const c = stageChecks(rec);
  let s = 'Found';
  for (const k of STAGES) if (c[k]) s = k;
  return s;
}

function stamp(rec, kind, text, task) {
  rec.evidence = (rec.evidence || []).concat([{ kind, text: String(text || '').slice(0, 200), task: task || '', at: new Date().toISOString() }]).slice(-40);
  rec.updated = new Date().toISOString();
}

// Add or update a skill from SKILL.md text. kind: added | folder | found | written | learned
export async function addSkill({ text, name, description, instructions, source, kind, task, folderSha, selftest, key: known }, helper) {
  return lock(async () => {
    let p = text ? parseSkillMd(text) : { name, description, body: instructions || '' };
    if (!p.name) throw new Error('a skill needs a name (a "name:" line or a # heading)');
    const key = known || slug(p.name);
    const all = await loadSkills();
    const created = !all[key];
    const rec = all[key] || { key, created: new Date().toISOString(), uses: 0, wins: 0, fails: 0, evidence: [], kind: kind || 'added' };
    rec.name = p.name;
    rec.description = p.description || rec.description || '';
    rec.instructions = p.body || rec.instructions || '';
    rec.source = source || rec.source || '';
    if (p.meta && p.meta.category) rec.category = String(p.meta.category).slice(0, 40);
    // "uses: a, b" in a SKILL.md = the skills it snaps onto (kept as rec.snaps: rec.uses counts uses)
    if (p.meta && p.meta.uses != null) rec.snaps = String(p.meta.uses).split(/[,\s]+/).map((x) => slug(x)).filter((x) => x && x !== key).slice(0, 12);
    if (typeof rec.uses !== 'number') rec.uses = (rec.wins || 0) + (rec.fails || 0);
    if (kind && (created || kind !== 'folder')) rec.kind = kind;
    if (folderSha) rec.folderSha = folderSha;
    if (selftest) rec.selftest = true;
    rec.enabled = rec.enabled !== false;
    rec.version = (rec.version || 0) + 1;
    stamp(rec, created ? 'added' : 'updated', `${kind || 'added'}${source ? ' from ' + source : ''}`, task);
    all[key] = rec;
    await saveAll(all, helper, kind === 'folder' || selftest ? null : rec);
    return { rec, created };
  });
}

export async function setSkill(key, patch) {
  return lock(async () => {
    const all = await loadSkills();
    if (!all[key]) return null;
    Object.assign(all[key], patch);
    await saveAll(all, null, null);
    return all[key];
  });
}

export async function removeSkill(key, helper, { quiet = false } = {}) {
  const rec = await lock(async () => {
    const all = await loadSkills();
    const r = all[key];
    delete all[key];
    await saveAll(all, null, null);
    return r;
  });
  if (rec && rec.kind === 'bundled' && !quiet) {      // a starter skill you deleted stays deleted
    const gone = (await chrome.storage.local.get(GONE))[GONE] || [];
    if (!gone.includes(key)) await chrome.storage.local.set({ [GONE]: gone.concat([key]) });
  }
  if (helper && helper.ready) await helper.call('skills.delete', { key: (rec && rec.folderKey) || key }, 10000).catch(() => {});
}

// Pick up skill folders dropped into SpiderWorkspace\skills (new or edited).
export async function syncFolder(helper) {
  if (!helper || !helper.ready) return { added: [], updated: [] };
  const r = await helper.call('skills.scan', {}, 15000);
  const added = [], updated = [];
  for (const f of r.skills || []) {
    const all = await loadSkills();
    const p = parseSkillMd(f.text);
    // The folder name finds Spider's own copies first (a learned skill's key is not its name).
    const mine = all[f.key] || Object.values(all).find((x) => x.folderKey === f.key);
    const key = mine ? mine.key : slug(p.name || f.key);
    const cur = all[key];
    if (cur && cur.folderSha === f.sha) continue;                          // seen this exact text before
    if (cur && toSkillMd(cur).trim() === f.text.trim()) {                  // Spider's own copy of it
      await setSkill(key, { folderSha: f.sha, folder: f.folder });
      continue;
    }
    const { created } = await addSkill({ text: f.text, source: cur ? cur.source : f.folder, kind: 'folder', folderSha: f.sha, key }, helper);
    await setSkill(key, { files: (f.files || []).filter((x) => x !== 'SKILL.md'), folder: f.folder, folderKey: f.key });
    (created ? added : updated).push(p.name || f.key);
  }
  return { added, updated, folder: r.folder };
}

// A link to a SKILL.md (GitHub page, raw file, or a folder that has one).
export function rawUrls(url) {
  const u = String(url || '').trim();
  const out = [];
  let m = /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|tree)\/([^/]+)\/?(.*)$/.exec(u);
  if (m) {
    const path = m[4].replace(/\/$/, '');
    if (/\.md$/i.test(path)) out.push(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}/${path}`);
    else out.push(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}/${path ? path + '/' : ''}SKILL.md`);
    return out;
  }
  m = /^https?:\/\/github\.com\/([^/]+)\/([^/#?]+)\/?$/.exec(u);
  if (m) return ['main', 'master'].map((b) => `https://raw.githubusercontent.com/${m[1]}/${m[2]}/${b}/SKILL.md`);
  out.push(u);
  if (!/\.md($|\?)/i.test(u)) out.push(u.replace(/\/?$/, '/SKILL.md'));
  return out;
}

export async function fetchSkillText(url) {
  let last = '';
  for (const u of rawUrls(url)) {
    try {
      const r = await fetch(u, { credentials: 'omit' });
      if (!r.ok) { last = `${u}: ${r.status}`; continue; }
      const t = await r.text();
      if (/^\s*</.test(t) && !/^---/.test(t.trim())) { last = `${u}: that is a web page, not a SKILL.md`; continue; }
      if (parseSkillMd(t).name) return { text: t, url: u };
      last = `${u}: no skill name in it`;
    } catch (e) { last = `${u}: ${e.message}`; }
  }
  throw new Error('could not get a SKILL.md from that link (' + last + ')');
}

// ---------------------------------------------------------------- learning by doing
const REPLAYABLE = new Set(['click', 'double_click', 'right_click', 'drag', 'type', 'select', 'key', 'goto', 'back', 'scroll', 'python',
  'desktop_controls', 'desktop_use', 'focus_window', 'open_app', 'desktop_type', 'desktop_key', 'desktop_click']);
export const replayable = (a) => REPLAYABLE.has(a);

// One step of a recipe, as recorded after it worked.
export function recipeStep(action, el, nth, url, urlAfter) {
  const a = {};
  for (const [k, v] of Object.entries(action)) if (!['id', 'why', 'replay', 'shownCode', 'sha', 'version'].includes(k) && !(k === 'target' && typeof v === 'object')) a[k] = v;
  return { action: a, target: targetFrom(el), url: pageOf(url), urlAfter: pageOf(urlAfter) };
}

export function stepWords(st) {
  const a = st.action;
  const t = st.target ? `"${st.target.label}" (${st.target.role})` : '';
  switch (a.action) {
    case 'click': return `Click ${t}`;
    case 'double_click': return `Double-click ${t}`;
    case 'right_click': return `Right-click ${t}`;
    case 'hover': return `Hover over ${t}`;
    case 'drag': return `Drag ${t || 'it'}${a.to ? ` onto [${a.to}]` : ` by ${a.dx || 0}, ${a.dy || 0}px`}`;
    case 'type': return `Type "${a.text}" into ${t}${a.submit ? ' and press Enter' : ''}`;
    case 'select': return `Choose "${a.option != null ? a.option : (a.value || '')}" in ${t}`;
    case 'key': return `Press ${a.key}`;
    case 'goto': return `Open ${a.url}`;
    case 'back': return 'Go back';
    case 'scroll': return `Scroll ${a.direction || a.dir || 'down'}`;
    case 'python': return `Run Python "${a.name || a.script}"${a.purpose ? ': ' + a.purpose : ''}`;
    default: return `${a.action} ${a.window || a.target || ''}`.trim();
  }
}

// After a task that worked: write (or refresh) the skill it taught Spider.
// finish: { marks, url } = what the page showed when the task was done (the text that appeared after
// the last step, and the page it ended on), so a replay can finish without asking the AI when the
// page shows the same again (Settings, Skills and learning: "Finish a replayed task without the AI").
export async function learn({ tid, task, trace, startUrl, summary, selftest, finish }, helper) {
  return lock(async () => {
    if (!trace || !trace.length) return null;
    const all = await loadSkills();
    const key = 'learned-' + slug(task);
    const host = hostOf(startUrl);
    const rec = all[key] || { key, created: new Date().toISOString(), uses: 0, wins: 0, fails: 0, evidence: [], kind: 'learned' };
    rec.name = String(task).replace(/\s+/g, ' ').trim().slice(0, 80);
    rec.description = `Learned by doing it${host ? ' on ' + host : ''}: ${String(task).replace(/\s+/g, ' ').slice(0, 200)}`;
    rec.instructions = [`How Spider did this (${tid}), step by step:`, ...trace.map((st, i) => `${i + 1}. ${st.url ? `On ${st.url}: ` : ''}${stepWords(st)}`),
      '', `Then read the page and finish. Last time the result was: ${String(summary || '').slice(0, 300)}`].join('\n');
    rec.recipe = { task: normTask(task), host, startUrl: pageOf(startUrl), steps: trace, learnedFrom: rec.recipe ? rec.recipe.learnedFrom : tid, updatedFrom: tid, at: new Date().toISOString(),
      finish: finish && summary ? { summary: String(summary).slice(0, 500), marks: (finish.marks || []).slice(0, 3).map((m) => String(m).slice(0, 200)), url: pageOf(finish.url || '') } : null };
    rec.source = 'learned:' + tid;
    rec.kind = 'learned';
    rec.enabled = rec.enabled !== false;
    if (selftest) rec.selftest = true;
    rec.wins = (rec.wins || 0) + 1;
    rec.uses = (typeof rec.uses === 'number' ? rec.uses : 0) + 1;
    rec.version = (rec.version || 0) + 1;
    stamp(rec, 'passed', `learned from ${tid} (${trace.length} steps)`, tid);
    all[key] = rec;
    await saveAll(all, helper, selftest ? null : rec);
    return rec;

  });}

// A skill was used in a task: did it help? (counts toward Tested / Reusable)
export async function recordUse(key, ok, tid, text) {
  return lock(async () => {
    const all = await loadSkills();
    const rec = all[key];
    if (!rec) return null;
    rec.uses = (typeof rec.uses === 'number' ? rec.uses : 0) + 1;
    if (ok === true) rec.wins = (rec.wins || 0) + 1;
    if (ok === false) rec.fails = (rec.fails || 0) + 1;
    stamp(rec, ok === true ? 'passed' : ok === false ? 'failed' : 'used', text || '', tid);
    await saveAll(all, null, null);
    return rec;
  });
}

// Same task, same site: the recipe can replay it.
export async function recipeFor(task, url) {
  const all = await loadSkills();
  const want = normTask(task), host = hostOf(url);
  const hits = Object.values(all).filter((r) => r.enabled !== false && r.recipe && r.recipe.task === want && (!r.recipe.host || r.recipe.host === host));
  hits.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
  return hits[0] || null;
}

// Word endings off, so "monetized", "monetizing" and "monetization" all match (skills only).
const SUFFIX = ['izations', 'ization', 'ations', 'ation', 'ments', 'ment', 'izing', 'ized', 'izes', 'ize', 'ings', 'ing',
  'ions', 'ion', 'ers', 'er', 'ies', 'ied', 'es', 'ed', 'ly', 's', 'e'];
export function stem(w) {
  w = String(w).toLowerCase().replace(/'s$/, '');
  for (const x of SUFFIX) {
    if (w.length - x.length >= 3 && w.endsWith(x)) return x === 'ations' || x === 'ation' ? w.slice(0, -x.length) + 'at' : (x === 'ies' || x === 'ied' ? w.slice(0, -x.length) + 'y' : w.slice(0, -x.length));
  }
  return w;
}
const stemmed = (t) => (String(t || '').toLowerCase().match(/[a-z0-9][a-z0-9'-]*/g) || []).map(stem).join(' ');

// The skills that fit a task, as lines for the brain (best first).
export async function promptLines(task, k = 4) {
  const all = Object.values(await loadSkills()).filter((r) => r.enabled !== false);
  if (!all.length) return [];
  const docs = all.map((r) => ({ url: 'skill:' + r.key, title: r.name, text: stemmed(`${r.name.replace(/-/g, ' ')} ${r.description} ${String(r.instructions || '').slice(0, 400)}`) }));
  // Only skills that clearly fit: a weak word match (an unrelated skill sharing "price" or "find")
  // would just be noise in the AI's first message.
  const top = bm25Top(stemmed(task), docs, k * 2, 1).filter((t, i, a) => t.score >= 5.5 && t.score >= 0.45 * a[0].score);
  const out = [];
  for (const t of top) {
    const r = all.find((x) => 'skill:' + x.key === t.url);
    if (!r || out.some((l) => l.includes(`"${r.key}"`))) continue;
    out.push(`- skill "${r.key}": ${r.description || r.name} (${stageOf(r)}, worked ${r.wins || 0} time(s)${r.recipe ? ', can replay its saved steps' : ''})`);
    if (out.length >= k) break;
  }
  return out;
}

// Every skill's name, grouped (learned ones are left out: there can be hundreds). The AI reads this
// list and can open any skill with use_skill, even when no word of the task matched it.
export async function indexLine(max = 40) {
  const all = Object.values(await loadSkills()).filter((r) => r.enabled !== false && r.kind !== 'learned' && !r.selftest);
  if (!all.length) return '';
  const groups = new Map();
  for (const r of all.slice(0, max)) {
    const g = r.category || (r.kind === 'bundled' ? 'starter' : 'yours');
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(r.key);
  }
  return [...groups].map(([g, keys]) => `[${g}] ${keys.join(', ')}`).join('; ');
}

export async function getSkill(nameOrKey) {
  const all = await loadSkills();
  return all[nameOrKey] || all[slug(nameOrKey)] || Object.values(all).find((r) => r.name.toLowerCase() === String(nameOrKey).toLowerCase()) || null;
}

export async function clearSelftest(helper) {
  const gone = await lock(async () => {
    const all = await loadSkills();
    const g = Object.entries(all).filter(([, r]) => r.selftest);
    for (const [k] of g) delete all[k];
    if (g.length) await saveAll(all, helper, null);
    return g;
  });
  if (helper && helper.ready) for (const [k, r] of gone) await helper.call('skills.delete', { key: r.folderKey || k }, 10000).catch(() => {});
  return gone.length;
}

// ---------------------------------------------------------------- starter skills (they come with Spider)
function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16);
}

export const fingerprint = (rec) => fnv(toSkillMd(rec));

// Adds the skills in extension/skills that you don't have yet. A newer version
// replaces an older one only if you haven't edited it; one you deleted stays deleted.
export async function installBundled(helper) {
  const added = [], updated = [];
  let index;
  try { index = await (await fetch(chrome.runtime.getURL('skills/index.json'))).json(); } catch (e) { return { added, updated }; }
  const gone = (await chrome.storage.local.get(GONE))[GONE] || [];
  const retired = [];
  for (const [k, into] of Object.entries(index.retired || {})) {     // skills merged into others in a newer pack
    const cur = (await loadSkills())[k];
    if (!cur || cur.kind !== 'bundled') continue;
    if (cur.bundled && fnv(toSkillMd(cur)) !== cur.bundled.mine) { await setSkill(k, { kind: 'added' }); continue; }   // you edited it: yours now
    await removeSkill(k, helper, { quiet: true });
    retired.push(`${k} (now in ${into})`);
  }
  for (const k of index.skills || []) {
    if (gone.includes(k)) continue;
    let text;
    try { text = await (await fetch(chrome.runtime.getURL(`skills/${k}/SKILL.md`))).text(); } catch (e) { continue; }
    const p = parseSkillMd(text);
    if (!p.name) continue;
    const snaps = p.meta && p.meta.uses != null ? String(p.meta.uses).split(/[,\s]+/).map((x) => slug(x)).filter((x) => x && x !== k).slice(0, 12) : [];
    const fp = fnv(toSkillMd({ name: p.name, description: p.description, category: p.meta && p.meta.category ? String(p.meta.category).slice(0, 40) : '', snaps, instructions: p.body }));
    const cur = (await loadSkills())[k];
    if (cur) {
      if (cur.kind !== 'bundled' || !cur.bundled) continue;            // yours now
      if (cur.bundled.fp === fp) continue;                              // nothing new
      if (fnv(toSkillMd(cur)) !== cur.bundled.mine) continue;           // you edited it: keep yours
    }
    const { rec } = await addSkill({ text, kind: 'bundled', source: `Spider starter skills ${index.version}`, key: k }, helper);
    await setSkill(k, { bundled: { fp, mine: fnv(toSkillMd(rec)), version: index.version } });
    (cur ? updated : added).push(p.name);
  }
  return { added, updated, retired, version: index.version, categories: index.categories || [] };
}

// ---------------------------------------------------------------- a whole repo of skills
// A GitHub repo (or a folder in one) can hold many skills: every SKILL.md in it is
// added, with the small files next to each one (scripts, notes). Public repos only.
export const GH = { api: 'https://api.github.com', raw: 'https://raw.githubusercontent.com' };

export function repoOf(url) {
  const m = /^https?:\/\/github\.com\/([^/\s]+)\/([^/#?\s]+?)(?:\.git)?(?:\/(?:tree|blob)\/([^/\s]+)\/?([^#?\s]*))?\/?(?:[#?].*)?$/.exec(String(url || '').trim());
  if (!m) return null;
  return { owner: m[1], repo: m[2], branch: m[3] || '', path: (m[4] || '').replace(/\/?SKILL\.md$/i, '').replace(/\/$/, '') };
}

async function getJson(u) {
  const r = await fetch(u, { credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) throw new Error(`GitHub answered ${r.status}${r.status === 403 ? ' (too many lookups: try again in an hour)' : ''}`);
  return r.json();
}
async function getText(u) {
  const r = await fetch(u, { credentials: 'omit' });
  if (!r.ok) throw new Error(`${u}: ${r.status}`);
  return r.text();
}

export async function repoSkills(url, { maxSkills = 40, maxFiles = 12, maxBytes = 200000 } = {}) {   // maxSkills: Settings, Skills and learning
  const r = repoOf(url);
  if (!r) return null;
  const base = `${GH.api}/repos/${r.owner}/${r.repo}`;
  const branch = r.branch || (await getJson(base)).default_branch || 'main';
  const tree = await getJson(`${base}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  const files = (tree.tree || []).filter((x) => x.type === 'blob' && !/(^|\/)(node_modules|\.git|vendor)\//.test(x.path));
  const under = r.path ? r.path + '/' : '';
  const dirs = files.filter((x) => (x.path + '/').startsWith(under) && /(^|\/)SKILL\.md$/i.test(x.path)).map((x) => x.path.replace(/\/?SKILL\.md$/i, ''));
  const out = [];
  for (const dir of dirs.slice(0, maxSkills)) {
    const pre = dir ? dir + '/' : '';
    const text = await getText(`${GH.raw}/${r.owner}/${r.repo}/${branch}/${pre}SKILL.md`);
    const extra = {};
    const near = files.filter((x) => x.path.startsWith(pre) && !/(^|\/)SKILL\.md$/i.test(x.path)
      && x.path.slice(pre.length).split('/').length <= 2 && /\.(py|md|txt|json|csv)$/i.test(x.path) && (x.size || 0) <= maxBytes
      && !dirs.some((d) => d !== dir && d.length > dir.length && x.path.startsWith(d + '/')));
    for (const f of near.slice(0, maxFiles)) {
      try { extra[f.path.slice(pre.length).split('/').pop()] = await getText(`${GH.raw}/${r.owner}/${r.repo}/${branch}/${f.path}`); } catch (e) { /* skip that file */ }
    }
    out.push({ dir, url: `https://github.com/${r.owner}/${r.repo}/tree/${branch}/${dir}`, text, files: extra });
  }
  return { repo: `${r.owner}/${r.repo}`, branch, skills: out, more: Math.max(0, dirs.length - maxSkills) };
}

// Add every skill in a repo. The scripts are saved next to each skill (needs the
// helper); they still only run through the Python card, like any Python.
// maxSkills, maxFiles, maxBytes: Settings (Skills and learning; Sizes and amounts).
export async function addRepo(url, helper, { kind = 'added', task = '', maxSkills = 40, maxFiles = 12, maxBytes = 200000 } = {}) {
  const found = await repoSkills(url, { maxSkills: Math.max(1, Math.min(1000, Number(maxSkills) || 40)),
    maxFiles: Math.max(0, Math.min(1000, maxFiles == null ? 12 : Number(maxFiles))), maxBytes: Math.max(1000, Number(maxBytes) || 200000) });
  if (!found || !found.skills.length) return null;
  const recs = [];
  for (const sk of found.skills) {
    if (!parseSkillMd(sk.text).name) continue;
    const { rec, created } = await addSkill({ text: sk.text, kind, source: sk.url, task }, helper);
    const names = Object.keys(sk.files);
    if (names.length && helper && helper.ready) {
      await helper.call('skills.write', { key: rec.key, files: sk.files }, 15000).catch(() => {});
      await setSkill(rec.key, { files: names });
    }
    recs.push(Object.assign({}, rec, { created, scripts: names.filter((n) => /\.py$/i.test(n)) }));
  }
  return { repo: found.repo, recs, more: found.more };
}

// ---------------------------------------------------------------- guessing from experience
const tokens = (t) => normTask(t).split(' ').filter(Boolean);

// Line two tasks up word by word. The parts that differ become swaps ("blue" -> "red").
export function taskSwaps(oldTask, newTask) {
  const a = tokens(oldTask), b = tokens(newTask);
  const n = a.length, m = b.length;
  if (!n || !m || n > 60 || m > 60) return null;
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const swaps = [];
  let i = 0, j = 0, ra = [], rb = [];
  const flush = () => { if (ra.length || rb.length) swaps.push([ra.join(' '), rb.join(' ')]); ra = []; rb = []; };
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { flush(); i++; j++; }
    else if (j < m && (i === n || L[i][j + 1] >= L[i + 1][j])) { rb.push(b[j]); j++; }
    else { ra.push(a[i]); i++; }
  }
  flush();
  return { swaps, share: L[0][0] / Math.max(n, m), changed: swaps.reduce((c, [x, y]) => c + tokens(x).length + tokens(y).length, 0) };
}

// The learned skill most like this task (same site), if it is close enough to try.
export async function guessRecipe(task, url, selftest = false) {
  const host = hostOf(url), want = normTask(task);
  let best = null;
  for (const r of Object.values(await loadSkills())) {
    if (r.enabled === false || !r.recipe || !(r.recipe.steps || []).length || !!r.selftest !== !!selftest) continue;
    if (r.recipe.host && r.recipe.host !== host) continue;
    if (r.recipe.task === want) continue;                                     // exact: that is a replay, not a guess
    const d = taskSwaps(r.recipe.task, task);
    if (!d || d.share < 0.7 || !d.swaps.length || d.changed > 4) continue;
    if (!best || d.share > best.share || (d.share === best.share && String(r.updated) > String(best.rec.updated))) best = { rec: r, swaps: d.swaps, share: d.share };
  }
  return best;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function caseLike(sample, word) {
  if (sample === sample.toUpperCase() && sample !== sample.toLowerCase()) return word.toUpperCase();
  if (sample[0] && sample[0] === sample[0].toUpperCase() && sample[0] !== sample[0].toLowerCase()) return word.charAt(0).toUpperCase() + word.slice(1);
  return word;
}

// Swap words in a piece of text, keeping its capitals and its separators (a-b, a+b, a b).
export function swapText(text, swaps) {
  let out = String(text == null ? '' : text);
  for (const [from, to] of swaps) {
    if (!from) continue;
    const parts = from.split(' ').map(esc);
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${parts.join('([\\s_+-]|%20)+')})(?=$|[^\\p{L}\\p{N}])`, 'giu');
    out = out.replace(re, (m, pre, hit) => {
      const sep = (hit.match(/[\s_+-]|%20/) || [' '])[0];
      return pre + caseLike(hit, to.split(' ').join(sep));
    });
  }
  return out;
}

export function swapSteps(steps, swaps) {
  return JSON.parse(JSON.stringify(steps)).map((st) => {
    const a = st.action;
    for (const k of ['text', 'value', 'option', 'url']) if (typeof a[k] === 'string') a[k] = swapText(a[k], swaps);
    if (st.target && st.target.label) st.target.label = swapText(st.target.label, swaps);
    if (st.url) st.url = swapText(st.url, swaps);
    if (st.urlAfter) st.urlAfter = swapText(st.urlAfter, swaps);
    return st;
  });
}

function editRatio(x, y) {
  if (x === y) return 1;
  const n = x.length, m = y.length;
  if (!n || !m) return 0;
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = [i];
    for (let j = 1; j <= m; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[m] / Math.max(n, m);
}

// How alike two labels are, 0..1: shared words, or a small spelling change.
export function alike(a, b) {
  const A = new Set(tokens(a)), B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let common = 0;
  for (const w of A) if (B.has(w)) common++;
  const words = common / (A.size + B.size - common);
  const spell = editRatio([...A].join(' '), [...B].join(' '));
  return Math.max(words, spell >= 0.85 ? spell : 0);
}

// The closest control to a saved label, when it is clearly the closest.
export function closest(label, items) {
  const scored = items.map((e) => ({ item: e, score: alike(label, e.label) })).sort((x, y) => y.score - x.score);
  if (!scored.length || scored[0].score < 0.6) return null;
  const second = scored.find((x) => norm(x.item.label) !== norm(scored[0].item.label));
  if (second && scored[0].score - second.score < 0.2) return null;
  return scored[0];
}
