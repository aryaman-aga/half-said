import test from 'node:test';
import assert from 'node:assert/strict';
import { asHeard, closing, latin, soundsSame } from '../server/names.js';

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

test('a closing names the writer, and an ordinary sentence is not one', () => {
  assert.deepEqual(closing('Your Jaju Aryan.'), { said: '', me: 'Jaju Aryan' });
  assert.deepEqual(closing('Happy Birthday बेटा। Yours sincerely, Rahul'), { said: 'Happy Birthday बेटा।', me: 'Rahul' });
  for (const words of ['Your form is ready.', 'आपका form मिल गया', 'Send it from Monday', 'I have your Aadhaar']) assert.deepEqual(closing(words), { said: words, me: undefined });
});
