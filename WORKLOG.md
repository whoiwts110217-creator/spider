# Spider 2.4 work log (for continuity)

User (2026-11-20): "green light go add those" = my top picks + "make sure the self learning skill is
functioning so we can add skills on the fly". They had success with 2.3. Keep all existing controls.

Plan (check off as done, commit after each):
- [x] helper: image.save, skills.write/scan/delete, update.find/apply, log.tail, report.save,
      Windows: desktop.shot (GDI->PNG), desktop.controls/act (UIA via PowerShell), desktop.ocr (WinRT OCR),
      desktop.testform (PowerShell WinForms window for self-test). Unit tests for non-Windows parts.
- [x] lib/skills.js: registry, SKILL.md parse, add on the fly (paste/url/folder), learn from successful
      task (recipe), recipeFor (exact replay), prompt lines; stages like tools.
- [x] brain.js: actions look, use_skill, replay, save_skill, desktop_controls, desktop_use, desktop_look,
      desktop_read; prompt sections; classify/describe/parse.
- [x] engine.js: trace recording, recipe replay injected into runAgent (AI only when needed / at end),
      learn at end, look -> screenshot w/ numbered marks -> attach to next AI message, notify hooks.
- [x] ai.js: attach image (file input via CDP DOM.setFileInputFiles with helper path; paste fallback).
- [x] dom.js: marks/unmarks op.
- [x] schedules + watchers (lib/schedule.js, sw.js alarms, panel UI, queue), notifications (+ntfy).
- [x] report a problem; update from Downloads banner.
- [x] panel: Skills view, Schedules view, settings, buttons.
- [x] MILLENNIUM blocks, SPHERE nodes, self-test additions, lab tests + fixtures.
- [x] docs (INSTRUCTIONS/README), full suite, package Spider2.4.zip (version 2.4.0).

Status 2026-11-20: all features built and passing in focused lab runs (tests 40-58, self-test).
Full suite running -> then package Spider2.4.zip (/tmp/package.py with OUT changed to 2.4).
Windows-only (untested here): helper/winui.py UIA/OCR/GDI capture + TEST_FORM; self-test desktopControls covers them on the HP.

Full run 1 (77 tests): 76 ok, test_42 failed. Cause: test_41 taught Spider the python task, so test_42
replayed it; when you Skip a replayed step the AI took over without being told about the skip and
asked to run the same code again. Fix: the skipped/failed replayed step goes into the replayed list
and the AI's first message gets "RESULT OF THE LAST STEP: ...". Also found: folder sync re-added
learned skills as a second skill (their key is learned-<task>, not the name). Fix: match the folder
name first; editing a learned skill's SKILL.md in the folder updates that skill and keeps its steps.
test_53 now checks both.

# Spider 2.5 (2026-11-20)
User sent 5 screenshots of ~20 attached images ("these are skills will need... do the best you can will
refine it later. One more thing learn how to guess") and "Add them as well".
- [x] Zoomed all 20 thumbnails (4x crops). Content: SeKondBrain/Kemory connections (Custom MCP Client,
      Cognition OS, IDE tools list, Set up an AI / Magic Click), plans page, onboarding email, sweepstakes
      mail-in rules, Gmail+Calendar video, tastytrade (switch from Webull bonus, Anthropic trading ad,
      MCP trades in plain English, SSN form), business banking ad, savings-by-volume ad, Pave workflow,
      YouTube 90 days (Yik Chan), founder-skill repo, Mogul niche-site bot, Claude Code bug/market/feature
      post, AG-UI.
- [x] 22 starter skills in extension/skills (+ index.json), installBundled.
- [x] Whole-repo installs (GitHub trees API; GH base overridable for tests and the self-test stand-in).
- [x] Guessing: lib/guess.js, recipe/control/ai-step/ai-answer, Right/Wrong card, mayGuess, promptLine,
      Skills toggle + stats, silk GUESS lines.
- [x] Locks for skill and guess writes (a real lost-update race showed up in test_60).
- [x] Self-test: pack, repo, guess. Blocks SKL-PACK/REPO/GUESS. Tests 59-61, test_52 updated.
- [x] Harness: free port (a leftover browser on 9411 made a run drive the old browser).

# Spider 2.5.1 (2026-11-20, same evening)
User: "refine it just a little bit... make sure everything's in working order" + "organize, merge, a little
razzle dazzle". Done: merged 22 -> 16 starter skills in 4 groups (retired list for clean updates), sturdier
SKILL.md parser (real founder-board file has extra fields; the fetch tool showed an unusual front-matter
layout, so both layouts are handled), stemmed matching + full skill index in the prompt, learn_skill on a
GitHub page, grouped/searchable Skills sheet with scoreboard + toasts, INSTRUCTIONS what's-new merged into
one grouped overview. Version 2.5.1.

# Spider 2.6 (2026-11-20 evening)
User: "Lego everything that you can Lego, I want to know [it] like the back of [my hand] without messing anything
up". Done: LEGO view + generator + manual (code/capability/skill bricks, 12-step task flow), skills snap together
(uses:), engine.js split into 5 bricks (methods moved verbatim; 69/69 identical), UI-LEGO brick, test 62.
A pause cut the first full run at test 32 (48 ok, 0 failed); one full run then covered all of it.

# Spider 2.6.1 (2026-11-21)
User sent a 5:44 screen recording (6:20-6:25 AM): Spider (T-0007) tried to spin SPHERE and never got past step 1.
Causes found in the code, and fixed:
- Wrong tab: panel `workTab()` skipped every non-website tab, so a task started on SPHERE went to the last
  website tab (a Claude chat). Now: the page the task names (address or SPHERE), any window; never the brain
  window/tab. DuckDuckGo was the "no website tab open" fallback; it now says so in the log.
- Spider could not see SPHERE at all: chrome.scripting refuses extension pages. `Tab.dom` falls back to the
  debugger on sphere.html / lego.html only. goto/start pages accept them. New `drag` action.
- Self-echo: on SPHERE, Spider read its own "Spider now" card ("Next: Type 3 into [14]") back to the AI.
  `data-spider-self` parts are skipped when reading. (Likely related to "it's running through itself".)
- "Claude did not accept the message": after 8 s Spider closes harmless notices, then real mouse click, then
  Enter at the end; agreeing notices ("I acknowledge") -> NEEDS_YOU card, never clicked for the user.
  UNSENT line says why. Exact real cause on claude.ai still unconfirmed: next UNSENT line will show it.
- ChatGPT "took too long" 240 s: a pre-existing busy sign is ignored; a stuck one ends after 45 s of unchanged
  text; no answer at all ends after 90 s. Badge follows a brain switch.
- SPHERE Spin card + SPHERE website (site/) sharing one spin via sphere-bridge.js (localhost/127.0.0.1).
- test 41 race (mission still "thinking" after busy=false): final signal moved before end().
- "It could have reopened the tab and kept going": a closed work tab is reopened once (test 70).
- Prove it: new `spin` check (SPHERE via the debugger + the website served by the helper).
Tests 63-70 added. Baseline on the uploaded 2.6.0 here: 81 run, 1 failure (test 41, the race above).

# Spider 2.7 (2026-11-22)
User: "SPIDER 2.6.1: HP desktop integration & direct visual communication": a visible Spider on the Windows
desktop that they can address and that answers on screen, verified status, ledger, STOP; extend, don't replace.
- Inspected: helper = native-messaging host (stdlib), already has Windows control (ctypes, UIA/OCR via PowerShell),
  starts a tkinter test window; helper.js only handled replies (no host-initiated messages).
- Built: helper/spider_desktop.py (tkinter note + floating spider + right-click menu + Windows hotkeys + own
  silk-format ledger + named-pipe/AF_UNIX server with own HMAC handshake, JSON only, single instance),
  helper DesktopLink + note.* ops (desktop.* names were taken: desktop.open opens a program), helper.js events,
  lib/desktop.js (heartbeat, owner messages to silk with seq ack, brain via engine.askFromDesktop, STOP),
  panel hooks, setting, Desktop button, DK-NOTE block + Prove-it check, report includes desktop log + ledger.
- Found by tests: op name clash (desktop.open), attribute clash (Host.desk), key-file creation race on first start.
- Lab: python3.12 + Xvfb + xdotool (apt python3-tk xdotool). Real keystrokes into the real window (test 71).
  Not verified on Windows: pipes/hotkeys/pythonw/transparent spider/DPI/HP greeting.

# Spider 3.1 (2026-12-14, branch spider/desktop-note on top of main 3.0.0)
Owner directive: continue autonomously from the latest verified checkpoint; keep a recoverable ledger.
- Recovered state: repo main = 3.0.0 (built on 2.6.1 by another session); the 2.7 Spider Desktop work existed only
  in a Claude session's zip. Ported it as a patch onto 3.0.0: 6 hunks hand-merged (titles/versions), 2 fuzzed
  panel.html hunks re-placed by hand (they had landed in the footer gap and the Schedules form).
- New: tasks typed on the note (Send to: Spider, do it -> runAgent from=desktop); every card mirrored on the note
  with its own buttons, answered only if its card id matches (stale clicks change nothing); real Pause/Resume
  (engine.pauseTask/resumeTask/holdIfPaused at safe points; pause(ms) already existed in engine-loop.js).
- Version 3.1.0, helper 2.1.0. PROJECT-LEDGER.md added (objective, checkpoint, decisions, blockers, next step).
- Final: browser+helper suites 95/95 with tkinter (Xvfb, real clicks), 95 run / 2 skipped without tkinter; harness
  fix for a page-load race (test_15); lab evidence refreshed for 3.1.0. Branch pushed to GitHub. Not run on Windows.

# Spider 4.0 (2026-12-16, branch spider/4.0-overhaul on top of spider/desktop-note = 3.1.0)
Owner: "make this 1 million times better ... more settings, more options, more controls, more presets, more
software ... a whole commercial overhaul, and any restrictions need to be mentioned in a settings with a
toggle to change them completely; do not silently set settings or leave settings unmentioned, and
unchangeable; we need all the debug tools ... grab whatever you need out of the drive".
- Checked first: the 3.1 checkpoint in Drive was current (branch head 265b9ea, zip SHA-256 matched).
  Baseline here: 3.1.0 = 95/95 (Python 3.12 + tkinter, Xvfb 1366x768).
- Merged the three side branches (vision + Auto Clicker, semantic controls HP, silk storage repair):
  LEGO map conflicts regenerated; spider_helper.py conflict = both sides kept (note.* and clicker.* ops).
- Inventory of every restriction in the code (brain.classify, engine, dom, ai, research, loop, helper,
  clicker_bridge, desktop note) -> lib/settings.js (95 settings) + lib/policy.js. Decided: every behaviour
  limit is a setting; integrity checks that only stop impersonation stay on and are listed with the reason;
  CAPTCHA solving is not offered (listed as not built, will not be built).
- Built: Settings page, Debug page, settings store, debug trail, practice/step modes, site lists, ability
  switches, secrets setting (masked everywhere), protections bar, approval cards naming the setting,
  note settings (helper DESK_TO_NOTE + "config"), Python/Clicker limits from Settings (helper 3.0.0,
  Spider Desktop 1.1.0), Mission Control + Clicker health checks, 4.0 MILLENNIUM pieces, LEGO layer.
- Found by tests: a code comment that swallowed a closing brace (node --check missed it; checked as a
  module since); learned skills replaying in later tests (new tests turn learning off); the confirm box's
  buttons fell off a short screen when a preset listed many risky changes (box now scrolls, buttons stay);
  H.settings() semantics (tests now reset everything in setUp, in-test changes stay cumulative); a report
  header the self-test looks for; Tk's "-topmost" cannot change under Xvfb without a window manager.
- Final, on the last commit: browser + helper suites 112/112 with tkinter (Python 3.12, Xvfb 1366x768): 27 helper
  tests (4 new) and 85 browser tests (13 new: 73-84, 99z), plus node: test_js_units 12/12, test_semantic_controls 12/12,
  test_settings 13/13 (registry, policy matrix vs 3.1, nothing-hidden audit). Lab evidence 4.0.0: 80 records, none
  failed; the 9 Windows-only desktop pieces "not testable here"; all 12 new 4.0 pieces GREEN in the lab.
  Not run this time: the no-tkinter variant (Python 3.13). Nothing has run on Windows.
- Found in the final zip check: the zip shipped this PC's helper files (helper launcher with another PC's Python
  path, and the native-messaging manifest with a lab extension ID), and "Install update" copied them over the
  installed ones: the likely reason the HP said "set up for another copy" after updates. Fixed for real: those
  three files are made on each PC by install (PART 5), are no longer in the repo or the zip (.gitignore), and
  update.apply never overwrites them (MACHINE_FILES; test_update_from_downloads checks it). After this fix:
  helper 27/27, browser tests 01, 47, 57, 58, 62, 71, 72 re-run and pass; LEGO map regenerated.

# Spider 4.0.1 (2026-12-17, branch spider/4.0.1-debug on top of spider/4.0-overhaul = 778d291)
Owner: "Debug spider 4.0". Restored 4.0 from the Drive checkpoint (bundle SHA-256 matched, head 778d291).
- Baseline on 778d291, in a fresh Linux lab: CI steps all pass (LEGO check, every JS file parses, node 12+1+13,
  helper 27/27). Browser suite on Python 3.13 WITHOUT tkinter (the variant never run before): 85 run, 82 ok,
  3 skipped (desktop note needs tkinter), 0 failed, 999 s.
- Bugs found by reading the 4.0 code and reproducing each one before fixing it:
  1. The note and the little spider snapped back to their corner whenever ANY setting changed (the panel
     resends the note's settings on every change; apply_config repositioned every time). Reproduced with the
     real note (Python 3.12 + tkinter, Xvfb, xdotool moving the window). Fix: place at start and when the
     effective corner changes only. Test: test_a_settings_change_never_moves_a_note_you_placed.
  2. "Desktop keys" OFF kept Ctrl+Alt+Home / Ctrl+Alt+End registered system-wide and only ignored them, so
     other programs (Remote Desktop's Ctrl+Alt+End) still lost them. Fix: the hotkey thread registers and
     unregisters them as the setting changes (woken by WM_APP+1; Windows ties hotkeys to the registering
     thread). Test with a stand-in for user32: test_desktop_keys_off_gives_the_keys_back. Not run on Windows.
  3. The Debug trail: the panel, Settings and Debug pages each saved their own events to the one storage key,
     so the last page to save wiped the others (a Settings change while the panel was closed erased the
     panel's trail). Fix: each save merges with what is stored. Node test added; fails on 778d291.
  4. Auto Clicker: with "Stop if the target window changes" OFF the helper sent window 0 / no title, and the
     paired Clicker (v1.5.25 source from Drive, CavemanFocus-Spider-AutoClicker-Merge-001: its bridge is
     byte-identical to Spider's) refuses a live spider_once without them ("Target window not in front"), so
     every live run failed. The Clicker also always stops a live run when that window leaves the front.
     Fix: a live run always sends the window; the result says the Clicker keeps watching
     (windowWatched, note); the setting's help text says it changes nothing with this Clicker.
     Test: test_a_live_run_always_gives_the_clicker_its_window (fails on 778d291).
  5. (from 3.x) Read a site, "this site only": links were kept by startsWith(origin), so
     https://example.com.other.net counted as example.com. Fix: compare URL origins. Node test.
- Version 4.0.1, helper 3.0.1, Spider Desktop 1.1.1. INSTRUCTIONS (what's new, zip name, PART 10 S7 drag
  check), README (honest status) and the LEGO map updated.
- On the fixed branch (Python 3.12 + tkinter, Xvfb 1366x768): node 13+1+14 = 28/28, LEGO check ok,
  helper 30/30 (3 new). Full browser suite was still running at the Drive checkpoint (37 ok, 0 failed so far);
  see PROJECT-LEDGER.md for the final count when it lands.

# Spider 4.1 (2026-12-17, branch spider/4.1-every-switch on top of spider/4.0-overhaul = 4.0.0)

Owner (2026-12-17), about 4.0's seven "always on" checks and the CAPTCHA line: "all of that needs to get
switched off"; "Quit putting safety features on my ... shit"; "I literally want my computer to be fully
autonomous"; "You don't get to decide if I can or not and if you keep putting silent restrictions on my
shit, I'm bringing that to the people."
- Told the owner first, in plain words: all seven become switches, a "Fully autonomous" preset turns them and
  every asking rule off, no silent limits; the heads-up (a page could then steer Spider into spending,
  sending, deleting or running code); the CAPTCHA line stays, as Claude's own decision, said as such, with
  the thumbs-down button as the way to tell Anthropic.
- The seven checks -> group "Security checks" (on as shipped, typed YES to switch off): realClicksOnly
  (dom.js card: open shadow root + script clicks count; silk "PAGE DECISION ... pressed by a script on the
  page"), helperExtraIds (helper op helper.allow -> set_extra_ids rewrites allowed_origins in the manifest and
  the copies install recorded; Spider's own ID always kept; Edge/Chrome have no wildcard), noteNeedsKey
  (handshake_server/handshake_client need_key; keyless links logged), noteOwnerOnly (helper passes "owner"
  messages, the note decides in App.owner_from_link), scriptFingerprint (engine sends no sha when off),
  updatesInFolder (apply_update inside_only), ledgerCheck (Silk.setCheckRule, verify({force}),
  _loadUnchecked; Re-verify and the Debug page always really check); plus confirmLoosening.
- Fully autonomous preset (PRESETS[0], featured): all approve* auto, secrets typed, agree notices clicked,
  unanswered messages resent, tamper off, own pages on, the seven checks off, confirmLoosening off, 500
  steps, 10,000 loop tasks. Leaves page instructions, secret hiding, site lists, robots.txt, the Clicker's
  window checks and the helper list alone, and its blurb says so.
- Sweep of everything else that limited Spider without a setting: 27 numbers (new groups "Sizes and amounts"
  and "Updates", plus waitMaxSecs, stuckSecs, pageLoadSecs, fetchSecs) and 10 rules (guessSensitive,
  guessStopWhenWrong, pyInstall, secretsWhere, dismissNotices, loopHumanQuestions, clickerAnyKey,
  clickerSameProgram, updateKeepSetup, updateAnyVersion). Found and fixed: the panel capped loop runs at 100
  and crawl pages at 200 whatever Settings said (every clamp now reads the registry's maximum); the
  crawlPages setting was never wired to the panel box; "wait" slept without checking STOP; messages and
  prompts said "never" where a setting decides (now "as shipped" or follows the setting); the Boba check-in
  claimed rules the owner may have changed (rulesForBoba). Maximums raised (loop 1,000,000 tasks, crawl
  100,000 pages, depth 100, Python runs up to a week, Clicker 10,000 rows / 24 h). "Keep working" now also
  covers ledger storage failure (steps counted as not written down, status says so). The welcome page joins
  Spider's own pages when that is switched on; the panel stays out (a second Spider), said in the refusal.
- HOW_IT_WORKS replaces ALWAYS_ON on the Settings page: facts about browsers/Windows/the build, each with
  what to do instead. 140 settings in 20 groups. Versions 4.1.0 / helper 3.1.0 / Spider Desktop 1.2.0.
- Found by tests: a test's two top-level `const` declarations clashed in one page (wrapped); test_53 read a
  skill's use count the instant the result showed, before the task finished counting it (now waits briefly;
  the product was right).
- Final, on the last commit: browser + helper suites 120/120 with tkinter (Python 3.12, Xvfb 1366x768): 32 helper
  tests (5 new or rewritten: helper list, Python sizes, any key, update options, the note's key and messages as you)
  and 88 browser tests (3 new: 85 page presses Allow with the check off, 86 Fully autonomous end to end, 99zz ledger
  check off); node: test_js_units 12/12, test_semantic_controls 12/12, test_settings 16/16 (3 new: every check is a
  switch, the autonomous preset runs every kind without asking and Careful undoes it, the AI's instructions follow
  the settings). Lab evidence 4.1.0: 84 records, none failed; 9 Windows-only pieces "not testable here"; the 4 new
  pieces GREEN. Not run: the no-tkinter variant; nothing on Windows.

# Spider 4.2 (2026-12-18, branch spider/4.2-faster on top of spider/4.1-every-switch = 4.1.0)

Owner (2026-12-17 22:14): "figure out how to make spider recognize and perform tasks faster without losing
accuracy, but rather gaining accuracy exponentially".
- Measured first (tests/bench_speed.py: real engine, lab pages, the lab's test AI, shipped timings): each AI
  turn cost about 6 s, of which ~1 s was the AI writing and 3-4 s was Spider waiting for the answer to sit
  still (stableMs 3000, pollMs 1000); a four-box form took 6 AI turns; a learned task still asked the AI once
  to read the result. Baseline 4.1: newsletter 19.3 s / 3 turns, four-box form 37.0 s / 6, price lookup over
  three pages 20.3 s / 3, the form again (learned) 10.6 s / 1. All runs right.
- Built (each a setting, on as shipped): quickFinish (take a whole JSON step the moment the site stops
  writing; poll 4x/s while it writes), batchSteps 6 (the AI may plan the obvious next steps; each planned
  control is found again by role+label before it runs; the plan stops at the first surprise; done/ask_user/
  Python/apps never ride along; goto/back end a plan), expectCheck ("expect" text looked for in page text
  and form values; tells the AI, stops plans and replays), replayFinish (learned tasks keep the lines that
  appeared after their last step; an exact replay finishes with last time's answer only when the page shows
  every one of them and every number/amount/address/link in that answer).
- After: newsletter 8.0 s / 2 turns, form 10.9 s / 2, price lookup 10.6 s / 3, form again 5.5 s / 0 turns;
  every run right, checked on the page. All four switched off: 19.4 / 36.9 / 20.3 / 10.6 s, the same as 4.1.
- Found on the way: the old autoAllow alias overrode a setting named in the same change (it ran after it);
  aliases now apply first. "Save" counts as agreeing, so tests that save a form allow that kind.
- Honest limits: the lab's test AI is cooperative and fast; real free AIs write slower (that part is not
  cut) and may plan less well. Accuracy is claimed as measured (no run got worse; more steps are checked).
- Found by the first full run (122 tests, 3 failures, all expectations of 4.1 behaviour, not wrong answers):
  test_07's hung AI was never asked because the task it used had been learned earlier and now finishes
  without the AI (the test turns replay off now); "Prove it"'s replay check required exactly one message to
  the AI (now one or none); practice mode's next card is the AI's planned click instead of the same step again
  (the test accepts either). test_52 now expects no AI message on an exact replay.
- Final, on the last commit: browser + helper suites 122/122 in 1023 s with tkinter (Python 3.12, Xvfb 1366x768):
  32 helper, 90 browser (new: 87 plans and a plan that stops, 88 a replay that finishes without the AI and one
  that must not); node: test_js_units 12/12, test_semantic_controls 12/12, test_settings 20/20 (4 new). Lab
  evidence 4.2.0 recorded by that run (see PROJECT-LEDGER.md). Nothing has run on Windows.

# Spider 4.3 (2026-12-18, branch spider/4.3-no-fixed-waits on top of spider/4.2-faster = 4.2.0)

Owner (2026-12-18 10:47): "Keep refining, speed, and accuracy", then "Preferably speed".
- Measured first: timing events on the Debug trail (`ai timing`: look/type/send/answer; engine `ready`, `think`,
  `observe`, `act`, `settle`, `newtab`, `expect`) and `BENCH_WHERE=1` in tests/bench_speed.py. 4.2's four-box
  form (10.9 s) was: AI writing 2.8 s, acts 2.9 s (of which the page settle 1.1 s), 0.8 s fixed wait before every
  message to the AI (`ready()` slept 800 ms each time), 0.25 s after every step looking for a new tab (1.3 s),
  opening the AI 1.1 s, 0.4 s after typing each message. Most of it was Spider's own fixed waits.
- Built: the quick page check (a MutationObserver that only notes the time of the last change; the Network
  domain on the work tab noting Document/XHR/Fetch start and end times; done when the tab isn't loading, no
  request the step started is running, and the page has been still for 400 ms; at least 700 ms if the step
  changed nothing yet or the network can't be watched; the 4.2 text-length rule still ends the wait unless
  something is loading); the same switch turns the other fixed sleeps into "check until true, at most the old
  time"; the start page loads while the AI page opens; a plan may end with a done the page must prove
  (`plannedFinish`: every step worked, the expect text shows, every data token of the summary is on the page
  or in the task); an exact replay doesn't open the AI's page unless it needs it; `done.failed` is never
  learned and shows "Could not be done"; noStartSecs 90 -> 30 for new set-ups.
- Found on the way: (1) after Spider detached and re-attached the debugger (the next task on the same tab), the
  Network domain was not enabled again, so the quick check could not see a slow save; `attach()`/`detach()` now
  forget the watcher and test_89 runs the slow save twice on one tab. (2) Requests the page starts long after
  the step (polling, chat apps) could have held the old rule for up to 5 s; only requests that start within
  1.5 s of the step, of a new page starting, or of that page finishing loading count. (3) The note showed
  "stopped" for 6 s after a STOP even when a new card was waiting (4.3 is fast enough to show one within 6 s):
  a waiting card comes first now (Spider Desktop 1.2.1). (4) test_46 waited a fixed 2 s for the resumed task to
  message the AI; it waits for the message now. (5) test_06 needs the AI's login page, but since 4.3 a task
  learned earlier no longer opens the AI: replay off in that test.
- Accuracy, measured: with the quick check off, a 3-second save is read too early ("Saving..."); with it on,
  Spider waits and reads "Saved on the server." (test_89). A page that never stops ticking still ends its wait
  in under a second (the old rule), and a button that moves to another page 0.3 s later is followed.
- Bench, final code (medians of 3; tests/bench_results.json), 4.2 -> 4.3 with the lab AI: newsletter 7.9 -> 2.7 s
  (2 -> 1 AI waits), form 10.9 -> 3.6 s (2 -> 1), price on a third page 10.6 -> 3.3 s (3), the form again 5.5 ->
  0.9 s (0); with the test AI made real-like (2 s before its first word, 20 ms a word): 11.8 -> 4.2, 13.9 -> 4.8,
  16.7 -> 9.1, 5.5 -> 0.9 s. Every run worked, checked on the page. One real-like price run took 19.4 s (10 s
  before its first look at the page); 9 more runs with every helper message traced did not show it again.
- Final, on the last commit: 124/124 in 650 s (32 helper, 92 browser); node 12/12, 12/12, 23/23; LEGO ok. The
  whole suite itself went from 1023 s (4.2) to 650 s.

# Spider 4.3.1 (2026-12-18, branch spider/4.3.1-five-fixes on top of spider/4.3-no-fixed-waits = 4.3.0)

Owner (2026-12-18): found Spider 4.3.0 in Drive; its history continued from 4.0 without the five 4.0.1 fixes,
and all five reproduced on 4.3.0. Then: "proceed with construction of the new massive update".
- Restored from Drive: spider-4.3-no-fixed-waits.bundle (complete history, 614,869 bytes) and
  spider-4.0.1-debug.bundle (SHA-256 70c145db... as recorded; its four prerequisite commits are on GitHub).
- Cherry-picked 9762377 onto c4c0c28. Merged by hand: engine-research (kept 4.1's crawlLinksPerPage slice and
  4.0.1's sameOrigin), spider_helper op_clicker_run (kept 4.1's 86,400 s ceiling and 4.0.1's note), both tests
  in ClickerLimitTests, versions (4.3.1 / helper 3.1.1 / Spider Desktop 1.2.2), docs (a 4.3.1 section instead of
  an out-of-order 4.0.1 one; PART 10 S7 drag check; the owner decision on "Stop if the target window changes").
  lego-data.js and LEGO-MANUAL.md regenerated with tools/make_lego.py.
- Found while merging: test_js_units never exited on 4.3. Since 4.1, ai.js imports debug.js, and debug.js opened
  a BroadcastChannel without unref, so any Node test that loads the engine hung (the 4.0.1 crawl test does).
  Fix: unref it, as records.js already did (no effect in browsers).
- Proof the restored tests guard the regressions: on pristine 4.3.0 the three restored helper tests error and
  the other 32 pass; the two JS tests need saveTrailNow and sameOrigin, which 4.3.0 does not have.
- Lab (Python 3.13 without tkinter, node 22): JS syntax all files ok; node test_js_units 14/14 (2 restored),
  test_semantic_controls 12/12, test_settings 23/23; helper 35/35 (3 restored); make_lego.py --check ok.
- Full lab suite on 3589eb5 (Python 3.13 without tkinter, Chrome for Testing 158, headless):
  `python -W default -m unittest tests.test_helper tests.test_spider2` = 127 run in 599 s, OK, 3 skipped
  (the Spider Desktop note tests, which need tkinter). 35 helper + 92 browser; no failures, no errors.

# Spider 5.0 (2026-12-18, branch spider/5.0-visual-overhaul on top of spider/4.3.1-five-fixes = 4.3.1)

Owner (2026-12-18): "proceed with construction of the new massive update" (the "MASSIVE modern visual
webcrawler spider overhaul"), after asking for an owner's section in the panel: a map and key "ON
EVERYTHING", every setting switchable and explained, developer tools and debug menus that a final version
can drop, "serial and fun stuff" at the bottom, and tips under each tab. Drive checked again first: the
notes "01 • What the owner asked for" set the bar (one place to ask, see the current step, stop it and find the
evidence; every SPHERE bubble leads to an action, a setup step or what is missing; say where a step goes
before it runs; say why a job waits). No rule, card or protection changed.
- Built (details in README, "What's new in Spider 5.0"): `theme.css` + `lib/look.js` (one look; Daylight
  Ops reaches derived tokens because they sit on `body`); `lib/emblem.js`; `lib/steps.js` (timeline);
  routes (`brain.ROUTES`, `routeOf`, `engine.signal({ next, route })`) and the why line (`waitWhy`,
  `waitSetting`); Evidence and See it in SPHERE buttons; the owner's bay (`lib/bay.js`, `bay.css`, dynamic
  import, so dropping the two files leaves a working panel); SPHERE `doHere`/`doCoverage` (50 of 50 nodes:
  45 actions, 4 setup steps, 1 missing) with panel actions over the live channel; MILLENNIUM rewritten on
  tokens with ports, four-colour meters, chains, blockers, a peek card and Escape (`status.js` `chainOf`,
  `blockersOf`, `chainEdges`, `usersOf`, pure); LEGO, Python workbench and the welcome page follow the look;
  help text for the 12 settings that had none (all 148 now explained).
- MILLENNIUM: group "Ask, see, stop, prove (5.0)" with UI-ROUTE, UI-STEPS, UI-WHY, UI-EVIDENCE, UI-DOHERE,
  UI-CHAIN, UI-BAY, UI-LOOK (108 pieces, 14 groups). Prove it records them: whole-task test (UI-STEPS,
  UI-ROUTE), views (UI-DOHERE, UI-CHAIN), Allow (UI-WHY), new "see" test (UI-EVIDENCE, UI-BAY, UI-LOOK).
  Lab tests 93 and 94 cover all eight. make_lego.py: new layer "The look (5.0)"; 63 code bricks, 11 layers.
- Found and fixed: 4.3.1's `sphere.state()` threw when asked before the map was built. In the new code,
  before it shipped: the last step stayed "next" after the task ended (`steps.track` now closes the open
  step on done and on idle); SPHERE's "Filled in on the Spider panel" note looked in the wrong element; the
  MILLENNIUM probe waited for an animation frame, which a background tab never gets; tile headers reused the
  page header's `.top` class; deep chain lines crossed tiles (now right edge to left edge, fainter); long
  pages showed a seam in the new backdrop (`background-attachment: fixed`).
- Self-test lesson: in the lab the panel is a background tab (timers about once a second), so the lab's
  automatic Allow came before a 100 ms poll could read the why line. The Allow test now reads it inside the
  mission update (`engine.ui.mission`), restored in a `finally`.
- Lab (Python 3.13 without tkinter, node 22, Chrome for Testing 158): JS syntax all files ok; node
  test_js_units 14/14, test_semantic_controls 12/12, test_settings 23/23, test_look 22/22 (new); helper
  35/35; make_lego.py --check ok. Lab tests 93 + 94: OK. Self-test (test_47) + LEGO (test_62): OK, every
  5.0 piece recorded as passed.
- Screens checked with Playwright at 1366×768 (panel 420 wide), dark and light: panel, owner's bay,
  MILLENNIUM (chain, peek), SPHERE, LEGO, workbench, welcome; no page errors, no console errors.
- Full lab suite, first run on the uncommitted 5.0 tree: 129 run in 694 s, 3 failed, 3 skipped.
  - test_93: the Evidence button left the last search's rows on screen until the new search answered. In
    a full run the ledger is long and the sheet had been opened before, so the test read another task's
    rows. "Prove it" had the same race, so on a PC with a long ledger it could have marked UI-EVIDENCE red.
    Fix: Evidence clears the list at once, only the newest search draws (a counter), and the list says
    which search its rows answer (`#silklist` `data-query`). The self-test and test 93 wait for that, and
    test 93 now checks that the old rows go in the same moment as the click.
  - test_94: a knock-on from 93. Test 93 failed before closing the ledger sheet, a full-screen layer that
    then covered the switch test 94 clicks. Test 93 now closes it in `finally`, and test 94 closes any
    sheet before its real clicks.
  - test_24 (link that opens a new tab): did not fail again, alone or in order with tests 01-24. The
    old failure dump cut the state at 3000 characters and so showed only older tests' log lines. Dumps
    now show the state without the log, then the newest 25 log lines.
- Also before the second run: MILLENNIUM lines run between the sides of the two pieces that face each
  other (to a piece on the left they no longer loop round the board), with a check in test 94 that no line
  leaves the board; the bay's map refreshes only while it is open and the panel is on screen; the CDP
  console says when no web page is open and sends nothing when its use cannot be written in the ledger
  (its warning promises that); the welcome page still said 4.3 and now reads the manifest's version.
- Full lab suite, second run, on d822458 (Python 3.13 without tkinter, Chrome for
  Testing 158, headless): `python -W default -m unittest tests.test_helper tests.test_spider2` = 129 run in
  610 s, OK, 3 skipped (the Spider Desktop note tests, which need tkinter). 35 helper + 94 browser; no
  failures, no errors; test_24 passed. Lab evidence 5.0.0: 98 records (90 + the 8 new pieces), all
  passed except the 9 Windows-only desktop pieces, which are "not testable here" as before. Node:
  test_js_units 14/14, test_semantic_controls 12/12, test_settings 23/23, test_look 22/22;
  `make_lego.py --check` ok. Still Linux lab only: nothing has run on Windows or the HP.
- Delivered (2026-12-19): Spider5.0.0.zip (git archive of b4060cc, prefix Spider2/) and a git bundle of 5.0
  and the 4.x branches, both sent to the owner in the chat; a private preview page with screenshots; the
  branch pushed to GitHub with the owner's permission.

## 2026-12-19: Spider 5.1, the SPHERE website can show what Spider is doing (after the owner's yes)

- Why: the SPHERE website's Revision L ("Living Network", sphere-site repository, branch
  `sphere/rev-l-living-network`) puts Spider on the sphere, with a beacon that can say what Spider is doing.
  5.1 is the Spider half of that. It is off as Spider ships.
- New setting `sphereSiteState` (Connected apps, "Show what Spider is doing on the SPHERE website"): a
  protection, off; turning it on asks for one more click, and the Careful preset turns it off again (like
  phone details). 149 settings.
- `engine.shareSphere()` writes `{ state, step, route, at }` to `chrome.storage.local` "sphereLive" only while
  the setting is on, and only when the state, step or route changes. The route is given only when there is a
  next step, as in the mission box. The panel removes the record when the setting goes off and writes idle
  when it closes.
- `sw.js` keeps "sphereShare" (one yes or no) in step with the setting, on every settings change and at
  start. So `sphere-bridge.js`, which runs in the website's own process, never reads the settings. The
  bridge cleans the four fields again (known words only, step 0 to 999, no time in the future) and adds
  `sharing` and `live` to its `state` messages, plus a new `live` message when either changes.
- Debug page Health has a "SPHERE website" line. In the owner's bay, the website's map entry says which way
  it is set, and its settings button now opens Connected apps.
- Found on the way: the website's list of routes lacked Spider's `you` route (a question for you), so it
  would have shown no route. Fixed on the website side, with a check.
- Tests: Node 60/60 (test_settings: the Careful preset turns it off; turning it on is "caution");
  `make_lego.py --check` ok; new lab test 65b. Full lab suite: `python -W default -m unittest
  tests.test_helper tests.test_spider2` = 130 run in 616 s, OK, 3 skipped (Spider Desktop note tests, no
  tkinter). Lab evidence 5.1.0: 98 records, none failed, 9 Windows-only pieces "not testable here".
  Also checked outside the suite, with the real extension and the real Rev L page in one Chromium: off as
  shipped (a setup step that names the switch), yes, "Spider: working in Windows, step 3", "waiting for you,
  step 4" with the route "you: a question, and nothing runs", then off again, with no page errors and none
  of the task's words on the page.
- Branch `spider/5.1-sphere-live`, on top of `spider/5.0-visual-overhaul` (7ac5404). Pushed to GitHub on
  2026-12-19 with the owner's yes, as was the website's `sphere/rev-l-living-network` (not merged: merging
  publishes the site). Install package Spider5.1.0.zip sent to the owner. Still Linux lab only.

## 2026-12-19: Spider 5.2, the spider you can watch on the page

- Why: the owner looked at 5.0 and "didn't see any of the functional visual spider actually moving around in
  real time"; the owner hoped to "see it move to links", with a body that looks "like a really cool Webcrawler
  functionally running around doing things". 5.0's living emblem lives in the panel; nothing moved on the page.
- `lib/crawler.js` (new, self-contained, injected like `dom.js` into the ISOLATED world; state on
  `globalThis.__spiderCrawler`): one `#spider-crawler-host` box (`all: initial`, fixed, `pointer-events: none`,
  `contain: strict`) with a closed shadow root and a canvas. An eight-legged spider: body and head with a glow
  in the emblem's state colours, legs with knees solved per leg (`knee`), an alternating gait (two groups of
  four, `LEGS`), a curved walk (`bez`, `bezDir`) whose time is bounded per speed (`SPEED`, `walkMs`), a turn on
  the spot before a big turn. Moods: drop in on a thread, scan, walk, tap (the leg strikes at `strikeMs`, with
  a ripple), type (drum; a secret always drums 8 beats), brace (scroll), drag, ask (waits beside what a card is
  about), think, paused, happy (a small web), hurt (a shake), leave (climbs its thread). Silk threads tie the
  things used, in page coordinates, and fade within 2 minutes. `standAt` picks where it stands: four sides,
  scored by room on the screen, whether its body would cover another control (`elementFromPoint` +
  `closest(CONTROL)`, the target itself excluded), whether that side runs along the target and whether it is
  the near side; a big area: it stops short of the point instead. `inview` (read-only) lists the observed ids
  wholly on the screen, for the test walk. It answers `hide` after two frames, so screenshots never show it.
- `lib/engine-crawl.js` (new Engine brick `Crawl`): `crawlStart/Stop/On/Calm/Opts`, `crawlTell(op, a, {wait, tab,
  as})` (fire-and-forget, or wait at most `wait` ms with a 50 ms STOP tick, never polling fast: background
  tabs throttle timers), `crawlBefore` (walk, then measure the target again and restart the quick page
  check's clock), `crawlTap`, `crawlState` (sent from `signal()`, only on a change, only during a task),
  `crawlMoved` (new tab), `crawlTour` (the bay's Test walk; idle only; taps the air; nothing clicked).
- `engine.js`: the brick is mixed in; `runAgent` starts and stops it (stop after the last state went out)
  and sends `look` before the first observe; `approve` sends it to wait beside the thing; `act` walks before
  click, double and right click, hover, type, select and drag, taps before clicks, drums while typing,
  braces on scroll, scans on read and find; `look()` hides it for the screenshot. `followNewTab` sends the
  old tab's spider away.
- `tab.js` `crawl()` (never throws; Spider's own pages by Runtime.evaluate as for `dom()`); `dom.js`: the
  quiet observer ignores records that only add or remove the spider's box, and `rect` returns w and h.
  `panel.js`: the `spider-crawler` port, accepted only while a task runs (so it leaves when the panel closes
  or Spider reloads); `window.spider.pageSpiders()` for the tests.
- Settings (Look and feel): `pageSpider`, `pageSpiderSpeed`, `pageSpiderSize`, `pageSpiderLook`,
  `pageSpiderSilk`, `pageSpiderSystemCalm`; "Less motion" explains it; the Debug preset uses the slow walk.
  155 settings in 20 groups. Debug page Health row "Page spider". Owner's bay: map node and line, tip, Test
  walk in Developer tools, the version history (5.1 and 5.2 were missing) and one more "Spider says".
  MILLENNIUM `UI-CRAWL` (109 pieces), proved by the self-test's approve test and lab test 95. LEGO: hands and
  engine layers, flow step "It does the step like a person".
- Found on the way, with real-extension captures (the lab harness, frames from CDP screencasts):
  - Standing at the near edge of the email box covered the Subscribe button beside it: replaced by `standAt`.
  - In a list it stood on "Red widget" below its target: added the control check and the four-side score.
  - Waiting on the spider with 15 ms timers stalls in a background tab: replaced by a promise race.
  - The quick page check's clock started before the walk, so it could end too early: `crawlBefore` restarts
    it after a real walk.
  - A capture script wrote its frames into the repository (`os.chdir`): moved out, path made absolute.
  - The full lab run caught a name clash: the brick's first name for `crawlTell` was `crawl`, the name of
    "Read a site" (engine-research.js), and `Object.assign` let the later brick replace it without a word, so
    Read site broke (lab test 11). Renamed, and a new Node test fails if any brick replaces another brick's
    method or one written in the Engine class.
- Tests: Node 64/64 (four new in test_js_units: walk times are bounded and grow with distance; legs, gait
  groups, knee side and lengths; where it stands; no Engine brick replaces another's method). Lab test 95 (newsletter task: two real walks, the click
  only after the walk, the button never covered, it stands beside the button, the quick page check still
  says "still" in under a second, it leaves and no port is left; a vision task: hidden for every screenshot;
  Less motion: no walking; switched off: never drawn and the task works the same; Test walk: the page does
  not change and the spider leaves). `make_lego.py --check` ok. Full lab suite: `python -W default -m unittest
  tests.test_helper tests.test_spider2` = 131 run in 738 s, OK, 3 skipped (no tkinter). Lab evidence 5.2.0: 99
  records, none failed, 9 Windows-only pieces "not testable here"; UI-CRAWL GREEN. Still Linux lab only.
- Branch `spider/5.2-page-spider`, on top of `spider/5.1-sphere-live` (056074a). Local only until the owner
  says to push it.
- Delivered (2026-12-19): Spider5.2.0.zip (git archive of 967d00f, prefix Spider2/); a 26-second video recorded
  from the real extension on the lab pages (the widget store at the Slow walk, the delivery form at Normal,
  captions from Spider's own log); and a private demo page that runs the unchanged `crawler.js` on a made-up
  shop with sample data, with the six Look and feel switches and an Allow card.

# Spider 6.0 (2026-12-19): the swarm, more brains, remote control, and a switch for every limit
- Why: the owner, after 5.2: "Add more moves and functions try to perfect it and swarm capabilities and extra
  brains that can be default pre intelligence, capable of being set to chosen brain also capable of being
  controlled via phone/message/sphere and anything that has been restricted needs a toggle to un restrict with
  the extensive debug menu actively relaying updates as well as any other feature that I might've missed".
- Page spider, more moves (`crawler.js`, `engine-crawl.js`): double tap, held right tap, stomp with the key's
  name, reach for a hover, leap (bounded by the longest walk), climb out before goto/back and drop onto the new
  page, a ring while Spider waits, a flinch on a failed step, bubbles, a free spot to drop in on, a step off the
  result at the end, the quiet-page safety net and the Test walk's count as settings, and a numbered badge per
  swarm worker. Lab test 96 checks each move follows its real step.
- Brains: `lib/instinct.js` (Spider's own brain: the plain steps a task names, never a guess, hands the rest to
  the AI with what it did; can be the brain itself), `lib/local-ai.js` (`LocalChat` for Ollama and OpenAI-style
  servers, this PC only unless `localBrainRemote`, every send in the ledger first), `brainChoices()` (which
  brains may plan and which may answer). Settings: `preBrain`, `localBrainUrl/Kind/Model/Images/Remote`.
  Lab tests 97 (own brain) and 98 (local AI, both APIs, a remote address refused, not running asks you).
- Swarm: `lib/engine-swarm.js` (Engine brick `Swarm`: workers made with `new this.constructor({worker})`, tiled
  windows or tabs, one AI chat tab each, cards in turn with the worker's number, STOP and Pause for all,
  `SWARM` ledger lines, `swarmCounts()`), the panel's Swarm mode and board. Settings `swarmMax` (up to 16),
  `swarmTasks` (up to 200), `swarmWindows`. Found: the panel refused a worker's page spider port (it kept the
  port only while the coordinator crawled, which it never does); fixed with `anyCrawling()`. Lab test 98s (badges,
  card turns, STOP; its card part needed two clicks per task because the samePage skip drops the Open step).
  Found by the first full 6.0 lab run (135 of 136 passed): a swarm task that names no page started on the AI's
  chat page ("Nothing to do") when Spider's own AI window was the last window used, because the swarm read the
  focused window's tab without Go's rule. Fixed: `lookingAt()` in panel.js, shared by Go and the swarm (never
  Spider's AI window; then the website tab used last). Test 98s now makes the AI window the last one used first;
  it failed that way before the fix and passes after it. The second full run (135 of 136) failed test 65 once,
  a race in the test, not in Spider: it read SPHERE's spin line the moment the website finished, but a SPHERE tab
  in the background only changes that line on its one-second check ("0 of 2 turns"). The test now waits for
  both lines (passed 3 of 3 alone).
- Found while recording the 6.0 demo on a small screen: Chrome refused the second swarm window ("Bounds must be at
  least 50% within visible screen space") and that task failed. `tileFor()` kept a 640-pixel grid and 420 by 360
  windows whatever the screen, so a 13th window on the HP at 125% would have been only 41% on it (34% at 150%).
  Now every window Spider opens is cut to the screen and put wholly on it (`fitWindow()` in util.js: the swarm's
  tiles, Spider's AI window, which 5.2's demo found refused on a short screen, and the panel's own pop-out window,
  which was 860 tall), and a box the screen still refuses opens anyway, placed by Chrome (`createWindow()`, also
  for the service worker's windows). Node: four new tests (every swarm window on the screen, 1 to 16 at once, six
  screens; the fallback; swarm task lines and counts). Lab test 98w: Chrome itself refuses a box mostly off the
  screen and `createWindow` opens it; the AI window and the pop-out fit.
- Remote control: `lib/remote.js` (`parseCommand`, `mayRun`, `statusText`, `helpText`, `RemoteLink` with backoff,
  the per-minute limit, old commands and its own answers left alone), the panel's remote section (`runRemote`,
  `doRemote`, answers from afar pressing the card's own button, tasks from afar in a new tab, the brain from afar,
  the PIN lock, REMOTE ledger lines), `sphere-bridge.js` and `sw.js` (`sphereCommands`), Spider's SPHERE page
  (Stop, Pause, Resume), the website copy in `site/`, `notify.js` (`replyHint`, the access token), MILLENNIUM
  RC-REMOTE, the lab's ntfy stand-in (`/ntfy/<topic>`, `X-Test-Age`). Found: a wrong PIN with letters ("99zz
  status") was read as a command, not a wrong PIN (fixed: a token with a digit before a known command is a PIN
  try; "2024 was great" is not); the lab's `/ntfy/<topic>` paths were refused as topics (any path is allowed
  now, never a query); the first lab run hit the 20-a-minute limit (the test raises it; the limit has its
  unit test). Lab test 98t; Node tests/test_remote.mjs.
- Every limit a switch (owner directive since 4.0): `remoteCatchUp` (read commands sent while Spider was closed,
  up to the age limit), `remoteHere` (tasks from afar may use the tab you left open), `sphereSiteDetails` (the
  website may also show the task and next step: `engine.siteWords()`, the bridge's `sphereDetails` yes, the
  website keeps them only then), PIN tries and lock time, check interval, age, rate, swarm sizes. "Careful"
  missed every 6.0 protection (remote*, `localBrainRemote`): it puts them back now, and a Node test loosens every
  protection at once and checks Careful clears `loosened()`. "Fully autonomous" says what it leaves alone.
  187 settings in 22 groups.
- Debug page: Health rows Brains, Local AI, Swarm, Remote control (and the SPHERE row says when details are
  shared), the now-facts (brains, workers, page spiders, remote), live chips with a filter, tips per tab;
  secret keys from the registry. Lab test 82 extended; 98t checks the Remote control row and events (never the
  PIN or the topic).
- Owner's bay: map parts Spider's own brain, Swarm, Your phone, Local AI, four line kinds, live status, a taller
  map; 6.0 history, sayings, Swarm tips.
- "Prove it on this PC": `swarm` (two tasks at once by Spider's own brain: AG-SWARM, AI-OWN), `remote` (Spider's
  SPHERE page into the ledger, the real listener on a local topic under the shipped rules: RC-REMOTE), `localai`
  (the helper's Ollama stand-in: AI-LOCAL; your own local AI only reported). Lab test 47 expects them.
- Website (sphere-site, branch `sphere/rev-l-living-network`, commits fddbded and a1a1cca, on GitHub since 2026-12-19): Spider's Stop,
  Pause, Resume and "What's it doing?" buttons, and the task and next step line, each only when Spider says
  its owner allowed them. Smoke test and checks: 265 passed, 0 failed.
- Version 6.0.0; LEGO: instinct.js and local-ai.js in Brains, engine-swarm.js in Engine, remote.js in Runs on its
  own, the flow step "It thinks of ONE step" (69 code bricks, 113 capability bricks).
- Verification (Linux lab only; nothing has run on Windows): final full run `python -W default -m unittest
  tests.test_helper tests.test_spider2` = 137 run in 840 s, OK, 3 skipped (no tkinter). New: 96, 97, 98, 98s,
  98t, 98w; 47, 65, 65b and 82 extended. Node 94/94 over the six suites (new: test_brains, test_remote, window
  fitting and swarm units; the 6.0 switches test in test_settings). `make_lego.py --check` ok. Lab evidence
  6.0.0: 103 records, none failed; 9 Windows-only pieces "not testable here"; AG-SWARM, AI-OWN, RC-REMOTE,
  AI-LOCAL and UI-CRAWL GREEN. Runs before it: 135 of 136 twice (98s: the real bug above, fixed; 65: the race in
  the test, fixed), then 136 of 136 before the window fix. The welcome page's window button checked by hand in
  the lab (440 by 600 on an 800 by 600 screen).
- Demo: a recording from the real extension in the lab (swarm of two, each window by Chrome's own screencast,
  the phone's real exchanges through the ntfy stand-in: refused without the PIN, the swarm's status with it,
  idle afterwards), made into a video (Spider6.0-swarm-demo.mp4, sent to the owner).
- Delivered (2026-12-20): Spider6.0.0.zip (git archive of 929faf9) and Spider6.0-swarm-demo.mp4, sent to the
  owner. The zip was unpacked and tested on its own: extension folder identical to the tested one, Node 94/94,
  `make_lego.py --check` ok, helper 35/35, lab 01, 47, 98s, 98w. The owner then asked for more live capabilities
  (6.1) and to keep building toward 10.0 before the next HP test, with a download at each version.

# Spider 6.1 (2026-12-20, branch spider/6.1-live on top of spider/6.0-swarm-brains-remote = d58d995): live from afar, and live on every screen
- Why: the owner, while 6.0 was being finished: "Need more live capabilities while you're at this". Promised: a
  live feed of each step to the phone, a live picture of the work tab on request, live pictures of every swarm
  window in the panel, and more live information on the SPHERE pages, each behind its own switch with a safe
  default. Then: "Make sure you resume any tests I accidentally made you overlook by interrupting" (done: the 6.0
  lab tests that were running were rerun), and keep building toward 10.0 before the next HP test, with a
  download at each version.
- Live feed (`lib/live.js`, pure): `LiveFeed` gets every `signal()` through `ui.feed(live, patch)` (workers through
  `workerUi`), batches lines (at most one message every `remoteLiveEvery` seconds; a waiting card, the main
  task's end and "the feed is off now" at once; a waiting card left to the phone alert when that alert goes to
  the same topic), numbers and step kinds only without `phoneDetails`, `siteWords()` (moved to util.js) with it.
  `remoteLive` off / asked / always (caution); phone commands `live` and `quiet` (`quiet` needs no PIN). One
  ledger line per task, `LIVE T-n :: N messages to your phone`. Found by its Node tests: the rig shared one
  `live` between the main task and the workers (fixed in the rig); the swarm's end was not urgent (`hurry`);
  the ledger counted 1 of 2 messages when a send was still on its way (now awaited; the test fails without it).
  Found in the lab: own-brain steps had no step number in 6.0 ("step ?"); every `step++` now signals it.
- Picture (`engine.livePicture()`, `tab.held()`): held tab by CDP, else `captureVisibleTab`, else held just for
  it (`screen`), 4 s at most; never a non-web page or one the Never/Only lists refuse at that moment. `screen` and
  `screen N` (phone only, `remoteScreens` typed YES, PIN), sent as ntfy attachments (`RemoteLink.sendPicture`,
  RFC 2047 `headerWord()`), `SCREEN from phone: N :: Sent 1 picture (#2).` in the ledger. The helper's ntfy
  stand-in takes files (`ntfy_store`, `/ntfy-file/<id>`, `do_PUT`).
- Live wall (`panel.js` wall*, `#sw_wall`, `liveWall`, `liveWallEvery`): one picture at a time, at most one every
  0.6 s, only while the panel is in front, never holding a tab for it; grey with the reason when a page cannot be
  drawn; a finished worker keeps its last picture, dimmed; a late picture from a switched-off wall or an earlier
  swarm is dropped; the setting applies at once (`applySettings`). Self-test piece `wall` (hooks.wall: force and
  state, because the lab's panel is a background tab).
- SPHERE (`sphere.js`): workers on lines of their own (`seeWorker`, `renderWorkers`; the "Spider now" card no
  longer flips between them), "Recent steps" (`noteStep`, `renderTrail`, from `R.emit('state', {live, ran})`),
  task nodes flash per worker; `window.sphere.state()` has `workers` and `trail`. The website hears the swarm in
  numbers (`shareSphere` `rec.swarm`, `sphere-bridge.js cleanLive`); sphere-site Rev L commit 3be59b8 shows them
  (cleaned again: 1 to 99, parts never above the total), on GitHub (branch only). Test 65b now starts from an
  empty `live`, so an earlier test's swarm cannot add numbers to what it checks.
- Debug page: the Remote control row (live mode, messages, pictures; pictures on is LOOK), now-facts Live feed,
  Pictures to your phone, Live wall; `live` events at level 1 (everything that leaves this PC is in the log).
  Owner's bay: 6.1 history, the phone, swarm and website parts, a tip, a saying.
- Found by the first full 6.1 lab run (140 run, 1 failed: 98u): test 98t ends with remote commands locked
  after wrong PINs, and the lock (in the panel's memory, 10 minutes) carried into 98u, whose "screen" was
  refused as locked. Alone, each test passed. The real gap: nothing but waiting lifted the lock, not even the
  owner at the PC. Now a new PIN or switching remote control from the phone off lifts it at once
  (`followRemoteLock`, Settings only), `UNLOCKED at the PC: the PIN changed` in the ledger; 98t checks that
  another setting keeps it locked and a new PIN unlocks it; 98t then 98u pass together.
- Found by the second full 6.1 lab run (on a slower machine, 1007 s; 140 run, 2 failed: 55 and 99zz):
  - 99zz worked in a "Blue widget" page that no test had opened for it, so it finished in one step with no card
    to press. Cause: 98u (new in 6.1) runs a swarm and left the swarm's two windows open; one of them was the
    last window used, so 99z's task (which names no page) started in it and moved it to the blue widget, and
    99zz found it there. Run 1 hid this because 98u stopped before its swarm. 98u now closes its swarm's
    windows, and the lab opens each tab the way a person does: in the window they are using, focused.
  - 55 read an earlier schedule's result: the browser's alarm was slow on that machine, the test waited only
    15 s for its task to start, and the new schedule had the same id as one the self-test had just removed
    (ids were "highest in the list + 1"), so even the id check passed. The real gaps, now fixed in
    `lib/schedule.js`: ids are never given twice (a `scheduleSeq` counter remembers the highest ever given),
    and removing a watch forgets its page snapshot (`watch:<id>`), which a reused id would have compared
    against. Node test for both. Test 55 waits up to 2 minutes for its task to start and for its own result,
    and removes its schedule and the tab it opened, pass or fail.
- Pieces RC-LIVE, RC-SCREEN, UI-WALL, UI-TRAIL (117). Settings 192 in 22 groups. Version 6.1.0; LEGO: live.js in
  its layer (70 code bricks, 117 capability bricks).
- Verification (Linux lab only; nothing has run on Windows): third full run `python -W default -m unittest
  tests.test_helper tests.test_spider2` = 140 run in 915 s, OK, 3 skipped (no tkinter). New: 98u, 98v, 98x;
  47, 65b and 98t extended; 55 hardened. Node 109/109 over the seven suites (new: test_live; schedule ids in
  test_js_units). `make_lego.py --check` ok. Lab evidence 6.1.0: 107 records, none failed; 9 Windows-only
  pieces "not testable here"; RC-LIVE, RC-SCREEN, UI-WALL and UI-TRAIL GREEN. Runs before it: 139 of 140 (98u:
  the remote lock, fixed) and 138 of 140 (55 and 99zz: schedule ids and the lab's leftover swarm windows,
  fixed); the six tests involved then passed in order on their own (55, 56, 98u, 99, 99z, 99zz). The website
  half: sphere-site 3be59b8, its smoke test 269 passed, on GitHub (branch only).
- Demo: a recording from the real extension in the lab (a swarm of two; the panel and SPHERE by Chrome's own
  screencast; the phone's real live feed, a "screen" asked from the phone and both pictures back within about a
  second, through the ntfy stand-in), made into a video (Spider6.1-live-demo.mp4, sent to the owner). Seen while
  making it: with two workers the live wall's tiles take two of three columns (`auto-fill`), so each picture is
  small; for the next version.
- Delivered (2026-12-20): Spider6.1.0.zip (git archive of a468762) and Spider6.1-live-demo.mp4, sent to the
  owner. The zip was unpacked and tested on its own: extension folder identical to the tested one, Node 109/109,
  `make_lego.py --check` ok, helper 35/35, lab 01, 47, 98u, 98v, 98x.

# Spider 6.2 (2026-12-20, branch spider/6.2-web on top of spider/6.1-live = 938b044): Spider's web
- Why: the owner's complaint about 5.0 ("I was really hoping I would see it move to links and it body would look
  like a really cool Webcrawler functionally running around doing things") was answered for tasks by 5.2's page
  spider, but Read site, the one mode that really crawls a web, still showed only log lines. 6.2 draws the crawl
  while it happens, from what Read site really does: motion follows real events.
- Model (`lib/web.js`, pure): `SiteWeb` takes the crawl's events (`start`, `links`, `go`, `read`, `fail`, `skip`,
  `end`; `engine-research.js crawl` says them through `webSay()`, which never lets a drawing problem stop a read).
  Knots, the tree of how each page was found, cross threads (300 at most), `crawlWebMost` knots at most (more
  links counted on their page). `layout()` radial: depth d on ring d of the deepest so far; slices weighted by
  what each page holds. `route()` along the threads; `snapshot()`/`load()`.
- Board (`lib/web-draw.js`): `WebView` on a canvas in the panel (`#webboard`) and, bigger, on SPHERE
  (`#webcard`). The spider (`emblem.js drawSpider`) walks the real route at each `go`; new knots grow out of
  their page; a deeper ring slides the others inward. Nothing moves between events; Less motion: nothing moves at
  all. Names placed without covering each other. Click a knot for its page; double-click opens it.
- SPHERE: hears every event (`R.emit('web', {ev, seq})`), asks for `web-sync` (a snapshot) when it joined late or
  missed one.
- Switches: `crawlWeb` (on) and `crawlWebMost` (150), Research and reading sites. 194 settings in 22 groups.
- Proof: MILLENNIUM UI-WEB (118 pieces); "Prove it" piece `web` (the garden site, 9 pages); lab test 98y; test 47
  expects UI-WEB; Node tests/test_web.mjs (11; four drive the board on a stand-in canvas with a hand-moved clock);
  CI runs it. Debug page: "Spider's web" fact. Owner's bay: a map part with live status, key line, two tips,
  history, a saying. LEGO: web.js and web-draw.js in "The look".
- The helper's test site gained `/garden/` (16 pages: a missing page, a robots.txt-refused page, a zip, another
  site's link, cross links, and a thin page whose words its own script writes, so it is read in Spider's window).
- Seen in the screenshots and fixed before release: the outer ring sat empty (rings were sized for the crawl's
  depth limit, not the web); a reading page's name covered the hub's; the panel's summary ran off the edge.
- Found by the new tests and fixed: a walk to a page found a moment before could be dropped (the drawn places
  lagged a frame behind the web; a Node test fails without the fix); walks and frames were counted across reads
  (now per read); the garden's thin page had no more words in a browser than in a plain fetch, so it never
  turned blue (now its script writes them); 98y's first wait could match the previous test's finished web (now
  it waits for this read's hub).
- The 6.1 note "the live wall's tiles take two of three columns": now `auto-fit`, so two tiles fill the width.
- First full 6.2 lab run: 141 run in 956 s, OK, 3 skipped (no tkinter); lab evidence 6.2.0: 108 records, 99 passed,
  9 Windows-only "not testable here", none failed; UI-WEB GREEN. After it, two refinements (then a second full
  run, below): switching `crawlWeb` off now clears SPHERE's web too (the panel sends an empty web; 98y checks it),
  and a read you stopped ends with the spider resting in grey (only a read that went wrong ends red, hurt).
- Second full run: 140 of 141. 98y's last check still expected a switched-off web to keep its knots (it is now
  cleared on purpose); the check was fixed and 98y passed on its own. But that run's lab evidence said every piece
  passed, UI-WEB too. So the lab itself had a bug:
- Found in the lab itself (tests/test_spider2.py, not Spider): `tearDown` recorded each lab test from
  `self._outcome.success`, which unittest (Python 3.11 and later; this lab runs 3.13) sets to True at the start of
  each part of a test, tearDown included: every lab test went into the lab column as passed, failed or skipped.
  No shipped evidence hid a failure (each came from a fully green run), but since 5.0 (this lab has no tkinter)
  DK-NOTE and DK-CONFIG were green in the lab column from skipped tests 71, 72 and 83. Now `outcome()` reads the
  test's own failures, errors and skips (subtests too; a probe checks a failing, an erroring, a skipped, a
  failing-subtest and a passing test); a skip is "not tested here" with its reason (YELLOW), never a pass or a
  failure. Run three was stopped at the start for this; run four (141, OK) showed the skip problem (skips became
  red), fixed as above.
- Run five: 140 of 141, and the fixed lab showed it at once: 98t's "the PIN is never written down" check found
  the lab's wrong PIN, 4321, inside a random hash of a ledger line (`bba4321d...`), and RC-REMOTE, POL-RISKY and
  NOTE-SEND went red. Not a Spider bug: 98t's two PIN checks now read what the lines say without their hashes
  (`silk_text()`, as 98u already did), and the Debug log's check looks for the PIN as a number of its own.
- Verification (Linux lab only; nothing has run on Windows): sixth full run `python -W default -m unittest
  tests.test_helper tests.test_spider2` = 141 run in 964 s, OK, 3 skipped (no tkinter). New: 98y; 47 expects
  UI-WEB. Node 120/120 over the eight suites (new: test_web, 11). `make_lego.py --check` ok. Lab evidence 6.2.0:
  108 records, 97 passed, none failed, 11 "not tested here" (the 9 Windows-only pieces, and DK-NOTE and DK-CONFIG,
  whose lab tests need tkinter); UI-WEB GREEN.
- Demo: a recording from the real extension in the lab (Read site on the sample garden site, 16 pages, 0.9 s
  between pages; the panel and SPHERE by Chrome's own screencast; a click on the Roses knot at the end), made into
  a video (Spider6.2-web-demo.mp4, 31 s, sent to the owner). Seen in it: the last page read (the garden's thin
  page, read in Spider's window, so blue) ends under the resting spider, so no blue knot shows at the end.
- Delivered (2026-12-20): Spider6.2.0.zip (git archive of 87d40c2) and Spider6.2-web-demo.mp4, sent to the owner.
  The zip was unpacked and tested on its own: extension folder identical to the tested one, Node 120/120,
  `make_lego.py --check` ok, helper 35/35, lab 01, 11, 47 and 98y.

# Spider 6.3 (2026-12-20, branch spider/6.3-changes on top of spider/6.2-web = 02964b1): what changed
- Why: 6.2 drew Read site's crawl but forgot it the moment the next read began. The most useful thing a crawler
  can say the second time is what is different. 6.3 gives the web a memory, and a schedule that reads a site
  again and speaks only when something changed. Motion still follows real events: a ring pulses once, when the
  read finds that page's change.
- Memory (`lib/web-memory.js`, pure): one record per site (origin) in chrome.storage.local, on this PC only: for
  each page its address, title, an FNV-1a code of its words and one per line, its length, or why it failed, or
  only that its link was seen. Never the words; the new lines a report shows are taken from the page as it is
  now. `pageChange()` says new / read for the first time / changed (with new lines, lines gone, an old title) /
  the same / now fails / works again; `merge()` (a link seen never hides a page read; 3000 pages a site at most),
  `tally()` (with "not checked this time"), `sayChanges()`, `changeReport()`, `saveMemory()` (the oldest site
  forgotten past `crawlRememberSites`), `forgetMemory()`.
- Crawl (`engine-research.js`): loads the site's record, compares each page as it reads it (the page it was found
  on decides new against read for the first time), sends the change with each `read`/`fail` event, writes "WHAT
  CHANGED SINCE ..." at the top of the file, marks the result's lines, puts the counts in the silk (`CHANGES`),
  and saves the record even for a read you stopped.
- Web (`web.js`, `web-draw.js`): knots keep their change; `changeLine()`; rings (new mint, changed orange, fails
  red dashes, back mint dashes) that pulse once when found (none with Less motion); `showChanges()` writes the line
  and the rings' key under the board (`#web_chg`) and on SPHERE (`#w_chg`); a click names the change.
- Schedule kind `site` (panel `siteOnce`): Read site, then a notification of its own kind (`site`) only when
  something is new, changed, failing or working again; "no change: ..." otherwise; the form's "Pages to read at
  most"; SPHERE's schedule card and the graph say "reads".
- Switches: `crawlRemember` (on), `crawlRememberSites` (50), `crawlChangeLines` (8), `crawlChangeIgnoreNumbers` (off;
  on: a line's numbers are left out when comparing; changing it starts each site afresh, and the read says so):
  198 settings in 22 groups.
  Debug page: Storage "Sites' webs" and "Forget the sites' webs" (typed YES), "What changed" fact. Owner's bay:
  "Site memory" map part, tips, history, saying. LEGO: web-memory.js in "The look".
- Proof: MILLENNIUM UI-CHANGES and SCH-SITE (120 pieces); "Prove it" piece `changes`; lab test 98z; test 47 expects
  both; Node tests/test_webmem.mjs (6) and three more in test_web.mjs (14); CI runs test_webmem. The helper's garden
  site gained a changed version (`/garden/flip?v=1|0`: Ponds new and linked from the start page, a new line on
  Roses, About gone).
- Found by the new lab test and fixed: the first read's sentence was worded three ways (one now); the schedule's
  200-character note cut off the page that works again behind two changed pages (changes are now named most
  important first); a site alert went out as "A page you watch changed" (it has its own kind and words now); test
  98y began to see "read for the first time" because all lab pages are one site that earlier tests read (it starts
  from a forgotten site now); the Debug page said "codes only" though titles are kept (it says so now). Two wrong
  expectations in the new test itself: the schedule form's "When" has no daily-minutes value (it uses "Every day
  at..." now, at a time 12 hours away), and a page that still fails counts as the same (17, not 16).
- Seen in the first recording of a second read (panel and SPHERE screenshots) and fixed: a page that now fails
  was named by its address (it keeps the title Spider read before now), and on SPHERE that name ran under the
  resting spider (other knots' names keep off its legs now; a Node test on a crowded 180x140 board put "Page 4"
  on the spider before the fix and passes after it).
- Thought through and added before release: a real site with a date, a time or a counter on every page would
  be "changed" on every read, and a site schedule would then alert every time. `crawlChangeIgnoreNumbers`
  ("Ignore numbers when comparing", off as shipped so nothing is hidden) compares each line with its numbers
  left out (`lineKey`); the record says how its codes were made (`cmp`), and a read after the setting changed
  starts the site afresh and says why. Node test (6 in test_webmem) and lab 98z cover it.
- First full 6.3 lab run: 142 run in 1000 s, 141 passed, 3 skipped, 1 failed: 98z, at "one site notification
  after the schedule ran". The alert was there; the check was wrong. The panel keeps its newest 30
  notifications, and the check took "those after the Nth", which is nothing once the list is full (earlier
  tests had filled it). The self-test had the same flaw twice (t_changes, and t_watch's NOTE-SEND since 2.4):
  on a busy PC "Prove it" could have said "no notification went out" when one did. Fixed in Spider: each
  notification is numbered (`state.notes[i].n`); `noteMark()`/`notesSince()` in the self-test, and 98z uses
  the numbers too, after filling the list with 31 notifications (a site schedule that fails at once while
  remembering is off), so it proves the fix with a full list.
- Second full 6.3 lab run: cut off at 132 of 142 (no failures by then) when the session running it paused; it
  had been started inside a foreground command. Runs are started as background tasks now.
- Third full 6.3 lab run: 142 run in 1023 s, 141 passed, 3 skipped, 1 failed: test 88 (a replay finishes
  without the AI only when the page agrees), at its 4.3 check "Not learned: the AI said this task could not be
  done". The line was written, after the check read the log: the engine ends a task (`end()`: busy off), then
  settles its guesses and learns (`learnFrom`), so "Not learned" comes after the result and after Spider is
  free, and the test read the log the moment the result showed. It passed in every run before by timing. The
  test now waits for the learned skill (first run) and for that line (the failed run); alone it passed. The
  evidence file of that run had SKL-REPLAY and FAST-FINISH red (that test's pieces): the release needs a
  green full run, so a fourth was run. Spider saying it is free before it has saved what it learned is a real
  gap (a task started at once after another might not find its skill yet): noted for 6.4.
- Verification (Linux lab only; nothing has run on Windows): fourth full run `python -W default -m unittest
  tests.test_helper tests.test_spider2` = 142 run in 1012 s, OK, 3 skipped (no tkinter). New: 98z (what changed,
  through the panel, SPHERE, the file, the silk, the memory, the schedule form, the PC and phone alerts, the switches
  and the Debug page's Forget); 98y starts from a forgotten site; 47 expects UI-CHANGES and SCH-SITE; 88 waits for
  what Spider learns. Node 129/129 over the nine suites (new: test_webmem, 6; three more in test_web, 14).
  `make_lego.py --check` ok. Lab evidence 6.3.0: 110 records, 99 passed, none failed, 11 "not tested here" (the 9
  Windows-only pieces, and DK-NOTE and DK-CONFIG, whose lab tests need tkinter); UI-CHANGES and SCH-SITE GREEN.
  What changed has met only the lab's sample garden site.
- Demo: a recording from the real extension in the lab (the sample garden site read once, unrecorded; the helper
  changes it; the second read recorded at 0.9 s between pages, the panel and SPHERE by Chrome's own screencast;
  a click on the Roses knot at the end), made into a video (Spider6.3-changes-demo.mp4, 40 s): each ring appears
  as Spider finds its change, captioned from the recording's own timeline, then the result and the file's
  "What changed", then the schedule.
- Delivered (2026-12-20): Spider6.3.0.zip (git archive of 7dce0b5) and Spider6.3-changes-demo.mp4, sent to the
  owner. The zip was unpacked and tested on its own: extension folder identical to the tested one, Node 129/129,
  `make_lego.py --check` ok, helper tests ok, lab 01, 11, 47 and 98z.

# Spider 6.4 (2026-12-20 to 12-25): several readers on one site, and the 6.3.1 candidate blended in
Owner (12-20, 6.x run toward 10.0): keep going, a download link now and then. Owner (12-25): "Resume but search
drive for relevant update ideas at least 500 and perfect ui and singularity integration I want visuals of
everything spider does and I want blending without silently removing or re-restricting" (the "of" corrected to
"or" in the next message).
- Readers at once (`crawlReaders`, 1 as shipped, up to 16): Read site hands each free reader the next page; pages
  being read count against the budget; results keep the order pages were started. `polite()` gives each site
  one turn at a time, each turn the pause after the one before really started; robots.txt fetched once per site
  (promise cached); Spider's window renders one page at a time (`renderTurn`). The web gets a crew: one spider per
  reader, READER_COLORS (violet, cyan, pink, lime, lilac, white, then they repeat), `go/read/fail/skip` carry
  the reader. Panel, SPHERE (snapshot too), Debug "Readers at once", bay tips/history/saying, piece AG-READERS
  (121 pieces), self-test `readers`, lab 98za (slow garden pages and the helper's request log), Node
  tests/test_readers.mjs (11) and test_web.mjs (16). 199 settings.
- Pause works in Read site (it held nothing before): it holds before the next page is handed out.
- Learn before saying free: guesses settled, skill saved and the cut-off record cleared inside `end()`, before
  busy goes off (the 6.3 gap noted in run 3 of the 6.3 lab).
- Two quiet tightenings in the first 6.4 draft, found before release and undone (the owner's agreement: no silent
  re-restricting): the thin-page render had been made to wait a polite turn (back to 6.3: it opens straight
  away), and "Readers at once" had been capped at 6 (now 16, the swarm's top; colours repeat past 6).
- Found by the first targeted lab run and fixed: the "Prove it" click-walk check (UI-CRAWL `approve`) read
  "before 0 clicks" once the crawl log (kept to 20 walks) was full: walks are numbered now (`crawlSeq`), the
  check counts walks after its own start (a pre-6.4 flaw that only bit on a busy PC); test 98za read the plan
  lines from the wrong place (they are `#waiting li`).
- The 6.3.1 stability candidate (made by another assistant from our 6.3.0; Drive, 12-20, sha256 fd7ca197...a9):
  compared file by file against `git archive 7dce0b5` and blended in with `patch -p1 -F2`, docs and banners
  excluded. Kept: true FAILED outcomes (task, loop, site read, memory read/save), schedule `markDue`/`claimDue`
  and the loop's own run limit, Stop/Pause during start-up and before every input (`checkInput`), live job
  markers (`retainJob`) and a serialized fallback for `oneAtATime`, `supported()` negation-aware proof, quoted
  searches kept whole and the scroll-limit handoff, ntfy acceptance, bounded change counts, helper 3.1.2's
  staged update with rollback, desktop 1.2.3 "Ready for text", tests/test_stability.mjs (in CI) and the
  locked-manifest helper test. Resolved by hand: records.js needed its `oneAtATime` import; `runAgent`'s end
  keeps 6.4's learn-first order inside the candidate's `end(status, note, finalize)`; the crawl's FAILED and
  memory-unavailable results merged with the readers' code; the candidate compared addresses exactly (`===`),
  which would fail a goto over a trailing slash with "the page did not change": `sameRoute()` (util.js) keeps
  the hash check and treats `/a` and `/a/` alike. Not adopted: its "feature freeze" banner (the owner's later
  instructions replace it). Its notes are kept as STABILITY-6.3.1.md with a preface.
- Found by the first full 6.4 lab run and fixed before release: blending the candidate's `end(status, note,
  finalize)` I had put the "Done" status (`finish()`) inside it, while busy was still on, and the loop's
  `looping = false` had moved after its last status. The panel turns Go back on only when it hears a status and
  Spider is free, so after a task that a schedule started (or a loop) Go stayed off and the next Go did nothing:
  test 59 found test 55's result still showing, and ten later tests failed the same way (the run was stopped at
  120 of 144). Found by isolating it (59 alone passed; 52, 55, 59 in a row failed; a wrapper printed the panel's
  log and silk: no START line for 59). `finish()` now follows `end()`, the loop is over before its last status
  (as in 6.3), and test 55 checks that Go works after a scheduled task. A swarm already did it in that order.
- The ideas list says "the owner" where the Drive notes give a name (as these notes do).
- Ideas from Drive: IDEAS.md (596 ideas, each with its Drive source and its status: in Spider, partly, planned
  for a version, HP-only, or waiting on the owner), and the 6.5 to 10.0 plan built from them.
Verification (Linux lab only; nothing has run on Windows): `python -W default -m unittest tests.test_helper
tests.test_spider2` = 144 run in 1124 s, OK, 3 skipped (no tkinter); lab evidence 6.4.0: 111 records, 100 passed,
none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and DK-CONFIG); AG-READERS GREEN. The run before
it was stopped at 120 of 144 (the Go button after a scheduled task, above: fixed). Node 143/143 in 11 suites;
`node tests/test_stability.mjs`: 46 checks, 0 unmet; helper 36/36; `make_lego.py --check` ok. Readers at once
have met only the lab's sample garden site.
- Delivered (12-25): Spider6.4.0.zip (918,641 bytes, sha256 5fb38633...49ffac, `git archive` of d3d9418), tested
  unpacked: the same files as the commit, Node 143/143, LEGO check ok, helper 36/36, lab tests 01, 11, 47 and 98za
  OK (170 s). Demo video Spider6.4-readers-demo.mp4 (38 s), recorded from the unpacked zip: Read site with three
  readers on the lab's sample garden site (made slow, 1.1 s a page), Pause pressed at 10 s and held until 15 s,
  done at 19.6 s; the lab server's log: 17 pages asked for, each at least 0.30 s after the one before (the pause),
  11 asked while the one before was still coming. Sent with IDEAS.md.


# Spider 6.5 (2026-12-25): Spider at work, every move on screen

- Why: the owner, on 12-25: "I want visuals of everything spider does" (with "perfect ui"). 5.2 drew the page
  spider and 6.2 Read site's web; the rest of Spider's work (Do it's steps and approvals, the AIs asked, the
  Boba loop, swarms, schedules, phone alerts and commands, learned and replayed skills) was words only.
  IDEAS.md plans 6.5 as "Every move on screen" (sections R, C, O, Y).
- `lib/moves.js` (new): one map from event to picture. Eight stations around Spider (page, ai, tools, python,
  you, windows, clock, phone; each with its words, colour, place on the ring and what it means), 24 acts (each
  with its words, direction and colour; `wait` opens the gate on the You thread, `yes`/`no` shut it, `end` ends
  the task), `makeMove` (null for an unknown station or act: the picture never guesses; text cut to 220
  characters, one line) and `MoveLog`: the moves kept (Settings, "Moves kept", 200), this task's moves per
  station (count, last, ok, bad), who at each station (each AI, schedule, channel), the station working now,
  the gate (per swarm worker: shut only when every worker that waited has its answer or ended), paused,
  stopping, the end, the state word for Spider's colour, `summary()` and `explain(station)` for "what am I
  looking at". A schedule coming due or a command from afar just before a task leads into that task's
  picture (under 60 s); an alert, a learned skill or a late result after a task's end stays with that task.
- `lib/moves-draw.js` (new): `MovesView`, the canvas board. Spider in the middle of a small orb web with a
  thread to each station; a bead runs along the thread for each move (650 ms, eased, with a short trail), the
  station rings once as it arrives (460 ms), Spider turns to face the station (260 ms) and that thread is lit;
  the gate on the You thread, two bars for a pause, and Spider in the colour of the end. Each station shows
  this task's count, a green or red dot for its last move and a dot per AI/schedule/channel. A frame is drawn
  only while a bead, ring or turn is on its way. At most 24 beads at once (the oldest finish at once). With
  Less motion, or while the page is hidden (`document.hidden`; on `visibilitychange` to hidden everything
  comes to rest), moves are drawn at rest. `showMoves` (the text twin: the newest moves in words) and
  `movesLegend` (each station with what it means on hover, and every mark).
- The engine says each move once (`engine.js move(station, act, text, o)`: tags the task and the swarm
  worker, returns null when the panel has no picture or `movesOn` is off, and never throws into a task):
  Do it (start; each AI asked and its answer, or a replayed skill; a guess; waiting for you and your yes or
  no; each step at its route's station and its result or failure; the end), Ask/Research (each AI asked and
  its answer or no answer), Read site (each page started and read or failed, with the reader's number when
  several read), the Boba loop (each run asks Boba, and its answer), skills (replayed, learned), a swarm
  (its start and end; each worker's moves with its number, through `workerUi`), Pause, Resume and STOP. The
  panel adds a schedule coming due, phone alerts (accepted or refused by the phone service) and commands from
  afar (green: done; red: refused). The mixins call `this.move?.(...)`, so a pretend engine without it (the
  Node reader tests) works as before.
- Panel: the "Spider at work" section above the swarm board (shown with the first move), its summary line,
  the canvas, the line a click on a station writes, the list and the key. `R.emit('move')` for each move, and
  `moves-sync` gives SPHERE the moves so far. `window.spider.moves()` and `movesList(n)` for the tests. SPHERE:
  a bigger card above Spider's web; a late SPHERE asks for the moves so far and draws them at rest; a missed
  move (the running total jumps) asks again.
- Settings (Look and feel): `movesOn` (on), `movesKeep` (20 to 5000, 200), `movesLines` (1 to 30, 6). 202
  settings. Nothing else changed; no limit added or tightened.
- Debug page, What Spider is doing: "Spider at work" (the summary, the moves kept, the beads that ran and
  arrived, whether the panel is hidden, whether the gate is shut); each move is a `moves` line in the live log
  at the trace level. The owner's bay: a "Spider at work" part on the map with its wires, two tips and the 6.5
  history line. MILLENNIUM: piece UI-MOVES (122 pieces); "Prove it on this PC": `t_moves` (Read site reads six
  garden pages; each page started and read is a move, from start to end, drawn in the panel with its words).
- Found while building it: `MoveLog` had a `state` field and a `state()` method (the field won and SPHERE's
  `state()` call broke: renamed the field `doing`); a hidden panel ran beads it would never show (the lab's
  panel is often behind the work page; now drawn at rest); the reader tests' pretend engine had no `move`
  (the mixins call it optionally now); the self-test counted moves left over from the test before it, and
  in the full lab other moves at the same time (it counts only its own read's moves now, by the task number).
  The first full 6.5 lab run failed two tests: 47, because the bay's new "Spider at work" part had no state
  in words and the bay's check waits for every part (the part now says how it is: switched off, the moves
  so far, or what it keeps); and 98zb, because a new task dropped the beads still on their way without
  counting them as finished, so after enough tasks "every bead that ran has finished" never came true (a
  new task, a loaded snapshot, Clear and a hidden page now all finish the beads at once, counted). The demo
  recording then showed a page robots.txt kept Spider out of as a bead out with nothing back, and words that
  never said why: a 24th act, `skipped` (grey: a rule said no; neither red nor green in the counts), now
  brings it back with "Not read /path: robots.txt says no". A link your Never / Only lists rule out is never
  walked to, so it stays no move (the web draws it grey, as since 6.2).
- Tests: tests/test_moves.mjs (new, 13): the map, the record, the log's gate and end, STOP, a swarm worker's
  gate, what leads into a task and what belongs to the one that ended, the moves kept, the beads (start,
  arrival, ring, turn, then nothing moves), Less motion, the 24-bead cap and a new task, a click, the words and
  the key, `Engine.prototype.move` (tags, switch, no picture, a picture that breaks), and Read site's page
  events as moves (read, failed, kept out by robots.txt in grey, a list-skip as no move, a reader's number). Lab test 98zb (new).
  Test 47 expects UI-MOVES. CI runs the new Node file.
- Verification (Linux lab only; nothing has run on Windows): `python -W default -m unittest tests.test_helper
tests.test_spider2` = 145 run in 1125 s, OK, 3 skipped (no tkinter), on the final code (after the grey "kept
out" move); lab evidence 6.5.0: 112 records, 101 passed, none failed, 11 "not tested here" (9 Windows-only, plus
DK-NOTE and DK-CONFIG); UI-MOVES GREEN. Three full runs in all: the first failed 47 and 98zb (above: fixed), the
second (1144 s) and third were green. Node 156/156 in 12 suites; `node tests/test_stability.mjs`: 46 checks, 0 unmet;
helper 36/36; `make_lego.py --check` ok. The board was also looked at outside the suite (moves-draw.js on its own
page, panel size and SPHERE size: the gate, a red last move, Spider facing the Clock, the end in green). Spider at
work has met only the lab's sample pages and fake AI.
- Delivered (12-25): Spider6.5.0.zip (952,086 bytes, sha256 a8df0722...5da7d4, `git archive` of 4554fc6), tested
  unpacked: the same files as the commit, Node 156/156, LEGO check ok, helper 36/36, lab tests 01, 11, 47 and 98zb
  OK (143 s). Demo video Spider6.5-at-work-demo.mp4 (46 s), recorded from the unpacked zip, the panel and SPHERE
  side by side: Do it on the lab's sample sign-up page (the AI asked, the gate across the You thread, two Allows,
  the skill learned), the SPHERE website's `status` command (in from the Phone, red: refused, because the website's
  buttons are off as Spider ships), then Read site on the sample garden (8 pages read, one 404 in red, one page
  robots.txt kept Spider out of in grey) and a click on the Page station. 36 moves; 32 beads ran and 32 arrived;
  SPHERE showed the same moves as the panel. Recording it found the missing grey move (above: fixed before the
  zip).

# Spider 6.5.1 (2026-12-26): every move, everywhere

- Why: the rest of the owner's 12-25 order ("I want visuals of everything spider does", "perfect ui", and
  "blending without silently removing or re-restricting"). 6.5 drew each move; what a bead cannot show (how
  long, which AI or reader, what Spider already knew, what STOP caught, that the picture itself does not know)
  was still words in the log or nowhere. IDEAS.md planned 6.5.1 as "Every move, everywhere". Branches 6.0 to
  6.5 were pushed on 12-26 after the owner's yes ("Yes and resume").
- `lib/moves.js`: two acts (`confirmed`, `dropped`: 26 now) that settle a guess after the end; a move can say
  `reuse` (a learned step used again) and `from` (where a task came from, or `closing` on a STOP the closing
  panel made). MoveLog: the light (`lightNow`, `light(now, heardAt, quietMs)`: resting, starting, working at a
  station with who, waiting, paused, stopping, stopped with the Stop timing, did not finish, needs you, done,
  and Unknown when the panel has been quiet too long while a task runs), the stage clock (`clock`: an out move
  waits for the in move that answers it, per station, who and worker; `stagesLine`, and `explain` adds "Back in
  ... on average"), guesses (open, right, wrong), learned steps used again, `know(station, ids)` (the Clock's
  schedules), `say(ms)` (times in words, rounded once). What leads into a task is now by its own word: a
  schedule only into the read that says it came from it ("Schedule S-0003"), a command only into a task it
  started ("remote:..."), Boba's question only into Boba's loop. A command your settings refused is no work for
  Spider: it does not become "now".
- `lib/moves-draw.js`: satellites (a dot and thread for each AI, reader or channel when there are two or more,
  the newest 8, lit, green, red or grey; fanned sideways at a station on the edge), the Clock's face (a dot per
  schedule, up to 12, no labels: a click lists them), the gold star (Tools, and above a reuse bead, which runs
  at 0.55 of the time), the dotted guess thread, STOP's freeze (beads stay where they were, hollow with a red
  edge, counted as finished), a refused command's bead stopping at the gate halfway, and the film
  (`filmPlay`/`filmStop`: the last task's moves from its start, in a log of its own, 0.18 to 0.7 s a move,
  30 s at most; a live move ends it; the frozen beads and Spider's facing come back after it). `showLight`.
- The engine: each start move says where the task came from (`begin(..., from)`; the panel, a schedule, the
  desktop, `remote:...`), every guess is a move (`addGuess`) and settles as one (`settleGuess`), a replayed
  step and its result say `reuse`. `stop(by)`: the panel's `beforeunload` passes `closing`, so the move says
  "The panel closed: everything stops (nobody pressed STOP)" and the light "Stopping · the panel closed".
- Panel: the light and "▶ Film" in the "Spider at work" header; the light's seconds once a second from
  `lib/tick-worker.js` (new: a worker's timer, because Chrome slows a hidden page's own timers to once a minute
  after five minutes, and the panel can be a popped-out window); a beat to SPHERE well within its wait
  (`movesBeatEvery`: a third of the setting, 1 to 5 s, on the once-a-second tick: every 5 s as shipped, every 2 s
  at the 5 s minimum); the Clock's schedules (`movesKnow`, on start
  and when the schedules change); on start, the panel sends its moves (`movesSend`), so an open SPHERE starts
  again from them after a panel was closed. Debug snapshot: light, stages, Stop timing, guesses, reuse, film,
  frozen beads, the Unknown seconds.
- SPHERE: the same light (with `mvHeardAt`: any message from the panel counts, and Unknown after the seconds
  the panel's beat says or the setting), the Clock's schedules from the panel, its own film button, and the
  light kept current even while the card waits for its first move.
- Settings: `movesQuietSec` ("Seconds without a word before SPHERE says "Unknown"", Look and feel, 5 to 600,
  20 as Spider ships; 203 settings). Debug page: "Spider at work: the light" and "Spider at work: how long each
  answer took". The bay: six tips, the 6.5.1 history line, the light in its "Spider at work" part. MILLENNIUM:
  UI-MOVES says 6.5.1 (122 pieces). The self-test UI-MOVES also checks "Done in", the timed page answers and
  the film (played at 1 s through a hook, `movesFilm`).
- The promise check (new): `tools/make_promises.mjs` writes tests/promises/baseline.json (6.5.0: 202 settings
  with default, range, options and each value's risk; the alias names; 122 pieces; 53 self-tests; 310 page
  controls) and `tests/test_promises.mjs` (9 tests, in CI) compares the code with it, through
  tests/promises/changes.json, where every removal, default change, narrowed range, removed option, riskier
  value or new setting must be declared with its reason; a new limit or protection must ship off; a new setting
  must be in the README. Tried before use: a narrowed range (movesKeep 5000 to 4000) and a renamed setting
  (movesLines) both fail it; settings.js was restored from a copy and `git diff` showed no change.
- Found while building it: (1) the board check outside the suite (panel and SPHERE sizes, sample moves) showed
  the readers' dots cut off at the Page station on the top edge (now fanned sideways where they fit), the
  Clock's face labels crowding the Phone and Clock words at SPHERE size (labels dropped on the face), the light
  claiming "Working at Phone" for a refused command (a refused command is no longer "now", and Spider does not
  turn to it) and the film dropping STOP's frozen beads (now kept and drawn again); (2) lab test 98zc showed
  that closing the panel made a "STOP pressed" move nobody pressed (now "The panel closed ..."), and that SPHERE
  kept showing "Unknown" after a reopened panel's empty moves because its light was only redrawn when the card
  was shown (now always); (3) `say()` could word 179.6 s as "2 min 60 s" (now rounded once); (4) the first full
  lab run (146 tests, 1078 s) failed 47, 62 and 98zc, and errored 99, 99z, 99zz and the evidence write: the
  self-test's film was only at move 7 of 14 after 9 s, because the lab's panel was not in front and the browser
  slows a hidden page's timers (the self-test now checks, when the panel is hidden, that the film starts on
  exactly the read's moves and hands back to live when stopped, and says so; in front it must still play to its
  end); 98zc compared the moves as a prefix, but in a long run the moves kept were at their cap and the closing
  STOP pushed the oldest out (it now compares the newest), and its failure left the panel on a blank page, which
  broke every test after it (it now always brings the panel back); 62: panel.js changed after the LEGO map was
  made (made again).
- Tests: tests/test_moves.mjs 20 (new: the light, Unknown on SPHERE, the Stop timing, the stage clock, guesses
  and learned steps and the clock's schedules, the panel closing is not "STOP pressed", times in words; the
  explain and lead tests extended), tests/test_promises.mjs 9 (new). Lab test 98zc (new): the light while
  waiting (its seconds count up with no move; the seconds come from the worker), SPHERE's same light, Unknown
  only after the 5 s chosen once the panel is gone (the moves as they were, plus the closing panel's own STOP
  move in words), the panel reopened (SPHERE: "Resting: no task", the card hidden; the cut-off task offered,
  then dismissed), STOP ("Stopped ... s after STOP · ran ..."), a task to its end ("Done in", page answers
  timed, SPHERE the same), the film in the panel (its words, its button, it ends by itself, the live moves as
  they were), SPHERE's film stopped by its button, and the Debug page's two facts. 47 still expects UI-MOVES
  (its self-test now also checks the light and the film; with the panel hidden, the film's start and hand-back).
- Verification (Linux lab only; nothing has run on Windows): `python -W default -m unittest tests.test_helper
tests.test_spider2` = 146 run in 1083 s, OK, 3 skipped (no tkinter), on the final code (the second full run; the
first, 1078 s, is in finding 4 above). Lab evidence 6.5.1: 112 records, 101 passed, none failed, 11 "not tested
here" (9 Windows-only, plus DK-NOTE and DK-CONFIG); UI-MOVES GREEN ("the light: Done in 2.6 s; 6 page answers
timed; the film started on this read's 14 moves and handed back to live when stopped (the panel was not in front
...)"). Node 172/172 in 13 suites; `node tests/test_stability.mjs`: 46 checks, 0 unmet; helper 36/36;
`make_lego.py --check` ok. Lab test 98zc alone: OK (33 s), and with 47, 62, 98zb, 99, 99z and 99zz: 7 OK (173 s).
- Delivered (12-26): Spider6.5.1.zip (992,515 bytes, sha256 d9106f6e...6c5c8c, `git archive` of 41960e7), tested
  unpacked: the same files as the commit, Node 172/172, LEGO check ok, helper 36/36, lab tests 01, 11, 47, 98zb and
  98zc OK (163 s). Demo video Spider6.5.1-everywhere-demo.mp4 (86 s), recorded from the unpacked zip, the panel and
  SPHERE side by side, the same light on both: a question to three sample AIs (a dot each at the AI station, "Done
  in 11 s"); Do it on the sample sign-up page ("Waiting for you" with the seconds counting while nothing moves, two
  Allows, "Done in 9.7 s"); Read site with three readers (#1 to #3 at the Page, a 404 in red, a robots.txt refusal
  in grey, "Done in 6.5 s"); a task that would scroll forever, then STOP ("Stopped 0.2 s after STOP · ran 3.5 s",
  the beads frozen where they were); the film of that task (move 1 to 12 of 12, "played again, not live", then
  back to live); a second sign-up done by a guess from the learned skill (dotted, waiting at the card), and then
  the panel closed: SPHERE said "Stopping · the panel closed" (the closing move says nobody pressed STOP) and then
  "Unknown: no word from the panel" (5 s in the demo; 20 s as Spider ships). 57 moves; 57 beads ran and 57
  arrived; SPHERE's newest moves before the panel closed were the panel's. Making it moved the captions to a band
  of their own (the first cut sat them on the bottom of the pictures).

# Spider 6.5.2 (2026-12-26): checked against everything the owner asked for

- Why: the owner's order of 12-26, "Push and continue working on spider and make sure that it's fitting
  everything that I asked for and desired take your time". 6.5.1 was pushed with that yes. The check had four
  parts, and each one found something:
  1. Every setting from 4.0 to 6.5.1 (14 releases, read from git): defaults, ranges, choices, each value's
     risk, presets, pieces, self-tests and page controls. Nothing was ever silently narrowed. The one tighter
     default, `noStartSecs` from 90 to 30 s in 4.3, was announced, kept saved values and kept its range. It found:
     - "Fully autonomous" named 9 of the 15 things it leaves alone. It said "never stops to ask" while two of
       the unnamed ones (guessing sensitive details, a Boba loop's human questions) still come to you.
     - `pyInstall` has a riskier value but was kind `choice`. So `loosened()` did not count it and Careful did
       not reset it: the only one of the 51 settings with riskier values that Careful missed.
     - Site memory's two caps were fixed in code: 3000 pages a site, and 400 lines a page that nothing
       explained. A change past line 400 read "0 new lines, 0 gone".
  2. Speed against 4.3 (tests/bench_speed.py): 6.5.1's page spider made each task 1.2 to 2.4 s slower (the
     address form took 6.06 s against 3.64 s). With the page spider off, 6.5.1 matched 4.3. The owner asked for
     speed first in 4.2 and 4.3.
  3. Every page at 420 and 683 px. A script measured overflow and cut-off text, then screenshots:
     - The panel's mode tabs were cut short ("Resear…").
     - Headers ran off the side on SPHERE and the other pages.
     - LEGO's flow steps and the Python page were too wide.
     - MILLENNIUM's lines kept a wide window's width: the svg measured its own old size.
  4. Every engine event against "Spider at work": a picture or live message sent to the phone, what the
     SPHERE website is told, and a step Spider's own brain chose had no move.
- The page spider keeps pace (`lib/crawler.js`, `lib/engine-crawl.js`, `lib/engine.js`, `lib/dom.js`):
  - Speed `pace`: 3000 px/s, a walk of 50 to 110 ms, a 20 ms turn, a 120 ms tap.
  - Walking ahead (`crawlAhead`):
    - When it starts: at decision time (Spider may do the step without asking; not off-page, not practice);
      after a step's action, before the settle wait; and after typing without submit.
    - Where it goes: `crawlNext` picks the plan's next step on the same page (`sameRoute`), or the learned
      task's next step. `resolveControl` finds it in the current observation (ids last only until the next
      observe).
    - How it measures: the new dom op `box`, without scrolling, resetting the click token or adding a
      listener.
    - The page side: an ahead walk starts at once and answers at once. A real walk or calm mode turns it
      down, and an ahead walk to the same target is not restarted. No silk is tied on an ahead arrival.
  - When Spider's real `go` matches the ahead walk (same kind, within 6 px, under 20 s old):
    - finished: the silk is tied and Spider waits 0 ms;
    - mid-walk in pace: `hurry` re-times the rest to 25 ms, ties the silk and answers at once;
    - other speeds: Spider waits for the walk.
  - A fresh walk in pace waits at most 40 ms. A tap does not hold the click in pace, and tap, type and key
    finish a walk first. `crawlBefore` skips its re-measure when the spider answered within 100 ms from
    ahead or pace.
- Settings (206):
  - `pageSpiderSpeed`: new choice `pace`, the default for new installs. Saved settings keep theirs; `migrate`
    leaves one start note when the saved value is Normal (`paceOffered`).
  - New: `pageSpiderAhead` (Look and feel, on), `crawlMemPages` (100 to 100,000, 3000) and `crawlMemLines`
    (50 to 20,000, 400).
  - `pyInstall` is a protection, and it is in Careful's list.
  - `AUTONOMOUS_LEAVES` (15 entries, `leavesNames`) writes the preset's "Not changed" words.
  - The Settings page: rows have ids (`set-<key>`); under a preset, "What it leaves as it is (N), each with
    its own switch" links to each setting, and the row jumped to is outlined for 1.8 s.
- Site memory (`lib/web-memory.js`, `lib/engine-research.js`):
  - `memo` keeps up to the setting's number of lines and records how many distinct lines there were (`n`).
  - `pageChange` compares only the first lines both records cover when either was cut short (`cutShort`; an
    older record with exactly 400 lines counts as cut).
  - "What changed" says why a change shows no line: past the lines compared, or the same lines in another
    order. `merge` takes the pages setting.
- Moves (`lib/moves.js`, `lib/moves-draw.js`, panel, SPHERE):
  - Two acts: `sent` (out to Phone: each picture and each live message, red when the topic did not take it)
    and `own` (Spider's own brain chose this step). 28 acts.
  - `MoveLog.pulse(station, what)` counts what the SPHERE website is told (`told`, per task) with no bead
    or line; the board draws a thin ring, and `explain` says how many times and the last thing told. During
    a film it is counted on the live log.
  - The key has a line on what leaves this PC.
- Narrow windows (CSS):
  - `panel.css`: the mode tabs wrap whole words.
  - `views.css`: `.top` and `.jump` wrap. `sphere.css`: the search box shrinks.
  - `lego.css`: steps may shrink, and the number goes above the text at 520 px or less.
  - `workbench.css`: one column at 760 px or less. `millennium.js`: the lines' svg is set to 0 before
    measuring.
- The promise check: the baseline is now 6.5.1 (203 settings, 122 pieces, 53 self-tests, 314 page controls).
  changes.json gains `kinds` (pyInstall choice to protection) and `wasFixed`: a new limit that was fixed in
  the code may ship at its old value. `tests/test_promises.mjs` accepts it.
- Tests:
  - Node: `test_settings.mjs` (+3), `test_webmem.mjs` (+2), `test_moves.mjs` (+1, 21 now).
  - Lab: 95 pins Normal and accepts a walk that went ahead; 95b is new (ahead walks at Normal and Keeps pace,
    later steps ahead, and in pace an average wait under 160 ms; none with the switch off); 97 checks the
    own-brain moves; 65b checks the website count.
  - `tests/bench_speed.py`: `BENCH_POLL` (0.05 checks every 0.05 s; 0.3 s, the default, rounds every time
    up to 0.3 s steps).
- Found while building it:
  1. Walking ahead alone did not make Normal faster: the address form still took 6.06 s, because between
     typed boxes there is no wait for a 260 to 700 ms walk to hide in. That led to Keeps pace.
  2. Wait per typed box: spider off 55 to 59 ms; the first pace version 170 to 193 ms; with `hurry` 102 to
     112 ms; with the 40 ms cap on a fresh walk and the rest of Keeps pace, 70 to 72 ms. Starting ahead at
     decision time kept that (70 to 75 ms).
  3. The bench's 0.3 s polling hid differences of a tenth of a second, so `BENCH_POLL` was added.
  4. An ahead walk to the same target started again each time: now it answers `same`.
  5. During a film, a website count went to the film's log: now it goes to the live log.
  6. After the first full run, the map's status line and the Debug page still said "normal walks" for Keeps pace,
     and the engine fell back to Normal for an unknown speed (now Keeps pace, as Spider ships).
  7. Tests 47, 50, 62 and 94 run together failed 94: three runs, three different real clicks in the owner's bay
     lost (the "learn" switch, then the YES confirm twice). Run alone, 94 got past the clicks; it then failed for
     want of tasks, which earlier tests make. 6.5.1 passed the same five tests (47, 50, 62, 82, 94).
     Diagnosis:
     - The bay rebuilt every switch 50 ms after any settings change (`refreshRows` called `fillControl`).
     - Prove it (test 47) leaves the bay open, so 94 clicked "learn" 65 ms after its own settings reset. That
       is inside the rebuild: the press landed on a switch that was gone before the release.
     - Timed with every click and storage write on one clock: reset written at 15 ms, the click at 80 ms.
     Fix (`lib/bay.js`): `syncControl` brings each switch up to date where it is (only the AI lists are rebuilt,
     since their choices change), leaves a box you are typing in alone, and `markRow` touches the risk word only
     when it changes. After it, the same five tests passed three times out of three. Test 94 now also checks
     that a switch changed elsewhere is the same switch, brought up to date.
  8. The demo found it: on the Settings page, the jump from "What it leaves as it is" to Installing Python
     packages scrolled from 42.38 s to 43.90 s (80 frames), and the outline was removed 1.8 s after the click,
     so it was nearly gone on arrival. The setting also landed at the top edge, its outline cut off. Now
     (`settings.js`, `jump` and `outline`) a single setting goes to the middle of the window (a group still goes
     to the top), and the outline stays until `scrollend`, then 1.8 s more (2 s fallback when no scroll is
     needed). Lab test 75 clicks the link, waits for the page to stop, and checks the setting is in full view,
     still outlined, and that the outline then goes.
- Speed, final bench on the finished code (`BENCH_POLL=0.05`, 3 runs each, the lab's fake AI; seconds per task:
  newsletter, address form, find a price, address form learned over 4 runs):
  - no page spider: 2.52, 3.54, 3.25, 1.71;
  - Keeps pace: 2.57, 3.75, 3.34, 1.87 (replays 1.24 against 1.07);
  - Normal: 3.62, 5.73, 4.52, 3.87.
  An earlier fine run, before the last fixes, gave Keeps pace 2.53, 3.67, 3.29, 1.81 against 2.49, 3.58, 3.24,
  1.68: runs differ by about a tenth of a second.
- Verification (Linux lab only; nothing has run on Windows):
  - `python -W default -m unittest tests.test_helper tests.test_spider2` = 147 run in 1049 s, OK, 3 skipped (no
    tkinter), after findings 6 and 7 (the first full run, 147 run in 1069 s, OK, came before them). Finding 8
    came after it: tests 73, 74, 75 and 86 ran again on it, OK in 18.6 s, and test 75's new check failed on the
    code before it ("[False, 0, 142, 437, …]": not outlined, at the top edge).
  - Lab evidence 6.5.2: 112 records, 101 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE
    and DK-CONFIG). UI-CRAWL: "the spider was there first (walked 47 ms, walked 46 ms)".
  - Before it, 13 lab tests on the changed parts (01, 65b, 73, 75, 87, 88, 95, 95b, 96, 97, 98z, 98za, 98zb):
    OK, 165 s.
  - After it, besides findings 6 and 7, two edits changed only words: the map's page spider and "Spider at
    work" entries, and the Python page's placeholder. It said "on the left", which is wrong once the lists
    stack above it on a narrow window.
  - Node 178/178 in 13 files; `node tests/test_stability.mjs`: 46 checks, 0 unmet; helper 36/36;
    `make_lego.py --check` ok.
- Delivered (12-26): Spider6.5.2.zip (1,017,646 bytes, sha256 2e80eb38...52fa7d2, `git archive` of 8fbccfa), tested
  unpacked: the same files as the commit, Node 178/178, LEGO check ok, helper 36/36, lab tests 01, 11, 47, 95b and
  98zb OK (146 s). Demo video Spider6.5.2-checked-demo.mp4 (60 s), recorded from the unpacked zip with the settings
  as Spider ships (the lab's fake AI and sample pages):
  - the same address form twice, one above the other, each clock from Go to Spider's answer: Normal (6.5.1's way)
    done in 6.4 s, Keeps pace (as 6.5.2 ships) in 4.2 s, both saved, 5 walks and 9 walks ahead each; then Keeps
    pace at half speed;
  - Spider's own brain on "Spider at work": open the sample store, then click Products, both steps chosen by
    Spider's own brain, each line "Spider's own brain: ...", the answer "Done by Spider's own brain (no AI)";
  - the Settings page: "Fully autonomous", "What it leaves as it is" (15), and a click on Installing Python
    packages: the page scrolled for 1.55 s and arrived with the setting in the middle, still outlined (rows 326 to
    431 of 757), the outline gone at 3.37 s;
  - the panel at 360 and 430 pixels: every mode tab shows its whole words.
  Making it found finding 8 (the outline nearly gone on arrival) and two things in the demo itself: the form filled
  a corner of a 1600-pixel recording, so the two runs are now cropped to the form and stacked; and Chrome refused a
  Settings window mostly off its screen.

# Spider 6.5.3 (2026-12-26, branch spider/6.5.3-every-screen on top of spider/6.5.2-checked = 0ead7f4): every mode on the board

- Why: the owner's "Yes and continue" (12-26), after 6.5.2 was pushed. The 6.5.2 fit check held every engine event
  up to "Spider at work" and listed what still showed as one step or not at all: Research's sources and passages,
  the tools Find tools records, the Boba loop's runs, the AI's plan ahead (the panel lit only the step it was on;
  SPHERE showed nothing), and a command from afar (heard, then nothing until the task's own moves). The owner's
  Christmas ask: "I want visuals of everything spider does". Rule kept: motion follows real events, never
  decoration.
- Research (`lib/engine-research.js`): the search is a read out to Page (who `search`) and its result ("The search
  found 4 results", or failed). Each result's site (`host`) is a who-dot of its own:
  - read when Spider fetches it;
  - result (green) with its characters;
  - result in grey (`GREY`) when the text is under "Least text a page needs to be used";
  - skipped (grey) for your site lists (`P.siteAllowed`) or robots.txt;
  - failed (red) with the error.

  After `bm25Top`, a new act `kept` (in, done) per page: "Kept 2 passages from example.com for the AIs" with
  `count`. `MoveLog.keptFrom` counts them; a click on Page says "Passages kept for the AIs: 3 from 2 pages
  (a.test, b.test)". `askOne` takes a note: "Asked Claude with 6 passages from 3 pages".
- Find tools (`lib/engine.js`): remember_tool and check_tool steps carry `who` = the tool's name, so each tool is
  its own dot at Tools. A check_tool result is coloured by what it found: AVAILABLE → `done`, MISSING → `waiting`.
  `satellite()` (lib/moves-draw.js) has two new answers:
  - `needs` (amber: a `waiting` move coming back in; a wait for you goes out, so it stays lit);
  - `found` (a Tools answer in the Tools colour, not checked yet).

  `MoveLog.toolsLine()` lists them for a click on Tools: "csv-count (ready to run)".
- The Boba loop (`lib/engine-loop.js`, `lib/moves.js`): moves carry `loop`, `run` and `of`:
  - each run's ask and answer, and its task's start and end;
  - Boba's "nothing to do" answer is `status: 'NONE'` in grey;
  - the loop's own end is a new move: a result at AI from Boba, run 0, with its status.

  `MoveLog.loopNote()` keeps `this.loop` = { id, of, runs: [{ n, state, task }], ended }. A run's state goes
  asking → working → done, failed, stopped or needs, or nothing. The loop's end closes the run still open:
  stopped when STOP stopped it. `newTask` keeps the record for the loop's own runs and drops it for any other
  task. `lightNow()` has two new keys:
  - `loop:…` between runs: "Boba loop: run 2 of 5 done; next check-in with Boba · 4 s";
  - `loopend:…` at the end: "Boba loop done · 2 runs, 2 done, then Boba had nothing to do", or "Boba loop
    stopped at run 1 · 1 run, 0 done".

  A run counts as the loop counts it, a task Boba gave: `task` is set on the run's start. `drawLoop()` draws the
  ring at the AI station's radius plus 4.5 px (7 px big):
  - one part per run; parts for the runs still to come while the loop runs, faint, up to `of`, at most 24;
  - lit (glow) while a run works, then green, red, amber or grey;
  - a bar across where it stopped.

  The panel's light ticker also runs between runs while `engine.looping`.
- The plan ahead (`lib/engine.js`, `lib/steps.js`, `panel.js`, `sphere.js`): `planItem` words each planned step as
  it was planned (`B.describe`, a secret blanked as in the step's own words when `secretsOutOfRecords` is on). The
  live signal carries `plan` (the steps still ahead):
  - when the AI plans several steps;
  - after each planned step is taken;
  - with `planStop` and `planCut` (the steps it stopped) when Spider stops the rest.

  `track()` keeps `tl.ahead`, and adds the stopped steps to the list as `cut` ("not done: plan stopped", with why
  in the title). Steps still ahead when the task ends become `left` ("not done: task ended"). Both are in CLOSED,
  so the next step never reopens them. The panel shows four planned steps dimmed and italic, then "and N more
  planned". SPHERE's new "The AI's plan ahead" box shows the steps (next, then…), or the stopped steps struck
  through with "Spider stopped the AI's plan here: …".

  The phone's live feed and the SPHERE website read named fields of the live state, so they are told nothing new
  (checked in `lib/live.js` see() and `shareSphere`).
- Commands from afar (`panel.js`, `lib/remote.js`, `lib/engine.js`):
  - `silkRemote` now says whether the ledger line was written. If it was, `noteWritten` makes a new act `noted`
    at Spider (a green ring): "Written in the ledger: do from your phone", or "a refused command".
  - `RemoteLink` has a new hook `onReplied(text, ok)` after the answer is posted (a broken hook never stops the
    link). The panel makes it a `sent` move out to Phone with who = the channel: "Answered your phone: Starting
    the task…", red if the topic did not take it. The SPHERE website's answers come back the same way.
  - Spider's own SPHERE page gets no answer move: its answer stays on this PC.
  - The task's start names the channel (`CHANNELS` from lib/remote.js): "Task T-0012 (from your phone): …".
- Key and words:
  - the key has a fourth line (Research, Find tools, the Boba loop);
  - "amber: needs something first" and "nothing there to use" are new on the first line;
  - "What leaves this PC" adds answers and the ledger ring;
  - `ACTS.sent` adds answers. 30 acts.
- Also:
  - the bay: the map's "Spider at work" entry, five tips (Research, Boba loop, Find tools, two in "any") and the
    history;
  - LEGO: UI-MOVES and AG-MISSION name the new functions (`make_lego.py --check` ok);
  - INSTRUCTIONS.txt: PART 10 is now the 6.5.3 check, with S33 a-e;
  - IDEAS.md: what 6.5.3 delivered is marked, and a new row, 6.5.5 "Every screen", holds what moved from 6.5.3:
    the SPHERE website and phone (needs the owner's yes: the website deploys from main), Look's words
    (Windows-only), the helper and Mission Control nodes, a pulse for a whole Python run (no signal during a run),
    a ripple on a slow page, 3D moves, a phone companion page and the "reader saw nothing" alarm.
- A look at the five pictures in the lab's Chrome (stills of the panel and SPHERE, before the full lab) found
  three things, fixed:
  1. SPHERE's plan box still said "It asks the AI about the page as it is now" after the task had ended. It now
     says "The task has ended."
  2. The key's "What leaves this PC" line did not name the new answer bead or the ledger's green ring.
  3. The panel's light stopped counting seconds between a Boba loop's runs (its ticker ran only during a task).
     It now runs while the loop runs.
  The stills: Research's dots at Page and the kept beads; the tools' dots at Tools; the ring mid-loop (run 1
  green, run 2 lit, run 3 faint), done (green, green, grey: "Boba loop done · 2 runs, 2 done, then Boba had
  nothing to do") and stopped (red with a bar: "Boba loop stopped at run 1 · 1 run, 0 done"); SPHERE's box with
  the stopped step struck through; and the four remote moves ("From your phone: status", "Written in the
  ledger: status from your phone", "Answered your phone: Spider is idle…"). A screenshot of the panel timed out
  once in that look; a second look showed the panel answering at once (0.0 s) after the command: the lab's
  browser, not Spider.
- The first full lab run found two older tests asserting the old picture, not a fault in Spider:
  - test 93 took the step list's last row as the step that waits: now the AI's planned steps follow it;
  - test 98zb took the command from afar as the newest move: now the ledger's ring follows it.

  Both now check the row that waits (and that only planned steps follow it) and the order (heard, then
  written). Re-run, both OK; then the full lab again, for the evidence file (only a full run writes it).
- Found on the way: `MoveLog.state()` would have had two `kept` keys (the log's count, and passages per page); the
  second would have replaced the first and broken the Debug page's and panel's "kept" counts. Renamed to
  `keptFrom` before anything shipped. In lab test 87, opening SPHERE after the work page put SPHERE in front and the
  task ran on it ("Nothing left to do on the shifty page"): the test now opens SPHERE first.
- Verification (Linux lab only; nothing has run on Windows):
  - `python -W default -m unittest tests.test_helper tests.test_spider2` = 147 run in 1048 s, OK, 3 skipped (no
    tkinter), with tests 93 and 98zb updated. The first full run (147 run in 1048 s) failed only those two, as
    above; it ran on the same extension code.
  - Lab evidence 6.5.3: 112 records, 101 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE
    and DK-CONFIG). UI-CRAWL: "the spider was there first (walked 45 ms, walked 44 ms)".
  - Before it, lab tests on the changed parts: 10 and 43 (15.3 s), 32 and 36 (35.5 s), 87 (13.5 s after two
    test fixes, above), 98t: OK.
  - Node 184/184 in 13 files; `node tests/test_stability.mjs`: 46 checks, 0 unmet; helper 36/36;
    `make_lego.py --check` ok.
- Delivered (12-27): Spider6.5.3.zip (1,038,188 bytes, sha256 e76e6aac...fad470fb, `git archive` of 6fbb71a), tested
  unpacked: the same files as the commit, version 6.5.3, Node 184/184, stability 0 unmet, LEGO check ok, helper
  36/36, lab tests 01, 10, 32, 36, 43, 47, 87, 98t and 98zb OK (276 s). Demo video Spider6.5.3-every-mode-demo.mp4
  (84 s), recorded from the unpacked zip (the lab's sample pages, fake AIs, fake Boba and stand-in for ntfy.sh):
  - Research on the panel's board: the search ("found 4 results"), each result read, too short (grey) or kept
    out by robots.txt, then "Kept 1 passage from … for the AIs" and each AI asked "with 1 passage from 1 page";
  - Find tools: "csv-count" remembered, checked (AVAILABLE, green) and run after a yes;
  - the plan ahead: the address form's six planned steps (four dimmed, then "and 1 more planned", each leaving
    as it is done), then the shifty page's stopped step, struck through in the panel and in SPHERE's box;
  - the Boba loop on SPHERE, twice as fast: the ring (run 1 green, run 2 lit, run 3 faint), run 2's red
    Subscribe step held at the gate until a click at the PC, then green, green, grey and "Boba loop done · 2
    runs, 2 done, then Boba had nothing to do";
  - the phone: "status" without the PIN, refused at the gate, still written in the ledger and answered; then a
    task with the PIN (masked in the video): heard, written, answered, "Task T-0007 (from your phone)", done.

  Making it took four takes, none of them a fault in Spider: the recorder did not press Allow on the loop's red
  step (red steps never go ahead by themselves), the lab helper's own defaults undid "Ordinary steps: just do it"
  for the phone scene, and SPHERE's window opened 1600 pixels wide, so SPHERE kept its wide layout and the
  recorder scrolled the wrong thing. SPHERE is now recorded at 780 pixels, where its cards stack. The first
  caption for the loop was wrong too (it said both runs signed up for the newsletter; run 1 found a price),
  caught from the recorded moves before the video was made.

# Spider 6.5.4 (2026-12-27, branch spider/6.5.4-natural on top of spider/6.5.3-every-screen = b63e56c): the page spider, natural

- Why: the owner's "Yes, you can push that and then continue" (12-27), after 6.5.3 was pushed. Their Drive notes
  for the next version (read as data): D19 P01, the owner watched Spider move, click and draw its web and wants
  more natural movement, keeping the web on each click and the climb away on its thread, which they liked; find and
  fix unexplained disappearances, telling animation, idle and hidden apart from real failures, on the desktop and
  the browser, without blocking the user. D22 P01: keep web clicks and intentional exits visible; trace
  disappearances across navigation, tab changes and sleep; check speed, size and reduced motion without hiding the
  job status. Plus IDEAS 339 to 342 and 527.
- A. Disappearances, each found with a lab page or a trace, then fixed (`lib/crawler.js`, `lib/dom.js`,
  `lib/engine-crawl.js`, `panel.js`; the crawler's own version `V` 9 → 10, so an old copy on an open page is
  replaced):
  - a modal dialog is in the browser's top layer and covered the spider, the marks and the card. New lab page
    /popup (a dialog with a red ::backdrop over a Widget Store link). The crawler's host is a popover (top layer)
    and `onTop()` raises it again over a newer modal, fullscreen element or popover that is not Spider's own
    (ids `spider-*`). The marks host and the card do the same; the card mounts inside the open dialog
    (`topModal`), since a modal blocks clicks outside it; lines behind the dialog say "(behind a pop-up)"
    (`behind`); `keepUp` re-mounts a card the page removed. The ::backdrop rule `display:none` keeps the page's
    tint off Spider's layers;
  - Back and Forward (the page comes from the back-forward cache, its port to the panel is dead): `pageshow`
    with `persisted` → `reline()`: the panel says yes only while a task of its own works in that tab
    (`crawlHas`), else 'line refused' and the spider climbs away;
  - a reload during a task: `tabs.onUpdated` (complete) puts the spider back (`crawlHere`);
  - a hidden tab: rAF does not run there, so a spider climbing away in it never finished, and a second spider came
    with the next task (test 98zd saw 2). `leave()` destroys at once when `document.hidden`, and a timer ends
    every climb (`dur + 400` ms);
  - sleep: `idleTick` does not count a gap over `ASLEEP_MS` (150 s) toward "Leaves a quiet page after", and while
    a task runs the engine sends 'here' every `KEEP_MS` (20 s), so a long wait for the user is never quiet;
  - hidden for a screenshot: it unhides itself after `HIDE_MOST` (5 s);
  - `contextlost`/`contextrestored` on its 2D canvas: counted and said, then drawn again; `frame()` is in try/catch
    (`drawErr`);
  - watch listeners: pageshow, visibilitychange, resume, contextlost/restored, toggle, fullscreenchange.
- B. Said, not guessed: `where()` adds `seen` and `why` (`seenNow`: moving, waiting, resting, hidden, background,
  leaving, broken with why), `top`, `line`, `drawnAgo`, `fixes` and `uid`; the engine keeps it (`crawlSaw`, with a
  task-wide tally of mends from the uid deltas, as a reload makes a new spider). Debug, "The page spider": the
  state word, why, and "mended this task: …" (`SEEN_WORD`, `FIX_WORD`). The panel's status shows it while a task
  works in a tab or for 10 s after. The self-test's UI-CRAWL record says it was drawn each time Spider asked, or
  how often it was not.
- C. Timing at Pace (`lib/engine-crawl.js`): before, each walk ahead was planned at Normal and Spider was ready
  first, so it hurried 225 to 366 ms of walk into 25 ms. `GAPS` keeps the last 5 real gaps per kind ('chosen':
  from choosing a step to doing it; 'next': from one step to the next) and `gapOf` gives their middle; the walk
  ahead is planned at `GAP_SHARE` (0.9) of it, between the dart's least and the walk's own time. A first diag
  found the learned gaps at about 10 ms: the 'chosen' walk after 'next' replaced the first record for the same
  thing. Fixed (the first record for an id is kept). Now 18 to 29 ms are left when Spider is ready (a few 55 to
  61 ms, the dart's least); the address task takes 3.93 s, as before.
- D. Legs (`lib/crawler.js`): before, planted feet slid with the body (34% of the body at Show) and snapped at
  turns (60 to 78 px). Now `walkLegs` moves the stride phase by the distance walked plus the turn, and each swing
  lands at the body pose predicted for the middle of its stance (position and heading, the turn clamped to what
  is left); a planted foot stays; a step under way finishes; a foot left beyond reach takes a 0.06 s step. A dash
  (`K.gait`) tucks the legs when the speed plus the turn passes `plantMost` (12 steps a second of 2.8 body
  lengths), so a fast pivot at Pace (about 50 rad/s) no longer flicks the feet. The body faces the target in the
  last 40% of a walk; a quick turn (`K.spin`) before the strike when it is still off by more than 0.08 rad; a
  settle (a crouch over 170 ms) after a walk. `thenThere()` keeps pace: if a walk is still going, it hurries and
  the tap, key or typing follows after at most 29 ms. In the traces (gait654.py, rAF in the isolated world): slide
  0.0 px at Show, Normal and Pace; facing at the strike 0.0 rad at Show and Normal, at Pace 0 to 0.06 but one 0.37
  (the next walk setting off).
- E. Look for (new `lib/find.js`, pure): `findTerms` (commas, quotes off, each once, at most 8 of 80 letters),
  `findIn` (Ctrl+F: case-insensitive, spaces folded; every match counted; snippets that never overlap, every match
  in them marked «»), `findSay`, `findReport`. Read site (`crawl`, `lib/engine-research.js`) takes `o.find`: a plan
  line, each page's count and snippets (log icon ✦), the file's LOOKED FOR section first, the result's title
  ("Found on k of n pages" / "Read n pages: not found") and its first lines, `found` in the return; the silk line
  counts only. The web (`lib/web.js`): `find`, each knot's `found` and `snip`, `foundPages`, `foundWords`, in the
  summary, the knot's words and the snapshot; drawn (`lib/web-draw.js`): a pulse when found, a four-point star and
  a dashed ring (`FOUND_MARK`), "Looked for: …" and a key entry. The panel: the Look for box (`#crawlfind`); from
  afar, `read <site> look for <words>` (`lib/remote.js` COMMANDS, `readArgs`), a start-class command under the
  same switches. The site memory is unchanged (codes, never words).
- F. The owner's "speed, size and reduced motion without hiding the job status": a look while Spider asks (Pace
  50%, Show 250%, Less motion) found the bubble on the screen and Spider's card clear of it in all three, the
  card's layer above the spider's (its id is `spider-*`, so the spider never raises itself over it), and one
  fault: with Less motion `seenNow` said "resting · standing still" while Spider waited, because "waiting" needed
  the animation loop. Fixed: with Less motion it waits standing still. `where()` adds `size`, `calm`, `speed`,
  `state` and `bubble` (where the last frame drew it).
- Proof: pieces UI-FIND (new) and BR-POPUP (new), UI-CRAWL says what 6.5.4 changed; self-test checks `popup` and
  `find`; Node `tests/test_find.mjs` (6 tests); lab tests 98zd (disappearances and the words for them), 98ze
  (walks like a spider and in time), 98zf (Look for), 98zg (the job status at every speed and size and with Less
  motion; a real click on the spider goes to the page). The lab's `go()` sets Look for on every Read site (empty
  unless given), so each read says what it looks for.
- Also: the bay (two tips, the history); INSTRUCTIONS.txt (what's new in 6.5.4 at the top, PART 10 is the 6.5.4
  check with S34 a-d, and the zip's name, which had said Spider6.5.1.zip since 6.5.2); IDEAS.md statuses.
- Found on the way: test 47's self-test failed BR-NEWTAB ("no new tab followed") after the new `popup` check
  left its tab in front; the check now closes its tab and goes back to the self-test's own. The first full lab run
  (151 run in 1175 s) failed only test 98zf's own ledger check: it looked at the last 60 ledger lines, which in a
  full run hold earlier tasks' own words (the address task's "12 Lake Road"). It now checks only the read's own
  lines (its start, FOUND and end), which never hold the words; re-run after test 87 (the address task), OK.
- Verification (Linux lab only; nothing has run on Windows):
  - `python -W default -m unittest tests.test_helper tests.test_spider2` = 151 run in 1168 s, OK, 3 skipped (no
    tkinter), after the 98zf fix. The first full run (151 run in 1175 s) failed only 98zf, as above; it ran on the
    same extension code.
  - Lab evidence 6.5.4: 114 records, 103 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and
    DK-CONFIG). UI-CRAWL: "it was drawn each of the 8 times Spider asked; before 2 click(s) the spider was there first
    (walked 45 ms, walked 45 ms)". BR-POPUP and UI-FIND from the self-test.
  - Before it, lab tests on the changed parts: 98zd (33 s), 98ze (28 s), 98zf (12.6 s), 98zg (14.5 s); 11, 47, 55, 56,
    98t, 98y, 98z and 98za (334 s); 01, 47, 95, 96, 98s and 98zd (199 s): OK.
  - Node 190/190 in 14 files (test_find new: 6); `node tests/test_stability.mjs`: 46 checks, 0 unmet; helper 36/36;
    `make_lego.py --check` ok; `node tests/test_promises.mjs` unchanged and passing.
- Delivered (12-27): Spider6.5.4.zip (1,076,895 bytes, sha256 81ba160b...aa3c6db7, `git archive` of ebd870a), tested
  unpacked: the same files as the commit, version 6.5.4, Node 190/190, stability 0 unmet, LEGO check ok, helper
  36/36, lab tests 01, 11, 47, 96, 98t, 98y, 98zd, 98ze, 98zf and 98zg OK (360 s). Demo video
  Spider6.5.4-natural-demo.mp4 (88 s, sha256 7891b551...2558e51d), recorded from the unpacked zip (the lab's
  sample pages and fake AIs):
  - Slow, easy to follow: the address form's walks, feet planted, a turn before each tap, the web on each click and
    the little dance at the end, as they were;
  - Keeps pace (as Spider ships), shown at half speed: each walk as long as the step really takes;
  - a page's pop-up: the spider and the card above it, "Thanks for subscribing, bob@example.com!";
  - Back and Forward while Spider waits: the spider back beside the box ("relined 1, back 1" from the page's own
    count of what it mended), then Allow;
  - the panel's Read site, Look for: lake, "seed swap" (words in quotes are one phrase): the plan line, the
    sparkles and stars on the web, "Found on 4 of 16 pages".
  The first recording had no panel frames (the panel's tab was not the active one in its window); the recorder now
  makes it active first, as 6.5.3's did, and the second recording is the one in the video.

# Spider 6.5.5 (2026-12-27, branch spider/6.5.5-every-screen on top of spider/6.5.4-natural = 9d2de07): every screen

- Why: the owner's direction to keep going toward 10.0 with a download link now and then, "I want visuals of
  everything spider does", and the IDEAS list (from the owner's Drive notes, read as data): 242 (the reader that
  sees nothing), 294 (idle: a soft blue presence), 324 and 325 (the helper and Mission Control blink on each real
  message or check), 326 and 327 (a wait on a slow page as a ripple; a wait that ended early snaps shut).
- A. When the reader sees nothing (IDEAS 242). Some AI websites draw their answer inside a shadow root or a frame;
  `innerText`, which the reader uses, leaves that out, so Spider waited the whole longest wait for 0 characters.
  - `lib/dom.js` `deepMark`, `deepNew`: text inside open shadow roots, the closed roots of web components (only
    elements whose name has a dash are asked: 14 ms instead of 45 ms on a 20,039-element page, measured with
    deepcost.py; open roots only: 10 ms) and same-site frames, new since Spider sent, Spider's own message left out.
    `chrome.dom.openOrClosedShadowRoot` works in the content script's isolated world (seen in the try-out).
  - New `lib/saw.js` (pure): `newLines`, `sawPick`, `sawWhole`, `sawWords`, `sawBrief`.
  - `lib/ai.js`: the deep look runs once the site's "still writing" sign has gone (0.5 s after with "use", 1.5 s
    with "say"; with "use" also when no answer started in 3 s; and when the wait ran out), at most every 0.5 to
    2 s; a whole answer must hold still 0.4 to 0.9 s (2 s or more where the site gives no sign it finished). `sawNothing` takes
    `{ method, sentBy, notes }` (the "use" result had said sentBy 'button' whatever sent it: fixed). The ledger's
    SAW line: how many characters and where, `picture=yes`, never the words.
  - A picture of the AI's page (JPEG, kept in the panel: `window.spider.pics()`), in the log line (🔍), bigger on
    a click (lightbox); on the board an eye at AI (red, crossed out: not used; green: used) and the AI's words with
    the picture (`moves.js` `sawLine`, `sawPic`; `moves-draw.js`).
  - The engine (`sawSay`, `think()`, the noanswer move with `saw`; research, loop and swarm pass it through).
  - New setting `readerMissed` (Settings, AI brain): say (as Spider ships) / use / off. 207 settings;
    `tests/promises/changes.json` added.readerMissed.
  - The helper's lab pages: QUIRK 'shadow' (the answer in an open shadow root) and 'closed' (an `ai-answer` web
    component with a closed root), /ai/shadow and /ai/closed, adapters "shadow" and "closed".
  - Try-out (sawtry.py): say, the first card after 7.3 s (SAW, AMBIGUOUS, BRAIN now planner); use and closed, GOT
    via=deep-shadow in 4 to 5 s; off, the timeout after the whole 40 s wait.
- Found on the way: 6.5.4's self-test had two checks named `find` (and two `t_find` methods): the second hid the
  first, so the page Find check did not run in 6.5.4 and BR-FIND was credited with Look for's result. Look for's
  check is now `lookfor` (`t_lookfor`); new `tests/test_names.mjs` (3 tests) fails on 6.5.4's file. Test 47's list
  gains BR-FIND, UI-FIND and AI-SAW.
- B. The owner's bay map is live (IDEAS 324, 325). `lib/helper.js` times every call and emits `helper`
  { op (its name, 40 letters at most), dir, ok, ms, page } on Spider's own BroadcastChannel, never the arguments
  or the answer; `debug.js` emits `check` { what: 'mc', ok, status, ms } after each Mission Control check.
  `lib/bay.js`: `heardOnMap`, `blink` (a dot along each leg, out and back, amber, red on a problem; a ring that
  grows and fades at the part; 900 ms; still with Less motion), `blinkPath`, `opPart` (python/scripts/runs/
  requirements → Python, note, clicker, desktop → Windows, files/skills/tools/evidence/image/report/log → files),
  `drawBlinks`, `mapState` (`window.spider.bayMap()`); the Helper's and Mission Control's words count them; the
  status follows the last check; the key and two tips.
- C. Each wait for the page (IDEAS 326, 327). `lib/engine.js` `settleSeen` wraps four waits (opening the start
  page, after each step, the scroll's quick settle, goto) and `settleShow` tells the panel (`ui.settle`), which
  emits `settle` for SPHERE. `lib/moves.js` counts them (early, at the longest wait, STOP not counted; `settleLine`,
  Page's words). `lib/moves-draw.js`: a slow ripple at Page from 0.4 s, the seconds from 1 s, a ring that snaps shut
  onto Page in 220 ms when the page settled, an amber ring fading at its widest in 650 ms when Spider went on at the
  longest wait; with Less motion one still ring.
- D. Spider at rest (IDEAS 294). The board shows from the panel's first moment while "Spider at work" is on: before
  the first task, a soft blue glow behind Spider (`stateColor('idle')`), drawn once, no frame loop. The panel tells
  SPHERE the switch (`on` in its `moves` message), so SPHERE's board shows at rest too and hides when switched off
  (before, SPHERE kept showing the last moves after the switch went off). In 6.5 to 6.5.4 the board stayed hidden
  until the first move.
- Proof: piece AI-SAW (new, 125 pieces), UI-BAY and UI-MOVES say what 6.5.5 changed; self-test check `saw`; Node
  `tests/test_saw.mjs` (6), `tests/test_names.mjs` (3), `tests/test_moves.mjs` 26 to 29; lab tests 98zh (the
  reader that sees nothing, three ways), 98zi (the map's blinks), 98zj (the waits for the page, in the panel and on
  SPHERE); 98zc checks Spider at rest in a new panel and on SPHERE.
- Found on the way: 98zh first failed (its log lines picked by index; the panel keeps its last 300 lines: now by
  time). 98zi first failed twice: the lab's helper has real failures (note.open with no display, clicker.status),
  so "1 with no good answer" became any number; the Mission Control chip waited for the 4 s refresh: it now follows
  each check. 98zj first used the newsletter task: typing does not wait for the page (one wait only), and sending
  the form is a risky step that always asks; it now does the store task (two clicks to new pages).
- Also: README (what's new in 6.5.5), INSTRUCTIONS.txt S35 a-f, IDEAS.md statuses, the bay's history, the version
  (manifest, records.js), the setting's help for "Spider at work".
- Verification (Linux lab only; nothing has run on Windows):
  - `python -W default -m unittest tests.test_helper tests.test_spider2` = 154 run in 1208 s, OK, 3 skipped (no
    tkinter), on the release code (version 6.5.5).
  - Lab evidence 6.5.5: 115 records, 104 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and
    DK-CONFIG). AI-SAW from the self-test: "as Spider ships: AMBIGUOUS, 55 characters in a shadow root, picture taken
    after 3.9 s (not taken); "Use it" on a closed root: OK, took 55 characters after 3.3 s". BR-FIND is credited from
    the page Find check again ("found 1 time(s)"), UI-FIND from `lookfor`.
  - 98zh in that run: the first card 5.5 s after the task started with "Say so" (the whole wait in that test: 120 s),
    2.2 s with "Use it".
  - Before it, lab tests on the changed parts: 06, 07, 47 and 98zh; 98zh again (33 s, after its fix); 98zi (after its
    fixes); 98zh, 98zi, 98zb and 98zj; 98zj (after its fixes); 98zb, 98zc and 98zj with Spider at rest: OK.
  - Node 203/203 in 16 files (test_saw 6 and test_names 3 new; test_moves 29); `node tests/test_stability.mjs`: 46
    checks, 0 unmet; helper 36/36; `make_lego.py --check` ok; `node tests/test_promises.mjs` 9/9 (readerMissed in
    changes.json and the README).
  - Pictures looked at (diag pictures, not shipped): the map blinking on a helper message and on a Mission Control
    check; SPHERE's ripple at 1.6 s and its snap (a settle message sent by hand, for the picture only); a new panel's
    board at rest.
  - A slip: I changed the setting's help text while a lab subset (98zb, 98zc, 98zj) was running; the full lab ran
    afterwards on the final code.
- Delivered (12-27): Spider6.5.5.zip (1,109,192 bytes, sha256 0c257361...0085a70d, `git archive` of cf06f90), tested
  unpacked: the same files as the commit, version 6.5.5, Node 203/203, stability 0 unmet, LEGO check ok, helper
  36/36, lab tests 01, 11, 47, 98t, 98zb, 98zc, 98zd, 98zh, 98zi and 98zj OK (342 s; in 98zh the first card came
  5.5 s after the task started with "Say so", 2.1 s with "Use it"). Demo video Spider6.5.5-every-screen-demo.mp4
  (85 s, sha256 b5af2f6d...2dcecfba), recorded from the unpacked zip (the lab's sample pages and fake AIs):
  - a new panel: Spider at rest on the board, the soft blue glow, "Resting: no task";
  - "Say so" (as Spider ships): the test AI Shadow answers in a shadow root; the 🔍 line with its picture, the eye at
    AI and AI's words with the picture, the picture bigger, the ledger's SAW, AMBIGUOUS and BRAIN now planner lines,
    then the planner's card and "The blue widget costs $19";
  - "Use it": the test AI Closed answers in a closed shadow root; the answer is taken (GOT ... via=deep-shadow);
  - the slow profile save (3 s on the sample server): the ripple at Page with its seconds, the snap, then "The page
    settled 1× after a step, on average after 3.4 s";
  - the owner's map: the workbench's two messages (Helper to Python and back), the Helper's words, the Debug page's
    Mission Control check (the lab's page standing in) and its words.
  The first recording kept the panel's size only until the first page window opened (Chrome resets a page's
  emulated size when a new window takes focus); the recorder now sets it again every 0.8 s, and the video maker skips
  the few frames taken before it does.

# Spider 6.6 (2026-12-27, branch spider/6.6-one-spider on top of spider/6.5.5-every-screen = eaeeffb): one Spider

The owner's Christmas request asked for "singularity integration" and visuals of everything Spider does. I read
"singularity" as one Spider that every Caveman Focus part joins, shown honestly: what is joined, what only talks to
Spider, and what is only named in the owner's notes. That reading waits for the owner's word; if they meant something
else, 6.7 follows it.

- **A. No one's name in Spider's files.** The repository is public. Since 5.0 (commit d822458) the credits at the
  bottom of the owner's bay named the owner and a family member, and four notes (IDEAS, PROJECT-LEDGER, README,
  WORKLOG) quoted a Drive document's title with the owner's name; STABILITY-6.3.1.md named them too. All gone from
  6.6's files: the notes say "the owner". A new setting, "Your own line in the credits" (`creditsLine`, Look and
  feel, empty as it ships), puts a line of the owner's own in the credits, kept in this browser only.
  - **The older commits still have them.** Every version from 5.0 to 6.5.5 in the repository's history (and any copy
    or fork made of it) still shows those lines. Only the owner can decide what to do: leave it; make the repository
    private (GitHub, Settings, Danger zone); or rewrite the history without those lines, which needs a force-push of
    every branch and breaks every copy made before it. I have not done any of these.
  - **Caught before the commit:** the first draft of the One Spider test listed the very names and account words it
    guards against, which would have put them back in the public repository. It now checks the parts for any email
    address, and for the words of a private list each PC keeps in `tests/private-words.txt`, which git leaves out; the
    test names no one, and when it fails it says how many words matched, not which.
- **B. Stop one task of a swarm.** `engine-swarm.js`: `stopOne(n, by)` stops one worker (or skips a task still
  waiting: it never starts), answers its cards stop, and writes a KEEPER line (`STOP_ONE by=you`, `before_start`);
  `byYouEnd` marks its row "Stopped by you". The summary counts them: "Swarm done (1 stopped by you)", and the END
  line gains `by_you=N`. The panel's rows and SPHERE's lines have a ■; `remote.js` takes "stop 2" ("stop #2", "stop
  task 2"), and anything else after stop still stops everything. Lab test 98zk.
- **C. Who am I.** `tools/make_files.py` writes `extension/FILES.json`: the first 16 hex digits of each shipped
  file's SHA-256 (text files with CRLF read as LF), the extension's and the helper's; `--check` names the files that
  differ. `lib/whoami.js` checks the loaded files against it in the browser (the same fingerprints, a Node test proves
  they agree with the Python ones for every file), reads this copy (`chrome.management.getSelf`, no new permission),
  and puts it in words. The helper is 3.2.0: `hello` now says which Spider called it (`callers.json`, 30 days, at
  most 20), `callers.list` and `files.check` are new. The Debug page's Health tab starts with the Who am I card; the
  panel warns once when another copy called the helper in the last 15 minutes. New self-test check `files`
  (DBG-WHOAMI). Lab test 98zl, helper test `test_who_am_i_keeps_each_spider_that_calls_and_checks_its_own_files`.
- **D. One Spider** (`lib/one-spider.js`, the bay's new section after Map and key). 23 parts from the owner's
  notes (the Dec 22 workboard, P12, the SSM brief) and Spider's own lab, each with its ring, status, version, what
  it is, what proves it, where the facts come from, the next step, its setting and its piece. Rules a Node test
  holds: a part "In Spider" must come from Spider's own lab with a piece in MILLENNIUM; a part that has not joined
  says its next step; nothing private in it. A part blinks only for real traffic (`heardParts`: a helper message,
  and the Clicker or the note behind it; the Debug page's Mission Control check, which now also passes the version
  its page names; a Boba loop's moves; the phone; a command from the SPHERE website). The owner's order of assembly
  (★ Join next) is kept in `chrome.storage.local` only. The names: each takes the first clear spot around its dot
  (outward, under, over, left, right, then a short name), inner rings first; the rings are ovals in a narrow panel;
  a name with no room waits for a tap or a pointer. A Node test checks every width from 220 to 1200 px: no name off
  the board or on another name or dot, and from 330 px every name fits. Lab test 98zm.
- **E. MILLENNIUM, what needs work, live.** `lib/status.js`: `repairFor` (the next repair: a failing piece that
  stands on another failing piece points at the one furthest down; otherwise from what its test said: the helper,
  Python's tkinter, out of time, refused, or the test's own words; for yellow, why it is yellow), `needsWork` (red
  first, then the most pieces standing on it) and `needsWorkWords`; `isNeedsWorkAsk` catches only questions about
  Spider's own parts. The panel answers such a question in one line and opens `millennium.html#needs-work` (never a
  task). MILLENNIUM: the Needs work view and its list, the repair on each red piece and in the drawer, `#piece=ID`.
  The self-test now says each step on Spider's channel (start, the test running now, each result, the end), and
  MILLENNIUM colours each piece from the same rules as the saved evidence the moment its result comes in, outlines
  the piece being tested, and shows a strip; the saved evidence follows at the end as before. Lab test 98zn.
- Also: README (what's new in 6.6), INSTRUCTIONS.txt (what's new, the update steps, S30, S36 a-f), the bay's
  history, IDEAS.md statuses, the version (manifest, records.js). LEGO: UI-ONE, UI-NEEDS and DBG-WHOAMI (128
  pieces).
- **Caught by the zip test, after the release commit (cf7c231).** The first zip, tested unpacked, failed 4 lab tests,
  one Node test and one helper test; the full lab in the working folder had passed:
  - FILES.json listed `helper/spider_helper.sh`, which the lab's own helper install had made in the working folder
    (git ignores it: each PC makes its own, with its own paths). A clean copy does not have it, and on the owner's PC
    the install makes `spider_helper.bat` instead, so Who am I would have said the helper's files were not as shipped,
    and the self-test `files` would have failed on every PC. `make_files.py` now leaves out the helper's per-PC files
    (the helper's own MACHINE_FILES: its browser registration, its start scripts, its list of extra IDs) and, in a git
    checkout, any file git ignores, naming it; the helper's `files.check` leaves them out too, and `test_whoami` fails
    if FILES.json ever lists one. The fix is a second commit; the zip is made from it.
  - Lab test 98zi waited for the Debug page's Mission Control check to be the newest line on the owner's map. Since
    6.6 the Debug page also asks the panel "Who am I" as it opens, and the helper's real answers to that can come after
    the check (in the clean copy they did, every time). Both lines are real; the test now looks for the check's own line.
  - The fix was checked the same way before the full lab: a snapshot of the working folder, zipped and tested unpacked
    (the zip test now prints whole tracebacks). That found my own slip, the LEGO map out of date after the helper edit
    (one line count: run make_lego.py before make_files.py after every helper edit), and two more lab tests that
    assumed what earlier tests leave behind: 98zk read the previous test's two-row swarm for a moment, right after
    starting its own (the IndexError of the first zip test), and 98zi's words check allowed only the panel and the
    Python workbench among the pages that talked to the helper, while SPHERE, left open by an earlier test, had talked
    too (the words were right). Both now check only what is theirs.
- **Caught while recording the demo** (from the zip of the fix, 5b6920c), by looking at its pictures:
  - A swarm row said its end twice: "Stopped by you: stopped by you (the other tasks carried on)", and since 6.0
    "Done: Done by Spider's own brain (no AI): ..."; the swarm's result card said each line the same way. Now each is
    said once ("Stopped by you (the other tasks carried on)", "Done by Spider's own brain ..."): `saidOnce` in util.js,
    used by the panel's rows and the swarm's end; the words underneath (the row's result, the ledger) are unchanged.
    A Node test (test_js_units) and lab test 98zk check it.
  - On the live wall, a worker with no picture yet (a wait, on no page) showed Chrome's broken-picture sign over its
    tile; now the tile shows only its caption with the reason ("it is not on a web page now"). 98zk checks it.
  - My own slip: the recorder ran 16 hand-picked self-test checks and left out "tab", which opens the page the page
    checks use, so its Prove it failed 7 page checks at once (in 0.9 s, with a raw script error as the reason). The
    shipped Prove it always runs the whole list (only the lab and the recorder ask for a part), so no one else can do
    this; the recorder now runs the 16 checks that need no click, "tab" among them, and gives the test pages a window
    of their own so MILLENNIUM stays in view.
- Verification (Linux lab only; nothing has run on Windows):
  - `python -W default -m unittest tests.test_helper tests.test_spider2` = 159 run in 1240 s, OK, 3 skipped (no
    tkinter), on the release commit (cf7c231), the first time; again on the fixed code (after the zip test's catch,
    above): 159 run in 1225 s, OK, 3 skipped; and a third time on the final code (after the demo's catch): 159 run in
    1241 s, OK, 3 skipped. The shipped evidence is from the third run. Before it, the four swarm tests (98s, 98v, 98x,
    98zk) on the demo's fixes: OK.
  - Lab evidence 6.6.0: 118 records, 107 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and
    DK-CONFIG). DBG-WHOAMI from the self-test: "Spider 6.6.0: 104 of 104 match 6.6.0's list. The helper 3.2.0: 8 of 8
    match Spider 6.6.0's list." (the first run said 9 of 9: it counted the lab's own start script).
  - Before committing the fix: two snapshots of the working folder, zipped and tested unpacked like a release; the
    second passed everything (Node 219/219, stability 0 unmet, LEGO and the file list ok, helper 37/37, lab tests 01,
    11, 47, 98t, 98zb, 98zi, 98zk, 98zl, 98zm and 98zn OK in 255 s).
  - Before it, lab tests on the changed parts: 98zk (twice) and 98s; 98zl; 98zm (several runs while the names were laid
    out); 98zn (3.0 s, with the fresh open of MILLENNIUM): OK.
  - Node 220/220 in 19 files (test_one 6, test_needswork 5 and test_whoami 5 new; test_remote 10; test_js_units 25,
    with the said-once test from the demo's catch); `node
    tests/test_stability.mjs`: 46 checks, 0 unmet; helper 37/37 (the Who am I test new); `make_lego.py --check` and
    `make_files.py --check` ok; `node tests/test_promises.mjs` 9/9 (creditsLine in changes.json and the README).
  - Pictures looked at (diag pictures, not shipped): One Spider at 320 px, 460 px and full width (the first ones showed
    names on top of each other and cut off at the edges: the layout above came from them); MILLENNIUM's Needs work,
    wide and narrow, the live strip, and the drawer's next repair.
- Delivered (12-27): Spider6.6.0.zip (1,170,876 bytes, sha256 e9f3e32c...41750d48, `git archive` of 6c67261), tested
  unpacked: the same files as the commit, version 6.6.0, the file list matches (104 in the extension, 8 of the
  helper), Node 220/220, stability 0 unmet, LEGO check ok, helper 37/37, lab tests 01, 11, 47, 98t, 98zb, 98zi, 98zk,
  98zl, 98zm and 98zn OK (257 s). No per-PC file and no private word list in it; its only email address is the
  sample bob@example.com. Demo video Spider6.6.0-one-spider-demo.mp4 (103 s, sha256 6eef849b...2176f66a), recorded
  from the unpacked zip (the lab's sample pages and test AIs; one made-up environment with three failures, labelled
  as sample data):
  - One Spider in the owner's bay: the board, a tap on Mission Control (what is known, where it comes from, the next
    step), real traffic blinking (a helper ping, the Clicker's status with no good answer, the Debug window's Mission
    Control check), a tap on Spider Unified, and the owner's order of assembly (★1 Spider Unified, ★2 Mission Control);
  - Who am I on the Debug page: Spider 6.6.0 with helper 3.2.0, 104 of 104 files and 8 of 8; then a lab channel
    standing in for a second Spider copy calling the helper, and Who am I saying so, with what to do;
  - a swarm of three: ■ on #1 while it waits; #2 carries on and #3 takes #1's turn; "Swarm done (1 stopped by you)",
    each row and the result card saying its end once, the ledger's STOP_ONE and END lines;
  - MILLENNIUM live during Prove it (16 checks that need no click): each piece coloured the moment its test ends,
    20 passed, 0 failed, in 5.1 s;
  - "Spider, which parts of you aren't working?": answered in one line, never sent as a task, MILLENNIUM's Needs work
    with each piece's next repair (the counts explained: the video's run replaced the environment's results with its
    20, as a whole Prove it does);
  - the sample environment with three failures: UI-LEGO stands on UI-MILL, and its next repair says to repair UI-MILL
    first.
  The first recording (from 5b6920c's zip) is what found the doubled words and the broken-picture sign above; its
  Prove it failed 7 page checks because the recorder left out "tab" (my slip, above). A second try failed to open the
  test pages' window (placed partly off the screen). The third, from 6c67261's zip, is the video. Also seen while
  recording: a run of only some checks replaces the environment's results, as a whole run does. Only the lab and the
  recorder can ask for part of Prove it today; a "prove this piece again" button (6.6.1) must add to the results
  instead, and bring the "tab" check along with any page check.

# Spider 6.6.1 (2026-12-27, branch spider/6.6.1-proof on top of spider/6.6-one-spider = a788285): proof you can hold

The owner's direction: "Push and continue working on spider and make sure that it's fitting everything that I asked
for and desired", toward 10.0 before the next HP test, with a download at each version. 6.6.1 is the part of the 6.6
plan that moved here (IDEAS.md plan row 6.6.1): proof the owner can hold before the HP test.

- **A. Prove one piece again (UI-AGAIN).** The self-test's list moved to `lib/checks.js` (selftest.js re-exports it)
  with `NEEDS` (each page check needs "tab"; "views" needs "agent"; "replay" and "guess" need "approve") and
  `planFor({blocks, checks})`, which brings what is needed along first. MILLENNIUM's drawer has "Prove this piece
  again"; `lib/again.js` sends it to the panel (the cmd `selftest` over the Spider channel, answered with busy or not),
  and the panel shows its plan card ("Prove BR-TAB again", what runs and why) before anything runs. The panel's
  `proveIt` saves only the pieces tested; `trimEvidence` keeps each piece's newest result when the 600-record cap
  drops old ones (the cap was there before; only the choice of what goes changed).
  - **Correction of the 6.6 note above** ("a run of only some checks replaces the environment's results"): it was
    only the lab's own environment. `environments()` showed this browser's records for the lab's id instead of the
    results shipped with Spider, so a demo or lab run in the lab's environment hid every shipped result. On the
    owner's PC the environment is the PC's own and results were always added. `mergeEnvironments` now puts the
    shipped results underneath, marked shipped, and the drawer says where each was earned.
- **C. Each piece's code, line by line (UI-SOURCE).** `tools/make_lego.py` resolves each piece's `src` entries
  (`file Name`, `file a.b`, `helper op`) to file, name and line range, and the lines of each check and lab test that
  prove it, with the first 12 hex digits of each range's SHA-256, into `lib/proof-data.js` (`--check` fails when it is
  stale). `lib/proof.js` words them; the drawer shows "Where it lives", "What its code touches" (permissions in words,
  helper operations) and "What proves it". Each named range opens into its lines, read from the file Chrome loaded
  and hashed again. New self-test check `source` hashes every range again (over 400). Lab test 98zp.
- **D. Who am I reads back more (helper 3.3.0).** New helper messages `browser.profile` (reads the browser's own
  Preferences files, in the folder the browser was started with or the usual Chrome/Edge/Brave/Chromium folders: the
  folder Spider was loaded from, how, its profile FOLDER name only, other Spiders loaded unpacked) and
  `clicker.pairing` (the pairing file, whether it is a valid local pairing, since when, and whether the Clicker
  answers; never the token). No message can steer which folders are read. Who am I adds "Loaded from", "In this
  browser" and "Auto Clicker" (not checked when the owner switched the Clicker or the desktop off). The `files` check
  needs both read back. Helper test `WhoAmIReadBackTests` (a made-up User Data folder with a profile display name that
  must never appear; a fake Clicker on a free local port that must receive the token header). Lab test 98zl reads
  Chrome's real Preferences (it waits until Chrome has written them, about 10 s after start).
- **B. Proof you can hold (UI-PROOF).** `owner-proof.html`, `owner-proof.js`, `owner-proof.css`, `lib/checklist.js`:
  - The checklist P00-P16 from the priority review (D19). Each requirement maps to the pieces that do it (`REQS`, my
    reading of D19; the owner can correct it) and to every idea in IDEAS.md that cites it. `make_lego.py` reads
    IDEAS.md into `lib/proof-data.js` (each idea's words, sources, mark, version) and a Node test holds every idea to
    its line there. The status is computed, never typed: a red piece BLOCKS; nothing built is MISSING; VERIFIED needs
    every piece green here and no idea open; only HP or owner ideas left is BLOCKED with that said; otherwise PARTIAL
    with the next idea to build. NOT APPLICABLE only by the owner's press (kept on this PC; "Count it" undoes it).
    In 6.6.1 most requirements are PARTIAL: their ideas for later versions are still open. That is the honest answer.
  - Every check's last proof in each environment (the HP column), the HP test sheet (Who am I's build lines, then
    the 16 HP runs of IDEAS.md section Z, each with the sign-off fields of D22 section 6 and a verdict; typed text kept
    on this PC; print styles that print only the sheet or only the checklist), this version's answers, and a key and
    map at the bottom.
  - The lab's shipped evidence now also has each Prove it check's own record (timed when the lab's Prove it
    finished, older than the per-piece whole-run records, so MILLENNIUM's colours still come from the whole run).
  - New self-test check `checklist`: a made-up environment with four pieces passing and AI-SAW failing; the probe of
    the page must give P15 BLOCKED by AI-SAW, and every requirement the status the rules give. Lab test 98zq (the page
    end to end: build lines, the table, the sheet kept over a reload, printing, not applicable and back, "Prove P13
    again" to the panel's plan). Node test `test_checklist.mjs` (9).
- **Moved to 6.6.2 (said in IDEAS.md, not dropped):** inputs and outputs per piece (383 is partial: permissions and
  helper operations are done), how pieces make one ability, MILLENNIUM's unfinished links dashed, the owner's
  assembly by drag and its layout kept, a recorded failure on a piece, the Forge IDs, one health list. 396 waits for
  the 3.3.14 source. 393 (a piece's related pieces light) has been true since 5.0 and is marked so.
- **Nothing removed, no new limits:** no setting added, removed or changed (208). The evidence cap is the same 600.
- **Test 24 failed once in the first full run** (a link that opens a new tab: the same test that failed once in 5.0,
  cause unknown then because the dump showed only older log lines). This time the dump said why: when Go was
  pressed, right after the test had opened its page and waited for it to load, Spider found no website tab it could
  work in ("No website tab was open, so Spider opened a search page (DuckDuckGo)"), and the test AI saw DuckDuckGo
  and finished. It passed again in order with tests 18-25 and alone. Spider looks at the active tab of the window used
  last, then at every website tab outside its own AI window; why neither found the new tab is still not pinned. The
  log line now says what Spider saw (how many tabs, and whether the website tabs were only in Spider's AI window), so
  if it fails again the dump says which. The shipped evidence is from the second full run.
- **Found in a review before release (and fixed):** the Proof page kept the environment you chose by its place in the
  list, so a new environment appearing (the HP's first Prove it is sorted first) could switch the page to another
  one; it now keeps it by its id, and a slower reload of the evidence never overwrites a newer one (results land in
  bursts during Prove it). 98zq checks it. 98zq also errored once in eight runs: its wait through a page reload
  asked the page while it was gone; that wait now treats "no page yet" as no answer yet. In a later full run it erred
  once more at the same step: its first look could still reach the old page, ready, an instant before the reload took
  it away, and the next read met the new page half drawn. It now marks the old page and waits for an unmarked one
  (OK three times alone, then in the last full run).
- Also: two lab tests (98zl, 98zq) read Chrome's Preferences without closing the file (a ResourceWarning only).
- **Found in the demo's pictures (and fixed before release):** the P16 card said "Next: idea 48, … (the rest planned
  for 6.6.1)". Idea 48 is partly there in 6.6.1 and the rest is planned for 9.5: the card read the version written
  after 🟡 as the plan for the rest. And 39 of the 41 partly-done ideas are written "🟡 (… 🔜 6.7)", with their plan
  inside the brackets, so they had no version and were ranked last. `tools/make_lego.py` now records each partly-done
  idea's plan for the rest (`r`: its last 🔜), and the card ranks and words it by that (`planOf` in lib/checklist.js);
  the idea lists say "partly there in 6.6.1 · the rest planned for 9.5". Eight cards now name another next idea: P05 and P11
  a sooner one (planned for 6.7 and 6.6.2, where they named 7.x and 6.9); P03, P07, P08, P09 and P13 a partly-done
  idea of the same version that had ranked last; and P16 idea 174 (planned for 7.0). Node tests: each partly-done idea's rest is its
  last 🔜; 48's shape ranks after a 7.0 idea and says "the rest planned for 9.5"; and no open idea, and no card, is
  planned for this version or an earlier one.
- **Also found in the demo's pictures (and fixed):** on paper, the trial numbers ("Trial 487") and the requirements'
  numbers (P00) kept their gold, and the build table's labels, the meters and the header their light grey: faint on
  white. In print every word is now dark (black, or #333 for labels), the header is white, and a status, a piece's
  dot and the bars print in their colours (the empty part of a bar light grey, not navy). Both print layouts looked
  at again as pictures; 98zq checks the trial number, a requirement's number, the build labels and the header on
  paper.
- **Found by the zip test (and fixed before release):** the zip test runs lab tests from the unpacked zip, in a longer
  folder, and 98zl failed: the self-test kept 400 characters of each result, so Who am I's result lost the Auto
  Clicker's line (on a Windows PC, with longer folder names, it would have been cut earlier still). The lab's own copy
  of each check's result (new in 6.6.1) cut it again at 380, so 14 shipped results ended mid-word. Each result now
  keeps up to 1000 characters (selftest.js `DETAIL_MOST`), the lab keeps as much (test_spider2.py `DETAIL_MOST`),
  and the Proof page's tooltip shows it whole (it cut at 600). 98zl now checks the result to the end of its Clicker
  sentence; it passed from a 128-character folder. A Node test holds the two limits together and checks that no
  shipped result reached them. The whole run's summary per piece ("lab suite", since 3.0) is still cut at 380: it is
  a summary, and each check's own result now ships whole beside it.
- Verification (Linux lab only; nothing has run on Windows):
  - `python -W default -m unittest tests.test_helper tests.test_spider2`, first run: 164 run in 1326 s, 1 failure (test
    24, above), 3 skipped. A second run was stopped after 4 minutes when the review above found the Proof page bug.
    Third run: 164 run in 1250 s, OK, 3 skipped (no tkinter); then the zip test found the cut above. Fourth run: 164
    run in 1236 s, OK, 3 skipped (no tkinter); Who am I's result whole (502 characters, to its Clicker sentence). Then
    the demo's pictures found the checklist's "Next" wording above. Fifth run: 164 run in 1238 s, 1 error (98zq, the
    reload above). Sixth run: 164 run in 1232 s, OK, 3 skipped (no tkinter); then
    the demo's pictures found the print colours above. Seventh run, on the final code: 164 run in 1217 s, OK, 3 skipped
    (no tkinter). The shipped evidence is from it (none failed; the longest result 502 characters).
  - Lab evidence 6.6.1: 212 records. One per piece, from the whole run (121: 110 passed, none failed, 11 "not tested
    here": 9 Windows-only, plus DK-NOTE and DK-CONFIG), and, new, one per Prove it check, from the lab's own Prove it
    (91: 81 passed, 10 not run here: they need Windows). The self-test said: "Spider 6.6.1: 112 of 112 match 6.6.1's
    list. The helper 3.3.0: 8 of 8 match"; "416 of 416 line ranges in 60 files hash as MILLENNIUM shows them"; "17
    requirements filled from the probe's evidence, each as the rules give (P15 BLOCKED: AI-SAW failed its latest test
    here: probe failure; P13 PARTIAL); every check's last proof: 59 checks in 2 environments; the HP test sheet: 16
    trials, 160 fields, build lines Spider 6.6.1, helper 3.3.0".
  - Before it: lab tests 98zo, 98zp, 98zq and 98zl together (14.5 s), OK; 98zq ten times before the fix (one error, nine
    OK) and twice after it (OK); tests 18-25 in order and 24 alone, OK.
  - Node 238/238 in 21 files (test_checklist 9 and test_proof 8 new; test_whoami and test_names extended); `node
    tests/test_stability.mjs` 46 checks, 0 unmet; helper 39/39 (`WhoAmIReadBackTests` new); `node
    tests/test_promises.mjs` 9/9 (no setting added, removed or changed); `make_lego.py --check` and `make_files.py
    --check` ok.
  - Pictures looked at (diag pictures, not shipped): the Proof page whole (this build, the checklist cards, every
    check's last proof, the sheet, the answers, the key and map) and its two print layouts as PDF; they found the
    proof table's lab column empty (the shipped results had only whole-run records: the stand-in and the per-check
    records above came from it), the Prove again buttons wrapping, and stale pieces described too vaguely ("last tested
    on Spider 6.6.0" now).

- Delivered (12-27): Spider6.6.1.zip (1,276,912 bytes, sha256 2629d2e8...2c79a7c0, `git archive` of dbb672c), tested
  unpacked: the same files as the commit, version 6.6.1, the file list matches (112 in the extension, 8 of the
  helper), Node 238/238, stability 0 unmet, LEGO check ok, helper 39/39, lab tests 01, 11, 47, 98t, 98zb, 98zk, 98zl,
  98zn, 98zo, 98zp and 98zq OK (253 s). No per-PC file and no private word list in it; its only email address is the
  sample bob@example.com. Demo video Spider6.6.1-proof-demo.mp4 (118 s, sha256 e4ff87e2...36e821bf), recorded from
  the unpacked zip (the lab's sample pages and test AIs, a lab stand-in for the Auto Clicker, and one made-up
  environment where one piece fails, each labelled as sample data):
  - Who am I on the Debug page: Spider 6.6.1 with helper 3.3.0, every file as shipped; the folder Chrome loaded it
    from (the unpacked zip, from the command line) and its profile folder ("Default"); the Auto Clicker not paired (no
    pairing file in the lab, and what to press in the Clicker), then the stand-in paired the way the Clicker pairs:
    answering in 10 ms, idle;
  - the Proof page: this build's numbers from Who am I; the checklist P00-P16 from the lab's evidence (0 VERIFIED,
    16 PARTIAL, 1 BLOCKED: P01, whose rest needs your HP), each card with its pieces in their colours, pieces proved,
    ideas in Spider, its newest test's date, its source and its next idea (P13: idea 201, the rest planned for 7.0);
    the made-up environment beside it;
  - every check's last proof, one column per environment; the HP test sheet typed into (Observed, PASS), kept on this
    PC, and as it prints (only the sheet, every word dark on white);
  - "Prove P13 again" from its card: the panel's plan, Run, "Proved P13, Built-in update workflow and updater
    regression again", and the card's newest test dated just now;
  - MILLENNIUM: a piece's code line by line (lib/tab.js, Tab.attach, lines 105-116), read from the file Chrome loaded
    and hashed again, the same as shipped; then "Prove this piece again" on BR-TAB: its plan in the panel, the run live,
    "Proved BR-TAB again", and every other piece keeping its own result.
  The first recordings found the checklist's "Next" wording (above) and a slip in my recorder (it read the panel's
  previous result title; fixed in the recorder, not in Spider). The third, from d378756's zip, found the faint print
  (above). The fourth, from dbb672c's zip, is the video. In the video's own boxes, long folder paths now wrap and a box
  cut short ends in "..." (the composer, not Spider).


# Spider 6.6.2 (2026-12-28, branch spider/6.6.2-connected on top of spider/6.6.1-proof = abffe5f): everything connected

The owner's direction (Christmas): "visuals of everything spider does", "singularity integration" (read as one Spider
that everything joins; still to be confirmed), "blending without silently removing or re-restricting", and the
standing "Push and continue working on spider and make sure that it's fitting everything that I asked for and
desired". 6.6.2 is the IDEAS.md plan row 6.6.2: the connections, the moves and the turns, drawn. Built in five parts,
each committed locally as work in progress (089502b: A-D; 75a0bb4: D finished; e6ddce0: E), then this release.

- **A. SPHERE's map of everything (UI-KINDS).** `lib/kinds.js` gives each kind of thing a symbol (projects, missions,
  tasks, applications, repositories, skills, scripts, blocks, documents, evidence, what needs you, the checklist
  P00-P16, abilities) and each connection one of seven kinds (contains, requires, produces, supports, depends on,
  blocks, belongs to), each from a real record, never guessed; `lib/graph.js` builds them. A click on a line says why
  the two are linked in the record's own words; the key hides or shows a kind; the trail keeps how you got there.
  "Show me everything connected to Caveman Focus" opens SPHERE on it. Lab test 98zr.
- **B. Moves on the sphere (UI-SPARKS).** Each move travels the sphere itself, a spark along its real lines in the
  colour Spider at work gives it (Calm: the lines light up instead) (`lib/sphere-moves.js`). A cut-off task's saved
  moves are grey with a Resume knot, on Spider at work and on SPHERE; a click on the knot offers the panel's Resume
  (nothing runs until it is pressed there). Every picture is drawn sharp again when the screen's scale changes. Lab
  test 98zs.
- **C. Turns (DK-INPUT).** One swarm task pauses on its own (⏸ on its row, on SPHERE, "pause 2" from afar; KEEPER lines
  in the ledger; the swarm's Resume never wakes it). Steps that use this PC's real mouse and keyboard take them one at
  a time in the order they asked (`lib/input.js`); the task card's chip says who has them and who waits; STOP gives
  them back at once, and the helper (3.4.0, new op `desktop.release`) stops typing between its chunks of 20 characters
  and does no key, click or window change asked for before the STOP. "Goes to" names the site, window, preset,
  script or skill (`routeTarget` in `lib/brain.js`), never the words typed. Prove it check `input`; lab tests 98zt
  and 98zu.
- **D. Site health and one health list (UI-HEALTH, DBG-PAGE).** Read site ends with Site health: broken links with the
  page that linked to each, slow pages, pages with no title (`lib/site-health.js`), on the result card, at the top of
  the file it gives, and on Spider's web (a slow knot wears a small clock). Pages Spider chose not to read are never
  called broken; the ledger gets counts, never words. New setting `crawlSlowSecs` ("A page counts as slow after",
  3 s): it restricts nothing, only the words follow it (promises guard: `added.crawlSlowSecs`). The Debug page's
  Health has each worker on its own row (each swarm task, each reader, the mouse and keyboard with how long and who
  waits, the page spiders, and each SPHERE, MILLENNIUM and Proof page answering for itself) (`lib/health.js`). Prove
  it check `health`; lab tests 98zv and 98zw.
- **E. MILLENNIUM: abilities, your capabilities, a failure replayed (UI-ABILITY, UI-ASSEMBLE, UI-REPLAY).**
  - `lib/abilities.js`: eight abilities, each its steps (pieces) in order and the composite piece whose test runs all
    of it (BR-OPERATE, PY-EXEC, TL-OPERATE; the other five have none and say so). Stage: finished (that test green
    and every step green), pieces (every step green, not proved whole), some, none. Ideas 390, 391.
  - The board's links: solid when the piece they come from is green, dashed when not, nothing crawling along them
    (the old dash animation was decoration, not an event). The key says it. Idea 389.
  - `lib/piece-io.js`: what goes in and what comes out, for all 139 pieces (a Node test holds every piece to it). The
    drawer shows it, the abilities a piece is part of, and its Spider Forge ID. Idea 383.
  - The Forge hand-off's nine candidate IDs sit on eight pieces, none twice (Node test). SP-SAFE-001 needed a piece of
    its own: **POL-STOP** (STOP stops everything), proved by the lab's STOP test (test_05). SP-MOUSE-002, a spider that
    follows the mouse pointer, has no piece and says why: Spider's spiders walk to what Spider uses, never to the
    pointer. `#piece=SP-...` opens the piece with that ID. Idea 395.
  - In my assembly: capabilities the owner names and fills by drag (or from a drawer), each piece dashed while
    something it stands on is missing or not green, what is still missing all the way down (`missingFor`), one click
    to add. A piece put in is accepted into the assembly. Save my layout writes `spider-millennium-layout-<time>.json`
    to Downloads (capabilities, accepted pieces, notes; kind and version checked on load); Load a layout file asks
    first when it would replace anything, leaves out (and names) pieces this Spider lacks, and keeps what was there
    for Undo the load (`lib/assembly.js`). Ideas 388, 397.
  - Replay this failure: the Prove it run a failed result came from (same nonce, same environment) plays back on the
    pieces, each in its result's colour, paced by the run's own timing (at most 7 s), up to the failure, with its
    words, how what it stands on did in that same run, and its next repair (`lib/replay.js`). Nothing runs again.
    The drawer closes for it, so the whole board shows. Idea 398.
  - Prove it's `views` check proves all three on a probe environment (abilities drawn, links, the Forge list; a
    replay of the probe's failure; a capability made in memory and its layout read back), never touching the owner's
    assembly. Lab test 98zx (with a real drag, a real file through the file box, the owner's yes recorded, and Undo).
  - One Spider: each part's folder and owner (idea 191); its "Forge" part's next step now points at the IDs above.
- **Found and fixed on the way (E):**
  - MILLENNIUM hears its own messages (the BroadcastChannel delivers to every other channel object, including the
    page's own listener). With "assembly" newly in the list it reloads on, a drop made while its own earlier save was
    being read back was lost (seen in the look pictures: three pieces put in, two kept). Its own assembly messages
    now carry its page id and are skipped. Lab test 98zx drops three pieces back to back; with the old listener it
    loses BR-CARD (checked), with the fix it keeps all three.
  - The board's lines were drawn where the pieces were before the replay bar pushed them down. A ResizeObserver on
    everything above the board now draws them again when any of it changes size.
  - The words on the page changed a moment after the list they describe (the lab read them in between); the words now
    change with the state, before it is saved.
  - `node --check` on a `.js` file here does not report a module's duplicate declaration (a second `PAGE_ID` slipped
    through it and stopped MILLENNIUM from starting; lab test 98zx caught it). Checks now run on an `.mjs` copy.
- **Found by the first full lab and fixed (release).** The first full run of the release code: 172 run, 4 failed, each
  of which had passed alone. All four were the tests' own assumptions about the state the lab is in, none Spider's:
  - 98zq (6.6.1's Proof page) reloaded the page and read the HP sheet's build lines at once; they come from Who am I
    a moment after the page says it is ready. It now waits for them.
  - 98zr expected SPIDER to support one project. SPIDER supports each project it works on: the one in Settings and
    any a work loop named, and earlier tests run work loops (6 in the full run, correctly). It now counts them.
  - 98zw read the Debug page while the panel still held the previous swarm's rows (the panel keeps them, each with
    how it ended, until the next swarm starts: "Swarm task #1 OK Finished · T-0197 · step 2" was the swarm before).
    It now waits for this swarm's own tasks. A short run of the tests before it (98zt to 98zv) showed the same.
  - 98zs: a tab opened through the debugging port goes to whichever window Chrome last used, which depends on the
    windows earlier tests left. In the full run SPHERE counted no move at all; in a short run it was in front in
    another window, drawing every move, when it should have been behind the work page. It now opens SPHERE as a tab
    in the panel's own window (so the work page opened next really hides it) and waits for the panel's moves so
    far; if SPHERE ever counts no move again, the failure says what it had heard and any error on its page.
  - Also: the Forge list's heading said all nine IDs sit on a piece; one (SP-MOUSE-002) has none. It now says
    "9, 8 of them on a piece of Spider (none twice), 1 with none".
  - The first run also wrote its four failures into the shipped lab evidence; the clean run wrote it again.
- **Found by the second full lab and fixed (release).** 98zq, 98zr and 98zw passed; 98zs again counted no move in
  the full run (and passed in every shorter run), and two old tests failed for the first time: 99z and 99zz ("a
  tampered ledger with keep working still works"). Their task, which names no page, started on `/shop?t=4` in a
  window a swarm had left open (98zt and 98zw never closed their swarm windows; 98s and 98zk do), because Chrome
  still counted that window as the last one used, though the lab's page opener asks for the panel's own window. The
  lab AI then had nothing to do there. Reproduced in a short run of the lab's last eleven tests (the time-out now
  says which page the task started on and what the AI was sent); 98zt and 98zw now close their swarm windows, and
  the same tests pass. Spider is right to start there: that is the page you were looking at.
- **Found by the third full lab and fixed (release): the real cause of 98zs.** 98zs failed a third time, now with
  its new diagnostics: SPHERE had heard no move at all and the panel had drawn none for this task, though the engine
  was already busy with it. A probe after every lab test (taken out again) found the moves switched on in the engine
  and the panel throughout, and the panel's count standing still from 98zk to 98zs, which looked like moves had
  stopped after "stop one swarm task". They had not: in short runs of 98zc to 98zk and of 98zc to 98zr, a move made by
  hand was counted and drawn at once, and 98zs's own task had simply not made its first move yet when the test
  looked. The cause was the test's own wait: "two lines Scrolled down" counted every such line in the panel's log,
  which keeps 300, so with an earlier test's scrolls still there, 98zs checked SPHERE within moments of Go. (Earlier
  in this release I put it down to the window SPHERE opened in. That was a real problem in the short runs, and it
  stays fixed, but it was not why the full lab counted nothing.) Shown in a short run: after 98zb and 98zc, the log
  held 2 such lines before 98zs began. The wait now counts only lines logged after Go, in 98zs and in the two older
  tests that wait the same way (46 and 98zc). The fourth full run passed.
  - 98zc (6.5.1's light): since 6.6.2, SPHERE's empty board names a cut-off task once the panel offers it again
    ("Nothing yet this time: T-… was cut off when Spider closed…"). The test expected only the plain sentence. It
    passed in the full lab by timing and failed in short runs. It now accepts either.
  - 99zz failed again, differently: 98zu (the mouse and keyboard, one at a time) also runs a two-task swarm and left
    its windows open. 99z ran in one of them (and passed, ending on the blue widget's page), so 99zz started where
    the price was already on screen and needed no step to approve. 98zu now closes its swarm windows too; all ten
    swarm tests now do.
- Verification (Linux lab only; nothing has run on Windows):
  - `python -W default -m unittest tests.test_helper tests.test_spider2`: first run 172 run in 1362 s, 3 failures and
    1 error (98zq, 98zr, 98zs, 98zw, above); second run 172 run in 1566 s, 3 failures (98zs, 99z, 99zz); third run 172
    run in 1435 s, 2 failures (98zs, 99zz). Fourth run, on the final code: 172 run in 1361 s, OK, 3 skipped (no
    tkinter). The shipped evidence is from it (none failed).
  - Lab evidence 6.6.2: 227 records. One per piece, from the whole run (129: 118 passed, none failed, 11 "not tested
    here": 9 Windows-only, plus DK-NOTE and DK-CONFIG), and one per Prove it check, from the lab's own Prove it (98:
    88 passed, 10 not run here: they need Windows). The self-test said: "Spider 6.6.2: 121 of 121 match 6.6.2's list.
    The helper 3.4.0: 8 of 8 match"; "516 of 516 line ranges in 70 files hash as MILLENNIUM shows them"; "17
    requirements filled from the probe's evidence, each as the rules give (P15 BLOCKED: AI-SAW failed its latest test
    here: probe failure; P13 PARTIAL); every check's last proof: 61 checks in 2 environments; the HP test sheet: 16
    trials, 160 fields, build lines Spider 6.6.2, helper 3.4.0"; the turns: "#1 had them while #2, #3 waited; then #2
    had them, in the order asked; STOP gave them back (from #2) and #3 never got them"; site health: "DONE: 5 pages,
    1 broken, 1 slow (/clinic/repairs), 1 with no title, 1 not read".
  - Before it, in short runs in the lab's order: 98zt to 98zx with 98zq, 98zr and 98zs (OK); the lab's last eleven
    tests with the time-out's new words (99z and 99zz failed, which showed the window), then its last five and its
    last eight (OK); 98zb, 98zc and 98zs, counting the old scroll lines first (2 found; OK).
  - Node 286/286 in 27 files; `node tests/test_stability.mjs` 46 checks, 0 unmet; helper 40/40; `node
    tests/test_promises.mjs` 9/9 (one setting added, `crawlSlowSecs`, restricting nothing); `make_lego.py --check` and
    `make_files.py --check` ok.
- Delivered (12-28): Spider6.6.2.zip (1,420,665 bytes, sha256 a54e3097...1d94afe5, `git archive` of 14f1f0d), tested
  unpacked: the same files as the commit, version 6.6.2, the file list matches (121 in the extension, 8 of the
  helper), Node 286/286, stability 0 unmet, LEGO check ok, helper 40/40, lab tests 01, 05, 11, 47, 98zb, 98zq, 98zr,
  98zs, 98zt, 98zu, 98zv, 98zw and 98zx OK (271 s). No per-PC file and no private word list in it; its only email
  address is the sample bob@example.com. Demo video Spider6.6.2-connected-demo.mp4 (140 s, 5,644,979 bytes, sha256
  ee6e64ce...30c42eb2), recorded from the unpacked zip (the lab's sample pages and test AIs, a lab hold standing in
  for a long typing step, and one made-up environment with one failed run, each labelled as sample data):
  - SPHERE on Caveman Focus: ten kinds of thing, each with its own symbol; a click on the line between Mission Control
    and Caveman Focus: "Mission Control belongs to Caveman Focus (one is part of the other)", in the record's own words
    ("part of Caveman Focus") and the owner's One Spider notes, with its two ends;
  - a real task ("scroll forever please") with SPHERE in front: each move a spark along the sphere's lines, out to the
    planner AI by its name and back with its answer, a step as far as Browser (a lab page's own site is not drawn);
  - Read site on the lab's bike clinic site (sample): its plan card, then "Site health: 1 broken link, 1 slow page
    (over 1 s), 1 page with no title", the broken link with the page that linked to it, and the web with the slow
    page's knot wearing a clock; the page robots.txt refused is never called broken;
  - the Debug page's Health: a row per worker, from the swarm down (readers, the mouse and keyboard with how long and
    who waits, every open SPHERE and MILLENNIUM page);
  - MILLENNIUM: the eight abilities from the lab's evidence (3 finished end to end; Windows desktop control and Talk to
    the AIs with some pieces green; Read a whole site, From your phone and Stop everything with every piece green but
    no test yet that runs all of it, so not counted as finished); BR-OPERATE's drawer with its in and out and its Forge
    ID SP-CHROME-004; In my assembly, "Shop by myself (sample)" built by drag, with what it still stands on; a made-up
    failed run replayed on the pieces up to BR-CLICK's failure, with what it stood on and its next repair.
  The first recording, from 14f1f0d's zip, is the video.
