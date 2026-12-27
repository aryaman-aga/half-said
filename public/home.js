// Plays the front page's one sentence. Without this script the finished papers are simply shown.
import { APP, wake } from './wake.js';

const $ = (selector) => document.querySelector(selector);
const WORD_MS = 240; // about how fast people talk
const PAUSE = 3; // beats after the last word before pencil turns to ink

const scene = $('#scene');
const replay = $('#replay');
const words = $('#sentence').textContent.split(' ').map((word) => Object.assign(document.createElement('span'), { textContent: `${word} ` }));
$('#sentence').replaceChildren(...words);
const parts = [...scene.querySelectorAll('[data-at]')];
const end = Math.max(...parts.map((part) => Number(part.dataset.at)), words.length + PAUSE);
let timer;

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
  let beat = 0;
  show(beat);
  replay.textContent = 'Skip';
  timer = setInterval(() => { if (++beat >= end) stop(); else show(beat); }, WORD_MS);
}

replay.onclick = () => (timer ? stop() : play());
if (matchMedia('(prefers-reduced-motion: reduce)').matches) replay.textContent = 'Play';
else document.fonts.ready.then(play);

// This page also has an address of its own (scripts/build-front.js), because the app sleeps when nobody is using it.
// There, the buttons open a waiting page. Wake the app while they read, and once it is up the buttons go straight to it.
const buttons = document.querySelectorAll('.button[href$="/"]'); // only that copy's links end in a slash
const direct = () => { for (const button of buttons) button.href = APP + button.getAttribute('href').slice(0, -1); };
if (buttons.length) addEventListener('load', () => wake(direct)); // any sooner, and the browser calls this page unfinished until the app is up
