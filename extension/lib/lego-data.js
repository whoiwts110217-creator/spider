// lego-data.js -- made by tools/make_lego.py from the real code. Do not edit by hand:
// run  python tools/make_lego.py  after changing files.
export const LAYERS = [
 {
  "id": "foundation",
  "name": "Foundation",
  "about": "Small shared pieces everything stands on: waits that stay on time, the silk ledger, and the records Spider keeps."
 },
 {
  "id": "hands",
  "name": "Hands and eyes",
  "about": "How Spider sees and touches a web page the way a person does: reading it, clicking, typing, scrolling. And the spider you can watch on the page while it does."
 },
 {
  "id": "brains",
  "name": "Brains",
  "about": "Talking to your web AIs in your own browser, and turning pages and answers into one clear step at a time. Since 6.0 also Spider's own brain (no AI) and an AI program on this PC."
 },
 {
  "id": "engine",
  "name": "Engine",
  "about": "The worker. It runs a task step by step: look, ask the AI, ask you, act, write it down, repeat."
 },
 {
  "id": "learning",
  "name": "Learning",
  "about": "Skills it learns by doing or is given, and its guesses with their score."
 },
 {
  "id": "own",
  "name": "Runs on its own",
  "about": "Schedules, page watchers and notifications. The browser wakes Spider at the right time. Since 6.0 your phone and the SPHERE website can reach it too, through your switches; since 6.1 it can tell your phone each step and send a picture of the page."
 },
 {
  "id": "helper",
  "name": "Helper on your PC",
  "about": "A small Python program the browser starts: Python runs, files, and the Windows desktop. Spider Desktop, the note on your screen, links to it."
 },
 {
  "id": "controls",
  "name": "Your controls (4.0, 4.1)",
  "about": "Every setting, limit and security check in one list, each with a switch; the rules that decide what may happen by itself; and the pages where you see and change them."
 },
 {
  "id": "proof",
  "name": "Proof",
  "about": "The tests that prove each piece works, and the rules that turn results into colours. Since 6.6.1, each piece's code line by line, proving one piece again, and your checklist P00-P16 filled from evidence."
 },
 {
  "id": "look",
  "name": "The look (5.0)",
  "about": "One look on every page: the colours and type, the light theme and calm mode, the Spider emblem that shows what it is doing, the step timeline, and the owner's bay with the map and key of every part. Since 6.2, Spider's web: the site Read site reads, drawn as it reads it. Since 6.3, what changed: Spider remembers each site it read (codes, never words) and rings what is new, changed or broken on the next read. Since 6.4, several readers at once, each with its own spider on the web, taking turns at the site."
 },
 {
  "id": "views",
  "name": "What you see",
  "about": "The panel you work in, and the map, the board, the Python workbench and this Lego manual. Since 6.6.1, Proof you can hold: the checklist, every check's last proof and the HP test sheet."
 }
];

export const FILES = [
 {
  "path": "extension/lib/util.js",
  "name": "util.js",
  "layer": "foundation",
  "lines": 225,
  "role": "Small shared helpers.",
  "snaps": [],
  "holds": [
   "extension/lib/ai.js",
   "extension/lib/brain.js",
   "extension/lib/desktop.js",
   "extension/lib/engine-actions.js",
   "extension/lib/engine-crawl.js",
   "extension/lib/engine-loop.js",
   "extension/lib/engine-replay.js",
   "extension/lib/engine-research.js",
   "extension/lib/engine-swarm.js",
   "extension/lib/engine.js",
   "extension/lib/live.js",
   "extension/lib/local-ai.js",
   "extension/lib/records.js",
   "extension/lib/remote.js",
   "extension/lib/schedule.js",
   "extension/lib/selftest.js",
   "extension/lib/silk.js",
   "extension/lib/skills.js",
   "extension/lib/tab.js",
   "extension/lib/web-memory.js",
   "extension/millennium.js",
   "extension/panel.js",
   "extension/sphere.js",
   "extension/sw.js",
   "extension/welcome.js"
  ],
  "bricks": []
 },
 {
  "path": "extension/lib/timer-worker.js",
  "name": "timer-worker.js",
  "layer": "foundation",
  "lines": 3,
  "role": "Keeps Spider's waits on time even when its window is hidden.",
  "snaps": [],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/lib/silk.js",
  "name": "silk.js",
  "layer": "foundation",
  "lines": 296,
  "role": "The ledger, inside the browser.",
  "snaps": [
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lib/selftest.js",
   "extension/lib/settings-store.js",
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "SK-CHAIN",
   "SK-TAMPER",
   "UI-SILK",
   "SEC-SWITCH",
   "SEC-LEDGERCHECK"
  ]
 },
 {
  "path": "extension/lib/records.js",
  "name": "records.js",
  "layer": "foundation",
  "lines": 212,
  "role": "What Spider keeps on this PC besides silk: * tool records: tools and skills Spider found, how to run them, and the proof that they worked (Found -> Understood -> Available -> Tested -> Reusable) * evidence: which capabil",
  "snaps": [
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/debug.js",
   "extension/lib/again.js",
   "extension/lib/bay.js",
   "extension/lib/desktop.js",
   "extension/lib/engine-actions.js",
   "extension/lib/engine-loop.js",
   "extension/lib/engine-research.js",
   "extension/lib/engine.js",
   "extension/lib/guess.js",
   "extension/lib/helper.js",
   "extension/lib/notify.js",
   "extension/lib/selftest.js",
   "extension/lib/skills.js",
   "extension/lib/status.js",
   "extension/millennium.js",
   "extension/owner-proof.js",
   "extension/panel.js",
   "extension/sphere.js",
   "extension/workbench.js"
  ],
  "bricks": [
   "AG-RECOVER",
   "TL-RECORD",
   "TL-STAGES",
   "UI-AGAIN"
  ]
 },
 {
  "path": "extension/lib/tab.js",
  "name": "tab.js",
  "layer": "hands",
  "lines": 363,
  "role": "One browser tab, driven the way a person drives it.",
  "snaps": [
   "extension/lib/crawler.js",
   "extension/lib/dom.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/debug.js",
   "extension/lib/ai.js",
   "extension/lib/engine-crawl.js",
   "extension/lib/engine-research.js",
   "extension/lib/engine.js",
   "extension/lib/selftest.js"
  ],
  "bricks": [
   "BR-TAB",
   "BR-CLICK",
   "BR-COMBO",
   "BR-TYPE",
   "BR-KEY",
   "BR-NAV",
   "FAST-SETTLE"
  ]
 },
 {
  "path": "extension/lib/dom.js",
  "name": "dom.js",
  "layer": "hands",
  "lines": 780,
  "role": "Spider's eyes and fingers inside a page, including open Shadow DOMs.",
  "snaps": [],
  "holds": [
   "extension/lib/tab.js",
   "extension/panel.js"
  ],
  "bricks": [
   "BR-READ",
   "BR-SHADOW",
   "BR-FIND",
   "BR-SCROLL",
   "BR-CARD",
   "BR-POPUP",
   "POL-SECRET",
   "VIS-LOOK",
   "AI-SAW",
   "TL-SKILLMD",
   "FAST-SETTLE",
   "FAST-EXPECT",
   "SEC-SWITCH",
   "SEC-PAGECLICK"
  ]
 },
 {
  "path": "extension/lib/semantic-controls.js",
  "name": "semantic-controls.js",
  "layer": "hands",
  "lines": 40,
  "role": "Semantic targeting: exact identity, no positional guessing.",
  "snaps": [],
  "holds": [
   "extension/lib/brain.js",
   "extension/lib/engine-crawl.js",
   "extension/lib/engine-replay.js",
   "extension/lib/engine.js",
   "extension/lib/skills.js"
  ],
  "bricks": []
 },
 {
  "path": "extension/lib/crawler.js",
  "name": "crawler.js",
  "layer": "hands",
  "lines": 1378,
  "role": "The spider you can watch on the page while Spider works.",
  "snaps": [],
  "holds": [
   "extension/lib/engine-crawl.js",
   "extension/lib/tab.js"
  ],
  "bricks": [
   "BR-POPUP",
   "UI-CRAWL"
  ]
 },
 {
  "path": "extension/lib/ai.js",
  "name": "ai.js",
  "layer": "brains",
  "lines": 472,
  "role": "Talking to web AIs (ChatGPT, Claude, Gemini, Copilot, Perplexity, DeepSeek, Grok, Mistral, or any site described in adapters.json) in YOUR browser, with YOUR logins.",
  "snaps": [
   "extension/lib/debug.js",
   "extension/lib/tab.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lib/engine-loop.js",
   "extension/lib/engine.js",
   "extension/lib/local-ai.js",
   "extension/lib/selftest.js",
   "extension/panel.js",
   "extension/settings.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "AI-CHAT",
   "VIS-LOOK",
   "AI-SAW",
   "AI-LOCAL",
   "FAST-QUICK"
  ]
 },
 {
  "path": "extension/lib/brain.js",
  "name": "brain.js",
  "layer": "brains",
  "lines": 745,
  "role": "How Spider thinks, cheaply.",
  "snaps": [
   "extension/lib/semantic-controls.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/debug.js",
   "extension/lib/bay.js",
   "extension/lib/engine-loop.js",
   "extension/lib/engine-research.js",
   "extension/lib/engine.js",
   "extension/lib/policy.js",
   "extension/lib/selftest.js",
   "extension/lib/skills.js",
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "BR-READ",
   "AI-CROSSCHECK",
   "AG-PLAN",
   "AG-REPAIR",
   "LOOP-BOBA",
   "TL-REUSE",
   "TL-SKILLMD",
   "SET-ABILITY",
   "FAST-PLANDONE",
   "FAST-QUICK",
   "FAST-PLAN",
   "UI-ROUTE"
  ]
 },
 {
  "path": "extension/adapters.json",
  "name": "adapters.json",
  "layer": "brains",
  "lines": 68,
  "role": "How to talk to each AI site: where to type, the send button, where the answer appears.",
  "snaps": [],
  "holds": [],
  "bricks": [
   "AI-CHAT",
   "AI-SITES"
  ]
 },
 {
  "path": "extension/lib/instinct.js",
  "name": "instinct.js",
  "layer": "brains",
  "lines": 243,
  "role": "Spider's own brain: plain steps, done without any AI.",
  "snaps": [],
  "holds": [
   "extension/lib/engine.js"
  ],
  "bricks": [
   "AI-OWN"
  ]
 },
 {
  "path": "extension/lib/local-ai.js",
  "name": "local-ai.js",
  "layer": "brains",
  "lines": 152,
  "role": "An AI program on this PC as Spider's brain (6.0): Ollama, LM Studio, llama.cpp's server, or anything that speaks the OpenAI chat API.",
  "snaps": [
   "extension/lib/ai.js",
   "extension/lib/debug.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/debug.js",
   "extension/lib/engine.js",
   "extension/lib/selftest.js"
  ],
  "bricks": [
   "AI-LOCAL"
  ]
 },
 {
  "path": "extension/lib/engine.js",
  "name": "engine.js",
  "layer": "engine",
  "lines": 1551,
  "role": "The Web: Spider's kernel, inside your browser.",
  "snaps": [
   "extension/lib/ai.js",
   "extension/lib/brain.js",
   "extension/lib/debug.js",
   "extension/lib/engine-actions.js",
   "extension/lib/engine-crawl.js",
   "extension/lib/engine-loop.js",
   "extension/lib/engine-replay.js",
   "extension/lib/engine-research.js",
   "extension/lib/engine-swarm.js",
   "extension/lib/guess.js",
   "extension/lib/instinct.js",
   "extension/lib/local-ai.js",
   "extension/lib/policy.js",
   "extension/lib/records.js",
   "extension/lib/remote.js",
   "extension/lib/semantic-controls.js",
   "extension/lib/skills.js",
   "extension/lib/tab.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/panel.js"
  ],
  "bricks": [
   "BR-CLICK",
   "BR-COMBO",
   "BR-TYPE",
   "BR-NAV",
   "BR-NEWTAB",
   "BR-OPERATE",
   "POL-APPROVE",
   "POL-RISKY",
   "POL-CODEGATE",
   "POL-STOP",
   "VIS-LOOK",
   "AI-FAILOVER",
   "AI-SAW",
   "AI-OWN",
   "AG-PLAN",
   "AG-VERIFY",
   "AG-MISSION",
   "AG-RECOVER",
   "TL-REUSE",
   "TL-GITHUB",
   "DK-INPUT",
   "SET-POLICY",
   "SET-SITES",
   "SET-PRACTICE",
   "FAST-SETTLE",
   "FAST-PLAN",
   "FAST-EXPECT",
   "SEC-PAGECLICK",
   "UI-ROUTE",
   "UI-WHY",
   "UI-MOVES"
  ]
 },
 {
  "path": "extension/lib/engine-replay.js",
  "name": "engine-replay.js",
  "layer": "engine",
  "lines": 270,
  "role": "A brick of the Engine: Replay and guessing: same task again replays saved steps, a similar one is guessed from them, a renamed control is matched, and every guess is scored.",
  "snaps": [
   "extension/lib/guess.js",
   "extension/lib/semantic-controls.js",
   "extension/lib/skills.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lib/engine.js"
  ],
  "bricks": [
   "SKL-LEARN",
   "SKL-REPLAY",
   "SKL-GUESS",
   "FAST-PLANDONE",
   "FAST-FINISH"
  ]
 },
 {
  "path": "extension/lib/engine-actions.js",
  "name": "engine-actions.js",
  "layer": "engine",
  "lines": 273,
  "role": "A brick of the Engine: Steps that happen off the page: Python (shown to you first, always), tool and skill records, using and learning skills, and the Windows desktop through the helper.",
  "snaps": [
   "extension/lib/records.js",
   "extension/lib/settings.js",
   "extension/lib/skills.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lib/engine.js"
  ],
  "bricks": [
   "PY-ERR",
   "PY-EXEC",
   "TL-OPERATE",
   "SKL-USE",
   "SKL-SCRIPT",
   "SKL-REPO"
  ]
 },
 {
  "path": "extension/lib/engine-loop.js",
  "name": "engine-loop.js",
  "layer": "engine",
  "lines": 240,
  "role": "A brick of the Engine: The Boba work loop: check in with Boba for the next task, run it with the chosen brain, report back, and keep going.",
  "snaps": [
   "extension/lib/ai.js",
   "extension/lib/brain.js",
   "extension/lib/records.js",
   "extension/lib/settings.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lib/engine.js"
  ],
  "bricks": [
   "LOOP-BOBA",
   "LOOP-REAL"
  ]
 },
 {
  "path": "extension/lib/engine-research.js",
  "name": "engine-research.js",
  "layer": "engine",
  "lines": 663,
  "role": "A brick of the Engine: Ask AIs, Research and Read a site: the same question to several AIs, web research with sources, reading one site politely (robots.txt), and checking which AIs are ready.",
  "snaps": [
   "extension/lib/brain.js",
   "extension/lib/policy.js",
   "extension/lib/records.js",
   "extension/lib/settings.js",
   "extension/lib/tab.js",
   "extension/lib/util.js",
   "extension/lib/web-memory.js"
  ],
  "holds": [
   "extension/lib/engine.js"
  ],
  "bricks": [
   "AI-SITES",
   "AI-CROSSCHECK",
   "AG-READERS",
   "SET-SITES",
   "UI-WEB",
   "UI-CHANGES",
   "UI-FIND",
   "UI-HEALTH",
   "UI-MOVES"
  ]
 },
 {
  "path": "extension/lib/engine-crawl.js",
  "name": "engine-crawl.js",
  "layer": "engine",
  "lines": 331,
  "role": "A brick of the Engine: the spider you can watch on the page.",
  "snaps": [
   "extension/lib/crawler.js",
   "extension/lib/debug.js",
   "extension/lib/emblem.js",
   "extension/lib/look.js",
   "extension/lib/semantic-controls.js",
   "extension/lib/tab.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lib/engine.js"
  ],
  "bricks": [
   "UI-CRAWL"
  ]
 },
 {
  "path": "extension/lib/engine-swarm.js",
  "name": "engine-swarm.js",
  "layer": "engine",
  "lines": 395,
  "role": "A brick of the Engine: the swarm (6.0), several tasks at once.",
  "snaps": [
   "extension/lib/debug.js",
   "extension/lib/settings.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lib/engine.js",
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "AG-SWARM"
  ]
 },
 {
  "path": "extension/lib/skills.js",
  "name": "skills.js",
  "layer": "learning",
  "lines": 596,
  "role": "Spider's skills: procedures it can follow, and learn.",
  "snaps": [
   "extension/lib/brain.js",
   "extension/lib/records.js",
   "extension/lib/semantic-controls.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lego.js",
   "extension/lib/engine-actions.js",
   "extension/lib/engine-replay.js",
   "extension/lib/engine.js",
   "extension/lib/selftest.js",
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "SKL-ADD",
   "SKL-USE",
   "SKL-LEARN",
   "SKL-PACK",
   "SKL-REPO",
   "SKL-GUESS",
   "FAST-FINISH"
  ]
 },
 {
  "path": "extension/lib/guess.js",
  "name": "guess.js",
  "layer": "learning",
  "lines": 127,
  "role": "Spider's guesses, and how often they were right.",
  "snaps": [
   "extension/lib/records.js"
  ],
  "holds": [
   "extension/lib/engine-replay.js",
   "extension/lib/engine.js",
   "extension/lib/selftest.js",
   "extension/panel.js"
  ],
  "bricks": [
   "SKL-GUESS"
  ]
 },
 {
  "path": "extension/skills/index.json",
  "name": "index.json",
  "layer": "learning",
  "lines": 52,
  "role": "The list of starter skills, their groups, and skills merged into others.",
  "snaps": [],
  "holds": [],
  "bricks": [
   "SKL-PACK"
  ]
 },
 {
  "path": "extension/lib/schedule.js",
  "name": "schedule.js",
  "layer": "own",
  "lines": 123,
  "role": "Jobs that run on their own: a task, a Boba work loop, or a watch on a page (\"tell me when this changes\").",
  "snaps": [
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lib/selftest.js",
   "extension/panel.js",
   "extension/sphere.js",
   "extension/sw.js"
  ],
  "bricks": [
   "SCH-RUN",
   "SCH-WATCH"
  ]
 },
 {
  "path": "extension/lib/notify.js",
  "name": "notify.js",
  "layer": "own",
  "lines": 39,
  "role": "Tells you when Spider needs you or finished something: a Windows notification, and (if you set it up) a short alert on your phone through ntfy.sh.",
  "snaps": [
   "extension/lib/records.js",
   "extension/lib/remote.js"
  ],
  "holds": [
   "extension/panel.js"
  ],
  "bricks": [
   "NOTE-SEND"
  ]
 },
 {
  "path": "extension/sw.js",
  "name": "sw.js",
  "layer": "own",
  "lines": 121,
  "role": "Background. Tiny on purpose: the real work happens in the Spider panel, so nothing runs (or uses memory) when you are not using Spider.",
  "snaps": [
   "extension/lib/schedule.js",
   "extension/lib/util.js"
  ],
  "holds": [],
  "bricks": [
   "SCH-RUN"
  ]
 },
 {
  "path": "extension/lib/remote.js",
  "name": "remote.js",
  "layer": "own",
  "lines": 389,
  "role": "Remote control (6.0): your phone, any message, and the SPHERE website.",
  "snaps": [
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/debug.js",
   "extension/lib/engine.js",
   "extension/lib/notify.js",
   "extension/lib/selftest.js",
   "extension/panel.js"
  ],
  "bricks": [
   "RC-REMOTE",
   "RC-LIVE",
   "RC-SCREEN",
   "UI-FIND"
  ]
 },
 {
  "path": "extension/lib/live.js",
  "name": "live.js",
  "layer": "own",
  "lines": 206,
  "role": "The live feed (6.1): what Spider does, sent to your phone as it happens.",
  "snaps": [
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/lib/selftest.js",
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "RC-LIVE"
  ]
 },
 {
  "path": "extension/lib/helper.js",
  "name": "helper.js",
  "layer": "helper",
  "lines": 155,
  "role": "Talks to the Spider helper: a small Python program on this PC (helper/spider_helper.py) that the browser starts through its own channel for extensions (\"native messaging\").",
  "snaps": [
   "extension/lib/debug.js",
   "extension/lib/records.js"
  ],
  "holds": [
   "extension/panel.js",
   "extension/sphere.js",
   "extension/workbench.js"
  ],
  "bricks": [
   "PY-HELPER"
  ]
 },
 {
  "path": "helper/spider_helper.py",
  "name": "spider_helper.py",
  "layer": "helper",
  "lines": 2018,
  "role": "Spider helper -- the part of Spider that runs on your PC.",
  "snaps": [
   "helper/selftest_fixtures.py",
   "helper/spider_desktop.py",
   "helper/winui.py"
  ],
  "holds": [],
  "bricks": [
   "PY-HELPER",
   "PY-ENV",
   "PY-RUN",
   "PY-OUT",
   "PY-ERR",
   "PY-FILE",
   "PY-TIMEOUT",
   "PY-SAVE",
   "TL-REQ",
   "DK-WINDOWS",
   "DK-FOCUS",
   "DK-CURSOR",
   "DK-MOUSE",
   "DK-KEYS",
   "DK-INPUT",
   "DK-OPEN",
   "DK-READ",
   "DK-NOTE",
   "SK-PYCOMPAT",
   "SEC-SWITCH"
  ]
 },
 {
  "path": "helper/winui.py",
  "name": "winui.py",
  "layer": "helper",
  "lines": 364,
  "role": "Windows desktop, the way Spider sees web pages.",
  "snaps": [],
  "holds": [
   "helper/spider_helper.py"
  ],
  "bricks": [
   "DK-UIA",
   "DK-UIA-ACT",
   "DK-SHOT",
   "DK-OCR"
  ]
 },
 {
  "path": "helper/desktop_testwin.py",
  "name": "desktop_testwin.py",
  "layer": "helper",
  "lines": 78,
  "role": "The little window \"Prove it on this PC\" uses to test the mouse and keyboard.",
  "snaps": [],
  "holds": [],
  "bricks": []
 },
 {
  "path": "helper/install_helper.bat",
  "name": "install_helper.bat",
  "layer": "helper",
  "lines": 21,
  "role": "Sets up the helper on Windows: one double-click.",
  "snaps": [],
  "holds": [],
  "bricks": []
 },
 {
  "path": "helper/spider_desktop.py",
  "name": "spider_desktop.py",
  "layer": "helper",
  "lines": 1076,
  "role": "Spider Desktop -- Spider on your desktop: a small spider you can click, a note Spider writes to you, and a box where you write back.",
  "snaps": [],
  "holds": [
   "helper/spider_helper.py"
  ],
  "bricks": [
   "DK-NOTE",
   "DK-CONFIG",
   "SEC-SWITCH"
  ]
 },
 {
  "path": "extension/lib/desktop.js",
  "name": "desktop.js",
  "layer": "helper",
  "lines": 225,
  "role": "Spider in the browser, talking with Spider Desktop: the note on your screen (helper/spider_desktop.py).",
  "snaps": [
   "extension/lib/records.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/panel.js"
  ],
  "bricks": [
   "DK-NOTE",
   "DK-CONFIG"
  ]
 },
 {
  "path": "extension/lib/settings.js",
  "name": "settings.js",
  "layer": "controls",
  "lines": 1066,
  "role": "Every setting Spider has, in one place.",
  "snaps": [],
  "holds": [
   "extension/debug.js",
   "extension/lib/bay.js",
   "extension/lib/engine-actions.js",
   "extension/lib/engine-loop.js",
   "extension/lib/engine-research.js",
   "extension/lib/engine-swarm.js",
   "extension/lib/selftest.js",
   "extension/lib/settings-store.js",
   "extension/panel.js",
   "extension/settings.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "SET-CENTER",
   "SET-CONFIRM",
   "SET-PRESET",
   "SEC-SWITCH",
   "SET-AUTONOMOUS"
  ]
 },
 {
  "path": "extension/lib/policy.js",
  "name": "policy.js",
  "layer": "controls",
  "lines": 169,
  "role": "What Spider may do by itself, decided only by YOUR settings.",
  "snaps": [
   "extension/lib/brain.js"
  ],
  "holds": [
   "extension/lib/engine-research.js",
   "extension/lib/engine.js",
   "extension/lib/selftest.js"
  ],
  "bricks": [
   "POL-RISKY",
   "POL-SECRET",
   "POL-CODEGATE",
   "SET-POLICY",
   "SET-SITES",
   "SET-ABILITY",
   "SET-STEP"
  ]
 },
 {
  "path": "extension/lib/settings-store.js",
  "name": "settings-store.js",
  "layer": "controls",
  "lines": 64,
  "role": "Reading and changing settings from a Spider page that is not the panel (the Settings page, the Debug page).",
  "snaps": [
   "extension/lib/debug.js",
   "extension/lib/settings.js",
   "extension/lib/silk.js"
  ],
  "holds": [
   "extension/debug.js",
   "extension/settings.js"
  ],
  "bricks": [
   "SET-LEDGER"
  ]
 },
 {
  "path": "extension/lib/debug.js",
  "name": "debug.js",
  "layer": "controls",
  "lines": 124,
  "role": "Spider's debug trail, for the Debug page.",
  "snaps": [],
  "holds": [
   "extension/debug.js",
   "extension/lib/ai.js",
   "extension/lib/bay.js",
   "extension/lib/engine-crawl.js",
   "extension/lib/engine-swarm.js",
   "extension/lib/engine.js",
   "extension/lib/helper.js",
   "extension/lib/local-ai.js",
   "extension/lib/settings-store.js",
   "extension/owner-proof.js",
   "extension/panel.js",
   "extension/settings.js"
  ],
  "bricks": [
   "DBG-TRAIL"
  ]
 },
 {
  "path": "extension/settings.html",
  "name": "settings.html",
  "layer": "controls",
  "lines": 96,
  "role": "The page: Settings - Spider",
  "snaps": [
   "extension/settings.js"
  ],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/settings.js",
  "name": "settings.js",
  "layer": "controls",
  "lines": 549,
  "role": "Settings.js (the page) -- every Spider setting and limit, each with a switch.",
  "snaps": [
   "extension/lib/ai.js",
   "extension/lib/debug.js",
   "extension/lib/settings-store.js",
   "extension/lib/settings.js"
  ],
  "holds": [
   "extension/settings.html"
  ],
  "bricks": [
   "SET-CENTER",
   "SET-CONFIRM",
   "SET-PRESET",
   "SET-AUTONOMOUS"
  ]
 },
 {
  "path": "extension/debug.html",
  "name": "debug.html",
  "layer": "controls",
  "lines": 115,
  "role": "The page: Debug - Spider",
  "snaps": [
   "extension/debug.js"
  ],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/debug.js",
  "name": "debug.js",
  "layer": "controls",
  "lines": 668,
  "role": "Debug.js (the page) -- health checks, the live debug trail, what Spider is doing right now, quick modes, page tools, the ledger and storage.",
  "snaps": [
   "extension/lib/brain.js",
   "extension/lib/debug.js",
   "extension/lib/local-ai.js",
   "extension/lib/records.js",
   "extension/lib/remote.js",
   "extension/lib/settings-store.js",
   "extension/lib/settings.js",
   "extension/lib/tab.js",
   "extension/lib/web-memory.js"
  ],
  "holds": [
   "extension/debug.html"
  ],
  "bricks": [
   "DBG-PAGE",
   "DBG-WHOAMI",
   "UI-CRAWL"
  ]
 },
 {
  "path": "extension/lib/selftest.js",
  "name": "selftest.js",
  "layer": "proof",
  "lines": 1448,
  "role": "\"Prove it on this PC\".",
  "snaps": [
   "extension/lib/ai.js",
   "extension/lib/blocks.js",
   "extension/lib/brain.js",
   "extension/lib/checklist.js",
   "extension/lib/checks.js",
   "extension/lib/guess.js",
   "extension/lib/lego-data.js",
   "extension/lib/live.js",
   "extension/lib/local-ai.js",
   "extension/lib/policy.js",
   "extension/lib/proof.js",
   "extension/lib/records.js",
   "extension/lib/remote.js",
   "extension/lib/schedule.js",
   "extension/lib/settings.js",
   "extension/lib/silk.js",
   "extension/lib/skills.js",
   "extension/lib/status.js",
   "extension/lib/tab.js",
   "extension/lib/util.js",
   "extension/lib/web-memory.js"
  ],
  "holds": [
   "extension/panel.js"
  ],
  "bricks": [
   "UI-NEEDS",
   "UI-SOURCE"
  ]
 },
 {
  "path": "extension/lib/checks.js",
  "name": "checks.js",
  "layer": "proof",
  "lines": 102,
  "role": "The list of Prove it's checks, which pieces each one proves, and (6.6.1) what each check needs to run, so one piece can be proven again on its own.",
  "snaps": [],
  "holds": [
   "extension/lib/checklist.js",
   "extension/lib/proof.js",
   "extension/lib/selftest.js",
   "extension/millennium.js",
   "extension/owner-proof.js"
  ],
  "bricks": [
   "UI-AGAIN"
  ]
 },
 {
  "path": "extension/lib/blocks.js",
  "name": "blocks.js",
  "layer": "proof",
  "lines": 270,
  "role": "MILLENNIUM: Spider's capabilities as pieces you can inspect.",
  "snaps": [],
  "holds": [
   "extension/lego.js",
   "extension/lib/checklist.js",
   "extension/lib/graph.js",
   "extension/lib/selftest.js",
   "extension/lib/status.js",
   "extension/millennium.js",
   "extension/owner-proof.js",
   "extension/sphere.js"
  ],
  "bricks": []
 },
 {
  "path": "extension/lib/status.js",
  "name": "status.js",
  "layer": "proof",
  "lines": 193,
  "role": "Turns recorded evidence into MILLENNIUM colours.",
  "snaps": [
   "extension/lib/blocks.js",
   "extension/lib/records.js"
  ],
  "holds": [
   "extension/lego.js",
   "extension/lib/bay.js",
   "extension/lib/selftest.js",
   "extension/millennium.js",
   "extension/owner-proof.js",
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "UI-MILL",
   "UI-NEEDS",
   "UI-AGAIN",
   "UI-CHAIN"
  ]
 },
 {
  "path": "extension/lib/proof-data.js",
  "name": "proof-data.js",
  "layer": "proof",
  "lines": 1204,
  "role": "Made by tools/make_lego.py from the real code.",
  "snaps": [],
  "holds": [
   "extension/lib/checklist.js",
   "extension/lib/proof.js",
   "extension/sphere.js"
  ],
  "bricks": []
 },
 {
  "path": "extension/lib/proof.js",
  "name": "proof.js",
  "layer": "proof",
  "lines": 70,
  "role": "6.6.1 \"Proof you can hold\": each piece traced to its code and to what proves it, in words.",
  "snaps": [
   "extension/lib/checks.js",
   "extension/lib/proof-data.js"
  ],
  "holds": [
   "extension/lib/selftest.js",
   "extension/millennium.js"
  ],
  "bricks": [
   "UI-SOURCE"
  ]
 },
 {
  "path": "extension/lib/checklist.js",
  "name": "checklist.js",
  "layer": "proof",
  "lines": 187,
  "role": "6.6.1: the owner checklist P00-P16 (the owner's priority review of Dec 19, \"D19\"), each requirement filled from evidence and never typed in: the MILLENNIUM pieces that prove it (their colours in one environment) and the ",
  "snaps": [
   "extension/lib/blocks.js",
   "extension/lib/checks.js",
   "extension/lib/proof-data.js"
  ],
  "holds": [
   "extension/lib/selftest.js",
   "extension/owner-proof.js",
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "UI-PROOF"
  ]
 },
 {
  "path": "extension/lib/again.js",
  "name": "again.js",
  "layer": "proof",
  "lines": 23,
  "role": "6.6.1: ask the Spider panel to prove some pieces or checks again (MILLENNIUM's drawer and the Proof page).",
  "snaps": [
   "extension/lib/records.js"
  ],
  "holds": [
   "extension/millennium.js",
   "extension/owner-proof.js"
  ],
  "bricks": [
   "UI-AGAIN"
  ]
 },
 {
  "path": "helper/selftest_fixtures.py",
  "name": "selftest_fixtures.py",
  "layer": "proof",
  "lines": 1071,
  "role": "A tiny fake internet for testing Spider 2, served on 127.0.0.1 only: - websites: a shop with a newsletter form, a store with products, a members login page, a hostile page that tries to trick and auto-approve Spider, a l",
  "snaps": [],
  "holds": [
   "helper/spider_helper.py"
  ],
  "bricks": []
 },
 {
  "path": "extension/evidence/lab.json",
  "name": "lab.json",
  "layer": "proof",
  "lines": 0,
  "role": "The test results from the lab that ship with this version (MILLENNIUM shows them).",
  "snaps": [],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/lib/look.js",
  "name": "look.js",
  "layer": "look",
  "lines": 74,
  "role": "The owner's \"Look and feel\" settings (theme, text size, reduce motion) on every Spider page, kept in step when they change anywhere.",
  "snaps": [],
  "holds": [
   "extension/lego.js",
   "extension/lib/bay.js",
   "extension/lib/engine-crawl.js",
   "extension/millennium.js",
   "extension/panel.js",
   "extension/sphere.js",
   "extension/welcome.js",
   "extension/workbench.js"
  ],
  "bricks": [
   "UI-LOOK"
  ]
 },
 {
  "path": "extension/lib/emblem.js",
  "name": "emblem.js",
  "layer": "look",
  "lines": 197,
  "role": "Spider's living emblem: eight legs, a body in the colour of what Spider is doing, gold eyes that look where the work is.",
  "snaps": [],
  "holds": [
   "extension/lib/bay.js",
   "extension/lib/engine-crawl.js",
   "extension/lib/web-draw.js",
   "extension/millennium.js",
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "UI-LOOK"
  ]
 },
 {
  "path": "extension/lib/steps.js",
  "name": "steps.js",
  "layer": "look",
  "lines": 64,
  "role": "The mission card's timeline (5.0): one line per step, built from the engine's live signals (engine.signal).",
  "snaps": [],
  "holds": [
   "extension/panel.js"
  ],
  "bricks": [
   "AG-MISSION",
   "UI-STEPS"
  ]
 },
 {
  "path": "extension/lib/bay.js",
  "name": "bay.js",
  "layer": "look",
  "lines": 1214,
  "role": "The owner's bay at the bottom of the Spider panel (5.0).",
  "snaps": [
   "extension/lib/brain.js",
   "extension/lib/debug.js",
   "extension/lib/emblem.js",
   "extension/lib/look.js",
   "extension/lib/records.js",
   "extension/lib/settings.js",
   "extension/lib/status.js"
  ],
  "holds": [
   "extension/panel.js"
  ],
  "bricks": [
   "UI-BAY",
   "UI-ONE"
  ]
 },
 {
  "path": "extension/lib/web.js",
  "name": "web.js",
  "layer": "look",
  "lines": 356,
  "role": "Spider's web (6.2): the site \"Read site\" reads, drawn as an orb web that grows while Spider reads it.",
  "snaps": [
   "extension/lib/web-memory.js"
  ],
  "holds": [
   "extension/lib/web-draw.js",
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "AG-READERS",
   "UI-WEB",
   "UI-CHANGES",
   "UI-FIND",
   "UI-HEALTH"
  ]
 },
 {
  "path": "extension/lib/web-draw.js",
  "name": "web-draw.js",
  "layer": "look",
  "lines": 502,
  "role": "Draws Spider's web (lib/web.js) on a canvas (6.2): rings like an orb web's spiral, each link a silk thread, each page a knot in the colour of how it went, and Spider's own spider (emblem.js drawSpider) walking the thread",
  "snaps": [
   "extension/lib/emblem.js",
   "extension/lib/web.js"
  ],
  "holds": [
   "extension/panel.js",
   "extension/sphere.js"
  ],
  "bricks": [
   "AG-READERS",
   "UI-WEB",
   "UI-CHANGES",
   "UI-FIND",
   "UI-HEALTH"
  ]
 },
 {
  "path": "extension/lib/web-memory.js",
  "name": "web-memory.js",
  "layer": "look",
  "lines": 240,
  "role": "Spider remembers the web of each site it reads (6.3), so the next Read site of the same site shows what changed: pages that are new, pages whose words changed (and which lines are new), pages that now fail, and pages tha",
  "snaps": [
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/debug.js",
   "extension/lib/engine-research.js",
   "extension/lib/selftest.js",
   "extension/lib/web.js",
   "extension/panel.js"
  ],
  "bricks": [
   "UI-CHANGES"
  ]
 },
 {
  "path": "extension/panel.html",
  "name": "panel.html",
  "layer": "views",
  "lines": 238,
  "role": "The page: Spider",
  "snaps": [
   "extension/panel.js"
  ],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/panel.js",
  "name": "panel.js",
  "layer": "views",
  "lines": 2736,
  "role": "The Spider panel: where you give jobs, say yes or no, and see everything Spider does.",
  "snaps": [
   "extension/lib/ai.js",
   "extension/lib/bay.js",
   "extension/lib/brain.js",
   "extension/lib/checklist.js",
   "extension/lib/debug.js",
   "extension/lib/desktop.js",
   "extension/lib/dom.js",
   "extension/lib/emblem.js",
   "extension/lib/engine-swarm.js",
   "extension/lib/engine.js",
   "extension/lib/guess.js",
   "extension/lib/helper.js",
   "extension/lib/live.js",
   "extension/lib/look.js",
   "extension/lib/notify.js",
   "extension/lib/records.js",
   "extension/lib/remote.js",
   "extension/lib/schedule.js",
   "extension/lib/selftest.js",
   "extension/lib/settings.js",
   "extension/lib/silk.js",
   "extension/lib/skills.js",
   "extension/lib/status.js",
   "extension/lib/steps.js",
   "extension/lib/util.js",
   "extension/lib/web-draw.js",
   "extension/lib/web-memory.js",
   "extension/lib/web.js"
  ],
  "holds": [
   "extension/panel.html"
  ],
  "bricks": [
   "BR-TAB",
   "POL-APPROVE",
   "POL-STOP",
   "AI-SAW",
   "AG-SWARM",
   "AG-MISSION",
   "AG-RECOVER",
   "TL-GITHUB",
   "SKL-REPO",
   "DK-INPUT",
   "SCH-RUN",
   "SCH-WATCH",
   "SCH-SITE",
   "RC-REMOTE",
   "RC-LIVE",
   "UI-WALL",
   "RC-SCREEN",
   "REP-BUNDLE",
   "UPD-APPLY",
   "UI-KINDS",
   "UI-NEEDS",
   "UI-AGAIN",
   "UI-SILK",
   "SET-LEDGER",
   "DBG-PAGE",
   "DBG-WHOAMI",
   "SEC-LEDGERCHECK",
   "UI-ROUTE",
   "UI-STEPS",
   "UI-WHY",
   "UI-EVIDENCE",
   "UI-DOHERE",
   "UI-WEB",
   "UI-FIND",
   "UI-MOVES"
  ]
 },
 {
  "path": "extension/sphere.html",
  "name": "sphere.html",
  "layer": "views",
  "lines": 109,
  "role": "The page: SPHERE - Caveman Focus",
  "snaps": [
   "extension/sphere.js"
  ],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/sphere.js",
  "name": "sphere.js",
  "layer": "views",
  "lines": 1631,
  "role": "SPHERE: the navigable map of Caveman Focus, drawn only from Spider's real records.",
  "snaps": [
   "extension/lib/ai.js",
   "extension/lib/blocks.js",
   "extension/lib/brain.js",
   "extension/lib/checklist.js",
   "extension/lib/emblem.js",
   "extension/lib/engine-swarm.js",
   "extension/lib/graph.js",
   "extension/lib/helper.js",
   "extension/lib/live.js",
   "extension/lib/look.js",
   "extension/lib/proof-data.js",
   "extension/lib/records.js",
   "extension/lib/schedule.js",
   "extension/lib/settings.js",
   "extension/lib/silk.js",
   "extension/lib/skills.js",
   "extension/lib/spin.js",
   "extension/lib/status.js",
   "extension/lib/util.js",
   "extension/lib/web-draw.js",
   "extension/lib/web.js"
  ],
  "holds": [
   "extension/sphere.html"
  ],
  "bricks": [
   "AG-MISSION",
   "RC-REMOTE",
   "UI-SPHERE",
   "UI-SPARKS",
   "UI-KINDS",
   "UI-TRAIL",
   "DBG-PAGE",
   "UI-ROUTE",
   "UI-EVIDENCE",
   "UI-DOHERE",
   "UI-WEB",
   "UI-MOVES"
  ]
 },
 {
  "path": "extension/lib/graph.js",
  "name": "graph.js",
  "layer": "views",
  "lines": 325,
  "role": "Builds SPHERE's map from Spider's real records: the silk ledger (tasks, loops, steps, sites, AIs, Python runs), the helper's scripts and runs, tool records, MILLENNIUM evidence and the live state.",
  "snaps": [
   "extension/lib/blocks.js"
  ],
  "holds": [
   "extension/sphere.js"
  ],
  "bricks": [
   "AG-RECOVER",
   "UI-KINDS"
  ]
 },
 {
  "path": "extension/lib/spin.js",
  "name": "spin.js",
  "layer": "views",
  "lines": 91,
  "role": "The SPHERE spin: on or off, speed, direction and how many turns.",
  "snaps": [],
  "holds": [
   "extension/sphere.js"
  ],
  "bricks": []
 },
 {
  "path": "extension/sphere-bridge.js",
  "name": "sphere-bridge.js",
  "layer": "views",
  "lines": 115,
  "role": "Connects the SPHERE website to Spider, so the spin you set on the website and the spin on Spider's SPHERE page stay the same.",
  "snaps": [],
  "holds": [],
  "bricks": [
   "RC-REMOTE",
   "UI-TRAIL"
  ]
 },
 {
  "path": "site/index.html",
  "name": "index.html",
  "layer": "views",
  "lines": 49,
  "role": "The page: SPHERE website - Caveman Focus",
  "snaps": [
   "site/site.js"
  ],
  "holds": [],
  "bricks": []
 },
 {
  "path": "site/site.js",
  "name": "site.js",
  "layer": "views",
  "lines": 216,
  "role": "The SPHERE website: a sphere you can spin, and the same spin as Spider's SPHERE page.",
  "snaps": [],
  "holds": [
   "site/index.html"
  ],
  "bricks": []
 },
 {
  "path": "extension/millennium.html",
  "name": "millennium.html",
  "layer": "views",
  "lines": 47,
  "role": "The page: MILLENNIUM - Spider's capabilities",
  "snaps": [
   "extension/millennium.js"
  ],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/millennium.js",
  "name": "millennium.js",
  "layer": "views",
  "lines": 1135,
  "role": "The capability board.",
  "snaps": [
   "extension/lib/again.js",
   "extension/lib/blocks.js",
   "extension/lib/checks.js",
   "extension/lib/emblem.js",
   "extension/lib/look.js",
   "extension/lib/proof.js",
   "extension/lib/records.js",
   "extension/lib/status.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/millennium.html"
  ],
  "bricks": [
   "UI-MILL",
   "UI-NEEDS",
   "UI-SOURCE",
   "UI-AGAIN",
   "UI-ABILITY",
   "UI-ASSEMBLE",
   "UI-REPLAY",
   "UI-CHAIN"
  ]
 },
 {
  "path": "extension/workbench.html",
  "name": "workbench.html",
  "layer": "views",
  "lines": 28,
  "role": "The page: Python workbench - Spider",
  "snaps": [
   "extension/workbench.js"
  ],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/workbench.js",
  "name": "workbench.js",
  "layer": "views",
  "lines": 90,
  "role": "The Python workbench: every script Spider saved, every run, the exact code, what it printed, its errors and the files it made.",
  "snaps": [
   "extension/lib/helper.js",
   "extension/lib/look.js",
   "extension/lib/records.js"
  ],
  "holds": [
   "extension/workbench.html"
  ],
  "bricks": []
 },
 {
  "path": "extension/lego.html",
  "name": "lego.html",
  "layer": "views",
  "lines": 40,
  "role": "The page: LEGO - Spider, brick by brick",
  "snaps": [
   "extension/lego.js"
  ],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/lego.js",
  "name": "lego.js",
  "layer": "views",
  "lines": 323,
  "role": "LEGO: Spider, brick by brick.",
  "snaps": [
   "extension/lib/blocks.js",
   "extension/lib/lego-data.js",
   "extension/lib/look.js",
   "extension/lib/skills.js",
   "extension/lib/status.js"
  ],
  "holds": [
   "extension/lego.html"
  ],
  "bricks": [
   "UI-LEGO"
  ]
 },
 {
  "path": "extension/lib/lego-data.js",
  "name": "lego-data.js",
  "layer": "views",
  "lines": 1915,
  "role": "Made by tools/make_lego.py from the real code.",
  "snaps": [],
  "holds": [
   "extension/lego.js",
   "extension/lib/selftest.js"
  ],
  "bricks": []
 },
 {
  "path": "extension/welcome.html",
  "name": "welcome.html",
  "layer": "views",
  "lines": 69,
  "role": "The page: Spider 5.0 is installed",
  "snaps": [
   "extension/welcome.js"
  ],
  "holds": [],
  "bricks": []
 },
 {
  "path": "extension/welcome.js",
  "name": "welcome.js",
  "layer": "views",
  "lines": 13,
  "role": "The welcome page: opens Spider in its own window.",
  "snaps": [
   "extension/lib/look.js",
   "extension/lib/util.js"
  ],
  "holds": [
   "extension/welcome.html"
  ],
  "bricks": []
 },
 {
  "path": "extension/owner-proof.html",
  "name": "owner-proof.html",
  "layer": "views",
  "lines": 74,
  "role": "The page: Proof you can hold - Spider",
  "snaps": [
   "extension/owner-proof.js"
  ],
  "holds": [],
  "bricks": [
   "UI-PROOF"
  ]
 },
 {
  "path": "extension/owner-proof.js",
  "name": "owner-proof.js",
  "layer": "views",
  "lines": 441,
  "role": "6.6.1 \"Proof you can hold\": the owner checklist P00-P16 filled from evidence (never typed in), every Prove it check's last proof in each environment (the HP column), and a printable HP test sheet with this build's number",
  "snaps": [
   "extension/lib/again.js",
   "extension/lib/blocks.js",
   "extension/lib/checklist.js",
   "extension/lib/checks.js",
   "extension/lib/debug.js",
   "extension/lib/records.js",
   "extension/lib/status.js"
  ],
  "holds": [
   "extension/owner-proof.html"
  ],
  "bricks": [
   "UI-PROOF"
  ]
 }
];

export const FLOW = [
 {
  "title": "You give Spider a job",
  "text": "Type a task in the Spider panel. A schedule or Boba can hand one over too.",
  "bricks": [
   "AG-MISSION"
  ],
  "files": [
   "extension/panel.js"
  ]
 },
 {
  "title": "It takes hold of the tab",
  "text": "Spider works in a real tab of your browser, with your logins, and holds it so its clicks count as real.",
  "bricks": [
   "BR-TAB"
  ],
  "files": [
   "extension/lib/tab.js"
  ]
 },
 {
  "title": "It reads the page",
  "text": "The page becomes short text plus a numbered list of the buttons, links and boxes on it.",
  "bricks": [
   "BR-READ",
   "BR-FIND"
  ],
  "files": [
   "extension/lib/dom.js",
   "extension/lib/brain.js"
  ]
 },
 {
  "title": "It checks what it already knows",
  "text": "Same task as before? It replays the saved steps. A similar one? It guesses from them. Skills that fit are offered to the AI.",
  "bricks": [
   "SKL-USE",
   "SKL-REPLAY",
   "SKL-GUESS"
  ],
  "files": [
   "extension/lib/skills.js",
   "extension/lib/guess.js"
  ]
 },
 {
  "title": "It thinks of ONE step",
  "text": "A plain step the task names, Spider's own brain does without any AI. Otherwise your web AI (ChatGPT, Claude...) or an AI on this PC gets the page and the task and answers with one action. It can ask for a screenshot.",
  "bricks": [
   "AI-OWN",
   "AI-CHAT",
   "AI-LOCAL",
   "AG-PLAN",
   "VIS-LOOK"
  ],
  "files": [
   "extension/lib/instinct.js",
   "extension/lib/ai.js",
   "extension/lib/local-ai.js",
   "extension/lib/brain.js"
  ]
 },
 {
  "title": "It sorts the step",
  "text": "Reading, an ordinary step, sending, money, deleting, agreeing, risky keys, Python, a program, the desktop, the Clicker, or a secret.",
  "bricks": [
   "POL-RISKY",
   "POL-SECRET",
   "POL-CODEGATE"
  ],
  "files": [
   "extension/lib/policy.js"
  ]
 },
 {
  "title": "Your settings decide",
  "text": "For that kind of step: ask you, ask with a countdown, just do it, or refuse. As shipped, everything but reading asks and secrets are refused.",
  "bricks": [
   "SET-POLICY",
   "SET-SITES",
   "SET-ABILITY"
  ],
  "files": [
   "extension/lib/policy.js",
   "extension/lib/settings.js"
  ]
 },
 {
  "title": "It asks you",
  "text": "A card on the page and in the panel: Allow, Skip or Stop, and which setting made it ask. Nothing on the page can press it for you.",
  "bricks": [
   "POL-APPROVE",
   "BR-CARD"
  ],
  "files": [
   "extension/lib/engine.js",
   "extension/lib/dom.js"
  ]
 },
 {
  "title": "It does the step like a person",
  "text": "Real mouse clicks and typing in the tab (the spider on the page walks there first, so you can watch), Python through the helper, or a Windows app's buttons.",
  "bricks": [
   "BR-CLICK",
   "BR-TYPE",
   "UI-CRAWL",
   "PY-EXEC",
   "DK-UIA-ACT"
  ],
  "files": [
   "extension/lib/tab.js",
   "extension/lib/crawler.js",
   "extension/lib/helper.js",
   "helper/spider_helper.py"
  ]
 },
 {
  "title": "It writes it down for good",
  "text": "Every step goes into the silk ledger. Each line is chained to the one before, so any edit shows.",
  "bricks": [
   "SK-CHAIN",
   "SK-TAMPER"
  ],
  "files": [
   "extension/lib/silk.js"
  ]
 },
 {
  "title": "It checks, and goes again",
  "text": "Did the page really change? It loops until the job is done. A task cut off by a closed browser can resume.",
  "bricks": [
   "AG-VERIFY",
   "AG-RECOVER"
  ],
  "files": [
   "extension/lib/engine.js"
  ]
 },
 {
  "title": "It learns",
  "text": "A task that worked becomes a skill with its exact steps. Every guess is scored right or wrong.",
  "bricks": [
   "SKL-LEARN",
   "SKL-GUESS"
  ],
  "files": [
   "extension/lib/skills.js",
   "extension/lib/guess.js"
  ]
 },
 {
  "title": "It proves it",
  "text": "\"Prove it on this PC\" runs the real pieces against test pages; MILLENNIUM shows what passed where.",
  "bricks": [
   "UI-MILL",
   "UI-SPHERE"
  ],
  "files": [
   "extension/lib/selftest.js",
   "extension/lib/status.js",
   "extension/millennium.js"
  ]
 }
];
