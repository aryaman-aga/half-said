# Half-Said

Talk once, and the paperwork is written before you finish the sentence. Photograph a paper form and say the answers: it fills in. In the same breath, say who should get it: the email is written with the form attached. A date you mention becomes a calendar entry.

> "Aarav Sharma, class five, nahi, six. Papa ka naam Rakesh Sharma. Yeh form Ravi sir ko email kar do, no wait, Priya ma'am ko."

**Try it: [halfsaid.onrender.com](https://halfsaid.onrender.com).** If nobody has used it for a while, the app behind that page takes about a minute to wake up. "Use a sample form" works without a photo.

**Speak in** Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu or English, or mix in English words. The form fills in English letters. Emails are in English unless you ask, as in "email தமிழில் எழுதுங்க".

Made for the Sarvam Year-End Hackathon, track Stop Procrastinating. Powered by Sarvam, not made by Sarvam.

## Run it

You need Node 22 or newer and a Sarvam key.

1. `npm install`
2. Copy `.env.example` to `.env` and put your key in it.
3. `npm run check` calls each model once and says what works and how fast.
4. `npm start`, then open http://localhost:3001

**No key?** Run `npm run fake` in one terminal and `SARVAM_API_KEY=fake SARVAM_BASE=http://127.0.0.1:9998 npm start` in another. The stand-in only understands sentences like the examples on the page.

## How it works

- **It reads while you talk.** Saaras sends words as you say them. About once a second, Sarvam 105B gets the words since your last pause and returns only what changed.
- **Corrections need no undo.** Each reading starts again from the desk as it stood at your last pause, so "Ravi, no wait, Priya" simply ends as Priya.
- **Code finds the blanks, a model names them.** Plain image code in your browser finds and numbers every box and line. Sarvam Vision reads the print, Gemma says what each number is for, and Clef flags the names it doubts.
- **You press Send.** The buttons open Gmail, your own mail app or your calendar, or make a PDF. Nothing is sent by this app.

## What happens to your data

- The photo of the **blank** form goes to Sarvam. Its docs say uploads can be kept for 45 days. The filled page never leaves your browser.
- What you **type** into a blank never leaves your browser.
- What you **say** goes to Sarvam as sound. Before a language model sees the words, numbers of 6 digits or more are swapped for placeholders. If you pause inside a long number, its first few digits can still get through, so type those instead.
- The server writes nothing to disk.

## Tests

`npm test` runs everything in about 4 seconds, with no key and no cost.
