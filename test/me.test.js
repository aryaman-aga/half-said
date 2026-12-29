import test from 'node:test';
import assert from 'node:assert/strict';

test('after "New email" the next email is kept beside the last one, not in its place', async () => {
  const part = { querySelector: () => ({}) };
  globalThis.document = { querySelector: () => part };
  globalThis.document.addEventListener = globalThis.addEventListener = () => {};
  globalThis.location = { protocol: 'http:', host: 'here' };
  const keys = [];
  globalThis.fetch = async (path, { body } = {}) => {
    if (body) keys.push(JSON.parse(body).key);
    return { ok: true, json: async () => ({ on: true, person: { name: '', signOff: '' } }) };
  };
  let socket;
  globalThis.WebSocket = class { constructor() { socket = this; } };
  const { connect, desk } = await import('../public/desk.js');
  const { hasAccount, keepCopy, whoIsIt } = await import('../public/me.js');
  connect({ onMessage() {}, onSound() {}, onLost() {} });
  desk.me = 'Asha';
  await whoIsIt();
  assert.equal(desk.me, 'Asha', 'an account without a name does not wipe the one this browser knows');
  assert.equal(await keepCopy({ key: 'mail1' }), true, 'says it was kept');
  await keepCopy({ key: 'mail1' });
  socket.onmessage({ data: '{"type":"fresh"}' });
  await keepCopy({ key: 'mail1' });
  assert.equal(keys[0], keys[1], 'opening the same one twice keeps one');
  assert.notEqual(keys[1], keys[2]);

  globalThis.fetch = async () => ({ ok: false, status: 401 });
  assert.equal(await keepCopy({ key: 'mail1' }), false);
  assert.equal(hasAccount(), false, 'the login has ended: the page stops offering to keep copies');
});
