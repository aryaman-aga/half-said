import test from 'node:test';
import assert from 'node:assert/strict';
import { mayRemember, merged, ownBlanks } from '../public/details.js';

const form = (...fields) => fields.map(([label, kind], i) => ({ n: i + 1, label, kind }));

test('on a school form, only the phone and the address are the parent\'s own', () => {
  assert.deepEqual(ownBlanks(form(
    ['Name of student', 'name'], ["Father's name", 'name'], ["Mother's name", 'name'], ['Emergency contact name', 'name'], ['Emergency contact phone', 'number'],
    ['Parent phone', 'number'], ['Email address', 'text'], ['School address', 'text'], ['Address', 'text'],
  )), { phone: 6, address: 9 });
});

test('a name is theirs only when the form plainly asks for it', () => {
  for (const label of ['Name', 'Full name', 'Your name', "Applicant's name", 'Name of the applicant', 'Name of parent/guardian', 'Name (in block letters)', 'नाम', 'आवेदक का नाम', 'பெயர்', 'పేరు']) assert.deepEqual(ownBlanks(form([label, 'name'])), { name: 1 }, label);
  for (const label of ['Name of school', 'Student name', 'Child’s full name', "Father's name", 'Nominee name', 'पिता का नाम', 'First name', 'தாயின் பெயர்', '']) assert.deepEqual(ownBlanks(form([label, 'name'])), {}, label);
});

test('phone and address are found in every language the app speaks', () => {
  for (const label of ['Mobile no.', 'Contact number', 'WhatsApp number', 'Phone / फ़ोन', 'फ़ोन नंबर', 'मोबाइल नंबर', 'தொலைபேசி எண்', 'ఫోన్ నంబర్', 'ಫೋನ್ ನಂಬರ್', 'ഫോൺ നമ്പർ', 'ফোন নম্বর', 'ફોન નંબર', 'ଫୋନ୍ ନମ୍ବର', 'ਫ਼ੋਨ ਨੰਬਰ']) assert.deepEqual(ownBlanks(form([label, 'number'])), { phone: 1 }, label);
  for (const label of ['Residential address', 'Permanent address', 'Address / पता', 'पता', 'पत्ता', 'முகவரி', 'చిరునామా', 'ವಿಳಾಸ', 'വിലാസം', 'ঠিকানা', 'સરનામું', 'ଠିକଣା', 'ਪਤਾ']) assert.deepEqual(ownBlanks(form([label, 'text'])), { address: 1 }, label);
});

test('an identity number, someone else\'s phone and a workplace are never theirs', () => {
  for (const [label, kind] of [['Phone linked to Aadhaar', 'id'], ["Mother's mobile", 'number'], ['Student phone', 'number'], ['Office phone', 'number'], ['Guarantor mobile', 'number'], ['Alternate contact number', 'number'], ['Office address', 'text'], ['Referee address', 'text'], ['ईमेल पता', 'text'], ['Address tick', 'tick'], ['पिता का फ़ोन', 'number'], ['தந்தையின் தொலைபேசி எண்', 'number'], ['অফিসের ঠিকানা', 'text']]) assert.deepEqual(ownBlanks(form([label, kind])), {}, label);
});

test('of two address lines only the first is used', () => {
  assert.deepEqual(ownBlanks(form(['Address', 'text'], ['Address', 'text'])), { address: 1 });
});

test('an Aadhaar, card or account number in the wrong blank is not remembered', () => {
  for (const phone of ['98450 12345', '9845012345', '+91 98450-12345', '080 2345 6789']) assert.ok(mayRemember('phone', phone), phone);
  for (const phone of ['1234 5678 9012', '9123 4567 8901', '4111111111111111', '98450', 'A/c 9845012345']) assert.ok(!mayRemember('phone', phone), phone);
  assert.ok(mayRemember('address', '14 Lake Road, Bengaluru 560034'));
  for (const address of ['A/c 123456', 'आधार 1234', '1234 5678 9012']) assert.ok(!mayRemember('address', address), address);
  assert.ok(mayRemember('name', 'Asha Verma'));
});

test('one person\'s phone is never kept under another person\'s name', () => {
  const asha = { name: 'Asha', phone: '9845012345', address: '14 Lake Road' };
  assert.deepEqual(merged(asha, { name: 'Ravi' }), { name: 'Ravi' });
  assert.deepEqual(merged(asha, { phone: '9000000001' }), { ...asha, phone: '9000000001' });
  assert.deepEqual(merged(asha, { name: 'Asha', address: '2 Hill Street' }), { ...asha, address: '2 Hill Street' });
  assert.deepEqual(merged({}, { phone: '9000000001' }), { phone: '9000000001' });
});
