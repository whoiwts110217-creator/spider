> **Kept as written, for the record.** This file was written by another assistant with the Spider 6.3.1
> stability candidate (December 20, 2026), which was built on Spider 6.3.0. Every fix it describes is
> blended into **Spider 6.4** (see README, "Spider 6.4"), with nothing removed and no new limits. Two
> things below no longer apply:
>
> - **The feature freeze.** The owner's later instructions replace it: keep building toward Spider 10.0, keep
>   every feature, and never silently remove or re-restrict anything. The "Friday prompt" quoted below is
>   kept only as history; it is not an instruction to anyone.
> - **The first-upgrade blocker** still applies to an HP that has helper 3.1.1: install 6.4 by unzipping
>   it into a **new folder** and loading that folder unpacked (INSTRUCTIONS, step 1), not with the
>   in-Spider updater from 5.2. Once helper 3.1.2 is in place, updates stage every file and roll back on
>   a caught error.
>
> One change from the candidate: it compared web addresses exactly, so a trailing slash could make a
> step falsely fail with "the page did not change". 6.4 keeps the candidate's protection (a changed
> route after # still cancels a planned click) and treats `/page` and `/page/` as the same page.

# Spider 6.3.1 • Stabilization notes

**December 20, 2026 · Test candidate only · Feature freeze remains in effect**

Keep the live HP on its known working copy. This package was built separately from the Drive archive Spider6.3.0.zip. It cannot include unshared repairs. Compare your working tree before applying any changes. This note supersedes the feature portion of the earlier Friday instructions. P00, interface expansion and the roadmap to 10.0 stay parked.

## Friday prompt for Claude

> Keep Spider in stabilization. Back up my latest work, compare it with 6.3.1 and preserve every fix already in place. Reproduce remaining failures before editing. No feature work, paid calls, live updates or restarting held jobs. Test the actual packaged files on a disposable Windows copy. Prioritize STOP during startup and input, safe first upgrade and rollback, one truthful outcome across all surfaces, and recovery after closing or reopening two panels. Confirm the exact target and effect before retrying. Run the checks below and return the smallest fixes, test evidence, rollback steps and unresolved risks. Keep new features frozen until I review the results.

## What changed

| Failure in 6.3.0 | Candidate behavior in the offline checks |
| --- | --- |
| The planner said it failed while the ledger said DONE | The card, task result and ledger reflect the failure. Two consecutive failures stop a loop set to two. |
| Schedule history changed the work limit | Seven successive runs each honored a three-task cap. Pending recurring work is cleared on disable. A fired one-shot can be claimed once. |
| STOP or PAUSE during worker startup still allowed navigation | With the tab delayed, STOP yielded zero navigations. PAUSE held at zero until RESUME allowed one. STOP during the simulated click animation yielded zero clicks. |
| Opening a second panel could interrupt a live task or clear its recovery data | Live job markers protect tasks, loops and swarms. A second engine kept the active task open. A stale cleanup preserved the next record. |
| “Message not sent” could prove success | Fast completion checks reject this negative phrase, stale evidence and missing visible text. “Message sent” passed the positive control. |
| A quoted search split at “then” and an unfinished scroll looked complete | The quoted phrase stays intact. At the scroll limit, Spider asks for another decision if the requested edge is still unconfirmed. Changed routes invalidate planned clicks. |
| A rejected phone alert looked accepted | HTTP 403 and 503 yield false. HTTP 200 means service acceptance only. The desktop idle label now says “Ready for text.” |
| A repeated outage looked unchanged and a failed write looked saved | Repeat total outage and failed memory writes report failure. An unread baseline stays intact and the newly read file remains available. Concurrent site saves kept both records. |
| A one-line edit produced 101 additions | One replacement inside the tracked range produced one addition and one removal on 399, 400, 401 and 500 lines. Exact counts cover up to 400 distinct line codes. Changes beyond that range may lack detail. |

## The first upgrade is still a blocker

An existing installation uses the helper it already has to apply its next ZIP. When the test denied writes to the panel or manifest, the **old 3.1.1 helper left mixed files**, even when the displayed version stayed at 6.3.0. A version badge alone proves nothing. Do not install this over the live folder.

The candidate helper 3.1.2 stages files, writes the manifest last and restores touched files on a caught error. Both injected failures left zero file differences in the disposable tree with that helper. The successful simulations preserved all four machine setup fixtures. Power loss, forced termination, a second failure during rollback and the Windows helper handshake still need testing.

For a Windows trial, stop work and keep held jobs held. Identify the actual profile, extension ID, loaded folder, helper and paired Clicker. Preserve a complete copy of the working folder and a separate profile backup with the browser closed. Use an isolated copy with live dispatch off. If anything disagrees, stop the trial. Restore the complete original folder and matching profile before reopening the original extension. Check helper communication, settings, skills, pending work and history. Preserve new ledger evidence separately. The built-in backup covers only extension and helper files.

## Evidence and remaining work

| Test group | Result |
| --- | --- |
| Original 11 outcome checks | 2 passed on 6.3.0 and 11 passed here |
| Candidate JavaScript | 130 of 130 test entries passed. One entry contains 46 offline checks, including the 11 above. |
| Historical JavaScript suites against candidate code | 5.0 passed 60 of 60. 5.2 passed 64 of 64. Suites overlap. |
| Python helper | 34 passed out of 36. Two desktop-link tests could not create local sockets in this environment. |
| JavaScript syntax and generated LEGO map | Passed |
| Real browser, Windows HP, phone receipt and extended run | Unverified. The local Chromium wrapper lacks its browser executable. The shipped lab evidence belongs to the earlier version. |

The new tests use simulated tabs, planner responses, notifications and storage. The panel checks extract individual functions. They do not exercise a rendered panel. One old assertion expected success after 12 scrolls at 10 percent. It now requires a handoff, and the separate confirmed-bottom case still requires success. Existing protections and the earlier version archives remain intact.

Repeat from the extracted Spider2 directory with Node 24 and Python 3.12.

```sh
node --test tests/test_*.mjs
node tests/test_stability.mjs
python -B -m unittest tests.test_helper -v
python -B tools/make_lego.py --check
```

Run the browser suite in a disposable environment with a working browser. The two blocked helper cases are test_link_needs_the_key_and_carries_json_only and test_switching_off_the_key_lets_any_program_in.

## Proposed threshold for resuming the roadmap

The owner has not set a final threshold. Keep the freeze until they review the following evidence.

1. All applicable suites pass on the packaged build, including the two desktop-link checks. Zero unresolved cases of wrong-target input, work after STOP, duplicate sends, false success or lost recovery data.
2. Prove the first upgrade, file-lock rollback and restart on an isolated Windows copy. Confirm that held work stays held. Test power interruption and a full disk. A failed rollback must identify exactly what needs restoring.
3. On the 4 GB HP, type “Spider Rules!” exactly once in a fresh Notepad document and open Storage without changing it. Repeat after restarting the owner interface. Log the profile, worker, elapsed time, peak memory, model calls, replay ID and observed effect. Compare one and three workers.
4. Reorder duplicate controls after observation and before a write. Pause, change focus, minimize, disconnect and reopen a second panel. Prove no wrong input or duplicate retry. The current recovery store still has a single current-task slot. Simultaneous independent panels and ambiguous confirmations need live checks.
5. Run a 24-hour offline Buddy simulation with delayed replies, restarts and a hard cutoff. Require zero duplicate messages, zero actions after STOP and matching results across the panel, ledger, phone status and Mission Control. Keep costs at zero and live messaging off. Longer unattended use needs separate evidence.

The 24-hour test is a proposed minimum. A passing offline suite alone does not authorize unattended work or a feature release.
