// The talking strip, and the wiring between the server and the papers.
import { openSound } from './audio.js';
import { paint, showKept } from './cards.js';
import { connect, desk, localDay, onChange, refresh, sendSound, tell } from './desk.js';
import { formNews, hasForm, isFormReady, paintForm, startForm } from './form.js';

const $ = (selector) => document.querySelector(selector);
const WITH_FORM = "Aarav Sharma, class five, nahi, six. Papa ka naam Rakesh Sharma. Yeh form Ravi sir ko email kar do, no wait, Priya ma'am ko. Aur Friday ko picnic calendar mein daal do.";
const EXAMPLES = {
  email: "Ravi sir ko email kar do ki main kal nahi aa paungi, no wait, Priya ma'am ko.",
  date: 'Friday ko picnic calendar mein daal do.',
};
const TYPING_REST_MS = 15_000;
const WORD_MS = 230; // about how fast people talk

let mode = 'idle'; // idle, waiting (for a turn), talking
let isTyping = false; // this turn is for the keyboard
let isEntered = false; // Enter was pressed before the turn started, so it counts once it does
let sound;
let closeMic;
let isAsking = false; // a question is being played, so the microphone sends silence
let rest;
let demo;
const asked = location.hash.slice(1); // the front page links to one example
const isAsked = Object.hasOwn(EXAMPLES, asked);
let example = isAsked ? asked : 'email';

const say = (text) => { $('#says').textContent = text; };

function show() {
  const isMic = mode !== 'idle' && !isTyping;
  $('#mic').dataset.mode = isMic ? mode : 'idle';
  $('#mic-text').textContent = !isMic ? 'Start talking' : mode === 'waiting' ? 'Leave the queue' : 'Stop';
  $('#words').hidden = !isMic;
  $('#typed').hidden = isMic;
  $('#language').disabled = mode !== 'idle';
  $('#example').textContent = example === 'email' && hasForm() ? WITH_FORM : EXAMPLES[example];
  for (const choice of document.querySelectorAll('[data-example]')) {
    choice.ariaPressed = String(choice.dataset.example === example);
    if (choice.dataset.example === 'email') choice.textContent = hasForm() ? 'Form and email' : 'Email';
  }
  $('#demo').disabled = mode !== 'idle' || (hasForm() && !isFormReady());
}

function join(typed) {
  mode = 'waiting';
  isTyping = typed;
  isEntered = false;
  say('');
  tell({ type: 'talk', today: localDay(), language: $('#language').value, typed });
  show();
}

function rested() {
  mode = 'idle';
  isTyping = false;
  isAsking = false;
  clearTimeout(rest);
  clearInterval(demo);
  closeMic?.();
  closeMic = null;
  sound?.stop();
  show();
}

function leave() { tell({ type: 'stop' }); rested(); }

async function talk() {
  if (mode !== 'idle' && !isTyping) { leave(); return say(''); } // it must not go on saying "Listening"
  if (mode !== 'idle') leave();
  $('#words').textContent = '';
  try {
    sound ??= await openSound();
    sound.onEmpty = () => { if (isAsking === 'ending') isAsking = false; };
    closeMic = await sound.openMic(
      (chunk) => { if (mode === 'talking') sendSound(isAsking ? new Int16Array(chunk.length) : chunk); },
      () => { leave(); say('The microphone was unplugged or switched off. Press Start talking to continue.'); },
    );
  } catch (error) {
    rested();
    return say(error.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it from the address bar, or type instead.' : 'No microphone was found. You can type instead.');
  }
  join(false);
}

// --- typing instead ---

function typed() {
  if (mode === 'idle') join(true);
  if (mode === 'talking') tell({ type: 'typing', text: $('#typed').value });
  clearTimeout(rest);
  if (mode === 'talking') rest = setTimeout(() => { finishTyping(); leave(); }, TYPING_REST_MS); // someone else may be waiting for the turn
}

function finishTyping() {
  const text = $('#typed').value.trim();
  if (!text) return;
  if (mode !== 'talking') { isEntered = true; return; }
  tell({ type: 'say', text });
  $('#typed').value = '';
}

function typeForMe() {
  const words = $('#example').textContent.split(' ');
  $('#typed').value = '';
  join(true);
  demo = setInterval(() => {
    if (mode !== 'talking') return;
    if (!words.length) { clearInterval(demo); return finishTyping(); }
    $('#typed').value = `${$('#typed').value} ${words.shift()}`.trim();
    $('#typed').scrollLeft = $('#typed').scrollWidth;
    typed();
  }, WORD_MS);
}

// --- news from the server ---

const WHY = {
  time: 'You reached the 3 minute limit. Press Start talking to continue.',
  hearing: 'The sound stopped getting through. Press Start talking to try again, or type instead.',
};

function onMessage(m) {
  formNews(m);
  switch (m.type) {
    case 'talking':
      mode = 'talking';
      say(isTyping ? '' : 'Listening.');
      if (isTyping) typed();
      if (isEntered) finishTyping();
      return show();
    case 'queue': return say(m.ahead === 1 ? 'Someone else is talking. You are next.' : `${m.ahead} people are ahead of you. Your turn starts by itself.`);
    case 'words': { if (!isTyping) $('#words').textContent = m.text; return; }
    case 'ask': isAsking = true; return say(m.text);
    case 'asked': isAsking = sound?.busy ? 'ending' : false; return;
    case 'trouble': return say(m.message);
    case 'refused': if (m.what === 'talk') rested(); return say(m.message);
    case 'stopped': if (mode !== 'idle' && m.why !== 'asked') rested(); if (WHY[m.why]) say(WHY[m.why]); return;
  }
}

function onLost() {
  rested();
  for (const id of ['#mic', '#typed', '#demo', '#language']) $(id).disabled = true;
  say('The connection dropped. Finish what is here first, because reloading to talk again clears it.');
}

$('#mic').onclick = talk;
$('#typed').oninput = () => { isEntered = false; typed(); };
$('#typed').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) finishTyping(); };
$('#demo').onclick = typeForMe;
$('#examples').onclick = ({ target }) => {
  if (!target.dataset.example) return;
  example = target.dataset.example;
  history.replaceState(null, '', `#${example}`); // a reload or a shared link shows the same one
  show();
};
new ResizeObserver(([{ target }]) => document.documentElement.style.setProperty('--talk', `${target.offsetHeight}px`)).observe($('#talk')); // it grows with messages, and must not cover what is above it
onChange(paint);
onChange(paintForm);
onChange(show);
startForm();
showKept();
connect({ onMessage, onLost, onSound: (samples) => { if (sound && mode === 'talking') sound.play('question', samples); } });
document.fonts.ready.then(refresh); // the page picture is drawn, so it needs the handwriting to have arrived
document.fonts.load('20px Kalam', 'aअ').then(refresh);
if (isAsked) requestAnimationFrame(() => $('#hint').scrollIntoView());
addEventListener('beforeunload', (e) => { if (Object.keys(desk.papers).some((id) => !desk.stamped[id])) e.preventDefault(); });
refresh();
