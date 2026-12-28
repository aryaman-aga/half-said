// The account page: signing in and out, past papers, the sign-off, and what was used this month.
import { make } from './desk.js';
import { gmailLink } from './handover.js';

const $ = (selector) => document.querySelector(selector);
const number = new Intl.NumberFormat('en-IN');
const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const DOWN = 'Your account cannot be reached right now. Try again in a minute.';

const say = (text) => { $('#problem').textContent = text; };

/** Asks the server. Says so on the page, and gives null, when it could not be done. */
async function ask(path, method = 'GET', body) {
  const res = await fetch(path, { method, ...(body && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) }).catch(() => null);
  if (res?.status === 401) { location.reload(); return null; } // logged out in another tab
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
  item.querySelector('b').textContent = isForm ? `Form: ${paper.title}` : `${paper.subject || 'Email'}${paper.to ? `, to ${paper.to}` : ''}`;
  item.querySelector('summary span').textContent = `${paper.how}, ${day.format(new Date(paper.saved))}`;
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
  $('#papers').replaceChildren(...papers.map(row));
  $('#none').hidden = papers.length > 0;
  $('#most').hidden = papers.length < 30;
  const used = { Forms: usage.forms, Emails: usage.emails, 'Minutes talked': Math.ceil(usage.seconds / 60), 'Sarvam tokens': usage.tokens };
  $('#usage').replaceChildren(...Object.entries(used).flatMap(([what, n]) => [make('dt', { textContent: what }), make('dd', { textContent: number.format(n) })]));
  const { name, signOff } = $('#ending').elements;
  name.value = person.name;
  signOff.value = person.signOff;
  for (const id of ['#inside', '#who', '#end']) $(id).hidden = false;
}

$('#ending').oninput = () => { $('#saved').textContent = ''; };
$('#ending').onsubmit = async (e) => {
  e.preventDefault();
  const { name, signOff } = e.target.elements;
  if (await ask('/api/me', 'PUT', { name: name.value, signOff: signOff.value })) $('#saved').textContent = 'Saved. Your next email ends this way.';
};
$('#logout').onclick = async () => { if (await ask('/logout', 'POST')) location.reload(); };
sure($('#erase'), 'Delete everything for good?', async () => { if (await ask('/api/me', 'DELETE')) location.reload(); });

const isProblem = location.search === '?problem';
if (isProblem) history.replaceState(null, '', location.pathname);
const me = await ask('/api/me');
if (me && !me.on) say('Signing in is not switched on yet. Everything else works without it.');
else if (me && !me.person) {
  $('#door').hidden = false;
  document.title = 'Sign in | Half-Said';
  if (isProblem) say('Signing in did not work. Please try again.');
} else if (me) {
  const account = await ask('/api/account');
  if (account) showInside(me.person, account);
}
$('#opening').hidden = true;
