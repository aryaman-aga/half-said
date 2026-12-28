# Accounts: design

Someone who signs in finds their past emails and filled forms on any device, sets how their emails end, and sees what they used. Everyone else uses Half-Said exactly as before, and nothing of theirs is saved. Approved by the user on 28 Dec 2026.

## Approaches

| | For | Against |
|---|---|---|
| History in the browser | free, no promise to change | gone on another phone |
| **History online (the user's choice)** | follows the person | needs a database, and saved forms leave the browser |

Database: **Neon**, free with no time limit and no card. Render's own free database ends after 30 days, Supabase pauses after a quiet week.
Sign-in: Google's server flow, a redirect and one call from our server. No Google script runs on our pages.

## What is saved, only when signed in

- Name and email address from Google, and the sign-off.
- Emails, when they are opened in Gmail or a mail app: who to, address, subject, text.
- Filled forms, when the PDF is made: a smaller copy, **without the ID, bank and card numbers they added**. What was already on the photographed paper stays.
- Per month: tokens, forms, emails and minutes talked.

The newest 100 emails and 30 forms are kept, and nothing new is saved once the database holds 700 MB. A person can delete one paper, or the account with everything in it.

## Rules

- An email says "Opened in Gmail", never "Sent": the app cannot see that.
- The app must work when the database or Google is down, or not set up at all.
- A login is a random token. The database holds only its hash.
- Nobody can reach another person's papers: every query names the person.

## Pricing, on the account page

Shown as what plans may cost later, with "Enjoy, right now it's on Sarvam". No payment, no limits switched on.
Measured on real Sarvam on 27 Dec, with GST, 30 seconds of talk for an email and 2 minutes for a form: about ₹0.36 an email, ₹2.32 a form.
Free: 3 forms and 10 emails a month (up to ₹11). Plus, ₹99: 15 forms and 50 emails (costs up to ₹53, and ₹2.34 in payment fees).

## Not built

Payments, plan limits, other ways to sign in, search, sending emails.
