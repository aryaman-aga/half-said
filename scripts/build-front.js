// Copies the front page to a folder of its own. Its links open /form/, /email/, /date/, /reply/ and /account/ there, pages that wait for the live app and go on to it. /privacy/ is a whole page there. Render runs this for the separate front page.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'front';

cpSync('public', out, { recursive: true, filter: (file) => !/(?:desk|waking|account|privacy)\.html$|account\.(?:js|css)$/.test(file) });
for (const page of ['form', 'email', 'date', 'reply', 'account']) cpSync('public/waking.html', join(out, page, 'index.html'));
mkdirSync(join(out, 'privacy'));
for (const [page, to] of [['index', 'index.html'], ['privacy', 'privacy/index.html']]) {
  writeFileSync(join(out, to), readFileSync(`public/${page}.html`, 'utf8').replace(/href="(\/?(?:form|email|date|reply|account|privacy))"/g, 'href="$1/"'));
}
