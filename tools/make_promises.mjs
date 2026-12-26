// make_promises.mjs -- writes tests/promises/baseline.json: what the last release had, so every later
// version is checked against it (tests/test_promises.mjs): nothing silently removed, nothing silently
// re-restricted, and every new limit shipped switched off (the owner's agreement, Dec 2026: "blending
// without silently removing or re-restricting").
//
// What it records: every setting (key, group, kind, type, default, range, options, and how risky each
// value is to choose), every LEGO piece, every self-test, and every control on Spider's pages (their ids).
//
// Run it once a release has shipped, to start the next version from that release:
//   node tools/make_promises.mjs            (writes the baseline from the code as it is, and empties changes.json)
//   node tools/make_promises.mjs --check    (says whether the baseline matches the code; changes nothing)

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const EXT = join(ROOT, 'extension');
const OUT = join(ROOT, 'tests', 'promises');

export async function snapshot() {
  const SET = await import(join(EXT, 'lib', 'settings.js'));
  const BL = await import(join(EXT, 'lib', 'blocks.js'));
  const ST = await import(join(EXT, 'lib', 'selftest.js'));
  const manifest = JSON.parse(readFileSync(join(EXT, 'manifest.json'), 'utf8'));
  const settings = {};
  for (const s of SET.SETTINGS) {
    const values = new Set([JSON.stringify(s.default)]);
    if (s.type === 'toggle') { values.add('true'); values.add('false'); }
    if (s.type === 'number') { if (s.min != null) values.add(JSON.stringify(s.min)); if (s.max != null) values.add(JSON.stringify(s.max)); }
    if (s.type === 'list') { values.add('[]'); values.add('["example.com"]'); }
    for (const o of s.options || []) values.add(JSON.stringify(o.value));
    const risks = {};
    for (const v of values) risks[v] = SET.riskOf(s.key, JSON.parse(v)) || 'safe';
    settings[s.key] = {
      group: s.group, kind: s.kind, type: s.type, default: s.default,
      min: s.min ?? null, max: s.max ?? null,
      options: (s.options || []).map((o) => o.value),
      risks, label: s.label || '',
    };
  }
  const controls = {};
  for (const f of readdirSync(EXT).filter((n) => n.endsWith('.html')).sort()) {
    const html = readFileSync(join(EXT, f), 'utf8');
    controls[f] = [...new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))].sort();
  }
  return {
    version: manifest.version,
    made: 'tools/make_promises.mjs',
    settings,
    aliases: Object.keys(SET.ALIASES || {}).sort(),      // older names that still work (a rename keeps its old name here)
    pieces: BL.BLOCKS.map((b) => b.id).sort(),
    tests: ST.TESTS.map((t) => t.id).sort(),
    controls,
  };
}

export const EMPTY_CHANGES = (since) => ({
  since,
  about: 'Every change since the baseline that the promises check would otherwise call silent: say it here, with why. ' +
    'added: a new setting ({why, kind; a limit or protection also "offValue": the value that means off, which must be its default}). ' +
    'defaults / ranges / options / risks: a setting made stricter or changed ({from, to, why}). ' +
    'removed / pieces / tests / controls: something taken away ({replacedBy, why}): only for a tested better replacement.',
  added: {}, defaults: {}, ranges: {}, options: {}, risks: {}, removed: {}, pieces: {}, tests: {}, controls: {},
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const snap = await snapshot();
  const file = join(OUT, 'baseline.json');
  const text = JSON.stringify(snap, null, 1) + '\n';
  if (process.argv.includes('--check')) {
    let old = '';
    try { old = readFileSync(file, 'utf8'); } catch (e) { /* none yet */ }
    console.log(old === text ? `the baseline matches the code (${snap.version})` : `the code has moved on from the baseline (${JSON.parse(old || '{}').version || 'none'}): see tests/test_promises.mjs`);
  } else {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(file, text);
    writeFileSync(join(OUT, 'changes.json'), JSON.stringify(EMPTY_CHANGES(snap.version), null, 1) + '\n');
    console.log(`baseline written for ${snap.version}: ${Object.keys(snap.settings).length} settings, ${snap.pieces.length} pieces, ` +
      `${snap.tests.length} self-tests, ${Object.values(snap.controls).reduce((n, l) => n + l.length, 0)} page controls`);
  }
}
