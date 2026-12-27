// The papers on the desk, and every rule about what speech may change. Pure functions, no network.
import { isTicked } from '../public/ink.js';

const BLANKS = {
  mail: ['to', 'address', 'about', 'attach', 'language', 'me'],
  event: ['what', 'when', 'time', 'place'],
  note: ['title', 'as'], // and numbered lines
};
const isLine = (blank) => /^\d{1,3}$/.test(blank);
const EMPTY_FOREVER = ['sign', 'photo', 'office']; // form areas nobody but the person may fill
const LONGEST = 300;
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
  return { id: id.toLowerCase(), blank, value: value.slice(0, LONGEST) };
}

/** Puts a form on the desk. `fields` are its named blanks. */
export function setForm(desk, fields) {
  return { papers: { ...desk.papers, form: { kind: 'form', blanks: {}, hand: [], fields } } };
}

const plain = (s) => s.normalize('NFC').toLowerCase().replace(/[\s.,!?।]+/g, ' ').trim();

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
  if (blank === 'about') return ` ${value} `.replace(/^\s+(?:ki|कि|की)(?=\s)/i, '').replace(/[\s,]+(?:aur|और)(?=\s+$)/i, '').trim() || null; // joining words, not the message
  if (blank === 'time') {
    const [, h, m] = value.match(/^([01]?\d|2[0-3]):([0-5]\d)$/) ?? [];
    return m ? `${h.padStart(2, '0')}:${m}` : null;
  }
  if (blank === 'as') return ['list', 'note'].includes(value.toLowerCase()) ? value.toLowerCase() : null;
  if (paper.kind === 'note' && isLine(blank) && !paper.blanks[blank] && Object.keys(paper.blanks).filter(isLine).length >= MOST_LINES) return null;
  if (paper.kind !== 'form') return value;
  const field = paper.fields.find((f) => String(f.n) === blank);
  return field && !EMPTY_FOREVER.includes(field.kind) ? value : null;
}

const OPPOSITES = ['yes no', 'male female', 'boy girl'];
/** Two squares of one question that cannot both be true, such as "Food: Veg" and "Food: Non-veg". */
function areOpposites(a, b) {
  const [[askA, isA], [askB, isB]] = [a, b].map((label) => { const at = label.lastIndexOf(':'); return [plain(label.slice(0, at + 1)), plain(label.slice(at + 1))]; });
  const isNon = (x, y) => x !== y && x.replace(/^non[- ]?/, '') === y;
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

const CALENDAR = /calend[ae]r|कैले(?:ं|ण्|न्)डर/i;
/** "Kal 8 tareekh hai" names a day but asks for nothing, so a new entry needs a title, or that they said calendar. */
export const askedFor = (base, changes, words) => (CALENDAR.test(words) ? changes : changes.filter(({ id }) => !id?.startsWith('event')
  || base.papers[id] || changes.some((c) => c.id === id && c.blank === 'what')));

const SEND_THIS = /(?:^|\s)(?:isko|ise|this|it|इसको|इसे)(?=\s)/i;
const SENDING = /(?:^|\s)(?:bhej|send|e?-?mail|भेज|ई?मेल)/i;
/** "Isko Priya ko bhej do" with a form on the desk means the form. The real model misses it, and an example for it broke other sentences. */
export function sendsThis(base, changes, words) {
  if (!base.papers.form || !SEND_THIS.test(words) || !SENDING.test(words)) return changes;
  const says = (id) => base.papers[id]?.blanks.about || changes.some((c) => c.id === id && (c.blank === 'about' || c.blank === 'attach'));
  return [...changes, ...changes.filter((c) => c.blank === 'to' && !says(c.id)).map(({ id }) => ({ id, blank: 'attach', value: 'form' }))];
}

/** The last reading's changes that this one left out of a paper it goes on with. The real model often repeats only what is new. */
export const leftOut = (base, last, changes) => last.filter((old) => old.blank && !base.papers[old.id]
  && changes.some((c) => c.id === old.id) && !changes.some((c) => c.id === old.id && c.blank === old.blank));

/** One more card waits until every reading given wants it, so half a word never makes one flash by. The first card comes at once. */
export function steady(desk, shown, ...readings) {
  const isFirst = Object.values(shown.papers).every((paper) => paper.kind === 'form');
  return { papers: Object.fromEntries(Object.entries(desk.papers).filter(([id]) => isFirst || shown.papers[id] || readings.every(({ papers }) => papers[id]))) };
}

/** What is left of a name once spelling choices are taken out: Arav and Aarav both give "arv". */
const sound = (s) => plain(s).normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/ph/g, 'f').replace(/w/g, 'v').replace(/(?<=[^aeiou\s])h/g, '')
  .replace(/(?<=[a-z])[aeiouy]+/g, '').replace(/(.)\1+/g, '$1');
const soundsSame = (a, b) => /\p{L}/u.test(a) && a.replace(/\P{Nd}/gu, '') === b.replace(/\P{Nd}/gu, '') && sound(a) === sound(b);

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

/** The desk in words, for the model. */
export function describe(desk) {
  const lines = [];
  const next = { mail: 1, event: 1, note: 1 };
  for (const [id, paper] of Object.entries(desk.papers)) {
    if (paper.kind === 'form') {
      for (const { n, label, kind, letters } of paper.fields) {
        if (!label || EMPTY_FOREVER.includes(kind)) continue;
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
      else if (paper.blanks[name]) lines.push(`${id}.${name}=${paper.blanks[name].value}`);
    }
    if (paper.kind !== 'note') continue;
    const numbers = [...new Set([...Object.keys(paper.blanks), ...paper.hand].filter(isLine))].sort((a, b) => a - b);
    for (const n of numbers) lines.push(paper.hand.includes(n) ? `${id}.${n} is finished` : `${id}.${n}=${paper.blanks[n].value}`);
    lines.push(`Next new line: ${id}.${Number(numbers.at(-1) ?? 0) + 1}`);
  }
  lines.push(`Next new email: mail${next.mail}. Next new calendar entry: event${next.event}.`);
  return lines.join('\n');
}
