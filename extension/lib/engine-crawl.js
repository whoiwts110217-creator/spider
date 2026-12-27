// engine-crawl.js -- a brick of the Engine: the spider you can watch on the page.
// It snaps onto the Engine class in engine.js (Object.assign onto its prototype), so
// every method here works exactly as if it were written inside the class.
//
// While Spider does a task in a tab, a small spider (lib/crawler.js) walks on that
// page to each link, button or box BEFORE Spider uses it, taps what Spider clicks,
// drums while it types, scans while it reads, waits beside what Spider asks you
// about, and climbs away when the task ends. Its glow is the colour of what Spider
// is doing (the panel emblem's colours). Settings, Look and feel: on as Spider
// ships, with its speed, size, look and silk; "Less motion" keeps it from walking.
//
// It follows real steps only (motion follows real events, never decoration): the
// engine calls these methods where a step really happens, and nothing here decides,
// asks or changes the page. Every call is wrapped: a page that refuses scripts, or
// a spider that fails, never stops or slows a task -- the step goes ahead as before.
// What Spider waits for is bounded: a walk or a leap (at most the longest walk at the
// chosen speed, under 2 seconds), a tap's or a key stomp's first strike (under a fifth
// of a second) and a climb out before another page opens (under a second).
//
// 6.0: a double tap, a held right tap, a stomp with the key's name, a reach for a hover,
// leaps, a climb out before goto and back (it drops onto the new page), a ring while
// Spider waits, a flinch when a step fails, bubbles, a step off the result when done,
// and a numbered badge for each spider of a swarm (engine-swarm.js).

import { spiderCrawler } from './crawler.js';
import { Tab } from './tab.js';
import { STATE_COLOR } from './emblem.js';
import { prefersCalm } from './look.js';
import { sleep, StopError, sameRoute } from './util.js';
import { debug } from './debug.js';
import { resolveControl } from './semantic-controls.js';

const LIB = spiderCrawler('lib');
// The steps the spider can walk ahead to, and how it stands at each (as act() sends it there).
const AHEAD_HOW = { click: 'click', double_click: 'click', right_click: 'click', type: 'type', hover: 'hover', select: 'click' };
// 6.5.4: while a task runs, Spider tells its spider this often that it is still there (well under the shortest
// "Leaves a quiet page after", one minute), so a long wait for you or a slow step never counts as quiet.
export const KEEP_MS = 20000;
// 6.5.4: how long Spider really took, after the spider set off ahead, until it was ready for that step: the last few
// of each kind ('chosen': the step the AI just chose; 'next': the next step of a plan), on this PC, for every task
// and every spider of the swarm. A walk ahead keeping pace takes about that long, so it arrives as Spider is ready.
export const GAPS = { chosen: [], next: [] };
const GAP_KEEP = 5, GAP_MOST = 4000;
export function gapOf(why) {
  const g = GAPS[why];
  if (!g || !g.length) return 0;
  const s = g.slice().sort((a, b) => a - b);
  return s[(s.length - 1) >> 1];                       // (the middle one, rounded down: a slow step now and then does not slow the walks)
}

export const Crawl = {
  // A task starts in this tab: from now on the spider follows its steps.
  crawlStart() {
    this.crawling = true;
    this.crawlAt = null;               // where it stands (screen pixels): a new page in the same task carries on from there
    this.crawlSaid = '';               // the last state it was told
    this.crawlTabs = new Set();        // 6.5.4: the tabs this task's spider works in (the panel holds a spider's line only there)
    // (this.crawlSeen, what the spider last said it is doing, is kept: a spider still on the page from the last task counts on)
    this.crawlStats = { reports: 0, broken: 0, why: '', low: 0, mended: {} };   // 6.5.4: over this task (the self-test and Debug page read it)
    this.crawlKeep();
  },

  // The task is over (its last state has already gone out): the spider is told nothing more.
  crawlStop() {
    this.crawling = false;
    clearInterval(this.crawlKeepT); this.crawlKeepT = 0;
    if (this.crawlLoad) { try { chrome.tabs.onUpdated.removeListener(this.crawlLoad); } catch (e) { /* */ } this.crawlLoad = null; }
  },

  // 6.5.4: "still here" every KEEP_MS while the task runs (nothing on the page changes). While Spider waits for you,
  // is paused or thinks, a page that loaded in the work tab meanwhile (you reloaded it or went elsewhere, or the
  // browser reloaded it) gets its spider back at once, waiting there with Spider, instead of at Spider's next step.
  crawlKeep() {
    clearInterval(this.crawlKeepT);
    this.crawlKeepT = setInterval(() => this.crawlHere(), KEEP_MS);
    if (!this.crawlLoad && typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.onUpdated) {
      this.crawlLoad = (id, info) => { if (info && info.status === 'complete' && this.work && id === this.work.id) setTimeout(() => this.crawlHere(), 250); };
      try { chrome.tabs.onUpdated.addListener(this.crawlLoad); } catch (e) { this.crawlLoad = null; }
    }
  },
  crawlHere() {
    if (!this.crawling) { this.crawlStop(); return; }
    if (!this.crawlOn() || !this.work) return;
    const st = (this.live && this.live.state) || '';
    this.crawlTell('here', { back: ['waiting', 'paused', 'thinking'].includes(st) });
  },

  // 6.5.4: does a task of this engine have its spider in this tab? (panel.js asks before it holds a spider's line)
  crawlHas(tabId) { return !!(this.crawling && this.crawlTabs && this.crawlTabs.has(tabId)); },

  crawlOn() { return !!(this.crawling && this.settings && this.settings.pageSpider !== false); },

  // Does it walk? Not with Less motion, nor (unless you switched that off) when the computer asks for less motion.
  crawlCalm() {
    const st = this.settings || {};
    let sys = false;
    try { sys = st.pageSpiderSystemCalm !== false && prefersCalm(); } catch (e) { sys = false; }
    return st.reduceMotion === true || sys;
  },

  crawlOpts(as) {
    const st = this.settings || {};
    const state = as || (this.live && this.live.state) || 'browser';
    return {
      size: Math.max(0.5, Math.min(2.5, (Number(st.pageSpiderSize) || 100) / 100)),
      look: st.pageSpiderLook || 'living',
      silk: st.pageSpiderSilk !== false,
      speed: LIB.SPEED[st.pageSpiderSpeed] ? st.pageSpiderSpeed : 'pace',          // (an unknown value: how Spider ships, 6.5.2)
      calm: this.crawlCalm(),
      state,
      color: STATE_COLOR[state] || STATE_COLOR.browser,
      leap: st.pageSpiderLeap !== false,
      bubbles: st.pageSpiderBubbles !== false,
      aside: st.pageSpiderAside !== false,
      idleMins: st.pageSpiderIdleMins == null || st.pageSpiderIdleMins === '' ? 10 : Number(st.pageSpiderIdleMins),
      badge: this.badge || null,                  // a swarm worker's number and colour (engine-swarm.js)
    };
  },

  // Tell the spider something. o.wait: wait for its answer, at most this many ms (STOP still
  // stops at once); otherwise Spider does not wait at all. o.tab: a tab other than the work tab.
  // o.as: a state to show other than Spider's own (the test walk).
  async crawlTell(op, a = {}, o = {}) {
    if (!this.crawlOn()) return null;
    const tab = o.tab || this.work;
    if (!tab) return null;
    if (tab.id != null) (this.crawlTabs || (this.crawlTabs = new Set())).add(tab.id);
    const p = tab.crawl(op, Object.assign({}, a, { o: this.crawlOpts(o.as), at: this.crawlAt || null }))
      .then((r) => { this.crawlSaw(r, tab); return r; }, () => null);
    if (!o.wait) return null;
    // Go on the moment the spider answers; at the latest after o.wait ms, or at once on STOP.
    let timer = 0;
    const most = new Promise((res) => {
      const end = Date.now() + o.wait;
      const tick = () => { if (this.stopped || Date.now() >= end) res(null); else timer = setTimeout(tick, 50); };
      timer = setTimeout(tick, 50);
    });
    const out = await Promise.race([p, most]);
    clearTimeout(timer);
    this.check();
    return out;
  },

  // Remember where it stands, so on the next page of the task it carries on from the same spot.
  crawlSaw(r, tab) {
    if (r && typeof r === 'object' && Number.isFinite(r.x) && Number.isFinite(r.y) && tab === this.work) {
      this.crawlAt = r.on === false ? null : { x: r.x, y: r.y, h: r.h, drop: !!r.drop };
    }
    // 6.5.4: what it says it is doing, for the Debug page: a change of what it is, or anything it had to mend, is written down
    if (r && typeof r === 'object' && r.seen) {
      const was = this.crawlSeen;
      const fixed = (f) => (f ? Object.keys(f).filter((k) => f[k]).map((k) => k + ' ' + f[k]).join(', ') : '');
      const st = this.crawlStats || (this.crawlStats = { reports: 0, broken: 0, why: '', low: 0, mended: {} });
      // what it mended over the whole task: each spider counts its own (a new page brings a new one), so add what is new
      for (const [k, v] of Object.entries(r.fixes || {})) {
        const before = was && was.uid === r.uid && was.fixes ? (was.fixes[k] || 0) : 0;
        if (v > before) st.mended[k] = (st.mended[k] || 0) + (v - before);
      }
      this.crawlSeen = { seen: r.seen, why: r.why || '', top: !!r.top, line: !!r.line, drawnAgo: r.drawnAgo, fixes: r.fixes || {}, uid: r.uid || '',
        mended: Object.assign({}, st.mended), at: Date.now(), tab: tab && tab.id };
      st.reports++;
      if (r.seen === 'broken') { st.broken++; st.why = r.why || ''; }
      if (r.top === false && r.seen !== 'leaving') st.low++;               // (not above the page: a browser older than Chrome 114)
      const odd = (v) => v === 'broken' || v === 'background';                // (moving and resting change all the time: not written)
      const sig = (f) => fixed(f && Object.assign({}, f, { raised: f.raised ? 1 : 0 }));   // (raised above a pop-up: written the first time)
      if (sig(was && was.fixes) !== sig(r.fixes) || (odd(r.seen) || odd(was && was.seen)) && (!was || was.seen !== r.seen)) {
        debug('crawl', 'seen', { seen: r.seen, why: r.why || '', fixed: fixed(r.fixes) }, 1);   // (rare, and why it vanished: kept at the normal level)
      }
    }
  },

  // signal(): the spider takes the colour of what Spider does now, and waits, rests or
  // celebrates with it. Only a real change of state is sent.
  crawlState() {
    if (!this.busy || !this.crawlOn()) return;          // a task's own states only
    const st = (this.live && this.live.state) || '';
    if (!st || st === this.crawlSaid) return;
    this.crawlSaid = st;
    this.crawlTell('state');
  },

  // Walk to what Spider is about to use (r: dom 'rect' of it), then measure it again, as the
  // page may have moved during the walk. Returns the rect Spider should use. so: the quick
  // page check's options: the step starts after the walk, not before it.
  async crawlBefore(tab, r, action, how, so) {
    if (!r || !r.ok || !this.crawlOn()) return r;
    const t0 = Date.now();
    // 6.5.4: the spider set off ahead to this very thing: how long Spider took since, for the next walk ahead of the kind
    const A = this.crawlAheadAt;
    this.crawlAheadAt = null;
    const gap = A && A.id === action.id ? t0 - A.at : 0;
    if (gap > 0 && gap < GAP_MOST && GAPS[A.why]) { GAPS[A.why].push(gap); GAPS[A.why].splice(0, Math.max(0, GAPS[A.why].length - GAP_KEEP)); }
    const res = await this.crawlTell('go', { x: r.x, y: r.y, how, box: r.w ? { w: r.w, h: r.h } : null, id: action.id },
      { wait: LIB.longestWalk(this.crawlOpts().speed) + 400 });
    const said = { n: (this.crawlSeq = (this.crawlSeq || 0) + 1), how, ms: Date.now() - t0, walked: !!(res && (res.ms || res.ahead || res.pace)), ahead: !!(res && res.ahead), pace: !!(res && res.pace), calm: !!(res && res.calm), hidden: !!(res && res.hidden), at: Date.now(),
      gap: gap || undefined, planned: A && A.id === action.id ? A.planned : undefined, why: A && A.id === action.id ? A.why : undefined,
      left: res && Number.isFinite(res.left) ? res.left : undefined };   // (6.5.4: the walk ahead's time, what it planned, and what was left when Spider was ready)   // (6.4: n counts every walk, so a reader can find the ones since a moment even when the log of 20 is full)
    debug('crawl', 'walk', said);
    (this.crawlLog = (this.crawlLog || []).concat([said])).splice(0, Math.max(0, this.crawlLog.length - 20));   // the self-test reads it
    if (!res || !res.ms) return r;                      // it did not walk now (or it walked ahead and is there): nothing moved meanwhile
    if ((res.ahead || res.pace) && res.ms < 100) return r;   // (keeping pace or walking ahead, Spider hardly waited: nothing had time to move)
    if (so) so.from = Date.now();
    const r2 = await tab.dom('rect', { id: action.id }).catch(() => null);
    return r2 && r2.ok ? r2 : r;
  },

  // 6.5.2: what Spider will use next, when it knows already: the next step of a plan of several steps, or of a
  // learned task it replays, matched on the page as it is now (the way that step itself will be). url: this page.
  crawlNext(ctx, url) {
    const items = (ctx && ctx.obs && ctx.obs.items) || [];
    let next = null, target = null;
    if (ctx && ctx.queue && ctx.queue.length) {
      const q = ctx.queue[0];
      if (q.bad || (q.url && url && !sameRoute(q.url, url))) return null;
      next = q.action; target = q.target;
    } else if (ctx && ctx.recipe) {
      const cur = ctx.recipe.steps[ctx.recipe.i], st = ctx.recipe.steps[ctx.recipe.i + 1];
      if (!cur || !st || st.url !== cur.url || (cur.urlAfter && cur.urlAfter !== cur.url)) return null;   // (only on this same page)
      next = st.action; target = st.target;
    }
    const how = next && AHEAD_HOW[next.action];
    if (!how || !target || !items.length) return null;
    const pick = resolveControl(items, target);
    return pick.ok ? { id: pick.id, how } : null;
  },

  // Walk ahead (6.5.2): while the page settles after this step, the spider already walks to what Spider uses
  // next, so that step need not wait for it (Settings, Look and feel: "Walks ahead to the next thing"). Nobody
  // waits for this walk, and nothing is clicked or typed early. The next step's own walk finds the spider
  // there, or on its way (crawler.js, 'go'); if the page moved meanwhile, it walks on from where it is.
  async crawlAhead(tab, ctx, url) {
    if (!this.crawlOn() || this.stopped || !tab || tab !== this.work || (this.settings && this.settings.pageSpiderAhead === false)) return;
    const n = this.crawlNext(ctx, url);
    if (n) await this.crawlAheadId(tab, n.id, n.how, 'next');
  },

  // The step Spider just chose, when your settings let it go ahead without asking: the spider sets off now,
  // while Spider writes the step down, so act() hardly waits (6.5.2; the same walk ahead, nothing done early).
  async crawlAheadTo(tab, action) {
    if (!this.crawlOn() || this.stopped || !tab || tab !== this.work || (this.settings && this.settings.pageSpiderAhead === false)) return;
    const how = action && AHEAD_HOW[action.action];
    if (how && action.id) await this.crawlAheadId(tab, action.id, how, 'chosen');
  },

  async crawlAheadId(tab, id, how, why) {
    const b = await tab.dom('box', { id }).catch(() => null);
    if (!b || !b.ok || this.stopped) return;            // (not on the screen: the step itself scrolls to it, and the spider walks then)
    // 6.5.4: keeping pace, it walks as long as Spider will take. (Already on its way to this very thing, the plan's next
    // step that the AI now confirms: that first walk goes on, and the time counts from it.)
    const on = this.crawlAheadAt && this.crawlAheadAt.id === id && Date.now() - this.crawlAheadAt.at < GAP_MOST ? this.crawlAheadAt : null;
    const gap = on ? on.planned : this.crawlOpts().speed === 'pace' ? gapOf(why) : 0;
    if (!on) this.crawlAheadAt = { id, why, at: Date.now(), planned: gap || 0 };
    this.crawlTell('go', { x: b.x, y: b.y, how, box: { w: b.w, h: b.h }, id, ahead: true, gap }, { tab });
    this.crawlAheadN = (this.crawlAheadN || 0) + 1;
    debug('crawl', 'ahead', { n: this.crawlAheadN, how, why, gap });
  },

  // A tap on what Spider clicks: Spider clicks when the spider's leg strikes, so you see it.
  // kind: 'double' (both legs, twice) or 'right' (one leg, held down).
  async crawlTap(r, kind) {
    if (!r || !r.ok || !this.crawlOn()) return;
    const speed = this.crawlOpts().speed;
    // Keeping pace (6.5.2), Spider does not hold the click for the strike: the tap starts as Spider clicks.
    await this.crawlTell('tap', { x: r.x, y: r.y, kind: kind || 'click' }, speed === 'pace' ? {} : { wait: LIB.strikeMs(speed) + 150 });
  },

  // A key press: it stomps (and shows the key's name); Spider presses the key as its legs land.
  async crawlKey(key) {
    if (!this.crawlOn()) return;
    const speed = this.crawlOpts().speed;
    await this.crawlTell('key', { key: String(key || '') }, speed === 'pace' ? {} : { wait: LIB.strikeMs(speed) + 150 });
  },

  // Spider is about to open another page in this tab (goto, back): the spider climbs up its
  // thread first, and drops onto the new page where it was.
  async crawlClimb() {
    if (!this.crawlOn() || !this.work) return;
    const t0 = Date.now();
    const r = await this.crawlTell('climb', {}, { wait: 900 });
    if (this.crawlAt) this.crawlAt.drop = true;
    debug('crawl', 'climb', { ms: Date.now() - t0, from: r && Number.isFinite(r.x) ? { x: r.x, y: r.y } : null });
  },

  // Spider moved to a new tab: the spider leaves the old one at once; on the new
  // one it appears where it stood and carries on.
  crawlMoved(old) {
    if (!old || !this.crawlOn()) return;
    this.crawlTell('leave', { quick: true }, { tab: old });
  },

  // The developer bay's "Test walk": the spider visits a few links, buttons and boxes on
  // the page you are looking at, and taps the air above them. Nothing is clicked, typed
  // or changed, and nothing is written down. Only while Spider is idle; STOP ends it.
  async crawlTour(tabId, most) {
    most = Math.max(1, Math.min(40, Number(most) || Number(this.settings && this.settings.pageSpiderTourCount) || 4));
    if (this.busy || this.looping || this.crawling) return { ok: false, n: 0, why: 'Spider is busy: try again when it is idle.' };
    if (!this.settings || this.settings.pageSpider === false) return { ok: false, n: 0, why: 'The page spider is switched off (Settings, Look and feel).' };
    const tab = new Tab(tabId);
    this.stopped = false;
    this.crawling = true; this.crawlAt = null; this.crawlSaid = ''; this.crawlTabs = new Set();
    let n = 0, why = '';
    try {
      const obs = await tab.dom('observe', { part: 1, chars: 200, max: 80, screen: true }).catch(() => null);
      if (!obs || !obs.items) { why = 'Spider cannot work on this page (a browser page, the Web Store, or a PDF)'; return { ok: false, n, why }; }
      const shown = (await tab.crawl('inview', { ids: obs.items.filter((it) => !it.disabled).map((it) => it.id) })) || [];
      const step = Math.max(1, Math.floor(shown.length / most));
      const ids = shown.filter((id, i) => i % step === 0).slice(0, most);
      const speed = this.crawlOpts().speed;
      await this.crawlTell('look', {}, { tab, wait: 900, as: 'browser' });
      await sleep(this.crawlCalm() ? 200 : 900);
      for (const id of ids) {
        const r = await this.crawlTell('go', { id, how: 'click' }, { tab, wait: LIB.longestWalk(speed) + 400, as: 'browser' });
        if (!r) break;
        await this.crawlTell('tap', { id }, { tab, wait: LIB.strikeMs(speed) + 150, as: 'browser' });
        n++;
        await sleep(450);
        this.check();
      }
      this.crawlTell('state', {}, { tab, as: n ? 'done' : 'idle' });
      if (!ids.length) why = 'no link, button or box is on the screen there';
      return { ok: n > 0, n, why };
    } catch (e) {
      if (!(e instanceof StopError)) throw e;
      this.crawlTell('leave', { quick: true }, { tab });
      return { ok: false, n, why: 'stopped' };
    } finally {
      this.crawling = false;
    }
  },
};
