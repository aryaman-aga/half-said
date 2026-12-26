// Calls each Sarvam model with your real key, times it, and checks the answers this app depends on.
// Run: npm run check. About 15 requests, so it uses a little credit.
import { readFileSync } from 'node:fs';
import { apply, emptyDesk, setForm } from '../server/desk.js';
import { doubts, draftPrompt, namingPrompt, parseNames, readingPrompt } from '../server/prompts.js';
import { createSarvam } from '../server/sarvam.js';
import { Resampler, toFloat, toInt16 } from '../public/pcm.js';

const HELP = {
  401: 'The key was not accepted. Check SARVAM_API_KEY in .env.',
  402: 'The key works but the account has no credit left.',
  403: 'The key was not accepted. Check SARVAM_API_KEY in .env.',
  429: 'Too many requests. Wait a minute, then try again.',
};
const LIMIT = 45_000;
const sarvam = createSarvam({ key: process.env.SARVAM_API_KEY, base: process.env.SARVAM_BASE || undefined });
const picture = (name) => readFileSync(new URL(`../test/form-${name}.jpg`, import.meta.url));
let failed = false;

async function step(name, work) {
  const start = performance.now();
  const since = () => Math.round(performance.now() - start);
  try {
    const { ms = since(), note, isWrong } = await work(since, AbortSignal.timeout(LIMIT));
    failed ||= Boolean(isWrong);
    console.log(`${isWrong ? 'WRONG' : 'ok   '} ${name.padEnd(36)} ${String(ms).padStart(6)} ms   ${note}`);
    return ms;
  } catch (e) {
    failed = true;
    console.log(`FAIL  ${name.padEnd(36)} ${HELP[e.status] ?? e.message}`);
    return NaN;
  }
}

// The blanks of public/sample-form.svg, in order, with a word each name must have and the kind it must be.
const FORM = [
  ['box', /student|name/i, 'name'], ['box', /class/i, 'text'], ['box', /father/i, 'name'], ['box', /mother/i, 'name'],
  ['comb', /birth/i, 'date', 8], ['comb', /phone/i, 'number', 10], ['comb', /aadha/i, 'id', 12], ['box', /address/i, 'text'],
  ['tick', /veg/i, 'tick'], ['tick', /non/i, 'tick'], ['line', /illness|medic/i, 'text'], ['line', /emergency|contact/i, 'name'],
  ['line', /phone/i, 'number'], ['line', /date/i, 'date'], ['line', /sign/i, 'sign'], ['box', /office/i, 'office'],
];
const blanks = FORM.map(([type, , , cells], i) => ({ n: i + 1, type, cells }));
let fields = FORM.map(([, , kind], i) => ({ n: i + 1, label: `Blank ${i + 1}`, kind, letters: 'Latin', required: false }));

let text = '';
await step('Sarvam Vision reads the print', async (_, signal) => {
  text = await sarvam.parse(picture('plain'), signal);
  return { note: text.slice(0, 60).replace(/\s+/g, ' '), isWrong: !/picnic|anandpur|student/i.test(text) };
});
await step('Gemma names 16 blanks', async (_, signal) => {
  const image = `data:image/jpeg;base64,${picture('marked').toString('base64')}`;
  fields = parseNames(await sarvam.see(namingPrompt({ text, blanks, image, language: 'hi-IN' }), signal), blanks);
  const wrong = fields.filter((f, i) => !FORM[i][1].test(f.label) || f.kind !== FORM[i][2]);
  return { note: `${16 - wrong.length} of 16 right${wrong.length ? `. Not: ${wrong.map((f) => `${f.n} "${f.label}" (${f.kind})`).join(', ')}` : ''}`, isWrong: wrong.length > 2 };
});
await step('Clef doubts a wrong name', async (_, signal) => {
  const image = `data:image/jpeg;base64,${picture('marked').toString('base64')}`;
  const sure = await sarvam.decide('A paper form. Every place to fill has a red number.', doubts([{ n: 1, label: 'Name of student' }, { n: 8, label: 'Blood group' }]), [image], signal);
  return { note: `right name ${sure.b1?.toFixed(2)}, wrong name ${sure.b8?.toFixed(2)} (doubted under 0.60)`, isWrong: !(sure.b1 > sure.b8) };
});

const today = '2026-12-24'; // a Thursday
const read = (words, desk, wanted, unwanted, { before = '', last = '' } = {}) => async (since, signal) => {
  let answer = '';
  let first;
  for await (const piece of sarvam.write(readingPrompt({ desk, before, words, last, asked: '', today }), {}, signal)) {
    answer += piece;
    if (answer.includes('\n')) first ??= since();
  }
  const missing = wanted.filter((line) => !line.test(answer));
  return { ms: since(), note: `first line after ${first ?? since()} ms. ${answer.trim().replace(/\n/g, ' ; ')}`, isWrong: missing.length > 0 || unwanted?.test(answer) };
};
const formDesk = setForm(emptyDesk(), fields);
const [veg, nonVeg] = [/: ?veg/i, /non/i].map((name) => fields.find((f) => name.test(f.label))?.n);
const vegDesk = apply(formDesk, [{ id: 'form', blank: String(veg), value: 'yes' }]);
const picnicDesk = apply(emptyDesk(), [['mail1', 'to', 'Ravi sir'], ['mail1', 'about', 'main kal nahi aaungi'], ['event1', 'what', 'Picnic'], ['event1', 'when', '2026-12-25']].map(([id, blank, value]) => ({ id, blank, value })));
const times = [
  await step('105B: form, email and date', read("Aarav Sharma, class five, nahi, six. Yeh form Ravi sir ko email kar do, no wait, Priya ma'am ko. Aur Friday ko picnic calendar mein daal do.", formDesk, [/form\.1\]=.*Aarav/m, /form\.2\]=.*(?:6|six)/im, /^mail1\.to=.*Priya/m, /^mail1\.attach=form/m, /^event1\.when=friday/im], /\.to=.*Ravi/)),
  await step("105B: mother's name, not father's", read('Mummy ka naam Sunita Sharma, koi bimari nahi.', formDesk, [/form\.4\]=.*Sunita/m], /form\.3\]=|^mail|^event/m)),
  await step('105B: veg, then non veg', read('nahi, non veg khata hai.', vegDesk, [new RegExp(`form\\.${nonVeg}\\]=yes`, 'm')], new RegExp(`form\\.${veg}\\]=yes`, 'm'), { before: 'veg khata hai.', last: `Food: Non-vegetarian [form.${nonVeg}]=yes` })),
  await step('105B: a plain email, no form', read("Ravi sir ko email kar do ki main kal nahi aa paungi, no wait, Priya ma'am ko.", emptyDesk(), [/^mail1\.to=.*Priya/m], /attach|=.*Ravi|^event|^drop/m)),
  await step('105B: a new day after a pause', read('Picnic Friday ko nahi, agle Monday ko hai.', picnicDesk, [/^event1\.when=next monday/im], /^event2|^drop|^mail/m)),
  await step('105B: cancels an email', read('Email rehne do.', picnicDesk, [/^drop mail1/m], /event/)),
  await step('105B: leaves a shopping list alone', read('Grocery list banao, do litre doodh, nahi, teen, aur paanch kilo atta.', emptyDesk(), [], /=/)),
  await step('105B: leaves a note alone', read('Ek note likho ki um plumber ko subah, nahi, shaam ko bulana hai, matlab pipe leak ho raha hai.', emptyDesk(), [], /=/)),
];
await step('105B: writes an email', async (since, signal) => {
  let first;
  let letter = '';
  for await (const piece of sarvam.write(draftPrompt({ about: 'I cannot come tomorrow', attach: false }), { temperature: 0.3 }, signal)) { first ??= since(); letter += piece; }
  return { note: `first words after ${first} ms. ${letter.replace(/\s+/g, ' ').slice(0, 90)}`, isWrong: !/^Subject:/i.test(letter.trim()) || !letter.includes('{name}') || !letter.includes('{me}') };
});

let speech = new Int16Array(0);
await step('Bulbul asks a question', async (since, signal) => {
  const chunks = [];
  let ms;
  for await (const chunk of await sarvam.speak('Email Ravi about the school fees tomorrow.', 'en-IN', signal)) { ms ??= since(); chunks.push(chunk); }
  const all = Buffer.concat(chunks);
  speech = new Int16Array(all.buffer.slice(all.byteOffset, all.byteOffset + all.length));
  return { ms, note: `first sound. ${(speech.length / 24000).toFixed(1)} s in all` };
});
await step('Saaras hears it back', async (since) => {
  if (!speech.length) throw new Error('Skipped: there was no sound to test with.');
  const mic = toInt16(new Resampler(24000, 16000).push(toFloat(speech)));
  let first;
  let ear;
  try {
    const heard = await new Promise((resolve, reject) => {
      ear = sarvam.listen({ language: 'en-IN', onPartial: () => { first ??= since(); }, onFinal: resolve, onError: reject });
      setTimeout(() => reject(new Error('No text came back in 20 seconds.')), 20_000).unref();
      (async () => { // at speaking speed, then silence, as a real microphone would send it
        for (let i = 0; i < mic.length + 16000 * 4; i += 1600) {
          const block = new Int16Array(1600);
          block.set(mic.subarray(i, i + 1600));
          ear.send(Buffer.from(block.buffer));
          await new Promise((r) => setTimeout(r, 100));
        }
      })();
    });
    return { note: `first words after ${first} ms of a ${Math.round(mic.length / 16)} ms sentence. "${heard}"`, isWrong: !first || first > mic.length / 16 };
  } finally { ear?.close(); }
});

const slowest = Math.max(...times);
console.log(Number.isNaN(slowest) ? '\nA reading failed, so its speed is unknown.'
  : slowest < 2000 ? `\nThe slowest reading took ${slowest} ms. That is fast enough to write while someone talks.`
    : `\nThe slowest reading took ${slowest} ms. Over 2000 feels late, and over 3000 the app should read only at pauses.`);
process.exit(failed ? 1 : 0);
