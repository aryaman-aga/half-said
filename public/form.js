// The paper form: from a photo, to numbered blanks, to a filled page.
import { desk, download, isLocked, isTyped, kept, make, refresh, saveDetails, stageOf, stamp, tell, type, unstamp, valueOf } from './desk.js';
import { cutOf, findBlanks } from './blanks.js';
import { mayRemember, merged, ownBlanks } from './details.js';
import { onePagePdf } from './handover.js';
import { drawAnswers, isPrivate, isTicked, wrongLength } from './ink.js';
import { hasAccount, keepCopy } from './me.js';
import { greyOf, jpegOf, loadPhoto, numbered, straighten } from './page.js';
import { think } from './umm.js';

const $ = (selector) => document.querySelector(selector);
const TOO_SMALL = 350; // pixels across the page. Print cannot be read below that
const NEVER = { sign: 'You sign here by hand', photo: 'Paste the photo by hand', office: 'Leave this for the office' };

let photo; // as taken
let corners; // of the page inside it
let page; // straightened, never drawn on
let blanks = [];
let state = 'none'; // none, reading, ready, failed
let isDown = false; // it failed because Sarvam did not answer
let checked = new Set(); // names and ticks a person confirmed, as "number:value"
let pdf = null;
let count = 1; // which form of this visit it is
let editing = null; // the blank whose box is open
let opened = ''; // its answer when the box opened
let isSkipping = false; // they chose to leave required blanks empty
let isAnswered = {}; // what they were asked about their own details on this form: fill, save

const step = (name) => { for (const sheet of document.querySelectorAll('.sheet')) sheet.hidden = sheet.dataset.step !== name; };
const settle = () => new Promise((r) => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 120); }); // a hidden tab gets no frames

export const hasForm = () => Boolean(page);
export const approvedForm = () => (isLocked('form') ? pdf : null);
export const isFormReady = () => state === 'ready';

// --- from photo to page ---

async function open(url, isFlat) {
  $('#photo-problem').textContent = '';
  try {
    photo = await loadPhoto(url);
  } catch {
    $('#photo-problem').textContent = 'That file did not open as a picture. Try a JPG or PNG photo.';
    return;
  }
  const { width: w, height: h } = photo;
  const by = isFlat ? 0 : 0.06;
  corners = [[w * by, h * by], [w * (1 - by), h * by], [w * (1 - by), h * (1 - by)], [w * by, h * (1 - by)]];
  if (isFlat) return flatten();
  const outline = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  outline.setAttribute('viewBox', `0 0 ${w} ${h}`);
  outline.append(document.createElementNS('http://www.w3.org/2000/svg', 'polygon'));
  $('#stage').replaceChildren(photo, outline, ...['Top left', 'Top right', 'Bottom right', 'Bottom left'].map(handle));
  $('#stage').style.setProperty('--shape', w / h); // all four corners in sight at once
  step('corners');
  $('[data-step=corners] h2').focus();
}

function handle(name, i) {
  const dot = make('button', { type: 'button', className: 'corner', ariaLabel: `${name} corner`, title: 'Drag, or use the arrow keys' });
  const move = (x, y) => {
    corners[i] = [Math.min(photo.width, Math.max(0, x)), Math.min(photo.height, Math.max(0, y))];
    dot.style.left = `${(corners[i][0] / photo.width) * 100}%`;
    dot.style.top = `${(corners[i][1] / photo.height) * 100}%`;
    $('#stage polygon').setAttribute('points', corners.join(' '));
  };
  dot.onpointerdown = (e) => dot.setPointerCapture(e.pointerId);
  dot.onpointermove = (e) => {
    if (!dot.hasPointerCapture(e.pointerId)) return;
    const area = $('#stage').getBoundingClientRect();
    move(((e.clientX - area.left) / area.width) * photo.width, ((e.clientY - area.top) / area.height) * photo.height);
  };
  dot.onkeydown = (e) => {
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [];
    if (dx === undefined) return;
    e.preventDefault();
    const by = photo.width * (e.shiftKey ? 0.02 : 0.004);
    move(corners[i][0] + dx * by, corners[i][1] + dy * by);
  };
  queueMicrotask(() => move(...corners[i]));
  return dot;
}

async function flatten() {
  step('page');
  state = 'reading';
  page = null;
  blanks = [];
  $('#blanks').replaceChildren();
  Object.assign($('#canvas'), { width: photo.width, height: photo.height }); // holds the page's place, and clears the last form
  $('#form-note').textContent = 'Finding the blanks…';
  think($('#form-thinking'), true);
  await settle(); // let the screen change before the heavy work
  page = straighten(photo, corners);
  Object.assign($('#canvas'), { width: page.width, height: page.height });
  $('#canvas').getContext('2d').drawImage(page, 0, 0);
  await settle();
  blanks = findBlanks(greyOf(page), page.width, page.height);
  state = blanks.length ? 'reading' : 'failed';
  if (blanks.length) {
    const cut = cutOf(blanks);
    tell({
      type: 'form', language: $('#language :checked').value, marked: numbered(page, blanks, cut).map((half) => jpegOf(half)),
      blanks: blanks.map(({ n, type: shape, cells, row, y, h }) => ({ n, type: shape, cells, row, part: y + h / 2 > cut ? 1 : 0 })),
    });
  }
  refresh();
}

function restart() {
  if (desk.typed.form && !confirm('Remove this form? What you typed on it will be lost.')) return;
  closeEditor();
  tell({ type: 'clear' });
  page = null;
  pdf = null;
  count++;
  blanks = [];
  state = 'none';
  checked = new Set();
  isSkipping = false;
  isAnswered = {};
  delete desk.typed.form;
  delete desk.papers.form;
  delete desk.stamped.form;
  $('#photo').value = '';
  showRemembered();
  step('empty');
  refresh();
}

export function formNews(m) {
  if (m.type === 'form') { state = m.state; isDown = m.isDown; }
  if (m.type === 'refused' && m.what === 'form') { state = 'failed'; isDown = false; }
}

// --- what still needs a person ---

const fieldOf = (n) => desk.papers.form?.fields.find((f) => f.n === n) ?? { n, label: '', kind: 'unknown' };
const nameOf = (field) => field.label || `Blank ${field.n}`;

const isTick = (field) => field.kind === 'tick' || blanks.find((b) => b.n === field.n)?.type === 'tick';
/** What a person must confirm when it was heard, not typed: how a name is spelt, and which square is ticked. */
const needsCheck = (field, value) => (isTick(field) ? isTicked(value) : Boolean(field.kind === 'name' ? value : wrongLength(field.label, value)));

/** What is still open about a blank: check, doubt, unnamed, never, filled or empty. */
function stateOf(field) {
  const value = valueOf('form', field.n);
  if (NEVER[field.kind]) return 'never';
  if (needsCheck(field, value) && !isTyped('form', field.n) && !checked.has(`${field.n}:${value}`)) return 'check';
  if (field.doubt && !isTyped('form', field.n)) return 'doubt';
  if (value) return 'filled';
  return field.label ? 'empty' : 'unnamed';
}

const fields = () => blanks.map((b) => fieldOf(b.n));
const inState = (...states) => fields().filter((f) => states.includes(stateOf(f)));
const toCheck = () => fields().filter((f) => ['check', 'doubt'].includes(stateOf(f)) && valueOf('form', f.n));
const missing = () => inState('empty').filter((f) => f.required);

/** Opens the first thing a person must look at. Used by the email that carries this form too. */
export function checkForm() {
  if (state === 'reading') return void $('#paper').scrollIntoView({ block: 'nearest' });
  const [first] = toCheck();
  if (first) return edit(first.n);
  $('#form-ok').scrollIntoView({ block: 'center' });
  $('#form-ok').focus();
}

async function approve() {
  if (toCheck().length) return checkForm();
  if (missing().length && !isSkipping) { isSkipping = true; return paintForm(); }
  $('#form-ok').disabled = true; // a second press would download it twice
  await document.fonts.ready;
  pdf = await makePdf(answers('ink'), 0.92);
  download(pdf, pdf.name);
  stamp('form', 'Downloaded filled-form.pdf. Print it, then sign it by hand.');
  $(question() ? '#details' : '#form-note').focus(); // the button they pressed is gone
  if (!hasAccount()) return;
  const open = Object.fromEntries(Object.entries(answers('ink')).filter(([n, { value }]) => !isPrivate(fieldOf(Number(n)), value)));
  const reader = new FileReader();
  reader.onload = () => keepCopy({ key: `form${count}`, kind: 'form', title: formTitle(), pdf: reader.result.split(',')[1], how: 'Filled' });
  reader.readAsDataURL(await makePdf(open, 0.7));
}

const formTitle = () => valueOf('form', fields().find((f) => f.kind === 'name' && valueOf('form', f.n))?.n) || 'no name on it';

// --- their own name, phone and address ---

const NAMES = { name: 'Name', phone: 'Phone', address: 'Address' };

/** What may be put in from last time, before the PDF, and what may be remembered, after it. Nothing happens until they say yes. */
function question() {
  if (state !== 'ready') return null;
  const own = Object.entries(ownBlanks(fields()));
  if (!isLocked('form')) {
    const rows = own.filter(([what, n]) => kept.details[what] && !valueOf('form', n)).map(([what, n]) => ({ n, label: nameOf(fieldOf(n)), value: kept.details[what] }));
    return rows.length && !isAnswered.fill ? { what: 'fill', ask: 'Fill these in from last time?', yes: 'Fill them in', rows } : null;
  }
  const said = own.map(([what, n]) => [what, valueOf('form', n)]).filter(([what, value]) => value && mayRemember(what, value));
  if (isAnswered.save || !said.some(([what, value]) => value !== kept.details[what])) return null;
  const details = merged(kept.details, Object.fromEntries(said));
  if (desk.me) details.name ??= desk.me; // most school forms never ask for the parent's own name
  const rows = Object.keys(NAMES).filter((what) => details[what]).map((what) => ({ label: NAMES[what], value: details[what] }));
  return { what: 'save', ask: 'Remember these for your next form?', yes: 'Remember them', details, rows };
}

const showRemembered = () => { $('#remembered').hidden = !Object.keys(kept.details).length; };

function reply(isYes) {
  const { what, rows, details } = question();
  isAnswered[what] = true;
  if (isYes && what === 'fill') for (const { n, value } of rows) type('form', n, value);
  if (isYes && what === 'save') {
    saveDetails(details);
    desk.stamped.form = 'Remembered in this browser, for your next form.';
  }
  refresh();
  $('#form-note').focus();
}

function paintDetails() {
  const asked = question();
  $('#details').hidden = !asked;
  const news = asked?.what === 'fill' ? asked.ask : ''; // after the PDF the box takes the focus, and is read out by that
  if ($('#details-news').textContent !== news) $('#details-news').textContent = news;
  if (!asked) return;
  $('#details-ask').textContent = asked.ask;
  $('#details-list').replaceChildren(...asked.rows.flatMap(({ label, value }) => [make('dt', { textContent: label }), make('dd', { textContent: value })]));
  $('#details-yes').textContent = asked.yes;
  $('#details-shared').hidden = asked.what === 'fill';
}

async function makePdf(written, quality) {
  const sheet = Object.assign(document.createElement('canvas'), { width: page.width, height: page.height });
  sheet.getContext('2d').drawImage(page, 0, 0);
  drawAnswers(sheet.getContext('2d'), blanks, written);
  const jpeg = await new Promise((r) => sheet.toBlob(r, 'image/jpeg', quality));
  return new File([onePagePdf(new Uint8Array(await jpeg.arrayBuffer()), page.width, page.height)], 'filled-form.pdf', { type: 'application/pdf' });
}

const answers = (stage) => Object.fromEntries(blanks.map(({ n }) => [n, { value: valueOf('form', n), stage: stage ?? stageOf('form', n) ?? 'ink' }]));

// --- the box that opens on a blank ---

const editor = $('#editor');
const input = (name) => editor.querySelector(`[name=${name}]`);

function edit(n) {
  if (isLocked('form') || state === 'reading') return;
  const field = fieldOf(n);
  const status = stateOf(field);
  const isSquare = isTick(field);
  editing = n;
  opened = valueOf('form', n);
  $('#editor-title').textContent = nameOf(field);
  input('label').value = field.label;
  $('#editor-label').hidden = !['doubt', 'unnamed'].includes(status);
  $('#editor-answer').hidden = isSquare || status === 'never';
  $('#editor-answer span').hidden = $('#editor-label').hidden; // one box needs no second name
  $('#editor-tick').hidden = !isSquare || status === 'never';
  input('answer').value = isSquare ? '' : valueOf('form', n);
  input('answer').inputMode = field.kind === 'number' ? 'numeric' : 'text';
  input('tick').checked = isSquare && isTicked(valueOf('form', n));
  $('#editor-note').textContent = {
    never: `${NEVER[field.kind]}.`,
    check: isSquare ? 'Untick it if this is wrong.' : wrongLength(field.label, opened) || 'Check every letter against their documents.',
    doubt: 'This blank may have been misread.',
  }[status] ?? (field.kind === 'id' ? 'What you type here stays in this browser.' : '');
  $('#editor-done').textContent = status === 'check' && field.kind === 'name' ? 'Spelling is right' : ['check', 'doubt'].includes(status) ? 'This is right' : 'Done';
  editor.hidden = false;
  const spot = $(`[data-n="${n}"]`);
  editor.style.left = `${Math.max(8, Math.min(spot.offsetLeft, $('#paper').clientWidth - editor.offsetWidth - 8))}px`;
  editor.style.top = `${spot.offsetTop + spot.offsetHeight + 8}px`;
  const focus = status === 'unnamed' ? input('label') : isSquare ? input('tick') : status === 'never' ? $('#editor-close') : input('answer');
  focus.focus({ preventScroll: true });
  spot.scrollIntoView({ block: 'start' }); // the box opens below, so the blank itself stays in sight
}

function closeEditor() {
  if (editing === null) return;
  const n = editing;
  editing = null;
  editor.hidden = true;
  $(`[data-n="${n}"]`)?.focus({ preventScroll: true });
}

const isUntouched = () => ($('#editor-tick').hidden ? input('answer').value.trim() === opened : input('tick').checked === isTicked(opened));

function save() {
  const n = editing;
  const field = fieldOf(n);
  const status = stateOf(field);
  const label = input('label').value.trim();
  if (label && (label !== field.label || field.doubt)) {
    tell({ type: 'field', n, label });
    if (field.label) { delete field.doubt; field.label = label; } // shown at once. The server answers with the full rules
  }
  if (status !== 'never') {
    if (!isUntouched()) type('form', n, $('#editor-tick').hidden ? input('answer').value.trim() : input('tick').checked ? 'yes' : 'no');
    else if (opened) checked.add(`${n}:${opened}`);
  }
  closeEditor();
  refresh();
  const [next] = toCheck();
  if (status === 'check' && next) edit(next.n); // on to the next name
}

// --- drawing ---

function paintBlanks() {
  const box = $('#blanks');
  for (const blank of blanks) {
    let spot = box.querySelector(`[data-n="${blank.n}"]`);
    if (!spot) {
      spot = make('button', { type: 'button', className: 'blank', onclick: () => edit(blank.n) }, make('span'));
      spot.dataset.n = blank.n;
      spot.classList.toggle('is-tall', blank.h > page.width * 0.06);
      for (const [side, value, whole] of [['left', blank.x, page.width], ['top', blank.y, page.height], ['width', blank.w, page.width], ['height', blank.h, page.height]]) spot.style[side] = `${(value / whole) * 100}%`;
      box.append(spot);
    }
    const field = fieldOf(blank.n);
    const value = valueOf('form', blank.n);
    if (value && !spot.dataset.value && editing === null) requestAnimationFrame(() => spot.scrollIntoView({ block: 'nearest' })); // follow the pencil
    spot.dataset.value = value;
    const status = state === 'reading' ? 'empty' : stateOf(field);
    spot.dataset.state = status;
    spot.disabled = isLocked('form');
    const says = { check: isTick(field) ? 'check this tick' : wrongLength(field.label, value) || 'check the spelling', doubt: 'may be misread', unnamed: 'not recognised', never: NEVER[field.kind], empty: field.required ? 'needed' : 'empty' }[status];
    spot.ariaLabel = [nameOf(field), value, says].filter(Boolean).join(', ');
    spot.title = [nameOf(field), says].filter(Boolean).join(': ');
    const isRoomy = blank.w > page.width * 0.12;
    spot.firstChild.textContent = !isRoomy ? '' : status === 'never' ? NEVER[field.kind] : status === 'empty' && field.kind === 'id' ? 'Type this one' : '';
  }
}

export function paintForm() {
  think($('#form-thinking'), state === 'reading');
  if (!page || !blanks.length) {
    if (page) $('#form-note').textContent = 'No blanks were found. Try a flatter photo in better light, or add the blanks yourself.';
    if (!page) return;
  } else {
    const names = toCheck().length;
    const needed = missing().map(nameOf);
    const empty = inState('empty').length;
    const small = Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]) < TOO_SMALL ? 'This picture is very small, so some blanks may be missing or wrong. A bigger photo works better. ' : '';
    $('#form-note').textContent = isLocked('form') ? desk.stamped.form
      : state === 'reading' ? `${small}Reading ${blanks.length} blanks… You can start talking.`
        : state === 'failed' ? `${isDown ? 'Sarvam is not answering just now' : 'This form could not be read'}, so talking cannot fill it. Tap a blank to type, or ${isDown ? 'try again in a minute' : 'use another form'}.`
          : isSkipping && needed.length ? `The form still asks for: ${needed.join(', ')}.`
            : names ? `${names} ${names === 1 ? 'answer' : 'answers'} to check, marked in red.`
              : needed.length && inState('filled').length ? `Still needed: ${needed.join(', ')}. Say it, or tap the blank to type.`
              : empty ? `${small}${empty} ${empty === 1 ? 'blank is' : 'blanks are'} empty. Say the answers, or tap one to type.` : 'Every blank is filled.';
    if (!needed.length) isSkipping = false;
  }
  paintDetails();
  const isDone = isLocked('form');
  $('#form-ok').textContent = toCheck().length ? 'Check answers' : isSkipping ? 'Make it anyway' : 'Make the PDF';
  $('#form-ok').disabled = state === 'reading' || (state === 'ready' && !desk.papers.form) || !Object.values(answers()).some((a) => a.value) || Object.values(answers()).some((a) => a.value && a.stage !== 'ink');
  $('#form-ok').hidden = isDone;
  $('#form-again').hidden = $('#form-change').hidden = !isDone;
  $('#form-add').hidden = isDone || state === 'reading';
  for (const again of document.querySelectorAll('[data-step=page] [data-restart]')) again.hidden = state === 'reading';
  const context = $('#canvas').getContext('2d');
  context.drawImage(page, 0, 0);
  drawAnswers(context, blanks, answers());
  paintBlanks();
  const old = $('#paper .stamp');
  if (isDone && !old) $('#paper').append(make('p', { className: 'stamp', textContent: 'OK' }));
  if (!isDone) old?.remove();
  // A correction can arrive while the box is open. Show it, or "the spelling is right" would approve the old name.
  if (editing !== null && valueOf('form', editing) !== opened && isUntouched()) edit(editing);
}

export function startForm() {
  $('#photo').onchange = ({ target }) => { if (target.files[0]) open(URL.createObjectURL(target.files[0])); };
  $('#sample').onclick = () => open('sample-form.svg', true);
  $('#flatten').onclick = flatten;
  for (const again of document.querySelectorAll('[data-restart]')) again.onclick = restart;
  $('#form-ok').onclick = approve;
  $('#form-again').onclick = () => download(pdf, pdf.name);
  $('#details-yes').onclick = () => reply(true);
  $('#details-no').onclick = () => reply(false);
  $('#forget').onclick = () => { saveDetails({}); showRemembered(); $('#form-title').focus(); };
  showRemembered();
  $('#form-change').onclick = () => { pdf = null; delete isAnswered.save; unstamp('form'); }; // a corrected phone is asked about again
  $('#form-add').onclick = () => {
    const isOn = $('#paper').toggleAttribute('data-adding');
    $('#form-add').textContent = isOn ? 'Tap where the blank starts' : 'Add a missed blank';
  };
  $('#paper').onclick = ({ clientX, clientY }) => {
    if (!$('#paper').hasAttribute('data-adding')) return;
    $('#form-add').click();
    const area = $('#paper').getBoundingClientRect();
    const x = ((clientX - area.left) / area.width) * page.width;
    const h = page.width * 0.028;
    const n = Math.max(0, ...blanks.map((b) => b.n)) + 1;
    blanks.push({ n, x, y: ((clientY - area.top) / area.height) * page.height - h / 2, w: Math.min(page.width * 0.35, page.width - x - 20), h, type: 'line' });
    refresh();
    edit(n);
  };
  editor.querySelector('form').onsubmit = (e) => { e.preventDefault(); save(); };
  $('#editor-close').onclick = closeEditor;
  editor.onkeydown = (e) => { if (e.key === 'Escape') closeEditor(); };
}
