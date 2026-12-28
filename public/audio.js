// Microphone in, voices out, on one audio context.
import { Resampler, toFloat, toInt16 } from './pcm.js';

export const MIC_RATE = 16000;
export const VOICE_RATE = 24000;

/** Call this straight from a click, or the browser will refuse to make sound. */
export async function openSound() {
  // Without this, iPhones can send the voice to the earpiece once the microphone opens.
  if (navigator.audioSession) navigator.audioSession.type = 'play-and-record';
  const context = new AudioContext({ latencyHint: 'interactive' });
  const running = context.resume();
  await context.audioWorklet.addModule('worklets.js');

  const speaker = new AudioWorkletNode(context, 'speaker', { numberOfInputs: 0, outputChannelCount: [1] });
  speaker.connect(context.destination);
  let batch = 0; // goes up on every stop, so late news about old sound is ignored
  let queued = 0;
  let resampler;
  let resampledTag;
  let resampledRate;

  const sound = {
    context,
    onStart: null, // (tag) this line is now audible
    onEmpty: null, // nothing left to play
    get busy() { return queued > 0; },
    /** How long after the last sample the room is still ringing, in ms. Bluetooth is the slowest. */
    get tail() { return 200 + 1000 * Math.min(1, context.outputLatency || 0); },

    /** Queues 16-bit samples. Chunks with the same tag join without a gap. */
    play(tag, samples, rate = VOICE_RATE) {
      if (tag !== resampledTag || rate !== resampledRate) resampler = new Resampler(rate, context.sampleRate);
      resampledTag = tag;
      resampledRate = rate;
      const ready = resampler.push(toFloat(samples));
      if (!ready.length) return;
      queued++;
      speaker.port.postMessage({ tag, batch, samples: ready }, [ready.buffer]);
    },

    stop() {
      batch++;
      queued = 0;
      resampledTag = undefined;
      speaker.port.postMessage({ stop: true });
    },

    /** Resolves to a function that switches the microphone off. Rejects if it is refused. */
    async openMic(onChunk, onLost) {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      const source = context.createMediaStreamSource(stream);
      const mic = new AudioWorkletNode(context, 'mic', { numberOfOutputs: 0 });
      const down = new Resampler(context.sampleRate, MIC_RATE);
      mic.port.onmessage = ({ data }) => onChunk(toInt16(down.push(data)));
      source.connect(mic);
      stream.getAudioTracks()[0].onended = onLost; // unplugged, or no longer allowed. track.stop() does not call this
      return () => {
        mic.port.onmessage = null;
        source.disconnect();
        for (const track of stream.getTracks()) track.stop();
      };
    },
  };

  speaker.port.onmessage = ({ data }) => {
    if (data.batch !== batch) return;
    if (data.started) sound.onStart?.(data.tag);
    else if (--queued === 0) sound.onEmpty?.();
  };
  await running;
  return sound;
}
