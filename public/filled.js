// A letter with blanks, on screen: the English that goes out, and under each line the Hindi, so they know what they are sending.
import { desk, isLocked, isTyped, make, stageOf, type, valueOf, wasOf } from './desk.js';
import { BLANKS, headOf, LETTERS, linesOf, needed, writeOut } from './letters.js';

const PHRASES = ['days', 'when', 'why', 'msg']; // reworded as they grow, so nothing is crossed out
const kindOf = (id) => desk.papers[id].type;
const about = (id) => ({ isSelf: valueOf(id, 'rel') === 'self' });
const inside = (id, name) => (valueOf(id, name) || (name === 'me' && !isTyped(id, name) ? desk.me : '')).trim();

export const isEmpty = (id) => !Object.keys(desk.papers[id].blanks).length && !desk.typed[id];
export const leftIn = (id) => needed(kindOf(id), (name) => inside(id, name), about(id));
export const goesByMail = (id) => kindOf(id) === 'leave'; // a school reads email, and the others are people on WhatsApp
export const exampleOf = (id) => LETTERS[kindOf(id)].example;
export const filledLetter = (id) => writeOut(kindOf(id), (name) => inside(id, name), about(id));

const isUnchecked = (id, name) => Boolean(BLANKS[kindOf(id)][name].isName && !isTyped(id, name) && valueOf(id, name));

/** What to do next, in Hindi and in English. */
export function noteOf(id) {
  const left = leftIn(id).length;
  if (left) return left === 1 ? ['एक जगह बाकी है।', 'One blank is left.'] : [`${left} जगह बाकी हैं।`, `${left} blanks are left.`];
  const isDoubted = Object.keys(BLANKS[kindOf(id)]).some((name) => isUnchecked(id, name));
  return ['हिंदी वाली लाइनें पढ़ लीजिए। सही हो तो भेज दीजिए।', isDoubted ? 'Check the spelling of names in red.' : 'Read it once, then send it.'];
}

export const inBoth = ([hindi, english]) => [make('span', { lang: 'hi', textContent: hindi }), ' ', make('span', { textContent: english })];

/** Printed words with a blank in each gap. Only the English ones can be typed in, because that is what goes out. */
function print(id, text, language) {
  return text.replace(/\n+/g, ' ').split(/(\{\w+\})/).filter(Boolean).flatMap((part) => {
    const name = part.match(/^\{(\w+)\}$/)?.[1];
    if (!name) return part;
    const blank = make('span', { className: 'blank-in' });
    blank.dataset[language] = name;
    if (language !== 'type') return blank;
    blank.role = 'textbox';
    blank.ariaLabel = BLANKS[kindOf(id)][name].hint[0];
    return PHRASES.includes(name) ? blank : [make('s', { hidden: true }), blank];
  });
}

export function prepareFilled(card, id) {
  const [english, hindi] = LETTERS[kindOf(id)].title;
  card.classList.add(kindOf(id));
  card.querySelector('h2').append(...inBoth([hindi, english]));
  card.addEventListener('input', ({ target }) => {
    const text = target.textContent.replace(/\s+/g, ' ');
    if (!text.trim()) target.replaceChildren(); // browsers leave a line break behind
    type(id, target.dataset.type, text);
  });
  card.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || !e.target.dataset.type) return;
    e.preventDefault();
    e.target.blur();
  });
}

function printAll(card, id) {
  const { may } = LETTERS[kindOf(id)];
  const { to, subject } = headOf(kindOf(id), about(id));
  card.querySelector('.to').replaceChildren(...print(id, to, 'show'));
  card.querySelector('.subject').replaceChildren(...print(id, subject, 'show'));
  card.querySelector('.lines-in').replaceChildren(...linesOf(kindOf(id), about(id)).map(([english, hindi]) => {
    const line = make('div', { className: 'both' }, make('p', {}, ...print(id, english, 'type')), make('p', { lang: 'hi' }, ...print(id, hindi, 'hindi')));
    line.dataset.may = may.find((name) => english.includes(`{${name}}`)) ?? '';
    if (line.dataset.may) ['You can leave this out.', 'यह छोड़ भी सकते हैं।'].forEach((textContent, i) => line.children[i].append(' ', make('span', { className: 'small may', textContent })));
    return line;
  }));
}

export function paintFilled(card, id) {
  const isSelf = String(about(id).isSelf);
  if (card.dataset.self !== isSelf) { card.dataset.self = isSelf; printAll(card, id); }
  const blanks = BLANKS[kindOf(id)];
  const next = isEmpty(id) || isLocked(id) ? undefined : [desk.asked, ...leftIn(id)].find((name) => blanks[name] && !inside(id, name));
  for (const blank of card.querySelectorAll('.blank-in')) {
    const { type: typed, show, hindi } = blank.dataset;
    const name = typed ?? show ?? hindi;
    const value = (hindi && !isTyped(id, name) && desk.papers[id].blanks[name]?.hi) || inside(id, name);
    if (document.activeElement !== blank && blank.textContent !== value) blank.textContent = value;
    blank.dataset.hint = blanks[name].hint[hindi ? 1 : 0];
    blank.dataset.stage = stageOf(id, name) ?? 'ink';
    blank.toggleAttribute('data-next', name === next);
    blank.toggleAttribute('data-check', !isLocked(id) && isUnchecked(id, name));
    if (!typed) continue;
    const mode = isLocked(id) ? 'false' : 'plaintext-only';
    if (blank.contentEditable !== mode) try { blank.contentEditable = mode; } catch { blank.contentEditable = 'true'; } // an older browser
    const old = blank.previousElementSibling;
    if (old?.tagName !== 'S') continue;
    old.textContent = blank.dataset.stage === 'ink' ? '' : wasOf(id, name) ?? ''; // crossed out while they talk, and a clean letter after
    old.hidden = !old.textContent;
  }
  for (const line of card.querySelectorAll('.both')) {
    const isOut = Boolean(line.dataset.may) && !inside(id, line.dataset.may);
    line.toggleAttribute('data-out', isOut);
    line.hidden = isOut && isLocked(id); // it does not go along
  }
  if (card.dataset.next === `${next}`) return;
  card.dataset.next = `${next}`;
  if (next && !card.contains(document.activeElement)) card.querySelector('[data-type][data-next]')?.scrollIntoView({ block: 'nearest' });
}
