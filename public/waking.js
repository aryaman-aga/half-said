// Waits for the app, then goes to what was picked on the front page.
import { APP, wake } from './wake.js';

const go = () => location.replace(`${APP}desk.html${location.search}`);
wake(go);
setTimeout(go, 90_000); // never leave them stuck here
