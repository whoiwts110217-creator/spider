// Who am I (6.6, extension/lib/whoami.js): the fingerprints agree with tools/make_files.py for every
// shipped file, a changed or missing file is named, other Spider copies are seen, and the words say it.
// Run: node --test tests/test_whoami.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as WHO from '../extension/lib/whoami.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIST = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'FILES.json'), 'utf8'));

test('fingerprints: the same as tools/make_files.py for every file Spider ships, and for the helper', async () => {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
  assert.equal(LIST.spider, man.version, 'FILES.json is for this version (run python tools/make_files.py)');
  assert.equal(LIST.count, Object.keys(LIST.files).length);
  const read = async (p) => fs.readFileSync(path.join(ROOT, 'extension', p));
  const f = await WHO.checkFiles(LIST, read);
  assert.deepEqual([f.differ, f.missing], [[], []], 'every file matches its fingerprint (run python tools/make_files.py after the last edit)');
  assert.equal(f.same, LIST.count);
  for (const [name, fp] of Object.entries(LIST.helperFiles)) {
    assert.equal(await WHO.fingerprint(fs.readFileSync(path.join(ROOT, 'helper', name)), name), fp, name);
  }
  assert.ok(!('FILES.json' in LIST.files) && !Object.keys(LIST.files).some((p) => p.startsWith('evidence/')), 'the list and the lab evidence are left out');
  // the helper's files that its install or Settings make on each PC are never shipped: listing one made every clean
  // copy "mixed" (6.6's first zip listed spider_helper.sh, made by the lab's own install; caught by the zip test)
  const perPC = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split(/\r?\n/).map((l) => l.trim())
    .filter((l) => l.startsWith('helper/')).map((l) => l.slice('helper/'.length));
  for (const n of ['com.cavemanfocus.spider.json', 'allowed_extra_ids.json', 'spider_helper.bat', 'spider_helper.sh']) assert.ok(perPC.includes(n), `.gitignore names helper/${n}`);
  assert.deepEqual(perPC.filter((n) => n in LIST.helperFiles), [], 'files made on each PC are never listed');
});

test('line ends: a text file with Windows line ends matches; a picture is read as it is', async () => {
  const lf = new TextEncoder().encode('a\nb\nc\n'), crlf = new TextEncoder().encode('a\r\nb\r\nc\r\n');
  assert.equal(await WHO.fingerprint(crlf, 'x.js'), await WHO.fingerprint(lf, 'x.js'));
  assert.notEqual(await WHO.fingerprint(crlf, 'x.png'), await WHO.fingerprint(lf, 'x.png'));
  assert.deepEqual([...WHO.noCR(new Uint8Array([13, 13, 10, 10, 13]))], [13, 10, 10, 13], 'only a CR before an LF goes');
  assert.match(await WHO.fingerprint(lf, 'x.js'), /^[0-9a-f]{16}$/);
});

test('a changed file and a missing file are named; the verdict says mixed', async () => {
  const want = { 'a.js': '1111111111111111', 'b.js': '2222222222222222', 'c.js': '3333333333333333' };
  const c = WHO.compare(want, { 'a.js': '1111111111111111', 'b.js': '9999999999999999', 'c.js': null });
  assert.deepEqual(c, { count: 3, same: 1, differ: ['b.js'], missing: ['c.js'] });
  assert.equal(WHO.filesWords(c, '6.6'), "1 of 3 match 6.6's list; 1 differ (an older, newer or edited copy): b.js; 1 missing: c.js.");
  assert.equal(WHO.filesWords({ count: 3, same: 3, differ: [], missing: [] }, '6.6'), "3 of 3 match 6.6's list.");
  assert.equal(WHO.filesWords({ noList: true }, '6.6'), 'No file list here (FILES.json is missing), so the files cannot be checked one by one.');
  const many = WHO.compare({ a: '1', b: '2', c: '3', d: '4', e: '5', f: '6' }, {});
  assert.match(WHO.filesWords(many, '6.6'), /6 missing: a, b, c, d and 2 more\.$/);
  const r = { spider: { manifest: '6.6', list: '6.6', id: 'x' }, files: c, helper: { state: 'off' } };
  assert.deepEqual(WHO.verdict(r), { tone: 'bad', line: 'Mixed: 2 of its 3 files are not as 6.6 shipped them.' });
});

test('the verdict: whole, another copy, a helper from another version, files that disagree on the version', () => {
  const now = 1_000_000_000_000;
  const whole = { count: 102, same: 102, differ: [], missing: [] };
  const helper = { state: 'ready', version: '3.2.0', python: '3.12.1', folder: 'C:/Spider2/helper', files: { count: 9, same: 9, differ: [], missing: [] } };
  const base = { list: { spider: '6.6', helper: '3.2.0' }, spider: { manifest: '6.6', list: '6.6', id: 'me' }, files: whole, helper, others: [] };
  assert.deepEqual(WHO.verdict(base), { tone: 'good', line: 'This is Spider 6.6, whole: every file as it shipped, with helper 3.2.0.' });
  const callers = [{ id: 'me', last: now - 1000, version: '6.6' }, { id: 'old', last: now - 3 * 3600e3, version: '' }, { id: 'gone', last: now - 9 * 86400e3, version: '4.0.1' }];
  const others = WHO.otherCopies(callers, 'me', now);
  assert.deepEqual(others.map((c) => c.id), ['old'], 'this copy and copies not heard from in 7 days are left out');
  const two = Object.assign({}, base, { others });
  assert.deepEqual(WHO.verdict(two), { tone: 'warn', line: 'Spider 6.6, with helper 3.2.0, but another Spider copy called the helper lately.' });
  const lines = WHO.whoLines(two, now);
  assert.deepEqual(lines.map((l) => l[0]), ['Version', 'This copy', 'Its files', 'The helper', 'Its files', 'Spider copies']);
  assert.equal(lines[0][1], '6.6 (manifest.json and the file list agree)');
  assert.match(lines[5][1], /^It answers this one \(me\) and another one called it lately: old \(before 6\.6: its version unknown\), last 3 h ago\. Two Spiders loaded at once both act on your pages: turn one off in chrome:\/\/extensions\.$/);
  const alone = WHO.whoLines(base, now);
  assert.equal(alone[5][1], 'Only this one has called the helper in the last 7 days (another copy is seen here only when it talks to the helper).');
  const oldHelper = Object.assign({}, base, { helper: Object.assign({}, helper, { version: '3.1.2' }) });
  assert.equal(WHO.verdict(oldHelper).line, 'Spider 6.6, with helper 3.1.2, but the helper is 3.1.2; Spider 6.6 shipped with 3.2.0.');
  const half = Object.assign({}, base, { spider: { manifest: '6.6', list: '6.5.5', id: 'me' } });
  assert.equal(WHO.verdict(half).tone, 'bad');
  assert.match(WHO.verdict(half).line, /^Mixed: its files disagree on the version \(manifest\.json 6\.6, the file list 6\.5\.5\)/);
  const noHelper = Object.assign({}, base, { helper: { state: 'missing', why: 'Not answering: the helper is not set up on this PC yet. (INSTRUCTIONS.txt, PART 5).' } });
  assert.equal(WHO.verdict(noHelper).line, 'This is Spider 6.6, whole: every file as it shipped.');
  assert.equal(WHO.whoLines(noHelper, now)[3][1], noHelper.helper.why);
});

test('how Chrome says the copy was loaded, and which browser', () => {
  assert.equal(WHO.installWords('development'), 'loaded unpacked (Load unpacked: a folder on this PC)');
  assert.equal(WHO.installWords('normal'), 'installed from a store');
  assert.equal(WHO.installWords('?'), 'loaded');
  assert.equal(WHO.chromeWords('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'), 'Chrome 131');
  assert.equal(WHO.chromeWords('Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'), 'Edge 131');
  assert.equal(WHO.chromeWords(''), '');
});

test('6.6.1: where the browser loaded Spider from, other Spiders there, and the Auto Clicker, in words', () => {
  const me = { id: 'a'.repeat(32), me: true, profile: 'Default', data: 'C:\\Users\\x\\AppData\\Local\\Google\\Chrome\\User Data', how: 'usual',
    path: 'C:\\Spider2\\Spider2\\extension', loaded: 'loaded unpacked', off: false, name: 'Spider', version: '6.6.1' };
  assert.equal(WHO.profileWords({ found: [me], others: [], looked: [] }, '6.6.1'),
    'C:\\Spider2\\Spider2\\extension · loaded unpacked · profile folder "Default" in Chrome\'s profiles (C:\\Users\\x\\AppData\\Local\\Google\\Chrome\\User Data). ' +
    '(Read by the helper from the browser\'s own profile files.)');
  assert.match(WHO.profileWords({ found: [Object.assign({}, me, { version: '6.6.2' })] }, '6.6.1'),
    /that folder now holds Spider 6\.6\.2, not the 6\.6\.1 Chrome loaded: reload Spider in chrome:\/\/extensions/, 'a folder unzipped over while loaded');
  assert.equal(WHO.profileWords({ found: [], looked: [{ data: '/tmp/prof', how: 'started with' }] }),
    'Not found in the browser folders looked in (/tmp/prof): a browser started with its own --user-data-dir keeps its profiles elsewhere. The extension ID above names this copy.');
  assert.match(WHO.profileWords({ error: 'Needs helper 3.3.0 or newer (this one is 3.2.0): set the helper up again.' }), /^Needs helper 3\.3\.0/);
  const old = { id: 'b'.repeat(32), profile: 'Default', path: 'C:\\Spider-old\\extension', off: false, name: 'Spider', version: '6.5.5' };
  assert.equal(WHO.inBrowserWords([old]), `Another Spider is loaded in this browser: Spider 6.5.5 (ID ${'b'.repeat(32)}) from C:\\Spider-old\\extension, profile folder "Default", switched ON. ` +
    'Two Spiders switched on both act on your pages: turn one off in chrome://extensions.');
  // the verdict warns about a second Spider switched on in this browser, once, even if it also called the helper
  const base = { spider: { manifest: '6.6.1', list: '6.6.1' }, files: { count: 3, same: 3, differ: [], missing: [] }, helper: { state: 'ready', version: '3.3.0' }, others: [], profile: { found: [me], others: [old] } };
  assert.equal(WHO.verdict(base).line, 'Spider 6.6.1, with helper 3.3.0, but another Spider copy is switched on in this browser (C:\\Spider-old\\extension).');
  assert.equal(WHO.verdict(Object.assign({}, base, { profile: { found: [me], others: [Object.assign({}, old, { off: true })] } })).tone, 'good', 'a copy switched off there is only listed');
  const lines = WHO.whoLines(base, 0).map((l) => l[0]);
  assert.deepEqual(lines, ['Version', 'This copy', 'Loaded from', 'Its files', 'The helper', 'Its files', 'Spider copies', 'In this browser']);
  // the Auto Clicker
  const now = Date.parse('2026-12-27T12:00:00Z');
  assert.equal(WHO.clickerWords({ off: true }), 'Switched off in Settings (What Spider may use): not checked.');
  assert.equal(WHO.clickerWords({ present: false, file: 'C:\\x\\spider-session.json' }), 'Not paired: no pairing file at C:\\x\\spider-session.json. In the Auto Clicker, its Chrome / Spider tab: Enable Spider direct.');
  assert.equal(WHO.clickerWords({ present: true, valid: true, since: '2026-12-27T10:00:00+00:00', origin: 'http://127.0.0.1:18765', answering: true, ms: 12, state: { running: false } }, now),
    'Paired (paired 2 h ago, http://127.0.0.1:18765) · answering in 12 ms · idle.');
  assert.match(WHO.clickerWords({ present: true, valid: true, since: '2026-12-27T10:00:00+00:00', origin: 'http://127.0.0.1:18765', answering: false, why: 'Clicker request failed or timed out.' }, now),
    /, but not answering: Clicker request failed or timed out\. Start the Auto Clicker, then check again\.$/);
  assert.match(WHO.clickerWords({ legacy: true, answering: true, state: { running: true } }), /^Paired and answering · running \(a helper before 3\.3\.0/);
  assert.equal(WHO.whoLines(Object.assign({}, base, { clicker: { off: true } }), 0).slice(-1)[0][0], 'Auto Clicker');
});
