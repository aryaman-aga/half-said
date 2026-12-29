import test from 'node:test';
import assert from 'node:assert/strict';
import { createSarvam, SarvamError } from '../server/sarvam.js';
import { draftPrompt, LANGUAGES, namesLanguage, namingPrompt, parseNames, readingPrompt, withForm } from '../server/prompts.js';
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
  const squares = parseNames('1 | Name | name | Latin | no | -\n2 | Checked by | office | Latin | no | -', [{ n: 1, type: 'tick' }, { n: 2, type: 'tick' }]);
  assert.deepEqual(squares.map((f) => f.kind), ['tick', 'office'], 'a name said aloud must not tick the square beside "Name"');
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

test('asking for the email is no part of the email', () => {
  const told = (about, to = 'Ravi sir') => draftPrompt({ about, to }).at(-1).content.split('WHAT TO SAY:\n')[1];
  const leave = 'I won\'t be able to present tomorrow.';
  for (const ask of ['Hello, ये मुझे email लिखनी है। I want to write a email to Ravi sir that', 'I want to write an email to Ravi sir.', 'Please write an email to Ravi sir saying that', 'Can you send a mail to Priya ma\'am and say', 'I want to write an email to Amit sir that',
    'हेलो ये मुझे ईमेल लिखनी है आई वॉन्ट टू राइट अ ईमेल टू रवि सर दैट', 'mujhe Ravi sir ko email likhni hai ki', 'रवि सर को email कर दो कि', 'Ravi sir ko ek mail bhej do ki']) assert.equal(told(`${ask} ${leave}`, /Priya/.test(ask) ? "Priya ma'am" : undefined), leave, ask);
  for (const about of ['I want to write an email', 'the school fees', 'मुझे email भेजना है client को कल तक', 'I sent an email to Ravi sir that nobody read', 'Please send the email to the client by Monday', 'Send an email to the client. Then finish the report.', 'I want to write an email to the client. Please send me the address.', 'Amit sir ko email kar do ki meeting is at 5']) assert.equal(told(about), about);
  assert.equal(told(`${leave} Thank you. Lovingly regards, Aryaman.`), `${leave} Thank you.`);
});

test('"isko Priya ko email kar do" sends the form, and "Priya ko email karo ki isko..." does not', () => {
  const form = setForm(emptyDesk(), [{ n: 1, label: 'Class', kind: 'text' }]);
  const sends = (words, to = "Priya ma'am", desk = form) => withForm([{ id: 'mail2', blank: 'to', value: to }], { desk, words }).some((c) => c.blank === 'attach');
  for (const [words, to] of [
    ["Isko Priya ma'am ko email kar do."], ['is ko Priya ko email kar do'], ['Ise Ravi sir ko bhej do', 'Ravi sir'], ['Isse Kavita madam ko bhej do email pe.', 'Kavita madam'],
    ["Ab isko Ravi sir ko email kar do, no wait, Priya ma'am ko."], ["Naam Zoya Khan, papa Imran Khan. Isko Mrs. Sharma ko jaldi se mail kar do", 'Mrs. Sharma'],
    ['Yeh Meena ji ko mail kar do.', 'Meena ji'], ["Priya ma'am ko yeh bhej do"], ["Email this to Priya ma'am."], ['इसको प्रिया मैम को ईमेल कर दो।'], ['इसे Priya को mail कर दो'], ['प्रिया मैम को इसे भेज दो'],
    ['Zoya ki class eight hai. Isko Priya ko email kar do'],
  ]) assert.ok(sends(words, to), words);
  for (const [words, to] of [
    ['Priya ko email karo ki isko kal bhej dena.'], ['Priya ko email karo ki isko Ravi ko bhej dena.'], ["Priya ma'am ko email karo ki yeh kal school nahi aayega."],
    ["Yeh Priya ma'am ko email kar do ki main kal nahi aaungi."], ["Isko bukhar hai Priya ma'am ko email kar do."], ["Isko bukhar hai, Priya ma'am ko email kar do."], ["Isko bukhar. Priya ma'am ko email kar do."],
    ["Yeh photo Priya ma'am ko bhej do."], ["Priya ma'am ko email kar do."], ['Isko email karo ki main nahi aaungi', 'Ravi'], ['Email Priya that this is late.'],
  ]) assert.ok(!sends(words, to), words);
  const words = "Isko Priya ma'am ko email kar do.";
  assert.ok(!sends(words, undefined, emptyDesk()), 'no form');
  assert.ok(!sends(words, undefined, apply(form, [{ id: 'event1', blank: 'what', value: 'Picnic' }])), '"isko" may be the picnic');
  assert.ok(sends(words, undefined, apply(form, [{ id: 'mail1', blank: 'attach', value: 'form' }])), 'an earlier email that carries the form changes nothing');
});

test('an instruction the model wrote down as the message never reaches the letter', () => {
  const desk = setForm(emptyDesk(), [{ n: 1, label: 'Class', kind: 'text' }]);
  const about = (value) => withForm([{ id: 'mail1', blank: 'to', value: 'Priya' }, { id: 'mail1', blank: 'about', value }], { desk, words: 'Isko Priya ko email kar do' }).find((c) => c.blank === 'about')?.value;
  for (const value of ['Isko email kar do', 'Is ko email kar do', 'Isse', 'इसको प्रिया मैम को ईमेल कर दो.']) assert.equal(about(value), undefined, value);
  for (const value of ['isko kal tak dekh lijiye', 'Zoya ki chhutti']) assert.equal(about(value), value);
});

test('a sentence that sends the form is read afresh, or the model keeps its message and loses the answers on the form', () => {
  const desk = setForm(emptyDesk(), [{ n: 1, label: 'Class', kind: 'text' }]);
  const shown = (words) => reading({ desk, words, last: 'Class [form.1]=8\nmail1.to=Priya\nmail1.about=class eight' }).at(-1).content;
  assert.doesNotMatch(shown('class eight. Isko Priya ko email kar do'), /YOUR LAST ANSWER/);
  assert.match(shown('class eight. Priya ko email kar do ki isko chhutti chahiye'), /YOUR LAST ANSWER/);
});

test('with two new emails, the form goes with the one "isko" was said about', () => {
  const desk = setForm(emptyDesk(), [{ n: 1, label: 'Class', kind: 'text' }]);
  const to = (id, value) => ({ id, blank: 'to', value });
  const carries = (words, ...mails) => withForm(mails, { desk, words }).filter((c) => c.blank === 'attach').map((c) => c.id);
  assert.deepEqual(carries('Isko Priya ko email kar do aur Ravi ko email karo ki kal chhutti hai', to('mail1', 'Priya'), to('mail2', 'Ravi')), ['mail1']);
  assert.deepEqual(carries('Ravi ko email karo ki kal chhutti hai. Isko Priya ko email kar do', to('mail1', 'Ravi'), to('mail2', 'Priya')), ['mail2']);
  assert.deepEqual(carries('Isko Ravi ko email kar do, no wait, Priya ko', to('mail1', 'Ravi'), to('mail1', 'Priya')), ['mail1']);
});

test('the naming prompt shows the picture and lists every number', () => {
  const [, user] = namingPrompt({ text: 'Name', blanks: [{ n: 1, type: 'comb', cells: 12 }], image: 'data:image/jpeg;base64,AAAA', language: 'hi-IN' });
  assert.match(user.content[0].text, /1: a row of 12 squares/);
  assert.equal(user.content[1].image_url.url, 'data:image/jpeg;base64,AAAA');
});

test('the questions about a form are asked in the language the person speaks', () => {
  const asks = (language) => namingPrompt({ text: 'Name', blanks: [{ n: 1, type: 'box' }], image: 'x', language })[1].content[0].text;
  assert.match(asks('ta-IN'), /LANGUAGE:\nTamil\n/);
  assert.match(asks('en-IN'), /LANGUAGE:\nEnglish\n/);
});

test('questions sound the way family asks, unless the person chose formal', () => {
  const rules = (language, isFormal) => namingPrompt({ text: 'Name', blanks: [{ n: 1, type: 'box' }], image: 'x', language, isFormal })[0].content;
  assert.match(rules('ta-IN'), /"அம்மா பேரு என்ன\?", never "தாயின் பெயர் என்ன\?"/);
  assert.equal(new Set(Object.keys(LANGUAGES).map((language) => rules(language))).size, Object.keys(LANGUAGES).length, 'each language has its own example');
  assert.match(rules('ta-IN', true), /polite/);
  assert.doesNotMatch(rules('ta-IN', true), /அம்மா/);
});

test('a question with stray Japanese letters in it is not asked aloud', () => {
  const [good, bad] = parseNames('1 | Phone | number | Latin | no | ଫୋନ୍ ନମ୍ବର କଣ?\n2 | Phone | number | Latin | no | ସେの方ଙ୍କ ଫୋନ୍ ନମ୍ବର କଣ?', [{ n: 1 }, { n: 2 }]);
  assert.equal(good.ask, 'ଫୋନ୍ ନମ୍ବର କଣ?');
  assert.equal(bad.ask, undefined);
  assert.equal(bad.label, 'Phone');
});

test('a formal email says so beside the message, with an English greeting only in English', () => {
  const asked = (more) => draftPrompt({ about: 'fees', to: 'Ravi', ...more }).at(-1).content;
  assert.doesNotMatch(asked({}), /TONE/);
  assert.equal(asked({ isFormal: false }), asked({}), 'someone signed in who chose friendly');
  assert.match(asked({ isFormal: true }), /TONE:\nFormal[^\n]*Dear \{name\}/);
  assert.match(asked({ isFormal: true, language: 'Tamil' }), /TONE:\nFormal/);
  assert.doesNotMatch(asked({ isFormal: true, language: 'Tamil' }), /Dear/);
});

test('each language offered can be asked for by name, in its own letters', () => {
  for (const words of ['বাংলায় লিখো', 'தமிழில் எழுதுங்க', 'తెలుగులో రాయండి', 'मराठीत लिही', 'ગુજરાતીમાં લખો', 'ಕನ್ನಡದಲ್ಲಿ ಬರೆಯಿರಿ', 'മലയാളത്തിൽ എഴുതൂ', 'ਪੰਜਾਬੀ ਵਿੱਚ ਲਿਖੋ', 'ଓଡ଼ିଆରେ ଲେଖ', 'हिंदी में लिखो', ...Object.values(LANGUAGES)]) assert.ok(namesLanguage(words), words);
  assert.ok(!namesLanguage('நான் வெள்ளிக்கிழமை late-ஆ வருவேன்'));
});

test('Odia has a code of its own when Saaras listens live', async (t) => {
  const { fake, sarvam } = await setup(t);
  const ear = sarvam.listen({ language: 'od-IN', onPartial() {}, onFinal() {}, onError: assert.fail });
  await soon();
  assert.equal(fake.listeners[0].query.get('language_code'), 'or-IN');
  await ear.end();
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

test('the letter is told the subject they chose, and nothing about one when they chose none', () => {
  const prompt = (subject) => draftPrompt({ about: 'How are you doing?', to: 'Devi', subject });
  assert.match(prompt('a quick update').at(-1).content, /SUBJECT:\nA quick update\n/);
  assert.doesNotMatch(JSON.stringify(prompt()), /SUBJECT/);
});

test('a letter in an Indian language is told so last, and an English one is asked for as before', () => {
  const last = (facts) => draftPrompt({ about: 'நாளைக்கு வர முடியாது', to: 'Meena', ...facts }).at(-1).content;
  assert.match(last({ language: 'Tamil' }), /WHAT TO SAY:\nநாளைக்கு வர முடியாது\n\nWrite the whole email in Tamil\.$/);
  assert.match(last({ language: 'Tamil', isFormal: true, subject: 'leave', letter: { about: 'Water tax' } }), /in Tamil\.$/);
  assert.match(last({}), /WHAT TO SAY:\nநாளைக்கு வர முடியாது$/);
  assert.equal(last({ language: 'English' }), last({}));
});

test('a cell of a table is written in, not ticked, whatever the model calls it', () => {
  const drawn = [{ n: 1, type: 'box' }, { n: 2, type: 'tick' }, { n: 3, type: 'line' }];
  const names = parseNames("1 | Ship'd, row 1 | tick | Latin | no | -\n2 | Paid, row 1 | tick | Latin | no | -\n3 | Married | tick | Latin | no | -", drawn);
  assert.deepEqual(names.map((f) => f.kind), ['text', 'tick', 'tick']);
});
