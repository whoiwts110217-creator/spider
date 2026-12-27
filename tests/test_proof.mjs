// test_proof.mjs -- 6.6.1 "Proof you can hold": proving one piece again runs only its checks and what they need,
// adds to an environment's results instead of replacing them, and a piece's newest result is never trimmed away.
//   node --test tests/test_proof.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import * as CK from '../extension/lib/checks.js';
import { trimEvidence } from '../extension/lib/records.js';
import { mergeEnvironments, board } from '../extension/lib/status.js';
import { BLOCKS } from '../extension/lib/blocks.js';

const src = readFileSync(new URL('../extension/lib/selftest.js', import.meta.url), 'utf8');

test('6.6.1: a page check brings "tab" along; "views" brings "agent"; "replay" and "guess" bring "approve"', () => {
  const p = CK.planFor({ blocks: 'BR-CLICK' });
  assert.deepEqual([p.only, p.mine, p.brought], [['tab', 'click'], ['click'], ['tab']]);
  assert.equal(CK.planWords(p), `Runs 2 of Prove it's ${CK.TESTS.length} checks: "Click a button with real (trusted) input; the page confirms it". ` +
    '"Open a page and take hold of the tab" comes along first: it needs it.');
  assert.deepEqual(CK.planFor({ blocks: 'UI-DOHERE' }).only, ['agent', 'views']);
  const r = CK.planFor({ blocks: 'SKL-REPLAY' });
  assert.deepEqual([r.only, r.clicks], [['approve', 'replay'], true]);
  assert.match(CK.planWords(r), /A step needs your click on Allow\.$/);
  assert.deepEqual(CK.planFor({ blocks: ['BR-CLICK', 'BR-TYPE'] }).only, ['tab', 'click', 'type'], 'two pieces share what they need, once');
  assert.deepEqual(CK.planFor({ blocks: 'BR-TAB' }).brought, [], 'the tab check needs nothing else');
  assert.deepEqual(CK.planFor({ checks: ['guess', 'nonsense'] }).only, ['approve', 'guess'], 'an unknown check is left out');
  assert.equal(CK.planFor({ blocks: 'DK-OCR' }).desktop, true);
  assert.deepEqual(CK.planFor({ blocks: 'UI-ONE' }).only, [], 'a piece no check covers has nothing to run');
  assert.equal(CK.planWords(CK.planFor({ blocks: 'UI-ONE' })), '');
});

test('6.6.1: NEEDS is complete: a check that uses what another sets up lists it (read from selftest.js)', () => {
  const heads = [...src.matchAll(/\n {2}(?:async )?([A-Za-z_]+)\([^)]*\) \{/g)].map((m) => ({ name: m[1], at: m.index }));
  const body = {};
  heads.forEach((h, i) => { body[h.name] = src.slice(h.at, i + 1 < heads.length ? heads[i + 1].at : src.length); });
  const map = Object.fromEntries([...(/const map = \{([^}]*)\}/.exec(src) || ['', ''])[1].matchAll(/'([^']+)': '([^']+)'/g)].map((m) => [m[1], m[2]]));
  const viaTab = Object.keys(body).filter((n) => !n.startsWith('t_') && n !== 'run' && /this\.tab\b/.test(body[n]));
  const uses = (b, re, helpers = []) => re.test(b) || helpers.some((h) => new RegExp(`this\\.${h}\\(`).test(b));
  const missing = [];
  for (const t of CK.TESTS) {
    const b = body[t.id === 'desktop' ? 'desktop' : (map[t.id] || 't_' + t.id)] || '';
    const need = new Set(CK.NEEDS[t.id] || []);
    if (t.id !== 'tab' && uses(b, /this\.tab\b/, viaTab) && !need.has('tab')) missing.push(`${t.id} needs tab`);
    if (t.id !== 'agent' && /this\.agentTid\b/.test(b) && !need.has('agent')) missing.push(`${t.id} needs agent`);
    if (t.id !== 'approve' && /getSkill\('learned-' \+ SK\.slug\(this\.approveTask\)\)/.test(b) && !need.has('approve')) missing.push(`${t.id} needs approve`);
  }
  assert.ok(viaTab.includes('observe'), 'observe() works in this.tab');
  assert.deepEqual(missing, []);
  for (const [id, needs] of Object.entries(CK.NEEDS)) {
    const at = CK.TESTS.findIndex((t) => t.id === id);
    for (const n of needs) assert.ok(CK.TESTS.findIndex((t) => t.id === n) < at, `${n} runs before ${id}`);
  }
});

test('6.6.1: over the limit, each piece keeps its newest result; the oldest others go first', () => {
  const at = (i) => new Date(Date.UTC(2026, 11, 27, 0, 0, i)).toISOString();
  const recs = [{ block: 'OLD-ONE', pass: true, at: at(0) }];
  for (let i = 1; i <= 12; i++) recs.push({ block: 'BUSY', pass: i % 2 === 0, at: at(i) });
  const kept = trimEvidence(recs, 5);
  assert.equal(kept.length, 5);
  assert.deepEqual(kept.map((r) => r.block), ['OLD-ONE', 'BUSY', 'BUSY', 'BUSY', 'BUSY'], 'the piece proven once is still there');
  assert.equal(kept[kept.length - 1].at, at(12), 'the newest of the busy piece stays');
  assert.deepEqual(kept.slice(1).map((r) => r.at), [at(9), at(10), at(11), at(12)], 'then the newest others, in time order');
  assert.equal(trimEvidence(recs, 50), recs, 'under the limit nothing changes');
});

test('6.6.1: a run in the lab environment adds to the shipped results instead of hiding them', () => {
  const labEnv = { id: 'lab', label: 'Lab', lab: true };
  const shipped = { env: labEnv, generated: '2026-12-27T15:00:00+00:00', records: [
    { block: 'BR-TAB', pass: true, at: '2026-12-27T15:00:00+00:00', version: '9.9.9' },
    { block: 'BR-CLICK', pass: true, at: '2026-12-27T15:00:01+00:00', version: '9.9.9' },
    { block: 'UI-ONE', pass: true, at: '2026-12-27T15:00:02+00:00', version: '9.9.9' }] };
  const local = { lab: { env: labEnv, records: [{ block: 'BR-CLICK', pass: false, detail: 'missed', at: '2026-12-27T16:00:00.000Z', version: '9.9.9' }] },
    'windows-hp-chrome': { env: { id: 'windows-hp-chrome', label: 'HP' }, records: [{ block: 'BR-TAB', pass: true, at: '2026-12-27T16:00:00.000Z', version: '9.9.9' }] } };
  const envs = mergeEnvironments(local, shipped);
  assert.deepEqual(envs.map((e) => e.env.id), ['windows-hp-chrome', 'lab'], 'this PC first, the lab after, one lab environment');
  const lab = envs[1];
  assert.equal(lab.records.length, 4);
  assert.deepEqual(lab.records.map((r) => !!r.shipped), [true, true, true, false]);
  const bd = board(lab.records, '9.9.9');
  assert.deepEqual([bd['BR-TAB'].color, bd['BR-CLICK'].color, bd['UI-ONE'].color], ['GREEN', 'RED', 'GREEN'], 'only the piece tested again changed');
  assert.equal(envs[0].records.length, 1, 'shipped lab results never join another environment');
  assert.ok(!envs[0].records[0].shipped);
  const alone = mergeEnvironments({}, shipped);
  assert.deepEqual([alone.length, alone[0].source, alone[0].records.every((r) => r.shipped)], [1, 'shipped', true]);
  assert.deepEqual(mergeEnvironments(local, null).map((e) => e.records.length), [1, 1], 'no shipped file: only what this browser has');
});

test('6.6.1: every piece a check names exists', () => {
  const ids = new Set(BLOCKS.map((b) => b.id));
  for (const t of CK.TESTS) for (const b of t.blocks) assert.ok(ids.has(b), `${t.id} proves ${b}, which is not a piece`);
});

import * as PF from '../extension/lib/proof.js';
import { createHash } from 'node:crypto';
const ROOTDIR = new URL('../', import.meta.url);
const hash12 = (t) => createHash('sha256').update(t).digest('hex').slice(0, 12);

test('6.6.1: every line range MILLENNIUM shows hashes as listed, read the way the "source" check reads it', () => {
  const cache = {};
  const lines = (f) => (cache[f] = cache[f] || PF.linesOf(readFileSync(new URL(f, ROOTDIR), 'utf8')));
  let n = 0;
  const bad = [];
  for (const [id, list] of Object.entries(PF.SOURCE)) {
    for (const x of list) {
      n++;
      assert.ok(x.from >= 1 && x.to >= x.from && x.to <= lines(x.file).length, `${id}: ${x.file} ${x.from}-${x.to} is inside the file`);
      if (hash12(PF.rangeText(lines(x.file), x)) !== x.hash) bad.push(`${id} ${x.file} ${x.from}-${x.to}`);
    }
  }
  for (const [id, c] of Object.entries(PF.CHECKS)) if (hash12(PF.rangeText(lines(c.file), c)) !== c.hash) bad.push(`check ${id}`);
  for (const [id, list] of Object.entries(PF.LAB)) for (const x of list) if (x.from && hash12(PF.rangeText(lines(x.file), x)) !== x.hash) bad.push(`lab ${id} ${x.test}`);
  assert.deepEqual(bad, [], 'run python tools/make_lego.py');
  assert.ok(n > 350, `${n} line ranges`);
  // and a changed line is caught
  const x = PF.SOURCE['BR-TAB'][0];
  const changed = lines(x.file).slice();
  changed[x.from] = changed[x.from] + ' ';
  assert.notEqual(hash12(PF.rangeText(changed, x)), x.hash);
});

test('6.6.1: every built piece says where its code is, and each check where its own is', () => {
  const none = BLOCKS.filter((b) => !b.gray && b.src.length && !(PF.SOURCE[b.id] || []).length).map((b) => b.id);
  assert.deepEqual(none, []);
  for (const t of CK.TESTS) assert.ok(PF.CHECKS[t.id] && PF.CHECKS[t.id].fn, `the "${t.id}" check's code is listed`);
  const tab = PF.SOURCE['BR-TAB'][0];
  assert.equal(PF.sourceLine(tab), `lib/tab.js · Tab.attach · lines ${tab.from}-${tab.to} · #${tab.hash}`);
  assert.ok(PF.touchWords('BR-TAB')[0].startsWith('Chrome\'s debugger'), 'the tab piece touches the debugger');
  const pr = PF.proofOf('BR-TAB');
  assert.deepEqual(pr.checks.map((c) => c.id), ['tab']);
  assert.match(PF.checkLine(pr.checks[0]), /^Prove it check "tab": Open a page and take hold of the tab · lib\/selftest\.js t_tab · lines \d+-\d+ · #[0-9a-f]{12}$/);
  assert.ok(pr.lab.length >= 1 && /^Lab test test_\w+ · tests\/test_spider2\.py · lines \d+-\d+ · #[0-9a-f]{12}$/.test(PF.labLine(pr.lab[0])));
});

test('6.6.1: each Prove it result is kept whole: the self-test and the lab keep as much, and no shipped result reached it', () => {
  // found by the zip test: the self-test kept 400 characters, so Spider in a longer folder lost Who am I's Clicker line
  const most = Number((src.match(/^export const DETAIL_MOST = (\d+);$/m) || [])[1]);
  const lab = readFileSync(new URL('./test_spider2.py', import.meta.url), 'utf8');
  assert.ok(most >= 1000, 'the self-test keeps at least 1000 characters of each result');
  assert.equal(Number((lab.match(/^DETAIL_MOST = (\d+)$/m) || [])[1]), most, 'the lab keeps as much of each result as the self-test');
  assert.equal((src.match(/detail: String\(detail \|\| ''\)\.slice\(0, DETAIL_MOST\)/g) || []).length, 2, 'the record and the live result both keep it');
  assert.ok(!/detail: String\(detail \|\| ''\)\.slice\(0, \d+\)/.test(src), 'no shorter cut of a result in the self-test');
  assert.match(lab, /"detail": str\(r\.get\("detail", ""\)\)\[:DETAIL_MOST\]/, 'the lab copies each check\'s result up to the same length');
  const page = readFileSync(new URL('../extension/owner-proof.js', import.meta.url), 'utf8');
  assert.ok(!/td\.title = [^\n]*\.slice\(0, \d+\)/.test(page), 'the Proof page\'s tooltip shows the whole result');
  const shipped = JSON.parse(readFileSync(new URL('../extension/evidence/lab.json', import.meta.url), 'utf8')).records
    .filter((r) => r.test !== 'lab suite');
  assert.deepEqual(shipped.filter((r) => String(r.detail || '').length >= most).map((r) => r.test), [],
    'a shipped result reached the limit (it may have been cut): make what that check says shorter');
  const files = shipped.find((r) => r.test === 'files');
  assert.ok(files && / Auto Clicker: [^]*\.$/.test(files.detail), 'Who am I\'s shipped result ends with its whole Clicker sentence: ' + (files ? files.detail.slice(-80) : 'none'));
});
