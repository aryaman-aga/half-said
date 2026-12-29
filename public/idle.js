// Logs someone out when nobody has used the app for a while, so a page left open on a shared computer does not stay theirs.
import { keep, recall } from './desk.js';

const USED = 'half-said.used'; // shared by the tabs, so one nobody looks at does not log out the one in use
const IDLE_MS = 30 * 60_000; // the server ends the login after as long, see IDLE_MINUTES in accounts.js
const TELL_MS = 5 * 60_000; // how often the server hears that someone is still here
const CHECK_MS = 20_000;

/** Calls `onOut` once, when they are logged out. Gives `used`, for use other than by hand, and `out`, for a page that learns it another way. */
export function logOutWhenIdle(onOut) {
  let last = Date.now();
  let told = last;
  let isOut = false;
  keep(USED, last);
  const isOver = () => {
    const now = Date.now();
    const elsewhere = Number(recall(USED)) || 0;
    return now - Math.max(last, elsewhere <= now ? elsewhere : 0) >= IDLE_MS;
  };
  function out() {
    if (isOut) return;
    isOut = true;
    clearInterval(timer);
    onOut();
  }
  function check() {
    if (isOut || !isOver()) return;
    fetch('/logout', { method: 'POST' }).catch(() => {}); // the server ends it by itself too
    out();
  }
  async function used() {
    check(); // a laptop just opened: its first touch must not count as use
    const now = Date.now();
    if (isOut || now - last < 1000) return;
    keep(USED, last = now);
    if (now - told < TELL_MS) return;
    told = now;
    const { on, person } = await fetch('/api/me').then((r) => (r.ok ? r.json() : {}), () => ({}));
    if (on && !person) out(); // ended by the server, or in another tab
  }
  const timer = setInterval(check, CHECK_MS);
  for (const what of ['pointerdown', 'keydown', 'wheel']) addEventListener(what, used, { capture: true, passive: true });
  document.addEventListener('visibilitychange', check);
  return { used, out };
}
