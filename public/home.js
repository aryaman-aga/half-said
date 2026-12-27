// Plays the front page's one sentence. Without this script the finished papers are simply shown.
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
// There, wake the app while they read. Asleep, it answers with a waiting page, so one of its pictures loads only once it is up.
const buttons = [...document.querySelectorAll('a[href*="desk.html"]')];
const app = new URL(buttons[0].href).origin;
if (app !== location.origin) {
  let isAwake = false;
  let goingTo;
  const go = () => { $('#waking').textContent = ''; location.href = goingTo; };
  const wake = () => {
    const picture = new Image();
    picture.onload = () => { isAwake = true; if (goingTo) go(); };
    picture.onerror = () => setTimeout(wake, 2000);
    picture.src = `${app}/icon.svg?${Date.now()}`;
  };
  addEventListener('load', wake); // any sooner, and the browser calls this page unfinished until the app is up
  for (const button of buttons) {
    button.addEventListener('click', (e) => {
      if (isAwake || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (!goingTo) setTimeout(() => { if (!isAwake) go(); }, 90_000); // never leave them stuck here
      goingTo = button.href;
      $('#waking').textContent = 'The app is waking up. It opens here by itself, in about a minute.';
    });
  }
}
