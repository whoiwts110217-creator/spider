// timer-worker.js -- keeps Spider's waits on time even when its window is hidden.
onmessage = (e) => { const [id, ms] = e.data; setTimeout(() => postMessage(id), ms); };
