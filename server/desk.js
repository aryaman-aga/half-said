// The papers on the desk, and every rule about what speech may change. Pure functions, no network.
import { isTicked } from '../public/ink.js';
import { closing, namedSubject, plain, RESPECTFUL, sound, soundsSame } from './names.js';

const BLANKS = {
  mail: ['to', 'address', 'about', 'subject', 'attach', 'language', 'me'], // `withSubject` makes the subject part of the message
  event: ['what', 'when', 'time', 'place'],
  note: ['title', 'as'], // and numbered lines
};
const isLine = (blank) => /^\d{1,3}$/.test(blank);
const EMPTY_FOREVER = ['sign', 'photo', 'office']; // form areas nobody but the person may fill
const LONGEST = 300;
const LONGEST_MESSAGE = 6000; // three minutes of talk
const MOST_PAPERS = 12;
const MOST_LINES = 60; // on one note

export const emptyDesk = () => ({ papers: {} });

/** One line from the model, or null when it is not a change we allow. */
export function parseLine(line) {
  const text = line.trim().replace(/^[-*]\s+/, '').replace(/^[^=]*\[(form\.\d{1,3})\]/i, '$1'); // "Class [form.2]=6"
  const drop = text.match(/^drop\s+((?:mail|event|note)\d+)$/i) ?? text.match(/^drop\s+(note\d+)\.(\d{1,3})$/i);
  if (drop) return { drop: drop[1].toLowerCase(), ...(drop[2] && { line: drop[2] }) };
  const [, id, blank, value] = text.match(/^((?:mail|event|note)\d+|form)\.(\w+)\s*=\s*(.+)$/i)?.map((s) => s.trim()) ?? [];
  if (!value) return null;
  const kind = id.toLowerCase().replace(/\d+$/, '');
  if (!(['form', 'note'].includes(kind) && isLine(blank)) && !BLANKS[kind]?.includes(blank)) return null;
  if (/^<.*>$/.test(value) || (kind !== 'form' && /^(?:empty|none|null)$/i.test(value))) return null; // copied from the instructions
  return { id: id.toLowerCase(), blank, value: value.slice(0, blank === 'about' ? LONGEST_MESSAGE : LONGEST) };
}

/** Puts a form on the desk. `fields` are its named blanks. */
export function setForm(desk, fields) {
  return { papers: { ...desk.papers, form: { kind: 'form', blanks: {}, hand: [], fields } } };
}

const DAY_MS = 86_400_000;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const isDate = (s) => { const day = new Date(`${s}T00:00:00Z`); return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(+day) && day.toISOString().startsWith(s); };

/** The date of a day someone named, or null. The model only passes the name on: it gets dates wrong when it looks them up. */
export function dayOf(said, today) {
  const words = plain(said);
  const start = new Date(`${today}T00:00:00Z`);
  const plus = (days) => new Date(+start + days * DAY_MS).toISOString().slice(0, 10);
  const count = { today: 0, tomorrow: 1, 'day after tomorrow': 2 }[words] ?? words.match(/^in (\d{1,3}) days?$/)?.[1];
  if (count !== undefined) return plus(Number(count));

  const [, which, name] = words.match(/^(?:(next|this|on) )?(\w+day)$/) ?? [];
  if (WEEKDAYS.includes(name)) {
    // "next" counts from the coming Monday. A bare weekday counts from tomorrow, because people call today "today".
    const from = which === 'next' ? (8 - start.getUTCDay()) % 7 || 7 : 1;
    return plus(from + (WEEKDAYS.indexOf(name) - start.getUTCDay() - from + 14) % 7);
  }

  const [, date, month, year] = words.match(/^(\d{1,2})(?: ([a-z]{3,9}))?(?: (\d{4}))?$/) ?? [];
  if (!date) return isDate(words) ? words : null;
  if (month && !MONTHS.includes(month.slice(0, 3))) return null;
  for (let i = 0; i < 24; i++) { // the first such date from today on
    const first = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const day = new Date(+first + (date - 1) * DAY_MS);
    if (day.getUTCMonth() !== first.getUTCMonth() || day < start) continue; // 31 June, or gone by
    if (month && MONTHS[day.getUTCMonth()] !== month.slice(0, 3)) continue;
    if (!year || day.getUTCFullYear() === Number(year)) return day.toISOString().slice(0, 10);
  }
  return null;
}

function tidy(paper, blank, value) {
  if (blank === 'attach') return value.toLowerCase() === 'form' ? 'form' : null;
  if (blank === 'when') return isDate(value) ? value : null;
  if (blank === 'address') return value.match(/^[\w.+-]+@[\w-]+(?:\.[\w-]+)+(?=\.?$)/)?.[0] ?? null; // half of one is no use
  if (blank === 'about') return ` ${value} `.replace(/^\s+(?:(?:\S+\s+){1,3}(?:ko|को)\s+)?(?:ki|कि|की)(?=\s)/i, '').replace(/[\s,]+(?:aur|और)(?=\s+$)/i, '').trim() || null; // joining words, not the message
  if (blank === 'time') {
    const [, h, m] = value.match(/^([01]?\d|2[0-3]):([0-5]\d)$/) ?? [];
    return m ? `${h.padStart(2, '0')}:${m}` : null;
  }
  if (blank === 'as') return ['list', 'note'].includes(value.toLowerCase()) ? value.toLowerCase() : null;
  if (paper.kind === 'note' && isLine(blank) && !paper.blanks[blank] && Object.keys(paper.blanks).filter(isLine).length >= MOST_LINES) return null;
  if (paper.kind !== 'form') return value;
  const field = paper.fields.find((f) => String(f.n) === blank);
  return field && !EMPTY_FOREVER.includes(field.kind) ? value.replace(/(?<=^[^.]*)[\s,.।]+$/, '') || null : null; // the full stop ends their sentence, not the answer
}

/** "Gender: Male" is the question "Gender" and the choice "Male". */
const halves = (label) => { const at = label.lastIndexOf(':'); return [label.slice(0, Math.max(0, at)).trim(), label.slice(at + 1).trim()]; };
/** The squares to tick of one question, or the blank alone. */
export function squaresOf(fields, field) {
  const [ask] = halves(field.label);
  return field.kind === 'tick' && ask ? fields.filter((f) => f.kind === 'tick' && plain(halves(f.label)[0]) === plain(ask)) : [field];
}
const wordsOnly = (s) => plain(s).replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** The model answers a question that has several squares by name, "Gender [form.25]=Female". This is that answer as ticks. */
export function ticksIn(form, change) {
  const field = change.id === 'form' && form?.fields.find((f) => String(f.n) === change.blank);
  const squares = field ? squaresOf(form.fields, field) : [];
  if (squares.length < 2) return [change];
  let left = ` ${wordsOnly(change.value)} `;
  const named = squares.map((f) => [f, ` ${wordsOnly(halves(f.label)[1])} `]).sort((a, b) => b[1].length - a[1].length) // "Non-resident Indian" before "Resident Indian"
    .filter(([, choice]) => { const isNamed = choice.trim() && left.includes(choice); if (isNamed) left = left.replace(choice, ' , '); return isNamed; });
  if (!named.length) return /^(?:yes|no)$/i.test(change.value) ? [change] : [];
  return squares.filter((f) => named.some(([g]) => g === f)).map((f) => ({ ...change, blank: String(f.n), value: 'yes' }));
}

const OPPOSITES = ['yes no', 'male female', 'boy girl'];
/** Two squares of one question that cannot both be true, such as "Food: Veg" and "Food: Non-veg". */
function areOpposites(a, b) {
  const [[askA, isA], [askB, isB]] = [a, b].map((label) => halves(label).map(plain));
  const isNon = (x, y) => x !== y && x.replace(/^(?:non|un)[- ]?/, '') === y;
  return askA === askB && (isNon(isA, isB) || isNon(isB, isA) || OPPOSITES.some((pair) => pair === `${isA} ${isB}` || pair === `${isB} ${isA}`));
}

/** The model often changes only one of two opposite squares, which leaves both ticked or neither. Code settles the other. */
function settleOpposites(form, before, changes) {
  const isOn = (paper, { n }) => isTicked(paper?.blanks[n]?.value ?? '');
  const said = ({ n }) => changes.findLastIndex((c) => c.id === 'form' && c.blank === String(n));
  const newest = (square) => (isOn(before, square) ? -1 : said(square));
  const squares = form.fields.filter((f) => f.kind === 'tick');
  for (const a of squares) for (const b of squares) {
    if (!areOpposites(a.label, b.label) || form.hand.includes(String(a.n))) continue;
    if (isOn(form, a) && isOn(form, b) && newest(a) < newest(b)) form.blanks[a.n] = { value: 'no' };
    if (!isOn(form, a) && !isOn(form, b) && isOn(before, b) && said(a) < 0) form.blanks[a.n] = { value: 'yes' };
  }
}

/** The desk as it stood at the last pause, plus one reading's changes. The desk given is not touched. */
export function apply(base, changes) {
  const { papers } = structuredClone(base);
  const renamed = new Map(); // the model may skip numbers, so new papers are numbered here, in order
  const free = (kind) => { let n = 1; while (papers[kind + n]) n++; return kind + n; };

  for (const change of changes) {
    const said = change.id ?? change.drop;
    const id = base.papers[said] ? said : renamed.get(said) ?? said;
    if (change.line) {
      if (papers[id] && !papers[id].locked && !papers[id].hand.includes(change.line)) delete papers[id].blanks[change.line];
      continue;
    }
    if (change.drop) {
      if (!base.papers[id]) delete papers[id];
      else if (!papers[id].locked) papers[id].dropped = true;
      continue;
    }
    const kind = said.replace(/\d+$/, '');
    let paper = papers[id];
    if (!paper) {
      if (kind === 'form' || Object.keys(papers).length >= MOST_PAPERS) continue;
      paper = { kind, blanks: {}, hand: [] };
    }
    if (paper.locked || paper.hand.includes(change.blank)) continue;
    const value = tidy(paper, change.blank, change.value);
    if (value === null) continue;
    if (!papers[id]) {
      renamed.set(said, free(kind));
      papers[renamed.get(said)] = paper;
    }
    delete paper.dropped;
    const old = paper.blanks[change.blank];
    if (!old || plain(old.value) !== plain(value)) paper.blanks[change.blank] = { value };
  }
  for (const [id, { blanks }] of Object.entries(papers)) {
    const old = base.papers[id]?.blanks;
    if (old?.address && old.address.value === blanks.address.value && !soundsSame(old.to?.value ?? '', blanks.to?.value ?? '')) delete blanks.address; // it was someone else's
  }
  if (papers.form && !papers.form.locked) settleOpposites(papers.form, base.papers.form, changes);
  return { papers };
}

export const CALENDAR = /calend[ae]r|remind|yaad dila|क[ैॅ]ले(?:ं|ण्|न्)डर|रिमाइंड|याद दिला|आठवण|காலண்டர்|காலெண்டர்|கேலெண்டர்|நாட்காட்டி|நினைவூட்ட|క్యాలెండర్|గుర్తు చేయ|గుర్తుచేయ|ಕ್ಯಾಲೆಂಡರ್|ನೆನಪಿಸ|കലണ്ടർ|കലണ്ടറ|ഓർമ്മിപ്പിക്ക|ক্যালেন্ডার|মনে করি|ક[ેૅ]લેન્ડર|યાદ અપાવ|କ୍ୟାଲେଣ୍ଡର|ମନେ ପକା|ਕੈਲੰਡਰ|ਯਾਦ ਕਰਾ/i;
export const MAIL_WORD = /mail|मेल|மெயில்|மின்னஞ்சல்|మెయిల్|ಮೇಲ್|മെയിൽ|മെയില|মেল|মেইল|મેલ|મેઇલ|મેઈલ|ମେଲ|ਮੇਲ/i;
const ANOTHER = /(?:another|second|separate|new|ek aur|d[ou]+sr[aei]|alag|एक और|दूसर[ाीे]|अलग|नय[ाी])\s+(?:(?:se|से)\s+)?(?:e-?mail|mail|ई-?मेल|मेल)/i;
/** "Client ko bhi bata dijiyega" asks the reader to tell the client. It is no email to the client. */
const asksReader = (words) => !MAIL_WORD.test(words) && /(?:^|\s)(?:बता|कह|बोल|दे|bata|keh|bol|de)\s*(?:दीजि|देना|dij|dena)|\b(?:please|also|kindly) (?:tell|ask|inform|let)\b/i.test(words);
/** While a message is being said, only words like "Priya ko", "tell Priya", "nahi, Priya" or a bare name choose who it is for.
 *  From "saudadi ke renovation ka kaam" the real model once began an email to Soodadi. */
const isAddressed = (words, name) => MAIL_WORD.test(words) || plain(words).split(' ').length <= 4
  || /[\u0980-\u0d7f]/.test(words) // Bengali to Malayalam: we know no such words there, so the model decides
  || plain(words).split(' ').some((word) => /.(?:ला|ना)$/.test(word) && name.split(' ').some((part) => soundsSame(word.slice(0, -2), part))) // Marathi: "प्रियाला"
  || /(?:^|\s)(?:को|ला|ko|नहीं|नही|nahi|nahin|no|not|sorry)(?=[\s,.!?।]|$)|\b(?:to|for|tell|ask|inform|dear) (?:mr|mrs|ms|dr|[A-Z])|लिख|भेज|likh|bhej|\bsend|\bwrite/.test(words);
const isPart = (a, b) => `${plain(a)} `.startsWith(`${plain(b)} `);
const add = (message, more) => (isPart(more, message) ? more : `${message.replace(/[\s,]+$/, '')}${/[.!?।]$/.test(message) ? '' : '.'} ${more}`);

const openMails = (base) => Object.entries(base.papers).filter(([, paper]) => paper.kind === 'mail' && !paper.locked && !paper.dropped);
/** The email whose message is being said. */
export const openLetter = (base) => openMails(base).findLast(([, { blanks }]) => blanks.about)?.[0];

const SUBJECT = /(?:subject|सब्जेक्ट|विषय)\s+(?:(?:है|hai|is|रखो|rakho|लिखो|likho)\s+)?(?:(?:ki|कि|की|that)\s+)?(.+?)\s+(?:(?:और|aur|and)\s+)?(?:(?:उसके|उसमें|uske|usme|the)\s+)?(?:(?:अंदर|andar)\s+)?(?:content|body|message|कंटेंट|बॉडी|मैसेज)\s+(?:(?:में|mein|me)\s+)?(?:लिख|likh|है|hai|is\s)/iu;
/** "Subject hai ki phone lena hai to paise bhej de aur content likho ki..." is part of what they want said. The real model writes the
 *  subject on a line we never asked for, and now and then only the start of it. */
function withSubject(changes, words) {
  const heard = SUBJECT.exec(words)?.[1];
  const last = (id, blank) => changes.findLast((c) => c.id === id && c.blank === blank)?.value ?? '';
  const has = (text, part) => plain(text).includes(plain(part));
  return changes.map((change) => {
    if (!['about', 'subject'].includes(change.blank)) return change;
    const [subject, about] = [heard ?? last(change.id, 'subject'), last(change.id, 'about')];
    return { ...change, blank: 'about', value: has(about, subject) ? about : has(subject, about) ? subject : `${subject}. ${about}` };
  });
}

/** "Farhan nahi, Imran ko bhejo, aur projector mat laana": the model changes the name and forgets the rest. This is the rest. */
const FILLER = /^(?:nahi|nahin|nhi|no|not|wait|sorry|arre|are|ruko|matlab|actually|please|haan|ok|नहीं|नही|अरे|रुको|मतलब|सॉरी|हाँ|हां)$/i;
function besidesTheName(words, names) {
  const known = names.flatMap((name) => name.split(' ')).filter((word) => !RESPECTFUL.test(word)).map(plain);
  const parts = words.split(/[,.!?।]+|\s(?:aur|and|और)\s/iu).map((part) => part.trim());
  const isName = (part) => plain(part).split(' ').some((word) => known.some((name) => soundsSame(word, name)));
  const rest = parts.filter((part) => part.split(/\s+/).filter((word) => !FILLER.test(word)).length > 2 && !isName(part));
  return rest.length ? `Nahi, ${rest.join(', ')}` : ''; // so the letter knows it takes something back
}

/** A pause does not end an email: what comes next goes on with it, until they name someone else or ask for another one.
 *  The real model often begins a new email there, takes a meeting in the message for a calendar entry, or writes only the newest
 *  words as the message. So code decides, and adds their own words to what the message already says. The letter sorts out corrections. */
export function goOn(base, changes, words) {
  const { subject, rest: spoken } = namedSubject(words);
  const { said, me } = closing(spoken, changes.findLast((change) => change.blank === 'to')?.value ?? base.papers[openLetter(base)]?.blanks.to?.value);
  if (subject) {
    const isSubject = (text) => plain(text) === plain(subject);
    changes = changes.filter((change) => change.blank !== 'subject').map((change) => (change.blank !== 'about' ? change
      : { ...change, value: namedSubject(change.value).rest.split(/(?<=[.!?।])\s+/).filter((sentence) => !isSubject(sentence)).join(' ') })).filter((change) => change.blank !== 'about' || change.value);
  }
  changes = withSubject(changes, spoken);
  if (openLetter(base)) changes = changes.filter((change) => change.blank !== 'to' || (!asksReader(words) && isAddressed(words, change.value)));
  const open = openMails(base);
  const isFor = ({ blanks, hand }, name) => !name || (blanks.to ? isPart(blanks.to.value, name) || isPart(name, blanks.to.value) : !hand.includes('to'));
  const nameOn = (id) => changes.find((c) => c.id === id && c.blank === 'to')?.value;
  const all = changes.map((change) => {
    if (!change.id?.startsWith('mail') || base.papers[change.id] || ANOTHER.test(words)) return change;
    const mail = open.findLast(([, paper]) => isFor(paper, nameOn(change.id)));
    return mail ? { ...change, id: mail[0] } : change;
  }).filter((change, _, those) => change.blank !== 'me' || base.papers[change.id] || MAIL_WORD.test(words) || those.some((c) => c.id === change.id && c.blank !== 'me')); // a name alone asks for nothing

  const message = (id) => base.papers[id]?.blanks.about?.value;
  const letter = all.findLast((c) => c.blank === 'about')?.id ?? openLetter(base);
  // A new entry needs a title, so "kal 8 tareekh hai" makes none. While an email is being said, they must also say calendar.
  const asked = CALENDAR.test(words) ? all : all.filter(({ id }) => !id?.startsWith('event') || base.papers[id]
    || (!letter && all.some((c) => c.id === id && c.blank === 'what')));
  if (asked.length < all.length && message(letter) && !asked.some((c) => c.id === letter && c.blank === 'about')) asked.push({ id: letter, blank: 'about', value: said });

  const signed = me && (letter ?? all.findLast((c) => c.id?.startsWith('mail'))?.id ?? open.at(-1)?.[0]);
  if (signed) asked.push({ id: signed, blank: 'me', value: me });

  const titled = subject && (letter ?? all.findLast((c) => c.id?.startsWith('mail'))?.id ?? open.at(-1)?.[0]);
  if (titled) asked.push({ id: titled, blank: 'subject', value: subject });

  const isOnlyMessage = asked.every((c) => c.id && c.id === letter && (['about', 'subject', 'me'].includes(c.blank) || plain(base.papers[c.id]?.blanks[c.blank]?.value ?? '') === plain(c.value)));
  const old = base.papers[letter]?.blanks.to?.value;
  const to = asked.findLast((c) => c.id === letter && c.blank === 'to')?.value;
  const isRenamed = old && to && message(letter) && plain(old) !== plain(to) && asked.every((c) => c.id === letter && ['to', 'about', 'subject', 'me'].includes(c.blank));
  const rest = isRenamed && besidesTheName(said, [old, to]);
  if (rest && !asked.some((c) => c.blank === 'about')) asked.push({ id: letter, blank: 'about', value: rest });
  const isOld = (text, before) => plain(before).endsWith(plain(text.replace(/^…/, '')));
  return asked.map((change) => {
    const before = change.blank === 'about' && message(change.id);
    if (!before) return change;
    const more = rest || asked.findLast((c) => c.id === change.id && c.blank === 'about' && !isOld(c.value, before))?.value; // it may write the old message out as well
    return { ...change, value: said && more ? add(before, isOnlyMessage ? said : more) : before };
  });
}

/** The email a sentence was said into when the reading made nothing of it. With a form on the desk it may have been for that.
 *  Once the email is signed, also when the reading took it for more of the message: talk in the room often comes then. */
export function skipped(base, changes, words, isSigned) {
  const letter = openLetter(base);
  const isKnown = ({ id, blank, value }) => id === letter && ((blank === 'me' && closing(words).me) || (blank === 'about' && isSigned) || plain(base.papers[id].blanks[blank]?.value ?? '') === plain(value ?? ''));
  return letter && !base.papers.form && closing(words).said && changes.every(isKnown) ? letter : undefined;
}

/** The last reading's changes that this one left out of a paper it goes on with. The real model often repeats only what is new.
 *  On a form a name goes on too, while the words still hold it and it is given to nobody else. "Arjun Menon" was lost that way 3 times in 3. */
export const leftOut = (base, last, changes, words = '') => last.filter((old) => old.blank && !changes.some((c) => c.id === old.id && c.blank === old.blank) && (old.id === 'form'
  ? base.papers.form?.fields.some((f) => f.kind === 'name' && String(f.n) === old.blank) && isStillSaid(old.value, words) && !changes.some((c) => c.value && isStillSaid(old.value, c.value))
  : !base.papers[old.id] && changes.some((c) => c.id === old.id)));

/** Whether the words still hold a message read from them earlier. Saaras changes its mind, and "machhli ek email" was never said. */
export function isStillSaid(message, words) {
  const [parts, said] = [message, words].map((text) => plain(text).split(' ').map(sound)); // by sound, because "डॉक्टर" may come back as "doctor"
  return parts.filter((part) => said.includes(part)).length >= parts.length * 0.9;
}

/** One more card waits until every reading given wants it, so half a word never makes one flash by. The first card comes at once. */
export function steady(desk, shown, ...readings) {
  const isFirst = Object.values(shown.papers).every((paper) => paper.kind === 'form');
  return { papers: Object.fromEntries(Object.entries(desk.papers).filter(([id]) => isFirst || shown.papers[id] || readings.every(({ papers }) => papers[id]))) };
}

/** Gives every blank its stage, by comparing with what is on screen now. */
export function mark(shown, next, settled = false) {
  const { papers } = structuredClone(next);
  for (const [id, paper] of Object.entries(papers)) {
    for (const [name, blank] of Object.entries(paper.blanks)) {
      if (blank.stage === 'ink') continue; // carried over untouched from an earlier pause
      const old = shown.papers[id]?.blanks[name];
      const same = old && plain(old.value) === plain(blank.value);
      blank.stage = settled ? 'ink' : same ? 'firm' : 'pencil';
      const grew = old && plain(blank.value).startsWith(`${plain(old.value)} `);
      const was = same || grew ? old.was : old && !soundsSame(old.value, blank.value) ? old.value : undefined;
      if (was) blank.was = was;
    }
  }
  return { papers };
}

/** The model writes a message out again each time, so it sees only the end of a long one. Code keeps the rest. */
const latest = (value) => (value.length > LONGEST ? `…${value.slice(-LONGEST)}` : value);

/** The desk in words, for the model. */
export function describe(desk) {
  const lines = [];
  const next = { mail: 1, event: 1, note: 1 };
  for (const [id, paper] of Object.entries(desk.papers)) {
    if (paper.kind === 'form') {
      for (const field of paper.fields) {
        const { n, label, kind, letters } = field;
        if (!label || EMPTY_FOREVER.includes(kind)) continue;
        if (kind === 'tick' && paper.fields.some((f) => plain(halves(f.label)[0]) === plain(label))) continue; // the square beside "Name", which a name said aloud would tick
        const squares = squaresOf(paper.fields, field);
        if (squares.length > 1) { // one line for all: shown each square, the real model said yes to 30 of them for "Male, unmarried, Indian"
          if (field !== squares[0]) continue;
          const choices = (list) => list.map((f) => halves(f.label)[1]).join(' / ');
          const on = choices(squares.filter((f) => isTicked(paper.blanks[f.n]?.value ?? '')));
          const isDone = paper.locked || squares.some((f) => paper.hand.includes(String(f.n)));
          lines.push(`${halves(label)[0]} [form.${n}]${isDone ? ' is finished' : `${on ? `=${on}` : ' is empty'} (write one of: ${choices(squares)})`}`);
          continue;
        }
        const value = paper.blanks[n]?.value;
        // The name comes before the number, because the model is good at copying names and bad at matching numbers to them.
        const how = `${letters === 'Devanagari' ? ' (in Hindi letters)' : ''}${kind === 'tick' ? ' (write yes to tick it)' : ''}`;
        if (paper.locked || paper.hand.includes(String(n))) lines.push(`${label} [form.${n}] is finished`);
        else lines.push(`${label} [form.${n}]${value ? `=${value}` : ' is empty'}${how}`);
      }
      continue;
    }
    next[paper.kind] = Math.max(next[paper.kind], Number(id.match(/\d+$/)[0]) + 1);
    if (paper.locked) { lines.push(`${id} is finished`); continue; }
    if (paper.dropped) lines.push(`${id} was dropped`);
    for (const name of BLANKS[paper.kind]) {
      if (paper.hand.includes(name)) lines.push(`${id}.${name} is finished`);
      else if (paper.blanks[name]) lines.push(`${id}.${name}=${latest(paper.blanks[name].value)}`);
    }
    if (paper.kind !== 'note') continue;
    const numbers = [...new Set([...Object.keys(paper.blanks), ...paper.hand].filter(isLine))].sort((a, b) => a - b);
    for (const n of numbers) lines.push(paper.hand.includes(n) ? `${id}.${n} is finished` : `${id}.${n}=${paper.blanks[n].value}`);
    lines.push(`Next new line: ${id}.${Number(numbers.at(-1) ?? 0) + 1}`);
  }
  lines.push(`Next new email: mail${next.mail}. Next new calendar entry: event${next.event}.`);
  return lines.join('\n');
}
