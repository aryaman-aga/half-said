// Copies the front page to a folder of its own, with its buttons opening the live app by way of a waiting page. Render runs this for the separate front page.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'front';

cpSync('public', out, { recursive: true, filter: (file) => !file.endsWith('desk.html') });
writeFileSync(join(out, 'index.html'), readFileSync('public/index.html', 'utf8').replaceAll('href="desk.html', 'href="waking.html'));
