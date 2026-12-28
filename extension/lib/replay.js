// replay.js -- 6.6.2: a recorded failure, replayed on the pieces (idea 398, from the Forge visual owner puzzle:
// "what the failure looked like"). A failed result is played back from the records of the Prove it run it came
// from, in the order they ran: each piece the run tested lights up on the board in turn, in the colour its result
// had then, up to the failure, which shows its own words, how the pieces it stands on did in that same run, and its
// next repair. Only what was recorded is shown: nothing is run again and nothing is guessed. Pure.

// The records of the run a result came from, in the order they ran (a Prove it run marks each with its nonce;
// a record from elsewhere replays with the others saved at the same moment).
export function runOf(records, rec) {
  if (!rec) return [];
  const all = records || [];
  return rec.selftest ? all.filter((r) => r.selftest === rec.selftest && r.env === rec.env)
    : all.filter((r) => r.at === rec.at && r.env === rec.env && !r.selftest);
}

const same = (a, b) => a === b || (a.block === b.block && a.test === b.test && a.at === b.at && a.detail === b.detail && a.pass === b.pass);

// { rows: [{ n, block, test, pass, detail, ms, it }], at (the failure's index), after (results that came later in the
//   run), stood: [{ id, pass, test }] how the pieces it stands on did in that run, run (how many results) }
export function replayOf(records, rec, depsOf = () => []) {
  const run = runOf(records, rec);
  let at = run.findIndex((r) => r === rec);
  if (at < 0) at = run.findIndex((r) => same(r, rec));
  if (at < 0) { run.push(rec); at = run.length - 1; }
  const rows = run.slice(0, at + 1).map((r, i) => ({ n: i + 1, block: r.block, test: r.test, pass: r.pass, detail: r.detail || '', ms: Number(r.ms) || 0, it: i === at }));
  const stood = (depsOf(rec.block) || []).map((d) => {
    const mine = run.filter((r) => r.block === d);
    const last = mine.length ? mine[mine.length - 1] : null;
    return { id: d, pass: last ? last.pass : undefined, test: last ? last.test : '' };
  });
  return { rows, at, after: run.length - at - 1, stood, run: run.length, nonce: rec.selftest || '', saved: rec.at || '' };
}

// How long each row waits before it shows: the run's own timing, sped up so the whole replay takes at most `most` ms,
// and every row at least `least` ms (so each can be seen).
export function replayPace(rows, most = 7000, least = 160) {
  const total = rows.reduce((m, r) => m + Math.max(0, r.ms), 0);
  const k = total > 0 ? Math.min(1, (most - least * rows.length) / total) : 0;
  return rows.map((r) => Math.round(least + Math.max(0, r.ms) * Math.max(0, k)));
}

export const passWord = (p) => (p === true ? 'PASSED' : p === false ? 'FAILED' : 'NOT RUN');
export const passMark = (p) => (p === true ? 'pass' : p === false ? 'fail' : 'open');

export function rowWords(r, name) {
  return `${r.n}. ${passWord(r.pass)} ${r.block}${name ? ' ' + name : ''} · test "${r.test}"${r.ms ? ` · ${(r.ms / 1000).toFixed(1)} s` : ''}`;
}

export function stoodWords(stood) {
  if (!stood.length) return 'It stands on no other piece.';
  return 'What it stood on, in that same run: ' + stood.map((s) => `${s.id} ${s.pass === true ? 'passed' : s.pass === false ? 'failed' : s.pass === null ? 'was not run' : 'was not in this run'}`).join('; ') + '.';
}

export function replayHead(rp, env) {
  const n = rp.rows.length;
  return `Replaying a recorded failure${env ? ` on ${env}` : ''}: ${rp.nonce ? `the Prove it run ${rp.nonce}` : 'the results saved together'}, ` +
    `${n} result${n === 1 ? '' : 's'} up to the failure${rp.after ? ` (${rp.after} more came after it)` : ''}. Nothing runs again: these are the saved results.`;
}
