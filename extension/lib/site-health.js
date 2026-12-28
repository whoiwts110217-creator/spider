// site-health.js -- 6.6.2: a site's health from a read (idea 528). What Read site saw of each page, in three
// lists: broken links (a page that answered with an error, or could not be reached, with the page that linked to
// it), slow pages (the site took longer than your setting to answer) and pages with no title. Pages Spider chose
// not to read (robots.txt said no, a file that is not a web page) are never called broken. Only what Spider saw:
// nothing is guessed, and nothing here is sent anywhere.
export const SLOW_SECS = 3;            // Settings, Research and reading: "A page counts as slow after" (as Spider ships)
const SKIP = /robots\.txt|not a web page/i;

// The setting in milliseconds (never under 0.1 s: every page would be slow), and the one rule for "slow", which
// the report and Spider's web both use: the site took MORE than that to answer. A page with no time is never slow.
export function slowMsOf(slowSecs) {
  const secs = slowSecs == null || slowSecs === '' || !Number.isFinite(Number(slowSecs)) ? SLOW_SECS : Math.max(0.1, Number(slowSecs));
  return Math.round(secs * 1000);
}
export const isSlow = (ms, slowMs) => ms != null && ms !== '' && Number.isFinite(Number(ms)) && Number(ms) > slowMs;

// rows: [{ url, ok, error, title, ms, type, from }] (from: the page it was first found on)
export function healthOf(rows, o = {}) {
  const slowMs = slowMsOf(o.slowSecs);
  const broken = [], slow = [], untitled = [], skipped = [];
  let read = 0;
  for (const r of rows || []) {
    if (!r || !r.url) continue;
    const why = String(r.error || '');
    if (!r.ok) {
      if (SKIP.test(why)) { skipped.push({ url: r.url, why }); continue; }
      const code = (/^HTTP (\d{3})\b/.exec(why) || [])[1] || '';
      broken.push({ url: r.url, why: code ? 'HTTP ' + code : (why ? 'could not be reached: ' + why : 'no answer'), code, from: r.from || '' });
      continue;
    }
    read++;
    if (isSlow(r.ms, slowMs)) slow.push({ url: r.url, ms: Math.round(Number(r.ms)), title: r.title || '' });
    if (!String(r.title || '').trim() && (!r.type || /html/i.test(r.type))) untitled.push({ url: r.url });
  }
  slow.sort((a, b) => b.ms - a.ms);
  return { pages: broken.length + read, read, broken, slow, untitled, skipped, slowMs };
}

const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
export const secsOf = (ms) => (ms >= 10000 ? String(Math.round(ms / 1000)) : (Math.round(ms / 100) / 10).toFixed(1).replace(/\.0$/, '')) + ' s';

// One line: "Site health: 1 broken link, 2 slow pages (over 3 s), 1 page with no title."
export function healthWords(h) {
  if (!h || !h.pages) return 'Site health: no pages were read, so there is nothing to say.';
  const bits = [h.broken.length ? n(h.broken.length, 'broken link', 'broken links') : 'no broken links',
    h.slow.length ? `${n(h.slow.length, 'slow page', 'slow pages')} (over ${secsOf(h.slowMs)})` : `no slow pages (none over ${secsOf(h.slowMs)})`,
    h.untitled.length ? n(h.untitled.length, 'page with no title', 'pages with no title') : 'every page has a title'];
  return `Site health: ${bits.join(', ')}.`;
}

export function healthCounts(h) {
  return h ? { pages: h.pages, broken: h.broken.length, slow: h.slow.length, untitled: h.untitled.length, skipped: h.skipped.length, slowMs: h.slowMs } : null;
}

// The section at the top of the file Read site gives you (most: how many of each list are written out).
export function healthReport(h, most = 50) {
  if (!h || !h.pages) return '';
  const L = ['SITE HEALTH (what Spider saw while it read; nothing is guessed)', healthWords(h)];
  const list = (title, items, line) => {
    if (!items.length) return;
    L.push('', `${title} (${items.length}):`);
    for (const x of items.slice(0, most)) L.push('- ' + line(x));
    if (items.length > most) L.push(`- ... and ${items.length - most} more`);
  };
  list('Broken links', h.broken, (x) => `${x.url} (${x.why})${x.from ? ', linked from ' + x.from : ''}`);
  list(`Slow pages (over ${secsOf(h.slowMs)})`, h.slow, (x) => `${x.url}: ${secsOf(x.ms)}${x.title ? ' ("' + x.title.slice(0, 80) + '")' : ''}`);
  list('Pages with no title', h.untitled, (x) => x.url);
  if (h.skipped.length) L.push('', `Not counted as broken: ${n(h.skipped.length, 'page', 'pages')} Spider chose not to read (robots.txt said no, or not a web page).`);
  return L.join('\n');
}
