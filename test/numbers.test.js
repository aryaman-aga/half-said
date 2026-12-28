import test from 'node:test';
import assert from 'node:assert/strict';
import { Numbers, digitsIn, lastRun, startsWithDigit } from '../server/numbers.js';

const mask = (text, open) => new Numbers().mask(text, open);

test('a phone number is hidden and can be put back', () => {
  const n = new Numbers();
  assert.equal(n.mask('mera number 98765 43210 hai'), 'mera number NUM1 hai');
  assert.equal(n.restore('Call NUM1 please'), 'Call 9876543210 please');
});

test('the same number keeps the same placeholder, a new one gets the next', () => {
  const n = new Numbers();
  n.mask('9876543210');
  assert.equal(n.mask('9876543210 aur 1234 5678 9012'), 'NUM1 aur NUM2');
});

test('numbers spoken as words are hidden too', () => {
  assert.equal(digitsIn('nau aath saat double paanch'), '98755');
  assert.equal(mask('आधार एक दो तीन चार पाँच छह सात आठ है'), 'आधार NUM1 है');
});

test('small numbers, dates and times are left alone', () => {
  for (const said of ['class 6', 'janm 12/03/2015 ko', '12 March 2015', 'subah 10:30 baje', 'room 4021', '12-3-2015', 'email kar do']) assert.equal(mask(said), said);
});

test('something shaped like a PAN is hidden', () => {
  const n = new Numbers();
  assert.equal(n.mask('PAN hai ABCDE1234F'), 'PAN hai NUM1');
  assert.equal(n.restore('NUM1'), 'ABCDE1234F');
  assert.equal(n.mask('PAN hai a b c p e 1234 f'), 'PAN hai NUM2');
  assert.equal(n.restore('NUM2'), 'ABCPE1234F');
  assert.equal(n.mask('April 2015 I was here'), 'April 2015 I was here');
});

test('money keeps its commas when put back', () => {
  const n = new Numbers();
  n.mask('loan ₹3,50,000 ka');
  assert.equal(n.restore('NUM1'), '3,50,000');
});

test('a number still being said is held back, a small one is not', () => {
  assert.equal(mask('mera aadhaar 1234 56', true), 'mera aadhaar');
  assert.equal(mask('mera aadhaar 123', true), 'mera aadhaar');
  assert.equal(mask('class 6', true), 'class 6');
  assert.equal(mask('mera aadhaar 1234 56 hai', true), 'mera aadhaar NUM1 hai');
});

test('a verb before a number is not part of it', () => {
  const n = new Numbers();
  assert.equal(n.mask('bhej do 98765 43210 par'), 'bhej do NUM1 par');
  assert.equal(n.restore('NUM1'), '9876543210');
});

test('a placeholder nobody made is left as it is', () => {
  assert.equal(new Numbers().restore('NUM7'), 'NUM7');
});

test('a number left hanging at a pause is noticed, so the next words can join it', () => {
  assert.equal(lastRun('mera aadhaar 1234'), '1234');
  assert.equal(lastRun('mera aadhaar 1234 hai'), '');
  assert.equal(lastRun('class 6'), '');
  assert.equal(lastRun('janm 12/03/2015'), '');
  assert.equal(startsWithDigit('5678 9012 hai'), true);
  assert.equal(startsWithDigit('paanch chhe'), true);
  assert.equal(startsWithDigit('aur 5678'), false);
});

test('a number said right after a PAN is hidden as well', () => {
  const n = new Numbers();
  assert.equal(n.mask('my pan is ABCPE1234F, 123456789012'), 'my pan is NUM1, NUM2');
  assert.equal(n.mask('ABCPE1234F 9876543210'), 'NUM1 NUM3');
  assert.equal(mask('num123456789012'), 'numNUM1', 'typing "num" is no way round it');
  assert.equal(mask('pan ABCPE1234'), 'pan NUM1', 'its last letter may come after a pause');
  assert.ok(!/1234/.test(mask('pan ABCPE1234', true)));
});

test('two numbers side by side stay two numbers', () => {
  const both = (said, masked, ...values) => {
    const n = new Numbers();
    assert.equal(n.mask(said), masked);
    values.forEach((value, i) => assert.equal(n.restore(`NUM${i + 1}`), value));
  };
  both('Ravi ko ek 50000 ka cheque', 'Ravi ko ek 50000 ka cheque');
  both('flat 42. 110001', 'flat 42. NUM1', '110001');
  both('flat 42 110001', 'flat 42 NUM1', '110001');
  both('class 6, 9876543210', 'class 6, NUM1', '9876543210');
  both('class 6. 98765 43210', 'class 6. NUM1', '9876543210');
  both('janm 12/05/2014, 9876543210', 'janm 12/05/2014, NUM1', '9876543210');
  both('110001, 98765 43210', 'NUM1, NUM2', '110001', '9876543210');
});

test('one number said in groups is still one number', () => {
  for (const said of ['98765, 43210', '987654. 3210', '98, 76, 54, 32, 10', '987 654 3210']) {
    const n = new Numbers();
    assert.equal(n.mask(said), 'NUM1', said);
    assert.equal(n.restore('NUM1'), '9876543210', said);
  }
  assert.ok(!/\d{3}/.test(mask('card 1234, 5678 9012 3456').replace(/NUM\d/g, '')));
});

test('digits said as words are hidden in every language the app listens to', () => {
  for (const said of ['ஒன்பது எட்டு ஏழு ஆறு ஐந்து நான்கு மூன்று இரண்டு ஒன்று பூஜ்ஜியம்', 'తొమ్మిది ఎనిమిది ఏడు ఆరు ఐదు నాలుగు మూడు రెండు ఒకటి సున్నా', 'ಒಂಬತ್ತು ಎಂಟು ಏಳು ಆರು ಐದು ನಾಲ್ಕು ಮೂರು ಎರಡು ಒಂದು ಸೊನ್ನೆ',
    'ഒമ്പത് എട്ട് ഏഴ് ആറ് അഞ്ച് നാല് മൂന്ന് രണ്ട് ഒന്ന് പൂജ്യം', 'নয় আট সাত ছয় পাঁচ চার তিন দুই এক শূন্য', 'નવ આઠ સાત છ પાંચ ચાર ત્રણ બે એક શૂન્ય', 'नऊ आठ सात सहा पाच चार तीन दोन एक शून्य',
    'ନଅ ଆଠ ସାତ ଛଅ ପାଞ୍ଚ ଚାରି ତିନି ଦୁଇ ଏକ ଶୂନ', 'ਨੌਂ ਅੱਠ ਸੱਤ ਛੇ ਪੰਜ ਚਾਰ ਤਿੰਨ ਦੋ ਇੱਕ ਸਿਫ਼ਰ']) {
    assert.equal(digitsIn(said), '9876543210', said);
    assert.equal(mask(said), 'NUM1', said);
    assert.equal(mask(said, true), '', 'held back while it is being said');
  }
});

test('a phone number with one digit too many is still one number', () => {
  for (const said of ['98765. 432101', '98765 432101', '987654 32101']) {
    const n = new Numbers();
    assert.equal(n.mask(said), 'NUM1', said);
    assert.equal(n.restore('NUM1').length, 11);
  }
});

test('a PIN code and the number after it stay two numbers', () => {
  for (const said of ['600001. 45000.', 'fees 45000 600001']) {
    const numbers = new Numbers();
    numbers.mask(said);
    assert.ok(digitsIn(numbers.restore('NUM1')).length <= 6, `${said} became ${numbers.restore('NUM1')}`);
  }
  const phone = new Numbers();
  assert.equal(phone.mask('98765. 432101.'), 'NUM1.');
});

test('"triple" hides a number in every language', () => {
  assert.equal(digitsIn('ஒன்பது எட்டு டிரிபிள் ஏழு ஆறு ஐந்து நான்கு மூன்று'), '9877765' + '43');
});
