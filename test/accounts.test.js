import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { PGlite } from '@electric-sql/pglite';
import WebSocket from 'ws';
import { createAccounts } from '../server/accounts.js';
import { createApp } from '../server/index.js';
import { createSarvam } from '../server/sarvam.js';
import { startFake } from './fake-sarvam.js';

const PDF = Buffer.from('%PDF-1.4 a filled form').toString('base64');
const listen = async (server) => { server.listen(0, '127.0.0.1'); await once(server, 'listening'); return `127.0.0.1:${server.address().port}`; };

/** The app with a real database in memory, and a stand-in Google that signs in whoever `claims` says. */
async function setup(t, { db, mostStored } = {}) {
  const claims = { aud: 'our-id', iss: 'https://accounts.google.com', exp: Date.now() / 1000 + 600, sub: 'g1', name: 'Meera Sharma', email: 'meera@example.com' };
  const octocat = { id: 583231, login: 'meera-s', name: 'Meera Sharma', email: null };
  const asked = [];
  const google = createServer(async (req, res) => {
    let body = '';
    for await (const piece of req) body += piece;
    if (req.url === '/user') return res.writeHead(req.headers.authorization === 'Bearer gh-token' ? 200 : 401).end(JSON.stringify(octocat));
    asked.push(Object.fromEntries(new URLSearchParams(body)));
    if (req.url === '/github') return res.end(JSON.stringify(asked.at(-1).code === 'bad' ? { error: 'bad_verification_code' } : { access_token: 'gh-token' }));
    res.end(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.x` }));
  });
  const outside = `http://${await listen(google)}`;
  const fake = await startFake();
  const own = db ?? new PGlite();
  const accounts = createAccounts({ db: own, google: { id: 'our-id', secret: 'our-secret', tokenUrl: `${outside}/token` }, github: { id: 'gh-id', secret: 'gh-secret', tokenUrl: `${outside}/github`, userUrl: `${outside}/user` }, origin: 'https://app.test', mostStored });
  const app = createApp({ sarvam: createSarvam({ key: 'k', base: fake.base, pollMs: 2 }), accounts, countMs: 5 });
  const host = await listen(app);
  t.after(async () => { google.close(); fake.close(); app.closeAllConnections(); app.close(); if (!db) await own.close(); });

  const ask = (path, { cookie, method = 'GET', body, origin = `http://${host}` } = {}) => fetch(`http://${host}${path}`, {
    method, redirect: 'manual', headers: { ...(cookie && { cookie }), ...(method !== 'GET' && { origin }), ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body),
  });
  const cookieOf = (res, name) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
  async function signIn(as = {}) {
    Object.assign(claims, as);
    const start = await ask('/login');
    const state = cookieOf(start, 'hs_state').split(';')[0];
    const done = await ask(`/login/done?code=c1&state=${new URL(start.headers.get('location')).searchParams.get('state')}`, { cookie: state });
    return { start, done, cookie: cookieOf(done, 'hs')?.split(';')[0] };
  }
  const withId = (path, id, password, more) => ask(path, { method: 'POST', body: { id, password }, ...more });
  const loginOf = (res) => cookieOf(res, 'hs')?.split(';')[0];
  const save = (cookie, more = {}) => ask('/api/papers', { cookie, method: 'POST', body: { key: 'k1', kind: 'email', title: 'Fees', to: 'Ravi', address: 'ravi@example.com', subject: 'Fees', body: 'Hello', how: 'Opened in Gmail', ...more } });
  const account = async (cookie) => (await ask('/api/account', { cookie })).json();
  return { host, fake, db: own, asked, octocat, ask, signIn, withId, loginOf, save, account, cookieOf };
}

test('signing in with Google, and logging out', async (t) => {
  const { ask, signIn, asked, db, cookieOf } = await setup(t);
  assert.deepEqual(await (await ask('/api/me')).json(), { on: true, ways: ['google', 'github', 'password'], person: null });
  const { start, done, cookie } = await signIn();
  const to = new URL(start.headers.get('location'));
  assert.equal(to.origin, 'https://accounts.google.com');
  assert.equal(to.searchParams.get('redirect_uri'), 'https://app.test/login/done');
  assert.equal(to.searchParams.get('scope'), 'openid email profile');
  assert.equal(asked[0].client_secret, 'our-secret');
  assert.equal(done.headers.get('location'), '/account');
  assert.match(cookieOf(done, 'hs'), /HttpOnly; Secure; SameSite=Lax/);
  assert.deepEqual((await (await ask('/api/me', { cookie })).json()).person, { name: 'Meera Sharma', email: 'meera@example.com', signOff: 'Regards,\nMeera Sharma', asksFormal: false, writesFormal: false });
  const { rows } = await db.query('select token from sessions');
  assert.ok(!cookie.includes(rows[0].token), 'the database never holds a login that works');
  assert.equal((await ask('/logout', { cookie, method: 'POST' })).status, 204);
  assert.equal((await (await ask('/api/me', { cookie })).json()).person, null, 'the old login is dead, not only forgotten');
});

test('a sign-in that did not start here, or is not meant for us, is refused', async (t) => {
  const { ask, signIn } = await setup(t);
  for (const [path, cookie] of [['/login/done?code=c&state=abc', undefined], ['/login/done?code=c&state=abc', 'hs_state=other'], ['/login/done?code=c&state=', 'hs_state='], ['/login/done?error=access_denied', undefined]]) {
    const res = await ask(path, { cookie });
    assert.equal(res.headers.get('location'), '/account?problem', path);
    assert.ok(!res.headers.getSetCookie().some((c) => c.startsWith('hs=')));
  }
  assert.equal((await signIn({ aud: 'another-app' })).cookie, undefined);
  assert.equal((await signIn({ aud: 'our-id', exp: 1 })).cookie, undefined);
  assert.equal((await signIn({ exp: Date.now() / 1000 + 600, iss: 'https://evil.test' })).cookie, undefined);
});

test('a finished email and form are kept, and opening the same one twice keeps one', async (t) => {
  const { ask, signIn, save, account } = await setup(t);
  const { cookie } = await signIn();
  assert.equal((await save(cookie)).status, 204);
  await save(cookie, { body: 'Hello again' });
  await save(cookie, { key: 'k2', kind: 'form', title: 'Aarav', pdf: PDF });
  const { papers, usage } = await account(cookie);
  assert.deepEqual(papers.map((p) => [p.kind, p.title]), [['form', 'Aarav'], ['email', 'Fees']]);
  assert.equal(papers[1].body, 'Hello again');
  assert.equal(papers[0].pdf, undefined, 'the list does not carry the files');
  assert.equal(usage.emails, 1);
  const file = await ask(`/api/papers/${papers[0].id}`, { cookie });
  assert.equal(file.headers.get('content-type'), 'application/pdf');
  assert.match(file.headers.get('content-disposition'), /^attachment/);
  assert.match(await file.text(), /^%PDF-1\.4 a filled/);
});

test('nobody can see or remove what is not theirs', async (t) => {
  const { ask, signIn, save, account } = await setup(t);
  const meera = (await signIn()).cookie;
  await save(meera, { kind: 'form', pdf: PDF });
  const [{ id }] = (await account(meera)).papers;
  const ravi = (await signIn({ sub: 'g2', name: 'Ravi', email: 'ravi@example.com' })).cookie;
  assert.deepEqual((await account(ravi)).papers, []);
  assert.equal((await ask(`/api/papers/${id}`, { cookie: ravi })).status, 404);
  await ask(`/api/papers/${id}`, { cookie: ravi, method: 'DELETE' });
  await ask('/api/me', { cookie: ravi, method: 'DELETE' });
  assert.equal((await account(meera)).papers.length, 1);
  for (const [path, method, body] of [['/api/account'], [`/api/papers/${id}`], ['/api/papers', 'POST', { key: 'x' }], [`/api/papers/${id}`, 'DELETE'], ['/api/me', 'PUT', {}], ['/api/me', 'DELETE']]) {
    assert.equal((await ask(path, { method, body })).status, 401, `${method} ${path}`);
  }
});

test('another site cannot act for someone who is signed in', async (t) => {
  const { ask, signIn, account, save } = await setup(t);
  const { cookie } = await signIn();
  await save(cookie);
  for (const origin of ['https://evil.test', 'null']) assert.equal((await ask('/api/me', { cookie, method: 'DELETE', origin })).status, 403);
  assert.equal((await account(cookie)).papers.length, 1);
});

test('nonsense is refused, and a wrong number is not an error', async (t) => {
  const { ask, signIn, save, host } = await setup(t);
  const { cookie } = await signIn();
  for (const more of [{ kind: 'note' }, { key: '' }, { body: 'x'.repeat(20_001) }, { body: 'a\0b' }, { title: 7 }, { kind: 'form' }, { kind: 'form', pdf: Buffer.from('<script>').toString('base64') }]) assert.equal((await save(cookie, more)).status, 400, JSON.stringify(more).slice(0, 60));
  for (const id of ['99', 'abc', '99999999999999999999']) assert.equal((await ask(`/api/papers/${id}`, { cookie })).status, 404, id);
  const big = await fetch(`http://${host}/api/papers`, { method: 'POST', headers: { cookie, origin: `http://${host}` }, body: 'x'.repeat(2 * 1024 * 1024) }).then((r) => r.status, () => 413);
  assert.equal(big, 413);
});

test('the name and the sign-off can be changed, and everything can be deleted', async (t) => {
  const { ask, signIn, save, db } = await setup(t);
  const { cookie } = await signIn();
  await save(cookie);
  assert.equal((await ask('/api/me', { cookie, method: 'PUT', body: { name: 'Meera', signOff: 'Dhanyavaad,\nMeera' } })).status, 204);
  assert.equal((await (await ask('/api/me', { cookie })).json()).person.signOff, 'Dhanyavaad,\nMeera');
  await signIn();
  assert.equal((await (await ask('/api/me', { cookie })).json()).person.signOff, 'Dhanyavaad,\nMeera', 'signing in again changes nothing');
  assert.equal((await ask('/api/me', { cookie, method: 'PUT', body: { name: 'M', signOff: 'x'.repeat(501) } })).status, 400);
  assert.equal((await ask('/api/me', { cookie, method: 'DELETE' })).status, 204);
  for (const table of ['people', 'sessions', 'papers', 'usage']) assert.equal((await db.query(`select * from ${table}`)).rows.length, 0, table);
});

test('how it asks and how it writes are kept, and their next form and email follow them', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  // the table as it was before these two could be chosen, with someone in it
  await db.query('create table people (id integer generated always as identity primary key, google_id text not null unique, name text not null, email text not null, sign_off text not null, since timestamptz not null default now())');
  await db.query("insert into people (google_id, name, email, sign_off) values ('g1', 'Meera', 'meera@example.com', 'Meera')");
  const { host, ask, signIn, fake } = await setup(t, { db });
  const { cookie } = await signIn();
  const me = async () => (await (await ask('/api/me', { cookie })).json()).person;
  assert.deepEqual([(await me()).asksFormal, (await me()).writesFormal], [false, false]);
  assert.equal((await ask('/api/me', { cookie, method: 'PUT', body: { name: 'Meera', signOff: 'Meera', asksFormal: true, writesFormal: true } })).status, 204);
  assert.deepEqual([(await me()).asksFormal, (await me()).writesFormal], [true, true]);
  await ask('/api/me', { cookie, method: 'PUT', body: { name: 'Meera S', signOff: 'Meera' } });
  assert.deepEqual([(await me()).name, (await me()).asksFormal, (await me()).writesFormal], ['Meera S', true, true], 'a page opened before these existed changes neither');

  const ws = new WebSocket(`ws://${host}/desk`, { origin: `http://${host}`, headers: { cookie } });
  t.after(() => ws.terminate()); // or a failed check here would leave the run waiting for ever
  await once(ws, 'open');
  const heard = [];
  ws.on('message', (data, isBinary) => { if (!isBinary) heard.push(JSON.parse(data)); });
  const until = async (is) => { for (let i = 0; i < 400 && !heard.some(is); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(heard.some(is)); };
  const photo = 'data:image/jpeg;base64,/9j/AAAA';
  ws.send(JSON.stringify({ type: 'form', marked: [photo], blanks: [{ n: 1, type: 'box' }], language: 'ta-IN' }));
  await until((m) => m.type === 'form' && m.state === 'ready');
  ws.send(JSON.stringify({ type: 'talk', today: '2026-12-28', language: 'hi-IN', typed: true, page: 'form' }));
  await until((m) => m.type === 'talking');
  ws.send(JSON.stringify({ type: 'say', text: 'email Ravi about fees' }));
  await until((m) => m.type === 'draft' && m.done);
  const sent = () => JSON.stringify(fake.requests);
  assert.match(sent(), /short, polite spoken question/);
  assert.match(sent(), /TONE:/);

  await ask('/api/me', { cookie, method: 'PUT', body: { name: 'Meera', signOff: 'Meera', asksFormal: true, writesFormal: false } });
  ws.send(JSON.stringify({ type: 'fresh' }));
  await until((m) => m.type === 'fresh');
  heard.length = fake.requests.length = 0;
  ws.send(JSON.stringify({ type: 'talk', today: '2026-12-28', language: 'hi-IN', typed: true, page: 'form' }));
  await until((m) => m.type === 'talking');
  ws.send(JSON.stringify({ type: 'say', text: 'email Ravi about fees' }));
  await until((m) => m.type === 'draft' && m.done);
  ws.close();
  assert.match(sent(), /WHAT TO SAY:/);
  assert.doesNotMatch(sent(), /TONE:/, 'a choice made in another tab counts from the next "New email"');
});

test('no one can fill the database', async (t) => {
  const { signIn, save, account, ask } = await setup(t, { mostStored: 0 });
  const { cookie } = await signIn();
  assert.equal((await save(cookie, { kind: 'form', pdf: PDF })).status, 507);
  assert.equal((await save(cookie)).status, 507);
  assert.deepEqual((await account(cookie)).papers, []);
  assert.equal((await ask('/api/me', { cookie })).status, 200, 'signing in still works');
});

test('only the newest 30 forms and 100 emails are kept', async (t) => {
  const { signIn, save, account } = await setup(t);
  const { cookie } = await signIn();
  for (let i = 1; i <= 102; i++) await save(cookie, { key: `k${i}`, title: `Email ${i}` });
  for (let i = 1; i <= 31; i++) await save(cookie, { key: `f${i}`, kind: 'form', title: `Form ${i}`, pdf: PDF });
  const { papers } = await account(cookie);
  const kept = (kind) => papers.filter((p) => p.kind === kind).map((p) => p.title);
  assert.deepEqual([kept('email').length, kept('email').at(-1)], [100, 'Email 3']);
  assert.deepEqual([kept('form').length, kept('form').at(-1)], [30, 'Form 2']);
});

test('talking while signed in counts tokens, and someone signed out is not counted', async (t) => {
  const { host, signIn, account, db } = await setup(t);
  const { cookie } = await signIn();
  const talk = async (headers) => {
    const ws = new WebSocket(`ws://${host}/desk`, { origin: `http://${host}`, headers });
    await once(ws, 'open');
    const heard = [];
    ws.on('message', (data, isBinary) => { if (!isBinary) heard.push(JSON.parse(data).type); });
    ws.send(JSON.stringify({ type: 'talk', today: '2026-12-28', language: 'hi-IN', typed: true, page: 'email' }));
    for (let i = 0; i < 200 && !heard.includes('talking'); i++) await new Promise((r) => setTimeout(r, 5));
    ws.send(JSON.stringify({ type: 'say', text: 'email Ravi about fees' }));
    for (let i = 0; i < 200 && !heard.includes('draft'); i++) await new Promise((r) => setTimeout(r, 5));
    ws.close();
    await new Promise((r) => setTimeout(r, 60));
  };
  await talk({});
  assert.equal((await db.query('select * from usage')).rows.length, 0);
  await talk({ cookie });
  assert.ok((await account(cookie)).usage.tokens > 0);
});

test('when the database is down the app still opens', async (t) => {
  const { ask } = await setup(t, { db: { query: async () => { throw Object.assign(new Error('secret words'), { code: 'ECONNREFUSED' }); } } });
  assert.equal((await ask('/email')).status, 200);
  assert.equal((await ask('/api/me', { cookie: 'hs=abc' })).status, 503);
});

test('without its settings the app has no accounts, and says so', async (t) => {
  const fake = await startFake();
  const app = createApp({ sarvam: createSarvam({ key: 'k', base: fake.base }) });
  const host = await listen(app);
  t.after(() => { fake.close(); app.closeAllConnections(); app.close(); });
  assert.deepEqual(await (await fetch(`http://${host}/api/me`)).json(), { on: false, person: null });
  assert.equal((await fetch(`http://${host}/login`, { redirect: 'manual' })).status, 404);
  assert.equal((await fetch(`http://${host}/account`)).status, 200);
});

test('a login ends by itself: with the browser, after 30 quiet minutes, and after 12 hours at the latest', async (t) => {
  const { ask, signIn, save, db, cookieOf } = await setup(t);
  const { done, cookie } = await signIn();
  const isIn = async () => Boolean((await (await ask('/api/me', { cookie })).json()).person);
  const set = (change) => db.query(`update sessions set ${change}`);
  const minutesLeft = async () => (await db.query('select extract(epoch from ends - now())::float / 60 as left from sessions')).rows[0].left;
  assert.doesNotMatch(cookieOf(done, 'hs'), /Max-Age|Expires/i, 'the browser forgets it when it closes');
  assert.ok(await minutesLeft() <= 30);
  await set("ends = now() + interval '1 minute'");
  assert.ok(await isIn());
  assert.ok(await minutesLeft() > 29, 'using the app keeps it');
  await set("ends = now() - interval '1 second'");
  assert.ok(!await isIn(), 'nobody used it');
  assert.equal((await save(cookie)).status, 401);
  await set("ends = now() + interval '30 minutes', since = now() - interval '11 hours'");
  assert.ok(await isIn());
  await set("since = now() - interval '12 hours'");
  assert.ok(!await isIn(), 'even if it was used all day');
});

test('signing in with GitHub gives an account of its own', async (t) => {
  const { ask, signIn, asked, octocat, account, save, cookieOf, loginOf, db } = await setup(t);
  await signIn();
  const start = await ask('/login/github');
  const to = new URL(start.headers.get('location'));
  assert.equal(to.origin + to.pathname, 'https://github.com/login/oauth/authorize');
  assert.equal(to.searchParams.get('client_id'), 'gh-id');
  assert.equal(to.searchParams.get('redirect_uri'), 'https://app.test/login/github/done');
  assert.equal(to.searchParams.get('scope'), null, 'asks for nothing but who they are');
  const cookie = cookieOf(start, 'hs_state').split(';')[0];
  const back = (code, more = {}) => ask(`/login/github/done?code=${code}&state=${to.searchParams.get('state')}`, { cookie, ...more });
  assert.equal(loginOf(await back('c', { cookie: 'hs_state=other' })), undefined, 'did not start here');
  assert.equal(loginOf(await back('bad')), undefined, 'GitHub said no');
  const mine = loginOf(await back('c'));
  assert.equal(asked.at(-1).client_secret, 'gh-secret');
  assert.deepEqual((await (await ask('/api/me', { cookie: mine })).json()).person, { name: 'Meera Sharma', email: 'Meera Sharma', signOff: 'Regards,\nMeera Sharma', asksFormal: false, writesFormal: false }, 'shown by name, because GitHub kept the address private');
  await save(mine);
  octocat.name = null;
  assert.equal((await account(loginOf(await back('c')))).papers.length, 1, 'the same person the next time');
  assert.equal((await db.query('select * from people')).rows.length, 2, 'never joined to a Google account by name or address');
  assert.doesNotMatch(JSON.stringify((await db.query('select * from people')).rows), /gh-token/);
});

test('making an account with an ID and a password, and signing in with it', async (t) => {
  const { ask, withId, loginOf, save, account, db } = await setup(t);
  const made = await withId('/signup', ' Meera.S ', 'purple kite over agra');
  assert.equal(made.status, 204);
  const cookie = loginOf(made);
  assert.deepEqual((await (await ask('/api/me', { cookie })).json()).person, { name: '', email: 'meera.s', signOff: '', asksFormal: false, writesFormal: false });
  await save(cookie);
  await ask('/logout', { cookie, method: 'POST' });
  const again = await withId('/login', 'MEERA.S', 'purple kite over agra');
  assert.equal(again.status, 204);
  assert.equal((await account(loginOf(again))).papers.length, 1);
  assert.equal((await withId('/signup', 'meera.s', 'another long one here')).status, 409, 'taken');
  for (const [id, password] of [['meera.s', 'purple kite over agr'], ['nobody', 'purple kite over agra'], ['meera.s', '']]) {
    const no = await withId('/login', id, password);
    assert.deepEqual([no.status, loginOf(no), await no.text()], [401, undefined, ''], 'the same answer for a wrong password and an ID nobody has');
  }
  const { rows: [{ password }] } = await db.query('select password from people');
  assert.doesNotMatch(password, /purple|kite/, 'only a scrambled password is kept');
});

test('weak passwords and odd IDs are refused, and nobody signs in as a Google person with an empty password', async (t) => {
  const { withId, signIn, db } = await setup(t);
  await signIn();
  for (const [id, password] of [['me', 'purple kite over agra'], ['meera s', 'purple kite over agra'], ['x'.repeat(61), 'purple kite over agra'], ['meera', 'short one'], ['meera', '9876543210'], ['meera', 'Password@123'], ['meera', 'aaaaaaaaaaaa'], ['meera', 'meera@2026!!'], ['meera', 'x'.repeat(201)], ['meera', 7], [null, null], [{}, []]]) {
    assert.equal((await withId('/signup', id, password)).status, 400, `${id} ${password}`.slice(0, 60));
  }
  for (const [id, password] of [[null, null], ['', ''], [undefined, undefined], ['meera@example.com', ''], [{}, []]]) assert.equal((await withId('/login', id, password)).status, 401);
  assert.equal((await db.query('select * from people')).rows.length, 1);
});

test('a password cannot be guessed over and over, and one ID being attacked does not lock out the others', async (t) => {
  const { withId } = await setup(t);
  await withId('/signup', 'meera', 'purple kite over agra');
  await withId('/signup', 'ravi', 'seven green parrots');
  for (let i = 0; i < 10; i++) assert.equal((await withId('/login', 'meera', `guess number ${i}`)).status, 401);
  assert.equal((await withId('/login', 'meera', 'purple kite over agra')).status, 429, 'not even the right one, for a while');
  assert.equal((await withId('/login', 'ravi', 'seven green parrots')).status, 204);
});

test('another site cannot sign someone in or up', async (t) => {
  const { withId } = await setup(t);
  for (const path of ['/signup', '/login']) assert.equal((await withId(path, 'meera', 'purple kite over agra', { origin: 'https://evil.test' })).status, 403);
});

test('an account table from before keeps its people when the new ways to sign in arrive', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.query('create table people (id integer generated always as identity primary key, google_id text not null unique, name text not null, email text not null, sign_off text not null, since timestamptz not null default now())');
  await db.query('create table sessions (token text primary key, person integer not null references people on delete cascade, ends timestamptz not null)');
  await db.query("insert into people (google_id, name, email, sign_off) values ('g1', 'Meera', 'meera@example.com', 'Meera')");
  const { signIn, withId, ask } = await setup(t, { db });
  const { cookie } = await signIn();
  assert.equal((await (await ask('/api/me', { cookie })).json()).person.signOff, 'Meera');
  assert.equal((await withId('/signup', 'ravi', 'seven green parrots')).status, 204);
});

test('every answer about an account tells the browser to stay on HTTPS and to keep nothing', async (t) => {
  const { ask, signIn } = await setup(t);
  const { cookie, done } = await signIn();
  for (const res of [done, await ask('/api/me', { cookie }), await ask('/api/account', { cookie }), await ask('/api/account'), await ask('/logout', { cookie, method: 'POST' }), await ask('/api/nothing')]) {
    assert.match(res.headers.get('strict-transport-security'), /max-age=\d{8}/, res.url);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
});
