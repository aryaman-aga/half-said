// Runs on the browser's audio thread, so it stays small: it only collects and plays samples.

/** Sends microphone sound to the page in blocks of about 100 ms. */
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(Math.round(sampleRate / 10));
    this.filled = 0;
  }

  process([[channel]]) {
    for (let i = 0; channel && i < channel.length;) {
      const n = Math.min(channel.length - i, this.block.length - this.filled);
      this.block.set(channel.subarray(i, i + n), this.filled);
      this.filled += n;
      i += n;
      if (this.filled === this.block.length) {
        this.port.postMessage(this.block.slice());
        this.filled = 0;
      }
    }
    return true;
  }
}

/** Plays queued blocks back to back, and says when each tag becomes audible and each block ends. */
class Speaker extends AudioWorkletProcessor {
  constructor() {
    super();
    this.clear();
    this.port.onmessage = ({ data }) => (data.stop ? this.clear() : this.queue.push(data));
  }

  clear() {
    this.queue = [];
    this.at = 0;
    this.tag = undefined;
  }

  process(_inputs, [[out]]) {
    for (let i = 0; i < out.length && this.queue.length;) {
      const { tag, batch, samples } = this.queue[0];
      if (tag !== this.tag) {
        this.tag = tag;
        this.port.postMessage({ batch, started: true, tag });
      }
      const n = Math.min(out.length - i, samples.length - this.at);
      out.set(samples.subarray(this.at, this.at + n), i);
      this.at += n;
      i += n;
      if (this.at === samples.length) {
        this.queue.shift();
        this.at = 0;
        this.port.postMessage({ batch });
      }
    }
    return true;
  }
}

registerProcessor('mic', Mic);
registerProcessor('speaker', Speaker);
