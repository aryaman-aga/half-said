// What may count as an answer, in every language the app listens to. Pure functions, no network.
import { sound } from './names.js';

const anyOf = (words) => new RegExp(words.trim().split(/\s+/).join('|'), 'iu');
/** Whole words only: "PAN" is not in "company". \b knows no Indian letters. */
const wordOf = (words) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${words.trim().split(/\s+/).join('|')})(?![\\p{L}\\p{M}])`, 'iu');

const ID = anyOf(`aa?dha+r passport voter licen[cs]e आधार पासपोर्ट ஆதார் பாஸ்போர்ட் ఆధార్ పాస్‌?పోర్ట్ ಆಧಾರ್ ಪಾಸ್‌?ಪೋರ್ಟ್ ആധാർ പാസ്‌?പോർട്ട് আধার পাসপোর্ট
  આધાર પાસપોર્ટ ଆଧାର ପାସପୋର୍ଟ ਆਧਾਰ ਪਾਸਪੋਰਟ ला[इय]स[ेै]?[ंन] वोटर லைசென்ஸ் உரிமம் வாக்காளர் లైసెన్స్ ఓటరు ಲೈಸೆನ್ಸ್ ಪರವಾನಗಿ ಮತದಾರ ലൈസൻസ് വോട്ടർ লাইসেন্স ভোটার લા[ઇય]સન્સ વોટર ଲାଇସେନ୍ସ ଭୋଟର ਲਾਇਸ[ੈੰ] ਵੋਟਰ`);
const ACCOUNT = wordOf(`pan account a/c card पैन पॅन खाता खाते अकाउंट कार्ड பான் கணக்கு அக்கவுண்ட் கார்டு పాన్ ఖాతా అకౌంట్ కార్డు ಪಾನ್ ಖಾತೆ ಖಾತೆಯ ಅಕೌಂಟ್ ಕಾರ್ಡ್ പാൻ അക്കൗണ്ട് കാർഡ്
  প্যান অ্যাকাউন্ট একাউন্ট কার্ড પાન ખાતું ખાતા એકાઉન્ટ કાર્ડ ପାନ ଖାତା ଆକାଉଣ୍ଟ କାର୍ଡ ਪੈਨ ਖਾਤਾ ਖਾਤੇ ਅਕਾਊਂਟ ਕਾਰਡ`);
/** Whether the words, or a blank's label, speak of an identity, bank or card number. */
export const namesId = (words) => ID.test(words) || ACCOUNT.test(words);

const FATHER = `father papa pita \\bdad abbu पापा पिता वडिल वडील बाबा அப்பா தந்தை నాన్న తండ్రి ಅಪ್ಪ ತಂದೆ അച്ഛ പിതാ বাবা পিতা પપ્પા પિતા ବାପା ପିତା ਪਾਪਾ ਪਿਤਾ ਡੈਡੀ`;
const MOTHER = `mother mummy mata \\bmaa?\\b \\bmom ammi मम्मी माता माँ मां आई அம்மா தாய் అమ్మ తల్లి ಅಮ್ಮ ತಾಯಿ അമ്മ മാതാ মা মাতা મમ્મી માતા ମା ਮੰਮੀ ਮਾਤਾ ਮਾਂ`;
const PARENTS = [anyOf(FATHER), anyOf(MOTHER)];
/** A father's or mother's name blank, when nobody has spoken of that parent. */
export const isUnspoken = (label, words) => PARENTS.some((parent) => parent.test(label) && !parent.test(words));
export const isParent = (label) => PARENTS.some((parent) => parent.test(label));

const REQUEST = anyOf(`मेल மெயில் மின்னஞ்சல் మెయిల్ ಮೇಲ್ മെയിൽ മെയില് মেল মেইল મેલ મેઇલ મેઈલ ମେଲ ମେଲ୍ ਮੇਲ मैसेज मेसेज மெசேஜ் మెసేజ్ ಮೆಸೇಜ್ മെസേജ് মেসেজ মেসেজ મેસેજ ମେସେଜ ਮੈਸੇਜ
  व्हाट्सएप வாட்ஸ் வாட்சப் भेज पाठव அனுப்ப அனுப்பு పంప ಕಳುಹಿಸ ಕಳಿಸ അയ[യക]്?ക পাঠা મોકલ ପଠା ਭੇਜ
  लिख लिह सांग(?!ली) எழுது சொல்ல సొల్ల చెప్ప రాయండి రాయాలి రాయవ రాసి ಹೇಳ ಬರೆ പറയ എഴുത বলে বলো বলু লিখ লেখ(?!া) કહે કહો લખ(?![મન]) କୁହ ଲେଖ(?!ା) ਦੱਸ ਕਹਿ ਲਿਖ
  पुछ विचारा कळव தெரிவி கேளு கேட்க அறிவி తెలియజే అడగ అడుగ ತಿಳಿಸ ಕೇಳಿ അറിയിക്ക ചോദിക്ക জানাও জানান জানাবে জানিয়ে জিজ্ঞ જણાવ પૂછ ଜଣାନ୍ତୁ ଜଣାଇ ଜଣାଅ ପଚାର ਘੱਲ ਪੁੱਛ`);
const DAY = '(?:\\d|jan(?:uary)?|feb(?:ruary)?|march|april|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|(?:sun|mon|tues|wednes|thurs|fri|satur|birth)day|tarikh|tareekh|जनवरी|फ़?रवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|अक्टूबर|नवंबर|दिसंबर|(?:सोम|मंगल|बुध|गुरु|शुक्र|शनि|रवि)वार|तारीख|दिन)'; // "5 March ko" is when, "Priya ko" is who
const REQUEST_IN_ENGLISH_LETTERS = new RegExp(`\\b(?:e-?)?mail|\\b(?:message|whats ?app|send|forward|tell|ask|inform|write|say|dear)\\b|\\blet (?!me\\b|us\\b)|(?:^|[.,!?।]\\s*|\\b(?:it|this|that|form|letter)\\s+)(?:to|for)\\b|(?<!${DAY}\\s)\\bko\\b|\\b(?:(?:bhej|likh|p(?:u|oo?)c?chh?|un ?se|un ?ko)\\w{0,4}|(?:bata|bol|kah|keh)(?:o|na|do|dena|de|di|ke|iye|iyega|dijiye|ye|yein)?)\\b|(?<!${DAY})(?:^|\\s)को(?![\\p{L}\\p{M}])|(?:^|\\s)(?:बता|बोल|कह(?!ीं|ा[ँं])|पूछ|उनसे|उनको|उन्हें)`, 'iu');
const OWN_ADDRESS = /(?:मेरा|मेरी|\bmera|\bmeri|\bmy)\s+(?:e-?|ई-?)?(?:mail|मेल)(?:s|\s+(?:id|address|आई-?डी|[एऐ]ड्रेस|पता))?|(?:\be-?|ई-?)?(?:mail|मेल)\s+(?:id|address|आई-?डी|[एऐ]ड्रेस|पता)/giu;
/** With a form on the desk, a name alone is an answer. "Ajith", half heard, once started an email to Aj. So is "mera email amit@example.com hai". */
export const asksForMail = (words) => { const rest = words.replace(OWN_ADDRESS, ' '); return REQUEST.test(rest) || REQUEST_IN_ENGLISH_LETTERS.test(rest); };

const NO = wordOf(`nahi nahin nhi no not sorry instead wait ruko नहीं नही रुको नाही இல்லை இல்ல కాదు లేదు ಅಲ್ಲ ಇಲ್ಲ അല്ല ഇല്ല না ના ਨਹੀਂ ਨਾ ନା ନାହିଁ`);
/** "No, Priya ma'am" moves an email that is already there. It starts none. */
export const saysNo = (words) => NO.test(words);

const GENERIC = wordOf(`number no num nambar of the my is a ka ki ke hai mera नंबर संख्या क्रमांक का की के है मेरा எண் నంబర్ సంఖ్య ಸಂಖ್ಯೆ ನಂಬರ್ നമ്പർ নং নম্বর সংখ্যা નંબર ସଂଖ୍ୟା ନମ୍ବର ਨੰਬਰ`);
/** A blank for a school class on an English form. */
export const isClass = ({ kind, label = '', letters }) => ['text', 'number'].includes(kind) && letters === 'Latin' && /\b(?:class|std|standard|grade)\b/i.test(label) && !/teacher|school|vehicle|licen[cs]e/i.test(label);
const LEVEL = /^(?:(?:1[0-2]|[1-9])(?:st|nd|rd|th)?[a-z]?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|[lu]?kg|nursery|play(?:group|school)?|prep|pre|primary|montessori|puc|iti|diploma|degree|b\.?(?:a|sc|com|tech|ed)|m\.?(?:a|sc|com|tech|ed)|sleeper|ac|chair|general|economy|business)$/i;
const CLASS_WORD = /^(?:class|std|standard|grade|section|sec|division|div|year|group|school|junior|senior|plus|and|[a-z])$/i;
const ITS_OWN_WORD = anyOf(`कक्षा इयत्ता வகுப்பு తరగతి ತರಗತಿ ക്ലാസ് শ্রেণি ক্লাস ધોરણ ଶ୍ରେଣୀ ਜਮਾਤ`);
/** Saaras once heard "ten C" as the town of Thenkasi. An English word they really said, as in "7 Rose", may stand beside the number. */
export function looksLikeClass(value, words) {
  const parts = tokens(value.replace(/(?<=\b\p{L})\.(?=\p{L}\b)/gu, '')).map(({ word }) => word);
  const said = tokens(words).map(({ word }) => word.toLowerCase());
  return ITS_OWN_WORD.test(value) || (parts.some((part) => LEVEL.test(part)) && parts.every((part) => LEVEL.test(part) || CLASS_WORD.test(part) || (/^[a-z]+$/i.test(part) && said.includes(part.toLowerCase()))));
}

const LATER = wordOf(`later skip baad बाद नंतर பிறகு அப்புறம் தெரியாது తర్వాత తెలీదు తెలియదు ಆಮೇಲೆ ನಂತರ ಗೊತ್ತಿಲ್ಲ പിന്നെ അറിയില്ല পরে જાણતા પછી ପରେ ਬਾਅਦ`);
/** "Later", or nothing but "no". */
export const isPassed = (words) => LATER.test(words) || tokens(words).every(({ word }) => NO.test(word));

/** Whether they named this very blank: "Samagra ID 1234". A word such as "number", or whose it is, names none. */
export const namesBlank = (label, words) => tokens(label).some(({ word }) => word.length > 1 && !GENERIC.test(word) && !isParent(word) && tokens(words).some((said) => isSame(word, said.word)));

const ADDRESS = wordOf(`address पता पत्ता एड्रेस अड्रेस முகவரி அட்ரஸ் చిరునామా అడ్రస్ ವಿಳಾಸ ಅಡ್ರೆಸ್ വിലാസം അഡ്രസ് ঠিকানা સરનામું એડ્રેસ ଠିକଣା ਪਤਾ ਐਡਰੈੱਸ`);
/** Whether they spoke of this blank, so that an answer can be meant for it while another one is asked for. */
export const speaksOf = (label, words) => (isParent(label) ? !isUnspoken(label, words) : namesBlank(label, words) || (ADDRESS.test(label) && ADDRESS.test(words)));

const RELATION = wordOf(`${FATHER} ${MOTHER} father's mother's name naam नाम नाव பெயர் పేరు ಹೆಸರು പേര് নাম નામ ନାମ ਨਾਮ ਨਾਂ`);
/** "Papa ka naam", before the name itself has come. The real model writes it down as the name. */
export const isOnlyRelation = (value) => !/\d/.test(value) && value.split(/[\s.,]+/).filter(Boolean).every((word) => RELATION.test(word) || GENERIC.test(word));

/** "22 Park Street" is where someone lives. The real model puts it in the next empty name. */
export const isAddress = (value) => /^\d{1,4}[\s,/-]+\p{L}/u.test(value);

const HUM = /^(?:h*m{2,}|hm+|u+[hm]+|a+h+|e+[hr]+m*|o+h+|(?:ह्|हु|हू|उ|ऊ|ह)?(?:म्)+म?|ह[ूु]?म्म?)$/;
/** "Hmm" is no answer. The real model made it the address, and once a father's name. */
export const isNoise = (words) => tokens(words).every(({ word }) => word !== 'ഉമ്മ' && HUM.test(hindiLetters(word.normalize('NFC').toLowerCase())));

/** Every Indian script keeps its letters in the same order, so one of them stands for all. */
const hindiLetters = (word) => word.replace(/[\u0980-\u0d7f]/g, (c) => String.fromCharCode(0x900 + (c.charCodeAt(0) & 0x7f))).replace(/[\u200c\u200d]/g, '');

const tokens = (text) => [...text.matchAll(/[\p{L}\p{M}\p{N}\u200c\u200d]+/gu)].map(({ 0: word, index }) => ({ word, end: index + word.length }));
const isSame = (a, b) => {
  const [x, y] = [a, b].map((word) => sound(word) || word.toLowerCase());
  return x === y || (Math.min(x.length, y.length) > 2 && (x.startsWith(y) || y.startsWith(x)) && Math.abs(x.length - y.length) < 2); // "அவசர" comes back as "அவசரத்"
};

const LAST_WORD = wordOf(`hai kya what is है क्या काय आहे என்ன ఏమిటి ఏంటి ಏನು എന്താണ് എന്ത് কী কি কত શું છે କଣ କ’ଣ ਕੀ ਹੈ`);
const HAS_CHOICE = wordOf(`or ya या किंवा அல்லது లేదా ಅಥವಾ അല്ലെങ്കിൽ বা অথবা કે અથવા କିମ୍ବା ਜਾਂ`);

/** The words without the question the app has just asked aloud. The microphone hears it, and Saaras writes it down letter for letter.
 *  Only the whole of it goes: "Pita ka naam Rakesh hai" repeats most of "Pita ka naam kya hai?" and is the answer.
 *  `open` means more words are coming, so the start of the question waits. `isChoice` means its last words can be the answer. */
export function withoutQuestion(words, question, { open = false, isChoice = false } = {}) {
  const [said, asked] = [tokens(words), tokens(question)];
  if (!said.length || !asked.length) return words;
  let same = 0; // words of the question found, in order
  let last = 0; // words of theirs that covers
  for (let at = 0, next = 0; at < said.length && at === last; at++) {
    const found = asked.findIndex(({ word }, i) => i === next && isSame(word, said[at].word));
    if (found < 0) continue;
    next = found + 1;
    last = at + 1;
    same++;
  }
  if (same === asked.length) return words.slice(said[last - 1].end).replace(/^[^\p{L}\p{N}]+/u, '');
  if (open && said.length < asked.length && said.every(({ word }, i) => isSame(word, asked[i].word) || (i === said.length - 1 && asked[i].word.startsWith(word)))) return '';
  const isEnd = !isChoice && !HAS_CHOICE.test(question) && (said.length > 1 || LAST_WORD.test(words)) && said.length < asked.length && said.every(({ word }, i) => isSame(word, asked[asked.length - said.length + i].word));
  return isEnd ? '' : words;
}
