# Spider: project ledger (read this first)

Updated 2026-12-14 by a Claude Code session. Short on purpose: the history is in WORKLOG.md.

## Objective and definition of done
Spider is the owner's AI worker for Caveman Focus (CF-0): a browser extension that works in the owner's
own browser and logins, plus a helper on the HP Windows PC, plus a visible Spider on the desktop.
Done means, on the owner's HP: the owner can see Spider on the desktop, address it there, and see it
answer there; give it tasks there and approve or stop each step there; Spider works web pages and
Windows apps only with the owner's OK; everything is in a tamper-evident ledger; STOP always works;
nothing pretends to be verified when it is not.

## Where things are
- Code: github.com/whoiwts110217-creator/spider
  - `main` = Spider 3.0.0 (release; built on 2.6.1).
  - `spider/desktop-note` = this work: Spider Desktop ported onto 3.0.0, plus tasks, cards and
    Pause/Resume from the desktop. Version 3.1.0, helper 2.1.0.
  - Other branches, NOT merged and not touched here: `spider/adaptive-vision-controls` (continuous
    vision + Auto Clicker merge, commit 6d3b8a6), `spider/semantic-controls-hp`,
    `repair/silk-storage-lifecycle-2026-11-29`.
- The owner's private Google Drive holds the continuous-vision / Auto Clicker checkpoint notes, the
  separate Mission Control dashboard packages, and the Spider release zips (not copied here).
- Install guide: INSTRUCTIONS.txt (PART 7 = Spider on the desktop). Architecture: README.md ("3.1").

## Current verified checkpoint
Spider 3.1.0 on branch `spider/desktop-note` (pushed to GitHub). See "Verification evidence".

## Completed (code exists)
- Browser extension 3.0 (UI, silk inspector, shadow DOM, key combos, JSON repair, SPHERE...).
- Spider Desktop (`helper/spider_desktop.py`): note + floating spider, verified status lines,
  owner messages (local reply / brain / task), cards answered on the note, Pause/Resume, STOP,
  Ctrl+Alt+Home / Ctrl+Alt+End (Windows), own hash-chained ledger, key-checked local pipe.
- Helper link (`DesktopLink`, `note.*` ops), extension link (`lib/desktop.js`), engine
  `pauseTask/resumeTask/holdIfPaused`, `askFromDesktop`, tasks from the desktop (`from=desktop`).

## Outstanding requirements
1. Verify on the owner's HP (nothing here has run on Windows): install 3.1, PART 5, PART 7 D1-D12,
   Prove it. Windows-only parts never tested anywhere: named pipe on Windows, hotkeys, transparent
   spider, pythonw start, HP greeting check, survival after the browser closes.
2. Decide whether `spider/adaptive-vision-controls` (vision + Clicker) should be merged with this
   branch; they touch different parts, but neither is verified on the HP.
3. Not built: system-tray icon (the floating spider + menu stand in), files in owner-approved folders
   outside SpiderWorkspace, Spider Desktop acting without the browser panel open.

## Decisions
- Extend, never replace: 3.1 = 3.0.0 + the 2.7 desktop patch (hand-merged where 3.0 had changed).
- Bridge = Chrome native messaging (existing helper) + a named pipe with an HMAC key handshake to
  Spider Desktop. No localhost web server (any web page could reach it). JSON only, never pickle.
- Only the note's own input box makes owner messages; the helper lets only
  status/reply/ack/note/stopped/show/hide/card/card-done reach the note.
- Pause holds at safe points only (before reading the page for a step, before asking an AI,
  between AIs, between loop runs). STOP clears Pause.
- Tests run in a Linux lab (Xvfb + xdotool, real keystrokes into the real window); that is lab
  evidence, not Windows evidence.

## Known defects and blockers
- Blocker for "verified on the HP": this cloud session cannot reach the HP (no Remote Control folder
  shared). The owner's minimum action: install and run PART 7 D1-D12, or share a folder through the
  Claude desktop app's Remote Control so a session can run the checks there.
- `pause(ms)` in engine-loop.js is the loop's wait; the task pause is `pauseTask` (name clash avoided).

## Verification evidence (Linux lab only; nothing has run on Windows)
- CI-equivalent: `make_lego.py --check` ok; `node --check` on every JS file ok; `node --test
  tests/test_js_units.mjs` 11/11; `tests.test_helper` 23/23 on Python 3.12 and 3.13.
- Browser suite, port only (before the 3.1 additions): 70/71; the failure was test_58 planting a
  "newer" 2.9.0 update (stale since 3.0.0; fails on main too). Fixed in the test.
- test_71 (two-way note: real keystrokes, local reply, silk entry ack, brain answer, STOP of a stuck
  task, hide/show, panel closed -> Not connected, helper's independent ledger check): pass.
- test_72 (task typed on the note, its Allow card answered on the note with real clicks, Pause
  holds with no AI message sent, Resume, "Allow + trust this task" on the note, $19 result back on
  the note, stale click ignored): pass.
- Full suite with tkinter + screen (95 tests): 94 passed; test_15 errored because the test harness
  used /shop before its <body> existed (harness timing, not Spider). Harness fixed in 8f073a8.
- After that fix, final full runs on this code (8f073a8):
  - with tkinter + a screen (Python 3.12, Xvfb): 95/95 passed (test_spider2 + test_helper);
  - without tkinter or a screen (Python 3.13): 95 run, 93 passed, the 2 desktop tests skipped as
    designed (Spider says plainly that the note needs tkinter).
- MILLENNIUM lab evidence for 3.1.0 (extension/evidence/lab.json): 68 records, none failed;
  DK-NOTE, POL-APPROVE and UI-SPHERE pass.

## Next executable step
Owner: install Spider3.1.0.zip on the HP (U0-U5, PART 5, PART 7). A session: if the HP becomes
reachable, run `python helper/spider_desktop.py --verify` and Prove it there, record results here.
