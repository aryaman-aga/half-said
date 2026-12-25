// Sound maths. Pure functions, so they can be tested without a browser.

const ZEROS = 8; // filter length: more is cleaner and slower
const DETAIL = 256; // table entries per input sample

/** Streaming sample-rate change with a windowed-sinc filter. Blocks can be any size. */
export class Resampler {
  constructor(from, to) {
    this.step = from / to;
    const cutoff = Math.min(1, to / from) * (to < from ? 0.92 : 1); // leave room for the filter's slope
    this.reach = ZEROS / cutoff;
    this.table = Float32Array.from({ length: Math.ceil(this.reach * DETAIL) + 2 }, (_, i) => {
      const distance = i / DETAIL;
      if (distance >= this.reach) return 0;
      const x = Math.PI * distance * cutoff;
      return cutoff * (x === 0 ? 1 : Math.sin(x) / x) * (0.5 + 0.5 * Math.cos((Math.PI * distance) / this.reach));
    });
    this.input = new Float32Array(Math.ceil(this.reach)); // silence before the first sample
    this.at = this.input.length;
  }

  push(samples) {
    const input = new Float32Array(this.input.length + samples.length);
    input.set(this.input);
    input.set(samples, this.input.length);
    const out = new Float32Array(Math.max(0, Math.ceil((input.length - this.reach - this.at) / this.step)));
    for (let n = 0; n < out.length; n++, this.at += this.step) {
      let sum = 0;
      for (let i = Math.ceil(this.at - this.reach); i <= this.at + this.reach; i++) {
        sum += (input[i] ?? 0) * this.table[Math.round(Math.abs(this.at - i) * DETAIL)];
      }
      out[n] = sum;
    }
    const used = Math.min(input.length, Math.max(0, Math.floor(this.at - this.reach)));
    this.input = input.slice(used);
    this.at -= used;
    return out;
  }
}

export const toInt16 = (samples) => Int16Array.from(samples, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32768) || 0)));
export const toFloat = (samples) => Float32Array.from(samples, (v) => v / 32768);

/** The part of a recording between two times in seconds, or null when there is nothing to hear. */
export function cut(chunks, rate, clip, room = 0.2) {
  if (!clip || clip.to <= clip.from) return null;
  const from = Math.max(0, Math.round((clip.from - room) * rate));
  const to = Math.round((clip.to + room) * rate);
  const parts = [];
  let start = 0;
  for (const chunk of chunks) {
    parts.push(...chunk.subarray(Math.max(0, from - start), Math.max(0, to - start)));
    start += chunk.length;
  }
  return parts.length ? Int16Array.from(parts) : null;
}
