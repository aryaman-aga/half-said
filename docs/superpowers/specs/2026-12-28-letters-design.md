# Letters with blanks: design

**What it is.** On the letter page, someone picks a letter, says in Hindi what it should say, and the blanks of an English letter fill in while they talk. Under each English line is the same line in Hindi, so a person who cannot read English can check it. They send it from their own Gmail, mail app or WhatsApp.

**Why.** The user's idea (28 Dec): letters for people who do not know English. Approved from a clickable mock-up the same day ("Build all three").

## What they see

1. `/reply` opens on four papers: School leave, Doctor's report, Birthday wish, I got a letter. The fourth is the page that was there before.
2. The chosen letter, with its blanks empty. They talk. Blanks fill in handwriting, names underlined in red to be checked.
3. A blank still missing at a pause turns yellow, and its question is asked in Hindi, once.
4. With every needed blank filled, the buttons work. School leave leads with email, the other two with WhatsApp.

## Rules

- **The wording is fixed, in `public/letters.js`.** The model only fills blanks. In a trial it turned "my mother" into "your mother" when it wrote the letter itself.
- **Whose letter it is comes from a fixed list** (`RELATIONS`), so "मेरी माँ" and "my mother" always agree.
- **Code works out the days.** The model passes on "tomorrow to friday", code writes "from 29 December to 1 January". A day nobody named is not believed.
- **A name must have been said.** A reason or message must share a word with what was said.
- **The model writes the Hindi first, then the English.** The other way round it lost birthday messages. For a birthday, "उनकी" becomes "आपकी" by code first, because the wish is read by the person it talks about.
- **Every reading gets all their words for this letter**, not just the new ones. It is short, and corrections then need no special rules.
- **What is typed into a blank stays in the browser.** The Hindi line shows it as typed.
- **Nothing is sent by the app.**

## Ways it could be built

| Way | Why or why not |
|---|---|
| **Fixed letter, model fills the blanks** (chosen) | right every time around the blanks, and the Hindi can be read by a person before it goes live |
| The model writes the letter from a type | wrong person ("your mother") in both tries |
| Reuse the paper form engine | it writes Hindi in English letters and does not translate, so every blank would need a second call |

## Left out

Other letters, the other nine languages (the three papers are off for them), printing, changing the Hindi line by hand.

## The person must check

The Hindi wording in `public/letters.js`. A machine wrote it.
