// status.js -- turns recorded evidence into MILLENNIUM colours. Nothing else
// can make a piece GREEN: only a passing test, in that environment, on this
// version of Spider.

import { BLOCKS, byId } from './blocks.js';
import { VERSION, loadEvidence, labEvidence } from './records.js';

export const COLORS = { GREEN: '#51cf66', YELLOW: '#fcc419', RED: '#ff6b6b', GRAY: '#868e96' };
export const MEANING = {
  GREEN: 'passed its recorded test in this environment, on this version',
  YELLOW: 'built, but not proven in this environment yet',
  RED: 'its latest test failed here (see why)',
  GRAY: 'intended, nothing built yet',
};

export function latest(records) {
  const m = new Map();
  for (const r of records || []) {
    const cur = m.get(r.block);
    if (!cur || String(r.at) >= String(cur.at)) m.set(r.block, r);
  }
  return m;
}

function own(block, last, version) {
  if (block.gray) return { color: 'GRAY', why: block.gray };
  const r = last.get(block.id);
  if (!r) return { color: 'YELLOW', why: 'built, not tested in this environment' + (block.realOnly ? ' - ' + block.realOnly : '') };
  if (r.version !== version) {
    return { color: 'YELLOW', rec: r, why: `last tested on Spider ${r.version} (${r.pass === true ? 'passed' : r.pass === false ? 'failed' : 'not finished'}); run it again on ${version}` };
  }
  if (r.pass === true) return { color: 'GREEN', rec: r, why: r.detail };
  if (r.pass === false) return { color: 'RED', rec: r, why: r.detail };
  return { color: 'YELLOW', rec: r, why: r.detail || 'not run' };
}

// { id: { color, why, rec, deps: [{id, color}] } } for one environment's records.
export function board(records, version = VERSION) {
  const last = latest(records);
  const out = {};
  for (const b of BLOCKS) out[b.id] = own(b, last, version);
  for (const b of BLOCKS) {
    const s = out[b.id];
    s.deps = b.deps.map((d) => ({ id: d, color: out[d] ? out[d].color : 'GRAY' }));
    const weak = s.deps.filter((d) => d.color !== 'GREEN');
    if (b.composite && s.color === 'GREEN' && weak.length) {
      s.color = 'YELLOW';
      s.why = `its own test passed, but it depends on ${weak.map((d) => `${d.id} (${d.color})`).join(', ')}`;
    }
    s.blockedBy = s.deps.filter((d) => d.color === 'RED').map((d) => d.id);
  }
  return out;
}

export function counts(bd) {
  const c = { GREEN: 0, YELLOW: 0, RED: 0, GRAY: 0 };
  for (const s of Object.values(bd)) c[s.color]++;
  return c;
}

// Every environment that has evidence: this PC (from your self-tests and
// checks) and the lab (shipped with this version of Spider).
export async function environments() {
  const local = await loadEvidence();
  const lab = await labEvidence();
  return mergeEnvironments(local, lab);
}
// 6.6.1: a run in the lab's own environment (a lab run or a demo) adds to the results shipped with Spider
// instead of hiding them: the shipped ones go underneath, each marked shipped, and every piece keeps its
// newest result. A partial run ("Prove this piece again") changes only the pieces it tested.
export function mergeEnvironments(local, lab) {
  const envs = [];
  for (const slot of Object.values(local || {})) envs.push({ env: slot.env, records: slot.records, source: 'this PC' });
  if (lab && lab.records) {
    const shipped = lab.records.map((r) => Object.assign({ shipped: true }, r));
    const mine = envs.find((e) => e.env.id === lab.env.id);
    if (mine) Object.assign(mine, { records: shipped.concat(mine.records), source: 'this browser, over the results shipped with Spider', generated: lab.generated });
    else envs.push({ env: lab.env, records: shipped, source: 'shipped', generated: lab.generated });
  }
  envs.sort((a, b) => (a.env.lab ? 1 : 0) - (b.env.lab ? 1 : 0));
  return envs;
}

// ---- 5.0: the chain behind a piece (MILLENNIUM draws it and lists what blocks it)
const USERS = {};
for (const b of BLOCKS) for (const d of b.deps) (USERS[d] = USERS[d] || []).push(b.id);
export function usersOf(id) { return (USERS[id] || []).slice(); }

// Every piece reachable one way, nearest first: [{ id, depth }].
function walk(id, next) {
  const out = [], depth = { [id]: 0 }, q = [id];
  while (q.length) {
    const x = q.shift();
    for (const y of next(x) || []) if (!(y in depth)) { depth[y] = depth[x] + 1; out.push({ id: y, depth: depth[y] }); q.push(y); }
  }
  return out;
}
// What a piece stands on (up) and what stands on it (down).
export function chainOf(id) {
  if (!byId[id]) return { up: [], down: [] };
  return { up: walk(id, (x) => (byId[x] ? byId[x].deps : [])), down: walk(id, (x) => USERS[x]) };
}
const RANK = { RED: 0, YELLOW: 1, GRAY: 2, GREEN: 3 };
// The pieces under it that are not green in one environment's board: failing
// first, then not proven, then not built; nearest first.
export function blockersOf(id, bd) {
  if (!bd) return [];
  return chainOf(id).up.filter((x) => bd[x.id] && bd[x.id].color !== 'GREEN')
    .map((x) => ({ id: x.id, depth: x.depth, color: bd[x.id].color, why: bd[x.id].why || '' }))
    .sort((a, b) => RANK[a.color] - RANK[b.color] || a.depth - b.depth || a.id.localeCompare(b.id));
}
// The connections inside a piece's chain, each from the piece that is needed to the one that needs it.
export function chainEdges(id) {
  if (!byId[id]) return [];
  const c = chainOf(id);
  const up = new Set([id, ...c.up.map((x) => x.id)]);
  const down = new Set([id, ...c.down.map((x) => x.id)]);
  const out = [];
  for (const x of up) for (const d of byId[x].deps) if (up.has(d)) out.push({ from: d, to: x, side: 'up', direct: x === id });
  for (const x of down) for (const d of byId[x].deps) if (down.has(d)) out.push({ from: d, to: x, side: 'down', direct: d === id });
  return out;
}

export { BLOCKS, byId };

// ---- 6.6: what needs work (MILLENNIUM's "Needs work" view, and "Spider, which parts of you aren't working?")
// The next repair for a piece that is not green, in words: what to do first. A failing piece that stands on
// another failing piece points at the one furthest down that fails on its own (fix it first); otherwise the
// words come from what its own test said.
const clip = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
export function rootsUnder(id, bd) {
  const red = chainOf(id).up.filter((x) => bd[x.id] && bd[x.id].color === 'RED');
  const roots = red.filter((x) => !chainOf(x.id).up.some((y) => bd[y.id] && bd[y.id].color === 'RED'));
  return roots.sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id)).map((x) => x.id);
}
export function repairFor(id, bd) {
  const b = byId[id], s = bd && bd[id];
  if (!b || !s || s.color === 'GREEN') return '';
  if (s.color === 'GRAY') return `Not built yet: ${b.gray}`;
  const why = String(s.why || '');
  if (s.color === 'RED') {
    const roots = rootsUnder(id, bd);
    if (roots.length) return `First repair ${roots[0]} (${byId[roots[0]].name}): it fails here too, and this piece stands on it.${roots.length > 1 ? ` Then ${roots.slice(1, 3).join(', ')}.` : ''}`;
    if (/tkinter|tcl\/tk/i.test(why)) return 'Repair Python: re-run its installer, choose Modify, tick "tcl/tk and IDLE", then Prove it on this PC again.';
    if (/helper/i.test(why) && /not set up|not connected|no answer|not reached|could not reach|isn'?t running|is not running|not installed|disconnected/i.test(why)) {
      return 'Set up the helper (Settings, Python helper: Install), then Prove it on this PC again.';
    }
    if (/timed? ?out|timeout|ran out of time/i.test(why)) return 'It ran out of time: close other busy tabs and Prove it on this PC again; if it times out twice, Report a problem sends its details.';
    if (/not allowed|denied|permission|refused|blocked/i.test(why)) return `Something refused it ("${clip(why, 90)}"): check the setting or permission it names, then Prove it on this PC again.`;
    return `Its test said: "${clip(why, 120)}". Fix that, then Prove it on this PC again (Report a problem sends the details if it keeps failing).`;
  }
  if (/^last tested on Spider/.test(why)) return 'Prove it on this PC again: its last test was on an older Spider.';
  if (/needs your click/i.test(why)) return 'Prove it on this PC and stay to click when it asks: its test needs your click.';
  if (/^its own test passed, but it depends on/.test(why)) {
    const weak = (s.deps || []).filter((d) => d.color !== 'GREEN').map((d) => d.id);
    return `Its own test passed; make ${weak.slice(0, 3).join(', ')} green first.`;
  }
  if (b.realOnly) return `Proof from real use: ${b.realOnly}.`;
  return 'Prove it on this PC (the Spider panel) to test it here.';
}

// Every piece that fails (RED) or is not proven here yet (YELLOW), failing first, then the ones the most
// pieces stand on: [{ id, name, color, why, repair, holds }].
export function needsWork(bd) {
  if (!bd) return [];
  return BLOCKS.filter((b) => bd[b.id] && (bd[b.id].color === 'RED' || bd[b.id].color === 'YELLOW'))
    .map((b) => ({ id: b.id, name: b.name, color: bd[b.id].color, why: bd[b.id].why || '', repair: repairFor(b.id, bd), holds: chainOf(b.id).down.length }))
    .sort((a, b) => RANK[a.color] - RANK[b.color] || b.holds - a.holds || a.id.localeCompare(b.id));
}

export function needsWorkWords(bd, where) {
  const list = needsWork(bd);
  const red = list.filter((x) => x.color === 'RED'), yellow = list.filter((x) => x.color === 'YELLOW');
  const at = where ? `On ${where}: ` : '';
  if (!list.length) return `${at}every built piece is green: nothing needs work.`;
  const parts = [];
  if (red.length) parts.push(`${red.length} piece${red.length === 1 ? '' : 's'} fail${red.length === 1 ? 's' : ''} (red)`);
  if (yellow.length) parts.push(`${yellow.length} ${yellow.length === 1 ? 'is' : 'are'} not proven here yet (yellow)`);
  const first = list[0];
  return `${at}${parts.join(' and ')}. First: ${first.id} (${first.name}${first.holds ? `, ${first.holds} piece${first.holds === 1 ? '' : 's'} stand on it` : ''}). ${first.repair}`;
}

// "Spider, which parts of you aren't working?", "Which parts of your system need work?", "what's broken in
// you": a question about Spider's own parts, answered on this PC (MILLENNIUM, filtered), never sent as a task.
// Narrow on purpose: the parts must be Spider's ("of you", "your parts", "your system", "in Spider").
const MINE = /\b(?:parts?|pieces?|bits?|components?)\s+(?:of\s+)?(?:you|yourself|yours|spider)(?![\w-])|\b(?:your|spider'?s)\s+(?:own\s+)?(?:parts?|pieces?|system|components?|bits?|self)\b|\b(?:in|with|on|inside)\s+(?:you|yourself|spider)(?![\w-])/i;
const NOT_OK = /\b(?:aren'?t|are\s+not|isn'?t|is\s+not|not)\s+working\b|\bbroken\b|\bfail(?:ing|ed|s)?\b|\bneeds?\s+(?:work|fixing|repair|attention)\b|\bwrong\b|\b(?:red|yellow)\b|\bnot\s+proven\b/i;
export function isNeedsWorkAsk(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 160 || /\n/.test(t) || /https?:\/\/|www\./i.test(t)) return false;
  return MINE.test(t) && NOT_OK.test(t);
}
