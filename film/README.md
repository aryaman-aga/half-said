# The Half-Said films

- `half-said-how-to.mp4`: 3 minutes. Shows a person using the app, step by step. **Use this one as the demo.**
- `youtube/`: the 3 minute one in Hindi, Tamil, Telugu, Bengali and Marathi, with caption files, titles, descriptions and upload steps.
- `half-said-demo.mp4`: 25 seconds. A short launch film.

All are 1920 by 1080, 60 frames a second, with sound.

## The how-to

Fill a form from a photo, check it, make the PDF, send the email, answer a letter, speak Tamil.

To rebuild it, run `source/how-to/build.sh`. To change it, edit `film2.js` (picture) or `cut.py` (captions, timing, sound) in the same folder. To record the app again, run `act.py a`, `b` or `c` there. That needs the app on port 3011 with a real Sarvam key.

**What is real.** Every answer, email and question is the real app on real Sarvam models, recorded live on 29 December 2026 and shown at true speed. The clicks, drags and typing were done by a script, in the real page.

**What is staged.**
- All the voices are AI voices, Sarvam's Bulbul: the narrator, the parent, Meera, the Tamil speaker, and the app's own questions. The speakers were fed to the app as its microphone.
- The "phone photo" is a made-up picture of the app's own sample form on a table. The letter is the app's sample. All names and numbers are invented.
- The pointer is drawn larger than life. Captions, close-ups, click sounds and music were added.
- 4.4 seconds of waiting were cut out, in three places.
- Gmail and Google Calendar were kept from opening, so the film shows only what the app says next.

**What went wrong while recording.**
- "Aarav Sharma" vanished from the form and came back in all four recordings where the class followed the name at once. With a 2 second pause after the name it stayed, in the one recording made that way. The film has that pause.
- "form", and later "15 March", showed in the Aadhaar box for about a second each and left by themselves. The close-ups at that moment do not include that box.

## The short film

To rebuild it, run `source/build.sh`. To change it, edit `source/film.js` (picture) or `source/sound.py` (sound).

**What is real.** Every answer, the email, the app's question and "Started 2.6 s before you finished" come from one run of the real app on real Sarvam models, on 29 December 2026. The words and their timing were saved, then played back through the real page so each frame is sharp. The run is not sped up or cut.

**What is staged.**
- The speaker is an AI voice, Sarvam's Bulbul, fed to the app as its microphone. The form is the app's own sample. The school and all names are invented.
- "Your name" in the email was typed, not spoken, while the camera was elsewhere.
- The words flying from the spoken line to the blank, the spoken line itself and the blue underline were added for the film. The example sentence the app shows before an email exists is covered.
- This is the best of five runs. In four of them, this one included, "Aarav Sharma" left the form for a second or two and came back by itself. Here that happened at 9.2 to 10.4 s, while the camera was on the email. In the fifth, class 6 replaced 5 about 8 seconds late.

**Sound.** Voices: Bulbul. Music and effects are made by `sound.py`, so nothing needs a licence. Fonts: Anek Devanagari and Kalam, from Google Fonts.
