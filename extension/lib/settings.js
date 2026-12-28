// settings.js -- every setting Spider has, in one place.
//
// The rule since 4.0: nothing is set silently and nothing is hidden or locked.
// Every setting, every limit and (since 4.1) every security check Spider
// follows is listed here with a switch, plain words, the value it ships with,
// and what changing it means. HOW_IT_WORKS below lists the few things that
// are facts about browsers and Windows rather than rules Spider chose. The Settings page is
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
  { id: 'security', title: 'Security checks', blurb: 'Checks that stop web pages and other programs from acting as you. All on as Spider ships; every one can be switched off.' },
  { id: 'abilities', title: 'What Spider may use', blurb: 'Switch whole abilities on or off. A switched-off ability is not offered to the AI, and Spider refuses it if asked.' },
  { id: 'sites', title: 'Websites', blurb: 'Your own lists of sites Spider must never touch, or the only sites it may use.' },
  { id: 'brain', title: 'AI brain', blurb: 'Which AIs Spider uses, and how long it waits for them.' },
  { id: 'swarm', title: 'Swarm', blurb: 'Several tasks at once, each with its own window and its own numbered spider.' },
  { id: 'limits', title: 'Limits and speed', blurb: 'How long tasks may run, how much of a page the AI sees, and how fast Spider goes.' },
  { id: 'python', title: 'Python', blurb: 'Running Python on your PC through the helper.' },
  { id: 'desktop', title: 'Spider on your desktop', blurb: 'The note on your Windows screen and its keys.' },
  { id: 'clicker', title: 'Auto Clicker', blurb: 'Spider driving your Auto Clicker (needs the Clicker paired with Spider).' },
  { id: 'loop', title: 'Boba work loop', blurb: 'Boba hands Spider tasks one after another.' },
  { id: 'research', title: 'Research and reading sites', blurb: 'Searching the web and reading whole websites.' },
  { id: 'learning', title: 'Skills and learning', blurb: 'Learning from tasks that worked, replaying them, and guessing.' },
  { id: 'notify', title: 'Notifications', blurb: 'Telling you when Spider needs you or finishes.' },
  { id: 'remote', title: 'Remote control', blurb: 'Your phone, any message and the SPHERE website: seeing, stopping and steering Spider from afar. All off as Spider ships; Spider listens only while its panel is open.' },
  { id: 'connections', title: 'Connected apps', blurb: 'Other Caveman Focus programs Spider can check on.' },
  { id: 'updates', title: 'Updates', blurb: 'Installing another Spider zip from your Downloads folder.' },
  { id: 'look', title: 'Look and feel', blurb: 'Theme, text size, motion, and the spider you can watch on the page.' },
  { id: 'debug', title: 'Debug and testing', blurb: 'Practice mode, step-by-step, logging and test switches.' },
  { id: 'sizes', title: 'Sizes and amounts', blurb: 'How much Spider reads, lists and keeps. Bigger numbers give the AI more to work with, but each step gets slower.' },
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
  { key: 'secretsWhere', group: 'protections', kind: 'protection', type: 'choice', default: 'task-site',
    options: [
      { value: 'task-site', label: 'Only ones my task gives, only on the site they are for', risk: 'safe' },
      { value: 'task', label: 'Only ones my task gives, on any page the task needs', risk: 'caution' },
      { value: 'found', label: 'Also ones it finds, like a sign-in code in my email', risk: 'danger' },
    ],
    label: 'Which secrets the AI may type, and where', help: 'Only counts when the row above lets Spider type secrets.',
    offMeans: 'A secret could be typed on a page it was not meant for, or a code read on one page typed on another.' },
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
    label: 'Let Spider\'s AI work on Spider\'s own control pages', help: 'Off: only SPHERE and LEGO. On: also Settings, Debug, MILLENNIUM, the Python workbench and the welcome page. (Not the panel: opening the panel in a tab would start a second Spider.)',
    offMeans: 'The AI could change Spider\'s settings, run its tests, or run saved Python scripts by itself (each click still follows your asking-first rules).' },
  { key: 'tamperLock', group: 'protections', kind: 'protection', type: 'choice', default: 'lock',
    options: [
      { value: 'lock', label: 'Stop Spider until I look at it', risk: 'safe' },
      { value: 'warn', label: 'Warn me, keep working', risk: 'caution' },
      { value: 'off', label: 'Keep working (the status line still says it)', risk: 'danger' },
    ],
    label: 'If the ledger has been tampered with', help: 'Every step is written in a hash-chained ledger (silk). An edit breaks the chain. "Keep working" also keeps Spider going if the browser\'s storage for the ledger stops working (those steps are not written down).',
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

  // ------------------------------------------------------------ security checks (no switch in 4.0; every one has one now)
  { key: 'realClicksOnly', group: 'security', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Only real clicks count on Spider\'s Allow buttons', help: 'Allow, Trust, Skip and Stop on the card Spider shows on a web page, and the confirm box on the Settings page, only answer to your own mouse and keys.',
    offMeans: 'A web page\'s own scripts could press Allow on Spider\'s card, so a page could approve its own steps.' },
  { key: 'helperExtraIds', group: 'security', kind: 'protection', type: 'list', item: 'extid', default: [], nonEmpty: 'danger',
    label: 'Other extensions that may use the helper', help: 'Empty: only Spider can start the helper. Add another extension\'s ID (the 32 letters under its name on edge://extensions) to let it use the helper too. Edge and Chrome need each one named: there is no "any extension". Takes effect the next time the helper starts.',
    offMeans: 'Those extensions could run Python, click and type on your PC through the helper.' },
  { key: 'noteNeedsKey', group: 'security', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'The desktop note only talks to programs that know its secret key', help: 'The note and the helper prove to each other that they know the key, so no other program can pretend to be Spider or the note.',
    offMeans: 'Any program on your PC could connect to the note and talk to it as Spider.' },
  { key: 'noteOwnerOnly', group: 'security', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Only the note\'s own box speaks for you', help: 'Messages and tasks "from you" can only be typed in the note. Off: programs connected to the note can send them too, and Spider treats them as yours.',
    offMeans: 'Programs connected to the note could give Spider tasks as if you typed them.' },
  { key: 'scriptFingerprint', group: 'security', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'A saved script must be the version you approved', help: 'When you approve a saved Python script, Spider remembers exactly that version. If it changed since, it does not run.',
    offMeans: 'A saved script could be changed after you approved it and still run.' },
  { key: 'updatesInFolder', group: 'security', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Updates only write inside Spider\'s own folders', help: 'An update zip may only write to extension, helper, tests, tools and site in your Spider folder; other files in it are left out.',
    offMeans: 'An update zip could write files anywhere on your PC.' },
  { key: 'ledgerCheck', group: 'security', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Check the ledger\'s hash chain', help: 'When Spider starts, every ledger entry is checked against the one before it. Off: it is not checked by itself ("Re-verify" in the ledger still checks it when you click it).',
    offMeans: 'An edited ledger would not be noticed (the status line says "not checked").' },
  { key: 'confirmLoosening', group: 'security', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Ask me to confirm before a change loosens a protection', help: 'One click for "take care" changes, typing YES for risky ones. Going back to safe never asks.',
    offMeans: 'Any setting, preset or settings file could loosen protections with a single click, without a second question.' },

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
    label: 'The AI that plans each step', help: 'One of your AIs (if it is not ticked above, Spider uses the first ticked one), or one built into Spider: ' +
      'Local AI (an AI program on this PC, set up below) or Spider\'s own brain (plain steps only, no AI at all: a task it cannot do as plain steps stops and says why).' },
  { key: 'judge', group: 'brain', kind: 'choice', type: 'ai', allowNone: true, default: '',
    label: 'The AI that compares answers in Ask AIs', help: 'Nobody: Spider compares them itself, with plain math. Local AI (on this PC) can compare them too.' },
  // 6.0: Spider's own brain (lib/instinct.js) and an AI program on this PC (lib/local-ai.js)
  { key: 'preBrain', group: 'brain', kind: 'choice', type: 'choice', default: 'spider',
    options: [{ value: 'spider', label: 'Spider\'s own brain does the plain steps first', risk: 'safe' }, { value: 'off', label: 'Off: the AI plans every step', risk: 'safe' }],
    label: 'Spider\'s own brain goes first',
    help: 'Spider reads the task itself first. Plain steps it is sure about (open a site, click or type into something the task names, search, choose in a list, press a key, ' +
      'scroll, wait, find words) it does without asking any AI, through the same approvals and protections. The moment it is not sure, your AI takes over and is told ' +
      'what was already done. A task made only of plain steps needs no AI at all. It never guesses: if two things on the page fit, the AI decides. ' +
      'To use no AI at all, choose "Spider\'s own brain (no AI)" as the AI that plans each step (tick it in Your AIs first).' },
  { key: 'localBrainUrl', group: 'brain', kind: 'choice', type: 'text', format: 'url-or-empty', default: 'http://127.0.0.1:11434',
    label: 'Local AI: its address',
    help: 'For "Local AI (on this PC)" in Your AIs: an AI program on this computer, so no website and no login. Ollama: http://127.0.0.1:11434 (start Ollama with ' +
      'OLLAMA_ORIGINS=chrome-extension://* so it answers Spider). LM Studio: http://127.0.0.1:1234/v1. llama.cpp: http://127.0.0.1:8080/v1. ' +
      'Spider only talks to an address on this PC unless you switch on "Local AI may be on another computer".' },
  { key: 'localBrainKind', group: 'brain', kind: 'choice', type: 'choice', default: 'ollama',
    options: [{ value: 'ollama', label: 'Ollama', risk: 'safe' }, { value: 'openai', label: 'OpenAI-style (LM Studio, llama.cpp, vLLM, others)', risk: 'safe' }],
    label: 'Local AI: what kind of program it is', help: 'How Spider talks to it. Most local AI programs speak the OpenAI style; Ollama has its own.' },
  { key: 'localBrainModel', group: 'brain', kind: 'choice', type: 'text', default: 'llama3.1',
    label: 'Local AI: which model', help: 'The name the program knows the model by (Ollama: as "ollama list" shows it, like llama3.1 or qwen2.5). Bigger models plan better, smaller ones answer sooner.' },
  { key: 'localBrainImages', group: 'brain', kind: 'choice', type: 'toggle', default: false,
    label: 'Local AI: send it screenshots too', help: 'Only for a model that can see pictures (like llava or qwen2.5-vl). Off: it gets the page as text, which every model can read.' },
  { key: 'localBrainRemote', group: 'brain', kind: 'protection', type: 'toggle', default: false, on: 'danger',
    label: 'Local AI may be on another computer',
    help: 'Off as Spider ships: the local AI must be on this PC (localhost or 127.0.0.1), so pages, tasks and screenshots it gets never leave the PC. ' +
      'On: Spider also talks to an address on another computer, such as a server at home.',
    offMeans: 'What Spider sends the local AI (your task, the page text, maybe screenshots) would go over the network to that computer.' },
  // ------------------------------------------------------------ swarm (6.0, engine-swarm.js)
  { key: 'swarmMax', group: 'swarm', kind: 'limit', type: 'number', min: 1, max: 16, step: 1, unit: 'tasks', default: 3,
    label: 'Tasks at once', help: 'In the Swarm mode, this many tasks run at the same time; the others wait for a free worker. Each one that uses an AI website opens its own chat tab in the Spider window, and each window uses memory: on a 4 GB PC keep it at 3 or less. 1: one after another.' },
  { key: 'swarmTasks', group: 'swarm', kind: 'limit', type: 'number', min: 1, max: 200, step: 1, unit: 'tasks', default: 12,
    label: 'Tasks in one swarm', help: 'The most lines one swarm takes (one task per line). Lines past this are left out, and Spider says so.' },
  { key: 'swarmWindows', group: 'swarm', kind: 'choice', type: 'choice', default: 'tile',
    options: [{ value: 'tile', label: 'A window each, side by side (you can watch every spider)', risk: 'safe' }, { value: 'tabs', label: 'A tab each, in this window', risk: 'safe' }],
    label: 'Where each task works', help: 'Windows side by side let you watch every task at once; they stay open afterwards so you can look at the results. A tab in the background is not drawn by the browser, so its spider only shows when you look at it.' },
  { key: 'liveWall', group: 'swarm', kind: 'choice', type: 'toggle', default: true,
    label: 'Live pictures of each worker\'s page in the panel', help: 'The swarm board shows a small, live picture of each worker\'s page, taken in turn while you look at the panel (Chrome takes at most two pictures a second). The pictures stay on this PC and are never kept. Off: the board shows words only.' },
  { key: 'liveWallEvery', group: 'swarm', kind: 'limit', type: 'number', min: 1, max: 60, step: 1, unit: 'seconds', default: 3,
    label: 'Live pictures: a new one of each page every', help: 'With many workers each picture comes a little less often, because Chrome takes at most two pictures a second.' },
  { key: 'answerTimeout', group: 'brain', kind: 'limit', type: 'number', min: 10, max: 7200, unit: 'seconds', default: 240,
    label: 'Longest wait for an AI\'s answer', help: 'After this Spider stops waiting and tells you, without sending again.' },
  { key: 'noStartSecs', group: 'brain', kind: 'limit', type: 'number', min: 10, max: 3600, unit: 'seconds', default: 30,
    label: 'Give up if the AI has not started answering after', help: 'Some AI sites never start when they are overloaded. Spider then moves to your next AI. "Started" includes the site\'s own "still writing" sign, so a slow thinker is not cut off. (90 seconds before Spider 4.3.)' },
  // 6.5.5: an AI website that draws its answer where Spider's reader does not look (inside a shadow root or a frame)
  { key: 'readerMissed', group: 'brain', kind: 'choice', type: 'choice', default: 'say',
    options: [
      { value: 'say', label: 'Say so, with a picture of the AI\'s page (as Spider ships)', risk: 'safe' },
      { value: 'use', label: 'Use the text the page shows there, when it reads as a whole answer', risk: 'safe' },
      { value: 'off', label: 'Don\'t look: wait as before 6.5.5', risk: 'safe' },
    ],
    label: 'When the reader sees nothing',
    help: 'Some AI websites draw their answer where Spider\'s reader does not look (inside a part of the page called a shadow root, or a frame). ' +
      'Before 6.5.5 Spider then waited the whole "Longest wait" for nothing. Now it looks there too, takes a picture of the AI\'s page (kept in this window only) ' +
      'and says what it found. Once the site\'s own "still writing" sign has gone, it stops waiting. "Use it" takes that text as the answer: for a step, only a whole action.' },
  { key: 'closeBrain', group: 'brain', kind: 'choice', type: 'toggle', default: false,
    label: 'Close the Spider window when a task ends', help: 'Off: Spider keeps one window for the AI and reuses it (faster, less memory).' },
  { key: 'dismissNotices', group: 'brain', kind: 'choice', type: 'toggle', default: true,
    label: 'Close harmless pop-ups on AI websites', help: '"Got it", "Not now", "Dismiss", "No thanks" and similar, when one stops a message from sending. Notices that mean agreeing follow your choice under Protections.' },
  // 4.2: faster without guessing
  { key: 'quickFinish', group: 'brain', kind: 'choice', type: 'toggle', default: true,
    label: 'Take the AI\'s answer the moment it is a complete step', help: 'Spider looks 4 times a second while the AI writes, and stops waiting as soon as the answer holds a whole step and the AI website has finished writing. Off: it waits for the answer to sit still (Advanced: "How long the answer must sit still").' },
  { key: 'batchSteps', group: 'brain', kind: 'limit', type: 'number', min: 1, max: 20, unit: 'steps', default: 6,
    label: 'Steps the AI may plan in one reply', help: 'When the next steps are certain from the page (like filling in a form and pressing its button), the AI can send them together. Spider checks each control is still there before using it and stops the plan at the first surprise. 1 = one step per reply.' },
  { key: 'expectCheck', group: 'brain', kind: 'choice', type: 'toggle', default: true,
    label: 'Check that a step shows what the AI said it would', help: 'When the AI says what the page should show after a step, Spider looks for it, tells the AI if it is not there, and stops the rest of a plan.' },
  { key: 'planDone', group: 'brain', kind: 'choice', type: 'toggle', default: true,
    label: 'Let the AI finish in the same reply as its plan', help: 'The AI may end a plan with "done" and say what the page will show when the task is finished. Spider only finishes that way if every step worked, the page then shows those words, and every number, email, amount and web address in the AI\'s summary is on the page or in your task. Otherwise it asks the AI as usual. Saves one wait for the AI on most tasks.' },

  // ------------------------------------------------------------ limits and speed
  { key: 'maxSteps', group: 'limits', kind: 'limit', type: 'number', min: 1, max: 100000, unit: 'steps', default: 30,
    label: 'Steps per task', help: 'After this many steps the task stops and says so (LIMIT).' },
  { key: 'stepDelayMs', group: 'limits', kind: 'limit', type: 'number', min: 0, max: 600000, unit: 'ms', default: 0,
    label: 'Pause between steps', help: 'Slow Spider down so you can watch, or to be gentle with a site. 1000 ms = 1 second.' },
  { key: 'quickSettle', group: 'limits', kind: 'choice', type: 'toggle', default: true,
    label: 'Quick page check after each step', help: 'Spider watches the page change and what it loads, and goes on as soon as the page is still and nothing the step started is still loading. Off: after every step it waits about a second for the page to stop changing, and it waits a fixed time on AI websites too. Also loads a task\'s start page while the AI\'s page opens.' },
  { key: 'pageStillMs', group: 'limits', kind: 'limit', type: 'number', min: 50, max: 10000, unit: 'ms', default: 400,
    label: 'How long the page must be still after a step', help: 'With the quick page check: counted from the step, the page\'s last change and the last thing it loaded. If the step changed nothing yet, Spider waits at least 700 ms in case something is coming. Higher is safer on slow, jumpy sites; lower is faster.' },
  { key: 'loadingWaitSecs', group: 'limits', kind: 'limit', type: 'number', min: 0, max: 600, unit: 'seconds', default: 5,
    label: 'Longest wait for something a step makes the page load', help: 'With the quick page check: Spider waits for the page\'s data a step asked for (like search results) before reading the page. Things still loading after this long are left out (some pages keep a line open all the time). 0 = don\'t wait for loading.' },
  { key: 'pageChars', group: 'limits', kind: 'limit', type: 'number', min: 500, max: 50000, unit: 'letters', default: 2500,
    label: 'Page text the AI sees at once', help: 'Longer pages are read part by part.' },
  { key: 'pageItems', group: 'limits', kind: 'limit', type: 'number', min: 10, max: 1000, unit: 'items', default: 120,
    label: 'Buttons and links listed per page', help: 'The ones on screen come first.' },
  { key: 'waitMaxSecs', group: 'limits', kind: 'limit', type: 'number', min: 1, max: 3600, unit: 'seconds', default: 10,
    label: 'Longest the AI may wait in one step', help: 'When a page needs time (a download, a slow site), the AI can ask Spider to wait, up to this long per step.' },

  // ------------------------------------------------------------ python
  { key: 'pyTimeout', group: 'python', kind: 'limit', type: 'number', min: 1, max: 604800, unit: 'seconds', default: 300,
    label: 'Longest a Python run may take', help: 'The run is stopped after this. STOP always stops it at once.' },
  { key: 'pyOutputChars', group: 'python', kind: 'limit', type: 'number', min: 500, max: 500000, unit: 'letters', default: 8000,
    label: 'Python output shown to the AI', help: 'The end of the output is kept. The full output is always saved in the run folder.' },
  { key: 'pyInstall', group: 'python', kind: 'protection', type: 'choice', default: 'task',
    options: [{ value: 'task', label: 'Only when my task asks for it', risk: 'safe' }, { value: 'needed', label: 'Whenever its code needs one', risk: 'caution' }],
    label: 'Installing Python packages', help: 'Whether the AI may install packages (pip) for its code. Installing needs the internet. Running the code still follows "Running Python code".' },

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
  { key: 'clickerMaxRows', group: 'clicker', kind: 'limit', type: 'number', min: 1, max: 10000, unit: 'rows', default: 40,
    label: 'Most rows in one preset', help: 'A preset is the list of keys and clicks the Clicker plays.' },
  { key: 'clickerMaxSecs', group: 'clicker', kind: 'limit', type: 'number', min: 1, max: 86400, unit: 'seconds', default: 30,
    label: 'Longest one Clicker run may take', help: 'Spider stops the run after this.' },
  { key: 'clickerMaxTimingMs', group: 'clicker', kind: 'limit', type: 'number', min: 100, max: 600000, unit: 'ms', default: 5000,
    label: 'Longest hold or delay in one row', help: 'How long one key may be held, or one wait may last.' },
  { key: 'clickerWatchWindow', group: 'clicker', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Stop if the target window changes', help: 'If another window comes to the front, the run stops. '
      + 'The Auto Clicker (v1.5.25) itself always does this in live runs and will not start one without it, so for now switching this off changes nothing.',
    offMeans: 'A macro could keep pressing keys in whatever window comes to the front.' },
  { key: 'clickerReplacePresets', group: 'clicker', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Let Spider replace a saved preset', help: 'Off: a preset you approved can never change under the same name.' },
  { key: 'clickerAnyKey', group: 'clicker', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Let presets use any key', help: 'Off: letters, numbers, arrows, Space, Shift, Ctrl, Tab and Escape (game keys). On: any key the Clicker knows, like Enter, Delete, Alt or F1-F12.',
    offMeans: 'A preset could press keys like Enter or Delete in the window it runs in.' },
  { key: 'clickerSameProgram', group: 'clicker', kind: 'protection', type: 'toggle', default: true, off: 'danger',
    label: 'Only play a preset in the program it was made for', help: 'A preset remembers its program. If the window you name now belongs to another program, the preset does not run.',
    offMeans: 'A preset could press keys in a different program from the one you approved it for.' },

  // ------------------------------------------------------------ boba loop
  { key: 'bobaUrl', group: 'loop', kind: 'choice', type: 'text', format: 'url-or-empty', default: '',
    label: 'Your Boba chat address', help: 'The Boba chat that hands Spider its tasks.' },
  { key: 'project', group: 'loop', kind: 'choice', type: 'text', default: 'Caveman Focus',
    label: 'Project name', help: 'Spider tells Boba which project the work is for.' },
  { key: 'loopRuns', group: 'loop', kind: 'limit', type: 'number', min: 1, max: 1000000, unit: 'tasks', default: 10,
    label: 'Most tasks in one loop', help: 'The loop ends after this many tasks.' },
  { key: 'loopPause', group: 'loop', kind: 'limit', type: 'number', min: 0, max: 86400, unit: 'seconds', default: 5,
    label: 'Pause between tasks', help: 'Time between one task and checking in with Boba again.' },
  { key: 'loopMaxFails', group: 'loop', kind: 'limit', type: 'number', min: 1, max: 1000, unit: 'tasks', default: 3,
    label: 'Stop after this many failed tasks in a row', help: 'So a stuck loop does not keep going.' },
  { key: 'loopAskTask', group: 'loop', kind: 'protection', type: 'toggle', default: false,
    label: 'Ask me before each task Boba hands over', help: 'Off: a Boba task starts by itself (its steps still follow your rules above).' },
  { key: 'loopQuestions', group: 'loop', kind: 'choice', type: 'choice', default: 'dispatcher',
    options: [{ value: 'dispatcher', label: 'Boba (it knows the project)', risk: 'safe' }, { value: 'me', label: 'Me', risk: 'safe' }],
    label: 'Questions about the project go to', help: 'Logins, codes and "are you human" checks follow the next setting.' },
  { key: 'loopHumanQuestions', group: 'loop', kind: 'choice', type: 'choice', default: 'me',
    options: [{ value: 'me', label: 'Me', risk: 'safe' }, { value: 'dispatcher', label: 'Boba too (it usually cannot answer them)', risk: 'safe' }],
    label: 'Questions about logins, codes and "are you human" checks go to', help: 'Only in a Boba work loop.' },

  // ------------------------------------------------------------ research
  { key: 'searchUrl', group: 'research', kind: 'choice', type: 'text', format: 'search', default: 'https://html.duckduckgo.com/html/?q={q}',
    label: 'Search address', help: 'Spider puts your words where {q} is.' },
  { key: 'pages', group: 'research', kind: 'limit', type: 'number', min: 1, max: 500, unit: 'pages', default: 6,
    label: 'Pages to read in Research', help: 'More pages: better answers, slower.' },
  { key: 'crawlPages', group: 'research', kind: 'limit', type: 'number', min: 1, max: 100000, unit: 'pages', default: 20,
    label: 'Pages to read in Read a site', help: 'The starting number in the panel.' },
  { key: 'crawlDepth', group: 'research', kind: 'limit', type: 'number', min: 1, max: 100, unit: 'links deep', default: 3,
    label: 'How far Read a site follows links', help: '1 = only pages linked from the first page.' },
  { key: 'crawlDelayMs', group: 'research', kind: 'limit', type: 'number', min: 0, max: 600000, unit: 'ms', default: 1000,
    label: 'Pause between pages of the same site', help: 'Being gentle with other people\'s websites. 1000 ms = 1 second.' },
  { key: 'crawlReaders', group: 'research', kind: 'limit', type: 'number', min: 1, max: 16, step: 1, unit: 'readers', default: 1,
    label: 'Readers at once in Read a site', help: 'How many pages Spider reads at the same time, each by its own spider on the web. They take turns at each website: a site never gets a page sooner than "Pause between pages of the same site" allows, however many readers there are. So more readers help most when pages are slow to come, when thin pages are opened in a tab, and when Read a site follows links to other websites. 1 as Spider ships: one page at a time, as before 6.4. Up to 16 (the same top as Tasks at once in the Swarm); past 6 readers the colours repeat.' },
  { key: 'crawlSameSite', group: 'research', kind: 'protection', type: 'toggle', default: true,
    label: 'Read a site stays on that site', help: 'Off: it also follows links to other websites.' },
  { key: 'crawlRobots', group: 'research', kind: 'protection', type: 'toggle', default: true, off: 'caution',
    label: 'Respect robots.txt', help: 'Websites use robots.txt to say which pages robots should not read.',
    offMeans: 'Spider would read pages a website asked robots not to read.' },
  { key: 'crawlWeb', group: 'research', kind: 'choice', type: 'toggle', default: true,
    label: 'Draw the site\'s web while Spider reads it', help: 'Read a site draws the site as a web in the panel (and bigger on SPHERE): the first page in the middle, a ring for each link depth, a knot for each page, and the spider walking the thread to each page as Spider starts reading it. It shows only what Spider really does; with Less motion the spider does not walk. Off: Read a site shows the log lines and the result only.' },
  { key: 'crawlWebMost', group: 'research', kind: 'limit', type: 'number', min: 20, max: 2000, step: 10, unit: 'pages', default: 150,
    label: 'Most pages drawn in the web', help: 'Past this, more links are counted on their page ("+12") instead of drawn, so a big site stays quick to draw. It does not change how many pages Spider reads.' },
  { key: 'crawlRemember', group: 'research', kind: 'choice', type: 'toggle', default: true,
    label: 'Remember each site\'s web, to show what changed next time', help: 'After Read a site, Spider keeps a fingerprint of each page it read, on this PC only: its address, its title, a short code for its words and one for each line, never the words themselves. The next read of the same site then shows what changed since: new pages, pages whose words changed (with their new lines), pages that now fail and pages that work again, on the web, in the result and at the top of the file. Off: nothing new is kept and nothing is compared (what was kept stays until you forget it: Debug page, "Forget the sites\' webs").' },
  { key: 'crawlRememberSites', group: 'research', kind: 'limit', type: 'number', min: 1, max: 1000, step: 1, unit: 'sites', default: 50,
    label: 'Sites remembered', help: 'Past this, the site read longest ago is forgotten first. How many pages and lines each site keeps: the next two settings.' },
  { key: 'crawlMemPages', group: 'research', kind: 'limit', type: 'number', min: 100, max: 100000, step: 100, unit: 'pages', default: 3000,
    label: 'Pages remembered per site', help: 'Past this, the pages Spider saw longest ago are forgotten first. A site\'s record is read and saved whole, about 3 KB a page, so a much bigger number makes Read site a little slower to start and to finish. (Until 6.5.2 this was fixed at 3000.)' },
  { key: 'crawlMemLines', group: 'research', kind: 'limit', type: 'number', min: 50, max: 20000, step: 50, unit: 'lines', default: 400,
    label: 'Lines remembered per page', help: 'Spider compares the first this-many different lines of each page. A change further down still shows the page as changed, and "What changed" says it was past these lines. More lines: a bigger record for each page. (Until 6.5.2 this was fixed at 400.)' },
  { key: 'crawlChangeLines', group: 'research', kind: 'limit', type: 'number', min: 0, max: 200, step: 1, unit: 'lines', default: 8,
    label: 'New lines shown for each changed page', help: 'In "What changed", at the top of the file Read a site gives you: the first new lines of each page that changed (they come from the page as Spider reads it now). 0: only how many.' },
  { key: 'crawlSlowSecs', group: 'research', kind: 'choice', type: 'number', min: 0.1, max: 120, step: 0.1, unit: 's', default: 3,
    label: 'A page counts as slow after', help: 'In "Site health", at the top of the file Read a site gives you (6.6.2): pages the site took longer than this to answer. It only changes what the report calls slow; Spider reads every page the same way.' },
  { key: 'crawlChangeIgnoreNumbers', group: 'research', kind: 'choice', type: 'toggle', default: false,
    label: 'Ignore numbers when comparing (dates, times, counters)', help: 'For a site that shows a date, a time or a counter on every page, so that every read would find its pages "changed". On: Spider compares each line with its numbers left out, so "Updated 10:31" and "Updated 10:32" count as the same line, and so do "$19" and "$17". Off as Spider ships: every change counts. Changing it starts each site afresh on its next read (what Spider kept was made the other way).' },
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
  { key: 'guessSensitive', group: 'learning', kind: 'protection', type: 'toggle', default: false, on: 'danger',
    label: 'Let the AI guess passwords, account numbers, personal details and money amounts', help: 'Off: for those it asks you instead of guessing.',
    offMeans: 'The AI could fill in a wrong amount, account or personal detail by guessing.' },
  { key: 'guessStopWhenWrong', group: 'learning', kind: 'choice', type: 'toggle', default: true,
    label: 'Stop guessing where guesses keep being wrong', help: 'If 2 or more of its last 6 guesses of one kind on a site were wrong (and fewer than half right), Spider stops guessing that kind there.' },
  { key: 'replayFinish', group: 'learning', kind: 'choice', type: 'toggle', default: true,
    label: 'Finish a replayed task without the AI when the page shows the same result', help: 'After replaying saved steps, Spider compares the page with last time: the message that appeared, and every number, amount, address or link in the old answer. All the same: it finishes on its own. Anything different, or a guessed replay: the AI reads the page. While this is on, the AI\'s page is only opened when a replay ends up needing it. A task the AI says could not be done is never learned.' },
  { key: 'repoMaxSkills', group: 'learning', kind: 'limit', type: 'number', min: 1, max: 1000, unit: 'skills', default: 40,
    label: 'Most skills added from one GitHub link', help: 'A repo link adds every skill in it, up to this many.' },

  // ------------------------------------------------------------ notifications
  { key: 'notify', group: 'notify', kind: 'choice', type: 'toggle', default: true,
    label: 'Notifications', help: 'When Spider needs you, or finishes.' },
  { key: 'notifyWhen', group: 'notify', kind: 'choice', type: 'choice', default: 'away',
    options: [{ value: 'away', label: 'Only when I am not looking at Spider', risk: 'safe' }, { value: 'always', label: 'Always', risk: 'safe' }],
    label: 'When to notify', help: 'For a card that waits for you: only when the Spider panel is not in front of you (another window has the focus, or the panel is hidden), or always. Other notices (a task finished, a page watch saw a change) follow "Notifications" above.' },
  { key: 'phoneUrl', group: 'notify', kind: 'choice', type: 'text', format: 'url-or-empty', secret: true, default: '',
    label: 'Phone alerts (your ntfy.sh address)', help: 'Optional. Anyone who knows the address can read the alerts, so keep it secret.' },
  { key: 'phoneDetails', group: 'notify', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Put task details in phone alerts', help: 'Off: phone alerts only say what kind of thing happened and the task number.',
    offMeans: 'Your task text would go through the ntfy.sh service.' },

  // ------------------------------------------------------------ remote control (6.0, lib/remote.js)
  { key: 'remotePhone', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Take commands from your phone (ntfy.sh)',
    help: 'Spider reads your command topic while its panel is open, and answers there. Send status, stop, pause or resume from the ntfy app, a browser, ' +
      'an iPhone Shortcut ("Hey Siri, Spider stop"), Android Tasker or anything that can post to a web address; send help for the list. Answering cards ' +
      'and starting tasks have their own switches below. Replies say only the state word, task number and step, unless "Put task details in phone alerts" is on.',
    offMeans: 'Anyone who knows your command topic could see whether Spider is working, and stop, pause or resume it. Spider\'s replies (state word, task number, step) would go through ntfy.sh.' },
  { key: 'remoteTopic', group: 'remote', kind: 'choice', type: 'text', format: 'url-or-empty', secret: true, default: '',
    label: 'Command topic (an ntfy.sh address only you know)',
    help: 'Like https://ntfy.sh/a-long-name-nobody-would-guess. Empty: your phone-alert address (Settings, Notifications). Anyone who knows it can read and send, so make it long and keep it secret.' },
  { key: 'phoneToken', group: 'remote', kind: 'choice', type: 'text', secret: true, default: '',
    label: 'ntfy access token (optional)',
    help: 'For a protected topic (an ntfy account, or your own ntfy server): Spider sends it with every phone alert, reply and check, so only you can use the topic.' },
  { key: 'remotePin', group: 'remote', kind: 'choice', type: 'text', format: 'pin-or-empty', secret: true, default: '',
    label: 'PIN for remote commands',
    help: '4 to 12 letters and digits, with at least one digit. Put it before a command: "1234 allow". Every command but stop and help needs it. It stops someone who can ' +
      'send to your topic but has not read it; anyone who reads the topic sees it, so the topic itself must stay secret (or use an access token).' },
  { key: 'remoteNoPin', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'danger',
    label: 'Let remote commands answer cards and start tasks without a PIN', help: 'Off: with no PIN set, your phone can only see, stop, pause and resume.',
    offMeans: 'Anyone who can send to your command topic could answer Spider\'s cards or start tasks (if those are switched on), with no PIN.' },
  { key: 'remotePinTries', group: 'remote', kind: 'limit', type: 'number', min: 1, max: 1000, step: 1, unit: 'tries', default: 5,
    label: 'Wrong PINs before remote commands lock', help: 'Counts wrong PINs over the lock time below. While locked, only stop and help work from afar.' },
  { key: 'remotePinLock', group: 'remote', kind: 'limit', type: 'number', min: 1, max: 1440, step: 1, unit: 'minutes', default: 10,
    label: 'How long remote commands stay locked', help: 'After too many wrong PINs. Wrong PINs older than this are forgotten.' },
  { key: 'remoteAnswers', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Answer Spider\'s cards from afar',
    help: 'allow, skip, pick 2 and answer <words> answer the card that waits, as if you pressed its button. Risky cards need the next switch too. ' +
      'To see what a card asks from your phone, switch on "Put task details in phone alerts" (Settings, Notifications).',
    offMeans: 'Someone with your command topic (and PIN) could allow Spider\'s ordinary steps and plans, and answer its questions.' },
  { key: 'remoteRed', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'danger',
    label: 'Risky cards too (send, pay, delete, agree, log in)', help: 'Off: a risky card waits for you at the PC; from afar you can only skip it or stop.',
    offMeans: 'A risky step (sending, paying, deleting, agreeing or logging in) could be allowed from your phone, without you seeing the page.' },
  { key: 'remoteTasks', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Start tasks from afar',
    help: 'do <task>, swarm <task> ; <task> and brain <name>. A task from afar starts in a new tab, never in the one you left open (unless you turn on "Tasks from afar may use the tab you left open" below), and asks for your Allow as usual.',
    offMeans: 'Someone with your command topic (and PIN) could start Spider tasks on this PC.' },
  { key: 'remoteHere', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Tasks from afar may use the tab you left open',
    help: 'Off: a task from afar always starts in a new tab, so it never works on a page you left open (your email, your bank, a form half filled in). On: it picks its tab the way Go does at the PC, which can be the tab you left open. A swarm from afar may then start on the page you left open too.',
    offMeans: 'A task from afar could work in the tab you left open (your email, your bank, a form half filled in).' },
  { key: 'remoteSphere', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Take commands from the SPHERE website',
    help: 'Its Stop, Pause and Resume buttons (cavemanfocus.si, or your copy on this PC), in this browser. It is told only Spider\'s state word, never the task or the page. Spider\'s own SPHERE page always has these buttons.',
    offMeans: 'The SPHERE website could stop, pause and resume Spider, and read its state word.' },
  { key: 'remoteSphereAll', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'danger',
    label: 'Let SPHERE answer cards and start tasks too', help: 'Off: the SPHERE website and page can only see, stop, pause and resume. On: the same switches as your phone decide.',
    offMeans: 'A page on the SPHERE website could answer Spider\'s cards or start tasks (if those are switched on).' },
  { key: 'remoteEvery', group: 'remote', kind: 'limit', type: 'number', min: 2, max: 300, step: 1, unit: 'seconds', default: 10,
    label: 'Check for commands every', help: 'How often Spider reads your command topic. Shorter answers sooner; each check is one small request to ntfy.sh.' },
  { key: 'remoteMaxAge', group: 'remote', kind: 'limit', type: 'number', min: 10, max: 86400, step: 1, unit: 'seconds', default: 120,
    label: 'Leave alone commands older than', help: 'A command sent while the panel was closed, or long ago, is not done: a "stop" from an hour ago must not stop a new task.' },
  { key: 'remoteCatchUp', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Read commands sent while Spider was closed',
    help: 'Off: Spider reads only the commands sent after its panel opened. On: when the panel opens it also reads the ones sent before, if they are younger than "Leave alone commands older than" above, so a status or a task you sent on the way home is done when you open Spider.',
    offMeans: 'Commands sent while Spider was closed (younger than the age above) would be done when its panel opens.' },
  { key: 'remoteRate', group: 'remote', kind: 'limit', type: 'number', min: 1, max: 600, step: 1, unit: 'a minute', default: 20,
    label: 'Most commands a minute', help: 'More than this in one minute are left alone, so a flood of messages cannot keep Spider busy.' },
  // 6.1: live from afar. The feed and the pictures each have their own switch, off as Spider ships.
  { key: 'remoteLive', group: 'remote', kind: 'protection', type: 'choice', default: 'off',
    options: [{ value: 'off', label: 'Off', risk: 'safe' },
      { value: 'asked', label: 'When you send "live" from your phone (until "quiet" or the task ends)', risk: 'caution' },
      { value: 'always', label: 'Every task, from its start to its end', risk: 'caution' }],
    label: 'Live feed of each step to your phone',
    help: 'While a task runs, Spider posts what it does to your command topic: the task number, each step\'s number and kind (open, click, type...), a card that waits for you, and the end. A few steps go in one message (how often: below). The steps\' own words only with "Put task details in phone alerts" (Notifications), with card numbers and passwords hidden. "quiet" from your phone stops it. Needs remote control from your phone and a command topic.',
    offMeans: 'While Spider works, what it is doing would be posted to your command topic every few seconds. Anyone who can read that topic would see it.' },
  { key: 'remoteLiveEvery', group: 'remote', kind: 'limit', type: 'number', min: 3, max: 600, step: 1, unit: 'seconds', default: 10,
    label: 'Live feed: at most one message every', help: 'Steps that come sooner wait and go together in the next message. A card that waits for you and the end of a task go at once.' },
  { key: 'remoteScreens', group: 'remote', kind: 'protection', type: 'toggle', default: false, on: 'danger',
    label: 'Send a picture of the page when you ask (screen)',
    help: 'Send "screen" (after your PIN) and Spider posts a picture of the page it works on to your command topic; in a swarm, one of each worker\'s page ("screen 2": worker 2 only). Only Spider\'s own work tabs, while a task runs or of the tab it last finished in, and never a site on your Never list.',
    offMeans: 'A picture of the page Spider works on (whatever it shows: mail, bank, a half-filled form) would go to your command topic when you send screen. Anyone who can read that topic could see it.' },

  // ------------------------------------------------------------ connected apps
  { key: 'missionControlUrl', group: 'connections', kind: 'choice', type: 'text', format: 'local-url-or-empty', default: 'http://127.0.0.1:8765/',
    label: 'Mission Control address', help: 'Your local Mission Control dashboard. Spider only checks whether it answers, and opens it for you.' },
  { key: 'missionControlCheck', group: 'connections', kind: 'choice', type: 'toggle', default: true,
    label: 'Check Mission Control on the Debug page', help: 'Off: Spider never contacts it.' },
  { key: 'sphereSiteState', group: 'connections', kind: 'protection', type: 'toggle', default: false, on: 'caution',
    label: 'Show what Spider is doing on the SPHERE website',
    help: 'Off: the SPHERE website (cavemanfocus.si, or your own copy on this PC) and Spider only share the spin. On: the website can also show Spider\'s state word, its step number and where the next step goes, and in a swarm how many of its tasks are working, waiting for you and finished (numbers only); never the task, the page or anything typed. It stays in this browser.',
    offMeans: 'The SPHERE website could see when Spider is working, its step number, where the next step goes and, in a swarm, how many tasks are working, waiting or finished (never the task, the page or anything typed).' },
  { key: 'sphereSiteDetails', group: 'connections', kind: 'protection', type: 'toggle', default: false, on: 'danger',
    label: 'Also show the task and next step on the SPHERE website',
    help: 'Off: the website gets the coarse things above at most (numbers and a state word), and its Status button never says the task, the card or the brain. On: with "Show what Spider is doing" on, the website also shows the task\'s words and the next step (each cut to 120 characters, card numbers and words after "password" or "PIN" hidden); with "Take commands from the SPHERE website" on (Remote control), its Status answer says the task, the card and the brain. Any page on that website can read what it shows.',
    offMeans: 'Pages on the SPHERE website could read your task\'s words, Spider\'s next step, the card waiting for you and the brain.' },

  // ------------------------------------------------------------ updates
  { key: 'updateBackups', group: 'updates', kind: 'limit', type: 'number', min: 0, max: 100, unit: 'backups', default: 3,
    label: 'Backups kept from updates', help: 'Before an update, your current Spider is copied to the backup folder. Older backups are removed. 0 = no backup.' },
  { key: 'updateKeepSetup', group: 'updates', kind: 'choice', type: 'toggle', default: true,
    label: 'Keep this PC\'s helper setup when updating', help: 'The helper\'s launcher and its list of allowed extensions are made on this PC by install. Off: an update replaces them (run install again after).' },
  { key: 'updateAnyVersion', group: 'updates', kind: 'choice', type: 'toggle', default: false,
    label: 'Offer older Spider zips too', help: 'Off: only a newer version is offered. On: any other version in your Downloads folder is offered, so you can go back.' },

  // ------------------------------------------------------------ look and feel
  { key: 'theme', group: 'look', kind: 'choice', type: 'choice', default: 'dark',
    options: [{ value: 'dark', label: 'Dark', risk: 'safe' }, { value: 'light', label: 'Light', risk: 'safe' }],
    label: 'Theme', help: 'Dark, or Daylight Ops (light). The panel and every Spider page follow it at once: SPHERE, MILLENNIUM, LEGO, Python, Settings, Debug and the welcome page.' },
  { key: 'textSize', group: 'look', kind: 'choice', type: 'number', min: 80, max: 160, step: 5, unit: '%', default: 100,
    label: 'Text size', help: 'For the panel, Settings and Debug pages.' },
  { key: 'reduceMotion', group: 'look', kind: 'choice', type: 'toggle', default: false,
    label: 'Less motion (saves power)', help: 'Calmer SPHERE and no animated bars. The spider on the page does not walk: it just appears where the work is. Good for the HP.' },
  { key: 'showProtectionBar', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'Show a bar in the panel when protections are off', help: 'So you always see when Spider is running with fewer protections.' },
  // 6.5: Spider at work, a picture of every move (lib/moves.js, lib/moves-draw.js)
  { key: 'movesOn', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'Spider at work: a picture of every move',
    help: 'In the panel and on SPHERE: Spider in the middle of its web, a thread to each place a move can go (the page, the AI, its tools, Python, you, Windows, ' +
      'the clock and your phone), and each move running along its thread as a bead of light, out to the place or back to Spider, in its colour. A gate stands ' +
      'on the You thread while Spider waits for you; two bars show a pause; red means a move did not work, green that it went well. Only real moves are ' +
      'drawn: nothing moves when Spider does nothing (before the first task Spider rests, a soft blue glow behind it). With Less motion nothing runs; the lit thread, the gate, the counts and the words under the picture ' +
      'say the same. Off: no picture and no list of moves (the log and the silk ledger are the same either way).' },
  { key: 'movesKeep', group: 'look', kind: 'choice', type: 'number', min: 20, max: 5000, step: 10, unit: 'moves', default: 200,
    label: 'Moves kept for the picture and its list',
    help: 'How many of the newest moves Spider keeps in memory for "Spider at work" (the panel, SPHERE and the Debug page). They are not saved anywhere: the silk ledger is the record. More costs a little memory.' },
  { key: 'movesLines', group: 'look', kind: 'choice', type: 'number', min: 1, max: 30, step: 1, unit: 'lines', default: 6,
    label: 'Moves listed under the picture',
    help: 'How many of the newest moves are written out under "Spider at work" (the picture\'s words, for screen readers and for a quick read).' },
  // 6.5.1: the light on SPHERE says "Unknown" (never "working") when it has not heard from the panel for this long
  { key: 'movesQuietSec', group: 'look', kind: 'choice', type: 'number', min: 5, max: 600, step: 5, unit: 'seconds', default: 20,
    label: 'Seconds without a word before SPHERE says "Unknown"',
    help: 'Above "Spider at work", a light says what Spider is doing and for how long, in words, even when nothing moves. While a task runs, ' +
      'the panel tells SPHERE it is still there every 5 seconds. If SPHERE hears nothing for this long (the panel was closed, the PC slept), ' +
      'its light says "Unknown: no word from the panel" instead of guessing that Spider is still working. Only changes what SPHERE says.' },
  // the spider you can watch on the page while Spider works (lib/crawler.js, lib/engine-crawl.js)
  { key: 'pageSpider', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'Show the spider on the page while Spider works',
    help: 'A small spider walks to each link, button or box before Spider uses it, taps what Spider clicks, drums while it types, scans while it reads, ' +
      'waits beside what Spider asks you about, and climbs away when the task ends. It only follows real steps and never wanders. It is only a picture: ' +
      'clicks pass straight through it, the page cannot see it, and it hides for the screenshots Spider sends to an AI. Each walk adds a moment before ' +
      'the step (see how fast it walks, below). Off: Spider works exactly as before, with no spider on the page.' },
  { key: 'pageSpiderSpeed', group: 'look', kind: 'choice', type: 'choice', default: 'pace',
    options: [{ value: 'pace', label: 'Keeps pace: it walks while Spider is busy anyway and darts when Spider is quick (about 0.03 seconds a step)', risk: 'safe' },
      { value: 'quick', label: 'Quick (0.1 to 0.3 seconds a walk)', risk: 'safe' }, { value: 'normal', label: 'Normal (0.3 to 0.7 seconds)', risk: 'safe' },
      { value: 'show', label: 'Slow, easy to follow (0.5 to 1.5 seconds)', risk: 'safe' }],
    label: 'How fast the page spider walks', help: 'Spider lets the spider arrive before it clicks or types. It sets off the moment Spider chooses a step it may do without asking, and while the page settles it walks on to the next step Spider already knows (a plan, or a learned task it replays). "Keeps pace" (as Spider ships since 6.5.2) hardly makes Spider wait for it: when Spider is ready it covers the rest at once and taps as Spider clicks. In the lab it added 0.05 to 0.21 seconds a task (about 0.03 seconds a step) against no page spider at all. Quick, Normal and Slow walk the whole way at their speed and Spider waits for the spider: Normal made the lab\'s address form 2.2 seconds slower (5.7 seconds instead of 3.5). A long walk is quicker per inch than a short one.' },
  { key: 'pageSpiderAhead', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'The page spider walks ahead to the next thing', help: 'When Spider already knows its next step (a plan of several steps, or a learned task it replays), the page spider walks to that link, button or box while the page settles after this step, so the next step hardly waits for it. Nothing is clicked or typed early: that still happens only at its own step, and the spider ties its silk there only then. Off: it sets off when the step starts.' },
  { key: 'pageSpiderSize', group: 'look', kind: 'choice', type: 'number', min: 50, max: 250, step: 10, unit: '%', default: 100,
    label: 'Size of the page spider', help: '100% is about a fingertip on the screen: a body of 22 pixels, legs reaching about three times that.' },
  { key: 'pageSpiderLook', group: 'look', kind: 'choice', type: 'choice', default: 'living',
    options: [{ value: 'living', label: 'Living Network (navy, glowing in the colour of the work)', risk: 'safe' }, { value: 'bright', label: 'Bright (all in the colour of the work)', risk: 'safe' },
      { value: 'gold', label: 'Gold', risk: 'safe' }, { value: 'ghost', label: 'Ghost (half see-through)', risk: 'safe' }],
    label: 'How the page spider looks', help: 'Its glow takes the colour of what Spider is doing, like the panel emblem: blue in the browser, violet while thinking, yellow while it waits for you, green when done, red when something went wrong.' },
  { key: 'pageSpiderSilk', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'The page spider leaves silk', help: 'A thread from each thing Spider used to the next, so you can see the path the task took on the page. Threads fade, and are gone after two minutes or when the spider leaves.' },
  { key: 'pageSpiderSystemCalm', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'Keep the page spider still when the computer asks for less motion',
    help: 'Windows can ask apps for less motion (Settings, Accessibility, Visual effects: Animation effects off). On: the page spider then appears at each step without walking, ' +
      'like the panel emblem. Off: it walks anyway. Spider\'s own "Less motion" always keeps it still.' },
  // 6.0: more moves (lib/crawler.js)
  { key: 'pageSpiderLeap', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'The page spider leaps across long distances',
    help: 'When the next thing is far away (more than about a third of the screen), it crouches, jumps and lands beside it instead of walking. ' +
      'A leap never takes longer than the longest walk, so it does not slow Spider down. Off: it always walks.' },
  { key: 'pageSpiderBubbles', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'The page spider shows small bubbles',
    help: 'Three dots while Spider thinks, a question mark while it waits for you or when a step did not work, two bars while paused, the name of a key Spider presses ' +
      '(Enter, Tab, Esc), and what Spider chose in a list. Only on your screen: the bubbles hide with the spider for the screenshots an AI sees. Never what Spider types.' },
  { key: 'pageSpiderAside', group: 'look', kind: 'choice', type: 'toggle', default: true,
    label: 'The page spider steps off the result when the task is done',
    help: 'If it is standing on text, a picture or a button when the task ends (often the result), it walks to the nearest clear spot before it celebrates and climbs away, ' +
      'so you can read what the page says. Off: it celebrates where it stands.' },
  { key: 'pageSpiderIdleMins', group: 'look', kind: 'limit', type: 'number', min: 0, max: 240, step: 1, unit: 'minutes', default: 10,
    label: 'The page spider leaves a quiet page after',
    help: 'A safety net: if it hears nothing from Spider for this long, it climbs away by itself (a task that ends always sends it away at once). 0: it only leaves when Spider tells it to, ' +
      'or when the Spider panel closes.' },
  { key: 'pageSpiderTourCount', group: 'look', kind: 'limit', type: 'number', min: 1, max: 40, step: 1, unit: 'things', default: 4,
    label: 'How many things the developer bay\'s Test walk visits',
    help: 'The Test walk (Debug, developer bay) shows the spider on the page you are looking at: it walks to this many links, buttons or boxes and taps the air above them. Nothing is clicked.' },
  { key: 'creditsLine', group: 'look', kind: 'choice', type: 'text', default: '',
    label: 'Your own line in the credits',
    help: 'A line of your own for the credits at the bottom of the owner\'s bay (Serial and fun), such as your name. It stays in this browser on this PC: it is never in Spider\'s files, its zip or its GitHub repository. Empty: the credits name no one.' },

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
    label: 'How much the Debug page records', help: 'What the debug trail keeps: Quiet keeps problems only; Normal adds each step\'s timings and decisions; Detailed adds the smaller decisions; Everything keeps every event, for finding a bug. The trail never holds page text or secrets.' },
  { key: 'debugKeep', group: 'debug', kind: 'limit', type: 'number', min: 100, max: 20000, unit: 'events', default: 2000,
    label: 'Debug events kept', help: 'Older ones are dropped.' },
  { key: 'traceHelper', group: 'debug', kind: 'choice', type: 'toggle', default: false,
    label: 'Record every message to the helper', help: 'What was asked, how long it took, whether it worked. Never the contents.' },
  { key: 'labRun', group: 'debug', kind: 'choice', type: 'toggle', default: false,
    label: 'This is a test lab, not my PC', help: 'Evidence from a lab is kept apart from evidence from your PC in MILLENNIUM.' },

  // ------------------------------------------------------------ sizes and amounts
  { key: 'historySteps', group: 'sizes', kind: 'limit', type: 'number', min: 1, max: 500, unit: 'steps', default: 12,
    label: 'Steps the AI is reminded of', help: 'Each turn, the AI sees this many of the task\'s latest steps.' },
  { key: 'findResults', group: 'sizes', kind: 'limit', type: 'number', min: 1, max: 200, unit: 'matches', default: 6,
    label: 'Matches shown when the AI searches a page', help: 'For the find step.' },
  { key: 'lookMarks', group: 'sizes', kind: 'limit', type: 'number', min: 10, max: 1000, unit: 'marks', default: 80,
    label: 'Numbered marks on a screenshot', help: 'The yellow numbers that match the list of things on the page.' },
  { key: 'listItems', group: 'sizes', kind: 'limit', type: 'number', min: 5, max: 1000, unit: 'items', default: 30,
    label: 'Items in lists the AI asks for', help: 'Tools Spider knows, saved Python scripts and open windows.' },
  { key: 'skillChars', group: 'sizes', kind: 'limit', type: 'number', min: 500, max: 500000, unit: 'letters', default: 6000,
    label: 'Skill instructions shown to the AI', help: 'When the AI opens a skill.' },
  { key: 'compareChars', group: 'sizes', kind: 'limit', type: 'number', min: 500, max: 500000, unit: 'letters', default: 6000,
    label: 'Length of each answer compared in Ask AIs', help: 'When one AI compares the others\' answers.' },
  { key: 'researchPassages', group: 'sizes', kind: 'limit', type: 'number', min: 1, max: 100, unit: 'passages', default: 6,
    label: 'Passages sent to the AIs in Research', help: 'The best-matching bits of the pages Spider read.' },
  { key: 'searchResults', group: 'sizes', kind: 'limit', type: 'number', min: 1, max: 200, unit: 'results', default: 15,
    label: 'Search results looked at in Research', help: 'Research takes up to this many results from the search page, and reads the pages it picks from them ("Pages to read" in the Research tab).' },
  { key: 'crawlLinksPerPage', group: 'sizes', kind: 'limit', type: 'number', min: 1, max: 100000, unit: 'links', default: 500,
    label: 'Links followed from each page in Read a site', help: 'Read a site collects up to this many links from each page it reads, to choose the next pages from. Your other Read a site settings still decide which ones it may follow.' },
  { key: 'crawlTriesPerPage', group: 'sizes', kind: 'limit', type: 'number', min: 1, max: 100, unit: 'tries', default: 4,
    label: 'Pages Read a site may try for each page it reads', help: 'Pages that fail count as tries, so a broken site does not run forever.' },
  { key: 'thinChars', group: 'sizes', kind: 'limit', type: 'number', min: 0, max: 100000, unit: 'letters', default: 400,
    label: 'A page with less text than this is opened in a tab to read it fully', help: 'Only when "Open thin pages in a tab" (Research) is on.' },
  { key: 'emptyChars', group: 'sizes', kind: 'limit', type: 'number', min: 0, max: 100000, unit: 'letters', default: 200,
    label: 'A page with less text than this counts as empty in Research', help: 'Empty pages are not used for answers.' },
  { key: 'pageMaxChars', group: 'sizes', kind: 'limit', type: 'number', min: 10000, max: 100000000, unit: 'letters', default: 2000000,
    label: 'Biggest page read in Research and Read a site', help: 'Anything after this is cut off.' },
  { key: 'windowTextChars', group: 'sizes', kind: 'limit', type: 'number', min: 200, max: 1000000, unit: 'letters', default: 4000,
    label: 'Text read from a Windows app at once', help: 'When Spider reads the text of a window or app on your Windows desktop, it takes up to this much at once.' },
  { key: 'ocrLines', group: 'sizes', kind: 'limit', type: 'number', min: 10, max: 10000, unit: 'lines', default: 120,
    label: 'Lines of screen text read from a picture', help: 'When Spider reads a window or the screen from a screenshot (desktop_read).' },
  { key: 'windowControls', group: 'sizes', kind: 'limit', type: 'number', min: 10, max: 10000, unit: 'controls', default: 300,
    label: 'Buttons and boxes listed in a Windows app', help: 'When Spider lists the buttons, boxes and menus of a Windows app (to use them by name), it lists up to this many.' },
  { key: 'pyMaxArgs', group: 'sizes', kind: 'limit', type: 'number', min: 0, max: 1000, unit: 'arguments', default: 20,
    label: 'Arguments passed to a Python script', help: 'A Python script Spider runs is given at most this many arguments; any more are left off. 0 means none.' },
  { key: 'pyFilesListed', group: 'sizes', kind: 'limit', type: 'number', min: 1, max: 100000, unit: 'files', default: 50,
    label: 'Files listed after a Python run', help: 'All of them stay in the run folder either way.' },
  { key: 'filesListed', group: 'sizes', kind: 'limit', type: 'number', min: 1, max: 100000, unit: 'files', default: 200,
    label: 'Files listed from Spider\'s files folder', help: 'When Spider looks at its files folder (SpiderWorkspace) for a task, it lists up to this many files.' },
  { key: 'repoFilesPerSkill', group: 'sizes', kind: 'limit', type: 'number', min: 0, max: 1000, unit: 'files', default: 12,
    label: 'Extra files taken with each skill from GitHub', help: 'Scripts and notes next to its SKILL.md.' },
  { key: 'repoFileBytes', group: 'sizes', kind: 'limit', type: 'number', min: 1000, max: 100000000, unit: 'bytes', default: 200000,
    label: 'Biggest file taken from GitHub', help: '200000 bytes is about 200 KB.' },
  { key: 'guessKeep', group: 'sizes', kind: 'limit', type: 'number', min: 10, max: 100000, unit: 'guesses', default: 400,
    label: 'Guesses remembered for keeping score', help: 'Older ones are dropped.' },

  // ------------------------------------------------------------ advanced
  { key: 'stableMs', group: 'advanced', kind: 'limit', type: 'number', min: 200, max: 60000, unit: 'ms', default: 3000,
    label: 'An answer counts as finished after it stops changing for', help: 'Spider takes an AI\'s answer as finished once its text has not changed for this long. Shorter is quicker, but a slow AI\'s answer may be cut short. With no "still writing" sign to go by, Spider waits at least 8 seconds.' },
  { key: 'pollMs', group: 'advanced', kind: 'limit', type: 'number', min: 100, max: 10000, unit: 'ms', default: 1000,
    label: 'How often Spider checks the AI\'s answer', help: 'How often Spider looks at the AI\'s page while the answer is being written. More often notices the end sooner and uses a little more of your PC.' },
  { key: 'loginWaitMs', group: 'advanced', kind: 'limit', type: 'number', min: 1000, max: 600000, unit: 'ms', default: 20000,
    label: 'How long Spider waits for you to log in to an AI', help: 'If an AI\'s page shows no chat box (you may need to log in), Spider waits this long for it, then asks you on a card: log in yourself and click I\'m logged in, use another AI, or stop. Spider never types your password.' },
  { key: 'stuckSecs', group: 'advanced', kind: 'limit', type: 'number', min: 5, max: 7200, unit: 'seconds', default: 45,
    label: 'If an AI\'s "still writing" sign never goes away, take the answer after', help: 'Counted from when the answer stopped changing.' },
  { key: 'pageLoadSecs', group: 'advanced', kind: 'limit', type: 'number', min: 5, max: 3600, unit: 'seconds', default: 30,
    label: 'Longest wait for a page to load', help: 'When Spider goes to a page.' },
  { key: 'fetchSecs', group: 'advanced', kind: 'limit', type: 'number', min: 3, max: 3600, unit: 'seconds', default: 20,
    label: 'Longest wait for a page in Research and Read a site', help: 'Pages read without opening a tab.' },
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
  { what: 'Solving CAPTCHAs or "are you human" checks', why: 'Not built, and Claude (the AI that built this version) won\'t build it: those checks are how websites tell people from bots. Spider hands them to you, then carries on.' },
  { what: 'Working with the Spider panel closed', why: 'The engine lives in the panel, so closing it is a full stop. Planned.' },
  { what: 'An icon in the Windows system tray', why: 'The little spider on your desktop and its right-click menu do this job for now.' },
  { what: 'Reading your clipboard', why: 'Spider reads the page itself instead.' },
  { what: 'Continuous vision while a task runs', why: 'The part that streams small screenshots is in, but tasks do not use it yet.' },
];

// Facts about browsers, Windows and how Spider is put together: not rules
// Spider chose, so there is nothing to switch. Each says what you can do.
// (Spider 4.0 kept seven security checks here with no switch. Since 4.1 every
// one of them is a setting: see the "security" group above.)
export const HOW_IT_WORKS = [
  { what: 'Edge and Chrome only start the helper for extensions named in its list', why: 'The browsers have no "any extension" choice. Name the ones you want under Security checks.' },
  { what: 'Browsers keep extensions off their own pages', why: 'edge:// and chrome:// pages, the extension stores, other extensions\' pages and the built-in PDF viewer can\'t be read or clicked by Spider. It can still open them for you.' },
  { what: 'Spider works from its panel', why: 'Closing the panel stops it. Spider never works on the panel itself: opening the panel in a tab would start a second Spider writing the same ledger.' },
  { what: 'One message between the browser and the helper can be at most 1 MB', why: 'The browser\'s limit. Bigger results are cut to fit, and the full output stays in the run folder.' },
  { what: 'Windows does not let programs read password boxes', why: 'Spider can type into one (Protections) but can\'t see what is in it.' },
  { what: 'Nobody can type into a running Python script', why: 'It has no keyboard. Give it what it needs as arguments or in a file.' },
  { what: 'Long text is shortened in Spider\'s log, ledger lines, cards and notifications', why: 'So it fits on screen. In lists the AI reads, one very long name (a button, a window title) is cut too, so each line stays short. How much the AI reads and how many things it sees are settings (Sizes and amounts).' },
];
// Older name, kept so code written for 4.0 still loads. Nothing is "always on" any more.
export const ALWAYS_ON = [];

// ---------------------------------------------------------------- presets
// Each preset is just a set of values; the Settings page shows exactly what it
// changes before you apply it. Values not listed stay as they are.
const ALL_AUTO = {};
for (const k of ['approveRead', 'approveOrdinary', 'approvePlans', 'approveSend', 'approveMoney', 'approveDelete', 'approveAgree', 'approveKeys',
  'approvePython', 'approveApps', 'approveDesktop', 'approveClickerLive', 'approveClickerDry']) ALL_AUTO[k] = 'auto';

// What "Fully autonomous" leaves as it is (6.5.2). Each has its own switch, and the preset says so in these
// words; tests/test_settings.mjs checks that every setting the preset could loosen further is named here
// (keys ending in * name every setting that starts so), so a new protection can never be left on unsaid.
// Two of them still make Spider ask you something (the AI guessing private details, and a Boba loop's
// questions only a person can answer); the words say which.
export const AUTONOMOUS_LEAVES = [
  { say: 'whether web pages can give Spider orders', keys: ['pageInstructions'] },
  { say: 'hiding secrets from the AI and the ledger', keys: ['secretsHideFromAI', 'secretsOutOfRecords'] },
  { say: 'which secrets it types and where (the ones your task gives, on the site they are for)', keys: ['secretsWhere'] },
  { say: 'letting the AI guess passwords, account numbers, personal details and money amounts (it asks you for those)', keys: ['guessSensitive'] },
  { say: 'where a Boba loop\'s questions about logins, codes and "are you human" checks go (to you)', keys: ['loopHumanQuestions'] },
  { say: 'installing Python packages your task did not ask for', keys: ['pyInstall'] },
  { say: 'your site lists', keys: ['siteBlock', 'siteOnly'] },
  { say: 'robots.txt', keys: ['crawlRobots'] },
  { say: 'the Clicker\'s window checks and preset rules', keys: ['clickerWatchWindow', 'clickerSameProgram', 'clickerReplacePresets', 'clickerAnyKey'] },
  { say: 'which other extensions may use the helper', keys: ['helperExtraIds'] },
  { say: 'remote control from your phone or the SPHERE website', keys: ['remote*'] },
  { say: 'task details in phone alerts', keys: ['phoneDetails'] },
  { say: 'what the SPHERE website sees', keys: ['sphereSite*'] },
  { say: 'a local AI on another computer', keys: ['localBrainRemote'] },
  { say: 'sizes, waits and how many things at once (Limits, Sizes, Swarm, Research)', keys: [] },
];
// Does an entry of AUTONOMOUS_LEAVES name this setting?
export function leavesNames(entry, key) { return entry.keys.some((k) => (k.endsWith('*') ? key.startsWith(k.slice(0, -1)) : k === key)); }

export const PRESETS = [
  { id: 'autonomous', name: 'Fully autonomous', featured: true,
    blurb: 'Spider no longer stops to ask you before a step: every "Asking you first" rule becomes "Just do it" and every Security check is switched off. ' +
      'It types the secrets your task gives it, clicks agree notices on AI websites, sends unanswered messages again, keeps working if the ledger ' +
      'is broken, may work on its own pages, and runs up to 500 steps per task and 10,000 Boba tasks per loop. ' +
      'Not changed (each has its own switch): ' + AUTONOMOUS_LEAVES.map((l, i, all) => (i && i === all.length - 1 ? 'and ' : '') + l.say).join(', ') + '.',
    leaves: AUTONOMOUS_LEAVES,
    values: Object.assign({}, ALL_AUTO, {
      secretsTyping: 'auto', agreeNotices: 'click', resendUnanswered: 'auto', tamperLock: 'off', ownPages: true, loopAskTask: false,
      stepMode: false, practiceMode: false, realClicksOnly: false, noteNeedsKey: false, noteOwnerOnly: false, scriptFingerprint: false,
      updatesInFolder: false, ledgerCheck: false, confirmLoosening: false, maxSteps: 500, loopRuns: 10000,
    }) },
  { id: 'careful', name: 'Careful (recommended)', blurb: 'Every protection and security check on, the way Spider ships. Resets the asking-first rules, protections and security checks.',
    values: pick(['approveRead', 'approveOrdinary', 'approvePlans', 'approveSend', 'approveMoney', 'approveDelete', 'approveAgree', 'approveKeys',
      'approvePython', 'approveApps', 'approveDesktop', 'approveClickerLive', 'approveClickerDry', 'autoSecs', 'secretsTyping', 'secretsWhere', 'secretsHideFromAI', 'pyInstall',
      'secretsOutOfRecords', 'pageInstructions', 'ownPages', 'tamperLock', 'agreeNotices', 'resendUnanswered', 'realClicksOnly', 'helperExtraIds',
      'noteNeedsKey', 'noteOwnerOnly', 'scriptFingerprint', 'updatesInFolder', 'ledgerCheck', 'confirmLoosening', 'clickerWatchWindow',
      'clickerReplacePresets', 'clickerAnyKey', 'clickerSameProgram', 'guessSensitive', 'crawlRobots', 'crawlSameSite', 'phoneDetails',
      'sphereSiteState', 'sphereSiteDetails', 'localBrainRemote', 'remotePhone', 'remoteNoPin', 'remoteAnswers', 'remoteRed', 'remoteTasks',
      'remoteHere', 'remoteCatchUp', 'remoteSphere', 'remoteSphereAll', 'remoteLive', 'remoteScreens', 'practiceMode', 'stepMode']) },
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
    values: { logLevel: 'trace', traceHelper: true, debugKeep: 5000, stepDelayMs: 500, pageSpiderSpeed: 'show' } },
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
      if (d.format === 'pin-or-empty' && t && !/^(?=.*\d)[A-Za-z0-9]{4,12}$/.test(t)) return bad('must be 4 to 12 letters and digits, with at least one digit (or empty)');
      if (t.length > 2000) return bad('is too long');
      return { ok: true, value: t };
    }
    case 'list': {
      const arr = Array.isArray(value) ? value : String(value == null ? '' : value).split(/[\n,]+/);
      const out = [];
      for (const raw of arr) {
        const v = d.item === 'site' ? cleanSite(raw) : (d.item === 'extid' ? String(raw).trim().toLowerCase() : String(raw).trim());
        if (!v) continue;
        if (d.item === 'site' && !SITE_RE.test(v)) return bad(`"${raw}" does not look like a website (try example.com)`);
        if (d.item === 'extid' && !/^[a-p]{32}$/.test(v)) return bad(`"${raw}" is not an extension ID (32 letters from a to p)`);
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
  fitBrains(out);
  return { settings: out, problems };
}

// The brain and the judge are one of your ticked AIs, or one built into Spider (6.0): Local AI
// (an AI program on this PC) for either, Spider's own brain (plain steps, no AI) as the brain only.
export const BUILT_IN_BRAIN_NAMES = ['local', 'spider'];
export function fitBrains(s) {
  if (!s.ais.includes(s.brain) && !BUILT_IN_BRAIN_NAMES.includes(s.brain)) s.brain = s.ais[0];
  if (s.judge && !s.ais.includes(s.judge) && s.judge !== 'local') s.judge = '';
  return s;
}

// Apply a patch of changes to a complete settings object. Returns the new
// object, the list of real changes, and any errors (nothing is applied for a
// key with an error).
export function applyPatch(cur, patch) {
  const next = clone(cur);
  const errors = [];
  // Older names first, so a setting named in the same change always wins over an older name.
  for (const [k, v] of Object.entries(patch || {})) if (ALIASES[k]) ALIASES[k](v, next, cur);
  for (const [k, v] of Object.entries(patch || {})) {
    if (ALIASES[k]) continue;
    if (META_KEYS.includes(k)) continue;
    const r = validate(k, v);
    if (!r.ok) { errors.push({ key: k, error: r.error }); continue; }
    next[k] = r.value;
  }
  fitBrains(next);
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
  if (d.type === 'list' && d.nonEmpty) return Array.isArray(value) && value.length ? d.nonEmpty : 'safe';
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
  // 6.5.2: "Keeps pace" is how the page spider walks as Spider ships now. A PC that had Normal keeps it (your
  // settings are never switched for you) and is told once how to have the quicker one.
  if (!m.paceOffered) {
    if (stored && s.pageSpiderSpeed === 'normal') notes.push('New in 6.5.2: the page spider can keep pace, so it no longer slows Spider down (about 0.03 s a step instead of up to half a second). Yours still walks at Normal; to switch: Settings, Look and feel, "How fast the page spider walks", Keeps pace.');
    m.paceOffered = true;
  }
  if (m.schema !== SCHEMA) {
    if (stored && Object.keys(stored).length) notes.push('Your settings moved to the Spider 4 list (nothing you set was lost; see Settings).');
    m.schema = SCHEMA;
  }
  return { stored: s, meta: m, notes };
}
