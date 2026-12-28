// The letters with blanks, as one visitor meets them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSarvam } from '../server/sarvam.js';
import { Budget, Session } from '../server/session.js';
import { startFake } from './fake-sarvam.js';

const TIMES = { gap: 10, idle: 15, hold: 60, settle: 60, ask: 100, read: 400, vad: 0 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function setup(t, { type = 'leave', knowsMe = false, typed = true, language = 'hi-IN', ...options } = {}) {
  const fake = await startFake(options);
  const sent = [];
  const session = new Session({ sarvam: createSarvam({ key: 'k', base: fake.base, pollMs: 2 }), send: (m) => sent.push(structuredClone(m)), sendAudio: () => {}, budget: new Budget({ read: 500, draft: 500 }), times: TIMES });
  t.after(() => { session.close(); fake.close(); });
  session.template(type, { knowsMe });
  session.talk({ today: '2026-12-28', language, typed, page: 'reply' });
  if (!typed) while (!fake.listeners.length) await wait(2);
  const blanks = () => sent.findLast((m) => m.type === 'desk').papers.filled1.blanks;
  const until = async (check, what = 'it') => {
    for (let i = 0; i < 200; i++) { if (check()) return; await wait(5); }
    assert.fail(`${what} never happened. Blanks: ${JSON.stringify(blanks())}`);
  };
  return { fake, session, sent, blanks, until, asked: () => sent.filter((m) => m.type === 'ask').map((m) => m.n), fills: () => fake.requests.filter((r) => r.kind === 'fill').map((r) => r.prompt) };
}

test('the letter is there at once, and its blanks fill while they talk', async (t) => {
  const { session, sent, blanks, until } = await setup(t);
  assert.deepEqual(sent.find((m) => m.type === 'desk').papers.filled1, { kind: 'filled', type: 'leave', blanks: {}, hand: [] });
  session.typing('मेरा बेटा आरव कल स्कूल');
  await until(() => blanks().who?.value === 'Aarav');
  assert.notEqual(blanks().who.stage, 'ink');
  assert.deepEqual([blanks().days.value, blanks().days.hi], ['on 29 December', '29 दिसंबर']);
  session.say('मेरा बेटा आरव कल स्कूल नहीं आएगा');
  await until(() => blanks().who.stage === 'ink');
  assert.ok(!Object.keys(sent.findLast((m) => m.type === 'desk').papers).includes('mail1'));
});

test('every reading gets all that was said, so a correction after a pause needs no rule', async (t) => {
  const { session, blanks, until, fills } = await setup(t);
  session.say('मेरा बेटा आरव class five');
  await until(() => blanks().class?.stage === 'ink');
  session.say('नहीं, six');
  await until(() => blanks().class.value === '6');
  assert.match(fills().at(-1), /आरव class five नहीं, six/);
  assert.equal(blanks().class.was, '5');
});

test('a blank the next answer forgets stays, and one that was only half heard goes', async (t) => {
  const answers = { one: 'who | आरव | Aarav\nclass | 6 | 6', half: 'why | उसे कल दिक्कत है | he has a problem', two: 'rel | son' };
  const { session, blanks, until } = await setup(t, { fill: (prompt) => (prompt.includes('over') ? answers.two : prompt.includes('दिक्कत') ? answers.half : answers.one) });
  session.say('आरव class six');
  await until(() => blanks().who?.stage === 'ink');
  session.typing('उसे कल दिक्कत');
  await until(() => blanks().why);
  session.say('मेरा बेटा over');
  await until(() => blanks().rel?.stage === 'ink');
  assert.equal(blanks().who.value, 'Aarav');
  assert.equal(blanks().why, undefined);
});

test('what is missing is asked for aloud, in Hindi, and the answer is read together with its question', async (t) => {
  const { fake, sent, blanks, until, fills } = await setup(t, { typed: false });
  fake.final('मेरा बेटा आरव class six. उसको बुखार है');
  await until(() => sent.some((m) => m.type === 'ask'));
  const ask = sent.find((m) => m.type === 'ask');
  assert.deepEqual([ask.n, ask.text], ['days', 'किस दिन से किस दिन तक छुट्टी चाहिए?']);
  await until(() => fake.requests.some((r) => r.kind === 'speak'), 'the voice');
  fake.final('कल और परसों');
  await until(() => blanks().days?.value === 'on 29 and 30 December');
  assert.match(fills().at(-1), /\(The app asked: किस दिन से किस दिन तक छुट्टी चाहिए\?\) कल और परसों/);
});

test('each thing is asked once, the needed ones first, and never a name the page knows or a blank filled by hand', async (t) => {
  const { fake, session, until, asked } = await setup(t, { type: 'doctor', typed: false, knowsMe: true });
  session.hand('filled1', 'doc');
  fake.final('मम्मी सुनीता शर्मा की blood report');
  await until(() => asked().length === 1);
  assert.deepEqual(asked(), ['when']); // the letter can go without it, so it comes last
  fake.final('अच्छा');
  await until(() => asked().length === 2);
  assert.deepEqual(asked(), ['when', 'why']);
  fake.final('अच्छा');
  await wait(400);
  assert.equal(asked().length, 2);
});

test('someone who speaks English is asked in English', async (t) => {
  const { fake, sent, until } = await setup(t, { type: 'birthday', typed: false, language: 'en-IN' });
  fake.final('gift sent');
  await until(() => sent.some((m) => m.type === 'ask'));
  assert.equal(sent.find((m) => m.type === 'ask').text, 'Whose birthday is it?');
});

test('when Sarvam fails at a pause, what is on screen stays and they are told', async (t) => {
  const { session, fake, sent, blanks, until } = await setup(t);
  session.typing('मेरा बेटा आरव');
  await until(() => blanks().who);
  fake.fail.fill = 503;
  session.say('मेरा बेटा आरव कल');
  await until(() => sent.some((m) => m.type === 'trouble'));
  assert.equal(blanks().who.value, 'Aarav');
  assert.equal(blanks().who.stage, 'ink');
  delete fake.fail.fill;
  session.say('class six');
  await until(() => blanks().class?.value === '6');
  assert.equal(blanks().days.value, 'on 29 December'); // the words said while it was down are read again
});

test('a long number never reaches the model, and comes back on the page in both lines', async (t) => {
  const { session, blanks, until, fills } = await setup(t, { type: 'birthday', fill: (prompt) => { const n = prompt.match(/NUM\d+/)?.[0]; return n ? `msg | मेरा नया नंबर ${n} है | My new number is ${n}` : 'none'; } });
  session.say('मेरा नया नंबर 9876543210 है');
  await until(() => blanks().msg?.stage === 'ink');
  assert.ok(fills().every((prompt) => !prompt.includes('9876543210')));
  assert.match(blanks().msg.value, /9876543210/);
  assert.match(blanks().msg.hi, /9876543210/);
});

test('someone writing for themselves is not asked for a second name', async (t) => {
  const { fake, until, asked } = await setup(t, { typed: false, fill: () => 'rel | self\nclass | 9 | 9\ndays | tomorrow\nwhy | मेरे पेट में दर्द है | I have a stomach ache' });
  fake.final('मुझे कल छुट्टी चाहिए मेरे पेट में दर्द है');
  await until(() => asked().length === 1);
  assert.deepEqual(asked(), ['me']);
});

test('someone who types is asked on screen, without a voice', async (t) => {
  const { fake, session, sent, blanks, until, asked, fills } = await setup(t, { type: 'birthday' });
  session.say('gift भेज दिया है');
  await until(() => asked().length === 1);
  assert.deepEqual(asked(), ['who']);
  assert.ok(!fake.requests.some((r) => r.kind === 'speak'));
  assert.ok(sent.some((m) => m.type === 'asked'));
  session.say('राहुल का');
  await until(() => blanks().who?.value === 'Rahul');
  assert.match(fills().at(-1), /The app asked: जन्मदिन किसका है\?/);
});

test('a letter that has been handed over no longer changes', async (t) => {
  const { session, blanks, until, fills } = await setup(t);
  session.say('मेरा बेटा आरव class five');
  await until(() => blanks().class?.stage === 'ink');
  session.lock('filled1', true);
  session.typing('नहीं class six');
  await until(() => fills().length > 1);
  session.say('नहीं class six');
  await wait(150);
  assert.equal(blanks().class.value, '5');
  session.lock('filled1', false);
  session.say('class seven');
  await until(() => blanks().class.value === '7');
});

test('what belongs to the form page does a letter no harm', async (t) => {
  const { session, blanks, until } = await setup(t);
  session.typing('मेरा बेटा आरव कल');
  await until(() => blanks().who);
  session.clearForm(); // this once took the whole server down
  session.setAside('filled1', true);
  session.redraft('filled1');
  session.say('मेरा बेटा आरव कल');
  await until(() => blanks().who.stage === 'ink');
});
