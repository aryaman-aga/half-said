// Copies the front page to a folder of its own, for the address that was shared first. Its links open the app itself, and /form/, /email/, /date/, /reply/ and /account/ there pass people on to it. /privacy/ is a whole page there. Render runs this for the separate front page.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const APP = 'https://half-said-app.vercel.app/';
const out = process.argv[2] ?? 'front';

cpSync('public', out, { recursive: true, filter: (file) => !/(?:desk|account|privacy)\.html$|account\.(?:js|css)$/.test(file) });
const moved = readFileSync('scripts/moved.html', 'utf8');
for (const page of ['form', 'email', 'date', 'reply', 'account', 'privacy']) mkdirSync(join(out, page));
for (const page of ['form', 'email', 'date', 'reply', 'account']) writeFileSync(join(out, page, 'index.html'), moved.replaceAll('{to}', APP + page));
for (const [page, to] of [['index', 'index.html'], ['privacy', 'privacy/index.html']]) {
  writeFileSync(join(out, to), readFileSync(`public/${page}.html`, 'utf8').replace(/href="\/?(form|email|date|reply|account)"/g, `href="${APP}$1"`).replace('href="privacy"', 'href="privacy/"'));
}
