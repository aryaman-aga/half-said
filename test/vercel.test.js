import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
/** What Vercel would answer a path with: a file in public/, or the first rule that fits. */
const answerTo = (path) => (existsSync(`public${path}`) && path !== '/' ? path : config.rewrites.find(({ source }) => new RegExp(`^${source}$`).test(path))?.destination);

test('Vercel answers every address as our own server does', async (t) => {
  Object.assign(process.env, { SARVAM_API_KEY: 'x', VERCEL: '1' });
  delete process.env.DATABASE_URL;
  const { default: app } = await import('../api/index.js');
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => app.close());
  const here = `http://127.0.0.1:${app.address().port}`;
  for (const [path, file] of [['/form', 'desk'], ['/email', 'desk'], ['/date', 'desk'], ['/reply', 'desk'], ['/account', 'account'], ['/privacy', 'privacy']]) {
    assert.equal(answerTo(path), `/${file}.html`);
    assert.equal(await (await fetch(here + path)).text(), readFileSync(`public/${file}.html`, 'utf8'), path);
  }
  for (const path of ['/desk', '/api/me', '/api/papers', '/login', '/login/google', '/login/google/done', '/logout', '/signup']) assert.equal(answerTo(path), '/api/index', path);
  for (const path of ['/server/index.js', '/.env', '/api', '/formx']) assert.equal(answerTo(path), undefined, path);
  const { headers } = await fetch(`${here}/form`);
  for (const { key, value } of config.headers[0].headers) assert.equal(headers.get(key), value, `${key} is the same on both`);
  assert.equal(config.headers[0].headers.length, 6, 'a new header must be added to both');
});
