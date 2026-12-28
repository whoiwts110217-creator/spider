// health.js -- 6.6.2: one health list, each worker on its own row (idea 167). The Debug page's Health list already
// checks Spider, the panel, the helper, the desktop note, the Auto Clicker and the rest; this adds every worker
// that is working now, one row each: each swarm task, each Read site reader, who has the mouse and keyboard, the
// spiders on pages, and every other Spider page that is open (each SPHERE, MILLENNIUM and Proof page answers for
// itself). Only what each one says about itself: nothing is guessed. Pure (no DOM, no chrome.*): Node tests load it.
//
// rows: [name, st, words]; st is good (OK), warn (LOOK), bad (PROBLEM) or off (OFF), as on the Debug page.

const PAGES = { sphere: 'SPHERE page', millennium: 'MILLENNIUM page', proof: 'Proof page' };
const ago = (ms) => (ms < 1500 ? 'just now' : ms < 90000 ? `${Math.round(ms / 1000)} s ago` : `${Math.round(ms / 60000)} min ago`);
const pathOf = (u) => { try { const x = new URL(u); return (x.pathname + x.search) || '/'; } catch (e) { return String(u || ''); } };
const cut = (s, n = 90) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// One swarm task's row (the panel's snapshot: swarm.rows).
export function swarmRow(r) {
  const name = `Swarm task #${r.n}`;
  const step = r.step ? ` · step ${r.step}` : '';
  const tid = r.tid ? ` · ${r.tid}` : '';
  const cap = r.cap ? ' · ' + cut(r.cap) : '';
  const status = String(r.status || '').toUpperCase();
  if (status === 'DONE') return [name, 'good', `Finished${tid}${step}`];
  if (status) return [name, status === 'FAILED' || status === 'ERROR' ? 'bad' : 'warn', `Ended: ${status.toLowerCase()}${tid}${step}${cap}`];
  if (r.state === 'waiting') return [name, 'warn', `Waiting for you${tid}${step}${cap}`];
  if (r.held || r.state === 'paused') return [name, 'warn', `Paused on its own (▶ on its row carries it on)${tid}${step}`];
  if (r.state === 'queued' || r.state === 'idle') return [name, 'off', `Not started yet${cap}`];
  return [name, 'good', `Working${tid}${step}${cap}`];
}

// Read site's readers (the panel's web view state): one row each while a read runs; one row after.
export function readerRows(v) {
  if (!v || !v.knots) return [];
  const n = Math.max(1, Number(v.readers) || 1);
  if (v.status) return [['Read site readers', 'good', `${n} reader${n === 1 ? '' : 's'} · the last read ${String(v.status).toLowerCase()}${v.host ? ' (' + v.host + ')' : ''}: ${v.summary || ''}`]];
  const at = Array.isArray(v.readersAt) ? v.readersAt : [];
  return Array.from({ length: n }, (_, i) => {
    const k = at[i];
    const name = n > 1 ? `Read site reader ${i + 1}` : 'Read site reader';
    if (!k) return [name, 'good', 'Waiting for its first page'];
    if (k.state === 'reading') return [name, 'good', `${k.walking ? 'Walking to' : 'Reading'} ${cut(pathOf(k.url), 70)}`];
    return [name, 'good', `Between pages (last at ${cut(pathOf(k.url), 60)})`];
  });
}

// Who has the mouse and keyboard (the panel's state.input; lib/input.js: who is 'Spider' or a swarm task's '#2').
const whoWord = (w) => (String(w) === 'Spider' ? 'Spider' : `Spider ${w}`);
export function inputRow(s, now = Date.now()) {
  if (!s) return null;
  const waits = s.waiting && s.waiting.length ? ` · waiting: ${s.waiting.map(whoWord).join(', ')}` : '';
  if (!s.holder) return ['Mouse and keyboard', 'good', `Yours${waits}`];
  const held = s.holder.since ? ` for ${Math.max(0, Math.round((now - s.holder.since) / 1000))} s` : '';
  return ['Mouse and keyboard', 'warn', `${whoWord(s.holder.who)} has them: ${cut(s.holder.what, 70)}${held}${waits} · STOP gives them back at once`];
}

// The spiders on pages (the panel's snapshot: pageSpiders, pageSpider: what the last one said it is doing).
export function pageSpiderRow(snap) {
  if (!snap || !snap.pageSpiders) return null;
  const n = snap.pageSpiders, ps = snap.pageSpider;
  const said = ps && ps.seen ? ` · the last said: ${ps.seen}${ps.why ? ' (' + cut(ps.why, 60) + ')' : ''}${ps.ago != null ? ', ' + ps.ago + ' s ago' : ''}` : '';
  return [`Page spider${n === 1 ? '' : 's'} on pages`, ps && ps.seen === 'broken' ? 'bad' : 'good', `${n} connected now${said}`];
}

// The other Spider pages that answered (each SPHERE, MILLENNIUM and Proof page answers 'who?' for itself).
export function pageRows(answers) {
  const list = (answers || []).filter((a) => a && PAGES[a.page]);
  if (!list.length) return [['Other Spider pages', 'off', 'None open (SPHERE, MILLENNIUM, Proof). Each one answers here for itself while it is open.']];
  const count = {};
  for (const a of list) count[a.page] = (count[a.page] || 0) + 1;
  const seen = {};
  return list.sort((a, b) => Object.keys(PAGES).indexOf(a.page) - Object.keys(PAGES).indexOf(b.page)).map((a) => {
    seen[a.page] = (seen[a.page] || 0) + 1;
    const name = PAGES[a.page] + (count[a.page] > 1 ? ` ${seen[a.page]}` : '');
    const what = a.what ? ' · ' + cut(a.what, 60) : '';
    if (a.page === 'sphere') {
      if (a.heardAgo == null) return [name, 'warn', `Answers, but has not heard from the panel yet${what}`];
      return [name, 'good', `Answers · heard from the panel ${ago(a.heardAgo)}${what}`];
    }
    return [name, 'good', `Answers${what}`];
  });
}

// Every worker, in this order: the swarm's tasks, the readers, the mouse and keyboard, the page spiders, the pages.
export function workerRows(snap, answers, now = Date.now()) {
  const rows = [];
  if (snap && snap.swarm && Array.isArray(snap.swarm.rows)) for (const r of snap.swarm.rows) rows.push(swarmRow(r));
  if (snap && snap.web) rows.push(...readerRows(snap.web.view));
  const inp = snap ? inputRow(snap.input, now) : null;
  if (inp) rows.push(inp);
  const ps = pageSpiderRow(snap);
  if (ps) rows.push(ps);
  rows.push(...pageRows(answers));
  return rows;
}
