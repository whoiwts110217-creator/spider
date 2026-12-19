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
  const envs = [];
  const local = await loadEvidence();
  for (const slot of Object.values(local)) envs.push({ env: slot.env, records: slot.records, source: 'this PC' });
  const lab = await labEvidence();
  if (lab && lab.records && !local[lab.env.id]) envs.push({ env: lab.env, records: lab.records, source: 'shipped', generated: lab.generated });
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
