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
