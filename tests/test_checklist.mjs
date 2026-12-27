// 6.6.1: the owner checklist P00-P16 and the HP test sheet (lib/checklist.js and the ideas make_lego.py reads
// from IDEAS.md into lib/proof-data.js). A status is earned from evidence, never typed in.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CL = await import(path.join(ROOT, 'extension/lib/checklist.js'));
const { BLOCKS, byId } = await import(path.join(ROOT, 'extension/lib/blocks.js'));
const { TESTS } = await import(path.join(ROOT, 'extension/lib/checks.js'));

const green = (ids) => Object.fromEntries(ids.map((id) => [id, { color: 'GREEN', why: 'passed', rec: { at: '2026-12-27T10:00:00Z', version: '6.6.1', test: 't' } }]));
const idea = (n, s, v = '', r = '') => Object.assign({ n, t: `Idea ${n}.`, src: 'D19 P02', s, v, at: s }, s === 'partial' ? { r } : {});
// "6.6.1" < "6.6.2" < "6.7" < "7.x" < "8.5"
const cmpVer = (a, b) => {
  const p = (v) => String(v).split('.').map((x) => (x === 'x' ? 0.5 : Number(x)));
  const [x, y] = [p(a), p(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};

test('the checklist names P00 to P16 in order, each with pieces that exist and ideas from IDEAS.md', () => {
  assert.deepEqual(CL.REQS.map((r) => r.id), Array.from({ length: 17 }, (_, i) => 'P' + String(i).padStart(2, '0')));
  for (const r of CL.REQS) {
    assert.ok(r.title && r.what && r.pieces.length, r.id);
    for (const p of r.pieces) assert.ok(byId[p], `${r.id} names a piece that does not exist: ${p}`);
    assert.ok(CL.ideasOf(r.id).length > 0, `${r.id} has the owner's ideas behind it`);
  }
  assert.ok(byId['UI-PROOF'], 'the Proof page is a piece of its own');
  assert.ok(CL.REQS.find((r) => r.id === 'P16').pieces.includes('UI-PROOF'));
});

test('the ideas are read from IDEAS.md as they stand: every one, its source and its mark', () => {
  const md = fs.readFileSync(path.join(ROOT, 'IDEAS.md'), 'utf8');
  const lines = Object.fromEntries([...md.matchAll(/^(\d+)\. (.*)$/gm)].map((m) => [Number(m[1]), m[2]]));
  const STATE = { '✅': 'done', '🟡': 'partial', '🔜': 'planned', '🖥': 'hp', '👤': 'owner' };
  for (const [n, x] of Object.entries(CL.IDEAS)) {
    const line = lines[n];
    assert.ok(line, `idea ${n} is in IDEAS.md`);
    assert.ok(line.startsWith(x.t + ' *' + x.src + '*'), `idea ${n} is read word for word`);
    let bare = x.at, cut;
    while ((cut = bare.replace(/\([^()]*\)/g, '')) !== bare) bare = cut;
    const marks = [...bare.matchAll(/✅|🟡|🔜|🖥|👤/gu)].map((m) => STATE[m[0]]);
    const want = marks.includes('owner') ? 'owner' : marks.includes('hp') && marks.every((m) => m === 'done' || m === 'hp') ? 'hp' : marks[0];
    assert.equal(x.s, want, `idea ${n}: ${x.at}`);
  }
  // each requirement gets every idea that cites it, and section Z gives the HP trials
  for (const r of CL.REQS) {
    const cite = Object.entries(lines).filter(([, l]) => { const m = /\s\*([^*]+)\*/.exec(l); return m && new RegExp(`\\b${r.id}\\b`).test(m[1]); }).map(([n]) => Number(n));
    assert.deepEqual(CL.ideasOf(r.id).map((x) => x.n), cite, r.id);
  }
  // 6.6.1: a partly-done idea's rest is planned for its last 🔜, wherever it is written
  for (const x of Object.values(CL.IDEAS).filter((i) => i.s === 'partial')) {
    const rest = [...x.at.matchAll(/🔜\s*(\d+\.[\dx]+(?:\.\d+)?)/gu)].map((m) => m[1]);
    assert.equal(x.r, rest.length ? rest[rest.length - 1] : '', `idea ${x.n}: ${x.at}`);
  }
  const z = md.split('\n## Z. ')[1].split('\n## ')[0];
  assert.deepEqual(CL.HPRUNS, [...z.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1])));
  assert.equal(Object.values(CL.TOTALS).reduce((a, b) => a + b, 0), Object.keys(lines).length, 'the totals count every idea');
  assert.ok(CL.SOURCES.D19 && CL.SOURCES.D22, 'the sources table is read');
});

test('a status is earned: VERIFIED, PARTIAL, MISSING, BLOCKED and NOT APPLICABLE', () => {
  const req = { id: 'P02', title: 'Speed', what: 'Fast.', pieces: ['FAST-SETTLE', 'FAST-QUICK'] };
  const done = [idea(1, 'done', '6.5'), idea(2, 'done')];
  let r = CL.judge(req, green(req.pieces), {}, done);
  assert.equal(r.status, 'VERIFIED');
  assert.equal(r.why, 'Every piece passed its latest test here (2 of 2), and all 2 of its ideas are in Spider.');
  assert.equal(r.at, '2026-12-27T10:00:00Z');
  // one idea still planned: PARTIAL, with the next idea named
  r = CL.judge(req, green(req.pieces), {}, done.concat([idea(3, 'planned', '7.x'), idea(4, 'planned', '6.7')]));
  assert.equal(r.status, 'PARTIAL');
  assert.equal(r.why, '2 of 2 pieces proved here; 2 of 4 ideas in Spider. Next: idea 4, Idea 4 (planned for 6.7).');
  // a piece not proved here yet, and one not built
  const bd = Object.assign(green(['FAST-SETTLE']), { 'FAST-QUICK': { color: 'YELLOW', why: 'built, not tested in this environment' } });
  r = CL.judge(req, bd, {}, done);
  assert.equal(r.status, 'PARTIAL');
  assert.match(r.why, /^1 of 2 pieces proved here; FAST-QUICK not proved here yet; 2 of 2 ideas in Spider\.$/);
  // a failed piece blocks it, whatever else is true
  r = CL.judge(req, Object.assign(green(['FAST-SETTLE']), { 'FAST-QUICK': { color: 'RED', why: 'the answer was taken too early' } }), {}, done);
  assert.equal(r.status, 'BLOCKED');
  assert.equal(r.why, 'FAST-QUICK failed its latest test here: the answer was taken too early');
  // everything proved here, and what is left only your HP or you can settle
  r = CL.judge(req, green(req.pieces), {}, done.concat([idea(5, 'hp'), idea(6, 'owner', '6.9')]));
  assert.equal(r.status, 'BLOCKED');
  assert.equal(r.why, 'Proved here, every piece; what is left needs your HP (idea 5) and you first (idea 6).');
  // nothing built and nothing done
  const gray = { 'DK-V3': { color: 'GRAY', why: 'not built' } };
  r = CL.judge({ id: 'P12', title: 'x', what: 'y', pieces: ['DK-V3'] }, gray, {}, [idea(7, 'planned', '8.5')]);
  assert.equal(r.status, 'MISSING');
  assert.equal(r.why, 'Nothing of it is in Spider yet: 1 idea planned. Next: idea 7, Idea 7 (planned for 8.5).');
  // only you can mark one not applicable, and it says so
  r = CL.judge(req, green(req.pieces), { P02: '2026-12-27T10:00:00Z' }, done);
  assert.equal(r.status, 'NOT APPLICABLE');
  assert.match(r.why, /^You marked it not applicable/);
  // the whole list in an empty environment: nothing is VERIFIED or BLOCKED without evidence
  const all = CL.checklist({}, {});
  assert.equal(all.length, 17);
  assert.ok(all.every((x) => x.status === 'PARTIAL' || x.status === 'MISSING'), JSON.stringify(CL.tally(all)));
  assert.deepEqual(Object.keys(CL.tally(all)), CL.STATUSES);
});

test('the next idea is the soonest planned version, then the lowest number', () => {
  const pick = (xs) => CL.nextIdea(xs).n;
  assert.equal(pick([idea(9, 'planned', '8.5'), idea(8, 'planned', '7.x'), idea(7, 'planned', '7.0')]), 7);
  assert.equal(pick([idea(9, 'planned', '7.x'), idea(8, 'planned', '8.5')]), 9);
  assert.equal(pick([idea(3, 'planned'), idea(4, 'partial', '', '6.7')]), 4, 'an idea with no version comes last');
  // 6.6.1: a partly-done idea is ranked by the plan for its rest, not by the version that did a part of it
  assert.equal(pick([idea(48, 'partial', '6.6.1', '9.5'), idea(50, 'planned', '7.0')]), 50);
  assert.equal(pick([idea(61, 'partial', '', '6.7'), idea(50, 'planned', '7.0')]), 61, 'written "🟡 (… 🔜 6.7)": planned for 6.7');
  const req = { id: 'P16', title: 'x', what: 'y', pieces: ['UI-PROOF'] };
  assert.equal(CL.judge(req, green(req.pieces), {}, [idea(1, 'done'), idea(48, 'partial', '6.6.1', '9.5')]).why,
    '1 of 1 pieces proved here; 1 of 2 ideas in Spider. Next: idea 48, Idea 48 (the rest planned for 9.5).');
  assert.equal(CL.nextIdea([idea(5, 'hp'), idea(6, 'owner')]), null, 'only planned and partial ideas are built next');
});

test('every check\'s last proof is the newest record of that check in each environment', () => {
  const t = TESTS.find((x) => x.id === 'click');
  const envs = [
    { env: { id: 'hp' }, records: [{ block: 'BR-CLICK', test: 'click', pass: false, at: '2026-12-20T00:00:00Z' }, { block: 'BR-CLICK', test: 'click', pass: true, at: '2026-12-21T00:00:00Z' },
      { block: 'BR-CLICK', test: 'real use', pass: true, at: '2026-12-22T00:00:00Z' }, { block: 'BR-TYPE', test: 'click', pass: false, at: '2026-12-23T00:00:00Z' }] },
    { env: { id: 'lab' }, records: [] },
  ];
  const [row] = CL.lastProofs([t], envs);
  assert.equal(row.by.hp.at, '2026-12-21T00:00:00Z', 'the newest record of this check on its own pieces');
  assert.equal(row.by.lab, null);
  assert.equal(CL.lastProofs(TESTS, envs).length, TESTS.length);
  // results shipped before 6.6.1: one "lab suite" record per piece stands in for a check of its pieces, marked
  const helper = TESTS.find((x) => x.id === 'helper');
  const old = [{ env: { id: 'lab' }, records: [{ block: 'PY-HELPER', test: 'lab suite', pass: true, at: '2026-12-26T00:00:00Z', detail: 'all passed' },
    { block: 'PY-ENV', test: 'lab suite', pass: true, at: '2026-12-26T00:00:00Z', detail: 'all passed' }] }];
  const [h] = CL.lastProofs([helper], old);
  assert.equal(h.by.lab.pass, true);
  assert.equal(h.by.lab.suite, true);
  old[0].records[1].pass = false;
  assert.equal(CL.lastProofs([helper], old)[0].by.lab.pass, false, 'one failed piece fails the stand-in');
  old[0].records.pop();
  assert.equal(CL.lastProofs([helper], old)[0].by.lab, null, 'a stand-in needs every piece of the check');
  // and a check's own record wins over the stand-in
  old[0].records.push({ block: 'PY-HELPER', test: 'helper', pass: true, at: '2026-12-25T00:00:00Z' }, { block: 'PY-ENV', test: 'lab suite', pass: true, at: '2026-12-26T00:00:00Z' });
  assert.equal(CL.lastProofs([helper], old)[0].by.lab.suite, undefined);
});

test('a piece tested on an older Spider says so, apart from one never tested here', () => {
  const req = { id: 'P13', title: 'Updates', what: 'x', pieces: ['UPD-APPLY', 'DBG-WHOAMI'] };
  const bd = {
    'UPD-APPLY': { color: 'YELLOW', why: 'last tested on Spider 6.6.0 (passed); run it again on 6.6.1', rec: { at: '2026-12-27T15:08:36+00:00', version: '6.6.0', test: 'lab suite' } },
    'DBG-WHOAMI': { color: 'YELLOW', why: 'built, not tested in this environment' },
  };
  const r = CL.judge(req, bd, {}, [idea(1, 'done')]);
  assert.equal(r.status, 'PARTIAL');
  assert.equal(r.why, '0 of 2 pieces proved here; UPD-APPLY last tested on Spider 6.6.0; DBG-WHOAMI not proved here yet; 1 of 1 ideas in Spider.');
  assert.equal(r.atVersion, '6.6.0');
});

test('the HP test sheet carries this build\'s numbers and a block per trial', () => {
  const report = {
    list: { spider: '6.6.1', helper: '3.3.0' },
    spider: { manifest: '6.6.1', list: '6.6.1', id: 'a'.repeat(32), chrome: 'Chrome 131 on Windows' },
    files: { count: 112, same: 112, differ: [], missing: [] },
    helper: { state: 'ready', version: '3.3.0' },
    profile: { found: [{ me: true, path: 'C:\\Spider2\\Spider2\\extension', loaded: 'loaded unpacked', profile: 'Default' }] },
  };
  assert.deepEqual(CL.buildLines(report, new Date(2026, 11, 27)), [
    ['Spider', '6.6.1'], ['Helper', '3.3.0'], ['Extension ID', 'a'.repeat(32)], ['Files', '112 of 112 files as shipped'],
    ['Loaded from', 'C:\\Spider2\\Spider2\\extension (loaded unpacked)'], ['Profile folder', 'Default'], ['Browser', 'Chrome 131 on Windows'], ['Date', '2026-12-27']]);
  const old = Object.assign({}, report, { helper: { state: 'ready', version: '3.2.0' }, files: { count: 112, same: 110, differ: ['a.js'], missing: ['b.js'] }, profile: null });
  const lines = Object.fromEntries(CL.buildLines(old));
  assert.equal(lines.Helper, '3.2.0 (Spider shipped with 3.3.0)');
  assert.equal(lines.Files, '110 of 112 files as shipped; 1 differ, 1 missing');
  assert.equal(lines['Profile folder'], 'not read');
  assert.equal(Object.fromEntries(CL.buildLines({ spider: { manifest: '6.6.1' }, helper: { state: 'off' } })).Helper, 'not read (open the Spider panel)');
  assert.deepEqual(CL.SHEET_FIELDS, ['Job', 'Date', 'Build', 'Helper', 'Profile', 'Operator', 'Wanted', 'Observed', 'Missing evidence', 'Next test']);
  assert.deepEqual(CL.VERDICTS, ['PASS', 'FAIL', 'INCONCLUSIVE']);
  assert.ok(CL.hpRuns().length >= 16 && CL.hpRuns().every((x) => x.t && x.at));
});

test('the Proof page is reachable from the panel, the bay, the Debug page and MILLENNIUM', () => {
  const read = (f) => fs.readFileSync(path.join(ROOT, 'extension', f), 'utf8');
  assert.match(read('panel.html'), /data-view="owner-proof\.html"/);
  assert.match(read('lib/bay.js'), /'Open Proof you can hold', 'owner-proof\.html'/);
  assert.match(read('debug.html'), /href="owner-proof\.html"/);
  assert.match(read('millennium.html'), /href="owner-proof\.html"/);
  assert.equal(BLOCKS.filter((b) => b.id === 'UI-PROOF').length, 1);
});

test('6.6.1: no open idea is planned for this version or an earlier one, and no card says so', () => {
  const now = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension/manifest.json'), 'utf8')).version;
  const stale = Object.values(CL.IDEAS).filter((x) => CL.planOf(x) && cmpVer(CL.planOf(x), now) <= 0).map((x) => `${x.n} (${CL.planOf(x)})`);
  assert.deepEqual(stale, [], `ideas planned for ${now} or earlier: move them on in IDEAS.md`);
  for (const r of CL.checklist({}, {})) {
    const m = /planned for (\d+\.[\dx]+(?:\.\d+)?)\)/.exec(r.why);
    if (m) assert.ok(cmpVer(m[1], now) > 0, `${r.id}: ${r.why}`);
  }
});
