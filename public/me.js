// Who is signed in, and the copy their account keeps of what they finish. Signed out, nothing is saved.
import { desk, onChange, refresh } from './desk.js';
import { logOutWhenIdle } from './idle.js';

const line = document.querySelector('#me');
const visit = `${Date.now()}-${Math.random()}`; // so tomorrow's first email does not replace today's
let isSignedIn = false;
let idle;

export const hasAccount = () => isSignedIn;

/** What is on the desk stays. Only the copies stop. */
function loggedOut() {
  isSignedIn = false;
  line.querySelector('a').textContent = 'Sign in again';
  document.querySelector('#form-stays').textContent = 'The filled form stays in this browser.';
  refresh();
}

export async function whoIsIt() {
  const { on, person } = await fetch('/api/me').then((r) => (r.ok ? r.json() : {}), () => ({}));
  if (!on) return;
  line.hidden = false;
  if (!person) return;
  isSignedIn = true;
  line.querySelector('a').textContent = 'Your account';
  document.querySelector('#form-stays').textContent = 'A copy of the filled form goes to your account, without ID, bank and card numbers.';
  desk.me = person.name || desk.me; // an account made with an ID has no name yet
  desk.signOff = person.signOff;
  idle = logOutWhenIdle(loggedOut);
  onChange(idle.used); // talking counts as use too
  refresh();
}

/** `key` is the paper's name on this desk: finishing the same one again replaces its copy. Says whether it was kept. */
export async function keepCopy({ key, ...paper }) {
  if (!isSignedIn) return false;
  const isKept = await fetch('/api/papers', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: `${visit}-${desk.round}-${key}`, ...paper }) }).then((r) => { if (r.status === 401) idle.out(); return r.ok; }, () => false);
  const status = line.querySelector('[role=status]');
  status.textContent = isKept ? 'Saved' : 'Not saved';
  if (isKept) setTimeout(() => { status.textContent = ''; }, 4000);
  return isKept;
}
