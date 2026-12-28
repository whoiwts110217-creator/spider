// sphere-moves.js -- 6.6.2: Spider's moves on SPHERE's sphere itself, in 3D, in the same colours (idea 344).
//
// Each move the panel sends (lib/moves.js) travels along the sphere's own lines: from SPIDER to the ability it
// went to, and on to the thing itself when the sphere has it and a line joins them (the AI by its name, the
// schedule that came due, the site of the tab Spider works in), or back the same way for an answer. "Waiting for
// you" goes to the "Waiting for your OK" bubble when the sphere shows it. A move of Spider itself (a task starts,
// pauses, carries on, stops or ends) rings SPIDER; so does a move whose place is not on the sphere (hidden by the
// key, or not there yet). Nothing is invented: no move, no spark, and a spark only ever follows a real line.

import { STATIONS } from './moves.js';

// Where each station of Spider at work is on the sphere (lib/graph.js: Spider's abilities; One Spider's phone)
export const STATION_NODE = {
  page: 'hub:browser', ai: 'hub:brains', tools: 'hub:tools', python: 'hub:python',
  windows: 'hub:desktop', clock: 'hub:schedules', phone: 'app:phone', you: 'action:waiting',
};

// The way one move goes on the sphere: { path: [node ids from where it leaves to where it arrives], dir, ring }.
// ring: the bubble that rings instead, when nothing travels ('' with a path). null: not a move.
// o: { has(id): the sphere shows it; edge(a, b): a line joins them (either way);
//      ai(label): the node of the AI with that name; sched(id): the node of that schedule; site: the work tab's site node }
export function sparkPath(m, o = {}) {
  if (!m || typeof m !== 'object' || typeof m.act !== 'string') return null;
  const has = typeof o.has === 'function' ? o.has : () => false;
  const edge = typeof o.edge === 'function' ? o.edge : () => false;
  const spider = has('spider') ? 'spider' : '';
  if (!m.station) return { path: [], dir: '', ring: spider };
  if (!STATIONS[m.station]) return null;
  const hub = STATION_NODE[m.station];
  if (!spider || !hub || !has(hub) || !edge('spider', hub)) return { path: [], dir: '', ring: spider };
  const path = ['spider', hub];
  let next = '';
  if (m.station === 'ai' && m.who && typeof o.ai === 'function') next = o.ai(m.who) || '';
  else if (m.station === 'clock' && m.who && typeof o.sched === 'function') next = o.sched(m.who) || '';
  else if (m.station === 'page' && o.site) next = o.site;
  if (next && next !== hub && has(next) && edge(hub, next)) path.push(next);
  const dir = m.dir === 'in' ? 'in' : 'out';
  return { path: dir === 'in' ? path.reverse() : path, dir, ring: '' };
}

// How long a spark takes along one line, and how long the line keeps the move's colour after it.
export const SPARK_MS = 650;
export const TRACE_MS = 3200;
export const SPARKS_MOST = 24;            // more at once (a burst of moves): the oldest arrive at once

// Where a spark is after ms milliseconds on its path: the line it is on (i, from 0) and how far along it (u, 0 to 1).
// done: it has arrived.
export function sparkAt(path, ms) {
  const lines = Math.max(1, (path || []).length - 1);
  const f = Math.max(0, Number(ms) || 0) / (SPARK_MS * lines);
  if (f >= 1) return { i: lines - 1, u: 1, done: true };
  const k = f * lines, i = Math.min(lines - 1, Math.floor(k));
  return { i, u: k - i, done: false };
}
