// Who is signed in, and the copy their account keeps of what they finish. Signed out, nothing is saved.
import { desk, refresh } from './desk.js';

const line = document.querySelector('#me');
const visit = `${Date.now()}-${Math.random()}`; // so tomorrow's first email does not replace today's
let isSignedIn = false;

export const hasAccount = () => isSignedIn;

export async function whoIsIt() {
  const { on, person } = await fetch('/api/me').then((r) => (r.ok ? r.json() : {}), () => ({}));
  if (!on) return;
  line.hidden = false;
  if (!person) return;
  isSignedIn = true;
  line.querySelector('a').textContent = 'Your account';
  document.querySelector('#form-stays').textContent = 'A copy of the filled form goes to your account, without ID, bank and card numbers.';
  desk.me = person.name;
  desk.signOff = person.signOff;
  refresh();
}

/** `key` is the paper's name on this desk: finishing the same one again replaces its copy. Says whether it was kept. */
export async function keepCopy({ key, ...paper }) {
  if (!isSignedIn) return false;
  const isKept = await fetch('/api/papers', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: `${visit}-${desk.round}-${key}`, ...paper }) }).then((r) => r.ok, () => false);
  const status = line.querySelector('[role=status]');
  status.textContent = isKept ? 'Saved to your account' : 'This could not be saved to your account. Try again.';
  if (isKept) setTimeout(() => { status.textContent = ''; }, 4000);
  return isKept;
}
