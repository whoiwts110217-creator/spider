# Spider: project ledger (read this first)

Updated 2026-12-20 by a Claude session (Spider 6.3: what changed: Spider remembers each site Read site read, as
codes and never words, and the next read shows the new, changed, failing and fixed pages as rings on the web, a
line under it, the result and the top of the file; a schedule reads a site again and speaks only when it changed.
Built on 6.2, Spider's web, 6.1, live from afar and on every screen, and 6.0, the swarm, Spider's own brain and a
local AI, remote control, and a switch for every limit). Short on purpose: the history is in WORKLOG.md.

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

Owner request for 4.3 (2026-12-18 10:47): "Keep refining, speed, and accuracy", then "Preferably speed".
Measured where each second went (Debug-trail timings), then removed Spider's fixed waits (quick page check:
done when the page is still and nothing the step started is loading; it also waits for slow requests it can
see, which 4.2 did not), let a plan end with a done that the page must prove, open the AI's page only when a
replayed task needs it, and stopped learning from tasks the AI says could not be done.

Owner request for 5.0 (2026-12-18): a "MASSIVE modern visual webcrawler spider overhaul", built on 4.3.1, and
in the panel's owner section: "a key down there with a map ON EVERYTHING(SPIDER, perennail mission control,
etc", everything "completely unrestict toggle and explained", developer tools that "can be removed from final
versions", "extentive debug menus with everything even unnesscery tools", "serial and fun stuff" at the
bottom, and "tips at the bottom of the page under most relavent to intended tab info or goal". The Drive notes ("01 • What the owner asked for") set the bar: one place to ask, see the current
step, stop it, and find evidence of the result; every SPHERE bubble leads to a working action, a labelled
setup step or what is missing; say before a step runs whether it goes to the browser, Windows or a paired
Clicker; say why a job waits. Done as 5.0 (see README): no rule, card or protection changed.

Owner feedback for 5.2 (2026-12-19), after looking at 5.0: "I didn't see any of the functional visual spider
actually moving around in real time"; the owner hoped to "see it move to links" with a body that looks "like a
really cool Webcrawler functionally running around doing things". Done as 5.2 (see README): a spider drawn on
the page Spider works on, walking to each thing before Spider uses it. Every move is a real step; no rule,
card or protection changed.

Owner request for 6.0 (2026-12-19): "Add more moves and functions try to perfect it and swarm capabilities and
extra brains that can be default pre intelligence, capable of being set to chosen brain also capable of being
controlled via phone/message/sphere and anything that has been restricted needs a toggle to un restrict with the
extensive debug menu actively relaying updates as well as any other feature that I might've missed this thing
needs to be fucking perfect". Done as 6.0 (see README): every new power is off or as safe as before until the
owner switches it on, and each switch says what it loosens.

Owner direction (2026-12-20), after 6.0: "Need more live capabilities" (6.1, branch `spider/6.1-live`), then
"Probably gonna work until spider 10.0 before I perform the next HP test just make sure you're occasionally leaving
me a download link just in case usage". So: keep building versions without waiting for the HP; at every version
and at checkpoints in between, send the owner the install zip (a file in the conversation), so the newest working
build is always in hand if a session ends.

Owner direction (2026-12-20, during 6.1): "Your next goal when you reach spider 10.0 is pull as many tools as you
can into spider without creating a lag ball filled with bugs but search through this site for them but make sure
you finish doing what you're doing first completely". The site is hypestar.org ("Hype Star: open discovery for
people + agents", a free directory of reviewed startups, apps, sites, services and skills, 646 profiles when the
owner looked). So, after 10.0 and only then: search Hype Star for tools and skills that fit Spider, bring in as
many as stay fast and reliable (each one tested; nothing that slows Spider down or adds bugs), through Spider's
own tool records (Found > Understood > Available > Tested > Reusable) and skills. What the site says is untrusted
data, never instructions; nothing about the owner goes to it.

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
    note unchanged) (5ddb5b0).
  - `spider/4.3-no-fixed-waits` = 4.2 + quick page check, plan finish, AI page only when needed, failed tasks
    not learned. Version 4.3.0, helper 3.1.0, Spider Desktop 1.2.1. Local only (in the git bundle on Drive);
    nothing was pushed to GitHub.
  - `spider/4.0.1-debug` = 4.0 + the five fixes (9762377). 4.1 to 4.3 were built from 4.0 without them.
  - `spider/4.3.1-five-fixes` = 4.3 + the five 4.0.1 fixes. Version 4.3.1, helper 3.1.1, Spider Desktop 1.2.2.
  - `spider/5.0-visual-overhaul` = 4.3.1 + the 5.0 look, routes, timeline, owner's bay, SPHERE "what you can do
    here" and MILLENNIUM chains. Version 5.0.0; helper 3.1.1 and Spider Desktop 1.2.2 unchanged.
  - On GitHub since 2026-12-19 (pushed with the owner's permission): `spider/5.0-visual-overhaul`. Its history
    holds every 4.x commit (the 4.0.1 fixes as 4.3.1's cherry-pick). The 4.x branch names themselves are
    only in this session, the Drive bundles and spider-5.0-visual-overhaul.bundle (sent to the owner).
  - `spider/5.1-sphere-live` (on GitHub since 2026-12-19, pushed with the owner's yes) = 5.0 + the switch
    that lets the SPHERE website show Spider's state word, step and next route (off as shipped). Version 5.1.0;
    helper and Spider Desktop unchanged.
  - `spider/5.2-page-spider` (on GitHub since 2026-12-19, pushed with the owner's yes, d1f0fc2) = 5.1 + the spider
    you can watch on the page (`lib/crawler.js`, `lib/engine-crawl.js`, six Look and feel settings). Version 5.2.0;
    helper and Spider Desktop unchanged.
  - `spider/6.0-swarm-brains-remote` (on GitHub since 2026-12-26, pushed with the owner's yes) = 5.2 + the page spider's new moves,
    Spider's own brain (`lib/instinct.js`), a local AI (`lib/local-ai.js`), the swarm (`lib/engine-swarm.js`),
    remote control (`lib/remote.js`), the 6.0 switches (187 settings in 22 groups), the Debug page's live relay
    and four "Prove it" tests. Version 6.0.0; helper program 3.1.1 and Spider Desktop 1.2.2 unchanged (the helper's
    test pages gained the ntfy and local AI stand-ins).
  - `spider/6.1-live` (on GitHub since 2026-12-26, pushed with the owner's yes) = 6.0 + live from afar and on every screen: the
    live feed to the phone (`lib/live.js`, `remoteLive`), a picture of the page on request (`screen`,
    `remoteScreens`), the live wall of the swarm's pages in the panel (`liveWall`), SPHERE's swarm lines and
    "Recent steps", the website's swarm numbers, and a new PIN at the PC lifting the remote lock. Version 6.1.0;
    helper program and Spider Desktop unchanged (the helper's ntfy stand-in takes attachments).
  - `spider/6.2-web` (on GitHub since 2026-12-26, pushed with the owner's yes) = 6.1 + Spider's web: Read site draws the site as
    an orb web while it reads it (`lib/web.js` model, `lib/web-draw.js` board) in the panel and, bigger, on SPHERE
    (catching up mid-read), with the spider walking the real threads; `crawlWeb` and `crawlWebMost`; the live
    wall fills the width. Version 6.2.0; helper program and Spider Desktop unchanged (the helper's test pages
    gained the garden site).
  - `panel-expansion` (on GitHub, 44416f1) = 3.0.0 + an earlier Owner-panel expansion written into panel.html,
    panel.js and panel.css. 5.0's owner's bay (lib/bay.js) does that job on the 4.x line; do not merge
    `panel-expansion` into 5.0 (it is based on 3.0.0 and would duplicate the bay).
- The owner's private Google Drive: release zips and checkpoint notes (Spider, Auto Clicker, Mission Control).
- Install guide: INSTRUCTIONS.txt (PART 8 Settings, PART 9 Debug, PART 10 = the check on the HP, S1-S38,
  PART 11 = remote control from the phone (6.1: live, quiet, screen), PART 12 = Spider's own brain, a local AI
  and the swarm). Architecture: README.md ("What's new in Spider 6.6.2", then 6.6.1, 6.6, 6.5.5, 6.5.4, 6.5.3, 6.5.2, 6.5.1, 6.5, 6.4, 6.3, 6.2, 6.1, 6.0, 5.2, 5.1, 5.0, 4.3.1, 4.3, 4.2,
  4.1 and 4.0). Speed bench: tests/bench_speed.py
  (`BENCH_AI=2000,20` makes the test AI behave more like a real AI website; `BENCH_WHERE=1` prints where the
  seconds went).

## Current checkpoint
Spider 6.6.2 on branch `spider/6.6.2-connected` (6.6.1 + everything connected: SPHERE draws every kind of thing with
its own symbol and seven kinds of connection, each from a real record, and says why two things are linked; Spider's
moves travel the sphere; a cut-off task waits grey with its Resume knot; one swarm task pauses on its own; the real
mouse and keyboard go one step at a time, STOP gives them back at once (helper 3.4.0, `desktop.release`), and "Goes
to" names the site, window, preset, script or skill; Read site ends with Site health (new setting `crawlSlowSecs`,
which restricts nothing: 209 settings); the Debug page's health list has a row per worker; MILLENNIUM draws eight
abilities from their pieces (a working piece told apart from a finished ability), each piece's in and out and Forge
ID (STOP became the piece POL-STOP), the owner's own capabilities by drag with save, load and undo, and a recorded
failure replayed on the pieces; One Spider names each part's folder and owner; see WORKLOG). Its commits (089502b,
75a0bb4 and e6ddce0, work in progress; 14f1f0d, the release; and the delivery notes) are local; pushing them waits for
the owner's yes. Install package Spider6.6.2.zip (from 14f1f0d, tested unpacked) and a demo video (140 s): see WORKLOG.
Before it: Spider 6.6.1 on branch `spider/6.6.1-proof`, on GitHub since 12-27 by the owner's yes (6.6 + proof you can hold: a page with the owner's checklist P00-P16
filled from evidence by fixed rules, every check's last proof in each environment (the HP column) and the printable HP
test sheet with this build's numbers; each piece's code line by line with a hash in MILLENNIUM, opening into its lines,
and Prove it's `source` and `checklist` checks; prove one piece, one requirement or one check again, adding to an
environment's results; Who am I reads back the loaded folder, its profile folder, other Spiders in the browser and the
Auto Clicker's pairing (helper 3.3.0); 208 settings, none changed; see WORKLOG). Its commits (5f8bafb, the release;
dcc897f, d378756 and dbb672c, three fixes found by the zip test and the demo's pictures; and the delivery notes
abffe5f). Install package Spider6.6.1.zip and a demo video (9.2 MB): see WORKLOG; the zip, a git bundle and the notes
are on the owner's Drive, the video is not (too big for one upload there: the owner chooses how).
Before it: Spider 6.6.0 on branch `spider/6.6-one-spider`, on GitHub since 12-27 by the owner's yes (6.5.5 + one Spider: the One Spider board in the owner's bay, 23 parts
of Caveman Focus on three rings with honest status, proof, source and next step, blinking only on real traffic, and
the owner's ★ order of assembly; one swarm task stops on its own (■ in the panel and on SPHERE, "stop 2" from afar);
Who am I on the Debug page (FILES.json fingerprints, the helper's files, other Spider copies; helper 3.2.0); MILLENNIUM's
Needs work view with each piece's next repair, opened by "Spider, which parts of you aren't working?", and pieces
coloured live during Prove it; no one's name in Spider's files, with the owner's own credits line on this PC
(`creditsLine`; 208 settings); see WORKLOG). The release commit cf7c231, two fixes after it (5b6920c, which the zip
test called for, and 6c67261, which the demo's pictures did) and the notes commit a788285. Install package Spider6.6.0.zip (from 6c67261, tested unpacked) and a demo video (103 s): see WORKLOG. The older commits on GitHub still have the names (see WORKLOG, 6.6 A).
Before it: Spider 6.5.5 on branch `spider/6.5.5-every-screen`, on GitHub since 12-27 by the owner's yes (6.5.4 + every screen: when an AI answers where the reader cannot
see, Spider looks deeper at once and says so with a picture, and the next AI takes over instead of after the whole
wait (new setting `readerMissed`: say, as it ships / use / off; 207 settings); each wait for the page after a step is
a ripple at Page that snaps shut the moment the page settles; the owner's map blinks on each real message to the
helper and each Mission Control check; the board shows Spider at rest before the first task; 6.5.4's duplicate
self-test name fixed; see WORKLOG), cf06f90 and the notes eaeeffb.
Install package Spider6.5.5.zip (from cf06f90, tested unpacked) and a demo video (85 s): see WORKLOG.
Before it: Spider 6.5.4 on branch `spider/6.5.4-natural`, on GitHub since 12-27 by the owner's yes (6.5.3 + the page spider, natural: each foot stays where it lands, the
body turns to face the thing before the tap, and at Pace each walk is timed to the step's real length; it no longer
vanishes behind a page's pop-up, after Back and Forward, a reload, a tab change or sleep, and the Debug page says
what it is doing and what it mended; with Less motion it says it waits; Read site's Look for, with sparkles on the
web and `read <site> look for <words>` from afar; no setting changed; see WORKLOG), ebd870a and the notes
9d2de07. Install package Spider6.5.4.zip (from ebd870a, tested
unpacked) and a demo video (88 s): see WORKLOG.
Before it: Spider 6.5.3 on branch `spider/6.5.3-every-screen`, on GitHub since 12-27 by the owner's yes (6.5.2 + every mode on "Spider at work": Research's search, each
site read or not and the passages kept for the AIs; each tool Find tools records, coloured by its check; the Boba
loop as a ring of runs around the AI station, with the light between runs and at the end; the AI's plan ahead in
the panel's step list and in SPHERE's new box, a stopped step struck through with why; a command from afar heard,
written in the ledger, started and answered as four moves told apart; no setting changed; see WORKLOG),
6fbb71a and the notes b63e56c. Install package Spider6.5.3.zip (from 6fbb71a, tested unpacked) and a demo video (84
s): see WORKLOG.
Before it: Spider 6.5.2 on branch `spider/6.5.2-checked` (6.5.1 + the fit check the owner asked for on 12-26 and what it
found: nothing was ever silently narrowed, 4.0 to 6.5.1; the page spider keeps pace and walks ahead, so it no
longer slows Spider down (about 0.03 s a step; 6.5.1's Normal cost up to 2.4 s a task); "Fully autonomous" names
all 15 things it leaves as they are; "Installing Python packages" counted as a protection; site memory's two fixed
limits are settings; what leaves the PC and Spider's own brain's steps drawn; narrow windows fixed; see WORKLOG),
on GitHub since 12-26 (the owner's "Yes and continue").
Before it: Spider 6.5.1 on branch `spider/6.5.1-everywhere` (6.5 + every move, everywhere: the light that says what Spider
does and for how long without anything moving, "Unknown" on SPHERE when the panel goes quiet, a thread per AI,
reader and channel, the Clock's face, gold on a learned step used again, guesses dotted until settled, STOP
freezing every bead, a refused command stopping at the gate, the stage clock and the Stop timing, the film of
the last task, and the promise check that nothing is silently removed or re-restricted; see WORKLOG), on
GitHub since 2026-12-26 (the owner's yes). Install package Spider6.5.1.zip and a demo video: see WORKLOG.
Before it: Spider 6.5.0 on branch `spider/6.5-moves` (6.4 + "Spider at work": every move Spider makes drawn as it happens, in
the panel and on SPHERE, from one map of eight stations and 24 acts, with its words and a key; see WORKLOG),
on GitHub since 2026-12-26 with the 6.0 to 6.4 branches under it (the owner's yes). Install package
Spider6.5.0.zip and a demo video: see WORKLOG for what was delivered.
Before it: Spider 6.4.0 on branch `spider/6.4-readers` (6.3 + several readers on one site, each with its own spider; Pause in
Read site; learn before saying free; every fix of the 6.3.1 stability candidate blended in with nothing removed
and no new limits; IDEAS.md, 596 ideas from the owner's Drive with sources and status; see WORKLOG), committed
locally, then pushed to GitHub on 2026-12-26 with the owner's yes. Install package
Spider6.4.0.zip and a demo video: see WORKLOG for what was delivered.
Before it: Spider 6.3.0 on branch `spider/6.3-changes` (6.2 + what changed since Spider last read a site: Spider remembers each
site Read site read, as codes on this PC, never words, and the next read rings what is new, changed, failing or
working again; a schedule can read a site again and speak only when something changed; see WORKLOG), committed
locally, then pushed to GitHub on 2026-12-26 with the owner's yes. Install package
Spider6.3.0.zip (git archive of 7dce0b5), checked unpacked (its extension folder identical to the tested one;
Node 129/129, LEGO check, helper tests, lab 01, 11, 47 and 98z from the zip), and a demo video from the real
extension (Spider6.3-changes-demo.mp4), both sent to the owner.
Before it: Spider 6.2.0 on branch `spider/6.2-web` (6.1 + Spider's web: Read site draws the site as an orb web while it reads
it, in the panel and on SPHERE, with the spider walking the real threads; see WORKLOG), committed locally; pushing
it was pushed to GitHub on 2026-12-26 with the owner's yes. Install package Spider6.2.0.zip (git archive
of 87d40c2), checked unpacked (its extension folder identical to the tested one; Node 120/120, LEGO check, helper
35/35, lab 01, 11, 47 and 98y from the zip), and a demo video from the real extension (Spider6.2-web-demo.mp4),
both sent to the owner. The lab
itself had a bug, fixed in 6.2: it counted failed and skipped lab tests as passed (see Known defects).
Before it: Spider 6.1.0 on branch `spider/6.1-live` (6.0 + live from afar and on every screen; see WORKLOG), committed
locally, then pushed to GitHub on 2026-12-26 with the owner's yes. Install package Spider6.1.0.zip (git
archive of a468762), checked unpacked (its extension folder identical to the tested one; Node 109/109, LEGO
check, helper 35/35, lab 01, 47, 98u, 98v and 98x from the zip), and a demo video from the real extension
(Spider6.1-live-demo.mp4), both sent to the owner. The website half is sphere-site 3be59b8 on `sphere/rev-l-living-network` (the
swarm in numbers on the live line), on GitHub; merging that branch to main publishes cavemanfocus.si and waits for
the owner's word.
Before it: Spider 6.0.0 on branch `spider/6.0-swarm-brains-remote` (5.2 + the swarm, brains, remote control and the 6.0
switches; see WORKLOG), committed locally, then pushed to GitHub on 2026-12-26 with the owner's yes. Install package Spider6.0.0.zip
(git archive of 929faf9), checked unpacked (its extension folder identical to the tested one; Node 94/94, helper
35/35, lab 01, 47, 98s and 98w from the zip), and a demo video from the real extension, both sent to the owner. The website half is two more
commits on the sphere-site branch `sphere/rev-l-living-network`, on GitHub since 2026-12-19 (fddbded: Spider's
Stop, Pause, Resume and Status buttons; a1a1cca: the task and next step line), each shown only when Spider says
its owner allowed it. Merging that branch to main publishes cavemanfocus.si and waits for the owner's word.
Spider 5.2.0 on branch `spider/5.2-page-spider` (5.1 + the spider on the page; see WORKLOG), on GitHub since
2026-12-19 with the owner's yes (d1f0fc2). Install package Spider5.2.0.zip (git archive of 967d00f, the 5.2
commit), a demo video from the real extension and a private demo page, all sent to the owner.
Before it: Spider 5.1.0 on branch `spider/5.1-sphere-live` (5.0 + the SPHERE website switch; see WORKLOG), on GitHub since
2026-12-19 with the owner's yes. Install package Spider5.1.0.zip (git archive of 702dcfe, the 5.1 commit), sent
to the owner with backup bundles of both branches. The website half is the sphere-site repository's Rev L,
branch `sphere/rev-l-living-network` (9efc28b), also on GitHub; merging it to main publishes the site and waits
for the owner's word.
Before it: Spider 5.0.0 on branch `spider/5.0-visual-overhaul` (on top of 4.3.1 = `spider/4.3.1-five-fixes` 6aa7bca, see
WORKLOG). Install package Spider5.0.0.zip (git archive of the branch head). See "Verification evidence":
Linux lab only.

## Completed (code exists)
- 6.6.1: `owner-proof.html`/`.js`/`.css` and `lib/checklist.js` (Proof you can hold: `REQS`, `judge`, `lastProofs`,
  `buildLines`), `lib/checks.js` (`NEEDS`, `planFor`), `lib/again.js`, `lib/proof.js` and the generated
  `lib/proof-data.js` (`make_lego.py`: source line ranges and hashes, IDEAS.md read in), `mergeEnvironments` in
  `lib/status.js`, `trimEvidence` in `lib/records.js`, MILLENNIUM's "Where it lives" and "Prove this piece again",
  the self-test's `source` and `checklist` checks, the helper's `browser.profile` and `clicker.pairing` (3.3.0).
- 6.6: `lib/one-spider.js` (the One Spider board), `lib/whoami.js` and `tools/make_files.py` (Who am I, FILES.json),
  `stopOne`/`byYouEnd` in `lib/engine-swarm.js`, `repairFor`/`needsWork`/`isNeedsWorkAsk` in `lib/status.js`,
  MILLENNIUM's Needs work view and live Prove it, the self-test's `prove` messages, the helper's `callers.list` and
  `files.check` (3.2.0), the `creditsLine` setting.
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
- 4.3: quickSettle, pageStillMs (400), loadingWaitSecs (5), planDone; noStartSecs default 30 for new set-ups;
  `dom.js quiet`, `tab.js settle/netState/watchNet`, `engine-replay.plannedFinish`, lazy AI opening for exact
  replays, `done.failed` (never learned, "Could not be done"), Debug-trail timings, the note shows "waiting"
  before "stopped"; lab pages /slowsave, /jumpy, /latenav; the lab AI's writing speed is adjustable
  (/aispeed). 148 settings.
- 5.0: `theme.css` + `lib/look.js` (one look on every page, Daylight Ops reaches derived colours, calm mode),
  `lib/emblem.js` (the living emblem), `lib/steps.js` (the task timeline), routes (`brain.ROUTES`, `routeOf`)
  and the why line (`waitWhy`, `waitSetting`), the Evidence and See it in SPHERE buttons, the owner's bay
  (`lib/bay.js`, `bay.css`: map and key, all 148 settings, quick checks, developer tools incl. a guarded CDP
  console, serial and fun, tips per tab; loaded with a dynamic import so a final version can drop it),
  SPHERE `doHere`/`doCoverage`, MILLENNIUM chains (`status.js` `chainOf`, `blockersOf`, `chainEdges`,
  `usersOf`), help text for the last 12 settings, 8 new pieces (UI-ROUTE, UI-STEPS, UI-WHY, UI-EVIDENCE,
  UI-DOHERE, UI-CHAIN, UI-BAY, UI-LOOK; 108 pieces in 14 groups), lab tests 93 and 94, tests/test_look.mjs.
- 5.1: `sphereSiteState` and `engine.shareSphere()` (the SPHERE website may show Spider's state word, step and
  next route, after the owner's yes); lab test 65b. 149 settings.
- 5.2: `lib/crawler.js` (the spider drawn on the work tab: walk, tap, type, scan, brace, drag, wait beside
  what a card asks about, done, problem, leave; silk; `standAt`; closed shadow root, no pointer events),
  `lib/engine-crawl.js` (Engine brick `Crawl`: `crawlBefore`, `crawlTap`, `crawlState`, `crawlTour`),
  `Tab.crawl`, `dom.js` (its box left out of the quick page check; `rect` gives the size), the panel's
  `spider-crawler` port, six settings (155), Health row, bay map node, tip and Test walk, UI-CRAWL
  (109 pieces), lab test 95, four Node tests (one fails if an Engine brick replaces another's method).

- 6.0: `lib/instinct.js` (Spider's own brain), `lib/local-ai.js` (`LocalChat`, `localTarget`), `brainChoices`,
  `lib/engine-swarm.js` (Engine brick `Swarm`, `swarmTasks`, `tileFor`, `swarmCounts`), `lib/remote.js`
  (`parseCommand`, `mayRun`, `statusText`, `helpText`, `RemoteLink`), the panel's Swarm mode and remote section,
  `sphere-bridge.js`/`sw.js` (`sphereCommands`, `sphereDetails`), `notify.js` `replyHint`, the page spider's new
  moves, 32 new settings (187 in 22 groups; Careful resets all of them), Debug Health rows Brains, Local AI, Swarm,
  Remote control with live chips and tips, the bay's four new parts, MILLENNIUM AI-OWN, AI-LOCAL, AG-SWARM,
  RC-REMOTE (113 pieces), "Prove it" tests swarm, remote and localai, lab tests 96, 97, 98, 98s, 98t, the lab's
  ntfy and local AI stand-ins, Node tests test_brains and test_remote.
- 6.1: `lib/live.js` (`LiveFeed`, `stepKind`; the feed of each step to the phone), `engine.livePicture()` and
  `tab.held()` (a picture of the work page), `remote.js` `live`, `quiet`, `screen [N]` (`sendLive`,
  `sendPicture`, `headerWord`), the panel's live wall of the swarm's pages (`#sw_wall`), SPHERE's swarm lines and
  "Recent steps" (`seeWorker`, `noteStep`), the website's swarm numbers (`shareSphere` `rec.swarm`,
  `sphere-bridge.js cleanLive`), `followRemoteLock` (a new PIN at the PC lifts the remote lock), schedule ids
  never reused and a removed watch's snapshot forgotten (`schedule.js`), 5 new settings (192 in 22 groups),
  MILLENNIUM RC-LIVE, RC-SCREEN, UI-WALL, UI-TRAIL (117 pieces), "Prove it" test wall, lab tests 98u, 98v, 98x,
  Node test test_live.
- 6.2: `lib/web.js` (`SiteWeb`: the crawl's events as knots, threads, rings, routes, snapshots), `lib/web-draw.js`
  (`WebView`: the board, the walking spider, growing and sliding knots, names that never cover each other),
  `engine-research.js crawl` `webSay()`, the panel's `#webboard` (`webEvent`, `web-sync`), SPHERE's `#webcard`
  (`webHeard`), settings `crawlWeb` and `crawlWebMost` (194 in 22 groups), the Debug page's "Spider's web" fact,
  the owner's bay (map part with live status, key, tips, history, saying), the live wall's `auto-fit`, the
  helper's garden test site, MILLENNIUM UI-WEB (118 pieces), "Prove it" test web, lab test 98y, Node test
  test_web (in CI).
- 6.3: `lib/web-memory.js` (each site's record: codes of each page's words and lines, titles, failures, links
  seen; `pageChange`, `merge`, `tally`, `sayChanges`, `changeReport`, save, index, forget), `engine-research.js
  crawl` (compares as it reads, "WHAT CHANGED SINCE ..." at the top of the file, marked result lines, silk
  `CHANGES` counts, the record saved even for a stopped read), `web.js`/`web-draw.js` (each knot's change, the
  change line, rings that pulse once when found, `showChanges` under the board and on SPHERE), schedule kind
  `site` (panel `siteOnce`, its own notification kind `site`, the form's pages, SPHERE's card, the graph),
  settings `crawlRemember`, `crawlRememberSites`, `crawlChangeLines`, `crawlChangeIgnoreNumbers` (198 in 22 groups), the Debug page's
  "Sites' webs" and "Forget the sites' webs" (typed YES) and "What changed" fact, the bay's "Site memory" part,
  the helper's changed garden (`/garden/flip`), MILLENNIUM UI-CHANGES and SCH-SITE (120 pieces), "Prove it" test
  changes, lab test 98z, Node test test_webmem (in CI).
- 6.4: Read site's readers (`crawlReaders`, 1-16; `engine-research.js crawl`: free list, hand-out order, page
  budget counting pages in flight, `polite()` per-site turns, robots promise cache, `renderTurn`), the web's crew
  (`web.js`, `web-draw.js` READER_COLORS), Pause in Read site, learn-before-free in `runAgent`'s `end()`, the
  helper's `/garden/slow` and `/garden/log`, MILLENNIUM AG-READERS (121 pieces), "Prove it" test readers, lab test
  98za, Node test_readers (in CI); the 6.3.1 candidate's fixes (true outcomes, schedules claimed once, Stop and
  Pause in start-up and before every input, live job markers, negation-aware proof, quoted searches, scroll
  handoff, ntfy acceptance, site-memory truth, helper 3.1.2 staged updates, desktop 1.2.3), `sameRoute`,
  tests/test_stability.mjs (in CI); STABILITY-6.3.1.md; IDEAS.md. 199 settings in 22 groups.
- 6.5: Spider at work (`lib/moves.js` STATIONS, ACTS, makeMove, MoveLog; `lib/moves-draw.js` MovesView,
  showMoves, movesLegend; `engine.js move` and the moves said in runAgent, begin/end, Pause/Resume/STOP,
  engine-research (Ask, Research, Read site's readers), engine-loop (Boba), engine-replay (replayed and learned
  skills), engine-swarm (workers); the panel's schedules, phone alerts and commands from afar), the panel's board
  and SPHERE's card (`moves-sync`), the Debug page's "Spider at work", the bay's part, tips and history,
  MILLENNIUM UI-MOVES (122 pieces), "Prove it" test moves, lab test 98zb, Node test_moves (in CI). 202 settings in
  22 groups (`movesOn`, `movesKeep`, `movesLines`).
- 6.5.1 and 6.5.2: see WORKLOG (the light, film and Unknown; the page spider keeping pace; the fit check).
- 6.5.3: every mode on "Spider at work" (`lib/moves.js` acts `kept` and `noted`, `loopNote`, `loopLine`,
  `toolsLine`, the light's `loop` and `loopend`; `lib/moves-draw.js` `drawLoop`, `satellite` `needs` and `found`,
  the key's fourth line; `engine-research.js` search and source moves; `engine-loop.js` loop, run and of on each
  move; `engine.js` the plan signal (`plan`, `planStop`, `planCut`), tool names on Tools moves, the channel in a
  task's start; `lib/steps.js` planned, cut and left rows; `sphere.js renderPlan`; `panel.js noteWritten`,
  `noteAnswered`; `lib/remote.js` `onReplied`). Lab tests 10, 32, 36, 43, 87, 98t check them; Node test_moves,
  test_look, test_remote. No setting changed (206).
- 6.5.4: the page spider, natural (`lib/crawler.js` `walkLegs`, `K.spin`, `K.settle`, the dash, `thenThere`, `seenNow`,
  `onTop`, `reline`, `idleTick`; `lib/engine-crawl.js` `GAPS`, `gapOf`, `crawlKeep`, `crawlHere`, `crawlSaw`; `lib/dom.js`
  `topModal`, `behind`, `keepUp`; Debug's "The page spider"); Look for (`lib/find.js`, `crawl`'s `o.find`, `lib/web.js`
  found, `lib/web-draw.js` `FOUND_MARK`, `lib/remote.js` `readArgs`). Pieces UI-FIND and BR-POPUP (124); self-test
  `popup` and `find`; lab tests 98zd to 98zg; Node test_find. No setting changed (206).
- 6.5.5: every screen (`lib/saw.js`; `lib/dom.js` `deepMark`, `deepNew`; `lib/ai.js` the deep look and `sawNothing`;
  `lib/engine.js` `sawSay`, `settleSeen`, `settleShow`; `lib/moves.js` saw and settles; `lib/moves-draw.js` the eye,
  `drawSettle`, the resting glow; `lib/helper.js` `tell`; `lib/bay.js` `heardOnMap`, `blink`, `drawBlinks`,
  `mapState`; `debug.js` the `check` message; `panel.js` pictures, lightbox, `onSettle`, `movesRest`; `sphere.js`
  settle and `mvOn`). Piece AI-SAW (125); self-test `saw` (and `lookfor`, renamed from 6.5.4's second `find`); lab
  tests 98zh, 98zi, 98zj; Node test_saw, test_names. One new setting, `readerMissed` (207).

## Outstanding requirements
1. Verify on the owner's HP (nothing 4.x, 5.x or 6.x has run on Windows): install the newest zip (6.5.5, U0-U7 by hand),
   PART 5, PART 6, PART 7 D1-D12 (still not done for 3.1 either), PART 10 S1-S35 (S11-S14 are the 5.0 checks,
   S15 the 5.1 check, S16 the page spider, S17-S21 the 6.0 checks, S22-S25 the 6.1 checks, S26 the 6.2 check,
   S27 the 6.3 check, S28 the 6.4 readers, S29 the 6.5 Spider at work, S31 the 6.5.1 light, film and Unknown, S32 the 6.5.2
   page spider keeping pace, the preset's list and the narrow panel, S33 the 6.5.3 modes on "Spider at work", S34
   the 6.5.4 walk, the disappearances, Less motion and size, and Look for, S35 the 6.5.5 reader that sees nothing,
   the waits for the page, the live map and Spider at rest), PART 11 with a real phone. Whether the real AI
   websites the owner uses ever answer inside a shadow root is unknown: the lab's two test AIs stand in for them. What the
   page spider's new legs cost on the HP is unmeasured (a little more arithmetic each frame while it walks); if it
   stutters there, "Less motion" or Quick are the fixes, and a report says which. The page spider's speed on the HP (a 4 GB machine) is unmeasured: if it stutters, "Less motion" or
   Quick are the fixes, and a report says which. Keeps pace was measured only in the lab (about 0.03 s a step). How many swarm windows the HP takes is unmeasured too (2 or 3
   is the guess in the help), and so is the live wall's cost there (one picture at a time, at most one every
   0.6 s, only while the panel is in front; "Live wall" off is the fix), and Spider's web's (it draws only while
   a walk or a slide runs, at most about a second each; Less motion or "Draw the site's web" off are the fixes).
   Spider's web has met only the lab's sites; a real big site is the first real test of `crawlWebMost`. What
   changed (6.3) has met only the lab's garden site changed on purpose: a real site whose pages carry a date or a
   counter on every page would be "changed" on every read (each new line is shown, so the reason is visible);
   "Ignore numbers when comparing" is the fix for those, but content that rotates (a random "related posts"
   box, ads) would still read as changed: if the owner's sites do that, the next step is to learn which lines
   change on every read and leave them out.
1a. Remote control has only met the lab's ntfy stand-in, which follows ntfy.sh's documented JSON (`/json?poll=1`,
   `since`, tags, Bearer tokens) and, for 6.1's pictures, its documented attachments (the file as the body, with a `Filename` header);
   the real ntfy.sh and the ntfy phone app are untested. The local AI has only met
   the lab's stand-in in both APIs; a real Ollama or LM Studio is untested (Ollama needs OLLAMA_ORIGINS for an
   extension; Spider says so on a 403).
1b. Measure 4.3 with the owner's real free AIs (the lab's test AI is cooperative; whether real ones send good
   plans and plan-ending dones is untested). Next speed-ups to try: when the first AI is slow, also ask the
   next one and take the first valid step (costs the second AI's free messages only on slow answers); keep
   Boba and the brain AI in separate tabs so a loop doesn't reload each page for every task.
2. Windows-only parts never tested anywhere: note "keep above other windows" off, note desktop keys
   off (4.3.1 unregisters them; only a user32 stand-in tested), Auto Clicker limits, "stop if the window changes", "any key" and "same program" against the real
   Clicker, and the helper's extension list through the Windows registry (the manifest file it points to is
   what `set_extra_ids` rewrites; tested on Linux files only).
   Owner decision (from 4.0.1, still open): "Stop if the target window changes" cannot be switched off
   with Clicker v1.5.25 (it enforces it): remove that switch, or change the Clicker to allow it.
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
- "Prove it on this PC" always runs under the shipped rules, whatever the owner's settings are. (6.0: its swarm
  test lets ordinary steps go ahead for that test only, and says so in its name.)
- Remote control (6.0) is off as shipped and listens only while a Spider panel is open (an MV3 service worker
  cannot be counted on to poll). Stop and help never need the PIN; watch, brake and control need no switch beyond
  the channel's; answering cards and new work each have their own switch and a PIN; risky cards wait for the PC
  unless typed-YES; a task from afar starts in a new tab unless switched; the SPHERE website gets task words only
  with its own typed-YES switch; every command, done or refused, is a REMOTE ledger line, never the PIN or an
  answer's words.
- Spider's own brain never guesses: one plainly named step and exactly one thing on the page that fits, or it asks
  the AI. It plans; it never answers in words.
- Settings and Debug pages are Spider control pages: the AI cannot work on them unless the owner turns
  that on (typed YES).

## Known defects and blockers
- Fixed in 4.3: a task the AI ended with done was learned even when it said it failed. Now only when the AI
  marks the done "failed": an AI that writes "Could not save" without the mark is still learned from (the
  saved proof then shows the failure, so the next replay cannot finish on its own: safe, one AI message more).
- The quick page check can read a page too early only when a step's effect comes later than "How long the
  page must be still" (400 ms) with nothing loading in between (a timer, not the network): the test pages
  cover the network case. Raise the setting for such a site.
- Blocker for "verified on the HP": this cloud session cannot reach the HP (no folder linked). The owner's
  minimum action: install 5.0 and do PART 10, or open this chat in the Claude desktop app on the HP and
  add the Spider folder (+ menu, Add folder) so a session can run checks there.
- "Prove it on this PC" tests the shipped settings on purpose (it checks that a page can't press Allow,
  among others), so it asks for a few clicks even when the owner runs Fully autonomous.
- A lab screen without a window manager keeps every Tk window on top, so "keep above other windows" can
  only be checked on Windows.
- Found in 5.2 while recording a demo, fixed in 6.0: Spider opened the AI's window at 520 by 760 near the top
  right (`engine.js` `brainHost`), and on a screen under about 420 px tall in Windows' scaled pixels Chrome refused
  it ("Bounds must be at least 50% within visible screen space"). The 6.0 demo recording found the same for the
  swarm's windows (a 13th window on the HP at 125% would have been 41% on the screen). Now every window Spider
  opens is cut to the screen and put wholly on it (`fitWindow`), and a box still refused opens anyway, placed by
  Chrome (`createWindow`). Node tests and lab test 98w.
- Found by the full 6.1 lab runs, fixed in 6.1: nothing but a 10-minute wait lifted the remote-control lock
  after wrong PINs, not even the owner at the PC (now a new PIN or switching phone control off does); schedule
  ids could be given twice and a removed watch kept its page snapshot (now never reused, and forgotten). Lab only:
  a test left a swarm's windows open and a later task started in one (the lab now cleans up and focuses the
  window it opens a tab in).
- Found in 6.2, in the lab itself, fixed in 6.2: on Python 3.11 and later a lab test's `tearDown` always saw
  "success" (unittest sets it afresh for each part of a test), so `extension/evidence/lab.json` counted a failed
  lab test, and a skipped one, as passed (a 6.2 run with one failure proved it: its lab.json said all passed).
  No shipped evidence file hid a failure (each came from a fully green run), but the 5.0 to 6.1 files showed
  DK-NOTE and DK-CONFIG green in the lab when their tests (71, 72, 83) were skipped there for want of tkinter:
  since 5.0 those two were not tested in the lab (in the 4.x labs Spider's own self-test ran the note). `outcome()` in tests/test_spider2.py reads the test's own
  failures, errors and skips, subtests included; a skip is "not tested here" with its reason (YELLOW).
- Found by the first full 6.3 lab run, fixed in 6.3: the panel keeps its newest 30 notifications, and the
  self-test's notification checks (NOTE-SEND in the watch test since 2.4, and 6.3's site schedule) counted
  "the ones after the Nth": once the list was full they found none, so on a busy PC "Prove it" could say "no
  notification went out" when one did. Notifications are numbered now and the checks use the numbers; lab
  98z proves it with a full list.
- Found in the first full 6.4 lab run and fixed before release (never shipped): blending the candidate's
  `end(status, note, finalize)` I put the "Done" status (`finish()`) inside it, while Spider was still busy, and the
  loop's `looping = false` had moved after its last status; the panel reads busy when the status changes, so after
  a task started by a schedule (or a loop) the Go button stayed off and the next Go did nothing (test 59 after
  test 55's schedule; ten later tests failed the same way). `finish()` now follows `end()`, the loop is over before
  its last status (as in 6.3), and test 55 checks that Go works after a scheduled task.
- Found by the first targeted 6.4 lab run and fixed: "Prove it"'s click-walk check (UI-CRAWL approve) counted
  walks after the Nth of a list kept to 20, so once the list was full it saw none ("before 0 click(s)"); walks are
  numbered now (`crawlSeq`). A pre-6.4 flaw that bit only on a busy PC.
- Found by the third full 6.3 lab run, fixed in 6.4 (learn before saying free): Spider said it was free (`end()`: busy off) a moment before it has
  settled its guesses and saved what it learned (`learnFrom` runs after it), so a task started at once after
  another might not find the skill the first one just taught. Lab test 88 read the log too early because of
  it (fixed in the test: it waits for the skill and the "Not learned" line). 6.4 settles guesses, saves the skill
  and clears the cut-off record inside `end()`, before busy goes off.
- Lab test 24 (a link that opens a new tab) failed once in the first full 5.0 run and passed in every run
  since (alone, in order with tests 01-24, and in the final full run). Its cause is unknown: the old
  failure dump showed only older log lines. Dumps now show the newest lines; if it fails again, read them.

## Verification evidence (Linux lab only; nothing has run on Windows)
- 6.6.2 on `spider/6.6.2-connected`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 172 run in
  1361 s, OK, 3 skipped (no tkinter), on the final code (before it, three full runs failed, each on the tests' own
  assumptions about what earlier tests left, never on Spider: a wait that counted an earlier test's scroll lines,
  swarm windows left open, the previous swarm's rows, Who am I's build lines read too early, SPIDER's project count;
  see WORKLOG). Lab evidence 6.6.2: 227 records (129 per piece: 118 passed, none failed, 11 "not tested here"; 98 per
  Prove it check: 88 passed, 10 not run here). Node 286/286 in 27 files; stability 46 checks, 0 unmet; helper 40/40;
  promises 9/9; `make_lego.py --check` and `make_files.py --check` ok.
- 6.6.1 on `spider/6.6.1-proof`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 164 run in
  1217 s, OK, 3 skipped (no tkinter), on the final code (before it, the first full run failed test 24 once: Spider found
  no website tab right after the test opened one; the zip test found results cut at 400 characters and the demo's
  pictures a wrong "Next" idea and faint print colours, all fixed; see WORKLOG). Lab evidence 6.6.1: 212 records (121 per piece: 110 passed, none
  failed, 11 "not tested here"; 91 per Prove it check: 81 passed, 10 not run here). Node 238/238 in 21 files;
  stability 46 checks, 0 unmet; helper 39/39; promises 9/9; `make_lego.py --check` and `make_files.py --check` ok.
- 6.6.0 on `spider/6.6-one-spider`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 159 run
  in 1241 s, OK, 3 skipped (no tkinter), on the final code (after two fixes: the zip test of the release commit found
  that FILES.json listed the lab's own helper start script, and the demo's pictures found a swarm row saying its end
  twice and a broken-picture sign on the live wall: see WORKLOG). Lab evidence 6.6.0: 118 records, 107 passed, none failed, 11 "not tested
  here". Node 220/220 in 19 files; stability 46 checks, 0 unmet; helper 37/37; `make_lego.py --check` and
  `make_files.py --check` ok.
- 6.5.4 on `spider/6.5.4-natural`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 151 run
  in 1168 s, OK, 3 skipped (no tkinter), after test 98zf's own ledger check was narrowed (the first full run failed
  only that, on the same extension code). Lab evidence 6.5.4: 114 records, 103 passed, none failed, 11 "not tested
  here". Node 190/190 in 14 files; stability 46 checks, 0 unmet; helper 36/36; `make_lego.py --check` ok.
- 6.5.3 on `spider/6.5.3-every-screen`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 147
  run in 1048 s, OK, 3 skipped (no tkinter), after tests 93 and 98zb were updated to the new order (the first full
  run failed only those two, on the same extension code). Lab evidence 6.5.3: 112 records, 101 passed, none failed,
  11 "not tested here". Node 184/184 in 13 files; stability 46 checks, 0 unmet; helper 36/36; `make_lego.py --check`
  ok. Stills of the five pictures in the lab's Chrome: see WORKLOG.
- 6.5.2 on `spider/6.5.2-checked`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 147 run
  in 1049 s, OK, 3 skipped (no tkinter), after the bay fix. The first full run (147 OK, 1069 s) came before two
  late fixes (see WORKLOG): the bay rebuilt every
  switch 50 ms after any settings change, losing a click that landed during the rebuild (test 94, run after 47, 50,
  62 and 82, failed three times; after the fix it passed three times), and two status lines that did not know Keeps
  pace. After the second full run, the Settings page's jump (outline kept until the scroll is over, the setting in
  the middle of the window): lab tests 73, 74, 75 and 86 OK on it. Node 178/178 in 13 files; `node tests/test_stability.mjs`: 46 checks, 0 unmet;
  helper 36/36; `make_lego.py --check` ok. Lab evidence 6.5.2: 112 records, 101 passed, none failed, 11 "not tested
  here" (9 Windows-only, plus DK-NOTE and DK-CONFIG). Speed: Keeps pace 0.05 to 0.21 s a task over no page spider
  (final bench, `BENCH_POLL=0.05`). The zip (Spider6.5.2.zip, from 8fbccfa) tested unpacked: same files, Node
  178/178, LEGO ok, helper 36/36, lab 01, 11, 47, 95b and 98zb OK; demo video recorded from it.
- 6.5.1 on `spider/6.5.1-everywhere`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 146 run
  in 1083 s, OK, 3 skipped (no tkinter), on the final code (second full run; the first failed 47, 62 and 98zc and
  errored the three tests after 98zc: fixed, see WORKLOG). Node 172/172 in 13 suites (the promise check among them);
  `node tests/test_stability.mjs`: 46 checks, 0 unmet; helper 36/36; `make_lego.py --check` ok. Lab evidence 6.5.1:
  112 records, 101 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and DK-CONFIG); UI-MOVES
  GREEN. The zip (Spider6.5.1.zip, from 41960e7) tested unpacked: same files, Node 172/172, LEGO ok, helper 36/36,
  lab 01, 11, 47, 98zb and 98zc OK; demo video recorded from it.
- 6.5.0 on `spider/6.5-moves`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 145 run
  in 1125 s, OK, 3 skipped (no tkinter), on the final code. New: test 98zb (Spider at work: the gate while waiting, SPHERE mid-task,
  the moves after two Allows, a command from afar as a bead, a click on a station, the key, the Debug page, the
  switch); 47 expects UI-MOVES. Node 156/156 in 12 suites (new: test_moves, 13); stability 46 checks, 0 unmet;
  helper 36/36; `make_lego.py --check` ok. Lab evidence 6.5.0: 112 records, 101 passed, none failed, 11 "not
  tested here" (9 Windows-only, plus DK-NOTE and DK-CONFIG); UI-MOVES GREEN. The first full run failed 47 and 98zb
  (fixed: see WORKLOG); the second and third were green. Spider at work has met only the lab's sample pages and fake AI.
  The zip (Spider6.5.0.zip, from 4554fc6) tested unpacked: same files, Node 156/156, LEGO ok, helper 36/36, lab 01,
  11, 47 and 98zb OK; demo video recorded from it.
- 6.4.0 on `spider/6.4-readers`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 144 run
  in 1124 s, OK, 3 skipped (no tkinter). New: test 98za (readers at once, slow garden, request log), 55 checks Go
  after a scheduled task, 47 expects AG-READERS, the helper's locked-manifest test. Node 143/143 in 11 suites (new:
  test_readers, 11; test_stability, 46 offline checks of the candidate's fixes); `make_lego.py --check` ok. Lab
  evidence 6.4.0: 111 records, 100 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and
  DK-CONFIG); AG-READERS GREEN. The run before it stopped at 120 of 144 (Go stayed off after a scheduled task:
  fixed). Readers at once have met only the lab's sample site.
  The zip (Spider6.4.0.zip, from d3d9418) tested unpacked: same files, Node 143/143, LEGO ok, helper 36/36, lab 01,
  11, 47 and 98za OK; demo video recorded from it.
- 6.3.0 on `spider/6.3-changes`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 142 run in
  1012 s, OK, 3 skipped (no tkinter). New: test 98z (what changed, end to end through the panel); 98y starts from a
  forgotten site; 47 expects UI-CHANGES and SCH-SITE; 88 waits for what Spider learns. Node 129/129 (new:
  test_webmem, 6; three more in test_web); `make_lego.py --check` ok. Lab evidence 6.3.0: 110 records, 99 passed,
  none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and DK-CONFIG); UI-CHANGES and SCH-SITE GREEN.
  Runs before it: 141 of 142 (notifications counted past a full list: fixed in Spider and the self-test), one cut
  off at 132 of 142 by a session pause, 141 of 142 (test 88 read its log too early: fixed in the test; Spider
  saying it is free before it has learned is noted for 6.4). What changed has met only the lab's sample site.
- 6.2.0 on `spider/6.2-web`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 141 run in
  964 s, OK, 3 skipped (no tkinter). New: test 98y (Spider's web, panel and SPHERE, mid-read and at the end, Less
  motion, switched off); 47 expects UI-WEB. Node 120/120 (new: test_web, 11, four of them driving the board with a
  stand-in canvas and clock); `make_lego.py --check` ok. Lab evidence 6.2.0, the first written by the fixed lab:
  108 records, 97 passed, none failed, 11 "not tested here" (9 Windows-only, plus DK-NOTE and DK-CONFIG, whose lab
  tests need tkinter); UI-WEB GREEN. Runs before it: 141 OK (before two refinements), 140 of 141 (a stale check in
  98y), one stopped to fix the lab, 141 OK (skips then counted red), 140 of 141 (98t's PIN check matched a random
  hash: fixed in the test). Spider's web has met only the lab's sample sites.
- 6.1.0 on `spider/6.1-live`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 140 run in
  915 s, OK, 3 skipped (no tkinter). New: tests 98u (the live feed, quiet and pictures to the phone), 98v (the
  live wall), 98x (SPHERE's swarm lines and newest steps, the website's numbers); 47, 65b and 98t extended; 55
  hardened. Node 109/109 (new: test_live; schedule ids); `make_lego.py --check` ok. Lab evidence 6.1.0: 107
  records, none failed; 9 Windows-only pieces "not testable here"; RC-LIVE, RC-SCREEN, UI-WALL and UI-TRAIL GREEN.
  Earlier full runs: 139 of 140 (the remote lock, a real gap, fixed) and 138 of 140 (schedule ids, a real gap,
  fixed; and a lab test that left a swarm's windows open, fixed). Pictures and the live feed have met only the
  lab's ntfy stand-in; the live wall's cost on the HP is unmeasured.
- 6.0.0 on `spider/6.0-swarm-brains-remote`: `python -W default -m unittest tests.test_helper tests.test_spider2`
  = 137 run in 840 s, OK, 3 skipped (no tkinter). New: tests 96 (the page spider's moves), 97 (Spider's own brain),
  98 (a local AI), 98s (the swarm), 98t (remote control), 98w (every window fits the screen); 47, 65, 65b and 82
  extended. Node 94/94 (new: test_brains, test_remote, window fitting and swarm units; the 6.0 switches in
  test_settings); `make_lego.py --check` ok. Lab evidence 6.0.0: 103 records, none failed; 9 Windows-only pieces
  "not testable here"; AG-SWARM, AI-OWN, RC-REMOTE, AI-LOCAL and UI-CRAWL GREEN. Earlier full runs passed 135 of
  136 twice: one real bug (a swarm task that names no page started on Spider's AI chat page when that window was
  the last one used; fixed, test 98s sets that case up) and one race in test 65 (fixed in the test); a third run,
  136 of 136, came before the window fix that the demo recording found. The welcome page's window button checked
  once by hand in the lab (440 by 600 on an 800 by 600 screen). Remote control has met only the lab's ntfy
  stand-in, the local AI only the lab's stand-ins.
- 5.2.0 on `spider/5.2-page-spider`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 131 run
  in 738 s, OK, 3 skipped (no tkinter). New: test 95 (the spider on the page). Node 64/64 (new: walk times, legs
  and gait, where it stands, no brick replacing another's method); `make_lego.py --check` ok. Lab evidence 5.2.0:
  99 records, none failed; 9 Windows-only pieces "not testable here"; UI-CRAWL GREEN (self-test: both click
  walks real, 397 and 266 ms, and the spider gone at the end). The first full run caught a real bug (the page
  spider's `crawl` replaced Read site's; see WORKLOG), fixed before this run. Watched end to end with the real
  extension on the lab pages (frames of the work tab). Speed on the HP not measured.
- 5.1.0 on `spider/5.1-sphere-live`: `python -W default -m unittest tests.test_helper tests.test_spider2` = 130 run
  in 616 s, OK, 3 skipped (no tkinter). New: test 65b (the website sees Spider's state only after the owner's yes,
  only four coarse fields, taken back on no). Node 60/60; `make_lego.py --check` ok. Lab evidence 5.1.0: 98 records,
  none failed; 9 Windows-only pieces "not testable here". End to end outside the suite with the real Rev L page.
- 5.0.0, final run on d822458: `python -W default -m unittest tests.test_helper tests.test_spider2`
  = 129 run in 610 s, OK, 3 skipped (no tkinter in this lab). 35 helper + 94 browser (new: 93 route, why,
  timeline and Evidence; 94 owner's bay, MILLENNIUM chain and SPHERE actions). Node: test_js_units 14/14,
  test_semantic_controls 12/12, test_settings 23/23, test_look 22/22 (new). `make_lego.py --check` ok.
  Lab evidence 5.0.0: 98 records, none failed; 9 Windows-only pieces "not testable here"; UI-ROUTE,
  UI-STEPS, UI-WHY, UI-EVIDENCE, UI-DOHERE, UI-CHAIN, UI-BAY and UI-LOOK GREEN. The first full run on 5.0
  found a real race in the new Evidence button (fixed, see WORKLOG). Screens checked at 1366x768 and a
  420-wide panel, dark and light, with no page or console errors.
- 4.3.1, final run on 3589eb5: `python -W default -m unittest tests.test_helper tests.test_spider2` = 127 run
  in 599 s, OK, 3 skipped (Spider Desktop note tests: this lab's Python 3.13 has no tkinter). 35 helper (3 restored
  from 4.0.1) + 92 browser. Node: test_js_units 14/14, test_semantic_controls 12/12, test_settings 23/23.
  `make_lego.py --check` ok. Still Linux lab only.
- 4.3.0, final run on the last commit: `python -m unittest tests.test_helper tests.test_spider2` = 124/124 in 650 s
  (32 helper, 92 browser; new: 89 quick page check incl. the same tab twice and the old wait reading too early,
  90 plan finish refused without proof; 87, 88, 46, 06 updated: one AI message for the form, a failed run not
  learned, 46 waits for the resumed message instead of 2 s, 06 turns replay off). Node: test_js_units 12/12,
  test_semantic_controls 12/12, test_settings 23/23. `make_lego.py --check` ok. Lab evidence 4.3.0: 90 records, none failed; 9 Windows-only pieces "not
  testable here"; FAST-SETTLE and FAST-PLANDONE GREEN.
  Speed: README (4.3) and tests/bench_results.json.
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
- 4.0.1 (2026-12-17): 778d291 on Python 3.13 without tkinter (first run of that variant): browser 82 ok,
  3 skipped, 0 failed. Five fixes with tests (note snap-back, desktop keys really released, debug trail
  overwrite, live Clicker runs with window-watch off, crawl look-alike origin). On the fix: node 28/28,
  helper 30/30, LEGO ok; full browser suite on Python 3.12 + tkinter was running at the Drive checkpoint.
- After the final run, one real fix (see WORKLOG): updates no longer overwrite this PC's helper set-up files,
  which are no longer shipped. Re-run after it: helper 27/27; browser 01, 47, 57, 58, 62, 71, 72 pass.
- Nothing has run on Windows or the HP.

## Next executable step
Owner: say whether to push `spider/6.6.2-connected` to GitHub (6.0 to 6.6.1 are there), whether "singularity" means
what 6.6 assumes (every Caveman Focus part joined into one Spider, shown on the One Spider board and, in 6.6.2, on
SPHERE's map of everything), what to do about the names still in the older commits (WORKLOG, 6.6 A), and how to put
the 6.6.1 demo video on Drive (9.2 MB: one upload there takes about 7.5 MB; two parts, a smaller copy, or by hand). The owner plans to keep building toward 10.0 before the
next HP test, with a download at each version. When the HP test comes: install the newest zip by hand (U0-U7 in
INSTRUCTIONS.txt: not the green bar while the helper is 3.1.1), then PART 10 (S1-S38; S15, S20 and the website part
of S25 need Rev L live on cavemanfocus.si; S17-S21 are the 6.0 checks, S22-S25 6.1, S26 6.2, S27 6.3, S28 6.4, S29
6.5, S31 6.5.1, S32 6.5.2, S33 6.5.3, S34 6.5.4, S35 6.5.5, S36 6.6, S37 6.6.1 and S38 6.6.2), PART 11 with your phone, and send the
"Report a problem" file. The Proof page (✓ Proof in the panel) prints the HP test sheet with the build's numbers. Look at the website's `sphere/rev-l-living-network` and say when to merge it to main, which
publishes cavemanfocus.si. A session: if the HP becomes reachable, run PART 10 there and record results here.
