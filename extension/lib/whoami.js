// whoami.js -- "Who am I" (6.6): which Spider this really is, read back from its own files rather than
// from a version label. A version badge alone proves nothing (the owner's HP once had two Spiders
// loaded, and a half-updated folder whose files were from two versions): this reads the version from
// the manifest and the file list, the extension ID and how it was loaded, checks every file Chrome loaded against the release's
// list (FILES.json, made by tools/make_files.py), and asks the helper for its version, its folder, its
// own files and which Spider copies have called it. Nothing leaves the PC; nothing is changed.

const TEXT = /\.(js|mjs|css|html|json|md|txt|py|pyw|svg|bat|sh|csv|xml)$/i;
const DAY = 86400000;

// Windows line ends read as plain ones, so a copy that git or an editor changed only in its line ends matches
export function noCR(b) {
  let n = 0;
  for (let i = 0; i < b.length - 1; i++) if (b[i] === 13 && b[i + 1] === 10) n++;
  if (!n) return b;
  const out = new Uint8Array(b.length - n);
  let j = 0;
  for (let i = 0; i < b.length; i++) { if (b[i] === 13 && b[i + 1] === 10) continue; out[j++] = b[i]; }
  return out;
}

// the first 16 hex digits of the file's SHA-256 (the same as tools/make_files.py)
export async function fingerprint(bytes, path) {
  let b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (TEXT.test(String(path || ''))) b = noCR(b);
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  return [...h.slice(0, 8)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// want: { path: fp } from the list; got: { path: fp, or null when the file could not be read }
export function compare(want, got) {
  const paths = Object.keys(want || {}).sort();
  const differ = [], missing = [];
  for (const p of paths) {
    if (!(p in (got || {})) || got[p] == null) missing.push(p);
    else if (got[p] !== want[p]) differ.push(p);
  }
  return { count: paths.length, same: paths.length - differ.length - missing.length, differ, missing };
}

// read(path) -> ArrayBuffer (or throws when the file is not there). Files are read a few at a time.
export async function checkFiles(list, read, { atOnce = 8, now = () => Date.now() } = {}) {
  const t0 = now();
  const want = (list && list.files) || {};
  const paths = Object.keys(want);
  const got = {};
  let i = 0;
  const lane = async () => {
    while (i < paths.length) {
      const p = paths[i++];
      try { got[p] = await fingerprint(await read(p), p); } catch (e) { got[p] = null; }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(atOnce, paths.length)) }, lane));
  return Object.assign(compare(want, got), { ms: now() - t0 });
}

const few = (list, n = 4) => list.length <= n ? list.join(', ') : `${list.slice(0, n).join(', ')} and ${list.length - n} more`;

// One sentence for a set of files: "102 of 102 match 6.6's list", or which differ and which are missing
export function filesWords(f, version, whose = '') {
  if (!f) return 'Not checked.';
  if (f.noList) return `No file list here (FILES.json is missing${whose ? ` ${whose}` : ''}), so the files cannot be checked one by one.`;
  const base = `${f.same} of ${f.count} match ${version ? version + '\'s' : 'the'} list`;
  if (!f.differ.length && !f.missing.length) return base + '.';
  const bits = [];
  if (f.differ.length) bits.push(`${f.differ.length} differ (an older, newer or edited copy): ${few(f.differ)}`);
  if (f.missing.length) bits.push(`${f.missing.length} missing: ${few(f.missing)}`);
  return `${base}; ${bits.join('; ')}.`;
}

function ago(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return `${s} s ago`;
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 2 * 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}

// the other Spider copies that called the helper lately (an older Spider does not say its version)
export function otherCopies(callers, myId, now = Date.now(), within = 7 * DAY) {
  return (callers || []).filter((c) => c && c.id && c.id !== myId && now - (Number(c.last) || 0) <= within)
    .sort((a, b) => (b.last || 0) - (a.last || 0));
}

// The verdict at the top: one line, and whether it is good news
export function verdict(r) {
  const sp = r.spider || {};
  const bad = [], warn = [];
  if (sp.manifest && sp.list && sp.manifest !== sp.list) bad.push(`its files disagree on the version (manifest.json ${sp.manifest}, the file list ${sp.list})`);
  const f = r.files;
  if (f && !f.noList && (f.differ.length || f.missing.length)) bad.push(`${f.differ.length + f.missing.length} of its ${f.count} files are not as ${sp.list || 'its list'} shipped them`);
  if (f && f.noList) warn.push('its files cannot be checked one by one (no FILES.json)');
  const h = r.helper || {};
  if (h.state === 'ready') {
    if (h.files && !h.files.noList && (h.files.differ.length || h.files.missing.length)) warn.push(`${h.files.differ.length + h.files.missing.length} of the helper's files are not as Spider ${sp.list || ''} shipped them`.replace(/\s+/g, ' '));
    if (r.list && r.list.helper && h.version && h.version !== r.list.helper) warn.push(`the helper is ${h.version}; Spider ${sp.list} shipped with ${r.list.helper}`);
  }
  const others = r.others || [];
  if (others.length) warn.push(`${others.length === 1 ? 'another Spider copy' : others.length + ' other Spider copies'} called the helper lately`);
  // 6.6.1: and one switched on in this browser, found in its profile files (whether or not it called the helper)
  const on = ((r.profile && r.profile.others) || []).filter((c) => !c.off && !others.some((o) => o.id === c.id));
  if (on.length) warn.push(`${on.length === 1 ? 'another Spider copy is' : on.length + ' other Spider copies are'} switched on in this browser (${on.map((c) => c.path).join(', ')})`);
  const who = `Spider ${sp.manifest || '?'}`;
  const helper = h.state === 'ready' ? `, with helper ${h.version || '?'}` : '';
  if (bad.length) return { tone: 'bad', line: `Mixed: ${bad.join('; ')}${warn.length ? '; ' + warn.join('; ') : ''}.` };
  if (warn.length) return { tone: 'warn', line: `${who}${helper}, but ${warn.join('; ')}.` };
  const whole = f && !f.noList ? ', whole: every file as it shipped' : '';
  return { tone: 'good', line: `This is ${who}${whole}${helper}.` };
}

// The card's lines: [label, words]
export function whoLines(r, now = Date.now()) {
  const sp = r.spider || {};
  const lines = [];
  lines.push(['Version', !sp.list ? `${sp.manifest || '?'} (manifest.json; no file list to compare)` : sp.manifest === sp.list ?
    `${sp.manifest} (manifest.json and the file list agree)` : `manifest.json says ${sp.manifest || '?'}, the file list ${sp.list}`]);
  lines.push(['This copy', `Extension ID ${sp.id || '?'} · ${sp.installWords || 'loaded'}${sp.chrome ? ' · ' + sp.chrome : ''}`]);
  if (r.profile) lines.push(['Loaded from', profileWords(r.profile, sp.manifest)]);           // 6.6.1
  lines.push(['Its files', filesWords(r.files, sp.list) + (r.files && r.files.ms != null ? ` (checked in ${(r.files.ms / 1000).toFixed(1)} s)` : '')]);
  const h = r.helper || {};
  if (h.state === 'ready') {
    lines.push(['The helper', `Version ${h.version || '?'} · Python ${h.python || '?'} · ${h.folder ? 'its folder ' + h.folder : 'its folder unknown'}`]);
    lines.push(['Its files', filesWords(h.files, sp.list ? 'Spider ' + sp.list : '', 'in this Spider')]);
    const others = r.others || [];
    lines.push(['Spider copies', others.length ?
      `It answers this one (${sp.id || '?'}) and ${others.length === 1 ? 'another one' : others.length + ' others'} called it lately: ` +
      others.map((c) => `${c.id}${c.version ? ' (' + c.version + ')' : ' (before 6.6: its version unknown)'}, last ${ago(now - c.last)}`).join('; ') +
      '. Two Spiders loaded at once both act on your pages: turn one off in chrome://extensions.' :
      'Only this one has called the helper in the last 7 days (another copy is seen here only when it talks to the helper).']);
  } else {
    lines.push(['The helper', h.why || 'Not read: open the Spider panel (the helper is read through it).']);
  }
  if (r.profile && (r.profile.others || []).length) lines.push(['In this browser', inBrowserWords(r.profile.others)]);   // 6.6.1
  if (r.clicker) lines.push(['Auto Clicker', clickerWords(r.clicker, now)]);                                          // 6.6.1
  if (r.mc) lines.push(['Mission Control', r.mc]);
  return lines;
}

// ---- 6.6.1: where the browser loaded this Spider from, other Spiders loaded there, and the Auto Clicker's pairing.
// Chrome does not tell an extension which profile it runs in: the helper reads the browser's own profile files.
function browserOf(x) {
  const d = String(x.data || '');
  if (x.how === 'started with') return `the folder this browser was started with (${d})`;
  const b = /edge/i.test(d) ? 'Edge' : /brave/i.test(d) ? 'Brave' : /chromium/i.test(d) ? 'Chromium' : /chrome/i.test(d) ? 'Chrome' : 'a browser';
  return `${b}'s profiles (${d})`;
}
export function profileWords(p, manifest = '') {
  if (!p) return 'Not read (the helper reads it: open the Spider panel).';
  if (p.error) return p.error;
  const mine = (p.found || []).filter((f) => f.me);
  if (!mine.length) {
    const where = (p.looked || []).map((x) => x.data);
    return `Not found in ${where.length ? `the browser folders looked in (${where.join('; ')})` : 'any browser folder on this PC'}: a browser started with its own --user-data-dir keeps its profiles elsewhere. The extension ID above names this copy.`;
  }
  return mine.map((f) => `${f.path} · ${f.loaded || 'loaded'} · profile folder "${f.profile}" in ${browserOf(f)}${f.off ? ' · switched off there' : ''}` +
    (f.version && manifest && f.version !== manifest ? ` · that folder now holds Spider ${f.version}, not the ${manifest} Chrome loaded: reload Spider in chrome://extensions` : '')).join('; ') +
    '. (Read by the helper from the browser\'s own profile files.)';
}
export function inBrowserWords(others) {
  return `${others.length === 1 ? 'Another Spider is' : others.length + ' other Spiders are'} loaded in this browser: ` +
    others.map((c) => `${c.name || 'Spider'} ${c.version || '?'} (ID ${c.id}) from ${c.path}, profile folder "${c.profile}", ${c.off ? 'switched off' : 'switched ON'}`).join('; ') +
    (others.some((c) => !c.off) ? '. Two Spiders switched on both act on your pages: turn one off in chrome://extensions.' : '.');
}
export function clickerWords(c, now = Date.now()) {
  if (!c) return 'Not read.';
  if (c.off) return 'Switched off in Settings (What Spider may use): not checked.';
  if (c.error) return c.error;
  if (c.legacy) return c.answering ? `Paired and answering${c.state && c.state.running ? ' · running' : ' · idle'} (a helper before 3.3.0 cannot read the pairing file itself).` : `Not paired or not running: ${c.why || 'no answer'}.`;
  if (!c.present) return `Not paired: no pairing file at ${c.file}. In the Auto Clicker, its Chrome / Spider tab: Enable Spider direct.`;
  if (!c.valid) return `Not paired: ${c.why || 'the pairing file is not valid'} (${c.file}).`;
  const since = c.since ? `paired ${ago(now - Date.parse(c.since))}` : 'paired';
  if (!c.answering) return `Paired (${since}, ${c.origin}), but not answering: ${c.why || 'no answer'} Start the Auto Clicker, then check again.`;
  const st = c.state || {};
  const doing = st.running ? (st.paused ? 'running, paused' : 'running') : st.recording ? 'recording' : st.scheduled ? 'scheduled' : 'idle';
  return `Paired (${since}, ${c.origin}) · answering in ${c.ms} ms · ${doing}${st.error ? ' · its last error: ' + st.error : ''}.`;
}

// How Chrome says this copy was loaded
export function installWords(t) {
  return ({ development: 'loaded unpacked (Load unpacked: a folder on this PC)', normal: 'installed from a store', sideload: 'installed by another program',
    admin: 'installed by an administrator policy', other: 'installed another way' })[t] || 'loaded';
}

export function chromeWords(ua) {
  const u = String(ua || ''), e = /Edg\/(\d+)/.exec(u), c = /(?:Chrome|Chromium)\/(\d+)/.exec(u);
  return e ? `Edge ${e[1]}` : c ? `Chrome ${c[1]}` : '';
}

// In an extension page: this Spider's own part (the helper's part comes from the panel)
export async function readSelf(o = {}) {
  const man = chrome.runtime.getManifest();
  let list = o.list || null;
  if (!list) { try { const r = await fetch(chrome.runtime.getURL('FILES.json'), { cache: 'no-store' }); if (r.ok) list = await r.json(); } catch (e) { list = null; } }
  let installType = '';
  try { installType = (await chrome.management.getSelf()).installType || ''; } catch (e) { installType = ''; }
  const read = async (p) => {
    const r = await fetch(chrome.runtime.getURL(p.split('/').map(encodeURIComponent).join('/')), { cache: 'no-store' });
    if (!r.ok) throw new Error('missing');
    return r.arrayBuffer();
  };
  const files = list ? await checkFiles(list, read) : { noList: true, count: 0, same: 0, differ: [], missing: [] };
  return {
    list: list ? { spider: list.spider, helper: list.helper, helperFiles: list.helperFiles || {} } : null,
    spider: { manifest: man.version, list: list ? list.spider : '', id: chrome.runtime.id, installType,
      installWords: installWords(installType), chrome: chromeWords(globalThis.navigator && navigator.userAgent) },
    files,
  };
}
