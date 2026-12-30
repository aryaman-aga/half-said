# Half-Said

Talk once, and a photographed paper form, the email that carries it and calendar entries write themselves while you are still speaking. A letter you received can be answered the same way. Corrections mid-sentence change the work. Nothing leaves without OK. Solo entry for the Sarvam Year-End Hackathon (25 to 30 Dec 2026), track **Stop Procrastinating**.

**Keep this file current.** Update Status, Decisions and Gotchas in the same change that makes them out of date.

## Status

| Part | State |
|---|---|
| Design and plan | approved and written, in `docs/superpowers/`. The front page was added later and is described here only |
| Engine and server (`server/`) | built, tested against a stand-in Sarvam |
| Front page and desk (`public/`) | built, checked in the built-in browser at desktop and phone size with a stand-in microphone |
| Screen clean-up (25 Dec) | less text, one main button per paper, one type scale. Checked at 1440, 1280, 1024, 768 and 390 px against a stand-in Sarvam |
| A page each for form, email and date (27 Dec) | built, at `/form`, `/email` and `/date`, in the same tab (the user's choice). Checked in Chrome at 390, 768, 1024 and 1440 px against a stand-in Sarvam, and wrong-page requests on real Sarvam by typing. **Not tried:** Gmail while signed in, a real phone |
| Answering a letter (28 Dec) | built, at `/reply`, asked for by the user. On real models, in the browser: 4 of 4 invented letters read right (sender, what it asks, last day), one in Hindi, one with a planted instruction, which was ignored. The sample took 3.0 s. **Not tried:** a photo of a real letter. Spoken to once by the user, without a photo: it wrote nothing on screen. Fixed the same day |
| Letters with blanks (28 Dec) | built, at `/reply`: school leave, doctor's report, birthday wish. Asked for by the user, for people who do not know English. On real 105B, typed, 54 sentences it had not been tuned on: 36 right at once, 13 with a blank to ask about or a name to check, 5 wrong. Then the cause of 3 was fixed, and two older sets gave 34 and 31 of 36. The three examples also ran right in the page. Checked in the built-in browser at 390, 768, 1024, 1280 and 1440 px with a stand-in microphone. 17,280 random actions, after one crash was fixed. **Not tried:** a real microphone, a real phone, a native reader of the Hindi |
| Front page redesigned (28 Dec) | two scenes to watch, the four jobs as four papers, privacy as a filled form. Checked in the built-in browser at 375, 768, 1024, 1200 and 1440 px |
| Four faults a cold judge found (28 Dec) | all fixed, in the app and with tests. On real models: an allergy lands on the form 10 of 10, typed. The rest of a name correction now reaches the letter 2 of 2, though the letter keeps what it takes back too, see Gotchas |
| A Tamil tester's three faults (28 Dec) | all fixed, with tests: an 11 digit phone number in the Aadhaar blank, the app's own question as the address, and an email to "Aj" nobody asked for. Replayed on real models in all ten languages, once each: right in 10 of 10, with invented words and a stand-in microphone. The exact "Aj" email never came back, but unasked emails did, and are now blocked. **Not tried:** the fix on a real phone |
| The same tester, second round (29 Dec) | all fixed, with tests: "10 C" heard as the town Thenkasi and written as the address, no question for the name, and the example still in Hindi after choosing Tamil. On real models: the class right in 6 of 6 typed talks, and in one with Bulbul speaking the answers. The form example was right in every language at least once, but Odia lost the date of the picnic in some tries, so that sentence was reworded in Bengali, Gujarati, Odia and Telugu, and the new ones were right, tried once each. **Not tried:** a real voice on a real phone. **No native speaker has read the examples** |
| Trying to break it (28 Dec) | about 22,000 random messages to the engine, floods and odd messages to the server, and the four pages with bad files, fast clicks, two tabs, dead Sarvam, people vanishing. One crash found and fixed (cancelling the only calendar entry). A second reviewer then found 14 more faults, most of them in the first version of these fixes. All fixed, with tests |
| Independent review (24 Dec) | 15 problems found, all fixed. Server fixes have tests, browser fixes were checked by hand or by reading |
| Tested with a real Sarvam key | **yes, by typing (25 Dec).** In the app: sample form read in 3.2 s, then form, email and calendar filled from one sentence, the email 3.1 s before it ended. `npm run check` passes. 105B readings take 0.1 to 0.2 s. 47 everyday sentences, some tried twice: 62 of 67 tries right. **26 Dec:** single tick sentences 24 of 24, corrections after a pause 10 of 12 (food all right, the misses were gender and bus) |
| Accounts (28 Dec) | built: Google sign-in, past emails and forms, sign-off, usage, pricing. Tested with a real local Postgres, a stand-in Google and a stand-in Sarvam. Joined with the five-people, letter and "New email" work the same day, and tried again in the browser with stand-ins. A real Google sign-in works on the live app (28 Dec, the user). So does saving an email with "I'm done, save it" |
| Security check and automatic log-out (29 Dec) | asked for by the user. Every address was tried with every method, signed out, signed in and as someone else, plus other sites, broken logins and database words: 535 checks on a running copy with stand-ins, no hole found. Both live sites use TLS 1.3 with AES-256-GCM, also answer RSA with AES, and refuse TLS 1.0 and 1.1. Added: HTTPS-only header, a stricter page policy, log-out after 30 quiet minutes, and no talking to a database without encryption |
| An ID with a password (29 Dec) | asked for by the user. Tried in the built-in browser at 375 and 1280 px with stand-ins. **Not tried:** making an account on the live site |
| Account and sign-in pages redesigned (28 Dec) | after the user called the first version half-baked. Checked in Chrome at 320, 390, 768, 1024 and 1440 px, signed out, empty and with papers, with a stand-in Google and Sarvam. **Not tried:** a real phone |
| Remembered details (28 Dec) | built, asked for by the user: name, phone and address for the next form, kept in the browser, asked about before saving and before filling. Checked in the built-in browser at 390, 640 and 1280 px with the sample form read by real Sarvam. **Not tried:** a form that asks for the person's own name |
| How it sounds (28 Dec) | built, asked for by the user: form questions in everyday family words, and a choice of formal questions and formal emails in the account. On real models: "அம்மா பேரு என்ன?" 4 of 4, in place of "தாயின் பெயர் என்ன?". Formal emails kept every fact in 4 of 4 in English, and 1 of 1 each in Tamil, Hindi and Marathi. **No native speaker has read the questions**, except the user's own Tamil example |
| Privacy page (29 Dec) | built, at `/privacy`, asked for by the user. Checked in Chrome at 320, 390, 768, 1024 and 1440 px, on the app and on a local copy of the separate front page. What it says about other companies was read on their own pages the same day. **To do by the user:** opt out of training in the Sarvam account, then change that line on the page |
| Lists and notes | **hidden (25 Dec)**: they failed 4 runs out of 4 on real 105B. The code and its tests are still there |
| Nine more languages (28 Dec) | Bengali, Gujarati, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu. On real models, spoken by Bulbul: form and email to the right person 7 of 9 (both misses were misheard names), letters 17 of 18. Mid-sentence corrections, typed: 18 of 18. With a second sentence after a pause, typed once each: Tamil right, but "my" became "your" in Telugu and Marathi, and Bengali added a sentence. Short messages asked for in one of them came back in English, 9 of 30. Fixed: 30 of 30, and 24 of 24 harder ones. **No real speaker has tried them**, and calendar dates, ticks and pauses were not tried in them |
| Phone screen redesigned (28 Dec) | captions, a language menu at the top, New email. Checked in the built-in browser at 320, 390, 1024 and 1280 px with a stand-in microphone. Used on an iPhone by the user the same day |
| Smoother movement (29 Dec) | asked for by the user. Scrolling already ran at 60 frames a second, so the rough part was things snapping: now ink writes itself, pages fade into each other, captions glide, and the front page's papers straighten as they are scrolled in. Checked in Chrome at 320, 390, 768, 1024 and 1440 px, and with motion turned off. **Not tried:** a real phone, Safari |
| Demo films (29 Dec) | made, in `film/`: `half-said-how-to.mp4` (3 minutes, the app used step by step, asked for by the user) and `half-said-demo.mp4` (25 s). Recorded from the real app on real models, with Bulbul voices as the speakers. The long one also has a narrator, captions and an ending in Hindi, Tamil, Telugu, Bengali and Marathi, for YouTube (`film/youtube/README.md`). What is staged is listed in `film/README.md`. **Not listened to by a person yet, and no native speaker has checked the translations** |
| Real microphone | **seven times, by the user.** The second time (28 Dec, screen recording, a 45 s email) gave three emails and lost most of the message. Fixed and replayed with the same words and timing on the real models: one email with everything in it, 3 of 3. The third time (28 Dec, 13:38, iPhone) most words were misheard or were talk in the room, and the first letter came out in Hindi. Fixed and replayed 3 of 3, as far as code can. The fourth time (28 Dec, 14:14, same iPhone) the words were heard well, so noise was the likely cause the third time. The letter said "I want to write an email to Ravi sir that", was not signed, and was hidden by the spoken words. All fixed and replayed. The fifth time (28 Dec, 14:41, iPhone) was the best: right person, a price corrected with "nahi nahi", room talk left out. It lost a request said as the subject, was not signed, and showed "Main" as a person for a moment. All fixed, and replayed 3 times: in one of them the price sentence came out muddled |
| Microphone, sixth time (28 Dec, 15:37, laptop) | the letter lost the price and the complaint after "Hi Rahul". Fixed, and the replay kept all of it. Still clumsy: "The subject of the email is the newspaper" and "Harman is on this side", from a misheard "Aryaman this side". Once it wrote about "the society meeting", copied from an example letter, not seen again in 2 replays |
| Microphone, seventh time (28 Dec, 16:49, laptop, recorded by the user) | the spoken subject was replaced, "I am on this side" and rough grammar stayed in the letter, and the email was not in the account. All fixed. The same words replayed on real 105B with the final code: 2 of 2 right. Live since 17:50. The user then spoke a new email there at 17:51: right person, address and corrected subject, though "Name" showed as a person for a moment. The "Saved" note covered the spoken words, and now shows on the account button |
| Five people at once (28 Dec) | built. On real 105B, five typed talkers for 36 s: all five emails whole and to the right person, updates at most 5.2 s apart, the last letter 0.4 to 2.8 s after the end, 46 requests, none refused. **Not tried:** five real microphones |
| Everyday sentences as the microphone writes them (28 Dec) | 41 of 43 right on real 105B, 19 of 32 before the fixes |
| Tested with a real form (29 Dec) | **not on a real photo yet.** Six public PDFs (two Kendriya Vidyalaya admissions, KYC, Aadhaar, a hospital claim, a caste certificate in Hindi) were turned into pictures with tilt and shadow. On five pages with real models, blanks with the right name: KYC 73 of 88 before, 86 to 88 after. Hospital 28 of 36, then all. Aadhaar 38 of 52, then 49 to 52. The other two were right. Names arrive in 5 to 7 s, before 12 to 14 s. The KYC form was filled by typing and its PDF looked at |
| Tested on a real phone | `/email` on an iPhone, three times on 28 Dec, by the user |
| Four form pictures sent by the user (29 Dec) | pictures from the web, not phone photos. Real models, typed. Job application: 31 of 31 blanks named, every answer right. Insurance: 37 of 37 named (21 blanks found before). Order form: 69 found, with a table, where before every cell was called "office". Answers there still differ from run to run: once "Ship to the same address" went into "Ship'd", and the quantity is often lost. A 256 pixel thumbnail: 11 blanks found of about 25, and the page says the picture is very small |
| Git repo | public, [aryaman-aga/half-said](https://github.com/aryaman-aga/half-said), first commit 25 Dec |
| Moving to Vercel (30 Dec) | **online: https://half-said-app.vercel.app.** Asked for by the user after the deadline, because the app on Render sleeps. With real Sarvam there: the README's five steps right, the sample form read in 4.5 s, and a recorded Bulbul voice heard word for word while the connection was changed mid-sentence. **Not tried:** Google sign-in there, a real microphone, a real phone **The submitted link, https://halfsaid.onrender.com, has opened it since 30 Dec, 16:50 IST,** first by one setting in Render, then by this code |
| Deployed on Render first (26 Dec) | **https://half-said.onrender.com**, still running as the old address, and it sleeps. Sample form, a corrected class and an email that switched from Ravi to Priya all worked there, by typing. The front page, **https://halfsaid.onrender.com**, never sleeps |

**Next:** a Hindi speaker reads `public/letters.js`, then a real phone photo of a paper form.

**Not built:** other letters with blanks, or these three in the nine newer languages, moving a blank by dragging, a recording to watch while queueing, PDF files as input, printing only the answers.

## Commands

| | |
|---|---|
| `npm test` | all tests, about 20 s, costs nothing |
| `npm run check` | calls each model with the real key, times it, checks the answers |
| `npm start` | the app on port 3001 |
| `npm run fake` | stand-in Sarvam on port 9998. Then `SARVAM_API_KEY=fake SARVAM_BASE=http://127.0.0.1:9998 npm start` |

## Map

| File | Job |
|---|---|
| `server/session.js` | one visitor: hears, decides when to read, settles at a pause, drafts, asks. Start here |
| `server/desk.js` | every rule about what speech may change. Pure functions |
| `server/answers.js` | what may count as an answer, in every language: the app's own question, hums, who asked for an email, which blank a number was meant for. Pure functions |
| `server/names.js` | how names sound in Hindi and English letters: wrong names, who is speaking, closings, and the words that only ask for the email. Pure functions |
| `server/prompts.js` | every prompt, and reading the form names back |
| `public/letters.js` | the letters with blanks: every printed word in English and Hindi, the hints and the questions. Shared with the server |
| `public/examples.js` | the example sentence of each page, in all 11 languages |
| `public/filled.js` | such a letter on screen |
| `server/fill.js` | such a letter: what the model is asked, and what code checks and works out. Pure functions |
| `server/letter.js` | what is asked about a photographed letter, and what code checks in the answer. Pure functions |
| `server/numbers.js` | hides long numbers from language models. Pure functions |
| `server/sarvam.js` | the Sarvam calls |
| `server/accounts.js` | signing in with Google or an ID and password, log-out, saved papers, usage, and the database tables |
| `public/signup.js` | what an ID and a password must be like. Shared with the server. Pure functions |
| `public/idle.js` | logs out after 30 minutes without use, across tabs |
| `server/index.js` | page files, the desk socket, the queue, spending limits |
| `public/index.html`, `home.css`, `home.js` | the front page |
| `scripts/build-front.js`, `moved.html` | copies the front page to `front/` for its own address, with its buttons opening the app on Vercel, and pages there that pass old links on |
| `vercel.json`, `api/index.js` | how Vercel runs the app: pages straight from `public/`, talking and accounts through `api/index.js` |
| `public/desk.html`, `style.css`, `app.js` | the desk and the talking strip |
| `public/which.js` | which of the four pages this is, from its address (`/form`, `/email`, `/date` or `/reply`, all `desk.html`), set before anything is drawn |
| `public/account.html`, `account.css`, `account.js` | the account page: past papers, sign-off, usage, pricing |
| `public/privacy.html` | what is kept, where and for how long. Its styles are in `home.css` |
| `public/me.js` | who is signed in, and sending their account a copy of a finished paper |
| `public/details.js` | which blanks ask for the person's own name, phone and address, and what may be remembered. Pure functions |
| `public/base.css` | colours, type and buttons for both pages |
| `public/desk.js` | what is on the desk now, shared by the screens |
| `public/cards.js`, `form.js` | emails and dates (and the hidden lists and notes); the paper form |
| `public/umm.js` | the thinking logo |
| `public/letter.js` | the letter that came: its photo and what it asks. The reply is an ordinary email card |
| `public/page.js`, `blanks.js`, `ink.js` | straighten a photo, find its blanks, write in them |
| `public/handover.js` | mail, calendar and WhatsApp links, the PDF |
| `film/` | the two demo films. `source/build.sh` makes the short one again, `source/how-to/build.sh` the 3 minute one, `source/how-to/languages.sh` its other languages |
| `test/fake-sarvam.js` | stand-in for Sarvam. It matches keywords, it does not understand |

## Rules that must not be broken

1. **Nothing is sent by the app.** Approving hands a finished draft to the person's own mail, calendar or printer.
2. **Never fill a signature, photo, thumbprint or office-use area.**
3. **Every name that was heard, not typed, is flagged "check spelling"** and blocks approving the form until tapped.
4. **Anything typed into a blank stays in the browser, unless they sign in** (rule 6). ID, bank and card boxes ask to be typed. If a long number is spoken, it is held back until it ends, then swapped for a placeholder before a language model sees it.
5. **The filled page never goes to Sarvam.** Only the blank form photo does.
6. **Signed out, nothing is saved on the server.** The browser remembers the name they sign with and the email addresses they use, and, only after they say yes, their own name, phone and address. Signed in, the account keeps finished emails, and filled forms **without ID, bank and card numbers** (`isPrivate`). No transcript or paper text ever goes into logs.
7. **The Sarvam key, the Google secret and the database address live only in `.env`** and in Vercel's and Render's settings.
8. **Never look like an official Sarvam product**, and never claim to be the first.

## Decisions

- **One engine for everything:** a form box, an email's "To" line and a line on a list are all blanks that speech fills.
- **Each reading covers the words since the last pause and returns only changes.** Plain code reapplies them to the desk as it stood at that pause. A full list every time was dropped: it gets slower as the form grows, and one missed line would delete a paper.
- **Spoken words settle after 1.7 s of quiet** (`TIMES.settle`), not at each finished piece from Saaras, which ends one at every breath. Enter still settles at once.
- **Everything spoken stays, as captions (28 Dec, asked for by the user).** Below 1200 px the last two lines show and "Show all" opens the rest, because all of it hid the letter on a phone. From 1200 px it has the side to itself. The box has a fixed height, so no paper moves. It is kept until "New email" or a reload. The engine sends each finished sentence once, as `said`. Typed words are not repeated there.
- **"New email" (and "New date") gives the visitor a new `Session` (28 Dec, asked for by the user),** so nothing late from the old one can arrive. The name and addresses stay. It asks "Clear this?" once if the email was never opened, because there is no way back. The form page has "Use another form" instead.
- **A letter starts in the middle of a sentence** (`#maySketch`): from 7 words of message, then every 5 s, for someone who never pauses. It used to wait for a pause, 27.8 s in one replay, now 11.6 s. `SPARE` keeps 4 drafts a minute for the letters at a pause.
- **"I want to write an email to Ravi sir that" is cut by code** (`withoutAsking`) when the letter is written, also in the Hindi letters English first arrives in. An email to someone else stays, as in "send an email to the client".
- **The logo thinks while the app works** (`umm.js`, 28 Dec, asked for by the user): on an empty letter with "umm…", small beside the words under a letter being changed, and while a form or a photo is read. It is hidden from screen readers and stands still for people who turn motion off.
- **Nothing on screen may come and go.** A further card needs two readings that agree (`steady`), details the model leaves out are kept (`leftOut`), and an old letter stays until the new one is finished (`takeDraft`).
- **Your name and an email address can be said.** A heard address must appear whole in the words (`wasSaid`), and its card says "Check the address".
- **Code keeps the message, not the model (28 Dec).** After a pause, `goOn` adds the person's own words to what the email already says. The model used to write the whole message out again each time, and whatever it left out was lost. The letter prompt sorts out corrections, so nothing is ever taken out of the message.
- **A sentence the reading made nothing of is checked with Clef** (`skipped` in `desk.js`, `#isMessage`). 105B answers "none" to about one real sentence in six, and to talk in the room. Clef scores how likely it was said to someone in the room, and over 0.75 it is left out. On 22 sentences it had never seen: 12 of 12 of the email kept, 9 of 10 of the room left out. No answer means the words are kept.
- **Only words like "Priya ko", "tell Priya", "nahi, Priya" or a bare name choose who an email is for** once its message has begun (`isAddressed`), and never a number. It knows Hindi, English and Marathi. In the other Indian scripts the model decides.
- **An email goes on until someone else or "another email" is named** (`goOn`). "Client ko bhi bata dijiyega" is a request to the reader, not an email to the client (`asksReader`).
- **A new calendar entry needs a title or the word "calendar"** (`goOn`), so "kal 8 tareekh hai" makes none. **While an email is being said it needs the word itself**, because a meeting in a message kept becoming a date card.
- **"Main Rahul bol raha hoon" and "Your Jaju Aryan" name the writer,** by code (`speaking`, `asHeard`, `closing`), in the same breath as the email or before it.
- **"Subject is a quick update." is the subject, word for word, by code** (`namedSubject`, 28 Dec, asked for by the user), up to 8 words said as a sentence of its own. The model used to write its own. A longer one, or "subject hai ki...", follows the next rule.
- **What they say as the subject is part of the message** (`withSubject`). 105B writes it on a `subject` line nobody asked for, which used to be thrown away with everything in it. It also cuts it short, so with "subject hai ki ... content likho" code takes it from the words.
- **"I'm done, save it" keeps an email in the account without opening it anywhere** (28 Dec, asked for by the user: an email they had only written was missing from their history). It shows only when signed in, and the card then says it has not been sent.
- **The letter's grammar is put right** (28 Dec, asked for by the user). The rule in `DRAFT` names "called as" and "since three days", because a general "correct the grammar" left both in, and once lost "tomorrow".
- **"Aryaman this side" is left out of the letter** (`withoutThisSide`), also as the microphone hears it, "I am on this side".
- **"Thanks, Arman" signs an email, unless it is to Arman** (`closing`).
- **After "Regards, Aryaman" the email is finished** (`#signedOff`). What comes next is shown only once Clef has checked it at the pause, also when 105B took it for the message. The limit is `ASIDE`, as everywhere: at 0.5 it lost "aur haan, meri behen bhi nahi aayegi". "Mummy ko mat batana" is still lost there.
- **Letters are written with no randomness** (temperature 0). At 0.3 a letter now and then left out a date.
- **"Isko Priya ko bhej do" sends the form, by code** (`withForm`). An example for it made "jagah ko kar do Rajasthan" fail 5 times in 12.
- **`/reply` opens on four papers** (`data-letters` on the page: pick, photo, filled). The fourth, "I got a letter", is the page that was there before.
- **A letter with blanks has fixed wording, and the model only fills the blanks.** Writing the whole letter, it turned "my mother" into "your mother" in both tries. Whose letter it is comes from a fixed list (`RELATIONS`).
- **Each reading of such a letter gets everything said for it** (`#fill`, `#told`), with the app's questions written in between. It is short, and corrections then need no rules of their own.
- **The model is asked for the Hindi first, then the English.** English first, it dropped birthday messages and wrote about "him" to the person themselves. `toThem` turns उनकी into आपकी before it reads them.
- **Days are worked out by code** (`leaveDays` and `visitDay` in `fill.js`), and a day nobody named is dropped. So is a name that sounds like nothing said.
- **Someone who types is asked for a missing blank too,** on screen, because such a letter cannot go without it.
- **A name said for such a letter is not remembered.** "Love, Papa" must not sign the next email.
- **Their own sign-off is not used in it.** The closing is part of the fixed wording.
- **With no photo given, "I got a letter" is the email page** (`#hasLetter`, `data-letter`). It used to listen and keep the email hidden, and the user took it for broken.
- **Once a photo is given, everything said on `/reply` is the answer,** so 105B is never asked to read it, only to write the letter (28 Dec). The hint keeps its place until the first words, then the email takes it.
- **The last day to answer comes from the letter's own sentence, by code** (`dueOf`), or not at all. "Within 7 working days" and "of receiving this letter" give the sentence and no date. The number, address and dates Gemma copies are dropped unless Sarvam Vision's print has them too (`parseLetter`), so without the print there is no date card.
- **A letter's reference is hidden whole** (`Numbers.keep`). `mask` tidied "THC/26/40817" into "THC/2640817".
- **With a form on the desk, a message nobody asked to send is asked about again with only the form in sight** (`#forForm`, `asksToWrite`). 105B put "dhool se allergy hai" in the email 3 times out of 3 while it could see one. A bare "yes" is replaced by their own words, because it hides what the allergy is.
- **A new name keeps the rest of the correction** (`besidesTheName`): "Imran ko bhejo, aur projector ki zaroorat nahi hai" used to lose the projector.
- **With a form on the desk, an email needs someone to ask for one** (`asksForMail`), and so does a new recipient or date while a question waits. Otherwise a name said for the form became an email. Everyday words of a form ask for nothing: "Ship to", "applied for", "5 March ko", "mera email ... hai", "kahin". More of the message may still arrive as a second email, for `goOn` to join.
- **A number goes only where the words put it** (`#fitting`, `#halfNumber`): into an ID blank only if they named it, never into a name, and the rest of a number goes after its first half without asking the model. If nothing fits, they are told, and the note goes once a number has its blank or they type in the form (`#numberLost`), not at the next pause, because the number is still missing then.
- **A phone number needs 10 digits and an Aadhaar number 12,** or it is marked red and holds back the PDF (`wrongLength`). It is kept as heard, because only the person knows which digit is wrong.
- **The app's own question is cut from what it hears** (`withoutQuestion`), and only the whole of it. "Pita ka naam Rakesh hai" repeats most of "Pita ka naam kya hai?", and an earlier version threw it away.
- **While the class is being asked for, only a class goes there** (`looksLikeClass`, `#answering`). Anything else is dropped, unless they name another blank, and it asks again, 3 times in all. "Later" in their language moves on (`isPassed`).
- **Words that missed the class question are not kept as background** (`isWasted`), or "Thenkasi" came back two answers later as the address.
- **The first question comes after 2.5 s of quiet, before anything is said, and it is the name,** wherever that is on the page. It asks only for "name", because Gemma guessed "the boy's name".
- **An answer to a question about a name goes in that blank,** unless they speak of another one. 105B gave it to the father.
- **A bare name at the start is the student's** (`isUnspoken`). 105B gave "Arun Kumar, class six" to the father 4 times in 4.
- **When Sarvam is down, the page says so** (`isDown`) and does not blame the photo.
- **The model never gives positions on a form.** Code finds and numbers the boxes, the model only names the numbers. It reads them from the page: each blank gets a red tag such as `[12]`, Document AI prints that picture, and the tag lands beside its words. With the plain page as print, Gemma followed the words and slipped by one on crowded forms.
- **A page with more than 40 blanks is named in two halves,** side by side in time (`cutOf`, `part`), and the model is told which blanks share a row. If there is print between the halves, such as the headings of a table, both pictures show it (`halvesOf`).
- **A long table gives its first 6 rows** when the page has more than 90 blanks (`TABLE_ROWS`), or it would use them all up and hide what is under it.
- **A cell of a table is written in, never ticked** (`parseNames`), and a street address is nobody's name (`isAddress`).
- **A page under 350 pixels across is read, with a warning** (`TOO_SMALL`), because some of it does come out right.
- **Squares of one question are one line for the model** (`squaresOf`, `ticksIn`): "Gender [form.25] (write one of: Male / Female)", and code ticks the square. Shown each square, 105B said yes to 30 of them for "Male, unmarried, Indian", and ticked Non-vegetarian for "Veg khata hai" 3 times in 3. Now 27 of 27 on nine sentences, corrections included.
- **Everything under "For office use" is left alone,** also a name or a tick, because the naming prompt says so. Before, the KYC form's office box got filled.
- **A new form forgets what was said for the last one** (`clearForm`), also as background. One person's birth date once landed on the next form.
- **The front page opens on the form,** and a second scene answers a letter. **"Write an email" stays among the buttons at the top** (28 Dec, asked for by the user, after a redesign had moved it down). Dates come after. Mentor feedback on 25 Dec: stay niche.
- **One page file, three uses (27 Dec, asked for by the user).** `which.js` puts `data-for` on the page and the styles, words and example follow it. The form page keeps the whole story, with its email and dates. The email and date pages make only their own kind.
- **What belongs on another page is dropped by code** (`NOT_HERE` in `session.js`), and the person is told at the pause. The prompts do not know about pages, because changing one rule moves others.
- **"Open in Gmail" is the main button on a computer.** It opens Gmail with the email written, and the person presses Send. Really sending would need a Google sign-in, Google's review of the app, and breaking rule 1. Phones do not get it, because there the link opens the inbox, not the email.
- **Starting in one tab stops the person's other tab** (`otherTabs` in `app.js`), and leaving a page gives the turn back. Without both, someone who wrote an email and then opened the form page, in this tab or another, was told "Someone else is talking".
- **Five people can talk at once, the rest queue (28 Dec, the user's choice over paying for Sarvam Pro).** `atOnce` in `index.js`. The time between two readings grows with the number talking (`gap * people`), and one person alone keeps full speed. In a crowd the last readings of a minute are kept for finished sentences, and the last letters for whoever has stopped talking: without that, the letter at the end took 35 to 40 s with five people. With a bigger Sarvam plan, raise `PER_MINUTE` too, and make `gap * people` smaller.
- **Language is one small menu at the top** (28 Dec, the user's choice, in place of a switch beside the microphone). It is set once, and the room by the microphone is for the letter.
- **Lists and notes are hidden in three places:** `HIDDEN` in `session.js` drops them, rule 12 in `prompts.js` skips them, and the pages no longer offer them. Saved ones still show in the browser that saved them, from `localStorage`.
- **A tick that was heard must be confirmed, like a name.** It is marked red and holds back the PDF. A wrong food or allergy tick is easy to miss.
- **Code keeps one of two opposite squares ticked** (`settleOpposites`): veg and non-veg, yes and no, male and female, boy and girl, married and unmarried. Asking the model to do it, by rule or by example, made other ticks worse. Other choices, such as blood groups, can still end up with two ticks, both marked red.
- **Safety kinds (name, ID, signature) come from the label as well as the model**, see `kindOf`, so one model mistake cannot switch a rule off.
- **Buttons name what happens** ("Make the PDF", "Open my mail app", "Save"). Approving still stamps the paper "OK". The design document calls every one of these "OK".
- **Plain words on screen:** form, blank, email, list, note, date, save, remove. "Desk", "paper", "pencil" and "set aside" are for the code only.
- **Movement is plain CSS, with its timings in `base.css`** (`--quick`, `--move`, `--ease`), and no library. Scrolling itself is left to the browser, because taking over the wheel makes a trackpad worse. The papers on the front page only move and never fade in, so a browser that cannot do it shows them as they are.
- **The first letter or date on its own page does not land:** its paper is already lying there as the hint, and landing made it blink. Only the writing fades in.
- **Type sizes live in `base.css`** as `--small`, `--body`, `--large` and `--title`. Only the front page's headings and the calendar's number are larger.
- **The form's status and main button stick to the bottom of the form**, because an A4 page is taller than a laptop screen.
- **"Started 0.5 s before you finished" stays, but quiet.** It shows judges the main idea and helps nobody else.
- **A second form starts empty.** Only words said while no form was on the desk are read again for a new one.
- **`public/preview.jpg` is the picture shown when the link is shared.** It is a screenshot of the hero at 1200 by 630. Take it again if the hero changes.
- **History is online, not in the browser** (the user's choice, 28 Dec), so rules 4 to 6 changed. The database is Neon: free with no time limit. Render's own free one ends after 30 days.
- **The account is one office file** (28 Dec): closed, with papers showing, when signed out, and open when signed in. Everything lies inside it, so nothing floats on the mat. Usage is a bill that comes to ₹0, and pricing is a rate board.
- **The privacy page never says "nothing leaves"** (29 Dec), because voice and photos go to Sarvam. Its question is "Does it leave your browser?", and its warnings come first. Its section on the DPDP Act (asked for by the user) says In place, Partly or Not yet, and never "compliant", which a test checks. Change it in the same change as anything that saves or sends data. A test fails when the browser keeps something new.
- **Signing in is optional and off without its settings.** Judges can use everything without it, and the app keeps working when the database is down.
- **Remembering asks twice** (28 Dec, the user's words: "just ask me first"): after the PDF, before saving, and on the next form, before filling. "Forget them" is on the form page, and logging out forgets too, for shared computers.
- **Only blanks that are plainly the person's own are remembered** (`ownBlanks`). In Indian scripts only the bare word counts, since "father's phone" is written in too many ways to list. A phone must look like a phone (`mayRemember`), so an Aadhaar number typed there is never kept. Another name on the form drops the old phone and address (`merged`).
- **Questions sound like family by default, formal is a choice** (`SPOKEN`, `atHome`). A "short" email style was tried and dropped: it read the same as today's emails.
- **A login ends after 30 minutes without use, after 12 hours at the latest, and usually with the browser** (29 Dec, asked for by the user). The server decides, `idle.js` only shows it. Any use in one tab counts for all, and talking counts. On the form and email pages the work stays and only the copies stop. The remembered name, phone and address stay too, or signed-in people could never use them. Pressing Log out still forgets them.
- **No encryption of our own on top of HTTPS.** HTTPS already is RSA or ECDSA with AES. A second layer in the page would come from the same server, so it would protect nothing more.
- **Accounts are never joined by email address or name.** Google and an ID each make their own, or someone could walk into another person's account.
- **Passwords:** 10 characters or more, no phone numbers or birthdays, kept as scrypt hashes, 10 wrong tries for an ID and then 15 minutes of waiting. An unknown ID and a wrong password get the same answer. There is no reset, because the app cannot send email, and the page says so.
- **Signing in with GitHub was built and taken out the same day** (29 Dec, the user's choice, it was never switched on). The code is in commit 0b412aa. The live database keeps an empty `github_id` column.
- **Google's server flow, not its button script.** No outside script runs on our pages, so the CSP stays as it was.
- **Saved emails say "Opened in Gmail", never "Sent".** The app cannot see whether Send was pressed.
- **Prices are ideas, nothing is charged.** Measured on 27 Dec with nothing cached: an email about ₹0.06 of models, a form ₹0.79. With talking and GST, about ₹0.36 and ₹2.32. Limits per plan are not built.
- **The old address runs on Render's free plan in Singapore.** Every push to `main` goes live there by itself, but not on Vercel. Settings live in Render, not in the repo: `SARVAM_API_KEY`, `TRUST_PROXY=1`, `MAX_TALKS_PER_DAY=60`, `MAX_FORMS_PER_DAY=40`, and for accounts `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- **The front page also has its own free Render static site, https://halfsaid.onrender.com, which never sleeps. That is the link to share, and the one that was submitted.** Build command `node scripts/build-front.js`, publish folder `front`. Its buttons go straight to the app on Vercel.
- **Vercel runs the whole app, not only the pages** (30 Dec, the user asked for the front end). With only the pages there, talking would still wait up to a minute for Render. While Render's app sleeps, it also answers `/robots.txt` with "disallow all", so careful robots never see the app.
- **A page moves to a new connection every 200 s** (`moveMs`, `seat` in `index.js` and `desk.js`), because Vercel's free plan cuts each one after 300 s. The server keeps the work, and the old connection is used until the new one is in. A page nobody has used, or not for 30 minutes, lets its connection go: open ones cost about 2 GB of memory each hour, the free plan gives 360 GB-hours a month, and over it Vercel pauses every site in the account.
- **The app does not ping itself to stay awake.** Render's acceptable use policy bans getting around usage limits, and staying awake all month would use 744 of the 750 free hours that all the user's Render apps share.

## Gotchas

- **Render's free plan sleeps after 15 quiet minutes**, takes up to a minute to wake (14.5 s the one time it was timed), and waking or deploying sets the daily limits back to zero, because they are counted in memory.
- **A Render update can hang, and the app is down while it does.** On 27 Dec it sat at "Deploying..." for 7 minutes, before running any of our code. Cancelling it and choosing Manual Deploy, "Deploy latest commit" fixed it in 33 s. So after every push, check that the app itself answers, not only the front page.
- **Vercel is not joined to GitHub.** Put it up with `vercel deploy --prod` from a clean copy without `.env`. For a few seconds after that the old version still answers, and whoever is talking loses the connection within five minutes, because a visitor cannot move to another version.
- **On Vercel the daily limits and the queue are counted on each machine,** and start again when it does. If many people come at once it may start a second machine, so the limits are looser than on Render.
- **`vercel.json` repeats the headers of `server/index.js`,** because Vercel serves the pages itself. A test fails when they differ.
- **Vercel can refuse a move** when it reaches a machine that does not know the visitor. The page tries again every 2 s until the old connection ends.
- **Wrong passwords are counted in memory,** so a deploy or a sleep forgets them. Fine for one server.
- **After "New email" the papers are numbered from 1 again,** so `keepCopy` puts `desk.round` in the key. Without it, the next email replaced the last one in the account.
- **A number said in an email is saved with it.** Only forms leave out ID, bank and card numbers, so never promise it for emails.
- **The tokens on the account page are a little low.** A reading cut short by a newer one never says how many it used.
- **`isPrivate` leaves out too much on purpose:** any number of nine digits or more, unless the label says phone. What was already written on the photographed paper cannot be left out, and the sign-in page says so.
- **A saved sign-off replaces the draft's last line and name** (`withSignOff`), so the prompt must keep ending emails with a closing word, a comma and `{me}`.
- **Remembered details count as typed,** so speech cannot change them. Tapping the blank can.
- **The tone of an email goes beside the message, not in the rules** (`formalIn`). In the rules, "my daughter" became "her daughter". The English greeting is quoted for English only, because it turned a Tamil letter English.
- **Real Gemma puts Japanese letters in some Odia questions** (3 of 4). `parseNames` drops such a question, so that blank is not asked aloud.
- **Reading a form is as slow as Sarvam's Document AI is that day:** 3.2 s in all on 25 Dec, 13.7 s on 26 Dec, when Document AI alone took 8 to 9 s. After 15 s Gemma goes on without the print. People can talk meanwhile. On 29 Dec, 5 to 7 s.
- **The connection takes about half a second to open on the live site.** `tell` holds messages until then. It used to drop them, so a quick tap on "Use a sample form" waited forever. Localhost hides this.
- **Real 105B mixes up lists and notes.** It answered `note1.as=3 litre doodh ; 3 kilo atta` for a list and `note1.as=list` for a note, so `as` is dropped or wrong and list lines are lost. The stand-in never does this, so `npm test` cannot catch it.
- **Real 105B is bad at looking things up, good at copying.** It put "Friday" on the wrong date 5 times in 6, and mixed up box numbers. So it only names the day and `dayOf` works out the date, and it copies "Father's name [form.3]" with the name first. A bare weekday is the next one, never today. "Agle Friday" is the Friday of next week.
- **The microphone gives Hindi letters, in short pieces.** Typed English letters hide most faults, so try prompts in Devanagari and with pauses inside the sentence.
- **Document AI's print of a form in both languages made Gemma ask for Hindi answers**, 6 times out of 6. The naming prompt now says Hindi only if everything there is in Hindi. Without the print it never happened, so test with it.
- **The first example letter must be in Hindi letters with a full stop, as the microphone writes.** Typed in English letters, one sentence came back in Hindi 7 times in 12. Now 0 or 1. A letter that still stays in Hindi is written once more, before the whole of it is shown (`isUntranslated`). It also teaches "Indian letters in, English out", so a letter in another language ends with "Write the whole email in Tamil." (`inOwn`). An English one must not get such a line.
- **"Hi Rahul" said in the middle of an email cut the letter short,** 7 times in 9, because 105B took the rest for a second letter. `withoutGreeting` leaves it out, since the letter has its own greeting. Then 0 in 9.
- **With garbled words 105B invents recipients:** "attaees ka kaam" gave an email to 28, "saudadi ke renovation" one to Soodadi. Replays differ each time, so do three.
- **105B swaps rare names for famous ones:** चौबे became "Chauhan", गायकवाड़ "Gavaskar". `asHeard` compares how they sound and writes the name out from the Hindi letters. Such a spelling is rough ("Gayakavad").
- **YOUR LAST ANSWER keeps misheard words alive.** Saaras first heard "machhli" for "mujhe", and the fish stayed in the letter. So it is left out once the words it answered have changed (`#lastAnswer`).
- **A stray sound used to end the question.** After it, "தென்காசி" was an address 3 times in 3. While the question waits, 105B puts it in Class.
- **Hint words for Saaras (`keyterms`) did not help** with "ten C", and once turned "தென்காசி" into "3 காசி". That would still count as class 3.
- **Tamil writes s and ch with one letter,** so `latin` reads ச as s unless it is doubled or after ஞ்: Suresh, not Churesh.
- **A name in Tamil letters is written out in English by code** on an English form. An address is not, and sometimes stays in Tamil (1 of 4 on 29 Dec).
- **A long talk uses most of Sarvam's 60 requests a minute,** so the letter at its end can be refused. It waits and tries again for about half a minute. Never run two real-model checks side by side: refusals look like lost words.
- **Still copies example names now and then** ("Sunil sir" once appeared from nowhere). `isBorrowed` drops them unless they were said. A new name in `EXAMPLES` must be added to `EXAMPLE_NAMES`. **Not fixed:** it knows those names only in English and Hindi letters, so a real மீனா or Nair said in Tamil or Malayalam letters leaves "To" empty.
- **The day rule must stay number 4** in `reading()`, because the line above it says "see rule 4".
- **Document AI's print of the KYC page changes from run to run,** and three more pixels of picture changed it too. When it scrambles the Name rows, the names slip by one: 1 fresh print in 3. Telling the model which blanks share a column helped one picture and not another, so it is not in.
- **Left over on tables:** "part number A 40, 1929 model" becomes one number, because `numbers.js` joins them. The model also works out totals nobody said, such as 60 for two at 30.
- **Left over on crowded forms:** of several squares to tick at once, such as "Update: Address, Mobile", some stay empty. Of "Sunita Gupta" only "Sunita" may reach split name blanks. A page of text that is no form still gets a few blanks, marked doubtful. Two long dotted lines on one school form are not found.
- **Clef doubts a few right names too** (6 of 144 at 0.5, against 132 of 135 wrong names caught). A question that names both languages helped on two forms and hurt on two, so it stayed as it was.
- **Real 105B copies whatever the prompt shows it.** Example names landed on real forms, "drop mail1" deleted good emails, plain emails asked for a form. So `reading()` shows only lines that can apply now, examples are earlier chat turns with blanks numbered from 41, and `mayAttach` checks that a form was mentioned.
- **Changing one prompt rule moves others.** Try everyday sentences on the real model several times each, once is not enough. More than about 55 calls a minute gives errors that look like wrong answers.
- **"nahi" makes 105B take back its own last answer.** Shown "Non-vegetarian=yes" as YOUR LAST ANSWER, it heard "nahi, non veg" and wrote no. So `withoutTicks` leaves ticks out of it. Test corrections the way the app reads them: said before, a live reading, then the pause. Single readings passed 48 of 48 while the app was wrong.
- **"Isko Priya ko email kar do" made 105B forget the form** 17 times in 20 (27 Dec), so `withForm` adds it by an exact rule: "isko", "ise", "isse", "yeh" or "this", a person, a sending word, no message after "ki", and nothing else on the desk it could mean. Such a sentence is also read without YOUR LAST ANSWER, because with it the answers just given for the form were lost at the pause. The letter still repeats those answers at times (4 of 10 on 28 Dec).
- **A thing asked for and then not needed can stay in the letter.** "Projector le aaye", then "projector ki zaroorat nahi hai", gives both sentences. An example letter and two other ways of labelling the correction were tried on 28 Dec: each lost facts in other letters.
- **A name already on the form used to vanish for 1 to 2 s, or for good,** when a later reading left it out: 4 of 5 runs for the short film, and 3 of 3 with the Malayalam example. Now `leftOut` keeps it while the words still hold it (29 Dec). The films were not recorded again.
- **Not fixed: words can show in the Aadhaar box for about a second.** "form" from "aur yeh form", and "15 March" while the birth date was being said (29 Dec, one run). They leave by themselves.
- **Still wrong at times:** "Email Meena ko bhejna" after a pause makes a second email unless they say "nahi" first. "Bhej do isko Priya ko", with the verb first, still misses the form.
- **Turning thinking off on `sarvam-105b` is `reasoning_effort: 'none'`,** in lower case. The docs say `None`, which fails. We use `sarvam-105b-conversations`: it did as well and is faster.
- **The key goes in `.env`, never `.env.example`.** The example file is published.
- **Sarvam 105B: 60 requests a minute for the whole account** on pay-as-you-go. One live talker can use most of it, so people talking at once share it, see Decisions.
- **Saaras partials are always plain transcription.** `mode` (codemix, translit) applies to finals only, so "Ravi" may arrive as "रवि" until the pause.
- **Odia is `or-IN` when Saaras listens live and `od-IN` everywhere else.**
- **"Email தமிழில் எழுதுங்க" needs the language's name in its own letters** in `namesLanguage`, or the request is dropped. The voice for every language is one Hindi voice (`VOICE`).
- **Sarvam Vision gives positions per block, and a table is one block.** It cannot tell you where the empty boxes are.
- **Document AI keeps uploads for 45 days by default** (another docs page says 8). Only enterprise contracts can change it.
- **DPDP Act:** its main duties start in May 2027 (sources say the 13th or the 14th). A plan from January 2026 to make it November 2026 had not become law by 9 December. Left to do before then: a private contact address, the notice in Indian languages, a check for a parent, naming someone, and a plan for a leak. Rules 6 and 8 also ask for some records to be kept for a year, while we delete at once, so ask a lawyer.
- **Sarvam's privacy policy (29 July 2026) trains on inputs unless the account opts out,** and keeps them for 30 days after the last use. Its trust center says customer data is never used for others. The page follows the policy, the stricter of the two.
- **Mail links cannot carry a file, and share sheets cannot carry an address.** So an email with the form attached needs one paste.
- **Gmail refuses a long link:** 8,173 characters worked and about 9,000 gave an error page. Over 8,000, `gmailLink` leaves the text out and the page says to copy it.
- **Run `npm test` with nothing heavy beside it.** Three tests that measure time failed while pictures were being read, and passed twice alone.
- **`.claude/launch.json` is in the repo.** Changing it to try something shows up in `git status`.
- **Numbers side by side:** 10 or 12 digits in groups are one number, otherwise a piece of 6 digits or more stands alone. "500, 2000, 3000" still becomes one placeholder, and comes back as said.
- **Still visible to the model:** the first digits of a number said in pieces with pauses over 1.7 s (1.2 s when typed), until 6 digits have been said.
- **The microphone hears the app's voice.** Saaras wrote its question down word for word in all five languages tried. The page stays silent for the voice and a moment after (`tail`), and the server cuts what still gets through.
- **Partials spell numbers out in the person's own script,** so every language needs its digit words in `numbers.js`, or they reach the model unhidden.
- **`\b`, `\w` and `\W` know no Indian letters.** Use `wordOf` in `answers.js`, and look for names that hold the word: को is in कोमल, નામ is in સરનામું (address).
- **`#last.changes` must stay a list,** also for a letter with blanks, which keeps its own in `#last.found`. As an object, a stranger's `clear` message would have taken the server down for everyone (found before it went live).
- **Hindi headings need `line-height` 1.3 or more,** or the marks above the letters are cut off in a box that scrolls.
- **Read such letters by eye, not only by pattern.** A script passed "I will come home" when Sunil was asked to come, and "he" for a daughter.
- **An example letter must say something odd.** With "I miss you" and "I will call in the evening" in an example, 105B put both into other people's wishes. Now it is her voice and a train.
- **"kal chahiye, nahi parson" is put right by code** (`NOT_TOMORROW`). So are "he" for a daughter, a visit "tomorrow", and leave "yesterday".
- **Left over in the letters with blanks:** the reason is sometimes missed, so the app asks. Before an operation becomes "for operation". A few Hindi lines keep an English word. "मम्मी की तरफ से" is not always taken as the sender.
- **105B is shown no "drop"** (`withoutTicks`), or "nahi, picnic rehne do" makes it bring the picnic back.
- **A form coming or going must abort the reading in flight** (`#readAgain`), or answers land on the wrong form.
- **While the captions glide they are short of the end,** so "not at the end" does not mean someone is reading back. Only a scroll upwards does (`isReadingBack` in `app.js`).
- **Pages fade into each other by one inline style in each page,** let through the CSP by its hash (`server/index.js`). In `base.css` it worked 1 time in 12 on a slow connection, because Chrome gives up when any other style file lands first. Change it in every page and in the hash.
- **The page's CSP blocks all other inline styles.** Use classes, or set `.style` from a script.
- **A hidden browser tab gets no animation frames and no focus events, and `image.decode()` stalls.** Never wait on frames or focus alone. In the built-in browser, take a screenshot to wake the page.

## Hackathon constraints

- **It closes at 12 AM IST on 30 Dec, so 29 Dec is the last full day** (their FAQ, read 28 Dec). The final submission form comes through Discord, not the site.
- The leaderboard is 10% of the final score, the judges' review is 90%.
- The repo must stay public. Commits count on 5 different days from 25 Dec (IST), so commit every day. Do not backdate commits.
- **Building began on 24 Dec, before kickoff.** The user says this is allowed (25 Dec). Still to ask on Discord: do hackathon keys get higher limits?
