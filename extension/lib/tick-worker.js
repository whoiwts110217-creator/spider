// Spider 6.5.1: a once-a-second tick for the panel's light ("Waiting for you · 42 s") and its "still here" beat to
// SPHERE. A timer in a worker keeps time when the panel's window is hidden or minimised: Chrome slows a hidden
// page's own timers, down to once a minute after five minutes, and SPHERE would then say "Unknown" though the
// panel is there. It only ticks; it reads nothing and sends nothing anywhere but to the panel that started it.
let timer = 0;
onmessage = (e) => {
  clearInterval(timer);
  timer = e.data === 'start' ? setInterval(() => postMessage('tick'), 1000) : 0;
};
