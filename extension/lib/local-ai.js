// local-ai.js -- an AI program on this PC as Spider's brain (6.0): Ollama, LM Studio,
// llama.cpp's server, or anything that speaks the OpenAI chat API. No website, no login
// and no window: Spider talks to it directly. As Spider ships it only talks to an address
// on this PC (Settings, AI brain), so nothing it sends leaves the PC; "Local AI may be on
// another computer" lifts that, after you type YES.
//
// To the rest of Spider it is one more chat (the same methods as AIChat in ai.js): open()
// starts a new conversation, send() adds a message and waits for the whole answer. Every
// send is written to the ledger first, with the same fingerprint a website send gets, so
// a message that got no answer is never sent again by itself.
//
// Ollama: the address is like http://127.0.0.1:11434 (its own API). Ollama only answers
// browser extensions it is told to: start it with OLLAMA_ORIGINS=chrome-extension://*
// (Spider says so when Ollama refuses it). OpenAI-style servers: the address is like
// http://127.0.0.1:1234/v1 (LM Studio) or http://127.0.0.1:8080/v1 (llama.cpp).

import { sha256hex, clean } from './util.js';
import { fingerprint } from './ai.js';
import { debug } from './debug.js';

const ON_THIS_PC = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\]|::1|[\w-]+\.localhost)$/i;

// Where the local AI is, and whether Spider may talk to it. Pure: tests call it.
export function localTarget(st) {
  st = st || {};
  const raw = String(st.localBrainUrl || 'http://127.0.0.1:11434').trim().replace(/\/+$/, '');
  let u;
  try { u = new URL(raw); } catch (e) { return { ok: false, why: `"${clean(raw, 80)}" is not a web address` }; }
  if (!/^https?:$/.test(u.protocol)) return { ok: false, why: 'the local AI\'s address must start with http:// or https://' };
  if (u.username || u.password) return { ok: false, why: 'the local AI\'s address may not hold a name or password' };
  const local = ON_THIS_PC.test(u.hostname);
  if (!local && st.localBrainRemote !== true) {
    return { ok: false, local, why: `${u.host} is not this PC, and Settings, AI brain keeps the local AI on this PC (switch on "Local AI may be on another computer" to use it)` };
  }
  const kind = st.localBrainKind === 'openai' ? 'openai' : 'ollama';
  const model = String(st.localBrainModel || '').trim() || (kind === 'ollama' ? 'llama3.1' : 'local-model');
  const base = (u.origin + u.pathname).replace(/\/+$/, '');
  const v1 = /\/v1$/.test(base) ? base : base + '/v1';
  return {
    ok: true, local, kind, model, host: u.host,
    chat: kind === 'ollama' ? base + '/api/chat' : v1 + '/chat/completions',
    list: kind === 'ollama' ? base + '/api/tags' : v1 + '/models',
  };
}

async function fetchFor(url, init, ms, check) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  const tick = check ? setInterval(() => { try { check(); } catch (e) { ac.abort(); } }, 250) : 0;
  try { return await fetch(url, Object.assign({ signal: ac.signal, cache: 'no-store', credentials: 'omit' }, init || {})); }
  finally { clearTimeout(timer); if (tick) clearInterval(tick); }
}

export class LocalChat {
  // env: as for AIChat (silk, check, timeout, resend, ...); settings: Spider's settings (read live)
  constructor(name, adapter, env, settings) {
    this.name = name;
    this.ad = adapter || {};
    this.env = env;
    this.settings = settings || {};
    this.messages = [];
    this.created = false;
    this.why = '';
  }

  label() {
    const t = localTarget(this.settings);
    return `${this.ad.label || 'Local AI'}${t.ok ? ` (${t.model})` : ''}`;
  }

  // A new conversation; true when the local AI answers and has the model.
  async open() { this.messages = []; return this.ready(); }

  async ready(wait) {
    const t = localTarget(this.settings);
    if (!t.ok) { this.why = t.why; return false; }
    let r;
    try { r = await fetchFor(t.list, { method: 'GET' }, Math.max(1500, Math.min(10000, wait == null ? 8000 : wait))); }
    catch (e) { this.why = `nothing answers at ${t.host} (is the local AI running?)`; return false; }
    if (!r.ok) {
      this.why = `${t.host} answered ${r.status}` + (r.status === 403 && t.kind === 'ollama'
        ? ' - Ollama refuses browser extensions it was not told about: start it with OLLAMA_ORIGINS=chrome-extension://*' : '');
      return false;
    }
    const j = await r.json().catch(() => null);
    const names = t.kind === 'ollama' ? ((j && j.models) || []).map((m) => m.name || m.model || '') : ((j && j.data) || []).map((m) => m.id || '');
    this.models = names.filter(Boolean);
    if (this.models.length && !this.models.some((n) => n === t.model || n.split(':')[0] === t.model.split(':')[0])) {
      this.why = `it has no model called "${t.model}" (it has ${this.models.slice(0, 6).join(', ')})`;
      return false;
    }
    this.why = '';
    return true;
  }

  async reload() { return this.ready(); }
  async show() { /* it has no window to show */ }
  async release() { /* nothing to let go of */ }
  async close() { this.messages = []; }
  async attach() { return ''; }

  async send(prompt, opts = {}) {
    const { silk } = this.env;
    const t = localTarget(this.settings);
    const fp = await fingerprint(this.name, prompt);
    if (!t.ok) return { status: 'FAIL', fp, error: t.why };
    if (silk.pending.has(fp)) {
      if (this.env.resend !== 'auto') return { status: 'BLOCKED', fp, error: `this exact message was sent to ${this.label()} before with no answer recorded` };
      await silk.append('AUTO', 'DECISION', `RESEND fp=${fp} ai=${this.name} (Keeper's setting resendUnanswered=auto)`);
    }
    const img = opts.image && opts.image.b64 && this.settings.localBrainImages === true ? opts.image : null;
    const text = prompt + (opts.image && !img ? '\n(Spider did not send the screenshot: pictures for the local AI are off in Settings. Carry on with the text.)' : '');
    let user;
    if (t.kind === 'ollama') user = Object.assign({ role: 'user', content: text }, img ? { images: [img.b64] } : {});
    else user = { role: 'user', content: img ? [{ type: 'text', text }, { type: 'image_url', image_url: { url: `data:${img.mime || 'image/jpeg'};base64,${img.b64}` } }] : text };
    const messages = this.messages.concat([user]);
    const body = t.kind === 'ollama'
      ? { model: t.model, messages, stream: false, options: { temperature: 0.2 } }
      : { model: t.model, messages, stream: false, temperature: 0.2 };
    await silk.append('SPIDER', 'INTENT', `SEND fp=${fp} ai=${this.name} chars=${prompt.length}${img ? ' picture=inline' : ''} to=${t.local ? 'this-pc' : t.host}`);
    const t0 = Date.now();
    let r, j;
    try {
      r = await fetchFor(t.chat, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, this.env.timeout || 240000, this.env.check);
      j = await r.json().catch(() => null);
    } catch (e) {
      const secs = Math.round((Date.now() - t0) / 1000);
      this.env.check();                                   // STOP: stop now
      await silk.append('SPIDER', 'RESULT', `AMBIGUOUS fp=${fp} ai=${this.name} no answer after ${secs}s (${e && e.name === 'AbortError' ? 'timed out' : 'not reachable'}); not resent`);
      return { status: 'AMBIGUOUS', fp, text: '', method: 'local', error: `${this.label()} did not answer in ${secs}s` };
    }
    if (!r.ok || !j) {
      await silk.append('SPIDER', 'RESULT', `UNSENT fp=${fp} ai=${this.name} the local AI answered ${r.status}`);
      return { status: 'FAIL', fp, error: `${this.label()} answered ${r.status}${r.status === 403 ? ' (see Settings, AI brain: Local AI)' : ''}` };
    }
    const out = t.kind === 'ollama' ? String((j.message && j.message.content) || '') : String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '');
    if (!out.trim()) {
      await silk.append('SPIDER', 'RESULT', `AMBIGUOUS fp=${fp} ai=${this.name} an empty answer; not resent`);
      return { status: 'AMBIGUOUS', fp, text: '', method: 'local', error: `${this.label()} gave an empty answer` };
    }
    // the conversation goes on with the text only (a picture goes with one message)
    this.messages = messages.slice(0, -1).concat([{ role: 'user', content: text }, { role: 'assistant', content: out }]).slice(-40);
    const secs = Math.round((Date.now() - t0) / 1000);
    const sha = (await sha256hex(out)).slice(0, 16);
    await silk.append('SPIDER', 'RESULT', `GOT fp=${fp} ai=${this.name} chars=${out.length} sha=${sha} secs=${secs} via=local`);
    debug('ai', 'timing', { ai: this.name, answer: Date.now() - t0, total: Date.now() - t0, chars: prompt.length, local: true });
    return { status: 'OK', fp, text: out, method: 'local', sentBy: 'local', secs, notes: [] };
  }

  async doctor() { return { local: localTarget(this.settings), models: this.models || [] }; }
}
