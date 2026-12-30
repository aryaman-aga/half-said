// Serves the page and joins each browser to its own desk. Five people can talk at once, the rest wait.
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { complain, createAccounts } from './accounts.js';
import { LETTERS } from '../public/letters.js';
import { LANGUAGES } from './prompts.js';
import { createSarvam } from './sarvam.js';
import { Budget, Session } from './session.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const HEADERS = {
  'content-security-policy': "default-src 'self'; connect-src 'self' ws: wss:; style-src 'self' 'sha256-HZ4rB03Xrq48TXRrshZ0A/rzCbrI8O6Hcrjxi45i7Q8=' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
  'strict-transport-security': 'max-age=31536000',
  'permissions-policy': 'microphone=(self), camera=(self)',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'cache-control': 'no-cache',
};
const LIMITS = { atOnce: 5, talksPerVisitor: 15, talksPerDay: 150, formsPerVisitor: 8, formsPerDay: 80, trustProxy: false, moveMs: 0 };
const PER_MINUTE = { read: 45, draft: 10 }; // Sarvam 105B allows 60 a minute for the whole account
const AUDIO_BYTES_PER_MS = 32; // 16 kHz, 16-bit, mono
const AUDIO_HEAD_START_MS = 5_000;
const MAX_MESSAGE = 6 * 1024 * 1024; // two photos of a page
const MAX_TEXT = 2_000;
const MAX_BLANKS = 90;
const { PORT = 3001 } = process.env;
const COUNT_MS = 5_000; // what a signed-in person used is added up this often, not at every call
const PING_MS = 25_000; // keeps hosting proxies from closing a quiet socket

const PAPER = /^(?:form|(?:mail|event|note|filled)\d{1,3})$/;
const isLanguage = (code) => Object.hasOwn(LANGUAGES, code);
const BLANK = /^(?:to|about|attach|language|body|subject|what|when|time|place|title|as|rel|who|class|days|why|me|doc|msg|\d{1,3})$/;
const PAGES = ['form', 'email', 'date', 'reply'];
const SHAPES = ['box', 'line', 'comb', 'tick'];
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const isText = (s, most = MAX_TEXT) => typeof s === 'string' && s.length <= most;
const isNumber = (n) => Number.isInteger(n) && n > 0 && n < 1000;
const isPhoto = (s) => typeof s === 'string' && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(s); // "/9j/" is how every JPEG begins
const isBlanks = (list) => Array.isArray(list) && list.length > 0 && list.length <= MAX_BLANKS && list.every((b) => isNumber(b?.n) && SHAPES.includes(b.type));

export function createApp({ sarvam, limits: given = {}, accounts, countMs = COUNT_MS, budget = new Budget(PER_MINUTE) }) {
  const limits = { ...LIMITS, ...given };
  const line = []; // everyone who wants to talk. The first `atOnce` are talking
  const seats = new Map(); // key to the visitor who may go on over a new connection, for a host that cuts each one after a few minutes
  let day = '';
  let used = { talk: new Map(), form: new Map() }; // visitor to count. In memory only, and forgotten every day

  // shortcut: a visitor can fake this header. The daily limit still caps the spend, and wrong passwords are counted for each ID too.
  const visitorOf = (req) => (limits.trustProxy && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress;

  // Only names found in public/ can ever be served, so a crafted path has nothing to reach.
  const files = new Set(readdirSync(PUBLIC, { withFileTypes: true }).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => f.name));
  const http = createServer((req, res) => {
    const asked = req.url.split('?')[0].slice(1) || 'index.html';
    const name = PAGES.includes(asked) ? 'desk.html' : ['account', 'privacy'].includes(asked) ? `${asked}.html` : asked; // which.js reads the address to tell the three apart
    const reply = (status, type, body) => {
      res.writeHead(status, { ...HEADERS, 'content-type': type.startsWith('image/') ? type : `${type}; charset=utf-8` });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    if (accounts?.owns(asked)) { res.setHeaders(new Map(Object.entries(HEADERS))); return void accounts.handle(req, res, asked, visitorOf(req)); }
    if (asked === 'api/me') return reply(200, 'application/json', '{"on":false,"person":null}');
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405, 'text/plain', 'Not allowed');
    if (!files.has(name)) return reply(404, 'text/plain', 'Not found');
    reply(200, TYPES[extname(name)] ?? 'application/octet-stream', readFileSync(PUBLIC + name));
  });

  /** Counts one more talk or form, or says why not. */
  function refusal(what, visitor) {
    const now = new Date().toISOString().slice(0, 10);
    if (now !== day) { day = now; used = { talk: new Map(), form: new Map() }; }
    const counts = used[what];
    const mine = counts.get(visitor) ?? 0;
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    if (mine >= limits[`${what}sPerVisitor`]) return `You have used all your ${what === 'talk' ? 'talks' : 'forms'} for today. Come back tomorrow.`;
    if (total >= limits[`${what}sPerDay`]) return `Half-Said has used up its ${what === 'talk' ? 'talks' : 'forms'} for today. Come back tomorrow.`;
    counts.set(visitor, mine + 1);
    return null;
  }

  function leave(who) {
    const at = line.indexOf(who);
    if (at < 0) return;
    line.splice(at, 1);
    count();
    if (at < limits.atOnce) line[limits.atOnce - 1]?.begin();
    line.forEach((other, i) => { if (i >= Math.max(limits.atOnce, at)) other.send({ type: 'queue', ahead: i - limits.atOnce + 1 }); });
  }

  /** The more people talk, the smaller each one's share of Sarvam's requests. */
  function count() { budget.people = Math.max(1, Math.min(line.length, limits.atOnce)); }

  const wss = new WebSocketServer({
    server: http,
    path: '/desk',
    maxPayload: MAX_MESSAGE,
    verifyClient: ({ origin, req }, done) => {
      const ok = URL.canParse(origin ?? '') && new URL(origin).host === req.headers.host;
      done(ok, 403);
    },
  });

  wss.on('connection', (first, req) => {
    first.on('error', () => {}); // 'close' always follows
    const back = new URL(req.url, 'http://here').searchParams.get('back');
    if (back) return seats.has(back) ? seats.get(back)(first) : first.close(4404); // the page tries again, or keeps the one it has
    let ws;
    const key = randomUUID();
    const visitor = visitorOf(req);
    const send = (message) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message)); };
    let person; // read again at every "New email", since they may have changed how it should sound
    let used = { tokens: 0, forms: 0, seconds: 0 };
    let counting;
    async function writeDown() {
      counting = null;
      const now = used;
      used = { tokens: 0, forms: 0, seconds: 0 };
      const who = await person;
      if (who) await accounts.addUsage(who.id, now).catch(complain);
    }
    function tally(what, amount) {
      used[what] += amount;
      if (accounts) counting ??= setTimeout(writeDown, countMs);
    }
    const counted = sarvam.countedBy((tokens) => tally('tokens', tokens));
    const start = () => {
      person = accounts?.personOf(req).catch(complain);
      const next = new Session({ sarvam: counted, send, budget, sendAudio: (pcm) => ws.send(pcm), onStop: () => { leave(me); if (isBack) queueUp(); } });
      person?.then((who) => { if (who) next.tone = { asksFormal: who.asksFormal, writesFormal: who.writesFormal }; });
      return next;
    };
    let session = start();
    const most = AUDIO_HEAD_START_MS * AUDIO_BYTES_PER_MS;
    let allowance = most;
    let last = Date.now();
    let wanted; // the talk this visitor asked for
    let isBack = false; // asked again while the last words of the previous talk were still coming in
    const me = {
      send,
      begin() {
        const message = refusal('talk', visitor);
        if (message) { send({ type: 'refused', what: 'talk', message }); return leave(me); }
        send({ type: 'talking' });
        session.talk(wanted);
      },
    };
    function queueUp() {
      isBack = false;
      line.push(me);
      count();
      if (line.length <= limits.atOnce) me.begin(); else send({ type: 'queue', ahead: line.length - limits.atOnce });
    }

    const hear = (data, isBinary) => {
      if (isBinary) {
        // Listening is billed by length, so take no more than real time.
        const now = Date.now();
        allowance = Math.min(most, allowance + (now - last) * AUDIO_BYTES_PER_MS);
        last = now;
        if (data.length > allowance) return;
        allowance -= data.length;
        if (session.talking) tally('seconds', data.length / AUDIO_BYTES_PER_MS / 1000);
        return session.audio(data);
      }
      let m;
      try { m = JSON.parse(data); } catch { return; }
      const isPaper = typeof m?.id === 'string' && PAPER.test(m.id);
      switch (m?.type) {
        case 'talk': {
          if (session.talking || !isDay(m.today) || !isLanguage(m.language)) return;
          wanted = { today: m.today, language: m.language, typed: m.typed === true, page: PAGES.includes(m.page) ? m.page : 'form' };
          if (!line.includes(me)) return queueUp();
          isBack = line.indexOf(me) < limits.atOnce;
          return;
        }
        case 'stop': {
          if (session.talking) return void session.stop();
          if (isBack) isBack = false; else leave(me);
          return;
        }
        case 'typing': return session.talking && isText(m.text) ? session.typing(m.text) : undefined;
        case 'say': return session.talking && isText(m.text) ? session.say(m.text) : undefined;
        case 'form': {
          if (!Array.isArray(m.marked) || ![1, 2].includes(m.marked.length) || !m.marked.every(isPhoto) || !isBlanks(m.blanks)) return;
          const message = refusal('form', visitor);
          if (message) return send({ type: 'refused', what: 'form', message });
          tally('forms', 1);
          return void session.form({ language: isLanguage(m.language) ? m.language : undefined, marked: m.marked, blanks: m.blanks.map(({ n, type, cells, row, part }) => ({ n, type, cells: isNumber(cells) ? cells : 0, row: isNumber(row) ? row : 0, part: m.marked[1] && part === 1 ? 1 : 0 })) });
        }
        case 'letter': {
          if (!isPhoto(m.photo) || !isDay(m.today) || !isLanguage(m.language)) return;
          const message = refusal('form', visitor);
          if (message) return send({ type: 'refused', what: 'letter', message });
          return void session.letter({ photo: m.photo, today: m.today, language: m.language });
        }
        case 'template': return typeof m.name === 'string' && Object.hasOwn(LETTERS, m.name) ? session.template(m.name, { knowsMe: m.knowsMe === true }) : undefined;
        case 'clear': return session.clearForm();
        case 'fresh': { // "New email". A new session, so nothing late from the old one can reach the new page
          session.close();
          isBack = false;
          leave(me);
          session = start();
          return send({ type: 'fresh' });
        }
        case 'hand': return isPaper && typeof m.blank === 'string' && BLANK.test(m.blank) ? session.hand(m.id, m.blank) : undefined;
        case 'lock': return isPaper ? session.lock(m.id, m.on === true) : undefined;
        case 'aside': return isPaper ? session.setAside(m.id, m.on === true) : undefined;
        case 'redraft': return isPaper ? session.redraft(m.id) : undefined;
        case 'field': return isNumber(m.n) && isText(m.label, 80) && m.label.trim() ? session.field(m.n, m.label.trim()) : undefined;
      }
    };
    function sit(next) {
      ws = next;
      next.on('message', hear);
      next.on('close', () => { if (ws === next) { seats.delete(key); session.close(); leave(me); } });
      next.alive = true;
      next.on('pong', () => { next.alive = true; });
      if (!limits.moveMs) return;
      seats.set(key, sit);
      send({ type: 'seat', key, ms: limits.moveMs });
    }
    sit(first);
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
  }, PING_MS);
  http.on('close', () => clearInterval(heartbeat));
  return http;
}

async function openDatabase(connectionString) {
  const { default: pg } = await import('pg');
  const ssl = !/@(?:localhost|127\.0\.0\.1)[:/]/.test(connectionString); // encrypted and checked, also when the address forgets to ask for it
  const pool = new pg.Pool({ connectionString, ssl, max: 3, connectionTimeoutMillis: 10_000, query_timeout: 10_000 });
  pool.on('error', complain); // a free database hangs up when it is idle, and that must not stop the app
  return pool;
}

/** The app as its settings say. Also what Vercel runs, see api/index.js. */
export async function fromSettings() {
  const key = process.env.SARVAM_API_KEY?.trim(); // hosts' settings pages often add a line break
  const { SARVAM_BASE: base, TRUST_PROXY } = process.env;
  if (!key) {
    console.error('No Sarvam key. Copy .env.example to .env, put your key in it, then start again.');
    process.exit(1);
  }
  const limit = (name, fallback) => {
    const n = Number(process.env[name] || fallback);
    if (!Number.isInteger(n) || n < 0) { console.error(`${name} must be a whole number.`); process.exit(1); }
    return n;
  };
  const { DATABASE_URL, RENDER_EXTERNAL_URL, VERCEL, VERCEL_PROJECT_PRODUCTION_URL } = process.env; // the hosts set the last three themselves
  const hasAccounts = Boolean(DATABASE_URL);
  const service = (name) => {
    const [id, secret] = ['ID', 'SECRET'].map((part) => process.env[`${name}_CLIENT_${part}`]?.trim());
    return id && secret ? { id, secret } : undefined;
  };
  const app = createApp({
    sarvam: createSarvam({ key, base: base || undefined }),
    accounts: hasAccounts ? createAccounts({
      db: await openDatabase(DATABASE_URL.trim()),
      google: service('GOOGLE'),
      origin: RENDER_EXTERNAL_URL || (VERCEL_PROJECT_PRODUCTION_URL ? `https://${VERCEL_PROJECT_PRODUCTION_URL}` : `http://localhost:${PORT}`),
    }) : undefined,
    limits: {
      talksPerVisitor: limit('MAX_TALKS_PER_VISITOR', LIMITS.talksPerVisitor),
      talksPerDay: limit('MAX_TALKS_PER_DAY', LIMITS.talksPerDay),
      formsPerVisitor: limit('MAX_FORMS_PER_VISITOR', LIMITS.formsPerVisitor),
      formsPerDay: limit('MAX_FORMS_PER_DAY', LIMITS.formsPerDay),
      trustProxy: TRUST_PROXY === '1' || Boolean(VERCEL),
      moveMs: VERCEL ? 200_000 : 0, // it cuts every connection after 300 s, and a hidden tab may be a minute late
    },
  });
  // One person's fault must not end everyone else's talk. Only where it happened is logged, never what was said.
  process.on('unhandledRejection', (error) => console.error('A talk went wrong', error?.stack?.split('\n').filter((line) => line.startsWith('    at ')).slice(0, 4).join('\n')));
  return app;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  (await fromSettings()).listen(PORT, () => console.log(`Half-Said is ready: http://localhost:${PORT}${process.env.DATABASE_URL ? ', with accounts' : ''}`));
}
