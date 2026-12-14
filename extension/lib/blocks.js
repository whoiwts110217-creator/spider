// blocks.js -- MILLENNIUM: Spider's capabilities as pieces you can inspect.
// Each piece is ONE behavior that can be tested on its own. Its colour comes
// only from recorded evidence, separately for each environment:
//   GREEN  passed its test in that environment, on this version of Spider
//   YELLOW code exists here, but no passing test in that environment yet
//   RED    its latest test failed there (the reason is shown)
//   GRAY   intended, but nothing is built yet
// A lab GREEN never counts as a GREEN on your PC.

export const GROUPS = [
  { id: 'browser', name: 'Browser', color: '#4dabf7' },
  { id: 'controls', name: 'Your controls', color: '#ffd43b' },
  { id: 'brain', name: 'AI brains', color: '#b197fc' },
  { id: 'agent', name: 'Missions', color: '#e599f7' },
  { id: 'loop', name: 'Boba loop', color: '#f783ac' },
  { id: 'python', name: 'Python workbench', color: '#66d9e8' },
  { id: 'tools', name: 'Tools and skills', color: '#ffa94d' },
  { id: 'desktop', name: 'Windows desktop', color: '#ffc078' },
  { id: 'memory', name: 'Silk and memory', color: '#8ce99a' },
  { id: 'skills', name: 'Skills (self-learning)', color: '#20c997' },
  { id: 'auto', name: 'Runs on its own', color: '#ffd8a8' },
  { id: 'views', name: 'SPHERE and MILLENNIUM', color: '#91a7ff' },
];

const b = (id, group, name, does, src, deps, extra) => Object.assign({ id, group, name, does, src, deps: deps || [] }, extra || {});

export const BLOCKS = [
  // ---- browser
  b('BR-TAB', 'browser', 'Tab identification', 'Finds the tab to work in and takes hold of it (trusted input through the browser\'s debugger).', ['lib/tab.js Tab.attach', 'panel.js workTab']),
  b('BR-READ', 'browser', 'Page inspection', 'Turns a page into text plus a numbered list of controls the brain can point at.', ['lib/dom.js observe', 'lib/brain.js formatPage'], ['BR-TAB']),
  b('BR-SHADOW', 'browser', 'Shadow DOM inspection', 'Pierces open Shadow DOM roots so modern Web Components (YouTube, GitHub, Reddit, Gemini) are fully visible and clickable.', ['lib/dom.js queryDeep, observe'], ['BR-READ']),
  b('BR-FIND', 'browser', 'Find on page', 'Searches the whole page for words and scrolls to the first match.', ['lib/dom.js find'], ['BR-READ']),
  b('BR-CLICK', 'browser', 'Click (targeting + real input)', 'Clicks the exact element, as real mouse input, and checks the click landed.', ['lib/tab.js click', 'lib/engine.js act/click, clickLanded'], ['BR-READ']),
  b('BR-COMBO', 'browser', 'Keyboard combos & hover/mouse', 'Sends modifier chords (Ctrl+A, Shift+Tab, F1-F12), hover, double-click and right-click as real trusted input.', ['lib/tab.js parseKeyCombo, hover, doubleClick, rightClick', 'lib/engine.js act'], ['BR-CLICK', 'BR-KEY']),
  b('BR-TYPE', 'browser', 'Typing', 'Types into a box and checks the text really went in.', ['lib/tab.js insertText', 'lib/engine.js act/type'], ['BR-READ']),
  b('BR-KEY', 'browser', 'Keys', 'Presses keys such as Enter, Tab and Escape.', ['lib/tab.js key'], ['BR-TAB']),
  b('BR-SCROLL', 'browser', 'Scrolling', 'Scrolls so the brain sees more of the page.', ['lib/dom.js scroll'], ['BR-TAB']),
  b('BR-NAV', 'browser', 'Open a page (verified)', 'Opens an address and checks the page really changed; says so when it did not.', ['lib/tab.js navigate', 'lib/engine.js act/goto'], ['BR-TAB']),
  b('BR-NEWTAB', 'browser', 'Follow new tabs', 'When a link opens a new tab, Spider follows it there.', ['lib/engine.js followNewTab'], ['BR-CLICK']),
  b('BR-CARD', 'browser', 'Approval card on the page', 'Shows each step on the page itself; page scripts cannot press it.', ['lib/dom.js highlight (closed shadow root, isTrusted)'], ['BR-TAB']),
  b('BR-OPERATE', 'browser', 'Browser interaction, end to end', 'A real task on a page: read, click with your OK, verify the result.', ['lib/engine.js runAgent'],
    ['BR-READ', 'BR-CLICK', 'BR-NAV', 'BR-CARD', 'POL-APPROVE', 'AG-PLAN'], { composite: true }),
  // ---- the controls you already had (kept as they were)
  b('POL-APPROVE', 'controls', 'Approval flow', 'Clicks and typing wait for your Allow (panel or page). Allow + trust, Skip and Stop work.', ['lib/engine.js approve', 'panel.js card'], ['BR-CARD']),
  b('POL-RISKY', 'controls', 'Risky steps always ask', 'Send, buy, delete, post, log in: always your click, even with auto-allow on or a Boba task.', ['lib/brain.js classify', 'lib/engine.js autoSecs']),
  b('POL-SECRET', 'controls', 'Never types secrets', 'Passwords and card numbers are never typed; Spider asks you to do it.', ['lib/brain.js classify', 'lib/dom.js focus']),
  b('POL-CODEGATE', 'controls', 'Python asks every time', 'Every Python run and program launch waits for your Allow, with the code shown (SP-CODE-GATE).', ['lib/brain.js classify', 'lib/engine.js approve']),
  // ---- brains
  b('AI-CHAT', 'brain', 'Talk to a web AI', 'Types into an AI chat page in Spider\'s window and reads the reply, without resending blindly.', ['lib/ai.js AIChat.send', 'adapters.json'], ['BR-TAB']),
  b('VIS-LOOK', 'brain', 'The AI sees the page', 'A screenshot with numbered boxes goes with the next message (through the upload box, or pasted).',
    ['lib/engine.js look', 'lib/ai.js attach', 'lib/dom.js marks, pasteImage'], ['AI-CHAT', 'BR-READ']),
  b('AI-SITES', 'brain', 'Your AI sites', 'Your real ChatGPT, Claude, Gemini... reachable and logged in (from "Check AIs").', ['lib/engine-research.js checkAIs', 'adapters.json'], ['AI-CHAT']),
  b('AI-FAILOVER', 'brain', 'Switch AIs when one fails', 'If one AI stalls or needs a login, the next one takes over with the full picture.', ['lib/engine.js think, nextBrain'], ['AI-CHAT']),
  b('AI-CROSSCHECK', 'brain', 'Ask several AIs and compare', 'Same question to several AIs; agreements and lone claims are found on this PC.', ['lib/engine-research.js askAll', 'lib/brain.js crosscheck'], ['AI-CHAT']),
  // ---- missions
  b('AG-PLAN', 'agent', 'Task planning', 'The brain picks one action at a time from the real page; replies are parsed and repaired.', ['lib/brain.js introPrompt, parseAction', 'lib/engine.js runAgent'], ['AI-CHAT', 'BR-READ']),
  b('AG-REPAIR', 'agent', 'Tolerant JSON action repair', 'Automatically rescues trailing commas and multi-line raw strings (such as Python code) in AI JSON replies without wasting retries.', ['lib/brain.js repairJson, parseAction'], ['AG-PLAN']),
  b('AG-VERIFY', 'agent', 'Result verification', 'Each step is checked (page changed, click landed, text typed, Python output expected).', ['lib/engine.js act', 'helper python.run expect'], ['AG-PLAN']),
  b('AG-MISSION', 'agent', 'Mission view', 'Goal, step, part in use, next action and last result, live in the panel and SPHERE.', ['lib/engine.js signal', 'panel.js mission'], ['AG-PLAN']),
  b('AG-RECOVER', 'agent', 'Continuity recovery', 'A task cut off by a closed browser is remembered and can resume where it stopped.', ['lib/records.js saveCurrent', 'panel.js resume'], ['SK-CHAIN']),
  // ---- Boba
  b('LOOP-BOBA', 'loop', 'Boba work loop', 'Check in with Boba, run its task with your brain AI, report back, repeat.', ['lib/engine-loop.js runLoop, checkInWithBoba', 'lib/brain.js parseBoba'], ['AI-CHAT', 'AG-PLAN']),
  b('LOOP-REAL', 'loop', 'Your Boba chat', 'Your real Boba chat page is reachable and Spider sees its message box (from "Check Boba").', ['lib/engine-loop.js checkBoba'], ['LOOP-BOBA']),
  // ---- python
  b('PY-HELPER', 'python', 'Helper connection', 'The browser starts the Spider helper on this PC and they talk (native messaging).', ['lib/helper.js', 'helper/spider_helper.py serve']),
  b('PY-ENV', 'python', 'Python environment detection', 'Knows which Python is installed and where Spider\'s workspace is.', ['helper/spider_helper.py hello'], ['PY-HELPER']),
  b('PY-RUN', 'python', 'Script creation and execution', 'Writes a script to its own folder and runs it with this PC\'s Python.', ['helper/spider_helper.py Workbench.run'], ['PY-ENV']),
  b('PY-OUT', 'python', 'Output capture', 'Captures what the script printed, exactly.', ['helper/spider_helper.py Workbench.run'], ['PY-RUN']),
  b('PY-ERR', 'python', 'Error handling', 'Catches errors and shows them to the brain so it can fix the code.', ['helper/spider_helper.py Workbench.run', 'lib/engine-actions.js runPython'], ['PY-RUN']),
  b('PY-FILE', 'python', 'File access', 'Scripts read and write files; Spider lists what they made.', ['helper/spider_helper.py Workbench.run, files.list'], ['PY-RUN']),
  b('PY-TIMEOUT', 'python', 'Time limit and Stop', 'A script that runs too long, or that you STOP, is ended.', ['helper/spider_helper.py Workbench.kill, stop'], ['PY-RUN']),
  b('PY-SAVE', 'python', 'Keep scripts that worked', 'A run that passed its check is saved as a version and can be run again by name.', ['helper/spider_helper.py Workbench.save, script_code'], ['PY-RUN', 'PY-OUT']),
  b('PY-EXEC', 'python', 'Python execution, complete', 'The brain writes code, you approve it, it runs, the output is checked against what was expected.', ['lib/engine-actions.js runPython', 'helper python.run'],
    ['PY-ENV', 'PY-RUN', 'PY-OUT', 'PY-ERR', 'PY-FILE', 'PY-SAVE', 'POL-CODEGATE', 'AG-PLAN'], { composite: true }),
  // ---- tools and skills
  b('TL-RECORD', 'tools', 'Tool records', 'Name, source, purpose, type, how to run it, requirements, evidence, reuse.', ['lib/records.js rememberTool']),
  b('TL-STAGES', 'tools', 'Found > Understood > Available > Tested > Reusable', 'Each step is earned by evidence (a check, a passing run), never by reading alone.', ['lib/records.js stageChecks, toolEvidence'], ['TL-RECORD', 'TL-REQ', 'PY-RUN']),
  b('TL-REQ', 'tools', 'Requirements check', 'Is this Python module or program installed here?', ['helper/spider_helper.py check_requirements'], ['PY-HELPER']),
  b('TL-REUSE', 'tools', 'Skill reuse', 'Tools and scripts that worked before are offered to the brain when a new task fits.', ['lib/brain.js knownFor', 'lib/engine.js promptExtras'], ['TL-RECORD']),
  b('TL-SKILLMD', 'tools', 'Skill instruction reading', 'Recognises a SKILL.md instruction package and tells the brain.', ['lib/dom.js skillInfo', 'lib/brain.js formatPage'], ['BR-READ']),
  b('TL-GITHUB', 'tools', 'GitHub discovery', '"Find tools" searches GitHub, reads READMEs and SKILL.md files, and records candidates.', ['panel.js toolsTask', 'lib/engine.js runAgent'],
    ['BR-OPERATE', 'TL-RECORD', 'TL-SKILLMD'], { realOnly: 'needs a real run on github.com; the lab has no internet' }),
  b('TL-OPERATE', 'tools', 'Operate external skills', 'Follow a found skill\'s instructions in a task, and run the Python files that come with it (with your OK).',
    ['lib/engine-actions.js use_skill, preparePython (skill files)'], ['SKL-USE', 'SKL-SCRIPT'], { composite: true }),
  // ---- skills that Spider learns, and that you add while it runs
  b('SKL-ADD', 'skills', 'Add skills on the fly', 'Paste a SKILL.md or a link, or drop a skill folder into SpiderWorkspace\\skills: Spider picks it up while running.',
    ['lib/skills.js addSkill, fetchSkillText, syncFolder', 'helper skills.scan, skills.write'], ['PY-HELPER']),
  b('SKL-USE', 'skills', 'Use a skill in a task', 'The skills that fit a task are offered to the brain; use_skill hands it the full instructions.', ['lib/skills.js promptLines', 'lib/engine-actions.js use_skill'], ['AG-PLAN']),
  b('SKL-LEARN', 'skills', 'Learn a skill by doing', 'Every task that works is written down as a skill, with the exact steps that worked.', ['lib/skills.js learn', 'lib/engine-replay.js afterStep, learnFrom'], ['AG-PLAN']),
  b('SKL-REPLAY', 'skills', 'Replay without asking the AI', 'The same task again replays the saved steps (your OK rules unchanged); the AI only reads the result. If the site changed, the AI takes over and the skill updates itself.',
    ['lib/engine-replay.js startRecipe, recipeNext, afterStep'], ['SKL-LEARN', 'BR-CLICK']),
  b('SKL-SCRIPT', 'skills', "Run a skill's own scripts", 'Python files that come with a skill run like any Python: shown to you first, with your OK.', ['lib/engine-actions.js preparePython', 'helper skills.read'], ['PY-EXEC', 'SKL-ADD']),
  b('SKL-PACK', 'skills', 'Starter skills', 'Spider comes with starter skills (from your screenshots): added once, never duplicated; your edits and deletions are kept.',
    ['extension/skills/*/SKILL.md', 'lib/skills.js installBundled'], ['SKL-ADD']),
  b('SKL-REPO', 'skills', 'A whole repo of skills', 'A GitHub repo link adds every SKILL.md in it, with the scripts next to each (e.g. the eleven founder skills).',
    ['lib/skills.js repoSkills, addRepo', 'panel.js addSkillFrom', 'lib/engine-actions.js learn_skill'], ['SKL-ADD', 'PY-HELPER']),
  b('SKL-GUESS', 'skills', 'Guess, and learn from it', 'When unsure, Spider guesses instead of stopping: a similar task reuses saved steps with words swapped, a renamed button is matched to the closest one, and the AI marks its guesses. Each guess is scored right or wrong; Spider guesses less where it is often wrong.',
    ['lib/guess.js', 'lib/skills.js guessRecipe, closest', 'lib/engine-replay.js guessRecipe, settleGuess'], ['SKL-REPLAY']),
  // ---- desktop
  b('DK-WINDOWS', 'desktop', 'Window identification', 'Lists the open windows with title, program and position.', ['helper/spider_helper.py Desktop.windows'], ['PY-HELPER']),
  b('DK-FOCUS', 'desktop', 'Bring a window to the front', 'Brings the chosen window forward, and checks it is really in front before typing.', ['helper/spider_helper.py Desktop.focus'], ['DK-WINDOWS']),
  b('DK-CURSOR', 'desktop', 'Cursor detection', 'Reads where the mouse pointer is, and moves it.', ['helper/spider_helper.py Desktop.cursor, move'], ['PY-HELPER']),
  b('DK-MOUSE', 'desktop', 'Mouse click', 'Clicks at a screen position; the test window confirms it.', ['helper/spider_helper.py Desktop.click'], ['DK-CURSOR']),
  b('DK-KEYS', 'desktop', 'Keyboard', 'Types text and presses keys in the front window; the test window confirms it.', ['helper/spider_helper.py Desktop.type_text, key'], ['DK-FOCUS']),
  b('DK-OPEN', 'desktop', 'Open programs', 'Opens a program, file or address, and reports the new window.', ['helper/spider_helper.py Desktop.open'], ['DK-WINDOWS'],
    { realOnly: 'not run by the self-test on purpose (it would open a real program on your PC)' }),
  b('DK-READ', 'desktop', 'Read window text', 'Reads the text of classic Windows controls (never password boxes).', ['helper/spider_helper.py Desktop.window_text'], ['DK-WINDOWS'],
    { realOnly: 'the test window is not a classic Windows control, so this has no self-test yet' }),
  b('DK-UIA', 'desktop', 'Window control list', "A numbered list of a window's buttons, boxes and menus (Windows UI Automation, what screen readers use).", ['helper/winui.py UIA_LIST', 'helper desktop.controls'], ['DK-WINDOWS']),
  b('DK-UIA-ACT', 'desktop', 'Use controls by number', 'Press a button or fill a box from that list, without the mouse when the app allows it.', ['helper/winui.py UIA_ACT', 'helper desktop.use'], ['DK-UIA']),
  b('DK-SHOT', 'desktop', 'Desktop screenshots', 'A picture of a window or the whole screen, for the AI to look at.', ['helper/winui.py capture, png_bytes', 'helper desktop.shot'], ['PY-HELPER']),
  b('DK-OCR', 'desktop', "Read any window's text", "Windows' own text recognition, for apps that don't share their text.", ['helper/winui.py OCR', 'helper desktop.ocr'], ['DK-SHOT']),
  b('DK-NOTE', 'desktop', 'Spider on your desktop', 'A note on your screen that you and Spider write to each other: what you type reaches Spider, its answers and STOP come back, and both sides keep a ledger.',
    ['helper/spider_desktop.py App', 'helper/spider_helper.py DesktopLink', 'lib/desktop.js'], ['PY-HELPER']),
  b('DK-V3', 'desktop', 'SPIDER Desktop v3.3.13 / Forge', 'Your earlier Windows desktop builds.', [], [],
    { gray: 'not inspected: the v3.3.13 and Forge v0.4 ZIPs are in your Drive, but their source has not been opened or connected' }),
  // ---- running by itself
  b('SCH-RUN', 'auto', 'Schedules', "A task or Boba loop runs at the time you set, woken by the browser's alarm.", ['lib/schedule.js', 'sw.js alarms', 'panel.js runSchedule'], ['AG-PLAN']),
  b('SCH-WATCH', 'auto', 'Page watchers', 'Checks a page on a schedule and tells you exactly what changed.', ['panel.js watchOnce', 'lib/schedule.js snippet, diffLines'], ['SCH-RUN']),
  b('NOTE-SEND', 'auto', 'Notifications', 'A notification (and an optional phone alert) when Spider needs you or finishes.', ['lib/notify.js'], []),
  b('REP-BUNDLE', 'auto', 'Report a problem', 'One file with what went wrong, the log, silk and errors, ready to send to Claude.', ['panel.js makeReport'], []),
  b('UPD-APPLY', 'auto', 'Updates in one click', 'A newer Spider zip in Downloads is checked, backed up and installed over this one.', ['helper apply_update', 'panel.js installUpdate'], ['PY-HELPER'],
    { realOnly: 'proven on your PC the first time you install an update with the button (the self-test never changes your installation)' }),
  // ---- silk and memory
  b('SK-CHAIN', 'memory', 'Silk ledger', 'Every step is written to a hash-chained ledger; Spider stops if it is broken.', ['lib/silk.js']),
  b('SK-TAMPER', 'memory', 'Tamper detection', 'An edited line is caught, by the browser and by Python.', ['lib/silk.js verifyText', 'helper silk.verify'], ['SK-CHAIN']),
  b('SK-PYCOMPAT', 'memory', 'Same as the Python O.S.S. silk', 'The exported ledger checks out byte for byte with Python.', ['helper/spider_helper.py verify_silk'], ['SK-CHAIN', 'PY-HELPER']),
  // ---- the views themselves
  b('UI-SPHERE', 'views', 'SPHERE navigation', 'Selecting a node opens the real record behind it (task, script, tool, block...).', ['sphere.js'], ['SK-CHAIN']),
  b('UI-MILL', 'views', 'MILLENNIUM evidence', 'Each piece shows the recorded test result for each environment, never an assumed one.', ['millennium.js', 'lib/status.js'], []),
  b('UI-LEGO', 'views', 'LEGO manual', 'Every piece of Spider as a brick: its job, its file, what it snaps onto and what it holds up, and one task traced through them. Made from the real code, so it cannot drift.',
    ['lego.js', 'tools/make_lego.py'], ['UI-MILL']),
  b('UI-SILK', 'views', 'Silk Ledger Inspector', 'Search, filter, and cryptographically verify the hash-chained silk ledger right inside the Spider panel (in browser or via Python).',
    ['panel.js renderSilkSheet', 'lib/silk.js search'], ['SK-CHAIN']),
];

export const byId = Object.fromEntries(BLOCKS.map((x) => [x.id, x]));
