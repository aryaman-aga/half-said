// Keeps long numbers away from language models. Pure functions, no network.

const SPOKEN = Object.entries({
  0: 'zero shunya sifar शून्य ज़ीरो जीरो सिफर',
  1: 'one ek एक वन',
  2: 'two do दो टू',
  3: 'three teen तीन थ्री',
  4: 'four chaar char चार फोर फ़ोर',
  5: 'five paanch panch पाँच पांच फाइव फ़ाइव',
  6: 'six chhe chhah cheh छह छः छे सिक्स',
  7: 'seven saat सात सेवन',
  8: 'eight aath आठ एट',
  9: 'nine nau नौ नाइन',
});
const DIGIT = new Map(SPOKEN.flatMap(([d, words]) => words.split(' ').map((w) => [w.normalize('NFC'), d])));
const REPEAT = new Map([['double', 2], ['डबल', 2], ['triple', 3], ['ट्रिपल', 3]]);

// shortcut: spoken pairs such as "forty two" are not read as digits. Add them if real transcripts show them.
const WORD = [...DIGIT.keys(), ...REPEAT.keys()].join('|');
const TOKEN = `(?:\\p{Nd}+|(?<![\\p{L}\\p{M}])(?:${WORD})(?![\\p{L}\\p{M}]))`;
const GAP = '[\\s,.।/…_\\-–—]'; // no colon, or "10:30" would count
const RUN = new RegExp(`${TOKEN}(?:${GAP}*${TOKEN})*`, 'giu');
// One word beside written digits is not a digit: "भेज दो 98765" is the verb "give", "ek 50000 ka cheque" is "a".
const LEAD = new RegExp(`^(?:${[...DIGIT.keys()].join('|')})${GAP}+(?=\\p{Nd})`, 'iu');
const BREAK = /(?<=[,.।…]\s+)(?=\S)/u;
const BETWEEN = new RegExp(`(?<=${TOKEN}${GAP}+)(?=${TOKEN})`, 'iu');
const DATE = /^(?:\d{1,2}[\s/.\-–]+\d{1,2}[\s/.\-–]+(?:19|20)\d{2}|(?:19|20)\d{2}-\d{1,2}-\d{1,2})$/;
// Spaced out, a PAN looks like ordinary words, so then its fourth letter must be the P every person's PAN has.
const PAN = /(?<![\p{L}\p{M}\p{Nd}])(?:[a-z]{5}\d{4}[a-z]?|(?:[a-z]\s?){3}p\s?[a-z]\s?(?:\d\s?){4}[a-z])(?![\p{L}\p{M}\p{Nd}])/giu;
const LONG_THING = new RegExp(`(${PAN.source})|${RUN.source}`, 'giu'); // in one pass, so the 1 of NUM1 is never looked at
const LONG = 6;
const WHOLE = [10, 12]; // a phone or an Aadhaar number, however it is grouped
const HELD = 3; // digits already said before a number still being said is held back

const latinDigits = (s) => s.replace(/\p{Nd}/gu, (c) => {
  // Every Unicode digit block starts at a multiple of 16 or at +6, so walk back to its zero.
  let zero = c.codePointAt(0);
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && c.codePointAt(0) - zero < 9) zero--;
  return String(c.codePointAt(0) - zero);
});

export function digitsIn(text) {
  let out = '';
  let times = 1;
  for (const token of text.normalize('NFC').toLowerCase().match(new RegExp(TOKEN, 'giu')) ?? []) {
    if (REPEAT.has(token)) { times = REPEAT.get(token); continue; }
    out += (DIGIT.get(token) ?? latinDigits(token)).repeat(times);
    times = 1;
  }
  return out;
}

const size = (text) => digitsIn(text).length;

/** The separate numbers in a run of digits: "42, 98765 43210" is two, "987, 654, 3210" is one. */
function split(run) {
  const isWhole = (text, parts) => WHOLE.includes(size(text)) && !parts.some((part) => size(part) >= WHOLE[0]);
  const groups = run.split(BREAK);
  if (isWhole(run, run.split(BETWEEN)) && !groups.some((group) => size(group) >= WHOLE[0])) return [run];
  const pieces = groups.flatMap((group) => {
    const tokens = group.split(BETWEEN);
    return !isWhole(group, tokens) && tokens.some((token) => size(token) >= LONG) ? tokens : [group];
  });
  const numbers = [];
  let isOpen = false; // short pieces in a row are one number, a long one stands alone
  for (const piece of pieces) {
    const isLong = size(piece) >= LONG;
    if (isOpen && !isLong) numbers.push(numbers.pop() + piece); else numbers.push(piece);
    isOpen = !isLong;
  }
  return numbers;
}

/** A number at the very end of what was said, which the next words may continue. */
export function lastRun(text, least = HELD) {
  const run = [...text.normalize('NFC').matchAll(RUN)].at(-1);
  if (!run || /[\p{L}\p{M}\p{Nd}]/u.test(run.input.slice(run.index + run[0].length))) return '';
  const said = split(run[0].replace(LEAD, '')).at(-1);
  return size(said) >= least && !DATE.test(said) ? said : '';
}

export const startsWithDigit = (text) => new RegExp(`^[^\\p{L}\\p{M}\\p{Nd}]*${TOKEN}`, 'iu').test(text.normalize('NFC'));

/** One per visitor. Swaps long numbers for placeholders, and puts them back. */
export class Numbers {
  #tokens = new Map(); // what was said, tidied, to NUM1, NUM2 and so on

  #token(value) {
    if (!this.#tokens.has(value)) this.#tokens.set(value, `NUM${this.#tokens.size + 1}`);
    return this.#tokens.get(value);
  }

  /** For a reference copied from a letter: hidden whole, and given back letter for letter. */
  keep(value) { return this.#token(value); }

  /** `open` means the person is still talking, so a number at the end may not be complete yet. */
  mask(text, open = false) {
    let source = text.normalize('NFC');
    if (open) {
      const held = lastRun(source);
      if (held) source = source.slice(0, source.lastIndexOf(held)).trimEnd();
    }
    return source.replace(LONG_THING, (found, pan) => (pan ? this.#token(pan.replace(/\s/g, '').toUpperCase()) : this.#hide(found)));
  }

  #hide(found) {
    const lead = found.match(LEAD)?.[0] ?? '';
    const numbers = split(found.slice(lead.length)).map((text) => text.match(new RegExp(`^(.*?)(${GAP}*)$`, 'su')).slice(1));
    const isLong = ([text]) => size(text) >= LONG && !DATE.test(text);
    if (!numbers.some(isLong)) return found;
    // Beside a long number, a short one may be the rest of it. Only one or two digits are left in sight.
    return lead + numbers.map(([text, gap]) => {
      if (DATE.test(text) || size(text) < HELD) return text + gap;
      return this.#token(text.includes(',') && !WHOLE.includes(size(text)) ? text : digitsIn(text)) + gap;
    }).join('');
  }

  restore(value) {
    const said = [...this.#tokens.keys()];
    return value.replace(/NUM(\d+)/g, (token, n) => said[n - 1] ?? token);
  }
}
