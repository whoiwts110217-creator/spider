// engine-research.js -- a brick of the Engine: Ask AIs, Research and Read a site: the same question to several AIs, web research with sources, reading one site politely (robots.txt), and checking which AIs are ready.
// It snaps onto the Engine class in engine.js (Object.assign onto its prototype), so
// every method here works exactly as if it were written inside the class.

import { Tab } from './tab.js';
import * as B from './brain.js';
import * as R from './records.js';
import { sleep, norm, clean, StopError, isWebUrl, host } from './util.js';
import * as P from './policy.js';
import { def } from './settings.js';
import * as WM from './web-memory.js';
import * as FIND from './find.js';
import * as HEALTH from './site-health.js';
import { GREY } from './moves.js';

export function sameOrigin(u, origin) {
  try { return new URL(u).origin === origin; } catch (e) { return false; }
}

const SKIP_EXT = /\.(png|jpe?g|gif|webp|svg|ico|pdf|zip|exe|msi|mp[34]|mov|avi|css|js|woff2?)(\?|$)/i;

async function fetchT(url, ms, opts) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, Object.assign({ signal: c.signal, credentials: 'omit', redirect: 'follow' }, opts || {})); }
  finally { clearTimeout(t); }
}

function parseRobots(txt) {
  const groups = [];
  let cur = null, lastUA = false;
  for (let line of txt.split(/\r?\n/)) {
    line = line.replace(/#.*/, '').trim();
    if (!line) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim().toLowerCase(), v = line.slice(i + 1).trim();
    if (k === 'user-agent') {
      if (!lastUA) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(v.toLowerCase());
      lastUA = true;
      continue;
    }
    lastUA = false;
    if (!cur) continue;
    if (k === 'disallow' && v) cur.rules.push({ allow: false, path: v });
    else if (k === 'allow' && v) cur.rules.push({ allow: true, path: v });
  }
  const g = groups.find((x) => x.agents.some((a) => a.includes('spider'))) || groups.find((x) => x.agents.includes('*'));
  return g ? g.rules : [];
}

function extractHtml(html, base) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const title = norm(doc.title);
  const links = [];
  for (const a of doc.querySelectorAll('a[href]')) {
    try {
      const u = new URL(a.getAttribute('href'), base).href.split('#')[0];
      if (/^https?:/.test(u)) links.push(u);
    } catch (e) { /* bad link */ }
  }
  doc.querySelectorAll('script,style,noscript,svg,template,iframe,nav,footer,aside,form,head').forEach((n) => n.remove());
  doc.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,tr,br,section,article,pre,blockquote,td,th,dd,dt,main').forEach((n) => { n.before('\n'); n.after('\n'); });
  const text = (doc.body ? doc.body.textContent : '').split('\n').map(norm).filter(Boolean).join('\n');
  return { title, text, links };
}

function unwrap(href) {
  try {
    if (href.includes('uddg=')) {
      const q = new URL(href, 'https://duckduckgo.com').searchParams.get('uddg');
      if (q) return q;
    }
  } catch (e) { /* not a redirect */ }
  return href.startsWith('//') ? 'https:' + href : href;
}

export const Research = {
  // ---------------------------------------------------------------- ASK AIs
  async askOne(name, prompt, note = '') {
    const chat = await this.openChat(name);
    if (!chat) return { ai: name, label: this.label(name), status: 'SKIPPED', text: '' };
    try {
      this.ui.status(`Asking ${chat.label()}`, 'work');
      this.move?.('ai', 'ask', `Asked ${chat.label()}${note ? ' ' + note : ''}`, { who: chat.label() });
      let r = await chat.send(prompt);
      if (r.status === 'BLOCKED') {
        const pick = await this.ui.choice(`Ask ${chat.label()} again?`,
          `You sent this exact message to ${chat.label()} before and no answer was recorded, so Spider won't resend it on its own. ` +
          'You can look at that chat first, then decide.',
          [{ id: 'again', label: 'Ask again', kind: 'go' }, { id: 'skip', label: 'Skip this AI' }, { id: 'stop', label: 'Stop', kind: 'stop' }]);
        if (pick === 'stop') throw new StopError();
        if (pick === 'again') {
          await this.silk.append('KEEPER', 'DECISION', `CLEAR fp=${r.fp} resend allowed`);
          r = await chat.send(prompt);
        }
      }
      if (r.status === 'NEEDS_YOU') {                // a notice that may mean agreeing to something: only you click it
        await chat.show();
        const pick = await this.ui.choice(`${chat.label()} needs you`,
          `${r.error}. Spider did not click it for you. Click its button yourself if you agree, then click "Send again". Nothing was sent yet.`,
          [{ id: 'again', label: 'Send again', kind: 'go' }, { id: 'skip', label: 'Skip this AI' }, { id: 'stop', label: 'Stop', kind: 'stop' }]);
        if (pick === 'stop') throw new StopError();
        if (pick === 'again') r = await chat.send(prompt);
      }
      this.ui.log(r.status === 'OK' ? '✓' : '⚠', `${chat.label()}: ${r.status === 'OK' ? `answered (${r.text.length} characters)` : (r.error || r.status)}`);
      const saw = r.saw && this.sawSay ? this.sawSay(chat.label(), r.saw) : null;     // 6.5.5: what the page showed when the reader saw nothing
      this.move?.('ai', r.status === 'OK' ? 'answer' : 'noanswer', `${chat.label()}: ${r.status === 'OK' ? `answered (${r.text.length} characters)` : (r.error || r.status)}`, { who: chat.label(), saw });
      return Object.assign({ ai: name, label: chat.label() }, r);
    } finally {
      await chat.release();
    }
  },

  async judgeAnswers(judge, question, answers) {
    if (!judge || Object.keys(answers).length < 2) return null;
    const parts = Object.values(answers).map((t, i) => `ANSWER ${String.fromCharCode(65 + i)}:\n${t.slice(0, Number(this.settings.compareChars) || 6000)}`);
    const r = await this.askOne(judge, B.JUDGE(question, parts.join('\n\n')));
    return r.text ? { ai: judge, label: r.label, text: r.text } : null;
  },

  async askAll(question, ais, judge, o = {}) {
    const plan = [`Send your question, word for word, to: ${ais.map((n) => this.label(n)).join(', ')}`,
      judge ? `Then ${this.label(judge)} compares the answers` : '', 'Cross-check the answers here, on this PC'].filter(Boolean);
    const go = await this.askPlan('Ask several AIs', plan);
    if (!go) return { status: 'CANCELLED' };
    await this.begin('ask', question, 'ais=' + ais.join(',') + (go === 'auto' ? ' plan=auto-allowed' : ''), o.from);
    let status = 'DONE', note = '';
    try {
      const rows = [], answers = {};
      for (const n of ais) {
        this.check();
        await this.holdIfPaused();
        const r = await this.askOne(n, question);
        rows.push(r);
        if (r.text) answers[r.label || n] = r.text;
      }
      const cc = B.crosscheck(answers);
      const jd = await this.judgeAnswers(judge, question, answers);
      note = cc.summary;
      this.ui.result({ title: jd ? 'Answers (reconciled)' : 'Answers', text: jd ? jd.text : cc.summary,
        report: this.report({ question, mode: 'Ask AIs', rows, cc, judge: jd }) });
    } catch (e) {
      [status, note] = this.failed(e);
    } finally {
      await this.endBrain();
      await this.end(status, note);
      this.finish(status);
    }
    return { status, note };
  },

  // ---------------------------------------------------------------- A QUESTION FROM SPIDER DESKTOP
  // You typed it into the note on your desktop with "Spider's brain" chosen. It goes,
  // word for word, to your brain AI the way Ask AIs sends it (logged in silk, never
  // resent blindly); if that AI can't answer, to the next one in your list. No plan
  // card: you asked for exactly this by sending it. It never clicks or types anywhere.
  async askFromDesktop(text) {
    const order = this.order(this.settings.brain).slice(0, 3);
    if (!order.length) return { ok: false, status: 'FAILED', error: 'No AI is set up in Spider (Settings, AIs).' };
    await this.begin('ask', text, 'from=desktop brain=' + order[0], 'desktop');
    let status = 'DONE', note = '', got = null;
    const tried = [];
    this.signal({ state: 'thinking', tid: this.tid, task: 'Question from your desktop: ' + clean(text, 80), step: 0, cap: 'Asking ' + this.label(order[0]), next: '', last: '', made: [], route: 'ai', to: '', waitWhy: '', waitSetting: '', source: 'desktop' });
    try {
      for (const n of order) {
        this.check();
        await this.holdIfPaused();
        const r = await this.askOne(n, text);
        tried.push(`${r.label || n}: ${r.status === 'OK' ? 'answered' : (r.error || r.status)}`);
        if (r.status === 'OK' && r.text) { got = r; break; }
      }
      note = got ? `answered by ${got.label} (${got.text.length} characters)` : 'no AI answered: ' + tried.join('; ');
      if (!got) status = 'FAILED';
    } catch (e) {
      [status, note] = this.failed(e);
    } finally {
      await this.endBrain();
      this.signal({ state: status === 'DONE' ? 'done' : (status === 'FAILED' ? 'error' : 'idle'), cap: status, result: note.slice(0, 300), next: '', route: '', to: '', waitWhy: '', waitSetting: '' });
      await this.end(status, note);
      this.finish(status);
    }
    return { ok: !!got, status, tid: this.tid, ai: got ? got.ai : '', label: got ? got.label : '', text: got ? got.text : '', error: got ? '' : note, tried };
  },

  // ---------------------------------------------------------------- RESEARCH
  async robotsAllow(url) {
    let u;
    try { u = new URL(url); } catch (e) { return false; }
    // (6.4: kept as a promise, so readers that reach a new site at the same moment fetch its robots.txt once)
    if (!this.robots.has(u.origin)) {
      this.robots.set(u.origin, (async () => {
        try { const r = await fetchT(u.origin + '/robots.txt', 8000); if (r.ok) return parseRobots(await r.text()); } catch (e) { /* none */ }
        return [];
      })());
    }
    const path = u.pathname + u.search;
    let best = null;
    for (const r of await this.robots.get(u.origin)) if (path.startsWith(r.path) && (!best || r.path.length > best.path.length)) best = r;
    return !best || best.allow;
  },

  // The pause between pages of a site (Settings, "Pause between pages of the same site"). 6.4: readers
  // sharing a site queue for their turn (one turn at a time per site), and each turn waits the pause from
  // the moment the turn before really started: a site never gets a page sooner than the pause allows,
  // however many readers there are. A stop ends the wait at once. (Opening a thin page in Spider's window asks
  // for that same page again straight away, as it did before 6.4: no extra pause was added.)
  async polite(url) {
    const h = host(url), gap = this.settings.crawlDelayMs == null ? 1000 : Number(this.settings.crawlDelayMs) || 0;
    const turns = this.siteTurns || (this.siteTurns = new Map());
    const before = turns.get(h) || Promise.resolve();
    let done;
    const mine = new Promise((res) => { done = res; });
    turns.set(h, mine);
    try {
      await before;
      for (;;) {
        const wait = (this.lastFetch.get(h) || 0) + gap - Date.now();
        if (wait <= 0 || this.stopped) break;
        await sleep(Math.min(wait, 250));
      }
      this.lastFetch.set(h, Date.now());
    } finally {
      done();
      if (turns.get(h) === mine) turns.delete(h);
    }
  },

  async fetchPage(url) {
    if (this.settings.crawlRobots !== false && !(await this.robotsAllow(url))) return { url, ok: false, error: 'robots.txt says no' };
    this.check();
    await this.polite(url);
    this.check();                                                          // (6.4: a stop pressed while a reader waited its turn)
    let page;
    const t0 = Date.now();                                                 // 6.6.2: how long the site took to answer (site health)
    try {
      const r = await fetchT(url, (Number(this.settings.fetchSecs) || 20) * 1000);
      const ct = r.headers.get('content-type') || '';
      if (!r.ok) return { url, ok: false, error: 'HTTP ' + r.status, ms: Date.now() - t0 };
      if (ct && !/html|text|xml/.test(ct)) return { url, ok: false, error: 'not a web page' };
      let body = await r.text();
      const most = Number(this.settings.pageMaxChars) || 2000000;        // Settings, Sizes and amounts
      if (body.length > most) body = body.slice(0, most);
      page = Object.assign({ url: r.url || url, ok: true, via: 'light', ms: Date.now() - t0, type: ct.split(';')[0].trim() }, extractHtml(body, r.url || url));
    } catch (e) {
      page = { url, ok: false, error: String(e.message || e), text: '', links: [], ms: Date.now() - t0 };
    }
    if ((!page.ok || page.text.length < (this.settings.thinChars == null ? 400 : Number(this.settings.thinChars))) && this.settings.renderThin !== false) {
      this.check();                                                        // (6.4: a stop pressed while it read; the thin page opens straight away, as before 6.4)
      const full = await this.renderPage(url);
      // (6.6.2: a page opened in Spider's window keeps the time the site took to answer the plain read, when it
      // answered; Spider's own wait for the page to settle is not the site's slowness)
      if (full.ok && full.text.length > (page.text || '').length) page = Object.assign(full, page.ok ? { ms: page.ms } : {});
    }
    return page;
  },

  // Load a page in the brain tab (instead of opening more windows or tabs).
  async brainPage(url) {
    const host = await this.brainHost();
    const t = new Tab(host.tab);
    await t.navigate(url, this.loadMs());
    await sleep(1200);
    return t;
  },

  // (6.4: one page at a time in the brain tab, even with several readers: they queue for it)
  async renderPage(url) {
    const before = this.renderTurn || Promise.resolve();
    let free;
    this.renderTurn = new Promise((res) => { free = res; });
    await before;
    try {
      const t = await this.brainPage(url);
      const info = await t.info();
      const text = String((await t.dom('body')) || '').split('\n').map(norm).filter(Boolean).join('\n');
      const links = ((await t.dom('links', { max: Number(this.settings.crawlLinksPerPage) || 500 })) || []).map((x) => x.url);
      return { url: info.url, ok: true, via: 'browser', title: info.title || '', text, links };
    } catch (e) {
      return { url, ok: false, error: String(e.message || e), text: '', links: [] };
    } finally {
      free();
    }
  },

  async search(q) {
    const url = (this.settings.searchUrl || 'https://html.duckduckgo.com/html/?q={q}').replace('{q}', encodeURIComponent(q));
    let res = [];
    try {
      const r = await fetchT(url, (Number(this.settings.fetchSecs) || 20) * 1000, { credentials: 'include' });
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      res = [...doc.querySelectorAll('a.result__a')].map((a) => ({ url: unwrap(a.getAttribute('href') || ''), title: norm(a.textContent) }));
    } catch (e) { /* fall back below */ }
    if (!res.length) {
      try {
        const t = await this.brainPage('https://www.bing.com/search?q=' + encodeURIComponent(q));
        res = (await t.dom('links', { sel: 'li.b_algo h2 a', max: Number(this.settings.searchResults) || 15 })) || [];
      } catch (e) { /* no results */ }
    }
    const seen = new Set();
    return res.filter((r) => isWebUrl(r.url) && !/duckduckgo\.com|bing\.com\/(aclk|ck)/.test(r.url) && !seen.has(r.url) && seen.add(r.url))
      .slice(0, Number(this.settings.searchResults) || 15);                // Settings, Sizes and amounts
  },

  async research(question, ais, judge, o = {}) {
    const n = this.settings.pages || 6;
    const plan = [`Search the web for: "${question}"`, `Read up to ${n} public pages from the results (${this.settings.crawlRobots !== false ? 'robots.txt honoured' : 'robots.txt not checked: your setting'})`,
      `Send your question plus up to ${Number(this.settings.researchPassages) || 6} short excerpts to: ${ais.map((x) => this.label(x)).join(', ')}`,
      judge ? `Then ${this.label(judge)} compares the answers` : '', 'Cross-check the answers here, on this PC'].filter(Boolean);
    const go = await this.askPlan('Research', plan);
    if (!go) return { status: 'CANCELLED' };
    await this.begin('research', question, 'ais=' + ais.join(',') + (go === 'auto' ? ' plan=auto-allowed' : ''), o.from);
    let status = 'DONE', note = '';
    try {
      this.ui.status('Searching', 'work');
      // 6.5.3: Research on the board: the search, each site read (a dot of its own at Page), and the passages kept
      this.move?.('page', 'read', `Searching the web for "${clean(question, 80)}"`, { who: 'search' });
      const results = await this.search(question);
      this.move?.('page', results.length ? 'result' : 'failed', results.length ? `The search found ${results.length} result${results.length === 1 ? '' : 's'}` : 'The search found nothing', { who: 'search' });
      await this.silk.append('SPIDER', 'RESULT', `TASK ${this.tid} SEARCH ${results.length} results`);
      this.ui.log(results.length ? '✓' : '⚠', `Search found ${results.length} results`);
      if (!results.length) throw new Error('the search found nothing (the search site may be blocking requests). Try again in a minute, or use Do it.');
      const docs = [];
      for (const r of results) {
        if (docs.length >= n) break;
        this.check();
        const where = P.siteAllowed(r.url, this.settings);
        const site = host(r.url);
        if (!where.ok) { this.ui.log('⛔', `Skipped ${site}: ${where.why}`); this.move?.('page', 'skipped', `Not read ${site}: ${clean(where.why, 80)}`, { who: site }); continue; }
        this.ui.status(`Reading ${site}`, 'work');
        this.move?.('page', 'read', `Reading ${site}: ${clean(r.title || r.url, 80)}`, { who: site });
        const p = await this.fetchPage(r.url);
        const empty = this.settings.emptyChars == null ? 200 : Number(this.settings.emptyChars);
        this.ui.log(p.ok && p.text.length > empty ? '📄' : '–', `${p.ok ? p.title || r.url : r.url}${p.ok ? '' : ' (' + p.error + ')'}`);
        if (p.ok && p.text.length > empty) {
          docs.push(p);
          this.move?.('page', 'result', `Read "${clean(p.title || site, 60)}" (${p.text.length} characters)`, { who: site });
        } else if (p.ok) this.move?.('page', 'result', `Too little text on ${site} to use (${(p.text || '').length} characters)`, { who: site, color: GREY });
        else if (/robots\.txt/.test(p.error || '')) this.move?.('page', 'skipped', `Not read ${site}: ${p.error}`, { who: site });
        else this.move?.('page', 'failed', `Could not read ${site}: ${clean(p.error || 'no answer', 80)}`, { who: site });
      }
      await this.silk.append('SPIDER', 'RESULT', `TASK ${this.tid} READ ${docs.length} pages`);
      if (!docs.length) throw new Error('no readable pages in the results');
      const passages = B.bm25Top(question, docs, Number(this.settings.researchPassages) || 6);
      const per = new Map();                                  // 6.5.3: each passage drawn back from its own page
      for (const p of passages) { const s = host(p.url); per.set(s, (per.get(s) || 0) + 1); }
      for (const [s, k] of per) this.move?.('page', 'kept', `Kept ${k} passage${k === 1 ? '' : 's'} from ${s} for the AIs`, { who: s, count: k });
      const src = passages.map((p, i) => `[${i + 1}] ${p.title || 'untitled'} (${p.url})\n${p.text}`).join('\n\n') || '(no sources were found)';
      const prompt = B.SYNTH(question, src);
      const rows = [], answers = {};
      const with_ = `with ${passages.length} passage${passages.length === 1 ? '' : 's'} from ${per.size} page${per.size === 1 ? '' : 's'}`;
      for (const a of ais) {
        this.check();
        const r = await this.askOne(a, prompt, with_);
        rows.push(r);
        if (r.text) answers[r.label || a] = r.text;
      }
      const cc = B.crosscheck(answers);
      const jd = await this.judgeAnswers(judge, question, answers);
      note = cc.summary;
      const first = rows.find((r) => r.text);
      this.ui.result({ title: 'Research', text: jd ? jd.text : (first ? first.text : 'No AI answered.'),
        report: this.report({ question, mode: 'Research', rows, cc, judge: jd, passages }) });
    } catch (e) {
      [status, note] = this.failed(e);
    } finally {
      await this.endBrain();
      await this.end(status, note);
      this.finish(status);
    }
    return { status, note };
  },

  // ---------------------------------------------------------------- READ A SITE
  // A plan, asked about (or not) the way your settings say (Asking you first: Plans).
  async askPlan(title, plan) {
    const rule = this.planRule();
    if (rule.skip) {
      this.ui.log('📋', `${title}: ${plan.join('; ')} (your settings: plans go ahead without asking)`);
      return 'auto';
    }
    return this.ui.plan(title, plan, { auto: rule.auto });
  },

  async crawl(start, maxPages, o = {}) {
    let origin;
    try { origin = new URL(start).origin; } catch (e) { this.ui.result({ title: 'Not a web address', text: 'Type a full address like https://example.com' }); return { status: 'CANCELLED' }; }
    const st = this.settings;
    const where = P.siteAllowed(start, st);
    if (!where.ok) { this.ui.result({ title: 'Blocked by your settings', text: where.why + '.' }); return { status: 'CANCELLED' }; }
    const same = st.crawlSameSite !== false, robots = st.crawlRobots !== false, skipFiles = st.skipFiles !== false;
    const depthMax = Math.max(1, Math.min(def('crawlDepth').max, Number(st.crawlDepth) || 3));
    const perPage = Number(st.crawlLinksPerPage) || 500, triesEach = Number(st.crawlTriesPerPage) || 4;   // Settings, Sizes and amounts
    const delay = st.crawlDelayMs == null ? 1000 : Number(st.crawlDelayMs);
    // 6.4: "Readers at once" (Settings, Research and reading): pages read at the same time, each by its own
    // spider on the web. They take turns at each site (polite above), so the pause still holds per site.
    const readers = Math.max(1, Math.min(def('crawlReaders').max, Math.round(Number(st.crawlReaders) || 1)));
    // 6.5.4: Look for (the panel's box under "Pages to read", or "look for ... on ..." from afar): words to find on every page
    const terms = FIND.findTerms(o.find || '');
    const plan = [`Read up to ${maxPages} pages ${same ? `on ${host(start)} (this site only)` : `starting at ${host(start)} (links to other sites too)`}, up to ${depthMax} links deep`
        + (readers > 1 ? `, ${readers} readers at once` : ''),
      `${robots ? 'robots.txt honoured' : 'robots.txt NOT checked (your setting)'}, ${delay > 0 ? `${Math.round(delay / 100) / 10} s between pages of a site` + (readers > 1 ? ' (the readers take turns)' : '') : 'no pause between pages (your setting)' + (readers > 1 ? `: up to ${readers} pages of a site at the same moment` : '')}`,
      'Nothing is sent to any AI', 'You get one text file with everything Spider read'];
    if (terms.length) plan.splice(2, 0, `Looking for ${FIND.termsWords(terms)} on every page it reads, the way Ctrl+F looks on one page: where it is found is listed in the result, marked on the web and written at the top of the file`);
    const go = await this.askPlan('Read a site', plan);
    if (!go) return { status: 'CANCELLED' };
    await this.begin('crawl', start, `pages=${maxPages}` + (readers > 1 ? ` readers=${readers}` : '') + (terms.length ? ` look-for=${terms.length}` : '') + (go === 'auto' ? ' plan=auto-allowed' : ''), o.from);
    // 6.3: what Spider remembers of this site from the last read (lib/web-memory.js: codes, never words),
    // to show what changed. Settings, Research and reading: "Remember each site's web".
    const remember = st.crawlRemember !== false;
    const cmp = WM.cmpOf({ ignoreNumbers: st.crawlChangeIgnoreNumbers === true });
    let before = null, resultCard = null, memoryUnavailable = false;
    try { if (remember) before = await WM.loadMemory(chrome.storage.local, origin, true); }
    catch (error) { memoryUnavailable = true; } // still read the page, never replace an unread baseline
    // codes made the other way ("Ignore numbers when comparing" changed since the last read) cannot be
    // compared: this read starts the site afresh, and says why
    const afresh = !!(before && (before.cmp || '') !== cmp);
    if (afresh) before = null;
    const lines = st.crawlChangeLines == null ? 8 : Math.max(0, Number(st.crawlChangeLines) || 0);
    const mem = {}, tried = new Set(), parentOf = new Map(), slots = [], live = new Map();
    let changes = null;
    this.crawlReadersNow = readers;
    const slowMs = HEALTH.slowMsOf(st.crawlSlowSecs);                    // 6.6.2: site health: past this a page is slow
    this.webSay({ op: 'start', url: start, pages: maxPages, depth: depthMax, most: Number(st.crawlWebMost) || 150, since: before ? before.at : '', remember, afresh, readers, slowMs, find: terms });
    let status = 'DONE', note = '';
    try {
      const seen = new Set(), queue = [[start, 0]], free = Array.from({ length: readers }, (_, i) => i);
      let good = 0, tries = 0, broke = null;
      // One page, from the walk to its links, by reader r. 6.4: up to "Readers at once" of these run
      // together. JavaScript runs one of them at a time between waits, so the counts and lists never clash;
      // each page keeps its place in the order it was handed out (its slot), so the result and the file
      // list the pages in the same order however many readers there were.
      const readOne = async (r, url, depth, slot) => {
        this.webSay({ op: 'go', url, reader: r });                           // Spider's web: reader r's spider walks to it
        const p = await this.fetchPage(url);
        slot.p = p;
        if (p.ok) good++;
        const refused = !p.ok && /robots\.txt/i.test(p.error || '');
        let ch = null;
        if (remember && !refused) {                                         // (a refused page is never read, never remembered)
          const m = WM.memo(p, Date.now(), cmp, Number(st.crawlMemLines) || WM.LINES_MOST);
          mem[url] = m;
          tried.add(url);
          if (before) {
            const par = parentOf.get(url), pm = par ? before.pages[par] : null;
            ch = WM.pageChange(before.pages[url], m, p.text, lines, !!(pm && pm.ok && !pm.q), cmp);
            const was = before.pages[url];
            slot.row = { url, title: p.title || (was && was.t) || '', change: ch.change, added: ch.added, addedN: ch.addedN, goneN: ch.goneN,
              titleWas: ch.title ? ch.title.was : undefined, why: ch.why, quiet: ch.quiet, range: ch.range };
          }
        }
        slot.ch = ch;
        if (terms.length && p.ok) {                                         // 6.5.4: Look for, on this page as Spider read it
          const f = FIND.findIn(p.text, terms, FIND.FILE_SNIPS);
          if (f.n) slot.found = f;
        }
        const said = ch ? { change: ch.change, addedN: ch.addedN, goneN: ch.goneN, first: ch.added[0] ? ch.added[0].slice(0, 140) : '', titleWas: ch.title ? ch.title.was : '' } : {};
        if (slot.found) Object.assign(said, { found: slot.found.n, snip: slot.found.snips[0] ? slot.found.snips[0].text.slice(0, 200) : '' });
        if (p.ok) this.webSay(Object.assign({ op: 'read', url, final: p.url, title: p.title, chars: (p.text || '').length, via: p.via, reader: r,
          ms: p.ms || 0, slow: HEALTH.isSlow(p.ms, slowMs) }, said));
        else {                                                               // (a page that now fails keeps the name it had when Spider read it)
          const had = !refused && before && before.pages[url] && before.pages[url].t;
          this.webSay(Object.assign({ op: refused ? 'skip' : 'fail', url, why: p.error, reader: r }, refused ? {} : said, had ? { title: had } : {}));
        }
        this.ui.log(p.ok ? (slot.found ? '✦' : '📄') : '–', `${p.ok ? (p.title || url) : url}${p.ok ? '' : ' (' + p.error + ')'}${slot.found ? ` (what you looked for: ${slot.found.n === 1 ? 'once' : slot.found.n + ' times'})` : ''}`);
        // "This site only" means the same origin, not the same first letters: https://example.com.other.net
        // starts with https://example.com but is another site.
        if (p.ok && depth < depthMax) {
          const to = [], cross = [];                                           // (Spider's web: new links, and links to pages it knows)
          for (const l of (p.links || []).slice(0, perPage)) {
            if (!((!same || sameOrigin(l, origin)) && /^https?:/i.test(l))) continue;
            if (seen.has(l)) { cross.push(l); continue; }
            queue.push([l, depth + 1]);
            if (!parentOf.has(l)) parentOf.set(l, url);                      // (the page it was first found on, as the web draws it)
            if (remember && !mem[l] && !(before && before.pages[l])) mem[l] = WM.seen();
            if (!(skipFiles && SKIP_EXT.test(l))) to.push(l);                 // files are never drawn (nor read)
          }
          this.webSay({ op: 'links', from: url, to, cross });
        }
      };
      for (;;) {
        if (broke) throw broke;                                              // (a reader's stop or failure ends the read)
        this.check();
        // Pause (the panel's button, SPHERE, the phone): takes hold before the next page is handed out;
        // pages already being read finish first (6.4: before, Read a site did not pause at all)
        if (queue.length && good + live.size < maxPages) await this.holdIfPaused();
        // hand out pages while a reader is free and the budget allows: pages being read count against it,
        // so Spider never reads more pages than you asked for
        while (free.length && queue.length && good + live.size < maxPages && tries < maxPages * triesEach) {
          const [url, depth] = queue.shift();
          if (seen.has(url) || (skipFiles && SKIP_EXT.test(url))) continue;
          if (!P.siteAllowed(url, st).ok) { seen.add(url); this.webSay({ op: 'skip', url, why: 'your Never / Only lists' }); continue; }
          seen.add(url);
          tries++;
          const r = free.shift(), slot = { url };
          slots.push(slot);
          this.ui.status(readers > 1 ? `Reading ${live.size + 1} page${live.size ? 's' : ''} at once, ${good} read` : `Reading page ${good + 1}`, 'work');
          live.set(r, readOne(r, url, depth, slot).catch((e) => { if (!broke) broke = e; })
            .finally(() => { live.delete(r); free.push(r); free.sort((a, b) => a - b); }));
        }
        if (!live.size) break;
        await Promise.race(live.values());
      }
      if (broke) throw broke;
      const pages = slots.filter((x) => x.p).map((x) => x.p), rows = slots.filter((x) => x.row).map((x) => x.row), done = slots.filter((x) => x.p);
      const ok = pages.filter((p) => p.ok);
      note = `${ok.length} page${ok.length === 1 ? '' : 's'} read from ${host(start)}`;
      await this.silk.append('SPIDER', 'RESULT', `TASK ${this.tid} READ ${ok.length} pages`);
      // 6.6.2: the site's health from this read (idea 528): broken links (with the page that linked to them), slow
      // pages (Settings, Research and reading: "A page counts as slow after") and pages with no title
      const health = HEALTH.healthOf(done.map((x) => Object.assign({}, x.p, { url: x.p.ok ? x.p.url : x.url, from: parentOf.get(x.url) || '' })),
        { slowSecs: st.crawlSlowSecs });
      await this.silk.append('SPIDER', 'RESULT', `TASK ${this.tid} HEALTH broken=${health.broken.length} slow=${health.slow.length} untitled=${health.untitled.length}` +
        ` skipped=${health.skipped.length} slow_after=${health.slowMs / 1000}s`);           // (counts only)
      if (before) {
        changes = WM.tally(Object.fromEntries(rows.map((r) => [r.url, r])), before, tried);
        await this.silk.append('SPIDER', 'RESULT', `TASK ${this.tid} CHANGES ${WM.sayChanges(changes, before.at)}`);   // (counts only, never words)
      }
      const sep = '\n\n' + '='.repeat(70) + '\n\n';
      // 6.5.4: Look for: the pages where it was found, in the order read (silk: counts only, never words)
      const found = terms.length ? done.filter((x) => x.p.ok && x.found) : [];
      if (terms.length) await this.silk.append('SPIDER', 'RESULT', `TASK ${this.tid} FOUND ${found.length} of ${ok.length} pages (${terms.length} thing${terms.length === 1 ? '' : 's'} looked for)`);
      const findText = terms.length ? FIND.findReport(terms, found.map((x) => ({ url: x.p.url, title: x.p.title, f: x.found })), ok.length) + sep : '';
      const healthText = health.pages ? HEALTH.healthReport(health) + sep : '';
      const text = findText + (changes ? WM.changeReport(rows, changes, before.at) + sep : '') + healthText + ok.map((p) => `URL: ${p.url}\nTITLE: ${p.title}\n\n${p.text}`).join(sep);
      const mark = (ch) => !ch ? '' : ({ new: ' (new)', back: ' (works again)',
        changed: ` (changed: ${ch.quiet ? WM.quietWords(ch) : `${ch.addedN} new line${ch.addedN === 1 ? '' : 's'}, ${ch.goneN} gone`})` }[ch.change] || '');
      const head = changes ? [WM.sayChanges(changes, before.at)] : (remember ? [WM.sayChanges(null, '') + (afresh ? WM.AFRESH : '')] : []);
      if (terms.length) {                                                   // 6.5.4: where what you looked for is, first
        head.unshift(FIND.findSay(terms, found.map((x) => x.found), ok.length), ...found.map((x) => `✦ ${x.p.title || x.p.url} (${x.found.n === 1 ? 'once' : x.found.n + ' times'})`
          + x.found.snips.slice(0, FIND.SNIPS_MOST).map((sn) => '\n    ' + sn.text).join('')));
      }
      if (health.pages) {                                                   // 6.6.2: the site's health, after what changed
        head.push(HEALTH.healthWords(health), ...health.broken.slice(0, 5).map((b) => `⚠ ${b.url} (${b.why})${b.from ? ', linked from ' + b.from : ''}`),
          ...(health.broken.length > 5 ? [`⚠ ... and ${health.broken.length - 5} more broken links (all of them in the file)`] : []));
      }
      const list = head.concat(done.filter((x) => x.p.ok).map((x) => '• ' + (x.p.title || x.p.url) + mark(x.ch)),
        done.filter((x) => x.ch && x.ch.change === 'fails').map((x) => `✕ ${(before.pages[x.url] && before.pages[x.url].t) || x.url}: now fails (${x.ch.why || '?'})`));
      if (!ok.length && !WM.anyChange(changes)) {                          // (6.3.1, blended: a site that is down twice is not "unchanged")
        status = 'FAILED';
        note = 'No pages could be read. Changes could not be verified.';
        list.splice(0, list.length, note);
      }
      resultCard = { title: terms.length && ok.length ? (found.length ? `Found on ${found.length} of ${ok.length} pages` : `Read ${ok.length} pages: not found`) : `Read ${ok.length} pages`, text: list.join('\n'),     // (shown once the memory is saved: below)
        found: terms.length ? { terms, pages: found.map((x) => ({ url: x.p.url, title: x.p.title, n: x.found.n })) } : null,
        file: { name: `spider-${host(start).replace(/[^\w.-]/g, '_')}.txt`, text },
        changes: changes ? { since: before.at, counts: changes, words: WM.sayChanges(changes, before.at) } : null,
        health: HEALTH.healthCounts(health) };
    } catch (e) {
      [status, note] = this.failed(e);
    } finally {
      if (live.size) await Promise.allSettled([...live.values()]);          // (6.4: the other readers finish their pages first)
      if (memoryUnavailable) {                                              // (6.3.1, blended: an unreadable memory is never overwritten)
        if (status === 'DONE') status = 'FAILED';
        note += ' — Could not read the saved site memory. No comparison or save was made.';
        if (resultCard) Object.assign(resultCard, { title: 'Site memory unavailable', text: note });
        this.ui.log('✗', note);
      } else if (remember) {                                                // even a read you stopped: what it read is true
        try { await WM.saveMemory(chrome.storage.local, WM.merge(before, origin, mem, Date.now(), cmp, Number(st.crawlMemPages) || WM.PAGES_MOST), Number(st.crawlRememberSites) || 50); }
        catch (e) {                                                         // (6.3.1, blended: a failed save says so)
          if (status === 'DONE') status = 'FAILED';
          note += ' — Site memory could not be saved. Check local storage.';
          if (resultCard) Object.assign(resultCard, { title: 'Site memory save failed', text: note });
          this.ui.log('✗', note);
        }
      }
      if (resultCard) this.ui.result(resultCard);
      this.webSay({ op: 'end', status, changes });
      await this.endBrain();
      await this.end(status, note);
      this.finish(status);
    }
    return { status, note, changes, since: before ? before.at : '', found: resultCard && resultCard.found ? resultCard.found.pages.length : null,
      health: resultCard && resultCard.health ? resultCard.health : null };                  // (6.6.2: site health: counts)
  },

  // Spider's web (6.2, lib/web.js): what Read site really does, one event at a time, for the panel's
  // board and SPHERE. Drawing never stops or slows a read.
  webSay(ev) {
    try { if (this.ui && this.ui.web) this.ui.web(ev); } catch (e) { /* a drawing problem is not a reading problem */ }
    // 6.5: each page a reader starts, reads or cannot read is a move too ("Spider at work")
    if (ev && (ev.op === 'go' || ev.op === 'read' || ev.op === 'fail' || ev.op === 'skip')) {
      const path = (() => { try { const u = new URL(ev.url); return (u.pathname + u.search).slice(0, 120) || '/'; } catch (e) { return String(ev.url || '').slice(0, 120); } })();
      const who = Number.isFinite(ev.reader) && (this.crawlReadersNow || 1) > 1 ? `reader ${ev.reader + 1}` : '';
      if (ev.op === 'go') this.move?.('page', 'read', `${who ? who[0].toUpperCase() + who.slice(1) + ' reads' : 'Reading'} ${path}`, { who });
      else if (ev.op === 'read') this.move?.('page', 'result', `Read ${ev.title ? '"' + clean(ev.title, 60) + '"' : path} (${ev.chars || 0} characters)`, { who });
      else if (ev.op === 'skip') {                // grey: robots.txt said no after the walk there (a link your lists rule out is never walked to: no move)
        if (Number.isFinite(ev.reader)) this.move?.('page', 'skipped', `Not read ${path}: ${clean(ev.why || 'a rule said no', 80)}`, { who });
      }
      else this.move?.('page', 'failed', `Could not read ${path}${ev.why ? ': ' + clean(ev.why, 80) : ''}`, { who });
    }
  },

  // ---------------------------------------------------------------- report
  report({ question, mode, rows, cc, judge, passages }) {
    const L = [`# SPIDER REPORT  ${this.tid}`, '', `Question: ${question}`, `Mode: ${mode}`, `Written: ${new Date().toString()}`, ''];
    if (judge) L.push(`## Reconciled answer (by ${judge.label || judge.ai})`, '', judge.text, '');
    for (const r of rows) {
      L.push(`## ${r.label || r.ai}  [${r.status}]`, '', r.text || `(no answer: ${r.error || r.status})`, '');
    }
    if (cc) {
      L.push('## Cross-check', '', cc.summary, '');
      const pairs = Object.entries(cc.pairs || {});
      if (pairs.length) L.push('Word overlap between answers: ' + pairs.map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', '), '');
      if (cc.agreed && cc.agreed.length) L.push('Points every AI made:', ...cc.agreed.slice(0, 8).map((s) => '- ' + s), '');
      for (const [ai, only] of Object.entries(cc.only || {})) if (only.length) L.push(`Only ${ai} said (check these):`, ...only.map((s) => '- ' + s), '');
      if (cc.lone && cc.lone.length) L.push('Numbers only one AI gave: ' + cc.lone.join(', '), '');
    }
    if (passages && passages.length) L.push('## Sources', '', ...passages.map((p, i) => `- [${i + 1}] ${p.title || 'untitled'}  ${p.url}`), '');
    L.push('## Silk', '', `Every step is in Spider's silk ledger under ${this.tid}. "Save silk" in the Spider panel exports it.`, '');
    return L.join('\n');
  },

  // ---------------------------------------------------------------- Check AIs
  // Open each AI (one after another, in the one Spider window) and look for
  // its chat box. Sends nothing. If one needs a login, Spider leaves the
  // window on it so you can log in right there.
  async checkAIs(names) {
    if (this.busy) throw new Error('Spider is busy');
    this.busy = true;
    this.stopped = false;
    const out = [];
    try {
      for (const n of names) {
        this.check();
        const chat = this.makeChat(n, Object.assign(this.env(), { loginWait: 12000 }));
        if (!chat) {                                   // Spider's own brain: always there, nothing to open
          out.push({ ai: n, label: this.label(n), ready: true, builtin: true });
          this.ui.log('✓', `${this.label(n)}: ready (it is part of Spider)`);
          continue;
        }
        this.ui.status(`Checking ${chat.label()}`, 'work');
        const ok = await chat.open();
        const local = (this.adapters[n] || {}).builtin === 'local';
        out.push({ ai: n, label: chat.label(), ready: ok, builtin: local });
        this.ui.log(ok ? '✓' : '✗', `${chat.label()}: ${ok ? 'ready' : (local ? 'not ready: ' + chat.why : 'needs you to log in')}`);
        await chat.release();
      }
      await this.silk.append('SPIDER', 'SYSTEM', 'CHECK ' + out.map((r) => `${r.ai}=${r.ready ? 'ready' : (r.builtin ? 'off' : 'login')}`).join(' '));
      try {
        const env = R.envFrom(this.helper && this.helper.info, this.settings.labRun);
        await R.saveAiChecks(env, out);
        await R.addEvidence(env, [{ block: 'AI-SITES', test: 'check-ais', pass: out.some((r) => r.ready) ? true : null,
          detail: out.map((r) => `${r.label}: ${r.ready ? 'ready' : (r.builtin ? 'not ready' : 'needs a login')}`).join('; ') }]);
      } catch (e) { /* records are best effort */ }
      const first = out.find((r) => !r.ready && !r.builtin);   // (a website AI: show it in the Spider window to log in)
      if (first) {
        const t = new Tab((await this.brainHost()).tab);
        await t.navigate(this.adapters[first.ai].url, 40000);
        await t.front();
        this.ui.log('ℹ', `The Spider window now shows ${first.label}. Log in there, then click "Check AIs" again.`);
      }
    } catch (e) {
      if (!(e instanceof StopError)) this.ui.log('✗', String(e.message || e));
    } finally {
      this.busy = false;
      this.ui.status(out.length && out.every((r) => r.ready) ? 'Idle' : 'Log in where needed', 'idle');
    }
    return out;
  },
};
