// A letter that came: from a photo, to what it asks and by when. The reply is an ordinary email card.
import { localDay, make, tell } from './desk.js';
import { jpegOf, loadPhoto } from './page.js';
import { think } from './umm.js';

const $ = (selector) => document.querySelector(selector);
let state = 'none'; // none, reading, ready
let isSample = false;

export const isLetterReady = () => state === 'ready';
export const isSampleLetter = () => isSample;

function show(next, problem = '') {
  state = next;
  document.documentElement.toggleAttribute('data-letter', state !== 'none'); // the page makes room for the reply
  $('#letter-start').hidden = state !== 'none';
  $('#letter-read').hidden = state === 'none';
  $('#letter-problem').textContent = problem;
  $('#letter-status').textContent = state === 'reading' ? 'Reading the letter… You can start answering now.' : '';
  think($('#letter-thinking'), state === 'reading');
  $('#letter-check').textContent = state === 'ready' ? 'A computer read this. Check it against the letter.' : 'Your photo';
  $('#letter-box').open = state !== 'ready' || matchMedia('(min-width: 821px)').matches; // on a phone it would push the reply out of sight
  if (state !== 'ready') $('#letter-facts').replaceChildren();
}

async function open(url, sample) {
  isSample = sample;
  try {
    const photo = await loadPhoto(url);
    $('#letter-photo').replaceChildren(photo);
    show('reading');
    $('#letter-title').focus();
    tell({ type: 'letter', photo: jpegOf(photo), today: localDay(), language: $('#language').value });
  } catch {
    show('none', 'That file did not open as a picture. Try a JPG or PNG photo.');
  }
}

const dayName = (day) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** The last day is never guessed, so each case says what the person still has to look for. */
function lastDay({ due, deadline }) {
  if (due && due < localDay()) return [`${dayName(due)}. That day has gone by.`, deadline];
  if (due) return [dayName(due), deadline];
  return deadline ? ['Work it out from this line:', deadline] : ['None found. Check the letter yourself.'];
}

function paintFacts(facts) {
  const [day, line] = lastDay(facts);
  const row = (name, value, ...more) => value && [make('dt', { textContent: name }), make('dd', {}, make('p', { textContent: value }), ...more)];
  $('#letter-facts').replaceChildren(...[
    row('It asks you to', facts.wants),
    row('Last day to answer', day, line && make('q', { className: 'small', textContent: line })),
    row('From', facts.from),
    row('Reference', facts.reference),
  ].filter(Boolean).flat());
}

export function letterNews(m) {
  if (m.type === 'fresh') show('none');
  if (m.type === 'refused' && m.what === 'letter') show('none', m.message);
  if (m.type !== 'letter' || state !== 'reading') return;
  if (m.state === 'failed') show('none', m.isDown ? 'Sarvam is not answering just now, so no letter can be read. Your photo is fine. Try again in a minute.' : 'That letter could not be read. Try a sharper photo, taken straight from above.');
  if (m.state === 'ready') { paintFacts(m.facts); show('ready'); }
}

export function startLetter() {
  $('#letter-file').onchange = ({ target }) => {
    const [file] = target.files;
    if (!file) return;
    const url = URL.createObjectURL(file);
    open(url, false).finally(() => URL.revokeObjectURL(url));
    target.value = ''; // so the same photo can be chosen again
  };
  $('#letter-sample').onclick = () => open('sample-letter.svg', true);
}
