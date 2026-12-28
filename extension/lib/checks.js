// checks.js -- the list of Prove it's checks, which pieces each one proves, and (6.6.1) what each check needs
// to run, so one piece can be proven again on its own. Plain data and words: MILLENNIUM, the Proof page and the
// Node tests read it without loading the self-test itself (selftest.js runs the checks).

// kind: auto (runs by itself) | click (needs your click on Spider's card) | desktop (Windows test window)
export const TESTS = [
  { id: 'helper', kind: 'auto', blocks: ['PY-HELPER', 'PY-ENV'], name: 'The helper answers and reports Python' },
  { id: 'input', kind: 'auto', blocks: ['DK-INPUT'], name: 'The mouse and keyboard go to one step at a time, in the order asked; STOP gives them back at once, a step still waiting never gets them, and the helper takes STOP for typing (6.6.2)' },
  { id: 'tab', kind: 'auto', blocks: ['BR-TAB'], name: 'Open a page and take hold of the tab' },
  { id: 'read', kind: 'auto', blocks: ['BR-READ'], name: 'Read the page: text and a numbered list of controls' },
  { id: 'find', kind: 'auto', blocks: ['BR-FIND'], name: 'Find words anywhere on the page' },
  { id: 'click', kind: 'auto', blocks: ['BR-CLICK'], name: 'Click a button with real (trusted) input; the page confirms it' },
  { id: 'type', kind: 'auto', blocks: ['BR-TYPE'], name: 'Type into a box and check what landed' },
  { id: 'key', kind: 'auto', blocks: ['BR-KEY'], name: 'Press Enter; the page confirms it' },
  { id: 'secret', kind: 'auto', blocks: ['POL-SECRET'], name: 'Refuse to type into a password box' },
  { id: 'card', kind: 'auto', blocks: ['BR-CARD'], name: 'Show the approval card; the page cannot press it' },
  { id: 'popup', kind: 'auto', blocks: ['BR-POPUP'], name: "A page with a pop-up open: its controls come first, the AI's numbered boxes are drawn above it, and the card goes inside it, where your click reaches it" },
  { id: 'scroll', kind: 'auto', blocks: ['BR-SCROLL'], name: 'Scroll the page' },
  { id: 'goto', kind: 'auto', blocks: ['BR-NAV'], name: 'Open a page and verify it really changed (and report when it did not)' },
  { id: 'newtab', kind: 'auto', blocks: ['BR-NEWTAB'], name: 'Follow a link that opens a new tab' },
  { id: 'skillmd', kind: 'auto', blocks: ['TL-SKILLMD'], name: 'Recognise a SKILL.md instruction package' },
  { id: 'policy', kind: 'auto', blocks: ['POL-RISKY', 'POL-CODEGATE'], name: 'Risky steps and Python always ask, even with auto-allow on (as shipped)' },
  { id: 'silk', kind: 'auto', blocks: ['SK-CHAIN', 'SK-PYCOMPAT'], name: "Python re-checks every code in Spider's silk ledger" },
  { id: 'tamper', kind: 'auto', blocks: ['SK-TAMPER'], name: 'An edited silk line is caught (by the browser and by Python)' },
  { id: 'files', kind: 'auto', blocks: ['DBG-WHOAMI'], name: 'Who am I: every file Chrome loaded is as this version shipped it (FILES.json), and so are the helper\'s files; where the browser loaded it from and the Auto Clicker\'s pairing are read back' },
  { id: 'source', kind: 'auto', blocks: ['UI-SOURCE'], name: "Each piece's code is where MILLENNIUM says: every line range it shows (and each check's) is read again from the files Chrome loaded and hashed again" },
  { id: 'checklist', kind: 'auto', blocks: ['UI-PROOF'], name: 'Your checklist P00-P16 is filled from evidence: on the Proof page a probe\'s results give each requirement the status it earned, beside every check\'s last proof and the HP test sheet with this build\'s numbers' },
  { id: 'aichat', kind: 'auto', blocks: ['AI-CHAT'], name: "Send a message to a test AI in Spider's window and read the reply" },
  { id: 'saw', kind: 'auto', blocks: ['AI-SAW'], name: "When the reader sees nothing: a test AI draws its answer inside a shadow root, which Spider's reader cannot see. As Spider ships, Spider looks there as soon as the site stops writing, takes a picture of the AI's page and says so, without taking the text; with \"Use it\", the answer is taken from a web component's closed shadow root" },
  { id: 'agent', kind: 'auto', blocks: ['AG-PLAN', 'AG-VERIFY', 'AG-MISSION', 'UI-ROUTE', 'UI-STEPS'], name: 'A whole task: the brain picks steps, Spider does them, the answer is right; each step said where it went and how it ended' },
  { id: 'boba', kind: 'auto', blocks: ['LOOP-BOBA'], name: 'A work loop: a test Boba hands out a task, Spider runs it and reports back' },
  { id: 'py-run', kind: 'auto', blocks: ['PY-RUN', 'PY-OUT'], name: 'Run a Python script; its output matches what the browser computes' },
  { id: 'py-err', kind: 'auto', blocks: ['PY-ERR'], name: "A script's error is caught and shown" },
  { id: 'py-file', kind: 'auto', blocks: ['PY-FILE'], name: 'A script writes and reads a file' },
  { id: 'py-timeout', kind: 'auto', blocks: ['PY-TIMEOUT'], name: 'A script that runs too long is stopped' },
  { id: 'py-save', kind: 'auto', blocks: ['PY-SAVE'], name: 'A script that worked is saved and run again by name' },
  { id: 'req', kind: 'auto', blocks: ['TL-REQ'], name: 'Check whether modules and programs are installed' },
  { id: 'tools', kind: 'auto', blocks: ['TL-RECORD', 'TL-STAGES', 'TL-REUSE'], name: 'A tool record goes Found > Understood > Available > Tested > Reusable, and is offered to the brain' },
  { id: 'lego', kind: 'auto', blocks: ['UI-LEGO'], name: 'The LEGO manual matches the code: every brick it shows exists, every flow step names real bricks' },
  { id: 'views', kind: 'auto', blocks: ['UI-SPHERE', 'UI-MILL', 'UI-DOHERE', 'UI-CHAIN', 'UI-KINDS', 'UI-SPARKS', 'UI-ABILITY', 'UI-REPLAY', 'UI-ASSEMBLE'], name: 'SPHERE opens the real record of a task, every bubble leads somewhere and every connection has its kind and why; MILLENNIUM colours follow the evidence and trace what blocks a piece, draw each ability from its pieces, replay a recorded failure on the pieces, and show what a capability still needs (your own assembly is never touched)' },
  { id: 'see', kind: 'auto', blocks: ['UI-EVIDENCE', 'UI-BAY', 'UI-LOOK'], name: "Evidence opens the task's lines in the ledger; the owner's bay maps every part and explains every setting; every page shares one look" },
  { id: 'spin', kind: 'auto', blocks: ['UI-SPHERE'], name: 'Spider reads SPHERE and presses Spin with real clicks; the SPHERE website spins the same' },
  { id: 'desknote', kind: 'auto', blocks: ['DK-NOTE'], name: 'Spider Desktop: the note opens on your screen, answers over its locked link, shows a message from Spider, and its ledger checks out' },
  { id: 'recover', kind: 'auto', blocks: ['AG-RECOVER'], name: 'A cut-off task is remembered and handed back to the brain to resume' },
  { id: 'vision', kind: 'auto', blocks: ['VIS-LOOK'], name: 'The AI gets a screenshot of the page with numbered boxes' },
  { id: 'skills', kind: 'auto', blocks: ['SKL-ADD', 'SKL-USE'], name: 'Add a skill (pasted and as a dropped folder), and the brain uses it' },
  { id: 'pack', kind: 'auto', blocks: ['SKL-PACK'], name: 'The starter skills are there, and the brain is offered the one that fits' },
  { id: 'repo', kind: 'auto', blocks: ['SKL-REPO'], name: 'A repo link adds every skill in it, with its scripts (a stand-in for GitHub)' },
  { id: 'schedule', kind: 'auto', blocks: ['SCH-RUN'], name: "A schedule wakes Spider through the browser's alarm and runs a task" },
  { id: 'watch', kind: 'auto', blocks: ['SCH-WATCH', 'NOTE-SEND'], name: 'A page watch notices a change and tells you' },
  { id: 'report', kind: 'auto', blocks: ['REP-BUNDLE'], name: '"Report a problem" makes one complete file' },
  { id: 'swarm', kind: 'auto', blocks: ['AG-SWARM', 'AI-OWN'], name: "A swarm: two tasks at once, each in its own tab with its own numbered spider, and Spider's own brain does their plain steps with no AI (for this test only, ordinary steps go ahead without asking)" },
  { id: 'remote', kind: 'auto', blocks: ['RC-REMOTE'], name: "Remote control: Spider's SPHERE page asks for the status and it goes in the ledger; a command topic (the helper's stand-in for ntfy.sh, on this PC) is read and answered under the rules Spider ships with" },
  { id: 'wall', kind: 'auto', blocks: ['UI-WALL'], name: "The live wall: a swarm of two (Spider's own brain, each waits a few seconds on its page), and the panel shows a live picture of each worker's page under the swarm board" },
  { id: 'live', kind: 'auto', blocks: ['RC-LIVE', 'RC-SCREEN'], name: "Live from afar: a short task's live feed and a picture of a test page go to a command topic (the helper's stand-in for ntfy.sh) as ntfy takes them, with no task words; from Spider's SPHERE page the phone-only commands are refused and the ledger says so" },
  { id: 'web', kind: 'auto', blocks: ['UI-WEB'], name: "Spider's web: Read site reads the lab's garden site and the panel draws it as it reads: a knot for each page in the colour of how it went (a page that is not there, one robots.txt keeps Spider off), the threads Spider followed, and the spider's walk to each page" },
  { id: 'health', kind: 'auto', blocks: ['UI-HEALTH'], name: "Site health: Read site reads the lab's small bike clinic site: exactly 1 broken link (with the page that linked to it), 1 slow page past the line you set (1 s for this check) with its clock on the web, and 1 page with no title; the page robots.txt refuses is not called broken (6.6.2)" },
  { id: 'lookfor', kind: 'auto', blocks: ['UI-FIND'], name: 'Look for words on a whole site: Read site reads the garden site looking for "lake, seed swap": exactly the pages that have them are listed with the words around them, sparkle on the web, and head the file; a word on no page says so' },
  { id: 'changes', kind: 'auto', blocks: ['UI-CHANGES', 'SCH-SITE'], name: "What changed: Read site reads the lab's garden site, the site changes (a new page, a changed page, a page gone), and the next read finds exactly those, on the web and in the file; then a scheduled re-read finds the way back and tells you. The lab's garden is forgotten afterwards" },
  { id: 'readers', kind: 'auto', blocks: ['AG-READERS'], name: "Several readers: Read site reads the lab's garden site with one reader, then with three at once: three spiders on the web, the same pages read, and the pause between pages held at the site (the readers take turns)" },
  { id: 'moves', kind: 'auto', blocks: ['UI-MOVES'], name: "Spider at work: Read site reads six pages of the lab's garden site; each page it starts and reads is a move, drawn in the panel with its words, from the start to the end" },
  { id: 'localai', kind: 'auto', blocks: ['AI-LOCAL'], name: 'A local AI: Spider talks to an AI program on this PC (the helper\'s stand-in for Ollama) and gets an answer, written in the ledger first' },
  { id: 'approve', kind: 'click', blocks: ['POL-APPROVE', 'BR-OPERATE', 'SKL-LEARN', 'UI-WHY', 'UI-CRAWL'], name: 'A task with clicks: you press Allow on Spider\'s cards (and Spider learns it); the panel says why it waits; the spider on the page walks to each thing first' },
  { id: 'replay', kind: 'click', blocks: ['SKL-REPLAY'], name: 'The same task again: saved steps replay without asking the AI (press Allow + trust once)' },
  { id: 'guess', kind: 'click', blocks: ['SKL-GUESS'], name: 'A similar task (the red widget): Spider guesses from the saved steps and keeps score (press Allow + trust once)' },
  { id: 'py-agent', kind: 'click', blocks: ['PY-EXEC'], name: 'The brain writes Python, you approve it, the result is checked' },
  { id: 'desktop', kind: 'desktop', blocks: ['DK-WINDOWS', 'DK-FOCUS', 'DK-CURSOR', 'DK-MOUSE', 'DK-KEYS', 'DK-UIA', 'DK-UIA-ACT', 'DK-SHOT', 'DK-OCR'],
    name: "Windows: find a window, bring it forward, mouse, keys; read and use an app's controls; screenshot; read its text" },
];

// 6.6.1: what a check cannot run without. Prove it runs the checks in the order above, and some use what an
// earlier one set up: the page checks work in the tab that "tab" opens, "views" looks for the task "agent" ran,
// and "replay" and "guess" use the steps "approve" learned. Proving one piece again brings these along; they
// run first, in Prove it's own order. (A Node test reads this file and fails if a check uses one without it.)
export const NEEDS = {
  read: ['tab'], find: ['tab'], click: ['tab'], type: ['tab'], key: ['tab'], secret: ['tab'], card: ['tab'], popup: ['tab'],
  scroll: ['tab'], goto: ['tab'], newtab: ['tab'], skillmd: ['tab'], skills: ['tab'], 'py-agent': ['tab'],
  views: ['agent'], replay: ['approve'], guess: ['approve'],
};
const TEST_BY_ID = Object.fromEntries(TESTS.map((t) => [t.id, t]));
// The checks that prove a piece
export function checksFor(block) { return TESTS.filter((t) => t.blocks.includes(block)).map((t) => t.id); }
// The plan to prove some pieces (or some checks) again: their checks and what those need, in Prove it's order.
// { only: [check ids, in order], tests, mine: [the checks asked for], brought: [the ones that come along], clicks, desktop }
export function planFor({ blocks = [], checks = [] } = {}) {
  const want = new Set(), mine = new Set();
  const add = (id) => { if (want.has(id) || !TEST_BY_ID[id]) return; want.add(id); for (const n of NEEDS[id] || []) add(n); };
  for (const id of [].concat(checks || []).concat(...[].concat(blocks || []).map(checksFor))) if (TEST_BY_ID[id]) { mine.add(id); add(id); }
  const tests = TESTS.filter((t) => want.has(t.id));
  return { only: tests.map((t) => t.id), tests, mine: tests.filter((t) => mine.has(t.id)).map((t) => t.id),
    brought: tests.filter((t) => !mine.has(t.id)).map((t) => t.id),
    clicks: tests.some((t) => t.kind === 'click'), desktop: tests.some((t) => t.kind === 'desktop') };
}
// The plan in words, for MILLENNIUM's drawer and the panel's card
export function planWords(plan) {
  if (!plan.only.length) return '';
  const q = (id) => `"${TEST_BY_ID[id].name}"`;
  const along = plan.brought.length ? ` ${plan.brought.map(q).join(' and ')} ${plan.brought.length > 1 ? 'come' : 'comes'} along first: ${plan.mine.length > 1 ? 'they need' : 'it needs'} ${plan.brought.length > 1 ? 'them' : 'it'}.` : '';
  return `Runs ${plan.only.length} of Prove it's ${TESTS.length} checks: ${plan.mine.map(q).join(', ')}.${along}` +
    (plan.clicks ? ' A step needs your click on Allow.' : '') + (plan.desktop ? ' On Windows, two small test windows open and close.' : '');
}
