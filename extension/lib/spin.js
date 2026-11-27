// spin.js -- the SPHERE spin: on or off, speed, direction and how many turns.
// Every SPHERE tab, the SPHERE website and Spider itself share ONE record
// (chrome.storage.local "sphereSpin"), so a change made in any of them shows
// in all of them. The turn count is worked out from the clock, so every view
// counts the same turns without having to talk to the others.
//
// Plain functions, no browser APIs: the SPHERE website uses this same file.

export const SPIN_KEY = 'sphereSpin';
export const RPM_MIN = 1;
export const RPM_MAX = 120;
export const TURNS_MAX = 9999;
// on: spinning now. rpm: turns a minute. dir: 1 right, -1 left. target: stop
// after this many turns (0 = keep going). base + since: the count so far.
// at: when it last changed (newest wins). by: where it was changed.
export const SPIN_DEFAULT = Object.freeze({ on: false, rpm: 12, dir: 1, target: 0, base: 0, since: 0, at: 0, by: '' });

export function clampRpm(v) {
  const n = Number(v);
  return isFinite(n) && n > 0 ? Math.max(RPM_MIN, Math.min(RPM_MAX, Math.round(n))) : SPIN_DEFAULT.rpm;
}

// "30", "x30", "30 turns", 30 -> 30. Empty, "0" or nonsense -> 0 (no limit).
export function parseTurns(v) {
  const m = /\d+/.exec(String(v == null ? '' : v));
  return m ? Math.min(TURNS_MAX, parseInt(m[0], 10)) : 0;
}

export function normSpin(s) {
  const x = Object.assign({}, SPIN_DEFAULT, s && typeof s === 'object' ? s : {});
  return {
    on: x.on === true,
    rpm: clampRpm(x.rpm),
    dir: Number(x.dir) < 0 ? -1 : 1,
    target: parseTurns(x.target),
    base: Math.max(0, Number(x.base) || 0),
    since: Math.max(0, Number(x.since) || 0),
    at: Math.max(0, Number(x.at) || 0),
    by: String(x.by || '').slice(0, 40),
  };
}

// Turns done so far (with the fraction of the turn in progress).
export function turnsDone(s, now = Date.now()) {
  const x = normSpin(s);
  const run = x.on && x.since ? (Math.max(0, now - x.since) / 60000) * x.rpm : 0;
  const t = x.base + run;
  return x.target ? Math.min(t, x.target) : t;
}

// Spinning, with a number of turns asked for, and all of them done?
export function finished(s, now = Date.now()) {
  const x = normSpin(s);
  return x.on && x.target > 0 && turnsDone(x, now) >= x.target;
}

// Apply a change (patch) to the spin and return the new record.
// - Starting a spin counts from 0. Stopping keeps the count where it is.
// - A new speed or direction mid-spin keeps counting from where it was.
// - Reaching the number of turns stops it, showing "30 of 30".
// - { reset: true } goes back to the defaults.
export function change(s, patch, by, now = Date.now()) {
  const cur = normSpin(s);
  const p = Object.assign({}, patch || {});
  const done = turnsDone(cur, now);
  let next;
  if (p.reset) {
    next = normSpin(SPIN_DEFAULT);
  } else {
    delete p.base; delete p.since; delete p.at; delete p.by;
    next = normSpin(Object.assign({}, cur, p));
    if (next.on && (!cur.on || p.restart)) { next.base = 0; next.since = now; }   // a new spin ({ restart: true }: even mid-spin)
    else if (!next.on && cur.on) { next.base = done; next.since = 0; }   // stopped
    else if (next.on) { next.base = done; next.since = now; }            // changed mid-spin
  }
  if (next.on && next.target && next.base >= next.target) { next.on = false; next.base = next.target; next.since = 0; }
  next.at = Math.max(now, cur.at + 1);
  next.by = String(by || '').slice(0, 40);
  return next;
}

// One line for people: "Spinning right, 12 turns a minute: 3 of 30 turns."
export function describeSpin(s, now = Date.now()) {
  const x = normSpin(s);
  const n = Math.floor(turnsDone(x, now) + 1e-9);
  const count = x.target ? `${n} of ${x.target} turns` : `${n} turn${n === 1 ? '' : 's'}`;
  if (x.on) return `Spinning ${x.dir < 0 ? 'left' : 'right'}, ${x.rpm} turns a minute: ${count}.`;
  if (x.target && n >= x.target) return `Done: spun ${count}.`;
  return n ? `Stopped after ${count}.` : 'Not spinning.';
}
