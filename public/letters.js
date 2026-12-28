// The letters with blanks: every printed word, in English and in Hindi. A model only fills the blanks, it never writes the letter.
// `self` holds the lines for someone writing about themselves. A line whose blank is in `may` is left out when that stays empty.
export const LETTERS = {
  leave: {
    title: ['School leave', 'स्कूल से छुट्टी'],
    say: 'मेरा बेटा कल स्कूल नहीं आएगा, उसे बुखार है।',
    example: 'मेरा बेटा आरव कल स्कूल नहीं आएगा। Class five, नहीं, class six. उसको बुखार है। छुट्टी कल और परसों की चाहिए। Regards, Meera Sharma.',
    to: 'Class teacher',
    subject: 'Leave for {who}, class {class}',
    greeting: ['Dear Teacher,', 'टीचर जी,'],
    lines: [['Please give my {rel} {who}, class {class}, leave {days}, because {why}.', '{rel} {who}, कक्षा {class}, को {days} की छुट्टी दे दीजिए, क्योंकि {why}।']],
    self: [['I am {me}, class {class}. Please give me leave {days}, because {why}.', 'मैं {me}, कक्षा {class}, हूँ। मुझे {days} की छुट्टी दे दीजिए, क्योंकि {why}।']],
    close: ['Thank you.\n\nRegards,\n{me}', 'धन्यवाद। {me}'],
    may: [],
  },
  doctor: {
    title: ['Doctor’s report', 'डॉक्टर से रिपोर्ट'],
    say: 'मम्मी की blood report चाहिए, हम सोमवार को आए थे।',
    example: 'डॉक्टर वर्मा से मेरी मम्मी सुनीता शर्मा की X-ray, नहीं, blood report चाहिए। हम पिछले सोमवार को आए थे। Insurance के लिए चाहिए। Regards, Meera Sharma.',
    to: '{doc}',
    subject: 'Report for {who}',
    greeting: ['Dear {doc},', '{doc} जी,'],
    lines: [
      ['Please send the {what} report of my {rel} {who}.', 'कृपया {rel} {who} की {what} की रिपोर्ट भेज दीजिए।'],
      ['We came to you {when}.', 'हम आपके पास {when} आए थे।'],
      ['We need the report {why}.', 'रिपोर्ट {why} के लिए चाहिए।'],
    ],
    self: [
      ['Please send my {what} report.', 'कृपया मेरी {what} की रिपोर्ट भेज दीजिए।'],
      ['I came to you {when}.', 'मेरा आपके पास {when} आना हुआ था।'],
      ['I need the report {why}.', 'रिपोर्ट {why} के लिए चाहिए।'],
    ],
    close: ['Thank you.\n\nRegards,\n{me}', 'धन्यवाद। {me}'],
    may: ['when', 'why'],
  },
  birthday: {
    title: ['Birthday wish', 'जन्मदिन की बधाई'],
    say: 'राहुल को बोलना मैं आ नहीं पाऊँगी, पर gift भेज दिया है।',
    example: 'राहुल का जन्मदिन है। उसको बोलना मैं आ नहीं पाऊँगी, पर gift भेज दिया है। मेरा नाम मीरा है।',
    to: '{who}',
    subject: 'Happy birthday',
    greeting: ['Happy birthday, {who}!', 'जन्मदिन मुबारक हो, {who}!'],
    lines: [['{msg}.', '{msg}।'], ['I wish you a year full of happiness.', 'यह साल खुशियों से भरा रहे।']],
    close: ['Love,\n{me}', 'प्यार, {me}'],
    may: ['msg'],
  },
};

/** What an empty blank says, and the question asked aloud for it. */
export const BLANKS = {
  leave: {
    rel: { hint: ['son or daughter', 'बेटा या बेटी'], ask: ['Is it for your son or your daughter?', 'छुट्टी बेटे के लिए चाहिए या बेटी के लिए?'] },
    who: { hint: ['name', 'नाम'], ask: ['What is the name of the child?', 'बच्चे का नाम क्या है?'], isName: true },
    class: { hint: ['which', 'कौन सी'], ask: ['Which class?', 'कौन सी क्लास में?'] },
    days: { hint: ['which days', 'किस दिन'], ask: ['From which day to which day?', 'किस दिन से किस दिन तक छुट्टी चाहिए?'] },
    why: { hint: ['why', 'क्यों'], ask: ['What is the reason?', 'छुट्टी क्यों चाहिए?'] },
    me: { hint: ['your name', 'आपका नाम'], ask: ['What is your name?', 'आपका नाम क्या है?'], isName: true },
  },
  doctor: {
    doc: { hint: ['which doctor', 'कौन से डॉक्टर'], ask: ['Which doctor is it for?', 'कौन से डॉक्टर को भेजना है?'], isName: true },
    what: { hint: ['which', 'कौन सी'], ask: ['Which report do you need?', 'कौन सी रिपोर्ट चाहिए?'] },
    rel: { hint: ['mother or father', 'माँ या पिता'], ask: ['Whose report is it?', 'रिपोर्ट किसकी है?'] },
    who: { hint: ['name', 'नाम'], ask: ['What is the name of the patient?', 'मरीज़ का नाम क्या है?'], isName: true },
    when: { hint: ['which day', 'किस दिन'], ask: ['Which day did you go there?', 'आप वहाँ किस दिन गए थे?'] },
    why: { hint: ['what for', 'किस काम'], ask: ['What do you need the report for?', 'रिपोर्ट किस काम के लिए चाहिए?'] },
    me: { hint: ['your name', 'आपका नाम'], ask: ['What is your name?', 'आपका नाम क्या है?'], isName: true },
  },
  birthday: {
    who: { hint: ['whose birthday', 'किसका जन्मदिन'], ask: ['Whose birthday is it?', 'जन्मदिन किसका है?'], isName: true },
    msg: { hint: ['anything more, if you want', 'और कुछ कहना हो तो'], ask: ['What else would you like to say?', 'और क्या कहना है?'] },
    me: { hint: ['your name', 'आपका नाम'], ask: ['What is your name?', 'आपका नाम क्या है?'], isName: true },
  },
};

const NAMED = /\{(\w+)\}/g;
const namesIn = (text) => [...text.matchAll(NAMED)].map(([, name]) => name);

/** The lines to print, each in English and in Hindi. */
export function linesOf(type, { isSelf = false } = {}) {
  const { greeting, lines, self, close } = LETTERS[type];
  return [greeting, ...((isSelf && self) || lines), close];
}

/** The blanks of the letter, in the order they are read. Someone writing about themselves is not asked for a second name. */
export const blanksOf = (type, about) => [...new Set(linesOf(type, about).flatMap(([english]) => namesIn(english)))];
export const missing = (type, has, about) => blanksOf(type, about).filter((name) => !has(name));
export const headOf = (type, { isSelf = false } = {}) => ({ to: LETTERS[type].to, subject: isSelf ? LETTERS[type].subject.replace('{who}', '{me}') : LETTERS[type].subject });
/** What still has to be filled before it can go. */
export const needed = (type, has, about) => missing(type, has, about).filter((name) => !LETTERS[type].may.includes(name));

/** The finished letter in English, for the person's own mail or WhatsApp. */
export function writeOut(type, valueOf, about = {}) {
  const put = (text) => text.replace(NAMED, (_, name) => valueOf(name));
  const [greeting, ...lines] = linesOf(type, about);
  const close = lines.pop();
  const said = lines.map(([english]) => english).filter((line) => namesIn(line).every((name) => valueOf(name))).map(put);
  const { to, subject } = headOf(type, about);
  return { to: put(to), subject: put(subject), body: [put(greeting[0]), said.join(' ').replace(/([.!?])\.(?= |$)/g, '$1'), put(close[0])].join('\n\n') };
}
