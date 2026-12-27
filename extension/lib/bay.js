// bay.js -- the owner's bay at the bottom of the Spider panel (5.0).
//
// Everything an owner or a developer might want, in one place, each part explained:
//   Map and key     every part of Spider and the programs around it (Mission Control,
//                   Boba, the Auto Clicker, the helper...), how they connect, what each
//                   is doing now, and a key to every colour, badge, icon and shortcut.
//   Every setting   all of them, built from lib/settings.js, each with its words, what
//                   it ships as, and a switch. Loosening a protection still asks.
//   Quick checks    helper, ledger, storage, debug trail: one click, said in words.
//   Developer tools (DEV) extension facts, storage, tabs, the live channels, CDP.
//   Serial and fun  this Spider's serial, versions, counters, history, tips, credits.
//
// Removable: delete lib/bay.js and bay.css and the panel works the same.
// Nothing here acts on a web page or your PC by itself. The one developer tool
// that can (CDP) says so, needs your own click, and is written in the ledger.

import * as SET from './settings.js';
import * as R from './records.js';
import * as B from './brain.js';
import { STATE_WORD, drawSpider, hexA } from './emblem.js';
import { palette } from './look.js';
import { CHANNEL as DEBUG_CHANNEL, trail } from './debug.js';
import { MEANING } from './status.js';
import { OneBoard, STATUS as ONE_STATUS } from './one-spider.js';

let api = null;
let root = null;
const opened = new Set();
const bornAt = Date.now();

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(1) + ' KB');
const ago = (ms) => { const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : (s < 3600 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1) + ' h'); };
function calm() { return document.body.classList.contains('calm') || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches); }

// ---------------------------------------------------------------- the bay itself
const SECTIONS = [
  { id: 'map', title: 'Map and key', sub: 'Every part of Spider and around it, live', badge: 'MAP', fill: fillMap },
  { id: 'one', title: 'One Spider', sub: 'Every part of Caveman Focus: joined, talking, or not yet', badge: 'ONE', fill: fillOne },
  { id: 'set', title: 'Every setting', sub: '', badge: 'ALL', fill: fillSettings },
  { id: 'chk', title: 'Quick checks', sub: 'One click each, said in words', badge: 'CHECK', fill: fillChecks },
  { id: 'dev', title: 'Developer tools', sub: 'Extension, page spider, storage, tabs, channels, CDP', badge: 'DEV', fill: fillDev },
  { id: 'fun', title: 'Serial and fun', sub: 'Serial, versions, history, tips, credits', badge: 'FUN', fill: fillFun },
];

export function mount(box, a) {
  api = a;
  root = box;
  if (!root) return;
  root.replaceChildren();
  const head = el('div', 'bay-head');
  const t = el('div', 'bay-title');
  t.append(el('span', 'cf-display', 'Owner\'s bay'), el('span', 'cf-badge', 'DEV'));
  head.append(t, el('p', 'bay-blurb', 'Tools, a map of everything, every setting with its words, and the fun stuff. Developer extras: a final version can leave this bay out (delete lib/bay.js and bay.css).'));
  root.append(head);
  root.append(tipBox());
  const n = SET.SETTINGS.length, g = SET.GROUPS.length;
  for (const s of SECTIONS) {
    const d = el('details', 'bay-sec');
    d.dataset.sec = s.id;
    const sum = el('summary');
    sum.append(el('span', 'bay-st', s.title), el('span', 'bay-sub', s.id === 'set' ? `${n} settings in ${g} groups, each explained` : s.sub), el('span', 'cf-badge', s.badge));
    const body = el('div', 'bay-body');
    d.append(sum, body);
    d.addEventListener('toggle', () => {
      if (!d.open) { if (s.id === 'map') stopMap(); return; }
      if (!opened.has(s.id)) { opened.add(s.id); try { s.fill(body); } catch (e) { body.replaceChildren(el('p', 'bay-bad', 'This part could not open: ' + (e.message || e))); } }
      else if (s.id === 'map') { refreshStatus().then(() => drawMap(0)); startMap(); }
    });
    root.append(d);
  }
  // the tip follows the mode you pick
  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('#modes button')) setTimeout(showTip, 0); });
}

// Open a section from a test or a curious Keeper (window.spiderBay.open('map')).
function openSection(id) {
  const d = root && root.querySelector(`details[data-sec="${id}"]`);
  if (d && !d.open) d.open = true;
  return !!d;
}

// ---------------------------------------------------------------- tips for what you are doing
const TIPS = {
  do: ['Say what finished looks like ("...until the cart shows 2 items"), so Spider and its AI can check the work.',
    'Watch the page: the spider walks to each link or button before Spider uses it, and its glow says what Spider is doing. Settings, Look and feel: its speed, size, look and silk.',
    'Allow + trust this task (on a card) lets ordinary steps go ahead for the rest of this task. Steps set to "Always ask" still ask.',
    'The route chip on a card says where the step goes before it runs: Browser, Windows, Clicker, Python or Tools.',
    'The page spider keeps pace as Spider ships: it sets off the moment Spider chooses a step, walks on to the next one while the page settles, and darts the rest of the way when Spider is ready, so Spider hardly waits for it (about 0.03 seconds a step). Settings, Look and feel: Quick, Normal or Slow walk the whole way, and Spider waits.',
    'Where did the page spider go? The Debug page says (The page spider): moving, waiting with Spider, in a tab you are not looking at, leaving, or broken with why, and what it mended this task (a pop-up drawn over it, Back and Forward, a reload, sleep).'],
  ask: ['Tick two or more AIs and choose who compares them: Spider cross-checks the answers for you.',
    'If an AI answers where Spider\'s reader cannot see (inside a shadow root or a frame), Spider says so at once, with a picture of the AI\'s page (🔍 in the log, an eye at AI on Spider at work), and the next AI takes over. Settings, AI brain: "When the reader sees nothing" (say so, use it, or don\'t look).',
    'Spider shows you the plan first. Cancel costs nothing: nothing has been sent yet.'],
  research: ['Research searches, reads the best pages, then has your AIs answer from them with sources.',
    'You see the plan before anything opens. Fewer pages is faster; more pages is better sourced.',
    'On "Spider at work", each site Research reads is a dot at Page: green read, grey a rule said no or too little text, red could not read. A green bead back from a page is the passages kept from it for the AIs; click Page to count them.'],
  crawl: ['Read site stays on that one website and saves everything as one text file. No AI is involved.',
    'Pages to read is the most pages Spider opens. It starts small on purpose.',
    'While Spider reads, the panel draws the site as a web and the spider walks to each page. Gold knots were read, blue ones were opened in Spider\'s window, red could not be read, grey were refused. Click a knot to see its page; double-click opens it.',
    'SPHERE draws the same web, bigger: open it mid-read and it catches up. Settings, Research and reading: switch the web off, or draw fewer or more pages of it.',
    'Read the same site again later and the web shows what changed since: a mint ring for a new page, orange for a changed one, red dashes for a page that now fails. The file starts with "What changed", with each changed page\'s new lines.',
    'Schedules can read a site again every hour or every day and tell you only when something changed (Schedules, "Read a site again and tell me what changed").',
    'A slow site? Settings, Research and reading: "Readers at once in Read a site" (up to 16). Each reader gets its own spider on the web, in its own colour, and they take turns at the site, so it never gets a page sooner than the pause you set.',
    'Pause works in Read site: the readers finish the pages they have and wait; Resume carries on.',
    'Look for (next to Pages to read) looks for words on every page Read site reads, the way Ctrl+F looks on one page. Separate several things with commas. The result starts with where they were found and the words around them, and those knots sparkle on the web.',
    'From your phone: "read example.com look for opening hours" (with starting tasks from afar switched on).'],
  loop: ['Start a Boba loop with a small run limit (3 or so) and watch the first runs.',
    'Boba writes the work; Spider does it and reports back. Every step still asks the way your settings say.',
    'On "Spider at work", a ring around AI has a part for each run: lit while it runs, green done, red did not finish, a bar across where STOP stopped the loop, faint for the runs still to come. Between runs the light says where the loop is.'],
  tools: ['Find tools reads READMEs and SKILL.md files and records what it learned. It never installs or runs anything.',
    'A tool climbs Found, Understood, Available, Tested, Reusable as it proves itself.',
    'On "Spider at work", each tool found is a dot at Tools: green once everything it needs is on this PC, amber when it needs something first. Click Tools for the list.'],
  swarm: ['One task per line (or split them with ;). Each gets its own spider, colour and card; STOP stops them all.',
    'Keep this panel in front during a swarm: under the board, a small live picture of each worker\'s page changes every few seconds. Click one to bring its window up.',
    'Settings, Swarm: how many run at once (each one is a browser window, so a 4 GB PC likes 2 or 3) and how many one swarm may hold.'],
  any: ['STOP stops everything at once. Pause waits for the next safe point; Resume carries on.',
    'Map and key (below): the Helper blinks on each message Spider\'s pages send it, and a dot runs out to Python, Windows, the note, the Clicker or your files and back with the answer. Mission Control blinks on each check from the Debug page. Click either for how many and the last one.',
    'Evidence (on the task card) opens this task\'s lines in the silk ledger: every step, every yes and no.',
    'Alt+Shift+S opens Spider from anywhere in Chrome. Ctrl+Enter runs the task you typed.',
    'Practice mode (Debug page) lets you rehearse: Spider asks as usual but does nothing for real.',
    'Settings, Look and feel: theme, text size and Reduce motion reach every Spider page, SPHERE and MILLENNIUM included.',
    'Spider at work (above the swarm board) draws every move as it happens: a bead runs from Spider to the page, an AI, you, Python, Windows, the clock or your phone and back. A gate on the You thread means Spider waits for you. Click a station to see what it is and its last move.',
    'The words under "Spider at work" are the picture in words: the newest moves, newest last. Settings, Look and feel: how many lines, how many moves are kept, or switch the picture off.',
    'The light above "Spider at work" says what Spider is doing and for how long, even when nothing moves: "Waiting for you · 42 s", "Working at Page · 12 s" (a slow page shows how slow), "Stopped 0.4 s after STOP".',
    'On SPHERE the light says "Unknown: no word from the panel" when the panel has been quiet too long (closed, asleep): never "working" on a guess. Settings, Look and feel: how many seconds.',
    'Several AIs, readers or channels at once: each its own small dot on a thread of its own at its station, lit while it works, green when it answered, red when not, grey when a rule said no.',
    'The Clock on "Spider at work" is a clock face: one dot per schedule you have, bright when one comes due. A gold star is a learned step used again (it runs fast: no AI asked).',
    '▶ Film on "Spider at work" plays the last task\'s moves again on the picture. The light says "Film … (played again, not live)", and a live move ends the film at once.',
    'Click a station on "Spider at work" for how long it took to answer: on average, the last time and the longest (the stage clock). The Debug page lists every station\'s times and the Stop timing.',
    'What leaves this PC is on "Spider at work": a bead out to Phone for each alert, picture or live message, and a thin ring at Phone each time the SPHERE website is told something (click Phone: how many times, and the last). A ring on Spider itself is a step its own brain chose, with no AI asked.',
    'Settings, presets: "What it leaves as it is" under Fully autonomous lists each thing it does not change, with a link straight to that setting.',
    'When the AI plans several steps in one reply, the step list shows the ones still to come, dimmed. A planned step Spider stopped stays struck through; point at it for why. SPHERE shows them too.',
    'A command from your phone is four moves on "Spider at work": heard (in from Phone), written in the ledger (a ring at Spider), the task started, and the answer going back out. The answer says Spider started; the task\'s end says how it went.'],
};
let tipIx = 0;
function tipBox() {
  const b = el('div', 'bay-tip');
  b.id = 'bay_tip';
  const next = el('button', 'small', 'Next tip');
  next.addEventListener('click', () => { tipIx++; showTip(); });
  b.append(el('span', 'bay-tipword', 'Tip'), el('span', 'bay-tiptext'), next);
  setTimeout(showTip, 0);
  return b;
}
function showTip() {
  const t = root && root.querySelector('.bay-tiptext');
  if (!t) return;
  const mode = (api.mode && api.mode()) || 'do';
  const list = (TIPS[mode] || []).concat(TIPS.any);
  t.textContent = list[tipIx % list.length];
  root.querySelector('.bay-tipword').textContent = 'Tip · ' + ({ do: 'Do it', ask: 'Ask AIs', research: 'Research', crawl: 'Read site', loop: 'Boba loop', tools: 'Find tools', swarm: 'Swarm' }[mode] || 'Spider');
}

// ================================================================ MAP AND KEY
// Three lanes: the web, Spider (in Chrome), this PC. You at the top.
const LANES = [{ id: 'web', word: 'THE WEB', x: 0.17 }, { id: 'spider', word: 'SPIDER IN CHROME', x: 0.5 }, { id: 'pc', word: 'THIS PC', x: 0.83 }];
const NODES = [
  { id: 'you', lane: 'spider', row: -1, word: 'You', color: 'gold', file: 'the Keeper',
    what: 'You give the jobs and say yes or no. Nothing leaves the building without your yes: risky steps wait for your own click.', set: 'approvals' },
  { id: 'panel', lane: 'spider', row: 0, word: 'Spider panel', color: 'blue', file: 'panel.html · lib/engine.js',
    what: 'The engine lives here: it looks at the page, asks the brain AI for one step, checks your settings, asks you, does it, writes it down. Closing the panel is a full stop.', set: 'limits' },
  { id: 'sw', lane: 'spider', row: 1, word: 'Background', color: 'gray', file: 'sw.js',
    what: 'Tiny on purpose: it wakes Spider for your schedules and brings it forward when you click a notification. Nothing else runs when you are not using Spider.', set: 'notify' },
  { id: 'silk', lane: 'spider', row: 2, word: 'Silk ledger', color: 'gold', file: 'lib/silk.js',
    what: 'Every step, every yes and no, every result, hash-chained to the one before (byte-compatible with Python O.S.S. M0 silk). An edit breaks the chain.', set: 'protections' },
  { id: 'store', lane: 'spider', row: 3, word: 'Browser storage', color: 'gray', file: 'chrome.storage.local',
    what: 'Settings, skills, schedules, evidence, task history and the debug trail, kept in this browser profile.', set: 'sizes' },
  { id: 'views', lane: 'spider', row: 4, word: 'SPHERE', color: 'violet', file: 'sphere.html · lib/graph.js',
    what: 'The live map of your projects, tasks, tools, skills and AIs, with Spider in the middle. It follows the engine as it works: which part is busy, what waits for you, and what each bubble lets you do.', set: 'look' },
  { id: 'mill', lane: 'spider', row: 5, word: 'MILLENNIUM', color: 'gold', file: 'millennium.html · lego.html · owner-proof.html',
    what: 'MILLENNIUM shows what is proven on each PC, piece by piece (GREEN, YELLOW, RED, GRAY), what each piece needs and what it unlocks. LEGO shows how the code bricks fit together. Proof you can hold (6.6.1): your checklist P00-P16 filled from evidence, every check\'s last proof in each environment, and the printable HP test sheet.', set: 'look' },
  { id: 'pages2', lane: 'spider', row: 6, word: 'Settings · Debug', color: 'cyan', file: 'settings.html · debug.html',
    what: 'Every setting with a switch and its words; health checks, the live log, practice and step-by-step modes, the report.', set: 'debug' },
  { id: 'instinct', lane: 'spider', row: 7, word: 'Spider\'s own brain', color: 'gold', file: 'lib/instinct.js',
    what: 'Since 6.0: the pre-brain. The plain steps a task names (open a page, click or type into something it names, wait) are done without asking an AI; anything unclear goes to the brain you chose. It never guesses and never skips a check, and it can be the brain itself (no AI at all).', set: 'brain' },
  { id: 'webmem', lane: 'spider', row: 9, word: 'Site memory', color: 'teal', file: 'lib/web-memory.js',
    what: 'Since 6.3: after Read site, Spider keeps a fingerprint of each page it read, in this browser on this PC only: its address, its title and short codes for its words and lines, never the words. The next read of the same site shows what changed: new pages, changed pages (with their new lines, taken from the page as it is now), pages that now fail and pages that work again. Up to 50 sites as shipped; the Debug page (Storage) forgets them.', set: 'research' },
  { id: 'swarm', lane: 'spider', row: 8, word: 'Swarm', color: 'blue', file: 'lib/engine-swarm.js',
    what: 'Since 6.0: several tasks at once, one spider each, in its own window or tab. Each worker has its own colour, asks for your Allow on its own card and writes its own silk lines; STOP stops them all. Since 6.1: a live wall under the swarm board, a small picture of each worker\'s page, new every few seconds while you look at the panel (never kept), and on SPHERE each worker has a line of its own.', set: 'swarm' },
  { id: 'moves', lane: 'spider', row: 10, word: 'Spider at work', color: 'violet', file: 'lib/moves.js · lib/moves-draw.js',
    what: 'Since 6.5: every move Spider makes, drawn as it happens, in the panel and bigger on SPHERE. Spider sits in the middle with a thread to each place a move can go (the page, the AI, its tools, Python, you, Windows, the clock, your phone); each move runs along its thread as a bead of light in its colour, Spider turns to face where it works, a gate stands on the You thread while it waits for you. The words under the picture say each move; click a station to see what it is and its last move. Only real moves move: nothing runs with Less motion or while the panel is hidden. Since 6.5.2 it also shows what leaves this PC (a bead out to your phone for each alert, picture or live message, and a thin ring at the phone each time the SPHERE website is told something) and rings Spider itself for a step its own brain chose, with no AI asked. Since 6.5.3 every mode is on it: Research site by site (and the passages kept from each page), each tool Find tools records, a ring of the Boba loop\'s runs around AI, and a command from afar as four moves (heard, written in the ledger, started, answered). The step list and SPHERE show the AI\'s plan ahead.', set: 'look' },
  { id: 'tabs', lane: 'web', row: 0, word: 'Your tabs', color: 'blue', file: 'chrome.debugger (CDP)',
    what: 'Spider works in your own tabs with your own logins: it reads the page and sends real clicks and keys through Chrome\'s debugger. An orange outline shows what it points at.', set: 'abilities' },
  { id: 'ais', lane: 'web', row: 1, word: 'AI websites', color: 'violet', file: 'lib/ai.js · adapters.json',
    what: 'The brain: ChatGPT, Claude, Gemini and the others, used through their websites as you. No API keys. Spider types the question into the chat and reads the answer.', set: 'brain' },
  { id: 'boba', lane: 'web', row: 2, word: 'Boba', color: 'pink', file: 'lib/engine-loop.js',
    what: 'Your project dispatcher: in a Boba loop, Boba writes the next task, Spider does it and reports back, until Boba says there is nothing left or the run limit is reached.', set: 'loop' },
  { id: 'github', lane: 'web', row: 3, word: 'GitHub', color: 'teal', file: 'Find tools · skills',
    what: 'Find tools reads READMEs and SKILL.md files there, and skills can be added from a repo link. Nothing is installed or run.', set: 'learning' },
  { id: 'site', lane: 'web', row: 4, word: 'SPHERE website', color: 'violet', file: 'sphere-bridge.js · lib/spin.js',
    what: 'cavemanfocus.si and your local copy: the bridge passes the SPHERE spin back and forth, so the website and Spider\'s SPHERE spin the same way. Since 5.1, if you turn it on (Connected apps), the website can also show Spider\'s state word, step and next route, and since 6.1 how many swarm tasks are working, waiting or finished; never the task, the page or anything typed.', set: 'connections' },
  { id: 'mc', lane: 'web', row: 5, word: 'Mission Control', color: 'amber', file: 'your local dashboard',
    what: 'Your always-on local dashboard. Spider only checks that it answers (Debug page) and opens it for you; it never drives it.', set: 'connections' },
  { id: 'crawler', lane: 'web', row: 6, word: 'Page spider', color: 'blue', file: 'lib/crawler.js · lib/engine-crawl.js',
    what: 'Since 5.2: the spider you can watch on the page while Spider works. It walks to each link, button or box before Spider uses it, taps what Spider clicks, drums while it types, scans while it reads, waits beside what Spider asks you about, and climbs away at the end. Only a picture: clicks pass through it, the page cannot see it, and the AI\'s screenshots leave it out. It holds a line to this panel and leaves at once if the panel closes. Since 6.5.2 it keeps pace (as Spider ships): it sets off as soon as Spider chooses a step, walks on to the next one Spider already knows while the page settles, and darts the rest of the way when Spider is ready, so Spider hardly waits for it.', set: 'look' },
  { id: 'phone', lane: 'web', row: 7, word: 'Your phone', color: 'pink', file: 'lib/remote.js · ntfy.sh',
    what: 'Since 6.0: remote control. Send status, stop, pause or resume to your command topic (allow, skip, answers and tasks each have their own switch and your PIN); Spider answers there. Off as Spider ships, it listens only while the panel is open, and every command, done or refused, is in the silk ledger as REMOTE. Since 6.1, each with its own switch: "live" sends each step there as it happens ("quiet" stops it), and "screen" sends a picture of the page Spider works on.', set: 'remote' },
  { id: 'siteweb', lane: 'web', row: 8, word: 'Spider\'s web', color: 'violet', file: 'lib/web.js · lib/web-draw.js',
    what: 'Since 6.2: while Read site works, the panel draws the site as an orb web: the start page in the middle, a ring for each link depth, a knot for each page in the colour of how it went and a thread for each link, and the spider walks the real thread to each page as Spider starts reading it. SPHERE draws a bigger one. It is drawn only from what Read site really does; nothing is sent anywhere. Since 6.4: with several readers at once, one spider per reader, each in its own colour, taking turns at the site.', set: 'research' },
  { id: 'helper', lane: 'pc', row: 0, word: 'Helper', color: 'amber', file: 'helper/spider_helper.py',
    what: 'The small program on your PC (Python standard library only) that lets Spider run Python, use Windows, drive the Auto Clicker and prove itself on this PC. The browser only starts it for the extensions on its list.', set: 'python' },
  { id: 'python', lane: 'pc', row: 1, word: 'Python', color: 'cyan', file: 'workbench · runs folder',
    what: 'Python on this PC, run through the helper. Every script is shown to you before it runs.', set: 'python' },
  { id: 'windows', lane: 'pc', row: 2, word: 'Windows desktop', color: 'amber', file: 'helper/winui.py',
    what: 'Windows, keys, controls and screen text (Windows text recognition), through the helper. Windows does not let programs read password boxes.', set: 'desktop' },
  { id: 'note', lane: 'pc', row: 3, word: 'Spider Desktop', color: 'blue', file: 'helper/spider_desktop.py',
    what: 'The note on your Windows screen: what Spider is doing, its cards, Pause and STOP. Ctrl+Alt+Home brings it back; Ctrl+Alt+End stops Spider.', set: 'desktop' },
  { id: 'clicker', lane: 'pc', row: 4, word: 'Auto Clicker', color: 'orchid', file: 'paired Clicker v1.5.25',
    what: 'Your Auto Clicker, paired with Spider. Spider can check it, load a preset, run it within your limits and stop it.', set: 'clicker' },
  { id: 'files', lane: 'pc', row: 5, word: 'Your files', color: 'gray', file: 'SpiderWorkspace',
    what: 'Spider\'s own folder: skills you drop in, run folders, files Spider made and the helper\'s logs.', set: 'python' },
  { id: 'localai', lane: 'pc', row: 6, word: 'Local AI', color: 'teal', file: 'lib/local-ai.js · Ollama',
    what: 'Since 6.0: an AI that runs on this PC (Ollama, or any OpenAI-style server), chosen like any other brain or judge. Nothing goes to a website; an address on another computer needs its own switch (Settings, Brain).', set: 'brain' },
];
// kind: how they talk (the line style in the key)
const EDGES = [
  ['you', 'panel', 'you'], ['panel', 'tabs', 'cdp'], ['panel', 'ais', 'web'], ['panel', 'boba', 'web'], ['panel', 'github', 'web'],
  ['panel', 'helper', 'native'], ['helper', 'python', 'local'], ['helper', 'windows', 'local'], ['helper', 'note', 'local'], ['helper', 'clicker', 'clicker'],
  ['helper', 'files', 'local'], ['panel', 'silk', 'ledger'], ['panel', 'store', 'storage'], ['panel', 'views', 'bc'], ['panel', 'mill', 'bc'], ['sw', 'panel', 'storage'],
  ['views', 'site', 'bridge'], ['pages2', 'mc', 'web'], ['pages2', 'store', 'storage'], ['you', 'note', 'you'], ['panel', 'crawler', 'crawl'],
  ['panel', 'instinct', 'think'], ['panel', 'swarm', 'swarm'], ['phone', 'panel', 'remote'], ['site', 'panel', 'remote'], ['panel', 'localai', 'localai'],
  ['panel', 'siteweb', 'siteweb'], ['siteweb', 'views', 'bc'], ['panel', 'webmem', 'storage'], ['webmem', 'siteweb', 'siteweb'],
  ['panel', 'moves', 'moves'], ['moves', 'views', 'bc'],
];
const KINDS = {
  you: { word: 'Your yes and no', color: 'gold', dash: [] },
  cdp: { word: 'Chrome debugger (real clicks and keys in your tabs)', color: 'blue', dash: [] },
  web: { word: 'The web, as you (AI chats, Boba, GitHub, checks)', color: 'violet', dash: [6, 4] },
  native: { word: 'Native messaging (browser to helper, 1 MB per message)', color: 'amber', dash: [] },
  local: { word: 'On this PC (helper to Python, Windows, the note, files)', color: 'cyan', dash: [2, 3] },
  clicker: { word: 'Clicker pairing', color: 'orchid', dash: [] },
  ledger: { word: 'Written in the silk ledger', color: 'gold', dash: [1, 4] },
  storage: { word: 'Browser storage', color: 'gray', dash: [3, 3] },
  bc: { word: 'Live state (BroadcastChannel "spider")', color: 'violet', dash: [1, 3] },
  bridge: { word: 'SPHERE spin bridge', color: 'violet', dash: [8, 3, 2, 3] },
  crawl: { word: 'The page spider (drawn on the page; a line back to the panel)', color: 'blue', dash: [2, 2] },
  think: { word: 'Spider\'s own brain (no AI; it runs in the panel)', color: 'gold', dash: [4, 2] },
  swarm: { word: 'Swarm workers (one spider per task, one card each)', color: 'blue', dash: [5, 2, 1, 2] },
  remote: { word: 'Commands from afar (your phone, the SPHERE website), checked against your switches', color: 'pink', dash: [7, 3] },
  localai: { word: 'A local AI on this PC (nothing goes to a website)', color: 'teal', dash: [2, 2, 6, 2] },
  siteweb: { word: 'Spider\'s web: the site Read site reads, drawn as it reads it', color: 'violet', dash: [1, 2, 5, 2] },
  moves: { word: 'Spider at work: every move the engine makes, drawn as it happens', color: 'violet', dash: [3, 1, 1, 1] },
};
// which lines carry the work right now, from the engine's live state
const LIVE_EDGES = {
  thinking: [['panel', 'ais']], research: [['panel', 'ais'], ['panel', 'tabs']], browser: [['panel', 'tabs'], ['panel', 'crawler']],
  desktop: [['panel', 'helper'], ['helper', 'windows']], python: [['panel', 'helper'], ['helper', 'python']], tools: [['panel', 'store']],
  waiting: [['you', 'panel']], loop: [['panel', 'boba']],
};

let map = null;
// ================================================================ ONE SPIDER (6.6)
// Every part of Caveman Focus that belongs with Spider, on one board (lib/one-spider.js): what is in Spider, what
// talks to it (blinking when it really does), and what has not joined yet, each with its proof and next step.
let one = null;
function oneShown() { const d = root.querySelector('details[data-sec="one"]'); return !!(d && d.open) && !document.hidden; }
function fillOne(body) {
  body.append(el('p', 'bay-p', 'Spider in the middle. The first ring is what is in Spider now, proved in the lab; the second, the programs Spider talks to (each blinks when it really sends or answers); the outer ring, the parts your notes name that have not joined yet. Tap a part for what is known, what proves it and the next step. A label alone never counts as joined.'));
  const wrap = el('div', 'bay-mapwrap one-wrap');
  const cv = el('canvas', 'one-board');
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'One Spider: every part of Caveman Focus around Spider. The list below says the same in words.');
  wrap.append(cv);
  const info = el('div', 'one-info');
  info.id = 'one_info';
  const list = el('div', 'one-words');
  list.id = 'one_words';
  const key = el('div', 'one-key');
  key.id = 'one_key';
  for (const [id, st] of Object.entries(ONE_STATUS)) {
    const k = el('span', 'one-keyitem');
    k.dataset.status = id;
    k.title = st.means;
    const dot = el('span', 'one-dot' + (st.dash ? ' dash' : '')); dot.style.setProperty('--c', st.color);
    k.append(dot, document.createTextNode(st.word));
    key.append(k);
  }
  key.append(el('span', 'one-keynote', 'A thread lights up only when that part really sends or answers. Dashed: not a working part of Spider yet. ★: the order you chose to join them in.'));
  body.append(wrap, key, info, el('h4', 'bay-h', 'Every part, in words'), list);
  one = new OneBoard(cv, info, list, {
    calm, shown: oneShown, open: (page) => api.openOwnPage(page), settings: () => api.settings(),
    groupOf: (key) => { const d = SET.SETTINGS.find((x) => x.key === key); const g = SET.GROUPS.find((x) => x.id === (d ? d.group : key)); return g ? { id: g.id, title: g.title } : null; },
    listen: (fn) => R.listen(fn),
  });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => one && one.size()).observe(wrap);
  const d = body.closest('details');
  if (d) d.addEventListener('toggle', () => { if (d.open && one) { one.size(); one.kick(); } });
}

function fillMap(body) {
  body.append(el('p', 'bay-p', 'Spider in the middle, the web on the left, this PC on the right, you at the top. Lines show how they talk; the line that moves is the one carrying the work right now. The Helper blinks on each message one of Spider\'s pages sends it (a dot runs out to Python, Windows, the note, the Clicker or your files, and back with the answer), and Mission Control on each check from the Debug page. Click a part to read about it.'));
  const wrap = el('div', 'bay-mapwrap');
  const cv = el('canvas', 'bay-map');
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Map of Spider and the programs around it. The list below says the same in words.');
  wrap.append(cv);
  const info = el('div', 'bay-mapinfo');
  info.id = 'bay_mapinfo';
  body.append(wrap, info);
  const list = el('ul', 'bay-maplist');
  list.id = 'bay_maplist';
  body.append(el('h4', 'bay-h', 'Every part, in words'), list);
  body.append(el('h4', 'bay-h', 'The key'), keyBlock());
  map = { cv, ctx: cv.getContext('2d'), sel: 'panel', hover: null, raf: 0, pos: {}, status: {}, t0: performance.now(),
    blinks: [], trail: [], said: { n: 0, bad: 0, last: null, pages: {} }, mc: null };
  R.listen(heardOnMap);          // 6.5.5: each real message to the helper, each real check of Mission Control
  cv.addEventListener('mousemove', (e) => { const h = hitNode(e); if (h !== map.hover) { map.hover = h; cv.style.cursor = h ? 'pointer' : 'default'; drawMap(0); } });
  cv.addEventListener('mouseleave', () => { map.hover = null; drawMap(0); });
  cv.addEventListener('click', (e) => { const h = hitNode(e); if (h) { map.sel = h; showNode(h); drawMap(0); } });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { sizeMap(); drawMap(0); }).observe(wrap);
  sizeMap();
  refreshStatus().then(() => { showNode(map.sel); drawMap(0); });
  // every 4 seconds, only while the map is open and the panel is on screen (the HP has 4 GB)
  map.timer = setInterval(() => { if (mapShown()) refreshStatus().then(() => drawMap(0)); }, 4000);
  startMap();
}
function sizeMap() {
  const w = Math.max(280, Math.round(map.cv.parentElement.clientWidth || 360));
  // taller as a lane gets more parts, so every part keeps the room it had with seven
  const most = Math.max(...LANES.map((l) => NODES.filter((x) => x.lane === l.id && x.row >= 0).length));
  const h = Math.round(w * 1.02 * Math.max(1, (most - 1) / 6));
  const dpr = Math.min(2, devicePixelRatio || 1);
  map.cv.width = w * dpr; map.cv.height = h * dpr;
  map.cv.style.width = w + 'px'; map.cv.style.height = h + 'px';
  map.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  map.w = w; map.h = h;
  const top = 0.16 * h, bottom = 0.95 * h;
  for (const n of NODES) {
    const lane = LANES.find((l) => l.id === n.lane);
    const count = NODES.filter((x) => x.lane === n.lane && x.row >= 0).length;
    map.pos[n.id] = n.row < 0 ? { x: w * 0.5, y: 0.045 * h } : { x: w * lane.x, y: top + (bottom - top) * (count > 1 ? n.row / (count - 1) : 0.5) };
  }
}
function startMap() {
  if (!map) return;
  const loop = (t) => {
    map.raf = 0;
    const d = root.querySelector('details[data-sec="map"]');
    if (!d || !d.open || document.hidden) return;
    drawMap(t);
    if ((liveEdges().length || blinking()) && !calm()) map.raf = requestAnimationFrame(loop);
  };
  if (!map.raf) map.raf = requestAnimationFrame(loop);
}
function stopMap() { if (map && map.raf) { cancelAnimationFrame(map.raf); map.raf = 0; } }
function mapShown() { const d = root.querySelector('details[data-sec="map"]'); return !!(d && d.open) && !document.hidden; }
function liveState() { const e = api.engine && api.engine(); const l = e && e.live; return l && l.tid && (e.busy || e.looping) ? l.state : ''; }
function liveEdges() {
  const st = liveState();
  const out = (LIVE_EDGES[st] || []).slice();
  const e = api.engine && api.engine();
  if (e && e.live && e.live.route === 'clicker' && (st === 'desktop' || st === 'waiting')) out.push(['helper', 'clicker']);
  return out;
}
function hitNode(e) {
  const r = map.cv.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  for (const n of NODES) { const p = map.pos[n.id]; if (p && Math.abs(x - p.x) < map.w * 0.15 && Math.abs(y - p.y) < 15) return n.id; }
  return null;
}
async function refreshStatus() {
  const s = api.settings(), h = api.helper, info = (h && h.info) || {}, silk = api.silk && api.silk(), desk = api.desk && api.desk();
  const st = {};
  const set = (id, kind, word) => { st[id] = { kind, word }; };
  const busy = liveState();
  set('you', 'good', busy === 'waiting' ? 'Spider is waiting for you' : 'In charge');
  set('panel', busy ? 'work' : 'good', busy ? (STATE_WORD[busy] || busy) : 'Ready');
  set('sw', 'good', 'Ready for schedules');
  set('silk', silk && silk.broken ? 'bad' : 'good', silk ? (silk.broken ? 'Damaged: see Silk' : `${silk.count} entries, chain intact`) : 'Starting');
  let bytes = null;
  try { bytes = await chrome.storage.local.getBytesInUse(null); } catch (e) { /* */ }
  set('store', 'good', bytes == null ? 'Ready' : kb(bytes) + ' used');
  set('views', 'good', 'Follows the engine live');
  set('mill', 'good', 'Proof per PC');
  set('pages2', 'good', 'Open from the buttons below');
  set('tabs', busy === 'browser' ? 'work' : 'good', busy === 'browser' ? 'Spider is working in a tab' : 'Your logins, your tabs');
  set('ais', (s.ais || []).length ? 'good' : 'warn', `${(s.ais || []).length} AI${(s.ais || []).length === 1 ? '' : 's'} · brain: ${s.brain || '?'}`);
  set('boba', s.bobaUrl ? 'good' : 'off', s.bobaUrl ? 'Chat address set' : 'No Boba chat set (Boba loop tab)');
  set('github', 'good', 'Read only');
  set('site', 'good', s.sphereSiteState === true ? 'Spin and Spider\'s state shared' : 'Spin shared');
  set('instinct', s.preBrain === 'off' && s.brain !== 'spider' ? 'off' : 'good', s.brain === 'spider' ? 'It is the brain: no AI at all'
    : (s.preBrain === 'off' ? 'Switched off (Settings, Brain)' : 'First look at each step; the rest goes to ' + (s.brain || '?')));
  const swarmRows = ((api.state && api.state()) || {}).swarm || [];
  set('swarm', busy && swarmRows.length ? 'work' : 'good', busy && swarmRows.length ? `${swarmRows.length} tasks running` : `${s.swarmMax} at once · up to ${s.swarmTasks} tasks`);
  const phoneOn = s.remotePhone === true, siteOn = s.remoteSphere === true;
  set('phone', phoneOn ? (String(s.remoteTopic || s.phoneUrl || '').trim() ? 'good' : 'warn') : 'off', phoneOn
    ? (String(s.remoteTopic || s.phoneUrl || '').trim() ? `Listening while the panel is open${String(s.remotePin || '').trim() ? ' · PIN set' : ' · no PIN: watch and stop only'}` : 'On, but no command topic (Settings, Remote control)')
    : (siteOn ? 'Off (the SPHERE website\'s buttons are on)' : 'Off (Settings, Remote control)'));
  const usesLocal = s.brain === 'local' || s.judge === 'local' || (s.ais || []).includes('local');
  set('localai', usesLocal ? 'good' : 'off', usesLocal ? `${s.localBrainKind === 'openai' ? 'OpenAI-style server' : 'Ollama'} · ${s.localBrainModel || '?'}` : 'Not chosen (Settings, Brain)');
  set('crawler', s.pageSpider === false ? 'off' : (busy === 'browser' ? 'work' : 'good'), s.pageSpider === false ? 'Switched off (Settings, Look and feel)'
    : (busy === 'browser' ? 'Walking on the page with Spider' : `On · ${({ pace: 'keeps pace', quick: 'quick walks', normal: 'normal walks', show: 'slow walks' })[s.pageSpiderSpeed] || 'keeps pace'}${s.pageSpiderAhead === false ? '' : ' · walks ahead'}${s.reduceMotion === true ? ' · Less motion: it does not walk' : ''}`));
  const web = ((api.state && api.state()) || {}).web || null;
  set('siteweb', s.crawlWeb === false ? 'off' : (web && !web.status ? 'work' : 'good'), s.crawlWeb === false ? 'Switched off (Settings, Research and reading)'
    : (web ? `${web.host}: ${web.summary}${web.status ? '' : ' · reading now'}` : `On · at most ${s.crawlWebMost || 150} pages drawn · shows on Read site${Number(s.crawlReaders) > 1 ? ` · ${s.crawlReaders} readers at once` : ''}`));
  set('webmem', s.crawlRemember === false ? 'off' : 'good', s.crawlRemember === false ? 'Switched off (Settings, Research and reading)'
    : (web && web.changeLine ? web.changeLine : `On · up to ${s.crawlRememberSites || 50} sites · codes, never words${s.crawlChangeIgnoreNumbers ? ' · numbers ignored' : ''}`));
  const mv = ((api.state && api.state()) || {}).moves || null;                 // Spider at work (6.5)
  set('moves', s.movesOn === false ? 'off' : (busy ? 'work' : 'good'), s.movesOn === false ? 'Switched off (Settings, Look and feel)'
    : (mv && mv.total ? `${mv.light ? mv.light + ' · ' : ''}${mv.summary}${s.reduceMotion === true ? ' · Less motion: drawn at rest' : ''}`
      : `On · draws every move · keeps ${Number(s.movesKeep) || 200} · ${Number(s.movesLines) || 6} lines under it${s.reduceMotion === true ? ' · Less motion: drawn at rest' : ''}`));
  const mcOff = s.missionControlCheck === false || !s.missionControlUrl, mcLast = map && map.mc;        // 6.5.5: the last check, when there was one
  set('mc', mcOff ? 'off' : (mcLast && !mcLast.ok ? 'warn' : 'good'), mcOff ? 'Not checked (Settings, Connected apps)'
    : (mcLast ? (mcLast.ok ? `Answered the last check (${mcLast.ms} ms)` : 'No answer at the last check') : 'Checked on the Debug page'));
  const ready = !!(h && h.ready);
  set('helper', ready ? 'good' : 'warn', h ? h.summary() : 'Not started');
  set('python', ready && s.usePython !== false ? 'good' : 'off', s.usePython === false ? 'Switched off (Settings)' : (ready ? 'Python ' + (info.python || '?') : 'Needs the helper'));
  set('windows', ready && info.desktop && s.useDesktop !== false ? 'good' : 'off', s.useDesktop === false ? 'Switched off (Settings)' : (ready ? (info.desktop ? 'Desktop controls on' : 'Not on this PC: ' + (info.desktop_why || 'Windows only')) : 'Needs the helper'));
  set('note', desk && desk.connected ? 'good' : 'off', s.desktop === false ? 'Switched off (Settings)' : (desk && desk.connected ? 'On your screen' : (ready ? 'Not open (Desktop button)' : 'Needs the helper')));
  set('clicker', s.useClicker === false ? 'off' : (ready ? 'look' : 'off'), s.useClicker === false ? 'Switched off (Settings)' : (ready ? 'Paired? The Debug page checks it' : 'Needs the helper'));
  set('files', ready ? 'good' : 'off', ready ? 'SpiderWorkspace' : 'Needs the helper');
  map.status = st;
  const list = root.querySelector('#bay_maplist');
  if (list) list.replaceChildren(...NODES.map((n) => {
    const li = el('li', 'k-' + (st[n.id] || {}).kind);
    li.append(el('span', 'bay-dot'), el('b', '', n.word), el('span', 'bay-mw', ' · ' + ((st[n.id] || {}).word || '')));
    li.addEventListener('click', () => { map.sel = n.id; showNode(n.id); drawMap(0); });
    return li;
  }));
}
const STATUS_COLOR = { good: 'green', work: 'blue', warn: 'yellow', bad: 'red', off: 'gray', look: 'yellow' };
// 6.5.5: the Helper blinks on each real message one of Spider's pages sends it, and again on the answer: a dot runs
// along the panel's line to the Helper (when the panel sent it) and on along the line to the part of this PC the
// message is for. Mission Control blinks on each real check from the Debug page. Nothing blinks without one.
const BLINK_MS = 900;
const PAGE_WORD = { 'panel.html': 'the panel', 'workbench.html': 'the Python workbench', 'sphere.html': 'SPHERE' };
export function opPart(op) {
  const o = String(op || '');
  if (/^(python|scripts|runs|requirements)\./.test(o)) return 'python';
  if (/^note\./.test(o)) return 'note';
  if (/^clicker\./.test(o)) return 'clicker';
  if (/^desktop\./.test(o)) return 'windows';
  if (/^(files|skills|tools|evidence|image|report|log)\./.test(o)) return 'files';
  return '';                                       // hello, ping, silk.verify, update, ... : the helper itself
}
function heardOnMap(m) {
  if (!map || !m) return;
  if (m.type === 'helper') {
    const s = map.said;
    if (m.dir === 'out') { s.n++; s.pages[m.page || '?'] = (s.pages[m.page || '?'] || 0) + 1; } else if (m.ok === false) s.bad++;
    s.last = { op: m.op, dir: m.dir, ok: m.ok, ms: m.ms, page: m.page, at: m.at || Date.now() };
    blink('helper', m);
  } else if (m.type === 'check' && m.what === 'mc') {
    map.mc = { ok: !!m.ok, status: m.status, ms: m.ms, at: m.at || Date.now() };
    blink('mc', m);
    refreshStatus().then(() => { if (map.sel === 'mc') showNode('mc'); if (mapShown() && calm()) drawMap(0); });   // its status says it at once
  }
}
function blinkPath(id, m) {
  if (id === 'mc') return [['pages2', 'mc'], ['mc', 'pages2']];        // the check went out and came back
  const legs = [];
  if (m.page === 'panel.html') legs.push(['panel', 'helper']);
  const part = opPart(m.op);
  if (part) legs.push(['helper', part]);
  return m.dir === 'in' ? legs.reverse().map(([a, b]) => [b, a]) : legs;
}
function blink(id, m) {
  const now = performance.now();
  map.blinks = map.blinks.filter((b) => now - b.t0 < BLINK_MS).slice(-11);
  const b = { id, ok: m.ok, t0: now, path: blinkPath(id, m) };
  map.blinks.push(b);
  map.blinked = (map.blinked || 0) + 1;
  map.trail.push({ id, op: m.op || '', dir: m.dir || '', ok: m.ok, page: m.page || '', path: b.path.map((x) => x.join('>')).join(' ') });
  if (map.trail.length > 30) map.trail.shift();
  if (!mapShown()) return;
  if (map.sel === id && (id === 'mc' || m.dir === 'in')) showNode(id);
  if (calm()) { drawMap(0); clearTimeout(map.calmT); map.calmT = setTimeout(() => drawMap(0), BLINK_MS); }   // lit, then not: nothing moves
  else startMap();
}
function blinking() { const now = performance.now(); return !!(map && map.blinks.some((b) => now - b.t0 < BLINK_MS)); }
function legPoints(a, b) {
  const e = EDGES.find(([x, y]) => (x === a && y === b) || (x === b && y === a));
  if (!e) return null;
  const pts = linePoints(e[0], e[1], e[2]);
  return e[0] === a ? pts : pts.slice().reverse();
}
function drawBlinks(ctx, P, col, fs) {
  const now = performance.now(), still = calm();
  for (const b of map.blinks) {
    const f = (now - b.t0) / BLINK_MS;
    if (f >= 1) continue;
    const c = b.ok === false ? col('red') : col('amber');
    const fade = still ? 0.9 : 1 - f * 0.6;
    const legs = b.path.map(([a, z]) => legPoints(a, z)).filter(Boolean);
    const at = Math.min(legs.length - 1, Math.floor(f * legs.length));
    ctx.save();
    ctx.setLineDash([]);
    legs.forEach((pts, i) => {
      if (!still && i > at) return;                // the dot has not got there yet
      ctx.strokeStyle = hexA(c, fade * (i === at || still ? 0.95 : 0.5));
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 3) ctx.quadraticCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y);
      else for (const pt of pts.slice(1)) ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    });
    if (!still && legs.length) {                   // the message itself, a dot on its way
      const pt = along(legs[at], f * legs.length - at);
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    // a ring around the part that got the message or made the check (still: drawn, not growing)
    const n = NODES.find((x) => x.id === b.id), p = map.pos[b.id];
    if (n && p) {
      const bw = Math.min(map.w * 0.315, ctx.measureText(n.word).width + 24) + 6, bh = fs + 18, g = still ? 0 : 7 * f;
      ctx.strokeStyle = hexA(c, still ? 0.9 : (1 - f) * 0.9);
      ctx.lineWidth = 1.6;
      roundRect(ctx, p.x - bw / 2 - g, p.y - bh / 2 - g, bw + 2 * g, bh + 2 * g, bh / 2 + g); ctx.stroke();
    }
    ctx.restore();
  }
}
// What the map shows (for the lab and the Debug page): how many messages and checks it has drawn
export function mapState() {
  return map ? { blinked: map.blinked || 0, blinking: blinking(), said: JSON.parse(JSON.stringify(map.said)), mc: map.mc ? Object.assign({}, map.mc) : null,
    trail: map.trail.map((x) => Object.assign({}, x)), at: { helper: map.pos.helper, mc: map.pos.mc } } : null;
}
function drawMap(t) {
  if (!map) return;
  const P = palette(document.body), ctx = map.ctx, w = map.w, h = map.h;
  const col = (name) => P[name] || P.gray;
  ctx.clearRect(0, 0, w, h);
  // lanes
  for (const l of LANES) {
    const x = w * l.x;
    const g = ctx.createLinearGradient(0, 0.08 * h, 0, h);
    g.addColorStop(0, hexA(P.blue, P.light ? 0.06 : 0.07)); g.addColorStop(1, hexA(P.blue, 0));
    ctx.fillStyle = g;
    roundRect(ctx, x - w * 0.155, 0.085 * h, w * 0.31, h * 0.9, 12); ctx.fill();
    ctx.fillStyle = P.ink2; ctx.font = `700 ${Math.max(8, w * 0.024)}px Bahnschrift, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText(l.word, x, 0.112 * h);
  }
  const live = liveEdges().map((e) => e.join('>'));
  const rel = (id) => map.sel === id || map.hover === id;
  // lines
  for (const [a, b, kind] of EDGES) {
    const p = map.pos[a], q = map.pos[b], K = KINDS[kind];
    if (!p || !q) continue;
    const on = live.includes(a + '>' + b);
    const lit = on || rel(a) || rel(b);
    ctx.save();
    ctx.strokeStyle = hexA(col(K.color), lit ? 0.95 : (P.light ? 0.4 : 0.32));
    ctx.lineWidth = on ? 2.4 : (lit ? 1.8 : 1.1);
    ctx.setLineDash(K.dash);
    if (on && !calm()) ctx.lineDashOffset = -((t || 0) / 40) % 30;
    const pts = linePoints(a, b, kind);
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 3) ctx.quadraticCurveTo(pts[1].x, pts[1].y, pts[2].x, pts[2].y);
    else for (const pt of pts.slice(1)) ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    if (on) {          // a packet travelling the line that carries the work now
      const k = calm() ? 0.5 : (((t || 0) / 1100) % 1);
      const pt = along(pts, k);
      ctx.setLineDash([]); ctx.fillStyle = col(K.color);
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  // parts
  const fs = Math.max(9, Math.min(11.5, w * 0.027));
  ctx.font = `600 ${fs}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const n of NODES) {
    const p = map.pos[n.id];
    const st = map.status[n.id] || { kind: 'off' };
    const bw = Math.min(w * 0.315, ctx.measureText(n.word).width + 24), bh = fs + 12;
    const sel = map.sel === n.id, hov = map.hover === n.id;
    ctx.strokeStyle = sel || hov ? col(n.color) : hexA(col(n.color), 0.55);
    ctx.lineWidth = sel ? 2 : 1;
    if (sel && !P.light) { ctx.shadowColor = hexA(col(n.color), 0.6); ctx.shadowBlur = 14; }
    roundRect(ctx, p.x - bw / 2, p.y - bh / 2, bw, bh, bh / 2);
    ctx.fillStyle = P.light ? '#ffffff' : P.surface; ctx.fill();          // opaque, so lines never run through a word
    ctx.shadowBlur = 0;
    if (sel) { ctx.fillStyle = hexA(col(n.color), P.light ? 0.14 : 0.22); ctx.fill(); }
    ctx.stroke();
    ctx.fillStyle = col(STATUS_COLOR[st.kind] || 'gray');
    ctx.beginPath(); ctx.arc(p.x - bw / 2 + 9, p.y, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.ink;
    ctx.fillText(n.word, p.x + 5, p.y + 0.5);
  }
  if (map.blinks.length) drawBlinks(ctx, P, col, fs);
}
// The points a line follows: a gentle curve between lanes; inside one lane, down a
// spine at the lane's left edge (each kind of line on its own track).
const SPINE = { ledger: 0, storage: 1, bc: 2 };
function linePoints(a, b, kind) {
  const p = map.pos[a], q = map.pos[b];
  const na = NODES.find((n) => n.id === a), nb = NODES.find((n) => n.id === b);
  if (na.lane === nb.lane && na.row >= 0 && nb.row >= 0) {
    const x = p.x - map.w * 0.145 + 4 * (SPINE[kind] || 0), half = map.w * 0.1;
    return [{ x: p.x - half, y: p.y }, { x, y: p.y }, { x, y: q.y }, { x: q.x - half, y: q.y }];
  }
  return [{ x: p.x, y: p.y }, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 + (p.y === q.y ? 0 : 0) }, { x: q.x, y: q.y }];
}
// a point part-way (0..1) along those points
function along(pts, k) {
  if (pts.length === 3) {
    const [p, m, q] = pts;
    return { x: (1 - k) * (1 - k) * p.x + 2 * (1 - k) * k * m.x + k * k * q.x, y: (1 - k) * (1 - k) * p.y + 2 * (1 - k) * k * m.y + k * k * q.y };
  }
  const seg = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(d); total += d; }
  let goal = k * total;
  for (let i = 1; i < pts.length; i++) {
    if (goal <= seg[i - 1] || i === pts.length - 1) { const f = seg[i - 1] ? Math.min(1, goal / seg[i - 1]) : 0; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f }; }
    goal -= seg[i - 1];
  }
  return pts[pts.length - 1];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function showNode(id) {
  const n = NODES.find((x) => x.id === id);
  const box = root.querySelector('#bay_mapinfo');
  if (!n || !box) return;
  const st = map.status[id] || {};
  box.replaceChildren();
  const h = el('div', 'bay-mi-h');
  h.append(el('b', '', n.word), el('span', 'bay-chip k-' + (st.kind || 'off'), st.word || ''), el('span', 'bay-file', n.file));
  box.append(h, el('p', '', n.what));
  const links = EDGES.filter((e) => e[0] === id || e[1] === id).map((e) => `${(NODES.find((x) => x.id === (e[0] === id ? e[1] : e[0])) || {}).word} (${KINDS[e[2]].word.split(' (')[0].toLowerCase()})`);
  if (links.length) box.append(el('p', 'bay-muted', 'Talks to: ' + links.join(', ') + '.'));
  // 6.5.5: what blinked
  const hhmm = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  if (id === 'helper') {
    const s = map.said, L = s.last;
    const from = Object.entries(s.pages).map(([pg, k]) => `${PAGE_WORD[pg] || pg} ${k}`).join(', ');
    box.append(el('p', 'bay-muted', s.n ? `Messages since this panel opened: ${s.n} (${from})${s.bad ? `, ${s.bad} with no good answer` : ''}. ` +
      `Last: ${L.op}${L.dir === 'in' ? `, answered${L.ok === false ? ' with a problem' : ''} in ${L.ms} ms` : ', waiting for its answer'} (${hhmm(L.at)}).`
      : 'No message to the helper since this panel opened: it blinks on each one.'));
  }
  if (id === 'mc') box.append(el('p', 'bay-muted', map.mc ? `Last check from the Debug page: ${map.mc.ok ? `answered ${map.mc.status} in ${map.mc.ms} ms` : 'no answer'} (${hhmm(map.mc.at)}).`
    : 'Not checked since this panel opened: it blinks on each check from the Debug page.'));
  const row = el('div', 'row');
  const g = SET.GROUPS.find((x) => x.id === n.set);
  if (g) { const b = el('button', 'small', `Its settings: ${g.title}`); b.onclick = () => api.openOwnPage('settings.html#' + g.id); row.append(b); }
  if (id === 'silk') { const b = el('button', 'small', 'Open the ledger'); b.onclick = () => api.showEvidence(''); row.append(b); }
  if (id === 'views' || id === 'mill') for (const [w, p] of (id === 'views' ? [['Open SPHERE', 'sphere.html']] : [['Open MILLENNIUM', 'millennium.html'], ['Open LEGO', 'lego.html'], ['Open Proof you can hold', 'owner-proof.html']])) { const b = el('button', 'small', w); b.onclick = () => api.openView(p); row.append(b); }
  if (id === 'pages2' || id === 'clicker' || id === 'mc') { const b = el('button', 'small', 'Debug page'); b.onclick = () => api.openOwnPage('debug.html'); row.append(b); }
  box.append(row);
}

// the key: colours, routes, badges, icons, ledger kinds, keys
function keyBlock() {
  const k = el('div', 'bay-key');
  const sec = (title, items) => {
    const d = el('div', 'bay-keysec');
    d.append(el('div', 'bay-keyh', title));
    const ul = el('ul');
    for (const it of items) { const li = el('li'); li.append(...it); ul.append(li); }
    d.append(ul);
    k.append(d);
  };
  const dot = (cls) => el('span', 'state-dot ' + cls);
  sec('What Spider is doing (the emblem, the line under the header, SPHERE)', Object.keys(STATE_WORD).map((s) => [dot('st-' + s), el('span', '', STATE_WORD[s])]));
  sec('Where a step goes (shown before it runs)', Object.entries(B.ROUTES).map(([r, x]) => [el('span', 'route ' + r, x.word), el('span', '', x.means)]));
  sec('MILLENNIUM: is it proven on this PC?', Object.entries(MEANING).map(([c, m]) => [el('span', 'bay-sq s-' + c), el('b', '', c + ' '), el('span', '', m)]));
  sec('Lines on the map', Object.values(KINDS).map((x) => [el('span', 'bay-line c-' + x.color + (x.dash.length ? ' dashed' : '')), el('span', '', x.word)])
    .concat([[el('span', 'bay-line c-amber'), el('span', '', 'Lit, with a dot running along it and a ring around the part: one real message to the helper (out, and back with the answer), or one check of Mission Control. Red: it did not get a good answer. With Reduce motion, lit for a moment without moving.')]]));
  sec('Badges', [
    [el('span', 'badge', 'AUTO'), el('span', '', 'Ordinary steps go ahead after the countdown (risky ones still wait).')],
    [el('span', 'badge practice', 'PRACTICE'), el('span', '', 'Spider plans and asks, but does nothing for real.')],
    [el('span', 'badge step', 'STEP'), el('span', '', 'Step by step: every step asks.')],
    [el('span', 'bay-risk caution', 'Take care'), el('span', '', 'A setting loosened: one extra click to change it.')],
    [el('span', 'bay-risk danger', 'Risky'), el('span', '', 'A protection off: you type YES to change it.')],
  ]);
  const icons = [['→', 'Spider proposes a step'], ['✓', 'A step worked'], ['✗', 'A step failed'], ['⛔', 'Blocked by a setting or a site rule'], ['↷', 'You skipped it'],
    ['⏱', 'Auto-allowed after the countdown'], ['⏸', 'Paused'], ['■', 'Stopped'], ['▶', 'Started'], ['↻', 'Replaying saved steps or retrying'], ['✎', 'A setting changed'],
    ['⚙', 'A note about your settings'], ['ℹ', 'Good to know'], ['⚠', 'Take care'], ['🔎', 'Checking something'], ['🔍', 'The reader saw nothing: what the AI\'s page shows, with a picture'], ['📚', 'Skills'], ['🎯', 'A guess (Spider keeps score)'], ['❓', 'Spider asks you']];
  sec('Icons in the log', icons.map(([i, w]) => [el('span', 'bay-ico', i), el('span', '', w)]));
  sec('Ledger kinds (Silk)', [['INTENT', 'What Spider is about to do'], ['DECISION', 'A yes, a no, a setting change: who decided'], ['RESULT', 'What happened'], ['NOTE', 'Something worth remembering'], ['SYSTEM', 'Start, stop, versions']]
    .map(([s, w]) => [el('span', 'silkk sk-' + s, s), el('span', '', w)]));
  sec('Keys', [['Alt+Shift+S', 'Open Spider (Chrome)'], ['Ctrl+Enter', 'Run the task you typed'], ['Ctrl+Alt+Home', 'Bring Spider\'s desktop note back (Windows)'], ['Ctrl+Alt+End', 'Stop Spider from anywhere (Windows)'], ['Tab, Enter, Space', 'Every button works from the keyboard']]
    .map(([s, w]) => [el('kbd', '', s), el('span', '', w)]));
  return k;
}

// ================================================================ EVERY SETTING
function fillSettings(body) {
  body.append(el('p', 'bay-p', 'All of Spider\'s settings, from the same list the Settings page is built from. Each says what it does, what it ships as and, for protections, what turning it off means. A change here is saved at once and written in the ledger. Loosening a protection still asks (your setting under Security checks).'));
  const tools = el('div', 'bay-setbar');
  const find = el('input');
  find.type = 'search'; find.placeholder = 'Find a setting (words, or its key)...'; find.id = 'bay_setfind';
  const only = el('label', 'bay-only');
  const oc = el('input'); oc.type = 'checkbox'; oc.id = 'bay_changed';
  only.append(oc, document.createTextNode(' Only the ones I changed'));
  const page = el('button', 'small', 'Open the Settings page');
  page.onclick = () => api.openOwnPage('settings.html');
  tools.append(find, only, page);
  body.append(tools);
  const count = el('p', 'bay-muted'); count.id = 'bay_setcount';
  body.append(count);
  const groups = el('div', 'bay-groups');
  body.append(groups);
  for (const g of SET.GROUPS) {
    const defs = SET.SETTINGS.filter((d) => d.group === g.id);
    if (!defs.length) continue;
    const d = el('details', 'bay-group');
    d.dataset.group = g.id;
    const sum = el('summary');
    sum.append(el('b', '', g.title), el('span', 'gcount', String(defs.length)));
    const inner = el('div', 'bay-gbody');
    inner.append(el('p', 'bay-muted', g.blurb));
    for (const def of defs) inner.append(settingRow(def));
    d.append(sum, inner);
    groups.append(d);
  }
  const how = el('details', 'bay-group');
  const hs = el('summary'); hs.append(el('b', '', 'Facts, not settings'), el('span', 'gcount', String(SET.HOW_IT_WORKS.length + SET.NOT_BUILT.length)));
  const hb = el('div', 'bay-gbody');
  hb.append(el('p', 'bay-muted', 'Things that are true about browsers and Windows, and what is not built: no switch can change these.'));
  for (const x of SET.HOW_IT_WORKS.concat(SET.NOT_BUILT)) { const p = el('p', 'bay-fact'); p.append(el('b', '', x.what + '. '), document.createTextNode(x.why)); hb.append(p); }
  how.append(hs, hb);
  groups.append(how);
  const filter = () => {
    const q = find.value.trim().toLowerCase();
    const cur = api.settings();
    let shown = 0;
    for (const row of groups.querySelectorAll('.bay-set')) {
      const def = SET.def(row.dataset.key);
      const changed = !SET.same(cur[def.key], def.default);
      const hit = (!q || row.dataset.words.includes(q)) && (!oc.checked || changed);
      row.classList.toggle('hidden', !hit);
      if (hit) shown++;
    }
    for (const gd of groups.querySelectorAll('.bay-group[data-group]')) {
      const any = gd.querySelector('.bay-set:not(.hidden)');
      gd.classList.toggle('hidden', !any);
      if (q || oc.checked) gd.open = !!any;
    }
    count.textContent = q || oc.checked ? `${shown} of ${SET.SETTINGS.length} settings shown.` : `${SET.SETTINGS.length} settings in ${SET.GROUPS.length} groups. ${changedCount()} changed from how Spider ships.`;
  };
  find.addEventListener('input', filter);
  oc.addEventListener('change', filter);
  filter();
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.settings) setTimeout(() => { refreshRows(); filter(); }, 50); });
}
function changedCount() { const cur = api.settings(); return SET.SETTINGS.filter((d) => !SET.same(cur[d.key], d.default)).length; }

function settingRow(def) {
  const row = el('div', 'bay-set');
  row.dataset.key = def.key;
  row.dataset.words = [def.key, def.label, def.help || '', def.offMeans || ''].join(' ').toLowerCase();
  const top = el('div', 'bay-settop');
  const lab = el('label', 'bay-setlabel', def.label);
  lab.htmlFor = 'bay_s_' + def.key;
  top.append(lab, el('span', 'bay-ctl'));
  row.append(top);
  if (def.help) row.append(el('div', 'bay-help', def.help));
  if (def.offMeans) row.append(el('div', 'bay-off', 'Off means: ' + def.offMeans));
  const meta = el('div', 'bay-meta');
  meta.append(el('span', '', 'Ships as: ' + SET.show(def.key, def.default)), el('code', '', def.key));
  row.append(meta);
  fillControl(row, def);
  return row;
}
// Settings changed somewhere else (a preset, the Settings page, your phone): each switch is brought up to date where
// it is, so a switch is never swapped out from under your mouse (a click on a switch that was just replaced is lost).
// A box you are typing in keeps what you typed. Rebuilt only for the AI lists, whose choices can change. (6.5.2)
function refreshRows() { for (const row of root.querySelectorAll('.bay-set')) syncControl(row, SET.def(row.dataset.key)); }

function syncControl(row, def) {
  const c = row.querySelector('#bay_s_' + def.key);
  if (!c || def.type === 'ai') { fillControl(row, def); return; }
  const v = api.settings()[def.key];
  const typing = document.activeElement === c && c.tagName === 'INPUT' && c.type !== 'checkbox';
  if (!typing) {
    switch (def.type) {
      case 'toggle': c.checked = v === true; break;
      case 'choice': c.value = v; break;
      case 'number': c.value = v == null ? '' : v; break;
      case 'list': case 'ais': c.value = Array.isArray(v) ? v.join(', ') : ''; break;
      case 'json': c.value = v && Object.keys(v).length ? JSON.stringify(v) : ''; break;
      default: c.value = v == null ? '' : v; if (def.secret) c.placeholder = v ? '(set, not shown)' : '';
    }
  }
  markRow(row, def, v);
}

// The row's "changed" mark and its risk word ("Risky", "Take care"), from the value it has now.
function markRow(row, def, v) {
  const r = SET.riskOf(def.key, v);
  row.classList.toggle('changed', !SET.same(v, def.default));
  const old = row.querySelector('.bay-risk');
  if (old && old.classList.contains(r)) return;
  if (old) old.remove();
  if (r !== 'safe') row.querySelector('.bay-settop').append(el('span', 'bay-risk ' + r, r === 'danger' ? 'Risky' : 'Take care'));
}

function fillControl(row, def) {
  const cur = api.settings();
  const v = cur[def.key];
  const box = row.querySelector('.bay-ctl');
  box.replaceChildren();
  const id = 'bay_s_' + def.key;
  let c;
  const opts = (list) => { for (const o of list) c.append(new Option(o.label, o.value, false, o.value === v)); };
  switch (def.type) {
    case 'toggle':
      c = el('input'); c.type = 'checkbox'; c.checked = v === true;
      c.addEventListener('change', () => change(row, def, c.checked));
      break;
    case 'choice':
      c = el('select'); opts(def.options);
      c.addEventListener('change', () => change(row, def, c.value));
      break;
    case 'ai':
      c = el('select');
      if (def.allowNone) c.append(new Option('nobody', '', false, v === ''));
      opts((cur.ais || []).map((n) => ({ value: n, label: n })));
      c.addEventListener('change', () => change(row, def, c.value));
      break;
    case 'number':
      c = el('input'); c.type = 'number'; c.min = def.min; c.max = def.max; if (def.step) c.step = def.step; c.value = v;
      c.addEventListener('change', () => change(row, def, c.value));
      break;
    case 'list': case 'ais':
      c = el('input'); c.type = 'text'; c.value = Array.isArray(v) ? v.join(', ') : ''; c.placeholder = 'comma separated';
      c.addEventListener('change', () => change(row, def, def.type === 'ais' ? c.value.split(/[\s,]+/).filter(Boolean) : c.value));
      break;
    case 'json':
      c = el('input'); c.type = 'text'; c.value = v && Object.keys(v).length ? JSON.stringify(v) : ''; c.placeholder = '{ }';
      c.addEventListener('change', () => change(row, def, c.value));
      break;
    default:
      c = el('input'); c.type = def.secret ? 'password' : 'text'; c.value = v == null ? '' : v;
      if (def.secret && v) c.placeholder = '(set, not shown)';
      c.addEventListener('change', () => change(row, def, c.value));
  }
  c.id = id;
  box.append(c);
  if (def.unit && def.type === 'number') box.append(el('span', 'bay-unit', def.unit));
  markRow(row, def, v);
}

async function change(row, def, raw) {
  const r = SET.validate(def.key, raw);
  if (!r.ok) { api.toast(r.error, 'warn'); fillControl(row, def); return; }
  const cur = api.settings();
  if (SET.same(cur[def.key], r.value)) return;
  const need = SET.confirmFor(def.key, cur[def.key], r.value);
  if (need && cur.confirmLoosening !== false) { askFirst(row, def, r.value, need); return; }
  await save(row, def, r.value);
}
async function save(row, def, value) {
  await api.save({ [def.key]: value });
  api.toast(`Saved. ${def.label}: ${SET.show(def.key, value)}`);
  fillControl(row, def);
}
// Loosening a protection: the same rule as the Settings page (one click, or type YES).
function askFirst(row, def, value, need) {
  const old = row.querySelector('.bay-ask');
  if (old) old.remove();
  const box = el('div', 'bay-ask');
  box.append(el('p', '', `${def.label}: ${SET.show(def.key, api.settings()[def.key])} → ${SET.show(def.key, value)}. ` + (need === 'type' ? 'This loosens a protection.' : 'Take care with this change.')));
  if (def.offMeans) box.append(el('p', 'bay-muted', 'What this means: ' + def.offMeans));
  const word = el('input'); word.type = 'text'; word.placeholder = 'Type YES'; word.className = 'bay-yes';
  const yes = el('button', 'small k-stop', 'Change it');
  const no = el('button', 'small', 'Cancel');
  const row2 = el('div', 'row');
  if (need === 'type') row2.append(word);
  row2.append(yes, no);
  box.append(row2, el('p', 'bay-muted', 'You can switch it back at any time. The change is written in Spider\'s ledger.'));
  row.append(box);
  const done = () => { box.remove(); fillControl(row, def); };
  no.onclick = done;
  yes.onclick = async (ev) => {
    if (!ev.isTrusted && api.settings().realClicksOnly !== false) return;     // only your own click (Security checks)
    if (need === 'type' && word.value.trim().toUpperCase() !== 'YES') { word.focus(); api.toast('Type YES to change it, or Cancel.', 'warn'); return; }
    box.remove();
    await save(row, def, value);
  };
  (need === 'type' ? word : yes).focus();
}

// ================================================================ QUICK CHECKS
function fillChecks(body) {
  body.append(el('p', 'bay-p', 'Each check says what it found, in words. Nothing here changes anything. The Debug page has the full set (Mission Control, the Clicker, your AIs).'));
  const out = el('ul', 'bay-checks');
  out.id = 'bay_checks';
  const row = el('div', 'row');
  const run = el('button', 'small go', 'Run the checks');
  const dbg = el('button', 'small', 'Open the Debug page');
  dbg.onclick = () => api.openOwnPage('debug.html');
  row.append(run, dbg);
  body.append(row, out);
  run.onclick = () => runChecks(out);
  runChecks(out);
}
async function runChecks(out) {
  out.replaceChildren(el('li', 'k-look', 'Checking...'));
  const items = [];
  const add = (kind, what, said) => { const li = el('li', 'k-' + kind); li.append(el('span', 'bay-dot'), el('b', '', what + ': '), el('span', '', said)); items.push(li); };
  const h = api.helper;
  if (h && h.ready) {
    const t0 = performance.now();
    try { await h.call('ping', {}, 5000); add('good', 'Helper', `${h.summary()} · answered in ${Math.round(performance.now() - t0)} ms`); } catch (e) { add('bad', 'Helper', 'Did not answer: ' + (e.message || e)); }
  } else add('warn', 'Helper', (h ? h.summary() : 'Not started') + '. The Helper button below says how to set it up.');
  const silk = api.silk && api.silk();
  if (silk) {
    try { const v = await silk.verify({ force: true }); add(v.ok ? 'good' : 'bad', 'Silk ledger', v.ok ? `Chain intact, ${v.count} entries` : (v.msg || 'The chain is broken')); } catch (e) { add('bad', 'Silk ledger', String(e.message || e)); }
  }
  try {
    const used = await chrome.storage.local.getBytesInUse(null);
    add(used > 50 * 1048576 ? 'warn' : 'good', 'Browser storage', `${kb(used)} used (unlimited storage is on, so Chrome does not cap it)`);
  } catch (e) { add('warn', 'Browser storage', 'Could not measure: ' + (e.message || e)); }
  const t = trail();
  const errs = t.filter((x) => x.what === 'error' && Date.now() - x.at < 3600000);
  add(errs.length ? 'warn' : 'good', 'Debug trail', `${t.length} events kept · ${errs.length} problem${errs.length === 1 ? '' : 's'} in the last hour` + (errs.length ? ` (last: ${errs[errs.length - 1].source})` : ''));
  const s = api.settings();
  const loose = SET.loosened(s).filter((x) => x.risk !== 'info');
  add(loose.length ? (loose.some((x) => x.risk === 'danger') ? 'bad' : 'warn') : 'good', 'Protections', loose.length ? `${loose.length} loosened: ${loose.slice(0, 3).map((x) => x.label).join(', ')}${loose.length > 3 ? '...' : ''}` : 'All at their safest');
  const e = api.engine && api.engine();
  add('good', 'Engine', e && (e.busy || e.looping) ? `Working: ${STATE_WORD[(e.live || {}).state] || 'busy'}` : 'Idle and ready');
  const mem = performance.memory;
  if (mem) add(mem.usedJSHeapSize > 300 * 1048576 ? 'warn' : 'good', 'Panel memory', `${kb(mem.usedJSHeapSize)} in use · open ${ago(Date.now() - bornAt)}`);
  out.replaceChildren(...items);
}

// ================================================================ DEVELOPER TOOLS
function fillDev(body) {
  body.append(el('p', 'bay-p', 'For finding problems and building Spider. Read-only, except the CDP console, which says so. Leave this bay out of a final version if you like.'));
  // extension facts
  const facts = el('dl', 'bay-facts');
  const fact = (k, v) => facts.append(el('dt', '', k), el('dd', '', v));
  const m = chrome.runtime.getManifest();
  fact('Extension ID', chrome.runtime.id);
  fact('Version', `${m.version} (manifest V${m.manifest_version}, Chrome ${m.minimum_chrome_version || '?'}+ needed)`);
  fact('Browser', (navigator.userAgent.match(/(Chrome|Edg)\/[\d.]+/g) || ['?']).join(' · '));
  fact('Permissions', (m.permissions || []).join(', '));
  fact('Reaches', (m.host_permissions || []).join(', '));
  fact('Settings schema', `${SET.SCHEMA} · ${SET.SETTINGS.length} settings`);
  const copy = el('button', 'small', 'Copy the extension ID');
  copy.onclick = () => navigator.clipboard.writeText(chrome.runtime.id).then(() => api.toast('Extension ID copied'));
  body.append(el('h4', 'bay-h', 'This extension'), facts, copy);
  // the page spider (lib/crawler.js): a test walk on the page you are looking at
  body.append(el('h4', 'bay-h', 'Page spider'));
  const twb = el('button', 'small', 'Test walk on the page you are looking at');
  twb.id = 'bay_testwalk';
  const two = el('p', 'bay-p', 'It visits a few links and buttons there and taps the air above them. Nothing is clicked, typed or written down. Only while Spider is idle; STOP ends it.');
  two.id = 'bay_testwalk_said';
  twb.onclick = async () => {
    const e = api.engine && api.engine();
    if (!e || !e.crawlTour) return;
    twb.disabled = true;
    try {
      let [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true, windowType: 'normal' });
      if (!t || !/^(https?|file):/i.test(t.url || '')) [t] = (await chrome.tabs.query({ active: true, windowType: 'normal' })).filter((x) => /^(https?|file):/i.test(x.url || ''));
      if (!t) { two.textContent = 'Open a web page in a tab first (not a browser page or one of Spider\'s own).'; return; }
      const r = await e.crawlTour(t.id);
      let where = t.url;
      try { where = new URL(t.url).host || t.url; } catch (err) { /* keep the address */ }
      two.textContent = r.ok ? `It visited ${r.n} thing${r.n === 1 ? '' : 's'} on ${where}. Nothing was clicked.` : `No walk: ${r.why}.`;
    } catch (err) { two.textContent = 'The test walk did not work: ' + (err.message || err); }
    finally { twb.disabled = false; }
  };
  body.append(twb, two);
  // storage
  body.append(el('h4', 'bay-h', 'Browser storage, by name'));
  const sl = el('div', 'bay-list'); sl.id = 'bay_store';
  const sv = el('pre', 'code hidden');
  const srow = el('div', 'row');
  const sr = el('button', 'small', 'Refresh');
  srow.append(sr);
  body.append(srow, sl, sv);
  const showStore = async () => {
    const all = await chrome.storage.local.get(null);
    const keys = Object.keys(all).sort();
    sl.replaceChildren(...keys.map((k) => {
      const size = JSON.stringify(all[k] ?? null).length;
      const d = el('button', 'bay-item');
      d.append(el('span', 'bay-k', k), el('span', 'bay-v', kb(size)));
      d.onclick = () => {
        let v = all[k];
        if (k === 'settings') v = SET.exportJson ? JSON.parse(SET.exportJson(v)) : v;      // secrets left out
        sv.textContent = JSON.stringify(v, null, 2).slice(0, 20000);
        sv.classList.remove('hidden');
      };
      return d;
    }));
  };
  sr.onclick = showStore;
  showStore().catch(() => {});
  // tabs
  body.append(el('h4', 'bay-h', 'Tabs'));
  const tl = el('div', 'bay-list');
  const trow = el('div', 'row');
  const tr = el('button', 'small', 'Refresh');
  trow.append(tr);
  body.append(trow, tl);
  const tabSel = el('select');
  const showTabs = async () => {
    const tabs = await chrome.tabs.query({});
    const targets = await chrome.debugger.getTargets().catch(() => []);
    const att = new Set(targets.filter((x) => x.attached && x.tabId).map((x) => x.tabId));
    tl.replaceChildren(...tabs.map((t) => {
      const d = el('div', 'bay-item');
      let host = ''; try { host = new URL(t.url || '').host; } catch (e) { host = ''; }
      d.append(el('span', 'bay-k', '#' + t.id), el('span', 'bay-v', `${(t.title || '').slice(0, 44)}${host ? ' · ' + host : ''}`), el('span', 'bay-chip ' + (att.has(t.id) ? 'k-work' : 'k-off'), att.has(t.id) ? 'debugger on' : 'free'));
      return d;
    }));
    const web = tabs.filter((t) => /^https?:/.test(t.url || ''));
    tabSel.replaceChildren(...(web.length ? web.map((t) => new Option(`#${t.id} ${(t.title || '').slice(0, 36)}`, t.id))
      : [new Option('No web page open: open one, then Refresh', '')]));
    tabSel.disabled = !web.length;
  };
  tr.onclick = showTabs;
  showTabs().catch(() => {});
  // live channels
  body.append(el('h4', 'bay-h', 'Live channels'));
  body.append(el('p', 'bay-muted', '"spider" carries what the engine is doing to SPHERE and MILLENNIUM; "spider-debug" carries the debug trail. Watching does not change anything.'));
  const cl = el('div', 'bay-list bay-mono'); cl.id = 'bay_chan';
  const crow = el('div', 'row');
  const watch = el('label', 'bay-only');
  const wc = el('input'); wc.type = 'checkbox';
  watch.append(wc, document.createTextNode(' Watch both channels'));
  const clr = el('button', 'small', 'Clear');
  crow.append(watch, clr);
  body.append(crow, cl);
  let chans = [];
  wc.addEventListener('change', () => {
    for (const c of chans) c.close();
    chans = [];
    if (!wc.checked) return;
    for (const name of ['spider', DEBUG_CHANNEL]) {
      try {
        const c = new BroadcastChannel(name);
        c.onmessage = (ev) => {
          const d = ev.data || {};
          const line = el('div', 'bay-item');
          line.append(el('span', 'bay-k', new Date().toTimeString().slice(0, 8)), el('span', 'bay-v', `${name} · ${d.type || d.t || d.what || '?'} · ${JSON.stringify(d).slice(0, 160)}`));
          cl.prepend(line);
          while (cl.children.length > 120) cl.lastChild.remove();
        };
        chans.push(c);
      } catch (e) { /* not available */ }
    }
  });
  clr.onclick = () => cl.replaceChildren();
  // CDP console
  body.append(el('h4', 'bay-h', 'CDP console'));
  body.append(el('p', 'bay-warn', 'DEV: sends one Chrome DevTools Protocol command straight to a tab, without Spider\'s cards or your settings. Only while Spider is not working; only your own click; written in the ledger as your decision.'));
  const method = el('input'); method.type = 'text'; method.placeholder = 'Method, e.g. Runtime.evaluate or Page.captureScreenshot'; method.className = 'bay-wide';
  const params = el('input'); params.type = 'text'; params.placeholder = 'Params as JSON, e.g. {"expression":"document.title"}'; params.className = 'bay-wide';
  const crow2 = el('div', 'row');
  const send = el('button', 'small k-stop', 'Send');
  crow2.append(tabSel, send);
  const res = el('pre', 'code');
  res.textContent = 'Nothing sent yet.';
  body.append(method, params, crow2, res);
  send.onclick = async (ev) => {
    if (!ev.isTrusted) return;
    const e = api.engine && api.engine();
    if (e && (e.busy || e.looping)) { res.textContent = 'Spider is working: try again when it is idle (it shares the tab\'s debugger).'; return; }
    const tabId = Number(tabSel.value), m2 = method.value.trim();
    if (!tabId || !/^[A-Z][A-Za-z]+\.[a-zA-Z]+$/.test(m2)) { res.textContent = 'Pick a tab and type a method like Page.reload.'; return; }
    let p = {};
    try { p = JSON.parse(params.value.trim() || '{}'); } catch (err) { res.textContent = 'Params are not valid JSON: ' + err.message; return; }
    // the warning above promises this is written down: when the ledger cannot take it, nothing is sent
    const silk = api.silk && api.silk();
    try {
      if (!silk || !silk.writable()) throw new Error('the ledger is not writable');
      await silk.append('KEEPER', 'DECISION', `DEV CDP ${m2} on tab ${tabId} (owner's bay)`);
    } catch (err) { res.textContent = `Nothing sent: ${err.message || err}, and this console only works when its use is written in the ledger.`; return; }
    let attached = false;
    try {
      try { await chrome.debugger.attach({ tabId }, '1.3'); attached = true; } catch (err) { if (!/already attached/i.test(String(err.message || err))) throw err; }
      const r = await chrome.debugger.sendCommand({ tabId }, m2, p);
      const txt = JSON.stringify(r, null, 2) || '(no result)';
      res.textContent = txt.length > 20000 ? txt.slice(0, 20000) + '\n...(cut)' : txt;
    } catch (err) { res.textContent = 'Error: ' + (err.message || err); }
    finally { if (attached) await chrome.debugger.detach({ tabId }).catch(() => {}); }
  };
}

// ================================================================ SERIAL AND FUN
const HISTORY = [
  ['6.6', 'One Spider: every part of Caveman Focus on one board in the owner\'s bay, Spider in the middle (what is in Spider, what talks to it, blinking only when it really does, and what has not joined yet, each with its proof and next step; you choose which joins next). A swarm task stops on its own row (■), from the panel, SPHERE or your phone ("stop 2"), while the others carry on. Who am I, on the Debug page: the files Chrome loaded checked against the list this version shipped, the helper\'s too, and any other Spider copy that called the helper. MILLENNIUM says what needs work, each piece with its next repair (ask Spider "which parts of you aren\'t working?"), and colours each piece the moment its own test finishes during Prove it. No one\'s name is in Spider\'s files any more: your own credits line stays on this PC.'],
  ['6.5.5', 'Every screen: when an AI answers where Spider\'s reader cannot see (inside a shadow root or a frame), Spider looks deeper at once, says so with a picture of the AI\'s page and an eye on the board, and the next AI takes over instead of after the whole wait (a new setting can use that text); each wait for the page after a step is a ripple at Page that snaps shut the moment the page settles; the owner\'s map blinks on each real message to the helper and each Mission Control check; before the first task Spider rests on the board with a soft blue glow. The page\'s Find test runs again in Prove it.'],
  ['6.5.4', 'The page spider, natural: each foot stays where it lands, the body turns to face the thing before the tap, and at Pace each walk is timed to how long that step really takes; it no longer vanishes behind a page\'s pop-up, after Back and Forward, a reload, a tab change or sleep, and the Debug page says what it is doing and what it mended. Read site can look for words on every page (Look for), with sparkles on the web.'],
  ['6.5.3', 'Every mode on the board: Research site by site (a dot per site, green read, grey a rule said no or too little text, red could not read, and the passages kept drawn back from their page); Find tools tool by tool (green ready to run, amber needs something first); the Boba loop run by run (a ring around AI that stays across the runs, a bar where STOP stopped it, and the light says where the loop is between runs); the AI\'s plan ahead in the step list and on SPHERE (a stopped step stays struck through, with why); a command from afar as four moves told apart (heard, written in the ledger, started, answered). No setting changed.'],
  ['6.5.2', 'Checked against everything the owner asked for: nothing was ever silently narrowed (4.0 to 6.5.1 compared); the page spider keeps pace and walks ahead, so it no longer slows Spider down (about 0.03 seconds a step; a PC already on Normal keeps it); "Fully autonomous" names all 15 things it leaves as they are, each linked to its setting; "Installing Python packages" counted as a protection; site memory\'s two fixed limits are settings; pictures and live messages to your phone, what the SPHERE website is told and the steps Spider\'s own brain chose are drawn on "Spider at work"; narrow windows fixed on every page.'],
  ['6.5.1', 'Every move, everywhere: a light that says what Spider does and for how long without anything moving (SPHERE says "Unknown" when the panel goes quiet), a thread per AI, reader and channel, the Clock as a clock face, a gold star on learned steps used again, STOP freezes every bead where it was, a refused command stops at the gate halfway, guesses dotted until settled, the stage clock (how long each answer took) and the Stop timing, a film of the last task, and a check on every change that nothing is silently removed or re-restricted.'],
  ['6.5', 'Spider at work: every move on screen. Each move Spider makes (a step and its result, each AI asked and its answer, your yes or no, a page read, a skill learned or replayed, a guess, a schedule coming due, a phone alert, a command from afar, Pause, STOP and the end) runs as a bead of light between Spider and the place it went, in the panel and bigger on SPHERE, with its words underneath and a key; nothing moves without a real move, and Less motion or a hidden panel draws it all at rest'],
  ['6.4', 'Several readers on one site: Read site reads up to 16 pages at once, each reader with its own spider, taking turns at the site so it is never asked sooner than the pause you set; Pause works in Read site; Spider learns before it says it is free; blended in every fix of the 6.3.1 stability candidate (true outcomes for tasks, loops and site reads, Stop and Pause during start-up and before each click or keystroke, schedules claimed once, a second panel never cuts off a live task, quoted searches kept whole, phone alerts only counted when accepted, helper 3.1.2 updates that roll back) with nothing removed and no new limits'],
  ['6.3', 'What changed: Spider remembers each site it reads (codes, never words), and the next read shows the new, changed and broken pages on the web and at the top of the file; a schedule can read a site again and tell you when it changes'],
  ['6.2', 'Spider\'s web: watch Read site draw the site as an orb web, a knot for each page and a thread for each link, with the spider walking the real threads to each page it reads'],
  ['6.1', 'Live from afar and on every screen: each step to your phone, a picture of the page when you ask, a live wall of the swarm\'s pages, and the swarm on SPHERE and the website'],
  ['6.0', 'Swarm, brains and remote control: several tasks at once, Spider\'s own brain and a local AI, commands from your phone and the SPHERE website, and a switch for every limit'],
  ['5.2', 'The spider on the page: watch it walk to each link, box and button before Spider uses it, tap, type, and leave when the task ends'],
  ['5.1', 'SPHERE live: the SPHERE website can show what Spider is doing, only after your yes'],
  ['5.0', 'Living Network: the living emblem, where each step goes before it runs, the step timeline and Evidence, this bay, SPHERE and MILLENNIUM upgrades, one look on every page'],
  ['4.3.1', 'The five 4.0.1 fixes brought back onto 4.3'],
  ['4.3', 'No fixed waits: Spider watches the page until it is still'],
  ['4.2', 'Faster, and it checks its own work'],
  ['4.1', 'Every security check has a switch too'],
  ['4.0.1', 'Five fixes found by debugging (note snap-back, desktop keys, debug trail, Clicker, look-alike sites)'],
  ['4.0', 'Every setting and limit, with a switch: the Settings and Debug pages'],
  ['3.1', 'Spider on your desktop: the note'],
  ['3.0', 'Rebuilt and perfected from 2.6.1: one Caveman Focus look'],
  ['2.6', 'LEGO, and SPHERE spins with the website'],
  ['2.5', 'Starter skills, whole-repo skills, guessing that learns'],
  ['2.4', 'Self-learning skills, vision, desktop controls, schedules'],
  ['2.3', 'SPIDER × SPHERE × MILLENNIUM'],
  ['2.2', 'The Boba work loop and auto-allow'],
];
const SAYS = [
  'I read the page before I touch it.',
  'I remember a site by its fingerprints, not its words. That is enough to spot what changed.',
  'Every step goes in the silk. Even the boring ones.',
  'Risky steps wait for your click. That is how I ship, and you can see every switch.',
  'No fixed waits: I watch the page until it is still, then I move.',
  'Passwords and card numbers? You type those. That is how I ship.',
  'If I am guessing, I say so, and I keep score so my guesses get better.',
  'Nothing leaves the building without your yes.',
  'I learned that form. Next time I replay it, and you still say yes.',
  'Built for 4 GB of RAM and a 1366×768 screen. If it works there, it works.',
  'Eight legs, one panel, zero monthly bills.',
  'Watch my legs: I walk to it before I touch it, so nothing I click is a surprise.',
  'Send me "status" from your phone and I answer there. "stop" always works, PIN or not.',
  'Five tasks? Five spiders. Every one of them still asks for your Allow.',
  'Easy steps I think through myself. The hard ones go to the brain you picked.',
  'Send me "live" and follow every step from your phone. Send "quiet" and I hush.',
  'Every web I spin is a map of where I have been. Gold where I read, red where the page was gone.',
  'Three spiders on one web, and we still queue politely at the door.',
];
function fillFun(body) {
  const plate = el('div', 'bay-plate');
  const cv = el('canvas', 'bay-plate-emblem');
  const ser = el('div', 'bay-serial', 'SPDR-····-····-····');
  ser.id = 'bay_serial';
  const who = el('div', 'bay-plate-sub', `Spider ${R.VERSION} · Caveman Focus`);
  plate.append(cv, el('div', 'bay-plate-text'));
  plate.lastChild.append(el('div', 'bay-plate-k', 'SERIAL'), ser, who);
  body.append(plate);
  drawPlate(cv, 0);
  serialOf(chrome.runtime.id).then((s) => { ser.textContent = s; });
  let clicks = 0;
  ser.title = 'This Spider\'s serial, made from its extension ID. Not a secret, not a licence: a name for this copy.';
  ser.addEventListener('click', () => { if (++clicks % 5 === 0) spin(cv); });
  // versions and counters
  const facts = el('dl', 'bay-facts');
  facts.id = 'bay_counts';
  body.append(el('h4', 'bay-h', 'This copy'), facts);
  counters(facts);
  body.append(el('h4', 'bay-h', 'How Spider grew'));
  const hl = el('ol', 'bay-history');
  for (const [v, w] of HISTORY) { const li = el('li', v === HISTORY[0][0] ? 'now' : ''); li.append(el('b', '', v), el('span', '', w)); hl.append(li); }
  body.append(hl);
  body.append(el('h4', 'bay-h', 'Spider says'));
  const q = el('blockquote', 'bay-quote', SAYS[Math.floor(Math.random() * SAYS.length)]);
  const more = el('button', 'small', 'Another one');
  let qi = 0;
  more.onclick = () => { qi = (qi + 1) % SAYS.length; q.textContent = SAYS[qi]; };
  body.append(q, more);
  body.append(el('h4', 'bay-h', 'Credits'));
  const cr = el('div', 'bay-credits');
  // 6.6: no one's name in Spider's files (its repository is public); the owner's own line comes from Settings, on this PC only
  const own = String((api.settings() || {}).creditsLine || '').trim();
  cr.append(el('p', '', 'Caveman Focus (CF-0).'));
  if (own) cr.append(el('p', 'bay-own', own));
  else cr.append(el('p', 'bay-muted', 'Your own line here: Settings, Look and feel, "Your own line in the credits" (kept on this PC only).'));
  cr.append(el('p', 'bay-muted', 'Spider · SPHERE · MILLENNIUM · LEGO · Boba · Mission Control · Auto Clicker'),
    el('p', 'bay-muted', 'Built for the HP: Windows 10, 4 GB of RAM, one 1366×768 screen, $0 a month. Fonts that Windows already has; nothing downloaded.'));
  body.append(cr);
}
async function serialOf(id) {
  try {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(id))));
    const hex = [...h.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const v = String(R.VERSION).split('.').concat(['0', '0']).slice(0, 2).join('');
    return `SPDR-${v.padEnd(4, '0')}-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
  } catch (e) { return 'SPDR-' + String(id).slice(0, 12).toUpperCase(); }
}
function drawPlate(cv, t, turn = 0) {
  const s = 64, dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== s * dpr) { cv.width = cv.height = s * dpr; cv.style.width = cv.style.height = s + 'px'; }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, s, s);
  const P = palette(document.body);
  ctx.save(); ctx.translate(s / 2, s / 2); ctx.rotate(turn); ctx.translate(-s / 2, -s / 2);
  drawSpider(ctx, s / 2, s / 2 + 1, s * 0.92, { color: P.blue, eye: P.gold, kind: turn ? 'work' : 'still', t, light: P.light });
  ctx.restore();
}
function spin(cv) {
  if (calm()) { api.toast('🕸 Spider waves (Calm is on, so it waves without moving).', 'info'); return; }
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / 1400); drawPlate(cv, t, k * Math.PI * 2); if (k < 1) requestAnimationFrame(step); else drawPlate(cv, 0); };
  requestAnimationFrame(step);
  api.toast('🕸 Wheee.', 'info');
}
async function counters(facts) {
  const add = (k, v) => facts.append(el('dt', '', k), el('dd', '', v));
  const h = api.helper, info = (h && h.info) || {};
  add('Spider', R.VERSION);
  add('Helper', h && h.ready ? `${info.version || '?'} · Python ${info.python || '?'} · ${info.os || info.platform || ''}` : (h ? h.summary() : '-'));
  add('Spider Desktop', info.desknote ? 'Ready on this PC' : (h && h.ready ? 'Not on this PC (needs tkinter)' : '-'));
  add('Settings', `${SET.SETTINGS.length} in ${SET.GROUPS.length} groups (schema ${SET.SCHEMA}) · ${changedCount()} changed`);
  const silk = api.silk && api.silk();
  if (silk) add('Silk ledger', `${silk.count} entries`);
  try { const hist = await R.loadTaskHistory(); add('Tasks remembered', String(hist.length)); } catch (e) { /* */ }
  try { const tools = await R.loadTools(); add('Tools Spider knows', String(Object.keys(tools || {}).length)); } catch (e) { /* */ }
  const st = api.state();
  add('This panel', `open ${ago(Date.now() - bornAt)} · ${st.log.length} log line${st.log.length === 1 ? '' : 's'}`);
}

// For tests and curious Keepers: window.spiderBay
if (typeof window !== 'undefined') window.spiderBay = { one: () => (one ? one.state() : null), onePick: (id) => one && one.pick(id), open: openSection, sections: () => SECTIONS.map((s) => s.id), nodes: () => NODES.map((n) => n.id), status: () => (map ? map.status : null) };
export { NODES, EDGES, KINDS, SECTIONS, TIPS, HISTORY, serialOf };
