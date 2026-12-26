import { test } from 'node:test';
import assert from 'node:assert/strict';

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
