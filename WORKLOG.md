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
