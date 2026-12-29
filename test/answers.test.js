import test from 'node:test';
import assert from 'node:assert/strict';
import { asksToWrite } from '../server/prompts.js';
import { asksForMail, isClass, isNoise, looksLikeClass, namesId, saysNo, withoutQuestion } from '../server/answers.js';
import { wrongLength } from '../public/ink.js';

test('the app hearing its own question is not an answer, in any language', () => {
  for (const [question, heard] of [
    ['முகவரி என்ன?', 'முகவரி என்ன?'], ['அவசர தொடர்பு தொலைபேசி எண் என்ன?', 'அவசரத் தொடர்பு தொலைபேசி எண் என்ன?'],
    ['आपके पिता का नाम क्या है?', 'आपके पिता का नाम क्या है'], ['చిరునామా ఏమిటి?', 'చిరునామా ఏమిటి?'],
    ['বাবার নাম কী?', 'বাবার নাম কি?'], ['What is the address?', 'What is the address'],
  ]) assert.equal(withoutQuestion(heard, question), '', heard);
  assert.equal(withoutQuestion('தொலைபேசி எண் என்ன?', 'அவசர தொடர்பு தொலைபேசி எண் என்ன?'), '', 'only the end of it');
});

test('an answer that comes with the question, or borrows its words, is kept', () => {
  assert.equal(withoutQuestion('முகவரி என்ன? 12 காந்தி தெரு', 'முகவரி என்ன?'), '12 காந்தி தெரு');
  assert.equal(withoutQuestion('What is the address? 12 Gandhi Street.', 'What is the address?'), '12 Gandhi Street.');
  for (const [answer, question] of [['Vegetarian', 'Vegetarian or non vegetarian?'], ['haan bus chahiye', 'Kya bus chahiye?'], ['அஜித்.', 'தந்தையின் பெயர் என்ன?'],
    ['mere papa ka naam Rakesh', 'Aapke pita ka naam kya hai?'], ['98765 43210', 'What is the phone number?']]) assert.equal(withoutQuestion(answer, question), answer);
  assert.equal(withoutQuestion('non vegetarian', 'Vegetarian or non vegetarian?', { isChoice: true }), 'non vegetarian');
});

test('half the question, still being heard, waits', () => {
  assert.equal(withoutQuestion('முகவரி', 'முகவரி என்ன?', { open: true }), '');
  assert.equal(withoutQuestion('முகவரி', 'முகவரி என்ன?'), 'முகவரி');
});

test('a hum is no answer, a yes is', () => {
  for (const hum of ['ம்ம்.', 'hmm', 'Umm, uh.', 'हम्म', 'उम्म।', 'ಹ್ಮ್', '']) assert.ok(isNoise(hum), hum);
  for (const said of ['ஆம்.', 'ஆமா', 'हाँ', 'हम', 'haan', 'ఆ', 'no', 'अम्मा', 'A', 'அம்மா', '6']) assert.ok(!isNoise(said), said);
});

test('an email needs someone to ask for one, in any language', () => {
  for (const said of ['இந்த form ரவி சாருக்கு email பண்ணுங்க', 'ரவி சாருக்கு மெயில் அனுப்புங்க', 'Ravi sir ko email kar do', 'रवि सर को बता दो', 'రవి గారికి మెయిల్ పంపండి',
    'ರವಿ ಸರ್‌ಗೆ ಮೇಲ್ ಕಳುಹಿಸಿ', 'രവി സാറിന് മെയിൽ അയക്കൂ', 'রবি স্যারকে ইমেল করে দাও', 'રવિ સરને મેઇલ મોકલો', 'ਰਵੀ ਸਰ ਨੂੰ ਮੇਲ ਭੇਜੋ', 'send this to Ravi', 'nahi, Priya ma\'am ko']) assert.ok(asksForMail(said), said);
  for (const said of ['அஜித்.', 'Aj', 'Ajith.', 'அப்பா பெயர் அஜித்.', 'அருண் குமார், ஆறாம் வகுப்பு A.', '98765432101.', 'papa ka naam Ajith', 'Ismail Khan', 'Sendhil Kumar', 'Kochi', 'Tomar']) assert.ok(!asksForMail(said), said);
});

test('an identity number is one only when they say so', () => {
  for (const said of ['ஆதார் எண் 1234', 'aadhaar 1234', 'आधार नंबर', 'ఆధార్', 'my PAN is', 'பாஸ்போர்ட்']) assert.ok(namesId(said), said);
  for (const said of ['98765 432101.', 'phone 98765', 'company', 'Pankaj']) assert.ok(!namesId(said), said);
});

test('a phone or Aadhaar number with a digit too many or too few is noticed', () => {
  assert.match(wrongLength('Emergency contact phone', '98765432101'), /10 digits.*11/);
  assert.match(wrongLength('Aadhaar number', '12345678901'), /12 digits.*11/);
  assert.match(wrongLength('தொலைபேசி எண்', '98765'), /10 digits.*5/);
  for (const [label, value] of [['Phone', '98765 43210'], ['Phone', '+91 98765 43210'], ['Mobile', '09876543210'], ['Aadhaar', '1234 5678 9012'], ['Class', '6'], ['Phone', ''], ['Pin code', '600001']]) assert.equal(wrongLength(label, value), '', label + value);
});

test('an answer that repeats the question is kept whole', () => {
  for (const [question, answer, isChoice] of [
    ['Pita ka naam kya hai?', 'Pita ka naam Rakesh hai'], ['Phone number kya hai?', 'phone number 9876543210 hai'], ['वडिलांचे नाव काय आहे?', 'वडिलांचे नाव राजेश आहे'],
    ['પિતાનું નામ શું છે?', 'પિતાનું નામ રાજેશ છે'], ['ਪਿਤਾ ਦਾ ਨਾਮ ਕੀ ਹੈ?', 'ਪਿਤਾ ਦਾ ਨਾਮ ਰਾਜੇਸ਼ ਹੈ'], ['What is the address?', 'the address is 12 Gandhi Street'],
    ['Kya bachche ko bus chahiye?', 'bachche ko bus nahi chahiye', true], ['Kya bachche ko bus chahiye?', 'haan bachche ko bus chahiye', true], ['Is the child a vegetarian?', 'the child is a vegetarian', true],
    ['Veg or non veg?', 'non veg'], ['Morning or evening shift?', 'evening shift'], ['Subah ya shaam ki shift?', 'shaam ki shift'],
  ]) assert.equal(withoutQuestion(answer, question, { isChoice }), answer);
});

test('the last word of the question alone is still the app\'s voice', () => {
  assert.equal(withoutQuestion('hai?', 'Pita ka naam kya hai?'), '');
  assert.equal(withoutQuestion('என்ன?', 'முகவரி என்ன?'), '');
  assert.equal(withoutQuestion('hai', 'Kya bus chahiye hai?', { isChoice: true }), 'hai');
  assert.equal(withoutQuestion('B positive', 'What is the blood group?'), 'B positive');
});

test('asking and informing count as requests in every language, names that look like them do not', () => {
  for (const said of ['Ravi sir se puchho ki chhutti kab hai', 'Ravi se puch lo', 'रवि से पुछो', 'রবি স্যারকে জানাও', 'રવિ સરને જણાવો', 'ರವಿ ಸರ್‌ಗೆ ತಿಳಿಸಿ', 'రవి గారికి తెలియజేయండి',
    'ரவி சாருக்கு தெரிவியுங்கள்', 'ரவி சார்கிட்ட கேளுங்க', 'രവി സാറിനെ അറിയിക്കൂ', 'ରବି ସାରଙ୍କୁ ଜଣାନ୍ତୁ', 'रवी सरांना कळवा', 'ਰਵੀ ਸਰ ਨੂੰ ਘੱਲੋ', 'Ravi ko batana', 'Ravi se kaho', 'रवि को', 'লিখে দাও', 'રવિને લખો', 'రవికి రాయండి']) assert.ok(asksForMail(said), said);
  for (const said of ['कोमल', 'कोलकाता', 'कोटा', 'Kehar Singh', 'Kahan', 'Batala', 'লেখা', 'সুলেখা', 'લખમણ', 'રાયપુર', 'రాయుడు', 'ರಾಯಚೂರು', 'सांगली', 'ଲେଖା', 'nahi, Ramesh', 'இல்லை, அஜித்']) assert.ok(!asksForMail(said), said);
});

test('no and wait are understood in every language', () => {
  for (const said of ['nahi, Priya', 'No, Priya ma\'am', 'wait, Priya ma\'am', 'नहीं, प्रिया', 'இல்லை, பிரியா', 'இல்ல, பிரியா', 'కాదు, ప్రియ', 'ಅಲ್ಲ, ಪ್ರಿಯಾ', 'അല്ല, പ്രിയ', 'না, প্রিয়া', 'ના, પ્રિયા', 'नाही, प्रिया', 'ਨਹੀਂ, ਪ੍ਰਿਆ', 'ନା, ପ୍ରିୟା']) assert.ok(saysNo(said), said);
  for (const said of ['Nora', 'நாராயணன்', 'নাসির', 'નારાયણ', 'नाहिद', 'Ajith']) assert.ok(!saysNo(said), said);
});

test('licences, voter cards and accounts are identity numbers, and mothers are no hum', () => {
  for (const said of ['ड्राइविंग लाइसेंस नंबर', 'वोटर आईडी', 'ਖਾਤੇ ਦਾ ਨੰਬਰ', 'একাউন্ট নম্বর', 'ಖಾತೆಯ ಸಂಖ್ಯೆ', 'ஓட்டுநர் உரிமம்']) assert.ok(namesId(said), said);
  assert.ok(!isNoise('ഉമ്മ'));
});

test('a mobile number linked to Aadhaar is a phone number, and a count of phones is a count', () => {
  assert.equal(wrongLength('Aadhaar linked mobile number', '9876543210'), '');
  assert.equal(wrongLength('No. of mobile phones', '2'), '');
});

test('a class is known by its shape, as the real model wrote it in ten languages', () => {
  for (const value of ['10 C', '10C.', '10th C', '6th standard', '8 B section', '3rd', 'LKG', 'L.K.G.', 'plus two', 'nursery', 'first year', 'play group', 'Senior KG', '10', 'Class 10, Section C', 'দশম শ্রেণি', 'Six']) assert.ok(looksLikeClass(value, value), value);
  assert.ok(looksLikeClass('7 Rose', '7 Rose.'), 'a section with a name');
  for (const [value, words] of [['தென்காசி', 'தென்காசி.'], ['Thenkasi', 'தென்காசி.'], ['Tensi', 'Tensi'], ['Tency', 'Tency?'], ['Denny C', 'Denny-சி'], ['Then C.', 'Then C.'], ['3 காசி', '3 காசி.'], ['3 Kasi', '3 காசி.'], ['NUM1', 'NUM1'], ['Rajesh', 'Rajesh'], ['', '']]) assert.ok(!looksLikeClass(value, words), value);
});

test('only a blank for a school class is held to that shape', () => {
  const field = (label, more) => ({ label, kind: 'text', letters: 'Latin', ...more });
  for (const label of ['Class', 'Class and section', 'Std.', 'Grade applied for']) assert.ok(isClass(field(label)), label);
  for (const label of ['Class teacher', 'Class of vehicle', 'Last school and class', 'Address', 'Classification']) assert.ok(!isClass(field(label)), label);
  assert.ok(!isClass(field('Class', { letters: 'Devanagari' })) && !isClass(field('Class', { kind: 'tick' })) && !isClass({ n: 'who', ask: 'Who?' }));
});

test('"kahin" and "kahan", anywhere and where, do not ask for an email, though "kah" does', () => {
  for (const said of ['Pakistan में कहीं भी काम कर सकता हूँ।', 'कहाँ रहते हैं', 'कहां से हो', 'kahin bhi kaam kar sakta hoon', 'kahan rehte ho']) {
    assert.equal(asksForMail(said), false, said);
    assert.equal(asksToWrite(said), false, said);
  }
  for (const said of ['रवि सर को कह दो कि मैं नहीं आऊँगा', 'Ravi sir ko kah do ki main nahi aaunga', 'उनसे कहिए कि देर होगी']) assert.ok(asksForMail(said) && asksToWrite(said), said);
});

test('someone\'s own email address is an answer for the form, not a request to write', () => {
  for (const said of ['मेरा email amit@example.com है', 'मेरी ईमेल आईडी amit@example.com है', 'mera email id amit@example.com hai', 'My email is amit@example.com.', 'Email address amit@example.com', 'ईमेल एड्रेस amit@example.com']) assert.equal(asksForMail(said), false, said);
  for (const said of ['मेरा email Ravi sir को भेज दो', 'Ravi sir का email address ravi@example.com है, उनको भेज दो', 'Email Ravi sir', 'ek email likho', 'send my email to Ravi']) assert.ok(asksForMail(said), said);
});

test('everyday words of a form do not ask for an email: "ship to", "applied for", a date with "ko"', () => {
  for (const said of ['Ship to the same address.', 'Position applied for accountant', 'I want to pay by Visa', 'I have worked for two years', 'about five years', 'Let me see', 'जन्म 5 मार्च को हुआ', 'janm 5 march ko hua', 'सोमवार को', 'Friday ko', '15 तारीख को']) assert.equal(asksForMail(said), false, said);
  for (const said of ['Send it to Ravi sir', 'This form to Priya ma\'am', 'To Ravi sir.', 'For Priya ma\'am', 'Let Ravi know', 'Yeh form Priya ma\'am ko', 'Uday ko', 'पवार सर को', 'पवार को', 'रवि सर को', 'मार्च में रवि को']) assert.ok(asksForMail(said), said);
});
