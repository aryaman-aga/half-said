import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFile, calendarLink, gmailLink, mailLink, noteText, onePagePdf, splitDraft, whatsAppLink, withGaps, withNames, withSignOff } from '../public/handover.js';
import { combLetters, drawAnswers, fit, isTicked } from '../public/ink.js';

test('the mail link carries the address, subject and body whole, in any script', () => {
  const link = mailLink({ to: 'priya+school@example.com', subject: 'Fees & form?', body: 'नमस्ते,\nSee you = soon' });
  assert.ok(link.startsWith('mailto:priya%2Bschool@example.com?subject='));
  const query = new URLSearchParams(link.split('?')[1]);
  assert.equal(query.get('subject'), 'Fees & form?');
  assert.equal(query.get('body'), 'नमस्ते,\r\nSee you = soon');
  assert.ok(!link.includes('+school'), 'a bare plus turns into a space in some mail apps');
});

test('the Gmail link carries the same letter, and leaves out a text too long for Gmail to open', () => {
  const letter = { to: 'priya+school@example.com', subject: 'Fees & form?', body: 'नमस्ते,\nSee you = soon' };
  const { origin, searchParams: q } = new URL(gmailLink(letter));
  assert.equal(origin, 'https://mail.google.com');
  assert.deepEqual([q.get('view'), q.get('to'), q.get('su'), q.get('body')], ['cm', letter.to, letter.subject, letter.body]);
  assert.ok(!gmailLink(letter).includes('+'), 'a bare plus turns into a space');
  const long = new URL(gmailLink({ ...letter, body: 'क'.repeat(1000) })); // 9 characters of link for each Hindi letter
  assert.deepEqual([long.searchParams.get('to'), long.searchParams.has('body')], [letter.to, false]);
});

test('an address cannot smuggle in more recipients or headers', () => {
  const link = mailLink({ to: 'a@b.com?bcc=evil@x.com&', subject: '', body: '' });
  assert.equal(link.split('?').length, 2);
  assert.ok(!/[?&]bcc=/.test(link));
});

test('a day without a time is an all-day entry, ending the next day', () => {
  const q = new URL(calendarLink({ what: 'Picnic', when: '2026-12-31' })).searchParams;
  assert.equal(q.get('dates'), '20261231/20270101');
  assert.equal(q.get('text'), 'Picnic');
});

test('a timed entry lasts an hour, even across midnight', () => {
  const q = new URL(calendarLink({ what: 'Call', when: '2026-12-31', time: '23:30', place: 'Home & office' })).searchParams;
  assert.equal(q.get('dates'), '20261231T233000/20270101T003000');
  assert.equal(q.get('location'), 'Home & office');
});

test('the calendar file escapes text, and folds long lines without breaking a letter', () => {
  const file = calendarFile({ what: 'Lunch; Priya, Ravi\nBEGIN:VEVENT', when: '2026-12-25', time: '13:00', place: 'स्कूल का मैदान '.repeat(8) }, new Date('2026-12-24T10:00:00Z'));
  assert.match(file, /^BEGIN:VCALENDAR\r\n/);
  assert.match(file, /SUMMARY:Lunch\\; Priya\\, Ravi\\nBEGIN:VEVENT\r\n/);
  assert.match(file, /DTSTART:20261225T130000\r\n/);
  const size = new TextEncoder();
  assert.ok(file.split('\r\n').every((l) => size.encode(l).length <= 75));
  assert.ok(file.replace(/\r\n /g, '').includes('स्कूल का मैदान '.repeat(8).trim()));
});

test('the PDF is one A4 page whose index points at the right places', () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 1, 2, 3]);
  const pdf = Buffer.from(onePagePdf(jpeg, 1400, 1980));
  const text = pdf.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4') && text.endsWith('%%EOF\n'));
  assert.match(text, /\/Width 1400 \/Height 1980/);
  const at = Number(text.match(/startxref\n(\d+)/)[1]);
  assert.equal(text.slice(at, at + 4), 'xref');
  [...text.slice(at).matchAll(/^(\d{10}) 00000 n/gm)].forEach(([, offset], i) => assert.ok(text.slice(Number(offset)).startsWith(`${i + 1} 0 obj`), `object ${i + 1}`));
  assert.ok(pdf.includes(Buffer.from(jpeg)));
});

test('the draft splits into subject and body while it is still arriving', () => {
  assert.deepEqual(splitDraft('Subj'), { subject: '', body: '' });
  assert.deepEqual(splitDraft('Subject: School fe'), { subject: 'School fe', body: '' });
  assert.deepEqual(splitDraft('Subject: School fees\n\nDear {name},\n\nHello'), { subject: 'School fees', body: 'Dear {name},\n\nHello' });
  assert.deepEqual(splitDraft('**Subject:** Fees\n\nDear {name}'), { subject: 'Fees', body: 'Dear {name}' });
  assert.deepEqual(splitDraft('Dear {name},\nno subject line came'), { subject: '', body: 'Dear {name},\nno subject line came' });
});

test('names go into their gaps, and an unknown one stays easy to see', () => {
  assert.equal(withNames('Dear {name},\n{me}', { name: 'Priya $& ma\'am', me: 'Asha' }), "Dear Priya $& ma'am,\nAsha");
  assert.equal(withNames('Dear {name},\n{me}', { name: '', me: '' }), 'Dear [name],\n[your name]');
});

const measure = (text, size) => text.length * size * 0.5;

test('an answer shrinks to its box, and wraps where the box is tall', () => {
  assert.deepEqual(fit(measure, 'Asha', 300, 40), { size: 26, lines: ['Asha'] });
  const long = fit(measure, 'Rakesh Kumar Sharma', 120, 40);
  assert.ok(long.size < 26 && measure(long.lines.join(''), long.size) <= 121);
  const tall = fit(measure, 'Flat 12, Shanti Apartments, MG Road, Pune', 260, 120);
  assert.ok(tall.lines.length > 1);
  assert.ok(tall.lines.every((l) => measure(l, tall.size) <= 260));
  assert.equal(tall.lines.join(' '), 'Flat 12, Shanti Apartments, MG Road, Pune');
  assert.ok(tall.lines.length * tall.size * 1.25 <= 120);
});

test('letters go one to a square, and an answer too long for the squares is never cut', () => {
  assert.deepEqual(combLetters('12/03/2015', 8), [...'12032015']);
  assert.equal(combLetters('14 August 2017', 8).join(''), '14082017');
  assert.equal(combLetters('4/3/2015', 8).join(''), '04032015');
  assert.equal(combLetters('14 August 2017', 6).join(''), '140817');
  assert.deepEqual(combLetters('ASHA RAO', 12), [...'ASHA RAO']);
  assert.equal(combLetters('98765432101', 10), null);
  assert.equal(combLetters('रवि', 5).length, 2, 'a Hindi letter keeps its vowel sign');
});

test('a date goes into its squares, also when there are gaps between them', () => {
  const put = [];
  const context = { save() {}, restore() {}, measureText: () => ({ width: 5 }), fillText: (letter, x) => put.push([letter, x]) };
  const at = [100, 120, 160, 180, 220, 240, 260, 280]; // DD - MM - YYYY
  drawAnswers(context, [{ n: 1, x: 100, y: 0, w: 200, h: 20, type: 'comb', cells: 8, at }], { 1: { value: '5 March 1998' } });
  assert.deepEqual(put, [...'05031998'].map((digit, i) => [digit, at[i] + 10]));
});

test('a tick is anything but a no', () => {
  assert.deepEqual(['yes', 'haan', '✓', 'no', 'nahi', 'नहीं', ''].map(isTicked), [true, true, true, false, false, false, false]);
});

test('an edited email keeps its gaps, so a new recipient still changes the greeting', () => {
  const names = { name: 'Priya', me: 'Asha' };
  assert.equal(withGaps('Dear Priya,\nPriya is my friend.\nAsha', names), 'Dear {name},\nPriya is my friend.\n{me}');
  assert.equal(withGaps('Dear [name],\n[your name]', { name: '', me: '' }), 'Dear {name},\n{me}');
  assert.equal(withGaps('Hello there', names), 'Hello there');
});

test('a list leaves as plain lines anyone can read, and a note as sentences', () => {
  assert.equal(noteText({ title: 'Groceries', as: 'list', lines: ['3 litre milk', 'atta & eggs'] }), 'Groceries\n- 3 litre milk\n- atta & eggs');
  assert.equal(noteText({ title: '', as: 'note', lines: ['One.', 'Two.'] }), 'One.\nTwo.');
  assert.equal(new URL(whatsAppLink('a & b\n- दूध')).searchParams.get('text'), 'a & b\n- दूध');
});

test('a saved sign-off takes the place of the one the letter came with', () => {
  const mine = 'Dhanyavaad,\nMeera';
  assert.equal(withSignOff('Hello {name},\n\nI am late.\n\nRegards,\n{me}', mine), 'Hello {name},\n\nI am late.\n\nDhanyavaad,\nMeera');
  assert.equal(withSignOff('नमस्ते {name},\n\nगेट बंद है।\n\nधन्यवाद,\n{me}\n', mine), 'नमस्ते {name},\n\nगेट बंद है।\n\nDhanyavaad,\nMeera');
  assert.equal(withSignOff('I am late.\n\n{me}', mine), 'I am late.\n\nDhanyavaad,\nMeera', 'a sentence is never taken for a sign-off');
  assert.equal(withSignOff('Hello {name},\n\nI am', mine), 'Hello {name},\n\nI am', 'nothing changes while the letter is still arriving');
  assert.equal(withSignOff('Hi\n\nRegards,\n{me}', ''), 'Hi\n\nRegards,\n{me}');
  assert.equal(withSignOff('Hi\n\nRegards,\n{me}', '$& $1'), 'Hi\n\n$& $1');
});
