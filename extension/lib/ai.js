// ai.js -- talking to web AIs (ChatGPT, Claude, Gemini, Copilot, Perplexity,
// DeepSeek, Grok, Mistral, or any site described in adapters.json) in YOUR
// browser, with YOUR logins. No API keys. No second profile.
//
// Send rules carried over from the Python Spider (Hub P0 SP-AI-SEND):
//   - every send gets a fingerprint written to silk BEFORE Enter is pressed
//   - an unanswered fingerprint blocks resending that exact text to that AI
//     until you clear it -- no blind resends
//   - the answer must be NEW (one more answer bubble than before, or new text
//     after our message), so an older reply can't be mistaken for this one
//   - a timeout gives AMBIGUOUS with the partial text, never a silent retry

import { Tab } from './tab.js';
import { sleep, norm, sha256hex, clean } from './util.js';
import { debug } from './debug.js';
import { newLines, sawPick, sawWhole } from './saw.js';

// Brains that are not websites (6.0): an AI program on this PC (lib/local-ai.js), and
// Spider's own brain (lib/instinct.js), which needs no AI at all. They are listed with
// the AI websites, so every place that offers a choice of AI offers them too.
export const BUILT_IN_BRAINS = {
  local: { label: 'Local AI (on this PC)', builtin: 'local' },
  spider: { label: 'Spider\'s own brain (no AI)', builtin: 'spider' },
};

// The brains a picker offers (6.0): the website AIs you ticked, then the ones built into Spider.
// Spider's own brain only does plain steps, so it can plan a task ('plan') but cannot answer in
// words (it is not offered to compare answers or to be asked a question).
export function brainChoices(adapters, ais, role) {
  const a = adapters || {};
  const web = (ais || []).filter((n) => a[n] && !a[n].builtin);
  const built = Object.keys(BUILT_IN_BRAINS).filter((n) => a[n] && a[n].builtin && (role === 'plan' || a[n].builtin !== 'spider'));
  return { web, built };
}

export async function loadAdapters(override) {
  const base = await (await fetch(chrome.runtime.getURL('adapters.json'))).json();
  delete base._readme;
  for (const [k, v] of Object.entries(BUILT_IN_BRAINS)) if (!base[k]) base[k] = Object.assign({}, v);
  if (override && typeof override === 'object') Object.assign(base, override);
  return base;
}

// Notices that sit over a chat page. HARMLESS ones Spider may close by itself
// (they only hide a tip or an offer). AGREEING ones it never clicks for you:
// they may accept terms or a change, so Spider stops and asks you instead.
export const HARMLESS_NOTICES = ['Got it', 'OK, got it', 'Okay, got it', 'Dismiss', 'Not now', 'Maybe later', 'No thanks', 'No, thanks', 'Skip for now'];
export const AGREEING_NOTICES = ['I acknowledge', 'Acknowledge', 'I agree', 'Agree', 'Accept', 'Accept all', 'I understand'];
// No sign of an answer at all (no text, no "still writing") after this long: give up early.
export const NO_START_MS = 30000;

// Why a message did not go, in plain words, from the page's sendState.
export function whyUnsent(st, label) {
  if (!st) return 'the page did not answer';
  const out = [];
  if (!st.input) out.push(`${label}'s chat box disappeared`);
  if (!st.send) out.push(`Spider could not find ${label}'s send button`);
  else if (st.send.disabled) out.push('its send button stayed greyed out');
  else if (st.send.covered) out.push(`something covers its send button ("${st.send.covered}")`);
  if (st.dialog) out.push(`a pop-up is open: "${st.dialog.slice(0, 120)}"`);
  if (st.input && !st.focused) out.push('the chat box was not focused');
  if (st.input && st.text) out.push('the message is still in the box');
  return out.join('; ') || 'no reason showed on the page';
}

export async function fingerprint(ai, prompt) {
  return (await sha256hex(ai + '\n' + prompt)).slice(0, 16);
}

function tailAfter(body, prompt, chrome) {
  body = norm(body);
  prompt = norm(prompt);
  const probe = prompt.length > 60 ? prompt.slice(-60) : prompt;
  const i = body.lastIndexOf(probe);
  if (i < 0) return '';
  let tail = body.slice(i + probe.length).trim();
  let changed = true;
  while (changed && tail) {
    changed = false;
    for (const c of chrome) {
      if (c.length < tail.length && tail.endsWith(c)) { tail = tail.slice(0, -c.length).trim(); changed = true; }
      else if (c.length < tail.length && tail.startsWith(c)) { tail = tail.slice(c.length).trim(); changed = true; }
    }
  }
  return tail;
}

// Reading a chat whose page layout Spider doesn't know: every message ends with
// a unique tag, and the reply is whatever appears after that tag. Short page
// furniture lines (Copy, Regenerate...) are trimmed off the ends.
function tailsAfterTag(body, tag) {
  const out = [];
  for (let i = body.indexOf(tag); i >= 0; i = body.indexOf(tag, i + tag.length)) out.push(body.slice(i + tag.length));
  return out;
}

function trimTail(tail, chrome) {
  const lines = tail.split('\n').map(norm).filter(Boolean);
  while (lines.length && lines[lines.length - 1].length <= 25 && chrome.has(lines[lines.length - 1])) lines.pop();
  while (lines.length && lines[0].length <= 25 && chrome.has(lines[0])) lines.shift();
  return lines.join('\n');
}

export class AIChat {
  // env: { silk, check(), host(): Promise<{win, tab, created}>,
  //        timeout, stable, loginWait, poll }
  constructor(name, adapter, env) {
    this.name = name;
    this.ad = adapter;
    this.env = env;
    this.tab = null;
  }

  label() { return this.ad.label || this.name; }

  // Use Spider's ONE brain tab (made once, reused for every task and every AI)
  // and start a fresh conversation in it.
  async open() {
    const host = await this.env.host();
    this.created = host.created;
    this.tab = new Tab(host.tab);
    await this.tab.navigate(this.ad.url, 40000);
    return this.ready();
  }

  // Is the chat box there? (If not, you probably need to log in.)
  // A chat page that has just opened may draw its chat box a moment before the box works.
  // Without the quick check: always wait 0.8 s once the box shows. With it (Settings, Limits and speed:
  // "Quick page check"): go on once the page has been still for 0.3 s, at most 0.8 s, and not at
  // all on a page Spider has already been using for a while.
  async ready(wait) {
    const end = Date.now() + (wait == null ? this.env.loginWait : wait);
    let seen = 0;
    while (Date.now() < end) {
      this.env.check();
      let has = false;
      try { has = !!(await this.tab.dom('has', { sels: this.ad.input })); } catch (e) { /* loading */ }
      if (has) {
        if (this.env.quickPage === false) { await sleep(800); return true; }
        if (!seen) seen = Date.now();
        const q = await this.tab.dom('quiet', {}, { retry: false }).catch(() => null);
        const shown = Date.now() - seen;
        if (shown >= 800 || (q && q.rs === 'complete' && (q.watched >= 1500 || (q.still >= 300 && shown >= 150)))) return true;
        await sleep(80);
        continue;
      }
      seen = 0;
      await sleep(this.env.quickPage === false ? 500 : 200);
    }
    return false;
  }

  // Has the message gone into the chat box? Both its start and its end must be there (a long
  // message can take a moment), or `ms` has passed; returns what the box holds.
  async typedIn(sIn, head, tail, ms) {
    const end = Date.now() + ms;
    for (;;) {
      const typed = norm(await this.tab.dom('inputText', { sels: sIn }));
      if ((typed.includes(head) && typed.includes(tail)) || Date.now() >= end) return typed;
      await sleep(this.env.quickPage === false ? ms : 40);
    }
  }

  async reload() {
    await this.tab.navigate(this.ad.url, 40000);
    return this.ready();
  }

  async show() { if (this.tab) await this.tab.front(); }

  // Done with this AI for now: let go of the tab, but KEEP it (and its window)
  // for next time.
  async release() { if (this.tab) await this.tab.detach(); }

  async close() { return this.release(); }

  // Attach a picture to the message being written: through the page's own
  // upload box when the helper has saved it as a file, else like Ctrl+V.
  // Returns how it went in ('file', 'paste') or '' when the page did not take it.
  async attach(img) {
    const tab = this.tab, sIn = this.ad.input;
    if (!(await this.ready(5000))) return '';
    const before = (await tab.dom('attachments', { sels: sIn })) || 0;
    let how = '';
    if (img.path) {
      try {
        const doc = await tab.send('DOM.getDocument', { depth: 0 });
        for (const sel of (this.ad.upload || []).concat(['input[type=file][accept*="image"]', 'input[type=file]'])) {
          const q = await tab.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: sel }).catch(() => null);
          if (q && q.nodeId) { await tab.send('DOM.setFileInputFiles', { files: [img.path], nodeId: q.nodeId }); how = 'file'; break; }
        }
      } catch (e) { how = ''; }
    }
    if (!how && img.b64 && (await tab.dom('pasteImage', { sels: sIn, b64: img.b64, mime: img.mime, name: img.name }))) how = 'paste';
    if (!how) return '';
    for (const end = Date.now() + 20000; Date.now() < end;) {          // wait until the page shows it
      this.env.check();
      if (((await tab.dom('attachments', { sels: sIn })) || 0) > before) { await sleep(1500); return how; }
      await sleep(400);
    }
    return '';
  }

  async send(prompt, opts = {}) {
    const { silk, check } = this.env;
    const ad = this.ad, tab = this.tab;
    const T = { start: Date.now() };                    // timings for the Debug page (Detailed log level)
    const original = prompt;
    let pic = '';
    if (opts.image) {
      pic = await this.attach(opts.image);
      prompt += pic ? '\n(Screenshot attached.)' : '\n(Spider tried to attach a screenshot, but this chat page did not take it. Carry on with the text.)';
    }
    const tag = ad.marker ? 'SPIDER-' + Math.random().toString(36).slice(2, 8).toUpperCase() : null;
    if (tag) prompt = prompt + '\n' + tag;
    const stableMs = ad.stable_ms || this.env.stable;
    const timeoutMs = ad.timeout_s ? ad.timeout_s * 1000 : this.env.timeout;
    const fp = await fingerprint(this.name, prompt);
    if (silk.pending.has(fp)) {
      if (this.env.resend !== 'auto') {
        return { status: 'BLOCKED', fp, error: `this exact message was sent to ${this.label()} before with no answer recorded` };
      }
      await silk.append('AUTO', 'DECISION', `RESEND fp=${fp} ai=${this.name} (Keeper's setting resendUnanswered=auto)`);
    }
    if (!(await this.ready(5000))) return { status: 'NEEDS_LOGIN', fp, error: `no chat box on ${ad.url}` };
    const sIn = ad.input, sSend = ad.send || [], sAns = ad.answer || [], sBusy = ad.busy || [];
    const n0 = (await tab.dom('count', { sels: sAns })) || 0;
    // A "Stop" button that is already there before we send is not about our answer
    // (some pages always show one): then only the answer text itself counts.
    const busy0 = !!(await tab.dom('busy', { sels: sBusy }).catch(() => false));
    const isBusy = async () => (busy0 ? false : !!(await tab.dom('busy', { sels: sBusy })));
    const body0 = String((await tab.dom('body')) || '');
    const chromeLines = [...new Set(body0.split('\n').map(norm).filter((l) => l.length >= 2))]
      .sort((x, y) => y.length - x.length);
    const chromeSet = new Set(chromeLines);
    // 6.5.5 Settings, AI brain: "When the reader sees nothing" (say: say so, with a picture; use: take the text the page
    // shows where the reader does not look, when it reads as a whole answer; off: wait as before). Note now what
    // those places show, so that only what comes after this message counts (lib/saw.js).
    const deep = this.env.readerMissed !== 'off';
    const useDeep = this.env.readerMissed === 'use';
    if (deep) await tab.dom('deepMark', {}).catch(() => null);
    T.looked = Date.now();
    // 1. type (nothing has left the PC yet)
    await tab.dom('focusInput', { sels: sIn });
    let typed = '';
    const head = norm(prompt).slice(0, 30), tail = norm(prompt).slice(-30);
    try {
      await tab.insertText(prompt);
      typed = await this.typedIn(sIn, head, tail, 400);
    } catch (e) { typed = ''; }
    if (!typed.includes(head)) {
      await tab.dom('focusInput', { sels: sIn });
      await tab.dom('setField', { sels: sIn, text: prompt });
      typed = await this.typedIn(sIn, head, tail, 400);
      if (!typed.includes(head)) return { status: 'FAIL', fp, error: `could not type into ${this.label()} (nothing was sent)` };
    }
    // 2. record intent, then send. Modern React/ProseMirror boxes sometimes need a
    //    moment to enable Send after typing, so wait briefly before falling back to Enter.
    await silk.append('SPIDER', 'INTENT', `SEND fp=${fp} ai=${this.name} chars=${prompt.length}${pic ? ' picture=' + pic : ''}`);
    const t0 = Date.now();
    T.typed = t0;
    let sentBy = 'enter';
    if (ad.send_with !== 'enter') {
      let clicked = await tab.dom('clickSend', { sels: sSend });
      if (!clicked && sSend.length) {
        for (const end = Date.now() + 2500; Date.now() < end && !clicked;) {
          check();
          await sleep(this.env.quickPage === false ? 250 : 100);
          clicked = await tab.dom('clickSend', { sels: sSend });
        }
      }
      if (clicked) sentBy = 'button';
      else await tab.key('Enter');
    } else {
      await tab.key('Enter');
    }
    // 3. confirm the send really happened. If the message is still sitting in
    //    the box, try the other ways a person would: close a harmless notice,
    //    a real mouse click on Send, Enter at the end, then Ctrl+Enter.
    //    (Only while the text is still in the box, so nothing is sent twice.)
    const sentYet = async (ms) => {
      for (const end = Date.now() + ms; Date.now() < end;) {
        check();
        if (((await tab.dom('count', { sels: sAns })) || 0) > n0 || (await isBusy()) ||
            !norm((await tab.dom('inputText', { sels: sIn })) || '').includes(head)) return true;
        await sleep(this.env.quickPage === false ? 500 : 150);
      }
      return false;
    };
    const tries = [sentBy], notes = [];
    let confirmed = await sentYet(8000);
    T.sent = Date.now();
    if (!confirmed) {
      const closed = this.env.dismiss === false ? null                       // Settings, AI brain: close harmless pop-ups (off)
        : await tab.dom('notices', { texts: HARMLESS_NOTICES.concat(ad.dismiss || []), click: true }).catch(() => null);
      if (closed && closed.length) { notes.push(`closed a notice ("${closed.map((c) => c.button).join('", "')}")`); tries.push('closed-notice'); await sleep(800); }
      const st = await tab.dom('sendState', { sels: sSend, input: sIn }).catch(() => null);
      if (st && st.send && !st.send.disabled && norm(st.text).includes(head.slice(0, 20))) {
        await tab.click(st.send.x, st.send.y);
        tries.push('mouse');
        confirmed = await sentYet(5000);
      }
      if (!confirmed && norm((await tab.dom('inputText', { sels: sIn })) || '').includes(head)) {
        await tab.dom('caretEnd', { sels: sIn });
        await tab.key('Enter');
        tries.push('enter-at-end');
        confirmed = await sentYet(5000);
      }
      if (!confirmed && norm((await tab.dom('inputText', { sels: sIn })) || '').includes(head)) {
        await tab.dom('caretEnd', { sels: sIn });
        await tab.key('Ctrl+Enter');
        tries.push('ctrl-enter');
        confirmed = await sentYet(5000);
      }
      if (confirmed) {
        sentBy = tries[tries.length - 1];
        await silk.append('SPIDER', 'SYSTEM', `SENT fp=${fp} ai=${this.name} went on a later try (${tries.join(', ')})${notes.length ? '; ' + notes.join('; ') : ''}`);
      }
    }
    if (!confirmed) {
      const st = await tab.dom('sendState', { sels: sSend, input: sIn }).catch(() => null);
      const why = whyUnsent(st, this.label());
      const asks = await tab.dom('notices', { texts: AGREEING_NOTICES.concat(ad.agree || []), click: false }).catch(() => null);
      await silk.append('SPIDER', 'RESULT', `UNSENT fp=${fp} ai=${this.name} send did not register (tried ${tries.join(', ')}): ${why}` +
        (asks && asks.length ? `; notice "${asks[0].button}": ${asks[0].text.slice(0, 120)}` : ''));
      if (asks && asks.length && this.env.agree === 'click' && !opts.agreedOnce) {
        // Settings, Protections: "Notices on AI websites that mean agreeing: click them".
        await tab.dom('notices', { texts: AGREEING_NOTICES.concat(ad.agree || []), click: true }).catch(() => null);
        await silk.append('AUTO', 'DECISION', `NOTICE ai=${this.name} clicked "${clean(asks[0].button, 40)}" (Keeper's setting agreeNotices=click)`);
        await sleep(800);
        return this.send(original, Object.assign({}, opts, { agreedOnce: true }));
      }
      if (asks && asks.length) {
        return { status: 'NEEDS_YOU', fp, notice: asks[0], why,
          error: `${this.label()} shows a notice that needs your click ("${asks[0].button}"): ${asks[0].text.slice(0, 160)}` };
      }
      return { status: 'FAIL', fp, why, error: `${this.label()} did not accept the message (${why}; nothing was sent)` };
    }
    // 4. wait for a NEW, finished answer
    let last = '', since = Date.now(), method = 'selector', started = false, stuckBusy = false, quickHit = false, sawBusy = false;
    // Settings, AI brain: "Take the AI's answer the moment it is a complete step". The caller
    // says what complete means (a whole JSON action at the end); the site must be done writing.
    const quick = this.env.quick !== false && typeof opts.complete === 'function';
    // A "still writing" signal that never goes away (a Stop button that is not the
    // answer's) must not hold Spider for the whole wait: an answer that has not
    // changed for this long is finished.
    const stuckMs = this.env.stuck || 45000;                                  // Settings, Advanced
    const stableNeed = busy0 ? Math.max(stableMs, 8000) : stableMs;   // no busy signal to trust: wait a little longer
    // a complete step that has stopped changing; less when the site's own "still writing" sign
    // came and went (it has said it is done)
    const quickNeed = () => (busy0 ? 1500 : (sawBusy ? 120 : 300));
    const tail0 = tailAfter((await tab.dom('body')) || '', prompt, chromeLines);
    let peekAt = 0, peekText = '', peekSince = 0, lastBusy = 0;      // 6.5.5: looking where the reader does not
    for (;;) {
      check();
      const busy = await isBusy();
      if (busy) { sawBusy = true; lastBusy = Date.now(); }
      let text;
      if (tag) {
        const tails = tailsAfterTag(String((await tab.dom('body')) || ''), tag).map((t) => trimTail(t, chromeSet));
        text = (ad.pick ? tails.find((t) => new RegExp(ad.pick, 'i').test(t)) : null) || tails[tails.length - 1] || '';
        method = 'tag';
      } else if (((await tab.dom('count', { sels: sAns })) || 0) > n0) {
        text = (await tab.dom('last', { sels: sAns })) || '';
        method = 'selector';
      } else {
        text = tailAfter((await tab.dom('body')) || '', prompt, chromeLines);
        method = 'page-text';
        if (text === tail0) text = '';
      }
      if (text !== last) { last = text; since = Date.now(); }
      else if (quick && text && !busy && Date.now() - since >= quickNeed() && opts.complete(text)) { quickHit = true; break; }
      else if (text && !busy && Date.now() - since >= stableNeed) break;
      else if (text && busy && Date.now() - since >= stuckMs) { stuckBusy = true; break; }
      if (busy || text) started = true;
      // 6.5.5: the reader still sees nothing, but the site has stopped writing (its "still writing" sign came and went),
      // or Spider may take an answer from where the reader does not look ("Use it"): look there now and then. The same
      // new text for a moment is what the AI wrote. Without the site's own "done", only a whole answer ends the wait
      // early, so a slow thinker's "Thinking..." is never taken for its answer, nor cut off.
      if (deep && !text && !busy && Date.now() - peekAt >= (useDeep ? (sawBusy ? 500 : 1000) : 2000) &&
          (sawBusy ? Date.now() - lastBusy >= (useDeep ? 500 : 1500) : useDeep && Date.now() - t0 >= 3000)) {
        peekAt = Date.now();
        const seen = await this.lookDeeper(prompt, body0);
        if (!seen.text || seen.text !== peekText) { peekText = seen.text; peekSince = Date.now(); }
        else {
          // a whole step the site has said it finished is taken as soon as it holds still (as the quick finish does);
          // anything else must hold still for the stable time
          const whole = useDeep && sawWhole(seen.text, opts.complete);
          const need = whole && typeof opts.complete === 'function' ? (sawBusy ? 400 : 900) : Math.max(stableNeed, 2000);
          if (Date.now() - peekSince >= need && (whole || sawBusy)) {
            return this.sawNothing(fp, seen, opts, t0, { method, sentBy, notes }, sawBusy ? `the site stopped writing ${Math.round((Date.now() - lastBusy) / 1000)}s ago`
              : `a whole answer held still ${Math.round((Date.now() - peekSince) / 100) / 10}s`);
          }
        }
      }
      if (!started && Date.now() - t0 > Math.min(timeoutMs, this.env.noStart || NO_START_MS)) {   // Settings, AI brain
        const secs = Math.round((Date.now() - t0) / 1000);
        await silk.append('SPIDER', 'RESULT', `AMBIGUOUS fp=${fp} ai=${this.name} no answer started in ${secs}s; not resent`);
        const out = { status: 'AMBIGUOUS', fp, text: '', method, error: `${this.label()} did not start answering in ${secs}s` };
        return deep ? this.sawNothing(fp, await this.lookDeeper(prompt, body0), opts, t0, { method, sentBy, notes }, `no answer started in ${secs}s`, out) : out;
      }
      if (Date.now() - t0 > timeoutMs) {
        await silk.append('SPIDER', 'RESULT', `AMBIGUOUS fp=${fp} ai=${this.name} timeout after ${Math.round(timeoutMs / 1000)}s, partial ${last.length} chars; not resent`);
        const out = { status: 'AMBIGUOUS', fp, text: last, method, error: `${this.label()} took too long` };
        return deep && !last ? this.sawNothing(fp, await this.lookDeeper(prompt, body0), opts, t0, { method, sentBy, notes }, `no text in ${Math.round(timeoutMs / 1000)}s`, out) : out;
      }
      // look more often once the answer is coming, or all along with the quick check on
      await sleep(quick && (started || this.env.quickPage !== false) ? Math.min(this.env.poll, quick && started && sawBusy ? 150 : 250) : this.env.poll);
    }
    T.answered = Date.now();
    debug('ai', 'timing', { ai: this.name, look: T.looked - T.start, type: T.typed - T.looked, send: T.sent - T.typed,
      answer: T.answered - T.sent, total: T.answered - T.start, quick: quickHit, chars: prompt.length });
    const sha = (await sha256hex(last)).slice(0, 16);
    const secs = Math.round((Date.now() - t0) / 1000);
    await silk.append('SPIDER', 'RESULT', `GOT fp=${fp} ai=${this.name} chars=${last.length} sha=${sha} secs=${secs} via=${method}${quickHit ? ' quick' : ''}` +
      (stuckBusy ? ' busy-signal-never-cleared' : '') + (busy0 ? ' busy-signal-ignored' : '') + (tries.length > 1 ? ` sent-by=${sentBy}` : ''));
    return { status: 'OK', fp, text: last, method, sentBy, secs, stuckBusy, notes };
  }

  // 6.5.5: what the page shows now that it did not show before this message: where the reader does not look (shadow
  // roots, frames: lib/dom.js deepNew) and on the page itself; Spider's own message shown back is not counted.
  async lookDeeper(prompt, body0) {
    const d = await this.tab.dom('deepNew', { most: 60000 }).catch(() => null);
    const body = String((await this.tab.dom('body').catch(() => '')) || '');
    return sawPick(d, newLines(body0, body), prompt);
  }

  // 6.5.5: a picture of the AI's page as it is now (kept in the panel only; never saved or sent anywhere).
  async picture() {
    try {
      const shot = await Promise.race([this.tab.send('Page.captureScreenshot', { format: 'jpeg', quality: 60 }), sleep(4000).then(() => null)]);
      return shot && shot.data ? { b64: shot.data, mime: 'image/jpeg' } : null;
    } catch (e) { return null; }
  }

  // 6.5.5: the reader saw nothing. Take the picture, say in the ledger how much the page shows where the reader does
  // not look (never the text itself), and either take that text as the answer ("Use it", when it reads as a whole
  // answer) or end as before: AMBIGUOUS, not sent again, with what was seen for the log, the board and the picture.
  // `out`: the result the wait already wrote in the ledger (no answer started, or no text by the longest wait).
  async sawNothing(fp, seen, opts, t0, how, why, out = null) {
    const { method, sentBy, notes } = how;
    const { silk } = this.env;
    const secs = Math.round((Date.now() - t0) / 1000);
    const pic = await this.picture();
    const use = this.env.readerMissed === 'use';
    const saw = { chars: seen.chars, where: seen.where, snip: seen.text.slice(0, 400), places: seen.places, closed: seen.closed, other: seen.other,
      pic, why, use: this.env.readerMissed || 'say', used: false };
    if (use && sawWhole(seen.text, opts.complete)) {
      saw.used = true;
      const sha = (await sha256hex(seen.text)).slice(0, 16);
      await silk.append('SPIDER', 'RESULT', `GOT fp=${fp} ai=${this.name} chars=${seen.text.length} sha=${sha} secs=${secs} via=deep-${seen.where}` +
        ` (the reader saw nothing: ${why}; Keeper's setting readerMissed=use)`);
      return { status: 'OK', fp, text: seen.text, method: 'deep-' + seen.where, sentBy, secs, saw, notes };
    }
    const at = { shadow: ' in a shadow root', frame: ' in a frame', page: ' on the page, away from the message' }[seen.where] || '';
    await silk.append('SPIDER', 'SYSTEM', `SAW fp=${fp} ai=${this.name} reader saw nothing (${why}): the page shows ${seen.chars} new chars${at}` +
      `${seen.places > 1 ? ` (new text in ${seen.places} places)` : ''}${seen.other ? `; ${seen.other} frame(s) from another site` : ''}; picture=${pic ? 'yes' : 'no'}`);
    if (out) return Object.assign(out, { saw });
    await silk.append('SPIDER', 'RESULT', `AMBIGUOUS fp=${fp} ai=${this.name} reader saw nothing ${secs}s after sending, ${why}; not resent`);
    return { status: 'AMBIGUOUS', fp, text: '', method, saw,
      error: seen.chars ? `${this.label()} answered where Spider's reader does not look (${seen.chars} characters ${seen.where === 'frame' ? 'in a frame' : seen.where === 'page' ? 'away from the message' : 'in a shadow root'})`
        : `${this.label()} stopped writing, but Spider's reader saw no answer` };
  }

  // Look without sending anything: which parts of the page does Spider see?
  async doctor() {
    const out = {};
    for (const k of ['input', 'send', 'answer', 'busy']) out[k] = await this.tab.dom('matches', { sels: this.ad[k] || [] });
    return out;
  }
}
