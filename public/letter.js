// The letters page: which letter it is, and a letter that came, from a photo to what it asks and by when. The reply to that is an ordinary email card.
import { desk, localDay, make, refresh, tell } from './desk.js';
import { LETTERS } from './letters.js';
import { jpegOf, loadPhoto } from './page.js';
import { think } from './umm.js';

const $ = (selector) => document.querySelector(selector);
let state = 'none'; // none, reading, ready
let isSample = false;
const { dataset } = document.documentElement;
const UNDERSTOOD = ['hi-IN', 'en-IN']; // by the letters with blanks

export const isLetterReady = () => state === 'ready';
export const isSampleLetter = () => isSample;

export const isAt = (step) => dataset.letters === step; // pick, photo or filled

function go(step) {
  if (!dataset.letters) return; // another page
  dataset.letters = step;
  for (const option of $('#language').options) option.disabled = step === 'filled' && !UNDERSTOOD.includes(option.value);
}

function fitLanguage() {
  const isUnderstood = UNDERSTOOD.includes($('#language').value);
  $('#pick-language').hidden = isUnderstood;
  for (const button of document.querySelectorAll('.kind[data-type]')) button.disabled = !isUnderstood;
}

function choose(type) {
  tell({ type: 'template', name: type, knowsMe: Boolean(desk.me.trim()) });
  go('filled');
}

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
  if (m.type === 'fresh') { show('none'); go('pick'); }
  if (m.type === 'refused' && m.what === 'letter') show('none', m.message);
  if (m.type !== 'letter' || state !== 'reading') return;
  if (m.state === 'failed') show('none', m.isDown ? 'Sarvam is not answering just now, so no letter can be read. Your photo is fine. Try again in a minute.' : 'That letter could not be read. Try a sharper photo, taken straight from above.');
  if (m.state === 'ready') { paintFacts(m.facts); show('ready'); }
}

export function startLetter() {
  $('#pick').prepend(...Object.entries(LETTERS).map(([type, { title: [english, hindi], say }]) => {
    const button = make('button', { type: 'button', className: `kind ${type}`, onclick: () => choose(type) },
      make('strong', { lang: 'hi', textContent: hindi }), make('span', { textContent: english }), make('q', { className: 'hand', lang: 'hi', textContent: say }));
    button.dataset.type = type;
    return button;
  }));
  $('#language').addEventListener('change', fitLanguage);
  fitLanguage(); // a browser may bring back an earlier choice
  $('#pick-got').onclick = () => { go('photo'); refresh(); $('#letter-start-title').focus(); };
  $('#letter-file').onchange = ({ target }) => {
    const [file] = target.files;
    if (!file) return;
    const url = URL.createObjectURL(file);
    open(url, false).finally(() => URL.revokeObjectURL(url));
    target.value = ''; // so the same photo can be chosen again
  };
  $('#letter-sample').onclick = () => open('sample-letter.svg', true);
}
