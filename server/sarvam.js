// The Sarvam calls this app makes. Shapes from docs.sarvam.ai, checked 24 Dec 2026.
import WebSocket from 'ws';

const MAX_RECONNECTS = 2;
const MAX_WAITING = 100; // microphone chunks held while connecting, about 10 s
const END_MS = 1500; // how long to wait for the last words after the microphone stops
const MAX_POLLS = 25;
const DONE = ['completed', 'partially_completed'];
const VOICE = 'simran_hi_assistant';

export class SarvamError extends Error {
  constructor(what, status) {
    super(`Sarvam ${what} failed${status ? ` (${status})` : ''}`);
    this.status = status;
  }
}

const tokensIn = (usage) => (usage?.prompt_tokens ?? usage?.input_tokens ?? 0) + (usage?.completion_tokens ?? usage?.output_tokens ?? 0);

/** `count` is told the tokens of each finished call. An answer cut short by a newer one never says how many it used. */
export function createSarvam({ key, base = 'https://api.sarvam.ai', pollMs = 1000, count = () => {} }) {
  async function call(what, path, { json, form, signal } = {}) {
    const res = await fetch(base + path, {
      method: json || form ? 'POST' : 'GET',
      headers: { 'api-subscription-key': key, ...(json && { 'content-type': 'application/json' }) },
      body: json ? JSON.stringify(json) : form,
      signal,
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new SarvamError(what, res.status);
    }
    return res;
  }

  return {
    /** The same calls, counted for one visitor. */
    countedBy: (count) => createSarvam({ key, base, pollMs, count }),

    /** Sarvam 105B: yields the answer in pieces. Used for readings and email drafts. */
    async *write(messages, { maxTokens = 1000, temperature = 0 } = {}, signal) {
      const res = await call('chat', '/v2/chat/completions', {
        json: { model: 'sarvam-105b-conversations', messages, stream: true, stream_options: { include_usage: true }, max_tokens: maxTokens, temperature },
        signal,
      });
      const decoder = new TextDecoder();
      let buffer = '';
      for await (const chunk of res.body) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (data === '[DONE]') return;
          const { choices, usage } = JSON.parse(data);
          if (usage) count(tokensIn(usage));
          const choice = choices?.[0];
          if (choice?.delta?.content) yield choice.delta.content;
          if (choice?.finish_reason === 'length') throw new SarvamError('chat, cut off for length,');
        }
      }
    },

    /** Gemma 4: answers a question about a picture. */
    async see(messages, signal) {
      const res = await call('picture reading', '/v2/chat/completions', {
        json: { model: 'gemma4', messages, max_tokens: 4000, temperature: 0 },
        signal,
      });
      const { choices, usage } = await res.json();
      count(tokensIn(usage));
      return choices?.[0]?.message?.content ?? '';
    },

    /** Sarvam Vision: all the print on a page, in reading order. */
    async parse(jpeg, signal) {
      const form = new FormData();
      form.append('file', new Blob([jpeg], { type: 'image/jpeg' }), 'form.jpg');
      form.append('output_format', 'json');
      const { job_id: job } = await (await call('form reading', '/doc-ai/v1/job/parse', { form, signal })).json();
      const path = `/doc-ai/v1/job/${encodeURIComponent(job)}`;
      for (let i = 0; i < MAX_POLLS; i++) {
        const { status } = await (await call('form reading', `${path}/status`, { signal })).json();
        if (DONE.includes(status)) {
          const { documents = [] } = await (await call('form reading', `${path}/results`, { signal })).json();
          return documents.flatMap((d) => d.pages ?? []).flatMap((p) => p.blocks ?? []).map((b) => b.text).join('\n');
        }
        if (status === 'failed' || status === 'rejected') break;
        await new Promise((r) => setTimeout(r, pollMs));
      }
      throw new SarvamError('form reading');
    },

    /** Clef: a probability for each yes or no question about a picture. */
    async decide(state, questions, images, signal) {
      const res = await call('doubt check', '/v2/systemone', { json: { model: 'clef', state, questions, images }, signal });
      const { answers, usage } = await res.json();
      count(tokensIn(usage));
      return Object.fromEntries(Object.entries(answers).map(([id, a]) => [id, a.noul]));
    },

    /** Bulbul v4 Flash: resolves once sound starts, then yields 24 kHz 16-bit mono. */
    async speak(text, language, signal) {
      const res = await call('voice', '/text-to-speech/stream', {
        json: { text, language_code: language, model: 'bulbul:v4-flash', speaker: VOICE, output_audio_codec: 'linear16', speech_sample_rate: 24000, enable_preprocessing: true },
        signal,
      });
      return wholeSamples(res.body);
    },

    /** Saaras realtime: words as the person says them. */
    listen({ language, onPartial, onFinal, onError }) {
      const query = new URLSearchParams({
        language_code: language === 'od-IN' ? 'or-IN' : language, // Odia's code here only
        model: 'saaras:v4',
        stream_type: 'fast',
        mode: 'codemix', // finals only: English in Latin script, spoken numbers as digits
        encoding: 'linear16',
        sample_rate: '16000',
        silence_duration_ms: '500',
      });
      const url = `${base.replace(/^http/, 'ws')}/speech-to-text-realtime/ws?${query}`;
      let ws;
      let waiting = [];
      let reconnects = 0;
      let done = false;
      let ended; // resolves end()

      const finish = () => { done = true; waiting = []; ws.close(); ended?.(); };
      const giveUp = (code) => { if (!done) { finish(); onError(new SarvamError('speech recognition', code)); } };
      const connect = () => {
        ws = new WebSocket(url, { headers: { 'api-subscription-key': key }, handshakeTimeout: 5000 });
        ws.on('unexpected-response', (_req, res) => giveUp(res.statusCode));
        ws.on('open', () => {
          for (const chunk of waiting) ws.send(chunk);
          waiting = [];
        });
        ws.on('message', (data) => {
          if (done) return;
          const m = JSON.parse(data);
          if (m.event === 'transcript.partial') onPartial(m.text);
          else if (m.event === 'transcript.final') onFinal(m.text);
          else if (m.event === 'session.end') finish();
          else if (m.event === 'error' && m.is_fatal) giveUp(m.status_code ?? m.code);
        });
        ws.on('error', () => {}); // 'close' always follows and decides what to do
        ws.on('close', (code) => {
          if (done) return;
          if (ended) finish();
          else if (reconnects++ < MAX_RECONNECTS) setTimeout(() => { if (!done) connect(); }, 200 * reconnects);
          else giveUp(code);
        });
      };
      connect();

      return {
        send(chunk) {
          if (done) return;
          if (ws.readyState === WebSocket.OPEN) return ws.send(chunk);
          waiting.push(chunk);
          if (waiting.length > MAX_WAITING) waiting.shift();
        },
        /** Stops listening once the last words have come back, or after a short wait. */
        end() {
          if (done || ws.readyState !== WebSocket.OPEN) return finish();
          return new Promise((resolve) => {
            ended = resolve;
            ws.send(JSON.stringify({ event: 'end' }));
            setTimeout(() => { if (!done) finish(); }, END_MS).unref();
          });
        },
        close: finish,
      };
    },
  };
}

async function* wholeSamples(body) {
  let half = Buffer.alloc(0);
  for await (const chunk of body) {
    const all = Buffer.concat([half, chunk]);
    const even = all.length - (all.length % 2);
    half = all.subarray(even);
    if (even) yield all.subarray(0, even);
  }
}
