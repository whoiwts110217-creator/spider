// schedule.js -- jobs that run on their own: a task, a Boba work loop, or a
// watch on a page ("tell me when this changes"). The browser's alarm wakes
// Spider at the right time; the job runs in Spider's panel or window, with the
// same Allow cards as always (a notification tells you when one is waiting).

export const KEY = 'schedules';

export async function loadSchedules() {
  try { return (await chrome.storage.local.get(KEY))[KEY] || []; } catch (e) { return []; }
}

export async function saveSchedules(list) {
  await chrome.storage.local.set({ [KEY]: list });
}

// when: { every: minutes } or { at: 'HH:MM', days: [0..6] (0 = Sunday; empty = every day) }
export function nextRun(when, from = Date.now()) {
  if (!when) return null;
  if (when.every) return from + Math.max(1, Number(when.every)) * 60000;
  if (when.at) {
    const [h, m] = String(when.at).split(':').map(Number);
    const days = when.days && when.days.length ? when.days : [0, 1, 2, 3, 4, 5, 6];
    const d = new Date(from);
    for (let i = 0; i < 8; i++) {
      const c = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, h || 0, m || 0, 0, 0);
      if (c.getTime() > from + 1000 && days.includes(c.getDay())) return c.getTime();
    }
  }
  if (when.once) return Number(when.once) > from ? Number(when.once) : null;
  return null;
}

export function describeWhen(w) {
  if (!w) return '?';
  if (w.once) return 'once, ' + new Date(Number(w.once)).toLocaleString();
  if (w.every) return w.every % 60 === 0 ? `every ${w.every / 60 === 1 ? 'hour' : w.every / 60 + ' hours'}` : `every ${w.every} minutes`;
  const days = w.days && w.days.length ? w.days : [];
  const dn = days.length === 0 || days.length === 7 ? 'every day' : (days.join() === '1,2,3,4,5' ? 'weekdays' : days.map((d) => 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[d]).join(', '));
  return `${dn} at ${w.at}`;
}

// Ids are never used twice: a counter remembers the highest one ever given, so
// a new schedule never inherits an old one's page snapshot or results.
export const SEQ = 'scheduleSeq';

export async function addSchedule(s) {
  const list = await loadSchedules();
  let seq = 0;
  try { seq = Number((await chrome.storage.local.get(SEQ))[SEQ]) || 0; } catch (e) { seq = 0; }
  const n = Math.max(seq, list.reduce((m, x) => Math.max(m, Number(String(x.id).slice(2)) || 0), 0)) + 1;
  const rec = Object.assign({ id: 'S-' + String(n).padStart(3, '0'), enabled: true, created: new Date().toISOString(), runs: 0, last: null }, s);
  rec.next = nextRun(rec.when);
  list.push(rec);
  await chrome.storage.local.set({ [KEY]: list, [SEQ]: n });
  return rec;
}

export async function updateSchedule(id, patch) {
  const list = await loadSchedules();
  const s = list.find((x) => x.id === id);
  if (!s) return null;
  Object.assign(s, patch);
  if ('when' in patch || 'enabled' in patch) s.next = s.enabled ? nextRun(s.when) : null;
  await saveSchedules(list);
  return s;
}

export async function removeSchedule(id) {
  await saveSchedules((await loadSchedules()).filter((x) => x.id !== id));
  try { await chrome.storage.local.remove('watch:' + id); } catch (e) { /* nothing to forget */ }
}

// ---------------------------------------------------------------- page watching
// The part of the page to compare: the lines with your words in them (and the
// line after), or the whole readable text when you gave no words.
export function snippet(text, phrase) {
  const lines = String(text || '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!phrase) return lines.join('\n').slice(0, 20000);
  const p = phrase.toLowerCase();
  const out = [];
  lines.forEach((l, i) => { if (l.toLowerCase().includes(p)) { out.push(l); if (lines[i + 1] && !out.includes(lines[i + 1])) out.push(lines[i + 1]); } });
  return out.join('\n').slice(0, 20000);
}

export function diffLines(a, b) {
  const A = new Set(String(a || '').split('\n').filter(Boolean)), Bs = new Set(String(b || '').split('\n').filter(Boolean));
  return { added: [...Bs].filter((l) => !A.has(l)), removed: [...A].filter((l) => !Bs.has(l)) };
}
