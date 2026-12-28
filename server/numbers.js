// Keeps long numbers away from language models. Pure functions, no network.

const SPOKEN = Object.entries({
  0: 'zero shunya sifar शून्य ज़ीरो जीरो सिफर பூஜ்ஜியம் பூஜ்யம் சைபர் சுழியம் ஜீரோ సున్నా సున్న జీరో ಸೊನ್ನೆ ಜೀರೋ ಝೀರೋ പൂജ്യം സീറോ শূন্য জিরো શૂન્ય ઝીરો ଶୂନ ଶୂନ୍ୟ ଜିରୋ ਸਿਫ਼ਰ ਸਿਫਰ ਜ਼ੀਰੋ ਜ਼ੀਰੋ',
  1: 'one ek एक वन ஒன்று ஒன்னு ஒண்ணு ஒன் వన్ ఒకటి ಒಂದು ಒನ್ ഒന്ന് ഒന്നു വൺ এক ওয়ান એક વન ଏକ ୱାନ ਇੱਕ ਇਕ ਵਨ',
  2: 'two do दो टू दोन இரண்டு ரெண்டு டூ రెండు టూ ಎರಡು ಟೂ രണ്ട് രണ്ടു ടു দুই টু બે ટુ ଦୁଇ ଟୁ ਦੋ ਟੂ',
  3: 'three teen तीन थ्री மூன்று மூணு மூனு த்ரீ మూడు త్రీ ಮೂರು ತ್ರೀ മൂന്ന് മൂന്നു ത്രീ তিন থ্রি ત્રણ થ્રી ତିନି ତିନ ଥ୍ରୀ ਤਿੰਨ ਥ੍ਰੀ',
  4: 'four chaar char चार फोर फ़ोर நான்கு நாலு ஃபோர் నాలుగు ఫోర్ ನಾಲ್ಕು ಫೋರ್ നാല് നാലു ഫോർ চার ফোর ચાર ફોર ଚାରି ଚାର ଫୋର ਚਾਰ ਫੋਰ',
  5: 'five paanch panch पाँच पांच फाइव फ़ाइव पाच ஐந்து அஞ்சு ஃபைவ் ఐదు అయిదు ఫైవ్ ಐದು ಫೈವ್ അഞ്ച് അഞ്ചു ഫൈവ് পাঁচ ফাইভ પાંચ ફાઇવ ପାଞ୍ଚ ଫାଇଭ ਪੰਜ ਫਾਈਵ',
  6: 'six chhe chhah cheh छह छः छे सिक्स सहा ஆறு சிக்ஸ் ఆరు సిక్స్ ಆರು ಸಿಕ್ಸ್ ആറ് ആറു സിക്സ് ছয় সিক্স છ સિક્સ ଛଅ ସିକ୍ସ ਛੇ ਸਿਕਸ',
  7: 'seven saat सात सेवन ஏழு செவன் ఏడు సెవెన్ ಏಳು ಸೆವೆನ್ ഏഴ് ഏഴു സെവൻ সাত সেভেন સાત સેવન ସାତ ସେଭେନ ਸੱਤ ਸੈਵਨ',
  8: 'eight aath आठ एट எட்டு எயிட் எய்ட் ఎనిమిది ఎయిట్ ಎಂಟು ಎಯ್ಟ್ എട്ട് എട്ടു എയ്റ്റ് আট এইট આઠ એઇટ ଆଠ ଏଇଟ ਅੱਠ ਏਟ',
  9: 'nine nau नौ नाइन नऊ ஒன்பது ஒம்பது நைன் తొమ్మిది నైన్ ಒಂಬತ್ತು ನೈನ್ ഒമ്പത് ഒൻപത് ഒമ്പതു നയൻ নয় নাইন નવ નાઇન ନଅ ନାଇନ ਨੌਂ ਨੌ ਨਾਈਨ',
});
const DIGIT = new Map(SPOKEN.flatMap(([d, words]) => words.split(' ').map((w) => [w.normalize('NFC'), d])));
const REPEAT = new Map([['double', 2], ['डबल', 2], ['triple', 3], ['ट्रिपल', 3],
  ...['டிரிபிள்', 'ட்ரிபிள்', 'ట్రిపుల్', 'ತ್ರಿಬಲ್', 'ಟ್ರಿಪಲ್', 'ട്രിപ്പിൾ', 'ট্রিপল', 'ટ્રિપલ', 'ଟ୍ରିପଲ', 'ਟ੍ਰਿਪਲ'].map((word) => [word, 3]),
  ...['டபுள்', 'డబుల్', 'ಡಬಲ್', 'ഡബിൾ', 'ডবল', 'ডাবল', 'ડબલ', 'ଡବଲ', 'ਡਬਲ'].map((word) => [word, 2])]);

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
const EXTRA = [11, 13]; // the same with a digit too many, in two pieces: "98765", a breath, "432101". Cut in two, its end went to the Aadhaar blank
const NEW_PHONE = /^(?:9|[678](?!\d{5}$))/; // how a mobile number starts. 600001 is a whole PIN code, and 45000 is money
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
  const halves = run.split(BETWEEN).filter(size);
  if (halves.length === 2 && EXTRA.includes(size(run)) && (size(run) > 11 || NEW_PHONE.test(digitsIn(halves[0]))) && halves.every((half) => size(half) > 3 && size(half) < WHOLE[0])) return [run];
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
