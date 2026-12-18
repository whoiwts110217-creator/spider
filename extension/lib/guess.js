// guess.js -- Spider's guesses, and how often they were right.
//
// When Spider isn't sure, it makes its best guess instead of stopping, and it
// keeps score so it gets better at guessing:
//   * recipe   a new task looks like one it learned ("red widget" vs "blue widget"),
//              so it tries those saved steps with the words swapped
//   * control  a saved step's button or link was renamed ("Blue widget" became
//              "Blue widget (new)"), so it picks the closest one
//   * ai-step  the AI said it was guessing on a step ("guess", "sure" under 80)
//   * ai-answer the AI's final answer is a guess; you say Right or Wrong on the card
// Every guess is settled right or wrong by what happened next (or by you). Spider
// stops guessing one kind on a site where its recent guesses were mostly wrong
// (Settings, Skills and learning: "Stop guessing where guesses keep being
// wrong"), and tells the AI how its guesses have gone so it can judge how sure to be.

import { emit } from './records.js';

const KEY = 'guesses';
const lock = (fn) => (globalThis.navigator && navigator.locks ? navigator.locks.request('spider-guesses', fn) : fn());
let MAX = 400;                                   // Settings, Sizes and amounts: guesses remembered
export function setKeep(n) { const v = Math.round(Number(n)); if (Number.isFinite(v) && v >= 10) MAX = v; }
const DAY = 86400000;

export const KINDS = { recipe: 'similar task', control: 'renamed button or link', 'ai-step': 'AI step', 'ai-answer': 'AI answer' };

export async function loadGuesses() {
  try { return (await chrome.storage.local.get(KEY))[KEY] || []; } catch (e) { return []; }
}

async function save(list) {
  await chrome.storage.local.set({ [KEY]: list.slice(-MAX) });
  emit('record', { kind: 'guesses' });
}

let seq = 0;
export async function addGuess(args) { return lock(() => addGuess1(args)); }
async function addGuess1({ tid, kind, site, sure, what, selftest }) {
  const list = await loadGuesses();
  const g = {
    id: `G-${Date.now().toString(36)}${(seq++).toString(36)}`, tid: tid || '', kind, site: site || '',
    sure: sure == null || !isFinite(sure) ? null : Math.max(0, Math.min(100, Math.round(sure))),
    what: String(what || '').slice(0, 200), outcome: null, by: '', why: '', at: new Date().toISOString(),
  };
  if (selftest) g.selftest = true;
  list.push(g);
  await save(list);
  return g;
}

// outcome: 'right' | 'wrong'. by: 'spider' (what happened next) or 'you' (the card).
// Your verdict always wins over Spider's own.
export async function settle(id, outcome, why, by = 'spider') { return lock(() => settle1(id, outcome, why, by)); }
async function settle1(id, outcome, why, by) {
  if (!id || !['right', 'wrong'].includes(outcome)) return null;
  const list = await loadGuesses();
  const g = list.find((x) => x.id === id);
  if (!g) return null;
  if (g.outcome && g.by === 'you' && by !== 'you') return g;
  g.outcome = outcome;
  g.by = by;
  g.why = String(why || '').slice(0, 200);
  g.settled = new Date().toISOString();
  await save(list);
  return g;
}

export function tally(list) {
  const right = list.filter((g) => g.outcome === 'right').length;
  const wrong = list.filter((g) => g.outcome === 'wrong').length;
  return { right, wrong, open: list.length - right - wrong, rate: right + wrong ? right / (right + wrong) : null };
}

const recent = (g, days) => Date.now() - Date.parse(g.settled || g.at) < days * DAY;

// Spider keeps guessing a kind on a site unless its last few guesses there were mostly
// wrong. After 30 days the old misses no longer count, so it tries again.
export async function mayGuess(kind, site, settings) {
  if (settings && settings.guess === false) return { ok: false, why: 'guessing is turned off (Skills)' };
  if (settings && settings.guessStopWhenWrong === false) return { ok: true };
  const mine = (await loadGuesses()).filter((g) => g.kind === kind && g.site === (site || '') && g.outcome && recent(g, 30)).slice(-6);
  const t = tally(mine);
  if (t.wrong >= 2 && t.rate < 0.5) {
    return { ok: false, why: `its last ${t.right + t.wrong} guesses of this kind on ${site || 'this page'} were wrong ${t.wrong} times` };
  }
  return { ok: true };
}

// One line for the AI: how Spider's guesses have gone, so it can judge how sure to be.
export async function promptLine(site) {
  const all = (await loadGuesses()).filter((g) => g.outcome && !g.selftest && recent(g, 90));
  if (!all.length) return '';
  const t = tally(all);
  const here = tally(all.filter((g) => site && g.site === site));
  const ai = all.filter((g) => g.kind.startsWith('ai') && g.sure != null);
  const unsure = tally(ai.filter((g) => g.sure < 80));
  let s = `How guessing has gone: right ${t.right} of ${t.right + t.wrong}`;
  if (here.right + here.wrong) s += ` (on this site ${here.right} of ${here.right + here.wrong})`;
  if (unsure.right + unsure.wrong >= 3) s += `; when the AI was under 80% sure it was right ${unsure.right} of ${unsure.right + unsure.wrong} times`;
  return s + '.';
}

// For the Skills sheet and MILLENNIUM.
export async function summary() {
  const all = (await loadGuesses()).filter((g) => !g.selftest);
  const t = tally(all);
  const kinds = {};
  for (const k of Object.keys(KINDS)) kinds[k] = tally(all.filter((g) => g.kind === k));
  const sites = [...new Set(all.map((g) => g.site).filter(Boolean))];
  const stopped = [];
  for (const site of sites) {
    for (const k of ['recipe', 'control']) {
      const m = await mayGuess(k, site, null);
      if (!m.ok) stopped.push(`${KINDS[k]} on ${site}`);
    }
  }
  return { total: t, kinds, stopped, last: all.slice(-8).reverse() };
}

export async function clearSelftest() {
  return lock(async () => {
    const list = await loadGuesses();
    const keep = list.filter((g) => !g.selftest);
    if (keep.length !== list.length) await save(keep);
    return list.length - keep.length;
  });
}
