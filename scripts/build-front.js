// Copies the front page to a folder of its own. Its links open /form/, /email/, /date/, /reply/ and /account/ there, pages that wait for the live app and go on to it. Render runs this for the separate front page.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'front';

cpSync('public', out, { recursive: true, filter: (file) => !/(?:desk|waking|account)\.html$|account\.(?:js|css)$/.test(file) });
for (const page of ['form', 'email', 'date', 'reply', 'account']) cpSync('public/waking.html', join(out, page, 'index.html'));
writeFileSync(join(out, 'index.html'), readFileSync('public/index.html', 'utf8').replace(/href="(form|email|date|reply|account)"/g, 'href="$1/"'));
