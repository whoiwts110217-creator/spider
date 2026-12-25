// instinct.js -- Spider's own brain: plain steps, done without any AI.
//
// Many tasks start with something plain: "open example.com", "click Sign in",
// "search for blue widgets", "type bob@example.com into Email", "press Enter",
// "scroll down". Spider's own brain reads the task, does those steps itself, and
// hands the rest to the AI the moment it meets anything it is not sure about;
// the AI is then told exactly what was already done. A task it understands all
// the way through needs no AI at all: it is quicker, and nothing about it goes
// to an AI website.
//
// It never guesses. A step is done only when the task names it plainly and
// exactly one thing on the page fits; everything else goes to the AI. Its steps
// go through the same approvals, protections, page spider and ledger as the
// AI's: it only chooses steps, it never skips a check.
//
// Settings, AI brain: "Spider's own brain goes first" (on as Spider ships), and
// "Spider's own brain (no AI)" can be chosen as the brain itself.
//
// Pure module: no chrome.* here, so Node tests can load it.

const KEY_NAMES = {
  enter: 'Enter', return: 'Enter', tab: 'Tab', escape: 'Escape', esc: 'Escape', space: 'Space', spacebar: 'Space',
  backspace: 'Backspace', delete: 'Delete', del: 'Delete', home: 'Home', end: 'End',
  'page up': 'PageUp', pageup: 'PageUp', 'page down': 'PageDown', pagedown: 'PageDown',
  'arrow up': 'ArrowUp', 'up arrow': 'ArrowUp', up: 'ArrowUp', 'arrow down': 'ArrowDown', 'down arrow': 'ArrowDown', down: 'ArrowDown',
  'arrow left': 'ArrowLeft', 'left arrow': 'ArrowLeft', left: 'ArrowLeft', 'arrow right': 'ArrowRight', 'right arrow': 'ArrowRight', right: 'ArrowRight',
};
const VERB = '(?:open|go|goto|visit|navigate|load|browse|click|tap|press|hit|choose|pick|select|type|enter|write|fill|put|search|scroll|wait|find|look|reload|refresh|back)';
const URLISH = /^(?:https?:\/\/[^\s"]+|(?:localhost|\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?(?:\/[^\s"]*)?|(?:www\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}(?::\d+)?(?:\/[^\s"]*)?)$/i;
// "open notes.txt" is a file, not a website: a name ending like a file is never taken for a site
const FILE_END = /\.(?:html?|php|aspx?|jsp|js|mjs|css|json|txt|md|pdf|png|jpe?g|gif|svg|webp|csv|xml|docx?|xlsx?|pptx?|zip|exe|msi|py|sh|bat|log|ini|cfg|ya?ml)$/i;
const isSite = (u) => URLISH.test(u) && (/^https?:\/\//i.test(u) || !FILE_END.test(u.split(/[/?#]/)[0]));
// the address to open: https:// unless it is this PC (localhost or a numbered address, which seldom have https)
const toUrl = (u) => (/^https?:\/\//i.test(u) ? u : (/^(?:localhost|\d{1,3}(?:\.\d{1,3}){3})(?=[:/?#]|$)/i.test(u) ? 'http://' : 'https://') + u);
const FILLER = /^(?:please\s+|now\s+|then\s+|and\s+|also\s+|first\s+|next\s+|finally\s+|just\s+|can you\s+|could you\s+|spider,?\s+)+/i;

const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length;
const unquote = (s) => String(s || '').trim().replace(/^["“'‘](.*)["”'’]$/s, '$1').trim();
const tidy = (s) => String(s || '').toLowerCase().replace(/[“”"'‘’`]/g, '').replace(/[^\p{L}\p{N}@.+\-_/ ]+/gu, ' ').replace(/\s+/g, ' ').trim();

// The task, in clauses: "open x.com, then click Sign in and type bob into Email".
export function clauses(task) {
  const t = String(task || '').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  // Keep indices in UTF-16 so quoted text is copied literally, even with emoji.
  const masked = t.replace(/"(?:\\.|[^"\\])*"|“[^”]*”|(?<!\w)'[^']*'|‘[^’]*’/gu, m => '_'.repeat(m.length));
  const separator = new RegExp(`\\s*(?:;|,\\s*(?:and\\s+)?then\\b|\\band then\\b|\\bthen\\b|\\.\\s+(?=[A-Z])|,\\s+(?=${VERB}\\b)|\\s+and\\s+(?=${VERB}\\b))\\s*`, 'ig');
  const parts = [];
  let start = 0;
  for (const match of masked.matchAll(separator)) {
    parts.push(t.slice(start, match.index));
    start = match.index + match[0].length;
  }
  parts.push(t.slice(start));
  return parts.map((p) => p.replace(FILLER, '').replace(/[.!]+$/, '').trim()).filter(Boolean);
}

// One clause -> a plain step, or null (not something Spider's own brain is sure about).
export function parseClause(c) {
  const s = String(c || '').trim().replace(FILLER, '');
  let m;
  if ((m = /^(?:go\s+)?back(?:\s+(?:a|one)\s+page)?$/i.exec(s))) return { do: 'back' };
  if ((m = /^(?:reload|refresh)(?:\s+(?:the|this)\s+page)?$/i.exec(s))) return { do: 'reload' };
  if ((m = /^scroll\s+(down|up)(?:\s+(?:a\s+bit|a\s+little|the\s+page|once|one\s+screen))?$/i.exec(s))) return { do: 'scroll', direction: m[1].toLowerCase() };
  if ((m = /^scroll\s+to\s+the\s+(bottom|end|top)(?:\s+of\s+the\s+page)?$/i.exec(s))) return { do: 'scroll', direction: m[1].toLowerCase() === 'top' ? 'up' : 'down', all: true };
  if ((m = /^wait(?:\s+for)?\s+(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)?$/i.exec(s))) return { do: 'wait', seconds: Math.min(600, Number(m[1])) };
  if ((m = /^(?:press|hit|tap)\s+(?:the\s+)?([a-z]+(?:\s+(?:up|down|left|right|arrow))?)(?:\s+key)?$/i.exec(s))) {
    const k = KEY_NAMES[m[1].toLowerCase()];
    if (k) return { do: 'key', key: k };
  }
  if ((m = /^(?:find|look for|search the page for)\s+(["“'‘].+?["”'’])(?:\s+on\s+(?:the|this)\s+page)?$/i.exec(s))) return { do: 'find', text: unquote(m[1]) };
  if ((m = /^(?:open|go to|goto|visit|navigate to|load|browse to)\s+(?:the\s+)?(?:website\s+|site\s+|page\s+|web\s*page\s+)?(\S+)$/i.exec(s)) && isSite(unquote(m[1]))) {
    const u = unquote(m[1]);
    return { do: 'goto', url: toUrl(u) };
  }
  if ((m = /^search(?:\s+for)?\s+(.+?)(?:\s+on\s+(\S+))?$/i.exec(s)) && !/^the page\b/i.test(m[1])) {
    const q = unquote(m[1]);
    if (!q || /\s(?:on|in|at)\s+the\s+(?:left|right|top|bottom|side|sidebar|menu|header|footer|page)$/i.test(q)) return null;   // where on the page: not plain
    if (m[2] && !isSite(m[2])) return null;                  // "search for x on notes.txt": not a site
    return { do: 'search', text: q, site: m[2] ? toUrl(m[2]) : '' };
  }
  // type "x" into y  |  type x into the y box  |  enter x in y
  if ((m = /^(?:type|enter|write|put)\s+(["“'‘].+?["”'’]|\S+(?:\s+\S+){0,5}?)\s+(?:in|into|in the|into the)\s+(?:the\s+)?(.+?)(?:\s+(?:box|field|input|text\s*box))?$/i.exec(s))) {
    const text = unquote(m[1]), target = unquote(m[2]);
    if (text && target) return { do: 'type', text, target };
  }
  // fill in y with x  |  set y to x
  if ((m = /^(?:fill in|fill out|fill|set)\s+(?:the\s+)?(.+?)(?:\s+(?:box|field))?\s+(?:with|to)\s+(.+)$/i.exec(s))) {
    const target = unquote(m[1]), text = unquote(m[2]);
    if (text && target) return { do: 'type', text, target };
  }
  // choose an option in a list: select Blue in the Color menu
  if ((m = /^(?:select|choose|pick)\s+(["“'‘].+?["”'’]|.+?)\s+(?:in|from)\s+(?:the\s+)?(.+?)(?:\s+(?:menu|list|dropdown|drop-down|box|field))?$/i.exec(s))) {
    const option = unquote(m[1]), target = unquote(m[2]);
    if (option && target && words(target) <= 5) return { do: 'select', option, target };
  }
  // click / press / choose a named thing (open X: a link or button named X)
  if ((m = /^(?:click|tap|press|hit|choose|pick|select|open)\s+(?:on\s+)?(?:the\s+)?(.+?)(?:\s+(button|link|tab|checkbox|box|option|menu))?$/i.exec(s))) {
    const target = unquote(m[1]);
    if (!target || /^(it|that|this|them|one|something|anything|whatever|whichever|any|some|every|each|another|other|first|last|cheapest|best)\b/i.test(target)) return null;   // needs judgement: the AI
    if (words(target) > 6 || /\b(me|it|my|you|your|if|whether|what|which)\b/i.test(target)) return null;              // more than a name: the AI
    return { do: 'click', target, role: m[2] ? m[2].toLowerCase() : '' };
  }
  return null;
}

// How well a thing's label fits the words in the task (0: not at all).
export function fit(label, target) {
  const a = tidy(label), b = tidy(target);
  if (!a || !b) return 0;
  if (a === b) return 100;
  if (b.length >= 3 && (a.startsWith(b + ' ') || a.endsWith(' ' + b))) return 80;
  if (b.length >= 4 && new RegExp(`(^|\\s)${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(a)) return 65;
  const words = b.split(' ').filter((w) => w.length > 1);
  if (words.length >= 2 && words.every((w) => a.split(' ').includes(w))) return 55;
  return 0;
}

const CLICKABLE = new Set(['link', 'button', 'clickable', 'tab', 'menuitem', 'option', 'checkbox', 'radio', 'switch', 'summary']);
const TYPABLE = new Set(['textbox', 'searchbox', 'combobox']);
const LISTS = new Set(['select', 'combobox', 'listbox']);

// The one thing on the page that fits, or why there is none: { item } | { why }.
export function pick(items, target, kinds, role) {
  const live = (items || []).filter((it) => it && !it.disabled && kinds.has(it.role));
  let best = 0, hits = [];
  for (const it of live) {
    let f = fit(it.label, target);
    if (!f) continue;
    if (role && (it.role === role || (role === 'box' && it.role === 'checkbox'))) f += 5;
    if (f > best) { best = f; hits = [it]; } else if (f === best) hits.push(it);
  }
  if (!best || best < 55) return { why: `nothing on the page is called "${target}"` };
  if (hits.length > 1) {
    const sameLabel = hits.every((h) => tidy(h.label) === tidy(hits[0].label));
    return { why: `${hits.length} things on the page fit "${target}"${sameLabel ? ' (with the same name)' : ''}` };
  }
  return { item: hits[0] };
}

// What Spider's own brain makes of a whole task: its plain steps, and whether that is all of it.
export function understand(task) {
  const cs = clauses(task);
  const steps = [];
  for (const c of cs) {
    const p = parseClause(c);
    if (!p) return { steps, all: false, rest: cs.slice(steps.length).join(', then '), stuck: c };
    p.said = c;
    steps.push(p);
  }
  return { steps, all: steps.length > 0 && steps.length === cs.length, rest: '', stuck: '' };
}

const BY = 'Spider\'s own brain (no AI)';

// The same page: same site, path and query (a # part or a last / does not matter).
export function samePage(a, b) {
  try {
    const x = new URL(a), y = new URL(b);
    const p = (u) => u.pathname.replace(/\/+$/, '') || '/';
    return x.protocol.replace('https', 'http') === y.protocol.replace('https', 'http') && x.host.toLowerCase().replace(/^www\./, '') === y.host.toLowerCase().replace(/^www\./, '') &&
      p(x) === p(y) && x.search === y.search;
  } catch (e) { return false; }
}

// The next step, from the plan and the page as it is now:
//   { action }   do this (a step in the same words the AI uses)
//   { done }     every plain step is done: the task is finished
//   { handoff }  not sure: the AI takes over from here (why, in words)
// state: { steps, i, all, scrolls } (kept by the engine between steps); obs: the page (dom.js observe).
export function next(state, obs, lastResult) {
  const st = state;
  if (lastResult && /^(FAILED|BLOCKED|NOT DONE|SKIPPED|EXPECTED NOT SEEN)/m.test(lastResult)) {
    return { handoff: `its last step did not work (${String(lastResult).split('\n')[0].slice(0, 100)})` };
  }
  while (st.i < st.steps.length) {
    const s = st.steps[st.i];
    const items = (obs && obs.items) || [];
    const why = `${BY}: the task says "${s.said}"`;
    switch (s.do) {
      case 'goto':
        st.i++;
        if (obs && obs.url && samePage(obs.url, s.url) && new URL(obs.url).origin === new URL(s.url).origin && new URL(obs.url).hash === new URL(s.url).hash) { st.skipped = (st.skipped || 0) + 1; continue; }   // already showing: nothing to open
        return { action: { action: 'goto', url: s.url, why } };
      case 'back': st.i++; return { action: { action: 'back', why } };
      case 'reload': st.i++; return { action: { action: 'goto', url: (obs && obs.url) || '', why } };
      case 'wait': st.i++; return { action: { action: 'wait', seconds: s.seconds, why } };
      case 'key': st.i++; return { action: { action: 'key', key: s.key, why } };
      case 'find': st.i++; return { action: { action: 'find', text: s.text, why } };
      case 'scroll': {
        if (s.all) {                                  // to the bottom (or top): until the page says so, at most 12 screens
          st.scrolls = (st.scrolls || 0) + 1;
          const pct = obs && Number(obs.scrollPct);
          const there = s.direction === 'down' ? pct >= 99 : pct <= 0;
          if (there) { st.i++; st.scrolls = 0; continue; }
          if (st.scrolls > 12) return { handoff: 'scroll limit reached without confirming the requested edge' };
          return { action: { action: 'scroll', direction: s.direction, why } };
        }
        st.i++;
        return { action: { action: 'scroll', direction: s.direction, why } };
      }
      case 'search': {
        if (s.site && !s.went) { s.went = true; return { action: { action: 'goto', url: s.site, why } }; }
        let p = pick(items, 'search', TYPABLE);
        if (!p.item) {
          const boxes = items.filter((it) => !it.disabled && (it.role === 'searchbox' || (TYPABLE.has(it.role) && /search|find|query/i.test(it.label))));
          if (boxes.length === 1) p = { item: boxes[0] };
        }
        if (!p.item) return { handoff: `it could not tell which box is the search box (${p.why || 'none'})` };
        st.i++;
        return { action: { action: 'type', id: p.item.id, text: s.text, submit: true, why } };
      }
      case 'type': {
        const p = pick(items, s.target, TYPABLE);
        if (!p.item) return { handoff: `for "${s.said}": ${p.why}` };
        st.i++;
        return { action: { action: 'type', id: p.item.id, text: s.text, why } };
      }
      case 'select': {
        const p = pick(items, s.target, LISTS);
        if (!p.item) return { handoff: `for "${s.said}": ${p.why}` };
        st.i++;
        return { action: { action: 'select', id: p.item.id, option: s.option, why } };
      }
      case 'click': {
        const p = pick(items, s.target, CLICKABLE, s.role);
        if (!p.item) return { handoff: `for "${s.said}": ${p.why}` };
        st.i++;
        return { action: { action: 'click', id: p.item.id, why } };
      }
      default: return { handoff: `it does not know how to "${s.said}"` };
    }
  }
  if (!st.all) return { handoff: st.stuck ? `it is not sure what to do for "${st.stuck}"` : 'the rest needs an AI' };
  return { done: true };
}

// The words for the result card when Spider's own brain did the whole task.
export function summary(lines) {
  const did = (lines || []).map((l) => String(l).replace(/^\d+\.\s*/, '').split(' -> ').pop()).filter(Boolean);
  return `Done by ${BY}: ` + (did.length ? did.join('; ') : 'nothing needed doing');
}
