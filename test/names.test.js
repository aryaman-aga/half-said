import test from 'node:test';
import assert from 'node:assert/strict';
import { asHeard, closing, inEnglish, isMyself, latin, namedSubject, soundsSame, speaking, withoutGreeting, withoutThisSide } from '../server/names.js';

const heard = (value, words, desk = { papers: {} }) => { const c = asHeard({ id: 'mail1', blank: 'to', value }, { desk, words }); return `${c.blank}=${c.value}`; };

test('Hindi letters become English ones, near enough to read', () => {
  for (const [hindi, english] of [['चौबे', 'chaube'], ['प्रिया', 'priya'], ['सिंह', 'singh'], ['ज़ोया', 'zoya'], ['वैष्णवी', 'vaishnavi'], ['संपत', 'sampat'], ['Ravi', 'Ravi']]) assert.equal(latin(hindi), english);
  assert.ok(soundsSame('रवि सर', 'Ravi sir'));
  assert.ok(!soundsSame('चौबे', 'Chauhan'));
});

test('a famous name in place of a rare one is put right, and good spellings are left alone', () => {
  assert.equal(heard('Chauhan sir', 'चौबे साहब को कि उनके बच्चे नहीं'), 'to=Chaube sir');
  assert.equal(heard('Gavaskar sir', 'गायकवाड़ साहब को email'), 'to=Gayakavad sir');
  assert.equal(heard('Prachi', 'प्रिया को email'), 'to=Priya');
  assert.equal(heard('चौबे साहब', 'चौबे साहब को email'), 'to=Chaube Sahab');
  for (const [name, words] of [['Pandey ji', 'पांडे जी को'], ['Singh sir', 'सिंह साहब को'], ['George', 'जॉर्ज को'], ['Michael', 'माइकल को'], ['Dr Verma', 'डॉक्टर वर्मा को'], ['Laxmi', 'लक्ष्मी को'], ['Ravi sir', 'रवि सर कोई ईमेल कर दो'], ['Mr Mehta', 'Email Mr Mehta that']]) assert.equal(heard(name, words), `to=${name}`);
  assert.equal(heard('Chaubey sir', 'चंदन को बता देना', { papers: { mail1: { blanks: { to: { value: 'Chaubey sir' } } } } }), 'to=Chaubey sir');
});

test('the person speaking is not the person written to', () => {
  for (const words of ['मैं राहुल', 'मैं राहुल बोल रहा हूँ।', 'main Rahul bol raha hoon', 'This is Rahul speaking', 'आपका राहुल']) assert.equal(heard('Rahul', words), 'me=Rahul', words);
  for (const words of ['मैं राहुल को email', 'मैं राहुल सर को email', 'राहुल को']) assert.equal(heard('Rahul', words), 'to=Rahul', words);
});

test('a name in the closing is never who the email is for', () => {
  assert.equal(heard('Aryaman', 'Thank you. Lovingly regards, Aryaman.'), 'me=Aryaman');
});

test('a closing names the writer, and an ordinary sentence is not one', () => {
  assert.deepEqual(closing('Your Jaju Aryan.'), { said: '', me: 'Jaju Aryan' });
  assert.deepEqual(closing('Happy Birthday बेटा। Yours sincerely, Rahul'), { said: 'Happy Birthday बेटा।', me: 'Rahul' });
  assert.deepEqual(closing('Thank you. Lovingly regards, Aryaman.'), { said: 'Thank you.', me: 'Aryaman' });
  for (const words of ['Best regards, Aryaman', 'With warm regards Aryaman.', 'Thanks and regards, Aryaman', 'Yours lovingly, Aryaman', 'Sincerely, Aryaman']) assert.deepEqual(closing(words), { said: '', me: 'Aryaman' }, words);
  assert.deepEqual(closing('Thank you. Regards, Aryaman. No wait, on the 11th.'), { said: 'Thank you. No wait, on the 11th.', me: 'Aryaman' });
  for (const words of ['Give my regards to Priya', 'Thank you, Ravi sir.', 'Your form is ready.', 'आपका form मिल गया', 'Send it from Monday', 'I have your Aadhaar']) assert.deepEqual(closing(words), { said: words, me: undefined });
});

test('a closing that says "my name is" names the writer too', () => {
  for (const words of ['Please regards, मेरा नाम Aryaman, thank you.', 'Regards, my name is Aryaman. Thank you.', 'regards मेरा नाम आर्यमन है।', 'मेरा नाम Aryaman है।', 'mera naam Aryaman', 'My name is Aryaman, thanks.']) {
    assert.equal(closing(words).me, 'Aryaman', words);
    assert.match(closing(words).said, /^(?:Thank you\.)?$/, words);
  }
  assert.deepEqual(closing('Card discount है क्या? Regards, Aryaman Thank you.'), { said: 'Card discount है क्या?', me: 'Aryaman' });
  for (const words of ['मेरा नाम list में नहीं है', 'मेरा नाम गलत लिखा है।', 'My name is spelled wrong.', 'mera naam nahi aaya', 'My name is Aryaman and I am in class 9.']) assert.deepEqual(closing(words), { said: words, me: undefined }, words);
});

test('"me" is nobody to write to', () => {
  for (const name of ['Main', 'main', 'me', 'Mujhe', 'मेरे को', 'मैं', 'Myself']) assert.equal(isMyself(name), true, name);
  for (const name of ['Rahul', 'Meena ji', 'Mera Kapoor', 'Mehul']) assert.equal(isMyself(name), false, name);
});

test('who is speaking is heard in the same breath as the email', () => {
  assert.equal(speaking('main Rahul bol raha hoon, Ravi sir ko email kar do'), 'Rahul');
  assert.equal(speaking('हेलो, मैं राहुल शर्मा बोल रही हूँ। रवि सर को email कर दो'), 'Rahul Sharma');
  assert.equal(speaking('This is Rahul, email Ravi sir that I am late'), 'Rahul');
  assert.equal(speaking('Hi, I am Rahul. Email Ravi sir'), 'Rahul');
  assert.equal(speaking('हेलो, मेरा नाम Rahul Sharma है और Ravi sir को email करो'), 'Rahul Sharma');
  for (const words of ['main sach bol raha hoon', 'मैं झूठ नहीं बोल रहा हूँ', 'main Ravi ko bol raha hoon ki aa jao', 'main Hindi mein bol raha hoon', 'Ravi sir ko email karo ki main Rahul bol raha hoon', 'I am late.', 'This is urgent, email Ravi', 'main kal nahi aaunga']) assert.equal(speaking(words), undefined, words);
});

test('a greeting said out loud is left to the letter, which has its own', () => {
  const cases = [
    ['newspaper नहीं आ रहा है। Hi Rahul, हरमन दिस साइड।', 'Rahul', 'newspaper नहीं आ रहा है। हरमन दिस साइड।'],
    ['Dear Mrs. Sharma, we have your claim.', 'Doctor Mrs. Sharma', 'we have your claim.'],
    ['हाय राहुल, कल मत आना।', 'Rahul', 'कल मत आना।'],
    ['Hello Ravi sir main kal nahi aaunga', 'Ravi sir', 'main kal nahi aaunga'],
    ['Hello sir, main kal nahi aaunga', 'Ravi sir', 'main kal nahi aaunga'],
    ['Hello. Kal chhutti hai.', 'Ravi sir', 'Hello. Kal chhutti hai.'], // nobody was greeted
    ['Hi Rahul, Rahul ki mummy aayi thi.', 'Rahul', 'Rahul ki mummy aayi thi.'],
    ['Hello Rahul ko bhi bolna.', 'Rahul', 'Hello Rahul ko bhi bolna.'], // about him, not to him
    ['Hi Meena, kal aana.', 'Rahul', 'Hi Meena, kal aana.'], // someone else
    ['Priya ne kaha hi Rahul theek hai', 'Rahul', 'Priya ne kaha hi Rahul theek hai'], // "hi" is also a Hindi word
  ];
  for (const [said, to, left] of cases) assert.equal(withoutGreeting(said, to), left);
  assert.equal(withoutGreeting('Hi Rahul, kal aana.'), 'Hi Rahul, kal aana.');
});

test('a short subject said as a sentence of its own is the subject, and not part of the message', () => {
  for (const [words, subject, rest] of [
    ['Subject is a quick update. Hi Devi, how are you doing?', 'a quick update', 'Hi Devi, how are you doing?'],
    ['Email Devi. The subject of the email is the newspaper. It did not come.', 'the newspaper', 'Email Devi. It did not come.'],
    ['सब्जेक्ट है छुट्टी। मैं कल नहीं आऊँगी।', 'छुट्टी', 'मैं कल नहीं आऊँगी।'],
    ['email ka subject hai school fees.', 'school fees', ''],
  ]) assert.deepEqual(namedSubject(words), { subject, rest }, words);
  for (const words of ['Subject hai ki paise bhej de.', 'Maths is a hard subject. Is he fine?', 'His favourite subject is maths.', 'Subject is a quick']) assert.equal(namedSubject(words).subject, undefined, words);
});

test('"Aryaman this side", heard well or badly, is not something to tell the reader', () => {
  for (const words of ['I am on this side.', 'Aryaman this side.', 'Harman is on this side.', "I'm this side."]) assert.equal(withoutThisSide(`How are you? ${words} Let us meet.`), 'How are you? Let us meet.', words);
  for (const words of ['Come this side.', 'The gate is on this side.', 'Please sit on this side.', 'I am on this side of the road.']) assert.equal(withoutThisSide(words), words);
});

test('"Thanks, Arman" signs an email to someone else, and thanks Arman in an email to him', () => {
  assert.deepEqual(closing('Just ping me. Thanks, Arman.', 'Devi'), { said: 'Just ping me.', me: 'Arman' });
  for (const [words, to] of [['Just ping me. Thanks, Devi.', 'Devi'], ['Come at 5. Thank you, Ravi sir.', 'रवि सर'], ['Just ping me. Thanks, Arman.'], ['Thanks, Arman sent it.', 'Devi'], ['Come at 5. Thanks, Bye.', 'Devi']]) assert.deepEqual(closing(words, to), { said: words, me: undefined }, words);
});

test('common Tamil names come out as people spell them', () => {
  for (const [name, written] of [['சுரேஷ்', 'Suresh'], ['சரண்யா', 'Saranya'], ['சந்தோஷ்', 'Santosh'], ['அருண் குமார்', 'Arun Kumar'], ['பச்சை', 'Pachchai'], ['அஞ்சலி', 'Anchali']]) assert.equal(inEnglish(name), written);
  assert.equal(inEnglish('সন্তোষ'), 'Santosh');
});
