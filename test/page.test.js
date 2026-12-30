import { test } from 'node:test';
import { EXAMPLES } from '../public/examples.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('what is sent before the connection opens arrives once it does, in order', async () => {
  const sent = [];
  class FakeSocket extends EventTarget {
    static OPEN = 1;
    static CONNECTING = 0;
    readyState = 0;
    constructor() { super(); FakeSocket.made = this; }
    send(text) { assert.equal(this.readyState, 1, 'a real socket throws here'); sent.push(JSON.parse(text).type); }
  }
  Object.assign(globalThis, { WebSocket: FakeSocket, location: { protocol: 'https:', host: 'x' } });
  const { connect, tell } = await import('../public/desk.js');
  connect({ onMessage() {}, onSound() {}, onLost() {} });
  tell({ type: 'form' });
  tell({ type: 'talk' });
  assert.deepEqual(sent, []);
  FakeSocket.made.readyState = 1;
  FakeSocket.made.dispatchEvent(new Event('open'));
  tell({ type: 'stop' });
  assert.deepEqual(sent, ['form', 'talk', 'stop']);
  FakeSocket.made.readyState = 3;
  tell({ type: 'stop' });
  assert.equal(sent.length, 3, 'nothing is sent once the connection is lost');
});

/** A page's own copy of desk.js, with a clock the test turns and connections it answers for. */
async function openLine(t, name) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  const made = [];
  class FakeSocket extends EventTarget {
    static OPEN = 1;
    static CONNECTING = 0;
    readyState = 1;
    sent = [];
    constructor(url) { super(); this.back = new URL(url).searchParams.get('back'); made.push(this); }
    send(text) { this.sent.push(JSON.parse(text).type); }
    close() { if (this.readyState === 3) return; this.readyState = 3; this.onclose({}); }
    seat() { this.onmessage({ data: JSON.stringify({ type: 'seat', key: 'k', ms: 200_000 }) }); }
  }
  Object.assign(globalThis, { WebSocket: FakeSocket, location: { protocol: 'https:', host: 'x' } });
  const { connect, tell } = await import(`../public/desk.js?${name}`);
  const line = { made, tell, lost: 0, pass: (ms) => t.mock.timers.tick(ms) };
  connect({ onMessage() {}, onSound() {}, onLost() { line.lost++; } });
  return line;
}

test('the page moves to a new connection in time, and keeps the old one until then', async (t) => {
  const line = await openLine(t, 'moves');
  const { made, tell, pass } = line;
  made[0].seat();
  tell({ type: 'talk' });
  pass(200_000);
  assert.equal(made[1].back, 'k');
  tell({ type: 'say' });
  assert.deepEqual(made[0].sent, ['talk', 'say'], 'the old one is used until the new one is ready');
  made[1].close();
  pass(2_000);
  assert.equal(made[2].back, 'k', 'refused, so it tries again');
  made[2].seat();
  tell({ type: 'stop' });
  assert.deepEqual(made[2].sent, ['stop']);
  pass(1_000);
  assert.equal(made[0].readyState, 3, 'the old one is let go');
  pass(199_000);
  made[3].seat();
  for (let i = 0; i < 5; i++) pass(2_000);
  assert.deepEqual([made.length, line.lost], [4, 0], 'letting go of the old one asks for nothing new');
  pass(190_000);
  for (let i = 4; i < made.length && i < 200; i++) { made[i].close(); pass(2_000); }
  assert.ok(made.length < 60, `after a laptop sleeps, the old connection only looks open: it stops asking, ${made.length}`);
  assert.equal(line.lost, 1, 'work that cannot be reached any more is told, once');
  const before = made.length;
  tell({ type: 'say' });
  made[3].close();
  assert.deepEqual([made.length, line.lost], [before, 1], 'and nothing new is opened that would not know the work');
});

test('a page nobody uses lets its connection go, and opens one when it is needed', async (t) => {
  const line = await openLine(t, 'unused');
  const { made, tell, pass } = line;
  made[0].seat();
  pass(200_000);
  assert.deepEqual([made.length, made[0].readyState, line.lost], [1, 3, 0], 'a forgotten tab must not use up the hours of the free plan');
  pass(3_600_000);
  tell({ type: 'talk' });
  assert.deepEqual([made.length, made[1].back, made[1].sent], [2, null, ['talk']]);
  made[1].seat();
  for (let i = 1; i < 30 && made.length === i + 1; i++) { pass(200_000); made[i + 1]?.seat(); pass(1_000); }
  assert.ok(made.length >= 9 && made.length <= 12, `half an hour after they last did anything it stops moving: ${made.length}`);
  const before = made.length;
  tell({ type: 'say' });
  pass(2_000);
  assert.equal(made.length, before + 1, 'back just in time, so it moves after all');
  made.at(-1).seat();
  made.at(-1).close();
  assert.equal(line.lost, 1, 'there was work on it, so they are told');
});

test('the separate front page opens the live app, and keeps no half-working copy of it', (t) => {
  const out = mkdtempSync(join(tmpdir(), 'front-'));
  t.after(() => rmSync(out, { recursive: true }));
  execFileSync(process.execPath, ['scripts/build-front.js', out]);
  const page = readFileSync(join(out, 'index.html'), 'utf8');
  const links = [...page.matchAll(/<a class="button[^>]*>/g)].map(([tag]) => tag);
  assert.equal(links.length, 8);
  assert.match(page, /<a class="button on-mat" href="https:\/\/half-said-app\.vercel\.app\/account">Sign in<\/a>/);
  assert.match(page.slice(0, page.indexOf('</section>')), /app\/form"[^]*app\/email"[^]*app\/reply"/, 'all three at the top');
  for (const tag of links) assert.match(tag, /href="https:\/\/half-said-app\.vercel\.app\/(form|email|date|reply|account)">$/, 'in the same tab, to the app itself');
  for (const file of ['home.js', 'home.css', 'base.css', 'icon.svg', 'sample-form.svg', 'form/index.html', 'email/index.html', 'date/index.html', 'reply/index.html', 'account/index.html', 'sample-letter.svg']) assert.ok(existsSync(join(out, file)), file);
  for (const file of ['desk.html', 'account.html', 'account.js', 'privacy.html']) assert.ok(!existsSync(join(out, file)), file);
  const moved = readFileSync(join(out, 'email/index.html'), 'utf8');
  assert.match(moved, /http-equiv="refresh" content="0; url=https:\/\/half-said-app\.vercel\.app\/email"/);
  assert.match(moved, /<a href="https:\/\/half-said-app\.vercel\.app\/email">/, 'for readers that do not follow the first');
  for (const [, link] of moved.matchAll(/(?:href|src)="([^"]+)"/g)) assert.match(link, /^(?:\/|https:)/, 'it sits one folder down');
});

test('the privacy page opens on both addresses, and can be reached from every page', (t) => {
  const out = mkdtempSync(join(tmpdir(), 'front-'));
  t.after(() => rmSync(out, { recursive: true }));
  execFileSync(process.execPath, ['scripts/build-front.js', out]);
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /href="privacy\/"/);
  const page = readFileSync(join(out, 'privacy/index.html'), 'utf8');
  const links = [...page.matchAll(/(?:href|src)="([^"]+)"/g)].map(([, link]) => link);
  for (const link of links) assert.match(link, /^(?:\/|https:|#)/, 'it sits one folder down');
  assert.ok(links.includes('https://half-said-app.vercel.app/account'));
  for (const file of ['index', 'desk', 'account']) assert.match(readFileSync(`public/${file}.html`, 'utf8'), /href="privacy"/, file);
});

test('the privacy page says what the browser and the account really keep', async () => {
  const page = readFileSync('public/privacy.html', 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const kept = [...['desk', 'idle'].map((file) => readFileSync(`public/${file}.js`, 'utf8')).join('').matchAll(/'half-said\.(\w+)'/g)].map(([, key]) => key);
  assert.deepEqual(kept, ['addresses', 'me', 'notes', 'details', 'used'], 'something new is kept in the browser: say so on the page');
  const { MOST_KEPT } = await import('../server/accounts.js');
  assert.ok(page.includes(`newest ${MOST_KEPT.email} emails and ${MOST_KEPT.form} forms`));
  for (const fact of [/30 minutes without use/, /12 hours/, /ID and (a )?password/, /Sarvam/, /45 days/, /train/, /Singapore/, /email addresses/]) assert.match(page, fact);
});

test('the data law section names its gaps, and people are told who hears them before they talk', () => {
  const page = readFileSync('public/privacy.html', 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const fact of [/Digital Personal Data Protection Act, 2023/, /May 2027/, /not a legal certificate/, /Not yet/]) assert.match(page, fact);
  assert.doesNotMatch(page, /complian/i, 'nobody has certified it');
  const desk = readFileSync('public/desk.html', 'utf8');
  assert.match(desk.slice(0, desk.indexOf('id="mic"')), /Sarvam, which hears you/);
});

test('a page is for what its address says, and for the form when that says nothing it knows', () => {
  const code = readFileSync('public/which.js', 'utf8');
  const open = (pathname) => {
    const document = { documentElement: { dataset: {} } };
    new Function('document', 'location', code)(document, { pathname });
    return [document.documentElement.dataset.for, document.title];
  };
  assert.deepEqual(open('/email'), ['email', 'Write an email | Half-Said']);
  assert.deepEqual(open('/date'), ['date', 'Add a date | Half-Said']);
  assert.deepEqual(open('/reply'), ['reply', 'Letters | Half-Said']);
  for (const pathname of ['/form', '/desk.html', '/toString']) assert.deepEqual(open(pathname), ['form', 'Fill a form | Half-Said']);
});

/** Runs the real talking strip on a stand-in page, so a test can type, press Enter and answer as the server. */
function openStrip(page = 'form', openSound = () => {}) {
  const parts = {};
  const real = readFileSync('public/desk.html', 'utf8');
  const find = (name) => (parts[name] ??= real.includes(`id="${name.slice(1)}"`) ? { value: '', dataset: {}, focus() {} } : null);
  const nothing = () => {};
  const sent = [];
  const told = [];
  const on = {};
  const desk = { papers: {}, stamped: {} };
  let otherTabs;
  let answer;
  const around = {
    openSound, paint: nothing, showKept: nothing, desk, localDay: nothing, onChange: nothing, refresh: nothing, sendSound: nothing,
    formNews: nothing, hasForm: nothing, isFormReady: nothing, paintForm: nothing, startForm: nothing, isLetterReady: nothing, isSampleLetter: nothing, letterNews: nothing, startLetter: nothing, whoIsIt: nothing,
    isAt: () => false, isTyped: () => false, EXAMPLES, isEmpty: (id) => !Object.keys(desk.papers[id].blanks).length, LETTERS: {},
    connect: ({ onMessage }) => { answer = onMessage; },
    tell: (m) => { sent.push(m.text ? `${m.type}: ${m.text}` : m.type); told.push(m); },
    document: { documentElement: { dataset: { for: page } }, querySelector: find, querySelectorAll: () => [], fonts: { ready: Promise.resolve(), load: async () => {} } },
    BroadcastChannel: class { constructor() { otherTabs = this; } postMessage() { sent.push('(other tabs: stop)'); } },
    addEventListener: (name, run) => { on[name] = run; }, ResizeObserver: class { observe() {} },
  };
  const code = readFileSync('public/app.js', 'utf8').replace(/^import .*$/gm, '');
  new Function(...Object.keys(around), code)(...Object.values(around));
  const box = find('#typed');
  return { box, sent, told, on, desk, find, says: find('#says'), words: find('#words'), mic: find('#mic'), startElsewhere: () => otherTabs.onmessage(), answer, type: (text) => { box.value = text; box.oninput(); }, enter: () => box.onkeydown({ key: 'Enter' }) };
}

test('Enter pressed before the turn starts counts once it does', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { box, sent, answer, type, enter } = openStrip();
  type('Email Ravi');
  enter();
  assert.deepEqual(sent, ['(other tabs: stop)', 'talk']);
  answer({ type: 'talking' });
  assert.deepEqual(sent, ['(other tabs: stop)', 'talk', 'typing: Email Ravi', 'say: Email Ravi']);
  assert.equal(box.value, '');
});

test('typing on after an early Enter takes that Enter back', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { box, sent, answer, type, enter } = openStrip();
  type('Email Ravi');
  enter();
  type('Email Ravi, no wait');
  answer({ type: 'talking' });
  assert.deepEqual(sent, ['(other tabs: stop)', 'talk', 'typing: Email Ravi, no wait']);
  assert.equal(box.value, 'Email Ravi, no wait');
});

test('words used after a long rest leave the box, so they are not used twice', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { box, sent, answer, type } = openStrip();
  type('Email Ravi');
  answer({ type: 'talking' });
  t.mock.timers.tick(15_000);
  assert.deepEqual(sent, ['(other tabs: stop)', 'talk', 'typing: Email Ravi', 'say: Email Ravi', 'stop']);
  assert.equal(box.value, '');
});

test('everything said stays on screen, over pauses, a stop and a new start', async () => {
  const { words, mic, answer } = openStrip('email', async () => ({ openMic: async () => () => {}, stop() {} }));
  await mic.onclick();
  answer({ type: 'talking' });
  answer({ type: 'words', text: 'Ravi ko email' });
  answer({ type: 'words', said: 'Ravi ko email karo', text: 'ki main' });
  assert.equal(words.textContent, 'Ravi ko email karo ki main');
  await mic.onclick();
  answer({ type: 'words', said: 'ki main kal nahi aaunga', text: '' });
  assert.equal(words.hidden, false, 'it stays after Stop');
  await mic.onclick();
  answer({ type: 'words', text: 'nahi' });
  assert.equal(words.textContent, 'Ravi ko email karo ki main kal nahi aaunga\nnahi');
});

test('what was said follows the voice while it glides down, and stays where someone is reading back', async () => {
  const { words, mic, answer } = openStrip('email', async () => ({ openMic: async () => () => {}, stop() {} }));
  await mic.onclick();
  const at = (scrollTop) => { words.scrollTop = scrollTop; words.onscroll({ target: words }); };
  const say = (height) => { words.scrollHeight = height; answer({ type: 'words', text: 'x' }); return words.scrollTop; };
  words.clientHeight = 50;
  assert.equal(say(100), 100);
  at(50);
  say(200);
  at(80); // on its way down, still 70 short of the end
  assert.equal(say(250), 250, 'it keeps following');
  at(200);
  at(20);
  assert.equal(say(300), 20, 'they scrolled up');
  at(250);
  assert.equal(say(350), 350, 'they came back down');
});

test('a letter with blanks takes the question away once it is answered, and is cleared without asking while it is empty', () => {
  const { find, says, sent, desk, answer, type } = openStrip('reply');
  desk.papers.filled1 = { kind: 'filled', type: 'birthday', blanks: {} };
  type('x');
  answer({ type: 'talking' });
  find('#fresh').onclick();
  assert.equal(sent.at(-1), 'fresh');
  answer({ type: 'ask', n: 'who', text: 'जन्मदिन किसका है?' });
  assert.equal(says.textContent, 'जन्मदिन किसका है?');
  desk.papers.filled1.blanks.who = { value: 'Rahul' };
  answer({ type: 'words', text: '' });
  answer({ type: 'talking' });
  assert.equal(says.textContent, '');
  sent.length = 0;
  find('#fresh').onclick();
  assert.deepEqual(sent, [], 'it asks first, now that something is in it');
});

test('"New email" asks once before it clears an email nobody has opened, then starts empty', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { words, mic, answer, desk, find, sent } = openStrip('email', async () => ({ openMic: async () => () => {}, stop() {} }));
  const fresh = find('#fresh');
  await mic.onclick();
  assert.equal(fresh.hidden, true, 'nothing to clear yet');
  answer({ type: 'talking' });
  answer({ type: 'words', said: 'Ravi ko email karo', text: '' });
  desk.papers.mail1 = {};
  assert.equal(fresh.hidden, true, 'not while they talk');
  await mic.onclick();
  assert.equal(fresh.hidden, false);
  assert.equal(fresh.textContent, 'New email');
  fresh.onclick();
  assert.ok(!sent.includes('fresh'));
  t.mock.timers.tick(4000);
  assert.equal(fresh.textContent, 'New email', 'the question goes away by itself');
  fresh.onclick();
  fresh.onclick();
  assert.equal(sent.at(-1), 'fresh');
  delete desk.papers.mail1; // desk.js does this
  answer({ type: 'fresh' });
  assert.equal(words.textContent, '');
  assert.equal(words.hidden, true);
  assert.equal(fresh.hidden, true);
  desk.papers.mail1 = {};
  desk.stamped.mail1 = 'Opened in Gmail.';
  fresh.onclick();
  assert.equal(sent.filter((what) => what === 'fresh').length, 2, 'an email that was opened is cleared at once');
});

test('typed words are not repeated beside the box', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { words, answer, type } = openStrip();
  type('Email Ravi');
  answer({ type: 'words', said: 'Email Ravi', text: '' });
  assert.equal(words.textContent, undefined);
});

test('the server is told which page is talking', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { told, type } = openStrip('email');
  type('Email Ravi');
  assert.equal(told[0].page, 'email');
});

test('starting in one tab stops the same person in another, and keeps what they had typed', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { box, sent, says, startElsewhere, answer, type } = openStrip();
  startElsewhere();
  assert.deepEqual(sent, [], 'an idle tab has nothing to stop');
  type('Email Ravi');
  answer({ type: 'talking' });
  startElsewhere();
  assert.equal(sent.at(-1), 'stop');
  assert.equal(box.value, 'Email Ravi');
  assert.match(says.textContent, /another tab/);
});

test('leaving the page gives the turn back, because the browser may keep a page it has left connected', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { sent, on, answer, type } = openStrip();
  on.pagehide();
  assert.deepEqual(sent, []);
  type('Email Ravi');
  answer({ type: 'talking' });
  on.pagehide();
  assert.equal(sent.at(-1), 'stop');
});

test('a saved form leaves out ID, bank and card numbers, whatever the box was called', async () => {
  const { isPrivate } = await import('../public/ink.js');
  const text = { kind: 'text', label: 'Remarks' };
  assert.ok(isPrivate({ kind: 'id', label: '' }, '1234'));
  assert.ok(isPrivate({ kind: 'text', label: 'A/c No' }, '4321'));
  assert.ok(isPrivate(text, '987654321'), 'a nine digit number may be a bank account');
  for (const value of ['1234 5678 9012', '३४५६ ७८९० १२३४', 'ABC1234567', 'K1234567', '4111-1111-1111-1111', 'ABCDE1234F', 'abcde1234f', 'A/c 12345678901']) assert.ok(isPrivate(text, value), value);
  for (const value of ['Aarav Sharma', '12/05/2015', '6', 'Flat 12, 4th floor, 2nd lane, Andheri 400053']) assert.ok(!isPrivate(text, value), value);
  for (const value of ['9876543210', '+91 98765 43210']) assert.ok(!isPrivate({ kind: 'number', label: 'Parent phone' }, value), value);
});

test('the example is in the language they speak, on every page, and is what the button types', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const menu = [...readFileSync('public/desk.html', 'utf8').matchAll(/<option value="([a-z]{2}-IN)"/g)].map(([, value]) => value);
  assert.equal(menu.length, 11);
  assert.deepEqual(Object.keys(EXAMPLES).sort(), [...menu].sort());
  for (const page of ['form', 'email', 'date', 'reply']) {
    assert.equal(new Set(menu.map((language) => EXAMPLES[language][page])).size, menu.length, `one for each language on ${page}`);
    const { find } = openStrip(page);
    const [menuBox, example] = [find('#language'), find('#hint-example')];
    assert.equal(example.textContent, EXAMPLES['hi-IN'][page], 'Hindi until they choose');
    menuBox.value = 'ta-IN';
    menuBox.onchange();
    assert.equal(example.textContent, EXAMPLES['ta-IN'][page]);
    assert.match(example.textContent, /\p{Script=Tamil}/u);
    assert.equal(example.lang, 'ta');
  }
  const { find, sent, answer } = openStrip('email');
  find('#language').value = 'ta-IN';
  find('#demo').onclick();
  answer({ type: 'talking' });
  t.mock.timers.tick(20_000);
  assert.ok(sent.includes(`say: ${EXAMPLES['ta-IN'].email}`), sent.at(-1));
});
