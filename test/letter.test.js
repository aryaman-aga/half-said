import test from 'node:test';
import assert from 'node:assert/strict';
import { datesIn, dueOf, parseLetter } from '../server/letter.js';

test('dates are read the ways Indian letters print them', () => {
  assert.deepEqual(datesIn('by 8 January 2027'), ['2027-01-08']);
  assert.deepEqual(datesIn('08/01/2027 or 8th Jan, 2027'), ['2027-01-08']);
  assert.deepEqual(datesIn('January 8, 2027 and 09-02-2027'), ['2027-01-08', '2027-02-09']);
  assert.deepEqual(datesIn('31/02/2027, 98765 43210, claim 26/40817'), []);
});

test('the last day comes from the letter, or not at all', () => {
  assert.equal(dueOf({ deadline: 'Please send them by 8 January 2027.' }), '2027-01-08');
  assert.equal(dueOf({ deadline: 'Reply within 15 days from the date of this letter.', written: '21 December 2026' }), '2027-01-05');
  assert.equal(dueOf({ deadline: 'Reply within 15 (fifteen) days from the date of this letter.', written: '21/12/2026' }), '2027-01-05');
  assert.equal(dueOf({ deadline: 'Reply within 15 days of receiving this letter.', written: '21 December 2026' }), undefined);
  assert.equal(dueOf({ deadline: 'Reply within 7 working days from the date of this letter.', written: '21 December 2026' }), undefined);
  assert.equal(dueOf({ deadline: 'Between 4 January 2027 and 8 January 2027.' }), undefined, 'two dates: we cannot tell which');
});

test('a number, address or date the print does not have is dropped', () => {
  const text = 'Tarang Health Cover\nClaim no. THC/26/40817\nSend it by 8 January 2027.\nclaims@taranghealth.example';
  const read = (lines) => parseLetter(lines.join('\n'), text);
  assert.deepEqual(read(['from | Tarang Health Cover', 'reference | THC/26/40817', 'email | claims@taranghealth.example', 'deadline | Send it by 8 January 2027.']),
    { from: 'Tarang Health Cover', reference: 'THC/26/40817', email: 'claims@taranghealth.example', deadline: 'Send it by 8 January 2027.', due: '2027-01-08' });
  assert.deepEqual(read(['from | Tarang Health Cover', 'reference | THC/26/40871', 'deadline | Send it by 18 January 2027.', 'nonsense | x', 'wants | none']), { from: 'Tarang Health Cover' });
});
