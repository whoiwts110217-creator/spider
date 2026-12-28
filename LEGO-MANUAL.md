# Spider, brick by brick

Made by `tools/make_lego.py` from the code itself. Inside Spider, the **LEGO** button shows the same thing to click through.

Three kinds of bricks:

- **Code bricks** are the files. Each has one job and snaps onto the files it uses.
- **Capability bricks** are the 139 things Spider can do. MILLENNIUM colours them by proof.
- **Skill bricks** are procedures Spider learned or was given. They snap onto each other with `uses:`.

## One task, start to finish

1. **You give Spider a job.** Type a task in the Spider panel. A schedule or Boba can hand one over too.  
   Bricks: AG-MISSION (Mission view). Files: `extension/panel.js`.
2. **It takes hold of the tab.** Spider works in a real tab of your browser, with your logins, and holds it so its clicks count as real.  
   Bricks: BR-TAB (Tab identification). Files: `extension/lib/tab.js`.
3. **It reads the page.** The page becomes short text plus a numbered list of the buttons, links and boxes on it.  
   Bricks: BR-READ (Page inspection), BR-FIND (Find on page). Files: `extension/lib/dom.js`, `extension/lib/brain.js`.
4. **It checks what it already knows.** Same task as before? It replays the saved steps. A similar one? It guesses from them. Skills that fit are offered to the AI.  
   Bricks: SKL-USE (Use a skill in a task), SKL-REPLAY (Replay without asking the AI), SKL-GUESS (Guess, and learn from it). Files: `extension/lib/skills.js`, `extension/lib/guess.js`.
5. **It thinks of ONE step.** A plain step the task names, Spider's own brain does without any AI. Otherwise your web AI (ChatGPT, Claude...) or an AI on this PC gets the page and the task and answers with one action. It can ask for a screenshot.  
   Bricks: AI-OWN (Spider's own brain (no AI)), AI-CHAT (Talk to a web AI), AI-LOCAL (An AI program on this PC), AG-PLAN (Task planning), VIS-LOOK (The AI sees the page). Files: `extension/lib/instinct.js`, `extension/lib/ai.js`, `extension/lib/local-ai.js`, `extension/lib/brain.js`.
6. **It sorts the step.** Reading, an ordinary step, sending, money, deleting, agreeing, risky keys, Python, a program, the desktop, the Clicker, or a secret.  
   Bricks: POL-RISKY (Risky steps always ask (as shipped)), POL-SECRET (Never types secrets (as shipped)), POL-CODEGATE (Python asks every time (as shipped)). Files: `extension/lib/policy.js`.
7. **Your settings decide.** For that kind of step: ask you, ask with a countdown, just do it, or refuse. As shipped, everything but reading asks and secrets are refused.  
   Bricks: SET-POLICY (Asking-first rules follow your settings), SET-SITES (Never / Only site lists), SET-ABILITY (Switch whole abilities off). Files: `extension/lib/policy.js`, `extension/lib/settings.js`.
8. **It asks you.** A card on the page and in the panel: Allow, Skip or Stop, and which setting made it ask. Nothing on the page can press it for you.  
   Bricks: POL-APPROVE (Approval flow), BR-CARD (Approval card on the page). Files: `extension/lib/engine.js`, `extension/lib/dom.js`.
9. **It does the step like a person.** Real mouse clicks and typing in the tab (the spider on the page walks there first, so you can watch), Python through the helper, or a Windows app's buttons.  
   Bricks: BR-CLICK (Click (targeting + real input)), BR-TYPE (Typing), UI-CRAWL (The spider on the page (5.2 to 6.5.4)), PY-EXEC (Python execution, complete), DK-UIA-ACT (Use controls by number). Files: `extension/lib/tab.js`, `extension/lib/crawler.js`, `extension/lib/helper.js`, `helper/spider_helper.py`.
10. **It writes it down for good.** Every step goes into the silk ledger. Each line is chained to the one before, so any edit shows.  
   Bricks: SK-CHAIN (Silk ledger), SK-TAMPER (Tamper detection). Files: `extension/lib/silk.js`.
11. **It checks, and goes again.** Did the page really change? It loops until the job is done. A task cut off by a closed browser can resume.  
   Bricks: AG-VERIFY (Result verification), AG-RECOVER (Continuity recovery). Files: `extension/lib/engine.js`.
12. **It learns.** A task that worked becomes a skill with its exact steps. Every guess is scored right or wrong.  
   Bricks: SKL-LEARN (Learn a skill by doing), SKL-GUESS (Guess, and learn from it). Files: `extension/lib/skills.js`, `extension/lib/guess.js`.
13. **It proves it.** "Prove it on this PC" runs the real pieces against test pages; MILLENNIUM shows what passed where.  
   Bricks: UI-MILL (MILLENNIUM evidence), UI-SPHERE (SPHERE navigation). Files: `extension/lib/selftest.js`, `extension/lib/status.js`, `extension/millennium.js`.

## What it is made of (bottom to top)

### Foundation

Small shared pieces everything stands on: waits that stay on time, the silk ledger, and the records Spider keeps.

- `extension/lib/util.js` (225 lines): Small shared helpers.
- `extension/lib/timer-worker.js` (3 lines): Keeps Spider's waits on time even when its window is hidden.
- `extension/lib/silk.js` (296 lines): The ledger, inside the browser.
  - snaps onto: `util.js`
  - capabilities: SK-CHAIN, SK-TAMPER, UI-SILK, SEC-SWITCH, SEC-LEDGERCHECK
- `extension/lib/records.js` (212 lines): What Spider keeps on this PC besides silk: * tool records: tools and skills Spider found, how to run them, and the proof that they worked (Found -> Understood -> Available -> Tested -> Reusable) * evidence: which capabil
  - snaps onto: `util.js`
  - capabilities: AG-RECOVER, TL-RECORD, TL-STAGES, UI-AGAIN

### Hands and eyes

How Spider sees and touches a web page the way a person does: reading it, clicking, typing, scrolling. And the spider you can watch on the page while it does.

- `extension/lib/tab.js` (363 lines): One browser tab, driven the way a person drives it.
  - snaps onto: `crawler.js`, `dom.js`, `util.js`
  - capabilities: BR-TAB, BR-CLICK, BR-COMBO, BR-TYPE, BR-KEY, BR-NAV, FAST-SETTLE
- `extension/lib/dom.js` (780 lines): Spider's eyes and fingers inside a page, including open Shadow DOMs.
  - capabilities: BR-READ, BR-SHADOW, BR-FIND, BR-SCROLL, BR-CARD, BR-POPUP, POL-SECRET, VIS-LOOK, AI-SAW, TL-SKILLMD, FAST-SETTLE, FAST-EXPECT, SEC-SWITCH, SEC-PAGECLICK
- `extension/lib/semantic-controls.js` (40 lines): Semantic targeting: exact identity, no positional guessing.
- `extension/lib/crawler.js` (1378 lines): The spider you can watch on the page while Spider works.
  - capabilities: BR-POPUP, UI-CRAWL

### Brains

Talking to your web AIs in your own browser, and turning pages and answers into one clear step at a time. Since 6.0 also Spider's own brain (no AI) and an AI program on this PC.

- `extension/lib/ai.js` (472 lines): Talking to web AIs (ChatGPT, Claude, Gemini, Copilot, Perplexity, DeepSeek, Grok, Mistral, or any site described in adapters.json) in YOUR browser, with YOUR logins.
  - snaps onto: `debug.js`, `tab.js`, `util.js`
  - capabilities: AI-CHAT, VIS-LOOK, AI-SAW, AI-LOCAL, FAST-QUICK
- `extension/lib/brain.js` (745 lines): How Spider thinks, cheaply.
  - snaps onto: `semantic-controls.js`, `util.js`
  - capabilities: BR-READ, AI-CROSSCHECK, AG-PLAN, AG-REPAIR, LOOP-BOBA, TL-REUSE, TL-SKILLMD, SET-ABILITY, FAST-PLANDONE, FAST-QUICK, FAST-PLAN, UI-ROUTE
- `extension/adapters.json` (68 lines): How to talk to each AI site: where to type, the send button, where the answer appears.
  - capabilities: AI-CHAT, AI-SITES
- `extension/lib/instinct.js` (243 lines): Spider's own brain: plain steps, done without any AI.
  - capabilities: AI-OWN
- `extension/lib/local-ai.js` (152 lines): An AI program on this PC as Spider's brain (6.0): Ollama, LM Studio, llama.cpp's server, or anything that speaks the OpenAI chat API.
  - snaps onto: `ai.js`, `debug.js`, `util.js`
  - capabilities: AI-LOCAL

### Engine

The worker. It runs a task step by step: look, ask the AI, ask you, act, write it down, repeat.

- `extension/lib/engine.js` (1551 lines): The Web: Spider's kernel, inside your browser.
  - snaps onto: `ai.js`, `brain.js`, `debug.js`, `engine-actions.js`, `engine-crawl.js`, `engine-loop.js`, `engine-replay.js`, `engine-research.js`, `engine-swarm.js`, `guess.js`, `instinct.js`, `local-ai.js`, `policy.js`, `records.js`, `remote.js`, `semantic-controls.js`, `skills.js`, `tab.js`, `util.js`
  - capabilities: BR-CLICK, BR-COMBO, BR-TYPE, BR-NAV, BR-NEWTAB, BR-OPERATE, POL-APPROVE, POL-RISKY, POL-CODEGATE, POL-STOP, VIS-LOOK, AI-FAILOVER, AI-SAW, AI-OWN, AG-PLAN, AG-VERIFY, AG-MISSION, AG-RECOVER, TL-REUSE, TL-GITHUB, DK-INPUT, SET-POLICY, SET-SITES, SET-PRACTICE, FAST-SETTLE, FAST-PLAN, FAST-EXPECT, SEC-PAGECLICK, UI-ROUTE, UI-WHY, UI-MOVES
- `extension/lib/engine-replay.js` (270 lines): A brick of the Engine: Replay and guessing: same task again replays saved steps, a similar one is guessed from them, a renamed control is matched, and every guess is scored.
  - snaps onto: `guess.js`, `semantic-controls.js`, `skills.js`, `util.js`
  - capabilities: SKL-LEARN, SKL-REPLAY, SKL-GUESS, FAST-PLANDONE, FAST-FINISH
- `extension/lib/engine-actions.js` (273 lines): A brick of the Engine: Steps that happen off the page: Python (shown to you first, always), tool and skill records, using and learning skills, and the Windows desktop through the helper.
  - snaps onto: `records.js`, `settings.js`, `skills.js`, `util.js`
  - capabilities: PY-ERR, PY-EXEC, TL-OPERATE, SKL-USE, SKL-SCRIPT, SKL-REPO
- `extension/lib/engine-loop.js` (240 lines): A brick of the Engine: The Boba work loop: check in with Boba for the next task, run it with the chosen brain, report back, and keep going.
  - snaps onto: `ai.js`, `brain.js`, `records.js`, `settings.js`, `util.js`
  - capabilities: LOOP-BOBA, LOOP-REAL
- `extension/lib/engine-research.js` (663 lines): A brick of the Engine: Ask AIs, Research and Read a site: the same question to several AIs, web research with sources, reading one site politely (robots.txt), and checking which AIs are ready.
  - snaps onto: `brain.js`, `policy.js`, `records.js`, `settings.js`, `tab.js`, `util.js`, `web-memory.js`
  - capabilities: AI-SITES, AI-CROSSCHECK, AG-READERS, SET-SITES, UI-WEB, UI-CHANGES, UI-FIND, UI-HEALTH, UI-MOVES
- `extension/lib/engine-crawl.js` (331 lines): A brick of the Engine: the spider you can watch on the page.
  - snaps onto: `crawler.js`, `debug.js`, `emblem.js`, `look.js`, `semantic-controls.js`, `tab.js`, `util.js`
  - capabilities: UI-CRAWL
- `extension/lib/engine-swarm.js` (395 lines): A brick of the Engine: the swarm (6.0), several tasks at once.
  - snaps onto: `debug.js`, `settings.js`, `util.js`
  - capabilities: AG-SWARM

### Learning

Skills it learns by doing or is given, and its guesses with their score.

- `extension/lib/skills.js` (596 lines): Spider's skills: procedures it can follow, and learn.
  - snaps onto: `brain.js`, `records.js`, `semantic-controls.js`, `util.js`
  - capabilities: SKL-ADD, SKL-USE, SKL-LEARN, SKL-PACK, SKL-REPO, SKL-GUESS, FAST-FINISH
- `extension/lib/guess.js` (127 lines): Spider's guesses, and how often they were right.
  - snaps onto: `records.js`
  - capabilities: SKL-GUESS
- `extension/skills/index.json` (52 lines): The list of starter skills, their groups, and skills merged into others.
  - capabilities: SKL-PACK

### Runs on its own

Schedules, page watchers and notifications. The browser wakes Spider at the right time. Since 6.0 your phone and the SPHERE website can reach it too, through your switches; since 6.1 it can tell your phone each step and send a picture of the page.

- `extension/lib/schedule.js` (123 lines): Jobs that run on their own: a task, a Boba work loop, or a watch on a page ("tell me when this changes").
  - snaps onto: `util.js`
  - capabilities: SCH-RUN, SCH-WATCH
- `extension/lib/notify.js` (39 lines): Tells you when Spider needs you or finished something: a Windows notification, and (if you set it up) a short alert on your phone through ntfy.sh.
  - snaps onto: `records.js`, `remote.js`
  - capabilities: NOTE-SEND
- `extension/sw.js` (121 lines): Background. Tiny on purpose: the real work happens in the Spider panel, so nothing runs (or uses memory) when you are not using Spider.
  - snaps onto: `schedule.js`, `util.js`
  - capabilities: SCH-RUN
- `extension/lib/remote.js` (389 lines): Remote control (6.0): your phone, any message, and the SPHERE website.
  - snaps onto: `util.js`
  - capabilities: RC-REMOTE, RC-LIVE, RC-SCREEN, UI-FIND
- `extension/lib/live.js` (206 lines): The live feed (6.1): what Spider does, sent to your phone as it happens.
  - snaps onto: `util.js`
  - capabilities: RC-LIVE

### Helper on your PC

A small Python program the browser starts: Python runs, files, and the Windows desktop. Spider Desktop, the note on your screen, links to it.

- `extension/lib/helper.js` (155 lines): Talks to the Spider helper: a small Python program on this PC (helper/spider_helper.py) that the browser starts through its own channel for extensions ("native messaging").
  - snaps onto: `debug.js`, `records.js`
  - capabilities: PY-HELPER
- `helper/spider_helper.py` (2018 lines): Spider helper -- the part of Spider that runs on your PC.
  - snaps onto: `selftest_fixtures.py`, `spider_desktop.py`, `winui.py`
  - capabilities: PY-HELPER, PY-ENV, PY-RUN, PY-OUT, PY-ERR, PY-FILE, PY-TIMEOUT, PY-SAVE, TL-REQ, DK-WINDOWS, DK-FOCUS, DK-CURSOR, DK-MOUSE, DK-KEYS, DK-INPUT, DK-OPEN, DK-READ, DK-NOTE, SK-PYCOMPAT, SEC-SWITCH
- `helper/winui.py` (364 lines): Windows desktop, the way Spider sees web pages.
  - capabilities: DK-UIA, DK-UIA-ACT, DK-SHOT, DK-OCR
- `helper/desktop_testwin.py` (78 lines): The little window "Prove it on this PC" uses to test the mouse and keyboard.
- `helper/install_helper.bat` (21 lines): Sets up the helper on Windows: one double-click.
- `helper/spider_desktop.py` (1076 lines): Spider Desktop -- Spider on your desktop: a small spider you can click, a note Spider writes to you, and a box where you write back.
  - capabilities: DK-NOTE, DK-CONFIG, SEC-SWITCH
- `extension/lib/desktop.js` (225 lines): Spider in the browser, talking with Spider Desktop: the note on your screen (helper/spider_desktop.py).
  - snaps onto: `records.js`, `util.js`
  - capabilities: DK-NOTE, DK-CONFIG

### Your controls (4.0, 4.1)

Every setting, limit and security check in one list, each with a switch; the rules that decide what may happen by itself; and the pages where you see and change them.

- `extension/lib/settings.js` (1066 lines): Every setting Spider has, in one place.
  - capabilities: SET-CENTER, SET-CONFIRM, SET-PRESET, SEC-SWITCH, SET-AUTONOMOUS
- `extension/lib/policy.js` (169 lines): What Spider may do by itself, decided only by YOUR settings.
  - snaps onto: `brain.js`
  - capabilities: POL-RISKY, POL-SECRET, POL-CODEGATE, SET-POLICY, SET-SITES, SET-ABILITY, SET-STEP
- `extension/lib/settings-store.js` (64 lines): Reading and changing settings from a Spider page that is not the panel (the Settings page, the Debug page).
  - snaps onto: `debug.js`, `settings.js`, `silk.js`
  - capabilities: SET-LEDGER
- `extension/lib/debug.js` (124 lines): Spider's debug trail, for the Debug page.
  - capabilities: DBG-TRAIL
- `extension/settings.html` (96 lines): The page: Settings - Spider
  - snaps onto: `settings.js`
- `extension/settings.js` (549 lines): Settings.js (the page) -- every Spider setting and limit, each with a switch.
  - snaps onto: `ai.js`, `debug.js`, `settings-store.js`, `settings.js`
  - capabilities: SET-CENTER, SET-CONFIRM, SET-PRESET, SET-AUTONOMOUS
- `extension/debug.html` (115 lines): The page: Debug - Spider
  - snaps onto: `debug.js`
- `extension/debug.js` (668 lines): Debug.js (the page) -- health checks, the live debug trail, what Spider is doing right now, quick modes, page tools, the ledger and storage.
  - snaps onto: `brain.js`, `debug.js`, `local-ai.js`, `records.js`, `remote.js`, `settings-store.js`, `settings.js`, `tab.js`, `web-memory.js`
  - capabilities: DBG-PAGE, DBG-WHOAMI, UI-CRAWL

### Proof

The tests that prove each piece works, and the rules that turn results into colours. Since 6.6.1, each piece's code line by line, proving one piece again, and your checklist P00-P16 filled from evidence.

- `extension/lib/selftest.js` (1448 lines): "Prove it on this PC".
  - snaps onto: `ai.js`, `blocks.js`, `brain.js`, `checklist.js`, `checks.js`, `guess.js`, `lego-data.js`, `live.js`, `local-ai.js`, `policy.js`, `proof.js`, `records.js`, `remote.js`, `schedule.js`, `settings.js`, `silk.js`, `skills.js`, `status.js`, `tab.js`, `util.js`, `web-memory.js`
  - capabilities: UI-NEEDS, UI-SOURCE
- `extension/lib/checks.js` (102 lines): The list of Prove it's checks, which pieces each one proves, and (6.6.1) what each check needs to run, so one piece can be proven again on its own.
  - capabilities: UI-AGAIN
- `extension/lib/blocks.js` (270 lines): MILLENNIUM: Spider's capabilities as pieces you can inspect.
- `extension/lib/status.js` (193 lines): Turns recorded evidence into MILLENNIUM colours.
  - snaps onto: `blocks.js`, `records.js`
  - capabilities: UI-MILL, UI-NEEDS, UI-AGAIN, UI-CHAIN
- `extension/lib/proof-data.js` (1221 lines): Made by tools/make_lego.py from the real code.
- `extension/lib/proof.js` (70 lines): 6.6.1 "Proof you can hold": each piece traced to its code and to what proves it, in words.
  - snaps onto: `checks.js`, `proof-data.js`
  - capabilities: UI-SOURCE
- `extension/lib/checklist.js` (187 lines): 6.6.1: the owner checklist P00-P16 (the owner's priority review of Dec 19, "D19"), each requirement filled from evidence and never typed in: the MILLENNIUM pieces that prove it (their colours in one environment) and the 
  - snaps onto: `blocks.js`, `checks.js`, `proof-data.js`
  - capabilities: UI-PROOF
- `extension/lib/again.js` (23 lines): 6.6.1: ask the Spider panel to prove some pieces or checks again (MILLENNIUM's drawer and the Proof page).
  - snaps onto: `records.js`
  - capabilities: UI-AGAIN
- `helper/selftest_fixtures.py` (1071 lines): A tiny fake internet for testing Spider 2, served on 127.0.0.1 only: - websites: a shop with a newsletter form, a store with products, a members login page, a hostile page that tries to trick and auto-approve Spider, a l
- `extension/evidence/lab.json` (data): The test results from the lab that ship with this version (MILLENNIUM shows them).

### The look (5.0)

One look on every page: the colours and type, the light theme and calm mode, the Spider emblem that shows what it is doing, the step timeline, and the owner's bay with the map and key of every part. Since 6.2, Spider's web: the site Read site reads, drawn as it reads it. Since 6.3, what changed: Spider remembers each site it read (codes, never words) and rings what is new, changed or broken on the next read. Since 6.4, several readers at once, each with its own spider on the web, taking turns at the site.

- `extension/lib/look.js` (74 lines): The owner's "Look and feel" settings (theme, text size, reduce motion) on every Spider page, kept in step when they change anywhere.
  - capabilities: UI-LOOK
- `extension/lib/emblem.js` (197 lines): Spider's living emblem: eight legs, a body in the colour of what Spider is doing, gold eyes that look where the work is.
  - capabilities: UI-LOOK
- `extension/lib/steps.js` (64 lines): The mission card's timeline (5.0): one line per step, built from the engine's live signals (engine.signal).
  - capabilities: AG-MISSION, UI-STEPS
- `extension/lib/bay.js` (1214 lines): The owner's bay at the bottom of the Spider panel (5.0).
  - snaps onto: `brain.js`, `debug.js`, `emblem.js`, `look.js`, `records.js`, `settings.js`, `status.js`
  - capabilities: UI-BAY, UI-ONE
- `extension/lib/web.js` (356 lines): Spider's web (6.2): the site "Read site" reads, drawn as an orb web that grows while Spider reads it.
  - snaps onto: `web-memory.js`
  - capabilities: AG-READERS, UI-WEB, UI-CHANGES, UI-FIND, UI-HEALTH
- `extension/lib/web-draw.js` (502 lines): Draws Spider's web (lib/web.js) on a canvas (6.2): rings like an orb web's spiral, each link a silk thread, each page a knot in the colour of how it went, and Spider's own spider (emblem.js drawSpider) walking the thread
  - snaps onto: `emblem.js`, `web.js`
  - capabilities: AG-READERS, UI-WEB, UI-CHANGES, UI-FIND, UI-HEALTH
- `extension/lib/web-memory.js` (240 lines): Spider remembers the web of each site it reads (6.3), so the next Read site of the same site shows what changed: pages that are new, pages whose words changed (and which lines are new), pages that now fail, and pages tha
  - snaps onto: `util.js`
  - capabilities: UI-CHANGES

### What you see

The panel you work in, and the map, the board, the Python workbench and this Lego manual. Since 6.6.1, Proof you can hold: the checklist, every check's last proof and the HP test sheet.

- `extension/panel.html` (238 lines): The page: Spider
  - snaps onto: `panel.js`
- `extension/panel.js` (2736 lines): The Spider panel: where you give jobs, say yes or no, and see everything Spider does.
  - snaps onto: `ai.js`, `bay.js`, `brain.js`, `checklist.js`, `debug.js`, `desktop.js`, `dom.js`, `emblem.js`, `engine-swarm.js`, `engine.js`, `guess.js`, `helper.js`, `live.js`, `look.js`, `notify.js`, `records.js`, `remote.js`, `schedule.js`, `selftest.js`, `settings.js`, `silk.js`, `skills.js`, `status.js`, `steps.js`, `util.js`, `web-draw.js`, `web-memory.js`, `web.js`
  - capabilities: BR-TAB, POL-APPROVE, POL-STOP, AI-SAW, AG-SWARM, AG-MISSION, AG-RECOVER, TL-GITHUB, SKL-REPO, DK-INPUT, SCH-RUN, SCH-WATCH, SCH-SITE, RC-REMOTE, RC-LIVE, UI-WALL, RC-SCREEN, REP-BUNDLE, UPD-APPLY, UI-KINDS, UI-NEEDS, UI-AGAIN, UI-SILK, SET-LEDGER, DBG-PAGE, DBG-WHOAMI, SEC-LEDGERCHECK, UI-ROUTE, UI-STEPS, UI-WHY, UI-EVIDENCE, UI-DOHERE, UI-WEB, UI-FIND, UI-MOVES
- `extension/sphere.html` (109 lines): The page: SPHERE - Caveman Focus
  - snaps onto: `sphere.js`
- `extension/sphere.js` (1631 lines): SPHERE: the navigable map of Caveman Focus, drawn only from Spider's real records.
  - snaps onto: `ai.js`, `blocks.js`, `brain.js`, `checklist.js`, `emblem.js`, `engine-swarm.js`, `graph.js`, `helper.js`, `live.js`, `look.js`, `proof-data.js`, `records.js`, `schedule.js`, `settings.js`, `silk.js`, `skills.js`, `spin.js`, `status.js`, `util.js`, `web-draw.js`, `web.js`
  - capabilities: AG-MISSION, RC-REMOTE, UI-SPHERE, UI-SPARKS, UI-KINDS, UI-TRAIL, DBG-PAGE, UI-ROUTE, UI-EVIDENCE, UI-DOHERE, UI-WEB, UI-MOVES
- `extension/lib/graph.js` (325 lines): Builds SPHERE's map from Spider's real records: the silk ledger (tasks, loops, steps, sites, AIs, Python runs), the helper's scripts and runs, tool records, MILLENNIUM evidence and the live state.
  - snaps onto: `blocks.js`
  - capabilities: AG-RECOVER, UI-KINDS
- `extension/lib/spin.js` (91 lines): The SPHERE spin: on or off, speed, direction and how many turns.
- `extension/sphere-bridge.js` (115 lines): Connects the SPHERE website to Spider, so the spin you set on the website and the spin on Spider's SPHERE page stay the same.
  - capabilities: RC-REMOTE, UI-TRAIL
- `site/index.html` (49 lines): The page: SPHERE website - Caveman Focus
  - snaps onto: `site.js`
- `site/site.js` (216 lines): The SPHERE website: a sphere you can spin, and the same spin as Spider's SPHERE page.
- `extension/millennium.html` (47 lines): The page: MILLENNIUM - Spider's capabilities
  - snaps onto: `millennium.js`
- `extension/millennium.js` (1136 lines): The capability board.
  - snaps onto: `again.js`, `blocks.js`, `checks.js`, `emblem.js`, `look.js`, `proof.js`, `records.js`, `status.js`, `util.js`
  - capabilities: UI-MILL, UI-NEEDS, UI-SOURCE, UI-AGAIN, UI-ABILITY, UI-ASSEMBLE, UI-REPLAY, UI-CHAIN
- `extension/workbench.html` (28 lines): The page: Python workbench - Spider
  - snaps onto: `workbench.js`
- `extension/workbench.js` (90 lines): The Python workbench: every script Spider saved, every run, the exact code, what it printed, its errors and the files it made.
  - snaps onto: `helper.js`, `look.js`, `records.js`
- `extension/lego.html` (40 lines): The page: LEGO - Spider, brick by brick
  - snaps onto: `lego.js`
- `extension/lego.js` (323 lines): LEGO: Spider, brick by brick.
  - snaps onto: `blocks.js`, `lego-data.js`, `look.js`, `skills.js`, `status.js`
  - capabilities: UI-LEGO
- `extension/lib/lego-data.js` (1915 lines): Made by tools/make_lego.py from the real code.
- `extension/welcome.html` (69 lines): The page: Spider 5.0 is installed
  - snaps onto: `welcome.js`
- `extension/welcome.js` (13 lines): The welcome page: opens Spider in its own window.
  - snaps onto: `look.js`, `util.js`
- `extension/owner-proof.html` (74 lines): The page: Proof you can hold - Spider
  - snaps onto: `owner-proof.js`
  - capabilities: UI-PROOF
- `extension/owner-proof.js` (441 lines): 6.6.1 "Proof you can hold": the owner checklist P00-P16 filled from evidence (never typed in), every Prove it check's last proof in each environment (the HP column), and a printable HP test sheet with this build's number
  - snaps onto: `again.js`, `blocks.js`, `checklist.js`, `checks.js`, `debug.js`, `records.js`, `status.js`
  - capabilities: UI-PROOF

## What it can do (139 capability bricks)

### Browser

- **BR-TAB Tab identification**: Finds the tab to work in and takes hold of it (trusted input through the browser's debugger). *Holds up:* BR-READ, BR-KEY, BR-SCROLL, BR-NAV, BR-CARD, AI-CHAT.
- **BR-READ Page inspection**: Turns a page into text plus a numbered list of controls the brain can point at. *Snaps onto:* BR-TAB. *Holds up:* BR-SHADOW, BR-FIND, BR-CLICK, BR-TYPE, BR-POPUP, BR-OPERATE, VIS-LOOK, AI-OWN, AG-PLAN, TL-SKILLMD.
- **BR-SHADOW Shadow DOM inspection**: Pierces open Shadow DOM roots so modern Web Components (YouTube, GitHub, Reddit, Gemini) are fully visible and clickable. *Snaps onto:* BR-READ. *Holds up:* AI-SAW.
- **BR-FIND Find on page**: Searches the whole page for words and scrolls to the first match. *Snaps onto:* BR-READ.
- **BR-CLICK Click (targeting + real input)**: Clicks the exact element, as real mouse input, and checks the click landed. *Snaps onto:* BR-READ. *Holds up:* BR-COMBO, BR-NEWTAB, BR-OPERATE, SKL-REPLAY, FAST-PLAN, UI-CRAWL.
- **BR-COMBO Keyboard combos & hover/mouse**: Sends modifier chords (Ctrl+A, Shift+Tab, F1-F12), hover, double-click and right-click as real trusted input. *Snaps onto:* BR-CLICK, BR-KEY.
- **BR-TYPE Typing**: Types into a box and checks the text really went in. *Snaps onto:* BR-READ.
- **BR-KEY Keys**: Presses keys such as Enter, Tab and Escape. *Snaps onto:* BR-TAB. *Holds up:* BR-COMBO.
- **BR-SCROLL Scrolling**: Scrolls so the brain sees more of the page. *Snaps onto:* BR-TAB.
- **BR-NAV Open a page (verified)**: Opens an address and checks the page really changed; says so when it did not. *Snaps onto:* BR-TAB. *Holds up:* BR-OPERATE.
- **BR-NEWTAB Follow new tabs**: When a link opens a new tab, Spider follows it there. *Snaps onto:* BR-CLICK.
- **BR-CARD Approval card on the page**: Shows each step on the page itself; page scripts cannot press it (as shipped: Security checks can switch that off). *Snaps onto:* BR-TAB. *Holds up:* BR-POPUP, BR-OPERATE, POL-APPROVE, SEC-PAGECLICK, UI-CRAWL.
- **BR-POPUP Pages with a pop-up (6.5.4)**: A pop-up on a page (a modal dialog) covers everything and takes the clicks from the rest of the page. Spider lists the pop-up's own controls first and marks the ones behind it, draws the AI's numbered boxes above it, puts its card inside it so your click reaches it, keeps the page spider above it, and never dims the page. *Snaps onto:* BR-READ, BR-CARD, UI-CRAWL. *Holds up:* UI-CRAWL.
- **BR-OPERATE Browser interaction, end to end**: A real task on a page: read, click with your OK, verify the result. *Snaps onto:* BR-READ, BR-CLICK, BR-NAV, BR-CARD, POL-APPROVE, AG-PLAN. *Holds up:* TL-GITHUB.

### Your controls

- **POL-APPROVE Approval flow**: Clicks and typing wait for your Allow (panel or page). Allow + trust, Skip and Stop work. *Snaps onto:* BR-CARD. *Holds up:* BR-OPERATE, AI-OWN, AG-SWARM, RC-REMOTE, SET-POLICY, UI-WHY.
- **POL-RISKY Risky steps always ask (as shipped)**: Send, buy, delete, post, log in: your click every time, even with auto-allow on or a Boba task, unless you change that kind in Settings.
- **POL-SECRET Never types secrets (as shipped)**: Passwords and card numbers are never typed; Spider asks you to do it. A setting can change it.
- **POL-CODEGATE Python asks every time (as shipped)**: Every Python run and program launch waits for your Allow, with the code shown (SP-CODE-GATE), unless you change it in Settings. *Holds up:* PY-EXEC.
- **POL-STOP STOP stops everything**: STOP stops everything at once: the task, every swarm task, a card waiting for you, a running Python script and a live Auto Clicker run, and it gives the mouse and keyboard back. It works from the panel, the card on the page, the note on your desktop, your phone and the SPHERE page; the ledger says STOPPED, and nothing more happens after it. (6.6.2: a piece of its own, the Forge prototype's SP-SAFE-001.)

### AI brains

- **AI-CHAT Talk to a web AI**: Types into an AI chat page in Spider's window and reads the reply, without resending blindly. *Snaps onto:* BR-TAB. *Holds up:* VIS-LOOK, AI-SITES, AI-FAILOVER, AI-SAW, AI-CROSSCHECK, AG-PLAN, LOOP-BOBA.
- **VIS-LOOK The AI sees the page**: A screenshot with numbered boxes goes with the next message (through the upload box, or pasted). *Snaps onto:* AI-CHAT, BR-READ.
- **AI-SITES Your AI sites**: Your real ChatGPT, Claude, Gemini... reachable and logged in (from "Check AIs"). *Snaps onto:* AI-CHAT.
- **AI-FAILOVER Switch AIs when one fails**: If one AI stalls or needs a login, the next one takes over with the full picture. *Snaps onto:* AI-CHAT. *Holds up:* AI-SAW.
- **AI-SAW When the reader sees nothing (6.5.5)**: An AI website that draws its answer where Spider's reader does not look (inside a shadow root, or a frame) no longer leaves Spider waiting the whole longest wait for nothing. Spider looks there too (closed shadow roots on web components as well), takes a picture of the AI's page (kept in the panel only), says how much it found and where, and puts an eye at AI on Spider at work. Once the site's own 'still writing' sign has gone, it stops waiting. Settings, AI brain: 'When the reader sees nothing': say so (as it ships), use the text when it reads as a whole answer, or don't look (the wait as before). *Snaps onto:* AI-CHAT, BR-SHADOW, AI-FAILOVER, UI-MOVES.
- **AI-OWN Spider's own brain (no AI)**: Does the plain steps a task names (open a site, click or type into something named, search, choose, press a key, scroll, wait) without any AI, through the same approvals; hands the rest to the AI with what it did, or is the only brain and says why it stops. *Snaps onto:* BR-READ, POL-APPROVE.
- **AI-LOCAL An AI program on this PC**: Ollama, LM Studio or llama.cpp as the brain or the judge: no website and no window. It stays on this PC unless you switch that on (typed YES); every message is in the ledger first and never resent by itself. *Snaps onto:* SK-CHAIN.
- **AI-CROSSCHECK Ask several AIs and compare**: Same question to several AIs; agreements and lone claims are found on this PC. *Snaps onto:* AI-CHAT.

### Missions

- **AG-PLAN Task planning**: The brain picks one action at a time from the real page; replies are parsed and repaired. *Snaps onto:* AI-CHAT, BR-READ. *Holds up:* BR-OPERATE, AG-REPAIR, AG-SWARM, AG-VERIFY, AG-MISSION, LOOP-BOBA, PY-EXEC, SKL-USE, SKL-LEARN, SCH-RUN, FAST-QUICK, FAST-PLAN, FAST-EXPECT.
- **AG-REPAIR Tolerant JSON action repair**: Automatically rescues trailing commas and multi-line raw strings (such as Python code) in AI JSON replies without wasting retries. *Snaps onto:* AG-PLAN.
- **AG-SWARM Swarm: several tasks at once**: Each task in its own window with its own numbered spider and its own AI chat tab; the same approvals, one card at a time; one STOP stops them all; every task in the ledger. 6.6: the ■ on a task's row stops only that task, or skips it before it starts; the others carry on, its turn goes to the next task, and the swarm ends done when every other task is ("Swarm done (1 stopped by you)"), with a KEEPER line for each task you stopped. 6.6.2: the ⏸ on a task's row (or on SPHERE's line for it, or "pause 2" from afar) pauses only that task at its next safe point while the others carry on; ▶ (or "resume 2") carries it on. Resume for the whole swarm never wakes a task you paused on its own, the swarm's line counts it as paused, and each pause and resume is a KEEPER line. *Snaps onto:* AG-PLAN, POL-APPROVE, UI-CRAWL. *Holds up:* DK-INPUT, UI-WALL, UI-TRAIL.
- **AG-READERS Several readers on one site (6.4)**: Read site can read several pages at once (Settings, Research: "Readers at once", 1 to 16; 1 as Spider ships), each reader with its own spider on the web in its own colour. They take turns at each website, so a site never gets a page sooner than the pause between pages allows; robots.txt is fetched once per site and Spider's window reads one page at a time. Pages being read count against the page budget, Pause holds before the next page, Stop lets each reader finish its page, and the result lists pages in the order they were started. *Snaps onto:* UI-WEB.
- **AG-VERIFY Result verification**: Each step is checked (page changed, click landed, text typed, Python output expected). *Snaps onto:* AG-PLAN.
- **AG-MISSION Mission view**: Goal, step, part in use, next action and last result, live in the panel and SPHERE. 6.5.3: the AI's plan ahead (the steps it planned in one reply, not done yet; a stopped one stays struck through, with why) in the step list and SPHERE's "The AI's plan ahead". *Snaps onto:* AG-PLAN. *Holds up:* UI-ROUTE, UI-STEPS, UI-MOVES.
- **AG-RECOVER Continuity recovery**: A task cut off by a closed browser is remembered and can resume where it stopped. 6.6.2: offered again grey, with a Resume knot where it stopped: on Spider at work (its saved moves grey; the knot resumes it) and on SPHERE (the task grey with the knot; its button shows the panel's offer). SPHERE no longer calls a running task cut off. *Snaps onto:* SK-CHAIN.
- **FAST-SETTLE Quick page check after each step**: Spider notes when the page last changed and what a step made it load, and goes on as soon as the page is still and nothing the step started is still loading, instead of always waiting about a second. It waits for slow data it can see coming. *Snaps onto:* FAST-QUICK.
- **FAST-PLANDONE Finish in the same reply as the plan**: The AI may end a plan with done and the words the page will show; Spider only finishes that way when every step worked, the page shows those words and every fact in the summary is on the page or in the task. *Snaps onto:* FAST-PLAN, FAST-EXPECT.
- **FAST-QUICK Take the answer the moment it is complete**: Spider looks 4 times a second while the AI writes and takes the answer as soon as it holds a whole step and the AI website is done, instead of waiting for it to sit still. *Snaps onto:* AG-PLAN. *Holds up:* FAST-SETTLE.
- **FAST-PLAN Several steps from one reply**: The AI may plan the obvious next steps together; Spider finds each control again by its role and words before using it and stops the plan at the first surprise. *Snaps onto:* AG-PLAN, BR-CLICK. *Holds up:* FAST-PLANDONE.
- **FAST-EXPECT Check what a step should show**: When the AI says what the page will show after a step, Spider looks for it and tells the AI (and stops a plan) when it is not there. *Snaps onto:* AG-PLAN. *Holds up:* FAST-PLANDONE.

### Boba loop

- **LOOP-BOBA Boba work loop**: Check in with Boba, run its task with your brain AI, report back, repeat. *Snaps onto:* AI-CHAT, AG-PLAN. *Holds up:* LOOP-REAL.
- **LOOP-REAL Your Boba chat**: Your real Boba chat page is reachable and Spider sees its message box (from "Check Boba"). *Snaps onto:* LOOP-BOBA.

### Python workbench

- **PY-HELPER Helper connection**: The browser starts the Spider helper on this PC and they talk (native messaging). *Holds up:* PY-ENV, TL-REQ, SKL-ADD, SKL-REPO, DK-WINDOWS, DK-CURSOR, DK-SHOT, DK-NOTE, UPD-APPLY, SK-PYCOMPAT.
- **PY-ENV Python environment detection**: Knows which Python is installed and where Spider's workspace is. *Snaps onto:* PY-HELPER. *Holds up:* PY-RUN, PY-EXEC.
- **PY-RUN Script creation and execution**: Writes a script to its own folder and runs it with this PC's Python. *Snaps onto:* PY-ENV. *Holds up:* PY-OUT, PY-ERR, PY-FILE, PY-TIMEOUT, PY-SAVE, PY-EXEC, TL-STAGES.
- **PY-OUT Output capture**: Captures what the script printed, exactly. *Snaps onto:* PY-RUN. *Holds up:* PY-SAVE, PY-EXEC.
- **PY-ERR Error handling**: Catches errors and shows them to the brain so it can fix the code. *Snaps onto:* PY-RUN. *Holds up:* PY-EXEC.
- **PY-FILE File access**: Scripts read and write files; Spider lists what they made. *Snaps onto:* PY-RUN. *Holds up:* PY-EXEC.
- **PY-TIMEOUT Time limit and Stop**: A script that runs too long, or that you STOP, is ended. *Snaps onto:* PY-RUN.
- **PY-SAVE Keep scripts that worked**: A run that passed its check is saved as a version and can be run again by name. *Snaps onto:* PY-RUN, PY-OUT. *Holds up:* PY-EXEC.
- **PY-EXEC Python execution, complete**: The brain writes code, you approve it, it runs, the output is checked against what was expected. *Snaps onto:* PY-ENV, PY-RUN, PY-OUT, PY-ERR, PY-FILE, PY-SAVE, POL-CODEGATE, AG-PLAN. *Holds up:* SKL-SCRIPT.

### Tools and skills

- **TL-RECORD Tool records**: Name, source, purpose, type, how to run it, requirements, evidence, reuse. *Holds up:* TL-STAGES, TL-REUSE, TL-GITHUB.
- **TL-STAGES Found > Understood > Available > Tested > Reusable**: Each step is earned by evidence (a check, a passing run), never by reading alone. *Snaps onto:* TL-RECORD, TL-REQ, PY-RUN.
- **TL-REQ Requirements check**: Is this Python module or program installed here? *Snaps onto:* PY-HELPER. *Holds up:* TL-STAGES.
- **TL-REUSE Skill reuse**: Tools and scripts that worked before are offered to the brain when a new task fits. *Snaps onto:* TL-RECORD.
- **TL-SKILLMD Skill instruction reading**: Recognises a SKILL.md instruction package and tells the brain. *Snaps onto:* BR-READ. *Holds up:* TL-GITHUB.
- **TL-GITHUB GitHub discovery**: "Find tools" searches GitHub, reads READMEs and SKILL.md files, and records candidates. *Snaps onto:* BR-OPERATE, TL-RECORD, TL-SKILLMD.
- **TL-OPERATE Operate external skills**: Follow a found skill's instructions in a task, and run the Python files that come with it (with your OK). *Snaps onto:* SKL-USE, SKL-SCRIPT.

### Windows desktop

- **DK-WINDOWS Window identification**: Lists the open windows with title, program and position. *Snaps onto:* PY-HELPER. *Holds up:* DK-FOCUS, DK-OPEN, DK-READ, DK-UIA.
- **DK-FOCUS Bring a window to the front**: Brings the chosen window forward, and checks it is really in front before typing. *Snaps onto:* DK-WINDOWS. *Holds up:* DK-KEYS.
- **DK-CURSOR Cursor detection**: Reads where the mouse pointer is, and moves it. *Snaps onto:* PY-HELPER. *Holds up:* DK-MOUSE.
- **DK-MOUSE Mouse click**: Clicks at a screen position; the test window confirms it. *Snaps onto:* DK-CURSOR. *Holds up:* DK-INPUT.
- **DK-KEYS Keyboard**: Types text and presses keys in the front window; the test window confirms it. *Snaps onto:* DK-FOCUS. *Holds up:* DK-INPUT.
- **DK-INPUT Who has the mouse and keyboard (6.6.2)**: Steps that use this PC's real mouse and keyboard (typing into a window, a key, a click on the screen, bringing a window to the front, opening a program, a live Auto Clicker run) take them one at a time, in the order they asked, so two swarm tasks never type into each other. The task card's chip, SPHERE's "Mouse & keys" and "status" from afar say who has them, doing what (the window, never the words typed), and who waits. STOP gives them back at once: the helper (3.4.0) stops typing between its chunks of 20 characters and does no key, click or window change asked for before the STOP, and a step still waiting never gets them. A swarm task stopped on its own gives back only its turn. *Snaps onto:* DK-KEYS, DK-MOUSE, AG-SWARM.
- **DK-OPEN Open programs**: Opens a program, file or address, and reports the new window. *Snaps onto:* DK-WINDOWS.
- **DK-READ Read window text**: Reads the text of classic Windows controls (never password boxes). *Snaps onto:* DK-WINDOWS.
- **DK-UIA Window control list**: A numbered list of a window's buttons, boxes and menus (Windows UI Automation, what screen readers use). *Snaps onto:* DK-WINDOWS. *Holds up:* DK-UIA-ACT.
- **DK-UIA-ACT Use controls by number**: Press a button or fill a box from that list, without the mouse when the app allows it. *Snaps onto:* DK-UIA.
- **DK-SHOT Desktop screenshots**: A picture of a window or the whole screen, for the AI to look at. *Snaps onto:* PY-HELPER. *Holds up:* DK-OCR.
- **DK-OCR Read any window's text**: Windows' own text recognition, for apps that don't share their text. *Snaps onto:* DK-SHOT.
- **DK-NOTE Spider on your desktop**: A note on your screen that you and Spider write to each other: what you type reaches Spider, its answers and STOP come back, and both sides keep a ledger. *Snaps onto:* PY-HELPER. *Holds up:* DK-CONFIG.
- **DK-V3 SPIDER Desktop v3.3.13 / Forge**: Your earlier Windows desktop builds.
- **DK-CONFIG The note follows its settings**: Corner, how solid it is, on top or not, the greeting and the desktop keys, from the Settings page; kept for the next start. *Snaps onto:* DK-NOTE.

### Silk and memory

- **SK-CHAIN Silk ledger**: Every step is written to a hash-chained ledger; Spider stops if it is broken. *Holds up:* AI-LOCAL, AG-RECOVER, SK-TAMPER, SK-PYCOMPAT, UI-SPHERE, UI-SILK, SET-CENTER, SET-LEDGER.
- **SK-TAMPER Tamper detection**: An edited line is caught, by the browser and by Python. *Snaps onto:* SK-CHAIN. *Holds up:* SEC-LEDGERCHECK.
- **SK-PYCOMPAT Same as the Python O.S.S. silk**: The exported ledger checks out byte for byte with Python. *Snaps onto:* SK-CHAIN, PY-HELPER.

### Skills (self-learning)

- **SKL-ADD Add skills on the fly**: Paste a SKILL.md or a link, or drop a skill folder into SpiderWorkspace\skills: Spider picks it up while running. *Snaps onto:* PY-HELPER. *Holds up:* SKL-SCRIPT, SKL-PACK, SKL-REPO.
- **SKL-USE Use a skill in a task**: The skills that fit a task are offered to the brain; use_skill hands it the full instructions. *Snaps onto:* AG-PLAN. *Holds up:* TL-OPERATE.
- **SKL-LEARN Learn a skill by doing**: Every task that works is written down as a skill, with the exact steps that worked. *Snaps onto:* AG-PLAN. *Holds up:* SKL-REPLAY.
- **SKL-REPLAY Replay without asking the AI**: The same task again replays the saved steps (your OK rules unchanged); when the page shows the same result as last time Spider finishes on its own, otherwise the AI reads the result. If the site changed, the AI takes over and the skill updates itself. *Snaps onto:* SKL-LEARN, BR-CLICK. *Holds up:* SKL-GUESS, FAST-FINISH.
- **SKL-SCRIPT Run a skill's own scripts**: Python files that come with a skill run like any Python: shown to you first, with your OK. *Snaps onto:* PY-EXEC, SKL-ADD. *Holds up:* TL-OPERATE.
- **SKL-PACK Starter skills**: Spider comes with starter skills (from your screenshots): added once, never duplicated; your edits and deletions are kept. *Snaps onto:* SKL-ADD.
- **SKL-REPO A whole repo of skills**: A GitHub repo link adds every SKILL.md in it, with the scripts next to each (e.g. the eleven founder skills). *Snaps onto:* SKL-ADD, PY-HELPER.
- **SKL-GUESS Guess, and learn from it**: When unsure, Spider guesses instead of stopping: a similar task reuses saved steps with words swapped, a renamed button is matched to the closest one, and the AI marks its guesses. Each guess is scored right or wrong; Spider guesses less where it is often wrong. *Snaps onto:* SKL-REPLAY.
- **FAST-FINISH Finish a replay without the AI**: A replay ends on its own only when the page shows what it showed last time: the message that appeared, and every number, amount, address or link in the old answer. The AI's page is only opened if the replay needs it, and a task the AI says could not be done is not learned. *Snaps onto:* SKL-REPLAY.

### Runs on its own

- **SCH-RUN Schedules**: A task or Boba loop runs at the time you set, woken by the browser's alarm. *Snaps onto:* AG-PLAN. *Holds up:* SCH-WATCH, SCH-SITE.
- **SCH-WATCH Page watchers**: Checks a page on a schedule and tells you exactly what changed. *Snaps onto:* SCH-RUN.
- **SCH-SITE Site watchers (6.3)**: Reads a whole site again on a schedule and tells you only when something changed since the last read: new pages, changed pages, pages that now fail or work again. *Snaps onto:* SCH-RUN, UI-CHANGES.
- **NOTE-SEND Notifications**: A notification (and an optional phone alert) when Spider needs you or finishes. *Holds up:* RC-REMOTE.
- **RC-REMOTE Remote control (6.0)**: Your phone (an ntfy.sh topic), any message and the SPHERE website: status, stop, pause and resume; answering cards and starting tasks each with their own switch and a PIN; risky cards wait for you at the PC; every command, done or refused, in the ledger. All off as Spider ships. *Snaps onto:* NOTE-SEND, POL-APPROVE. *Holds up:* RC-LIVE, RC-SCREEN, UI-FIND.
- **RC-LIVE Live feed to your phone (6.1)**: Each step to your phone as it happens: send live (or have it with every task), quiet stops it. A few steps to a message, at most one every few seconds; a card that waits for you and the end go at once. Without task details, only task and step numbers and the kind of each step. Off as Spider ships. *Snaps onto:* RC-REMOTE.
- **RC-SCREEN A picture of the page to your phone (6.1)**: Send screen and Spider sends a picture of the page it works on (in a swarm, one for each worker; screen 2 for worker 2). Only while a task runs, only a web page, never a site your lists keep Spider off; the ledger says that it went, never what it shows. Off as Spider ships, with its own switch and the PIN. *Snaps onto:* RC-REMOTE.
- **REP-BUNDLE Report a problem**: One file with what went wrong, the log, silk and errors, ready to send to Claude.
- **UPD-APPLY Updates in one click**: A newer Spider zip in Downloads is checked, backed up and installed over this one. *Snaps onto:* PY-HELPER.

### SPHERE and MILLENNIUM

- **UI-SPHERE SPHERE navigation**: Selecting a node opens the real record behind it (task, script, tool, block...). *Snaps onto:* SK-CHAIN. *Holds up:* UI-SPARKS, UI-KINDS, UI-TRAIL, UI-EVIDENCE, UI-DOHERE, UI-WEB.
- **UI-SPARKS Moves on the sphere (6.6.2)**: SPHERE draws each of Spider's moves on the sphere itself, in 3D, in the colour Spider at work gives it: a spark along the sphere's own lines, out from SPIDER to the ability it went to and on to the thing itself (the site of the tab Spider works in, the AI by its name, the schedule that came due, your phone), back the same way for an answer; the lines it used keep the colour for a moment. A move of Spider itself rings SPIDER. With Calm nothing travels: the lines light up. Only real moves, only real lines. *Snaps onto:* UI-SPHERE, UI-MOVES.
- **UI-KINDS Everything connected (6.6.2)**: SPHERE draws every kind of thing with its own symbol (projects, missions, tasks, applications, repositories, skills, scripts, blocks, your documents, evidence, what needs you; your checklist P00-P16 and Spider's abilities), and every connection as one of seven kinds (contains, requires, produces, supports, depends on, blocks, belongs to), each from a real record. A click on a line says why the two are linked, in the record's own words; the key hides or shows a kind; the trail keeps where you started and how you got to each thing; "Show me everything connected to Caveman Focus" in the panel opens SPHERE on it. *Snaps onto:* UI-SPHERE, UI-ONE, UI-PROOF.
- **UI-TRAIL SPHERE: the swarm and the newest steps (6.1)**: On SPHERE, a swarm's workers each on a line of their own in their colours (the "Spider now" card stays the swarm instead of flipping between workers), and "Recent steps": the newest steps of the main task and every worker, newest first. With "Show what Spider is doing on the SPHERE website" on, the website hears the swarm in numbers only: working, waiting for you, finished. *Snaps onto:* UI-SPHERE, AG-SWARM.
- **UI-MILL MILLENNIUM evidence**: Each piece shows the recorded test result for each environment, never an assumed one. *Holds up:* UI-LEGO, UI-NEEDS, UI-SOURCE, UI-AGAIN, UI-PROOF, UI-ABILITY, UI-ASSEMBLE, UI-REPLAY, UI-CHAIN.
- **UI-LEGO LEGO manual**: Every piece of Spider as a brick: its job, its file, what it snaps onto and what it holds up, and one task traced through them. Made from the real code, so it cannot drift. *Snaps onto:* UI-MILL.
- **UI-NEEDS What needs work, live (6.6)**: MILLENNIUM's Needs work view: the red and yellow pieces of one environment, failing first, then the ones the most pieces stand on, each with its next repair (a failing piece that stands on another failing piece points at the one furthest down; otherwise the words come from what its test said). The next repair is also written on each red piece and in its drawer. "Spider, which parts of you aren't working?" in the panel opens it, never sent as a task. During Prove it, each piece changes colour as its own result comes in, the piece being tested is outlined, and a strip says which test runs and how many passed so far; the saved evidence follows at the end. *Snaps onto:* UI-MILL. *Holds up:* UI-AGAIN, UI-REPLAY.
- **UI-SOURCE Each piece's code, line by line (6.6.1)**: MILLENNIUM's drawer shows where each piece's code is: the file, the function or branch, its lines and the start of their SHA-256, made by tools/make_lego.py from the code this version shipped; what that code touches (Chrome's debugger, tabs, storage, the helper and its operations), with the permission each needs; and what proves the piece: its Prove it checks and the lab tests, with where their code is. Prove it's "source" check reads every one of those line ranges again from the files Chrome loaded and hashes them again. *Snaps onto:* UI-MILL, DBG-WHOAMI.
- **UI-AGAIN Prove one piece again (6.6.1)**: MILLENNIUM's drawer proves one piece again: only the Prove it checks that cover it run, with the checks those need brought along first (a page check needs the tab check, "views" needs the whole task, a replay needs the learned task), after the panel shows the plan and you press Run. The results add to the environment's results: every piece not tested keeps its own, the results shipped with Spider stay underneath this browser's own lab results, each evidence line says where it was earned, and a piece's newest result is never trimmed away. A busy panel says so instead of starting. *Snaps onto:* UI-MILL, UI-NEEDS. *Holds up:* UI-PROOF.
- **UI-PROOF Proof you can hold (6.6.1)**: Your checklist P00-P16 (your priority review of Dec 19) filled from evidence, never typed in: each requirement VERIFIED, PARTIAL, MISSING, BLOCKED or NOT APPLICABLE (that one only when you say so), with the pieces that prove it, their colours and dated tests in the environment you choose, the ideas behind it still open, and Prove it again for just its pieces. Beside it every Prove it check's last proof in each environment (the HP column), and a printable HP test sheet with this build's numbers filled in (Spider, helper, extension ID, files, where it was loaded from, profile folder, browser, date) and a block per HP trial for you to fill in: wanted, observed, missing evidence, next test, PASS, FAIL or INCONCLUSIVE. Opened from the bay, the Debug page and MILLENNIUM. *Snaps onto:* UI-MILL, UI-AGAIN, DBG-WHOAMI. *Holds up:* UI-KINDS.
- **UI-ABILITY Abilities made of pieces (6.6.2)**: MILLENNIUM's Abilities view draws each ability from its pieces in the order they work (Browser interaction: detect the tab, inspect the page, plan the step, your OK, target and act, verify; and Python, skills from outside, the Windows desktop, reading a whole site, the AIs, your phone, stop everything), each piece in its own colour, joined solid where both are green and dashed where a link is not finished, then the whole of it: finished end to end only when the test that runs all of it passed here. A working piece is shown apart from a finished ability. Each piece's drawer says what goes in and what comes out, which abilities it is part of, and its Spider Forge ID (the prototype's nine candidate IDs sit on eight pieces, none twice; one has no piece yet, and says why). The board's links are solid when finished, dashed when not. *Snaps onto:* UI-MILL, UI-CHAIN.
- **UI-ASSEMBLE Your assembly by drag (6.6.2)**: In my assembly: you make capabilities, name them and drag pieces from the board into them (or add them from a piece's drawer). Each capability shows its pieces in your order, each piece dashed while something it stands on is missing or not green, and what is still missing all the way down, each one a click to add. Putting a piece in accepts it into your assembly. Save my layout writes your capabilities, accepted pieces and notes to a file in your Downloads; Load a layout file puts them back after you say so, and Undo the load returns what you had. Spider never adds, moves or removes anything in it. *Snaps onto:* UI-MILL.
- **UI-REPLAY A failure replayed on the pieces (6.6.2)**: A failed result in a piece's drawer has Replay this failure: the Prove it run it came from plays back on the board, each piece it tested lighting up in turn in the colour its result had then, paced by the run's own timing, up to the failure, which shows its words, how the pieces it stands on did in that same run, and its next repair. Nothing runs again: only the saved results are shown. Calm mode shows it all at once. *Snaps onto:* UI-MILL, UI-NEEDS.
- **UI-SILK Silk Ledger Inspector**: Search, filter, and cryptographically verify the hash-chained silk ledger right inside the Spider panel (in browser or via Python). *Snaps onto:* SK-CHAIN. *Holds up:* UI-EVIDENCE.

### Settings and debug (4.0)

- **SET-CENTER Settings page: every setting with a switch**: Every setting and every limit Spider follows, in plain words, with its safe default. Nothing hidden: a test fails if code reads a setting that is not listed. *Snaps onto:* SK-CHAIN. *Holds up:* SET-CONFIRM, SET-LEDGER, SET-PRESET, DBG-PAGE, SEC-SWITCH, UI-WHY, UI-BAY.
- **SET-POLICY Asking-first rules follow your settings**: Each kind of step (reading, ordinary, sending, money, deleting, agreeing, keys, Python, programs, desktop, Clicker) is asked about, counted down or done, exactly as you set it. *Snaps onto:* POL-APPROVE. *Holds up:* SET-SITES, SET-ABILITY, SET-PRACTICE, SET-STEP.
- **SET-CONFIRM Loosening a protection asks first**: Risky changes need you to type YES, "take care" changes one click; going back to safe never asks. Only real clicks count. *Snaps onto:* SET-CENTER.
- **SET-LEDGER Every settings change is written down**: Each change goes into silk as "SETTING name: old -> new (where)", from the panel, the Settings page and the Debug page. *Snaps onto:* SK-CHAIN, SET-CENTER.
- **SET-PRESET Presets with a preview**: Careful, Balanced, Hands-off, Lockdown, Low-power, Debug, Practice and your own: you see every change before it is applied. *Snaps onto:* SET-CENTER. *Holds up:* SET-AUTONOMOUS.
- **SET-SITES Never / Only site lists**: Sites you list are never read, opened or touched, or are the only ones allowed. The AI is told, and Spider refuses. *Snaps onto:* SET-POLICY. *Holds up:* UI-WEB.
- **SET-ABILITY Switch whole abilities off**: Python, desktop control, the Clicker, skills, tools and screenshots: off means not offered to the AI and refused if asked. *Snaps onto:* SET-POLICY.
- **SET-PRACTICE Practice mode**: Spider plans and asks as usual, but no step is carried out; the ledger says PRACTICE. *Snaps onto:* SET-POLICY.
- **SET-STEP Step by step**: Every single step asks, even reading, until you turn it off. *Snaps onto:* SET-POLICY.
- **DBG-PAGE Debug page**: Health checks in words (panel, helper, note, ledger, protections, storage, Mission Control, Clicker, AIs), what Spider is doing now, page tools, storage and the report. 6.6.2: one health list, each worker on its own row: each swarm task (working, waiting for you, paused on its own, finished), each Read site reader and the page it reads, who has the mouse and keyboard, the spiders on pages, and every other Spider page that is open (each SPHERE, MILLENNIUM and Proof page answers for itself). *Snaps onto:* SET-CENTER. *Holds up:* DBG-WHOAMI, UI-BAY.
- **DBG-WHOAMI Who am I (6.6)**: The Debug page reads back which Spider this really is, from its files and not from a label: the version (manifest.json and the file list), the extension ID and how it was loaded, every file Chrome loaded checked against FILES.json (the first 16 hex digits of each file's SHA-256, made by tools/make_files.py), and the helper: its version, its folder, its own files against the same list, and the Spider copies that called it in the last 7 days. 6.6.1: also the folder the browser loaded it from, its profile folder (never the profile's name) and other Spiders loaded in that browser, read by the helper from the browser's own profile files, and the Auto Clicker's pairing (its file, address and whether it answers; never its token). A half-updated or edited folder is named file by file; another Spider copy talking to the helper is said in the panel once. Nothing leaves the PC; nothing is changed. *Snaps onto:* DBG-PAGE. *Holds up:* UI-SOURCE, UI-PROOF.
- **DBG-TRAIL Debug trail**: Timings and decisions (never page text or secrets) for finding problems, kept and shown live; how much follows your setting.
- **SEC-SWITCH Every security check has a switch**: The seven checks that had no switch in 4.0 are settings, on as shipped: real clicks only, other extensions on the helper, the note's key, messages as you, saved script versions, updates inside the folder and the ledger check, plus asking before loosening. *Snaps onto:* SET-CENTER. *Holds up:* SEC-PAGECLICK, SET-AUTONOMOUS, SEC-LEDGERCHECK.
- **SEC-PAGECLICK A page can press Allow only if you let it**: With "Only real clicks count" switched off, the card opens to the page and a script's click counts; the ledger says a script pressed it. *Snaps onto:* BR-CARD, SEC-SWITCH.
- **SET-AUTONOMOUS Fully autonomous preset**: One preset turns every asking rule and every security check off after one typed YES; a task then runs with no cards at all. *Snaps onto:* SET-PRESET, SEC-SWITCH.
- **SEC-LEDGERCHECK The ledger check can be switched off**: Off: Spider loads the ledger without checking it and says "not checked"; Re-verify still checks it when you click it. *Snaps onto:* SK-TAMPER, SEC-SWITCH.

### Ask, see, stop, prove (5.0)

- **UI-WALL The live wall (6.1)**: Under the swarm board, a small live picture of each worker's page, taken in turn while you look at the panel (at most one every 0.6 seconds: Chrome takes two a second at most). Only pages Spider may show, never by taking hold of a tab just for a picture; the pictures stay in the panel and are never kept. A switch in Settings, Swarm. *Snaps onto:* AG-SWARM.
- **UI-ROUTE Where a step goes, before it runs**: Before a step runs, the panel, its card and the timeline say whether it goes to the browser, Windows, a paired Clicker, Python, a tool, an AI or you. 6.6.2: and which one, beside it, in the panel, on the card and on SPHERE: the site, the window, the Auto Clicker preset (live, or a dry run that moves nothing), the Python script or the skill; never the words typed or the code. *Snaps onto:* AG-MISSION.
- **UI-STEPS Every step so far, with how it went**: The mission box keeps the task's steps in order, each one next, waiting for you, running, done, a problem or not done, from what the engine reports. *Snaps onto:* AG-MISSION.
- **UI-WHY Why it is waiting**: While Spider waits for your click, the mission box names the rule or the setting that made it ask, so you know where to change it. *Snaps onto:* POL-APPROVE, SET-CENTER.
- **UI-EVIDENCE Evidence one click away**: From the mission box, Evidence opens the ledger at this task's lines and See it in SPHERE opens the task on the map. *Snaps onto:* UI-SILK, UI-SPHERE.
- **UI-DOHERE Every SPHERE bubble leads somewhere**: Each node on the SPHERE map says what you can do there with a working button, the setup step it needs first, or what is missing. Buttons that need the panel say so when it is closed. *Snaps onto:* UI-SPHERE.
- **UI-CHAIN What blocks a piece**: MILLENNIUM traces every piece a capability stands on and every piece that stands on it, draws the chain, and lists the pieces that are not green yet, worst first. *Snaps onto:* UI-MILL. *Holds up:* UI-ABILITY.
- **UI-BAY Owner's bay**: At the bottom of the panel: a map and key of every part of Spider and the pieces around it, every setting with what it does and what off means, quick checks, developer tools and the serial plate. Since 6.5.5 the map is live: the Helper blinks on each real message one of Spider's pages sends it, toward the part of this PC it is for, and Mission Control on each real check from the Debug page. *Snaps onto:* SET-CENTER, DBG-PAGE. *Holds up:* UI-ONE.
- **UI-ONE One Spider (6.6)**: In the owner's bay: every part of Caveman Focus on one board, Spider in the middle. The first ring is what is in Spider now, proved in the lab; the second, the programs Spider talks to (the helper, Spider Desktop, the Auto Clicker, Mission Control, Boba, a local AI, your phone, the SPHERE website), each blinking only when it really sends or answers; the outer ring, the parts the owner's notes name that have not joined yet (separate, listed to join, candidates, missing). Tap a part: what it is, what proves it, where the facts come from (Spider's own lab, or the owner's notes that Spider has not checked), when it was last heard, the next step, its settings and its piece. The owner chooses which part joins next, kept on this PC only. *Snaps onto:* UI-BAY. *Holds up:* UI-KINDS.
- **UI-LOOK One look, light or dark, calm or moving**: Every page shares one set of colours and type, follows the light theme, the text size and calm mode, and the Spider emblem shows what Spider is doing. Since 6.6.2 every picture (SPHERE's map, Spider at work, the site's web, One Spider) is drawn sharp again when the screen's scale changes: a window moved to a sharper or plainer screen, or the zoom changed (before, it stayed blurry until its size changed).
- **UI-CRAWL The spider on the page (5.2 to 6.5.4)**: While Spider works in a tab, a spider on the page walks to each link, button or box before Spider uses it, taps what Spider clicks, waits beside what Spider asks you about, and climbs away at the end. Clicks pass through it, the quick page check leaves it out, and the AI's screenshots never show it. 6.5.4: it walks like a spider (each foot stays where it lands, the body turns to face the thing before the tap, and it dashes when it must keep pace), timed to the step's real length at Pace; it stays on the screen over a page's pop-up, after Back and Forward, a reload, a tab change and sleep; and the Debug page says what it is doing (moving, waiting with Spider, in a tab you are not looking at, leaving, or broken, with why) and each thing it mended this task. *Snaps onto:* BR-CLICK, BR-CARD, BR-POPUP. *Holds up:* BR-POPUP, AG-SWARM.
- **UI-WEB Spider's web (6.2)**: While Read site works, the panel draws the site as an orb web: the start page in the middle, a ring for each link depth, a knot for each page in the colour of how it went (read; read in Spider's window; could not be read; refused by robots.txt or your lists) and a thread for each link. The spider walks the real threads to each page as Spider starts reading it (with Less motion it is simply there). SPHERE draws it bigger and catches up mid-read. Click a knot to see its page. Past the most knots drawn, links are counted on their page instead of drawn. A switch in Settings, Research. *Snaps onto:* UI-SPHERE, SET-SITES. *Holds up:* AG-READERS, UI-CHANGES, UI-FIND, UI-HEALTH, UI-MOVES.
- **UI-CHANGES What changed since the last read (6.3)**: Spider remembers each site Read site read, on this PC only (each page's address, title and short codes for its words and lines, never the words), and the next read of the site shows what changed: a ring on the web for each new page, changed page, page that now fails and page that works again (it pulses once as Spider finds it), a line under the web, the changed pages in the result, and "What changed" with each changed page's new lines at the top of the file. Pages read for the first time are not called new. A switch in Settings, Research; the Debug page forgets. *Snaps onto:* UI-WEB. *Holds up:* SCH-SITE, UI-HEALTH.
- **UI-FIND Look for words on a whole site (6.5.4)**: Read site can look for words on every page it reads, the way Ctrl+F looks on one page (the panel's Look for box under Pages to read, or 'read <site> look for <words>' from your phone): any letters, upper or lower case; several things, separated by commas. The result starts with where they were found (each page, how often, and the words around them), each of those knots gets a sparkle on Spider's web in the panel and on SPHERE, and the file starts with every page and snippet. Nothing more is kept: the site memory still keeps codes, never words, and the silk ledger only counts. *Snaps onto:* UI-WEB, RC-REMOTE.
- **UI-HEALTH Site health from a read (6.6.2)**: Read site ends with Site health: broken links (a page that answered with an error or could not be reached, with the page that linked to it), slow pages (the site took longer to answer than Settings, Research and reading, 'A page counts as slow after': 3 seconds as Spider ships) and pages with no title. The result card shows the counts and the first five broken links, and the file starts with every one. On Spider's web (the panel and SPHERE) a slow page's knot gets a small clock and says how long the site took; the line under the web counts them. Pages Spider chose not to read (robots.txt said no, a file that is not a web page) are never called broken. Only what Spider saw: nothing is guessed, and the silk ledger only counts. *Snaps onto:* UI-WEB, UI-CHANGES.
- **UI-MOVES Spider at work: every move on screen (6.5 to 6.5.5)**: 6.5.5: each wait for the page to settle after a step is a slow ripple at Page that snaps shut the moment the page settles (amber when Spider went on at the longest wait), and Page's words say how many and how long; an eye at AI when an AI's reader saw nothing; a soft blue presence behind Spider before the first task. 6.5.3: every mode on the board: Research site by site, with the passages kept drawn back from their page; each tool Find tools records, green ready or amber needs something; a ring of the Boba loop's runs around AI, kept across the runs, with a bar where STOP stopped it; the AI's plan ahead in the step list and on SPHERE; a command from afar as four moves (heard, written in the ledger, started, answered). 6.5.1: a light says what Spider does and for how long without anything moving (SPHERE says Unknown when the panel goes quiet); each AI, reader and channel has a thread and dot of its own; the Clock is a clock face of your schedules; a learned step used again runs fast with a gold star; STOP freezes every bead; a refused command stops at the gate; a guess is dotted until settled; a station says how long it took to answer; the film plays the last task again. Every move Spider makes is drawn as it happens, in the panel and bigger on SPHERE: Spider in the middle of its web, a thread to each place a move can go (the page, the AI, its own tools, Python, you, Windows, the clock and your phone), and each move running along its thread as a bead of light, out to the place or back to Spider, in its colour (red: it did not work; green: it went well). Spider turns to face where it works and that thread is lit; a gate stands on the You thread while Spider waits for you; two bars show a pause. The words under the picture say each move (its text twin), a click on a station says what it is and its last move, and the key names every colour and mark. Only real moves are drawn: Do it's steps, approvals and answers, each AI asked and its answer, Read site's readers, the Boba loop, a swarm's workers (with their numbers), learned and replayed skills, guesses, schedules coming due, phone alerts and commands from afar, Pause, Stop and the end. With Less motion, or a page you are not looking at, nothing runs and everything is drawn at rest. A switch in Settings, Look and feel. *Snaps onto:* AG-MISSION, UI-WEB. *Holds up:* AI-SAW, UI-SPARKS.

## Skill bricks that ship with Spider

### 🔌 AIs & tools

- **connect-ais-and-tools**: Connect your AIs (ChatGPT, Claude, Gemini) and coding tools (Cursor, Windsurf, VS Code, Claude Code, Cline, Continue, Zed, Warp, Antigravity) to one shared memory or MCP server, such as SeKondBrain / Kemory: one at a time, tell each to remember, bring history across, and check the connection status page.
- **email-calendar-assistant**: Help with email and calendar (Gmail inbox, Google Calendar) in the browser: check mail, summarize the inbox, find emails with search operators, draft replies, turn emails into calendar events, and find free time. Sending email and inviting people always wait for the user.
- **ag-ui-protocol**: Work with AG-UI, the open event-based protocol that connects AI agents to user-facing apps (web, mobile, Slack, terminal): its event types, how a run streams, shared state, human in the loop, and how to build or test a simple AG-UI endpoint. *Snaps onto:* connect-ais-and-tools.

### 💵 Money

- **compare-offers**: Read an offer's fine print and do the math: plans and pricing pages (Free vs Team vs Enterprise, SSO, seats), business banking and treasury offers (APY vs yield to maturity, FDIC, fees), and 'your savings add up' claims (how much you save per request or per million at each volume, break-even, chart). Never upgrades, signs up or pays.
- **brokerage-account**: Open a brokerage or investment account (for example tastytrade) or move one from another broker for a 'switch and earn up to $2,000' bonus: explain each question, fill the ordinary fields, hand the SSN, ID and bank numbers to the user, and work out what the bonus is really worth after fees and taxes. *Snaps onto:* compare-offers.
- **trading-with-ai**: Research and trade with AI help, safely: check a stock or a new listing before buying (is the 'now public' ad real, the right ticker, filings, risks, news), and use tastytrade's MCP server or the broker's website to prepare orders in plain English. Every buy or sell waits for the user. *Snaps onto:* brokerage-account, connect-ais-and-tools.
- **sweepstakes-entry**: Enter a sweepstakes, giveaway or contest (a chance to win a prize) the free way: find the official rules, the no-purchase or mail-in entry method, eligibility and deadlines (postmarked vs received), prepare the entry, set reminders, and spot sweepstakes scams. *Snaps onto:* email-calendar-assistant.

### 🚀 Build & grow

- **founder-team**: Test a business or startup idea before launching it, like a small founder team: a board of directors review, competitor map, a simulated panel of buyers, a price range, the offer, unit economics (CFO), marketing, brand, operations, a cheap launch test, and a plan with a verdict. *Snaps onto:* pain-points-to-product, compare-offers.
- **youtube-90-days**: Plan and run a YouTube channel from zero toward monetization in about 90 days with AI prompts: niche, audience, channel setup, a 90-day content calendar, scripts, titles and thumbnails, Shorts, weekly analytics reviews, and the current YouTube Partner Program thresholds (they rise on February 1, 2027). *Snaps onto:* pain-points-to-product, workflow-automation.
- **niche-directory-site**: Build a small niche directory website that grows on its own: find a boring niche from real complaints on Reddit and X, publish one genuinely useful page every night on a Spider schedule, list affiliate and referral programs, and send a monthly money report. Outreach waits for the user. *Snaps onto:* pain-points-to-product, workflow-automation, email-calendar-assistant.
- **workflow-automation**: Design and build an automation workflow, a trigger followed by steps across apps (like Pave or Zapier: a new request updates the CRM, notifies Slack, sends an email, creates a project, records the invoice, files the documents), in the user's automation tool or as a Spider schedule. *Snaps onto:* email-calendar-assistant, connect-ais-and-tools.
- **pain-points-to-product**: Find what customers dislike and wish for (reviews, app store ratings, Reddit and social posts about competing products), rank the pain points, then fix the biggest flaw: a feature spec, a small prototype, and a fair test showing it is really better. Entrepreneur market analysis and feature optimization. *Snaps onto:* bug-fix-loop.
- **bug-fix-loop**: Debug a code project and fix its bugs, errors and crashes automatically: run the tests, linters and the program, read the errors, fix the code in small steps, and repeat until it passes, with each Python run shown to the user first and a backup of every file changed.
- **onboarding-email**: Write a short welcome or onboarding email for a product: subject and preview text, a true hook, one clear promise (for example 'what you tell one AI, the others can use'), three first steps and one button, then save it as a Gmail draft for the user to send. *Snaps onto:* email-calendar-assistant.

### 🕷 Spider itself

- **make-a-good-guess**: How to make a good guess when the answer is not certain: use clues and what usually holds, give one best answer with how sure you are, name the quickest check, and learn from whether it was right. For estimates, unclear pages, missing details, and choosing between options.
- **install-skills-from-a-link**: Add skills to Spider from a link the user gives: a SKILL.md, a skill folder, or a whole GitHub repo of skills (all its SKILL.md files and their scripts at once), and check what came in before using it.
