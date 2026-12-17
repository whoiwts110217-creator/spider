# Spider: project ledger (read this first)

Updated 2026-12-16 by a Claude session (Spider 4.0). Short on purpose: the history is in WORKLOG.md.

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

## Where things are
- Code: github.com/whoiwts110217-creator/spider
  - `main` = Spider 3.0.0 (release). Not touched.
  - `spider/desktop-note` = Spider 3.1.0 (desktop note, tasks/cards/Pause from the note). Not touched.
  - `spider/4.0-overhaul` = this work: 3.1.0 + `spider/adaptive-vision-controls` + `spider/semantic-controls-hp`
    + `repair/silk-storage-lifecycle-2026-11-29`, then the 4.0 settings/debug overhaul. Version 4.0.0,
    helper 3.0.0, Spider Desktop 1.1.0.
- The owner's private Google Drive: release zips and checkpoint notes (Spider, Auto Clicker, Mission Control).
- Install guide: INSTRUCTIONS.txt (PART 8 Settings, PART 9 Debug, PART 10 = the 4.0 check on the HP).
  Architecture: README.md ("What's new in Spider 4.0").

## Current checkpoint
Spider 4.0.0 on branch `spider/4.0-overhaul`. Install package Spider4.0.0.zip (git archive of the
branch head). See "Verification evidence": Linux lab only.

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

## Outstanding requirements
1. Verify on the owner's HP (nothing 4.0 has run on Windows): install 4.0 (U0-U7), PART 5, PART 6,
   PART 7 D1-D12 (still not done for 3.1 either), PART 10 S1-S8.
2. Windows-only 4.0 parts never tested anywhere: note "keep above other windows" off, note desktop keys
   off, Auto Clicker limits and "stop if the window changes" against the real Clicker.
3. Not built (listed on the Settings page, "Not built"): solving CAPTCHAs (will not be built), working
   with the panel closed, system-tray icon, clipboard reading, continuous vision during tasks.
4. Mission Control is only health-checked (does the dashboard answer); no typed adapter to drive it.

## Decisions
- Extend, never replace: 4.0 = 3.1 + the three side branches + the overhaul. `main` untouched.
- One registry (`lib/settings.js`) is the single source of truth; a test fails if code reads a setting
  that is not in it ("nothing hidden"). Defaults = the 3.1 behaviour; a test checks the 4.0 policy decides
  exactly like 3.1's `brain.classify` under the defaults.
- Every restriction became a setting the owner can change completely, with safe defaults. Loosening asks
  (typed YES for "risky"), shows a bar in the panel, and is written in silk. Exceptions, listed on the
  Settings page with the reason: integrity checks whose only effect when off would be letting another
  program or web page impersonate the owner (real-click-only Allow buttons, the helper's extension ID
  check, the note's key handshake and owner-message rule, the saved-script fingerprint, update checks,
  hash-checking the ledger). What happens on a broken ledger IS a setting.
- CAPTCHA solving is not offered and will not be built (said on the Settings page).
- "Prove it on this PC" always runs under the shipped rules, whatever the owner's settings are.
- Settings and Debug pages are Spider control pages: the AI cannot work on them unless the owner turns
  that on (typed YES).

## Known defects and blockers
- Blocker for "verified on the HP": this cloud session cannot reach the HP (no folder linked). The owner's
  minimum action: install 4.0 and do PART 10, or open this chat in the Claude desktop app on the HP and
  add the Spider folder (+ menu, Add folder) so a session can run checks there.
- A lab screen without a window manager keeps every Tk window on top, so "keep above other windows" can
  only be checked on Windows.

## Verification evidence (Linux lab only; nothing has run on Windows)
- Baseline before any change: 3.1.0 = 95/95 in this lab (Python 3.12 + tkinter, Xvfb 1366x768).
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
