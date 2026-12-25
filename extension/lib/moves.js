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
// A move: { n, at, station, act, dir, color, text, tid, worker, who }
//   station  one of STATIONS' ids, or '' for Spider itself (a task starts, pauses, stops, ends)
//   act      one of ACTS' keys: what happened
//   dir      'out' (Spider to the station), 'in' (the station to Spider) or '' (Spider itself)
//   color    the state colour key (emblem.js STATE_COLOR) the picture uses: an error is red wherever it is
//   text     the move in plain words, as the panel's log says it (the same privacy as the log)
//   worker   a swarm worker's number (0: Spider itself)
//   who      which AI, schedule or channel, when it matters (a dot of its own at the station)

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
  phone: { word: 'Phone', color: '#94d82d', deg: 315, means: 'alerts to your phone, and commands that come from afar (phone, messages, the SPHERE website)' },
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
  alert: { words: 'an alert sent', dir: 'out', color: '' },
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
const AFTER = new Set(['alert', 'accepted', 'refused', 'learned', 'result', 'failed']);

const END_COLOR = { DONE: 'done', FAILED: 'error', STOPPED: 'error', LIMIT: 'waiting', ASK: 'waiting' };
let seq = 0;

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
  };
}

function oneLine(s, n) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}

// The moves so far, and what they add up to now: the station working now, the gate, pause, how each
// station's moves went in this task. Kept to `keep` moves (Settings, Look and feel: "Moves kept").
export class MoveLog {
  constructor(o = {}) {
    this.keep = typeof o.keep === 'function' ? o.keep : () => (Number(o.keep) || 200);
    this.reset();
  }

  reset() {
    this.list = [];
    this.task = { tid: '', start: 0, count: 0 };
    this.per = new Map();           // station -> { count, last }
    this.whos = new Map();          // station -> Map(who -> last move)   (each AI, schedule or channel its own dot)
    this.now = '';                  // the station of the latest step, ask or wait ('' when nothing works)
    this.gate = false;              // waiting for you (Spider, or any swarm worker)
    this.gates = new Set();         // who waits for you: 0 = Spider, n = swarm worker n
    this.paused = false;
    this.ended = null;              // the end move of the last task
    this.active = false;            // a task started and not ended
    this.stopping = false;          // STOP pressed, the task not yet ended
    this.lead = [];                 // moves between tasks that lead into the next (a schedule due, a command from afar, Boba's next task)
    this.doing = 'idle';           // what Spider does now, as a state word (emblem.js STATE_COLOR)
    this.total = 0;
  }

  // A new task: a fresh picture. A schedule that came due or a command from afar just before it belongs to it.
  newTask(m) {
    const lead = this.lead.filter((x) => m.at - x.at < 60000);
    this.task = { tid: m.tid || '', start: m.at, count: 0 };
    this.per = new Map(); this.whos = new Map();
    this.now = ''; this.gate = false; this.gates = new Set(); this.paused = false; this.ended = null; this.stopping = false; this.lead = [];
    this.active = true;
    for (const x of lead) this.tally(x);
  }

  tally(m) {
    this.task.count++;
    if (!m.station) return;
    const p = this.per.get(m.station) || { count: 0, last: null, ok: 0, bad: 0 };
    p.count++; p.last = m;
    if (m.color === 'error') p.bad++; else if (m.color === 'done') p.ok++;
    this.per.set(m.station, p);
    if (m.who) {
      const w = this.whos.get(m.station) || new Map();
      w.set(m.who, m);
      if (w.size > 8) w.delete(w.keys().next().value);
      this.whos.set(m.station, w);
    }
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
    const A = ACTS[m.act];
    if (m.station && !this.ended && ['step', 'read', 'ask', 'wait', 'guess', 'due', 'command'].includes(m.act)) this.now = m.station;
    if (A.gate === 'open' && !this.ended) this.gates.add(m.worker || 0);
    if (A.gate === 'shut') this.gates.delete(m.worker || 0);
    if (A.end && m.worker) this.gates.delete(m.worker);       // a worker that ended waits no more
    this.gate = this.gates.size > 0;
    if (m.act === 'pause') this.paused = true;
    if (m.act === 'resume') this.paused = false;
    if (m.act === 'stop' && !m.worker) { this.stopping = true; this.paused = false; }
    if (A.end && !m.worker) { this.ended = m; this.active = false; this.now = ''; this.gate = false; this.gates.clear(); this.paused = false; this.stopping = false; }
    this.doing = this.stateNow(m);
    return m;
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

  load(list) {
    this.reset();
    for (const m of Array.isArray(list) ? list : []) this.add(m);
    return this.list.length;
  }

  recent(n = 6) { return this.list.slice(-n); }
  lastAt(station) { const p = this.per.get(station); return p ? p.last : null; }
  countAt(station) { const p = this.per.get(station); return p ? p.count : 0; }

  // In words, for the line under the picture and for screen readers.
  summary() {
    if (!this.list.length) return 'Nothing yet: each move Spider makes is drawn here as it happens.';
    const used = STATION_IDS.filter((s) => this.countAt(s)).map((s) => `${STATIONS[s].word} ${this.countAt(s)}`);
    const where = this.ended ? `finished (${this.ended.text})` : this.stopping ? 'stopping' : this.paused ? 'paused' : this.gate ? 'waiting for you' : this.now ? `now at ${STATIONS[this.now].word}` : 'resting';
    return `${this.task.count} move${this.task.count === 1 ? '' : 's'} this task, ${where}${used.length ? '. ' + used.join(', ') : ''}.`;
  }

  // "What am I looking at": a station (or Spider, '') in words.
  explain(station) {
    if (!station) return `Spider itself: ${STATE_WORDS[this.doing] || this.doing}. ${this.summary()}`;
    const S = STATIONS[station];
    if (!S) return '';
    const last = this.lastAt(station);
    const n = this.countAt(station);
    return `${S.word}: ${S.means}. ${n ? `${n} move${n === 1 ? '' : 's'} this task; the last: ${last.text}` : 'No move there this task.'}`;
  }

  snapshot(n = 80) { return this.list.slice(-n); }

  state() {
    const per = {};
    for (const [k, v] of this.per) per[k] = { count: v.count, ok: v.ok, bad: v.bad, last: v.last ? v.last.act : '' };
    return { total: this.total, kept: this.list.length, task: Object.assign({}, this.task), now: this.now, gate: this.gate, paused: this.paused, stopping: this.stopping,
      ended: this.ended ? { act: this.ended.act, status: this.ended.status, color: this.ended.color } : null, state: this.doing, per,
      acts: this.list.slice(-40).map((m) => (m.station || 'spider') + ':' + m.act), summary: this.summary() };
  }
}

const STATE_WORDS = {
  idle: 'resting', thinking: 'thinking', browser: 'working on a page', desktop: 'working on Windows', python: 'running Python',
  tools: 'using its own tools', waiting: 'waiting for you', paused: 'paused', done: 'done', error: 'stopped with a problem', loop: 'running by itself',
};
