// The talking strip, and the wiring between the server and the papers.
import { openSound } from './audio.js';
import { paint, showKept } from './cards.js';
import { connect, desk, isTyped, localDay, onChange, refresh, sendSound, tell } from './desk.js';
import { isEmpty } from './filled.js';
import { formNews, hasForm, isFormReady, paintForm, startForm } from './form.js';
import { isAt, isLetterReady, isSampleLetter, letterNews, startLetter } from './letter.js';
import { LETTERS } from './letters.js';
import { whoIsIt } from './me.js';

const $ = (selector) => document.querySelector(selector);
const PAGES = {
  form: {
    title: 'Say the answers',
    help: 'Then say who should get the form. For example:',
    example: "Aarav Sharma, class five, nahi, six. Papa ka naam Rakesh Sharma. Yeh form Ravi sir ko email kar do, no wait, Priya ma'am ko. Aur Friday ko picnic calendar mein daal do.",
  },
  email: {
    title: 'Write an email',
    fresh: 'New email',
    help: 'Say who it is for and what it should say. For example:',
    example: "Ravi sir ko email kar do ki main kal nahi aa paungi, no wait, Priya ma'am ko.",
  },
  date: {
    title: 'Add a date',
    fresh: 'New date',
    help: 'Say what it is and which day. For example:',
    example: 'Friday ko picnic calendar mein daal do.',
  },
  reply: {
    title: 'Say your answer',
    fresh: 'Another letter',
    help: 'In your own words, in any order. For example:',
    example: 'Discharge summary kal tak bhej dungi, nahi, parso tak. Cancelled cheque is email ke saath hai. Regards, Meera Sharma.',
  },
};
const TYPING_REST_MS = 15_000;
const WORD_MS = 230; // about how fast people talk

let mode = 'idle'; // idle, waiting (for a turn), talking
let isTyping = false; // this turn is for the keyboard
let isSpoken = false; // the latest turn was by voice, so its words are kept beside the papers
let spoken = ''; // every sentence that is over
let isEntered = false; // Enter was pressed before the turn started, so it counts once it does
let sound;
let closeMic;
let isAsking = false; // a question is being played, so the microphone sends silence
/** The loudspeaker is a little behind, so the microphone waits a moment longer. */
function hearAgain() {
  if (isAsking === 'ending') setTimeout(() => { if (isAsking === 'ending' && !sound?.busy) isAsking = false; }, sound?.tail ?? 0);
}
let rest;
let demo;
const page = document.documentElement.dataset.for; // see which.js
const otherTabs = new BroadcastChannel('half-said');

const say = (text) => { $('#says').textContent = text; };
/** The letter with blanks that is open, if there is one. */
const chosen = () => desk.papers.filled1;

function show() {
  if (chosen()?.blanks[desk.asked] || (desk.asked && isTyped('filled1', desk.asked))) { desk.asked = ''; say(''); } // answered
  const isMic = mode !== 'idle' && !isTyping;
  $('#mic').dataset.mode = isMic ? mode : 'idle';
  $('#mic-text').textContent = !isMic ? 'Start talking' : mode === 'waiting' ? 'Leave the queue' : 'Stop';
  $('#words').hidden = !isMic && !$('#words').textContent; // it stays after Stop
  $('#typed').hidden = isMic;
  $('#language').disabled = mode !== 'idle';
  $('#fresh').hidden = isMic || !PAGES[page].fresh || !(spoken || isLetterReady() || isAt('photo') || Object.keys(desk.papers).length);
  $('#demo').disabled = mode !== 'idle' || (hasForm() && !isFormReady());
  $('#demo').hidden = page === 'reply' && !chosen() && !(isSampleLetter() && isLetterReady()); // it answers the sample, and nothing else
}

function join(typed) {
  mode = 'waiting';
  isTyping = typed;
  isSpoken = !typed;
  isEntered = false;
  say('');
  otherTabs.postMessage('stop'); // or this tab would wait behind the person's own email tab
  tell({ type: 'talk', today: localDay(), language: $('#language').value, typed, page });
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

let isReadingBack = false; // they scrolled up in what was said. While it glides down it is short of the end too, so only their own scrolling counts
let wasAt = 0;
$('#words').onscroll = ({ target }) => {
  const isAtEnd = target.scrollHeight - target.scrollTop - target.clientHeight <= 40;
  isReadingBack = !isAtEnd && (isReadingBack || target.scrollTop < wasAt);
  wasAt = target.scrollTop;
};

function showWords(now) {
  const box = $('#words');
  box.textContent = spoken + now;
  if (!isReadingBack) box.scrollTop = box.scrollHeight;
  fitWords();
}

/** The last two lines show, like captions, so the letter keeps the screen. The button opens the rest. */
function fitWords() {
  const [box, all] = [$('#words'), $('#all')];
  const isOpen = box.dataset.open === '';
  all.hidden = box.hidden || (!isOpen && box.scrollHeight <= box.clientHeight + 4);
  all.ariaExpanded = isOpen;
  all.textContent = isOpen ? 'Show less' : 'Show all';
}

const isUnfinished = (id) => !desk.stamped[id] && !(id === 'filled1' && isEmpty(id));

/** "New email" clears this one. It asks once if the email has not been opened yet, because there is no way back. */
function startAgain() {
  const button = $('#fresh');
  const isUnused = Object.entries(desk.papers).some(([id, { dropped }]) => !dropped && isUnfinished(id));
  const wasAsked = button.textContent !== PAGES[page].fresh;
  if (!isUnused || wasAsked) return tell({ type: 'fresh' });
  button.textContent = 'Clear this?';
  setTimeout(() => { button.textContent = PAGES[page].fresh; }, 4000);
}

function leave() { tell({ type: 'stop' }); rested(); }

async function talk() {
  if (mode !== 'idle' && !isTyping) { leave(); return say(''); } // it must not go on saying "Listening"
  if (mode !== 'idle') leave();
  if (spoken) spoken = `${spoken.trim()}\n`;
  showWords('');
  try {
    sound ??= await openSound();
    sound.onEmpty = hearAgain;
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
  const words = (chosen() ? LETTERS[chosen().type] : PAGES[page]).example.split(' ');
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
  letterNews(m);
  switch (m.type) {
    case 'fresh':
      spoken = '';
      $('#typed').value = '';
      $('#fresh').textContent = PAGES[page].fresh;
      delete $('#words').dataset.open;
      showWords('');
      rested();
      say('');
      return $(isAt('pick') ? '#pick-title' : '#mic').focus(); // the button that was pressed is gone
    case 'talking':
      mode = 'talking';
      say(isTyping ? '' : 'Listening.');
      if (isTyping) typed();
      if (isEntered) finishTyping();
      return show();
    case 'queue': return say(m.ahead === 1 ? 'Others are talking. You are next.' : `You are number ${m.ahead} in the queue. Your turn starts by itself.`);
    case 'words':
      if (!isSpoken) return;
      if (m.said) spoken += `${m.said} `;
      showWords(m.text);
      return show();
    case 'ask': isAsking = true; desk.asked = m.n; return say(m.text);
    case 'asked': isAsking = 'ending'; if (!sound?.busy) hearAgain(); return;
    case 'trouble': return say(m.message);
    case 'refused': if (m.what === 'talk') rested(); return say(m.message);
    case 'stopped': if (mode !== 'idle' && m.why !== 'asked') rested(); if (WHY[m.why]) say(WHY[m.why]); return;
  }
}

function onLost() {
  rested();
  for (const id of ['#mic', '#typed', '#demo', '#language', '#fresh', '#letter-file', '#letter-sample']) $(id).disabled = true;
  for (const button of document.querySelectorAll('.kind')) button.disabled = true;
  say('The connection dropped. Finish what is here first, because reloading to talk again clears it.');
}

otherTabs.onmessage = () => { if (mode !== 'idle') { leave(); say('Stopped here, because you started in another tab.'); } };
addEventListener('pagehide', () => { if (mode !== 'idle') leave(); }); // the browser may keep a page it has left, frozen and still holding the turn
$('#fresh').textContent = PAGES[page].fresh ?? '';
$('#fresh').onclick = startAgain;
$('#all').onclick = () => {
  const { dataset } = $('#words');
  if (dataset.open === '') delete dataset.open; else dataset.open = '';
};
new ResizeObserver(([{ target }]) => { fitWords(); target.scrollTo({ top: target.scrollHeight, behavior: 'instant' }); }).observe($('#words')); // opened, closed, hidden, or the phone was turned
$('#mic').onclick = talk;
$('#typed').oninput = () => { isEntered = false; typed(); };
$('#typed').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) finishTyping(); };
$('#demo').onclick = typeForMe;
new ResizeObserver(([{ target }]) => document.documentElement.style.setProperty('--talk', `${target.offsetHeight}px`)).observe($('#talk')); // it grows with messages, and must not cover what is above it
onChange(paint);
onChange(paintForm);
onChange(show);
for (const part of ['title', 'help', 'example']) $(`#hint-${part}`).textContent = PAGES[page][part];
startForm();
startLetter();
showKept();
whoIsIt();
connect({ onMessage, onLost, onSound: (samples) => { if (sound && mode === 'talking') sound.play('question', samples); } });
document.fonts.ready.then(refresh); // the page picture is drawn, so it needs the handwriting to have arrived
document.fonts.load('20px Kalam', 'aअ').then(refresh);
addEventListener('beforeunload', (e) => { if (Object.keys(desk.papers).some(isUnfinished)) e.preventDefault(); });
refresh();
