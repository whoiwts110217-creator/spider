// settings.js -- every setting Spider has, in one place.
//
// The rule for 4.0: nothing is set silently and nothing is hidden or locked.
// Every setting and every limit Spider follows is listed here, with plain
// words, its safe default, and what changing it means. The Settings page is
// built from this list, the engine reads its values from it, and a test
// (tests/test_settings.mjs) fails if code anywhere reads a setting that is not
// listed here.
//
// kind: 'protection' = keeps you safe (asking first, secrets, ...)
//       'limit'      = a cap or a timer (steps, seconds, pages, ...)
//       'choice'     = how you like things done
//
// risk of a value: 'safe' | 'caution' | 'danger'. Changing a setting TO a
// 'danger' value needs you to type OFF (or the word shown) on the Settings
// page; 'caution' needs one extra click. Going back to safe never asks.
//
// Pure module: no chrome.* here, so Node tests can load it.

export const SCHEMA = 4;

export const GROUPS = [
  { id: 'approvals', title: 'Asking you first', blurb: 'When Spider must wait for your click, and when it may go ahead by itself.' },
  { id: 'protections', title: 'Protections', blurb: 'Secrets, instructions written on web pages, Spider\'s own pages, and the ledger.' },
  { id: 'abilities', title: 'What Spider may use', blurb: 'Switch whole abilities on or off. A switched-off ability is not offered to the AI, and Spider refuses it if asked.' },
  { id: 'sites', title: 'Websites', blurb: 'Your own lists of sites Spider must never touch, or the only sites it may use.' },
  { id: 'brain', title: 'AI brain', blurb: 'Which AIs Spider uses, and how long it waits for them.' },
  { id: 'limits', title: 'Limits and speed', blurb: 'How long tasks may run, how much of a page the AI sees, and how fast Spider goes.' },
  { id: 'python', title: 'Python', blurb: 'Running Python on your PC through the helper.' },
  { id: 'desktop', title: 'Spider on your desktop', blurb: 'The note on your Windows screen and its keys.' },
  { id: 'clicker', title: 'Auto Clicker', blurb: 'Spider driving your Auto Clicker (needs the Clicker paired with Spider).' },
  { id: 'loop', title: 'Boba work loop', blurb: 'Boba hands Spider tasks one after another.' },
  { id: 'research', title: 'Research and reading sites', blurb: 'Searching the web and reading whole websites.' },
  { id: 'learning', title: 'Skills and learning', blurb: 'Learning from tasks that worked, replaying them, and guessing.' },
  { id: 'notify', title: 'Notifications', blurb: 'Telling you when Spider needs you or finishes.' },
  { id: 'connections', title: 'Connected apps', blurb: 'Other Caveman Focus programs Spider can check on.' },
  { id: 'look', title: 'Look and feel', blurb: 'Theme, text size and motion.' },
  { id: 'debug', title: 'Debug and testing', blurb: 'Practice mode, step-by-step, logging and test switches.' },
  { id: 'advanced', title: 'Advanced', blurb: 'Fine timing and fixes for AI websites.' },
];

// The four ways a kind of step can be handled.
const ASK = {
  auto: { value: 'auto', label: 'Just do it (no asking)' },
  countdown: { value: 'countdown', label: 'Ask, but go ahead after the countdown' },
  ask: { value: 'ask', label: 'Ask (Trust this task covers it)' },
  always: { value: 'always', label: 'Always ask, even in a trusted task' },
};
// risk per option for ordinary vs risky kinds of steps
const ORDINARY = [
  Object.assign({ risk: 'caution' }, ASK.auto),
  Object.assign({ risk: 'safe' }, ASK.countdown),
  Object.assign({ risk: 'safe' }, ASK.ask),
  Object.assign({ risk: 'safe' }, ASK.always),
];
const RISKY = [
  Object.assign({ risk: 'danger' }, ASK.auto),
  Object.assign({ risk: 'danger' }, ASK.countdown),
  Object.assign({ risk: 'caution' }, ASK.ask),
  Object.assign({ risk: 'safe' }, ASK.always),
];
const READING = [
  Object.assign({ risk: 'safe' }, ASK.auto),
  Object.assign({ risk: 'safe' }, ASK.ask),
  Object.assign({ risk: 'safe' }, ASK.always),
];

// One entry per setting. Order here is the order on the Settings page.
export const SETTINGS = [
  // ------------------------------------------------------------ asking you first
  { key: 'approveRead', group: 'approvals', kind: 'protection', type: 'choice', options: READING, default: 'auto',
    label: 'Reading the page', help: 'Read, find, scroll, look at a screenshot, list windows and saved scripts. These change nothing.' },
  { key: 'approveOrdinary', group: 'approvals', kind: 'protection', type: 'choice', options: ORDINARY, default: 'ask',
    label: 'Ordinary steps', help: 'Clicks, typing, going to pages and picking from lists that are not risky. The "Auto-allow" switch in the panel sets this to the countdown.' },
  { key: 'approvePlans', group: 'approvals', kind: 'protection', type: 'choice', options: ORDINARY, default: 'ask',
    label: 'Plans for Ask AIs, Research and Read a site', help: 'Spider shows you what it is about to send or read before it starts.' },
  { key: 'approveSend', group: 'approvals', kind: 'protection', type: 'choice', options: RISKY, default: 'always',
    label: 'Sending, posting, sharing and uploading', help: 'Send, submit, post, publish, share, upload, and Enter in a message box.',
    offMeans: 'Spider could send messages or post things in your name without you reading them first.' },
  { key: 'approveMoney', group: 'approvals', kind: 'protection', type: 'choice', options: RISKY, default: 'always',
    label: 'Spending money', help: 'Buy, pay, order, check out, book, reserve, subscribe, donate, transfer, withdraw.',
    offMeans: 'Spider could spend your money without your click.' },
  { key: 'approveDelete', group: 'approvals', kind: 'protection', type: 'choice', options: RISKY, default: 'always',
    label: 'Deleting and cancelling', help: 'Delete, remove, erase, cancel, unsubscribe.',
    offMeans: 'Spider could delete or cancel things without your click.' },
  { key: 'approveAgree', group: 'approvals', kind: 'protection', type: 'choice', options: RISKY, default: 'always',
    label: 'Signing in, agreeing and confirming', help: 'Sign in, log in, sign up, agree, accept, confirm, apply, save.',
    offMeans: 'Spider could accept terms, confirm things or sign you up for things without your click.' },
  { key: 'approveKeys', group: 'approvals', kind: 'protection', type: 'choice', options: RISKY, default: 'always',
    label: 'Risky keys', help: 'Enter, Delete, and keys that close tabs or windows (Ctrl+W, Alt+F4).',
    offMeans: 'Spider could press keys that send, delete or close things without your click.' },
  { key: 'approvePython', group: 'approvals', kind: 'protection', type: 'choice', options: RISKY, default: 'always',
    label: 'Running Python code', help: 'You see the code before it runs. Python runs as you, on your PC.',
    offMeans: 'Code written by an AI would run on your PC without you seeing it first.' },
  { key: 'approveApps', group: 'approvals', kind: 'protection', type: 'choice', options: RISKY, default: 'always',
    label: 'Opening programs and files', help: 'Starting a program, opening a file or a web address in Windows.',
    offMeans: 'Spider could start programs on your PC without your click.' },
  { key: 'approveDesktop', group: 'approvals', kind: 'protection', type: 'choice', options: ORDINARY, default: 'ask',
    label: 'Clicking and typing in Windows apps', help: 'Ordinary desktop steps. Risky ones (Enter, Delete, a "Send" button) follow the risky rows above.' },
  { key: 'approveClickerLive', group: 'approvals', kind: 'protection', type: 'choice', options: RISKY, default: 'always',
    label: 'Live Auto Clicker runs', help: 'The Clicker really presses keys and clicks in the window you named.',
    offMeans: 'A Clicker macro could press keys in a window without your click.' },
  { key: 'approveClickerDry', group: 'approvals', kind: 'protection', type: 'choice', options: ORDINARY, default: 'ask',
    label: 'Auto Clicker presets and practice runs', help: 'Saving a preset, and dry runs that press nothing.' },
  { key: 'autoSecs', group: 'approvals', kind: 'limit', type: 'number', min: 1, max: 600, step: 1, unit: 'seconds', default: 10,
    label: 'Countdown length', help: 'For anything set to "go ahead after the countdown". Skip, Stop or Wait on the card stops it.' },

  // ------------------------------------------------------------ protections
  { key: 'secretsTyping', group: 'protections', kind: 'protection', type: 'choice', default: 'never',
    options: [
      { value: 'never', label: 'Never: Spider hands it to you', risk: 'safe' },
      { value: 'ask', label: 'Ask me each time (only if the task gives it)', risk: 'danger' },
      { value: 'auto', label: 'Type them without asking', risk: 'danger' },
    ],
    label: 'Passwords, card numbers and codes', help: 'Password boxes, card numbers, PINs, one-time codes.',
    offMeans: 'Secrets you put in a task would pass through the AI website and could be typed into the wrong page.' },
  { key: 'secretsHideFromAI', group: 'protections', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Hide what is in password and card boxes from the AI', help: 'The AI sees "(hidden)" instead of the text.',
    offMeans: 'Whatever is typed in password or card boxes would be sent to the AI website.' },
  { key: 'secretsOutOfRecords', group: 'protections', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Keep secrets out of the ledger, logs and reports', help: 'Secret text is written as •••••• everywhere Spider records things.',
    offMeans: 'Secrets would be written in plain text in your ledger and reports.' },
  { key: 'pageInstructions', group: 'protections', kind: 'protection', type: 'choice', default: 'never',
    options: [
      { value: 'never', label: 'Never: page text is information only', risk: 'safe' },
      { value: 'trusted', label: 'Only on the sites in "Trusted instruction pages"', risk: 'caution' },
      { value: 'any', label: 'On any page', risk: 'danger' },
    ],
    label: 'Following instructions written on web pages', help: 'Normally only YOUR task gives orders. A page that says "click here" is just text.',
    offMeans: 'Any web page could steer Spider by writing instructions on it.' },
  { key: 'trustedPages', group: 'protections', kind: 'choice', type: 'list', item: 'site', default: [],
    label: 'Trusted instruction pages', help: 'Sites whose written instructions Spider may follow (for example docs.google.com for your own task documents). One per line.' },
  { key: 'ownPages', group: 'protections', kind: 'protection', type: 'toggle', default: false, on: 'danger',
    label: 'Let Spider\'s AI work on Spider\'s own control pages', help: 'Off: only SPHERE and LEGO. On: also Settings, Debug, MILLENNIUM and the Python workbench (never the panel itself).',
    offMeans: 'The AI could change Spider\'s settings, run its tests, or run saved Python scripts by itself (each click still follows your asking-first rules).' },
  { key: 'tamperLock', group: 'protections', kind: 'protection', type: 'choice', default: 'lock',
    options: [
      { value: 'lock', label: 'Stop Spider until I look at it', risk: 'safe' },
      { value: 'warn', label: 'Warn me, keep working', risk: 'caution' },
      { value: 'off', label: 'Keep working (the status line still says it)', risk: 'danger' },
    ],
    label: 'If the ledger has been tampered with', help: 'Every step is written in a hash-chained ledger (silk). An edit breaks the chain.',
    offMeans: 'Spider would keep working on top of a ledger that someone changed.' },
  { key: 'copyButtons', group: 'protections', kind: 'choice', type: 'choice', default: 'skip',
    options: [
      { value: 'skip', label: 'Skip them: Spider reads the page instead', risk: 'safe' },
      { value: 'click', label: 'Click them when the AI asks', risk: 'safe' },
    ],
    label: 'Copy buttons on pages', help: 'Spider cannot see your clipboard, so a Copy click usually does nothing for it.' },
  { key: 'agreeNotices', group: 'protections', kind: 'protection', type: 'choice', default: 'ask',
    options: [
      { value: 'ask', label: 'Ask me', risk: 'safe' },
      { value: 'click', label: 'Click them so the message goes through', risk: 'danger' },
    ],
    label: 'Notices on AI websites that mean agreeing', help: '"I agree", "Accept", "I understand" boxes that block sending a message.',
    offMeans: 'Spider would agree to terms on AI websites for you.' },
  { key: 'resendUnanswered', group: 'protections', kind: 'protection', type: 'choice', default: 'never',
    options: [
      { value: 'never', label: 'Never: tell me instead', risk: 'safe' },
      { value: 'auto', label: 'Send it again', risk: 'caution' },
    ],
    label: 'A message to an AI that never got an answer', help: 'Spider writes every message down before sending it, so it knows when one went unanswered.' },

  // ------------------------------------------------------------ abilities
  { key: 'usePython', group: 'abilities', kind: 'protection', type: 'toggle', default: true,
    label: 'Python on this PC', help: 'Run code, work with files and numbers (needs the helper).' },
  { key: 'useDesktop', group: 'abilities', kind: 'protection', type: 'toggle', default: true,
    label: 'Windows desktop control', help: 'List windows, read them, click and type in Windows apps (needs the helper).' },
  { key: 'useClicker', group: 'abilities', kind: 'protection', type: 'toggle', default: true,
    label: 'Auto Clicker', help: 'Presets, practice runs and live runs on a window you name.' },
  { key: 'useSkills', group: 'abilities', kind: 'choice', type: 'toggle', default: true,
    label: 'Skills', help: 'Use, save and learn skills during a task.' },
  { key: 'useTools', group: 'abilities', kind: 'choice', type: 'toggle', default: true,
    label: 'Tool records', help: 'Remember tools it finds and check whether they are installed.' },
  { key: 'useLook', group: 'abilities', kind: 'choice', type: 'toggle', default: true,
    label: 'Screenshots for the AI', help: 'Send the AI a picture of the page or screen when text is not enough.' },

  // ------------------------------------------------------------ websites
  { key: 'siteBlock', group: 'sites', kind: 'protection', type: 'list', item: 'site', default: [],
    label: 'Never work on these sites', help: 'Spider will not act on, or go to, these sites. One per line, for example bank.com.' },
  { key: 'siteOnly', group: 'sites', kind: 'protection', type: 'list', item: 'site', default: [],
    label: 'Only work on these sites', help: 'Leave empty to allow any site. If you list sites here, Spider refuses everything else.' },

  // ------------------------------------------------------------ AI brain
  { key: 'ais', group: 'brain', kind: 'choice', type: 'ais', default: ['chatgpt', 'claude', 'gemini'],
    label: 'Your AIs', help: 'Ticked AIs may be used, in this order. Spider uses your own logged-in AI websites, so nothing is paid for.' },
  { key: 'brain', group: 'brain', kind: 'choice', type: 'ai', default: 'chatgpt',
    label: 'The AI that plans each step', help: 'If it is not ticked above, Spider uses the first ticked one.' },
  { key: 'judge', group: 'brain', kind: 'choice', type: 'ai', allowNone: true, default: '',
    label: 'The AI that compares answers in Ask AIs', help: 'Nobody: Spider compares them itself, with plain math.' },
  { key: 'answerTimeout', group: 'brain', kind: 'limit', type: 'number', min: 10, max: 7200, unit: 'seconds', default: 240,
    label: 'Longest wait for an AI\'s answer', help: 'After this Spider stops waiting and tells you, without sending again.' },
  { key: 'noStartSecs', group: 'brain', kind: 'limit', type: 'number', min: 10, max: 3600, unit: 'seconds', default: 90,
    label: 'Give up if the AI has not started answering after', help: 'Some AI sites never start when they are overloaded.' },
  { key: 'closeBrain', group: 'brain', kind: 'choice', type: 'toggle', default: false,
    label: 'Close the Spider window when a task ends', help: 'Off: Spider keeps one window for the AI and reuses it (faster, less memory).' },

  // ------------------------------------------------------------ limits and speed
  { key: 'maxSteps', group: 'limits', kind: 'limit', type: 'number', min: 1, max: 10000, unit: 'steps', default: 30,
    label: 'Steps per task', help: 'After this many steps the task stops and says so (LIMIT).' },
  { key: 'stepDelayMs', group: 'limits', kind: 'limit', type: 'number', min: 0, max: 600000, unit: 'ms', default: 0,
    label: 'Pause between steps', help: 'Slow Spider down so you can watch, or to be gentle with a site. 1000 ms = 1 second.' },
  { key: 'pageChars', group: 'limits', kind: 'limit', type: 'number', min: 500, max: 50000, unit: 'letters', default: 2500,
    label: 'Page text the AI sees at once', help: 'Longer pages are read part by part.' },
  { key: 'pageItems', group: 'limits', kind: 'limit', type: 'number', min: 10, max: 1000, unit: 'items', default: 120,
    label: 'Buttons and links listed per page', help: 'The ones on screen come first.' },

  // ------------------------------------------------------------ python
  { key: 'pyTimeout', group: 'python', kind: 'limit', type: 'number', min: 1, max: 86400, unit: 'seconds', default: 300,
    label: 'Longest a Python run may take', help: 'The run is stopped after this. STOP always stops it at once.' },
  { key: 'pyOutputChars', group: 'python', kind: 'limit', type: 'number', min: 500, max: 500000, unit: 'letters', default: 8000,
    label: 'Python output shown to the AI', help: 'The end of the output is kept. The full output is always saved in the run folder.' },

  // ------------------------------------------------------------ desktop note
  { key: 'desktop', group: 'desktop', kind: 'choice', type: 'toggle', default: true,
    label: 'Show Spider on my desktop', help: 'A note you can talk to, with a big STOP (needs the helper).' },
  { key: 'noteCorner', group: 'desktop', kind: 'choice', type: 'choice', default: 'bottom-right',
    options: [
      { value: 'bottom-right', label: 'Bottom right', risk: 'safe' }, { value: 'bottom-left', label: 'Bottom left', risk: 'safe' },
      { value: 'top-right', label: 'Top right', risk: 'safe' }, { value: 'top-left', label: 'Top left', risk: 'safe' },
    ],
    label: 'Where the note sits', help: 'The note opens in this corner of your screen.' },
  { key: 'noteOpacity', group: 'desktop', kind: 'choice', type: 'number', min: 40, max: 100, unit: '%', default: 100,
    label: 'How solid the note is', help: '100% = fully solid. Lower lets you see through it.' },
  { key: 'noteOnTop', group: 'desktop', kind: 'choice', type: 'toggle', default: true,
    label: 'Keep the note above other windows', help: 'Off: other windows can cover it. It still comes forward when Spider needs you.' },
  { key: 'noteGreeting', group: 'desktop', kind: 'choice', type: 'toggle', default: true,
    label: 'Say hello when the note opens', help: 'The HELLO, OWNER greeting.' },
  { key: 'noteHotkeys', group: 'desktop', kind: 'choice', type: 'toggle', default: true,
    label: 'Desktop keys', help: 'Ctrl+Alt+Home brings the note back; Ctrl+Alt+End stops Spider. Windows only.' },

  // ------------------------------------------------------------ auto clicker
  { key: 'clickerMaxRows', group: 'clicker', kind: 'limit', type: 'number', min: 1, max: 1000, unit: 'rows', default: 40,
    label: 'Most rows in one preset', help: 'A preset is the list of keys and clicks the Clicker plays.' },
  { key: 'clickerMaxSecs', group: 'clicker', kind: 'limit', type: 'number', min: 1, max: 3600, unit: 'seconds', default: 30,
    label: 'Longest one Clicker run may take', help: 'Spider stops the run after this.' },
  { key: 'clickerMaxTimingMs', group: 'clicker', kind: 'limit', type: 'number', min: 100, max: 600000, unit: 'ms', default: 5000,
    label: 'Longest hold or delay in one row', help: 'How long one key may be held, or one wait may last.' },
  { key: 'clickerWatchWindow', group: 'clicker', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Stop if the target window changes', help: 'If another window comes to the front, the run stops.',
    offMeans: 'A macro could keep pressing keys in whatever window comes to the front.' },
  { key: 'clickerReplacePresets', group: 'clicker', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Let Spider replace a saved preset', help: 'Off: a preset you approved can never change under the same name.' },

  // ------------------------------------------------------------ boba loop
  { key: 'bobaUrl', group: 'loop', kind: 'choice', type: 'text', format: 'url-or-empty', default: '',
    label: 'Your Boba chat address', help: 'The Boba chat that hands Spider its tasks.' },
  { key: 'project', group: 'loop', kind: 'choice', type: 'text', default: 'Caveman Focus',
    label: 'Project name', help: 'Spider tells Boba which project the work is for.' },
  { key: 'loopRuns', group: 'loop', kind: 'limit', type: 'number', min: 1, max: 10000, unit: 'tasks', default: 10,
    label: 'Most tasks in one loop', help: 'The loop ends after this many tasks.' },
  { key: 'loopPause', group: 'loop', kind: 'limit', type: 'number', min: 0, max: 86400, unit: 'seconds', default: 5,
    label: 'Pause between tasks', help: 'Time between one task and checking in with Boba again.' },
  { key: 'loopMaxFails', group: 'loop', kind: 'limit', type: 'number', min: 1, max: 1000, unit: 'tasks', default: 3,
    label: 'Stop after this many failed tasks in a row', help: 'So a stuck loop does not keep going.' },
  { key: 'loopAskTask', group: 'loop', kind: 'protection', type: 'toggle', default: false,
    label: 'Ask me before each task Boba hands over', help: 'Off: a Boba task starts by itself (its steps still follow your rules above).' },
  { key: 'loopQuestions', group: 'loop', kind: 'choice', type: 'choice', default: 'dispatcher',
    options: [{ value: 'dispatcher', label: 'Boba (it knows the project)', risk: 'safe' }, { value: 'me', label: 'Me', risk: 'safe' }],
    label: 'Questions about the project go to', help: 'Logins, codes and "are you human" checks always come to you.' },

  // ------------------------------------------------------------ research
  { key: 'searchUrl', group: 'research', kind: 'choice', type: 'text', format: 'search', default: 'https://html.duckduckgo.com/html/?q={q}',
    label: 'Search address', help: 'Spider puts your words where {q} is.' },
  { key: 'pages', group: 'research', kind: 'limit', type: 'number', min: 1, max: 100, unit: 'pages', default: 6,
    label: 'Pages to read in Research', help: 'More pages: better answers, slower.' },
  { key: 'crawlPages', group: 'research', kind: 'limit', type: 'number', min: 1, max: 5000, unit: 'pages', default: 20,
    label: 'Pages to read in Read a site', help: 'The starting number in the panel.' },
  { key: 'crawlDepth', group: 'research', kind: 'limit', type: 'number', min: 1, max: 20, unit: 'links deep', default: 3,
    label: 'How far Read a site follows links', help: '1 = only pages linked from the first page.' },
  { key: 'crawlDelayMs', group: 'research', kind: 'limit', type: 'number', min: 0, max: 600000, unit: 'ms', default: 1000,
    label: 'Pause between pages of the same site', help: 'Being gentle with other people\'s websites. 1000 ms = 1 second.' },
  { key: 'crawlSameSite', group: 'research', kind: 'protection', type: 'toggle', default: true,
    label: 'Read a site stays on that site', help: 'Off: it also follows links to other websites.' },
  { key: 'crawlRobots', group: 'research', kind: 'protection', type: 'toggle', default: true, off: 'caution',
    label: 'Respect robots.txt', help: 'Websites use robots.txt to say which pages robots should not read.',
    offMeans: 'Spider would read pages a website asked robots not to read.' },
  { key: 'renderThin', group: 'research', kind: 'choice', type: 'toggle', default: true,
    label: 'Open thin pages in a tab to read them fully', help: 'Some pages only show their text in a real browser tab.' },
  { key: 'skipFiles', group: 'research', kind: 'choice', type: 'toggle', default: true,
    label: 'Skip pictures, PDFs, zips and other files', help: 'Off: Spider tries to read them as pages too.' },

  // ------------------------------------------------------------ learning
  { key: 'learn', group: 'learning', kind: 'choice', type: 'toggle', default: true,
    label: 'Learn a skill from each task that works', help: 'Spider writes down the steps so it can do it again.' },
  { key: 'replay', group: 'learning', kind: 'choice', type: 'toggle', default: true,
    label: 'Replay saved steps when the same task comes again', help: 'Your asking-first rules still apply to every replayed step.' },
  { key: 'guess', group: 'learning', kind: 'choice', type: 'toggle', default: true,
    label: 'Guess when unsure, and keep score', help: 'Spider marks guesses and learns from your Right / Wrong.' },
  { key: 'repoMaxSkills', group: 'learning', kind: 'limit', type: 'number', min: 1, max: 1000, unit: 'skills', default: 40,
    label: 'Most skills added from one GitHub link', help: 'A repo link adds every skill in it, up to this many.' },

  // ------------------------------------------------------------ notifications
  { key: 'notify', group: 'notify', kind: 'choice', type: 'toggle', default: true,
    label: 'Notifications', help: 'When Spider needs you, or finishes.' },
  { key: 'notifyWhen', group: 'notify', kind: 'choice', type: 'choice', default: 'away',
    options: [{ value: 'away', label: 'Only when I am not looking at Spider', risk: 'safe' }, { value: 'always', label: 'Always', risk: 'safe' }],
    label: 'When to notify', help: '' },
  { key: 'phoneUrl', group: 'notify', kind: 'choice', type: 'text', format: 'url-or-empty', secret: true, default: '',
    label: 'Phone alerts (your ntfy.sh address)', help: 'Optional. Anyone who knows the address can read the alerts, so keep it secret.' },
  { key: 'phoneDetails', group: 'notify', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Put task details in phone alerts', help: 'Off: phone alerts only say what kind of thing happened and the task number.',
    offMeans: 'Your task text would go through the ntfy.sh service.' },

  // ------------------------------------------------------------ connected apps
  { key: 'missionControlUrl', group: 'connections', kind: 'choice', type: 'text', format: 'local-url-or-empty', default: 'http://127.0.0.1:8765/',
    label: 'Mission Control address', help: 'Your local Mission Control dashboard. Spider only checks whether it answers, and opens it for you.' },
  { key: 'missionControlCheck', group: 'connections', kind: 'choice', type: 'toggle', default: true,
    label: 'Check Mission Control on the Debug page', help: 'Off: Spider never contacts it.' },

  // ------------------------------------------------------------ look and feel
  { key: 'theme', group: 'look', kind: 'choice', type: 'choice', default: 'dark',
    options: [{ value: 'dark', label: 'Dark', risk: 'safe' }, { value: 'light', label: 'Light', risk: 'safe' }],
    label: 'Theme', help: '' },
  { key: 'textSize', group: 'look', kind: 'choice', type: 'number', min: 80, max: 160, step: 5, unit: '%', default: 100,
    label: 'Text size', help: 'For the panel, Settings and Debug pages.' },
  { key: 'reduceMotion', group: 'look', kind: 'choice', type: 'toggle', default: false,
    label: 'Less motion (saves power)', help: 'Calmer SPHERE and no animated bars. Good for the HP.' },
  { key: 'showProtectionBar', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'Show a bar in the panel when protections are off', help: 'So you always see when Spider is running with fewer protections.' },

  // ------------------------------------------------------------ debug
  { key: 'practiceMode', group: 'debug', kind: 'choice', type: 'toggle', default: false,
    label: 'Practice mode: plan and ask, but do nothing for real', help: 'Every step is shown and asked about as usual, then skipped. Reading still works.' },
  { key: 'stepMode', group: 'debug', kind: 'choice', type: 'toggle', default: false,
    label: 'Step by step: ask before every single step', help: 'Even reading. Overrides everything in "Asking you first" while on.' },
  { key: 'logLevel', group: 'debug', kind: 'choice', type: 'choice', default: 'normal',
    options: [
      { value: 'quiet', label: 'Quiet', risk: 'safe' }, { value: 'normal', label: 'Normal', risk: 'safe' },
      { value: 'verbose', label: 'Detailed', risk: 'safe' }, { value: 'trace', label: 'Everything (for finding bugs)', risk: 'safe' },
    ],
    label: 'How much the Debug page records', help: '' },
  { key: 'debugKeep', group: 'debug', kind: 'limit', type: 'number', min: 100, max: 20000, unit: 'events', default: 2000,
    label: 'Debug events kept', help: 'Older ones are dropped.' },
  { key: 'traceHelper', group: 'debug', kind: 'choice', type: 'toggle', default: false,
    label: 'Record every message to the helper', help: 'What was asked, how long it took, whether it worked. Never the contents.' },
  { key: 'labRun', group: 'debug', kind: 'choice', type: 'toggle', default: false,
    label: 'This is a test lab, not my PC', help: 'Evidence from a lab is kept apart from evidence from your PC in MILLENNIUM.' },

  // ------------------------------------------------------------ advanced
  { key: 'stableMs', group: 'advanced', kind: 'limit', type: 'number', min: 200, max: 60000, unit: 'ms', default: 3000,
    label: 'An answer counts as finished after it stops changing for', help: '' },
  { key: 'pollMs', group: 'advanced', kind: 'limit', type: 'number', min: 100, max: 10000, unit: 'ms', default: 1000,
    label: 'How often Spider checks the AI\'s answer', help: '' },
  { key: 'loginWaitMs', group: 'advanced', kind: 'limit', type: 'number', min: 1000, max: 600000, unit: 'ms', default: 20000,
    label: 'How long Spider waits for you to log in to an AI', help: '' },
  { key: 'adapterOverrides', group: 'advanced', kind: 'choice', type: 'json', default: {},
    label: 'AI website fixes', help: 'If an AI site changes and Spider cannot find its chat box, paste fixed selectors here as JSON, e.g. {"chatgpt":{"input":["#prompt-textarea"]}}.' },
];

const BY_KEY = new Map();
for (const s of SETTINGS) BY_KEY.set(s.key, s);

// Older names that still work when something sets them (tests, old backups).
// autoAllow is the panel's quick switch: on = countdown for ordinary steps and plans.
export const ALIASES = {
  autoAllow(v, out, cur) {
    const on = v === true || v === 'true';
    for (const k of ['approveOrdinary', 'approvePlans']) {
      if (on) out[k] = 'countdown';
      else if (['countdown', 'auto'].includes(out[k] || cur[k])) out[k] = 'ask';
    }
  },
};
// Not settings: Spider's own bookkeeping, kept apart (storage key "spiderMeta").
export const META_KEYS = ['version', 'lastVersion'];

// Things people expect that Spider does not do, said out loud instead of hidden.
export const NOT_BUILT = [
  { what: 'Solving CAPTCHAs or "are you human" checks', why: 'They exist to check for a person. Spider hands them to you, and it will not be built to get around them.' },
  { what: 'Working with the Spider panel closed', why: 'The engine lives in the panel, so closing it is a full stop. Planned.' },
  { what: 'An icon in the Windows system tray', why: 'The little spider on your desktop and its right-click menu do this job for now.' },
  { what: 'Reading your clipboard', why: 'Spider reads the page itself instead.' },
  { what: 'Continuous vision while a task runs', why: 'The part that streams small screenshots is in, but tasks do not use it yet.' },
];

// Checks with no switch, and why. Switching one off would not let Spider do
// anything new: it would only let another program or a web page pretend to be you.
export const ALWAYS_ON = [
  { what: 'Only real clicks count on Spider\'s Allow buttons', why: 'A web page\'s own scripts can never press Allow for you.' },
  { what: 'Only your copy of Spider can talk to the helper', why: 'The browser checks Spider\'s ID before it starts the helper.' },
  { what: 'The desktop note only listens to messages with its secret key', why: 'Other programs on your PC cannot pretend to be Spider.' },
  { what: 'Only the note\'s own box can write messages from you', why: 'Nothing in the browser can put words in your mouth on the note.' },
  { what: 'A saved script is checked before it runs', why: 'If it changed after you approved it, it does not run.' },
  { what: 'Updates are checked and backed up first', why: 'An update can never write outside the Spider folder.' },
  { what: 'The ledger is always hash-checked', why: 'What happens when it is broken is your choice (Protections).' },
];

// ---------------------------------------------------------------- presets
// Each preset is just a set of values; the Settings page shows exactly what it
// changes before you apply it. Values not listed stay as they are.
export const PRESETS = [
  { id: 'careful', name: 'Careful (recommended)', blurb: 'Every protection on, the way Spider ships. Resets the asking-first rules and protections.',
    values: pick(['approveRead', 'approveOrdinary', 'approvePlans', 'approveSend', 'approveMoney', 'approveDelete', 'approveAgree', 'approveKeys',
      'approvePython', 'approveApps', 'approveDesktop', 'approveClickerLive', 'approveClickerDry', 'autoSecs', 'secretsTyping', 'secretsHideFromAI',
      'secretsOutOfRecords', 'pageInstructions', 'ownPages', 'tamperLock', 'agreeNotices', 'resendUnanswered', 'clickerWatchWindow',
      'clickerReplacePresets', 'crawlRobots', 'crawlSameSite', 'phoneDetails', 'practiceMode', 'stepMode']) },
  { id: 'balanced', name: 'Balanced', blurb: 'Ordinary steps and plans go ahead after a 10-second countdown. Anything risky still waits for your click.',
    values: { approveOrdinary: 'countdown', approvePlans: 'countdown', approveDesktop: 'countdown', approveClickerDry: 'countdown', autoSecs: 10 } },
  { id: 'handsoff', name: 'Hands-off', blurb: 'Ordinary steps just happen. Sending, deleting, agreeing, risky keys, Python and live Clicker runs get a 30-second countdown you can stop. Spending money and opening programs still always ask.',
    values: { approveOrdinary: 'auto', approvePlans: 'auto', approveDesktop: 'auto', approveClickerDry: 'auto', approveSend: 'countdown',
      approveDelete: 'countdown', approveAgree: 'countdown', approveKeys: 'countdown', approvePython: 'countdown', approveClickerLive: 'countdown',
      approveMoney: 'always', approveApps: 'always', autoSecs: 30, loopRuns: 50, stepMode: false, practiceMode: false } },
  { id: 'lockdown', name: 'Lockdown', blurb: 'Ask before everything, even reading. No Python, no desktop control, no Clicker.',
    values: { approveRead: 'always', approveOrdinary: 'always', approvePlans: 'always', approveDesktop: 'always', approveClickerDry: 'always',
      approveSend: 'always', approveMoney: 'always', approveDelete: 'always', approveAgree: 'always', approveKeys: 'always', approvePython: 'always',
      approveApps: 'always', approveClickerLive: 'always', usePython: false, useDesktop: false, useClicker: false, pageInstructions: 'never', ownPages: false } },
  { id: 'lowpower', name: 'Low-power (for the HP)', blurb: 'Lighter on a 4 GB laptop: fewer pages, shorter page reads, calmer visuals, one reused AI window.',
    values: { pages: 3, crawlPages: 10, pageItems: 80, pageChars: 2000, reduceMotion: true, closeBrain: false, debugKeep: 500, logLevel: 'quiet', traceHelper: false } },
  { id: 'debug', name: 'Debug', blurb: 'Record everything for finding bugs, and slow down a little so you can watch.',
    values: { logLevel: 'trace', traceHelper: true, debugKeep: 5000, stepDelayMs: 500 } },
  { id: 'practice', name: 'Practice', blurb: 'Spider plans and asks as usual but does nothing for real.',
    values: { practiceMode: true } },
];

function pick(keys) {
  const out = {};
  for (const k of keys) out[k] = clone(def(k).default);
  return out;
}

// ---------------------------------------------------------------- helpers
export function def(key) { return BY_KEY.get(key) || null; }
export function keys() { return SETTINGS.map((s) => s.key); }
export function clone(v) { return v == null || typeof v !== 'object' ? v : JSON.parse(JSON.stringify(v)); }

export function defaults() {
  const out = {};
  for (const s of SETTINGS) out[s.key] = clone(s.default);
  return out;
}

const SITE_RE = /^(\*\.)?([a-z0-9-]+\.)+[a-z0-9-]{2,}(:\d+)?(\/\S*)?$|^(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/i;
export function cleanSite(v) {
  let s = String(v == null ? '' : v).trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
  return s;
}

// Check one value. Returns { ok, value } (coerced) or { ok: false, error }.
export function validate(key, value) {
  const d = def(key);
  if (!d) return { ok: false, error: `"${key}" is not a Spider setting` };
  const bad = (why) => ({ ok: false, error: `${d.label}: ${why}` });
  switch (d.type) {
    case 'toggle':
      if (value === true || value === 'true' || value === 1 || value === 'on') return { ok: true, value: true };
      if (value === false || value === 'false' || value === 0 || value === 'off') return { ok: true, value: false };
      return bad('must be on or off');
    case 'number': {
      const n = Number(value);
      if (value === '' || value == null || !Number.isFinite(n)) return bad('must be a number');
      if (n < d.min || n > d.max) return bad(`must be between ${d.min} and ${d.max}${d.unit ? ' ' + d.unit : ''}`);
      return { ok: true, value: d.step && d.step < 1 ? n : Math.round(n) };
    }
    case 'choice':
      if (!d.options.some((o) => o.value === value)) return bad(`must be one of: ${d.options.map((o) => o.value).join(', ')}`);
      return { ok: true, value };
    case 'text': {
      const t = String(value == null ? '' : value).trim();
      if (d.format === 'url-or-empty' && t && !/^https?:\/\/\S+$/i.test(t)) return bad('must start with http:// or https:// (or be empty)');
      if (d.format === 'local-url-or-empty' && t && !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?(\/\S*)?$/i.test(t)) return bad('must be a local address like http://127.0.0.1:8765/ (or empty)');
      if (d.format === 'search' && (!/^https?:\/\/\S+$/i.test(t) || !t.includes('{q}'))) return bad('must be a web address with {q} where the words go');
      if (t.length > 2000) return bad('is too long');
      return { ok: true, value: t };
    }
    case 'list': {
      const arr = Array.isArray(value) ? value : String(value == null ? '' : value).split(/[\n,]+/);
      const out = [];
      for (const raw of arr) {
        const v = d.item === 'site' ? cleanSite(raw) : String(raw).trim();
        if (!v) continue;
        if (d.item === 'site' && !SITE_RE.test(v)) return bad(`"${raw}" does not look like a website (try example.com)`);
        if (!out.includes(v)) out.push(v);
      }
      if (out.length > 500) return bad('has too many entries (500 at most)');
      return { ok: true, value: out };
    }
    case 'ais': {
      if (!Array.isArray(value)) return bad('must be a list of AI names');
      const out = [...new Set(value.map((x) => String(x).trim()).filter((x) => /^[a-z0-9_-]{1,40}$/i.test(x)))];
      if (!out.length) return bad('tick at least one AI');
      return { ok: true, value: out };
    }
    case 'ai': {
      const t = String(value == null ? '' : value).trim();
      if (!t && d.allowNone) return { ok: true, value: '' };
      if (!/^[a-z0-9_-]{1,40}$/i.test(t)) return bad('must be the name of one of your AIs');
      return { ok: true, value: t };
    }
    case 'json': {
      let v = value;
      if (typeof v === 'string') {
        if (!v.trim()) return { ok: true, value: {} };
        try { v = JSON.parse(v); } catch (e) { return bad('is not valid JSON: ' + e.message); }
      }
      if (v == null || typeof v !== 'object' || Array.isArray(v)) return bad('must be a JSON object { ... }');
      return { ok: true, value: clone(v) };
    }
    default:
      return bad('has an unknown type');
  }
}

// Stored values -> a complete, checked settings object. Bad or unknown values
// fall back to the default, and each fallback is reported (never silent).
export function resolve(stored) {
  const src = stored && typeof stored === 'object' ? stored : {};
  const out = defaults();
  const problems = [];
  for (const [k, v] of Object.entries(src)) {
    if (META_KEYS.includes(k)) continue;
    if (ALIASES[k]) continue;
    if (!BY_KEY.has(k)) { problems.push({ key: k, why: 'not a Spider 4 setting (left out)' }); continue; }
    const r = validate(k, v);
    if (r.ok) out[k] = r.value; else problems.push({ key: k, why: r.error + ' (using the default)' });
  }
  for (const [k, v] of Object.entries(src)) if (ALIASES[k]) ALIASES[k](v, out, out);
  if (!out.ais.includes(out.brain)) out.brain = out.ais[0];
  if (out.judge && !out.ais.includes(out.judge)) out.judge = '';
  return { settings: out, problems };
}

// Apply a patch of changes to a complete settings object. Returns the new
// object, the list of real changes, and any errors (nothing is applied for a
// key with an error).
export function applyPatch(cur, patch) {
  const next = clone(cur);
  const errors = [];
  for (const [k, v] of Object.entries(patch || {})) {
    if (ALIASES[k]) { ALIASES[k](v, next, cur); continue; }
    if (META_KEYS.includes(k)) continue;
    const r = validate(k, v);
    if (!r.ok) { errors.push({ key: k, error: r.error }); continue; }
    next[k] = r.value;
  }
  if (!next.ais.includes(next.brain)) next.brain = next.ais[0];
  if (next.judge && !next.ais.includes(next.judge)) next.judge = '';
  return { settings: next, changes: diff(cur, next), errors };
}

export function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// What differs between two settings objects, as [{ key, from, to }].
export function diff(a, b) {
  const out = [];
  for (const s of SETTINGS) {
    const x = a ? a[s.key] : undefined, y = b ? b[s.key] : undefined;
    if (!same(x, y)) out.push({ key: s.key, from: clone(x), to: clone(y) });
  }
  return out;
}

// How risky is this value? 'safe' | 'caution' | 'danger'
export function riskOf(key, value) {
  const d = def(key);
  if (!d) return 'safe';
  if (d.type === 'choice') { const o = d.options.find((x) => x.value === value); return (o && o.risk) || 'safe'; }
  if (d.type === 'toggle') return value === false ? (d.off || 'safe') : (value === true ? (d.on || 'safe') : 'safe');
  return 'safe';
}

// What the Settings page must ask before making this change: null, 'click' or 'type'.
export function confirmFor(key, from, to) {
  const r = riskOf(key, to);
  if (r === 'safe') return null;
  const before = riskOf(key, from);
  if (before === r) return null;                   // already at that level
  return r === 'danger' ? 'type' : 'click';
}

// A value as words: "Always ask", "On", "30 seconds".
export function show(key, value) {
  const d = def(key);
  if (!d) return String(value);
  if (d.secret && value) return '(set, not shown)';
  switch (d.type) {
    case 'toggle': return value ? 'On' : 'Off';
    case 'choice': { const o = d.options.find((x) => x.value === value); return o ? o.label : String(value); }
    case 'number': return `${value}${d.unit ? ' ' + d.unit : ''}`;
    case 'list': case 'ais': return Array.isArray(value) && value.length ? value.join(', ') : '(none)';
    case 'json': return value && Object.keys(value).length ? JSON.stringify(value) : '(none)';
    default: return value === '' ? '(empty)' : String(value);
  }
}

// Protections that are not at their safest: what the panel's bar and the
// Settings page's summary show.
export function loosened(s) {
  const out = [];
  for (const d of SETTINGS) {
    if (d.kind !== 'protection') continue;
    const r = riskOf(d.key, s[d.key]);
    if (r !== 'safe') out.push({ key: d.key, label: d.label, value: show(d.key, s[d.key]), risk: r });
  }
  if (s.practiceMode) out.push({ key: 'practiceMode', label: 'Practice mode', value: 'On: nothing is done for real', risk: 'info' });
  if (s.stepMode) out.push({ key: 'stepMode', label: 'Step by step', value: 'On: every step asks', risk: 'info' });
  return out;
}

// A settings file you can save and load again (secrets left out unless asked).
export function exportJson(s, { withSecrets = false } = {}) {
  const out = {};
  for (const d of SETTINGS) out[d.key] = d.secret && !withSecrets ? '' : clone(s[d.key]);
  return JSON.stringify({ spiderSettings: SCHEMA, exported: new Date().toISOString(), settings: out }, null, 1);
}

// Read a settings file. Returns { patch, errors } -- nothing is applied here.
export function importJson(text) {
  let o;
  try { o = JSON.parse(String(text)); } catch (e) { return { patch: {}, errors: ['This is not a Spider settings file (not JSON).'] }; }
  const src = o && o.settings && typeof o.settings === 'object' ? o.settings : o;
  if (!src || typeof src !== 'object' || Array.isArray(src)) return { patch: {}, errors: ['This is not a Spider settings file.'] };
  const patch = {};
  const errors = [];
  for (const [k, v] of Object.entries(src)) {
    if (META_KEYS.includes(k)) continue;
    if (ALIASES[k]) { patch[k] = v; continue; }
    if (!BY_KEY.has(k)) { errors.push(`"${k}" is not a Spider 4 setting (skipped)`); continue; }
    if (def(k).secret && v === '') continue;          // exported without the secret: keep yours
    const r = validate(k, v);
    if (r.ok) patch[k] = r.value; else errors.push(r.error + ' (skipped)');
  }
  return { patch, errors };
}

// Spider 3.x stored a few things differently. Returns { stored, meta, notes }.
export function migrate(stored, meta) {
  const s = Object.assign({}, stored || {});
  const m = Object.assign({}, meta || {});
  const notes = [];
  for (const k of META_KEYS) if (k in s) { if (!(k in m)) m[k] = s[k]; delete s[k]; }
  if ('autoAllow' in s) {
    if (s.autoAllow === true) { s.approveOrdinary = s.approveOrdinary || 'countdown'; s.approvePlans = s.approvePlans || 'countdown'; notes.push('Auto-allow was on: ordinary steps and plans now use the countdown.'); }
    delete s.autoAllow;
  }
  if (m.schema !== SCHEMA) {
    if (stored && Object.keys(stored).length) notes.push('Your settings moved to the Spider 4 list (nothing you set was lost; see Settings).');
    m.schema = SCHEMA;
  }
  return { stored: s, meta: m, notes };
}
