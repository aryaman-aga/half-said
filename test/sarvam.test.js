import test from 'node:test';
import assert from 'node:assert/strict';
import { createSarvam, SarvamError } from '../server/sarvam.js';
import { draftPrompt, namingPrompt, parseNames, readingPrompt } from '../server/prompts.js';
import { apply, emptyDesk, setForm } from '../server/desk.js';
import { startFake } from './fake-sarvam.js';

async function setup(t, options) {
  const fake = await startFake(options);
  t.after(fake.close);
  return { fake, sarvam: createSarvam({ key: 'k1', base: fake.base, pollMs: 5 }) };
}
const all = async (it) => { let s = ''; for await (const x of it) s += x; return s; };
const soon = () => new Promise((r) => setTimeout(r, 40));
const reading = (more) => readingPrompt({ desk: emptyDesk(), before: '', words: 'email Ravi', last: '', today: '2026-12-24', ...more });

test('a reading streams back in pieces, and the key goes only in the header', async (t) => {
  const { fake, sarvam } = await setup(t, { read: () => 'mail1.to=रवि जी' });
  assert.equal(await all(sarvam.write(reading(), { maxTokens: 200 })), 'mail1.to=रवि जी');
  const [r] = fake.requests;
  assert.equal(r.key, 'k1');
  assert.equal(r.body.model, 'sarvam-105b-conversations');
  assert.ok(!JSON.stringify([r.body, r.path]).includes('k1'));
});

test('the reading prompt says what today is, and gives no table of dates to look up', () => {
  const text = reading().at(-1).content;
  assert.match(text, /TODAY:\n24\/12\/2026, a Thursday/);
  assert.doesNotMatch(text, /Friday|2026-12-25/);
});

test('the instructions show only lines that can apply, because the model copies what it sees', () => {
  const rules = (more) => reading(more)[0].content;
  assert.doesNotMatch(rules(), /form\.7|attach=form|^drop /m);
  assert.match(rules({ words: 'yeh form Ravi ko email karo' }), /attach=form/);
  assert.match(rules({ desk: setForm(emptyDesk(), [{ n: 7, label: 'Class', kind: 'text' }]) }), /\[form\.7\]=/);
  assert.match(rules({ desk: apply(emptyDesk(), [{ id: 'mail1', blank: 'to', value: 'Ravi' }]) }), /^drop /m);
});

test('the last answer is shown without its ticks, or the model takes back the one "nahi, non veg" just asked for', () => {
  const desk = setForm(emptyDesk(), [{ n: 1, label: 'Class', kind: 'text' }, { n: 2, label: 'Food: Non-veg', kind: 'tick' }]);
  const shown = (last) => reading({ desk, last }).at(-1).content;
  assert.match(shown('Class [form.1]=6\nFood: Non-veg [form.2]=yes'), /YOUR LAST ANSWER:\nClass \[form\.1\]=6\n\nNEW WORDS/);
  assert.doesNotMatch(shown('Food: Non-veg [form.2]=yes'), /YOUR LAST ANSWER/);
});

test('a form is read by polling until it is done', async (t) => {
  const { fake, sarvam } = await setup(t, { polls: 3, text: 'Name\nClass' });
  assert.equal(await sarvam.parse(Buffer.from('jpeg')), 'Name\nClass');
  assert.equal(fake.requests.filter((r) => r.path.endsWith('/status')).length, 4);
  assert.match(fake.requests[0].body, /filename="form.jpg"/);
});

test('failures carry the status and nothing that was said', async (t) => {
  const { sarvam } = await setup(t, { fail: { read: 429 } });
  await assert.rejects(all(sarvam.write(reading(), {})), (e) => e instanceof SarvamError && e.status === 429 && !e.message.includes('Ravi'));
});

test('the voice comes back as whole samples', async (t) => {
  const { sarvam } = await setup(t);
  let bytes = 0;
  for await (const pcm of await sarvam.speak('नाम क्या है?', 'hi-IN')) { assert.equal(pcm.length % 2, 0); bytes += pcm.length; }
  assert.ok(bytes > 1000);
});

test('listening passes partial and final words on, and end() waits for the last ones', async (t) => {
  const { fake, sarvam } = await setup(t, { onEnd: (l) => l.ws.send(JSON.stringify({ event: 'transcript.final', text: 'last words' })) });
  const heard = [];
  const ear = sarvam.listen({ language: 'hi-IN', onPartial: (s) => heard.push(`p:${s}`), onFinal: (s) => heard.push(`f:${s}`), onError: assert.fail });
  ear.send(Buffer.alloc(3200));
  await soon();
  fake.partial('email');
  await soon();
  await ear.end();
  assert.deepEqual(heard, ['p:email', 'f:last words']);
  const { query, key, bytes } = fake.listeners[0];
  assert.equal(key, 'k1');
  assert.equal(bytes, 3200);
  assert.deepEqual([query.get('model'), query.get('stream_type'), query.get('mode')], ['saaras:v4', 'fast', 'codemix']);
});

test('names from the model fit only the numbers that were drawn', () => {
  const drawn = [{ n: 1, type: 'box' }, { n: 2, type: 'line' }, { n: 3, type: 'box' }];
  const fields = parseNames("1 | Student's name | name | Latin | yes | What is the student's name?\n2 | हस्ताक्षर | sign | Devanagari | no | -\n9 | Ghost | text | Latin | no | ?\nnonsense", drawn);
  assert.deepEqual(fields.map((f) => [f.n, f.label, f.kind]), [[1, "Student's name", 'name'], [2, 'हस्ताक्षर', 'sign'], [3, '', 'unknown']]);
  assert.equal(fields[0].required, true);
  assert.equal(fields[0].ask, "What is the student's name?");
  assert.equal(fields[1].ask, undefined);
});

test('an unknown kind from the model is treated as plain text', () => {
  assert.equal(parseNames('1 | City | banana | Latin | no | Which city?', [{ n: 1 }])[0].kind, 'text');
});

test('unnamed blanks are not offered to the reader', () => {
  const desk = setForm(emptyDesk(), parseNames('1 | City | text | Latin | no | Which city?', [{ n: 1 }, { n: 2 }]));
  const text = reading({ desk }).at(-1).content;
  assert.match(text, /City \[form\.1\]/);
  assert.doesNotMatch(text, /form\.2\]/);
});

test('the draft prompt leaves both names as gaps for the browser to fill', () => {
  const text = draftPrompt({ about: 'fees', attach: true, language: '' }).map((m) => m.content).join('\n');
  assert.match(text, /\{name\}/);
  assert.match(text, /\{me\}/);
  assert.match(text, /form is attached/i);
  assert.doesNotMatch(draftPrompt({ about: 'Yeh form', attach: true }).at(-1).content, /yeh/i);
});

test('the naming prompt shows the picture and lists every number', () => {
  const [, user] = namingPrompt({ text: 'Name', blanks: [{ n: 1, type: 'comb', cells: 12 }], image: 'data:image/jpeg;base64,AAAA', language: 'hi-IN' });
  assert.match(user.content[0].text, /1: a row of 12 squares/);
  assert.equal(user.content[1].image_url.url, 'data:image/jpeg;base64,AAAA');
});

test('an answer cut off for length is a failure, not a short answer', async (t) => {
  const http = (await import('node:http')).createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end('data: {"choices":[{"delta":{"content":"form.1=Aarav\\nform.2=Rak"},"finish_reason":null}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"length"}]}\n\ndata: [DONE]\n\n');
  });
  await new Promise((r) => http.listen(0, '127.0.0.1', r));
  t.after(() => http.close());
  const sarvam = createSarvam({ key: 'k', base: `http://127.0.0.1:${http.address().port}` });
  await assert.rejects(async () => { for await (const _ of sarvam.write([])); }, /cut off/);
});
