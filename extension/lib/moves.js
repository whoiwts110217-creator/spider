// moves.js -- every move Spider makes, as one record a picture can be drawn from (6.5: "Spider at work").
//
// The owner, Dec 25: "I want visuals of everything spider does". One map from event to picture, shared
// by the panel's board and SPHERE's card (lib/moves-draw.js), so a move looks the same everywhere.
//
// Spider sits in the middle. Around it are the places a move can go to or come from: its STATIONS
// (the web page, the AIs, you, Windows, Python, its own tools, your phone, the clock). The engine says
// each move as it happens (engine.js move()): where (station), what (act), in words (text). Nothing
// here is invented: no move, no picture. Motion follows real events, never decoration.
//
// A move: { n, at, station, act, dir, color, text, tid, worker, who, reuse, from }
//   station  one of STATIONS' ids, or '' for Spider itself (a task starts, pauses, stops, ends)
//   act      one of ACTS' keys: what happened
//   dir      'out' (Spider to the station), 'in' (the station to Spider) or '' (Spider itself)
//   color    the state colour key (emblem.js STATE_COLOR) the picture uses: an error is red wherever it is
//   text     the move in plain words, as the panel's log says it (the same privacy as the log)
//   worker   a swarm worker's number (0: Spider itself)
//   who      which AI, schedule or channel, when it matters (a dot of its own at the station)
//   reuse    6.5.1: a step from a learned skill, used again without asking the AI (drawn with a gold star)
//   from     6.5.1: on a start, where the task came from ('panel', 'Schedule S-0001', 'remote:phone', 'Boba', ...)
//   count    6.5.3: how many, when the move is about several (the passages kept from one page)
//   loop     6.5.3: the Boba loop this move belongs to (L-0003), with run (its number; 0: the loop itself) and
//            of (the most runs the loop may do), so the loop's runs stay drawn across each run's own task

// Each station: its words, its colour (a STATE_COLOR key or a colour), where it sits on the ring
// (degrees, 0 = up, clockwise) and what it means, for the legend and for "what am I looking at".
export const STATIONS = {
  page: { word: 'Page', color: 'browser', deg: 0, means: 'the web page Spider works on, in Chrome with your own logins' },
  ai: { word: 'AI', color: 'thinking', deg: 45, means: 'the AI that picks each step, and the AI websites Spider asks (Ask, Research, Boba)' },
  tools: { word: 'Tools', color: 'tools', deg: 90, means: 'Spider\'s own skills, tool notes and guesses: what it learned and replays' },
  python: { word: 'Python', color: 'python', deg: 135, means: 'Python on this PC, through the helper' },
  you: { word: 'You', color: 'waiting', deg: 180, means: 'approvals and questions for you: nothing goes past a gate without your answer' },
  windows: { word: 'Windows', color: 'desktop', deg: 225, means: 'apps and windows on your desktop, and the Auto Clicker, through the helper' },
  clock: { word: 'Clock', color: 'loop', deg: 270, means: 'schedules and watches: jobs Spider starts by itself at the time you set' },
  phone: { word: 'Phone', color: '#94d82d', deg: 315, means: 'what leaves this PC for afar (alerts, pictures and live messages to your phone; what the SPHERE website is told), and commands that come from afar (phone, messages, the SPHERE website)' },
};
export const STATION_IDS = Object.keys(STATIONS);

// What a move can be: its words, which way it goes, and its colour ('' = the station's own colour).
// gate: opens or closes the gate on the You thread. end: a task is over.
export const ACTS = {
  start: { words: 'started', dir: '', color: 'thinking' },
  step: { words: 'a step', dir: 'out', color: '' },
  result: { words: 'the step\'s result', dir: 'in', color: '' },
  failed: { words: 'a step that did not work', dir: 'in', color: 'error' },
  skipped: { words: 'not read: a rule said no (robots.txt or your lists)', dir: 'in', color: '#868e96' },
  read: { words: 'reading a page', dir: 'out', color: '' },
  ask: { words: 'asked', dir: 'out', color: '' },
  answer: { words: 'answered', dir: 'in', color: '' },
  noanswer: { words: 'no answer', dir: 'in', color: 'error' },
  wait: { words: 'waiting for you', dir: 'out', color: 'waiting', gate: 'open' },
  yes: { words: 'you said yes', dir: 'in', color: 'done', gate: 'shut' },
  no: { words: 'you said no', dir: 'in', color: 'error', gate: 'shut' },
  replay: { words: 'a learned skill replayed', dir: 'in', color: 'tools' },
  learned: { words: 'a skill learned', dir: 'out', color: 'done' },
  guess: { words: 'a guess', dir: 'out', color: '' },
  confirmed: { words: 'a guess that proved right', dir: 'in', color: 'done' },
  dropped: { words: 'a guess that proved wrong, dropped', dir: 'in', color: '#868e96' },
  alert: { words: 'an alert sent', dir: 'out', color: '' },
  sent: { words: 'sent from this PC: a picture, a live message or an answer to a command from afar', dir: 'out', color: '' },   // 6.5.2 (6.5.3: answers)
  own: { words: 'Spider chose the step itself (its own brain: no AI asked)', dir: '', color: 'thinking' },   // 6.5.2
  kept: { words: 'passages kept from a page, for the AIs', dir: 'in', color: 'done' },                       // 6.5.3 (Research)
  noted: { words: 'written in Spider\'s ledger: the evidence of a command from afar and what Spider did with it', dir: '', color: 'done' },   // 6.5.3
  accepted: { words: 'the alert arrived', dir: 'in', color: 'done' },
  refused: { words: 'the alert was refused', dir: 'in', color: 'error' },
  command: { words: 'a command from afar', dir: 'in', color: '' },
  due: { words: 'a schedule came due', dir: 'in', color: '' },
  pause: { words: 'paused', dir: '', color: 'paused' },
  resume: { words: 'carried on', dir: '', color: 'thinking' },
  stop: { words: 'stopping (you pressed STOP)', dir: '', color: 'error' },
  end: { words: 'finished', dir: '', color: 'done', end: true },
};

// How the engine's routes (brain.js ROUTES) map to stations.
export const ROUTE_STATION = { browser: 'page', windows: 'windows', clicker: 'windows', python: 'python', tools: 'tools', ai: 'ai', you: 'you' };
export function stationOfRoute(route) { return ROUTE_STATION[route] || 'page'; }

// Moves that belong to the task that just ended (said after its end): an alert about it, what it taught.
const AFTER = new Set(['alert', 'accepted', 'refused', 'learned', 'result', 'failed', 'confirmed', 'dropped', 'sent']);
// Out and back: an "in" move answers the latest open "out" move at its station (the stage clock, 6.5.1).
const OUT_ACTS = new Set(['step', 'read', 'ask', 'wait', 'alert', 'guess']);
const IN_ACTS = new Set(['result', 'failed', 'skipped', 'answer', 'noanswer', 'yes', 'no', 'accepted', 'refused', 'confirmed', 'dropped']);
export const GREY = '#868e96';

const END_COLOR = { DONE: 'done', FAILED: 'error', STOPPED: 'error', LIMIT: 'waiting', ASK: 'waiting' };
let seq = 0;

// 6.6.2: a task cut off when Spider closed, offered again when the panel reopens (idea 321). Its moves as Spider
// saved them with its last step (lib/engine.js remember: where each went, what it was and its colour, never its
// words), drawn grey, with a Resume knot where it stopped. Nothing is guessed: with no saved moves, only the knot.
export function cutOff(cur) {
  if (!cur || typeof cur !== 'object' || !/^T-[A-Z0-9-]{1,20}$/.test(String(cur.tid || ''))) return null;
  const trail = (Array.isArray(cur.trail) ? cur.trail : []).filter((x) => x && typeof x === 'object' && (x.s === '' || STATIONS[x.s]) && ACTS[x.a])
    .slice(-60).map((x) => ({ s: x.s, a: x.a, c: typeof x.c === 'string' ? x.c.slice(0, 20) : '' }));
  const per = {};
  for (const x of trail) if (x.s) per[x.s] = (per[x.s] || 0) + 1;
  const last = trail.slice().reverse().find((x) => x.s);
  return { tid: cur.tid, task: oneLine(String(cur.task || ''), 160), steps: Array.isArray(cur.steps) ? cur.steps.length : Math.max(0, Math.floor(Number(cur.steps) || 0)),
    trail, per, last: last ? last.s : '', at: String(cur.at || '').slice(0, 40) };
}

// One move record, or null when the station or act is unknown (a picture never guesses).
export function makeMove(station, act, text, o = {}) {
  const A = ACTS[act];
  if (!A) return null;
  const st = station && STATIONS[station] ? station : '';
  if (station && !st) return null;
  let color = o.color || A.color || (st ? STATIONS[st].color : 'idle');
  if (act === 'end' && o.status) color = END_COLOR[o.status] || 'done';
  return {
    n: ++seq,
    at: o.at || Date.now(),
    station: st,
    act,
    dir: st ? (o.dir || A.dir || 'out') : '',
    color,
    text: oneLine(text || (st ? `${STATIONS[st].word}: ${A.words}` : `Spider ${A.words}`), 220),
    tid: o.tid || '',
    worker: Math.max(0, Math.floor(Number(o.worker) || 0)),
    who: o.who ? oneLine(o.who, 40) : '',
    status: o.status || '',
    reuse: o.reuse === true,
    from: o.from ? oneLine(o.from, 60) : '',
    count: Math.max(0, Math.floor(Number(o.count) || 0)),
    loop: o.loop ? oneLine(o.loop, 30) : '',
    run: Math.max(0, Math.floor(Number(o.run) || 0)),
    of: Math.max(0, Math.floor(Number(o.of) || 0)),
    saw: sawOf(o.saw),            // 6.5.5: the AI's reader saw nothing (how much the page showed, where, its picture's name)
  };
}

// 6.5.5: the short form of "the reader saw nothing" a move may carry (lib/saw.js sawBrief): never the page's text.
const SAW_PLACES = new Set(['shadow', 'frame', 'page']);
function sawOf(x) {
  if (!x || typeof x !== 'object') return null;
  return { chars: Math.max(0, Math.floor(Number(x.chars) || 0)), where: SAW_PLACES.has(x.where) ? x.where : '', used: x.used === true,
    pic: x.pic ? oneLine(x.pic, 40) : '' };
}
const SAW_SAY = { shadow: 'in a shadow root', frame: 'in a frame', page: 'away from Spider\'s message' };

// 6.5.3: a Boba loop's runs, each as it went (the ring around the AI station, the light between runs)
export const RUN_WORD = { asking: 'asking Boba', working: 'working', done: 'done', failed: 'did not finish', stopped: 'stopped',
  nothing: 'Boba had nothing to do', needs: 'needs you' };
const RUN_OF_END = { DONE: 'done', FAILED: 'failed', STOPPED: 'stopped', LIMIT: 'needs', ASK: 'needs' };

function oneLine(s, n) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}

// The moves so far, and what they add up to now: the station working now, the gate, pause, how each
// station's moves went in this task. Kept to `keep` moves (Settings, Look and feel: "Moves kept").
function freshSettles() { return { n: 0, early: 0, timeouts: 0, total: 0, most: 0, earlyTotal: 0, earlyMost: 0, cap: 0, last: null, open: null }; }

export class MoveLog {
  constructor(o = {}) {
    this.keep = typeof o.keep === 'function' ? o.keep : () => (Number(o.keep) || 200);
    this.known = new Map();         // station -> [who]: the ones there are, kept across tasks (the clock's schedules, 6.5.1)
    this.reset();
  }

  reset() {
    this.list = [];
    this.task = { tid: '', start: 0, count: 0, from: '' };
    this.per = new Map();           // station -> { count, last }
    this.whos = new Map();          // station -> Map(who -> last move)   (each AI, schedule or channel its own dot)
    this.now = '';                  // the station of the latest step, ask or wait ('' when nothing works)
    this.nowMove = null;            // the move that put Spider there (6.5.1: the light counts the seconds from it)
    this.gate = false;              // waiting for you (Spider, or any swarm worker)
    this.gates = new Set();         // who waits for you: 0 = Spider, n = swarm worker n
    this.paused = false;
    this.ended = null;              // the end move of the last task
    this.active = false;            // a task started and not ended
    this.stopping = false;          // STOP pressed, the task not yet ended
    this.lead = [];                 // moves between tasks that may lead into the next (a schedule due, a command from afar, Boba's next task)
    this.doing = 'idle';           // what Spider does now, as a state word (emblem.js STATE_COLOR)
    this.total = 0;
    // 6.5.1
    this.open = new Map();          // station|who|worker -> out moves not answered yet (the stage clock)
    this.stages = new Map();        // station -> { n, total, last, most }: ms from a move out to its answer, this task
    this.took = new Map();          // an answering move's n -> the ms it answered after
    // 6.5.2
    this.told = {};                 // station -> { n, at, what }: what left this PC without a move of its own (pulse)
    this.lightKey = 'idle';         // the light's state (see lightNow)
    this.since = 0;                 // when that state began
    this.stopAt = 0;                // when STOP was pressed in this task
    this.stopBy = '';               // 'closing': the panel closed (nobody pressed STOP)
    this.stopTook = null;           // ms from STOP to the task's end (the Stop timing, shown in words)
    this.guesses = { open: 0, right: 0, wrong: 0 };
    this.reused = 0;                // learned steps used again this task (no AI asked)
    this.keptFrom = new Map();      // 6.5.3: page (who) -> passages kept from it for the AIs, this task (Research)
    this.loop = null;               // 6.5.3: the Boba loop, kept across its runs' own tasks: { id, of, runs: [{ n, state, at }], ended, endAt }
    this.saws = [];                 // 6.5.5: each time an AI's reader saw nothing, this task: { who, chars, where, used, pic, at }
    this.settles = freshSettles();  // 6.5.5: Spider's waits for the page to settle after a step, this task
    this.cut = null;                // 6.6.2: a task cut off when Spider closed (cutOff): grey, with a Resume knot, until a task starts
  }

  // 6.6.2: the cut-off task the panel offers again (null: none; it goes when a task starts, or you resume or dismiss it)
  setCut(cur) { this.cut = cur ? cutOff(cur) : null; return this.cut; }
  cutLine() {
    const c = this.cut;
    if (!c) return '';
    const where = STATION_IDS.filter((s) => c.per[s]).map((s) => `${STATIONS[s].word} ${c.per[s]}`);
    return `${c.tid} was cut off when Spider closed${c.steps ? `, after ${c.steps} step${c.steps === 1 ? '' : 's'}` : ''}${c.last ? `, at ${STATIONS[c.last].word}` : ''}: "${c.task}". ` +
      (c.trail.length ? `Its ${c.trail.length} move${c.trail.length === 1 ? '' : 's'} are drawn grey (${where.join(', ') || 'Spider itself'}). ` : 'Its moves were not kept (Spider at work was off, or it stopped before its first move). ') +
      'The knot is where it stopped: Resume it carries on from there.';
  }

  // A new task: a fresh picture. A schedule that came due, a command from afar or Boba's answer just before it
  // belongs to it only when it started it (6.5.1; 6.5 counted anything in the minute before).
  newTask(m) {
    this.cut = null;                // (6.6.2: a new task: the cut-off one is no longer offered here)
    const from = String(m.from || '');
    const lead = this.lead.filter((x) => m.at - x.at < 60000 && leadsInto(x, from));
    this.task = { tid: m.tid || '', start: m.at, count: 0, from };
    this.per = new Map(); this.whos = new Map(); this.open = new Map(); this.stages = new Map();
    this.now = ''; this.nowMove = null; this.gate = false; this.gates = new Set(); this.paused = false; this.ended = null; this.stopping = false; this.lead = [];
    this.stopAt = 0; this.stopBy = ''; this.stopTook = null; this.guesses = { open: 0, right: 0, wrong: 0 }; this.reused = 0;
    this.told = {}; this.keptFrom = new Map(); this.saws = []; this.settles = freshSettles();
    if (!m.loop) this.loop = null;  // (a task that is not one of a loop's runs: the loop's picture goes)
    this.active = true;
    for (const x of lead) { this.tally(x); this.clock(x); }
  }

  tally(m) {
    this.task.count++;
    if (m.saw) { this.saws.push(Object.assign({ who: m.who || '', at: m.at }, m.saw)); if (this.saws.length > 50) this.saws.shift(); }
    if (!m.station) return;
    const p = this.per.get(m.station) || { count: 0, last: null, ok: 0, bad: 0 };
    p.count++; p.last = m;
    if (m.color === 'error') p.bad++; else if (m.color === 'done') p.ok++;
    this.per.set(m.station, p);
    if (m.who) {
      const w = this.whos.get(m.station) || new Map();
      w.delete(m.who);              // (the newest last)
      w.set(m.who, m);
      if (w.size > 12) w.delete(w.keys().next().value);
      this.whos.set(m.station, w);
    }
  }

  // The stage clock: a move back answers the oldest open move out at its station (the same AI, reader or
  // worker when it has one), and how long that took is kept for the station's words and the Debug page.
  clock(m) {
    if (!m.station) return;
    const key = (x) => `${x.station}|${x.who || ''}|${x.worker || 0}`;
    if (OUT_ACTS.has(m.act)) {
      const q = this.open.get(key(m)) || [];
      q.push(m); if (q.length > 50) q.shift();
      this.open.set(key(m), q);
      return;
    }
    if (!IN_ACTS.has(m.act)) return;
    let k = key(m);
    if (!(this.open.get(k) || []).length) k = [...this.open.keys()].find((x) => x.startsWith(m.station + '|') && x.endsWith('|' + (m.worker || 0)) && this.open.get(x).length) || '';
    const out = k ? this.open.get(k).shift() : null;
    if (!out) return;
    const ms = Math.max(0, m.at - out.at);
    this.took.set(m.n, ms);
    if (this.took.size > 6000) this.took.delete(this.took.keys().next().value);
    const s = this.stages.get(m.station) || { n: 0, total: 0, last: 0, most: 0 };
    s.n++; s.total += ms; s.last = ms; s.most = Math.max(s.most, ms);
    this.stages.set(m.station, s);
  }

  add(m) {
    if (!m || !ACTS[m.act]) return null;
    if (m.act === 'start' && !m.worker) this.newTask(m);
    else if (!this.active && !m.worker && m.station && !AFTER.has(m.act)) { this.lead.push(m); if (this.lead.length > 20) this.lead.shift(); }
    this.list.push(m);
    const keep = Math.max(20, Math.min(5000, Number(this.keep()) || 200));
    if (this.list.length > keep) this.list.splice(0, this.list.length - keep);
    this.total++;
    this.tally(m);
    this.clock(m);
    const A = ACTS[m.act];
    // (a command your settings refused never reaches Spider: Spider does not work on it, so it is not "now")
    if (m.station && !this.ended && ['step', 'read', 'ask', 'wait', 'guess', 'due', 'command'].includes(m.act) && !(m.act === 'command' && m.color === 'error')) { this.now = m.station; this.nowMove = m; }
    if (A.gate === 'open' && !this.ended) this.gates.add(m.worker || 0);
    if (A.gate === 'shut') this.gates.delete(m.worker || 0);
    if (A.end && m.worker) this.gates.delete(m.worker);       // a worker that ended waits no more
    this.gate = this.gates.size > 0;
    if (m.act === 'pause') this.paused = true;
    if (m.act === 'resume') this.paused = false;
    if (m.act === 'stop' && !m.worker) { this.stopping = true; this.paused = false; if (!this.stopAt) { this.stopAt = m.at; this.stopBy = m.from || ''; } }
    if (A.end && !m.worker) {
      if (this.stopAt) this.stopTook = Math.max(0, m.at - this.stopAt);
      this.ended = m; this.active = false; this.now = ''; this.nowMove = null; this.gate = false; this.gates.clear(); this.paused = false; this.stopping = false;
    }
    if (m.act === 'guess') this.guesses.open++;
    if ((m.act === 'confirmed' || m.act === 'dropped') && this.guesses.open > 0) { this.guesses.open--; this.guesses[m.act === 'confirmed' ? 'right' : 'wrong']++; }
    if (m.reuse) this.reused++;
    if (m.act === 'kept') this.keptFrom.set(m.who || m.text, (this.keptFrom.get(m.who || m.text) || 0) + (m.count || 1));
    if (m.loop && !m.worker) this.loopNote(m);
    this.doing = this.stateNow(m);
    const key = this.lightNow();
    if (key !== this.lightKey) {
      this.lightKey = key;
      this.since = key.startsWith('work:') && this.nowMove ? this.nowMove.at : (key === 'stopping' && this.stopAt ? this.stopAt : m.at);
    }
    return m;
  }

  // 6.5.3: a Boba loop's runs. Each run: asking Boba, then working on its task, then how that task ended (or
  // nothing to do). The loop's own end (run 0) closes the one still open: stopped where STOP stopped it.
  loopNote(m) {
    if (!this.loop || this.loop.id !== m.loop) this.loop = { id: m.loop, of: 0, runs: [], ended: '', endAt: 0, at: m.at };
    const lp = this.loop;
    if (m.of) lp.of = m.of;
    if (!m.run) {
      if (!m.status) return;
      lp.ended = m.status; lp.endAt = m.at;
      const open = lp.runs.find((r) => r.state === 'asking' || r.state === 'working');
      if (open) { open.state = m.status === 'STOPPED' ? 'stopped' : m.status === 'DONE' ? 'done' : 'failed'; open.at = m.at; }
      return;
    }
    let r = lp.runs.find((x) => x.n === m.run);
    if (!r) {
      r = { n: m.run, state: 'asking', at: m.at };
      lp.runs.push(r); lp.runs.sort((a, b) => a.n - b.n);
      if (lp.runs.length > 500) lp.runs.shift();
    }
    if (m.act === 'ask') r.state = 'asking';
    else if (m.act === 'answer' && m.status === 'NONE') r.state = 'nothing';
    else if (m.act === 'noanswer') r.state = 'failed';
    else if (m.act === 'start') { r.state = 'working'; r.task = true; }
    else if (m.act === 'end') r.state = RUN_OF_END[m.status] || 'done';
    else return;
    r.at = m.at;
  }

  // The loop in words: where it is, and how its runs went so far.
  loopLine() {
    const lp = this.loop;
    if (!lp) return '';
    const n = (s) => lp.runs.filter((r) => r.state === s).length;
    const parts = [['done', 'done'], ['failed', 'did not finish'], ['stopped', 'stopped'], ['needs', 'needed you'], ['nothing', 'nothing to do']]
      .filter(([s]) => n(s)).map(([s, w]) => `${n(s)} ${w}`);
    const last = lp.runs[lp.runs.length - 1], ran = lp.runs.filter((r) => r.task).length;   // (a run: a task Boba gave, as the loop counts them)
    const of = lp.of ? ` of at most ${lp.of}` : '';
    const where = lp.ended ? `ended (${lp.ended}) after ${ran} run${ran === 1 ? '' : 's'}`
      : last ? `run ${last.n}${of}: ${RUN_WORD[last.state]}` : 'starting';
    return `Boba loop ${lp.id}: ${where}${parts.length ? '; ' + parts.join(', ') : ''}.`;
  }

  stateNow(m) {
    if (this.ended) return this.ended.color === 'error' ? 'error' : (this.ended.color === 'waiting' ? 'waiting' : 'done');
    if (this.stopping) return 'error';
    if (this.paused) return 'paused';
    if (this.gate) return 'waiting';
    if (!this.now) return m && m.act === 'start' ? 'thinking' : 'idle';
    const st = STATIONS[this.now];
    return st && !st.color.startsWith('#') ? st.color : 'tools';
  }

  // The light's state, as a key: each one shows in words and colour without needing anything to move.
  lightNow() {
    const lp = this.loop;                   // 6.5.3: between a Boba loop's runs, and at its end, the light speaks for the loop
    if (lp && !this.active) {
      const r = lp.runs[lp.runs.length - 1];
      if (!lp.ended) return `loop:${lp.id}:${r ? r.n + ':' + r.state : 0}`;
      if (lp.endAt >= (this.ended ? this.ended.at : 0)) return `loopend:${lp.id}`;
    }
    if (this.ended) {
      if (this.ended.status === 'STOPPED' || this.stopTook != null) return 'stopped';
      return this.ended.color === 'error' ? 'failed' : this.ended.color === 'waiting' ? 'needs' : 'done';
    }
    if (!this.active) return 'idle';
    if (this.stopping) return 'stopping';
    if (this.paused) return 'paused';
    if (this.gate) return 'waiting';
    if (this.now) return `work:${this.now}:${this.nowMove ? this.nowMove.n : 0}`;
    return 'starting';
  }

  // 6.5.1: the light in words, with how long it has been so. heardAt: when the page drawing this last heard
  // from the panel (SPHERE); with no word for quietMs while a task runs, it says "Unknown", never "working".
  light(now = Date.now(), heardAt = null, quietMs = 20000) {
    if (this.active && heardAt != null && now - heardAt > quietMs) {
      return { key: 'unknown', word: `Unknown: no word from the panel for ${say(now - heardAt)}`, color: GREY, since: heardAt, quiet: true };
    }
    const k = this.lightKey, since = this.since || now, d = say(Math.max(0, now - since));
    const st = this.now && STATIONS[this.now];
    const who = this.nowMove && this.nowMove.who ? ` (${this.nowMove.who})` : '';
    const out = (key, word, color) => ({ key, word, color, since });
    if (k === 'idle') return out('idle', 'Resting: no task', 'idle');
    if (k.startsWith('loop:') && this.loop) {                              // 6.5.3
      const lp = this.loop, r = lp.runs[lp.runs.length - 1], of = lp.of ? ` of ${lp.of}` : '';
      if (!r) return out('loop', `Boba loop ${lp.id}: starting · ${d}`, 'thinking');
      if (r.state === 'asking') return out('loop', `Boba loop: asking Boba for run ${r.n}${of} · ${d}`, 'thinking');
      return out('loop', `Boba loop: run ${r.n}${of} ${RUN_WORD[r.state]}; next check-in with Boba · ${d}`, r.state === 'failed' || r.state === 'stopped' ? 'error' : 'thinking');
    }
    if (k.startsWith('loopend:') && this.loop) {
      const lp = this.loop, done = lp.runs.filter((r) => r.state === 'done').length, at = lp.runs.find((r) => r.state === 'stopped');
      const n = lp.runs.filter((r) => r.task).length, runs = `${n} run${n === 1 ? '' : 's'}, ${done} done`;
      const last = lp.runs[lp.runs.length - 1], none = last && last.state === 'nothing';
      if (lp.ended === 'STOPPED') return out('loopend', `Boba loop stopped${at ? ` at run ${at.n}` : ''} · ${runs}`, 'error');
      if (!n && none) return out('loopend', 'Boba loop ended: Boba had nothing to do', 'idle');
      return out('loopend', `Boba loop ${lp.ended === 'DONE' ? 'done' : 'ended (' + lp.ended + ')'} · ${runs}${none ? ', then Boba had nothing to do' : ''}`, lp.ended === 'DONE' ? 'done' : 'error');
    }
    if (k === 'starting') return out('starting', `Starting · ${d}`, 'thinking');
    if (k.startsWith('work:') && st) return out('work', `Working at ${st.word}${who} · ${d}`, st.color);
    if (k === 'waiting') return out('waiting', `Waiting for you · ${d}`, 'waiting');
    if (k === 'paused') return out('paused', `Paused · ${d}`, 'paused');
    if (k === 'stopping') return out('stopping', this.stopBy === 'closing' ? `Stopping · the panel closed ${d} ago` : `Stopping · STOP pressed ${d} ago`, 'error');
    const took = this.ended && this.task.start ? say(Math.max(0, this.ended.at - this.task.start)) : '';
    if (k === 'stopped') return out('stopped', `Stopped${this.stopTook != null ? ` ${say(this.stopTook)} after STOP` : ''}${took ? ` · ran ${took}` : ''}`, 'error');
    if (k === 'failed') return out('failed', `Did not finish (${(this.ended && this.ended.status) || 'a problem'})${took ? ` · ran ${took}` : ''}`, 'error');
    if (k === 'needs') return out('needs', `Ended: it needs you (${(this.ended && this.ended.status) || 'ask'})`, 'waiting');
    if (k === 'done') return out('done', `Done${took ? ` in ${took}` : ''}`, 'done');
    return out(k, k, 'idle');
  }

  // The ones a station has (each a dot of its own, 6.5.1): the clock's schedules, before they come due.
  know(station, whos) {
    if (!STATIONS[station]) return;
    this.known.set(station, (Array.isArray(whos) ? whos : []).map((w) => oneLine(w, 40)).filter(Boolean).slice(0, 12));
  }

  load(list) {
    this.reset();
    for (const m of Array.isArray(list) ? list : []) this.add(m);
    return this.list.length;
  }

  recent(n = 6) { return this.list.slice(-n); }
  lastAt(station) { const p = this.per.get(station); return p ? p.last : null; }
  countAt(station) { const p = this.per.get(station); return p ? p.count : 0; }
  stageAt(station) { const s = this.stages.get(station); return s ? { n: s.n, avg: Math.round(s.total / s.n), last: s.last, most: s.most } : null; }
  tookOf(m) { return m && this.took.has(m.n) ? this.took.get(m.n) : null; }
  guessOpen() { return this.guesses.open > 0; }

  // In words, for the line under the picture and for screen readers.
  summary() {
    if (!this.list.length) return this.cut ? `Nothing yet this time: ${this.cut.tid} was cut off when Spider closed. Its moves are drawn grey, with a Resume knot where it stopped.`
      : 'Nothing yet: each move Spider makes is drawn here as it happens.';
    const used = STATION_IDS.filter((s) => this.countAt(s)).map((s) => `${STATIONS[s].word} ${this.countAt(s)}`);
    const where = this.ended ? `finished (${this.ended.text})` : this.stopping ? 'stopping' : this.paused ? 'paused' : this.gate ? 'waiting for you' : this.now ? `now at ${STATIONS[this.now].word}` : 'resting';
    return `${this.task.count} move${this.task.count === 1 ? '' : 's'} this task, ${where}${used.length ? '. ' + used.join(', ') : ''}.`;
  }

  // The stage clock in one line (Debug, the explain words): how long each station took to answer, this task.
  stagesLine() {
    const parts = [];
    for (const id of STATION_IDS) {
      const s = this.stageAt(id);
      if (s) parts.push(`${STATIONS[id].word} ${s.n}× ${say(s.avg)} on average (longest ${say(s.most)})`);
    }
    return parts.length ? parts.join(' · ') : 'nothing answered yet this task';
  }

  // 6.5.2: something left this PC that would bury the steps as a bead of its own each time (what the SPHERE
  // website is told, at every change of state): counted at its station, never listed; the board rings it once.
  pulse(station, what) {
    if (!STATIONS[station]) return null;
    const t = this.told[station] || (this.told[station] = { n: 0, at: 0, what: '' });
    t.n++; t.at = Date.now(); t.what = String(what || '').slice(0, 140);
    return t;
  }

  // "What am I looking at": a station (or Spider, '') in words.
  explain(station) {
    if (station === 'knot') return this.cutLine();                    // 6.6.2
    if (!station) {
      const L = this.light();
      return `Spider itself: ${STATE_WORDS[this.doing] || this.doing}. ${L.word}. ${this.summary()}`;
    }
    const S = STATIONS[station];
    if (!S) return '';
    const last = this.lastAt(station);
    const n = this.countAt(station);
    const s = this.stageAt(station);
    const time = s ? ` Back in ${say(s.avg)} on average (${s.n}×; the last ${say(s.last)}, the longest ${say(s.most)}).` : '';
    const extra = station === 'tools' && (this.reused || this.guesses.open || this.guesses.right || this.guesses.wrong)
      ? ` ${this.reused ? `${this.reused} learned step${this.reused === 1 ? '' : 's'} used again (no AI asked). ` : ''}` +
        `${this.guesses.right + this.guesses.wrong + this.guesses.open ? `Guesses: ${this.guesses.right} right, ${this.guesses.wrong} wrong, ${this.guesses.open} not settled.` : ''}`
      : '';
    const told = this.told[station];
    const toldWords = told && told.n ? ` Told ${told.n}× this task without a move of its own (the last: ${told.what}).` : '';
    // 6.5.3: Research's sources, and the tools a task found (each a dot of its own at the station)
    const keptN = [...this.keptFrom.values()].reduce((a, b) => a + b, 0);
    const keptWords = station === 'page' && keptN ? ` Passages kept for the AIs: ${keptN} from ${this.keptFrom.size} page${this.keptFrom.size === 1 ? '' : 's'} (${[...this.keptFrom.keys()].slice(0, 6).join(', ')}).` : '';
    const toolsWords = station === 'tools' ? this.toolsLine() : '';
    const loopWords = station === 'ai' && this.loop ? ' ' + this.loopLine() : '';
    const sawWords = station === 'ai' && this.saws.length ? ' ' + this.sawLine() : '';
    const settleWords = station === 'page' && this.settles.n ? ' ' + this.settleLine() : '';
    const known = this.known.get(station);
    const has = known && known.length ? ` There ${known.length === 1 ? 'is' : 'are'} ${known.length}: ${known.join(', ')}.` : '';
    const lastWords = n ? `${n} move${n === 1 ? '' : 's'} this task; the last: ${last.text}${/[.!?)"]$/.test(last.text) ? '' : '.'}` : 'No move there this task.';
    return `${S.word}: ${S.means}. ${lastWords}${time}${extra}${keptWords}${settleWords}${toolsWords}${loopWords}${sawWords}${toldWords}${has}`.replace(/\s+$/, '');
  }

  // 6.5.5: Spider waits for the page to settle after each step (no fixed waits, since 4.3). 'start' opens a wait,
  // 'end' closes it: how long it took, and whether the page settled before the longest wait (how: 'still' or
  // 'steady') or Spider went on at the longest wait ('timeout'). STOP ('stopped') is not counted.
  settle(phase, o = {}) {
    const S = this.settles;
    if (phase === 'start') { S.open = { at: Date.now(), cap: Math.max(1, Number(o.cap) || 9000) }; return S.open; }
    const open = S.open;
    S.open = null;
    if (!open) return null;
    const ms = Math.max(0, Number.isFinite(Number(o.ms)) && o.ms !== null && o.ms !== undefined ? Number(o.ms) : Date.now() - open.at);
    const how = String(o.how || '');
    const out = { ms, how, cap: open.cap, early: how !== 'timeout' };
    if (how === 'stopped') return out;
    S.n++; S.total += ms; S.most = Math.max(S.most, ms);
    if (how === 'timeout') { S.timeouts++; S.cap = open.cap; } else { S.early++; S.earlyTotal += ms; S.earlyMost = Math.max(S.earlyMost, ms); }
    S.last = out;
    return out;
  }

  settleLine() {
    const S = this.settles;
    if (!S.n) return '';
    const s1 = (ms) => `${Math.round(ms / 100) / 10} s`;
    const parts = [];
    if (S.early) parts.push(`The page settled ${S.early}× after a step, on average after ${s1(S.earlyTotal / S.early)} (the longest ${s1(S.earlyMost)}): Spider went on as soon as it did, never after a fixed time`);
    if (S.timeouts) parts.push(`${S.timeouts}× the page did not settle, and Spider went on at the longest wait (${s1(S.cap)})`);
    return parts.join('; ') + '.';
  }

  // 6.5.5: the times an AI's reader saw nothing this task, in words (the picture itself is in the panel's log).
  sawLine() {
    if (!this.saws.length) return '';
    const one = (x) => `${x.who || 'an AI'}: ${x.used ? `took ${x.chars} characters ${SAW_SAY[x.where] || ''} (your setting)` : x.chars
      ? `${x.chars} new characters ${SAW_SAY[x.where] || ''}, not taken` : 'no new text on its page either'}${x.pic ? ', with a picture' : ''}`;
    return `The reader saw nothing ${this.saws.length}× this task (${this.saws.slice(-4).map(one).join('; ')}).`;
  }

  // 6.5.5: the newest picture of an AI's page when its reader saw nothing, this task (its name: the panel keeps it).
  sawPic() {
    for (let i = this.saws.length - 1; i >= 0; i--) if (this.saws[i].pic) return this.saws[i].pic;
    return '';
  }

  // 6.5.3: the tools this task found and checked (Find tools), each by its own last move: ready, needs something,
  // or not checked yet.
  toolsLine() {
    const w = this.whos.get('tools');
    if (!w || !w.size) return '';
    const how = (m) => m.color === 'done' ? 'ready to run' : m.color === 'waiting' ? 'needs something first' : m.color === 'error' ? 'did not work' : 'found, not checked yet';
    return ` Tools this task: ${[...w.entries()].map(([who, m]) => `${who} (${how(m)})`).join(', ')}.`;
  }

  snapshot(n = 80) { return this.list.slice(-n); }

  state() {
    const per = {};
    for (const [k, v] of this.per) per[k] = { count: v.count, ok: v.ok, bad: v.bad, last: v.last ? v.last.act : '' };
    const stages = {};
    for (const id of STATION_IDS) { const s = this.stageAt(id); if (s) stages[id] = s; }
    const whos = {};
    for (const [k, w] of this.whos) whos[k] = [...w.entries()].map(([who, m]) => `${who}:${m.act}`);
    return { total: this.total, kept: this.list.length, task: Object.assign({}, this.task), now: this.now, gate: this.gate, paused: this.paused, stopping: this.stopping,
      ended: this.ended ? { act: this.ended.act, status: this.ended.status, color: this.ended.color } : null, state: this.doing, per,
      acts: this.list.slice(-40).map((m) => (m.station || 'spider') + ':' + m.act), summary: this.summary(),
      light: this.light(), stages, stopTook: this.stopTook, guesses: Object.assign({}, this.guesses), reused: this.reused, whos,
      known: Object.fromEntries(this.known), told: JSON.parse(JSON.stringify(this.told)), keptFrom: Object.fromEntries(this.keptFrom),
      loop: this.loop ? { id: this.loop.id, of: this.loop.of, ended: this.loop.ended, runs: this.loop.runs.map((r) => `${r.n}:${r.state}`), line: this.loopLine() } : null,
      saws: this.saws.map((x) => Object.assign({}, x)), sawLine: this.sawLine(),
      settles: { n: this.settles.n, early: this.settles.early, timeouts: this.settles.timeouts, most: this.settles.most, open: !!this.settles.open,
        avgEarly: this.settles.early ? Math.round(this.settles.earlyTotal / this.settles.early) : 0 }, settleLine: this.settleLine(),
      cut: this.cut ? { tid: this.cut.tid, steps: this.cut.steps, per: Object.assign({}, this.cut.per), last: this.cut.last, moves: this.cut.trail.length, line: this.cutLine() } : null };
  }
}

// 6.5.1: what may lead into a task (see newTask): only what started it.
function leadsInto(x, from) {
  const f = String(from || '');
  if (x.act === 'due') return /^(Schedule|Watch) /.test(f) && (!x.who || f.includes(x.who));
  if (x.act === 'command') return f.startsWith('remote:');
  if (x.station === 'ai' && x.who === 'Boba') return f === 'Boba';
  return false;
}

// A length of time in words: 0.4 s, 12 s, 3 min 20 s, 2 h 5 min.
export function say(ms) {
  const s = Math.max(0, Number(ms) || 0) / 1000;
  if (s < 9.95) return `${Math.round(s * 10) / 10} s`;
  const all = Math.round(s);                                   // rounded first, then worded: never "120 s" or "2 min 60 s"
  if (all < 120) return `${all} s`;
  if (all < 7200) { const m = Math.floor(all / 60), r = all - m * 60; return r ? `${m} min ${r} s` : `${m} min`; }
  const mins = Math.round(s / 60), h = Math.floor(mins / 60), m = mins - h * 60;   // rounded once: never "2 min 60 s"
  return m ? `${h} h ${m} min` : `${h} h`;
}

const STATE_WORDS = {
  idle: 'resting', thinking: 'thinking', browser: 'working on a page', desktop: 'working on Windows', python: 'running Python',
  tools: 'using its own tools', waiting: 'waiting for you', paused: 'paused', done: 'done', error: 'stopped with a problem', loop: 'running by itself',
};
