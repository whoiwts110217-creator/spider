// engine-replay.js -- a brick of the Engine: Replay and guessing: same task again replays saved steps, a similar one is guessed from them, a renamed control is matched, and every guess is scored. What a task that worked teaches is saved as a skill.
// It snaps onto the Engine class in engine.js (Object.assign onto its prototype), so
// every method here works exactly as if it were written inside the class.

import * as S from './skills.js';
import { resolveControl } from './semantic-controls.js';
import * as G from './guess.js';
import { norm, clean } from './util.js';

// Numbers, amounts, dates, email addresses and links in a text: the parts of an answer that must
// still be true for an old answer to be given again.
export function dataTokens(s) {
  const m = String(s || '').match(/[\w.+-]+@[\w-]+\.[\w.-]+|https?:\/\/[^\s"')]+|[$€£]\s?\d[\d,.]*|\d[\d,.:/-]*\d|\d/g) || [];
  return [...new Set(m.map((t) => t.replace(/[.,:;/-]+$/, '')))].filter(Boolean);
}

// Conservative English check for fast completion. Ambiguous matches need a fresh review.
function supported(body, token) {
  const word = norm(token).toLowerCase();
  if (!word) return false;
  let found = false;
  for (let i = body.indexOf(word); i >= 0; i = body.indexOf(word, i + word.length)) {
    const end = i + word.length;
    if ((/\w/.test(word[0]) && /\w/.test(body[i - 1] || '')) ||
        (/\w/.test(word.at(-1)) && /\w/.test(body[end] || ''))) continue;
    const nearby = body.slice(Math.max(0, i - 65), i).split(/[.!?]/).pop() + word +
      body.slice(end, end + 30).split(/[.!?]/)[0];
    if (/\b(?:no|not|never|cannot|failed|failure|error|unable|unsuccessful|pending|unsent)\b|n['’]t\b/i.test(nearby)) return false;
    found = true;
  }
  return found;
}

export const Replay = {
  // ---------------------------------------------------------------- recipes (skills that replay)
  startRecipe(ctx, sk, why) {
    ctx.recipe = { key: sk.key, name: sk.name, steps: JSON.parse(JSON.stringify(sk.recipe.steps)), i: 0 };
    ctx.usedSkills.add(sk.key);
    ctx.recipeKey = sk.key;
    this.ui.log('📚', `${why}: replaying the skill "${sk.name}" (${sk.recipe.steps.length} saved steps, no AI needed until the end).`);
    this.move?.('tools', 'replay', `Replaying the skill "${sk.name}" (${sk.recipe.steps.length} saved steps)`);
    this.silk.append('SPIDER', 'NOTE', `TASK ${this.tid} REPLAY skill=${sk.key} steps=${sk.recipe.steps.length}`).catch(() => {});
  },

  async stopRecipe(ctx, why) {
    if (!ctx.recipe) return;
    this.ui.log('↪', `The saved steps of "${ctx.recipe.name}" stop fitting here (${why}). The AI takes over from this point.`);
    await this.silk.append('SPIDER', 'NOTE', `TASK ${this.tid} REPLAY STOP skill=${ctx.recipe.key} at=${ctx.recipe.i + 1} :: ${clean(why, 150)}`);
    ctx.recipeBroke = ctx.recipe.key;
    ctx.recipe = null;
    if (ctx.controlGuess) { await this.settleGuess(ctx, ctx.controlGuess, 'wrong', why); ctx.controlGuess = null; }
    if (ctx.recipeGuess) { await this.settleGuess(ctx, ctx.recipeGuess, 'wrong', 'its saved steps stopped fitting: ' + why); ctx.recipeGuess = null; }
  },

  // Skills snap onto each other ("uses: a, b"): name them so the AI can open the ones it needs.
  async snapsOf(sk) {
    const parts = [];
    for (const k of sk.snaps || []) {
      const u = await S.getSkill(k);
      parts.push(u ? `${u.key} (${String(u.description || '').slice(0, 90)})` : `${k} (not installed)`);
    }
    return parts.length ? `\nBUILDS ON THESE SKILLS (open any with use_skill): ${parts.join('; ')}` : '';
  },

  // ---------------------------------------------------------------- guesses (and keeping score)
  async addGuess(ctx, kind, sure, what) {
    const g = await G.addGuess({ tid: this.tid, kind, site: ctx.site, sure, what, selftest: ctx.selftest });
    await this.silk.append('SPIDER', 'NOTE', `TASK ${this.tid} GUESS ${kind} id=${g.id}${g.sure != null ? ' sure=' + g.sure : ''} :: ${clean(what, 160)}`);
    // every guess is a move (a dotted thread to Tools until it is settled: right or wrong, 6.5.1)
    const how = g.sure != null ? ` (${g.sure}% ${kind === 'recipe' || kind === 'control' ? 'alike' : 'sure'})` : '';
    this.move?.('tools', 'guess', `A guess${how}${kind === 'ai-answer' ? ' in the answer' : ''}: ${clean(what, 160)}`);
    return g;
  },

  async settleGuess(ctx, id, outcome, why) {
    const g = await G.settle(id, outcome, why);
    if (!g) return;
    await this.silk.append('SPIDER', 'NOTE', `TASK ${this.tid} GUESS ${outcome.toUpperCase()} id=${id} :: ${clean(why, 150)}`);
    this.move?.('tools', outcome === 'right' ? 'confirmed' : 'dropped', outcome === 'right' ? `That guess was right: ${clean(why, 100)}` : `That guess was wrong, dropped: ${clean(why, 100)}`);
    if (outcome === 'wrong') this.ui.log('🤔', `That guess was wrong (${clean(why, 100)}). Spider keeps score, so it guesses less where it is often wrong.`);
  },

  // A new task that looks like one Spider learned: try those steps with the words swapped.
  async guessRecipe(ctx, task, url) {
    if (this.settings.guess === false) return;
    const g = await S.guessRecipe(task, url, ctx.selftest);
    if (!g) return;
    const may = await G.mayGuess('recipe', ctx.site, this.settings);
    if (!may.ok) { this.ui.log('🤔', `Not guessing from "${g.rec.name}": ${may.why}.`); return; }
    const sw = g.swaps.map(([a, b]) => `"${a || '-'}" → "${b || '-'}"`).join(', ');
    const rec = await this.addGuess(ctx, 'recipe', Math.round(g.share * 100), `like "${g.rec.name}" with ${sw}`);
    ctx.recipeGuess = rec.id;
    const steps = S.swapSteps(g.rec.recipe.steps, g.swaps);
    this.startRecipe(ctx, Object.assign({}, g.rec, { recipe: Object.assign({}, g.rec.recipe, { steps }) }),
      `Guessing (${rec.sure}% alike): this looks like "${g.rec.name}" with ${sw}`);
  },

  async noteControlGuess(ctx, m) {
    const g = await this.addGuess(ctx, 'control', Math.round(m.score * 100), `"${m.from}" is now "${m.to}"`);
    ctx.controlGuess = g.id;
    this.ui.log('🤔', `Guessing: the saved step's "${m.from}" is now "${m.to}" (${g.sure}% alike).`);
  },

  // Guesses still open when the task ends: the task worked, so they were right.
  async settleAtEnd(ctx, status) {
    if (ctx.stepGuess) { ctx.openGuesses.push(ctx.stepGuess); ctx.stepGuess = null; }
    if (status !== 'DONE') return;                     // stopped or failed: no verdict either way
    for (const id of ctx.openGuesses) await this.settleGuess(ctx, id, 'right', 'the step worked and the task finished');
    ctx.openGuesses = [];
    if (ctx.recipeGuess && ctx.recipeDone) { await this.settleGuess(ctx, ctx.recipeGuess, 'right', 'its saved steps all fitted and the task finished'); ctx.recipeGuess = null; }
  },

  // ---------------------------------------------------------------- finishing a replay without the AI
  // At done: the lines that appeared after the last step (a "Thanks for subscribing" message, the
  // product page that opened). Saved with the recipe as its proof of success.
  finishMarksFrom(before, after, summary) {
    const lines = (t) => String(t || '').split('\n').map((l) => norm(l)).filter((l) => l.length >= 3 && l.length <= 200);
    const had = new Set(lines(before).map((l) => l.toLowerCase()));
    let fresh = [...new Set(lines(after))].filter((l) => !had.has(l.toLowerCase()));
    if (fresh.length > 8) {                          // a whole new page: keep the lines that back up the answer
      const common = new Set(['the', 'and', 'for', 'you', 'your', 'with', 'this', 'that', 'are', 'was', 'from', 'has', 'have']);
      const wordsOf = (t) => (String(t || '').toLowerCase().match(/[a-z0-9$@.]{3,}/g) || []).filter((w) => !common.has(w));
      const words = new Set(wordsOf(summary));
      const toks = new Set(dataTokens(summary).map((t) => t.toLowerCase()));
      fresh = fresh.filter((l) => dataTokens(l).some((t) => toks.has(t.toLowerCase())) || wordsOf(l).filter((w) => words.has(w)).length >= 2);
    }
    return fresh.slice(0, 3);
  },

  // All saved steps fitted: if the page shows what it showed last time (every saved line, and every
  // number, amount, address or link in the old answer is on the page or in the task), finish with
  // last time's answer. Anything different, or a guessed replay: the AI reads the page instead.
  async localFinish(ctx, task, info) {
    if (ctx.recipeGuess || !ctx.recipeKey) return null;
    const sk = await S.getSkill(ctx.recipeKey).catch(() => null);
    const f = sk && sk.recipe && sk.recipe.finish;
    if (!f || !f.summary) return null;
    if (f.url && S.pageOf(info.url) !== f.url) return null;
    const body = norm(String((await this.work.dom('body').catch(() => '')) || '')).toLowerCase();
    const has = (t) => supported(body, t);
    const marks = (f.marks || []).filter(Boolean);
    if (marks.some((m) => !has(m))) return null;
    if (ctx.bodyBefore && marks.length && marks.every(m => supported(norm(ctx.bodyBefore).toLowerCase(), m))) return null;
    const toks = dataTokens(f.summary);
    const inTask = (t) => norm(task).toLowerCase().includes(t.toLowerCase());
    if (toks.some((t) => !inTask(t) && !has(t))) return null;
    if (!marks.length && !toks.some((t) => has(t))) return null;      // nothing on the page backs it up
    const why = marks.length ? `the page shows the same result as last time ("${clean(marks[0], 80)}")`
      : `the page shows ${toks.filter(has).slice(0, 2).join(', ')} again`;
    this.ui.log('📚', `Finished without asking the AI: ${why}.`);
    await this.silk.append('SPIDER', 'NOTE', `TASK ${this.tid} REPLAY FINISH without the AI :: ${clean(why, 160)}`);
    return { summary: f.summary, why: 'all saved steps fitted and ' + why };
  },

  // The AI ended its plan with done (Settings, AI brain: "Let the AI finish in the same reply as
  // its plan"). Accepted only when every planned step worked (nextPlanned checked that), the page
  // now shows the words the AI gave as proof, and every number, email, amount and web address in
  // its summary is on the page or in the task. Returns '' when accepted, else why not.
  async plannedFinish(ctx, task, a) {
    const proof = norm(a.expect || '');
    if (proof.length < 3) return 'the plan ended with done but did not say what the page would show';
    if (!(await this.pageShows(this.work, proof))) return `the page does not show "${clean(proof, 80)}"`;
    const body = norm(String((await this.work.dom('body').catch(() => '')) || '')).toLowerCase();
    const inTask = (t) => norm(task).toLowerCase().includes(t.toLowerCase());
    if (!supported(body, proof)) return 'the visible result is missing or contradicted';
    if (ctx.bodyBefore && supported(norm(ctx.bodyBefore).toLowerCase(), proof)) return 'the proof was already visible before this step';
    const missing = dataTokens(a.summary || '').filter((t) => !inTask(t) && !supported(body, t));
    if (missing.length) return `the summary says ${missing.slice(0, 3).join(', ')}, which is not on the page or in the task`;
    this.ui.log('🏁', `Finished in the same reply as the plan: the page shows "${clean(proof, 80)}".`);
    await this.silk.append('SPIDER', 'NOTE', `TASK ${this.tid} PLAN FINISH page shows "${clean(proof, 120)}"`);
    return '';
  },

  // Map the next saved step onto the page as it is now (same page, same control).
  recipeNext(ctx, obs, info) {
    const r = ctx.recipe;
    const st = r.steps[r.i];
    if (!st) return { fail: 'no steps left' };
    if (st.url && S.pageOf(info.url) !== st.url && !String(st.action.action).startsWith('desktop')) {
      return { fail: `this is ${S.pageOf(info.url)}, the saved step was on ${st.url}` };
    }
    const a = JSON.parse(JSON.stringify(st.action));
    if (st.target) {
      const desk = a.action === 'desktop_use';
      const list = desk ? (ctx.desk && ctx.desk.window === a.window ? ctx.desk.controls : []) : obs.items;
      const pick = resolveControl(list, st.target);
      if (!pick.ok) {
        // Retain the original optional rename recovery, but never choose among
        // duplicates, disabled targets, or a changed stable identifier.
        if (!desk && pick.reason === 'Control not present in current inventory' &&
            this.settings.guess !== false && ctx.mayGuessControl &&
            !Object.values(st.target.stable || {}).some(Boolean)) {
          const same = (list || []).filter(e => e.role === st.target.role);
          const close = S.closest(st.target.label, same);
          if (close) {
            const unique = resolveControl(same, {role: st.target.role, label: close.item.label});
            if (unique.ok) {
              a.id = unique.id;
              a.why = `saved step ${r.i + 1} of ${r.steps.length} of the skill "${r.name}" (guessing "${close.item.label}" for "${st.target.label}")`;
              return { action: a, guess: {from: st.target.label, to: close.item.label, score: close.score} };
            }
          }
        }
        return { fail: pick.reason + ' — refresh the page/window and re-plan' };
      }
      if (desk) a.n = pick.id; else a.id = pick.id;
    }
    a.why = `saved step ${r.i + 1} of ${r.steps.length} of the skill "${r.name}"`;
    return { action: a };
  },

  deskEl(ctx, action) {
    const c = ctx.desk && (ctx.desk.controls || []).find((x) => x.n === action.n);
    return c ? { label: c.name || c.type, role: c.type, secret: !!c.pw, stable: { aid: c.aid || '', cls: c.cls || '' } } : null;
  },

  // After each step: remember what worked (for learning), and check a replayed
  // step landed where it did last time.
  async afterStep(ctx, action, el, obs, info, result, desc, replaying) {
    const ok = !/^(FAILED|NOT DONE|BLOCKED|SKIPPED)/.test(result);
    let after = null;
    if (ok && S.replayable(action.action)) {
      after = await this.work.info().catch(() => info);
      const same = el ? (action.action === 'desktop_use' ? (ctx.desk ? ctx.desk.controls : []).filter((x) => x.type === el.role && norm(x.name) === norm(el.label)).map((x) => ({ id: x.n }))
        : (obs.items || []).filter((e) => e.role === el.role && norm(e.label).toLowerCase() === norm(el.label).toLowerCase())) : [];
      const nth = Math.max(0, same.findIndex((e) => e.id === (action.action === 'desktop_use' ? action.n : action.id)));
      ctx.trace.push(S.recipeStep(action, el, nth, info.url, after.url));
    }
    if (!replaying || !ctx.recipe) return;
    const st = ctx.recipe.steps[ctx.recipe.i];
    ctx.recipe.i++;
    ctx.replayedLines.push(`${ctx.replayedLines.length + 1}. ${desc} -> ${result.split('\n')[0].slice(0, 100)}`);
    if (!ok) { await this.stopRecipe(ctx, 'a saved step did not work: ' + result.slice(0, 80)); return; }
    if (/EXPECTED NOT SEEN/.test(result)) { await this.stopRecipe(ctx, 'the page did not show what it showed last time'); return; }
    if (st && st.urlAfter && st.urlAfter !== st.url) {
      const now = after || (await this.work.info().catch(() => info));
      if (S.pageOf(now.url) !== st.urlAfter) { await this.stopRecipe(ctx, `it went to ${S.pageOf(now.url)} instead of ${st.urlAfter}`); return; }
    }
    if (ctx.controlGuess) { await this.settleGuess(ctx, ctx.controlGuess, 'right', 'the guessed control worked and landed where the saved step did'); ctx.controlGuess = null; }
    if (ctx.recipe.i >= ctx.recipe.steps.length) {
      this.ui.log('📚', `All ${ctx.recipe.steps.length} saved steps done. Asking the AI to read the result and finish.`);
      ctx.recipe = null;
      ctx.recipeDone = true;
    }
  },

  // A task that worked teaches Spider a skill (with the steps to replay it).
  async learnFrom(ctx, task, status, note, opts) {
    try {
      for (const k of ctx.usedSkills) {
        if (k === 'learned-' + S.slug(task)) continue;              // that one is refreshed by learn() below
        await S.recordUse(k, status === 'DONE' && !ctx.doneFailed ? true : (status === 'FAILED' || ctx.doneFailed ? false : null), this.tid, `${status}: ${note.slice(0, 80)}`);
      }
      if (ctx.doneFailed && this.settings.learn !== false && !opts.noLearn && ctx.trace.length) {
        this.ui.log('📚', 'Not learned: the AI said this task could not be done, so its steps are not saved as a skill.');
        await this.silk.append('SPIDER', 'NOTE', `SKILL not learned from=${this.tid} (the AI said the task could not be done)`);
        return;
      }
      if (status !== 'DONE' || this.settings.learn === false || opts.noLearn || !ctx.trace.length) return;
      const rec = await S.learn({ tid: this.tid, task, trace: ctx.trace, startUrl: ctx.startUrl || '', summary: note, selftest: !!opts.selftest,
        finish: ctx.finishMarks }, this.helper);
      if (rec) {
        this.ui.log('📚', `Learned: "${rec.name}" (${ctx.trace.length} steps). Next time the same task replays them without asking the AI at every step.`);
        this.move?.('tools', 'learned', `Learned "${rec.name}" (${ctx.trace.length} steps): next time they replay without asking the AI at every step`);
        await this.silk.append('SPIDER', 'NOTE', `SKILL learned ${rec.key} steps=${ctx.trace.length} from=${this.tid}`);
      }
    } catch (e) { this.ui.log('ℹ', 'Could not save what this task taught: ' + String(e.message || e)); }
  },
};
