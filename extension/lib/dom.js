// dom.js -- Spider's eyes and fingers inside a page, including open Shadow DOMs.
//
// spiderDom() is injected with chrome.scripting.executeScript into the
// extension's ISOLATED world: the page's own scripts cannot see or change
// Spider's variables, and cannot fake a click on Spider's approval card
// (every button checks event.isTrusted, and the card lives in a CLOSED
// shadow root the page cannot reach). Settings, Security checks: with "Only
// real clicks count" switched off (a.anyClicks), the card's shadow root is
// open and script clicks count too.
//
// This function must stay self-contained: it is serialized and sent into the
// page, so it may not use anything from outside its own body.

export function spiderDom(op, a) {
  a = a || {};
  const S = globalThis.__spider || (globalThis.__spider = { els: [], clicked: false, token: '', resolve: null });
  const HOST_ID = 'spider-approval-host';
  // When did this page last change? One watcher per page, in Spider's own private copy of the
  // page's scripts; it only notes the time. Used to go on as soon as a page is still
  // (Settings, Limits and speed: "Quick page check after each step").
  if (!S.quiet && typeof MutationObserver === 'function' && typeof document !== 'undefined') {
    const q = S.quiet = { at: Date.now(), last: 0 };
    // The spider you can watch on the page (crawler.js) is not the page changing: its one box
    // coming or going is left out (everything else it does is drawn inside that box).
    // 6.5.4: nor are Spider's card and numbered boxes, wherever they are put (inside a pop-up, too), nor their own changes
    const MINE = new Set(['spider-crawler-host', 'spider-marks-host', HOST_ID]);
    const mine = (n) => !!n && MINE.has(n.id);
    const pageChanged = (list) => list.some((m) => !(mine(m.target) || (m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every(mine))));
    try { new MutationObserver((list) => { if (pageChanged(list)) q.last = Date.now(); }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true }); }
    catch (e) { S.quiet = null; }
  }

  // Walk document AND open Shadow DOM roots (so Web Components like YouTube,
  // GitHub, Reddit and Gemini are fully visible to Spider).
  const queryDeep = (sel, root = document, out = [], depth = 0) => {
    if (!root || depth > 8) return out;
    try {
      const list = root.querySelectorAll(sel);
      for (let i = 0; i < list.length; i++) out.push(list[i]);
    } catch (e) { /* bad selector */ }
    try {
      const nodes = root.querySelectorAll('*');
      for (let i = 0; i < nodes.length; i++) {
        const sr = nodes[i].shadowRoot;
        if (sr) queryDeep(sel, sr, out, depth + 1);
      }
    } catch (e) { /* */ }
    return out;
  };

  // A SKILL.md instruction package (Claude / Agent Skills): front matter with
  // name + description, or a file called SKILL.md.
  const skillInfo = (text) => {
    const head = String(text || '').slice(0, 3000);
    const m = /(?:^|\n)---\n(?:[^\n]*\n){0,6}?name:\s*([^\n]+)\n(?:[^\n]*\n){0,6}?description:\s*([^\n]+)/i.exec(head);
    if (m) return { name: m[1].trim().slice(0, 80), description: m[2].trim().slice(0, 300) };
    if (/\/SKILL\.md(\?|#|$)/i.test(location.pathname)) return { name: '', description: '', file: true };
    return null;
  };
  const norm = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
  // 6.5.4: the pop-up open now (a modal dialog: the page behind it can be neither clicked nor typed in), the last opened if several
  const topModal = () => { try { const l = [...document.querySelectorAll('dialog')].filter((d) => d.matches(':modal')); return l[l.length - 1] || null; } catch (e) { return null; } };
  // ... and is this control behind it? (inside the pop-up, or inside a shadow root inside it, it is not)
  const behind = (el, modal) => { if (!modal || !el) return false; for (let p = el; p; p = p.parentNode || p.host) { if (p === modal) return false; } return true; };
  // 6.5.4: Spider's own layers (the numbered boxes for the AI, the card that asks you) go in the browser's top layer,
  // above everything the page shows: a pop-up, a page's popover or full screen cover any z-index. A pop-up takes the
  // clicks from everything outside it, so the card, which you click, goes inside the pop-up while one is open
  // (inside: true). A page that dims what is behind its pop-ups (CSS ::backdrop) never dims the page behind Spider's.
  const LAYER = 'all:initial !important;position:fixed !important;inset:0 !important;z-index:2147483647 !important;pointer-events:none !important;' +
    'display:block !important;visibility:visible !important;opacity:1 !important;';
  const onTop = (host, inside) => {
    try {
      if (!host.querySelector('style[data-spider-guard]')) {
        const g = document.createElement('style');
        g.setAttribute('data-spider-guard', '');
        g.textContent = '#' + host.id + '::backdrop{display:none !important}';
        host.appendChild(g);
      }
      const modal = inside ? topModal() : null;
      if (modal) {
        if (host.matches(':popover-open')) host.hidePopover();
        host.removeAttribute('popover');
        if (host.parentNode !== modal) modal.appendChild(host);
        return 'inside';
      }
      if (typeof host.showPopover !== 'function') { if (host.parentNode !== document.documentElement) document.documentElement.appendChild(host); return 'z'; }
      if (host.matches(':popover-open')) host.hidePopover();
      if (host.getAttribute('popover') !== 'manual') host.setAttribute('popover', 'manual');
      if (host.parentNode !== document.documentElement) document.documentElement.appendChild(host);
      host.showPopover();
      return 'top';
    } catch (e) {
      try { if (!host.isConnected) document.documentElement.appendChild(host); } catch (e2) { /* the page's rules win */ }
      return 'z';
    }
  };
  const vis = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.02;
  };
  const all = (sels) => {
    for (const s of sels || []) {
      const l = queryDeep(s);
      if (l.length) return l;
    }
    return [];
  };
  const first = (sels) => {
    for (const s of sels || []) {
      for (const el of queryDeep(s)) if (vis(el)) return el;
    }
    return null;
  };
  const isField = (el) => !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT');
  const roleOf = (el) => {
    const r = el.getAttribute('role');
    if (r) return r;
    const t = el.tagName.toLowerCase();
    if (t === 'a') return 'link';
    if (t === 'button' || t === 'summary') return 'button';
    if (t === 'select') return 'select';
    if (t === 'textarea') return 'textbox';
    if (t === 'input') {
      const ty = (el.type || 'text').toLowerCase();
      if (['button', 'submit', 'reset', 'image'].includes(ty)) return 'button';
      if (ty === 'checkbox') return 'checkbox';
      if (ty === 'radio') return 'radio';
      if (ty === 'password') return 'password';
      if (ty === 'file') return 'file';
      if (ty === 'range') return 'slider';
      return 'textbox';
    }
    if (el.isContentEditable) return 'textbox';
    if (t === 'canvas') return 'canvas';
    return 'clickable';
  };
  const labelOf = (el) => {
    let t = el.getAttribute('aria-label') || '';
    const lb = el.getAttribute('aria-labelledby');
    const rootNode = el.getRootNode && el.getRootNode();
    const byId = (id) => (rootNode && rootNode.getElementById ? rootNode.getElementById(id) : null) || document.getElementById(id);
    if (!t && lb) t = lb.split(/\s+/).map((id) => { const x = byId(id); return x ? x.innerText : ''; }).join(' ');
    if (!t && (isField(el) || el.tagName === 'SELECT')) {
      if (el.id) { try { const l = (rootNode && rootNode.querySelector ? rootNode : document).querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t = l.innerText; } catch (e) { /* */ } }
      if (!t) { const l = el.closest('label'); if (l) t = l.innerText; }
      if (!t) t = el.placeholder || el.getAttribute('name') || el.title || '';
      if (['submit', 'button', 'reset'].includes((el.type || '').toLowerCase())) t = el.value || t;
    }
    if (!t) t = el.innerText || el.textContent || '';
    if (!t) t = el.title || el.getAttribute('alt') || '';
    if (!t) { const img = el.querySelector && el.querySelector('img[alt]'); if (img) t = img.alt; }
    if (!t && el.tagName === 'A') t = el.getAttribute('href') || '';
    return norm(t).slice(0, 80);
  };
  const shortHref = (el) => {
    try { const u = new URL(el.href, location.href); return (u.host + u.pathname).slice(0, 60); } catch (e) { return ''; }
  };
  // Walk up through both DOM parents and ShadowRoot hosts.
  const parentOf = (n) => n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
  const insideAny = (n, list) => {
    for (let p = n; p; p = parentOf(p)) if (list.includes(p)) return true;
    return false;
  };

  switch (op) {
    case 'sig':
      return location.href + '|' + document.readyState + '|' + (document.body ? document.body.innerText.length : 0);

    case 'quiet': {                          // how long the page has been still, plus the old signature
      const now = Date.now(), q = S.quiet;
      return { href: location.href, rs: document.readyState, len: document.body ? document.body.innerText.length : 0,
        still: q ? now - (q.last || q.at) : 0, watched: q ? now - q.at : 0, now };
    }

    case 'observe': {
      const SEL = 'a[href],button,input,textarea,select,summary,[role=button],[role=link],[role=checkbox],' +
        '[role=radio],[role=tab],[role=menuitem],[role=menuitemcheckbox],[role=option],[role=switch],' +
        '[role=textbox],[role=combobox],[role=searchbox],[role=slider],[contenteditable=""],[contenteditable="true"],[onclick],' +
        'canvas,[draggable="true"]';
      const hostEl = document.getElementById(HOST_ID);
      // Spider's own live state on its own pages (SPHERE's "Spider now"): never read back
      // to the AI, or Spider would feed the AI its own last step as if the page said it.
      const selfEls = [...document.querySelectorAll('[data-spider-self]')];
      const exclude = hostEl ? selfEls.concat([hostEl]) : selfEls;
      // A drawing surface (a 3-D view, a map) is listed when it is big enough to drag on.
      const bigEnough = (el) => { if (el.tagName !== 'CANVAS') return true; const r = el.getBoundingClientRect(); return r.width >= 80 && r.height >= 80; };
      const cand = queryDeep(SEL).filter((el) =>
        !insideAny(el, exclude) && !(el.tagName === 'INPUT' && el.type === 'hidden') && vis(el) && bigEnough(el));
      const set = new Set(cand);
      const outer = (p) => p.tagName === 'A' || p.tagName === 'BUTTON' || ['button', 'link'].includes(p.getAttribute('role'));
      const keep = cand.filter((el) => {
        for (let p = parentOf(el); p; p = parentOf(p)) if (set.has(p) && outer(p)) return false;
        return true;
      });
      const vh = innerHeight, vw = innerWidth;
      const inView = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw; };
      // 6.5.4: with a pop-up open, its own controls come first; those behind it cannot be used until it closes
      const modal = topModal();
      const front = modal ? keep.filter((el) => !behind(el, modal)) : keep;
      const back = modal ? keep.filter((el) => behind(el, modal)) : [];
      const ordered = front.filter(inView).concat(front.filter((el) => !inView(el)), back);
      S.behind = new Set(back);
      S.els = ordered.slice(0, a.max || 120);
      const items = [];
      const lines = [];
      let shadowCount = 0;
      S.els.forEach((el, i) => {
        const id = i + 1;
        const role = roleOf(el);
        const label = labelOf(el);
        if (el.getRootNode && el.getRootNode() instanceof ShadowRoot) shadowCount++;
        let line = `[${id}] ${role} "${label.replace(/"/g, "'")}"`;
        const secretish = /pass|card|cvv|cvc|ssn|social sec|routing|account n|\bpin\b|otp|one.?time|security code/i
          .test(label + ' ' + (el.getAttribute('autocomplete') || '') + ' ' + (el.getAttribute('name') || ''));
        if (role === 'password') line += a.showSecrets ? ` (password field) value="${norm(el.value).slice(0, 40).replace(/"/g, "'")}"` : (a.secretsOk ? ' (password field)' : ' (password field - Spider does not type here: the user\'s setting)');
        else if (role === 'slider') {
          const val = el.value != null ? el.value : (el.getAttribute('aria-valuenow') || '');
          const mn = el.min || el.getAttribute('aria-valuemin') || '', mx = el.max || el.getAttribute('aria-valuemax') || '';
          line += ` value="${val}"${mn !== '' && mx !== '' ? ` (${mn}..${mx})` : ''}`;
        }
        else if (isField(el) && role === 'textbox' && secretish && !a.showSecrets) line += el.value ? ' value="(hidden)"' : ' value=""';
        else if (isField(el) && role === 'textbox') line += ` value="${norm(el.value).slice(0, 40).replace(/"/g, "'")}"`;
        else if (el.isContentEditable) line += ` value="${norm(el.innerText).slice(0, 40).replace(/"/g, "'")}"`;
        if (el.tagName === 'SELECT' && el.selectedOptions && el.selectedOptions[0]) line += ` selected="${norm(el.selectedOptions[0].text).slice(0, 30)}"`;
        if (el.tagName === 'A' && el.href) line += ' -> ' + shortHref(el);
        if (el.checked) line += ' (checked)';
        if (el.disabled || el.getAttribute('aria-disabled') === 'true') line += ' (disabled)';
        if (el.getAttribute('aria-expanded') === 'true') line += ' (open)';
        if (el.tagName === 'CANVAS' || el.getAttribute('draggable') === 'true') line += ' (can drag)';
        if (!inView(el)) line += ' (below)';
        if (S.behind.has(el)) line += ' (behind a pop-up)';
        const stable = {};
        for (const [k, attr] of [['domId','id'],['testId','data-testid']]) {
          const v = el.getAttribute(attr); if (v && v.length <= 120) stable[k] = v;
        }
        items.push({ id, role, label, stable, disabled: !!el.disabled || el.getAttribute('aria-disabled') === 'true' });
        lines.push(line);
      });
      // Page text, in parts. Prefer the page's main content when it has one.
      const mainEl = document.querySelector('main,[role=main]');
      const root = mainEl && norm(mainEl.innerText).length > 200 ? mainEl : document.body;
      let rawAll = String(root ? root.innerText : '');
      for (const x of selfEls) { const t = x.innerText; if (t && root && root.contains(x)) rawAll = rawAll.split(t).join('\n'); }
      const textAll = rawAll.split('\n').map(norm).filter(Boolean).join('\n');
      const chars = a.chars || 2500;
      const parts = Math.max(1, Math.ceil(textAll.length / chars));
      const part = a.part === 'last' ? parts : Math.max(1, Math.min(parts, Number(a.part) || 1));   // never past the end
      // What is on the screen right now (so scrolling shows the AI new text).
      let screen = '';
      if (a.screen !== false && document.body) {
        const out = [];
        let len = 0, lastBlock = null;
        const max = a.screenChars || 2500;
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
          acceptNode: (n) => {
            const p = n.parentElement;
            if (!p || !n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
            if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName) || insideAny(p, exclude)) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          },
        });
        const range = document.createRange();
        for (let n = w.nextNode(); n && len < max; n = w.nextNode()) {
          range.selectNodeContents(n);
          const rs = range.getClientRects();
          if (!rs.length) continue;
          const b = rs[0];
          if (b.bottom <= 0 || b.top >= vh || b.right <= 0 || b.left >= vw) continue;
          const st = getComputedStyle(n.parentElement);
          if (st.visibility === 'hidden' || Number(st.opacity) < 0.02) continue;
          const t = norm(n.nodeValue);
          const blk = n.parentElement.closest('p,div,li,h1,h2,h3,h4,h5,h6,tr,td,th,section,article,pre,blockquote,dd,dt,label,button,a') || n.parentElement;
          if (out.length) out.push(blk !== lastBlock ? '\n' : ' ');
          lastBlock = blk;
          out.push(t);
          len += t.length + 1;
        }
        screen = out.join('').split('\n').map(norm).filter(Boolean).join('\n').slice(0, max);
      }
      const h = document.documentElement.scrollHeight - innerHeight;
      return {
        url: location.href, title: document.title,
        text: textAll.slice((part - 1) * chars, part * chars), part, parts, total: textAll.length,
        screen, scrollPct: h > 0 ? Math.round(100 * scrollY / h) : 100,
        items, lines, shown: S.els.length, of: keep.length, shadowCount,
        hasPassword: queryDeep('input[type=password]').length > 0,
        skill: skillInfo(textAll),
      };
    }

    case 'hascard': return !!document.getElementById(HOST_ID);

    // Numbered boxes over the controls from the last list, for a screenshot the
    // AI can look at (the numbers match the [n] list). Taken away right after.
    case 'marks': {
      let host = document.getElementById('spider-marks-host');
      if (host) host.remove();
      host = document.createElement('div');
      host.id = 'spider-marks-host';
      host.style.cssText = LAYER;                     // 6.5.4: in the top layer (onTop below), above any pop-up
      const root = host.attachShadow({ mode: 'closed' });
      let n = 0;
      S.els.forEach((el, i) => {
        if (n >= (a.max || 80) || !el.isConnected || (S.behind && S.behind.has(el))) return;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return;
        const box = document.createElement('div');
        box.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border:2px solid #ffd400;box-sizing:border-box;border-radius:3px;`;
        const tag = document.createElement('div');
        tag.textContent = String(i + 1);
        tag.style.cssText = `position:fixed;left:${Math.max(0, r.left - 2)}px;top:${Math.max(0, r.top - 16)}px;background:#ffd400;color:#000;font:bold 12px/14px Arial,sans-serif;padding:0 4px;border-radius:3px;`;
        root.append(box, tag);
        n++;
      });
      onTop(host, false);
      return n;
    }
    case 'unmarks': { const h = document.getElementById('spider-marks-host'); if (h) h.remove(); return true; }

    // Put a picture into a chat box the way Ctrl+V does (when there is no upload box to use).
    case 'pasteImage': {
      const el = first(a.sels);
      if (!el) return false;
      el.focus();
      const bin = atob(a.b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], a.name || 'screen.jpg', { type: a.mime || 'image/jpeg' }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      return true;
    }
    // How many pictures / attachments sit around the chat box (a new one means the upload took).
    case 'attachments': {
      const el = first(a.sels);
      let box = el ? (el.closest('form') || el.parentElement) : document.body;
      for (let k = 0; box && k < 4 && box.querySelectorAll('img').length === 0 && box.parentElement && !box.closest('form'); k++) box = box.parentElement;
      if (!box) box = document.body;
      return box.querySelectorAll('img, [data-testid*="attach" i], [data-testid*="file" i], [aria-label*="remove" i]').length;
    }

    case 'find': {
      const q = norm(a.text).toLowerCase();
      if (!q || !document.body) return { count: 0, snippets: [] };
      const text = document.body.innerText.split('\n').map(norm).filter(Boolean).join('\n');
      const low = text.toLowerCase();
      const snippets = [];
      let count = 0;
      for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, i + q.length)) {
        count++;
        if (snippets.length < (a.max || 6)) {
          snippets.push(text.slice(Math.max(0, i - 150), Math.min(text.length, i + q.length + 150)).replace(/\n/g, ' / '));
        }
      }
      if (count) {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          if (n.nodeValue && n.nodeValue.toLowerCase().includes(q) && n.parentElement) {
            n.parentElement.scrollIntoView({ block: 'center', behavior: 'instant' });
            break;
          }
        }
      }
      return { count, snippets };
    }

    case 'rect': {
      const el = S.els[a.id - 1];
      if (!el || !el.isConnected) return { ok: false, why: 'that element is gone (the page changed) - look at the new list' };
      if (!a.noScroll) el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const rootNode = el.getRootNode && el.getRootNode();
      const top = (rootNode && rootNode.elementFromPoint ? rootNode.elementFromPoint(x, y) : null) || document.elementFromPoint(x, y);
      let covered = null;
      if (top && top !== el && !el.contains(top) && !top.contains(el)) covered = labelOf(top).slice(0, 40) || top.tagName;
      S.clicked = false;
      S.token = Math.random().toString(36).slice(2);
      el.addEventListener('click', () => { S.clicked = true; }, { once: true, capture: true });
      return { ok: true, x, y, w: r.width, h: r.height, covered, token: S.token };
    }

    case 'box': {                       // where it is now, and nothing else: no scrolling, no click watch (6.5.2, the page spider's walk ahead)
      const el = S.els[a.id - 1];
      if (!el || !el.isConnected) return { ok: false };
      const r = el.getBoundingClientRect();
      const seen = r.width >= 1 && r.height >= 1 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
      return { ok: seen, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    }

    case 'clicked':
      return { clicked: !!S.clicked, token: S.token };

    case 'jsclick': {
      const el = S.els[a.id - 1];
      if (!el || !el.isConnected) return { ok: false };
      el.click();
      return { ok: true };
    }

    case 'focus': {
      let el = S.els[a.id - 1];
      if (!el || !el.isConnected) return { ok: false, why: 'that element is gone (the page changed)' };
      if (!isField(el) && !el.isContentEditable) {
        const inner = el.querySelector && el.querySelector('input:not([type=hidden]),textarea,[contenteditable="true"],[contenteditable=""]');
        if (inner) { el = inner; S.els[a.id - 1] = inner; }
      }
      if (el.type === 'password' && !a.allowSecret) return { ok: false, why: 'password' };
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      el.focus();
      if (isField(el)) { try { el.select(); } catch (e) { /* some inputs can't select */ } return { ok: true, kind: 'field' }; }
      if (el.isContentEditable) {
        const r = document.createRange();
        r.selectNodeContents(el);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        return { ok: true, kind: 'editable' };
      }
      return { ok: true, kind: 'other' };
    }

    case 'value': {
      const el = S.els[a.id - 1];
      if (!el) return '';
      return isField(el) ? el.value : (el.innerText || '');
    }

    case 'setvalue': {
      const el = S.els[a.id - 1];
      if (!el) return false;
      if (isField(el)) {
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, a.text);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      el.focus();
      return document.execCommand('insertText', false, a.text);
    }

    case 'select': {
      const el = S.els[a.id - 1];
      if (!el || el.tagName !== 'SELECT') return { ok: false, why: 'that is not a drop-down list; click it instead' };
      const want = norm(a.option).toLowerCase();
      const opts = [...el.options];
      const o = opts.find((x) => norm(x.text).toLowerCase() === want) ||
        opts.find((x) => norm(x.value).toLowerCase() === want) ||
        opts.find((x) => norm(x.text).toLowerCase().includes(want));
      if (!o) return { ok: false, why: 'no option like that; options are: ' + opts.map((x) => norm(x.text)).slice(0, 15).join(', ') };
      el.value = o.value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, chose: norm(o.text) };
    }

    case 'scroll': {
      window.scrollBy(0, (a.dir === 'up' ? -1 : 1) * innerHeight * 0.8);
      const h = document.documentElement.scrollHeight - innerHeight;
      return { pct: h > 0 ? Math.round(100 * scrollY / h) : 100 };
    }

    case 'highlight': {
      const old = document.getElementById(HOST_ID);
      if (old) old.remove();
      if (S.resolve) { const r0 = S.resolve; S.resolve = null; r0('replaced'); }
      const host = document.createElement('div');
      host.id = HOST_ID;
      host.style.cssText = LAYER;                     // 6.5.4: in the top layer, or inside the page's pop-up (mount below)
      const root = host.attachShadow({ mode: a.anyClicks ? 'open' : 'closed' });
      root.innerHTML =
        '<style>' +
        '.box{position:fixed;border:3px solid #f76707;border-radius:8px;box-shadow:0 0 0 4000px rgba(4,8,20,.28),0 0 18px rgba(247,103,7,.65);pointer-events:none;transition:all .12s ease}' +
        '.card{position:fixed;right:18px;bottom:18px;width:350px;background:rgba(10,16,36,.96);color:#f1f5ff;border-radius:14px;' +
        'border:1px solid rgba(120,160,255,.32);box-shadow:0 16px 44px rgba(0,0,0,.55);backdrop-filter:blur(10px);' +
        'font:14px/1.45 system-ui,"Segoe UI",sans-serif;padding:14px 16px;pointer-events:auto}' +
        '.card.risky{border:2px solid #ff6b6b;box-shadow:0 16px 44px rgba(201,42,42,.38)}' +
        '.h{font-weight:700;color:#ffa94d;margin-bottom:5px;font-size:12.5px;letter-spacing:.03em;text-transform:uppercase}.risky .h{color:#ff8787}' +
        '.t{font-weight:650;font-size:15px;margin-bottom:4px;word-wrap:break-word;color:#fff}.w{color:#b8c7e6;margin-bottom:12px;font-size:13px;word-wrap:break-word}' +
        '.b{display:flex;gap:7px;flex-wrap:wrap}button{flex:1;min-width:66px;font:600 13px system-ui,"Segoe UI",sans-serif;padding:9px 6px;border-radius:9px;border:1px solid transparent;cursor:pointer;transition:filter .12s}' +
        'button:hover{filter:brightness(1.12)}' +
        '.allow{background:#2f9e44;color:#fff}.trust{background:rgba(64,192,87,.18);color:#8ce99a;border-color:rgba(64,192,87,.45)}.skip{background:rgba(255,255,255,.1);color:#e7eefc;border-color:rgba(255,255,255,.14)}.stop{background:#e03131;color:#fff}' +
        '.wait{background:rgba(255,212,59,.14);color:#ffd43b;border-color:rgba(255,212,59,.35)}.a{margin-top:9px;font-weight:600;font-size:12.5px;color:#8ce99a}' +
        '.bar{height:4px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden;margin-top:6px}.bar i{display:block;height:100%;background:linear-gradient(90deg,#51cf66,#4dabf7);transition:width .95s linear}' +
        '.p{margin-top:8px;font-size:12.5px;color:#ffd43b}.p:empty{display:none}' +
        '</style><div class="box"></div><div class="card"><div class="h"></div><div class="t"></div><div class="w"></div>' +
        '<div class="b"><button class="allow">Allow</button>' +
        (!a.risky ? '<button class="trust" title="Allow ordinary steps for the rest of this task">Trust task</button>' : '') +
        '<button class="skip">Skip</button><button class="stop">Stop</button>' +
        (a.auto ? '<button class="wait">Wait</button>' : '') + '</div><div class="a"></div><div class="p"></div>' +
        (a.auto ? '<div class="bar"><i style="width:100%"></i></div>' : '') + '</div>';
      const card = root.querySelector('.card');
      if (a.risky) card.classList.add('risky');
      root.querySelector('.h').textContent = a.risky ? '🕷 Spider wants to (check carefully):' : '🕷 Spider wants to:';
      root.querySelector('.t').textContent = a.title || '';
      root.querySelector('.w').textContent = a.why ? 'Why: ' + a.why : '';
      const box = root.querySelector('.box');
      const el = a.id ? S.els[a.id - 1] : null;
      const place = () => {
        if (!el || !el.isConnected) { box.style.display = 'none'; return; }
        const r = el.getBoundingClientRect();
        box.style.display = 'block';
        box.style.left = (r.left - 4) + 'px'; box.style.top = (r.top - 4) + 'px';
        box.style.width = (r.width + 8) + 'px'; box.style.height = (r.height + 8) + 'px';
      };
      if (el && el.isConnected) el.scrollIntoView({ block: 'center', behavior: 'instant' });
      place();
      // Countdown shown on the page (the Spider panel keeps the real time).
      const autoLine = root.querySelector('.a');
      const barFill = root.querySelector('.bar i');
      if (S.autoTimer) { clearInterval(S.autoTimer); S.autoTimer = null; }
      if (a.auto) {
        let left = a.auto;
        const total = Math.max(1, a.auto);
        const show = () => {
          autoLine.textContent = left > 0 ? `Auto-allow in ${left}s` : 'Allowing...';
          if (barFill) barFill.style.width = Math.max(0, Math.round((left / total) * 100)) + '%';
        };
        show();
        S.autoTimer = setInterval(() => { left--; show(); if (left <= 0) { clearInterval(S.autoTimer); S.autoTimer = null; } }, 1000);
      } else if (a.autoNote) {
        autoLine.textContent = a.autoNote;
      }
      S.autoPause = () => {
        if (S.autoTimer) { clearInterval(S.autoTimer); S.autoTimer = null; }
        autoLine.textContent = a.auto ? 'Countdown stopped. Click Allow when you are ready.' : '';
        const wb = root.querySelector('.wait'); if (wb) wb.remove();
        const bar = root.querySelector('.bar'); if (bar) bar.remove();
      };
      const onKey = (ev) => {
        if ((ev.isTrusted || a.anyClicks) && ev.key === 'Escape' && S.resolve) {
          const r = S.resolve; S.resolve = null; r(ev.isTrusted ? 'stop' : 'stop:script');
        }
      };
      addEventListener('scroll', place, true);
      addEventListener('resize', place);
      addEventListener('keydown', onKey, true);
      // 6.5.4: above everything the page shows, and inside the page's pop-up while one is open, so your click reaches
      // it (a pop-up takes the clicks from everything outside it). Moved again if the pop-up closes, or another opens.
      const popNote = root.querySelector('.p');
      const sigNow = () => {
        const m = topModal();
        let n = 0;
        try { n = document.querySelectorAll(':modal, :fullscreen, :popover-open:not([id^="spider-"])').length; } catch (e) { /* older browser */ }
        return (m ? [...document.querySelectorAll('dialog')].indexOf(m) : -1) + ':' + n;
      };
      let sig = '';
      const mount = () => {
        sig = sigNow();
        popNote.textContent = '';
        if (onTop(host, true) !== 'inside') return;
        // a pop-up that moves its insides (a CSS transform) would carry the card with it, cut off: on top instead,
        // to be seen, and the Spider panel to answer in
        const r = host.getBoundingClientRect(), de = document.documentElement;
        if (Math.abs(r.left) > 1 || Math.abs(r.top) > 1 || r.width < de.clientWidth - 2 || r.height < de.clientHeight - 2) {
          onTop(host, false);
          popNote.textContent = "This page's pop-up holds the clicks here: answer in the Spider panel.";
        }
      };
      mount();
      const keepUp = setInterval(() => { if (!host.isConnected || sigNow() !== sig) { mount(); place(); } }, 300);
      // a click on the card is Spider's, not the page's: the page's own "click outside closes it" never sees it
      for (const t of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend']) card.addEventListener(t, (ev) => ev.stopPropagation());
      const expire = setTimeout(() => { if (S.resolve) { const r = S.resolve; S.resolve = null; r('cancel'); } }, 15 * 60 * 1000);
      return new Promise((resolve) => {
        S.resolve = (v) => {
          clearTimeout(expire);
          clearInterval(keepUp);
          if (S.autoTimer) { clearInterval(S.autoTimer); S.autoTimer = null; }
          removeEventListener('scroll', place, true);
          removeEventListener('resize', place);
          removeEventListener('keydown', onKey, true);
          host.remove();
          resolve(v);
        };
        for (const k of ['allow', 'trust', 'skip', 'stop', 'wait']) {
          const btn = root.querySelector('.' + k);
          if (!btn) continue;
          btn.addEventListener('click', (ev) => {
            if (!ev.isTrusted && !a.anyClicks) return;   // a page script can't approve for you (unless you switched that check off)
            const r = S.resolve; S.resolve = null; if (r) r(ev.isTrusted ? k : k + ':script');   // the ledger says who pressed it
          });
        }
      });
    }

    case 'autopause': {
      if (S.autoPause) S.autoPause();
      return true;
    }

    case 'unhighlight': {
      if (S.resolve) { const r = S.resolve; S.resolve = null; r('cancel'); }
      const h = document.getElementById(HOST_ID);
      if (h) h.remove();
      return true;
    }

    // ---------------- web-AI chat helpers ----------------
    case 'has': return !!first(a.sels);
    case 'count': return all(a.sels).length;
    case 'last': { const l = all(a.sels); return l.length ? (l[l.length - 1].innerText || '').trim() : ''; }
    case 'busy': return !!first(a.sels);
    case 'body': return document.body ? document.body.innerText : '';
    // 6.5.5: where the AI reader does not look. The reader takes text by innerText, which leaves out what an element
    // draws inside its own shadow root (open or closed) and what is inside frames. deepMark notes what those places
    // show now (before a message goes); deepNew gives what they show that is new since then, each with where it is:
    // a part seen for the first time whole, a part that changed only its new lines (lib/saw.js newLines, the same
    // rule). Closed shadow roots only where the browser lets an extension see them (chrome.dom); frames from another
    // site are only counted. Spider's own layers never.
    case 'deepMark':
    case 'deepNew': {
      const most = Math.max(2000, Math.min(400000, Number(a.most) || 60000));
      const D = S.deep || (S.deep = { mark: new WeakMap() });
      if (op === 'deepMark') D.mark = new WeakMap();
      const out = { parts: [], roots: 0, closed: 0, frames: 0, other: 0 };
      let size = 0;
      const own = (el) => /^spider-/.test(el.id || '') || el.hasAttribute('data-spider-self');
      const rootOf = (el) => {
        if (el.shadowRoot) return [el.shadowRoot, false];
        // a closed root: asked for only on web components (a name with a hyphen), where pages put them. Asking for every
        // element cost 45 ms instead of 14 on a 20,000-element page in the lab.
        if (!el.localName.includes('-')) return null;
        try {
          const r = typeof chrome !== 'undefined' && chrome.dom && chrome.dom.openOrClosedShadowRoot ? chrome.dom.openOrClosedShadowRoot(el) : null;
          return r ? [r, true] : null;
        } catch (e) { return null; }
      };
      const textIn = (root) => {           // what a shadow root shows itself (the roots inside it are walked on their own)
        const t = [];
        for (const n of root.childNodes) {
          if (n.nodeType === 3) t.push(n.textContent);
          else if (n.nodeType === 1 && !/^(style|script|template)$/i.test(n.localName)) t.push(n.innerText || '');
        }
        return t.join('\n').trim();
      };
      const fresh = (was, now) => {        // the lines of now that was did not have, each as often as it is new
        const left = new Map();
        for (const l of was.split('\n')) { const k = norm(l); if (k) left.set(k, (left.get(k) || 0) + 1); }
        const keep = [];
        for (const l of now.split('\n')) { const k = norm(l); if (!k) continue; const n = left.get(k) || 0; if (n) left.set(k, n - 1); else keep.push(l.trim()); }
        return keep.join('\n');
      };
      const note = (node, where, text) => {
        if (op === 'deepMark') { D.mark.set(node, text); return; }
        const was = D.mark.get(node);
        if (was === text || size >= most) return;
        const t = (was === undefined ? text : fresh(was, text)).trim();
        if (!t) return;
        const cut = t.slice(0, most - size);
        size += cut.length;
        out.parts.push({ where, text: cut, grown: was !== undefined });
      };
      const walk = (root, depth) => {
        if (!root || depth > 10) return;
        let list;
        try { list = root.querySelectorAll('*'); } catch (e) { return; }
        for (const el of list) {
          if (own(el)) continue;
          const r = rootOf(el);
          if (r) {
            out.roots++;
            if (r[1]) out.closed++;
            note(r[0], 'shadow', textIn(r[0]));
            walk(r[0], depth + 1);
          }
          if (el.localName === 'iframe' || el.localName === 'frame') {
            let d = null;
            try { d = el.contentDocument; } catch (e) { d = null; }
            if (d && d.body) { out.frames++; note(d, 'frame', (d.body.innerText || '').trim()); walk(d, depth + 1); } else out.other++;
          }
        }
      };
      walk(document, 0);
      return out;
    }
    case 'hasText': {                    // does the page show this (text, or what is in a box)? Settings, AI brain: expectations
      const want = norm(a.text).toLowerCase();
      if (!want) return true;
      if (norm(document.body ? document.body.innerText : '').toLowerCase().includes(want)) return true;
      for (const el of document.querySelectorAll('input, textarea, select')) {
        if (el.type === 'password' || el.closest('[data-spider-self]')) continue;
        const v = el.tagName === 'SELECT' ? (el.selectedOptions[0] ? el.selectedOptions[0].textContent : '') : el.value;
        if (norm(v).toLowerCase().includes(want)) return true;
      }
      return false;
    }
    case 'matches': return (a.sels || []).map((s) => { try { return [s, queryDeep(s).length]; } catch (e) { return [s, -1]; } });
    case 'focusInput': {
      const el = first(a.sels);
      if (!el) return false;
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      el.focus();
      if (isField(el)) { el.select(); } else {
        const r = document.createRange(); r.selectNodeContents(el);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      }
      return true;
    }
    case 'inputText': { const el = first(a.sels); if (!el) return null; return isField(el) ? el.value : (el.innerText || ''); }
    case 'setField': {
      const el = first(a.sels);
      if (!el) return false;
      if (isField(el)) {
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, a.text);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      el.focus();
      const ok = document.execCommand('insertText', false, a.text);
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: a.text }));
      return ok;
    }
    case 'clickSend': {
      const el = first(a.sels);
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false;
      el.click();
      return true;
    }
    // Why a message did not go: is the box there and focused, is the send
    // button greyed out or covered by something, is a pop-up open?
    case 'sendState': {
      const inp = first(a.input);
      const out = { input: !!inp, focused: false, text: '' };
      if (inp) {
        out.text = norm(isField(inp) ? inp.value : inp.innerText).slice(0, 60);
        out.focused = document.activeElement === inp || inp.contains(document.activeElement);
      }
      const btn = first(a.sels);
      if (btn) {
        const r = btn.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const top = document.elementFromPoint(x, y);
        out.send = { label: labelOf(btn), disabled: !!(btn.disabled || btn.getAttribute('aria-disabled') === 'true'), x, y,
          covered: top && top !== btn && !btn.contains(top) && !top.contains(btn) ? (labelOf(top).slice(0, 60) || top.tagName.toLowerCase()) : '' };
      }
      const dlg = queryDeep('[role=dialog],[role=alertdialog],[aria-modal=true]').find(vis);
      if (dlg) out.dialog = norm(dlg.innerText).slice(0, 200);
      return out;
    }
    // Notices over a chat page, found by the exact words on their button
    // ("Got it", "I acknowledge"). a.click: press them (only for harmless ones).
    case 'notices': {
      const want = new Set((a.texts || []).map((t) => norm(t).toLowerCase()));
      const out = [];
      for (const b of queryDeep('button,[role=button]')) {
        if (!vis(b) || (b.disabled || b.getAttribute('aria-disabled') === 'true')) continue;
        const word = norm(b.innerText || b.getAttribute('aria-label') || '');
        if (!want.has(word.toLowerCase())) continue;
        let box = b.closest('[role=dialog],[role=alertdialog],[aria-modal=true],[role=alert],[role=status]');
        if (!box) { box = b.parentElement; for (let i = 0; i < 3 && box && norm(box.innerText).length < 40 && box.parentElement; i++) box = box.parentElement; }
        out.push({ button: word, text: norm((box && box.innerText) || word).slice(0, 220) });
        if (a.click) b.click();
      }
      return out;
    }
    // Put the cursor at the END of the chat box (nothing selected), ready for Enter.
    case 'caretEnd': {
      const el = first(a.sels);
      if (!el) return false;
      el.focus();
      if (isField(el)) { const n = el.value.length; try { el.setSelectionRange(n, n); } catch (e) { /* some inputs can't */ } } else {
        const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      }
      return true;
    }
    case 'links': {
      return queryDeep(a.sel || 'a[href]').slice(0, a.max || 50)
        .map((x) => ({ url: x.href, title: norm(x.innerText) })).filter((x) => /^https?:/.test(x.url));
    }
    default:
      return { ok: false, why: 'unknown op ' + op };
  }
}
