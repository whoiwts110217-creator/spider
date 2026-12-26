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

export const Crawl = {
  // A task starts in this tab: from now on the spider follows its steps.
  crawlStart() {
    this.crawling = true;
    this.crawlAt = null;               // where it stands (screen pixels): a new page in the same task carries on from there
    this.crawlSaid = '';               // the last state it was told
  },

  // The task is over (its last state has already gone out): the spider is told nothing more.
  crawlStop() { this.crawling = false; },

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
    const res = await this.crawlTell('go', { x: r.x, y: r.y, how, box: r.w ? { w: r.w, h: r.h } : null, id: action.id },
      { wait: LIB.longestWalk(this.crawlOpts().speed) + 400 });
    const said = { n: (this.crawlSeq = (this.crawlSeq || 0) + 1), how, ms: Date.now() - t0, walked: !!(res && (res.ms || res.ahead || res.pace)), ahead: !!(res && res.ahead), pace: !!(res && res.pace), calm: !!(res && res.calm), hidden: !!(res && res.hidden), at: Date.now() };   // (6.4: n counts every walk, so a reader can find the ones since a moment even when the log of 20 is full)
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
    this.crawlTell('go', { x: b.x, y: b.y, how, box: { w: b.w, h: b.h }, id, ahead: true }, { tab });
    this.crawlAheadN = (this.crawlAheadN || 0) + 1;
    debug('crawl', 'ahead', { n: this.crawlAheadN, how, why });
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
    this.crawling = true; this.crawlAt = null; this.crawlSaid = '';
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
