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

export { BLOCKS, byId };
