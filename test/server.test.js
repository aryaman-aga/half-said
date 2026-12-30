import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { WebSocket } from 'ws';
import { createSarvam } from '../server/sarvam.js';
import { createApp } from '../server/index.js';
import { Budget } from '../server/session.js';
import { startFake } from './fake-sarvam.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64')}`;
const FORM = { type: 'form', marked: [JPEG], blanks: [{ n: 1, type: 'box' }] };
const TALK = { type: 'talk', today: '2026-12-24', language: 'hi-IN' };

async function setup(t, limits, options) {
  const fake = await startFake(options);
  const budget = new Budget({ read: 45, draft: 10 });
  const app = createApp({ sarvam: createSarvam({ key: 'secret-key', base: fake.base, pollMs: 2 }), limits, budget });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  const host = `127.0.0.1:${app.address().port}`;
  t.after(() => { fake.close(); app.closeAllConnections(); app.close(); });
  async function join(headers = {}, query = '') {
    const ws = new WebSocket(`ws://${host}/desk${query}`, { origin: `http://${host}`, headers });
    const got = [];
    ws.on('message', (data, isBinary) => got.push(isBinary ? { type: 'sound', data } : JSON.parse(data)));
    await once(ws, 'open');
    t.after(() => ws.terminate());
    const tell = (m) => ws.send(JSON.stringify(m));
    const until = async (type, check = () => true) => {
      for (let i = 0; i < 300; i++) { const m = got.find((x) => x.type === type && check(x)); if (m) return m; await wait(5); }
      assert.fail(`no ${type}. Got ${JSON.stringify(got).slice(0, 400)}`);
    };
    return { ws, got, tell, until };
  }
  return { fake, host, join, budget };
}

test('the page is served, and nothing outside public is', async (t) => {
  const { host } = await setup(t);
  const page = await fetch(`http://${host}/`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(page.headers.get('content-security-policy'), /base-uri 'none'; form-action 'self'/);
  assert.match(page.headers.get('strict-transport-security'), /max-age=\d{8}/);
  for (const file of ['index', 'desk', 'account', 'privacy']) {
    const [, rule] = readFileSync(`public/${file}.html`, 'utf8').match(/<style>(.*)<\/style>/) ?? [];
    assert.match(rule ?? '', /@view-transition/, `${file}: pages fade into each other`);
    assert.ok(page.headers.get('content-security-policy').includes(createHash('sha256').update(rule).digest('base64')), `${file}: the policy lets its one inline style through`);
  }
  for (const path of ['/../server/index.js', '/%2e%2e/.env', '/.env', '/server/index.js']) assert.equal((await fetch(`http://${host}${path}`)).status, 404, path);
  assert.equal((await fetch(`http://${host}/`, { method: 'POST' })).status, 405);
});

test('the form, the email and the date each have an address', async (t) => {
  const { host } = await setup(t);
  for (const page of ['form', 'email', 'date']) {
    const answer = await fetch(`http://${host}/${page}`);
    assert.equal(answer.status, 200, page);
    assert.match(answer.headers.get('content-type'), /^text\/html/);
    assert.match(await answer.text(), /which\.js/);
  }
  assert.equal((await fetch(`http://${host}/emails`)).status, 404);
  assert.match(await (await fetch(`http://${host}/privacy`)).text(), /Where your papers go/);
});

test('typed words become a paper, from start to finish', async (t) => {
  const { join } = await setup(t);
  const { tell, until, got } = await join();
  tell({ ...TALK, typed: true });
  await until('talking');
  tell({ type: 'typing', text: 'email Ravi about fees' });
  tell({ type: 'say', text: 'email Ravi about fees, no wait, Priya' });
  await until('desk', (m) => m.papers.mail1?.blanks.to?.value === 'Priya' && m.papers.mail1.blanks.to.stage === 'ink');
  assert.ok(!JSON.stringify(got).includes('secret-key'));
});

test('five people talk at once, and the sixth is let in when one of them stops', async (t) => {
  const { join, budget } = await setup(t);
  const people = await Promise.all(Array.from({ length: 7 }, () => join()));
  const [, , third, , , sixth, seventh] = people;
  for (const who of people.slice(0, 5)) { who.tell({ ...TALK, typed: true }); await who.until('talking'); }
  assert.equal(budget.people, 5, 'they share the requests');
  sixth.tell(TALK);
  await sixth.until('queue', (m) => m.ahead === 1);
  seventh.tell(TALK);
  await seventh.until('queue', (m) => m.ahead === 2);
  third.tell({ type: 'stop' });
  await sixth.until('talking');
  await seventh.until('queue', (m) => m.ahead === 1);
  assert.ok(!seventh.got.some((m) => m.type === 'talking'));
  for (const [i, name] of [[0, 'Ravi'], [1, 'Priya']]) people[i].tell({ type: 'say', text: `email ${name} about fees.` });
  for (const [i, name] of [[0, 'Ravi'], [1, 'Priya']]) await people[i].until('desk', (m) => m.papers.mail1?.blanks.to?.value === name);
  assert.ok(!JSON.stringify(people[0].got).includes('Priya'), 'nobody sees the words of another');
});

test('when only one may talk, the next is let in when they stop', async (t) => {
  const { join } = await setup(t, { atOnce: 1 });
  const a = await join();
  const b = await join();
  const c = await join();
  a.tell(TALK);
  await a.until('talking');
  b.tell(TALK);
  await b.until('queue', (m) => m.ahead === 1);
  c.tell(TALK);
  await c.until('queue', (m) => m.ahead === 2);
  a.tell({ type: 'stop' });
  await b.until('talking');
  await c.until('queue', (m) => m.ahead === 1);
  b.ws.terminate();
  await c.until('talking');
});

test('leaving the queue lets the others move up', async (t) => {
  const { join } = await setup(t, { atOnce: 1 });
  const a = await join();
  const b = await join();
  const c = await join();
  a.tell(TALK);
  await a.until('talking');
  b.tell(TALK);
  await b.until('queue');
  c.tell(TALK);
  await c.until('queue', (m) => m.ahead === 2);
  b.tell({ type: 'stop' });
  await c.until('queue', (m) => m.ahead === 1);
  a.tell({ type: 'stop' });
  await c.until('talking');
  assert.ok(!b.got.some((m) => m.type === 'talking'));
});

test('another site cannot use the desk', async (t) => {
  const { host } = await setup(t);
  const ws = new WebSocket(`ws://${host}/desk`, { origin: 'https://evil.example' });
  const [error] = await once(ws, 'error');
  assert.match(error.message, /403/);
});

test('daily limits hold for talks and for forms', async (t) => {
  const { join } = await setup(t, { talksPerVisitor: 1, formsPerVisitor: 1 });
  const { tell, until, got } = await join();
  tell(TALK);
  await until('talking');
  tell({ type: 'stop' });
  await until('stopped');
  tell(TALK);
  await until('refused', (m) => m.what === 'talk');
  tell(FORM);
  await until('form', (m) => m.state === 'ready');
  tell(FORM);
  await until('refused', (m) => m.what === 'form');
  assert.equal(got.filter((m) => m.type === 'talking').length, 1);
});

test('the limit is counted for the visitor behind a proxy only when the proxy is trusted', async (t) => {
  const { join } = await setup(t, { talksPerVisitor: 1, trustProxy: true });
  for (const ip of ['1.1.1.1', '2.2.2.2']) {
    const v = await join({ 'x-forwarded-for': ip });
    v.tell(TALK);
    await v.until('talking');
    v.ws.terminate();
  }
});

test('sound sent faster than anyone can speak is dropped', async (t) => {
  const { fake, join } = await setup(t);
  const { ws, tell, until } = await join();
  tell(TALK);
  await until('talking');
  for (let i = 0; i < 300; i++) ws.send(Buffer.alloc(3200));
  await wait(150);
  assert.ok(fake.listeners[0].bytes < 32 * 7000, `${fake.listeners[0].bytes} bytes`);
});

test('nonsense and oversized claims do not bring the server down', async (t) => {
  const { join, fake } = await setup(t);
  const { ws, tell, until, got } = await join();
  ws.send('not json');
  for (const m of [null, 5, {}, { type: 'say' }, { type: 'typing', text: 7 }, { type: 'hand', id: '__proto__', blank: 'x' }, { type: 'hand', id: 'mail1', blank: {} }, { type: 'lock', id: 'constructor', on: true },
    { type: 'talk', today: 'yesterday; drop', language: 'hi-IN' }, { type: 'talk', today: '2026-12-24', language: '../..' }, { type: 'talk', today: '2026-12-24', language: 'constructor' },
    { type: 'form' }, { ...FORM, marked: JPEG }, { ...FORM, marked: [] }, { ...FORM, marked: [JPEG, JPEG, JPEG] }, { ...FORM, marked: [JPEG, 'https://evil.example/x.jpg'] }, { ...FORM, marked: ['data:image/jpeg;base64,AAAA'] }, { ...FORM, blanks: [] }, { ...FORM, blanks: [{ n: 'x', type: 'box' }] }, { ...FORM, blanks: Array(500).fill({ n: 1, type: 'box' }) },
    { type: 'field', n: 1, label: {} }]) tell(m);
  await wait(50);
  assert.equal(fake.requests.length, 0);
  assert.ok(!got.some((m) => m.type === 'talking'));
  tell({ ...TALK, typed: true });
  await until('talking');
});

test('someone can talk in Tamil', async (t) => {
  const { join, fake } = await setup(t);
  const { tell, until } = await join();
  tell({ ...TALK, language: 'ta-IN' });
  await until('talking');
  await wait(50);
  assert.equal(fake.listeners[0].query.get('language_code'), 'ta-IN');
});

test('starting again straight after stopping works, even while the last words are still coming back', async (t) => {
  const { join } = await setup(t);
  const { tell, until, got } = await join();
  tell(TALK);
  await until('talking');
  await wait(30);
  tell({ type: 'stop' });
  tell({ ...TALK, typed: true });
  await until('stopped');
  for (let i = 0; i < 60 && got.filter((m) => m.type === 'talking').length < 2; i++) await wait(5);
  assert.equal(got.filter((m) => m.type === 'talking').length, 2);
});

test('"New email" starts again with nothing left over, and the turn is not lost', async (t) => {
  const { join } = await setup(t);
  const { tell, until, got } = await join();
  const papersNow = () => Object.values(got.findLast((m) => m.type === 'desk')?.papers ?? {});
  tell({ ...TALK, typed: true });
  await until('talking');
  tell({ type: 'say', text: 'Ravi sir ko email kar do ki fees kal bharunga' });
  await until('desk', (m) => Object.values(m.papers)[0]?.blanks.to?.value === 'Ravi sir');
  tell({ type: 'stop' });
  tell({ type: 'fresh' }); // before the last words have been read
  await until('fresh');
  const from = got.length;
  await wait(60);
  assert.deepEqual(got.slice(from), []); // nothing late from the old email
  tell({ ...TALK, typed: true });
  await until('talking', (m) => got.indexOf(m) >= from);
  tell({ type: 'say', text: 'Priya ko email kar do ki form bhejna hai' });
  await until('desk', (m) => got.indexOf(m) >= from && Object.values(m.papers)[0]?.blanks.to?.value === 'Priya');
  assert.equal(papersNow().length, 1);
});

test('a letter with blanks can be chosen, and only one we have', async (t) => {
  const { join } = await setup(t);
  const { tell, until, got } = await join();
  for (const name of ['constructor', 'form', 7]) tell({ type: 'template', name });
  tell({ type: 'template', name: 'birthday' });
  const { papers } = await until('desk');
  assert.deepEqual(papers, { filled1: { kind: 'filled', type: 'birthday', blanks: {}, hand: [] } });
  tell({ type: 'hand', id: 'filled1', blank: 'msg' });
  await until('desk', (m) => m.papers.filled1.hand.includes('msg'));
  tell({ type: 'fresh' });
  await until('fresh');
  tell({ type: 'template', name: 'leave' });
  await until('desk', (m) => m.papers.filled1.type === 'leave');
  assert.ok(!JSON.stringify(got).includes('constructor'));
});

test('a talk goes on over a new connection, for a host that cuts each one after a few minutes', async (t) => {
  const { host, join } = await setup(t, { moveMs: 240_000 });
  const first = await join();
  const { key, ms } = await first.until('seat');
  assert.equal(ms, 240_000);
  first.tell({ ...TALK, typed: true });
  await first.until('talking');
  first.tell({ type: 'say', text: 'email Ravi about fees,' });
  await first.until('desk', (m) => m.papers.mail1);
  const next = await join({}, `?back=${key}`);
  assert.equal((await next.until('seat')).key, key, 'the same place, to be moved again later');
  first.ws.close();
  await once(first.ws, 'close');
  next.tell({ type: 'say', text: 'no wait, Priya' });
  const { papers } = await next.until('desk', (m) => m.papers.mail1?.blanks.to.value === 'Priya');
  assert.deepEqual(Object.keys(papers), ['mail1'], 'the same email, not a second one');
  const stranger = new WebSocket(`ws://${host}/desk?back=made-up`, { origin: `http://${host}` });
  stranger.on('open', () => stranger.send(Buffer.alloc(7 * 1024 * 1024))); // more than is allowed, and it must not stop the app for everyone
  assert.equal((await once(stranger, 'close'))[0], 4404);
  next.ws.close();
  await once(next.ws, 'close');
  await wait(20);
  const late = new WebSocket(`ws://${host}/desk?back=${key}`, { origin: `http://${host}` });
  assert.equal((await once(late, 'close'))[0], 4404, 'nothing is kept once they have left');
});

test('a host without that limit is never asked to move', async (t) => {
  const { join } = await setup(t);
  const me = await join();
  me.tell(TALK);
  await me.until('talking');
  assert.ok(!me.got.some((m) => m.type === 'seat'));
});
