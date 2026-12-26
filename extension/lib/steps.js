// steps.js -- the mission card's timeline (5.0): one line per step, built from
// the engine's live signals (engine.signal). A new "next" is a step proposed;
// state "waiting" means it waits for your click; a working state means it runs;
// "last" says how it went. Pure, so Node tests load it.

export const STEP_WORD = { proposed: 'next', waiting: 'waits for you', running: 'running', ok: 'done', bad: 'problem', skip: 'not done',
  planned: 'planned', cut: 'not done: plan stopped', left: 'not done: task ended' };      // 6.5.3: the AI's plan ahead
const CLOSED = ['ok', 'bad', 'skip', 'cut', 'left'];
const WORKING = ['browser', 'desktop', 'python', 'tools'];
export const KEEP = 40;

// What a step's first result line says about how it went.
export function outcomeOf(t) {
  const x = String(t || '');
  if (/^(SKIPPED|NOT DONE|NOT AVAILABLE|PRACTICE MODE)/i.test(x)) return 'skip';
  if (/^(FAILED|BLOCKED|ERROR|STOPPED)|EXPECTED NOT SEEN/i.test(x)) return 'bad';
  return 'ok';
}

export function newTimeline() { return { tid: '', list: [], next: '', last: '', ahead: [], planKey: '' }; }

// Follow one live signal. Returns the same timeline object.
export function track(tl, live) {
  if (!live || !live.tid) return tl;
  if (live.tid !== tl.tid) { tl.tid = live.tid; tl.list = []; tl.next = ''; tl.last = live.last || ''; tl.ahead = []; tl.planKey = ''; }
  // 6.5.3: the AI's plan ahead: the steps it planned in one reply and Spider has not done yet. Each one done leaves
  // it; the ones Spider stopped (the page changed, a step did not work) stay, marked not done, with why.
  if (Array.isArray(live.plan)) {
    const key = live.plan.join('\n') + '|' + (live.planStop || '');
    if (key !== tl.planKey) {
      tl.planKey = key;
      if (live.planStop) {
        const cut = Array.isArray(live.planCut) && live.planCut.length ? live.planCut : tl.ahead;
        for (const text of cut) tl.list.push({ n: 0, text, route: '', st: 'cut', out: 'Spider stopped the AI\'s plan here: ' + live.planStop });
      }
      tl.ahead = live.plan.slice(0, KEEP);
    }
  }
  if (live.next && live.next !== tl.next) {
    tl.next = live.next;
    const prev = tl.list[tl.list.length - 1];
    if (prev && !CLOSED.includes(prev.st)) prev.st = 'skip';         // closed without a result line
    tl.list.push({ n: live.step || tl.list.length + 1, text: live.next, route: live.route || '', st: 'proposed', out: '' });
    if (live.state !== 'error') return trim(tl);                       // the state still names the step before; the next signal is this one's
  }
  const now = tl.list[tl.list.length - 1];
  if (now) {
    if (live.last && live.last !== tl.last) {
      tl.last = live.last;
      if (!CLOSED.includes(now.st)) { now.st = outcomeOf(live.last); now.out = live.last; }
    } else if (live.state === 'waiting' && now.st === 'proposed') now.st = 'waiting';
    else if (WORKING.includes(live.state) && (now.st === 'proposed' || now.st === 'waiting')) now.st = 'running';
    if (live.state === 'error' && !CLOSED.includes(now.st)) now.st = 'bad';
    if (live.state === 'done' && !CLOSED.includes(now.st)) now.st = 'ok';       // the finishing step itself
    if (live.state === 'idle' && !CLOSED.includes(now.st)) now.st = 'skip';     // stopped before it ran
  }
  if ((live.state === 'done' || live.state === 'error' || live.state === 'idle') && tl.ahead.length) {    // 6.5.3: the task ended with steps still planned
    for (const text of tl.ahead) tl.list.push({ n: 0, text, route: '', st: 'left', out: 'The task ended before this planned step.' });
    tl.ahead = [];
  }
  return trim(tl);
}
function trim(tl) { if (tl.list.length > KEEP) tl.list.splice(0, tl.list.length - KEEP); return tl; }
