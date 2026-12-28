// input.js -- who has this PC's real mouse and keyboard (6.6.2; ideas 55, 56, 96 and 515).
//
// Most of Spider's steps never touch them. A step in a browser tab goes into that tab alone, so several swarm
// workers work side by side; Python, the AI and Spider's own tools need neither. A few steps do take them: typing
// into a Windows app, pressing keys there, bringing a window to the front, opening an app, a click on the screen,
// using a control (when the app gives no other way, that is a real click) and a live Auto Clicker run. Only one of
// those runs at a time: a second one (another swarm worker) waits its turn, in the order they asked, while every
// other kind of step carries on. STOP gives them back at once and says so. The panel, SPHERE and "status" from afar
// say who has them at every moment: you, or Spider (a swarm worker by its number), doing what, since when, and who
// waits. Never what is typed: only the window's name.

const KEYS = 'the keyboard', FRONT = 'the front window', MOUSE = 'the mouse';

// The steps that take them, and what each one takes. A step that is not listed takes neither.
export const TAKES = {
  desktop_type: KEYS,
  desktop_key: KEYS,
  focus_window: FRONT,
  open_app: FRONT,
  desktop_click: MOUSE,
  desktop_use: 'the mouse, if the app gives no other way',
  clicker_run: 'the mouse and keyboard',
};

export function takesInput(action) {
  const a = action && action.action;
  if (a === 'clicker_run') return action.live === true ? TAKES.clicker_run : '';      // a dry run moves nothing
  return Object.prototype.hasOwnProperty.call(TAKES, a) ? TAKES[a] : '';
}

const named = (s) => `"${String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, 40)}"`;

// What the step does with them, in a few words. Never the words it types.
export function inputWhat(action) {
  const x = action || {};
  switch (x.action) {
    case 'desktop_type': return `typing into ${named(x.window)}`;
    case 'desktop_key': return `pressing ${String(x.key || '').replace(/\s+/g, '').slice(0, 24) || 'a key'} in ${named(x.window)}`;
    case 'focus_window': return `bringing ${named(x.window)} to the front`;
    case 'open_app': return `opening ${named(x.target)}`;
    case 'desktop_click': return `clicking the screen at ${Math.round(Number(x.x) || 0)}, ${Math.round(Number(x.y) || 0)}`;
    case 'desktop_use': return `using control ${Number.isFinite(x.n) ? x.n : '?'} in ${named(x.window)}`;
    case 'clicker_run': return `running the Auto Clicker preset ${named(x.name)} (live)`;
    default: return '';
  }
}

export class InputLock {
  constructor() {
    this.holder = null;                  // { id, who, what, asked, since }
    this.queue = [];                     // waiting, in the order they asked
    this.history = [];                   // the newest 20 turns: who, what, when they asked, took and gave them back, how
    this.seq = 0;
    this.listeners = new Set();
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  changed() {
    const s = this.state();
    for (const f of [...this.listeners]) { try { f(s); } catch (e) { /* a picture never breaks a step */ } }
  }

  // Wait for the mouse and keyboard. Resolves with a function that gives them back. stopped(): true once that task
  // is stopped while it waits; the wait then ends with an error and the step never ran.
  take(who, what, stopped = () => false) {
    const me = { id: ++this.seq, who: String(who || 'Spider'), what: String(what || ''), asked: Date.now(), since: 0, timer: null };
    return new Promise((resolve, reject) => {
      me.grant = () => {
        if (me.timer) clearInterval(me.timer);
        me.since = Date.now();
        this.holder = me;
        this.changed();
        resolve(() => this.release(me, 'done'));
      };
      me.refuse = (why) => { if (me.timer) clearInterval(me.timer); reject(new Error(why)); };
      if (!this.holder) { me.grant(); return; }
      this.queue.push(me);
      this.changed();
      me.timer = setInterval(() => { if (stopped()) this.drop(me, 'stopped while it waited'); }, 100);
    });
  }

  drop(me, why) {
    const i = this.queue.indexOf(me);
    if (i < 0) return false;
    this.queue.splice(i, 1);
    this.note(me, 'never had them: ' + why);
    me.refuse(why);
    this.changed();
    return true;
  }

  // The step is over: the next one waiting gets them, or they are yours again.
  release(me, how) {
    if (this.holder !== me) return false;          // already given back (STOP)
    this.holder = null;
    this.note(me, how);
    const next = this.queue.shift();
    if (next) next.grant(); else this.changed();
    return true;
  }

  // STOP for everything: they are yours again at once, and nobody waiting gets them. Returns who had them.
  giveBack(why = 'STOP') {
    const had = this.holder;
    if (had) { this.holder = null; this.note(had, why); }
    const waited = this.queue.splice(0);
    for (const q of waited) { this.note(q, 'never had them: ' + why); q.refuse(why); }
    if (had || waited.length) this.changed();
    return had ? { who: had.who, what: had.what, since: had.since } : null;
  }

  // One task stopped on its own (■ on its swarm row): only its turn ends, and the next one waiting gets them.
  giveBackFrom(who, why = 'stopped') {
    const w = String(who || '');
    for (const q of this.queue.filter((x) => x.who === w)) this.drop(q, why);
    const had = this.holder && this.holder.who === w ? this.holder : null;
    if (had) this.release(had, why);
    return had ? { who: had.who, what: had.what, since: had.since } : null;
  }

  note(me, how) {
    this.history.push({ who: me.who, what: me.what, asked: me.asked, took: me.since || 0, gave: Date.now(), how: String(how || '') });
    if (this.history.length > 20) this.history.shift();
  }

  state(now = Date.now()) {
    const h = this.holder;
    return {
      holder: h ? { who: h.who, what: h.what, since: h.since, ms: Math.max(0, now - h.since) } : null,
      waiting: this.queue.map((q) => ({ who: q.who, what: q.what, ms: Math.max(0, now - q.asked) })),
      history: this.history.map((x) => Object.assign({}, x)),
    };
  }
}

const whoWord = (who) => (who === 'Spider' ? 'Spider' : `Spider ${who}`);

// In plain words, for the panel, SPHERE and "status" from afar. details: false leaves out what Spider does with
// them (the window's name), for a phone without "Put task details in phone alerts".
export function inputWords(s, o = {}) {
  const h = s && s.holder;
  if (!h) return 'Mouse and keyboard: yours (Spider is not using them).';
  const secs = Math.max(0, Math.round((h.ms || 0) / 1000));
  let t = `Mouse and keyboard: ${whoWord(h.who)} has them${o.details !== false && h.what ? `, ${h.what}` : ''} (${secs} s). STOP gives them back at once.`;
  const w = (s.waiting || []).map((q) => q.who);
  if (w.length) t += ` ${w.map(whoWord).join(', ')} ${w.length === 1 ? 'waits' : 'wait'} for them.`;
  return t;
}

// The short form for a chip: "Yours", or "Spider #2".
export function inputChip(s) {
  const h = s && s.holder;
  return h ? whoWord(h.who) : 'Yours';
}

// One for this Spider panel: a swarm's workers run in the same page, so they share it.
export const inputLock = new InputLock();
