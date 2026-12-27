// find.js -- Read site can look for words on every page it reads (6.5.4), the way Ctrl+F looks on one
// page: any letters, upper or lower case, spaces folded. Several things to look for: separate them with
// commas ("refund, return policy"); quotes around one are fine and are left out.
//
// Where they are found is shown in the result, marked on Spider's web and written at the top of the file
// it saves. Nothing more is kept: the snippets come from the pages as Spider reads them now, and the site
// memory (web-memory.js) still keeps codes, never words.
//
// Pure module (no DOM, no chrome.*): Node tests load it.

export const TERMS_MOST = 8;          // things looked for at once
export const TERM_CHARS = 80;         // the longest thing looked for
export const SNIPS_MOST = 3;          // snippets per page in the result (the file keeps up to FILE_SNIPS)
export const FILE_SNIPS = 8;
export const SNIP_CHARS = 60;         // characters shown on each side of what was found
export const COUNT_MOST = 9999;       // occurrences counted per page at most

const fold = (s) => String(s || '').replace(/\s+/g, ' ');

// What to look for, from what you typed: trimmed, quotes left out, each once, at most TERMS_MOST.
export function findTerms(q) {
  const out = [];
  for (const part of String(q || '').split(',')) {
    const t = fold(part).trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '').trim().slice(0, TERM_CHARS);
    if (t && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length >= TERMS_MOST) break;
  }
  return out;
}

// Each thing looked for, quoted, for the plan and the result: "lake" or "lake", "seed swap".
export function termsWords(terms) {
  return (terms || []).map((t) => `"${t}"`).join(', ');
}

// Where the terms are in one page's text: n (all occurrences), by (each term's count), snips (the first
// `most`, in page order: the words around each, with what was found between « and »).
export function findIn(text, terms, most = SNIPS_MOST) {
  const t = fold(text), low = t.toLowerCase();
  const by = {}, at = [];
  let n = 0;
  for (const term of terms || []) {
    const q = String(term).toLowerCase();
    if (!q) continue;
    let c = 0;
    for (let i = low.indexOf(q); i >= 0 && c < COUNT_MOST; i = low.indexOf(q, i + q.length)) { c++; at.push([i, q.length, term]); }
    if (c) { by[term] = c; n += c; }
  }
  at.sort((a, b) => a[0] - b[0]);
  const snips = [];
  let end = -1;
  for (const [i, len, term] of at) {
    if (snips.length >= Math.max(0, most)) break;
    if (i < end) continue;                                 // (already in the last snippet, marked there)
    let a = Math.max(0, end, i - SNIP_CHARS), b = Math.min(t.length, i + len + SNIP_CHARS);   // (never into the last one)
    if (a > 0) { const s = t.indexOf(' ', a); if (s > 0 && s < i) a = s + 1; }           // (start and end at a space)
    if (b < t.length) { const s = t.indexOf(' ', b); if (s > 0 && s - b < 20) b = s; }
    let out = '', from = a;
    for (const [j, l] of at) {                                // every match inside it, marked
      if (j < from || j + l > b) continue;
      out += t.slice(from, j) + '«' + t.slice(j, j + l) + '»';
      from = j + l;
    }
    out += t.slice(from, b);
    snips.push({ term, text: (a > 0 ? '…' : '') + out.trim() + (b < t.length ? '…' : '') });
    end = b;
  }
  return { n, by, snips };
}

// The result's first line: 'Found "lake" on 2 of 16 pages read (15 times)', or that it was not found.
export function findSay(terms, found, read) {
  const what = termsWords(terms);
  const pages = (x) => `${x} page${x === 1 ? '' : 's'}`;
  if (!found.length) return `${what}: not found on ${read === 1 ? 'the page' : `any of the ${pages(read)}`} read`;
  const times = found.reduce((s, f) => s + f.n, 0);
  return `Found ${what} on ${found.length} of ${pages(read)} read (${times} time${times === 1 ? '' : 's'})`;
}

// The top of the file: each page where something was found, with its address, its counts and snippets.
// rows: [{ url, title, f: findIn(...) with up to FILE_SNIPS snippets }]
export function findReport(terms, rows, read) {
  const times = rows.reduce((s, r) => s + r.f.n, 0);
  const head = [`LOOKED FOR: ${termsWords(terms)}`, rows.length ? `FOUND ON ${rows.length} OF ${read} PAGE${read === 1 ? '' : 'S'} READ (${times} TIME${times === 1 ? '' : 'S'})` : `NOT FOUND ON ANY OF THE ${read} PAGE${read === 1 ? '' : 'S'} READ`];
  const body = rows.map((r) => {
    const counts = Object.entries(r.f.by).map(([t, c]) => `"${t}" ${c} time${c === 1 ? '' : 's'}`).join(', ');
    return [`URL: ${r.url}`, `TITLE: ${r.title || ''}`, `FOUND: ${counts}`].concat(r.f.snips.map((s) => '  ' + s.text)).join('\n');
  });
  return head.join('\n') + (body.length ? '\n\n' + body.join('\n\n') : '');
}
