// policy.js -- what Spider may do by itself, decided only by YOUR settings.
//
// categorize() sorts each step into one kind (reading, an ordinary click,
// sending, spending money, deleting, agreeing, risky keys, Python, opening a
// program, a desktop step, a Clicker run, or a secret). decide() then looks up
// what you chose for that kind in Settings ("Asking you first"):
//   run      - go ahead
//   ask      - wait for your click (secs: a countdown that goes ahead by itself)
//   refuse   - do not do it, say why
// Nothing here is fixed: every answer comes from a setting you can see and change.

import { AUTO, SECRET, CARD } from './brain.js';

const MONEY = /\b(pay|buy|purchase|order|checkout|check out|book|reserve|subscribe|donate|transfer|withdraw)\b/i;
const DELETE = /\b(delete|remove|erase|cancel|unsubscribe)\b/i;
const SEND = /\b(send|submit|post|publish|share|upload)\b/i;
const AGREE = /\b(confirm|agree|accept|sign ?up|sign ?in|log ?in|apply|save)\b/i;
const KEY_BROWSER = /enter|return|delete|\bdel\b|ctrl\+w|alt\+f4/i;
const KEY_DESKTOP = /enter|return|delete|\bdel\b|f4|ctrl\+w|alt/i;
const SEARCHY = /search|find|query|look ?up|filter/i;

// Which setting decides each kind of step.
export const SETTING_FOR = {
  read: 'approveRead', ordinary: 'approveOrdinary', plans: 'approvePlans', send: 'approveSend', money: 'approveMoney',
  delete: 'approveDelete', agree: 'approveAgree', keys: 'approveKeys', python: 'approvePython', apps: 'approveApps',
  desktop: 'approveDesktop', clickerLive: 'approveClickerLive', clickerDry: 'approveClickerDry', secret: 'secretsTyping',
};
export const KIND_WORDS = {
  read: 'reading', ordinary: 'an ordinary step', plans: 'a plan', send: 'sending or posting', money: 'spending money',
  delete: 'deleting or cancelling', agree: 'signing in, agreeing or confirming', keys: 'a risky key', python: 'running Python',
  apps: 'opening a program', desktop: 'a desktop step', clickerLive: 'a live Clicker run', clickerDry: 'a Clicker preset or practice run',
  secret: 'typing a secret',
};
const RISKY_KINDS = new Set(['send', 'money', 'delete', 'agree', 'keys', 'python', 'apps', 'clickerLive', 'secret']);
export function isRiskyKind(kind) { return RISKY_KINDS.has(kind); }

// The risky word in a button's label, most serious first.
export function riskWord(label) {
  const t = String(label || '');
  if (MONEY.test(t)) return 'money';
  if (DELETE.test(t)) return 'delete';
  if (SEND.test(t)) return 'send';
  if (AGREE.test(t)) return 'agree';
  return null;
}

// One kind for one step. el: the page item (or desktop control) it acts on.
export function categorize(action, el) {
  const a = action.action;
  if (a === 'clicker_run') return action.live ? 'clickerLive' : 'clickerDry';
  if (a === 'clicker_preset') return 'clickerDry';
  if (a === 'clicker_status' || a === 'clicker_stop') return 'read';
  if (AUTO.includes(a)) return 'read';
  if (a === 'python') return 'python';
  if (a === 'open_app') return 'apps';
  if (a === 'desktop_type') {
    if (SECRET.test(action.window || '') || CARD.test(action.text || '')) return 'secret';
    return action.enter ? 'keys' : 'desktop';
  }
  if (a === 'desktop_key') return KEY_DESKTOP.test(action.key || '') ? 'keys' : 'desktop';
  if (a === 'focus_window' || a === 'desktop_click') return 'desktop';
  if (a === 'desktop_use') {
    if (el && el.secret) return 'secret';
    if (action.do === 'set') return CARD.test(action.text || '') ? 'secret' : 'desktop';
    return riskWord(el && el.label) || 'desktop';
  }
  const label = el ? el.label : '';
  if (a === 'type') {
    if ((el && el.role === 'password') || SECRET.test(label) || CARD.test(action.text || '')) return 'secret';
    if (action.submit) {
      // Enter in a search box just searches; Enter in a message box may SEND it.
      const searchy = SEARCHY.test(label) || (el && ['searchbox', 'combobox'].includes(el.role));
      return searchy ? 'ordinary' : 'send';
    }
    return 'ordinary';
  }
  if (['click', 'double_click', 'right_click'].includes(a)) return riskWord(label) || 'ordinary';
  if (a === 'drag') return riskWord(label) || riskWord(action.toLabel) || 'ordinary';
  if (a === 'key') return KEY_BROWSER.test(action.key || '') ? 'keys' : 'ordinary';
  return 'ordinary';
}

// The 3.x words for a kind (the card's colour, older code and tests).
export function legacyClass(kind) {
  if (kind === 'read') return 'auto';
  if (kind === 'secret') return 'blocked';
  return RISKY_KINDS.has(kind) ? 'risky' : 'confirm';
}

function secsOf(s) { return Math.max(1, Math.round(Number(s.autoSecs) || 10)); }

// What to do with a step of this kind, given your settings.
// Returns { mode: 'run' | 'ask' | 'refuse', secs, canTrust, risky, setting, why }.
export function decide(kind, s, { trusted = false } = {}) {
  const setting = SETTING_FOR[kind] || 'approveOrdinary';
  const risky = RISKY_KINDS.has(kind);
  const ask = (secs, canTrust, why) => ({ mode: 'ask', secs, canTrust, risky, setting, why });
  if (s.stepMode) return ask(null, false, 'Step by step is on (Settings, Debug)');
  if (kind === 'secret') {
    const v = s.secretsTyping || 'never';
    if (v === 'auto') return { mode: 'run', secs: null, canTrust: false, risky, setting, why: 'your setting: type secrets without asking' };
    if (v === 'ask') return ask(null, false, 'your setting: ask me each time for secrets');
    return { mode: 'refuse', secs: null, canTrust: false, risky, setting, why: 'your setting: Spider does not type passwords, card numbers or codes (Settings, Protections)' };
  }
  const v = s[setting] || (kind === 'read' ? 'auto' : (risky ? 'always' : 'ask'));
  if (v === 'auto') return { mode: 'run', secs: null, canTrust: false, risky, setting, why: 'your setting: just do it' };
  if (v === 'countdown') return trusted ? { mode: 'run', secs: null, canTrust: false, risky, setting, why: 'trusted task' } : ask(secsOf(s), true, 'your setting: go ahead after the countdown');
  if (v === 'ask') return trusted ? { mode: 'run', secs: null, canTrust: false, risky, setting, why: 'trusted task' } : ask(null, true, 'your setting: ask');
  return ask(null, false, 'your setting: always ask');
}

// ---------------------------------------------------------------- websites
export function hostOf(u) {
  try { return new URL(u).host.toLowerCase().replace(/^www\./, ''); } catch (e) { return ''; }
}
// Does an address match a site from your list? "example.com" also covers
// shop.example.com and any port; "example.com:8080" only that port;
// "example.com/path" covers that path and below.
export function siteMatches(url, pattern) {
  let u;
  try { u = new URL(url); } catch (e) { return false; }
  const p = String(pattern || '').toLowerCase().replace(/^\*\./, '').replace(/^[a-z]+:\/\//, '').replace(/^www\./, '');
  if (!p) return false;
  const slash = p.indexOf('/');
  const ph = slash > 0 ? p.slice(0, slash) : p, pp = slash > 0 ? p.slice(slash) : '';
  const h = (ph.includes(':') ? u.host : u.hostname).toLowerCase().replace(/^www\./, '');
  if (!(h === ph || h.endsWith('.' + ph))) return false;
  return !pp || u.pathname.toLowerCase().startsWith(pp);
}

// May Spider act on (or go to) this address? Only web addresses are checked:
// Spider's own pages have their own switch (Protections).
export function siteAllowed(url, s) {
  if (!/^https?:\/\//i.test(String(url || ''))) return { ok: true };
  const block = (s.siteBlock || []).find((p) => siteMatches(url, p));
  if (block) return { ok: false, why: `${hostOf(url)} is on your "Never work on these sites" list (Settings, Websites)` };
  const only = s.siteOnly || [];
  if (only.length && !only.some((p) => siteMatches(url, p))) {
    return { ok: false, why: `${hostOf(url)} is not on your "Only work on these sites" list (Settings, Websites)` };
  }
  return { ok: true };
}

// May the AI follow instructions written on this page?
export function pageInstructionsOk(url, s) {
  const v = s.pageInstructions || 'never';
  if (v === 'any') return true;
  if (v === 'trusted') return (s.trustedPages || []).some((p) => siteMatches(url, p));
  return false;
}

// Is this ability switched on? (python, desktop, clicker, skills, tools, look)
const ABILITY = {
  python: 'usePython', scripts: 'usePython', files: 'usePython',
  windows: 'useDesktop', window_text: 'useDesktop', focus_window: 'useDesktop', open_app: 'useDesktop', desktop_type: 'useDesktop',
  desktop_key: 'useDesktop', desktop_click: 'useDesktop', desktop_controls: 'useDesktop', desktop_use: 'useDesktop', desktop_look: 'useDesktop',
  desktop_read: 'useDesktop',
  clicker_status: 'useClicker', clicker_preset: 'useClicker', clicker_run: 'useClicker',
  use_skill: 'useSkills', replay: 'useSkills', save_skill: 'useSkills', learn_skill: 'useSkills',
  remember_tool: 'useTools', tools: 'useTools', check_tool: 'useTools',
  look: 'useLook',
};
const ABILITY_WORDS = { usePython: 'Python', useDesktop: 'Windows desktop control', useClicker: 'the Auto Clicker', useSkills: 'Skills', useTools: 'Tool records', useLook: 'Screenshots for the AI' };
export function abilityOff(actionName, s) {
  const k = ABILITY[actionName];
  if (!k || s[k] !== false) return '';
  return `${ABILITY_WORDS[k]} is switched off in Settings (What Spider may use)`;
}
