// kinds.js -- 6.6.2 "Everything connected": SPHERE's kinds of thing and kinds of connection, from the owner's
// SPHERE brief (§4): projects, missions, tasks, applications, repositories, skills, scripts, blocks, documents,
// evidence and owner actions; contains, requires, produces, supports, depends on, blocks and belongs to. Each kind of
// thing has its own symbol and each kind of connection its own line, both in SPHERE's key. A connection keeps the
// words of the record that made it, so SPHERE can say why two things are linked. Nothing here makes a node or a
// link: lib/graph.js makes them, each from a real record.

// ---------------------------------------------------------------- kinds of thing
export const KINDS = {
  spider: { word: 'Spider', means: 'Spider itself, in the middle', shape: 'spider' },
  project: { word: 'Project', means: 'what Spider works for', shape: 'star' },
  mission: { word: 'Mission', means: 'work that runs over several tasks: a Boba work loop or a schedule', shape: 'orbit' },
  task: { word: 'Task', means: 'one job, from the silk ledger', shape: 'circle' },
  application: { word: 'Application', means: 'a program of Caveman Focus (the parts on One Spider)', shape: 'window' },
  repository: { word: 'Repository', means: 'a code repository a tool or a skill came from', shape: 'fork' },
  skill: { word: 'Skill', means: 'what Spider learned or was given', shape: 'diamond' },
  script: { word: 'Python script', means: 'a script the helper keeps', shape: 'page' },
  run: { word: 'Python run', means: 'one run of Python, with its result', shape: 'play' },
  block: { word: 'Block', means: 'MILLENNIUM: a group of pieces, or a piece failing here', shape: 'square' },
  document: { word: 'Document', means: 'your notes, where requirements and ideas come from', shape: 'doc' },
  requirement: { word: 'Requirement', means: 'one of your checklist P00–P16, filled from evidence', shape: 'flag' },
  evidence: { word: 'Evidence', means: 'the test results kept for one environment', shape: 'shield' },
  action: { word: 'Needs you', means: 'something only you can do', shape: 'alert' },
  website: { word: 'Website', means: 'a site Spider worked on', shape: 'globe' },
  ai: { word: 'AI brain', means: 'an AI Spider thinks with', shape: 'spark' },
  tool: { word: 'Tool', means: 'a tool Spider found or uses', shape: 'cross' },
  ability: { word: 'Part of Spider', means: 'one of Spider\'s abilities', shape: 'hexagon' },
};
// The owner's eleven kinds (the brief) come first in the key; Spider's own kinds follow.
export const OWNER_KINDS = ['project', 'mission', 'task', 'application', 'repository', 'skill', 'script', 'block', 'document', 'evidence', 'action'];
const TYPE_KIND = {
  spider: 'spider', project: 'project', loop: 'mission', schedule: 'mission', task: 'task', application: 'application',
  repository: 'repository', skill: 'skill', script: 'script', run: 'run', group: 'block', block: 'block', document: 'document',
  requirement: 'requirement', evidence: 'evidence', action: 'action', site: 'website', ai: 'ai', tool: 'tool', hub: 'ability',
};
export const NODE_TYPES = Object.keys(TYPE_KIND);
export const kindOf = (n) => TYPE_KIND[n && n.type] || '';

// ---------------------------------------------------------------- kinds of connection
// Each link is stored once, read from its first end ("a"); seen from the other end it reads with `back`.
// tone: a palette colour of theme.css (lib/look.js), so the lines follow the owner's theme.
export const RELS = {
  contains: { word: 'contains', back: 'belongs to', means: 'one holds the other', tone: 'blue', dash: [], w: 1 },
  'belongs to': { word: 'belongs to', back: 'contains', means: 'one is part of the other', tone: 'blue', dash: [], w: 1 },
  requires: { word: 'requires', back: 'is needed by', means: 'one needs the other to work', tone: 'amber', dash: [5, 3], w: 1.2 },
  produces: { word: 'produces', back: 'is produced by', means: 'one made the other', tone: 'green', dash: [], w: 1.2 },
  supports: { word: 'supports', back: 'is supported by', means: 'one helps or proves the other', tone: 'violet', dash: [], w: 1.2 },
  'depends on': { word: 'depends on', back: 'is depended on by', means: 'one only works while the other is there', tone: 'cyan', dash: [2, 3], w: 1.2 },
  blocks: { word: 'blocks', back: 'is blocked by', means: 'one holds the other up until it is dealt with', tone: 'red', dash: [], w: 1.8 },
};
export const REL_KINDS = Object.keys(RELS);

// The words a record gives a link -> its kind. flip: the kind reads from the second end (b) to the first (a):
// "learned from" (skill -> task) is the task producing the skill.
const R = (rel, flip, guess) => ({ rel, flip: !!flip, guess: !!guess });
const BY_WORDS = {
  'works on': (a) => (a === 'skill' ? R('depends on') : R('supports')),
  'part of Spider': R('contains'),
  'dispatches for': R('supports'),
  'proven by': R('supports', true),
  brain: R('contains'),
  'work loop': R('contains'),
  dispatched: R('produces'),
  'self-test': R('contains'),
  task: R('contains'),
  'task you gave': R('contains'),
  'thought with': R('requires'),
  visited: R('contains'),
  'worked on': R('requires'),
  ran: R('produces'),
  'Python run': R('contains'),
  'saved script': R('contains'),
  'ran script': R('requires'),
  'saved as': R('produces'),
  'known tool': R('contains'),
  source: R('belongs to'),
  'used in': R('supports'),
  'needs Python': R('requires'),
  'used tool': R('requires'),
  'learned from': R('produces', true),
  'last updated by': R('produces', true),
  'used skill': R('requires'),
  watches: R('depends on'),
  reads: R('depends on'),
  'starts on': R('depends on'),
  pieces: R('contains'),
  'failing piece': R('blocks', true),
  evidence: R('contains'),
  'needs you': R('blocks', true),
  about: R('blocks'),
  // 6.6.2: the things SPHERE joins in now
  lists: R('contains'),
  'ideas from': R('supports'),
  'needs pieces': R('requires'),
  'part of Caveman Focus': R('belongs to'),
  'in Spider': R('contains'),
  'talks to Spider': R('supports'),
  'proved by': R('supports', true),
  'runs Python for': R('supports'),
  'shows Spider on the desktop': R('supports'),
  coordinates: R('supports'),
  'a brain on this PC': R('supports'),
  'clicks for': R('supports'),
  'comes from': R('belongs to'),
  'kept on': R('belongs to'),
  'needs the helper': R('requires'),
  'skill used in a run': R('requires'),
  'skill learned in a run': R('produces'),
  'ideas for Spider': R('supports'),
  'shows the One Spider part': R('supports'),
};
// A part of Spider (a hub) holds what it lists: its skills by kind, its schedules by kind ("watch", "site", ...).
export function relFor(words, aType, bType) {
  const w = String(words || '').trim();
  const f = BY_WORDS[w] || (/^run \d+$/.test(w) ? R('contains') : null);
  if (f) return typeof f === 'function' ? f(aType, bType) : f;
  if (aType === 'hub') return R('contains');
  return R('supports', false, true);          // words SPHERE does not know yet: said as a guess in "why"
}
export const knownWords = (w) => Object.prototype.hasOwnProperty.call(BY_WORDS, String(w || '').trim()) || /^run \d+$/.test(String(w || ''));

// How a link reads from one of its ends: "contains" from the holder, "belongs to" from the part.
// from: the id of the end you read from (the selected thing).
export function relWord(e, from) {
  const r = RELS[e.rel] || RELS.supports;
  const subj = e.flip ? e.b : e.a;           // the end the kind's word is said from
  return from === subj ? r.word : r.back;
}

// Why two things are linked, in words: the kind (read from the first end), the record's words, and what the record
// says (its step, its source, its run...). labelOf(id) -> a thing's name.
export function whyWords(e, labelOf) {
  const r = RELS[e.rel] || RELS.supports;
  const [s, o] = e.flip ? [e.b, e.a] : [e.a, e.b];
  const lines = [`${labelOf(s)} ${r.word} ${labelOf(o)} (${r.means}${e.guess ? '; a guess: SPHERE does not know the words below yet' : ''}).`,
    `The record calls it "${e.kind}" (from ${labelOf(e.a)} to ${labelOf(e.b)}).`];
  if (e.why) lines.push(String(e.why));
  return lines;
}

// ---------------------------------------------------------------- "Show me everything connected to Caveman Focus"
// A question about SPHERE's map, answered by opening SPHERE on that thing, never sent as a task. Narrow on
// purpose: it needs "connected / linked / related to" and a name SPHERE has (names), else it is a task as before.
const CONNECTED = /^(?:spider[,:]?\s+)?(?:please\s+)?(?:(?:can|could|would)\s+you\s+)?(?:show|tell|give)?\s*(?:me\s+)?(?:everything|all|anything|what(?:ever)?|what'?s|what\s+is|what\s+are|things?)?\s*(?:that'?s\s+|that\s+is\s+|that\s+are\s+|is\s+|are\s+)?(?:connected|linked|related|tied|joined)\s+(?:up\s+)?(?:to|with)\s+(.+?)\s*(?:in\s+sphere|on\s+the\s+sphere)?\s*[.?!]*\s*(?:please)?\s*$/i;
export const looksConnected = (text) => { const t = String(text || '').trim(); return !!t && t.length <= 120 && !/\n/.test(t) && CONNECTED.test(t); };
export function connectedAsk(text, names = []) {
  const t = String(text || '').trim();
  if (!t || t.length > 120 || /\n/.test(t) || /https?:\/\/|www\./i.test(t)) return '';
  const m = CONNECTED.exec(t);
  if (!m) return '';
  const want = m[1].replace(/^(?:the|my|our)\s+/i, '').replace(/['’]s$/, '').trim();
  const low = want.toLowerCase();
  const hit = names.find((n) => String(n).toLowerCase() === low) || names.find((n) => low.length >= 3 && String(n).toLowerCase().startsWith(low));
  return hit || '';
}

// The best node for a name: an exact name first, then the start of a name, then a name that contains it.
// Spider's own kinds come before records (Caveman Focus the project before a task that mentions it).
const PREFER = ['project', 'spider', 'application', 'hub', 'requirement', 'document', 'group', 'repository', 'ai', 'skill', 'tool', 'schedule', 'loop', 'site', 'script', 'task', 'run', 'block', 'evidence', 'action'];
export function findNode(nodes, name) {
  const low = String(name || '').trim().toLowerCase();
  if (!low) return null;
  const rank = (n) => { const i = PREFER.indexOf(n.type); return i < 0 ? 99 : i; };
  const by = (test) => nodes.filter(test).sort((a, b) => rank(a) - rank(b))[0] || null;
  const name0 = (n) => String(n.label || '').toLowerCase().replace(/\s+\d+\/\d+$/, '');
  return by((n) => name0(n) === low || n.id.toLowerCase() === low) || by((n) => name0(n).startsWith(low)) || by((n) => low.length >= 3 && name0(n).includes(low));
}

// ---------------------------------------------------------------- symbols
// Each kind's symbol, drawn at (x, y) with radius r: simple shapes that still read at a few pixels.
export function drawKind(ctx, kind, x, y, r, fill, line) {
  const k = (KINDS[kind] || KINDS.task).shape;
  const TAU = Math.PI * 2;
  const poly = (pts) => { ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(x + px * r, y + py * r) : ctx.moveTo(x + px * r, y + py * r))); ctx.closePath(); };
  const star = (n, inner) => { const pts = []; for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? inner : 1; pts.push([Math.cos(a) * q, Math.sin(a) * q]); } poly(pts); };
  ctx.fillStyle = fill;
  ctx.strokeStyle = line || fill;
  ctx.lineWidth = Math.max(1, r * 0.18);
  switch (k) {
    case 'star': star(5, 0.45); ctx.fill(); break;
    case 'spark': star(4, 0.38); ctx.fill(); break;
    case 'diamond': poly([[0, -1.15], [1, 0], [0, 1.15], [-1, 0]]); ctx.fill(); break;
    case 'square': poly([[-0.85, -0.85], [0.85, -0.85], [0.85, 0.85], [-0.85, 0.85]]); ctx.fill(); break;
    case 'hexagon': poly([0, 1, 2, 3, 4, 5].map((i) => [Math.cos(i * TAU / 6), Math.sin(i * TAU / 6)])); ctx.fill(); break;
    case 'play': poly([[-0.7, -0.95], [1, 0], [-0.7, 0.95]]); ctx.fill(); break;
    case 'alert': poly([[0, -1.1], [1.05, 0.85], [-1.05, 0.85]]); ctx.fill(); ctx.fillStyle = line || '#000'; ctx.fillRect(x - r * 0.09, y - r * 0.35, r * 0.18, r * 0.65); ctx.fillRect(x - r * 0.09, y + r * 0.45, r * 0.18, r * 0.18); break;
    case 'flag': poly([[-0.7, -1], [0.9, -0.55], [-0.7, -0.1]]); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - r * 0.7, y - r); ctx.lineTo(x - r * 0.7, y + r); ctx.stroke(); break;
    case 'shield': poly([[-0.85, -0.9], [0.85, -0.9], [0.85, 0.1], [0, 1], [-0.85, 0.1]]); ctx.fill(); break;
    case 'page': poly([[-0.75, -1], [0.75, -1], [0.75, 1], [-0.75, 1]]); ctx.fill(); break;
    case 'doc': poly([[-0.75, -1], [0.3, -1], [0.75, -0.55], [0.75, 1], [-0.75, 1]]); ctx.fill(); break;
    case 'window': {
      poly([[-1, -0.8], [1, -0.8], [1, 0.8], [-1, 0.8]]); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.38); ctx.lineTo(x + r, y - r * 0.38); ctx.strokeStyle = line || '#000'; ctx.stroke();
      break;
    }
    case 'cross': poly([[-0.33, -1], [0.33, -1], [0.33, -0.33], [1, -0.33], [1, 0.33], [0.33, 0.33], [0.33, 1], [-0.33, 1], [-0.33, 0.33], [-1, 0.33], [-1, -0.33], [-0.33, -0.33]]); ctx.fill(); break;
    case 'fork': {
      ctx.lineWidth = Math.max(1.2, r * 0.36); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - r * 0.45, y - r * 0.8); ctx.lineTo(x - r * 0.45, y + r * 0.8); ctx.moveTo(x - r * 0.45, y + r * 0.25); ctx.quadraticCurveTo(x + r * 0.55, y + r * 0.2, x + r * 0.55, y - r * 0.8); ctx.stroke();
      ctx.lineCap = 'butt';
      break;
    }
    case 'orbit': {
      ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.15, r * 0.5, -0.5, 0, TAU); ctx.stroke();
      break;
    }
    case 'globe': {
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = line || '#000'; ctx.lineWidth = Math.max(0.8, r * 0.14);
      ctx.beginPath(); ctx.ellipse(x, y, r * 0.42, r, 0, 0, TAU); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.stroke();
      break;
    }
    default: ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
}
export const SHAPES = ['spider', 'star', 'orbit', 'circle', 'window', 'fork', 'diamond', 'page', 'play', 'square', 'doc', 'flag', 'shield', 'alert', 'globe', 'spark', 'cross', 'hexagon'];
