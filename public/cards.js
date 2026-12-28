// The emails and calendar entries.
import { addressOf, desk, download, fill, isLocked, isSettled, isTyped, kept, linesOf, make, saveNotes, setAddress, setMe, stageOf, stamp, tell, type, unstamp, valueOf, wasOf } from './desk.js';
import { calendarFile, calendarLink, gmailLink, mailLink, noteText, splitDraft, whatsAppLink, withGaps, withNames, withSignOff } from './handover.js';
import { filledLetter, goesByMail, exampleOf, inBoth, isEmpty, leftIn, noteOf, paintFilled, prepareFilled } from './filled.js';
import { approvedForm, checkForm, hasForm } from './form.js';
import { think, umm } from './umm.js';
import { hasAccount, keepCopy } from './me.js';

const $ = (selector) => document.querySelector(selector);
const box = $('#cards');
const hint = $('#hint');
const cards = new Map(); // paper ID to its element
let half = null; // an address still being typed: { id, name, before }
let isSharing = false; // the share sheet is open, so a second press must not start another
const hasGmail = !matchMedia('(hover: none) and (pointer: coarse)').matches; // on a phone the link opens the inbox, not the letter. Its mail app does better
const isReply = () => document.documentElement.hasAttribute('data-letter'); // with no letter given, it is an ordinary email
const BLANKS = { mail: ['to'], event: ['what', 'when', 'time', 'place'], note: ['title'] };

const eventOf = (id) => Object.fromEntries(BLANKS.event.map((blank) => [blank, valueOf(id, blank)]));

function letterOf(id) {
  if (desk.papers[id].kind === 'filled') {
    const { to, ...letter } = filledLetter(id);
    return { names: { name: to }, to: addressOf(to), ...letter, isReady: true };
  }
  const draft = splitDraft(desk.drafts[id]?.text ?? '');
  const names = { name: valueOf(id, 'to'), me: desk.me };
  return {
    names,
    to: addressOf(names.name),
    subject: desk.typed[id]?.subject ?? draft.subject,
    body: withNames(desk.typed[id]?.body ?? withSignOff(draft.body, desk.signOff), names),
    isReady: isTyped(id, 'body') || Boolean(desk.drafts[id]?.done),
  };
}

function build(id, kind) {
  const card = document.querySelector(`#${kind}`).content.firstElementChild.cloneNode(true);
  for (const field of card.querySelectorAll('.field')) {
    const input = field.querySelector('input');
    input.id = `${id}-${input.name}`;
    field.querySelector('label').htmlFor = input.id;
  }
  if (kind === 'filled') prepareFilled(card, id);
  else card.addEventListener('input', ({ target }) => {
    if (target.type === 'checkbox') return; // ticks are handled by their own line
    if (target.name === 'address') {
      const name = valueOf(id, 'to');
      half ??= { id, name, before: addressOf(name) };
      setAddress(name, target.value);
      return paint();
    }
    if (target.name === 'me') return setMe(target.value);
    type(id, target.name, target.name === 'body' ? withGaps(target.value, letterOf(id).names) : target.value);
  });
  if (kind === 'note') prepareNote(card, id);
  $('#kept').before(card);
  cards.set(id, card);
  if (kind === 'filled') card.querySelector('h2').focus(); // the button that chose it is gone
  return card;
}

/** Brings the card being spoken about into sight, but never moves one that is in use. */
function follow(card, id) {
  const said = JSON.stringify(Object.values(desk.papers[id].blanks).map((blank) => blank.value));
  if (card.dataset.said === said) return;
  const isNew = card.dataset.said === undefined;
  card.dataset.said = said;
  const isInUse = box.contains(document.activeElement) && !hint.contains(document.activeElement);
  if (!isInUse && (isNew || !box.matches(':hover'))) requestAnimationFrame(() => card.scrollIntoView({ block: 'nearest' }));
}

/** Rebuilds the bottom of a card only when what it says has changed, so a button never vanishes under a finger. */
function foot(card, key, ...children) {
  const place = card.querySelector('.foot');
  if (place.dataset.key === `=${key}`) return;
  const had = place.contains(document.activeElement);
  place.dataset.key = `=${key}`;
  place.replaceChildren(...children.filter(Boolean));
  if (had) (place.querySelector('button:not(:disabled)') ?? place).focus();
}

const button = (textContent, onclick, more = {}) => make('button', { type: 'button', textContent, onclick, ...more });

function setStamp(card, isOn) {
  const old = card.querySelector('.stamp');
  if (!isOn) return old?.remove();
  if (old) return;
  card.append(make('p', { className: 'stamp', textContent: 'OK' }));
}

// --- handing a finished paper over ---

function copyOf(id, how) {
  const { names, to, subject, body } = letterOf(id);
  return keepCopy({ key: id, kind: 'email', to: names.name, address: to, subject, body, how });
}

function finish(id, how, note) {
  stamp(id, note);
  copyOf(id, how);
}

/** Done with it, without opening it anywhere. Before this, an email they only wrote and read was not in their account. */
async function keepMail(id) { if (await copyOf(id, 'Saved')) stamp(id, 'Saved to your account. It has not been sent.'); }

function openWhatsApp(id) {
  open(whatsAppLink(letterOf(id).body), '_blank', 'noopener');
  finish(id, 'Opened in WhatsApp', 'Opened in WhatsApp. Pick who gets it, then press Send there.');
}

function openGmail(id) {
  const letter = letterOf(id);
  const pdf = valueOf(id, 'attach') && approvedForm();
  if (pdf) download(pdf, pdf.name);
  const link = gmailLink(letter);
  open(link, '_blank', 'noopener');
  const steps = [
    !link.includes('&body=') && 'The email was too long to go along, so copy it from here',
    pdf && `Attach ${pdf.name}, which has just downloaded`,
  ].filter(Boolean).join('. ');
  finish(id, 'Opened in Gmail', `Opened in Gmail. ${steps ? `${steps}, then press Send.` : 'Press Send there.'}`);
}

async function handOverMail(id) {
  const { to, subject, body } = letterOf(id);
  const openMail = () => make('a', { href: mailLink({ to, subject, body }) }).click();
  if (!valueOf(id, 'attach')) {
    openMail();
    return finish(id, 'Opened in a mail app', 'Opened in your mail app. Press Send there.');
  }
  const pdf = approvedForm();
  if (!pdf) return checkForm();
  if (isSharing) return;
  if (navigator.canShare?.({ files: [pdf] })) {
    isSharing = true;
    // A share sheet cannot carry an address, so it waits on the clipboard.
    if (to) navigator.clipboard?.writeText(to).catch(() => {});
    try {
      await navigator.share({ files: [pdf], title: subject, text: body });
      return finish(id, 'Shared', to ? `Handed to the app you chose. Paste ${to} in its To line, then press Send.` : 'Handed to the app you chose. Add the address there, then press Send.');
    } catch (error) {
      if (error.name === 'AbortError') return; // they closed the share sheet
    } finally {
      isSharing = false;
    }
  }
  download(pdf, pdf.name);
  openMail();
  finish(id, 'Opened in a mail app', `Opened in your mail app. Attach ${pdf.name}, which has just downloaded, then press Send.`);
}

function handOverEvent(id, asFile) {
  const event = eventOf(id);
  if (asFile) {
    download(new Blob([calendarFile(event)], { type: 'text/calendar' }), 'event.ics');
    return stamp(id, 'Downloaded event.ics. Open it to add it to your calendar.');
  }
  open(calendarLink(event), '_blank', 'noopener');
  stamp(id, 'Opened in Google Calendar. Press Save there.');
}

// --- notes and lists ---

function prepareNote(card, id) {
  card.querySelector('.add').onclick = () => addLine(card, id);
  card.addEventListener('keydown', (e) => {
    if (e.target.name === 'title' || e.key !== 'Enter' || e.isComposing || e.target.type === 'checkbox' || e.target.tagName !== 'TEXTAREA') return;
    e.preventDefault();
    addLine(card, id);
  });
  card.addEventListener('focusout', ({ target }) => {
    if (target.tagName === 'TEXTAREA' && !target.value.trim() && !isLocked(id)) type(id, target.name, null);
  });
}

function addLine(card, id) {
  const n = String(Number(Object.keys({ ...desk.papers[id].blanks, ...desk.typed[id] }).filter((key) => /^\d+$/.test(key)).sort((a, b) => a - b).at(-1) ?? 0) + 1);
  type(id, n, '');
  card.querySelector(`textarea[name="${n}"]`).focus();
}

function row(n, isDone, onTick) {
  const tick = make('input', { type: 'checkbox', checked: isDone, onchange: () => onTick(tick.checked) });
  const line = make('li', {}, tick, make('s', { hidden: true }), make('textarea', { name: n, rows: 1, maxLength: 300 }));
  return line;
}

function paintLine(line, { value, stage = 'ink', was = '', isList, isLocked: isFixed }) {
  const [tick, old, text] = line.children;
  fill(text, value);
  text.rows = Math.ceil((text.value.length + 1) / 34); // for browsers that cannot size a box to its text
  text.dataset.stage = stage;
  text.readOnly = isFixed;
  text.ariaLabel = isList ? 'Item' : 'Line';
  old.textContent = was;
  old.hidden = !was;
  tick.hidden = !isList;
  tick.ariaLabel = `Done: ${value}`;
}

const asNote = (id) => ({
  title: valueOf(id, 'title').trim(),
  as: valueOf(id, 'as') || 'note',
  lines: linesOf(id).map((n) => ({ n, text: valueOf(id, n).trim(), done: Boolean(desk.ticked[id]?.[n]) })).filter((line) => line.text),
});

function paintNote(card, id) {
  const isList = valueOf(id, 'as') === 'list';
  card.querySelector('h2').textContent = isList ? 'List' : 'Note';
  card.toggleAttribute('data-list', isList);
  const list = card.querySelector('.lines');
  const numbers = linesOf(id);
  for (const line of [...list.children]) if (!numbers.includes(line.dataset.n)) line.remove();
  numbers.forEach((n, i) => {
    let line = list.querySelector(`[data-n="${n}"]`);
    if (!line) {
      line = row(n, false, (isDone) => {
        (desk.ticked[id] ??= {})[n] = isDone;
        const saved = kept.notes.find((note) => note.paper === id)?.lines.find((l) => l.n === n);
        if (saved) { saved.done = isDone; saveNotes(); }
      });
      line.dataset.n = n;
      list.insertBefore(line, list.children[i] ?? null);
    }
    // a note is reworded as it grows, so only a list shows what was crossed out
    paintLine(line, { value: valueOf(id, n), stage: stageOf(id, n), was: isList ? wasOf(id, n) : '', isList, isLocked: isLocked(id) });
  });
  card.querySelector('.add').hidden = isLocked(id) || Boolean(desk.papers[id].dropped);
}

/** Copy and WhatsApp, offered only once a note has been saved. */
function sharing(note) {
  const text = () => noteText({ ...note(), lines: note().lines.map((line) => line.text) });
  const copy = button('Copy', async () => {
    try { await navigator.clipboard.writeText(text()); copy.textContent = 'Copied'; } catch { copy.textContent = 'Copying was blocked'; }
    setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
  }, { className: 'quiet' });
  return [copy, button('Open in WhatsApp', () => open(whatsAppLink(text()), '_blank', 'noopener'), { className: 'quiet' })];
}

function keepNote(id) {
  kept.notes.push({ ...asNote(id), paper: id, at: Date.now() });
  saveNotes();
  stamp(id, 'Saved in this browser.');
}

/** Notes from earlier visits. They can be ticked, copied and deleted, but speech no longer reaches them. */
export function showKept() {
  for (const note of kept.notes) {
    delete note.paper; // that desk is gone
    const card = $('#note').content.firstElementChild.cloneNode(true);
    card.querySelector('h2').textContent = note.as === 'list' ? 'List' : 'Note';
    card.toggleAttribute('data-list', note.as === 'list');
    Object.assign(card.querySelector('.title'), { value: note.title, readOnly: true, hidden: !note.title });
    card.querySelector('.add').remove();
    for (const line of note.lines) {
      const item = row(line.n, line.done, (isDone) => { line.done = isDone; saveNotes(); });
      paintLine(item, { value: line.text, isList: note.as === 'list', isLocked: true });
      card.querySelector('.lines').append(item);
    }
    const bin = button('Delete', () => {
      if (bin.textContent === 'Delete') { bin.textContent = 'Delete for good?'; return; }
      kept.notes = kept.notes.filter((other) => other !== note);
      saveNotes();
      card.remove();
      $('#kept').hidden = !document.querySelector('#kept .card');
    }, { className: 'quiet danger' });
    card.querySelector('.foot').append(make('div', { className: 'row' }, ...sharing(() => note), bin));
    $('#kept').append(card);
  }
  $('#kept').hidden = kept.notes.length === 0;
}

// --- drawing ---

/** Still at work on it: they are talking, or the letter is being written. */
function isThinking(id) {
  if (isLocked(id) || desk.papers[id].dropped) return false;
  return !isSettled(id) || (desk.papers[id].kind === 'mail' && !letterOf(id).isReady && !desk.drafts[id]?.failed && Boolean(valueOf(id, 'about') || valueOf(id, 'attach')));
}

function paintFoot(card, id, kind) {
  if (isLocked(id)) {
    const change = () => { kept.notes = kept.notes.filter((note) => note.paper !== id); saveNotes(); unstamp(id); };
    const hindi = kind === 'filled' && (desk.stamped[id].startsWith('Saved') ? 'सेव हो गया। अभी भेजा नहीं है।' : 'खुल गया। अब वहाँ Send दबाइए।');
    return foot(card, `done ${desk.stamped[id]}`, make('p', {}, ...(hindi ? inBoth([hindi, desk.stamped[id]]) : [desk.stamped[id]])), make('div', { className: 'row' },
      ...(kind === 'note' ? sharing(() => asNote(id)) : []), button('Edit', change, { className: 'quiet' })));
  }
  if (desk.papers[id].dropped) {
    return foot(card, 'dropped', make('p', { textContent: 'Removed.' }), make('div', { className: 'row' },
      button('Put it back', () => tell({ type: 'aside', id, on: false }), { className: 'quiet' })));
  }
  if (kind === 'filled') {
    if (isEmpty(id)) { // nothing to send yet
      return foot(card, 'empty', make('p', {}, ...inBoth(['ऐसे बोलिए:', 'Say it like this:'])),
        make('p', { className: 'hand', lang: 'hi-Latn', textContent: exampleOf(id) }), button('Try this example', () => $('#demo').click(), { className: 'quiet try' }));
    }
    const note = isSettled(id) ? noteOf(id) : ['आप बोल रहे हैं, यह अभी बदल सकता है।', 'This can change until you pause.'];
    const disabled = !isSettled(id) || leftIn(id).length > 0;
    const ways = [
      ['Open in WhatsApp', () => openWhatsApp(id)],
      hasGmail ? ['Open in Gmail', () => openGmail(id)] : ['Open my mail app', () => handOverMail(id)],
    ];
    if (goesByMail(id)) ways.reverse();
    return foot(card, `${note}|${disabled}|${isThinking(id)}|${hasAccount()}`, make('p', {}, isThinking(id) && umm(), ...inBoth(note)), make('div', { className: 'row' },
      ...ways.map(([label, run], i) => button(label, run, { disabled, className: i ? 'quiet' : '' })),
      hasAccount() && button('I’m done, save it', () => keepMail(id), { disabled, className: 'quiet' })));
  }
  const aside = button('Remove', () => tell({ type: 'aside', id, on: true }), { className: 'quiet' });
  let wait = isSettled(id) ? '' : 'This can change until you pause.';
  if (kind === 'note') {
    if (!wait && !asNote(id).lines.length) wait = 'Nothing here yet. Say it, or add a line.';
    return foot(card, wait, wait && make('p', { textContent: wait }), make('div', { className: 'row' }, button('Save', () => keepNote(id), { disabled: Boolean(wait) }), aside));
  }
  if (kind === 'event') {
    if (!wait && !valueOf(id, 'what')) wait = 'Say or type what it is.';
    if (!wait && !valueOf(id, 'when')) wait = 'Say or pick a day.';
    return foot(card, `${wait}|${isThinking(id)}`, make('p', {}, isThinking(id) && umm(), wait), make('div', { className: 'row' },
      button('Open Google Calendar', () => handOverEvent(id), { disabled: Boolean(wait) }),
      button('Another calendar', () => handOverEvent(id, true), { className: 'quiet', disabled: Boolean(wait) }), aside));
  }
  const { isReady, to } = letterOf(id);
  const isFailed = desk.drafts[id]?.failed && !isTyped(id, 'body');
  const needsForm = valueOf(id, 'attach') && !approvedForm();
  if (!wait && isFailed) wait = 'The email could not be written. Try again, or type it yourself.';
  if (!wait && !isReady) wait = valueOf(id, 'about') || valueOf(id, 'attach') ? 'Writing…' : isReply() ? 'Say or type your answer.' : 'Say or type what it is about.';
  if (!wait && needsForm && !hasForm()) wait = 'Add the form first.';
  const label = needsForm ? 'Check the form' : hasGmail ? 'Open in Gmail' : 'Open my mail app';
  const isHeard = to && to === desk.papers[id].blanks.address?.value;
  const note = wait || (needsForm ? '' : !to ? 'No address yet. Say it, type it, or add it before you press Send.' : isHeard ? (isReply() ? 'Check the address against the letter.' : 'Check the address. It was heard, not typed.') : '');
  const isSmall = isThinking(id) && !card.querySelector('.thinking').firstChild; // it is on the empty letter, or down here beside the words
  foot(card, `${label}|${wait}|${note}|${isFailed}|${isSmall}|${hasAccount()}`, make('p', {}, isSmall && umm(), note), make('div', { className: 'row' },
    button(label, () => (needsForm ? checkForm() : hasGmail ? openGmail(id) : handOverMail(id)), { disabled: Boolean(wait), className: needsForm ? 'quiet' : '' }), // the form has the main button until it is checked
    hasAccount() && !needsForm && button('I’m done, save it', () => keepMail(id), { disabled: Boolean(wait), className: 'quiet' }),
    hasGmail && !needsForm && button('Open my mail app', () => handOverMail(id), { disabled: Boolean(wait), className: 'quiet' }),
    isFailed && button('Try again', () => { delete desk.drafts[id]; tell({ type: 'redraft', id }); paint(); }, { className: 'quiet' }), aside));
}

export function paint() {
  for (const [id, card] of cards) {
    if (desk.papers[id]) continue;
    card.remove(); // it was only in pencil, and the sentence went another way
    cards.delete(id);
    delete desk.drafts[id];
    delete desk.typed[id];
    delete desk.ticked[id];
  }
  for (const [id, { kind, dropped }] of Object.entries(desk.papers)) {
    if (kind === 'form') continue;
    const card = cards.get(id) ?? build(id, kind);
    const early = desk.early[id] ? `Started ${desk.early[id].toFixed(1)} s before you finished` : '';
    if (card.querySelector('.early').textContent !== early) card.querySelector('.early').textContent = early;
    card.toggleAttribute('data-dropped', Boolean(dropped) && !isLocked(id));
    for (const input of card.querySelectorAll('input, textarea')) input.readOnly = isLocked(id);
    for (const blank of BLANKS[kind] ?? []) {
      const input = card.querySelector(`[name=${blank}]`);
      fill(input, valueOf(id, blank));
      input.dataset.stage = stageOf(id, blank) ?? 'ink';
      const old = input.previousElementSibling;
      if (old?.tagName === 'S') { old.textContent = wasOf(id, blank) ?? ''; old.hidden = !old.textContent; }
    }
    if (kind === 'mail') {
      const { to, subject, body, isReady } = letterOf(id);
      const address = card.querySelector('[name=address]');
      const name = valueOf(id, 'to');
      address.disabled = !name.trim(); // an address is kept under a name
      if (half?.id === id && (document.activeElement !== address || half.name !== name)) {
        // "No wait, Priya" while Ravi's address was being typed: half an address must not be kept, or go to Priya.
        if (document.activeElement === address) setAddress(half.name, half.before);
        half = null;
      }
      if (card.dataset.name !== name) { card.dataset.name = name; address.value = to; } else fill(address, to);
      fill(card.querySelector('[name=me]'), desk.me);
      card.querySelector('[name=me]').closest('.field').hidden = Boolean(desk.signOff); // their account says how it ends
      for (const [name, value] of Object.entries({ subject, body })) {
        const input = card.querySelector(`[name=${name}]`);
        fill(input, value);
        input.dataset.stage = isReady ? 'ink' : 'pencil';
      }
      think(card.querySelector('.thinking'), !body && isThinking(id));
      const goesWith = card.querySelector('.with');
      goesWith.hidden = !valueOf(id, 'attach');
      goesWith.textContent = approvedForm() ? 'The filled form goes with this.' : 'The form goes with this, once you have checked it.';
    } else if (kind === 'note') paintNote(card, id);
    else if (kind === 'filled') paintFilled(card, id);
    else {
      const { when } = eventOf(id);
      const day = when && new Date(`${when}T00:00:00`);
      const part = (options) => (day ? day.toLocaleDateString('en-IN', options) : '');
      const leaf = card.querySelector('.leaf');
      leaf.children[0].textContent = part({ weekday: 'long' }) || 'Day';
      leaf.children[1].textContent = part({ day: 'numeric' }) || '?';
      leaf.children[2].textContent = part({ month: 'long' }) || 'not said yet';
    }
    setStamp(card, isLocked(id));
    paintFoot(card, id, kind);
    card.hidden = isReply() && kind === 'mail' && !isLocked(id) && !valueOf(id, 'about') && !isTyped(id, 'body'); // the hint has its place until they answer
    if (kind !== 'filled' && (!isReply() || kind === 'mail')) follow(card, id);
  }
  hint.hidden = [...cards.values()].some((card) => !card.hidden && !(isReply() && card.matches('.event')));
}
