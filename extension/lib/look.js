// look.js -- the owner's "Look and feel" settings (theme, text size, reduce motion)
// on every Spider page, kept in step when they change anywhere. Canvas pages ask
// palette() for colours, so SPHERE and MILLENNIUM follow the light theme too.
// The panel and the Settings page keep applying their own look; this module is
// for the pages that never did (SPHERE, MILLENNIUM, LEGO, Python, welcome).

const listeners = new Set();
let current = { theme: 'dark', textSize: 100, reduceMotion: false };
let started = false;
let pageCalm = false;          // a page's own Calm button (SPHERE), on top of the setting

export function lookOf(settings) {
  const s = settings || {};
  return {
    theme: s.theme === 'light' ? 'light' : 'dark',
    textSize: Math.max(80, Math.min(160, Number(s.textSize) || 100)),
    reduceMotion: s.reduceMotion === true,
  };
}

export function apply(look, doc = document) {
  current = lookOf(look);
  const b = doc.body;
  if (b) {
    b.classList.toggle('light', current.theme === 'light');
    b.classList.toggle('calm', calm());
  }
  doc.documentElement.style.setProperty('--scale', String(current.textSize / 100));
  for (const f of listeners) { try { f(current); } catch (e) { /* a listener's own problem */ } }
  return current;
}

export function prefersCalm() {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
}

export function calm() { return current.reduceMotion || prefersCalm() || pageCalm; }
export function setPageCalm(on, doc = document) {
  pageCalm = !!on;
  if (doc.body) doc.body.classList.toggle('calm', calm());
  return calm();
}
export function look() { return Object.assign({}, current); }
export function onLook(f) { listeners.add(f); return () => listeners.delete(f); }

// Colours for canvas drawing, read from theme.css so both themes stay one system.
export function palette(el) {
  const cs = getComputedStyle(el || document.body);
  const v = (name, fallback) => (cs.getPropertyValue(name) || '').trim() || fallback;
  return {
    light: typeof document !== 'undefined' && document.body ? document.body.classList.contains('light') : current.theme === 'light',
    bg: v('--cf-bg-0', '#05070f'), surface: v('--cf-surface-1', '#101935'), ink: v('--cf-ink', '#eef3ff'), ink2: v('--cf-ink-2', '#93a6ce'),
    line: v('--cf-line', 'rgba(120,160,255,.2)'), blue: v('--cf-blue', '#4dabf7'), violet: v('--cf-violet', '#9775fa'), gold: v('--cf-gold', '#ffd43b'),
    cyan: v('--cf-cyan', '#3bc9db'), teal: v('--cf-teal', '#20c997'), amber: v('--cf-amber', '#ffa94d'), orchid: v('--cf-orchid', '#e599f7'),
    green: v('--cf-green', '#51cf66'), yellow: v('--cf-yellow', '#fcc419'), red: v('--cf-red', '#ff6b6b'), gray: v('--cf-gray', '#868e96'),
  };
}

// Read the settings once and follow every later change (any page may change them).
export async function start() {
  if (started) return current;
  started = true;
  try {
    const got = await chrome.storage.local.get('settings');
    apply(got.settings);
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local' || !ch.settings) return;
      const next = lookOf(ch.settings.newValue);
      if (next.theme !== current.theme || next.textSize !== current.textSize || next.reduceMotion !== current.reduceMotion) apply(next);
    });
  } catch (e) { apply({}); }   // not inside the extension (a test page): the defaults
  return current;
}
