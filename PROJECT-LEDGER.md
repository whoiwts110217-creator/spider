# Spider: project ledger (read this first)

Updated 2026-12-18 by a Claude session (Spider 4.2). Short on purpose: the history is in WORKLOG.md.

## Objective and definition of done
Spider is the owner's AI worker for Caveman Focus (CF-0): a browser extension that works in the owner's
own browser and logins, plus a helper on the HP Windows PC, plus a visible Spider on the desktop.
Done means, on the owner's HP: the owner can see Spider on the desktop, address it there, and see it
answer there; give it tasks there and approve or stop each step there; Spider works web pages and
Windows apps only with the owner's OK (as shipped; 4.0 makes every such rule a visible setting the owner
can change); everything is in a tamper-evident ledger; STOP always works; nothing pretends to be verified
when it is not.

Owner directive for 4.0 (2026-12-16): "a whole commercial overhaul": more settings, options, controls,
presets, more software integrated, all the debug tools; any restriction must be listed in Settings with a
switch to change it completely; never set settings silently, never leave settings unmentioned or
unchangeable.

Owner directive for 4.1 (2026-12-17), after seeing 4.0's seven "always on" checks: every one of them must be
switchable ("all of that needs to get switched off"); "I literally want my computer to be fully
autonomous"; no silent restrictions. The owner also objected to the CAPTCHA line (see Decisions).

Owner request for 4.2 (2026-12-17 22:14): "make spider recognize and perform tasks faster without losing
accuracy, but rather gaining accuracy". Done as four settings (quick finish, plans, expectations, finishing
a replay without the AI), measured with tests/bench_speed.py. Accuracy is claimed only as measured: no
lab run got worse, and Spider now checks more of its own steps; nothing promises "exponential".

## Where things are
- Code: github.com/whoiwts110217-creator/spider
  - `main` = Spider 3.0.0 (release). Not touched.
  - `spider/desktop-note` = Spider 3.1.0 (desktop note, tasks/cards/Pause from the note). Not touched.
  - `spider/4.0-overhaul` = 3.1.0 + `spider/adaptive-vision-controls` + `spider/semantic-controls-hp`
    + `repair/silk-storage-lifecycle-2026-11-29`, then the 4.0 settings/debug overhaul. Version 4.0.0,
    helper 3.0.0, Spider Desktop 1.1.0. Stays at the 4.0 delivery (778d291).
  - `spider/4.1-every-switch` = 4.0 + every check made a setting, the Fully autonomous preset, the hidden-limit
    sweep. Version 4.1.0, helper 3.1.0, Spider Desktop 1.2.0 (a2e3b8e).
  - `spider/4.2-faster` = 4.1 + quick finish, plans, expectations, replay finish. Version 4.2.0 (helper and
    note unchanged). Local only (in the git bundle on Drive); nothing was pushed to GitHub.
- The owner's private Google Drive: release zips and checkpoint notes (Spider, Auto Clicker, Mission Control).
- Install guide: INSTRUCTIONS.txt (PART 8 Settings, PART 9 Debug, PART 10 = the 4.1 check on the HP).
  Architecture: README.md ("What's new in Spider 4.2", then 4.1 and 4.0). Speed bench: tests/bench_speed.py.

## Current checkpoint
Spider 4.2.0 on branch `spider/4.2-faster`. Install package Spider4.2.0.zip (git archive of the branch
head). See "Verification evidence": Linux lab only.

## Completed (code exists)
- Everything in 3.1 (browser extension, helper, Spider Desktop, skills, SPHERE, MILLENNIUM, LEGO).
- Merged: Auto Clicker direct link (clicker_* actions, helper/clicker_bridge.py) and task-vision foundation
  (lib/task-vision.js, not used by tasks yet); semantic targets and HP presets; silk storage repair.
- 4.0: `lib/settings.js` (95 settings: protections, limits, choices; presets; import/export; migration),
  `lib/policy.js` (every approval decided by the settings), Settings page, Debug page, `lib/debug.js`
  trail, `lib/settings-store.js`, practice mode, step by step, pause between steps, site Never/Only lists,
  ability switches, secrets setting (masked everywhere), page limits, copy buttons, agreeing notices,
  resending, Boba loop limits, crawl scope/depth/robots/delay, phone alert details, text size, less
  motion, protections bar, approval cards name the setting that made Spider ask, note settings, Python
  and Auto Clicker limits in the helper, Mission Control and Auto Clicker health checks.
- 4.1: group "Security checks" (realClicksOnly, helperExtraIds, noteNeedsKey, noteOwnerOnly, scriptFingerprint,
  updatesInFolder, ledgerCheck, confirmLoosening), each wired end to end (dom.js card, helper `helper.allow`
  and `set_extra_ids`, note handshake and `owner_from_link`, python.run sha, `apply_update(inside_only,
  keep_setup, backups)`, `Silk.setCheckRule`/`verify({force})`, Settings page confirm box); the "Fully
  autonomous" preset; 27 built-in numbers and 10 unlisted rules became settings (groups Sizes and amounts,
  Updates, and new rows in Protections, Brain, Limits, Python, Clicker, Loop, Learning, Advanced); the panel's
  boxes no longer cap loop runs (was 100) or crawl pages (was 200); "Keep working" also covers ledger storage
  failure; every message that said "never" now says "as shipped" or follows the setting; the Boba check-in
  says how this Spider is set up. 140 settings in 20 groups. `HOW_IT_WORKS` (facts, not rules) replaced
  `ALWAYS_ON` (now empty).
- 4.2: quickFinish, batchSteps (6), expectCheck, replayFinish (see README); aliases apply before named
  settings; lab pages /address and /shifty; tests/bench_speed.py and tests/bench_results.json. 144 settings.

## Outstanding requirements
1. Verify on the owner's HP (nothing 4.x has run on Windows): install 4.2 (U0-U7), PART 5, PART 6,
   PART 7 D1-D12 (still not done for 3.1 either), PART 10 S1-S10.
1b. Measure 4.2 with the owner's real free AIs (the lab's test AI answers in about 1 s; real ones take
   longer, and whether they send good plans is untested). The next real speed-up to try: ask two free AIs
   at once and take the first complete, valid step.
2. Windows-only parts never tested anywhere: note "keep above other windows" off, note desktop keys
   off, Auto Clicker limits, "stop if the window changes", "any key" and "same program" against the real
   Clicker, and the helper's extension list through the Windows registry (the manifest file it points to is
   what `set_extra_ids` rewrites; tested on Linux files only).
3. Not built (listed on the Settings page, "Not built"): solving CAPTCHAs (Claude's decision, see below),
   working with the panel closed, system-tray icon, clipboard reading, continuous vision during tasks.
4. Mission Control is only health-checked (does the dashboard answer); no typed adapter to drive it.

## Decisions
- Extend, never replace: 4.0 = 3.1 + the three side branches + the overhaul. `main` untouched.
- One registry (`lib/settings.js`) is the single source of truth; a test fails if code reads a setting
  that is not in it ("nothing hidden"). Defaults = the 3.1 behaviour; a test checks the 4.0 policy decides
  exactly like 3.1's `brain.classify` under the defaults.
- Every restriction is a setting the owner can change completely, with safe defaults. Loosening asks
  (typed YES for "risky", unless the owner switches that off too), shows a bar in the panel, and is written
  in silk. 4.0 kept seven integrity checks with no switch; the owner rejected that on 2026-12-17, so since
  4.1 there are no exceptions: each is a setting under "Security checks", on as shipped.
- What is left without a switch is not a rule but a fact about browsers, Windows or Spider's build
  (`HOW_IT_WORKS`, shown on the Settings page with what to do instead). Keep that list honest: if
  something on it could be a setting, make it one.
- CAPTCHA solving is not built, and Claude (the builder) declined to build it: those checks are how websites
  tell people from bots. This is Claude's decision, not the owner's; the owner disagrees and was told
  that the thumbs-down button sends that feedback to Anthropic. The Settings page says so in those words.
- "Prove it on this PC" always runs under the shipped rules, whatever the owner's settings are.
- Settings and Debug pages are Spider control pages: the AI cannot work on them unless the owner turns
  that on (typed YES).

## Known defects and blockers
- A task the AI ends with done is learned even when the answer says it failed (for example "Could not save
  the address"); the saved proof then shows the failure, so the next replay cannot finish on its own and
  the AI reads the page (safe, but one AI message more than needed). Pre-existing; not fixed in 4.2.
- Blocker for "verified on the HP": this cloud session cannot reach the HP (no folder linked). The owner's
  minimum action: install 4.2 and do PART 10, or open this chat in the Claude desktop app on the HP and
  add the Spider folder (+ menu, Add folder) so a session can run checks there.
- "Prove it on this PC" tests the shipped settings on purpose (it checks that a page can't press Allow,
  among others), so it asks for a few clicks even when the owner runs Fully autonomous.
- A lab screen without a window manager keeps every Tk window on top, so "keep above other windows" can
  only be checked on Windows.

## Verification evidence (Linux lab only; nothing has run on Windows)
- 4.2.0, final run on the last commit: `python -m unittest tests.test_helper tests.test_spider2` = 122/122 in
  1023 s (32 helper, 90 browser; new: 87, 88; 07, 52, 77 and Prove it's replay check updated for replays that
  no longer need the AI). Node: test_js_units 12/12, test_semantic_controls 12/12, test_settings 20/20.
  `make_lego.py --check` ok. Lab evidence 4.2.0: 88 records, none failed; 9 Windows-only pieces "not testable
  here"; FAST-QUICK, FAST-PLAN, FAST-EXPECT and FAST-FINISH GREEN. Speed bench: see README (4.2) and
  tests/bench_results.json.
- 4.1.0, final run on its last commit: `python -m unittest tests.test_helper tests.test_spider2` = 120/120 in
  1088 s (32 helper, 88 browser; new: helper 22-23, any key, update options, the note's key and messages as you;
  browser 85, 86, 99zz). Node: test_js_units 12/12, test_semantic_controls 12/12, test_settings 16/16.
  `make_lego.py --check` ok. Lab evidence 4.1.0: 84 records, none failed; 9 Windows-only pieces "not testable
  here"; SEC-SWITCH, SEC-PAGECLICK, SEC-LEDGERCHECK and SET-AUTONOMOUS GREEN.
- Baseline before 4.0: 3.1.0 = 95/95 in this lab (Python 3.12 + tkinter, Xvfb 1366x768).
- 4.0.0, final run on the last commit: `python -m unittest tests.test_helper tests.test_spider2` = 112/112
  (27 helper, 85 browser; new: helper 20-21, ClickerLimitTests, note settings; browser 73-84 and 99z).
- Node: `tests/test_js_units.mjs` 12/12, `tests/test_semantic_controls.mjs` 12/12, `tests/test_settings.mjs` 13/13
  (every setting complete and changeable, safe defaults, typed-YES rules, export/import, presets, the 4.0 policy
  decides like 3.1 under the defaults on 36 cases, site lists, and the audit: no code reads a setting that is
  not listed). `tools/make_lego.py --check` ok. Every JS file parses as a module.
- Lab evidence (extension/evidence/lab.json) for 4.0.0: 80 records, none failed; the 9 Windows-only desktop
  pieces are "not testable here"; SET-*, DBG-* and DK-CONFIG are GREEN in the lab.
- After the final run, one real fix (see WORKLOG): updates no longer overwrite this PC's helper set-up files,
  which are no longer shipped. Re-run after it: helper 27/27; browser 01, 47, 57, 58, 62, 71, 72 pass.
- Not run: the no-tkinter variant (Python 3.13). Nothing has run on Windows or the HP.

## Next executable step
Owner: install Spider4.0.0.zip on the HP (U0-U7 in INSTRUCTIONS.txt), then PART 10 S1-S8, and send the
"Report a problem" file. A session: if the HP becomes reachable, run PART 10 there and record results here.
