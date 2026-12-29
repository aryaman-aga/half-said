import { writeFileSync, existsSync } from 'node:fs';
const N = 'ritu_en_edtech', P = 'mohit_hi_conversational', M = 'kavya_hi_conversational';
const T = process.env.TAMIL;
export const lines = {
  a1: [N, 'en-IN', 'This is Half-Said. You talk, and your paperwork fills itself in.'],
  a2: [N, 'en-IN', 'Here is how to use it.'],
  a3: [N, 'en-IN', 'Say the school has sent home a picnic form. Click Fill a form.'],
  a4: [N, 'en-IN', 'Take a photo of the blank form, and choose it here.'],
  a5: [N, 'en-IN', 'Drag the four dots to the corners of the paper.'],
  a6: [N, 'en-IN', 'Then click, Use this page.'],
  a7: [N, 'en-IN', 'It straightens the photo, and finds every blank, in a few seconds.'],
  a8: [N, 'en-IN', 'Now click Start talking, and say your answers the way you normally speak.'],
  a9: [N, 'en-IN', 'If you change your mind, just say so.'],
  a10: [N, 'en-IN', 'Click Stop when you are done.'],
  a11: [N, 'en-IN', 'Five became six. Ravi sir became Priya ma\'am. And it asked for what was missing.'],
  a12: [N, 'en-IN', 'Names can be misheard, so they are marked in red. Click Check answers, and confirm each spelling.'],
  a13: [N, 'en-IN', 'Your Aadhaar number, you type yourself. So it stays in your browser.'],
  a14: [N, 'en-IN', 'Then click, Make the PDF.'],
  a15: [N, 'en-IN', 'Print it, and sign it by hand.'],
  a16: [N, 'en-IN', 'The email is ready too. Add the address, and your name.'],
  a17: [N, 'en-IN', 'Then open it in Gmail, attach the PDF, and press Send yourself. Half-Said never sends anything for you.'],
  b1: [N, 'en-IN', 'Got a letter you keep putting off? Click Letters, then, I got a letter.'],
  b2: [N, 'en-IN', 'You can use your own photo. Here, I will use the sample.'],
  b3: [N, 'en-IN', 'It tells you what they want, and the last day to answer.'],
  b4: [N, 'en-IN', 'Now just say your answer.'],
  b5: [N, 'en-IN', 'Your reply is written in English, with the claim number already in it.'],
  b6: [N, 'en-IN', 'And the last day is ready for your calendar.'],
  c1: [N, 'en-IN', 'You can speak eleven languages. Choose yours at the top. This is Tamil.'],
  c2: [N, 'en-IN', 'Spoken in Tamil. Written in English.'],
  c3: [N, 'en-IN', 'Half-Said. Say it once, and it is written.'],
  p2: [P, 'hi-IN', 'सुनीता शर्मा.'], p3: [P, 'hi-IN', 'पंद्रह मार्च, दो हज़ार पंद्रह.'], p4: [P, 'hi-IN', 'नौ आठ ज़ीरो ज़ीरो, एक दो तीन चार, पाँच छह.'],
  m1: [M, 'hi-IN', 'Discharge summary मैं कल भेज दूँगी. नहीं नहीं, कल नहीं, परसों भेजूँगी. Cancelled cheque इस email के साथ है. Regards, मीरा शर्मा.'],
  t1: [T, 'ta-IN', 'ரவி சாருக்கு ஒரு ஈமெயில் எழுதுங்க. எனக்கு காய்ச்சல், அதனால நாளைக்கு ஆபீஸ் வர முடியாது. Thanks, அருண்.'],
};
if (T) await Promise.all(Object.entries(lines).map(async ([k, [speaker, language_code, text]], i) => {
  if (existsSync(`v/${k}.raw`)) return; await new Promise((r) => setTimeout(r, i * 120));
  const r = await fetch('https://api.sarvam.ai/text-to-speech/stream', { method: 'POST', headers: { 'api-subscription-key': process.env.SARVAM_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ text, language_code, model: 'bulbul:v4-flash', speaker, output_audio_codec: 'linear16', speech_sample_rate: 24000, enable_preprocessing: true }) });
  if (!r.ok) return console.log(k, r.status, (await r.text()).slice(0, 200)); writeFileSync(`v/${k}.raw`, Buffer.from(await r.arrayBuffer()));
}));
