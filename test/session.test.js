import test from 'node:test';
import assert from 'node:assert/strict';
import { createSarvam } from '../server/sarvam.js';
import { Budget, Session } from '../server/session.js';
import { startFake } from './fake-sarvam.js';

const TIMES = { gap: 10, idle: 15, hold: 60, settle: 60, ask: 100, read: 400, vad: 0 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const newWords = (prompt) => prompt.split('NEW WORDS:\n').at(-1);

async function setup(t, options = {}, more = {}, page) {
  const fake = await startFake(options);
  const sent = [];
  const session = new Session({
    sarvam: createSarvam({ key: 'k', base: fake.base, pollMs: 2 }),
    send: (m) => sent.push(structuredClone(m)),
    sendAudio: () => {},
    budget: new Budget({ read: 500, draft: 500 }),
    times: TIMES,
    ...more,
  });
  t.after(() => { session.close(); fake.close(); });
  session.talk({ today: '2026-12-24', language: 'hi-IN', typed: true, page });
  const papers = () => sent.findLast((m) => m.type === 'desk')?.papers ?? {};
  const value = (id, blank) => papers()[id]?.blanks[blank]?.value;
  const until = async (check, what = 'it') => {
    for (let i = 0; i < 200; i++) { if (check()) return; await wait(5); }
    assert.fail(`${what} never happened. Desk: ${JSON.stringify(papers())}`);
  };
  const reads = () => fake.requests.filter((r) => r.kind === 'read');
  return { fake, session, sent, papers, value, until, reads };
}
const PHOTO = 'data:image/jpeg;base64,AAAA';
const FORM = { marked: ['data:image/jpeg;base64,BBBB'], blanks: [{ n: 1, type: 'box' }, { n: 2, type: 'box' }, { n: 3, type: 'line' }] };
const names = () => '1 | Name of student | name | Latin | yes | What is the name?\n2 | Class | text | Latin | no | Which class?\n3 | Signature | sign | Latin | no | -';

test('a paper appears while the person is still talking', async (t) => {
  const { session, value, papers, until } = await setup(t);
  session.typing('email Ravi about the fees');
  await until(() => value('mail1', 'to') === 'Ravi');
  assert.notEqual(papers().mail1.blanks.to.stage, 'ink');
  session.say('email Ravi about the fees.');
  await until(() => papers().mail1.blanks.to.stage === 'ink');
});

test('"Ravi, no wait, Priya" ends as one email, to Priya', async (t) => {
  const { session, value, papers, until } = await setup(t);
  session.typing('email Ravi about fees');
  await until(() => value('mail1', 'to') === 'Ravi');
  session.typing('email Ravi about fees, no wait, Priya');
  await until(() => value('mail1', 'to') === 'Priya');
  assert.equal(papers().mail1.blanks.to.was, 'Ravi');
  assert.deepEqual(Object.keys(papers()), ['mail1']);
});

test('a correction after a pause changes the same paper', async (t) => {
  const { session, value, papers, until } = await setup(t);
  session.say('email Ravi about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  session.say('no wait, Priya');
  await until(() => value('mail1', 'to') === 'Priya');
  assert.deepEqual(Object.keys(papers()), ['mail1']);
  assert.equal(value('mail1', 'about'), 'fees');
});

test('words after a pause are read with the earlier ones as background only', async (t) => {
  const { session, papers, until, reads } = await setup(t);
  session.say('email Ravi about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  session.say('Friday ko picnic calendar mein');
  await until(() => papers().event1);
  assert.equal(newWords(reads().at(-1).prompt), 'Friday ko picnic calendar mein');
  assert.match(reads().at(-1).prompt, /SAID BEFORE, already dealt with:\nemail Ravi about fees\./);
});

test('a slow old reading never overwrites a newer one', async (t) => {
  let n = 0;
  const { session, value, papers, until } = await setup(t, { delay: { read: () => (n++ === 0 ? 150 : 0) } });
  session.typing('email Ravi about fees');
  await wait(30);
  session.say('email Priya about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  await wait(200);
  assert.equal(value('mail1', 'to'), 'Priya');
});

test('when the last reading fails twice, the desk keeps what it had and says so', async (t) => {
  const { fake, session, sent, value, papers, until } = await setup(t);
  session.typing('email Ravi about fees');
  await until(() => value('mail1', 'to') === 'Ravi');
  await wait(40);
  fake.fail.read = [500, 500];
  session.say('email Ravi about fees.');
  await until(() => sent.some((m) => m.type === 'trouble'));
  assert.equal(papers().mail1.blanks.to.stage, 'ink');
  session.say('no wait, Priya');
  await until(() => value('mail1', 'to') === 'Priya');
});

test('one failure at the pause is retried without a word', async (t) => {
  const { session, sent, papers, until } = await setup(t, { fail: { read: [503] } });
  session.say('email Ravi about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  assert.ok(!sent.some((m) => m.type === 'trouble'));
});

test('Sarvam going quiet does not freeze the desk', async (t) => {
  let n = 0;
  const { session, papers, until } = await setup(t, { delay: { read: () => (n++ === 0 ? 400 : 0) } }, { times: { ...TIMES, read: 60 } });
  session.say('email Ravi about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
});

test('a long number never reaches a model, and comes back on the desk', async (t) => {
  const { fake, session, value, until, papers } = await setup(t, { names: () => '1 | Phone | number | Latin | no | What is the phone number?' });
  session.form({ ...FORM, blanks: [{ n: 1, type: 'comb', cells: 10 }] });
  await until(() => papers().form);
  session.typing('phone number 98765 43');
  await wait(60);
  session.say('phone number 98765 43210');
  await until(() => value('form', '1') === '9876543210');
  assert.ok(!fake.requests.some((r) => /98765|43210/.test(JSON.stringify(r.body))));
});

test('a number split by a pause is joined before anything reads it', async (t) => {
  const { fake, session, value, until, papers } = await setup(t, { names: () => '1 | Aadhaar | id | Latin | no | -' });
  session.form({ ...FORM, blanks: [{ n: 1, type: 'comb', cells: 12 }] });
  await until(() => papers().form);
  session.say('aadhaar 1234');
  await wait(20);
  session.say('5678 9012');
  await until(() => value('form', '1') === '123456789012');
  assert.ok(!fake.requests.some((r) => /1234|5678|9012/.test(JSON.stringify(r.body))));
});

test('the email body is drafted once the topic holds, and again only when it changes', async (t) => {
  const { fake, session, sent, value, until } = await setup(t);
  const drafts = () => fake.requests.filter((r) => r.kind === 'draft');
  session.typing('email Ravi about fees, ');
  await until(() => value('mail1', 'about') === 'fees');
  session.typing('email Ravi about fees, and I was also ');
  await until(() => drafts().length === 1);
  await until(() => sent.some((m) => m.type === 'draft' && m.done));
  assert.match(sent.findLast((m) => m.type === 'draft').text, /Dear \{name\}/);
  session.say('email Ravi about fees, no wait, Priya');
  await until(() => value('mail1', 'to') === 'Priya');
  await wait(60);
  assert.equal(drafts().length, 1, 'a new recipient must not redraft');
  session.say('email about the picnic money');
  await until(() => drafts().length === 2);
});

test('a draft that fails says so, and can be asked for again', async (t) => {
  const { session, sent, until } = await setup(t, { fail: { draft: [500, 500] } });
  session.say('email Ravi about fees.');
  await until(() => sent.some((m) => m.type === 'draft' && m.failed));
  session.redraft('mail1');
  await until(() => sent.some((m) => m.type === 'draft' && m.done));
});

test('what was said before the form was ready fills it afterwards', async (t) => {
  const { session, value, papers, until } = await setup(t, { names, delay: { names: 60 } });
  session.form(FORM);
  session.say('Aarav Sharma class five nahi six.');
  await until(() => papers().form);
  await until(() => value('form', '2') === '6' && value('form', '1') === 'Aarav Sharma');
});

test('a form that cannot be named says so, and the desk goes on', async (t) => {
  const { session, sent, value, until } = await setup(t, { fail: { names: 500 } });
  session.form(FORM);
  await until(() => sent.some((m) => m.type === 'form' && m.state === 'failed'));
  session.say('email Ravi about fees.');
  await until(() => value('mail1', 'to') === 'Ravi');
});

test('the form still gets names when the print cannot be read', async (t) => {
  const { session, papers, until } = await setup(t, { names, fail: { parse: 500 } });
  session.form(FORM);
  await until(() => papers().form?.fields.length === 3);
});

test('a crowded form comes as two pictures, each read and named on its own', async (t) => {
  const label = (n) => ({ 1: 'Name of student', 2: 'Class', 3: 'Signature' })[n];
  const { fake, session, papers, until } = await setup(t, { names: (p) => [...p.matchAll(/^(\d+): /gm)].map(([, n]) => `${n} | ${label(n)} | text | Latin | no | -`).join('\n') });
  session.form({ marked: ['data:image/jpeg;base64,AAAA', 'data:image/jpeg;base64,BBBB'], blanks: [{ n: 1, type: 'box' }, { n: 2, type: 'box' }, { n: 3, type: 'line', part: 1 }].map((b) => ({ ...b, row: 1 })) });
  await until(() => papers().form?.fields.length === 3);
  assert.deepEqual(papers().form.fields.map((f) => f.label), ['Name of student', 'Class', 'Signature']);
  const asked = fake.requests.filter((r) => r.kind === 'names').map((r) => r.body.messages[1].content);
  assert.deepEqual(asked.map(([words, { image_url: { url } }]) => [url.at(-1), [...words.text.matchAll(/^(\d+): /gm)].map(([, n]) => n).join()]).sort(), [['A', '1,2'], ['B', '3']]);
  assert.match(asked.find(([, { image_url: { url } }]) => url.endsWith('A'))[0].text, /SIDE BY SIDE[^\n]*\n1, 2\n/);
  assert.doesNotMatch(asked.find(([, { image_url: { url } }]) => url.endsWith('B'))[0].text, /SIDE BY SIDE/, 'one blank is beside nothing');
  assert.equal(fake.requests.filter((r) => r.path.endsWith('/job/parse')).length, 2);
  await until(() => fake.requests.some((r) => r.kind === 'judge'));
  assert.equal(fake.requests.find((r) => r.kind === 'judge').body.images.length, 2);
});

test('names Clef doubts are flagged', async (t) => {
  const { session, papers, until } = await setup(t, { names, noul: (id) => (id === 'b2' ? 0.2 : 0.9) });
  session.form(FORM);
  await until(() => papers().form?.fields.find((f) => f.n === 2).doubt);
  assert.ok(!papers().form.fields.find((f) => f.n === 1).doubt);
});

test('a blank typed by hand is left alone, even on a paper still in pencil', async (t) => {
  const { session, value, papers, until } = await setup(t);
  session.typing('email Ravi about fees');
  await until(() => value('mail1', 'to') === 'Ravi');
  session.hand('mail1', 'to');
  session.say('email Ravi about fees, no wait, Priya');
  await until(() => papers().mail1.blanks.about?.stage === 'ink');
  assert.equal(value('mail1', 'to'), 'Ravi');
});

test('an approved paper stays as it was until it is unlocked', async (t) => {
  const { session, value, papers, until } = await setup(t);
  session.say('email Ravi about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  session.lock('mail1', true);
  session.say('no wait, Priya');
  await wait(80);
  assert.equal(value('mail1', 'to'), 'Ravi');
  session.lock('mail1', false);
  session.say('no wait, Priya');
  await until(() => value('mail1', 'to') === 'Priya');
});

test('how early the work began is measured, and left off when it was not early', async (t) => {
  const { session, sent, papers, until } = await setup(t);
  const early = () => sent.findLast((m) => m.type === 'desk').early;
  session.typing('email Ravi about fees');
  await until(() => papers().mail1);
  await wait(250);
  session.say('email Ravi about fees and that is all.');
  await until(() => papers().mail1.blanks.to.stage === 'ink');
  assert.ok(early().mail1 >= 0.2 && early().mail1 < 1, `was ${early().mail1}`);
  session.say('Friday ko picnic calendar mein');
  await until(() => papers().event1?.blanks.what.stage === 'ink');
  assert.equal(early().event1, undefined);
});

test('readings stop at the budget and pick up again', async (t) => {
  let clock = 0;
  const budget = new Budget({ read: 2, draft: 5 }, () => clock);
  const { session, reads, value, until } = await setup(t, {}, { budget, times: { ...TIMES, retry: 10 } });
  session.typing('email Ravi about');
  await until(() => reads().length === 1);
  session.typing('email Ravi about fees and a lot');
  await until(() => reads().length === 2);
  session.say('email Priya about fees.');
  await wait(80);
  assert.equal(reads().length, 2);
  clock = 61_000;
  await until(() => value('mail1', 'to') === 'Priya');
});

test('sound goes to Saaras, and stopping settles the last words', async (t) => {
  const { fake, session, sent, value, until } = await setup(t, { onEnd: (l) => l.ws.send(JSON.stringify({ event: 'transcript.final', text: 'email Priya about fees.' })) });
  await session.stop();
  session.talk({ today: '2026-12-24', language: 'hi-IN' });
  await until(() => fake.listeners.length === 1);
  session.audio(Buffer.alloc(3200));
  await wait(20);
  fake.partial('email Priya');
  await until(() => sent.some((m) => m.type === 'words' && m.text === 'email Priya'));
  await session.stop();
  await until(() => value('mail1', 'to') === 'Priya');
  assert.equal(sent.filter((m) => m.type === 'stopped').length, 2);
});

test('every sentence is handed over to be kept on screen, once, with long numbers hidden', async (t) => {
  const { session, sent, until } = await setup(t);
  const kept = () => sent.filter((m) => m.type === 'words' && m.said).map((m) => m.said);
  session.say('Ravi ko email kar do, phone 98765 43210');
  await until(() => kept().length === 1);
  session.say('nahi, Priya ko');
  await until(() => kept().length === 2);
  assert.deepEqual(kept(), ['Ravi ko email kar do, phone ••••', 'nahi, Priya ko']);
  assert.equal(sent.findLast((m) => m.type === 'words').text, '', 'nothing is shown twice');
});

test('after a quiet moment it asks for the next empty blank, once, and reads the reply as its answer', async (t) => {
  const { fake, session, sent, value, papers, until, reads } = await setup(t, { names });
  await session.stop();
  session.talk({ today: '2026-12-24', language: 'hi-IN' });
  await until(() => fake.listeners.length === 1);
  await wait(20);
  session.form(FORM);
  await until(() => papers().form);
  fake.final('Aarav Sharma');
  await until(() => sent.some((m) => m.type === 'ask'));
  assert.deepEqual(sent.filter((m) => m.type === 'ask').map((m) => m.n), [2]);
  fake.final('class six');
  await until(() => value('form', '2') === '6');
  assert.ok(reads().some((r) => /QUESTION JUST ASKED:\nWhich class\?/.test(r.prompt)));
  await wait(120);
  assert.equal(sent.filter((m) => m.type === 'ask').length, 1);
});

test('a question with several squares is answered by name, and not asked again for its other squares', async (t) => {
  const { fake, session, sent, papers, until } = await setup(t, { names: () => '1 | Name of student | name | Latin | yes | What is the name?\n2 | Gender: Male | tick | Latin | no | Boy or girl?\n3 | Gender: Female | tick | Latin | no | Boy or girl?',
    read: () => 'Name of student [form.1]=Asha\nGender [form.2]=Female' });
  await session.stop();
  session.talk({ today: '2026-12-24', language: 'hi-IN' });
  await until(() => fake.listeners.length === 1);
  session.form({ ...FORM, blanks: [{ n: 1, type: 'box' }, { n: 2, type: 'tick' }, { n: 3, type: 'tick' }] });
  await until(() => papers().form);
  fake.final('Asha, ladki hai');
  await until(() => papers().form.blanks[3]?.stage === 'ink');
  assert.equal(papers().form.blanks[2], undefined);
  await wait(200);
  assert.deepEqual(sent.filter((m) => m.type === 'ask'), []);
});

test('a blank named by hand still gets its safety rules from its name', async (t) => {
  const { session, papers, until } = await setup(t, { names });
  session.form(FORM);
  await until(() => papers().form);
  const kind = (n) => papers().form.fields.find((f) => f.n === n)?.kind;
  session.field(2, "Guardian's name");
  session.field(4, 'पिता का नाम');
  session.field(5, 'Aadhaar number');
  session.field(6, 'Signature of guardian');
  session.field(7, 'Village');
  assert.deepEqual([2, 4, 5, 6, 7].map(kind), ['name', 'name', 'id', 'sign', 'text']);
});

test('saying a doubted name is right only clears the doubt', async (t) => {
  const { session, papers, until } = await setup(t, { names, noul: () => 0.1 });
  session.form(FORM);
  await until(() => papers().form?.fields[0].doubt);
  session.field(1, 'Name of student');
  assert.deepEqual(papers().form.fields[0], { n: 1, label: 'Name of student', kind: 'name', letters: 'Latin', required: true, ask: 'What is the name?' });
});

test('when a second form is sent, the first one arriving late is ignored', async (t) => {
  let n = 0;
  const { session, papers, until } = await setup(t, { delay: { names: () => (n++ === 0 ? 120 : 0) } });
  session.form(FORM);
  await wait(30);
  session.form({ ...FORM, blanks: [{ n: 9, type: 'box' }] });
  await until(() => papers().form);
  await wait(150);
  assert.deepEqual(papers().form.fields.map((f) => f.n), [9]);
});

test('lists and notes are hidden: asking for one puts nothing on the desk, and the email still works', async (t) => {
  const { session, papers, until } = await setup(t);
  session.say('grocery list, do litre doodh, aur paanch kilo atta. Note likho ki plumber ko bulana hai. Email Ravi about the fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  assert.deepEqual(Object.keys(papers()), ['mail1']);
});

test('a finished number does not swallow the date said after it', async (t) => {
  const { session, papers, until, reads } = await setup(t);
  session.say('email Ravi about 9876543210.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  session.say('25 tareekh ko picnic');
  await until(() => reads().some((r) => newWords(r.prompt) === '25 tareekh ko picnic'));
});

test('a number at the end of a sentence is not joined to one said much later, or to a day after a year', async (t) => {
  const { session, papers, until, reads } = await setup(t, {}, { times: { ...TIMES, carry: 100 } });
  session.say('email Ravi about room 4021.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  await wait(120);
  session.say('25 log aayenge');
  await until(() => reads().some((r) => newWords(r.prompt) === '25 log aayenge'));
  session.say('janm 2014');
  await until(() => reads().some((r) => newWords(r.prompt) === 'janm 2014'));
  await wait(20);
  session.say('25 tareekh');
  await until(() => reads().some((r) => newWords(r.prompt) === '25 tareekh'));
});

test('a number said two digits at a time, with long pauses, is hidden as soon as it is clearly one', async (t) => {
  const { session, until, reads } = await setup(t);
  for (const pair of ['number 98', '76', '54', '32', '10']) {
    const before = reads().length;
    session.say(pair);
    await until(() => reads().length > before);
    await wait(15);
  }
  assert.match(newWords(reads().at(-1).prompt), /^NUM\d$/);
});

test('taking the form off the desk takes its answers with it', async (t) => {
  const { session, value, papers, until } = await setup(t, { names });
  session.form(FORM);
  await until(() => papers().form);
  session.say('Aarav Sharma class six.');
  await until(() => value('form', '1') === 'Aarav Sharma');
  session.clearForm();
  assert.equal(papers().form, undefined);
});

test('a new photo never shows the old form\'s answers, even when it cannot be read', async (t) => {
  let n = 0;
  const { fake, session, sent, value, papers, until } = await setup(t, { names: (p) => (n++ === 0 ? names(p) : '') });
  session.form(FORM);
  await until(() => papers().form);
  session.say('Aarav Sharma class six.');
  await until(() => value('form', '1') === 'Aarav Sharma');
  fake.delay.names = 60;
  session.form(FORM);
  session.say('Rohan class seven.');
  await until(() => sent.some((m) => m.type === 'form' && m.state === 'failed'));
  assert.equal(papers().form, undefined);
});

test('words being read at the very moment the form arrives still reach it', async (t) => {
  let slow = 0;
  const { session, value, papers, until } = await setup(t, { names, delay: { names: 20, read: () => slow } });
  session.form(FORM);
  slow = 80;
  session.say('Aarav Sharma class five nahi six.');
  await until(() => papers().form);
  slow = 0;
  await until(() => value('form', '1') === 'Aarav Sharma' && value('form', '2') === '6');
});

test('a person\'s blank named by hand is still checked for spelling, and a designation can be filled', async (t) => {
  const { session, papers, until } = await setup(t, { names });
  session.form(FORM);
  await until(() => papers().form);
  const kind = (n) => papers().form.fields.find((f) => f.n === n)?.kind;
  session.field(1, 'Pupil');
  session.field(4, 'Father');
  session.field(5, 'Father / Guardian');
  session.field(6, 'पिता');
  session.field(7, 'Designation');
  session.field(8, 'Father\'s phone');
  assert.deepEqual([1, 4, 5, 6, 7, 8].map(kind), ['name', 'name', 'name', 'name', 'text', 'text']);
});

test('safety kinds do not depend on the model noticing them', async (t) => {
  const { session, papers, until } = await setup(t, { names: () => '1 | Father\'s name | text | Latin | no | -\n2 | Aadhaar number | number | Latin | no | -\n3 | Signature | text | Latin | no | -' });
  session.form(FORM);
  await until(() => papers().form);
  assert.deepEqual(papers().form.fields.map((f) => f.kind), ['name', 'id', 'sign']);
});

test('the more people talk, the less often each is read in the middle of a sentence', async (t) => {
  const count = async (people) => {
    const budget = new Budget({ read: 500, draft: 500 });
    budget.people = people;
    const { session, reads } = await setup(t, {}, { budget, times: { ...TIMES, gap: 40 } });
    let words = 'email Ravi about';
    for (let i = 0; i < 40; i++) { session.typing(words += ` thing${i}`); await wait(10); }
    return reads().length;
  };
  const [alone, crowded] = [await count(1), await count(5)];
  assert.ok(alone >= 6, `${alone} readings alone`);
  assert.ok(crowded >= 1 && crowded <= 4, `${crowded} readings in a crowd`);
});

test('in a crowd the last readings of the minute are kept for finished sentences', async (t) => {
  const budget = new Budget({ read: 8, draft: 5 });
  budget.people = 5;
  const { session, reads, value, until } = await setup(t, {}, { budget });
  session.typing('email Ravi about fees');
  await wait(60);
  assert.equal(reads().length, 0);
  session.say('email Ravi about fees.');
  await until(() => value('mail1', 'to') === 'Ravi');
});

test('in a crowd the last letters of the minute are kept for finished sentences', async (t) => {
  const budget = new Budget({ read: 500, draft: 8 });
  budget.people = 5;
  const { fake, session, value, until } = await setup(t, {}, { budget });
  const drafts = () => fake.requests.filter((r) => r.kind === 'draft');
  session.typing('email Ravi about the school fees will come late this month');
  await until(() => value('mail1', 'about'));
  await wait(60);
  assert.equal(drafts().length, 0);
  session.say('email Ravi about the school fees will come late this month.');
  await until(() => drafts().length === 1, 'the letter');
});

test('in a crowd the last letters of the minute wait for whoever has finished talking', async (t) => {
  const budget = new Budget({ read: 500, draft: 5 });
  budget.people = 5;
  const { fake, session, papers, until } = await setup(t, {}, { budget });
  const drafts = () => fake.requests.filter((r) => r.kind === 'draft');
  session.say('email Ravi about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  await wait(60);
  assert.equal(drafts().length, 0);
  session.stop();
  await until(() => drafts().length === 1, 'the letter');
});

test('a letter starts while they are still talking, and leaves requests for the one at the pause', async (t) => {
  const budget = new Budget({ read: 500, draft: 5 });
  const { fake, session, until } = await setup(t, {}, { budget, times: { ...TIMES, sketch: 30 } });
  const drafts = () => fake.requests.filter((r) => r.kind === 'draft');
  session.typing('email Ravi about I want to write a');
  await wait(60);
  assert.equal(drafts().length, 0, 'nothing to write yet');
  let words = 'email Ravi about the school fees will come late this month';
  session.typing(words);
  await until(() => drafts().length === 1, 'a letter');
  for (let i = 0; i < 12; i++) { session.typing(words += ` thing${'abcdefghijkl'[i]}`); await wait(40); }
  assert.ok(drafts().length <= 2, `${drafts().length} letters while talking`);
  session.say(`${words}.`);
  await until(() => drafts().at(-1).prompt.includes('thingl'), 'the whole letter');
});

test('while a letter is being written again, the old text is not offered as finished', async (t) => {
  const { fake, session, sent, papers, until } = await setup(t);
  session.say('email Ravi about fees.');
  await until(() => sent.some((m) => m.type === 'draft' && m.done));
  fake.delay.draft = 60;
  const from = sent.length;
  session.say('email about the holiday');
  await until(() => /holiday/.test(papers().mail1.blanks.about.value) && papers().mail1.blanks.about.stage === 'ink');
  await wait(10);
  assert.deepEqual(sent.slice(from).filter((m) => m.type === 'draft'), [{ type: 'draft', id: 'mail1', again: true }]);
});

test('nothing more is written on a letter once it is approved', async (t) => {
  const { fake, session, sent, until } = await setup(t, { delay: { draft: 60 } });
  session.say('email Ravi about fees.');
  await until(() => fake.requests.some((r) => r.kind === 'draft'));
  session.lock('mail1', true);
  await wait(100);
  assert.ok(!sent.some((m) => m.type === 'draft' && m.text));
  session.lock('mail1', false);
  await until(() => sent.some((m) => m.type === 'draft' && m.done));
});

test('when Sarvam says it is too busy, the words wait instead of being lost', async (t) => {
  const { session, sent, value, papers, until } = await setup(t, { fail: { read: [429, 429, 429] } });
  session.say('email Ravi about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  assert.equal(value('mail1', 'to'), 'Ravi');
  assert.ok(!sent.some((m) => m.type === 'trouble'));
});

test('a second form starts empty, instead of getting what was said for the first', async (t) => {
  const { session, value, papers, until, reads } = await setup(t, { names });
  session.form(FORM);
  await until(() => papers().form);
  session.say('Aarav Sharma class six.');
  await until(() => papers().form.blanks['1']?.stage === 'ink');
  session.clearForm();
  session.say('Rohan Verma.');
  await wait(60);
  session.form(FORM);
  await until(() => value('form', '1') === 'Rohan Verma');
  await wait(60);
  assert.equal(value('form', '2'), undefined);
  session.say('class five.');
  await until(() => value('form', '2') === '5');
  assert.ok(reads().slice(-2).every((r) => !/Aarav/.test(r.prompt)), 'nor sees it as background: the real model put the birth date of one person on the form of the next');
});

test('a day the model only names reaches the calendar as a date', async (t) => {
  const { session, value, until } = await setup(t, { read: () => 'event1.what=Picnic\nevent1.when=next friday' });
  session.say('agle Friday ko picnic');
  await until(() => value('event1', 'when'));
  assert.equal(value('event1', 'when'), '2027-01-01');
});

test('an email asks for the form only when a form was mentioned or is on the desk', async (t) => {
  const read = () => 'mail1.to=Priya\nmail1.about=kal nahi aaungi\nmail1.attach=form';
  const plain = await setup(t, { read });
  plain.session.say('Priya ko email kar do ki main kal nahi aaungi, yeh information de do');
  await plain.until(() => plain.papers().mail1?.blanks.to.stage === 'ink');
  assert.equal(plain.value('mail1', 'attach'), undefined);
  for (const words of ['yeh form Priya ko email kar do', 'यह फॉर्म Priya को email कर दो', 'ये फ़ॉर्म Priya को भेज दो', 'यह फार्म Priya को भेज दो']) {
    const { session, value, papers, until } = await setup(t, { read });
    session.say(words);
    await until(() => papers().mail1?.blanks.to.stage === 'ink');
    assert.equal(value('mail1', 'attach'), 'form', words);
  }
});

test('"isko Priya ko email kar do" carries the form even when the model forgets it', async (t) => {
  const { session, value, papers, until } = await setup(t, { names, read: () => 'mail1.to=Priya\nmail2.to=Ravi\nmail2.about=kal chhutti hai' });
  session.form(FORM);
  await until(() => papers().form);
  session.say('Isko Priya ko email kar do aur Ravi ko email karo ki kal chhutti hai');
  await until(() => papers().mail2?.blanks.about?.stage === 'ink');
  assert.equal(value('mail1', 'attach'), 'form');
  assert.equal(value('mail2', 'attach'), undefined, 'only the email it was said about');
});

test('on the email page a date is not added, and the person is told where dates go', async (t) => {
  const { fake, session, sent, papers, value, until } = await setup(t, { read: () => 'mail1.to=Ravi\nmail1.about=fees\nevent1.what=picnic\nevent1.when=friday' }, {}, 'email');
  session.typing('email Ravi about fees aur Friday ko picnic');
  await until(() => value('mail1', 'to') === 'Ravi');
  assert.ok(!sent.some((m) => m.type === 'trouble'), 'not while they are still talking');
  session.say('email Ravi about fees aur Friday ko picnic calendar mein daal do');
  await until(() => sent.some((m) => m.type === 'trouble'));
  assert.deepEqual(Object.keys(papers()), ['mail1']);
  assert.match(sent.find((m) => m.type === 'trouble').message, /^Dates have their own page/);
  fake.read = () => 'mail1.to=Priya';
  session.say('no wait, Priya');
  await until(() => value('mail1', 'to') === 'Priya');
  assert.equal(sent.findLast((m) => m.type === 'trouble').message, '', 'it goes once the next sentence belongs here');
});

test('on the email page no email can wait for a form that is not there', async (t) => {
  const { session, sent, papers, until } = await setup(t, { read: () => 'mail1.to=Ravi\nmail1.attach=form' }, {}, 'email');
  session.say('yeh form Ravi ko email kar do');
  await until(() => sent.some((m) => m.type === 'trouble'));
  assert.equal(papers().mail1.blanks.attach, undefined);
  assert.match(sent.find((m) => m.type === 'trouble').message, /^Forms have their own page/);
});

test('on the email page only a real date is sent elsewhere, also when the pause brings no new words', async (t) => {
  const { fake, session, sent, papers, value, until } = await setup(t, { read: () => 'mail1.to=Ravi\nevent1.when=tomorrow' }, {}, 'email');
  session.say('email Ravi, kal 10 tareekh hai');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  assert.ok(!sent.some((m) => m.type === 'trouble'), 'saying what day it is asks for nothing');
  fake.read = () => 'mail1.to=Priya\nevent1.what=picnic\nevent1.when=friday';
  session.typing('Priya ko, aur Friday ko picnic');
  await until(() => value('mail1', 'to') === 'Priya');
  await wait(20); // that reading ends, and the pause uses it again
  session.say('Priya ko, aur Friday ko picnic');
  await until(() => sent.some((m) => m.type === 'trouble'));
  assert.match(sent.find((m) => m.type === 'trouble').message, /^Dates have their own page/);
});

test('on the date page an email is not started', async (t) => {
  const { session, sent, papers, value, until } = await setup(t, { read: () => 'mail1.to=Ravi\nevent1.what=picnic\nevent1.when=friday' }, {}, 'date');
  session.say('Friday ko picnic, Ravi ko email karo');
  await until(() => value('event1', 'what') === 'picnic' && sent.some((m) => m.type === 'trouble'));
  assert.deepEqual(Object.keys(papers()), ['event1']);
});

/** The microphone is on, so Saaras decides where a sentence is cut. */
async function listening(t, options, more) {
  const all = await setup(t, options, more);
  await all.session.stop();
  all.session.talk({ today: '2026-12-24', language: 'hi-IN' });
  await all.until(() => all.fake.listeners.length === 1);
  await wait(20);
  return all;
}

test('a breath in the middle of a sentence does not cut it in two', async (t) => {
  const { fake, papers, value, until, reads } = await listening(t);
  fake.final('Ravi ko email kar do');
  await until(() => value('mail1', 'to') === 'Ravi');
  assert.notEqual(papers().mail1.blanks.to.stage, 'ink', 'it shows at once, but may still change');
  fake.final('ki main kal nahi aaunga.');
  await until(() => papers().mail1.blanks.about?.stage === 'ink');
  assert.equal(newWords(reads().at(-1).prompt), 'Ravi ko email kar do ki main kal nahi aaunga.');
});

test('at the pause, words that were already read are not read again', async (t) => {
  const { fake, papers, until, reads } = await listening(t);
  fake.final('email Ravi about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  assert.equal(reads().length, 1);
});

test('an address nobody said is not put on an email', async (t) => {
  const { session, value, until } = await setup(t, { read: (p) => `mail1.to=Ravi\nmail1.address=${/Ravi@/.test(newWords(p)) ? 'ravi@example.com' : 'ki@example.com'}` });
  session.say('Ravi ko email karo ki @example.com');
  await until(() => value('mail1', 'to') === 'Ravi');
  assert.equal(value('mail1', 'address'), undefined);
  session.say('address hai, Ravi@example.com.');
  await until(() => value('mail1', 'address') === 'ravi@example.com');
});

test('a card does not lose its title when the next reading gives only the day', async (t) => {
  const { session, value, papers, until } = await setup(t, { read: (p) => (/calendar/.test(newWords(p)) ? 'event1.when=friday' : 'event1.what=Picnic\nevent1.when=friday') });
  session.typing('Friday ko picnic');
  await until(() => value('event1', 'what') === 'Picnic');
  await wait(20); // the first reading ends
  session.say('Friday ko picnic calendar mein daal do.');
  await until(() => papers().event1?.blanks.when.stage === 'ink');
  assert.equal(value('event1', 'what'), 'Picnic');
});

test('a card made from half a word never flashes by, and a real one still comes while they talk', async (t) => {
  const { session, sent, papers, until, reads } = await setup(t, { read: (p) => {
    const words = newWords(p);
    return /picnic/.test(words) ? 'event1.what=Picnic\nevent1.when=friday' : /Fri/.test(words) ? 'mail2.to=Fri' : 'mail1.to=Ravi';
  } });
  session.typing('email Ravi');
  await until(() => papers().mail1);
  session.say('email Ravi.');
  await until(() => papers().mail1.blanks.to.stage === 'ink');
  const from = reads().length;
  session.typing('Fri');
  await until(() => reads().length > from);
  await wait(20);
  session.typing('Friday ko picnic');
  await wait(60);
  session.typing('Friday ko picnic calendar mein daal do');
  await until(() => papers().event1);
  assert.notEqual(papers().event1.blanks.what.stage, 'ink');
  assert.ok(!sent.some((m) => m.type === 'desk' && m.papers.mail2));
});

test('a lone "aur" waits for what comes after it, and changes nothing by itself', async (t) => {
  const { fake, papers, until, reads } = await listening(t);
  fake.final('email Ravi about fees.');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  const from = reads().length;
  fake.final('और');
  await wait(120);
  assert.equal(reads().length, from);
  fake.final('Friday ko picnic calendar mein');
  await until(() => papers().event1?.blanks.what.stage === 'ink');
  assert.equal(newWords(reads().at(-1).prompt), 'और Friday ko picnic calendar mein');
});

test('pressing Stop finishes at once, without waiting for a pause', async (t) => {
  const { fake, session, papers, until } = await listening(t, {}, { times: { ...TIMES, settle: 5000 } });
  fake.final('email Ravi about fees.');
  await until(() => papers().mail1);
  await wait(40); // the reading ends, and only the pause is left to wait for
  assert.notEqual(papers().mail1.blanks.to.stage, 'ink');
  await session.stop();
  await until(() => papers().mail1.blanks.to.stage === 'ink');
});

test('"this form" as the message means the form goes with the email', async (t) => {
  const { session, value, papers, until } = await setup(t, { read: () => 'mail1.to=Priya\nmail1.about=यह form' });
  session.say('यह form Priya को email कर दो');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  assert.equal(value('mail1', 'attach'), 'form');
  assert.equal(value('mail1', 'about'), undefined);
});

test('"isko bhej do" sends the form that is on the desk', async (t) => {
  const { session, value, papers, until } = await setup(t, { read: () => 'mail1.to=Priya' });
  session.form(FORM);
  await until(() => papers().form);
  session.say('Isko Priya ko bhej do');
  await until(() => papers().mail1?.blanks.to.stage === 'ink');
  assert.equal(value('mail1', 'attach'), 'form');
});

test('a name from the examples is not written unless it was said', async (t) => {
  let answer = 'mail1.to=Sunil sir\nmail1.about=kal chutti hai';
  const { session, value, papers, until } = await setup(t, { read: () => answer });
  session.say('kal chutti hai, email karo');
  await until(() => papers().mail1?.blanks.about.stage === 'ink');
  assert.equal(value('mail1', 'to'), undefined);
  session.say('सुनिल सर को');
  await until(() => value('mail1', 'to') === 'Sunil sir');
  answer = 'event1.what=Examination\nevent1.when=friday';
  session.say('Friday को एग्जामिनेशन calendar में डाल दो');
  await until(() => value('event1', 'what') === 'Examination');
});

/** Says each sentence with a pause after it, while the model answers what the real one did in the recording of 28 Dec. */
async function saysInTurn(t, turns, page = 'email') {
  const at = (words) => turns.findLast(([said]) => said === words)?.[1] ?? 'none';
  const here = await setup(t, { read: (prompt) => at(newWords(prompt)) }, {}, page);
  for (const [words] of turns) {
    here.session.say(words);
    await here.until(() => here.sent.some((m) => m.type === 'words' && m.said === words), words);
  }
  return here;
}

test('a long email keeps everything, even when the model writes only the newest words or starts another email', async (t) => {
  const { papers, value } = await saysInTurn(t, [
    ['मैं राहुल बोल रहा हूँ। और मुझे एक email लिखनी है।', 'mail1.to=Rahul'],
    ['चौबे साहब को कि मैं birthday पे आ नहीं सकता हूँ।', 'mail2.to=Chauhan sir\nmail2.about=मैं birthday पे आ नहीं सकता हूँ'],
    ['And I have a meeting scheduled as well.', 'mail1.language=Hindi\nevent1.what=meeting schedule'],
    ['Please collect the gift.', 'mail1.about=Please collect the gift.'],
    ['Happy Birthday बेटा।', 'mail2.to=Chaube sir\nmail2.about=Happy Birthday बेटा।'],
    ['Your Jaju Aryan.', 'mail3.to=Chaube sir\nmail3.about=Your Jaju Aryan.'],
  ]);
  assert.deepEqual(Object.keys(papers()), ['mail1']);
  assert.equal(value('mail1', 'to'), 'Chaube sir');
  assert.equal(value('mail1', 'about'), 'मैं birthday पे आ नहीं सकता हूँ. And I have a meeting scheduled as well. Please collect the gift. Happy Birthday बेटा।');
  assert.equal(value('mail1', 'me'), 'Jaju Aryan');
  assert.equal(value('mail1', 'language'), undefined);
});

test('who is speaking is remembered for an email they ask for after a pause, and makes none by itself', async (t) => {
  const { sent, value } = await saysInTurn(t, [['मैं राहुल बोल रहा हूँ।', 'mail1.to=Rahul'], ['Priya को email कर दो।', 'mail1.to=Priya']], 'form');
  assert.equal(sent.filter((m) => m.type === 'desk').some((m) => m.papers.mail1 && !m.papers.mail1.blanks.to), false);
  assert.equal(value('mail1', 'to'), 'Priya');
  assert.equal(value('mail1', 'me'), 'Rahul');
});

test('a message misheard at first does not stay once Saaras corrects it', async (t) => {
  const { session, value, until, reads } = await setup(t, { read: (prompt) => (/मछली/.test(newWords(prompt)) ? 'mail1.to=Priya\nmail1.about=और मछली एक' : 'mail1.to=Priya') });
  session.typing('Priya को email और मछली एक');
  await until(() => value('mail1', 'about'));
  session.say('Priya को email और मुझे एक');
  await until(() => value('mail1', 'to') && !value('mail1', 'about'));
  assert.doesNotMatch(reads().at(-1).prompt, /YOUR LAST ANSWER/);
});

test('when Sarvam is too busy at the end of a long talk, the letter waits and still gets written', async (t) => {
  const { fake, session, sent, value, until } = await setup(t);
  fake.fail.draft = [429, 429, 429, 429];
  session.say('email Ravi about fees.');
  await until(() => sent.some((m) => m.type === 'draft' && m.done), 'the letter');
  assert.equal(sent.some((m) => m.failed), false);
  fake.fail.read = [500, 500];
  session.say('Plumber aayega.');
  await until(() => value('mail1', 'about') === 'fees. Plumber aayega.', 'words the model never read');
});

test('a Hindi word left in an English letter is written in English letters', async (t) => {
  const { session, sent, until } = await setup(t, { draft: () => `Subject: Hi\n\nHello {name},\n\nHappy Birthday बेटा!\n\nRegards,\n{me}` });
  session.say('email Ravi about the birthday.');
  await until(() => sent.some((m) => m.type === 'draft' && m.done));
  assert.match(sent.findLast((m) => m.type === 'draft' && m.done).text, /Happy Birthday beta!/);
});

test('an email is signed by whoever said their name before asking for it, in one breath', async (t) => {
  const { session, value, until } = await setup(t);
  session.say('main Rahul bol raha hoon, email Ravi about fees.');
  await until(() => value('mail1', 'me') === 'Rahul', 'the name');
  assert.equal(value('mail1', 'to'), 'Ravi');
});

for (const [language, stayed] of [['Hindi', 'Trial Balance का काम Account Check करना होता है।'], ['Tamil', 'Trial Balance வேலை Account சரி பார்க்க வேண்டும்.']]) test(`a letter that stayed in ${language} is written again, and never shown whole`, async (t) => {
  const letters = [stayed, 'The trial balance checks the account.'];
  const { session, sent, until } = await setup(t, { draft: () => `Subject: Trial balance\n\nHello {name},\n\n${letters.shift()}\n\nRegards,\n{me}` });
  session.say('email Ravi about the trial balance.');
  await until(() => sent.some((m) => m.type === 'draft' && m.done));
  assert.match(sent.findLast((m) => m.type === 'draft' && m.done).text, /checks the account/);
  assert.equal(sent.some((m) => m.type === 'draft' && /karana|करना|வேண்டும்/.test(m.text)), false);
});

test('a sentence the reading makes nothing of is kept in the email, unless it was said to someone in the room', async (t) => {
  const { fake, value, session, sent, until } = await saysInTurn(t, [['Ravi sir ko email karo ki main kal nahi aaunga.', 'mail1.to=Ravi sir\nmail1.about=main kal nahi aaunga']]);
  const say = async (words) => { session.say(words); await until(() => sent.some((m) => m.type === 'words' && m.said === words), words); return value('mail1', 'about'); };
  fake.noul = () => 0.3;
  assert.equal(await say('Baaki sab theek hai.'), 'main kal nahi aaunga. Baaki sab theek hai.');
  fake.noul = () => 0.9;
  assert.equal(await say('Mummy, main aa raha hoon.'), 'main kal nahi aaunga. Baaki sab theek hai.');
  fake.fail.judge = [500, 500, 500];
  assert.equal(await say('Laptop mere paas hai.'), 'main kal nahi aaunga. Baaki sab theek hai. Laptop mere paas hai.');
});

test('what they say as the subject is kept in the email', async (t) => {
  const { value } = await saysInTurn(t, [['Rahul ko email karo, subject hai ki phone lena hai to paise bhej de aur content likho ki iPhone 17 lena hai.', 'mail1.to=Rahul\nmail1.about=iPhone 17 lena hai\nmail1.subject=phone lena hai to paise bhej de']]);
  assert.equal(value('mail1', 'about'), 'phone lena hai to paise bhej de. iPhone 17 lena hai');
  assert.equal(value('mail1', 'subject'), undefined);
});

test('a subject the reading cut short is taken from their own words', async (t) => {
  const words = 'राहुल को लिखनी है मुझे email और मेरे email का subject है कि मुझे एक phone order करना है तो उसके लिए मुझे पैसे भेज दे और उसके अंदर content लिखो कि मुझे iPhone 17 order करना है।';
  for (const subject of ['\nmail1.subject=मुझे एक phone order करना', '']) {
    const { value } = await saysInTurn(t, [[words, `mail1.to=Rahul\nmail1.about=मुझे iPhone 17 order करना है${subject}`]]);
    assert.equal(value('mail1', 'about'), 'मुझे एक phone order करना है तो उसके लिए मुझे पैसे भेज दे. मुझे iPhone 17 order करना है');
  }
});

test('a subject said plainly is the subject, whatever the reading makes of it', async (t) => {
  const words = 'I have to send this email to Devi. Subject is a quick update. How are you doing?';
  for (const answer of ['mail1.about=How are you doing?', 'mail1.about=a quick update. How are you doing?\nmail1.subject=Catching up', 'mail1.about=Subject is a quick update. How are you doing?\nmail1.subject=a quick update']) {
    const { value } = await saysInTurn(t, [[words, `mail1.to=Devi\n${answer}`]]);
    assert.equal(value('mail1', 'subject'), 'a quick update', answer);
    assert.equal(value('mail1', 'about'), 'How are you doing?', answer);
  }
});

test('a subject said after a pause is not added to the message', async (t) => {
  const { value } = await saysInTurn(t, [['Email Devi that I will be late.', 'mail1.to=Devi\nmail1.about=I will be late'], ['Subject is running late.', 'mail1.about=running late']]);
  assert.equal(value('mail1', 'subject'), 'running late');
  assert.equal(value('mail1', 'about'), 'I will be late');
});

test('"Thanks, Arman" after a pause signs the email and stays out of the message', async (t) => {
  const { value } = await saysInTurn(t, [['Email Devi that I will be late.', 'mail1.to=Devi\nmail1.about=I will be late'], ['Just ping me. Thanks, Arman.', 'mail1.about=Just ping me. Thanks, Arman.']]);
  assert.equal(value('mail1', 'about'), 'I will be late. Just ping me.');
  assert.equal(value('mail1', 'me'), 'Arman');
});

test('a subject nobody said is left out', async (t) => {
  const { value } = await saysInTurn(t, [['Rahul ko email karo ki iPhone 17 lena hai.', 'mail1.to=Rahul\nmail1.about=iPhone 17 lena hai\nmail1.subject=Birthday party']]);
  assert.equal(value('mail1', 'about'), 'iPhone 17 lena hai');
});

test('a form answer the reading takes for the message goes on the form', async (t) => {
  const { fake, session, value, until, sent } = await setup(t, { names });
  await session.form(FORM);
  fake.names = names;
  fake.read = () => 'form.1=Diya Mehta\nmail1.to=Rohan sir\nmail1.attach=form';
  session.say('Diya Mehta. Yeh form Rohan sir ko email kar do.');
  await until(() => value('mail1', 'to') === 'Rohan sir');
  await until(() => sent.some((m) => m.type === 'words' && m.said));
  // With the email in sight the real model says "message". Shown only the form, it finds the blank.
  fake.read = (prompt) => (prompt.includes('mail1.to') ? 'mail1.about=Diya Mehta. Usko dhool se allergy hai.' : 'form.2=dhool se allergy');
  session.say('Usko dhool se allergy hai.');
  await until(() => value('form', '2') === 'dhool se allergy');
  assert.equal(value('mail1', 'about'), undefined);
});

test('what was said beside a form answer is kept for the email', async (t) => {
  const { fake, session, value, until, sent } = await setup(t, { names });
  await session.form(FORM);
  fake.read = () => 'mail1.to=Rohan sir\nmail1.attach=form';
  session.say('Yeh form Rohan sir ko email kar do.');
  await until(() => sent.some((m) => m.type === 'words' && m.said));
  fake.read = (prompt) => (prompt.includes('mail1.to') ? 'mail1.about=Usko dhool se allergy hai aur bus nahi chahiye.' : 'form.2=dhool se allergy hai');
  session.say('Usko dhool se allergy hai aur bus nahi chahiye.');
  await until(() => value('form', '2') === 'dhool se allergy hai');
  assert.equal(value('mail1', 'about')?.replace(/\.$/, ''), 'bus nahi chahiye');
});

test('someone the form is about is nobody to write to, and what was said of them goes on the form', async (t) => {
  const { fake, session, value, until, papers } = await setup(t, { names });
  await session.form(FORM);
  fake.read = (prompt) => (prompt.includes('Diya Mehta. Usko') ? 'form.1=Diya Mehta\nmail1.to=Usko' : 'form.2=yes');
  session.say('Diya Mehta. Usko dhool se allergy hai.');
  await until(() => value('form', '2') === 'dhool se allergy hai');
  assert.equal(value('form', '1'), 'Diya Mehta');
  assert.equal(papers().mail1, undefined);
});

test('a message said with a form on the desk stays a message', async (t) => {
  const { fake, session, value, until, sent } = await setup(t, { names });
  await session.form(FORM);
  fake.read = () => 'mail1.to=Rohan sir\nmail1.attach=form';
  session.say('Yeh form Rohan sir ko email kar do.');
  await until(() => sent.some((m) => m.type === 'words' && m.said));
  fake.read = (prompt) => (prompt.includes('mail1.to') ? 'mail1.about=Main kal nahi aa paungi.' : 'event1.what=Main kal nahi aa paungi');
  session.say('Main kal nahi aa paungi.');
  await until(() => value('mail1', 'about') === 'Main kal nahi aa paungi.');
});

test('a correction of the name keeps what else was corrected', async (t) => {
  const first = ['Farhan bhai ko likho ki woh projector saath le aaye.', 'mail1.to=Farhan bhai\nmail1.about=woh projector saath le aaye'];
  for (const about of ['', '\nmail1.about=woh projector saath le aaye']) {
    const { value } = await saysInTurn(t, [first, ['Nahi, Farhan nahi, Imran ko bhejo, aur projector ki zaroorat nahi hai.', `mail1.to=Imran${about}`]]);
    assert.equal(value('mail1', 'to'), 'Imran');
    assert.equal(value('mail1', 'about'), 'woh projector saath le aaye. Nahi, projector ki zaroorat nahi hai');
  }
  const { value } = await saysInTurn(t, [first, ['Arre nahi nahi sorry, Imran ko bhejo.', 'mail1.to=Imran']]);
  assert.equal(value('mail1', 'about'), 'woh projector saath le aaye');
});

const LETTER = 'Tarang Health Cover\n21 December 2026\nClaim no. THC/26/40817\nPlease send them by 8 January 2027.\nclaims@taranghealth.example';
const answerLetter = async (t, options = {}) => {
  const all = await setup(t, { text: LETTER, ...options }, {}, 'reply');
  await all.session.letter({ photo: PHOTO, language: 'hi-IN', today: '2026-12-28' });
  return all;
};

test('a letter starts a reply to its sender, and a date for the last day', async (t) => {
  const { sent, value, papers } = await answerLetter(t);
  assert.equal(value('mail1', 'to'), 'Tarang Health Cover');
  assert.equal(value('mail1', 'address'), 'claims@taranghealth.example');
  assert.equal(value('event1', 'when'), '2027-01-08');
  assert.equal(papers().mail1.blanks.to.stage, 'ink');
  assert.equal(sent.findLast((m) => m.type === 'letter').facts.reference, 'THC/26/40817');
});

test('everything said on the reply page is the answer, and it is written while they talk', async (t) => {
  const { fake, session, sent, value, until, reads } = await answerLetter(t);
  session.typing('Discharge summary main parso tak bhej dungi aur cheque');
  await until(() => sent.some((m) => m.type === 'draft' && m.id === 'mail1'), 'a letter before they finish');
  session.say('Discharge summary main parso tak bhej dungi aur cheque saath hai.');
  await until(() => value('mail1', 'about') === 'Discharge summary main parso tak bhej dungi aur cheque saath hai.');
  session.say('Mera number wahi hai.');
  await until(() => value('mail1', 'about')?.endsWith('Mera number wahi hai.'));
  assert.match(value('mail1', 'about'), /^Discharge summary/);
  assert.equal(value('mail1', 'to'), 'Tarang Health Cover');
  assert.equal(reads().length, 0, 'nothing to work out, so 105B is only asked for the letter');
  assert.ok(!fake.requests.some((r) => r.kind === 'draft' && r.prompt.includes('40817')), 'its number is hidden too');
  await until(() => fake.requests.some((r) => r.kind === 'draft' && /THE LETTER:\nAbout: claim for Meera Sharma/.test(r.prompt)));
});

test('an answer said before the letter was read is kept', async (t) => {
  const { session, value, until } = await setup(t, { text: LETTER, delay: { letter: 60 } }, {}, 'reply');
  const reading = session.letter({ photo: PHOTO, language: 'hi-IN', today: '2026-12-28' });
  session.say('Papers kal bhej dungi.');
  await until(() => value('mail1', 'about') === 'Papers kal bhej dungi.');
  await reading;
  assert.equal(value('mail1', 'to'), 'Tarang Health Cover');
  assert.equal(value('mail1', 'about'), 'Papers kal bhej dungi.');
});

test('with no letter to answer, the reply page writes an email like the email page', async (t) => {
  const { value, session, until, reads } = await saysInTurn(t, [['Doctor Sharma ko email karo ki reports 30 January tak bhej dein.', 'mail1.to=Doctor Sharma\nmail1.about=reports 30 January tak bhej dein']], 'reply');
  assert.equal(value('mail1', 'to'), 'Doctor Sharma');
  assert.equal(value('mail1', 'about'), 'reports 30 January tak bhej dein');
  const before = reads().length;
  session.letter({ photo: PHOTO, language: 'hi-IN', today: '2026-12-28' });
  session.say('Papers bhi kal bhej dungi.');
  await until(() => value('mail1', 'about')?.endsWith('Papers bhi kal bhej dungi.'));
  assert.equal(reads().length, before, 'from the photo on, everything said is the answer');
});

test('after a letter that could not be read, the reply page writes an email', async (t) => {
  const { session, value, until } = await setup(t, { text: LETTER, fail: { letter: 503 }, read: () => 'mail1.to=Ravi sir\nmail1.about=main late hoon' }, {}, 'reply');
  await session.letter({ photo: PHOTO, language: 'hi-IN', today: '2026-12-28' });
  session.say('Ravi sir ko email karo ki main late hoon.');
  await until(() => value('mail1', 'to') === 'Ravi sir');
});

test('a last day that has gone by, or that the print does not have, makes no date', async (t) => {
  const late = await setup(t, { text: LETTER }, {}, 'reply');
  await late.session.letter({ photo: PHOTO, language: 'hi-IN', today: '2027-02-01' });
  assert.equal(late.papers().event1, undefined);
  const { papers } = await answerLetter(t, { text: 'Tarang Health Cover' });
  assert.equal(papers().event1, undefined);
});

test('a letter that cannot be read says so', async (t) => {
  const { sent } = await answerLetter(t, { fail: { letter: 503 } });
  assert.equal(sent.at(-1).state, 'failed');
});

test('"mere ko" is nobody to write to', async (t) => {
  const { papers } = await saysInTurn(t, [['haan mere ko ek email likhni hai.', 'mail1.to=Main']]);
  assert.equal(papers().mail1?.blanks.to, undefined);
});

test('once an email is signed, talk in the room stays out even when the reading takes it for the message', async (t) => {
  const { fake, value, session, sent, until } = await saysInTurn(t, [
    ['Ravi sir ko email karo ki main kal nahi aaunga.', 'mail1.to=Ravi sir\nmail1.about=main kal nahi aaunga'],
    ['Regards, Aryaman.', 'none'],
  ]);
  assert.equal(value('mail1', 'me'), 'Aryaman');
  const say = async (words) => { session.say(words); await until(() => sent.some((m) => m.type === 'words' && m.said === words), words); };
  fake.noul = () => 0.8;
  fake.read = (prompt) => `mail2.to=Ravi sir\nmail2.about=${newWords(prompt)}`;
  session.typing('Chai ban gayi');
  await wait(60);
  await say('Chai ban gayi kya.');
  assert.equal(value('mail1', 'about'), 'main kal nahi aaunga');
  assert.equal(sent.some((m) => m.type === 'desk' && /Chai/.test(JSON.stringify(m))), false); // not for a moment either
  fake.noul = () => 0.7;
  await say('Parso bhi nahi aaunga.');
  assert.equal(value('mail1', 'about'), 'main kal nahi aaunga. Parso bhi nahi aaunga.');
  fake.noul = () => 0.9;
  fake.read = () => 'mail1.to=Priya madam';
  await say('Nahi, Priya madam ko bhejna.'); // about the email, whatever Clef thinks
  assert.equal(value('mail1', 'to'), 'Priya madam');
});

test('a number is nobody to write to', async (t) => {
  const { papers } = await saysInTurn(t, [['attaees ka kaam dekhna hai.', 'mail1.to=28']]);
  assert.deepEqual(papers(), {});
});

const PHONES = { marked: FORM.marked, blanks: [1, 2, 3, 4].map((n) => ({ n, type: 'box' })) };
const phones = () => "1 | Name of student | name | Latin | yes | What is the name?\n2 | Father's name | name | Latin | no | தந்தையின் பெயர் என்ன?\n3 | Emergency phone | number | Latin | no | அவசர தொலைபேசி எண் என்ன?\n4 | Aadhaar number | id | Latin | no | -";
/** A voice talk with a form on the desk, up to the first question the app asks aloud. */
async function asked(t, { typed = [], read, names: named = phones }) {
  const all = await setup(t, { names: named });
  const { fake, session, sent, papers, until } = all;
  await session.stop();
  session.talk({ today: '2026-12-24', language: 'ta-IN' });
  await until(() => fake.listeners.length === 1);
  await wait(20);
  await session.form(PHONES);
  for (const blank of typed) session.hand('form', blank);
  fake.read = () => 'form.1=Arun Kumar';
  fake.final('Arun Kumar.');
  await until(() => sent.some((m) => m.type === 'ask'));
  fake.read = read;
  const rest = async () => { await wait(260); return Object.fromEntries(Object.entries(papers().form.blanks).map(([n, { value }]) => [n, value])); };
  return { ...all, rest };
}

test('a phone number said in two pieces, with a digit too many, never lands in the Aadhaar blank', async (t) => {
  const { fake, rest, reads } = await asked(t, { typed: ['2'], read: (prompt) => { // as the real model did
    const numbers = newWords(prompt).match(/NUM\d+|\d{3,}/g) ?? [];
    return /QUESTION JUST ASKED/.test(prompt) ? numbers.map((n, i) => `form.${i ? 4 : 3}=${n}`).join('\n') : numbers.map((n) => `form.4=${n}`).join('\n') || 'none';
  } });
  fake.final('98765.');
  await wait(110);
  fake.final('432101.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 3: '98765432101' });
  assert.ok(!reads().some((r) => /432101/.test(r.prompt)));
});

test('a number the model puts in the Aadhaar blank answers the question that was asked', async (t) => {
  const { fake, rest } = await asked(t, { typed: ['2'], read: () => 'form.4=NUM1' });
  fake.final('number 98765432101.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 3: '98765432101' });
});

test('a bare number answers a question about a number without asking the model, which once answered in no shape at all', async (t) => {
  const { fake, rest, reads } = await asked(t, { typed: ['2'], read: () => '98765' });
  const before = reads().length;
  fake.final('98765.');
  await wait(110);
  fake.final('43210.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 3: '9876543210' });
  assert.equal(reads().length, before);
});

test('an Aadhaar number is still taken when they say that is what it is', async (t) => {
  const { fake, rest } = await asked(t, { typed: ['2'], read: () => 'form.4=NUM1' });
  fake.final('ஆதார் எண் 1234 5678 9012.');
  assert.equal((await rest())[4], '123456789012');
});

test('a number is nobody\'s name, and the person is told it went nowhere', async (t) => {
  const { fake, rest, sent } = await asked(t, { read: () => 'form.2=NUM1' });
  fake.final('98765432101.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar' });
  assert.match(sent.findLast((m) => m.type === 'trouble').message, /number/);
});

test('the app\'s own question is not written down as the answer, and the real answer still is', async (t) => {
  const { fake, rest, reads } = await asked(t, { read: (prompt) => `form.2=${newWords(prompt)}` });
  const before = reads().length;
  fake.final('தந்தையின் பெயர் என்ன?');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar' });
  assert.equal(reads().length, before, 'nothing is asked about it');
  fake.final('Ajith');
  assert.equal((await rest())[2], 'Ajith');
  assert.match(reads().at(-1).prompt, /QUESTION JUST ASKED/);
});

test('a hum is no answer', async (t) => {
  const { fake, rest } = await asked(t, { read: () => 'form.2=Arun Kumar' });
  fake.final('ம்ம்.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar' });
});

test('a name said for the form starts no email, not even while it is half said', async (t) => {
  const { fake, rest, sent } = await asked(t, { read: (prompt) => (/Ajith/.test(newWords(prompt)) ? 'form.2=Ajith\nmail1.attach=form' : 'mail1.to=Aj\nmail1.attach=form') });
  fake.partial('Aj');
  await wait(60);
  fake.final('Ajith.');
  assert.equal((await rest())[2], 'Ajith');
  assert.ok(!sent.some((m) => m.type === 'desk' && m.papers.mail1), 'no card ever showed');
});

test('answering a question about a name does not change who an email is for', async (t) => {
  const { fake, rest, value, until } = await asked(t, { read: () => 'mail1.to=Ravi sir\nmail1.attach=form' });
  fake.final('Ravi sir ko email kar do.');
  await until(() => value('mail1', 'to') === 'Ravi sir');
  await wait(200);
  fake.read = () => 'mail1.to=Ajith';
  fake.final('Ajith.');
  await rest();
  assert.equal(value('mail1', 'to'), 'Ravi sir');
});

test('a calendar entry can be cancelled when it is the only thing there', async (t) => {
  const { fake, session, papers, until, sent } = await setup(t);
  fake.read = () => 'event1.what=picnic\nevent1.when=friday';
  session.say('Friday ko picnic calendar mein daal do.');
  await until(() => sent.some((m) => m.type === 'words' && m.said));
  fake.read = () => 'drop event1';
  session.say('picnic rehne do');
  await until(() => papers().event1?.dropped);
  await until(() => sent.filter((m) => m.type === 'words' && m.said).length === 2);
  assert.ok(!sent.some((m) => m.type === 'trouble' && m.message));
});

test('when Sarvam is down or out of credit, the photo is not blamed', async (t) => {
  for (const status of [402, 503]) {
    const { session, sent } = await setup(t, { fail: { letter: status, names: status, parse: status } }, {}, 'reply');
    await session.letter({ photo: PHOTO, language: 'hi-IN', today: '2026-12-28' });
    await session.form(FORM);
    assert.deepEqual(sent.filter((m) => m.state === 'failed').map((m) => [m.type, m.isDown]), [['letter', true], ['form', true]]);
  }
  const { session, sent } = await setup(t, { letter: () => '???' }, {}, 'reply');
  await session.letter({ photo: PHOTO, language: 'hi-IN', today: '2026-12-28' });
  assert.equal(sent.findLast((m) => m.type === 'letter').isDown, false);
});

test('the model is not shown that it dropped something, or "nahi, picnic rehne do" makes it take that back', async (t) => {
  const { fake, session, papers, until, sent, reads } = await setup(t);
  fake.read = () => 'event1.what=picnic\nevent1.when=friday';
  session.say('Friday ko picnic calendar mein daal do.');
  await until(() => sent.some((m) => m.type === 'words' && m.said));
  fake.read = () => 'drop event1';
  session.typing('nahi, picnic rehne');
  await until(() => papers().event1?.dropped);
  session.say('nahi, picnic rehne do yaar');
  await until(() => sent.filter((m) => m.type === 'words' && m.said).length === 2);
  assert.ok(!reads().at(-1).prompt.includes('drop event1'));
});

test('a name with nobody\'s relation said is the student, not the father', async (t) => {
  const { fake, session, value, until, sent } = await setup(t, { names: phones });
  await session.form(PHONES);
  fake.read = () => 'form.2=Arun Kumar';
  session.say('अरुण कुमार, क्लास छह।');
  await until(() => value('form', '1') === 'Arun Kumar');
  assert.equal(value('form', '2'), undefined);
  await until(() => sent.some((m) => m.type === 'words' && m.said));
  fake.read = () => 'form.2=Ajit Kumar';
  session.say('पापा का नाम अजित कुमार।');
  await until(() => value('form', '2') === 'Ajit Kumar');
  assert.equal(value('form', '1'), 'Arun Kumar');
});

const onlyNumber = (n) => (prompt) => [...newWords(prompt).matchAll(/NUM\d+|\d{3,}/g)].map(([found]) => `form.${n}=${found}`).at(-1) ?? 'none';
test('an Aadhaar number said with pauses stays one, also while a phone number is asked for', async (t) => {
  const { fake, rest } = await asked(t, { typed: ['2'], read: onlyNumber(4) });
  for (const piece of ['Aadhaar number 1234.', '5678.', '9012.']) { fake.final(piece); await wait(110); }
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 4: '123456789012' });
});

test('"Aadhaar number baad mein" does not let the phone number asked for next into the Aadhaar blank', async (t) => {
  const { fake, rest, sent, until } = await asked(t, { read: () => 'none' });
  fake.final('Aadhaar number baad mein dunga.');
  await until(() => sent.filter((m) => m.type === 'ask').length === 2);
  fake.read = onlyNumber(4);
  fake.final('mera number 98765432101 hai.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 3: '98765432101' });
});

test('a phone number said while the form is still being read does not land in the Aadhaar blank', async (t) => {
  const { fake, session, value, sent, until } = await setup(t, { names: phones });
  fake.read = onlyNumber(4);
  session.say('mera number 98765432101 hai.');
  await until(() => sent.some((m) => m.type === 'words' && m.said));
  await session.form(PHONES);
  await until(() => sent.some((m) => m.type === 'trouble' && /number/.test(m.message)));
  assert.equal(value('form', '4'), undefined);
});

test('with a form on the desk, more of an email\'s message is kept even when the model calls it a second email', async (t) => {
  const { fake, session, value, papers, until } = await setup(t, { names: phones });
  await session.form(PHONES);
  fake.read = () => 'mail1.to=Ravi sir\nmail1.about=main kal nahi aaunga';
  session.say('Ravi sir ko email karo ki main kal nahi aaunga.');
  await until(() => value('mail1', 'about') && papers().mail1.blanks.about.stage === 'ink');
  fake.read = () => 'mail2.about=train cancel ho gayi hai';
  session.say('train cancel ho gayi hai.');
  await until(() => /train cancel/.test(value('mail1', 'about')));
});

test('a calendar entry can be asked for while a question waits, and "no, Priya" still moves an email', async (t) => {
  const { fake, rest, value, until } = await asked(t, { read: () => 'event1.what=picnic\nevent1.when=friday' });
  fake.final('வெள்ளிக்கிழமை picnic calendar-ல போடுங்க.');
  await until(() => value('event1', 'what') === 'picnic');
  await rest();
  fake.read = () => 'mail1.to=Ravi sir\nmail1.attach=form';
  fake.final('Ravi sir ko email kar do.');
  await until(() => value('mail1', 'to') === 'Ravi sir');
  await rest();
  fake.read = () => 'mail1.to=Priya';
  fake.final('இல்லை, பிரியா.');
  await until(() => value('mail1', 'to') === 'Priya');
});

test('a number goes into the blank they named, whatever it is called', async (t) => {
  const labels = ['સરનામું', 'ವಿಳಾಸ (ಪಿನ್ ಕೋಡ್ ಸಹಿತ)', 'Aadhaar linked mobile number', 'Samagra ID', 'Driving licence'];
  const { fake, session, value, papers, until, sent } = await setup(t, { names: () => labels.map((l, i) => `${i + 1} | ${l} | ${i > 2 ? 'id' : 'text'} | Latin | no | -`).join('\n') });
  await session.form({ ...FORM, blanks: labels.map((_, i) => ({ n: i + 1, type: 'box' })) });
  assert.deepEqual(papers().form.fields.map((f) => f.kind), ['text', 'text', 'text', 'id', 'id']);
  for (const [n, said] of [[1, '12 Gandhi Road 380001.'], [2, '5 MG Road 560001.'], [3, 'mobile number 98765 43210 hai.'], [4, 'Samagra ID 123456789.'], [5, 'ड्राइविंग लाइसेंस नंबर 4420110012345.']]) {
    const heard = sent.filter((m) => m.type === 'words' && m.said).length;
    fake.read = (prompt) => `form.${n}=${newWords(prompt).match(/NUM\d+(?=\D*$)/)?.[0] ?? ''}`; // the number is held back until it ends
    session.say(said);
    await until(() => value('form', String(n)), said);
    await until(() => sent.filter((m) => m.type === 'words' && m.said).length > heard);
  }
});

test('a number that fits nowhere is told, also when it was read before the pause', async (t) => {
  const { fake, rest, sent } = await asked(t, { read: () => 'form.2=NUM1' });
  fake.partial('mera number 98765432101 hai');
  await wait(60);
  fake.final('mera number 98765432101 hai');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar' });
  assert.match(sent.findLast((m) => m.type === 'trouble')?.message ?? '', /number/);
});

test('a hum before the question does not cancel it', async (t) => {
  const { fake, session, sent, until } = await setup(t, { names: phones });
  await session.stop();
  session.talk({ today: '2026-12-24', language: 'ta-IN' });
  await until(() => fake.listeners.length === 1);
  await wait(20);
  await session.form(PHONES);
  fake.read = () => 'form.1=Arun Kumar';
  fake.final('Arun Kumar.');
  await wait(80);
  fake.final('hmm.');
  await until(() => sent.some((m) => m.type === 'ask'), 'the question');
});

test('the end of a phone number joins its start, however long they looked for it', async (t) => {
  const { fake, session, rest } = await asked(t, { typed: ['2'], read: () => 'none' });
  session.times.carry = 50;
  fake.final('98765.');
  await wait(200);
  fake.final('432101.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 3: '98765432101' });
});

test('the next digits of a number go where its first ones went, whatever the model says', async (t) => {
  const { fake, session, papers, until, sent, reads } = await setup(t, { names: phones });
  await session.form(PHONES);
  fake.read = () => 'form.4=1234';
  session.say('Aadhaar number 1234.');
  const settled = (n) => until(() => sent.filter((m) => m.type === 'words' && m.said).length === n);
  await settled(1);
  fake.read = () => 'form.2=NUM1\nform.3=NUM1';
  const before = reads().length;
  session.say('5678.'); await settled(2);
  session.say('9012.'); await settled(3);
  assert.deepEqual(Object.entries(papers().form.blanks).map(([n, { value }]) => [n, value]), [['4', '123456789012']]);
  assert.equal(reads().length, before, 'no model is asked');
});

test('"Papa ka naam", half said, is nobody\'s name', async (t) => {
  const { fake, rest, sent } = await asked(t, { read: (prompt) => (/Rakesh/.test(newWords(prompt)) ? 'form.2=Rakesh' : 'form.2=Papa ka naam') });
  fake.partial('Papa ka naam');
  await wait(60);
  fake.final('Papa ka naam.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar' });
  fake.final('Rakesh.');
  assert.equal((await rest())[2], 'Rakesh');
  assert.ok(!sent.some((m) => m.type === 'desk' && m.papers.form?.blanks[2]?.value.startsWith('Papa')));
});

test('a street address is nobody\'s name', async (t) => {
  const { session, papers, until, sent } = await setup(t, { names: phones, read: () => 'form.1=Rahul Mehta\nform.2=22 Park Street, Denver' });
  await session.form(PHONES);
  session.say('Rahul Mehta, 22 Park Street, Denver.');
  await until(() => sent.some((m) => m.type === 'words' && m.said));
  assert.deepEqual(Object.entries(papers().form.blanks).map(([n, { value }]) => [n, value]), [['1', 'Rahul Mehta']]);
});

test('"आधार नंबर", a pause, then the digits: they go there, even if the model calls them a name', async (t) => {
  const { fake, session, value, until, sent } = await setup(t, { names: phones });
  await session.form(PHONES);
  fake.read = () => 'none';
  session.say('आधार नंबर।');
  await until(() => sent.some((m) => m.type === 'words' && m.said));
  fake.read = () => 'form.2=1234';
  session.say('1234.');
  await until(() => value('form', '4') === '1234');
  assert.equal(value('form', '2'), undefined);
  assert.ok(!sent.some((m) => m.type === 'trouble' && m.message));
});

/** What the line above the typing box says: the last note or question. */
const line = (sent) => { const m = sent.findLast(({ type }) => type === 'trouble' || type === 'ask'); return m?.message ?? m?.text; };

test('the note about a number that went nowhere goes once a number has its blank, and not before', async (t) => {
  const { fake, session, sent, value } = await setup(t, { names: phones });
  await session.form(PHONES);
  const says = async (words, read) => { fake.read = () => read; session.say(words); await wait(260); };
  await says('Arun Kumar.', 'form.1=Arun Kumar');
  await says('98765432101', 'form.2=NUM1');
  assert.match(line(sent), /not what it is for/);
  await says('papa ka naam Ajith', 'form.2=Ajith');
  assert.match(line(sent), /not what it is for/, 'the number is still missing');
  await says('phone number 98765432101', 'form.3=NUM1');
  assert.equal(value('form', '3'), '98765432101');
  assert.equal(line(sent), '');
});

test('the note about a number goes when they type in the form instead', async (t) => {
  const { fake, session, sent } = await setup(t, { names: phones });
  await session.form(PHONES);
  fake.read = () => 'form.2=NUM1';
  session.say('98765432101');
  await wait(260);
  assert.match(line(sent), /not what it is for/);
  session.hand('form', '3');
  assert.equal(line(sent), '');
});

test('taking back the note about a number never wipes the question that came after it', async (t) => {
  const { fake, session, sent, until } = await asked(t, { read: () => 'form.2=NUM1' });
  fake.final('98765432101.');
  await until(() => sent.some((m) => m.type === 'trouble' && /not what it is for/.test(m.message)));
  await until(() => sent.at(-1).type === 'asked' && line(sent) !== sent.find((m) => m.type === 'ask').text, 'the next question');
  const question = line(sent);
  session.hand('form', '4');
  assert.equal(line(sent), question);
});

const school = () => "1 | Name of student | name | Latin | yes | பேரு என்ன?\n2 | Class and section | text | Latin | yes | எந்த கிளாஸ், எந்த செக்ஷன்?\n3 | Father's name | name | Latin | no | அப்பா பேரு என்ன?\n4 | Address | text | Latin | no | அட்ரஸ் என்ன?";
const askedFor = (sent) => sent.filter((m) => m.type === 'ask').map((m) => m.n);
/** As the real model did: a town goes to the address once the question is gone, and to the class while it waits. */
const townOrClass = (prompt) => {
  const words = newWords(prompt);
  if (/தென்காசி/.test(words)) return /QUESTION JUST ASKED/.test(prompt) ? 'form.2=தென்காசி' : 'form.4=தென்காசி';
  return /10 C/.test(words) ? `form.2=10 C${/Rajesh/.test(words) ? '\nform.3=Rajesh' : ''}` : 'none';
};

test('"ten C" heard as the town of Thenkasi goes nowhere, and the class is asked for again', async (t) => {
  const { fake, rest, sent, until } = await asked(t, { names: school, read: townOrClass });
  assert.deepEqual(askedFor(sent), [2]);
  fake.final('தென்காசி.');
  await until(() => askedFor(sent).length === 2, 'the same question again');
  assert.deepEqual(askedFor(sent), [2, 2]);
  assert.ok(!sent.some((m) => m.type === 'desk' && JSON.stringify(m.papers).includes('தென்காசி')), 'it never showed');
  fake.final('10 C.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 2: '10 C' });
  assert.deepEqual(askedFor(sent), [2, 2, 3]);
});

test('a town written on the address instead of the class goes nowhere either', async (t) => {
  const { fake, rest, sent } = await asked(t, { names: school, read: () => 'form.4=Thenkasi' });
  fake.final('தென்காசி.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar' });
  assert.deepEqual(askedFor(sent).slice(0, 2), [2, 2]);
});

test('a stray sound does not end the question about the class', async (t) => {
  const { fake, rest, reads } = await asked(t, { names: school, read: townOrClass });
  fake.final('அது வந்து.');
  await wait(80); // settled, and not asked again yet
  fake.final('தென்காசி.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar' });
  assert.match(reads().find((r) => /தென்காசி/.test(newWords(r.prompt))).prompt, /QUESTION JUST ASKED/);
});

test('the class is asked for three times at most, and not again after "later"', async (t) => {
  const { fake, sent, until } = await asked(t, { names: school, read: townOrClass });
  for (const times of [2, 3]) {
    fake.final('தென்காசி.');
    await until(() => askedFor(sent).length === times, `question ${times}`);
  }
  fake.final('தென்காசி.');
  await until(() => askedFor(sent).length === 4, 'the next question');
  assert.deepEqual(askedFor(sent), [2, 2, 2, 3]);
  const other = await asked(t, { names: school, read: () => 'none' });
  other.fake.final('அப்புறம் சொல்றேன்.');
  await other.until(() => askedFor(other.sent).length === 2, 'the next question');
  assert.deepEqual(askedFor(other.sent), [2, 3]);
});

test('more than the class can be said when the class is asked for', async (t) => {
  const { fake, rest } = await asked(t, { names: school, read: townOrClass });
  fake.final('10 C, Rajesh.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 2: '10 C', 3: 'Rajesh' });
});

test('an answer to another blank they speak of is kept, and the class is still asked for', async (t) => {
  const { fake, rest, sent } = await asked(t, { names: school, read: () => 'form.3=Rajesh\nform.4=Gandhi Nagar' });
  fake.final('அப்பா பேரு Rajesh, Gandhi Nagar.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 3: 'Rajesh', 4: 'Gandhi Nagar' });
  assert.deepEqual(askedFor(sent).slice(0, 2), [2, 2]);
});

/** A voice talk with an empty form, before anyone has said a word. */
async function silent(t, named, read) {
  const all = await setup(t, { names: named });
  await all.session.stop();
  all.session.talk({ today: '2026-12-24', language: 'ta-IN' });
  await all.until(() => all.fake.listeners.length === 1);
  all.fake.read = read;
  await all.session.form(PHONES);
  return all;
}

test('the name is asked for first, before anything has been said', async (t) => {
  const { fake, sent, papers, until } = await silent(t, school, () => 'form.3=Arun Kumar'); // the real model chose the father, 3 times in 3
  await until(() => sent.some((m) => m.type === 'ask'), 'the first question');
  assert.deepEqual(askedFor(sent), [1]);
  fake.final('Arun Kumar.');
  await until(() => Object.values(papers().form.blanks)[0]?.stage === 'ink', 'an answer');
  assert.deepEqual(Object.keys(papers().form.blanks), ['1']);
  await until(() => askedFor(sent).length === 2, 'the next question');
  assert.deepEqual(askedFor(sent), [1, 2]);
});

test('the name comes first even when it is not the first blank on the paper', async (t) => {
  const { sent, until } = await silent(t, () => "1 | Admission number | number | Latin | no | நம்பர் என்ன?\n2 | Father's name | name | Latin | no | அப்பா பேரு என்ன?\n3 | Name of student | name | Latin | yes | பேரு என்ன?\n4 | Class | text | Latin | no | எந்த கிளாஸ்?", () => 'none');
  await until(() => sent.some((m) => m.type === 'ask'), 'the first question');
  assert.deepEqual(askedFor(sent), [3]);
});

test('the name is also asked for when talking starts after the form was read, but not of someone who types', async (t) => {
  const { fake, session, sent, papers, until } = await setup(t, { names: school });
  await session.form(PHONES);
  await until(() => papers().form);
  await wait(200);
  assert.deepEqual(askedFor(sent), []);
  await session.stop();
  session.talk({ today: '2026-12-24', language: 'ta-IN' });
  await until(() => fake.listeners.length === 1);
  await until(() => sent.some((m) => m.type === 'ask'), 'the first question');
  assert.deepEqual(askedFor(sent), [1]);
});

test('a name the model leaves in Indian letters is written in English ones on an English form', async (t) => {
  const { fake, rest } = await asked(t, { read: () => 'form.2=ராஜேஷ்' });
  fake.final('ராஜேஷ்.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 2: 'Rajesh' });
});

test('a name first taken for an email is not lost, because the model is not shown that answer again', async (t) => {
  const { fake, sent, papers, until } = await silent(t, school, (prompt) => (/YOUR LAST ANSWER[^]*mail1\.to=Arun/.test(prompt) || !/\.$/.test(newWords(prompt)) ? 'mail1.to=Arun Kumar' : 'form.1=Arun Kumar'));
  await until(() => sent.some((m) => m.type === 'ask'), 'the first question');
  fake.partial('Arun Kumar');
  await wait(60);
  fake.final('Arun Kumar.');
  await until(() => papers().form.blanks[1]?.value === 'Arun Kumar', 'the name');
  assert.ok(!sent.some((m) => m.type === 'desk' && m.papers.mail1));
});

test('what was thrown away as no class does not come back later as the address', async (t) => {
  const { fake, rest, reads, sent, until } = await asked(t, { names: school, read: (prompt) => {
    const words = newWords(prompt);
    if (/Rajesh/.test(words)) return `form.3=Rajesh${/தென்காசி/.test(prompt) ? '\nform.4=Thenkasi' : ''}`; // the real model did, 1 time in 6
    return townOrClass(prompt);
  } });
  fake.final('தென்காசி.');
  await until(() => askedFor(sent).length === 2, 'the same question again');
  fake.final('10 C.');
  await until(() => askedFor(sent).at(-1) === 3, 'the next question');
  fake.final('Rajesh.');
  assert.deepEqual(await rest(), { 1: 'Arun Kumar', 2: '10 C', 3: 'Rajesh' });
  assert.match(reads().at(-1).prompt, /10 C/, 'what did answer is still background');
});

test('a name already heard stays on the form when a later reading leaves it out', async (t) => {
  const { fake, session, value, papers, until } = await setup(t, { names: school });
  await session.form(PHONES);
  await until(() => papers().form);
  fake.read = (prompt) => (/six/.test(newWords(prompt)) ? 'form.2=6' : 'form.1=Arjun Menon');
  session.typing('Arjun Menon');
  await until(() => value('form', '1') === 'Arjun Menon', 'the name');
  session.say('Arjun Menon, class six.');
  await until(() => papers().form.blanks[2]?.stage === 'ink', 'the class');
  assert.equal(value('form', '1'), 'Arjun Menon');
});

test('a name that turns out to be someone else\'s, or was taken back, is not kept', async (t) => {
  for (const [first, then, answer, left] of [
    ['Ramesh', 'Ramesh Menon papa ka naam hai.', 'form.3=Ramesh Menon', { 3: 'Ramesh Menon' }],
    ['Ramesh', 'Ramesh sir ko email kar do.', 'mail1.to=Ramesh sir', {}],
    ['Arjun', 'Arun Kumar.', 'form.1=Arun Kumar', { 1: 'Arun Kumar' }],
    ['Arjun', 'Class six.', 'form.2=6', { 2: '6' }],
  ]) {
    const { fake, session, value, papers, until } = await setup(t, { names: school });
    await session.form(PHONES);
    await until(() => papers().form);
    fake.read = (prompt) => (newWords(prompt) === first ? `form.1=${first}` : answer);
    session.typing(first);
    await until(() => value('form', '1') === first, first);
    session.say(then);
    await wait(250);
    assert.deepEqual(Object.fromEntries(Object.entries(papers().form.blanks).map(([n, b]) => [n, b.value])), left, then);
  }
});
