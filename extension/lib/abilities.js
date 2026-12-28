// abilities.js -- 6.6.2: how several MILLENNIUM pieces make one finished ability, in the order they work (idea 390:
// Browser interaction = detect the tab, inspect, target, act, verify), and a working single piece shown apart from a
// finished end-to-end ability (idea 391). Each piece's colour still comes only from its own evidence; an ability
// counts as finished end to end only when the test that runs the whole of it (its "made of other pieces" piece)
// passed in that environment, on this version, and every piece in it is green there too. An ability with no such
// test says so: its pieces may each work, but nothing has proved them working together.
// Also here: the Spider Forge prototype's candidate IDs, each placed on the one piece that already does that job
// (idea 395), so none of them becomes a second copy of a piece Spider has.

export const ABILITIES = [
  { id: 'browse', name: 'Browser interaction', end: 'BR-OPERATE',
    steps: [['Detect the tab', 'BR-TAB'], ['Inspect the page', 'BR-READ'], ['Plan the step', 'AG-PLAN'], ['Your OK', 'POL-APPROVE'], ['Target and act', 'BR-CLICK'], ['Verify', 'AG-VERIFY']] },
  { id: 'python', name: 'Python, start to finish', end: 'PY-EXEC',
    steps: [['Find Python', 'PY-ENV'], ['Your OK, code shown', 'POL-CODEGATE'], ['Write and run', 'PY-RUN'], ['Catch the output', 'PY-OUT'], ['Catch errors', 'PY-ERR'], ['Keep what worked', 'PY-SAVE']] },
  { id: 'skills', name: 'Skills from outside', end: 'TL-OPERATE',
    steps: [['Add a skill', 'SKL-ADD'], ['Read its instructions', 'TL-SKILLMD'], ['Use it in a task', 'SKL-USE'], ['Run its scripts', 'SKL-SCRIPT']] },
  { id: 'desktop', name: 'Windows desktop control', end: null,
    steps: [['Find the window', 'DK-WINDOWS'], ['Bring it to the front', 'DK-FOCUS'], ['List its controls', 'DK-UIA'], ['Take the mouse and keyboard', 'DK-INPUT'], ['Use a control', 'DK-UIA-ACT'], ['Read it back', 'DK-READ']] },
  { id: 'site', name: 'Read a whole site', end: null,
    steps: [['Your site lists', 'SET-SITES'], ['Readers take turns', 'AG-READERS'], ['Draw the web', 'UI-WEB'], ['What changed', 'UI-CHANGES'], ['Site health', 'UI-HEALTH']] },
  { id: 'ais', name: 'Talk to the AIs', end: null,
    steps: [['Your AI sites', 'AI-SITES'], ['Talk to one', 'AI-CHAT'], ['It sees the page', 'VIS-LOOK'], ['When the reader sees nothing', 'AI-SAW'], ['Switch when one fails', 'AI-FAILOVER']] },
  { id: 'afar', name: 'From your phone', end: null,
    steps: [['Notifications', 'NOTE-SEND'], ['Commands from afar', 'RC-REMOTE'], ['Your OK', 'POL-APPROVE'], ['Each step, live', 'RC-LIVE'], ['A picture of the page', 'RC-SCREEN']] },
  { id: 'stop', name: 'Stop everything', end: null,
    steps: [['STOP', 'POL-STOP'], ['Every swarm task', 'AG-SWARM'], ['A running script', 'PY-TIMEOUT'], ['The mouse and keyboard back', 'DK-INPUT'], ['Written down', 'SK-CHAIN']] },
];

export const abilityById = (id) => ABILITIES.find((a) => a.id === id) || null;

// One ability in one environment (bd: status.js board()): each step with its piece's colour, how many are green,
// and whether the whole of it is proved.
export function abilityState(a, bd) {
  const col = (id) => (bd && bd[id] ? bd[id].color : 'GRAY');
  const steps = a.steps.map(([word, id]) => ({ word, id, color: col(id) }));
  const green = steps.filter((s) => s.color === 'GREEN').length;
  const end = a.end ? { id: a.end, color: col(a.end) } : null;
  const finished = !!end && end.color === 'GREEN' && green === steps.length;
  const stage = finished ? 'finished' : green === steps.length ? 'pieces' : green ? 'some' : 'none';
  return { id: a.id, name: a.name, steps, green, of: steps.length, end, finished, stage };
}

export const STAGE_WORDS = {
  finished: 'finished end to end',
  pieces: 'each piece works; not proved as a whole',
  some: 'some pieces work',
  none: 'no piece proved here yet',
};

export function abilityWords(s) {
  const pieces = s.green === s.of ? `all ${s.of} of its pieces work on their own here` : `${s.green} of its ${s.of} pieces work on their own here`;
  const whole = s.finished ? `and it is finished end to end (${s.end.id}, the test that runs all of it, passed here)`
    : s.end ? `but it is not finished end to end yet (${s.end.id}, the test that runs all of it, is ${s.end.color.toLowerCase()} here)`
      : 'but no single test runs all of it yet, so it is not counted as finished';
  return `${s.name}: ${pieces}, ${whole}.`;
}

// Where a piece sits in the abilities: [{ ability, name, step, of, word }] (step 0: it is the end-to-end test)
export function abilitiesOf(id) {
  const out = [];
  for (const a of ABILITIES) {
    a.steps.forEach(([word, sid], i) => { if (sid === id) out.push({ ability: a.id, name: a.name, step: i + 1, of: a.steps.length, word }); });
    if (a.end === id) out.push({ ability: a.id, name: a.name, step: 0, of: a.steps.length, word: 'the test that runs all of it' });
  }
  return out;
}

export function partOfWords(x) {
  return x.step ? `${x.name}: step ${x.step} of ${x.of}, "${x.word}"` : `${x.name}: ${x.word} (end to end)`;
}

// ---------------------------------------------------------------- the Forge prototype's candidate IDs (idea 395)
// From the Spider Forge v0.4 hand-off (your notes, Nov 13-14): its priority blocks, each placed on the piece that
// already does that job. piece: null means Spider has no piece for it, and says why (nothing is claimed for it).
export const FORGE = [
  { id: 'SP-MOUSE-001', what: 'cursor tracking: where the mouse pointer is', piece: 'DK-CURSOR' },
  { id: 'SP-MOUSE-002', what: 'a spider that moves toward the mouse pointer', piece: null, near: 'UI-CRAWL',
    why: 'Spider\'s spiders walk to what Spider is about to use (UI-CRAWL on a page), never to your mouse pointer; a desktop spider that follows the pointer is not built into Spider (the Forge prototype has one, not tested on the HP)' },
  { id: 'SP-CHROME-001', what: 'launch Chrome', piece: 'DK-OPEN', note: 'Spider itself runs inside Chrome; DK-OPEN opens a program, a file or an address on Windows' },
  { id: 'SP-CHROME-002', what: 'detect the Chrome that is running, and its profile', piece: 'DBG-WHOAMI' },
  { id: 'SP-CHROME-003', what: 'inspect the active tab, read-only', piece: 'BR-READ' },
  { id: 'SP-CHROME-004', what: 'controlled interaction, with your explicit OK', piece: 'BR-OPERATE' },
  { id: 'SP-SAFE-001', what: 'STOP', piece: 'POL-STOP' },
  { id: 'SP-SAFE-002', what: 'target identity: input goes only to the window it was meant for', piece: 'DK-FOCUS' },
  { id: 'SP-LEDGER-001', what: 'an append-only receipt of each step', piece: 'SK-CHAIN' },
];
export const forgeOf = (pieceId) => FORGE.filter((f) => f.piece === pieceId);
export const forgeById = (fid) => FORGE.find((f) => f.id === String(fid || '').toUpperCase()) || null;
export function forgeWords(f) {
  return f.piece ? `${f.id} (${f.what}) is ${f.piece}${f.note ? `: ${f.note}` : ''}.`
    : `${f.id} (${f.what}) has no piece in Spider: ${f.why}.`;
}
