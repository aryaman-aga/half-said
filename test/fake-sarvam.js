// A stand-in for api.sarvam.ai, built from the message shapes in docs.sarvam.ai (Dec 2026).
// Tests use it, and `npm run fake` runs it alone so the app works without a key or credits.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const part = (text, name) => text.match(new RegExp(`${name}:?\\n([\\s\\S]*?)(?:\\n\\n[A-Z ]+:?\\n|$)`))?.[1] ?? '';

/** Crude keyword reader: enough to make every path reachable by typing Hinglish or English. */
export function simpleReader(prompt) {
  const said = part(prompt, 'NEW WORDS');
  const desk = part(prompt, 'DESK');
  const out = [];
  const last = (re) => [...said.matchAll(re)].at(-1)?.[1]?.trim();
  const NAME = "([A-Z][a-z]+(?: (?:sir|ma'am|ji|[A-Z][a-z]+))?)";
  const mail = desk.match(/^(mail\d+)\./m)?.[1] ?? 'mail1';
  const event = desk.match(/^(event\d+)\./m)?.[1] ?? 'event1';
  const mailing = /e?mail/i.test(said) || /^mail\d+\./m.test(desk);
  const to = last(new RegExp(`(?:[Ee]?mail (?:to )?|no wait,? |sorry,? )${NAME}`, 'g')) ?? last(new RegExp(`${NAME} ko e?mail`, 'g'));
  const instead = last(new RegExp(`(?:no wait|nahi|sorry),? ${NAME} ko`, 'g'));
  if (mailing && (instead ?? to)) out.push(`${mail}.to=${instead ?? to}`); // the last name wins, as the real model is asked to do
  const about = last(/(?:about|saying|that|ki) ([^.]+?)(?=,? (?:and|aur) |\.|, no wait|$)/g);
  if (mailing && about) out.push(`${mail}.about=${about.replace(/[\s,]+$/, '')}`);
  if (mailing && /form/i.test(said) && desk.includes('form.')) out.push(`${mail}.attach=form`);
  const day = last(/\b((?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day)\b/g);
  const what = last(/(picnic|meeting|party|exam|appointment)/gi);
  if (day && what) out.push(`${event}.what=${what[0].toUpperCase()}${what.slice(1)}`, `${event}.when=${day.toLowerCase()}`);
  const note = desk.match(/^(note\d+)\./m)?.[1] ?? 'note1';
  const COUNT = { ek: 1, do: 2, teen: 3, chaar: 4, paanch: 5, one: 1, two: 2, three: 3, four: 4, five: 5 };
  const count = (word) => COUNT[word.toLowerCase()] ?? word;
  const isList = desk.includes(`${note}.as=list`);
  if (isList || /list|kharidna|saman/i.test(said)) {
    let n = Number(desk.match(new RegExp(`Next new line: ${note}\\.(\\d+)`))?.[1] ?? 1);
    if (!isList) out.push(`${note}.as=list`, `${note}.title=${/grocery|doodh|atta/i.test(said) ? 'Groceries' : 'List'}`);
    for (const [, amount, unit, thing, again] of said.matchAll(/(\w+) (litre|kilo|packet|dozen) (\w+)(?:,? (?:nahi|no wait|sorry),? (\w+))?/gi)) out.push(`${note}.${n++}=${count(again ?? amount)} ${unit} ${thing}`);
  }
  const jotted = last(/note (?:kar lo|down|likho),? (?:ki |that )?([^.]+)/gi);
  if (jotted) {
    const tidy = jotted.replace(/^um |,? (?:um|matlab|uh),?/gi, '').replace(/\S+,? (?:nahi|no wait|sorry),? /gi, '').trim();
    out.push(`${note}.as=note`, `${note}.title=Note`, `${note}.1=${tidy.slice(0, 1).toUpperCase()}${tidy.slice(1)}.`);
  }
  if (/rehne do|forget the email/i.test(said) && desk.includes(`${mail}.`)) out.push(`drop ${mail}`);
  for (const [, label, n] of desk.matchAll(/^(.+?) \[form\.(\d+)\]/gm)) {
    const word = { father: 'papa|father', mother: 'mummy|mother', class: 'class', phone: 'phone|number', aadhaar: 'aadhaar', address: 'address|pata' }[label.toLowerCase().match(/father|mother|class|phone|aadhaar|address/)?.[0]];
    const NUMBERS = { five: 5, six: 6, seven: 7, eight: 8 };
    let answer;
    if (word === 'class') answer = last(/class (?:\w+,? (?:nahi|no wait|sorry),? )?(\d+|five|six|seven|eight)/gi);
    else if (/phone|aadhaar/.test(word ?? '')) answer = last(new RegExp(`(?:${word})\\D*?(NUM\\d+)`, 'gi'));
    else if (word) answer = last(new RegExp(`(?:${word})(?: ka| ki|'s)?(?: naam| name)?(?: is)? ${NAME}`, 'gi'));
    else if (/name.*student|^name/i.test(label)) answer = last(new RegExp(`^${NAME}`, 'g')) ?? last(new RegExp(`(?:naam|name is|for) ${NAME}`, 'g'));
    if (answer) out.push(`form.${n}=${NUMBERS[answer.toLowerCase()] ?? answer}`);
  }
  return out.join('\n') || 'none';
}

const simpleDraft = (prompt) => {
  const about = prompt.match(/WHAT TO SAY:?\n(.*)/)?.[1] ?? '';
  return `Subject: ${about.slice(0, 50) || 'The form'}\n\nDear {name},\n\nI am writing about ${about || 'the attached form'}. Please let me know if you need anything else from my side.\n\nRegards,\n{me}`;
};

/** Knows the words of the examples on the letter page, and little else. */
export function simpleFill(prompt, system) {
  const has = (...words) => words.some((word) => prompt.toLowerCase().includes(word));
  const out = [];
  const add = (isSaid, line) => { if (isSaid) out.push(line); };
  const NUMBERS = { five: 5, पाँच: 5, six: 6, छह: 6, seven: 7, सात: 7 };
  if (system.includes('Dear Teacher')) {
    add(has('बेटा', 'beta', 'son'), 'rel | son');
    add(has('आरव', 'aarav'), 'who | आरव | Aarav');
    const number = [...prompt.matchAll(/five|six|seven|पाँच|छह|सात/gi)].at(-1)?.[0].toLowerCase();
    add(number, `class | ${NUMBERS[number]} | ${NUMBERS[number]}`);
    add(has('कल', 'kal'), has('परसों', 'parso') ? 'days | tomorrow, day after tomorrow' : 'days | tomorrow');
    add(has('बुखार', 'bukhar', 'fever'), 'why | उसे बुखार है | he has a fever');
  } else if (system.includes('report')) {
    add(has('वर्मा से', 'verma se'), 'doc | डॉक्टर वर्मा | Dr Verma');
    add(has('blood'), 'what | खून की जाँच | blood test');
    add(has('मम्मी', 'mummy'), 'rel | mother');
    add(has('सुनीता', 'sunita'), 'who | सुनीता शर्मा | Sunita Sharma');
    add(has('सोमवार', 'monday'), 'when | last monday');
    add(has('insurance'), 'why | इंश्योरेंस | for insurance');
  } else {
    add(has('राहुल', 'rahul'), 'who | राहुल | Rahul');
    add(has('gift'), 'msg | मैं आ नहीं पाऊँगी, पर गिफ्ट भेज दिया है | I cannot come, but I have sent a gift');
    add(has('मीरा'), 'me | मीरा | Meera');
  }
  add(has('meera sharma'), 'me | मीरा शर्मा | Meera Sharma');
  return out.join('\n') || 'none';
}

export async function startFake(options = {}) {
  const fake = {
    read: simpleReader, // (prompt) to lines
    draft: simpleDraft,
    fill: simpleFill,
    names: (prompt) => [...prompt.matchAll(/^(\d+): /gm)].map(([, n]) => `${n} | Blank ${n} | text | Latin | no | What goes in blank ${n}?`).join('\n'),
    letter: () => 'from | Tarang Health Cover\nabout | claim for Meera Sharma\nwants | Discharge summary aur cancelled cheque bhejiye.\nshort | Send the discharge summary and a cancelled cheque.\nreference | THC/26/40817\nemail | claims@taranghealth.example\nwritten | 21 December 2026\ndeadline | Please send them by 8 January 2027.\nlanguage | English',
    noul: () => 0.95,
    text: 'SCHOOL TRIP CONSENT FORM',
    polls: 1, // status checks before a form is ready
    delay: { read: 0, draft: 0, names: 0, judge: 0, speak: 0 },
    fail: {}, // e.g. { read: 503 }. A list fails that many times in turn
    requests: [], // every request seen
    aborted: [],
    listeners: [], // open speech-to-text sockets
    ...options,
  };

  const http = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString();
    const body = req.headers['content-type']?.includes('json') ? JSON.parse(raw) : raw;
    const prompt = JSON.stringify(body.messages ?? '').includes('image_url')
      ? body.messages.flatMap((m) => m.content).map((c) => c.text ?? c).join('\n')
      : body.messages?.at(-1).content ?? ''; // the system part holds a worked example, which is not what was said
    const kind = req.url === '/v2/chat/completions' ? (body.model === 'gemma4' ? (prompt.includes('PRINT ON THE LETTER') ? 'letter' : 'names') : prompt.includes('NEW WORDS:') ? 'read' : prompt.startsWith('THEIR WORDS:') ? 'fill' : 'draft')
      : req.url === '/v2/systemone' ? 'judge' : req.url === '/text-to-speech/stream' ? 'speak'
        : req.url.startsWith('/doc-ai/v1/job/') ? 'parse' : undefined;
    fake.requests.push({ path: req.url, kind, body, prompt, key: req.headers['api-subscription-key'], at: Date.now() });
    res.on('close', () => { if (!res.writableEnded) fake.aborted.push(kind); });
    const json = (status, o) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (!kind) return json(404, {});
    const failure = Array.isArray(fake.fail[kind]) ? fake.fail[kind].shift() : fake.fail[kind];
    if (failure) return json(failure, { error: { message: 'fake failure', code: 'fake', request_id: 'r1' } });
    const delay = fake.delay[kind];
    await wait(typeof delay === 'function' ? delay() : delay ?? 0);

    if (kind === 'parse') {
      if (req.url.endsWith('/parse')) return json(201, { job_id: 'job1', status: 'pending', run_id: 'run1' });
      if (req.url.endsWith('/status')) return json(200, { job_id: 'job1', status: fake.polls-- > 0 ? 'pending' : 'completed' });
      return json(200, { documents: [{ pages: [{ page_num: 1, blocks: fake.text.split('\n').map((text, i) => ({ text, reading_order: i + 1, layout_tag: 'paragraph' })) }] }] });
    }
    if (kind === 'judge') {
      return json(200, { model: 'clef', answers: Object.fromEntries(Object.keys(body.questions).map((id) => [id, { type: 'noul', noul: fake.noul(id) }])) });
    }
    if (kind === 'letter') return json(200, { choices: [{ message: { role: 'assistant', content: fake.letter(prompt) } }] });
    if (kind === 'names') return json(200, { choices: [{ message: { role: 'assistant', content: fake.names(prompt) } }] });
    if (kind === 'speak') {
      const pcm = Buffer.alloc(2 * Math.round(24000 * 0.02 * body.text.length));
      for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(4000 * Math.sin(Math.PI * ((i / 6000) % 1)) * Math.sin(i * 0.05)), i * 2);
      res.writeHead(200, { 'content-type': 'audio/pcm' });
      for (let i = 0; i < pcm.length; i += 4095) res.write(pcm.subarray(i, i + 4095)); // odd sizes on purpose: networks split samples in half
      return res.end();
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const send = (o) => res.write(`data: ${JSON.stringify({ object: 'chat.completion.chunk', ...o })}\n\n`);
    for (const piece of fake[kind](prompt, body.messages[0].content).match(/.{1,7}/gsu) ?? []) {
      send({ choices: [{ index: 0, delta: { content: piece }, finish_reason: null }] });
      await wait(1);
    }
    send({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
    send({ choices: [], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } });
    res.end('data: [DONE]\n\n');
  });

  const wss = new WebSocketServer({ server: http, path: '/speech-to-text-realtime/ws' });
  wss.on('connection', (ws, req) => {
    const listener = { ws, query: new URL(req.url, 'http://x').searchParams, key: req.headers['api-subscription-key'], bytes: 0 };
    fake.listeners.push(listener);
    ws.send(JSON.stringify({ event: 'session.begin', request_id: 'r1', config: {} }));
    ws.on('message', (data, isBinary) => {
      if (isBinary) { listener.bytes += data.length; options.onAudio?.(listener, data); return; }
      if (JSON.parse(data).event !== 'end') return;
      options.onEnd?.(listener);
      ws.send(JSON.stringify({ event: 'session.end', request_id: 'r1', audio_duration_s: listener.bytes / 32000 }));
    });
  });
  const hear = (o) => fake.listeners.at(-1).ws.send(JSON.stringify(o));
  fake.partial = (text) => hear({ event: 'transcript.partial', utterance_idx: 0, text });
  fake.final = (text) => hear({ event: 'transcript.final', utterance_idx: 0, text });
  fake.sttError = (code, isFatal) => hear({ event: 'error', code, is_fatal: isFatal, message: code });

  await new Promise((r) => http.listen(options.port ?? 0, '127.0.0.1', r));
  fake.base = `http://127.0.0.1:${http.address().port}`;
  fake.close = () => { for (const c of wss.clients) c.terminate(); http.closeAllConnections(); http.close(); };
  return fake;
}

// Run on its own, it cannot understand speech, but it notices when you talk and "hears" this instead.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const HEARD = "Aarav Sharma class five, nahi, six. Papa ka naam Rakesh Sharma. Yeh form Ravi sir ko email kar do, no wait, Priya ma'am ko. Aur Friday ko picnic calendar mein daal do.".split(' ');
  const onAudio = (l, data) => {
    let peak = 0;
    for (let i = 0; i + 1 < data.length; i += 2) peak = Math.max(peak, Math.abs(data.readInt16LE(i)));
    const say = (event) => l.ws.send(JSON.stringify({ event, text: HEARD.slice(0, l.n).join(' ') }));
    if (peak > 1500) { l.quiet = 0; l.loud = (l.loud ?? 0) + 1; if (l.loud % 3 === 0 && (l.n = Math.min(HEARD.length, (l.n ?? 0) + 1))) say('transcript.partial'); }
    else if (l.n && ++l.quiet === 6) { say('transcript.final'); l.n = 0; }
  };
  // The blanks of public/sample-form.svg, in order.
  const NAMES = ['Name of student | name', 'Class and section | text', "Father's name | name", "Mother's name | name", 'Date of birth | date', 'Parent phone | number', 'Aadhaar number | id', 'Address | text', 'Food: Vegetarian | tick', 'Food: Non-vegetarian | tick',
    'Any illness or medicine | text', 'Emergency contact name | name', 'Emergency contact phone | number', 'Date | date', 'Signature of parent | sign', 'For office use only | office'];
  const names = (prompt) => [...prompt.matchAll(/^(\d+): /gm)].map(([, n], i) => {
    const [label, kind] = (NAMES[i] ?? `Blank ${n} | text`).split(' | ');
    return `${n} | ${label} | ${kind} | Latin | ${[0, 1, 5].includes(i) ? 'yes' : 'no'} | What is the ${label.toLowerCase()}?`;
  }).join('\n');
  const fake = await startFake({ port: 9998, polls: 2, names, onAudio, delay: { read: 350, draft: 300, fill: 250, names: 900, judge: 150, speak: 150 } });
  console.log(`Fake Sarvam on ${fake.base}. Now run:\n  SARVAM_API_KEY=fake SARVAM_BASE=${fake.base} npm start`);
}
