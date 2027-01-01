// Plays the steps' sound in order, in the browser's audio thread, and says how much is waiting.
// The picture keeps the time. The sound is read up to 1.5% faster or slower, so that about 80 ms always wait.
class Steps extends AudioWorkletProcessor {
  constructor() {
    super();
    this.queue = []; this.at = 0; this.waiting = 0; this.playing = false; this.last = [0, 0]; this.calls = 0; this.usual = sampleRate * 0.08;
    this.port.onmessage = ({ data }) => {
      if (!data) { this.queue = []; this.at = this.waiting = 0; this.playing = false; this.usual = sampleRate * 0.08; return; }
      this.queue.push(data); this.waiting += data.length / 2;
      while (this.waiting > sampleRate * 0.2) { this.waiting -= this.queue.shift().length / 2 - this.at; this.at = 0; }
    };
  }
  // The frame `i` on from the start of the queue, or the last there is.
  value(i, c) { for (const q of this.queue) { if (i < q.length / 2) return q[i * 2 + c] / 32768; i -= q.length / 2; } return this.last[c]; }
  process(_, [out]) {
    const n = out[0].length;
    if (!this.playing && this.waiting > sampleRate * 0.06) this.playing = true;
    this.usual += (this.waiting - this.usual) * 0.01;
    const pace = 1 + Math.max(-0.015, Math.min(0.015, (this.usual / sampleRate - 0.08) * 0.2));
    for (let i = 0; i < n; ++i) {
      if (this.playing && this.waiting > 2) {
        const k = Math.floor(this.at), part = this.at - k;
        for (let c = 0; c < 2; ++c) this.last[c] = this.value(k, c) * (1 - part) + this.value(k + 1, c) * part;
        this.at += pace; this.waiting -= pace;
        while (this.queue.length && this.at >= this.queue[0].length / 2) this.at -= this.queue.shift().length / 2;
      } else { this.playing = false; this.last[0] *= 0.995; this.last[1] *= 0.995; }      // ran dry: fade, don't click
      out[0][i] = this.last[0];
      if (out[1]) out[1][i] = this.last[1];
    }
    if (!(++this.calls & 15)) this.port.postMessage(this.waiting / sampleRate);
    return true;
  }
}
registerProcessor("steps", Steps);
