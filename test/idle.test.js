import test from 'node:test';
import assert from 'node:assert/strict';

const MINUTE = 60_000;

/** The browser as far as idle.js needs it, with a clock the test moves. */
async function open(t, { person = {} } = {}) {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: Date.UTC(2026, 11, 29) });
  const store = new Map();
  const hear = {};
  const asked = [];
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  globalThis.document = { addEventListener: (what, run) => { hear[what] = run; } };
  globalThis.addEventListener = (what, run) => { hear[what] = run; };
  globalThis.fetch = async (path, { method = 'GET' } = {}) => { asked.push(`${method} ${path}`); return { ok: true, json: async () => ({ on: true, person }) }; };
  const { logOutWhenIdle } = await import('../public/idle.js');
  let outs = 0;
  const { out } = logOutWhenIdle(() => { outs++; });
  const settle = () => new Promise((r) => setImmediate(r));
  return { store, asked, out, outs: () => outs, touch: async () => { hear.pointerdown(); await settle(); }, pass: async (ms) => { t.mock.timers.tick(ms); await settle(); } };
}

test('30 minutes without a touch logs out, once', async (t) => {
  const page = await open(t);
  await page.pass(29 * MINUTE);
  assert.equal(page.outs(), 0);
  await page.pass(2 * MINUTE);
  assert.deepEqual([page.outs(), page.asked], [1, ['POST /logout']]);
  await page.touch();
  await page.pass(60 * MINUTE);
  assert.equal(page.outs(), 1);
});

test('using the page keeps the login, here and on the server', async (t) => {
  const page = await open(t);
  for (let i = 0; i < 6; i++) { await page.pass(20 * MINUTE); await page.touch(); }
  assert.equal(page.outs(), 0);
  assert.equal(page.asked.filter((a) => a === 'GET /api/me').length, 6);
  assert.ok(!page.asked.includes('POST /logout'));
});

test('a tab nobody looks at does not log out the one in use', async (t) => {
  const page = await open(t);
  for (let i = 0; i < 4; i++) { await page.pass(20 * MINUTE); page.store.set('half-said.used', String(Date.now())); }
  assert.equal(page.outs(), 0);
});

test('a laptop opened after a long sleep logs out, instead of taking the first touch for use', async (t) => {
  const page = await open(t);
  t.mock.timers.setTime(Date.now() + 45 * MINUTE); // no timer ran meanwhile
  await page.touch();
  assert.equal(page.outs(), 1);
});

test('when the server has already ended the login, the page says so too', async (t) => {
  const page = await open(t, { person: null });
  await page.pass(6 * MINUTE);
  await page.touch();
  assert.equal(page.outs(), 1);
});

test('a page that learns it is logged out by itself stops watching', async (t) => {
  const page = await open(t);
  page.out();
  await page.pass(60 * MINUTE);
  assert.deepEqual([page.outs(), page.asked], [1, []]);
});
