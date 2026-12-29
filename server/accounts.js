// Signing in with Google, GitHub or an ID and password, the papers a person saved, and how much they used. Without its settings the app runs with no accounts at all.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { idProblem, passwordProblem, tidyId } from '../public/signup.js';

const IDLE_MINUTES = 30; // unused for this long, a login ends. The pages show it, see public/idle.js
const MOST_HOURS = 12; // and at the latest after this, so a stolen one does not last
const MOST_BYTES = 1.5 * 1024 * 1024; // a form as a picture, written as text. The sample is 0.15 MB
export const MOST_KEPT = { email: 100, form: 30 }; // of each, for one person
const MOST_STORED = 700 * 1024 * 1024; // for everyone. A free Neon database holds 1 GB, and signing in needs room too
const WAIT_MS = 10_000;
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const SCRAMBLE = { N: 2 ** 14, r: 8, p: 5 }; // OWASP's setting that needs 16 MB. The free host has little memory
const GUESSES = { window: 15 * 60_000, perId: 10, perVisitor: 40, all: 400, waiting: 10 };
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
  'alter table people alter column google_id drop not null, add column if not exists github_id text, add column if not exists login text, add column if not exists password text',
  'create unique index if not exists people_github on people (github_id)',
  'create unique index if not exists people_login on people (login)',
  'alter table sessions add column if not exists since timestamptz not null default now()',
];
const MONTH = "to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM')";

const hash = (token) => createHash('sha256').update(token).digest('hex');
const cookieOf = (req, name) => req.headers.cookie?.split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
/** Without `seconds` the browser forgets it when it closes. */
const cookie = (name, value, seconds) => `${name}=${value}; Path=/;${seconds === undefined ? '' : ` Max-Age=${seconds};`} HttpOnly; Secure; SameSite=Lax`;
const isText = (s, most) => typeof s === 'string' && s.length <= most && !s.includes('\0'); // Postgres cannot hold that one

class Refusal extends Error {
  constructor(status) { super(`refused (${status})`); this.status = status; }
}

/** Who can say who someone is: where to send them, and how to read the answer. Neither is asked for more than that. */
const SERVICES = {
  google: {
    path: 'login', column: 'google_id', askUrl: 'https://accounts.google.com/o/oauth2/v2/auth', tokenUrl: 'https://oauth2.googleapis.com/token', scope: { scope: 'openid email profile' },
    // It comes straight from Google over HTTPS, so its signature need not be checked again. Who it is for, and until when, must be.
    async who({ id_token }, { id }) {
      const who = JSON.parse(Buffer.from(id_token.split('.')[1], 'base64url'));
      if (who.aud !== id || !ISSUERS.includes(who.iss) || !(who.exp > Date.now() / 1000) || !who.sub) throw new Refusal(403);
      return { key: who.sub, name: who.name, email: who.email };
    },
  },
  github: {
    path: 'login/github', column: 'github_id', askUrl: 'https://github.com/login/oauth/authorize', tokenUrl: 'https://github.com/login/oauth/access_token', scope: {},
    async who({ access_token: token }, { userUrl = 'https://api.github.com/user' }) {
      if (!token) throw new Refusal(403);
      const res = await fetch(userUrl, { signal: AbortSignal.timeout(WAIT_MS), headers: { authorization: `Bearer ${token}`, accept: 'application/json' } });
      const who = await res.json();
      if (!res.ok || !Number.isInteger(who.id)) throw new Refusal(403);
      return { key: String(who.id), name: who.name || who.login, email: who.email };
    },
  },
};

const scrambled = promisify(scrypt);
const scramble = (password, salt) => scrambled(password.normalize('NFKC'), salt, 32, SCRAMBLE);
const NOBODY = `${randomBytes(16).toString('base64url')}.${randomBytes(32).toString('base64url')}`; // checked for an ID nobody has, so the time taken does not tell

/** `db` is anything with pg's query(text, values). `google` and `github` hold an id and secret each, or are left out. `origin` is this app's own address. */
export function createAccounts({ db, google, github, origin, mostStored = MOST_STORED }) {
  const services = Object.entries({ google, github }).filter(([, given]) => given).map(([name, given]) => ({ name, ...SERVICES[name], ...given }));
  const ways = [...services.map(({ name }) => name), 'password'];
  let ready;
  async function query(text, values) {
    ready ??= (async () => { for (const table of SCHEMA) await db.query(table); })().catch((error) => { ready = null; throw error; }); // tried again next time
    await ready;
    return (await db.query(text, values)).rows;
  }

  async function personOf(req) {
    const token = cookieOf(req, 'hs');
    if (!token) return null;
    const [person] = await query(`with used as (update sessions set ends = now() + interval '${IDLE_MINUTES} minutes' where token = $1 and ends > now() and since > now() - interval '${MOST_HOURS} hours' returning person)
      select p.id, p.name, coalesce(nullif(p.email, ''), p.login, p.name) as email, p.sign_off as "signOff", p.asks_formal as "asksFormal", p.writes_formal as "writesFormal" from used join people p on p.id = used.person`, [hash(token)]);
    return person ?? null;
  }

  async function addUsage(person, { tokens = 0, forms = 0, emails = 0, seconds = 0 }) {
    await query(`insert into usage (person, month, tokens, forms, emails, seconds) values ($1, ${MONTH}, $2, $3, $4, $5)
      on conflict (person, month) do update set tokens = usage.tokens + excluded.tokens, forms = usage.forms + excluded.forms, emails = usage.emails + excluded.emails, seconds = usage.seconds + excluded.seconds`, [person, tokens, forms, emails, seconds]);
  }

  // --- signing in ---

  /** Gives the cookie of a new login. */
  async function letIn(person) {
    const token = randomBytes(32).toString('base64url');
    await query('delete from sessions where ends < now()');
    await query(`insert into sessions (token, person, ends) values ($1, $2, now() + interval '${IDLE_MINUTES} minutes')`, [hash(token), person]);
    return cookie('hs', token);
  }

  function goAsk({ path, id, askUrl, scope }, res) {
    const state = randomBytes(24).toString('base64url');
    const asks = new URLSearchParams({ client_id: id, redirect_uri: `${origin}/${path}/done`, response_type: 'code', ...scope, state, prompt: 'select_account' });
    res.writeHead(302, { location: `${askUrl}?${asks}`, 'set-cookie': cookie('hs_state', state, 600), 'cache-control': 'no-store' }).end();
  }

  async function comeBack(service, req, res) {
    const go = (location, ...cookies) => res.writeHead(302, { location, 'set-cookie': [cookie('hs_state', '', 0), ...cookies], 'cache-control': 'no-store' }).end();
    const asked = new URL(req.url, origin).searchParams;
    const state = cookieOf(req, 'hs_state');
    if (!state || state !== asked.get('state') || !asked.get('code')) return go('/account?problem');
    const { path, column, id, secret, tokenUrl } = service;
    try {
      const answer = await fetch(tokenUrl, {
        method: 'POST', signal: AbortSignal.timeout(WAIT_MS), headers: { accept: 'application/json' },
        body: new URLSearchParams({ code: asked.get('code'), client_id: id, client_secret: secret, redirect_uri: `${origin}/${path}/done`, grant_type: 'authorization_code' }),
      });
      const who = await service.who(await answer.json(), service);
      const name = String(who.name ?? '').slice(0, 80);
      const [person] = await query(`insert into people (${column}, name, email, sign_off) values ($1, $2, $3, $4) on conflict (${column}) do update set email = excluded.email returning id`, [who.key, name, who.email ?? '', `Regards,\n${name}`]);
      go('/account', await letIn(person.id));
    } catch (error) {
      complain(error);
      go('/account?problem');
    }
  }

  // shortcut: counted in memory, so a restart forgets them. Enough while there is one server
  const guesses = new Map();
  function guess(key, most) {
    const now = Date.now();
    for (const [old, { until }] of guesses) if (until < now) guesses.delete(old);
    const seen = guesses.get(key) ?? { n: 0, until: now + GUESSES.window };
    guesses.set(key, seen);
    if (++seen.n > most) throw new Refusal(429);
  }

  let queue = Promise.resolve();
  let waiting = 0;
  /** One password at a time: scrambling is slow on purpose, and people are talking meanwhile. */
  async function inTurn(password, salt) {
    if (waiting >= GUESSES.waiting) throw new Refusal(429);
    waiting++;
    const mine = queue.then(() => scramble(password, salt));
    queue = mine.catch(() => {});
    return mine.finally(() => { waiting--; });
  }

  async function withPassword(req, isNew, visitor) {
    const given = await read(req);
    const id = tidyId(given.id);
    const password = typeof given.password === 'string' ? given.password : '';
    if (isNew && (idProblem(id) || passwordProblem(id, password))) throw new Refusal(400);
    guess('all', GUESSES.all);
    guess(`from ${visitor}`, GUESSES.perVisitor);
    if (isNew) {
      if (await isFull()) throw new Refusal(507);
      const salt = randomBytes(16);
      const kept = `${salt.toString('base64url')}.${(await inTurn(password, salt)).toString('base64url')}`;
      const [person] = await query("insert into people (login, password, name, email, sign_off) values ($1, $2, '', '', '') on conflict (login) do nothing returning id", [id, kept]);
      if (!person) throw new Refusal(409);
      return letIn(person.id);
    }
    if (idProblem(id) || password.length > 200) throw new Refusal(401);
    guess(`as ${id}`, GUESSES.perId);
    const [person] = await query('select id, password from people where login = $1', [id]);
    const [salt, kept] = (person?.password ?? NOBODY).split('.').map((part) => Buffer.from(part, 'base64url'));
    if (!timingSafeEqual(await inTurn(password, salt), kept) || !person) throw new Refusal(401);
    guesses.delete(`as ${id}`);
    return letIn(person.id);
  }

  // --- what a signed-in person can do ---

  async function isFull() {
    const [{ stored }] = await query('select pg_database_size(current_database()) as stored');
    return Number(stored) > mostStored;
  }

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
    if (await isFull()) throw new Refusal(507);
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

  async function answer(req, res, path, visitor) {
    const json = (body) => res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(body));
    const done = (setCookie) => res.writeHead(204, { 'cache-control': 'no-store', ...(setCookie && { 'set-cookie': setCookie }) }).end();
    if (req.method === 'GET') {
      for (const service of services) {
        if (path === service.path) return goAsk(service, res);
        if (path === `${service.path}/done`) return comeBack(service, req, res);
      }
    }
    if (req.method !== 'GET' && !(URL.canParse(req.headers.origin ?? '') && new URL(req.headers.origin).host === req.headers.host)) throw new Refusal(403);
    const what = `${req.method} ${path}`;
    if (what === 'POST signup' || what === 'POST login') return done(await withPassword(req, what === 'POST signup', visitor));
    const person = await personOf(req);
    if (what === 'GET api/me') {
      const { name, email, signOff, asksFormal, writesFormal } = person ?? {};
      return json({ on: true, ways, person: person && { name, email, signOff, asksFormal, writesFormal } });
    }
    if (what === 'POST logout') {
      await query('delete from sessions where token = $1', [hash(cookieOf(req, 'hs') ?? '')]);
      return done(cookie('hs', '', 0));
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
    if (what === 'DELETE api/me') { await query('delete from people where id = $1', [person.id]); return done(cookie('hs', '', 0)); }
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
    owns: (path) => /^(?:login|logout|signup|api)(?:\/|$)/.test(path),
    handle: (req, res, path, visitor) => answer(req, res, path, visitor).catch((error) => {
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
