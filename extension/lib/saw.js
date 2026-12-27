// saw.js -- when the AI reader saw nothing (6.5.5).
//
// Spider reads an AI's answer from the page: the newest answer bubble its selectors find, or the
// page's text after Spider's own message. Both read text the way the browser gives it to scripts
// (innerText), and that leaves out what a page draws inside an element's own shadow root, and
// what is inside frames. An AI website that draws its answer there looks to the reader as if it
// never answered: Spider waited out the whole wait (240 seconds as it ships) for 0 characters.
//
// When that happens Spider now looks where the reader does not (lib/dom.js deepMark/deepNew: the
// page's shadow roots, open ones and closed ones where the browser lets an extension see them, and
// the frames from the same site), takes a picture of the AI's page, and says what it found. With
// Settings, AI brain: "When the reader sees nothing" set to "Use it", it takes that text as the
// answer when it reads as a whole one. These are the pure parts, tested in tests/test_saw.mjs.

const norm = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();

// Where the new text was, in words.
export const SAW_WHERE = {
  shadow: 'inside a part of the page the reader does not look into (a shadow root)',
  frame: 'inside a frame on the page',
  page: 'on the page, but not after Spider\'s message',
};

// The lines in `now` that `was` did not have (each line as often as it is new), in order: what a part of the
// page shows that it did not show before. A line that was there before and is there again is not new, so an
// answer added under older ones comes out whole, its repeated lines too (the older copies are the ones taken off).
export function newLines(was, now) {
  const left = new Map();
  for (const l of String(was || '').split('\n')) { const k = norm(l); if (k) left.set(k, (left.get(k) || 0) + 1); }
  const out = [];
  for (const l of String(now || '').split('\n')) {
    const k = norm(l);
    if (!k) continue;
    const n = left.get(k) || 0;
    if (n) { left.set(k, n - 1); continue; }
    out.push(l.trim());
  }
  return out;
}

// From what is new where the reader does not look (deepNew's parts) and on the page itself (light: new lines),
// the AI's answer: Spider's own message shown back (the chat's bubble for it, and its marker line) is taken off,
// and the biggest new text in one place is the answer, a shadow root or a frame before the page itself.
export function sawPick(deep, light, prompt) {
  const p = norm(prompt);
  const echo = (l) => { const k = norm(l); return /^SPIDER-[A-Z0-9]{6}$/.test(k) || (k.length >= 12 && p.includes(k)); };
  const groups = [];
  const add = (where, lines) => {
    const all = lines.map((l) => String(l)).filter((l) => norm(l));
    const kept = all.filter((l) => !echo(l));
    const size = (ls) => ls.reduce((n, l) => n + norm(l).length, 0);
    // a part that was mostly Spider's own message is its bubble (with a word or two around it, "You", "Edit"): all of it goes.
    // A word or two that came up on their own ("Stop", "Copy", "Regenerate") are the page's buttons, not an answer: new
    // text counts from 20 characters in one place, and from 40 on the page itself, where buttons come and go most.
    if (!kept.length || size(kept) < 0.2 * size(all) || size(kept) < (where === 'page' ? 40 : 20)) return;
    groups.push({ where, text: kept.join('\n').trim() });
  };
  for (const part of (deep && deep.parts) || []) add(part.where === 'frame' ? 'frame' : 'shadow', String(part.text || '').split('\n'));
  add('page', light || []);
  const info = { closed: (deep && deep.closed) || 0, other: (deep && deep.other) || 0, roots: (deep && deep.roots) || 0 };
  if (!groups.length) return Object.assign({ text: '', where: '', chars: 0, places: 0, total: 0 }, info);
  const best = groups.filter((g) => g.where !== 'page').sort((x, y) => y.text.length - x.text.length)[0] || groups[0];
  return Object.assign({ text: best.text, where: best.where, chars: best.text.length, places: groups.length,
    total: groups.reduce((n, g) => n + g.text.length, 0) }, info);
}

// Does the text read as a whole answer? For a step: the caller's own test (a whole action at the end). Otherwise
// at least 40 characters, so a word or two that came up ("Copy", "Thinking…") is never taken for an answer.
export function sawWhole(text, complete) {
  const t = String(text || '').trim();
  if (!t) return false;
  return typeof complete === 'function' ? !!complete(t) : t.length >= 40;
}

const clip = (t, n) => { const s = norm(t); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// What Spider says about it, in one line (the log, the board's words, the Debug page).
export function sawWords(label, saw) {
  const who = label || 'The AI';
  if (!saw) return '';
  const where = SAW_WHERE[saw.where] || '';
  if (saw.used) return `${who}: the reader saw nothing, so Spider took the ${saw.chars} characters the page shows ${where} (your setting "When the reader sees nothing": Use it).`;
  if (saw.chars) {
    return `${who}: the reader saw nothing, but the page shows ${saw.chars} new characters ${where}: "${clip(saw.snip || '', 140)}".` +
      (saw.use === 'use' ? ' They did not read as a whole answer, so Spider did not take them.' : ' Settings, AI brain: "When the reader sees nothing" can take them.');
  }
  const other = saw.other ? ` (${saw.other} frame${saw.other === 1 ? '' : 's'} from another site, which Spider cannot read into)` : '';
  return `${who}: the reader saw nothing, and the page shows no new text either${other}.${saw.pic ? ' Its picture shows what was on the screen.' : ''}`;
}

// The short form a move carries (the board, SPHERE): no page text, only how much, where, and the picture's name.
export function sawBrief(saw, pic) {
  if (!saw) return null;
  return { chars: Math.max(0, Math.floor(Number(saw.chars) || 0)), where: SAW_WHERE[saw.where] ? saw.where : '', used: saw.used === true, pic: pic ? String(pic).slice(0, 40) : '' };
}
