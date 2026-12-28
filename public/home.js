// Plays the front page's two sentences. Without this script the finished form is simply shown.
import { APP, wake } from './wake.js';

const $ = (selector) => document.querySelector(selector);
const WORD_MS = 240; // about how fast people talk
const PAUSE = 3; // beats after the last word before pencil turns to ink
const SAID = {
  form: $('#sentence').textContent,
  reply: 'Discharge summary kal tak bhej dungi, nahi, parso tak. Cancelled cheque is email ke saath hai.',
};

const replay = $('#replay');
const choices = [...document.querySelectorAll('[data-scene]')];
let scene;
let words;
let parts;
let end;
let timer;

function pick(name) {
  for (const choice of choices) {
    const isPicked = choice.dataset.scene === name;
    choice.ariaPressed = isPicked;
    $(`#scene-${choice.dataset.scene}`).hidden = !isPicked;
  }
  scene = $(`#scene-${name}`);
  words = SAID[name].split(' ').map((word) => Object.assign(document.createElement('span'), { textContent: `${word} ` }));
  $('#sentence').replaceChildren(...words);
  parts = [...scene.querySelectorAll('[data-at]')];
  end = Math.max(...parts.map((part) => Number(part.dataset.at)), words.length + PAUSE);
}

function show(beat) {
  words.forEach((word, i) => word.toggleAttribute('data-off', i >= beat));
  for (const part of parts) {
    const { at, until = Infinity, strike } = part.dataset;
    part.toggleAttribute('data-off', beat < at || beat >= until);
    part.toggleAttribute('data-live', beat < strike);
  }
  scene.classList.toggle('pencil', beat < words.length + PAUSE);
}

function stop() {
  clearInterval(timer);
  timer = null;
  show(end);
  replay.textContent = 'Play again';
}

function play() {
  clearInterval(timer);
  let beat = 0;
  show(beat);
  replay.textContent = 'Skip';
  timer = setInterval(() => { if (++beat >= end) stop(); else show(beat); }, WORD_MS);
}

const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
replay.onclick = () => (timer ? stop() : play());
for (const choice of choices) choice.onclick = () => { pick(choice.dataset.scene); if (isStill) stop(); else play(); };
pick('form');
if (isStill) replay.textContent = 'Play';
else document.fonts.ready.then(play);

// This page also has an address of its own (scripts/build-front.js), because the app sleeps when nobody is using it.
// There, the buttons open a waiting page. Wake the app while they read, and once it is up the buttons go straight to it.
const buttons = document.querySelectorAll('a[href$="/"]:not(.brand)'); // only that copy's links end in a slash
const direct = () => { for (const button of buttons) button.href = APP + button.getAttribute('href').slice(0, -1); };
if (buttons.length) addEventListener('load', () => wake(direct)); // any sooner, and the browser calls this page unfinished until the app is up

// On its own address the front page cannot tell who is signed in.
const account = $('header a[href=account]');
if (account) fetch('/api/me').then((r) => r.json()).then(({ person }) => { if (person) account.textContent = 'Your account'; }).catch(() => {});
