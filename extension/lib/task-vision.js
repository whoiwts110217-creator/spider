// Task-scoped browser vision. Keep one small JPEG locally, never upload automatically.
export class TaskVision {
  constructor({send, listen, unlisten, clock = () => Date.now(), minInterval = 250}) {
    this.send = send; this.listen = listen; this.unlisten = unlisten;
    this.clock = clock; this.minInterval = minInterval;
    this.tabId = null; this.latest = null; this.lastAt = -Infinity;
    this.frames = 0; this.dropped = 0; this.active = false;
    this.handler = (source, method, params) => {
      if (source.tabId !== this.tabId || method !== 'Page.screencastFrame') return;
      // Always acknowledge, including dropped frames: CDP otherwise backs up.
      const tab = source.tabId;
      Promise.resolve().then(() => this.send(tab, 'Page.screencastFrameAck', {sessionId: params.sessionId})).catch(() => {});
      if (!this.active) return;
      const now = this.clock();
      if (now - this.lastAt < this.minInterval || typeof params.data !== 'string' || params.data.length > 512000) { this.dropped++; return; }
      this.lastAt = now; this.frames++;
      this.latest = {data: params.data, at: now, width: params.metadata?.deviceWidth, height: params.metadata?.deviceHeight};
    };
  }
  async start(tabId) {
    await this.stop();
    this.tabId = tabId; this.lastAt = -Infinity;
    this.frames = 0; this.dropped = 0; this.active = true;
    this.listen(this.handler);
    try {
      await this.send(tabId, 'Page.startScreencast', {format:'jpeg', quality:35, maxWidth:480, maxHeight:320, everyNthFrame:12});
    } catch (e) { await this.stop(); throw e; }
  }
  async stop() {
    const tab = this.tabId;
    this.active = false; this.latest = null; this.tabId = null;
    if (tab == null) return;
    this.unlisten(this.handler);
    try { await this.send(tab, 'Page.stopScreencast', {}); } catch (_) {}
  }
  status() {
    return {active:this.active, frames:this.frames, dropped:this.dropped,
      ageMs:this.latest ? Math.max(0,this.clock()-this.latest.at) : null};
  }
}
