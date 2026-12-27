// again.js -- 6.6.1: ask the Spider panel to prove some pieces or checks again (MILLENNIUM's drawer and the
// Proof page). The panel answers at once with an "ack": busy, or its plan card is up (you press Run there).
// Nothing runs without that press; no answer means no panel is open.
import { emit, listen } from './records.js';

export const AGAIN_WORDS = {
  asking: 'Asking the Spider panel…',
  busy: 'Spider is busy with a task or a test: press this again when it finishes.',
  ok: 'Its plan is in the Spider panel: press Run there. The colours here follow the run.',
  none: 'No Spider panel answered: open it (click the Spider icon), then press this again.',
};

// msg: { blocks: [...] } or { checks: [...] }, and an optional label for the plan card. Resolves 'ok', 'busy' or 'none'.
export function askAgain(msg, wait = 1500) {
  return new Promise((resolve) => {
    let done = false, timer = 0;
    const finish = (how) => { if (done) return; done = true; clearTimeout(timer); stop(); resolve(how); };
    const stop = listen((m) => { if (m && m.type === 'ack' && m.cmd === 'selftest') finish(m.busy ? 'busy' : 'ok'); });
    timer = setTimeout(() => finish('none'), wait);
    emit('cmd', Object.assign({ cmd: 'selftest' }, msg));
  });
}
