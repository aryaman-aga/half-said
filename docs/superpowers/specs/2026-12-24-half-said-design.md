# Half-Said: design

**Status: approved 24 Dec, with OK handing over to people's own apps.**

Notes, shopping lists and the front page were added after this was approved. `CLAUDE.md` describes them.

You talk once, and everything you mention starts getting done before you finish the sentence. An email drafts itself, a date lands on a calendar slip, and a photographed paper form fills in, box by box. Change your mind mid-sentence and the work changes with you. Nothing leaves the app until you press OK.

Entry for the Sarvam Year-End Hackathon (25 to 30 Dec 2026), track **Stop Procrastinating**. Solo build.

## The idea that joins the two

A box on a form and the "To" line of an email are the same thing: **a blank that your speech fills**. So there is one engine, not two apps. It listens, keeps a live list of what you want, and updates only what changed.

The two also feed each other. The filled form becomes the attachment on the email you asked for in the same breath.

> "Aarav Sharma, class five… nahi, six. Papa ka naam Rakesh Sharma. Yeh form Ravi sir ko email kar do, no wait, Priya ma'am ko. Aur Friday ko picnic calendar mein daal do."

By the time they reach "Friday", "five" has been rubbed out for "six" and the email is already written to Priya ma'am with the form attached. The calendar slip follows a moment after the last word.

## Goals

1. Work visibly starts while the person is still speaking, and each paper says how early: "started 3.2 s before you finished". That is measured from the first change on that paper to the pause that ended that stretch of speech. It is left off when it is zero.
2. A spoken correction changes only what it should.
3. A real paper form, photographed, comes out as a PDF someone could print, sign and hand in.
4. A judge can try it from a link, with their own voice and their own form.

**Not in version 1:** filling online forms, sending by itself, signing anything, copying your handwriting, PDFs as input, forms longer than one page, languages other than Hindi, English and a mix.

**It fails even if it works when:** it feels like normal dictation that waits for a pause, it writes a wrong name on an official form without flagging it, or anything goes out that the person did not approve.

## What they see

```
 ┌ mic ● "…Ravi sir ko email kar do, no wait, Priya ma'am ko" ───────┐
 └───────────────────────────────────────────────────────────────────┘
 ┌ FORM ───────────────────┐  ┌ EMAIL ─────────────┐  ┌ CALENDAR ────┐
 │ School trip consent     │  │ To  R̶a̶v̶i̶ Priya ma'am │  │ Fri 25 Dec   │
 │ Name   [Aarav Sharma  ] │  │ Trip form attached │  │ Picnic       │
 │ Class  [5̶ 6            ] │  │ Namaste ma'am, …   │  │              │
 │ Father [Rakesh Sharma ] │  │                    │  │              │
 │ Aadhaar[type this one ] │  │ started 3.2 s early│  │ started 0.9 s│
 │ Sign   [you, by hand  ] │  │ [ OK ]             │  │ [ OK ]       │
 └─────────────────────────┘  └────────────────────┘  └──────────────┘
```

A desk with papers on it. **Pencil** means heard but could still change. **Ink** means you paused and it held. A **stamp** means you pressed OK. Corrections are rubbed out and rewritten where you can see them. The stages below use the same words.

Someone without a microphone can type instead, and typed words go through the same path.

## How speech becomes work

1. **Listen.** Saaras v4 realtime (`stream_type=fast`) sends partial words as the person speaks.
2. **Read.** Sarvam 105B Conversations gets the desk as it stood at the last pause, the words said since then, and the earlier words for context. It returns only the changes those new words ask for, one short line each, in the script each blank needs. Lines are used as they stream in.
3. **Apply.** Plain code starts again from the desk at the last pause and applies those changes. So a change that vanishes from the next reading is simply gone.
4. **Work.** Each paper does its own job: draft the body, work out the date, write in the box.
5. **Settle.** At a pause Saaras sends its final transcript. It is read once more, that reading wins, and the result becomes the new starting point.

Every reading covers all the words since the last pause, so "Ravi, no wait, Priya" needs no undo logic. Readings stay short however long the talk or the form gets.

You can also talk **before** the form has finished loading. When its boxes are found, the whole talk is read once more against them and the answers drop in.

### Rules for the desk

| What happened | What the desk does |
|---|---|
| New task | A paper slides in with its own ID. The model sees the IDs, so a later correction names the paper it means |
| Same new task, read again before a pause | Matched by kind and order: the first new email stays the first new email, so Ravi becoming Priya is one email, not two |
| A blank changed | Only that blank and what depends on it is redone. A new recipient changes the greeting, not the body |
| A blank is not mentioned | It stays as it was. Silence never clears anything in ink |
| The person drops a task ("rehne do") | The model must say so with an explicit drop line. The paper is set aside, with undo |
| The person typed in a blank | Their typing wins. Speech never overwrites it |
| The person pressed OK | The paper is locked. They can unlock it by hand, which removes the stamp |
| A spelling changes at the pause but sounds the same | Replaced quietly. No rubbing out, no redraft |
| An old result arrives late | Thrown away. Every job remembers which version of the blanks it was built from |

**Stages:** pencil after one reading, firm after two readings in a row agree, ink after a pause. Free work (dates, boxes) happens in pencil. Drafting an email body costs money, so it starts at firm.

**A talk** runs from pressing the microphone to pressing it again, up to 3 minutes. Papers stay on the desk between talks, until the page is closed.

### The limit that shapes this

Sarvam 105B allows **60 requests a minute for the whole account** on pay-as-you-go. So:

- A reading starts only after three new words, a correction word ("nahi", "no wait", "sorry"), or a short pause. Never closer than 1.2 s apart, and at most 45 a minute. The rest is kept for drafting.
- **One person talks at a time.** Others see "you're next" and can watch a recording of a real run, labelled as a recording.
- Daily and per-visitor caps protect the credits.
- To do: ask on Discord whether hackathon keys get higher limits.

## How a photo becomes a fillable form

Sarvam Vision returns a position for each block of text, but a whole table is one block. It does not say where the empty boxes are. So finding boxes and naming them are separate jobs.

1. **Straighten** (browser). The person drags four corners onto the page. No automatic guess in version 1.
2. **Find the blanks** (browser, plain code). It looks for ruled boxes, table cells, underlines, dotted lines, tick squares, and rows of small squares that take one letter each. Areas with print inside are skipped. Every blank gets a number.
3. **Read the print** (Sarvam Vision Parse), at the same time as step 2.
4. **Name the blanks.** Gemma 4 31B sees the page with the numbers drawn on it, plus the text from step 3. For each number it says what goes there, which script, whether the form marks it as required, and whether it is for office use. It never gives positions, so it cannot place text in a spot that does not exist.
5. **Doubt check.** Clef gives a probability that each name is right. Low ones are highlighted for the person to confirm.
6. **Fix by hand.** Tap to rename a blank, drag to add or move one.

**Writing the answers:**

- **Every name that was heard, not typed, is marked "check spelling"**, in any script. Aarav and Arav sound the same, and an official form must match the person's documents. The form cannot be approved until each one is tapped or retyped.
- Text is drawn by the browser on the page picture, because the browser joins Hindi letters correctly and simple PDF tools often do not. The PDF is that picture.
- Signature, photo, thumbprint and office-use areas are always left empty and labelled.
- After 2 s of silence, Bulbul asks for the next missing answer. The microphone sends silence while it speaks, so it never hears itself.

## What OK does

| Paper | On OK |
|---|---|
| Email | Opens the person's own mail app with address, subject and body filled in. They press Send |
| Calendar | Opens Google Calendar filled in, or downloads a calendar file |
| Form | Locks it and downloads the PDF, ready to print |
| Email with the form attached | Copies the address, then opens the share sheet with the PDF, subject and body. They pick their mail app, **paste the address**, and send |

- **Addresses:** the first time a name is used, the email paper asks for the address. It is typed once and remembered in that browser only.
- **The paste is a real limit.** Mail links cannot carry a file, and share sheets cannot carry an address. Only a connected Gmail account can do both, see Approaches.
- Where there is no share sheet, the PDF downloads, the mail draft opens with the address, and the page says to attach the file.
- **The form is approved first.** OK on the email with an unapproved form opens the form's own check, so the spelling rule cannot be skipped. The email always carries the latest approved PDF.
- Empty blanks the form marks as required are listed before the form can be approved. Other empty ones are only counted.

The app has no power to send, so nothing can go out without the person.

## Privacy

- **Photograph the blank form.** The photo goes to Sarvam. Its docs say Document AI keeps files for 45 days by default (another page says 8). The upload screen says this in one line.
- The **filled** page and PDF are made in the browser and never uploaded.
- **Anything typed into a blank stays in the browser.** The server is told only "filled by hand".
- **ID, bank and card boxes say "type this one"**, and the app never asks for them aloud.
- **If a long number is said anyway,** Saaras has heard it, but a language model does not see it. A number still being said is held back until it ends, pieces split by pauses are joined, and any run of six or more digits, or anything shaped like a PAN, becomes a placeholder. Code puts the real digits in the box. This covers every box, so it does not depend on the box being named correctly.
- **Not covered:** a PAN whose letters are misheard, or a number spread out between other words. The screen asks people to type these.
- Typing a sentence instead of speaking takes the same path, with the same number rule.
- Nothing is written to the server's disk and no transcript text goes into logs. The key stays in `.env` on the server.
- Text on a form is treated as data. The models that read it can only name blanks, and have no tools.

## Approaches

**How it understands speech**

| | Good | Bad |
|---|---|---|
| **A. Re-read since the last pause, and reapply (picked)** | Corrections, late forms and dropped tasks all work the same way. Applying changes is plain code with tests | Many small requests, so the rate limit matters |
| B. One Managed Agent per task | Less code, more Sarvam products | A session runs one turn at a time, so a correction waits or restarts the turn |
| C. Wait for each pause (Dictate live) | Simplest and most accurate | It is dictation. The whole idea is gone. Kept as the fallback |

**What OK does**

| | Good | Bad |
|---|---|---|
| **Hand over to the person's own apps (picked)** | Any judge can use it at once, with no sign-in | They press Send themselves, and paste the address when a form is attached |
| Connect Gmail | One OK sends it: right address, form attached | Every judge must sign in to Google first and trust an unknown app. The Gmail connection through Sarvam is not checked yet |

**What already exists.** [X-Live](https://arxiv.org/abs/2612.14829) (a research system) lets you talk while tasks run, and update or cancel them. In the parts we could read, it does not describe starting before you finish speaking, or asking before a send. [Vaarta](https://devpost.com/software/vaarta-just-talk-we-will-handle-the-form) (a hackathon project) fills scanned forms by Hindi voice. A search summary says its builders report 50 to 70% of fields right on scans; we could not open the page to confirm. Never claim to be the first at either. Voice form filling on its own is not new; doing it live, with corrections, alongside other tasks is the difference.

## Parts

A Node server with no build step and one dependency (`ws`), like Scam Sparring.

| Part | Where | Job |
|---|---|---|
| `server/sarvam.js` | server | the Sarvam calls |
| `server/reader.js` | server | the prompt, and turning streamed lines into blanks |
| `server/desk.js` | server | applying changes, and the stages. Pure functions |
| `server/talk.js` | server | one talk: when to read, holding back numbers, which results are stale, time limits |
| `server/index.js` | server | page files, the socket, the queue, spending caps |
| `public/blanks.js` | browser | finds empty boxes. Pure function on pixels |
| `public/page.js`, `ink.js` | browser | straighten the photo; draw answers and make the PDF |
| `public/app.js` | browser | the desk |

The microphone code from Scam Sparring (`audio.js`, `worklets.js`, `pcm.js`, `listen()`) fits as it is. It was written on 23 Dec, so whether it may be reused depends on the Discord answer. If not, it is rewritten after kickoff.

## Proof that it works

| Measure | Target | If missed |
|---|---|---|
| Word spoken to pencil on the paper, median | under 2 s | Read at clause ends only. If it is still over 3 s, fall back to approach C and say so |
| Corrections that change only the right blank | 27 of 30 recorded sentences | Fix the prompt before adding anything |
| Blanks found and named right with no fixing | 90% across 10 real forms | Make fixing by hand faster, and publish the real number |
| Photo to ready form | under 20 s | Talking already works while it loads |

Real speed is unknown until a key is used. The numbers above are targets, not measurements.

**Tests:** recorded partial transcripts replayed through the desk rules, a stand-in Sarvam server so tests cost nothing, and a folder of real blank forms for box finding.

**Cost:** about ₹2 for a one-minute talk with one form, about ₹4.50 for the full 3 minutes. This is an estimate from the price list on 24 Dec: Saaras ₹0.49 a minute, about 40 readings ₹0.75 a minute, Vision ₹0.50, naming about ₹0.20.

## Build order

One commit day per row. Each row ends with something that runs.

| Day | Done when |
|---|---|
| 25 Dec | Speak, and email and calendar papers write themselves and survive "no wait". Speed measured. A live HTTPS link is up, because phone microphones need one |
| 26 Dec | A photo becomes numbered, named blanks: ruled boxes, table cells, underlines and letter squares only. Tap to rename or add |
| 27 Dec | Speech fills the form, names are flagged, the PDF prints. Scored on the 10 forms |
| 28 Dec | The form attaches to the email, OK hands over, caps and queue on. Then tick squares, dotted lines, the doubt check and spoken questions, in that order |
| 29 Dec | Three other people try it with their own forms. Fix what breaks. Record the video |
| 30 Dec | Submit |

**Cut in this order if late:** the spoken questions, the doubt check, dotted lines, the calendar paper. **Never cut:** corrections while speaking, "check spelling", and the form attached to the email.

**If there is time:** print only the answers, positioned to go onto the original paper form.

**Screens:** the desk is laid out for a laptop first, since that is where judges are likely to open it. On a phone the papers stack. Real blank forms are included, so nobody needs their own to try it.

## Needed from you

1. A Sarvam key in `.env`.
2. Ten real blank forms, photographed on a phone, **by the evening of 25 Dec**. School, bank, post office, housing society, hospital.
3. An account on a host that keeps one Node server always on, with HTTPS. The queue lives in memory, so it must be a single server that does not sleep.
4. Discord answers: is code written before 25 Dec allowed, and do hackathon keys get higher limits?

## Left to the builder

Exact prompts, thresholds, the visual style beyond "pencil, ink, stamp", and the message format between browser and server.
