# Spider 6.6.2: the browser extension, the helper, Spider Desktop, skills, SPHERE, MILLENNIUM, LEGO, Settings and Debug

**To install it, read INSTRUCTIONS.txt.** This file is for anyone looking under the hood.

## What's new in Spider 6.6.2: everything connected

The owner asked for visuals of everything Spider does and one Spider that everything joins. 6.6.2 draws the
connections, the moves and the turns: what is linked to what and why, each move travelling the sphere, who has the
mouse and keyboard, where each step goes, and what a read found wrong with a site.

- **Everything connected (SPHERE).** Every kind of thing has its own symbol (projects, missions, tasks,
  applications, repositories, skills, scripts, blocks, your documents, evidence, what needs you; your checklist
  P00-P16 and Spider's abilities), and every connection is one of seven kinds (contains, requires, produces,
  supports, depends on, blocks, belongs to), each from a real record (`lib/kinds.js`, `lib/graph.js`). A click on a
  line says why the two are linked, in the record's own words; the key hides or shows a kind; the trail keeps where
  you started and how you got to each thing. "Show me everything connected to Caveman Focus" in the panel opens
  SPHERE on it. One Spider's helper version now comes from the file list Spider shipped with.
- **Moves on the sphere, in 3D.** Each of Spider's moves travels the sphere itself: a spark along its real lines in
  the colour Spider at work gives it (with Calm on, the lines light up instead) (`lib/sphere-moves.js`).
- **A cut-off task waits grey, with its Resume knot.** On Spider at work its saved moves are grey and a knot sits
  where it stopped, clear of Spider's legs and every station's name; a click on the knot carries it on. On SPHERE the
  task's bubble and lines are grey with the knot, and its button shows the panel's offer (nothing runs until you
  press Resume there). SPHERE no longer calls a running task cut off.
- **Sharp on every screen.** Every picture (SPHERE's map, Spider at work, the site's web, One Spider) is drawn sharp
  again when the screen's scale changes: a window moved to another screen, or the zoom changed.
- **Pause one swarm task on its own.** The ⏸ on a task's row (or on SPHERE's line for it, or "pause 2" from afar)
  pauses only that task at its next safe point; the others carry on. ▶ (or "resume 2") carries it on. Resume for the
  whole swarm never wakes a task you paused on its own; the swarm's line counts it as paused ("1 paused"), and
  "status" from afar says "1 paused on its own". Each pause and resume is a KEEPER line in the silk ledger.
- **Who has the mouse and keyboard, at every moment.** Steps that use this PC's real mouse and keyboard (typing
  into a window, a key, a click on the screen, bringing a window to the front, opening a program, a live Auto
  Clicker run) take them one at a time, in the order they asked, so two swarm tasks never type into each other
  (`lib/input.js`). The task card's chip says "⌨ Yours" or "⌨ Spider #2" (gold), with a line saying what it does
  with them (the window, never the words typed) and who waits; SPHERE's "Mouse & keys" says the same, and "status"
  from afar adds it while Spider has them. **STOP gives them back at once:** a step still waiting never gets them,
  and the helper (3.4.0, new op `desktop.release`) stops typing between its chunks of 20 characters and does no
  key, click or window change that was asked for before the STOP. A swarm task stopped on its own gives back only
  its turn. New self-test check `input` (piece DK-INPUT).
- **Where a step goes, and which one.** Beside "Goes to" (the panel, the step's card and SPHERE): the site, the
  window, the Auto Clicker preset with "live" or "dry run", the Python script or the skill, as they spell it; never
  the words typed or the code (`routeTarget` in `lib/brain.js`).
- **Site health from a read.** Read site now ends with **Site health**: broken links (a page that answered with an
  error or could not be reached, with the page that linked to it), slow pages and pages with no title, on the result
  card (the first five broken links) and at the top of the file it gives you (every one). On Spider's web (the panel
  and SPHERE) a slow page's knot gets a small clock and says how long the site took to answer; the line under the web
  counts them, and its key says what the clock means. Pages Spider chose not to read (robots.txt said no, a file
  that is not a web page) are never called broken. The silk ledger gets the counts (`HEALTH broken=… slow=…
  untitled=…`), never the pages' words (`lib/site-health.js`). New self-test check `health` (piece UI-HEALTH): it
  reads the lab's small bike clinic site.
  - New setting (Settings, Research and reading): **A page counts as slow after** (`crawlSlowSecs`, 3 seconds as
    Spider ships). It restricts nothing: Spider reads every page the same way; only the report's words follow it.
- **One health list (the Debug page).** Under the Swarm row, each worker has its own row: each swarm task (working,
  waiting for you, paused on its own, finished or ended), each Read site reader and the page it reads (one row once
  the read is over), who has the mouse and keyboard (and for how long, and who waits), the spiders on pages, and
  every other Spider page that is open: each SPHERE, MILLENNIUM and Proof page answers for itself (SPHERE says when
  it last heard from the panel). With none open, the list says so (`lib/health.js`).
- **Abilities made of pieces (MILLENNIUM).** A new Abilities view draws eight abilities from their pieces, in the
  order they work: Browser interaction (detect the tab, inspect the page, plan the step, your OK, target and act,
  verify), Python start to finish, skills from outside, Windows desktop control, reading a whole site, talking to the
  AIs, from your phone, and stop everything. Each piece is in its own colour, joined solid where both sides are green
  and dashed where a link is not finished, then the test that runs all of it. **A working piece is told apart from a
  finished ability:** an ability counts as finished only when the test that runs all of it passed here and every
  piece in it is green; one with no such test says so (`lib/abilities.js`). The board's links are now solid when the
  piece they come from is green and dashed when not, and nothing crawls along them any more.
- **Each piece says what goes in and what comes out**, which abilities it is part of (a click shows that ability),
  and its Spider Forge ID: the Forge prototype's nine candidate IDs sit on eight pieces, none twice
  (`lib/piece-io.js`). STOP is now a piece of its own, **POL-STOP** (SP-SAFE-001), proved by the lab's STOP test.
  SP-MOUSE-002, a spider that follows your mouse pointer, has no piece in Spider and says why. A link such as
  `millennium.html#piece=SP-SAFE-001` opens the piece with that ID.
- **Your capabilities, by drag (In my assembly).** Make a capability, name it, and drag pieces from the board into
  it (or use "Add to this capability" in a piece's drawer). It shows its pieces in your order, a piece dashed while
  something it stands on is missing or not green, and what is still missing all the way down, each a click to add.
  Putting a piece in accepts it into your assembly. **Save my layout** writes your capabilities, accepted pieces and
  notes to a file in your Downloads; **Load a layout file** puts them back after your yes (pieces this Spider does
  not have are left out, and named), and **Undo the load** returns what you had (`lib/assembly.js`). Spider never
  adds, moves or removes anything there.
- **A failure, replayed on the pieces.** A failed result in a piece's drawer has **Replay this failure**: the Prove
  it run it came from plays back on the board, each piece lighting up in turn in its result's colour, in the run's
  own timing, up to the failure, with its words, how what it stands on did in that same run, and its next repair.
  Nothing runs again (`lib/replay.js`). Calm shows it all at once. Prove it's `views` check now also proves these
  three (pieces UI-ABILITY, UI-REPLAY, UI-ASSEMBLE), and never touches your own assembly.
- **One Spider: each part's folder and owner.** Every part on One Spider (and its card on SPHERE) now says where it
  lives and whose it is: Spider's own parts name their folders in Spider's files; the others say "not seen by
  Spider" where Spider has not seen them.
- **Found and fixed on the way:** MILLENNIUM heard its own saves and read them back, so a piece dropped into a
  capability while the one before it was still being saved could be lost (three dropped back to back, two kept). Its
  own messages are now skipped; lab test 98zx drops three back to back and keeps all three (it lost one with the old
  code). The board's links are drawn again whenever anything above the board changes size, so they stay on their
  pieces when the replay bar opens. The Forge list's heading no longer says all nine IDs sit on a piece (one has none).
- **The lab, made honest about its own state:** the full lab failed three times before it passed, each time on the
  tests' assumptions about what earlier tests had left, never on Spider (WORKLOG has each one). A wait that counted
  every "Scrolled down" line in the panel's log (it keeps 300) went on before its own task had moved; three new swarm
  tests left their windows open, so later tasks that name no page started in one; tests read the previous swarm's
  rows, Who am I's build lines before they came, and how many projects SPIDER supports after earlier work loops.
- **New on the Lego map:** POL-STOP (STOP stops everything), UI-KINDS (every kind of thing, and why two are
  linked), UI-SPARKS (moves on the sphere), DK-INPUT (whose turn the mouse and keyboard are), UI-HEALTH (site health
  and the health list), UI-ABILITY (abilities made of pieces), UI-ASSEMBLE (your capabilities by drag) and UI-REPLAY
  (a failure replayed). New self-test checks: `input`, `health`. 139 pieces, 61 self-test checks.
- **Nothing removed, no new limits:** one setting added, `crawlSlowSecs` (A page counts as slow after, 3 s), which
  restricts nothing; no setting removed or changed (209 settings). `node tests/test_promises.mjs` passes.
- **Checked (Linux lab only; nothing 6.x has run on Windows):** the full lab, `python -W default -m unittest
  tests.test_helper tests.test_spider2`, 172 run in 1361 s, OK, 3 skipped (no tkinter), on the final code (before it,
  three full runs failed on the tests' own assumptions, above; see WORKLOG). Lab evidence: 227 records: one per piece
  (129: 118 passed, none failed, 11 not tested here: 9 Windows-only, plus DK-NOTE and DK-CONFIG) and one per Prove it
  check (98: 88 passed, 10 not run here: they need Windows). Node 286/286 in 27 files; `node tests/test_stability.mjs`
  46 checks, 0 unmet; helper 40/40; `make_lego.py --check` and `make_files.py --check` ok; `node
  tests/test_promises.mjs` 9/9. Lab tests 98zr (every kind, and why two are linked), 98zs (moves on the sphere and the
  Resume knot), 98zt (one swarm task pauses), 98zu (the mouse and keyboard, one at a time), 98zv (site health), 98zw (a
  row per worker) and 98zx (abilities, your capabilities, a failure replayed) are new; 46, 98zc and 98zq now wait for
  their own state. The zip is tested unpacked before it is sent (see WORKLOG).
- Versions: Spider 6.6.2; the helper 3.4.0 (new: `desktop.release`, and typing stops between its chunks of 20
  characters at STOP); Spider Desktop 1.2.3 as in 6.5.

## What's new in Spider 6.6.1: proof you can hold

The owner wants proof to hold before the next HP test: which requirement is really done, which check last passed
where and on which version, and a sheet to fill in at the HP.

- **Proof you can hold, a page of its own.** Open it from the panel (**✓ Proof**, beside Prove it), the owner's bay
  (the MILLENNIUM part), the Debug page or MILLENNIUM (PROOF).
  - **Your checklist, P00 to P16** (your priority review of Dec 19). Each requirement is filled from evidence, never
    typed in: VERIFIED only when every piece behind it passed its latest test in the environment you chose and none
    of its ideas is left open; PARTIAL; MISSING (nothing of it is in Spider yet); BLOCKED (a piece failed its latest
    test there, or what is left needs your HP or you); NOT APPLICABLE only when you press it (kept on this PC;
    "Count it" undoes it). Each card has its pieces in their colours (each opens its MILLENNIUM drawer), two bars
    (pieces proved here, ideas in Spider), the date and version of its newest test, its source (P03 in the review),
    the ideas still open and the next one to build (the soonest planned; for an idea already partly there, when
    the rest is planned), and **Prove P03 again**: only its pieces' checks run, after the
    panel shows the plan. The ideas come from IDEAS.md, read into the extension by `tools/make_lego.py` when the
    version is made; a Node test holds every idea to its line there.
  - **Every check's last proof, in each environment** (the HP column): a row for each of Prove it's 59 checks and a
    column for each environment with evidence. Run Prove it on your HP and its column appears beside the lab's,
    filled only by your HP's own runs. Each row has Prove again.
  - **The HP test sheet:** this build's numbers filled in (Spider, helper, extension ID, files, the folder Chrome
    loaded it from, the profile folder, browser, date), then a block for each HP trial (IDEAS.md section Z, 16
    trials) with your sign-off fields: job, date, build, helper, profile, operator, wanted, observed, missing
    evidence, next test, and PASS, FAIL or INCONCLUSIVE. Type into it on screen (kept on this PC until you clear it)
    or print it and fill it by hand. **Print the HP test sheet** prints only the sheet, **Print the checklist** only
    the checklist; buttons never print. On paper every word is dark on white, and what a colour means (a status,
    a piece's dot, the bars) keeps its colour.
  - What this version answers (its ideas from IDEAS.md), and a key and map at the bottom: what each status, colour
    and mark means, where each part of the page comes from, tips, and the sources.
- **Each piece's code, line by line (MILLENNIUM's drawer).** "Where it lives" gives each piece's file, the name,
  the lines and the first 12 hex digits of their SHA-256, made by `tools/make_lego.py` from the code itself (into
  `lib/proof-data.js`; `--check` says when it is stale). Each named range opens into its lines, read from the file
  Chrome loaded and hashed again. Under it: what its code touches (each permission in words, the helper
  operations) and what proves it (its Prove it check and its lab tests, with their lines).
  - New self-test check `source`: every line range MILLENNIUM shows (over 400) is read again from the files Chrome
    loaded and hashed again.
- **Prove one piece again (MILLENNIUM's drawer).** "Prove this piece again" runs only the checks that cover it, with
  the checks they need brought along first (a page check needs the tab check, "views" needs the whole task, a replay
  needs the learned task), after the panel shows the plan. It adds to the environment's results: each piece keeps
  its newest result, and every piece not tested keeps the one it has.
  - Fixed from 6.6: a run in the lab's own environment (a lab run, a demo) hid the results shipped with Spider. They
    now stay underneath, marked "from the lab run shipped with Spider"; your own runs say "run in this browser".
  - Up to 600 results per environment, as before; now each piece's newest result always stays when old ones go.
- **Who am I reads back more** (helper 3.3.0): the folder the browser loaded Spider from and how ("loaded
  unpacked"), the profile folder (never the profile's name), other Spiders loaded in that browser (with a warning
  when one is switched on), and the Auto Clicker's pairing: its file, its local address, since when, whether it
  answers and what it is doing (never its token). The helper reads them from the browser's own profile files and
  the Clicker's pairing file; nothing leaves the PC. With "Auto Clicker" or "Windows desktop control" switched off
  (Settings, What Spider may use), the Clicker is not checked.
  The `files` check now also needs both read back.
- **The lab's own results** now ship each Prove it check's record as well as each piece's whole-run record, so the
  Proof page's lab column shows each check (MILLENNIUM's colours still come from the whole run).
- **Each Prove it result is kept whole** (found by the zip test before release). The self-test kept 400 characters
  of each result, so with Spider in a longer folder (as on a Windows PC) Who am I's result lost the Auto Clicker's
  line; the lab's own copy cut each check's result at 380. Each result now keeps up to 1000 characters, the lab
  keeps as much, and the Proof page's tooltip shows it whole. A Node test holds the two limits together and checks
  that no shipped result reached them; lab test 98zl checks the result to its last sentence.
- **When no website tab is open,** the log now says what Spider saw before it opens a search page: "No website tab
  was open (3 tabs open, none of them a website), so Spider opened a search page (DuckDuckGo) to start from." (The
  lab's test 24 met this once in 5.0 and once in 6.6.1 right after opening its page: see WORKLOG.)
- **New on the Lego map:** UI-SOURCE (each piece's code, line by line), UI-AGAIN (prove one piece again), UI-PROOF
  (Proof you can hold). New self-test checks: `source`, `checklist`. 131 pieces, 59 self-test checks.
- **Nothing removed, no new limits:** no setting added, removed or changed (208 settings). `node tests/test_promises.mjs`
  passes.
- **Checked (Linux lab only; nothing 6.x has run on Windows):** the full lab, `python -W default -m unittest
  tests.test_helper tests.test_spider2`, 164 run in 1217 s, OK, 3 skipped (no tkinter), on the final code (before it,
  test 24 failed once, the zip test found results cut short and the demo's pictures a wrong "Next" and faint print:
  see WORKLOG). Lab evidence: 212 records: one per piece (121: 110 passed, none failed,
  11 not tested here: 9 Windows-only, plus DK-NOTE and DK-CONFIG) and, new, one per Prove it check (91: 81 passed, 10
  not run here: they need Windows). Node 238/238 in 21 files; `node tests/test_stability.mjs` 46 checks, 0 unmet;
  helper 39/39; `make_lego.py --check` and `make_files.py --check` ok; `node tests/test_promises.mjs` 9/9. Lab tests
  98zo (prove one piece again), 98zp (each piece's code) and 98zq (Proof you can hold) are new; 98zl (Who am I) now
  reads the profile and the Clicker's pairing. The zip is tested unpacked before it is sent (see WORKLOG).
- Versions: Spider 6.6.1; the helper 3.3.0 (new: `browser.profile` and `clicker.pairing`); Spider Desktop 1.2.3 as
  in 6.5.

## What's new in Spider 6.6: one Spider

The owner wants one Spider that everything joins, and one place to ask, see the step, stop it and find the evidence.

- **Stop one task of a swarm; the others carry on.** Each task's row in the panel's swarm board has a ■. On a task
  that is working it stops only that task (its cards answer stop too); its turn goes to the next task. On a task still
  waiting for a free worker it skips it, so it never starts. STOP still stops them all.
  - SPHERE's swarm lines have the same ■, and from your phone or the SPHERE website "stop 2" stops only task #2 (it
    goes through the same rules as stop, so it never needs your PIN). "stop" alone still stops everything, and any
    other words after stop ("stop now please") still stop everything. "stop 9" when there is no task #9, or "stop 3"
    when #3 has already finished, stops nothing and says so.
  - A task you stopped is not a problem: the swarm ends "Swarm done (1 stopped by you)" when every other task is done,
    and each row says "Stopped by you". The ledger has a KEEPER line for each task you stopped, with who stopped it
    and whether it had started, and the swarm's END line counts them (by_you=1).
- **No one's name in Spider's files.** Spider's GitHub repository is public. Since 5.0 the credits at the bottom of
  the owner's bay named the owner and a family member, and four notes quoted a Drive document's title with the
  owner's name. Those are gone from 6.6's files. The older versions in the repository's history still have them
  (see WORKLOG for what the owner can do about that).
  - A new setting, **"Your own line in the credits"** (Settings, Look and feel; `creditsLine`), puts a line of your
    own there, such as your name. It stays in this browser on this PC: never in Spider's files, its zip or its
    repository. Empty as it ships, so the credits name no one.
- **Who am I (the Debug page, Health).** One card says which Spider this is, in words: "This is Spider 6.6.0, whole:
  every file as it shipped, with helper 3.2.0." Six lines under it: the version, this copy (its ID, how it was
  loaded, the browser), its files, the helper, the helper's files, and other Spider copies.
  - **Its files:** each file Chrome loaded is checked against FILES.json, the list of fingerprints this version
    shipped with (`python tools/make_files.py` writes it, and `--check` says which files differ). A file that
    changed or is missing is named: "Mixed: 2 of its 102 files are not as 6.6.0 shipped them (lib/util.js changed,
    lib/not-here.js missing)".
  - **The helper's files** are checked the same way, by the helper itself (a new message, `files.check`), and its
    version is compared with the one this Spider shipped with.
  - **Other Spider copies:** the helper now keeps a short list of each Spider that called it (its ID, version, first
    and last call; on this PC only, 30 days). When another copy called within 15 minutes, the panel says so once
    ("Two Spiders loaded at once both act on your pages: keep one on in chrome://extensions"), and so does the card.
  - New self-test check `files`; it passes only when every file and every helper file matches.
- **One Spider (the owner's bay, under Map and key).** Every part of Caveman Focus that belongs with Spider, on one
  board: Spider in the middle, the parts already in Spider on the first ring (the helper, Spider Desktop, the silk
  ledger, SPHERE, MILLENNIUM), the programs Spider talks to on the second (Mission Control, the SPHERE website, the
  Auto Clicker, Boba, a local AI, your phone), and the parts the owner's notes name that have not joined yet on the
  outer ring (Spider Unified, Brain Manager, the Always-On Engine, Link Vault, CF-200 records, Skill Foundry and
  Cartographer, Conversation Vault, Spider Forge, Perennial, Buddy and Dot, Life Bringer). 23 parts.
  - Tap a part for what it is, what proves it, where the facts come from (Spider's own lab, or the owner's notes,
    which Spider has not checked: it says so), when it was last heard, the next step, its settings and its piece in
    MILLENNIUM. Conflicts in the notes are shown as conflicts (Mission Control: host 0.56.0, the register 0.54.0;
    Spider Unified: 1.3.0, its map 1.2.2). Boba shows as held (BOBA-004).
  - A label alone never counts as joined: "In Spider" needs a piece proved in the lab, and a Node test holds every
    part to that.
  - A part blinks, with a bead along its thread to Spider, only when it really sends or answers: the helper and the
    parts it reaches (the Clicker, the desktop note), Mission Control on each check, a Boba loop, your phone, a
    command from the SPHERE website. Never for show. With Reduce motion, the thread lights without the bead.
  - **★ Join next:** you choose which part joins next, and in what order; it is kept on this PC only.
  - The names stay readable at any panel width: each takes the first clear spot around its dot, a short name when
    the panel is narrow, and in a very narrow panel a name with no room waits until you tap or point at its dot.
    A key under the board says what each colour, the dashes and the stars mean, and the list under it says
    everything in words.
- **MILLENNIUM says what needs work.** A new view, **Needs work**: the red and yellow pieces, failing first, then
  the ones the most pieces stand on, each with its next repair. Ask the panel "Spider, which parts of you aren't
  working?" (or "which parts of your system need work?") and it answers in one line and opens this view; it is
  never sent as a task. Only questions about Spider's own parts are caught ("parts of you", "your system"), so
  "which parts of the car aren't working" is still a task.
  - **The next repair** is written on each red piece and in its drawer. A failing piece that stands on another
    failing piece says to repair the one furthest down first; otherwise the words come from what its test said
    (set up the helper, repair Python's tkinter, it ran out of time, something refused it, or the test's own words).
- **MILLENNIUM, live during Prove it.** Each piece changes colour the moment its own test finishes, not at the end.
  The piece being tested is outlined, and a strip says which test runs ("test 12 of 57, now Python runs (PY-RUN)")
  and how many passed so far. The saved evidence follows at the end, as before, and the strip says when it is saved.
  `millennium.html#needs-work` opens the Needs work view and `millennium.html#piece=UI-ONE` one piece (the One
  Spider board links to each part's piece this way).
- **New on the Lego map:** UI-ONE (One Spider), UI-NEEDS (what needs work, live), DBG-WHOAMI (Who am I). New
  self-test check: `files`. 128 pieces, 57 self-test checks.
- **Nothing removed, no new limits:** one new setting (208 settings), the credits line, empty as it ships; no other
  setting, choice, default or range changed. `node tests/test_promises.mjs` passes.
- **Checked (Linux lab only; nothing 6.x has run on Windows):** the full lab, `python -W default -m unittest
  tests.test_helper tests.test_spider2`, 159 run in 1241 s, OK, 3 skipped (no tkinter). Lab evidence: 118 records, 107
  passed, none failed, 11 not tested here (9 Windows-only, plus DK-NOTE and DK-CONFIG). Node 220/220 in 19 files;
  `node tests/test_stability.mjs` 46 checks, 0 unmet; helper 37/37; `make_lego.py --check` and `make_files.py --check`
  ok. Lab tests 98zk (stop one task), 98zl (Who am I), 98zm (One Spider) and 98zn (needs work, live) are new. The zip,
  tested unpacked, passes the same checks (the first one did not: see WORKLOG).
- Versions: Spider 6.6.0; the helper 3.2.0 (new: it keeps the list of Spider copies that call it, `callers.list`,
  and checks its own files, `files.check`); Spider Desktop 1.2.3 as in 6.5.

## What's new in Spider 6.5.5: every screen

The owner wants to see everything Spider does, and the fixed waits gone. 6.5.5 starts with the wait that showed
nothing at all.

- **When the reader sees nothing, Spider says so, with a picture.** Some AI websites draw their answer inside a part
  of the page that the browser's page text leaves out (a shadow root, or a frame). Spider's reader saw 0 characters
  and waited out the whole longest wait ("timeout after 240s, partial 0 chars" as Spider ships), then went on to the
  next AI.
  - Now, once the site's own "still writing" sign has gone (or no answer started in time, or the longest wait ran
    out), Spider looks deeper: inside shadow roots (open ones, and the closed ones of web components) and inside
    frames from the same site. It keeps only text that is new since Spider sent, and leaves out Spider's own message.
  - It takes a picture of the AI's page, kept in the panel only (nothing leaves the PC), and the log says how many
    new characters the page shows and where, with their first words and the picture. Click the picture to see it
    bigger.
  - On Spider at work, an eye at AI: red and crossed out when Spider did not use that text, green when it did. The AI
    station's words say "The reader saw nothing 1× this task (…)", with the picture under them.
  - The silk ledger says how much and where, never the page's words: "SAW fp=… reader saw nothing (the site stopped
    writing 5s ago): the page shows 67 new chars in a shadow root; picture=yes".
  - In the lab, a test AI that answers inside a shadow root: the next AI had taken over and planned the first step
    5.5 s after the task started, instead of after the whole wait (120 s in that test).
- **A new setting, "When the reader sees nothing"** (Settings, AI brain; `readerMissed`):
  - "Say so, with a picture of the AI's page" (as Spider ships). Spider does not use that text. It goes on as when an
    AI does not answer: the next AI takes over with the full picture, and nothing is sent twice.
  - "Use the text the page shows there, when it reads as a whole answer". Spider uses it as the answer; the ledger's
    GOT line says via=deep-shadow and names the setting. In the lab, the answer was taken from a web component's
    closed shadow root in 4 to 5 s.
  - "Don't look": the wait as before 6.5.5.
  - It is a new choice, not a new limit. As it ships, Spider only looks and says so, and it stops waiting early only
    where the reader could not have read an answer.
- **Each wait for the page, on Spider at work.** Since 4.3 Spider waits no fixed time after a step: it goes on the
  moment the page settles. Now you can see it. While Spider waits, a slow ripple spreads from Page (after 0.4 s, with
  the seconds from 1 s on). The moment the page settles, the ripple snaps shut onto Page. When a page never settles
  and Spider goes on at the longest wait, the ring fades amber at its widest. Click Page: "The page settled 4× after a
  step, on average after 0.3 s (the longest 0.6 s): Spider went on as soon as it did, never after a fixed time". SPHERE
  draws and counts the same. With Reduce motion, one still ring while Spider waits, gone when it ends.
- **Spider at work shows from the moment the panel opens.** Before the first task, Spider rests in its web with a
  soft blue glow behind it, and the light says "Resting: no task". It is drawn once and never moves; the first task
  takes it away. SPHERE's board does the same. Switched off in Settings, the board stays hidden, here and now on
  SPHERE too. (In 6.5 to 6.5.4 the board stayed hidden until the first move.)
- **The owner's bay map is live.** The Helper blinks on each real message one of Spider's pages sends it (the panel,
  the Python workbench or SPHERE): a dot runs along the panel's line to the Helper and on to Python, Windows, the
  desktop note, the Clicker or your files, and back with the answer, red when the answer was a problem. Mission
  Control blinks on each check from the Debug page, red when it did not answer. Click either for how many and the
  last one ("Messages since this panel opened: 27 (the panel 25, the Python workbench 2) … Last: ping, answered in
  5 ms"). Only the name of each message goes on Spider's own channel inside the browser, never what it carries. With
  Reduce motion, the line is lit for a moment without moving.
- **The page's Find test runs again in "Prove it on this PC".** 6.5.4 gave its new Look for check the name of the
  older "Find words anywhere on the page" check. A second check of the same name hides the first, so in 6.5.4 the
  older check did not run, and its piece (BR-FIND) was credited with the Look for result. The lab's own test of that
  piece (test_21) still ran and passed. The Look for check is now called `lookfor`, and a new Node test fails if two
  self-test checks ever share a name (it fails on 6.5.4's file).
- **New on the Lego map:** AI-SAW (when the reader sees nothing). New self-test check: `saw`. The helper's lab pages
  gain two test AIs, /ai/shadow and /ai/closed; they come with the zip as always.
- **Nothing removed, no new limits:** one new setting (207 settings), whose default only looks and says so; no other
  setting, choice, default or range changed. `node tests/test_promises.mjs` passes.
- **Checked (Linux lab only; nothing 6.x has run on Windows):** the full lab, `python -W default -m unittest
  tests.test_helper tests.test_spider2`, 154 run in 1208 s, OK, 3 skipped (no tkinter). Lab evidence: 115 records, 104
  passed, none failed, 11 not tested here (9 Windows-only, plus DK-NOTE and DK-CONFIG). Node 203/203 in 16 files;
  `node tests/test_stability.mjs` 46 checks, 0 unmet; helper 36/36; `make_lego.py --check` ok. Lab tests 98zh, 98zi
  and 98zj are new, and 98zc checks Spider at rest in a new panel and on SPHERE. In 98zh the first card came 5.5 s
  after the task started with "Say so", and 2.2 s with "Use it".
- Versions: Spider 6.5.5; the helper (3.1.2) and Spider Desktop (1.2.3) are as in 6.5.

## What's new in Spider 6.5.4: the page spider, natural

The owner watched the page spider move, click and draw its web. They liked the web on each click and the climb
away on its thread at the end, and asked for more natural movement, and for the times it vanished without a
reason to be found and fixed. 6.5.4 keeps the click's web and the climb away and does both. It also adds Look for
to Read site.

- **It walks like a spider.**
  - Each foot stays where it lands until it steps again. Before, the planted feet slid along with the body (by
    about a third of its body length at Show speed) and snapped back at turns. In the lab's traces the feet now
    slide 0.0 pixels at Show, Normal and Pace.
  - Each step lands where the body will be halfway through that foot's time on the ground, so a turn on the spot
    is small steps, not a skid. A foot left behind takes a quick step to catch up.
  - The body turns to face the thing before the tap: within 0.15 radians at the moment of the strike (0.0 in
    the lab at Show and Normal).
  - It settles as it stops (a small crouch). When it must hurry (at Pace, or a fast turn), it dashes with its legs
    tucked instead of flicking its feet.
- **At Pace, each walk is timed to its step.** At Pace Spider never waits for the page spider (6.5.2): the spider
  walks ahead to the next thing while the page settles. It planned that walk for Normal speed, so Spider was
  usually ready first, with 0.2 to 0.4 s of the walk left, and the spider covered that in 0.025 s: a jump. Now
  Spider learns how long each kind of step really takes (the middle of the last five) and the spider plans its
  walk to take 90% of that. In the lab's address task, when Spider is ready the spider now has 0.02 to 0.03 s of
  its walk left (at most 0.06 s), and the task takes as long as before (3.9 s).
- **It no longer vanishes without a reason.** The owner's notes asked to trace each disappearance across
  navigation, tab changes and sleep, and to tell moving, idle and hidden from real failures. Found and fixed:
  - **A page's pop-up** (a modal dialog) is drawn by the browser above everything else, and it covered the
    spider, Spider's marks and Spider's card. They now go above it too. The card sits inside the pop-up, so its
    buttons still take your click (a pop-up blocks clicks outside it), and the things behind the pop-up are
    listed as "(behind a pop-up)", so the AI knows they are not reachable.
  - **Back and Forward:** the browser keeps pages for Back and Forward, and the spider on such a page lost its
    line to Spider. It now asks Spider again: it stays while a task of Spider's still works in that tab, and
    climbs away when none does.
  - **A reload** during a task: the spider comes back on the new page.
  - **A tab you switch away from:** the browser stops drawing it, so a spider climbing away there never finished.
    Now it goes at once when nobody can see its tab, and its climb always ends.
  - **Sleep:** the time the computer slept no longer counts toward "Leaves a quiet page after", and while a task
    runs Spider tells the spider every 20 s that it is still there, so a long wait for you never counts as quiet.
  - **Hidden for a screenshot:** it shows itself again after at most 5 s, even if the screenshot never finishes.
  - **A lost drawing surface** (the browser can drop one when memory is low or the graphics reset): the spider
    says so and is drawn again when the surface comes back.
  - **A spider left after its task:** the panel no longer gives it a line, and it climbs away.
- **Moving, waiting, hidden or broken: said, not guessed.** The Debug page has a row for the page spider: moving,
  waiting with Spider (and for what), resting, hidden for a moment, in a tab you are not looking at, climbing
  away, or NOT DRAWN with why (the page took its layer away, drawing failed, no frame drawn while it should move).
  It also lists what it mended this task: put back above a pop-up, put back on a page that took it away, came
  back with the page (Back or Forward), asked Spider again whether to stay, slept with the computer, drawing
  surface lost and drawn again, showed itself again after a screenshot. The panel's status shows the spider's
  state while a task works in a tab. With Less motion it now says it waits for you (6.5.3 said "standing still").
  The self-test's page spider record says it was drawn each time Spider asked.
- **Speed, size and Less motion never hide what Spider is doing.** At Pace and 50%, at Show and 250%, and with
  Less motion, the lab checks that while Spider asks, the spider's question mark is wholly on the screen,
  Spider's card is clear of it, and a real click right on the spider goes to the page under it.
- **Look for, in Read site.** Next to "Pages to read" in the panel: words to look for on every page Read site
  reads, the way Ctrl+F looks on one page (any letters, upper or lower case; several things separated by
  commas; up to 8).
  - The result's title says it: "Found on 4 of 16 pages", or "Read 16 pages: not found". It starts with each
    page where they were found, how often, and up to three snippets with what you looked for marked «like this».
    The file starts with every such page and up to eight snippets each.
  - On Spider's web, in the panel and on SPHERE, each of those pages gets a sparkle as it is found and keeps a
    four-point star; the key says "✦ has what you looked for", and the line under the web says what was looked
    for and on how many pages.
  - From your phone: "read example.com look for opening hours" starts it, like any task from afar. Starting tasks
    from afar is still off as Spider ships, and the SPHERE website still only sees, stops, pauses and resumes.
  - Nothing more is kept: the site memory still keeps short codes, never words, and the silk ledger only counts
    ("FOUND 4 of 16 pages (2 things looked for)").
- **Nothing removed, no new limits:** no setting, choice, default or range changed (206 settings, as in 6.5.3). Look
  for is empty unless you type in it, and a read that looks for nothing is as it was. `node tests/test_promises.mjs`
  passes unchanged.
- **New on the Lego map:** UI-FIND (Look for) and BR-POPUP (pop-ups); the page spider's piece (UI-CRAWL) says what
  6.5.4 changed. New self-test checks: `popup` and `find`. The helper's lab pages gain /popup for the self-test;
  they come with the zip as always.
- **Checked (Linux lab only; nothing 6.x has run on Windows):** the full lab, `python -W default -m unittest
  tests.test_helper tests.test_spider2`, 151 run in 1168 s, OK, 3 skipped (no tkinter). Lab evidence: 114 records, 103
  passed, none failed, 11 not tested here (9 Windows-only, plus DK-NOTE and DK-CONFIG). Node 190/190 in 14 files;
  `node tests/test_stability.mjs` 46 checks, 0 unmet; helper 36/36; `make_lego.py --check` ok. Lab tests 98zd to 98zg
  are new. The first full run failed only 98zf's own check of the ledger (it also read earlier tasks' own words, such
  as an address); the test now reads only the read's own lines.
- Versions: Spider 6.5.4; the helper (3.1.2) and Spider Desktop (1.2.3) are as in 6.5.

## What's new in Spider 6.5.3: every mode on the board

The owner wants to see everything Spider does. The 6.5.2 fit check held every engine event up to "Spider at work"
and found five kinds of work that showed only as one step, or not at all. 6.5.3 draws them, in the panel and
bigger on SPHERE, from real events only: nothing is drawn that did not happen.

- **Research, site by site.** The search is a move out to Page and back ("The search found 4 results"). Each
  site gets a dot of its own at Page, lit while Spider reads it, then:
  - green when it was read;
  - grey when a rule said no (robots.txt, or your lists of sites), or the page had too little text to use;
  - red when it could not be read (with why, such as "HTTP 404").

  Then a green bead comes back from each page that gave passages: "Kept 2 passages from example.com for
  the AIs". Each AI's ask says what it was sent: "Asked Claude with 6 passages from 3 pages". A click on Page
  counts the passages and names their pages. As with Read site's readers, at most the newest 8 dots show at
  Page, the search's own dot among them until newer sites push it out.
- **Find tools, tool by tool.** Each tool Spider records is a dot of its own at Tools, in the Tools colour until it is
  checked. check_tool turns it green when everything the tool needs is on this PC, or amber when it needs
  something first (amber is new on the board: "needs something first"). A click on Tools lists them: "csv-count
  (ready to run)".
- **The Boba loop, run by run.** A ring around the AI station has one part for each run. It stays across the
  runs, though each run is a task of its own with its own picture.
  - A run is lit while Spider asks Boba and while its task runs. Then it turns green (done), red (did not
    finish), amber (needs you) or grey (Boba had nothing to do).
  - Where STOP stopped the loop, its part is red with a bar across it.
  - The runs still to come are faint, up to the most the loop may do. A loop of more than 24 runs shows its
    newest 24.
  - Between runs, the light speaks for the loop, not "Done": "Boba loop: run 2 of 5 done; next check-in with
    Boba · 4 s". At the end it says "Boba loop done · 2 runs, 2 done, then Boba had nothing to do", or "Boba
    loop stopped at run 3 · 3 runs, 2 done". A run counts as the loop counts it: a task Boba gave.
- **The AI's plan ahead.** When the AI plans several steps in one reply, the panel's step list shows the steps
  still to come, dimmed and in italics, after the step Spider is on: four of them, then "and 2 more planned".
  Each one done leaves the list.
  - If Spider stops the rest of a plan (the page changed, a step did not work), those steps stay in the list,
    struck through: "not done: plan stopped", with why when you point at one.
  - If the task ends first, they show "not done: task ended".
  - SPHERE has a box for it under "Recent steps": "The AI's plan ahead".
  - A secret the AI would type is blanked there as everywhere else (Settings, Protections). Only Spider's own
    pages show the plan. The phone's live feed and the SPHERE website are told what they were told before.
- **Commands from afar: four moves told apart.**
  1. Heard: the command comes in from Phone, as before. A refused one stops at the gate.
  2. Written: a green ring at Spider, "Written in the ledger: do from your phone".
  3. Started: the task's own start, "Task T-0012 (from your phone): …".
  4. Answered: a bead back out to Phone, "Answered your phone: Starting the task…".

  The answer says Spider started. It does not say the task is done: the task's end, and its phone alert if
  you have them, say how it went. An answer your topic did not take is red. A command from Spider's own
  SPHERE page gets no answer bead, because its answer stays on this PC.
- **The key says all of it**, under the picture: Research, Find tools and the Boba loop have a line of their
  own, and "What leaves this PC" now names the answers to commands from afar and the ledger's green ring. 30
  acts now: `kept` (passages kept from a page) and `noted` (written in the ledger) are new.
- **Not drawn yet, said openly** (IDEAS.md, "Next on the board"):
  - Look's words: the desktop's text reading is Windows-only, and the lab cannot test it.
  - The helper and Mission Control as their own blinking nodes.
  - A pulse for the whole of a Python run: the helper sends no signal during a run, so there is nothing real
    to draw (the light already counts its seconds).
  - A ripple for a slow page.
  - The SPHERE website and phone on the same map. The website deploys from its main branch, and that needs
    the owner's yes.
- **Nothing removed, no new limits:** no setting, choice, default or range changed (206 settings, as in 6.5.2).
  `node tests/test_promises.mjs` passes unchanged: it compares with 6.5.1's record and 6.5.2's announced
  changes.
- **Checked (Linux lab only; nothing 6.x has run on Windows):** the full lab, `python -W default -m unittest
  tests.test_helper tests.test_spider2`, 147 run in 1048 s, OK, 3 skipped (no tkinter). Lab evidence: 112 records,
  101 passed, none failed, 11 not tested here (9 Windows-only, plus DK-NOTE and DK-CONFIG). Node 184/184 in 13 files;
  `node tests/test_stability.mjs` 46 checks, 0 unmet; helper 36/36; `make_lego.py --check` ok. Lab tests 10, 32, 36,
  43, 87 and 98t check the five pictures. Tests 93 and 98zb were updated to the new order: planned steps after the
  step that waits; the ledger's ring after the command.
- Versions: Spider 6.5.3; the helper (3.1.2) and Spider Desktop (1.2.3) are as in 6.5.

## What's new in Spider 6.5.2: checked against everything the owner asked for

The owner asked for a check that Spider fits everything they asked for and want. 6.5.2 is that check and the
fixes it found. It compared every release from 4.0 to 6.5.1 (every setting, default, range, choice, risk,
preset, piece, self-test and page control), timed the lab's tasks against 4.3, looked at every page 420 and
683 pixels wide, and held every engine event up to the "Spider at work" picture.

- **Nothing was ever silently narrowed, 4.0 to 6.5.1.** No setting, choice, preset, piece, self-test or page
  control was taken away. The only tighter default was in 4.3: "Give up if the AI has not started answering
  after" went from 90 to 30 seconds, for speed. The 4.3 notes said so, settings already saved kept their value,
  and its range stayed 10 to 3600 seconds.
- **The page spider hardly slows Spider down any more** (the owner asked for speed above all in 4.2 and 4.3). In
  6.5.1 Spider waited for every walk, and the lab's address form took 6.1 s instead of 4.3's 3.6 s. Now:
  - It sets off the moment Spider chooses a step it may do without asking. While the page settles, it walks
    on to the next step Spider already knows (the rest of a plan, or a learned task it replays). This is
    "The page spider walks ahead to the next thing" (Settings, Look and feel; new, on). Nothing is clicked
    or typed early, and its silk is tied to a thing only when Spider uses it. It measures where the next
    thing is without scrolling the page or watching for a click.
  - "How fast the page spider walks" has a new choice, **Keeps pace**, now how Spider ships. When Spider is
    ready, the spider covers the rest of its walk at once and taps as Spider clicks, so Spider hardly waits
    for it.
  - Measured in the lab (fake AI, 3 runs each, checked every 0.05 s with
    `BENCH_POLL=0.05`), Keeps pace adds 0.05 to 0.21 seconds a task, about 0.03 seconds a step, against no
    page spider at all. An earlier run of the same kind measured 0.04 to 0.14 s: runs differ by about a
    tenth of a second.

    | Task (final run) | No page spider | Keeps pace | Normal |
    |---|---|---|---|
    | Newsletter | 2.52 s | 2.57 s | 3.62 s |
    | Address form | 3.54 s | 3.75 s | 5.73 s |
    | Find a price | 3.25 s | 3.34 s | 4.52 s |
    | Address form, learned (4 runs) | 1.71 s | 1.87 s | 3.87 s |

    With a slower, more realistic test AI (`BENCH_AI=2000,20`, before the last fixes), Keeps pace was no
    slower than 4.3: the address form took 4.85 s in both, and finding a price 9.4 s against 12.5 s.
  - Quick, Normal and Slow still walk the whole way at their speed, and Spider waits for the spider.
    Walking ahead hardly helps them: between typed boxes there is no waiting time for a walk to hide in.
    Checked every 0.3 s, Normal took 6.06 s on the address form in 6.5.1 and again in 6.5.2 with walking
    ahead.
  - A PC that already has Normal keeps it: your settings are never switched for you. The panel says once how
    to switch.
- **"Fully autonomous" says everything it leaves as it is.** Its words named 9 of the 15 things it leaves
  alone. They missed which secrets it types and where, the AI guessing passwords and personal details,
  where a Boba loop's human questions go, installing Python packages, task details in phone alerts, and the
  sizes and waits it keeps; of the Clicker's rules they named only the window checks, not the preset rules.
  Two of those still make Spider ask you something, and its first words said it "never stops to ask". It now says "no longer stops to ask you before a step", names all 15, and says which
  two still come to you. A test checks that every setting the preset could loosen further is named. On the
  Settings page, "What it leaves as it is" opens under the preset, with a link to each setting: a click goes to
  the setting, in the middle of the window, and it stays outlined until the page has got there.
- **"Installing Python packages" counts as a protection.** It has a riskier choice, yet the safety summary
  did not count it and "Put every protection back" (Careful) did not reset it. Both do now; the values and
  the click are as before. A test checks that every setting with a riskier value is a protection and that
  Careful resets each one.
- **Site memory's two fixed limits are settings** (Research and reading sites), with the same values as
  before:
  - "Pages remembered per site": 3000, up to 100,000.
  - "Lines remembered per page": 400, up to 20,000. This one was not mentioned anywhere.
  - A page that changed with no line to show now says why in "What changed": "the change is past the first
    400 lines Spider compares", or "the same lines, in a different order". It used to say "0 new lines, 0
    gone". Raising the lines between two reads never calls the lines the old record did not cover new.
- **What leaves this PC is drawn** ("Spider at work", in the panel and on SPHERE):
  - A picture of the page sent to your phone, and each live message, is a bead out to Phone. It is red when
    your topic did not take it.
  - What the SPHERE website is told is counted at Phone, with a thin ring each time: a bead for every change
    of state would bury the steps. A click on Phone says how many times and the last thing told.
  - A step Spider's own brain chose (no AI asked) rings Spider itself: "Spider's own brain: …".
  - The key says all three. 28 acts now.
- **Narrow windows:**
  - The mode tabs show whole words, on two lines when they must ("Boba / loop"), never "Resear…".
  - The headers of SPHERE, LEGO, MILLENNIUM, the Python page and Debug wrap.
  - LEGO's flow steps, the Settings page's jump links and the Python page fit (the Python page goes to one
    column).
  - MILLENNIUM's lines no longer keep a wide window's width after the window narrows.
  - Every page was checked at 420 and 683 pixels: nothing runs off the side, and no tab is cut short.
- **Found on the way:**
  - The owner's bay rebuilt every switch 50 ms after any settings change, so a click that landed during the rebuild
    was lost. Each switch is now brought up to date where it is, and a box you are typing in keeps what you
    typed. Lab test 94 found it: it clicks within 0.1 s of a settings change when the bay is already open.
  - The map's status line and the Debug page did not know the new speed: they said "normal walks" for Keeps pace.
  - On the Settings page, a jump to one setting scrolled for about 1.5 s, and its outline lasted 1.8 s from the
    click: it was nearly gone on arrival, and the setting sat cut off at the top edge. It now goes to the middle
    of the window and keeps its outline until the scroll is over, then 1.8 s more. Lab test 75 checks it.
- **Nothing removed, no new limits:** the promise check now compares with 6.5.1. tests/promises/changes.json
  says, with a why for each:
  - three new settings: `pageSpiderAhead`, and `crawlMemPages` and `crawlMemLines`, two limits that were
    fixed in the code and now ship at their old values (`wasFixed`);
  - one default: `pageSpiderSpeed` from normal to pace;
  - one kind: `pyInstall` from choice to protection.
- Verification (Linux lab only; nothing has run on Windows):
  - Lab: `python -W default -m unittest tests.test_helper tests.test_spider2` = 147 run in 1049 s, OK, 3
    skipped (no tkinter), after the bay fix (only the Settings page's jump changed after it). New: test 95b
    (the page spider walks ahead, and in Keeps pace Spider hardly waits). 95 now pins Normal, 97 also checks
    the own-brain moves, 65b the website count, 94 that a switch in the bay is updated where it is, and 75 the
    Settings page's jump.
  - The first full run (147 run in 1069 s, OK) came before the last fixes. Tests 47, 50, 62, 82 and 94 run
    together then failed 94 three times out of three; 6.5.1 passed the same run. After the bay fix they passed
    three times out of three.
  - The Settings page's jump fix came after the second full run. The four Settings page tests (73, 74, 75, 86)
    ran again on it: OK. Test 75's new check failed on the code before the fix (the setting at the top edge,
    its outline already gone).
  - Lab evidence 6.5.2: 112 records, 101 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and
    DK-CONFIG). UI-CRAWL GREEN: "the spider was there first (walked 47 ms, walked 46 ms)".
  - Node: 178 of 178 in 13 files (new: 3 in test_settings.mjs, 2 in test_webmem.mjs, 1 in test_moves.mjs).
    `node tests/test_stability.mjs`: 46 checks, 0 unmet. Helper: 36 of 36. `make_lego.py --check`: the LEGO map
    matches the code.
  - Speed: the final bench above (`tests/bench_speed.py`, labels `6.5.2-final-*` in tests/bench_results.json).
  - Pages: every page at 420 and 683 px, checked by a script that measures overflow and cut-off text, and the
    screenshots were looked at.
  - Keeps pace has met only the lab's sample pages and fake AI.
- Versions: Spider 6.5.2; the helper (3.1.2) and Spider Desktop (1.2.3) are as in 6.5.

## What's new in Spider 6.5.1: every move, everywhere

6.5 drew each move as it happens. 6.5.1 makes the picture say what a moving bead cannot: how long Spider has
been at it, which AI or reader exactly, what it already knew, what STOP caught under way, and when the picture
itself does not know. And it turns the owner's agreement ("blending without silently removing or
re-restricting") into a check that runs on every change.

- **The light** (above "Spider at work", in the panel and on SPHERE): what Spider is doing and for how long, in
  words, even when nothing moves: "Waiting for you · 42 s", "Working at Page (reader 2) · 12 s" (a slow page
  shows how slow), "Paused · 3 s", "Stopping · STOP pressed 0.3 s ago", "Stopped 0.4 s after STOP · ran 1 min
  5 s", "Did not finish (FAILED) · ran 14 s", "Ended: it needs you (…)", "Done in 14 s", "Resting: no task".
  The seconds count once a second from a small worker timer (`lib/tick-worker.js`), so a hidden or minimised
  panel window keeps time (Chrome slows a hidden page's own timers to once a minute after five minutes).
- **"Unknown" when the panel goes quiet** (SPHERE): while a task runs, the panel tells SPHERE it is there well
  within SPHERE's wait (every 5 s as Spider ships, every 2 s at the shortest wait). If SPHERE hears nothing for the seconds
  you chose (Settings, Look and feel: "Seconds without a word before SPHERE says "Unknown"", 5 to 600, 20 as
  Spider ships; the setting is `movesQuietSec`), its light says "Unknown: no word from the panel for 31 s",
  never "working" or "waiting" on a guess, and the moves stay as they were. A panel that opens again sends its
  own moves, so SPHERE starts again from them (the panel offers the cut-off task again, as before).
- **A thread for each one**: several AIs asked at once, Read site's readers, or several channels each get a
  small dot on a thread of their own at their station (the newest 8): lit while it works, green when it
  answered, red when not, grey when a rule said no. At a station on the picture's edge the dots fan sideways.
- **The Clock is a clock face**: one dot for each schedule you have (up to 12, following your list), bright
  when one comes due.
- **A learned step used again** runs fast (a little over half the time: no AI is asked) with a gold star on its
  bead, and Tools wears a gold star.
- **Guesses settle**: a guess is a move to Tools, its thread dotted until it is settled; at the end it is "That
  guess was right" (green) or "That guess was wrong, dropped" (grey). 26 acts now.
- **STOP freezes every bead** where it was (hollow, red edge): you see what was under way when you pressed STOP.
- **A command your settings refused stops at the gate**, halfway along the Phone thread, and never reaches
  Spider: Spider does not turn to it and the light does not say Spider works on it.
- **The stage clock**: Spider times each answer, out to a station and back. A click on a station says "Back in
  2.6 s on average (2×; the last 2 s, the longest 3.1 s)". The Debug page lists every station's times and the
  Stop timing.
- **The film**: "▶ Film" plays the last task's moves again on the picture (30 s at most, 0.18 to 0.7 s a move);
  the light says "Film of T-0012: move 5 of 14 (played again, not live)", "■ Stop the film" stops it, and a live
  move ends it at once: live always wins. SPHERE has its own film button. The film adds nothing to the moves,
  and what STOP froze is drawn again afterwards.
- **What leads into a task** (a fix): each task's start now says where it came from (the panel, a schedule, the
  desktop or a command from afar). A schedule coming due leads into the read it started only when that read
  says it came from that schedule; a command from afar only into a task it started; Boba's question to the AI
  only into Boba's loop. A task's moves never claim an unrelated schedule, command or question.
- **Times in words**: "0.4 s", "12 s", "2 min 5 s", "2 h 5 min", rounded once (never "2 min 60 s").
- **The promise check** (`tools/make_promises.mjs`, `tests/test_promises.mjs`, in CI): a baseline of 6.5.0
  records every setting (its default, its range, its options and how risky each value is to choose), every
  MILLENNIUM piece, every self-test and every control on the extension's pages (310 ids). Every later change
  must keep them all, or say so in `tests/promises/changes.json` with the reason. That covers a setting removed
  (only with what replaces it), a default changed, a range narrowed, an option removed, a value made riskier to
  choose, and a piece, self-test or control removed. A new setting must be declared with its reason and kind. A
  new limit or protection must ship switched off (its default is its off value), and every new setting must be
  named in these notes. Tried: it fails on a narrowed range (Moves kept 5000 to 4000) and on a renamed setting.
  6.5.1's own changes, as the check sees them: one setting added, nothing removed, no default changed, no range
  narrowed.
- **Settings** (203 settings now): Look and feel: "Seconds without a word before SPHERE says "Unknown"". It
  only changes what SPHERE says. Nothing else changed and nothing was tightened.
- **The Debug page**: What Spider is doing: "Spider at work: the light" (the light, a film playing, SPHERE's
  wait) and "Spider at work: how long each answer took" (each station's times, the Stop timing, learned steps
  used again, guesses right, wrong and not settled, beads frozen by STOP). The bay: six new tips, the 6.5.1
  line in the history, the light in the "Spider at work" part. MILLENNIUM: piece UI-MOVES says 6.5.1 too.
- **Proof**: "Prove it on this PC" (UI-MOVES) now also checks that after reading the garden the light says
  "Done in …", that every page answer was timed, and that the film plays exactly that read's moves again and
  hands back to live with nothing lost (to its end by itself when the panel is in front, as you see it; a panel
  that is not in front gets its timers slowed by the browser, so there the film is started, checked and
  stopped, and the words say so). Lab test 98zc: while Spider waits for your yes the light says "Waiting
  for you" and its seconds count up with no move made; SPHERE says the same; the panel goes away mid-task and
  SPHERE says "Unknown: no word from the panel" only after the 5 s chosen for the test, with the moves as they
  were; the panel opens again and SPHERE starts from its moves ("Resting: no task") and the cut-off task is
  offered again; STOP: "Stopped … s after STOP · ran …"; a task to its end: "Done in …", each page answer timed;
  the film (the light says so, the button says "■ Stop the film", it ends by itself and the live moves are as
  they were), SPHERE's own film stopped by its button, and the Debug page's two new facts. Node:
  tests/test_moves.mjs (19 tests; new: the light, Unknown on SPHERE, the STOP timing, the stage clock, guesses,
  learned steps and the clock face, times in words) and tests/test_promises.mjs (9 tests).
- **Nothing removed, no new limits**: checked by the promise check itself (above).
- Verification (Linux lab only; nothing has run on Windows): Lab: `python -W default -m unittest tests.test_helper tests.test_spider2` = 146 run in 1083 s, OK, 3 skipped (no
  tkinter). New: test 98zc (the light, Unknown on SPHERE, the Stop timing, the film); 47's UI-MOVES self-test also checks the light, the
  timed answers and the film. Lab evidence 6.5.1: 112 records, 101 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE
  and DK-CONFIG); UI-MOVES GREEN. The first full run failed 47, 62 and 98zc, and the three tests after 98zc errored because it left the
  panel blank (see WORKLOG: all fixed); the second full run, on the final code, was green. Node: 172 of 172 in 13 suites (new:
  tests/test_promises.mjs, 9; tests/test_moves.mjs now 20); `node tests/test_stability.mjs`: 46 checks, 0 unmet. Helper: 36 of 36.
  `make_lego.py --check`: the LEGO map matches the code. The board was also looked at outside the suite (sample moves at panel and
  SPHERE size: three AIs, three readers with a 404 and a robots.txt refusal, the clock face, gold, the dotted guess, the refused
  command at the gate, STOP's frozen beads, the film). The light, the film and Unknown have met only the lab's sample pages and fake AI.
- Versions: Spider 6.5.1; the helper (3.1.2) and Spider Desktop (1.2.3) are as in 6.5.

## What's new in Spider 6.5: Spider at work, every move on screen

The owner, on Dec 25: "I want visuals of everything spider does". 5.2 put a spider on the page, 6.2 drew Read
site's web. 6.5 draws everything else: every move Spider makes, whatever the mode, as it happens.

- **One map from event to picture** (`lib/moves.js`). Spider sits in the middle; around it are eight
  **stations**, the places a move can go to or come from: the Page (the web page it works on), the AI, its own
  Tools (skills, tool notes, guesses), Python, You, Windows (apps and the Auto Clicker), the Clock (schedules
  and watches) and your Phone (alerts, and commands from afar). Each **move** is one record: where (station),
  what (one of 24 acts: a step, its result, a step that did not work, a page being read, a page robots.txt
  kept Spider out of, a question to an AI
  and its answer or no answer, waiting for you, your yes or no, a skill replayed or learned, a guess, an alert
  and whether it arrived, a command from afar, a schedule coming due, pause, carry on, STOP, the start and the
  end), which way (out to the station or back to Spider), its colour (red: it did not work; green: it went
  well; grey: a rule said no) and its words, as the panel's log says them (an AI's answer is counted, never quoted; a page is named
  by its address or title, never its text; the Debug page's live log gets only the station and the act). An
  unknown station or act is no move: the picture never guesses. The moves stay in the extension (the panel and
  SPHERE): nothing about them leaves the PC.
- **The engine says each move once** (`engine.js move`): Do it's steps, approvals and answers, each AI asked
  and its answer (Ask, Research, Boba's loop), Read site's readers (each page walked to is a bead out and one
  back: read, could not be read, or kept out by robots.txt; with each reader's number when there are several;
  a link your lists rule out is never walked to, so it is no move: the web draws it grey), a swarm's workers (with their numbers), learned and replayed skills, guesses, schedules coming due,
  phone alerts (and whether the phone service took them), commands from afar (green: done; red: refused),
  Pause, Resume, STOP and the end. A picture never breaks a task: a move that cannot be drawn is dropped.
- **Spider at work** (the panel, above the swarm's board; `lib/moves-draw.js` MovesView): Spider in the middle
  of its web, a thread to each station, and each move running along its thread as a bead of light, out to the
  station or back to Spider, in its colour; the station rings once as it arrives. Spider turns to face where it
  works and that thread is lit; its body takes the colour of what it is doing. A gate stands on the You thread
  while Spider waits for you (in a swarm, until every worker that waits has its answer), two bars show a pause,
  and at the end Spider rests in the colour of how it went. Each station shows how many moves this task made
  there, a green or red dot for the last one, and one small dot for each AI, schedule or channel it heard from.
  The line above the picture sums it up ("12 moves this task, waiting for you. Page 4, AI 3, You 2."), the
  lines under it say the newest moves in words (the picture's text twin), and a click on a station says what
  it is and its last move ("Page: the web page Spider works on... 4 moves this task; the last: Typed ...").
  A key under it names every station (hover for what it means) and every mark.
- **Only real moves move**: a frame is drawn only while a bead or a ring is on its way; then nothing moves.
  With Less motion nothing runs and everything is drawn at rest, and a panel you are not looking at (another
  tab in front, a minimised window) draws everything at rest too, so coming back shows where things are, never
  old moves replayed as if live. At most 24 beads run at once; past that the oldest finish at once.
- **SPHERE** draws the same picture, bigger (a "Spider at work" card above Spider's web). A SPHERE opened in
  the middle of a task asks the panel for the moves so far (`moves-sync`) and draws them at rest; if it misses
  a move it asks again, so it always shows the same moves as the panel.
- **Settings, Look and feel** (202 settings now): "Spider at work: a picture of every move" (on as Spider
  ships; off, the board goes and the engine says no moves), "Moves kept" (20 to 5000, 200 as Spider ships) and
  "Lines under the picture" (1 to 30, 6 as Spider ships). Nothing else changed and nothing was tightened.
- **The Debug page**: What Spider is doing: "Spider at work" (on or off, this task's moves and where Spider is,
  the moves kept, the beads that ran and finished, whether the panel is hidden, whether the gate is shut).
  Live log: a `moves` line for each move at the most detailed level ("trace"). The owner's bay: a "Spider at
  work" part on the map that says how it is, its wires in the key, two tips and the 6.5 line in the history.
  MILLENNIUM: piece UI-MOVES (122 pieces).
- **Proof**: "Prove it on this PC" reads six pages of the lab's garden site and checks that each page started
  and read is a move, drawn in the panel with its words, from the start to the end. Lab test 98zb does a task
  with two approvals through the panel and checks: the gate and "waiting for you" while Spider waits; SPHERE,
  opened mid-task, shows the same moves; after the two Allows, your yes, the page's step and its result and the
  end in green; every bead that ran reached its station; a command from afar runs as a bead and comes to rest;
  a click on the Page station explains it; the key; and the switch (off: the board goes and a second task adds
  no moves). Node: tests/test_moves.mjs (13 tests: the map, the record, the log's gate, STOP, a swarm worker's
  gate, what leads into a task and what belongs to the one that ended, the moves kept, the beads, Less motion,
  the 24-bead cap, a click, the words and the key, the engine's `move`, and Read site's page events as moves).
- **Nothing removed, no new limits**: 6.5 adds the picture and three settings, and keeps every 6.4 behaviour,
  setting and value. The picture can be switched off; it never holds a task up (a move that cannot be drawn is
  dropped) and sends nothing anywhere: it lives in the panel and SPHERE, from the panel's own live channel.
- Verification (Linux lab only; nothing has run on Windows): Lab: `python -W default -m unittest tests.test_helper tests.test_spider2` = 145 run in 1125 s, OK, 3 skipped (no
  tkinter). New: test 98zb (Spider at work through the panel and SPHERE); 47 expects UI-MOVES. Lab evidence 6.5.0:
  112 records, 101 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and DK-CONFIG);
  UI-MOVES GREEN. The first full run failed two tests (the bay's new part had no state in words; beads cut short
  by a new task were not counted as finished): both fixed, see WORKLOG; the next full run was green, and so was the
  last one, after the grey "kept out" move. Node: 156 of 156 in 12 suites (new: tests/test_moves.mjs, 13); `node tests/test_stability.mjs`: 46 checks, 0 unmet. Helper: 36 of 36.
  `make_lego.py --check`: the LEGO map matches the code.
- Versions: Spider 6.5.0; the helper (3.1.2) and Spider Desktop (1.2.3) are as in 6.4.

## What's new in Spider 6.4: several readers on one site, each with its own spider

6.2 drew Read site's crawl, 6.3 gave it a memory. 6.4 lets it read several pages at once: each reader has its
own spider on the web, in its own colour, and they take turns at each website, so a site never gets a page
sooner than the pause you set.

- **Readers at once** (`crawlReaders`, Settings, Research and reading sites; 1 to 16, 1 as Spider ships: one
  page at a time, as before). With more, Read site hands each free reader the next page in the queue. Pages
  being read count against the page budget, so it never reads more pages than you asked for; a page that
  fails frees its reader and does not use the budget up. The result and the file list the pages in the order
  they were started, not the order they happened to finish.
- **Polite with any number of readers** (`polite`): readers sharing a site queue for their turn, one turn at a
  time per site, and each turn waits the pause ("Pause between pages of the same site") from the moment the
  turn before really started. Opening a thin page in Spider's window asks for that same page again straight
  away, as it did before 6.4 (no extra pause was added). Another website does not wait for this one: with "Read a site
  stays on that site" off, readers on different sites read at the same time. robots.txt is fetched once per
  site even when readers reach it at the same moment (`robotsAllow` keeps the promise), and Spider's window
  reads one page at a time (`renderPage` queues them). More readers help most when pages are slow to come.
- **The plan card says it**: "…, up to 3 links deep, 3 readers at once" and "0.2 s between pages of a site
  (the readers take turns)"; with no pause (your setting), "up to 3 pages of a site at the same moment". The
  silk's START line gets `readers=3`. With one reader nothing changes.
- **The web** (`lib/web.js` crew, `lib/web-draw.js` READER_COLORS): `start` says how many readers, `go`,
  `read` and `fail` say which; each reader's spider walks its own threads, the page it reads glows in its
  colour (reader 1 keeps 6.2's violet; then cyan, pink, lime, lilac and white; past 6 readers the colours repeat), and at the end they all rest
  (green: done; grey: stopped). Names keep off every resting spider. The line under the web says "2 reading
  now" and "3 readers"; the help under it says each spider is one reader. SPHERE draws the same, and a late
  SPHERE gets the readers in the snapshot (a 6.3 snapshot is one reader).
- **Pause works in Read site now**: it takes hold before the next page is handed out, and the pages being read
  finish first. Before 6.4 the Pause button showed "Pausing" during Read site and the read went on.
- **Stop**: no page is handed out after it, a reader waiting its turn stops waiting at once, and the read
  ends after every reader has finished (no page left half-read, nothing said after the end).
- **The Debug page**: What Spider is doing: "Readers at once". The owner's bay: the "Spider's web" part says
  how many readers. MILLENNIUM: piece AG-READERS (121 pieces).
- **Proof**: "Prove it on this PC" reads the lab's garden with one reader, then with three: one page at a time
  and then three, three spiders on the web, the same 16 pages, and the site's pages started at least the
  pause apart. Lab test 98za does it through the panel with slow garden pages (the helper's
  `/garden/slow?ms=600`) and the helper's log of when each page was asked for and answered (`/garden/log`):
  the plan card, two readers reading at once mid-read, three spiders on the board and on SPHERE, the same
  pages as 6.2's lab test, each page first asked for at least the pause apart while pages overlapped, the
  board's line and help, the silk's START line, the Debug page, Pause (no page asked for while paused, the
  pages being read finished, Resume carries on), Stop (no page left reading) and one reader as before.
  Node: tests/test_readers.mjs (11 tests: the real crawl, the real pause, the real robots.txt cache and the
  real queue for Spider's window, with a pretend site) and the board's tests in tests/test_web.mjs (16).
- **Learn before saying free** (found while building 6.4): a task said Spider was free a moment before it had
  settled its guesses, saved what it taught and cleared its cut-off record, so a task started the instant the
  first one ended could miss the new skill. `runAgent` now does all three inside `end()`, before the job is let go.

### Blended in 6.4: every fix of the 6.3.1 stability candidate, with nothing removed and no new limits

Another assistant built a "6.3.1 stability candidate" on our 6.3.0 (Drive, Dec 20). Its notes are kept as
written in STABILITY-6.3.1.md, with a preface. Every fix it made is in 6.4. Each one makes Spider tell the
truth or obey your own Stop, Pause and switches; none adds a limit on you. Its "feature freeze" banner is not
adopted (the owner's later instructions: keep building toward 10.0).

- **True outcomes.** A task the AI says cannot be done ends FAILED on the card, the result and the ledger
  (it said DONE before). A loop's end says DONE, STOPPED or FAILED. Two failures in a row stop a loop set to two.
  A site read where no page could be read is FAILED ("No pages could be read. Changes could not be verified."),
  never "unchanged"; an unreadable site memory is left alone and the read says so; a failed memory save says so.
- **Schedules.** A scheduled loop uses Settings' "runs", not how many times the schedule has run (that count
  had been capping the loop by accident). Switching a schedule off clears its waiting runs; a one-shot that
  fired is claimed once (`markDue`, `claimDue`); an alarm for a switched-off schedule runs nothing.
- **Stop and Pause everywhere.** Stop or Pause while a task or a swarm worker is starting: no page opens until
  Resume, or ever after Stop. Just before every click, double-click, right-click, hover, keystroke, typing,
  choice, drag and scroll (`checkInput`): a Stop stops it; a Pause makes the step look at the page again after
  Resume instead of using a target that may have moved.
- **Two panels.** Live job markers (`retainJob`, Web Locks): opening a second panel never marks a live task,
  loop or swarm as cut off, never clears its recovery record, and "Resume the cut-off task" resumes exactly the
  task it offered. Where the browser has no Web Locks, Spider queues its own writes (`oneAtATime`).
- **Proof that means what it says.** "Message not sent" never proves "Message sent"; words already on the page
  before the step never prove the step worked (`supported`). A quoted search ("red then blue") stays one
  search. When Spider's own brain has scrolled more than 12 times without reaching the edge you asked for, it hands
  back to the AI instead of claiming done.
  A planned click is cancelled when the page's route after # changes (`sameRoute`; 6.4 keeps `/page` and
  `/page/` the same page, so a trailing slash never makes a step falsely fail with "the page did not change").
- **Phone and desktop.** A phone alert counts as sent only when ntfy accepts it (403 and 503 are failures).
  Spider Desktop 1.2.3's idle line says "Ready for text" (it never listened; now it does not say it does).
- **Site memory.** Two sites read at once keep both memories; a one-line edit counts as one line changed (it
  could say 101); forgetting all sites removes every stored site.
- **Helper 3.1.2 updates.** Every file in the zip is read and checked before anything is replaced, the files
  are staged, the manifest is written last, and a caught error puts every replaced file back; a rollback that
  cannot finish says which files to restore and where the copies are.
- **Tests.** tests/test_stability.mjs (46 offline checks, in CI) and a locked-manifest update test in
  tests/test_helper.py.

**Installing 6.4 on a PC that has helper 3.1.1 (the HP):** unzip Spider6.4.0.zip into a new folder and load
that folder (INSTRUCTIONS, step 1). Do not use the in-Spider updater from 5.2 for this first step: the old 3.1.1
helper can leave a mix of old and new files if Windows locks one of them. From helper 3.1.2 on, updates roll back.

### Nothing removed, no new limits

6.4 adds readers and keeps every 6.3 behaviour, setting and value. Two quiet tightenings that crept into the 6.4
work were found before release and undone: the thin-page render waits no extra turn (as before 6.4), and "Readers
at once" goes up to 16 (it had been capped at 6). Every limit is still a setting with a switch (199 settings).
- Verification (Linux lab only; nothing has run on Windows): Lab: `python -W default -m unittest tests.test_helper tests.test_spider2` = 144 run in 1124 s, OK, 3 skipped (no
  tkinter). New: test 98za (three readers on the garden made slow; the helper's request log shows each page asked
  for a pause after the one before); 55 checks that Go works after a scheduled task; 47 expects AG-READERS; the
  helper's locked-manifest test (from the candidate). Lab evidence 6.4.0: 111 records, 100 passed, none failed, 11
  "not tested here" (9 Windows-only, plus DK-NOTE and DK-CONFIG); AG-READERS GREEN.
  Node: 143 of 143 in 11 suites (new:
  tests/test_readers.mjs, 11; tests/test_stability.mjs, one entry of 46 offline checks; two more in
  test_web.mjs). Helper: 36 of 36. `make_lego.py --check`: the LEGO map matches the code.
- Versions: Spider 6.4.0, helper 3.1.2 (staged updates that roll back), Spider Desktop 1.2.3 ("Ready for text").
  The helper's test pages gained `/garden/slow?ms=N` and `/garden/log`, so install the helper folder from the
  6.4 zip too (by unzipping, as INSTRUCTIONS says: not with the in-Spider updater from helper 3.1.1).

## What's new in Spider 6.3: what changed since Spider last read a site

6.2 drew Read site's crawl as it happens. 6.3 gives the web a memory: Spider remembers each site it read, and
the next read of the same site shows what changed since, on the web, in the result, at the top of the file
and, from a schedule, as an alert that comes only when something changed.

- **The memory** (`lib/web-memory.js`, pure, Node-tested). One record per site (origin) in
  `chrome.storage.local` (`webmem:<origin>`, with an index `webmem:index`), on this PC only. For each page
  read: its address, its title (120 characters at most), an FNV-1a code of all its words, one code per line
  (400 at most) and its length; for a page that failed, why (80 characters); for a link found but not read,
  only that Spider saw it. Never the words: the new lines a report shows come from the page as Spider reads it
  now. At most 3000 pages per site (the longest unseen go first) and `crawlRememberSites` sites (50 as shipped;
  the site read longest ago is forgotten first). Two different lines can share a code, rarely: then a changed
  line can go unnoticed, but a page that did not change is never called changed (the page's own code covers
  all of its words).
- **How a page changed** (`pageChange`): *new* (Spider never met it, and found it on a page it had read
  before: the link is new), *read for the first time* (never read before, but not new to the site: it was only
  linked, or found on a page Spider had not read, so it is not called new), *changed* (its title or words;
  with its new lines, the first `crawlChangeLines`, 8 as shipped, and how many lines are gone), *the same*,
  *now fails* (read before, fails now), *works again* (failed before, read now). A page read before that this
  read did not reach is "not checked this time", never "gone". A read you stopped is remembered too: what it
  read is true.
- **Where it shows**: a ring on each new (mint), changed (orange), now failing (red dashes) and working again
  (mint dashes) knot of the web, pulsing once as Spider finds the change (Less motion: the ring, no pulse);
  a line under the web, with the rings' key, like "Since Dec 20, 10:31: 1 new · 2 changed · 1 now fails ·
  14 the same"; SPHERE shows both (a late SPHERE gets them in the snapshot). A click on a ringed knot says how
  its page changed, with its first new line. The result's first line says the same, and each changed page is
  marked ("Roses (changed: 1 new line, 0 gone)", "✕ About the club: now fails (HTTP 404)"). The text file starts
  with "WHAT CHANGED SINCE DEC 20, 10:31": the new pages, each changed page with its new lines, the pages
  that now fail, the pages that work again, and the pages read for the first time. The silk gets
  `TASK … CHANGES Since …: 1 new · 2 changed · …`: counts only, never words. The first read of a site says
  "First read of this site: Spider remembers it, to show what changed next time".
- **A schedule that reads a site again** (kind `site`, "Read a site again and tell me what changed", with
  "Pages to read at most"): it runs Read site (with its plan card as your settings say) and tells you only
  when a page is new, changed, failing or working again: a notification of its own kind (`site`) whose words
  name the changes, the ones that matter most first (new, works again, now fails, then changed). With phone
  alerts on, the phone gets "A site Spider reads for you changed" (the details only with "Put task details in
  phone alerts"). The first run says it remembered the site; a run with nothing changed says "no change: …"
  and tells nobody. With remembering off it fails and says why. SPHERE's schedule card and the graph say what
  it does.
- **Switches** (198 settings in 22 groups; Research and reading sites): `crawlRemember` "Remember each site's
  web, to show what changed next time" (on; off: nothing new kept, nothing compared, and what was kept stays
  until you forget it), `crawlRememberSites` "Sites remembered" (50, 1 to 1000), `crawlChangeLines` "New lines
  shown for each changed page" (8, 0 to 200), `crawlChangeIgnoreNumbers` "Ignore numbers when comparing (dates,
  times, counters)" (off: every change counts; on: each line is compared with its numbers left out, so a page
  whose only change is a time or a counter is the same, and so is a price; codes made one way are never
  compared with the other, so changing it starts each site afresh on its next read, which says so).
- **The Debug page**: Storage: "Sites' webs" (how many sites and pages, the newest) and "Forget the sites'
  webs" after a typed YES (the silk gets `WEBS FORGOTTEN n site(s) (Debug page)`). What Spider is doing:
  "What changed", and the "Spider's web" line ends with the change line. The owner's bay: a "Site memory" part
  on the map with its live status, two Read site tips, 6.3 in the history, one more saying.
- **Proof**: MILLENNIUM pieces UI-CHANGES and SCH-SITE (120 pieces). "Prove it on this PC" forgets the lab's
  garden site, reads it (16 pages), has the helper change it (`/garden/flip?v=1`: a new Ponds page linked from
  the start page, a new line on Roses, About gone), reads it again (1 new, 2 changed, 1 now fails, 14 the
  same, 4 rings, the file starts with what changed), puts the garden back and runs a site schedule (CHANGED:
  1 working again, 1 not checked this time, a notification), then puts everything back. Lab test 98z does it
  through the panel: the board's line and rings (each pulsed once), a click on a changed knot, SPHERE, the
  result, the file, the silk (counts, no words), the memory (codes, no words; robots.txt pages never kept), the
  schedule form, the alert on the PC and the phone, a run with no change (no alert), the switch off (nothing
  kept; a site schedule fails and says why), "Ignore numbers when comparing" switched on (the site starts
  afresh and says why, then compares as usual), and the Debug page's Forget (nothing without YES). Test 47
  expects both pieces. Node: tests/test_webmem.mjs (6 tests) and three more in tests/test_web.mjs (14).
- **Found while building it**: the first read's sentence was worded three ways (the web, the result, the
  memory module); there is one now. The schedule's 200-character note cut off the page that works again
  behind two changed pages; the changes are now named most important first. A site alert first went out as
  "A page you watch changed" (the watch kind); it has its own kind and words now. Lab test 98y (6.2) began to
  see "read for the first time" on its knots, because every lab page is on one site and earlier lab tests read
  it first: it now starts from a forgotten site. The Debug page first said "codes only", but titles are kept
  too; it says "addresses, titles and codes, never the words" now. In the first recording of a second read, a
  page that now fails was named by its address (it has no title now: it keeps the one Spider read before), and
  on SPHERE that name ran under the resting spider (other knots' names now keep off its legs too, with a Node
  test that put a name on it before). Real sites that show a date or a counter on every page would be
  "changed" on every read: "Ignore numbers when comparing" was added for them.
- **Found by the first full 6.3 lab run** (141 of 142): the panel keeps its newest 30 notifications, and
  checks that counted them ("the ones after the 30th") found none once the list was full. 98z failed that
  way, though the site alert was there, and "Prove it" had the same flaw in two places, the 6.3 site schedule
  and the watch check from 2.4 (NOTE-SEND), so on a busy PC it could have said "no notification went out"
  when one did. Each notification now has a number (`n`), the checks look for numbers after a moment, and
  98z fills the list (31 notifications) before its schedule runs, so it proves this with a full list.
- **Found by the third full 6.3 lab run** (141 of 142; the second was cut off at 132 of 142, with nothing
  failed, when the session running it paused): lab test 88 (4.3: a failed run is not learned) read the log the
  moment the result showed, but Spider writes "Not learned" after it is free again (it learns last), so the
  check could miss it, and the run's evidence file showed the replay pieces (SKL-REPLAY, FAST-FINISH) red. The
  test now waits for the learned skill and for that line. That Spider says it is free a moment before it has
  saved what it learned is noted for 6.4.
- Versions: Spider 6.3.0. The helper program (3.1.1) and Spider Desktop (1.2.2) did not change; the helper's
  test pages (`helper/selftest_fixtures.py`) gained the garden's changed version and `/garden/flip`, so
  install the helper folder from the 6.3 zip too.

## What's new in Spider 6.2: Spider's web

The owner on 5.0: "I was really hoping I would see it move to links and it body would look like a really cool
Webcrawler functionally running around doing things". 5.2 put a spider on the page for tasks, but Read site, the
one mode that really crawls, still only fetched pages and wrote log lines. 6.2 draws the crawl as it happens.

- **The model** (`lib/web.js`, pure, Node-tested: `SiteWeb`). Read site (`engine-research.js crawl`) says what
  really happens through `this.webSay(ev)` to `ui.web(ev)`: `start {url, pages, depth, most}`, `links {from, to,
  cross}` (new links it will follow, and links to pages already in the web), `go {url}` (Spider starts reading
  it), `read {url, final, title, chars, via}`, `fail {url, why}`, `skip {url, why}` (robots.txt or the
  Never/Only lists), `end {status}`. The web decides nothing: the crawl's queue and rules did not change, and a
  drawing problem never stops a read. A knot per page (waiting, reading, read, failed, refused), the tree of how
  each was found, and cross threads (at most 300). Past `crawlWebMost` knots (150 as shipped) more links are
  counted on their page ("+12"), not drawn, so a big site never makes a lag ball. Files (`SKIP_EXT`) and other
  sites are never drawn. `layout(w, h)`: the hub in the middle, depth d on ring d of the deepest so far
  (ellipses that fill the box), each page's links inside its slice of the web (weighted
  `1 + sqrt(its links' weights) * 1.6`, so one big page does not push the rest around). `route(a, b)`: back
  along the threads to the page both were found from, then out. `snapshot()` and `load()` for SPHERE.
- **The board** (`lib/web-draw.js`, `WebView`): the rings, spokes through the first ring, faint cross threads,
  and the threads Spider followed, brighter once read. Knots: gold (read), blue (read in Spider's window),
  violet glow (reading now), red X (could not be read), grey slash (refused), outlines (waiting), the hub's
  ring, "+N". Names for the hub, the page being read and the one picked or pointed at (SPHERE also names the
  first ring), placed so they never cover each other and keep clear of the spider's legs. The spider is the
  emblem's `drawSpider`, walking the real route when a `go` arrives (0.34 px per ms, 0.22 to 1.1 s, ease in and
  out); a walk cut short by the next one still counts as walked. New knots grow out of the page they were found
  on, and when the web gains a deeper ring the others slide inward to make room (0.48 s). Between events nothing
  moves and nothing is redrawn. Less motion (or the computer asking for less motion, with "Keep the page spider
  still when the computer asks for less motion" on) means no walking and no sliding at all. At the end the
  spider rests: green when the read is done, grey when you stopped it, red (hurt) only when something went
  wrong. Click a knot: its name, address and how it went; double-click opens it in a new tab.
- **The panel** (`#webboard`, under the swarm board): shown when a read starts, hidden in other modes and the
  moment `crawlWeb` goes off (then SPHERE's card goes too: the panel sends an empty web). Each event goes on to SPHERE (`R.emit('web', {ev, seq})`); SPHERE (`#webcard`,
  bigger, more names) follows the sequence numbers and asks the panel for `web-sync` (a snapshot) when it
  opened mid-read or missed an event.
- **The Debug page**: "Spider's web" under "What Spider is doing" (site, counts, knots, walks, and whether Less
  motion keeps it still). The owner's bay: a "Spider's web" part on the map (the web lane) with its live
  status and a line in the key, two Read site tips, 6.2 in the history, one more saying.
- **Proof**: MILLENNIUM piece UI-WEB (118 pieces). "Prove it on this PC" reads the lab's garden site (9 pages)
  and checks the web: the missing page red, the robots.txt page grey, no file and no other site drawn, a walk to
  every page Spider went to. Lab test 98y reads it with 16 pages (its thin page writes its own words, so it is
  read in Spider's window: a blue knot), opens SPHERE mid-read (it catches up and ends with the same web),
  clicks a knot, reads the Debug page, then reads again with Less motion (no frames drawn) and with the switch
  off (no board). Test 47 expects UI-WEB. Node: tests/test_web.mjs (11 tests; four drive the board on a stand-in
  canvas with a clock moved by hand).
- **Found while building it**: the board's first version could drop a walk to a page found a moment before
  (the drawn places lagged one frame behind the web), and counted walks across reads. Both are fixed, with a
  Node test that fails without the fix. The helper's garden page that must be read in Spider's window had no
  more words in a browser than in a plain fetch, so Spider kept the plain one: it now writes its words with a
  script, as real pages do.
- **Found in the lab itself**: on Python 3.11 and later, a lab test's `tearDown` always saw "success" (unittest
  sets it afresh for each part of a test), so the lab's evidence file counted a failed lab test, and a skipped
  one, as passed. No shipped evidence file hid a failure (each came from a fully green run), but the 5.0 to
  6.1 files showed the desktop note's pieces (DK-NOTE, DK-CONFIG) green in the lab when their tests were
  skipped there (this lab has no tkinter; in the 4.x labs Spider's own self-test ran the note). `outcome()`
  in `tests/test_spider2.py` now reads the test's own failures, errors and skips (subtests too): a skipped
  test counts as "not tested here", with its reason, so those two pieces are now yellow in the lab column, as
  they should have been. The very next full run showed the fix working: test 98t failed (its "the PIN is never
  written down" check found the lab's wrong PIN, 4321, inside a random hash of a ledger line), and its pieces
  went red. That check, and the one for the new PIN, now read what the lines say without their hashes.
- **The live wall** (6.1) now fills the panel's width (`auto-fit` columns).
- Versions: Spider 6.2.0. The helper program (3.1.1) and Spider Desktop (1.2.2) did not change; the helper's
  test pages (`helper/selftest_fixtures.py`) gained the garden site, so install the helper folder from the 6.2
  zip too. 194 settings in 22 groups (new: `crawlWeb`, `crawlWebMost`, in Research and reading sites).

## What's new in Spider 6.1: live from afar, and live on every screen

The owner's ask during 6.0: "Need more live capabilities". 6.1 adds four, each behind its own switch with a safe
default, on top of 6.0. Nothing leaves the PC unless the owner switches it on.

- **The live feed** (`lib/live.js`, pure, Node-tested: `LiveFeed`, `stepKind()`, `composeLive()`). Every
  `engine.signal()` now also goes to `ui.feed(live, patch)` (a swarm worker's through its `workerUi`), and the
  panel's `LiveFeed` turns it into short lines for your phone: `T-0012 started`, `step 3 click`, `#2 T-0013 step
  1 open`, `T-0012 waits for you (your PIN allow / skip)`, `T-0012 done`. `remoteLive`: off as shipped;
  "When you send live" (the phone's `live` turns it on until that task ends) or "Every task" (`quiet` mutes one
  task); both ask for one more click. Lines are batched, at most one message every `remoteLiveEvery` seconds
  (10 as shipped); a card that waits for you, the main task's end and "the live feed is off now" go at once
  (a waiting card is left to the phone alert when that alert goes to the same topic). Without `phoneDetails`
  a line says only numbers and the kind of step (the first word of the step); with it, the step's words too,
  through `siteWords()` (card numbers and passwords hidden). Messages go to the command topic with Title "Spider
  live", Tags `spider,live` and low priority (the listener never reads them back). The ledger gets one line
  per task, `LIVE T-0012 :: 4 messages to your phone` (actor REMOTE), never what they said; a slow send is
  awaited before that line is written (a Node test fails without it). Every step now signals its number at
  `step++` (6.0's own-brain and replay steps had none).
- **A picture of the page** (`engine.livePicture()`, the phone's `screen` and `screen 2`). The held tab through
  the debugger (`Page.captureScreenshot`), else the visible tab (`chrome.tabs.captureVisibleTab`, at most two a
  second), else, for `screen`, the tab is held just for the picture and let go if the task ended meanwhile;
  4 seconds at most. Never a page that is not a website, never one your Never/Only lists refuse (checked at the
  moment of the picture). Sent to the topic as an ntfy attachment (raw JPEG, `Filename`, `Message` and RFC 2047
  headers for non-ASCII), named `spider-T-0012-step3.jpg` (`-2` for worker 2), with `#2 · T-0013 · step 3`
  (and the page title with `phoneDetails`). Its own switch, `remoteScreens` (typed YES: a picture shows whatever
  is on the page), a PIN (or `remoteNoPin`), and phone only: from the SPHERE pages it is refused. The ledger
  says `SCREEN from phone: 2 :: Sent 1 picture (#2).`, never what the picture showed. `live`, `quiet` and
  `screen` are phone-only commands; `quiet`, like `stop` and `help`, never needs the PIN.
- **The live wall** (`panel.js` wall*, `#sw_wall`): under the swarm board, a small live picture of each
  worker's page in its colour with its task and step, taken in turn while the panel is in front (never while it
  is hidden), one at a time and at most one every 0.6 seconds, each page again every `liveWallEvery` seconds
  (3 as shipped). Never by taking hold of a tab just for a picture (`hold: false`): a page it cannot draw
  shows grey with the reason. A finished worker keeps its last picture, dimmed; a new swarm starts a new wall;
  `liveWall` off clears it at once. The pictures stay in the panel and are never kept. On as shipped, like the
  page spider (nothing leaves the PC).
- **SPHERE**: a swarm's workers each on a line of their own (before, their events took turns in the "Spider
  now" card, which flipped between them; the card stays the swarm), and "Recent steps", the newest ten steps of
  the main task and every worker, newest first (`R.emit('state', {live, ran})`: `ran` marks a step that ran).
  The SPHERE website, with "Show what Spider is doing" on, also hears the swarm in numbers only:
  `swarm: {working, waiting, done, total}` (`engine.shareSphere`, checked again by `sphere-bridge.js` and by the
  website). The website half is the sphere-site repository's Rev L commit 3be59b8: "Thinking, a swarm of 4
  tasks: 2 working, 1 waiting for you, 1 finished".
- **The Debug page**: the Remote control row says the live feed's mode, how many messages and pictures went;
  "What Spider is doing" has Live feed, Pictures to your phone and Live wall; every message and picture that
  leaves the PC is in the live log (`live`, `remote` events). The owner's bay: 6.1 in the history, the phone,
  swarm and website parts say what is new, a swarm tip, one more "Spider says".
- **Proof**: MILLENNIUM pieces RC-LIVE, RC-SCREEN, UI-WALL and UI-TRAIL (117 pieces). "Prove it on this PC"
  proves the live feed and the picture against the helper's ntfy stand-in, which now takes attachments
  (`/ntfy-file/<id>`), and the live wall with a swarm of two. Lab tests 98u (the feed, quiet, pictures,
  Never-list refusal, swarm pictures, ledger, PIN never written, Debug page), 98v (the wall: live pictures,
  hidden panel, the switch, the end, Debug) and 98x (SPHERE's swarm lines and steps, the website's numbers);
  test 47 expects the new pieces. Node: tests/test_live.mjs (14 tests).
- **Found by the first full 6.1 lab run** (139 of 140): the lock after too many wrong PINs could only be waited
  out (10 minutes), even by the owner at the PC, and it carried into the next test. Now a new PIN (the wrong
  guesses were at the old one) or switching remote control from the phone off lifts it at once
  (`followRemoteLock` in `panel.js`, from Settings only, never from afar), with `UNLOCKED at the PC: the PIN
  changed` in the ledger. Test 98t checks that another setting keeps it locked and a new PIN unlocks it.
- **Found by the second full 6.1 lab run** (138 of 140): schedule ids could be given twice (a new schedule took
  the id of one just removed), and removing a watch kept its page snapshot. Now ids are never reused (a counter
  in `lib/schedule.js`) and a removed watch forgets its snapshot. The lab's new phone test left a swarm's
  windows open, so a later task that names no page started in one of them; it now closes them, and the lab
  opens each tab in a focused window, as a person would.
- Versions: Spider 6.1.0. The helper program (3.1.1) and Spider Desktop (1.2.2) did not change; the helper's
  test pages (`helper/selftest_fixtures.py`) gained attachments in the ntfy stand-in, so install the helper
  folder from the 6.1 zip too. 192 settings in 22 groups (new: `remoteLive`, `remoteLiveEvery`,
  `remoteScreens`, `liveWall`, `liveWallEvery`); "Careful (recommended)" puts the two protections back.

## What's new in Spider 6.0: the swarm, more brains, remote control, and a switch for every limit

The owner's ask after 5.2: "more moves and functions", "swarm capabilities and extra brains that can be
default pre intelligence, capable of being set to chosen brain", "controlled via phone/message/sphere",
"anything that has been restricted needs a toggle to un restrict", and "the extensive debug menu actively
relaying updates". 6.0 is all of it on top of 5.2. Every approval, protection and ledger rule works as
before: nothing new is looser than Spider was unless the owner switches it on.

- **Spider's own brain** (`lib/instinct.js`, pure, Node-tested). Before the brain AI is asked, Spider reads
  the task and does the plain steps it names: open a site, click or type into something the task names,
  search, choose in a list, press a key, scroll, wait, find words. It never guesses: a step is taken only
  when the task names it plainly and exactly one thing on the page fits (two things with the same name
  go to the AI). Its steps go through the same approvals, protections, page spider and ledger as the AI's
  (the card's why says "Spider's own brain (no AI): the task says ..."), and the AI it hands over to is told
  exactly what was already done. `preBrain` (on as shipped) puts it in front of any brain; choosing
  "Spider's own brain (no AI)" as the brain (`brain: 'spider'`) runs whole tasks with no AI, or says why it
  stops. It is offered to plan, never to answer in words (`brainChoices(adapters, ais, role)` in `ai.js`).
- **A local AI** (`lib/local-ai.js`): Ollama's API or any OpenAI-style server (LM Studio, llama.cpp) as the
  brain or the judge, through `LocalChat`, which has AIChat's methods so the rest of Spider treats it as one
  more chat. No website and no window. Every send is in the ledger first with the same fingerprint a website
  send gets (`SEND fp=... ai=local ... to=this-pc`), so an unanswered message is never resent by itself.
  `localTarget()` refuses any address that is not this PC unless `localBrainRemote` is on (typed YES), and
  any address with a name or password in it. Pictures only with `localBrainImages`. Ollama refusing an
  extension (403) says how to start it (`OLLAMA_ORIGINS=chrome-extension://*`).
- **The swarm** (`lib/engine-swarm.js`, Engine brick `Swarm`): a "Swarm" mode in the panel, one task per line.
  Each task gets a worker, `new this.constructor({..., worker: { n, color, host }})`, with its own work tab
  (a window each, tiled with `tileFor()` around the panel, or background tabs: `swarmWindows`), its own
  numbered spider in its own colour on the page, and its own AI chat tab in the Spider window (Spider's own
  brain and a local AI need none). Workers read the panel's settings live. `swarmMax` run at once (3 as
  shipped, up to 16) out of `swarmTasks` (12, up to 200). Nothing is looser in a swarm: the panel shows one
  card at a time, so the workers' cards take turns and each says whose it is; STOP stops every worker, Pause
  pauses each at its next safe point. The ledger has `SWARM S-n START`/`END` lines around each task's own
  `TASK` lines (`swarm=S-n#k`). The panel's swarm board shows each row (`swarmCounts()`: working, waiting for
  you, queued, done). A task that names no page starts on the page you are looking at, found the way Go finds
  it (`lookingAt()` in `panel.js`: never Spider's AI window, then the website tab you used last); the first
  full lab run caught the swarm starting such a task on the AI's chat page.
- **Every window fits the screen** (`fitWindow()` and `createWindow()` in `lib/util.js`): the swarm's tiles,
  Spider's AI window and the panel's pop-out are cut to the screen and put wholly on it (on a small or scaled
  screen the swarm's windows overlap instead), and a box the screen still refuses ("Bounds must be at least 50%
  within visible screen space") opens anyway, placed by Chrome. Found while recording the 6.0 demo.
- **Remote control** (`lib/remote.js`, the panel's remote section, `sphere-bridge.js`, `sw.js`). Three
  channels: your phone (an ntfy.sh topic: `RemoteLink` polls `<topic>/json?poll=1&since=...` every
  `remoteEvery` seconds while a panel is open, held by the lock `spider-remote-listener` so only one panel
  listens, and answers on the same topic tagged `spider`, which it never reads back as a command), the SPHERE
  website (its bridge relays a button press with `chrome.runtime.sendMessage({type: 'sphere-command'})`; the
  panel accepts it only from the bridge's own addresses) and Spider's own SPHERE page (Stop, Pause, Resume).
  Commands (`COMMANDS`): help, status, stop, pause, resume (watch, brake, control); allow, skip, pick N,
  answer words (cards); do, swarm, brain (new work). `mayRun()` decides every one against the settings:
  answering cards needs `remoteAnswers`, new work `remoteTasks`, both a PIN first (`remotePin`, or
  `remoteNoPin`, typed YES); a risky card waits for the PC unless `remoteRed` (typed YES), and skip always
  works; the SPHERE channels may only watch, brake and control unless `remoteSphereAll` (typed YES); stop
  and help never need the PIN. Wrong PINs lock remote commands after `remotePinTries` within `remotePinLock`
  minutes (stop still works). Commands older than `remoteMaxAge` seconds, past `remoteRate` a minute, or sent
  before Spider listened (unless `remoteCatchUp`) are left alone. A task from afar starts in a new tab unless
  `remoteHere`. Answers are coarse: task, card and brain details only with `phoneDetails` (your phone),
  always on Spider's own page, and on the website only with `sphereSiteDetails` (typed YES). Every command,
  done or refused, is a silk line by the new actor `REMOTE` (`STATUS from phone :: ...`, `REFUSED from
  sphere: allow :: ...`, `LOCKED for 10 minutes after 5 wrong PIN(s)`); an answer's words and the PIN never
  are. A waiting card's phone alert says how to answer it (`notify.js replyHint`). The access token
  (`phoneToken`) goes with every check, alert and answer.
- **The page spider's new moves** (`lib/crawler.js`, `lib/engine-crawl.js`): a double tap for a double-click,
  a held leg for a right-click, a stomp with the key's name for a key press, a reach for a hover, a leap
  across long distances (`pageSpiderLeap`; never longer than the longest walk), a climb up its thread before
  `goto` and `back` and a drop onto the new page, a ring that fills while Spider waits, a flinch when a step
  fails, bubbles for thinking, asking and paused (`pageSpiderBubbles`), a free spot to drop in on, a step off
  the result when the task ends (`pageSpiderAside`), a quiet-page safety net (`pageSpiderIdleMins`), the Test
  walk's count (`pageSpiderTourCount`), and each swarm worker's number on its spider. Every move is still a
  real step. Fixed on the way: the panel refused a swarm worker's page spider (its port was only kept while
  the coordinator itself crawled, which it never does); now `anyCrawling()` counts the workers.
- **A switch for every limit.** New settings with safe defaults, each asking before it loosens (one more click
  for caution, typed YES for danger): `remotePhone`, `remoteNoPin`, `remoteAnswers`, `remoteRed`, `remoteTasks`,
  `remoteHere`, `remoteCatchUp`, `remoteSphere`, `remoteSphereAll`, `localBrainRemote`, `sphereSiteDetails`
  (the SPHERE website may also show the task and next step: `siteWords()` cuts them to 120 characters and
  hides card numbers and what follows "password", "PIN" or "code"; the bridge passes them only on its own
  `sphereDetails` yes, and the website keeps them only then), plus limits that were built in: swarm sizes,
  PIN tries and lock time, how often to check, how old a command may be, how many a minute. "Careful
  (recommended)" now also puts every 6.0 switch back (a Node test loosens every protection at once and
  checks Careful leaves `loosened()` empty); "Fully autonomous" leaves who may command Spider alone and says
  so. 187 settings in 22 groups (new groups: Swarm, Remote control).
- **The Debug page relays it live** (`debug.js`): Health rows Brains, Local AI (asks it with
  `LocalChat.ready()` when it is used), Swarm and Remote control (listening, checks, commands, left alone,
  replies, last problem, LOCKED, which switches are on; the SPHERE row says when details are shared); "What
  Spider is doing" lists the brains, every swarm worker and the page spiders; live chips count each source's
  events (click one to filter the log); tips at the bottom of every tab. `SECRET_KEYS` now come from the
  registry (`secret: true`), so the PIN, topic and token never reach the Debug page or a report.
- **The owner's bay**: four new parts on the map (Spider's own brain, Swarm, Your phone, Local AI) with four
  new line kinds in the key and live status; the map grows taller with the lanes; 6.0 in the version
  history, three more "Spider says", Swarm tips.
- **Proof**: MILLENNIUM pieces AI-OWN, AI-LOCAL, AG-SWARM and RC-REMOTE (113 pieces). "Prove it on this PC"
  proves them on any PC with stand-ins the helper serves (a swarm of two done by Spider's own brain; the
  panel's remote path from Spider's SPHERE page into the ledger, and the real listener reading a local
  command topic under the shipped rules; a local AI stand-in answering in Ollama's API). Lab tests 96 to 98t
  (moves; own brain; local AI in both APIs; the swarm with badges, card turns and STOP; remote control from
  the phone, the website and the SPHERE page, the PIN lock, old commands, the ledger and the Debug page);
  test 65b checks the website details switch; test 82 the new Debug rows. Node: tests/test_brains.mjs and
  tests/test_remote.mjs (commands, PIN rules, the rules matrix, status and help words, ntfy parsing, the link
  with a fake ntfy, backoff, catch-up, website words, reply hints), and the settings test above. The website
  half is the sphere-site repository's Rev L: Spider's buttons and the details line, each shown only when
  Spider says its owner allowed them.
- Versions: Spider 6.0.0. The helper program (3.1.1) and Spider Desktop (1.2.2) did not change; the helper's
  test pages (`helper/selftest_fixtures.py`) gained the ntfy and local AI stand-ins that "Prove it" and the lab
  use, so install the helper folder from the 6.0 zip too.

## What's new in Spider 5.2: the spider you can watch on the page

The owner's ask after 5.0: see the spider really moving on the page while Spider works, walking to the
links, with a body that looks like a webcrawler running around doing things. 5.2 draws it on the page
Spider works on, and every move it makes is a real step. Nothing about what Spider may do changed.

- **What you see** (`lib/crawler.js`, injected like `dom.js`): an eight-legged spider with a glowing
  body in the colour of the work (the emblem's colours). At a task's first step it drops in on a thread;
  it sweeps a violet scan line while Spider reads, walks a curved path to the link, box or button on an
  alternating four-and-four gait (turning on the spot first for a big turn), stands beside it, and taps
  it with a front leg: Spider's click lands as the leg strikes, with a ripple. It drums on a box while
  Spider types (if your settings let Spider type a secret, the drum does not say how long it is), braces while the page scrolls, follows a
  drag, and waits beside the thing a card asks you about (yellow). Done: green, a little web, and it
  climbs away on its thread; a problem: red, a shake, and away. A silk thread ties the things Spider
  used together, tied to the page so it scrolls with them, and fades within two minutes.
- **It never wanders** (`lib/engine-crawl.js`, a new Engine brick): the engine moves it only where a step
  really happens: before a click, double or right click, hover, typing, a choice in a list and a drag
  (`crawlBefore`, then `crawlTap`), when a card asks about a thing (`approve`), and while Spider reads.
  Between steps it stands still and breathes. Its state follows `signal()`, sent only on a real change.
- **It never gets in the way:** its box (`#spider-crawler-host`) is `pointer-events: none`, `all: initial`,
  with a closed shadow root and one canvas, so clicks go through it, `elementFromPoint` never returns it,
  and the page's own document never changes while it moves. Where it stands (`standAt`): beside the
  target (above or below a wide one, beside a tall one), scored over four sides so it never stands on
  the target or on another control (`elementFromPoint` plus the control check). After a walk Spider
  measures the target again, because a page can move meanwhile. The quick page check (`dom.js`) leaves
  its box out, and its "still" window starts after the walk, not before it. It hides for the
  screenshots Spider sends to an AI (`look()`: hidden, two frames, then the shot). Every call is
  wrapped (`Tab.crawl` never throws): on a page that refuses scripts there is no spider and the task
  goes on as before.
- **Never left behind:** it holds a port (`spider-crawler`) to the panel, which keeps it only while a task
  runs. The panel closing or Spider reloading takes it away at once, and ten quiet minutes in any case;
  when the task moves to a new tab, it leaves the old one at once and carries on from the same spot.
- **What it costs:** Spider waits for a walk before a click or typing, and for a tap's strike: a walk is
  0.26 to 0.7 s at Normal, 0.11 to 0.28 s at Quick, 0.45 to 1.5 s at Slow (plus at most 0.22 s turning on
  the spot), a strike 0.07 to 0.17 s. Spider waits at most the longest walk plus 0.4 s, and STOP still
  stops at once. Measured on the lab's newsletter task at Normal: the walk to the box about 0.6 s, to
  the button about 0.45 s, and the quick page check still found the page still in about 0.47 s.
- **Six new settings** in Look and feel: `pageSpider` (on as Spider ships), `pageSpiderSpeed` (quick,
  normal, show), `pageSpiderSize` (50 to 250%), `pageSpiderLook` (living, bright, gold, ghost),
  `pageSpiderSilk` and `pageSpiderSystemCalm` (keep it still when Windows asks for less motion).
  "Less motion" keeps it from walking: it just appears where the work is. The Debug preset uses the
  slow walk. 155 settings now, in 20 groups.
- **Where you see it:** the Debug page's Health list ("Page spider", and why it is still if it is);
  the owner's bay map ("Page spider", with a live line to the panel while a task runs), a tip, the
  version history and one more "Spider says"; and Developer tools, "Test walk on the page you are
  looking at" (`engine.crawlTour`): only while Spider is idle, it visits up to four things on the screen
  and taps the air above them. Nothing is clicked, typed or written down, and STOP ends it.
- **Proof:** MILLENNIUM block `UI-CRAWL`, proved by the self-test ("Prove it on this PC": in the approve
  test every click walk is a real walk, and the spider is gone within 5 s of the task's end) and by lab
  test 95 (the newsletter task: walks to the box and the button, both real; Spider clicks only after the
  walk; the button is never covered; it stands beside it; the page check still says "still" in under a
  second; it leaves and no port is left. A vision task: hidden for every screenshot. Less motion: no
  walking. Switched off: no spider at all, and the task works the same. The test walk: the page does not
  change.) Node 64/64 (four new: walk times, the legs and gait, where it stands, and no Engine brick replacing
  another's method, which the first full lab run on 5.2 caught: the page spider's first `crawl` replaced Read site's). LEGO: `crawler.js` in
  the hands layer, `engine-crawl.js` in the engine layer, and the flow step "It does the step like a person".
  Full lab suite on 5.2: 131 run in 738 s, OK, 3 skipped (the Spider Desktop note tests need tkinter); lab
  evidence 5.2.0: 99 records (98 + UI-CRAWL), none failed, the 9 Windows-only pieces "not testable here" as
  before. Also watched end to end, outside the suite, with the real extension on the lab's pages (frames of
  the work tab): the newsletter, the widget store across two pages and the delivery address form.
- Versions: Spider 5.2.0; the helper (3.1.1) and Spider Desktop (1.2.2) did not change.

## What's new in Spider 5.1: the SPHERE website can show what Spider is doing, after your yes

The SPHERE website's Revision L ("Living Network") puts Spider on the sphere, with a beacon at the top
that can say what Spider is doing. 5.1 is the Spider half of that, and it is off as Spider ships.

- **One new setting**, `sphereSiteState` (Settings, Connected apps, "Show what Spider is doing on the SPHERE
  website"): a protection, off by default; turning it on asks for one more click. 149 settings now.
- **What the website gets, and only on a yes:** four fields, `{ state, step, route, at }`: the state word
  (`idle`, `thinking`, `research`, `browser`, `desktop`, `python`, `tools`, `waiting`, `paused`, `done`,
  `error`, `loop`), the step number (0 to 999), where the next step goes (`browser`, `windows`, `clicker`,
  `python`, `tools`, `ai`, `you`, or none) and when Spider said so. Never the task, the page, the next
  step's words or anything typed. The engine writes them to `chrome.storage.local` "sphereLive" only when
  one of the first three changes (`engine.shareSphere()`), and the panel writes `idle` when it closes.
- **The bridge never reads your settings.** `sphere-bridge.js` runs in the website's own process, so it
  gets one yes or no instead: "sphereShare", which the background (`sw.js`) keeps in step with the setting.
  On a no it sends `sharing: false` and nothing else, and the background and the panel remove "sphereLive".
  The bridge cleans the four fields again before it posts them, and posts only on that page's own origin.
- **The protocol, for the website:** `state` messages now also carry `sharing: true | false` and
  `live: {...} | null`, and a new `type: 'live'` message says when either changes. Websites that don't
  know these fields ignore them, so older SPHERE websites still link for the spin.
- **Where you see it:** the Debug page's Health list has a "SPHERE website" line, and the owner's bay map
  says which way it is set, with a button to Connected apps.
- **Tests:** lab test 65b (off as shipped; yes, then only the four fields reach the page, never the task,
  the page or anything typed; nothing new means nothing written; no takes it back and nothing more is said).
  Full lab suite on 5.1: 130 run in 616 s, OK, 3 skipped (the Spider Desktop note tests need tkinter); lab
  evidence 5.1.0: 98 records, none failed, the 9 Windows-only pieces "not testable here" as before. Node
  60/60; `make_lego.py --check` ok.
  Also checked end to end, outside the lab suite, with the real extension and the real Rev L page: off,
  yes, working in Windows step 3, waiting for you, off again, with no page errors.
- Versions: Spider 5.1.0; the helper (3.1.1) and Spider Desktop (1.2.2) did not change. Not in 5.1: the
  copy of the website in `site/` still only shares the spin; Rev L lives in the sphere-site repository.

## What's new in Spider 5.0: one place to ask, see the step, stop it and find the evidence

The owner's ask, from the Drive notes ("01 • What the owner asked for"): one place to ask, see the current
step, stop it and find evidence of the result. Every SPHERE bubble leads to a working action, a clearly
labelled setup step or an explanation of what is missing. Before a command runs, show whether it goes to the
browser, Windows or a paired Clicker. Keep pause and stop, and say why a job is waiting. And in the panel:
an owner's section with a map and key of everything, every setting explained with its own switch, developer
tools that a final version can drop, serial and fun things at the bottom, and tips that follow the tab
you are on. Nothing about what Spider may do changed: every rule, card and protection works as in 4.3.1.

- **Where a step goes, before it runs** (`brain.ROUTES`, `routeOf`; `engine.signal({ next, route })` before
  the approval; the card's `.wroute` line and the mission box's route chip): Browser, Windows, Clicker,
  Python, Tools, AI or You. `clicker_*` steps say Clicker, not Windows.
- **Why it is waiting** (`waitWhy` and `waitSetting` from the policy decision; `panel.whyWaiting`): the
  mission box names the setting that made Spider ask ("because of your setting "Ordinary steps": Ask")
  or says that Step by step is on.
- **Every step so far** (`lib/steps.js`, pure): the mission box keeps a timeline of the task. Each step is
  next, waits for you, running, done, a problem or not done; its number takes the colour of where it went.
  The finishing step closes as done; a stop closes the open step as not done. The engine's early
  `continue` paths (no such id, copy buttons off, switched off, site list, blocked, you said skip) now
  report their result line, so the timeline closes those steps too.
- **Evidence, one click away**: the mission box's Evidence button opens the silk ledger at the task's own
  lines (the last search's rows go at once, and only the newest search draws, so a long ledger never shows
  another task's lines as this one's); See it in SPHERE opens SPHERE with `#task=<tid>` selected.
- **The living emblem** (`lib/emblem.js`, Canvas 2D): Spider in the header, its body in the colour of
  what it is doing, with the word for people who cannot tell colours apart. Its legs move only while
  Spider works or waits for you (never in calm mode); in SPHERE its eyes look at the task it works on.
  MILLENNIUM's header shows it too, following the live state.
- **One look** (`theme.css`, `lib/look.js`): raw tokens on `:root`, tokens made from them on `body`, so
  the light theme (Daylight Ops, `body.light`) reaches every derived colour. Every page links `theme.css`
  first and follows the theme, the text size and calm mode, LEGO, Python and the welcome page included.
  Fonts are the ones Windows 10 has (Bahnschrift, Segoe UI, Consolas); nothing is downloaded.
- **The owner's bay** (`lib/bay.js`, `bay.css`), at the bottom of the panel, marked DEV. The panel loads
  it with a dynamic import and carries on without it, so a final version can drop the two files.
  - *Map and key*: the parts of Spider and around it (your tabs, the AIs, Boba, GitHub, the SPHERE
    website, Mission Control, the helper, Python, Windows, Spider Desktop, the Auto Clicker, your files),
    each with its state in words, refreshed every 4 seconds; the line carrying the work right now moves.
    The key covers the states, routes, MILLENNIUM colours, line kinds, badges, log icons, silk kinds and
    keys.
  - *Every setting*: all 149, from the same registry as the Settings page, with search and "only the ones
    I changed"; each shows what it does, what off means, how it ships and its key. A change is saved at
    once and written in silk (`SETTING ... (owner's bay)`). Loosening a protection still asks, the same
    rule as the Settings page: typed YES for the risky ones, and only your own click counts.
  - *Quick checks*: helper ping, ledger check, storage, debug-trail problems, loosened protections,
    the engine, the panel's memory.
  - *Developer tools*: extension facts, a storage browser (settings without secrets), tabs with their
    debugger state, a live monitor of the `spider` and `spider-debug` channels, and a CDP console that
    refuses while Spider is busy, needs your own click and writes `KEEPER DECISION DEV CDP` to silk
    (when the ledger cannot be written, it sends nothing).
  - *Serial and fun*: a serial plate made from the extension's ID, counters, the version history,
    Spider's sayings and the credits.
  - Tips under the bay follow the tab you are on (Do it, Ask AIs, Research, Read site, Boba loop, Find
    tools).
- **SPHERE**: each node shows what you can do there (a working button), the setup step it needs first,
  or what is missing (`doHere`, `doCoverage`). Buttons that need the panel ask it over the live channel
  (`prefill`, `open`, `checkais`, each answered with an ack) and say so when it is closed; the panel fills
  in the task box but never runs it. Drawing follows the theme; the task and its step pulse gold while
  Spider waits for you.
- **MILLENNIUM**: theme tokens throughout; each piece shows how many pieces it needs and how many need it;
  four-colour bars per group and overall. Picking a piece traces its whole chain (gold: what it stands on;
  blue: what stands on it; dashed where not green; the direct lines flow, except in calm; a line runs
  between the sides of the two pieces that face each other, so none loops round the board), and the drawer
  lists what blocks it (the pieces under it that are not green, failing first, nearest first) and what it
  holds up. A card under the pointer previews any piece; Escape lets go; a piece whose colour changed
  while the page was open rings once. The chain logic is pure (`lib/status.js` `chainOf`, `blockersOf`,
  `chainEdges`, `usersOf`).
- **Every setting explained**: the 12 that had no help text (theme, when to notify, the debug trail's
  level, six sizes, three AI-page timings) now say what they do, checked against the code that reads them.
  A unit test keeps it that way.
- **Eight new MILLENNIUM pieces** in a new group, "Ask, see, stop, prove (5.0)": UI-ROUTE, UI-STEPS,
  UI-WHY, UI-EVIDENCE, UI-DOHERE, UI-CHAIN, UI-BAY and UI-LOOK. "Prove it on this PC" proves them (new
  checks in the whole-task, views and Allow tests, and a new "see" test), and so do lab tests 93 and 94.
- Found and fixed on the way: `sphere.state()` threw when asked before the map was built (4.3.1 has the
  same fault); the welcome page still said 4.3 (it now reads the version from the manifest).
- Built for the HP (Windows 10, 4 GB, 1366×768): Canvas 2D only, motion only while Spider works or waits,
  calm mode stops all of it. Versions: Spider 5.0.0; the helper (3.1.1) and Spider Desktop (1.2.2) did not
  change.
- Not in 5.0: the SPHERE website (`site/`) and Spider Desktop's note keep their 4.3 look; Mission Control is
  on the map but only checked on the Debug page.

## Spider 4.3.1: the five 4.0.1 fixes, brought back

4.1, 4.2 and 4.3 were built from 4.0 (`spider/4.0-overhaul`), not from 4.0.1, so five fixes and their tests
were missing. 4.3.1 is 4.3 plus that one commit (9762377), merged by hand where 4.1 to 4.3 changed the same
lines: the note stays where you drag it; Desktop keys OFF unregisters Ctrl+Alt+Home/End; the debug trail
merges saves from the panel, Settings and Debug pages; a live Auto Clicker run always sends its window; and
"Read a site, this site only" compares URL origins (keeping 4.1's links-per-page limit). One new fix found
while merging: `debug.js` now unrefs its BroadcastChannel (as `records.js` does), because since 4.1 `ai.js`
imports it and Node tests that load the engine never exited. Versions 4.3.1, helper 3.1.1, Spider Desktop
1.2.2. The restored helper tests fail on 4.3.0 and pass here.

## What's new in Spider 4.3: no fixed waits

Owner's ask (2026-12-18): keep refining speed and accuracy, "preferably speed". First the time of each task
was measured piece by piece (new Debug-trail timings: `ai timing` with look/type/send/answer, and engine
`ready`, `think`, `settle`, `newtab`, `expect`; `BENCH_WHERE=1 python -m tests.bench_speed` prints them).
In 4.2 most of a lab task was Spider's own fixed waits, not the AI. Each change below is a setting or follows
one, on as shipped:

- **Quick page check** (`quickSettle`, `pageStillMs` 400, `loadingWaitSecs` 5; `lib/tab.js settle/netState/
  watchNet`, `lib/dom.js quiet`, `engine.settleOpts`). Each page gets one MutationObserver (in Spider's
  isolated world) that only notes the time of the last change. Before a step that can change the page,
  Spider enables the debugger's Network domain on the work tab and notes Document/XHR/Fetch requests (start
  and end times only). After the step it is done when the tab is not loading, no request the step started
  (began after the step and within 1.5 s of it, of a new document starting, or of that document finishing
  loading) is still running (up to `loadingWaitSecs`), and nothing has changed for `pageStillMs` counted from
  the step, the last change and the last such request. If the step changed nothing yet, or the network
  can't be watched, it waits at least 700 ms. The 4.2 rule (text length unchanged for 700 ms) still ends the
  wait, except while something is loading. 4.2 always waited at least ~1 s and never waited for a slow
  request: `tests` show a 3-second save read too early with the setting off and correctly with it on.
  The same switch replaces the other fixed sleeps with "check until true, at most the old time": the AI
  page's 0.8 s after the chat box appears (now: page still 0.3 s, or the page has been used for 1.5 s),
  0.4 s after typing a prompt (now: the box holds its start and its end), 0.5 s between send checks (now
  0.15 s), 0.25 s for a new tab after every step (now only after steps that can open one and did not
  already wait), 0.15/0.2 s around typing and clicks. A task's start page loads while the AI page opens.
- **Finish in the same reply as the plan** (`planDone`; `brain.planRules/parseSteps({finish})`,
  `engine-replay.plannedFinish`): a plan may end with `done` plus `expect`. Spider accepts it only if every
  planned step worked (`nextPlanned`), the page shows `expect` (looked for up to ~2 s), and every data token
  (`dataTokens`: emails, links, amounts, numbers) of the summary is on the page or in the task; otherwise the
  plan stops (`PLAN STOPPED before step N :: why`) and the AI reads the page. Silk: `PLAN FINISH page shows
  "..."`. Saves one AI round trip on most tasks.
- **The AI's page only when needed**: with `replay` and `replayFinish` on, a task that has an exact learned
  recipe starts without opening the AI; the AI opens the first time the replay needs it.
- **Accuracy**: a `done` the AI marks `"failed":true` shows "Could not be done", counts as a failed use of
  any skill it replayed, and is never learned (the 4.2 known defect: a failed run overwrote the good recipe).
  The desktop note shows "waiting" when a card is up even within 6 s of a STOP (Spider Desktop 1.2.1).
- `noStartSecs` default 90 -> 30 for new set-ups ("started" includes the site's busy sign); existing
  settings keep their value.
- Lab bench (3 runs each, all runs worked, checked on the page; `tests/bench_results.json`). The lab's test
  AI starts at once and writes a word every 40 ms; "real-like" makes it wait 2 s before the first word and
  write a word every 20 ms (`BENCH_AI=2000,20`), closer to a free AI website:

  | Task | 4.2 lab | 4.3 lab | 4.2 real-like | 4.3 real-like |
  |---|---|---|---|---|
  | Newsletter sign-up | 7.9 s, 2 AI | 2.7 s, 1 AI | 11.8 s, 2 AI | 4.2 s, 1 AI |
  | Four-box address form | 10.9 s, 2 AI | 3.6 s, 1 AI | 13.9 s, 2 AI | 4.8 s, 1 AI |
  | Price on a third page | 10.6 s, 3 AI | 3.3 s, 3 AI | 16.7 s, 3 AI | 9.1 s, 3 AI |
  | The form again (learned) | 5.5 s, 0 AI | 0.9 s, 0 AI | 5.5 s, 0 AI | 0.9 s, 0 AI |

  Medians of 3 runs (the learned row: of the replays). One 4.3 real-like price run took 19.4 s: 10 s passed before
  its first look at the page (not seen again in 9 more runs; cause not found). With `quickSettle`, `planDone` and
  `replayFinish` off, 4.3 real-like takes 10.0, 12.1 and 13.9 s for the first three tasks (one AI wait more for
  the first two) and 8.5 s with one AI wait for the learned form; 4.2's quick-finish part stays on.

## What's new in Spider 4.2: faster, and it checks its own work

Owner's ask (2026-12-17): recognize and perform tasks faster without losing accuracy. Four changes, each a
setting, on as shipped:

- **Quick finish** (`quickFinish`; `lib/ai.js send`, `brain.isCompleteReply`): the AI's answer is taken as
  soon as it ends with a whole JSON step and the site's "still writing" sign is gone (300 ms of no change;
  1.5 s where the site has no trustworthy busy sign), polling every 250 ms once the answer starts. Before:
  the answer had to sit still for `stableMs` (3 s as shipped, 8 s without a busy sign). Silk marks such
  answers `GOT ... quick`.
- **Plans** (`batchSteps`, default 6; `brain.parseSteps/planRules`, `engine.planItem/nextPlanned`): the AI may
  reply `{"steps":[...]}`. Steps after the first must be page steps; `goto`/`back` end a plan; `done`,
  `ask_user`, Python, apps and the desktop always come alone. Each planned step's control is recorded by
  role+label(+stable ids) from the page the AI saw and found again with `resolveControl` before it runs
  (never by number); the plan stops on a failed step, an unmet expectation, a URL change or a control that
  is gone or ambiguous, and the AI hears what happened to each step. Every step still goes through the
  normal approval rules.
- **Expectations** (`expectCheck`; `engine.pageShows`, `dom.hasText`): a step's `"expect"` text is looked for
  in the page text and form values for up to ~2 s; `EXPECTED NOT SEEN` goes to the AI, stops a plan, and
  stops a replay (the page no longer matches last time).
- **Finishing a replay without the AI** (`replayFinish`; `engine-replay.finishMarksFrom/localFinish`,
  `skills.learn finish`): when a task is learned, the lines that appeared after its last step are saved as
  proof. An exact replay (never a guessed one) finishes with last time's answer only if it ends on the same
  page, every proof line is on the page, and every number, amount, address and link in the old answer is on
  the page or in the task; otherwise the AI reads the page as before.
- Also: `applyPatch` applies old aliases (`autoAllow`) before named settings, so a setting named in the same
  change wins; the lab has a four-box form (`/address`, `?fail=1` breaks saving) and a page whose second
  button disappears (`/shifty`); `tests/bench_speed.py` measures time, AI waits and real success.
- Lab bench (shipped timings, 3 runs each, the lab's test AI answers in about 1 s; `tests/bench_results.json`):
  newsletter 19.3 s / 3 AI waits -> 8.0 s / 2; four-box form 37.0 s / 6 -> 10.9 s / 2; three-page price
  lookup 20.3 s / 3 -> 10.6 s / 3; the same form again (learned) 10.6 s / 1 -> 5.5 s / 0. Every run worked,
  checked on the page. With the four settings off the times match 4.1 again (19.4 / 36.9 / 20.3 / 10.6 s).

## What's new in Spider 4.1: every check has a switch too

The owner's rule, applied all the way: *no restriction without a setting, and no setting set silently.*

- **Security checks** (`lib/settings.js`, group `security`): the seven checks 4.0 kept "always on" are
  settings, on as shipped, off with a typed YES: `realClicksOnly` (`lib/dom.js` opens the card's shadow
  root and counts script clicks; silk records `PAGE DECISION ... pressed by a script on the page`),
  `helperExtraIds` (`spider_helper.py set_extra_ids` / op `helper.allow` rewrites the native-messaging
  `allowed_origins`, keeping Spider's own ID; Edge and Chrome have no wildcard, so each ID is named),
  `noteNeedsKey` (`spider_desktop.py handshake_server/handshake_client need_key`), `noteOwnerOnly`
  (`App.owner_from_link`; the helper now passes `owner` messages and the note decides),
  `scriptFingerprint` (the engine stops sending the approved script's sha), `updatesInFolder`
  (`apply_update(inside_only=...)`), `ledgerCheck` (`Silk.setCheckRule`, `verify({force})`,
  `_loadUnchecked`); plus `confirmLoosening` for the Settings page's own confirm box.
- **Fully autonomous preset** (`PRESETS[0]`, `featured`): every `approve*` = auto, secrets typed, agree
  notices clicked, unanswered messages resent, tamper rule off, own pages on, every security check off,
  500 steps, 10,000 loop tasks. Leaves alone (and says so): page instructions, secret hiding, site lists,
  robots.txt, the Clicker's window checks, the helper's extension list. `tests/test_settings.mjs` checks
  that `policy.decide` returns `run` for every kind under it and that Careful undoes it.
- **Hidden limits swept out**: 27 numbers that were in the code are settings now (group `sizes`, plus
  `waitMaxSecs`, `stuckSecs`, `pageLoadSecs`, `fetchSecs`, `updateBackups`), and so are the rules the AI was
  told without a setting: `guessSensitive`, `guessStopWhenWrong`, `pyInstall`, `secretsWhere`,
  `dismissNotices`, `loopHumanQuestions`, `clickerAnyKey`, `clickerSameProgram`, `updateKeepSetup`,
  `updateAnyVersion`. The panel's own boxes no longer cap loop runs at 100 or crawl pages at 200; every
  clamp reads its maximum from the registry. Setting maximums went up (loop tasks 1,000,000; crawl pages
  100,000; Python runs up to a week).
- **"Keep working" means it**: with `tamperLock: off`, a ledger the browser can't write any more no longer
  stops Spider; those steps are counted as not written down, and the status line says so.
- What is a fact rather than a rule is listed on the Settings page (`HOW_IT_WORKS`); `ALWAYS_ON` is empty.
  `NOT_BUILT` keeps one line by the builder's choice: solving CAPTCHAs.
- Versions: Spider 4.1.0, helper 3.1.0, Spider Desktop 1.2.0. 140 settings in 20 groups.

## What's new in Spider 4.0: every setting and limit, with a switch

The owner's rule for 4.0: *nothing is set silently, nothing is hidden, nothing is locked.*

| Part | File | What it does |
|---|---|---|
| Settings registry | `lib/settings.js` | All 95 settings in one list: group, plain words, type, range, safe default, kind (protection / limit / choice), risk of each value, what loosening it means. Validation, presets, export/import, migration from 3.x (`autoAllow` became `approveOrdinary`/`approvePlans` = countdown; `lastVersion` moved to `spiderMeta`). Pure module, loaded by Node tests. |
| Policy | `lib/policy.js` | `categorize(action, el)` sorts a step into one kind: read, ordinary, send, money, delete, agree, keys, python, apps, desktop, clickerLive, clickerDry, secret. `decide(kind, settings, {trusted})` returns run / ask (with countdown, with or without Trust) / refuse, from the owner's settings only. `siteAllowed`, `pageInstructionsOk`, `abilityOff`. Under the shipped defaults it decides exactly like 3.1 (`tests/test_settings.mjs` checks 36 cases against `brain.classify`). |
| Settings page | `settings.html/js/css` | Built from the registry: every setting has a row and a control. Loosening asks (`confirmFor`: one click for "take care", typed YES for "risky", real clicks only); going back to safe never asks. Presets show a diff before applying. History from silk. Export/import. |
| Settings store | `lib/settings-store.js` | How the Settings and Debug pages change settings: validate, save, write `KEEPER DECISION SETTING key: old -> new (where)` in silk. The panel follows through `chrome.storage.onChanged` (it ignores its own writes). |
| Debug trail | `lib/debug.js` | `debug(source, what, data, level)`: a ring buffer (Settings: events kept), live on a BroadcastChannel, saved to storage. Only kinds, counts, timings, ids: never page text, typed text or AI answers. Levels follow "How much the Debug page records". Helper calls are traced when "Record every message to the helper" is on. |
| Debug page | `debug.html/js/css` | Health checks in words; live log with filters; what Spider is doing (asks the panel over the debug channel); quick modes; page tools (what the AI sees, selector tester; only while idle); ledger, unanswered AI messages; storage (delete = typed YES); report. |

Engine changes: every approval goes through `policy.decide`; each card says which setting made it ask;
practice mode (`PRACTICE not carried out` in silk), step by step, pause between steps, site Never/Only
lists (a blocked page is never read or sent to the AI), ability switches (not offered in the prompt,
refused with `NOT DONE` if asked), secrets typing (masked as `••••••` everywhere unless the owner turns
that off too), page-size limits, copy buttons, agreeing notices, resending unanswered messages, Boba loop
limits and questions, crawl depth/scope/robots/delay. The prompt's rules follow the settings, so the AI is
never told something that is not true on this PC. "Prove it on this PC" runs under the shipped rules
whatever the owner's settings are.

Helper 3.0.0: an update never overwrites this PC's own helper files (`MACHINE_FILES`: the launcher and the
native-messaging manifest, made by install and no longer shipped); Python timeout up to 24 h and output size from Settings; Auto Clicker rows, hold/delay and
run length from Settings; "replace preset" and "stop if the window changes" switches; `config` messages to
Spider Desktop. Spider Desktop 1.1.0: corner, opacity, on top, greeting and desktop keys from Settings,
kept in `SpiderWorkspace\desktop\note_settings.json`.

Merged into 4.0 (they were separate branches): `spider/adaptive-vision-controls` (Auto Clicker link,
task-vision foundation), `spider/semantic-controls-hp` (semantic targets, HP presets),
`repair/silk-storage-lifecycle-2026-11-29` (silk fails closed on storage loss).

What is not built is listed on the Settings page itself (`NOT_BUILT` in `lib/settings.js`). In 4.0 a
list of checks with no switch sat next to it; 4.1 turned every one of them into a setting.

## What's new in Spider 3.0 (rebuilt & perfected from 2.6.1)

- **Unified Caveman Focus UI + Dark/Light Theme** (`panel.html`, `panel.css`, `panel.js`, `welcome.*`):
  The Spider side panel and welcome page now share the same sleek deep-navy / electric-blue / violet / gold visual language as SPHERE, MILLENNIUM, LEGO and Workbench, with a 1-click Dark/Light theme toggle persisted in settings.
- **In-Panel Silk Ledger Inspector** (`panel.html`, `panel.js`, `lib/silk.js`):
  Click **Silk** in the footer to search, filter by entry kind (`INTENT`, `DECISION`, `RESULT`, `NOTE`, `SYSTEM`), inspect entry hashes, re-verify the chain in the browser, or cross-verify byte-for-byte with Python. Silk writes are now serialized with `navigator.locks` (`spider-silk`) for zero-collision multi-window safety while preserving 100% O.S.S. M0 byte-compatibility.
- **Open Shadow DOM Piercing & Slider Values** (`lib/dom.js`):
  `queryDeep()` recursively inspects open Shadow DOM roots so modern Web Component apps (YouTube, GitHub, Reddit, Gemini, Salesforce) are visible and clickable. Range sliders (`input[type=range]`, `[role=slider]`) now report their current values and bounds (`value="12" (1..120)`). `data-spider-self` stripping now uses `replaceAll` semantics so repeated self-state text never leaks.
- **Keyboard Combos, Hover, Double-Click & Right-Click** (`lib/tab.js`, `lib/brain.js`, `lib/engine.js`):
  Full CDP modifier chords (`Ctrl+A`, `Shift+Tab`, `Alt+Left`, `Ctrl+Enter`, `F1`-`F12`) plus `hover` (read-only), `double_click`, and `right_click` with full risk classification.
- **Tolerant JSON Action Auto-Repair & Stemmed Cross-Check** (`lib/brain.js`):
  `repairJson()` automatically rescues trailing commas and raw unescaped newlines inside string literals (common when an AI writes multi-line Python `code`), preventing wasted retry turns. `crosscheck()` now uses light suffix stemming for sharper multi-AI agreement detection.
- **Rock-Solid AI Sending** (`lib/ai.js`, `adapters.json`):
  Polls briefly (up to 2.5 s) for modern React/ProseMirror Send buttons to unlock after typing, adds `Ctrl+Enter` to the safe retry ladder (only while prompt text is still in the box), and refreshes 2026 selectors across all 8 AI adapters.
- **Upgraded On-Page Approval Card** (`lib/dom.js`, `lib/engine.js`):
  High-contrast Caveman Focus dark glassmorphic card in a closed shadow root with `Trust task`, countdown progress bar, and trusted `Escape`-to-stop support.
- **60fps SPHERE 3D & SPHERE Website** (`sphere.js`, `site/site.js`):
  Smooth 60fps delta-time rendering, subtle deep-space starfield (hidden in Calm mode), glowing live data-flow pulses along active task edges, and a live spin-target progress bar on both SPHERE and the synced website.
- **Recent Task History & Ergonomics** (`panel.js`, `lib/records.js`):
  Last 4 tasks for the active mode appear as 1-click recall pills under the task box; Copy buttons show `"Copied ✓"` feedback; `Escape` closes any open sheet; Settings AI ordering bug fixed (`↑` and `↓` buttons work in any order).
- **Bugs Fixed from 2.6.1**:
  - `skills.js`: fixed `stepWords()` (`a.option` for `select`, `a.direction` for `scroll`), added `drag`/`double_click`/`right_click` to `REPLAYABLE`, fixed `installBundled()` fingerprint to include `category` and `uses`.
  - `lego.js`: fixed hardcoded `72 capability bricks` text to dynamically read `D.blocks.length`.
  - `helper/spider_helper.py` & `helper/winui.py`: fixed thread-safety locking & unbounded token/stopped memory growth in `Workbench`, cleaned up `spider-form-*.ps1` temp files on stop/init, bumped helper to `2.0.0`.
  - `tests/test_helper.py`: fixed unclosed pipe `ResourceWarning` under Python 3.15; added fast Node ESM unit test suite (`tests/test_js_units.mjs`).

## Why an extension

Since Chrome 136, a browser started with `--remote-debugging-port` refuses to use your
everyday profile. That forced Spider 1 into a separate, empty profile with separate logins:
that was the "login wall". Spider 2 runs *inside* your browser as an extension, so it sees
exactly what you see, with your logins.

## How it works

| Part | File | What it does |
|---|---|---|
| Panel | `extension/panel.*` | Side panel UI: tasks, Allow/Skip/Stop cards, log, results, settings. The engine runs here, so closing the panel stops everything. |
| Engine | `lib/engine.js` | **Do it** loop: look at the page, ask the brain AI for ONE JSON action, ask you, act, write silk. Also **Ask AIs**, **Research**, **Read a site**, **Check AIs**. |
| Eyes and fingers | `lib/dom.js` | Injected into the page's *isolated world*, so the page's scripts can't touch it. Builds the numbered element list, highlights the target, and draws the approval card in a closed shadow root. Buttons only accept `isTrusted` clicks, so a page can't approve for you. |
| Hands | `lib/tab.js` | `chrome.debugger` for real, trusted mouse clicks and typing (`Input.dispatchMouseEvent`, `Input.insertText`). |
| Brain | `lib/ai.js` + `adapters.json` | Drives your logged-in ChatGPT, Claude, Gemini, Copilot, Perplexity, DeepSeek, Grok or Mistral tab. Every message is logged before it's sent and is never resent blindly. Only a *new* answer counts. If the answer selector stops matching, Spider falls back to reading the page text. |
| Thinking, cheaply | `lib/brain.js` | Prompts, tolerant JSON-action parsing, risk rules, BM25 passage ranking, and a multi-AI cross-check. Plain math, no model download. |
| Silk | `lib/silk.js` | A hash-chained ledger in IndexedDB, **byte-compatible with the Python O.S.S. M0 silk**. It fails closed if the chain is broken. |

| Helper | `helper/spider_helper.py` | A stdlib-only Python program the browser starts through **native messaging** (`com.cavemanfocus.spider`). The Python workbench, requirements checks, an independent silk verifier, Windows desktop control (ctypes), and the self-test pages. `install_helper.bat` sets it up (manifest + `HKCU\Software\{Microsoft\Edge,Google\Chrome}\NativeMessagingHosts`, the extension ID from the folder path hash plus the browser's own preference files). |
| Records | `lib/records.js` | Tool records, evidence, the task in progress (for resume), AI-check results, and live events on a `BroadcastChannel`. Silk stays the authoritative ledger. |
| MILLENNIUM | `lib/blocks.js`, `lib/status.js`, `millennium.*` | 54 capability pieces with sources and dependencies. Colours come only from evidence, separately for each environment. |
| SPHERE | `lib/graph.js`, `sphere.*` | A 3-D map built from silk, tool records, the helper's scripts and runs, and evidence. Every node opens its record, and the glow follows live engine state. |
| SPHERE spin and website | `lib/spin.js`, `sphere-bridge.js`, `site/` | One spin record (`chrome.storage.local` "sphereSpin") shared by every SPHERE tab and the SPHERE website; the turn count comes from the clock, so every view counts the same. `sphere-bridge.js` is a content script that only wakes on a page with `<meta name="spider-sphere-site">` and passes that record; since 5.1 it also says whether the website may see what Spider is doing ("sphereShare", off as shipped) and, only on a yes, four coarse fields ("sphereLive": state, step, route, time). It never reads your settings. |
| Spider Desktop | `helper/spider_desktop.py`, `lib/desktop.js` | The note on your screen and the little spider: you and Spider write to each other, with verified status lights and STOP. Its own program (tkinter), linked to the helper by a local pipe with a key handshake. See 3.1 below. |
| Self-test | `lib/selftest.js` | "Prove it on this PC": 42 checks of the real code against helper-served pages, with independent checks (the page reports the click, Python re-verifies silk, the test window reports the keys). |

## 3.1: Spider on your desktop (ported from 2.7 onto 3.0)

```
 ┌─────────────────────────── Edge / Chrome ───────────────────────────┐
 │ SPIDER BROWSER EXTENSION  panel.html: engine, Allow/Skip/STOP cards  │
 │  ├─ SPIDER BRAIN   your logged-in ChatGPT / Claude / Gemini tab      │
 │  └─ silk ledger    IndexedDB, hash-chained (the shared record)       │
 └──────────────┬───────────────────────────────────────────────────────┘
                │ Chrome native messaging: stdin/stdout, only this
                │ extension's ID may start or talk to the helper
 ┌──────────────▼──────────────────────────── Windows ─────────────────┐
 │ SPIDER WINDOWS CONTROLLER = the helper (spider_helper.py)            │
 │   Python runs, files, windows, mouse, keys, UI Automation, shots, OCR│
 └──────────────┬───────────────────────────────────────────────────────┘
                │ named pipe \\.\pipe\spider-desktop-<id>: your account only,
                │ both sides prove the key (HMAC), JSON only, no network
 ┌──────────────▼───────────────────────────────────────────────────────┐
 │ SPIDER VISUAL DESKTOP = Spider Desktop (spider_desktop.py)            │
 │   the spider, the note, your message box, status lights, STOP,        │
 │   Ctrl+Alt+Home / Ctrl+Alt+End; its own ledger (desktop_silk.txt)     │
 └──────────────────────────────────────────────────────────────────────┘
```

**Why this bridge.** A Chrome extension cannot touch Windows by itself. The two usual bridges:
- *Native messaging* (what Spider already uses): Chrome starts the helper and only Spider's extension ID
  may talk to it; no port is opened. Its limit: the helper lives only while the Spider panel holds the
  connection, so it can't be the thing that stays on your screen.
- *A localhost web server*: any web page in any browser can send requests to 127.0.0.1, so it needs
  tokens, origin checks and DNS-rebinding defences, and it is a port every program on the PC can try.
So Spider Desktop is its own small program (it stays when the panel closes), and the helper links to it
over a named pipe, which Windows opens only to your account, after an HMAC challenge in both directions
with a key in `SpiderWorkspace\desktop\desktop.key`. Messages are JSON (`send_bytes`), never pickle.

**Rules it keeps.**
- Only what you type into the note's own box and send is a message from you (`KEEPER` in both ledgers).
  The helper refuses to pass anything to the note except `status reply ack note stopped show hide`
  (`DESK_TO_NOTE`), so neither the browser side nor a web page can type as you.
- The note runs no programs and no commands. Clicks, typing, programs and Python stay in the helper,
  and each still asks you in the Spider panel.
- Status lines say Connected only on real traffic: the helper link after its key handshake, the browser
  while its heartbeat (every 5 s and on every change) is under 15 s old. When the panel closes, the
  helper says goodbye and the note shows Not connected at once.
- STOP (button, spider menu, Ctrl+Alt+End) stops Python runs in the helper at once, then Spider in the
  browser; the note says Stopped only when the browser confirms.
- "Spider's brain" questions run `askFromDesktop`: the Ask AIs path with one AI at a time (your brain,
  then the next if it can't answer), reserving the engine like any task, logged in silk.
- Its greeting says HP only when Windows' BIOS record says HP (`where_words`).
- Light: tkinter only, no service; idle it waits on the pipe and a 1-second timer.

**What exists, and what is proven where** (lab = this Linux test machine; HP = your PC)

| Capability | In the code | Lab | HP |
|---|---|---|---|
| Web pages: read, click, type, keys, scroll, drag, new tabs | extension | yes (tests 01-70) | used; Prove it not passed yet |
| Talk to your web AIs, failover | `lib/ai.js` | yes (test AIs) | used (ChatGPT, Claude, Gemini) |
| Python scripts you approve, files in SpiderWorkspace | helper `Workbench` | yes | not yet: helper set up for another copy |
| Windows: list/focus windows, mouse, keys, open programs, window text | helper `Desktop` (ctypes) | no: Windows only | not yet (Prove it's desktop test) |
| Windows: control lists and use, screenshots, OCR | `helper/winui.py` (PowerShell) | no: Windows only | not yet |
| Spider Desktop: note, your messages, local reply, both ledgers | 3.1 | yes: real keystrokes into the real window (test 71) | not yet: PART 7 |
| Desktop question to the brain, answer on the note | 3.1 | yes (test AI) | not yet |
| STOP from the desktop; panel closed shows Not connected | 3.1 | yes (test 71) | not yet |
| Ctrl+Alt+Home / Ctrl+Alt+End anywhere | 3.1, Windows only | no: Windows only | not yet |
| Tasks typed on the note; Allow/Skip/Stop and questions answered on the note (matched by card id) | 3.1 | yes (test 72) | not yet |
| System-tray icon | no (the floating spider and its right-click menu instead) | - | - |
| Pause / Resume a running task (holds at the next safe point; panel and note) | 3.1 | yes (test 72) | not yet |

## 2.6.1: SPHERE spins, Spider works its own pages, sends that stick

From a screen recording where Spider could not spin SPHERE (it never got past step 1):

- **Spider can work SPHERE and LEGO.** Chrome never lets an extension script its own pages, so
  `Tab.dom` falls back to the debugger (`Runtime.evaluate` of the same `spiderDom` code) on
  `sphere.html` and `lego.html` only (`SPIDER_PAGES` in `lib/util.js`). The panel, MILLENNIUM (your
  own accept boxes), the Python workbench (runs code) and the welcome page stay off limits.
  `goto` and start pages accept `sphere.html`, `lego.html` or a `chrome-extension://<any id>/sphere.html`
  address; other extension pages get a clear FAILED.
- **The right tab.** `workTab(task)` in `panel.js` takes the page the task names (an address, or SPHERE),
  in any window; else the tab you are looking at if Spider can work there; else the website tab you
  used last; never the brain window or the brain tab. Before, any non-website tab was skipped, so a
  task started on SPHERE went to the last website tab: a Claude chat, in the recording.
- **SPHERE Spin card** (`sphere.html`, `sphere.js`, `lib/spin.js`): Spin, Stop, direction, speed in
  turns a minute, and a number of turns. While it spins, the spin decides the turn and choosing a
  thing only tilts. It spins even in Calm (you asked for it). `window.sphere.spin({turns, rpm})`,
  `stopSpin()`, `spinState()`.
- **SPHERE website** (`site/`): the same Spin card on a plain web page, sharing the spin with
  Spider through `sphere-bridge.js` (manifest `content_scripts`: localhost and 127.0.0.1; add your
  own address there). Newest change wins on both sides (`at`), so updates never echo back and forth.
  `site/spin.js` must stay a byte-for-byte copy of `extension/lib/spin.js` (test 69 checks).
- **Spider never reads itself.** Parts of its own pages marked `data-spider-self` (SPHERE's
  "Spider now" card and the silk strip) are left out of what Spider reads. Without it, Spider on
  SPHERE sent the AI its own previous step ("Next: Type 3 into [14]...") as page content.
- **drag** action: `{"action":"drag","id":5,"dx":300,"dy":0}` or `"to":8`. Real mouse press,
  16 moves, release (`Tab.drag`). Asks like a click; risky when the thing or the drop target
  says send, delete, buy... Canvases of 80x80 px or more and `draggable` elements are listed.
- **Sends that did not go** (`lib/ai.js`): after 8 s with the text still in the box, Spider closes
  a HARMLESS notice ("Got it", "Not now"...), tries a real mouse click on Send, then Enter with the
  cursor at the end. Only while the text is still in the box, so nothing goes twice. An AGREEING
  notice ("I acknowledge", "Accept"...) is never clicked: `NEEDS_YOU` and a "Send again" card. The
  UNSENT silk line says why (greyed-out button, something covering it, a pop-up, focus).
- **Waits** (`lib/ai.js`): a "busy" sign that was already showing before Spider sent is ignored
  (then 8 s of unchanged text means done); a busy sign that never clears ends the wait after 45 s
  of unchanged text; no sign of an answer at all ends it after 90 s (`NO_START_MS`).
- A work tab that closes mid-task is opened again once, on the last page (silk: `TAB REOPENED`).
- The "Thinking (...)" badge follows a brain switch. The final mission state is sent before the
  engine says it is free (test 41 caught the gap).
- Tests 63-70 (fixtures: planner rules for SPHERE, chat pages `picky`, `notice`, `sticky`, and the
  website served at `/sphere-site/`). The updater now also installs `site/`.

## 2.6: Lego

- **LEGO view** (`lego.html`, `lego.js`, `lego.css`). Spider shown as three kinds of bricks:
  - code bricks: the 44 files in 9 layers, each with its job, size, what it imports and what imports it;
  - capability bricks: the 73 MILLENNIUM blocks, drawn as walls by dependency depth, with proof dots;
  - skill bricks: grouped skills, with what each snaps onto.
  It also traces one task through 12 steps, each naming its bricks and files. A brick card shows
  "snaps onto", "holds up", the files and the proof. "Find a brick" lights up matches, and a
  standalone copy (data baked in) works on a phone.
- **Made from the code:** `tools/make_lego.py` reads file headers, imports and `blocks.js` and writes
  `lib/lego-data.js` and `LEGO-MANUAL.md`. `--check` fails if they are stale (test 62 runs it).
  `--html FILE` writes the standalone copy. The lab results file is listed as data, without a line
  count, and the data file counts its own lines, so the map is stable.
- **Skills snap together:** `uses:` in SKILL.md is stored as `rec.uses` and written back. `use_skill`
  tells the AI "BUILDS ON THESE SKILLS ...", and the Skills sheet shows "snaps onto". The starter pack
  has 10 links (pack 2.6.0).
- **The engine split into bricks:** `engine.js` keeps the task loop (core, 729 lines). Four bricks snap
  onto the class with `Object.assign(Engine.prototype, ...)`:
  - `engine-replay.js`: recipes, guessing, learning
  - `engine-actions.js`: Python, tools, skills, desktop
  - `engine-loop.js`: the Boba loop
  - `engine-research.js`: Ask AIs, Research, Read a site, Check AIs
  The methods moved word for word. A check confirmed all 69 methods are present and identical, and
  every name each brick uses is imported. The capability bricks point at the new files.
- New capability brick UI-LEGO (73). "Prove it" checks it.

## 2.5.1: organized and merged

- The starter pack has 16 skills in four groups (`category:` in each SKILL.md): AIs & tools, Money,
  Build & grow, Spider itself. Overlapping 2.5.0 skills were merged (connect-ais-and-tools,
  compare-offers, brokerage-account, trading-with-ai, pain-points-to-product). `index.json`
  "retired" removes the old ones on update, unless you edited them; edited ones stay, as yours.
- SKILL.md reading handles real-world files: an empty `---` pair with the fields after it,
  folded/literal YAML blocks, quoted values, nested `metadata:` and lists, a BOM, Windows line ends.
- Matching: light stemming on both sides (monetized, monetization). The AI also sees every
  non-learned skill name, grouped, so it can `use_skill` one that no word of the task matched.
  38 sample phrasings: 36 matched by score, all 38 reachable. `use_skill` returns up to 6,000 characters.
- `learn_skill` with no link on a GitHub repo page adds every skill in that repo.
- Skills sheet: grouped and folded, searchable, stage chips, a guess scoreboard with a bar, and
  small toasts when Spider learns a skill or takes or misses a guess.

## 2.5: starter skills, whole-repo skills, guessing that learns

- **Starter skills** (`extension/skills/<name>/SKILL.md`, `index.json`). 22 skills written from the
  user's 20 screenshots: AI and tool connections (shared memory, MCP in coding tools, AG-UI), money
  (broker switch bonus, opening an account, AI trading with tastytrade's MCP, research before buying,
  business banking, savings by volume, sweepstakes), building (founder team, YouTube in 90 days, niche
  directory site, workflow automation, pain points, biggest flaw, bug-fix loop), and Spider itself
  (good guesses, installing skills). `installBundled` adds each one once. A newer pack replaces only
  starter skills you never edited (FNV fingerprint of the stored text). Deleted ones stay deleted
  (`skillsRemoved`). Their folder copies are matched by folder name, so folder sync never duplicates them.
- **Only skills that fit.** The brain is offered a skill only when its BM25 score is at least 5.5 and
  at least 45% of the best match, so unrelated skills stay out of the first message.
- **A whole repo at once** (`repoSkills`, `addRepo`). A GitHub repo or folder link goes through the git
  trees API. Every `SKILL.md` (up to 40) is added, with the .py/.md/.json/.txt/.csv files next to each
  (12 files and 200 KB per file at most) saved into its skill folder. Works from the Skills box and
  from the brain's `learn_skill`. For example https://github.com/Jakeschincariol/founder-skill (11 skills,
  4 with Python tools).
- **Guessing, with a score** (`lib/guess.js`). Four kinds:
  - `recipe`: no exact recipe, but a learned task on the same site differs by at most 4 words (word
    alignment, 70% shared). Its steps are replayed with the words swapped in typed text, choices,
    URLs and target labels (capitals and separators kept).
  - `control`: a saved target was renamed. The closest control of the same role is used if it is
    clearly the closest (similarity of at least 0.6 and 0.2 ahead of the runner-up).
  - `ai-step` and `ai-answer`: the AI marks guesses with `"guess"` and `"sure"`. A guessed answer
    shows Right / Wrong on the result card.
  Each guess is settled by what happened next, or by you (your verdict wins), and written to silk as
  `GUESS ...` lines. When 2 or more of the last 6 guesses of one kind on one site were wrong and fewer
  than half were right (last 30 days), Spider stops guessing that kind there. The brain's first message
  includes the guessing rules and a line on how guessing has gone. A setting in Skills turns guessing off.
- **One change at a time.** Skill and guess writes go through `navigator.locks`, so a task and a click
  can't overwrite each other.
- **Fixes from the 2.4 full run:** the AI is told when you skip a replayed step, or when a step that
  was never carried out ends a replay. Folder sync no longer duplicates learned skills. Desktop
  press/fill sends one base64 JSON argument to PowerShell, so empty names and quotes survive. OCR
  skips the DPI compile.
- New MILLENNIUM blocks SKL-PACK, SKL-REPO and SKL-GUESS (72 blocks). "Prove it on this PC" checks all
  three: the starter skills, a repo install from a GitHub stand-in, and a red-widget guess that is
  scored right.

## 2.4: self-learning skills, vision, desktop controls, schedules

- **Skills** (`lib/skills.js`). A skill is a SKILL.md (name, description, instructions; the format
  Claude and Agent Skills use), sometimes with a replay recipe and files. Skills can arrive while Spider
  runs: pasted, linked (GitHub blob/tree/repo links are turned into raw SKILL.md addresses), found on a
  page (`learn_skill`), written by the brain (`save_skill`), or dropped as a folder into
  `SpiderWorkspace/skills`. Folders are synced on startup and on demand, and Spider's own skills are
  mirrored there as plain files. Spider offers the brain the skills that fit each task (BM25).
  `use_skill` returns the full instructions, and a skill's `.py` files run through the normal Python gate.
- **Learning by doing.** Each task that ends DONE records the replayable steps that worked. Each step
  keeps its target as role + label + nth (never a raw id), plus the page before and after. These
  become a learned skill. Running the same task again on the same site replays those steps in the
  normal agent loop: approvals, silk and verification are unchanged. Every step must find the same
  control on the same page and land on the same page as last time. If a step doesn't fit, the brain
  takes over with the replayed steps as context, and the skill is rewritten from the run that worked.
  The brain is asked only to read the result: in the lab, 1 AI message instead of 3.
- **Vision.** `look` draws numbered boxes over the listed controls (in a closed shadow root) and takes
  a CDP screenshot. It attaches the picture to the next brain message through the page's own upload box
  (`DOM.setFileInputFiles`, using a file the helper saves) or, failing that, as a synthetic paste.
  `desktop_look` does the same with a helper screenshot (GDI, PNG encoded in plain Python).
- **Desktop controls** (`helper/winui.py`, Windows): `desktop_controls` lists a window's UI Automation
  tree (Windows PowerShell 5.1 + `UIAutomationClient`), numbered like web controls. `desktop_use`
  presses (Invoke/Toggle/Select/Expand) or fills (ValuePattern) by number, falling back to a real
  click or real typing. `desktop_read` runs Windows' own OCR (`Windows.Media.Ocr` via WinRT). Password
  controls are never read or filled.
- **Running by itself.** Schedules (`lib/schedule.js`) are kept in storage and armed as `chrome.alarms`
  by the service worker. A due job goes to an open panel, or opens Spider's window
  (`panel.html?run=S-001`); Web Locks plus a due counter make sure only one panel runs it. Kinds:
  task, Boba loop, and page watch (line diff of the lines containing your words). Notifications go
  through `chrome.notifications`, with optional phone alerts to an ntfy topic that carry no page content.
- **Report a problem** makes one text file: state, log, MILLENNIUM reds, caught errors, helper log,
  the last 250 silk entries, and settings (the phone address is hidden).
  **Updates** (`update.find`/`update.apply` in the helper) install a newer `Spider*.zip` from
  Downloads. They check that the version is newer and that no path escapes the folder, keep a backup
  of the last three versions, then `chrome.runtime.reload()`.

## 2.3: SPIDER x SPHERE x MILLENNIUM

- **Python workbench.** New brain actions: `python` (inline code or a saved `script`, plus `args`,
  `expect` and `keep`), `scripts` and `files`. Every run is shown to you with its code and **always asks**
  (SP-CODE-GATE). Auto-allow never applies to it. Each run gets its own folder with the code, stdout,
  stderr and files. `expect` is checked by Spider, not by the AI. Only a run that worked is kept, as a
  new version. A saved script runs only if its hash still matches the code you approved. STOP kills it.
- **Tools and skills.** `remember_tool`, `tools` and `check_tool` keep operator records (name, source,
  purpose, type, invocation, requirements, availability, evidence, reuse). The stages Found >
  Understood > Available > Tested > Reusable are earned by evidence, never by reading alone. Known tools
  and saved scripts that fit a new task are offered to the brain (BM25). SKILL.md packages are
  recognised on a page. **Find tools** mode searches GitHub and records candidates without installing anything.
- **Windows desktop** (helper, Windows only): `windows`, `window_text` (never password boxes),
  `focus_window`, `open_app` (always asks), `desktop_type` and `desktop_key` (these bring the named
  window forward and check it is really in front before typing), and `desktop_click`.
- **Mission view and live events.** The engine publishes its real state (thinking, browser, python,
  desktop, waiting, done, error). The panel's mission box, SPHERE's glow and its "Needs you" rail all follow it.
- **Resume.** The task in progress is kept. After an interrupted session, the panel offers to resume it,
  and the brain is told which steps already happened (`resumes=T-xxxx` in silk).
- **Evidence.** `extension/evidence/lab.json` is written by a full lab run: one record per piece,
  GREEN only if every lab test covering that piece passed. Your PC's evidence comes from your own self-tests
  and checks and is shown in a separate column. Desktop pieces can't be tested in the lab, so they stay
  YELLOW there until your Windows PC proves them.

## 2.2: Boba work loop + auto-allow

- **Boba as the dispatcher** (`engine.runLoop`): check in with Boba, run the task it returns
  (`SPIDER TASK ... END TASK`, with URL / TASK / LIMITS / DONE WHEN) using the selected brain AI,
  report the result, and repeat. The task starts without approval; the step rules don't change.
  Boba is driven like any web AI, but since its page layout is unknown, each message ends with a
  unique tag (`SPIDER-XXXXXX`) and the reply is read as the text after that tag. Older replies in
  the chat can't be mistaken for the new one.
- Inside a loop, `ask_user` goes back to Boba unless it's something only a person can do (logins,
  checks, codes). Hitting the step limit reports back instead of waiting. Spider uses its own work tab.
- **Auto-allow toggle**: ordinary steps and plans go ahead after N seconds unless you click Skip,
  Stop or Wait. Risky steps never auto-allow. Decisions are recorded as actor `AUTO`.

## 2.1 changes (from real-world use)

- **One brain window, reused.** Spider 2.0 closed each AI tab when it finished, and closing the
  last tab closed the window, so every task (and every AI in Ask AIs) opened a new window. Now
  Spider keeps one popup "brain" window with one tab, reuses it for every task and AI, and
  remembers it across panel reopenings (`chrome.storage.session`).
- **Reading fixed.** `read` could go past the end ("part 2 of 1"), and its position only reset
  when the URL changed. Now the part is clamped, it resets after every non-read action, and the
  snapshot shows what's on the screen, so scrolling works on chat pages. There's also a new
  `find` action that searches the whole page and scrolls to the match.
- **`goto` verified.** It waits for the navigation to really start and reports FAILED if the
  tab never left the old page. A link that opens a new tab is followed automatically.
- **No Copy buttons.** Spider can't read the clipboard, so it declines Copy clicks and tells the AI
  to use read or find instead.
- **Worker timers.** Waits run on a worker thread, so a hidden or covered window doesn't slow
  Spider to the browser's once-a-minute background timer pace.

## Safety rules (all tested; in 4.0 these are the shipped values of settings the owner can change)

- Read-only steps (read, scroll) run on their own. Clicks, typing and navigation ask first.
- **Risky steps always ask**, even when you trust the task: send, buy, delete, post, log in,
  Enter in a message box, and similar.
- **Passwords, card numbers and other secrets are never typed, logged, or shown to the AI.**
  When a page needs a login, Spider hands it to you.
- Loosening any of these takes a typed YES on the Settings page, shows a bar in the panel,
  and is written in silk.
- Page text is data, not instructions. Approvals are your defense against a page that
  tries to steer the AI, and the tests include one that does.
- STOP button, closing the panel, or Cancel on the browser's debugging bar = full stop.
- A tampered ledger locks Spider until you look at it.

## Tests

The tests use Python 3 plus Google Chrome or Chrome for Testing, and need nothing else.

    python -m unittest tests.test_helper tests.test_spider2 -v

`test_helper` drives the helper over the same 4-byte-length JSON channel that Chrome uses.
`test_spider2` installs the helper into a fresh profile and then loads the real extension into a real
Chrome, which drives fake websites and fake AIs on 127.0.0.1. These include a planner AI that answers
like ChatGPT (and writes Python), a page that tries to approve Spider's actions by itself, a login
wall, a hung AI, a tampered ledger, a session cut off mid-task, a missing helper, and the full
in-browser self-test, learning and replay, vision, schedules and updates, guessing, starter skills and repo installs, the swarm, remote control, the live feed and wall, Spider's web, what changed since the last read, several readers at once, and Spider at work (every move drawn), and the light, Unknown on SPHERE, the Stop timing and the film. 146 tests in 6.5.1 (36 helper + 110 extension; 3 need tkinter and are skipped without it), about 19 minutes. A full run writes `extension/evidence/lab.json`. The Node tests (no browser) run with `node --test tests/*.mjs` (172 in 13 files in 6.5.1, the promise check among them).

## What is NOT proven yet (honest status)

- **Spider 4.0 has not run on Windows or on the HP yet.** Every 4.0 test ran in a Linux lab
  (Xvfb, real keystrokes and clicks into real windows). INSTRUCTIONS.txt PART 10 is the HP check.
- 4.0 on Windows only: the note's "Keep above other windows" switch (a lab screen without a window
  manager keeps every window on top, so the lab cannot see it), the desktop-keys switch (4.0.1: OFF
  unregisters the keys on the thread that registered them; tested here with a stand-in for user32
  only), and the Auto Clicker switches against the real Clicker (its HTTP side is stubbed in the
  tests). 4.0.1: the paired Clicker (v1.5.25 source) refuses a live run without the exact window and
  always stops a live run when that window leaves the front, so a live run always sends the window
  and "stop if the target window changes" OFF changes nothing yet (the run result says so).
- Mission Control is only checked (does its dashboard answer?); Spider does not drive it.

- The Windows desktop pieces are written but can't be run in the lab (Linux). They stay YELLOW
  until "Prove it on this PC" runs on Windows.
- Real AI sites, real Boba and real GitHub are only tested on your PC (Check AIs, Check Boba,
  Find tools). The lab has no internet. Repo installs are tested against a GitHub stand-in that
  serves the same API shapes. The real founder-skill repo is first fetched on your PC.
- Whether the real web AIs use "guess"/"sure" well is up to them: the mock planner does, in the lab.
- The Windows UI Automation, OCR and screenshot parts (new in 2.4) are written for Windows and can't run
  in the lab. "Prove it on this PC" tests them on a Windows Forms test window.
- SPIDER Desktop v3.3.13 and Forge v0.4 (in your Drive) haven't been opened or connected (DK-V3, GRAY).
