// Signing in with Google, the papers a person saved, and how much they used. Without its settings the app runs with no accounts at all.
import { createHash, randomBytes } from 'node:crypto';

const DAY_S = 86_400;
const LOGIN_DAYS = 30;
const MOST_BYTES = 1.5 * 1024 * 1024; // a form as a picture, written as text. The sample is 0.15 MB
export const MOST_KEPT = { email: 100, form: 30 }; // of each, for one person
const MOST_STORED = 700 * 1024 * 1024; // for everyone. A free Neon database holds 1 GB, and signing in needs room too
const WAIT_MS = 10_000;
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const LENGTHS = { title: 120, to: 120, address: 254, subject: 200, body: 20_000, how: 80 };

const SCHEMA = [
  `create table if not exists people (
    id integer generated always as identity primary key, google_id text not null unique,
    name text not null, email text not null, sign_off text not null, since timestamptz not null default now())`,
  `create table if not exists sessions (
    token text primary key, person integer not null references people on delete cascade, ends timestamptz not null)`,
  `create table if not exists papers (
    id integer generated always as identity primary key, person integer not null references people on delete cascade,
    key text not null, kind text not null, detail jsonb not null, pdf bytea, saved timestamptz not null default now(), unique (person, key))`,
  `create table if not exists usage (
    person integer not null references people on delete cascade, month text not null,
    tokens integer not null default 0, forms integer not null default 0, emails integer not null default 0, seconds real not null default 0,
    primary key (person, month))`,
  // added later, so a table that is already there gets them too
  'alter table people add column if not exists asks_formal boolean not null default false, add column if not exists writes_formal boolean not null default false',
];
const MONTH = "to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM')";

const hash = (token) => createHash('sha256').update(token).digest('hex');
const cookieOf = (req, name) => req.headers.cookie?.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
const cookie = (name, value, seconds) => `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
const isText = (s, most) => typeof s === 'string' && s.length <= most;

class Refusal extends Error {
  constructor(status) { super(`refused (${status})`); this.status = status; }
}

/** `db` is anything with pg's query(text, values). `google` holds the id and secret, `origin` is this app's own address. */
export function createAccounts({ db, google, origin, mostStored = MOST_STORED }) {
  const { id, secret, tokenUrl = 'https://oauth2.googleapis.com/token' } = google;
  const back = `${origin}/login/done`;
  let ready;
  async function query(text, values) {
    ready ??= (async () => { for (const table of SCHEMA) await db.query(table); })().catch((error) => { ready = null; throw error; }); // tried again next time
    await ready;
    return (await db.query(text, values)).rows;
  }

  async function personOf(req) {
    const token = cookieOf(req, 'hs');
    if (!token) return null;
    const [person] = await query('select p.id, p.name, p.email, p.sign_off as "signOff", p.asks_formal as "asksFormal", p.writes_formal as "writesFormal" from sessions s join people p on p.id = s.person where s.token = $1 and s.ends > now()', [hash(token)]);
    return person ?? null;
  }

  async function addUsage(person, { tokens = 0, forms = 0, emails = 0, seconds = 0 }) {
    await query(`insert into usage (person, month, tokens, forms, emails, seconds) values ($1, ${MONTH}, $2, $3, $4, $5)
      on conflict (person, month) do update set tokens = usage.tokens + excluded.tokens, forms = usage.forms + excluded.forms, emails = usage.emails + excluded.emails, seconds = usage.seconds + excluded.seconds`, [person, tokens, forms, emails, seconds]);
  }

  // --- signing in ---

  function toGoogle(res) {
    const state = randomBytes(24).toString('base64url');
    const query = new URLSearchParams({ client_id: id, redirect_uri: back, response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
    res.writeHead(302, { location: `https://accounts.google.com/o/oauth2/v2/auth?${query}`, 'set-cookie': cookie('hs_state', state, 600), 'cache-control': 'no-store' }).end();
  }

  async function fromGoogle(req, res) {
    const go = (location, ...cookies) => res.writeHead(302, { location, 'set-cookie': [cookie('hs_state', '', 0), ...cookies], 'cache-control': 'no-store' }).end();
    const asked = new URL(req.url, origin).searchParams;
    const state = cookieOf(req, 'hs_state');
    if (!state || state !== asked.get('state') || !asked.get('code')) return go('/account?problem');
    try {
      const answer = await fetch(tokenUrl, {
        method: 'POST', signal: AbortSignal.timeout(WAIT_MS),
        body: new URLSearchParams({ code: asked.get('code'), client_id: id, client_secret: secret, redirect_uri: back, grant_type: 'authorization_code' }),
      });
      // It comes straight from Google over HTTPS, so its signature need not be checked again. Who it is for, and until when, must be.
      const who = JSON.parse(Buffer.from((await answer.json()).id_token.split('.')[1], 'base64url'));
      if (who.aud !== id || !ISSUERS.includes(who.iss) || !(who.exp > Date.now() / 1000) || !who.sub) throw new Refusal(403);
      const name = String(who.name ?? '').slice(0, 80);
      const [person] = await query('insert into people (google_id, name, email, sign_off) values ($1, $2, $3, $4) on conflict (google_id) do update set email = excluded.email returning id', [who.sub, name, who.email ?? '', `Regards,\n${name}`]);
      const token = randomBytes(32).toString('base64url');
      await query('delete from sessions where ends < now()');
      await query("insert into sessions (token, person, ends) values ($1, $2, now() + $3 * interval '1 day')", [hash(token), person.id, LOGIN_DAYS]);
      go('/account', cookie('hs', token, LOGIN_DAYS * DAY_S));
    } catch (error) {
      complain(error);
      go('/account?problem');
    }
  }

  // --- what a signed-in person can do ---

  async function savePaper(person, m) {
    const isForm = m.kind === 'form';
    if (!['email', 'form'].includes(m.kind) || !isText(m.key, 64) || !m.key) throw new Refusal(400);
    const detail = {};
    for (const [part, most] of Object.entries(LENGTHS)) {
      if (!isText(m[part] ?? '', most)) throw new Refusal(400);
      if (m[part]) detail[part] = m[part];
    }
    const pdf = isForm ? Buffer.from(isText(m.pdf, MOST_BYTES) ? m.pdf : '', 'base64') : null;
    if (pdf && !pdf.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Refusal(400);
    const [{ stored }] = await query('select pg_database_size(current_database()) as stored');
    if (Number(stored) > mostStored) throw new Refusal(507);
    const [{ first }] = await query(`insert into papers (person, key, kind, detail, pdf) values ($1, $2, $3, $4, $5)
      on conflict (person, key) do update set detail = excluded.detail, pdf = excluded.pdf, saved = now() returning (xmax = 0) as first`, [person.id, m.key, m.kind, JSON.stringify(detail), pdf]);
    if (!first) return;
    if (!isForm) await addUsage(person.id, { emails: 1 });
    await query('delete from papers where person = $1 and kind = $2 and id not in (select id from papers where person = $1 and kind = $2 order by saved desc, id desc limit $3)', [person.id, m.kind, MOST_KEPT[m.kind]]);
  }

  async function account(person) {
    const papers = await query('select id, kind, detail, saved from papers where person = $1 order by saved desc, id desc', [person.id]);
    const [usage] = await query(`select tokens, forms, emails, seconds from usage where person = $1 and month = ${MONTH}`, [person.id]);
    return { usage: usage ?? { tokens: 0, forms: 0, emails: 0, seconds: 0 }, papers: papers.map(({ detail, ...paper }) => ({ ...detail, ...paper })) };
  }

  async function answer(req, res, path) {
    const json = (body) => res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    const done = (more) => res.writeHead(204, more).end();
    if (path === 'login' && req.method === 'GET') return toGoogle(res);
    if (path === 'login/done' && req.method === 'GET') return fromGoogle(req, res);
    if (req.method !== 'GET' && !(URL.canParse(req.headers.origin ?? '') && new URL(req.headers.origin).host === req.headers.host)) throw new Refusal(403);
    const what = `${req.method} ${path}`;
    const person = await personOf(req);
    if (what === 'GET api/me') {
      const { name, email, signOff, asksFormal, writesFormal } = person ?? {};
      return json({ on: true, person: person && { name, email, signOff, asksFormal, writesFormal } });
    }
    if (what === 'POST logout') {
      await query('delete from sessions where token = $1', [hash(cookieOf(req, 'hs') ?? '')]);
      return done({ 'set-cookie': cookie('hs', '', 0) });
    }
    if (!person) throw new Refusal(401);
    if (what === 'GET api/account') return json(await account(person));
    if (what === 'POST api/papers') { await savePaper(person, await read(req)); return done(); }
    if (what === 'PUT api/me') {
      const { name, signOff, asksFormal, writesFormal } = await read(req);
      if (!isText(name, 80) || !isText(signOff, 500)) throw new Refusal(400);
      await query('update people set name = $2, sign_off = $3, asks_formal = coalesce($4, asks_formal), writes_formal = coalesce($5, writes_formal) where id = $1', [person.id, name.trim(), signOff.trim(), ...[asksFormal, writesFormal].map((is) => (typeof is === 'boolean' ? is : null))]);
      return done();
    }
    if (what === 'DELETE api/me') { await query('delete from people where id = $1', [person.id]); return done({ 'set-cookie': cookie('hs', '', 0) }); }
    const [, paper] = path.match(/^api\/papers\/(\d{1,9})$/) ?? [];
    if (paper && req.method === 'DELETE') { await query('delete from papers where id = $1 and person = $2', [paper, person.id]); return done(); }
    if (paper && req.method === 'GET') {
      const [found] = await query('select pdf from papers where id = $1 and person = $2 and pdf is not null', [paper, person.id]);
      if (found) return res.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="filled-form.pdf"', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' }).end(Buffer.from(found.pdf));
    }
    throw new Refusal(404);
  }

  return {
    personOf,
    addUsage,
    owns: (path) => /^(?:login|logout|api)(?:\/|$)/.test(path),
    handle: (req, res, path) => answer(req, res, path).catch((error) => {
      complain(error);
      if (!res.headersSent) res.writeHead(error.status ?? 503, { 'cache-control': 'no-store', ...(error.status === 413 && { connection: 'close' }) }).end();
    }),
  };
}

/** Says what failed, never whose papers or what was in them. */
export function complain(error) { if (!error.status) console.error('Accounts:', error.code ?? error.name); }

async function read(req) {
  const pieces = [];
  let size = 0;
  for await (const piece of req) {
    size += piece.length;
    if (size > MOST_BYTES) throw new Refusal(413);
    pieces.push(piece);
  }
  try {
    const m = JSON.parse(Buffer.concat(pieces));
    if (m && typeof m === 'object') return m;
  } catch { /* refused below */ }
  throw new Refusal(400);
}
