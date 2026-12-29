// How names sound, in Hindi letters and in English ones. Pure functions, no network.
export const plain = (s) => s.normalize('NFC').toLowerCase().replace(/[\s.,!?।]+/g, ' ').trim();

const LETTERS = Object.fromEntries('क:k ख:kh ग:g घ:gh ङ:n च:ch छ:chh ज:j झ:jh ञ:n ट:t ठ:th ड:d ढ:dh ण:n त:t थ:th द:d ध:dh न:n प:p फ:ph ब:b भ:bh म:m य:y र:r ल:l ळ:l व:v श:sh ष:sh स:s ह:h'.split(' ').map((pair) => pair.split(':')));
Object.assign(LETTERS, { 'ऩ': 'n', 'ऱ': 'r', 'ऴ': 'l' }); // Tamil and Malayalam
const CHILLU = { 'ൺ': 'ण्', 'ൻ': 'न्', 'ർ': 'र्', 'ൽ': 'ल्', 'ൾ': 'ळ्', 'ৎ': 'त्', 'ੰ': 'ं', 'ੱ': '' };
const VOWELS = Object.fromEntries('अ:a आ:a इ:i ई:i उ:u ऊ:u ऋ:ri ए:e ऐ:ai ओ:o औ:au ऑ:o ऍ:a ऎ:e ऒ:o'.split(' ').map((pair) => pair.split(':')));
const SIGNS = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'a', 'ॆ': 'e', 'ॊ': 'o', '्': '' };

/** Hindi letters in English ones, near enough to compare or to correct a name by: चौबे gives chaube. The other Indian scripts keep
 *  the same letters in the same order, so they are read as if they were Hindi ones. */
export function latin(text) {
  const hindi = text.normalize('NFD').replace(/(?<![சஞ]்)ச(?!்ச)/g, 'ஸ') // Tamil has one letter for s and ch: Suresh, not Churesh
    .replace(/[\u0980-\u0d7f]/g, (c) => CHILLU[c] ?? String.fromCharCode(0x900 + (c.charCodeAt(0) & 0x7f))).replace(/[\u0946\u0947]\u093e/g, '\u094b'); // NFD splits their "o" into e and a
  const letters = [...hindi.replace(/ज्ञ/g, 'ग्य')];
  let out = '';
  letters.forEach((letter, i) => {
    if (LETTERS[letter]) {
      const dotted = letters[i + 1] === '\u093C';
      const next = letters[i + (dotted ? 2 : 1)];
      out += dotted && letter === 'ज' ? 'z' : dotted && letter === 'फ' ? 'f' : LETTERS[letter];
      if (SIGNS[next] === undefined && /[\p{L}\u0901\u0902]/u.test(next ?? '')) out += 'a'; // the "a" no sign is written for, silent at the end
    } else if (letter === '\u0902' || letter === '\u0901') out += letters[i + 1] === 'ह' ? 'ng' : /[पफबभम]/.test(letters[i + 1] ?? '') ? 'm' : 'n';
    else if (!'\u093C\u0903'.includes(letter)) out += VOWELS[letter] ?? SIGNS[letter] ?? letter;
  });
  return out;
}

/** What is left of a name once spelling choices are taken out: Arav and Aarav both give "arv". */
export const sound = (s) => plain(latin(s)).normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/ph/g, 'f').replace(/w/g, 'v').replace(/q|c(?!h)/g, 'k').replace(/x/g, 'ks').replace(/[zg]/g, 'j').replace(/(?<=[^aeiou\s])h/g, '')
  .replace(/(?<=[a-z])[aeiouy]+/g, '').replace(/(.)\1+/g, '$1');
export const soundsSame = (a, b) => /\p{L}/u.test(a) && a.replace(/\P{Nd}/gu, '') === b.replace(/\P{Nd}/gu, '') && sound(a) === sound(b);

/** Two spellings no ear would take for one name, such as Chauhan for चौबे. One changed consonant is let go, because English names are written many ways. */
export function isOtherName(written, heard) {
  let [a, b] = [written, heard].map((name) => sound(name).replace(/^[aeiouy]/, 'a'));
  if (a[0] !== b[0]) return true;
  while (a && a[0] === b[0]) [a, b] = [a.slice(1), b.slice(1)];
  while (a && a.at(-1) === b.at(-1)) [a, b] = [a.slice(0, -1), b.slice(0, -1)];
  return a.length !== b.length || a.length > 1 || (a === 'v' && b === 'b');
}

export const TITLE = /^(?:mr|mrs|ms|miss|dr|doctor|prof|professor|shri|smt|sir|madam|डॉक्टर|डॉ|मिस्टर|मिसेज|मिस|प्रोफेसर|श्री|श्रीमती)\.?$/i;
export const RESPECT = '(?:sir|madam|ma\'?am|sahab|saab|ji|bhai|didi|uncle|aunty|सर|साहब|साब|मैम|मैडम|जी|भाई|दीदी|अंकल|आंटी)';
export const RESPECTFUL = new RegExp(`^${RESPECT}$`, 'i');
const TO_SOMEONE = new RegExp(`([\\u0900-\\u0963]+)(?:\\s+${RESPECT})?\\s+(?:को|ko)(?=[\\s.,।]|$)`, 'giu');
const I_AM = /^(?:मैं|मै|main|mai|mein|i'?m|am|is)$/i; // "is" as in "this is"
/** The real model once took "mere ko ek email likhni hai" for an email to Main. */
export const isMyself = (name) => /^(?:me|i|main|mai|mein|mujhe|mer[aei]|myself|मैं|मै|मुझे|मेर[ाेी])(?:\s+(?:ko|को))?$/i.test(name.trim());
/** "Usko dhool se allergy hai" was once read as an email to Usko. */
export const isPronoun = (name) => /^(?:usk[aeio]|isk[aeio]|use|ise|usse|isse|unk[aeio]|ink[aeio]|unhe|unse|him|her|them|उस(?:को|की|का|के|से|े)|इस(?:को|की|का|के|से|े)|उन(?:को|की|का|के|से|हें))$/i.test(name.trim());
const AFTER_OTHERS = /^(?:को|से|का|की|के|ने|ko|se|ka|ki|ke|ne)$/i;
const SIGN_OFF = /(?:^|[.!?।]\s*)(?:yours?|योर|from|(?:(?:with|warm|best|kind|lovingly|thanks and) )*regards|sincerely|with love|love|aapk[aei]|tumhar[aei]|आपक[ाीे]|तुम्हार[ाीे])[\s,]+(?:[^\s.!?।]+\s*){1,4}[.!।]?$/iu;

const REGARDS = '(?:[Yy]ours?|(?:(?:[Ww]ith|[Ww]arm|[Bb]est|[Kk]ind|[Ll]ovingly|[Pp]lease|[Tt]hanks and) )*[Rr]egards|[Ss]incerely|[Ww]ith love|[Ll]ove|[Ff]rom)(?: (?:sincerely|truly|faithfully|lovingly))?[\\s,]+';
const MY_NAME = '(?:मेरा नाम|[Mm]era naam|[Mm]y name is)\\s+';
const CAPITALS = '(?:(?!Thank)[A-Z][^\\s.,!?।]*\\s*){1,3}';
const THANKS = '(?:(?:है|hai)\\s*)?(?:,?\\s*[Tt]hank(?:s|\\s+you)\\s*)?';
const SENTENCE = '(?:^|(?<=[.!?।])\\s*)';
const SIGNED = [
  `${SENTENCE}${REGARDS}(?:${MY_NAME})?(${CAPITALS})${THANKS}(?:[.!।]?$|[.!।]\\s+)`,
  `${SENTENCE}${REGARDS}${MY_NAME}([\\u0900-\\u0963]+\\s*?)\\s*${THANKS}(?:[.!।]?$|[.!।]\\s+)`,
  `${SENTENCE}${MY_NAME}(${CAPITALS})${THANKS}[.!।]?$`, // with no "regards", only as the last thing they say
].map((pattern) => new RegExp(pattern));

const THANKED = /(?:^|(?<=[.!?।])\s*)[Tt]hank(?:s| you)(?: a lot| so much)?[\s,]+((?!Thank|Bye|Regards|And|Again|For|So|I\b)[A-Z][^\s.,!?।]*(?:\s[A-Z][^\s.,!?।]*)?)[.!।]?$/;
/** "Your Jaju Aryan." closes a letter. It names the writer, and is not something to tell the reader. Saaras writes names with a capital.
 *  Talk may go on after it, theirs or the room's. "Thanks, Arman" does the same, unless the letter is `to` Arman. */
export function closing(words, to) {
  const thanked = to ? THANKED.exec(words.trim()) : null;
  const isReader = thanked && thanked[1].split(' ').some((part) => to.split(' ').some((name) => soundsSame(part, name)));
  const [end, me] = SIGNED.map((pattern) => pattern.exec(words.trim())).find(Boolean) ?? (isReader ? null : thanked) ?? [];
  return { said: end ? words.trim().replace(end, ' ').trim() : words.trim(), me: me && (HINDI.test(me) ? inEnglish(me.trim()) : me.trim()) };
}

const MAIL = '(?:e-?mail|mail|letter|ईमेल|मेल|लेटर)';
const NAME = '(?!(?:that|saying|and|दैट)\\s)[^\\s.,।]+';
const ASKING = [ // English is also written as the microphone first spells it, "आई वॉन्ट टू राइट अ ईमेल टू रवि सर दैट"
  `(?<want>(?:(?:i|we|आई|वी)\\s+(?:want|need|वॉन्ट|वांट|वॉंट|नीड)\\s+(?:to|टू)|(?:i|we)(?:'d|\\s+would)\\s+like\\s+to)\\s+)?(?:(?:(?:can|could)\\s+you|please|प्लीज)\\s+)*(?:write|send|राइट|सेंड|सेन्ड)\\s+(?:an?|अ|ए|एन|अन)\\s+${MAIL}`
    + `(?:\\s+(?:to|टू)\\s+(?<who>${NAME}(?:\\s+${NAME}){0,3}))?(?:\\s+(?:(?:and\\s+say|saying)(?:\\s+that)?|that|दैट)(?=\\s)|\\s*(?:[.।]|$))`,
  `(?:(?:yeh?|ये|यह)\\s+)?(?<want>(?:mujhe|मुझे)\\s+)?(?:(?<who>(?:\\S+\\s+){1,3}?)(?:ko|को)\\s+)?(?:(?:ek|एक)\\s+)?${MAIL}\\s+`
    + '(?:(?:लिखनी|लिखना|भेजनी|भेजना|करनी|करना|likhn[ai]|bhejn[ai]|karn[ai])\\s+(?:है|hai)|(?:कर|लिख|भेज|kar|likh|bhej)\\s+(?:दो|देना|दीजिए|do|dena|dijiye))(?:\\s+(?:ki|कि|की)(?=\\s)|\\s*(?:[.।]|$)|(?=\\s+(?:i|आई)\\s))',
].map((ask) => new RegExp(`^(?:(?:hello|hi|ok|okay|हेलो|हैलो|ओके)[\\s,.।]+)?${ask}\\s*`, 'iu'));

/** What the email should say, without the words that only ask for it: "I want to write an email to Ravi sir that".
 *  An email to someone else is part of the message: "send an email to the client". */
export function withoutAsking(about, to = '') {
  let rest = about;
  for (let i = 0; i < 2; i++) { // people ask once in Hindi and again in English
    for (const pattern of ASKING) {
      const { 0: ask = '', groups: { want, who } = {} } = pattern.exec(rest) ?? {};
      const isTheirs = !who || plain(who) === plain(to) || who.trim().split(/\s+/).some((word) => !RESPECTFUL.test(word) && to.split(/\s+/).some((part) => soundsSame(word, part)));
      if (isTheirs || (want && /^\p{Lu}/u.test(who))) rest = rest.slice(ask.length); // or it was for Ravi first, then "no wait, Priya"
    }
  }
  return rest;
}

const GREETING = /(^|[.!?।]\s*)(?:hi|hello|hey|dear|namaste|namaskar|हाय|हेलो|हैलो|डियर|नमस्ते|नमस्कार|प्रिय)\s+((?:[^\s,।!?]+[\s,।!?]*){1,5})/giu;
/** "Hi Rahul," said in the middle made the real model take what follows for a second letter and stop: 7 of 9 were cut short, 0 of 9 without it. */
export function withoutGreeting(about, to = '') {
  const names = to.split(/\s+/).filter(Boolean);
  return about.replace(GREETING, (all, start, rest) => {
    const words = rest.match(/[^\s,।!?]+[\s,।!?]*/g);
    let n = 0;
    for (let isOver = false; n < words.length && !isOver; n++) {
      const word = words[n].replace(/[\s,।!?]+$/, '');
      if (!TITLE.test(word) && !names.some((name) => soundsSame(word.replace(/\.$/, ''), name))) break;
      isOver = /[,।!?]\s*$/.test(words[n]) || (word.endsWith('.') && !TITLE.test(word));
    }
    return !n || AFTER_OTHERS.test(words[n]?.trim() ?? '') && !/[,।!?]\s*$/.test(words[n - 1]) ? all : start + words.slice(n).join('');
  });
}

const NAMED_SUBJECT = /(^|[.!?।]\s+)(?:(?:and|aur|और|my|the)\s+)*(?:(?:mere\s+|मेरे\s+)?(?:e-?mail|mail|ईमेल|मेल)\s+(?:ka|का)\s+)?(?:subject|सब्जेक्ट|विषय)(?:\s+line)?(?:\s+(?:of|for)\s+(?:the|this|my)\s+(?:e-?mail|mail))?\s+(?:is|इज|hai|है)[\s,:]+(?!(?:ki|कि|की|that)\s)([^.!?।]+)(?:[.!?।]+(?:\s+|$))/iu;
/** "Subject is a quick update." is the subject. A long one, or "subject hai ki...", is part of what they want said, see `withSubject`. */
export function namedSubject(words) {
  const [all, start, subject] = NAMED_SUBJECT.exec(words) ?? [];
  if (!all || subject.trim().split(/\s+/).length > 8) return { rest: words };
  return { subject: subject.trim(), rest: words.replace(all, start).trim() };
}

const THIS_SIDE = /(^|[.!?।]\s+)(?:(?:i am|i'm|it's|this is)(?:\s+on)?|(?:(?:i am|i'm|it's|this is)\s+)?(?!(?:come|sit|stand|look|keep|put|turn|move|go|stay|park|please|the|my|your|our|his|her|their|it|he|she|they|we|you|that|everyone)\s)[^\s.!?,।]+(?:\s+[^\s.!?,।]+)?(?:\s+is(?:\s+on)?)?)\s+this side(?:[.!?।]+(?:\s+|$)|$)/giu;
/** "Aryaman this side" says who is speaking. The microphone made it "I am on this side", and the letter told the reader so. */
export const withoutThisSide = (about) => about.replace(THIS_SIDE, '$1').trim();

const HINDI = /[\u0900-\u097f]/;
export const inEnglish = (name) => latin(name).replace(/(?<!\S)[a-z]/g, (letter) => letter.toUpperCase());

const NAMING_ME = [
  /^(?:\S+[,\s]+)?(?:मैं|मै|main|mai|mein)\s+((?:(?!(?:को|से|में|पर|नहीं|सच|झूठ|ko|se|mein|par|nahi|nahin|sach|jhooth?)\s)[^\s.,!?।]+\s+){1,3})(?:बोल|bol)\s+(?:रह|rah)/iu,
  /^(?:\w+[,\s]+)?(?:[Tt]his is|I am|I'm)\s+((?:[A-Z][^\s.,!?]*\s*){1,3})(?:[.,]|speaking|here)/,
  new RegExp(`^(?:\\S+[,\\s]+)?${MY_NAME}(${CAPITALS})(?:है|hai|and|और|aur|[.,।]|$)`),
];
/** "Main Rahul bol raha hoon, Ravi sir ko email kar do": the real model skips the first half when it comes in the same breath. */
export function speaking(words) {
  const name = NAMING_ME.map((pattern) => pattern.exec(words.trim())?.[1]).find(Boolean);
  return name && inEnglish(name.trim());
}

/** The change a name on the "To" line really stands for. The real model takes "main Rahul bol raha hoon" for a letter to Rahul,
 *  and writes a famous name in place of a rare one. */
export function asHeard(change, { desk, words }) {
  if (change.blank === 'to' && HINDI.test(change.value)) change = { ...change, value: inEnglish(change.value) };
  if (change.blank !== 'to' || Object.values(desk.papers).some(({ blanks }) => blanks.to?.value === change.value)) return change;
  const parts = change.value.split(/\s+/);
  const at = Math.max(0, parts.findIndex((part) => !TITLE.test(part)));
  const said = words.split(/[\s,.!?।]+/).filter(Boolean);
  const signed = SIGN_OFF.exec(words)?.[0].split(/[\s,.!?।]+/) ?? [];
  const isMe = said.some((word, i) => I_AM.test(said[i - 1] ?? '') && !AFTER_OTHERS.test(said[i + 1] ?? '') && !RESPECTFUL.test(said[i + 1] ?? '') && soundsSame(word, parts[at]))
    || signed.some((word) => soundsSame(word, parts[at]));
  if (isMe) return { ...change, blank: 'me' };
  if (said.some((word) => !isOtherName(parts[at], word))) return change;
  const heard = [...words.matchAll(TO_SOMEONE)].map(([, word]) => inEnglish(word)).filter((word) => sound(word)[0] === sound(parts[at])[0]);
  if (new Set(heard).size !== 1) return change;
  return { ...change, value: parts.with(at, heard[0]).join(' ') };
}
