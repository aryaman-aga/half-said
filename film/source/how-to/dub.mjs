// Speaks every narrator line in every language (Bulbul). Lines already made are kept.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
const L = JSON.parse(readFileSync('langs.json')); const jobs = [];
for (const [lg, d] of Object.entries(L)) { mkdirSync(`v-${lg}`, { recursive: true }); for (const [k, t] of Object.entries(d.say)) if (!existsSync(`v-${lg}/${k}.raw`) && !existsSync(`v-${lg}/${k}.wav`)) jobs.push([lg, k, d, t.join(' ')]); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
await Promise.all(Array.from({ length: 5 }, async () => { for (let j; (j = jobs.shift());) { const [lg, k, d, text] = j; for (let n = 0; n < 6; n++) {
  const r = await fetch('https://api.sarvam.ai/text-to-speech/stream', { method: 'POST', headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ text, language_code: d.code, model: 'bulbul:v4-flash', speaker: d.voice, output_audio_codec: 'linear16', speech_sample_rate: 24000, enable_preprocessing: true }) });
  if (r.ok) { writeFileSync(`v-${lg}/${k}.raw`, Buffer.from(await r.arrayBuffer())); break; } if (r.status !== 429) { console.log(lg, k, r.status, (await r.text()).slice(0, 160)); break; } await wait(3000 * (n + 1)); } } }));
