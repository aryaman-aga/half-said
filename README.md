# Half-Said

**Talk, and a paper form fills itself in.** Photograph the form, say the answers, and they appear while you are still speaking. Change your mind mid-sentence and the paper changes too. It also writes the email that carries the form, answers a letter you received, and adds dates to your calendar.

**No English needed for a letter.** Pick school leave, a doctor's report or a birthday wish and say it in Hindi. The blanks of an English letter fill in, with the Hindi under every line, so you know what you are sending.

> "Aarav Sharma, class five, nahi, six. Papa ka naam Rakesh Sharma. Yeh form Ravi sir ko email kar do, no wait, Priya ma'am ko."

**Try it: [halfsaid.onrender.com](https://halfsaid.onrender.com).** If nobody has used it for a while, the app takes up to a minute to wake up.

![A school form and an email, filled in from one spoken sentence](public/preview.jpg)

## Try it in 60 seconds, no microphone needed

1. Open [Fill a form](https://half-said.onrender.com/form) and press **Use a sample form**.
2. Press **Try this example**. It types the sentence above, and more, at talking speed. Watch class 5 become 6, and Ravi sir become Priya ma'am.
3. Tap a name with a red line to confirm its spelling. **Make the PDF** says what is still missing.
4. Open [Letters](https://half-said.onrender.com/reply), pick **School leave**, then **Try this example**.
5. Press **Another letter**, pick **I got a letter**, press **Use a sample letter**, then **Try this example**.

Then press **Start talking** and say it your own way. Five people can talk at once. If more come, you wait for a turn.

## What Sarvam does here

| Model | Its job | Code |
|---|---|---|
| Saaras v4 | hears you, word by word | `listen` in [server/sarvam.js](server/sarvam.js) |
| Sarvam 105B | turns words into changes, writes the emails, and fills the blanks of a letter in English and Hindi | [server/prompts.js](server/prompts.js), [server/session.js](server/session.js), [server/fill.js](server/fill.js) |
| Sarvam Vision (Document AI) | reads the print on forms and letters | `parse` in [server/sarvam.js](server/sarvam.js) |
| Gemma 4 | says what each blank is for, and what a letter asks | [server/prompts.js](server/prompts.js), [server/letter.js](server/letter.js) |
| Clef | flags blanks it doubts, and tells your message from talk in the room | `#isMessage` in [server/session.js](server/session.js) |
| Bulbul v4 Flash | asks for a required answer you left out | `speak` in [server/sarvam.js](server/sarvam.js) |

## How it works

- **It reads while you talk.** About once a second, 105B gets the words since your last pause and returns only what changed.
- **Corrections need no undo.** Each reading starts again from the page as it stood at your last pause, so "Ravi, no wait, Priya" simply ends as Priya.
- **Code finds the blanks, a model names them.** Image code in your browser finds and numbers every box and line, so a model never guesses where to write.
- **Code works out dates.** The last day to answer a letter comes from the letter's own sentence, by code. If the sentence cannot be counted, such as "within 7 working days", you see the sentence and no date.
- **The words of a letter are fixed.** For school leave, a report or a birthday, the model only fills blanks. When it wrote the whole letter, "my mother" became "your mother". Code works out the days, drops a name or a day nobody said, and says "she" for a daughter.
- **You press Send.** The buttons open Gmail, your mail app, WhatsApp or your calendar, or make a PDF. This app sends nothing.

## How well it works

Checked on the real models. Most of these were typed, not spoken.

| What was tried | Result |
|---|---|
| Everyday sentences, written the way the microphone writes them | 41 of 43 right |
| Corrections in the middle of a sentence, nine Indian languages | 18 of 18 |
| Form and email to the right person, nine languages, spoken by an AI voice | 7 of 9, both misses were misheard names |
| Blanks named on five public forms (school, KYC, Aadhaar, hospital, caste certificate), made to look like phone photos | 232 to 237 of 237, over several runs |
| Ticks said and corrected, nine sentences three times each, typed | 27 of 27 |
| Letters read: sender, what it asks, last day | 4 of 4, all invented and cleanly printed |
| Letters with blanks, 54 new sentences, typed | 36 right at once. In 13, a blank was left to ask about or a name to check. 5 were wrong, and the cause of 3 was then fixed |
| First words of the email on screen | 3.1 s before the sentence ended, in one timed run |

**Not tried yet:** phone photos of real paper forms and letters, and the nine newer languages with a native speaker.

**Still goes wrong at times:** rare names are misheard, so every name must be confirmed. A tick can land on the wrong square, so those must be confirmed too. "Bring the projector", taken back later with "no need for it", can leave both sentences in the email.

## What broke, and what we changed

- **One 45-second email became three, and most of the message was lost.** The model rewrote the whole message after every pause and dropped parts. Now code keeps your words, and the model only writes the letter from them.
- **"Usko dhool se allergy hai" went into the teacher's email, and the form's illness box stayed empty.** Now a sentence like that is asked about a second time, with only the form in sight.
- **Talk in the room ended up in the email.** Clef now scores such sentences. On 22 it had not seen, it kept 12 of 12 that belonged and left out 9 of 10 that did not.

## Run it

You need Node 22 or newer and a Sarvam key.

1. `npm install`
2. Copy `.env.example` to `.env` and put your key in it.
3. `npm run check` calls each model once and says what works and how fast.
4. `npm start`, then open http://localhost:3001

**No key?** Run `npm run fake` in one terminal and `SARVAM_API_KEY=fake SARVAM_BASE=http://127.0.0.1:9998 npm start` in another. The stand-in only understands sentences like the examples on the page. Its replies to letters are canned.

## Languages

Speak in Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu or English, or mix in English words. The form fills in English letters. Emails are in English unless you ask, as in "email தமிழில் எழுதுங்க". A reply is in the language of the letter. The three letters with blanks understand Hindi and English only.

## What happens to your data

The same in more detail, for the people who use it: https://halfsaid.onrender.com/privacy/

- The photo of the **blank** form goes to Sarvam. Its docs say uploads are kept for 45 days by default. The filled page never goes to Sarvam.
- The photo of a **letter** you received goes to Sarvam in the same way, with everything printed on it. Cover any number you do not want to share.
- Without signing in, what you **type** into a blank never leaves your browser, and nothing is saved on the server. The browser remembers the name you sign with and the email addresses you use.
- After a form, you are asked whether **this browser** may remember your name, phone and address. If you say yes, the next form offers to fill them in, and asks again first. They are not sent to the app's server or to Sarvam for this. "Forget them" on the form page removes them, and so does pressing Log out.
- You can sign in with Google, with GitHub, or with an ID and a password. You are logged out after 30 minutes without use, and after 12 hours at the latest. Passwords are kept only as scrypt hashes, and a forgotten one cannot be reset yet.
- If you sign in, your account keeps the emails and forms you finish. **ID, bank and card numbers you add are left out of saved forms**, but a number you say in an email is saved with it. You can delete them, or the whole account, at any time.
- What you **say** goes to Sarvam as sound. Before a language model sees the words, numbers of 6 digits or more are swapped for placeholders. If you pause inside a long number, its first few digits can still get through, so type those instead.
- The app never saves or logs what you say. **Sarvam's privacy policy** (July 2026) keeps it for 30 days after its last use by default, and lets it train its models on it unless the account opts out.

## Tests

`npm test` runs everything in about 20 seconds, with no key and no cost.

---

Made for the Sarvam Year-End Hackathon, track Stop Procrastinating. Powered by Sarvam, not made by Sarvam. The school, the company and the people in the samples are invented.
