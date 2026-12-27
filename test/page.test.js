import { test } from 'node:test';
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

test('the separate front page opens the live app, and keeps no half-working copy of it', (t) => {
  const out = mkdtempSync(join(tmpdir(), 'front-'));
  t.after(() => rmSync(out, { recursive: true }));
  execFileSync(process.execPath, ['scripts/build-front.js', out]);
  const links = [...readFileSync(join(out, 'index.html'), 'utf8').matchAll(/href="([^"]*desk\.html[^"]*)"/g)].map((m) => m[1]);
  assert.equal(links.length, readFileSync('public/index.html', 'utf8').split('desk.html').length - 1);
  for (const link of links) assert.match(link, /^https:\/\/half-said\.onrender\.com\/desk\.html#(form|email|date)$/);
  for (const file of ['home.js', 'home.css', 'base.css', 'icon.svg', 'sample-form.svg']) assert.ok(existsSync(join(out, file)), file);
  assert.ok(!existsSync(join(out, 'desk.html')));
});

/** Runs the real talking strip on a stand-in page, so a test can type, press Enter and answer as the server. */
function openStrip() {
  const parts = {};
  const find = (name) => (parts[name] ??= { value: '', dataset: {} });
  const nothing = () => {};
  const sent = [];
  let answer;
  const around = {
    openSound: nothing, paint: nothing, showKept: nothing, desk: { papers: {}, stamped: {} }, localDay: nothing, onChange: nothing, refresh: nothing, sendSound: nothing,
    formNews: nothing, hasForm: nothing, isFormReady: nothing, paintForm: nothing, startForm: nothing,
    connect: ({ onMessage }) => { answer = onMessage; },
    tell: (m) => sent.push(m.text ? `${m.type}: ${m.text}` : m.type),
    document: { querySelector: find, querySelectorAll: () => [], fonts: { ready: Promise.resolve(), load: async () => {} } },
    location: { hash: '' }, addEventListener: nothing, ResizeObserver: class { observe() {} },
  };
  const code = readFileSync('public/app.js', 'utf8').replace(/^import .*$/gm, '');
  new Function(...Object.keys(around), code)(...Object.values(around));
  const box = find('#typed');
  return { box, sent, answer, type: (text) => { box.value = text; box.oninput(); }, enter: () => box.onkeydown({ key: 'Enter' }) };
}

test('Enter pressed before the turn starts counts once it does', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { box, sent, answer, type, enter } = openStrip();
  type('Email Ravi');
  enter();
  assert.deepEqual(sent, ['talk']);
  answer({ type: 'talking' });
  assert.deepEqual(sent, ['talk', 'typing: Email Ravi', 'say: Email Ravi']);
  assert.equal(box.value, '');
});

test('typing on after an early Enter takes that Enter back', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { box, sent, answer, type, enter } = openStrip();
  type('Email Ravi');
  enter();
  type('Email Ravi, no wait');
  answer({ type: 'talking' });
  assert.deepEqual(sent, ['talk', 'typing: Email Ravi, no wait']);
  assert.equal(box.value, 'Email Ravi, no wait');
});

test('words used after a long rest leave the box, so they are not used twice', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { box, sent, answer, type } = openStrip();
  type('Email Ravi');
  answer({ type: 'talking' });
  t.mock.timers.tick(15_000);
  assert.deepEqual(sent, ['talk', 'typing: Email Ravi', 'say: Email Ravi', 'stop']);
  assert.equal(box.value, '');
});
