// assembly.js -- 6.6.2: the owner's own assembly in MILLENNIUM (ideas 388 and 397). The owner drags pieces into
// capabilities they name; each capability shows what is still missing (every piece its pieces stand on that is not
// in it), and the whole arrangement is kept on this PC and can be saved to a file and loaded again. Spider never
// adds, moves or removes a piece in it by itself: only the owner's drag, click or loaded file does.
// Pure: MILLENNIUM keeps the result in chrome.storage.local ('assemblies'), next to 'assembly' (each piece's
// "Accepted into my assembly" and note, as before).

export const LAYOUT_KIND = 'spider-millennium-layout';
export const LAYOUT_V = 1;
export const CAPS_MOST = 40;
export const PIECES_MOST = 160;
export const NAME_MOST = 60;
export const NOTE_MOST = 2000;

const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export function emptyAssemblies() { return { v: LAYOUT_V, caps: [] }; }

// What was stored, made safe to use (an old or broken value gives an empty one, never an error)
export function readStored(st, known) {
  const out = emptyAssemblies();
  if (!st || !Array.isArray(st.caps)) return out;
  const ok = known ? new Set(known) : null;
  for (const c of st.caps.slice(0, CAPS_MOST)) {
    if (!c || typeof c !== 'object') continue;
    const id = /^cap-\d{1,6}$/.test(String(c.id)) ? String(c.id) : null;
    if (!id || out.caps.some((x) => x.id === id)) continue;
    const pieces = [];
    for (const p of Array.isArray(c.pieces) ? c.pieces : []) {
      const s = String(p);
      if ((!ok || ok.has(s)) && !pieces.includes(s) && pieces.length < PIECES_MOST) pieces.push(s);
    }
    out.caps.push({ id, name: clean(c.name, NAME_MOST) || 'Capability', pieces, at: String(c.at || '') });
  }
  return out;
}

export function capOf(st, capId) { return (st.caps || []).find((c) => c.id === capId) || null; }

export function newCap(st, name, at = new Date().toISOString()) {
  if (st.caps.length >= CAPS_MOST) return null;
  const n = st.caps.reduce((m, c) => Math.max(m, Number(String(c.id).slice(4)) || 0), 0) + 1;
  const cap = { id: 'cap-' + n, name: clean(name, NAME_MOST) || `Capability ${n}`, pieces: [], at };
  st.caps.push(cap);
  return cap;
}

export function renameCap(st, capId, name) {
  const c = capOf(st, capId);
  const nm = clean(name, NAME_MOST);
  if (!c || !nm) return false;
  c.name = nm;
  return true;
}

export function dropCap(st, capId) {
  const i = st.caps.findIndex((c) => c.id === capId);
  if (i < 0) return null;
  return st.caps.splice(i, 1)[0];
}

// Put a piece in a capability: at the end, or just before another of its pieces. A piece already in it moves.
export function putPiece(st, capId, pieceId, before = null) {
  const c = capOf(st, capId);
  if (!c || !pieceId || pieceId === before) return false;
  const was = c.pieces.indexOf(pieceId);
  if (was < 0 && c.pieces.length >= PIECES_MOST) return false;
  if (was >= 0) c.pieces.splice(was, 1);
  const at = before ? c.pieces.indexOf(before) : -1;
  if (at >= 0) c.pieces.splice(at, 0, pieceId); else c.pieces.push(pieceId);
  return true;
}

export function takePiece(st, capId, pieceId) {
  const c = capOf(st, capId);
  if (!c) return false;
  const i = c.pieces.indexOf(pieceId);
  if (i < 0) return false;
  c.pieces.splice(i, 1);
  return true;
}

// Everything the capability's pieces stand on (all the way down) that is not in it, nearest first:
// [{ id, depth, for: [the pieces in it that need it directly or further down] }]. depsOf(id) -> [ids].
export function missingFor(pieces, depsOf) {
  const inside = new Set(pieces);
  const found = new Map();
  for (const p of pieces) {
    const seen = new Set([p]);
    let layer = [p], depth = 0;
    while (layer.length) {
      depth++;
      const next = [];
      for (const x of layer) {
        for (const d of depsOf(x) || []) {
          if (seen.has(d)) continue;
          seen.add(d);
          next.push(d);
          if (inside.has(d)) continue;
          const m = found.get(d) || { id: d, depth, for: [] };
          m.depth = Math.min(m.depth, depth);
          if (!m.for.includes(p)) m.for.push(p);
          found.set(d, m);
        }
      }
      layer = next;
    }
  }
  return [...found.values()].sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id));
}

// One capability in one environment: its pieces' colours, how many are green, and what is missing.
export function capState(cap, bd, depsOf) {
  const col = (id) => (bd && bd[id] ? bd[id].color : 'GRAY');
  const pieces = cap.pieces.map((id) => ({ id, color: col(id) }));
  const green = pieces.filter((p) => p.color === 'GREEN').length;
  const missing = missingFor(cap.pieces, depsOf).map((m) => Object.assign({ color: col(m.id) }, m));
  return { id: cap.id, name: cap.name, pieces, green, missing, complete: pieces.length > 0 && !missing.length };
}

export function capWords(s) {
  if (!s.pieces.length) return `${s.name}: empty. Drag pieces from the board into it.`;
  const head = `${s.name}: ${s.pieces.length} piece${s.pieces.length === 1 ? '' : 's'}, ${s.green} green here`;
  if (!s.missing.length) return `${head}. Nothing missing: everything they stand on is in it.`;
  const few = s.missing.slice(0, 6).map((m) => m.id).join(', ');
  return `${head}. Still missing ${s.missing.length} piece${s.missing.length === 1 ? '' : 's'} they stand on: ${few}${s.missing.length > 6 ? ` and ${s.missing.length - 6} more` : ''}.`;
}

// ---------------------------------------------------------------- the layout file (saved to, and loaded from, this PC)
export function layoutFile(st, assembly, version, at = new Date().toISOString()) {
  const accepted = [], notes = {};
  for (const [id, a] of Object.entries(assembly || {})) {
    if (!a || typeof a !== 'object') continue;
    if (a.accepted) accepted.push(id);
    if (a.note) notes[id] = String(a.note).slice(0, NOTE_MOST);
  }
  return { kind: LAYOUT_KIND, v: LAYOUT_V, spider: String(version || ''), saved: at,
    caps: st.caps.map((c) => ({ name: c.name, pieces: c.pieces.slice() })), accepted: accepted.sort(), notes };
}

// A layout file read back: { ok, why, caps (with fresh ids), accepted, notes, dropped: [ids this Spider has no piece for] }
export function readLayout(obj, known) {
  const bad = (why) => ({ ok: false, why, caps: [], accepted: [], notes: {}, dropped: [] });
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return bad('it is not a layout file');
  if (obj.kind !== LAYOUT_KIND) return bad(`it is not a MILLENNIUM layout (kind "${clean(obj.kind, 40) || 'none'}")`);
  if (Number(obj.v) > LAYOUT_V) return bad(`it was saved by a newer Spider (layout version ${clean(obj.v, 8)})`);
  if (!Array.isArray(obj.caps)) return bad('it has no capabilities in it');
  const ok = new Set(known || []);
  const dropped = new Set();
  const keep = (id) => { const s = String(id); if (ok.has(s)) return true; dropped.add(clean(s, 40)); return false; };
  const caps = [];
  obj.caps.slice(0, CAPS_MOST).forEach((c, i) => {
    if (!c || typeof c !== 'object') return;
    const pieces = [];
    for (const p of Array.isArray(c.pieces) ? c.pieces : []) if (keep(p) && !pieces.includes(String(p)) && pieces.length < PIECES_MOST) pieces.push(String(p));
    caps.push({ id: 'cap-' + (caps.length + 1), name: clean(c.name, NAME_MOST) || `Capability ${i + 1}`, pieces, at: '' });
  });
  const accepted = [...new Set((Array.isArray(obj.accepted) ? obj.accepted : []).map(String))].filter(keep);
  const notes = {};
  for (const [id, n] of Object.entries(obj.notes && typeof obj.notes === 'object' ? obj.notes : {})) if (keep(id)) notes[id] = String(n).slice(0, NOTE_MOST);
  return { ok: true, why: '', caps, accepted, notes, dropped: [...dropped].filter(Boolean).sort(), spider: clean(obj.spider, 20), saved: clean(obj.saved, 40) };
}

export function loadWords(r, before) {
  if (!r.ok) return `Not loaded: ${r.why}. Nothing changed.`;
  const n = r.caps.length;
  const k = r.caps.reduce((m, c) => m + c.pieces.length, 0);
  return `Loaded ${n} capabilit${n === 1 ? 'y' : 'ies'} (${k} piece${k === 1 ? '' : 's'}) and ${r.accepted.length} accepted piece${r.accepted.length === 1 ? '' : 's'}` +
    `${r.spider ? `, saved by Spider ${r.spider}` : ''}.` +
    (r.dropped.length ? ` Left out ${r.dropped.length} this Spider has no piece for: ${r.dropped.slice(0, 6).join(', ')}${r.dropped.length > 6 ? ', …' : ''}.` : '') +
    (before ? ` What you had before is kept: "Undo the load" puts it back.` : '');
}
