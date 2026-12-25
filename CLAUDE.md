# Half-Said

Talk once, and a photographed paper form, the email that carries it, shopping lists, notes and calendar entries write themselves while you are still speaking. Corrections mid-sentence change the work. Nothing leaves without OK. Solo entry for the Sarvam Year-End Hackathon (25 to 30 Dec 2026), track **Stop Procrastinating**.

**Keep this file current.** Update Status, Decisions and Gotchas in the same change that makes them out of date.

## Status

| Part | State |
|---|---|
| Design and plan | approved and written, in `docs/superpowers/`. Notes, lists and the front page were added later and are described here only |
| Engine and server (`server/`) | built, tested against a stand-in Sarvam |
| Front page and desk (`public/`) | built, checked in the built-in browser at desktop and phone size with a stand-in microphone |
| Screen clean-up (25 Dec) | less text, one main button per paper, one type scale. Checked at 1440, 1280, 1024, 768 and 390 px against a stand-in Sarvam |
| Independent review (24 Dec) | 15 problems found, all fixed. Server fixes have tests, browser fixes were checked by hand or by reading |
| Tested with a real Sarvam key | **`npm run check` only (25 Dec), not the app itself.** Speed is fine: 105B readings took 0.13 to 0.24 s. Form, email, Vision, Gemma (16 of 16 blanks), Clef, Bulbul and Saaras passed. **Lists and notes failed 4 runs out of 4**, see Gotchas |
| Tested with a real microphone, a real form or a real phone | **no** |
| Git repo | public, [aryaman-aga/half-said](https://github.com/aryaman-aga/half-said), first commit 25 Dec |
| Deployed | no |

**Next:** fix or drop lists and notes, talk to the real app with a microphone, then try ten real form photos.

**Not built:** moving a blank by dragging, a recording to watch while queueing, PDF files as input, printing only the answers.

## Commands

| | |
|---|---|
| `npm test` | all tests, about 4 s, costs nothing |
| `npm run check` | calls each model with the real key, times it, checks the answers |
| `npm start` | the app on port 3001 |
| `npm run fake` | stand-in Sarvam on port 9998. Then `SARVAM_API_KEY=fake SARVAM_BASE=http://127.0.0.1:9998 npm start` |

## Map

| File | Job |
|---|---|
| `server/session.js` | one visitor: hears, decides when to read, settles at a pause, drafts, asks. Start here |
| `server/desk.js` | every rule about what speech may change. Pure functions |
| `server/prompts.js` | every prompt, and reading the form names back |
| `server/numbers.js` | hides long numbers from language models. Pure functions |
| `server/sarvam.js` | the Sarvam calls |
| `server/index.js` | page files, the desk socket, the queue, spending limits |
| `public/index.html`, `home.css`, `home.js` | the front page |
| `public/desk.html`, `style.css`, `app.js` | the desk and the talking strip |
| `public/base.css` | colours, type and buttons for both pages |
| `public/desk.js` | what is on the desk now, shared by the screens |
| `public/cards.js`, `form.js` | emails, lists, notes and dates; the paper form |
| `public/page.js`, `blanks.js`, `ink.js` | straighten a photo, find its blanks, write in them |
| `public/handover.js` | mail, calendar and WhatsApp links, the PDF |
| `test/fake-sarvam.js` | stand-in for Sarvam. It matches keywords, it does not understand |

## Rules that must not be broken

1. **Nothing is sent by the app.** Approving hands a finished draft to the person's own mail, calendar or printer.
2. **Never fill a signature, photo, thumbprint or office-use area.**
3. **Every name that was heard, not typed, is flagged "check spelling"** and blocks approving the form until tapped.
4. **Anything typed into a blank stays in the browser.** ID, bank and card boxes ask to be typed. If a long number is spoken, it is held back until it ends, then swapped for a placeholder before a language model sees it.
5. **The filled page is never uploaded.** Only the blank form photo goes to Sarvam.
6. **Nothing is written to disk**, and no transcript text goes into logs.
7. **The Sarvam key lives only in `.env`** on the server.
8. **Never look like an official Sarvam product**, and never claim to be the first.

## Decisions

- **One engine for everything:** a form box, an email's "To" line and a line on a list are all blanks that speech fills.
- **Each reading covers the words since the last pause and returns only changes.** Plain code reapplies them to the desk as it stood at that pause. A full list every time was dropped: it gets slower as the form grows, and one missed line would delete a paper.
- **The model never gives positions on a form.** Code finds and numbers the boxes, the model only names the numbers.
- **The front page tells one story:** fill the form, then email it. Lists and notes come after, as extras.
- **Kept notes live in `localStorage` only.** Speech cannot reach them after a reload.
- **Safety kinds (name, ID, signature) come from the label as well as the model**, see `kindOf`, so one model mistake cannot switch a rule off.
- **Buttons name what happens** ("Make the PDF", "Open my mail app", "Save"). Approving still stamps the paper "OK". The design document calls every one of these "OK".
- **Plain words on screen:** form, blank, email, list, note, date, save, remove. "Desk", "paper", "pencil" and "set aside" are for the code only.
- **Type sizes live in `base.css`** as `--small`, `--body`, `--large` and `--title`. Only the front page's headings and the calendar's number are larger.
- **The form's status and main button stick to the bottom of the form**, because an A4 page is taller than a laptop screen.
- **"Started 0.5 s before you finished" stays, but quiet.** It shows judges the main idea and helps nobody else.
- **A second form starts empty.** Only words said while no form was on the desk are read again for a new one.

## Gotchas

- **Real 105B mixes up lists and notes.** It answered `note1.as=3 litre doodh ; 3 kilo atta` for a list and `note1.as=list` for a note, so `as` is dropped or wrong and list lines are lost. The stand-in never does this, so `npm test` cannot catch it.
- **"Friday" said on a Friday becomes today**, not next week.
- **The key goes in `.env`, never `.env.example`.** The example file is published.
- **Sarvam 105B: 60 requests a minute for the whole account** on pay-as-you-go. One live talker can use most of it, so one person talks at a time.
- **Saaras partials are always plain transcription.** `mode` (codemix, translit) applies to finals only, so "Ravi" may arrive as "रवि" until the pause.
- **Sarvam Vision gives positions per block, and a table is one block.** It cannot tell you where the empty boxes are.
- **Document AI keeps uploads for 45 days by default** (another docs page says 8).
- **Mail links cannot carry a file, and share sheets cannot carry an address.** So an email with the form attached needs one paste.
- **Numbers side by side:** 10 or 12 digits in groups are one number, otherwise a piece of 6 digits or more stands alone. "500, 2000, 3000" still becomes one placeholder, and comes back as said.
- **Still visible to the model:** the first digits of a number said in pieces with pauses over 1.2 s, until 6 digits have been said.
- **A form coming or going must abort the reading in flight** (`#readAgain`), or answers land on the wrong form.
- **The page's CSP blocks inline styles.** Use classes, or set `.style` from a script.
- **A hidden browser tab gets no animation frames and no focus events, and `image.decode()` stalls.** Never wait on frames or focus alone. In the built-in browser, take a screenshot to wake the page.

## Hackathon constraints

- The repo must stay public. Commits count on 5 different days from 25 Dec (IST), so commit every day. Do not backdate commits.
- **Building began on 24 Dec, before kickoff.** The user says this is allowed (25 Dec). Still to ask on Discord: do hackathon keys get higher limits?
