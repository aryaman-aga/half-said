import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, goOn, describe, emptyDesk, leftOut, mark, parseLine, setForm, skipped, dayOf, ticksIn } from '../server/desk.js';

const read = (base, ...lines) => apply(base, lines.map(parseLine).filter(Boolean));
const value = (desk, id, blank) => desk.papers[id]?.blanks[blank]?.value;
const FIELDS = [{ n: 1, label: 'Name', kind: 'name' }, { n: 2, label: 'Class', kind: 'text' }, { n: 3, label: 'Signature', kind: 'sign' }];

test('lines from the model become changes, anything else is ignored', () => {
  assert.deepEqual(parseLine("mail1.to = Priya ma'am"), { id: 'mail1', blank: 'to', value: "Priya ma'am" });
  assert.deepEqual(parseLine('- form.12=Aarav = Sharma'), { id: 'form', blank: '12', value: 'Aarav = Sharma' });
  assert.deepEqual(parseLine('drop event2'), { drop: 'event2' });
  assert.deepEqual(parseLine("Father's name [form.3]=Rakesh"), { id: 'form', blank: '3', value: 'Rakesh' });
  for (const bad of ['', 'none', 'Sure! Here are the changes:', 'mail1.to=', 'mail1.send=now', 'robot1.to=x', 'form.name=x']) assert.equal(parseLine(bad), null, bad);
});

test('a new paper appears with the blanks that were said', () => {
  const desk = read(emptyDesk(), 'mail1.to=Ravi', 'event1.what=Picnic', 'event1.when=2026-12-25');
  assert.equal(desk.papers.mail1.kind, 'mail');
  assert.equal(value(desk, 'mail1', 'to'), 'Ravi');
  assert.equal(value(desk, 'event1', 'when'), '2026-12-25');
});

test('Ravi then Priya, read twice from the same start, is one email', () => {
  const base = emptyDesk();
  const first = mark(base, read(base, 'mail1.to=Ravi'));
  const second = mark(first, read(base, 'mail1.to=Priya'));
  assert.deepEqual(Object.keys(second.papers), ['mail1']);
  assert.equal(value(second, 'mail1', 'to'), 'Priya');
  assert.equal(second.papers.mail1.blanks.to.was, 'Ravi');
});

test('something no longer meant before a pause goes away, ink does not', () => {
  const inked = mark(emptyDesk(), read(emptyDesk(), 'mail1.to=Ravi'), true);
  const next = mark(inked, read(inked, 'event1.what=Picnic'));
  assert.equal(value(next, 'mail1', 'to'), 'Ravi');
  assert.equal(value(mark(next, read(inked)), 'event1', 'what'), undefined);
});

test('dropping needs an explicit line, and sets the paper aside', () => {
  const base = read(emptyDesk(), 'mail1.to=Ravi');
  assert.equal(read(base, 'drop mail1').papers.mail1.dropped, true);
  assert.equal(read(base, 'drop mail1', 'mail1.to=Priya').papers.mail1.dropped, undefined);
  assert.deepEqual(read(base, 'drop mail9').papers, base.papers);
});

test('typing by hand and approved papers always win', () => {
  const base = read(emptyDesk(), 'mail1.to=Ravi', 'event1.what=Picnic');
  base.papers.mail1.hand = ['to'];
  base.papers.event1.locked = true;
  const next = read(base, 'mail1.to=Priya', 'mail1.about=fees', 'event1.what=Party', 'drop event1');
  assert.equal(value(next, 'mail1', 'to'), 'Ravi');
  assert.equal(value(next, 'mail1', 'about'), 'fees');
  assert.equal(value(next, 'event1', 'what'), 'Picnic');
  assert.equal(next.papers.event1.dropped, undefined);
});

test('dates and times must be real', () => {
  const desk = read(emptyDesk(), 'event1.what=x', 'event1.when=2026-02-31', 'event1.time=25:00');
  assert.deepEqual(Object.keys(desk.papers.event1.blanks), ['what']);
  assert.equal(value(read(emptyDesk(), 'event1.time=9:05'), 'event1', 'time'), '09:05');
});

test('form blanks exist only once a form does, and signatures are never filled', () => {
  assert.deepEqual(read(emptyDesk(), 'form.1=Aarav').papers, {});
  const desk = read(setForm(emptyDesk(), FIELDS), 'form.1=Aarav', 'form.3=Rakesh', 'form.99=x');
  assert.deepEqual(Object.keys(desk.papers.form.blanks), ['1']);
});

test('an email can only attach a form that is there', () => {
  assert.equal(value(read(emptyDesk(), 'mail1.to=Ravi', 'mail1.attach=form'), 'mail1', 'attach'), 'form');
  assert.equal(value(read(emptyDesk(), 'mail1.to=Ravi', 'mail1.attach=/etc/passwd'), 'mail1', 'attach'), undefined);
});

test('pencil, then firm when two readings agree, then ink at a pause', () => {
  const base = emptyDesk();
  const stage = (d) => d.papers.mail1.blanks.about.stage;
  const one = mark(base, read(base, 'mail1.about=fees'));
  const two = mark(one, read(base, 'mail1.about=Fees.'));
  assert.equal(stage(one), 'pencil');
  assert.equal(stage(two), 'firm');
  assert.equal(stage(mark(two, read(base, 'mail1.about=trip'))), 'pencil');
  assert.equal(stage(mark(two, read(base, 'mail1.about=fees'), true)), 'ink');
});

test('a spelling that sounds the same is replaced quietly', () => {
  const base = setForm(emptyDesk(), FIELDS);
  const heard = (from, to) => mark(mark(base, read(base, `form.1=${from}`)), read(base, `form.1=${to}`)).papers.form.blanks['1'].was;
  assert.equal(heard('Arav Sharma', 'Aarav Sharma'), undefined);
  assert.equal(heard('Aarav', 'Gaurav'), 'Aarav');
  assert.equal(heard('5', '6'), '5');
});

test('the description names papers, free names and form blanks, not values typed by hand', () => {
  const desk = read(setForm(emptyDesk(), FIELDS), 'mail1.to=Ravi', 'mail1.about=fees', 'form.2=5');
  desk.papers.mail1.hand = ['about'];
  const text = describe(desk);
  assert.match(text, /mail1\.to=Ravi/);
  assert.doesNotMatch(text, /fees/);
  assert.match(text, /^Name \[form\.1\] is empty/m);
  assert.match(text, /^Class \[form\.2\]=5$/m);
  assert.doesNotMatch(text, /Signature/);
  assert.match(text, /mail2/);
});

const ticks = (...labels) => setForm(emptyDesk(), labels.map((label, i) => ({ n: i + 1, label, kind: 'tick' })));
const ticked = (desk) => Object.entries(desk.papers.form.blanks).filter(([, { value }]) => value === 'yes').map(([n]) => n).join();

test('the squares of one question are one line for the model, because it ticks its way down a long list of them', () => {
  const desk = read(ticks('Name', 'Name: First', 'Gender: Male', 'Gender: Female', 'Gender: Third / Other', 'Minor'), 'form.4=yes');
  desk.papers.form.fields[1].kind = 'name';
  const shown = describe(desk).split('\n').slice(0, -1);
  assert.deepEqual(shown, ['Name: First [form.2] is empty', 'Gender [form.3]=Female (write one of: Male / Female / Third / Other)', 'Minor [form.6] is empty (write yes to tick it)'],
    'and no square that only stands beside the name, or saying a name ticks it');
  desk.papers.form.hand = ['5'];
  assert.match(describe(desk), /^Gender \[form\.3\] is finished$/m);
});

test('the answer to such a question ticks the square it names', () => {
  const { form } = ticks('Gender: Male', 'Gender: Female', 'Stay: Resident Indian', 'Stay: Non-Resident Indian', 'Bus: Yes', 'Bus: No', 'Minor', 'Update: Name', 'Update: Email').papers;
  const squares = (line) => ticksIn(form, parseLine(line)).map((c) => `${c.blank}=${c.value}`).join();
  assert.equal(squares('Gender [form.1]=female'), '2=yes');
  assert.equal(squares('Stay [form.3]=Non-Resident Indian'), '4=yes', 'not the square whose words are inside it');
  assert.equal(squares('Bus [form.5]=No'), '6=yes');
  assert.equal(squares('Update [form.8]=Name / Email'), '8=yes,9=yes');
  assert.equal(squares('Gender [form.1]=yes'), '1=yes', 'a yes to the question that was asked');
  assert.equal(squares('Gender [form.1]=Indian'), '', 'no such square');
  assert.equal(squares('Minor [form.7]=yes'), '7=yes');
  assert.equal(squares('mail1.to=Ravi'), 'to=Ravi');
});

test('a change of mind between two opposites leaves one tick', () => {
  for (const pair of [['Food: Vegetarian', 'Food: Non-vegetarian'], ['Veg', 'Non veg'], ['Gender: Female', 'Gender: Male'], ['Bus needed: Yes', 'Bus needed: No'], ['Married', 'Unmarried']]) {
    assert.equal(ticked(read(read(ticks(...pair), 'form.1=yes'), 'form.2=yes')), '2', pair.join());
    assert.equal(ticked(read(read(ticks(...pair), 'form.2=yes'), 'form.1=yes', 'form.2=yes')), '1', 'the old tick is only repeated');
    assert.equal(ticked(read(ticks(...pair), 'form.1=yes', 'form.2=yes')), '2', 'the later of two new ones');
  }
});

test('taking back one of two opposites ticks the other, unless both are ruled out', () => {
  const veg = read(ticks('Food: Veg', 'Food: Non-veg'), 'form.1=yes');
  assert.equal(ticked(read(veg, 'form.1=no')), '2');
  assert.equal(ticked(read(veg, 'form.1=no', 'form.2=no')), '');
  assert.equal(ticked(read(ticks('Food: Veg', 'Food: Non-veg'), 'form.1=no')), '', 'nothing was ticked before');
  assert.equal(ticked(read(read(ticks('Subjects: Maths', 'Subjects: English'), 'form.1=yes'), 'form.1=no')), '');
});

test('squares that can be true together both stay ticked', () => {
  for (const pair of [['Subjects: Maths', 'Subjects: English'], ['Bus needed: Yes', 'Hostel needed: No'], ['Food: Vegetarian', 'Allergy: Non-vegetarian']]) {
    assert.equal(ticked(read(read(ticks(...pair), 'form.1=yes'), 'form.2=yes')), '1,2', pair.join());
  }
});

test('a tick changed by hand is not cleared by speech', () => {
  const desk = read(ticks('Food: Veg', 'Food: Non-veg'), 'form.1=yes');
  desk.papers.form.hand = ['1'];
  assert.equal(ticked(read(desk, 'form.2=yes')), '1,2');
});

test('the desk given to apply is never changed', () => {
  const base = read(emptyDesk(), 'mail1.to=Ravi');
  const before = JSON.stringify(base);
  mark(base, read(base, 'mail1.to=Priya', 'drop mail1'), true);
  assert.equal(JSON.stringify(base), before);
});

const lines = (desk, id = 'note1') => Object.entries(desk.papers[id].blanks).filter(([n]) => /^\d+$/.test(n)).map(([, b]) => b.value);

test('a list fills line by line, and a correction changes only its own line', () => {
  const base = read(emptyDesk(), 'note1.as=list', 'note1.title=Groceries', 'note1.1=2 litre milk', 'note1.2=5 kg atta');
  assert.deepEqual(lines(base), ['2 litre milk', '5 kg atta']);
  assert.deepEqual(lines(read(base, 'note1.1=3 litre milk')), ['3 litre milk', '5 kg atta']);
  assert.deepEqual(lines(read(base, 'note1.3=eggs')), ['2 litre milk', '5 kg atta', 'eggs']);
});

test('one line can be taken off a list without dropping the list', () => {
  const base = read(emptyDesk(), 'note1.1=milk', 'note1.2=eggs');
  const next = read(base, 'drop note1.1');
  assert.deepEqual(lines(next), ['eggs']);
  assert.ok(!next.papers.note1.dropped);
  assert.deepEqual(lines(base), ['milk', 'eggs']);
  base.papers.note1.hand.push('2');
  assert.deepEqual(lines(read(base, 'drop note1.2')), ['milk', 'eggs'], 'a line typed by hand stays');
});

test('a note is only ever a list or a note, and never grows without end', () => {
  assert.equal(parseLine('note1.colour=red'), null);
  assert.equal(read(emptyDesk(), 'note1.as=table').papers.note1, undefined);
  assert.equal(parseLine('drop mail1.2'), null);
  const long = read(emptyDesk(), ...Array.from({ length: 200 }, (_, i) => `note1.${i + 1}=thing ${i}`));
  assert.ok(lines(long).length <= 60);
});

test('the model is told which line comes next, counting lines typed by hand', () => {
  const desk = read(emptyDesk(), 'note1.as=list', 'note1.1=milk');
  desk.papers.note1.hand.push('2');
  assert.match(describe(desk), /note1\.1=milk\nnote1\.2 is finished\nNext new line: note1\.3/);
  assert.doesNotMatch(describe(emptyDesk()), /note|list/i, 'hidden, so the model is not told they exist');
});

test('a value that only grew is not shown as a correction', () => {
  const was = (before, after) => {
    const shown = mark(emptyDesk(), read(emptyDesk(), `note1.1=${before}`));
    return mark(shown, read(emptyDesk(), `note1.1=${after}`)).papers.note1.blanks['1'].was;
  };
  assert.equal(was('Call the plumber.', 'Call the plumber in the evening.'), undefined);
  assert.equal(was('5 kg atta', '50 kg atta'), '5 kg atta');
  assert.equal(was('Ravi', 'Priya'), 'Ravi');
});

test('code works out the date from the day that was named', () => {
  const from = (today, days) => { for (const [said, date] of Object.entries(days)) assert.equal(dayOf(said, today), date, `"${said}" on ${today}`); };
  from('2026-12-26', { // a Saturday
    today: '2026-12-26', Tomorrow: '2026-12-27', 'day after tomorrow': '2026-12-28', 'in 10 days': '2027-01-05',
    Friday: '2027-01-01', 'next friday': '2027-01-01', saturday: '2027-01-02', sunday: '2026-12-27', 'next sunday': '2027-01-03',
  });
  from('2026-12-25', { friday: '2027-01-01', 'this friday': '2027-01-01', 'next friday': '2027-01-01', monday: '2026-12-28' }); // a Friday: today would be called today
  from('2026-12-22', { friday: '2026-12-25', 'next friday': '2027-01-01' }); // a Tuesday
  from('2026-12-27', { 'next friday': '2027-01-01', 'next monday': '2026-12-28' }); // a Sunday
  from('2026-12-28', { 'next monday': '2027-01-04', monday: '2027-01-04' }); // a Monday
});

test('a date by number is the next one there is, and an impossible one is nothing', () => {
  assert.equal(dayOf('5 January', '2026-12-26'), '2027-01-05');
  assert.equal(dayOf('30 dec', '2026-12-26'), '2026-12-30');
  assert.equal(dayOf('26', '2026-12-26'), '2026-12-26');
  assert.equal(dayOf('5', '2026-12-26'), '2027-01-05');
  assert.equal(dayOf('31', '2027-02-10'), '2027-03-31');
  assert.equal(dayOf('5 March 2027', '2026-12-26'), '2027-03-05');
  assert.equal(dayOf('2026-12-31', '2026-12-26'), '2026-12-31');
  for (const bad of ['31 february', '0', '45', '2026-02-31', 'soon', 'someday', '5 smarch', 'next', '']) assert.equal(dayOf(bad, '2026-12-26'), null, bad);
});

test('a line copied from the instructions, or a word for "nothing", is not an answer', () => {
  for (const line of ['event1.what=<short title>', 'mail1.language=<a language they ask for>', 'event1.place=empty', 'event1.place=None']) assert.equal(parseLine(line), null, line);
  assert.equal(parseLine('form.11=None').value, 'None', 'a form may well say none');
});

test('an address must be whole, and goes when the email is for someone else', () => {
  const base = read(emptyDesk(), 'mail1.to=Ravi sir', 'mail1.address=Ravi@Example.com.');
  assert.equal(value(base, 'mail1', 'address'), 'Ravi@Example.com');
  assert.equal(value(read(base, 'mail1.address=@example.com'), 'mail1', 'address'), 'Ravi@Example.com');
  assert.equal(value(read(base, 'mail1.to=Priya'), 'mail1', 'address'), undefined);
  assert.equal(value(read(base, 'mail1.address=priya@example.com', 'mail1.to=Priya'), 'mail1', 'address'), 'priya@example.com');
  assert.equal(value(read(base, 'mail1.to=Ravee Sir'), 'mail1', 'address'), 'Ravi@Example.com');
});

test('what a reading leaves out of a paper just begun still holds, but a paper it does not mention goes', () => {
  const lines = (...text) => text.map(parseLine);
  const last = lines('event1.what=picnic', 'event1.when=friday', 'mail1.to=Ravi');
  assert.deepEqual(leftOut(emptyDesk(), last, lines('event1.when=saturday')), lines('event1.what=picnic'));
  assert.deepEqual(leftOut(emptyDesk(), last, lines('drop event1')), []);
  assert.deepEqual(leftOut(read(emptyDesk(), 'event1.what=party'), last, lines('event1.when=saturday')), [], 'a paper from before the pause has its own answers');
});

test('a message does not begin with "ki" or end with "aur"', () => {
  const about = (text) => value(read(emptyDesk(), `mail1.about=${text}`), 'mail1', 'about');
  assert.equal(about('की मैं कल नहीं आऊँगा, और'), 'मैं कल नहीं आऊँगा');
  assert.equal(about('ki kal chutti hai aur'), 'kal chutti hai');
  assert.equal(about('kiraya aur bijli'), 'kiraya aur bijli');
  assert.equal(about('कि'), undefined);
});

test('a day alone is no calendar entry, unless they said calendar', () => {
  const lines = (...text) => text.map(parseLine);
  const day = lines('mail1.to=Ravi', 'event1.when=2026-12-28', 'event1.time=10:00');
  assert.deepEqual(goOn(emptyDesk(), day, 'और कल 10 तारीख है'), lines('mail1.to=Ravi'));
  for (const words of ['Friday ko calendar mein daal do', 'Friday को कैलेंडर में डाल दो']) assert.deepEqual(goOn(emptyDesk(), day, words), day);
  const titled = [...day, ...lines('event1.what=Picnic')];
  assert.deepEqual(goOn(emptyDesk(), titled, 'Friday ko picnic'), titled);
  assert.deepEqual(goOn(read(emptyDesk(), 'event1.what=Picnic'), day, 'nahi, Monday'), day);
});

test('after a pause an email goes on, until someone else or another email is named', () => {
  const base = read(emptyDesk(), 'mail1.to=Ravi sir', 'mail1.about=kal nahi aaunga');
  const next = (words, ...lines) => apply(base, goOn(base, lines.map(parseLine), words));
  const about = (desk) => value(desk, 'mail1', 'about');
  assert.equal(about(next('plumber aayega', 'mail1.about=plumber aayega')), 'kal nahi aaunga. plumber aayega');
  assert.equal(about(next('plumber aayega', 'mail1.about=kal nahi aaunga plumber')), 'kal nahi aaunga. plumber aayega'); // its copy lost a word
  assert.equal(about(next('plumber aayega', 'mail2.to=Ravi', 'mail2.about=plumber aayega')), 'kal nahi aaunga. plumber aayega');
  assert.equal(about(next('theek hai', 'mail1.about=kal nahi aaunga')), 'kal nahi aaunga');
  assert.equal(about(next('plumber aayega', 'mail2.about=plumber aayega', 'mail1.about=kal nahi aaunga')), 'kal nahi aaunga. plumber aayega');
  assert.equal(about(next('nahi, Priya ko', 'mail1.to=Priya', 'mail1.about=kal nahi aaunga')), 'kal nahi aaunga');
  assert.equal(value(next('Priya ko email karo ki fees do', 'mail2.to=Priya', 'mail2.about=fees do'), 'mail2', 'to'), 'Priya');
  const told = next('aur client ko bhi bata dijiyega ki demo Monday ko hai', 'mail2.to=client', 'mail2.about=demo Monday ko hai');
  assert.deepEqual([Object.keys(told.papers), value(told, 'mail1', 'to')], [['mail1'], 'Ravi sir']);
  assert.match(about(told), /client ko bhi bata dijiyega ki demo Monday ko hai$/);
  assert.equal(value(next('client ko email kar dijiye ki demo hai', 'mail2.to=client'), 'mail2', 'to'), 'client');
  assert.equal(value(next('ek aur email Ravi sir ko, fees do', 'mail2.to=Ravi sir', 'mail2.about=fees do'), 'mail2', 'about'), 'fees do');
});

test('a meeting said inside an email is part of it, unless they say calendar', () => {
  const base = read(emptyDesk(), 'mail1.to=Ravi sir', 'mail1.about=kal nahi aaunga');
  const lines = ['event1.what=meeting', 'event1.when=2026-12-30'].map(parseLine);
  assert.deepEqual(goOn(base, lines, 'meeting parso kar dijiye'), [{ id: 'mail1', blank: 'about', value: 'kal nahi aaunga. meeting parso kar dijiye' }]);
  assert.deepEqual(goOn(base, lines, 'parso meeting calendar mein daal do'), lines);
  const form = read(emptyDesk(), 'mail1.to=Priya', 'mail1.attach=form'); // no message is being said
  assert.deepEqual(goOn(form, lines, 'parso meeting hai'), lines);
});

test('a long message is not cut off, and the model sees only its end', () => {
  const long = `${'bahut lambi baat '.repeat(60)}aur gift bhej diya hai`;
  const desk = read(emptyDesk(), 'mail1.to=Ravi', `mail1.about=${long}`);
  assert.equal(value(desk, 'mail1', 'about'), long);
  const shown = describe(desk).match(/about=(.*)/)[1];
  assert.ok(shown.startsWith('…') && shown.endsWith('gift bhej diya hai') && shown.length < 310);
  assert.equal(value(apply(desk, goOn(desk, [parseLine(`mail1.about=${shown}`)], 'theek hai')), 'mail1', 'about'), long);
});

test('words the reading made nothing of are noticed while an email is being said', () => {
  const base = read(emptyDesk(), 'mail1.to=Ravi sir', 'mail1.about=kal nahi aaunga');
  const by = (words, ...lines) => skipped(base, goOn(base, lines.map(parseLine), words), words);
  assert.equal(by('baaki sab theek hai'), 'mail1');
  assert.equal(by('baaki sab theek hai', 'mail1.about=kal nahi aaunga'), 'mail1'); // only the old message again
  assert.equal(by('baaki sab theek hai', 'mail1.to=Ravi sir'), 'mail1');
  assert.equal(by('baaki sab theek hai. Your Aryan.'), 'mail1');
  assert.equal(by('Your Aryan.'), undefined);
  assert.equal(by('nahi, Priya ko', 'mail1.to=Priya'), undefined);
  assert.equal(by('mera naam Rahul hai', 'mail1.me=Rahul'), undefined);
  assert.equal(by('plumber aayega', 'mail1.about=plumber aayega'), undefined); // it went in
  assert.equal(skipped(emptyDesk(), [], 'theek hai'), undefined);
  const withAForm = { papers: { ...base.papers, form: { kind: 'form', fields: [], blanks: {}, hand: [] } } };
  assert.equal(skipped(withAForm, [], 'blood group B positive'), undefined);
});

test('a word in the middle of a message never becomes someone to write to', () => {
  const base = read(emptyDesk(), 'mail1.about=Trial Balance ka kaam hota hai');
  const to = (words, name) => { const desk = apply(base, goOn(base, [parseLine(`mail2.to=${name}`)], words)); return [Object.keys(desk.papers).length, value(desk, 'mail1', 'to')]; };
  assert.deepEqual(to('अब सौदाडी के renovation का काम कब ख़त्म होगा', 'Soodadi'), [1, undefined]);
  for (const words of ['Ravi sir', 'यह वाला Ravi sir को दे दो', 'tell Ravi sir about all of this today', 'yeh sab Ravi sir ko email kar do']) assert.equal(to(words, 'Ravi sir')[1], 'Ravi sir', words);
  for (const words of ['இல்ல, இதை Priya Madam-க்கு இன்னைக்கே அனுப்புங்க', 'না, এটা আজকেই Priya Madam কে পাঠিয়ে দাও', 'हे सगळं आजच Priya Madam ला पाठवा', 'हे सगळं आजच प्रिया मॅडमला द्या', 'हे सगळं आजच Priyaला द्या']) assert.equal(to(words, 'Priya Madam')[1], 'Priya Madam', words);
  assert.deepEqual(to('सौदाडी का काम आज पहला खाना मिला', 'Soodadi'), [1, undefined]); // Hindi words that only end like Marathi ones
});
