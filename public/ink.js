// Draws the answers on the page picture. The same drawing is used on screen and in the PDF.

const HAND = '"Kalam", "Comic Sans MS", cursive';
const COLOURS = { pencil: '#6a6f76', firm: '#4a4f57', ink: '#1b3a9e' };
const LEADING = 1.25;
const NOT = /^(?:no|nahi|nahin|nhi|not|false|नहीं|नही|ना)?$/i;

export const isTicked = (value) => !NOT.test(value.trim());

export const PHONE = /phone|mobile|whatsapp|फ\u093C?ोन|मोबाइल|दूरभाष|தொலைபேசி|கைபேசி|போன்|ఫోన్|మొబైల్|ಫೋನ್|ದೂರವಾಣಿ|ಮೊಬೈಲ್|ഫോൺ|മൊബൈൽ|ফোন|মোবাইল|ફોન|મોબાઇલ|ଫୋନ|ମୋବାଇଲ|ਫ\u0A3C?ੋਨ|ਮੋਬਾਈਲ/i;
const LENGTHS = [ // a mobile number linked to Aadhaar is a phone number
  [10, 'A phone number', PHONE],
  [12, 'An Aadhaar number', /aa?dha+r|आधार|ஆதார்|ఆధార్|ಆಧಾರ್|ആധാർ|আধার|આધાર|ଆଧାର|ਆਧਾਰ/i],
];
/** What is odd about a number that was heard, or nothing. People miscount their digits, and so does the microphone. */
export function wrongLength(label, value) {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 3 || /\p{L}/u.test(value)) return ''; // "No. of mobile phones: 2"
  const [length, name] = LENGTHS.find(([, , pattern]) => pattern.test(label.normalize('NFC'))) ?? [];
  const has = (length === 10 ? digits.replace(/^(?:91|0)(?=\d{10}$)/, '') : digits).length;
  return length && has !== length ? `${name} has ${length} digits. This has ${has}.` : '';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "14 August 2017" as 14082017 for eight squares, or 140817 for six. */
function dateDigits(text, cells) {
  const [, d, m, y] = text.trim().match(/^(\d{1,2})(?:st|nd|rd|th)?[\s/.,-]+([a-z]+|\d{1,2})[\s/.,-]+(\d{4})$/i) ?? [];
  const month = /\d/.test(m) ? Number(m) : MONTHS.indexOf(m?.slice(0, 3).toLowerCase()) + 1;
  if (!month || ![6, 8].includes(cells)) return null;
  return [...d.padStart(2, '0'), ...String(month).padStart(2, '0'), ...y.slice(cells === 6 ? 2 : 0)];
}
const ID_LABEL = /aadha|आधार|\bpan\b|passport|account|\ba\/c|ifsc|खाता|card|voter|licen[cs]e/i;
const PHONE_LABEL = /phone|mobile|contact|whatsapp|\btel|फ़?ोन|मोबाइल/i;
const LONG_NUMBER = /\p{Nd}(?:[\s.\-/]?\p{Nd}){8}/u; // nine digits or more, in any script
const ID_SHAPE = /\b(?:[a-z]{5}\d{4}[a-z]|[a-z]{1,3}\d{7})\b/i; // PAN, voter ID, passport
/** ID, bank and card numbers, which are left out of the copy an account keeps. When in doubt it is left out. */
export const isPrivate = ({ kind, label }, value) => kind === 'id' || ID_LABEL.test(label) || ID_SHAPE.test(value) || (LONG_NUMBER.test(value) && !PHONE_LABEL.test(label));

/** One letter for each small square, or null when there are more letters than squares. */
export function combLetters(text, cells) {
  const date = dateDigits(text, cells);
  if (date) return date;
  const letters = (s) => [...new Intl.Segmenter('hi', { granularity: 'grapheme' }).segment(s)].map((g) => g.segment);
  const whole = letters(text.trim());
  if (whole.length <= cells && !/\d[/\-.\s]\d/.test(text)) return whole;
  const packed = letters(text.replace(/[^\p{L}\p{M}\p{N}]/gu, ''));
  return packed.length <= cells ? packed : null;
}

/** The largest size, in one line or several, at which the text stays inside w by h. `measure(text, size)` gives a width. */
export function fit(measure, text, w, h, share = 0.65) {
  const wrap = (size) => {
    if (h < 56) return [text]; // about 8 mm: people squeeze one line in, they do not start a second
    const lines = [''];
    for (const word of text.split(/\s+/)) {
      const longer = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
      if (measure(longer, size) <= w || !lines.at(-1)) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return lines;
  };
  const most = Math.round(Math.min(h * share, 34));
  for (let size = most; size > 7; size--) {
    const lines = wrap(size);
    if (lines.length * size * LEADING <= Math.max(h, size * LEADING) && lines.every((l) => measure(l, size) <= w)) return { size, lines };
  }
  return { size: Math.max(5, Math.min(most, w / measure(text, 1))), lines: [text] }; // tiny, but nothing is ever cut off
}

/** `answers` maps a blank's number to { value, stage }. */
export function drawAnswers(context, blanks, answers) {
  context.save();
  context.textBaseline = 'middle';
  const font = (size) => `${size}px ${HAND}`;
  const measure = (text, size) => { context.font = font(size); return context.measureText(text).width; };
  for (const { n, x, y, w, h, type, cells, at } of blanks) {
    const { value, stage = 'ink' } = answers[n] ?? {};
    if (!value) continue;
    context.fillStyle = context.strokeStyle = COLOURS[stage];
    if (type === 'tick') {
      if (!isTicked(value)) continue;
      context.lineWidth = Math.max(2, h * 0.13);
      context.lineCap = context.lineJoin = 'round';
      context.beginPath();
      context.moveTo(x + w * 0.2, y + h * 0.55);
      context.lineTo(x + w * 0.42, y + h * 0.8);
      context.lineTo(x + w * 0.95, y + h * 0.05);
      context.stroke();
      continue;
    }
    const letters = type === 'comb' && combLetters(value, cells);
    if (letters) {
      context.textAlign = 'center';
      const wide = at ? x + w - at.at(-1) : w / cells; // the squares of a date have gaps between them
      context.font = font(Math.round(Math.min(h * 0.75, wide * 1.1)));
      letters.forEach((letter, i) => context.fillText(letter, (at?.[i] ?? x + wide * i) + wide / 2, y + h * 0.54));
      continue;
    }
    context.textAlign = 'left';
    const pad = type === 'line' ? 4 : Math.min(10, w * 0.04);
    const { size, lines } = fit(measure, value, w - 2 * pad, h, type === 'line' ? 0.9 : 0.65); // above a line there is room to spare
    context.font = font(size);
    const top = type === 'line' && lines.length === 1 ? y + h - size * 0.5 : y + (h - (lines.length - 1) * size * LEADING) / 2 + size * 0.06;
    lines.forEach((line, i) => context.fillText(line, x + pad, top + i * size * LEADING));
  }
  context.restore();
}
