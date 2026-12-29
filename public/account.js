// The account page: signing in and out, past papers, the sign-off, and what was used this month.
import { make, saveDetails } from './desk.js';
import { gmailLink } from './handover.js';
import { logOutWhenIdle } from './idle.js';
import { idProblem, passwordProblem, tidyId } from './signup.js';

const $ = (selector) => document.querySelector(selector);
const number = new Intl.NumberFormat('en-IN');
const month = new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'Asia/Kolkata' }); // the month the server counts in
const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const DOWN = 'Your account cannot be reached right now. Try again in a minute.';

const leave = () => location.replace('/account?out');

const say = (text) => { $('#problem').textContent = text; };

/** Asks the server. Says so on the page, and gives null, when it could not be done. */
async function ask(path, method = 'GET', body) {
  const res = await fetch(path, { method, ...(body && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) }).catch(() => null);
  if (res?.status === 401) { leave(); return null; } // logged out by itself, or in another tab
  if (!res?.ok) { say(DOWN); return null; }
  say('');
  return res.status === 204 ? {} : res.json();
}

/** A button that asks once more before it deletes. */
function sure(button, question, run) {
  const label = button.textContent;
  button.onblur = () => { button.textContent = label; };
  button.onclick = () => { if (button.textContent === label) button.textContent = question; else run(); };
}

function row(paper) {
  const item = $(`#${paper.kind}-row`).content.firstElementChild.cloneNode(true);
  const isForm = paper.kind === 'form';
  item.querySelector('b').textContent = (isForm ? paper.title : paper.subject) || (isForm ? 'Form' : 'No subject');
  item.querySelector('.what > span').textContent = isForm ? 'Form, filled' : `Email${paper.to ? ` to ${paper.to}` : ''}. ${paper.how ?? ''}`;
  const time = item.querySelector('time');
  time.dateTime = paper.saved;
  time.textContent = day.format(new Date(paper.saved));
  const link = item.querySelector('a');
  if (isForm) link.href = `/api/papers/${paper.id}`;
  else {
    link.href = gmailLink({ to: paper.address, subject: paper.subject ?? '', body: paper.body ?? '' });
    item.querySelector('.text').textContent = paper.body ?? '';
    const copy = item.querySelector('.copy');
    copy.onclick = async () => { copy.textContent = await navigator.clipboard.writeText(paper.body ?? '').then(() => 'Copied', () => 'Could not copy'); };
  }
  sure(item.querySelector('.danger'), 'Delete for good?', async () => {
    if (!await ask(`/api/papers/${paper.id}`, 'DELETE')) return;
    item.remove();
    $('#none').hidden = Boolean($('#papers li'));
    $('#papers-title').focus();
  });
  return item;
}

function showInside(person, { papers, usage }) {
  $('#email').textContent = person.email;
  $('#owner').textContent = person.name || person.email;
  $('#usage-title').textContent = `${month.format(new Date())} so far`;
  $('#papers').replaceChildren(...papers.map(row));
  $('#none').hidden = papers.length > 0;
  $('#most').hidden = papers.length < 30;
  const used = { Forms: usage.forms, Emails: usage.emails, 'Minutes talked': Math.ceil(usage.seconds / 60), 'Sarvam tokens': usage.tokens, 'To pay': '₹0' };
  $('#usage').replaceChildren(...Object.entries(used).flatMap(([what, n]) => [make('dt', { textContent: what }), make('dd', { textContent: typeof n === 'number' ? number.format(n) : n })]));
  const { name, signOff, asks, writes } = $('#ending').elements;
  name.value = person.name;
  signOff.value = person.signOff;
  asks.value = person.asksFormal ? 'formal' : 'home';
  writes.value = person.writesFormal ? 'formal' : 'warm';
  $('.board').classList.toggle('new', !papers.length);
  for (const id of ['#inside', '#logout', '#end']) $(id).hidden = false;
}

$('#ending').oninput = () => { $('#saved').textContent = ''; };
$('#ending').onsubmit = async (e) => {
  e.preventDefault();
  const { name, signOff, asks, writes } = e.target.elements;
  if (await ask('/api/me', 'PUT', { name: name.value, signOff: signOff.value, asksFormal: asks.value === 'formal', writesFormal: writes.value === 'formal' })) {
    $('#saved').textContent = 'Saved, for your next form and email.';
    $('#owner').textContent = name.value.trim() || $('#email').textContent;
  }
};
// Someone who leaves may leave the computer to others, so what this browser remembers goes too.
$('#logout').onclick = async () => { if (await ask('/logout', 'POST')) { saveDetails({}); location.reload(); } };
sure($('#erase'), 'Delete everything for good?', async () => { if (await ask('/api/me', 'DELETE')) { saveDetails({}); location.reload(); } });

// --- signing in with an ID and a password ---

const REFUSED = {
  400: 'That one is easy to guess. Try three or four words in a row.',
  401: 'That ID and password do not match.',
  409: 'Someone already has that ID. Try another.',
  429: 'Too many tries. Wait 15 minutes, then try again.',
  507: 'There is no room for new accounts right now.',
};
const byId = $('#by-id');
const go = byId.querySelector('[type=submit]');
let isNew = false;

function wrong(text, field) {
  $('#wrong').textContent = text;
  for (const name of ['id', 'password']) byId.elements[name].setAttribute('aria-invalid', String(name === field));
  if (field) byId.elements[field].focus();
}
function turn() {
  byId.querySelector('h2').textContent = isNew ? 'Create an account' : 'Or use an ID and password';
  $('#rule').hidden = !isNew;
  byId.elements.password.autocomplete = isNew ? 'new-password' : 'current-password';
  go.textContent = isNew ? 'Create account' : 'Sign in';
  $('#turn').textContent = isNew ? 'I have an account' : 'Create an account';
}
$('#turn').onclick = () => { isNew = !isNew; turn(); wrong(''); byId.elements.id.focus(); };
$('#show').onchange = (e) => { byId.elements.password.type = e.target.checked ? 'text' : 'password'; };
byId.onsubmit = async (e) => {
  e.preventDefault();
  const id = tidyId(byId.elements.id.value);
  const password = byId.elements.password.value;
  const badId = isNew ? idProblem(id) : !id && 'Write your ID.';
  if (badId) return wrong(badId, 'id');
  const badPassword = isNew ? passwordProblem(id, password) : !password && 'Write your password.';
  if (badPassword) return wrong(badPassword, 'password');
  wrong('');
  go.disabled = true;
  go.textContent = 'Checking…';
  const res = await fetch(isNew ? '/signup' : '/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, password }) }).catch(() => null);
  if (res?.ok) return location.replace('/account');
  go.disabled = false;
  turn();
  wrong(REFUSED[res?.status] ?? DOWN, res?.status === 409 ? 'id' : 'password');
};

addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // Back must not show the papers of someone who logged out

const [isProblem, isOut] = ['?problem', '?out'].map((why) => location.search === why);
if (isProblem || isOut) history.replaceState(null, '', location.pathname);
const me = await ask('/api/me');
if (me && !me.on) say('Signing in is not switched on yet. Everything else works without it.');
else if (me && !me.person) {
  $('#door').hidden = false;
  document.title = 'Sign in | Half-Said';
  for (const way of document.querySelectorAll('[data-way]')) way.hidden = !me.ways.includes(way.dataset.way);
  if (isProblem) say('Signing in did not work. Please try again.');
  if (isOut) say('You were logged out, to keep your papers safe. Sign in again to see them.');
} else if (me) {
  logOutWhenIdle(leave);
  const account = await ask('/api/account');
  if (account) showInside(me.person, account);
}
$('#opening').hidden = true;
