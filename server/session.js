// One visitor: hears words, decides when to read them, and keeps the desk. Start here.
import { PHONE } from '../public/ink.js';
import { BLANKS, LETTERS, needed } from '../public/letters.js';
import { apply, CALENDAR, dayOf, emptyDesk, goOn, isStillSaid, leftOut, MAIL_WORD, mark, openLetter, skipped, parseLine, setForm, squaresOf, steady, ticksIn } from './desk.js';
import { asksForMail, isAddress, isClass, isNoise, isOnlyRelation, isParent, isPassed, isUnspoken, looksLikeClass, namesBlank, namesId, saysNo, speaksOf, withoutQuestion } from './answers.js';
import { asHeard, closing, inEnglish, isMyself, isPronoun, latin, plain, speaking, withoutAsking } from './names.js';
import { fillPrompt, parseFill } from './fill.js';
import { letterPrompt, parseLetter } from './letter.js';
import { digitsIn, lastRun, Numbers, startsWithDigit } from './numbers.js';
import { asksToWrite, doubts, draftPrompt, isBorrowed, isForm, LANGUAGES, mayAttach, maySign, namesLanguage, namingPrompt, parseNames, readingPrompt, roomTalk, wasSaid, withForm } from './prompts.js';

const TIMES = {
  gap: 1200, // between two readings, for each person talking
  idle: 300, // no new word for this long is worth a reading
  hold: 1200, // a number hanging at a pause may go on
  settle: 1700, // quiet before spoken words count as finished. People stop for breath in the middle of a sentence
  ask: 2500, // quiet before a missing answer is asked for
  read: 6000, // Sarvam must answer a reading within this
  retry: 1000, // when the budget is used up
  sketch: 5000, // a letter is written again this often for someone who never pauses
  carry: 5000, // words within this may go on with a number the last sentence ended in
  vad: 500, // silence Saaras waits for before it calls a pause
};
const NEW_WORDS = 3;
const SKETCH_WORDS = 7; // enough of a message to start a letter in the middle of a sentence
const SPARE = 4; // drafts a minute kept for the letters at a pause, which matter more
const TALK_MS = 180_000;
const DRAFT_MS = 20_000;
const PRINT_MS = 15_000;
const NAMING_MS = 45_000;
const HIDDEN = /^note/; // lists and notes: the real 105B mixes them up and loses lines, see CLAUDE.md
const NOT_HERE = { email: { event: 'Dates', attach: 'Forms' }, date: { mail: 'Emails' } }; // what each page leaves to the others
const REMEMBERED = 4000; // characters of earlier talk kept as background
const DOUBT = 0.5; // on four real forms this caught 132 of 135 wrong names, and doubted 6 of 144 right ones
const FULL_NUMBER = 10; // digits. Nothing longer is likely to follow
const YEAR = /^(?:19|20)\d\d$/;
const BUSY_TRIES = 5; // when Sarvam says there are too many requests
const DRAFT_TRIES = 26; // about a minute, by when no older request counts any more
const ASIDE = 0.75; // sentences of the email reached 0.72, most room talk starts at 0.77. Better a stray sentence than a lost one
const ASIDE_MS = 1500;
const CLASS_TRIES = 3; // times the class is asked for, when what was heard is no class
const CORRECTION = /(?:^|\s)(?:nahi|nahin|nhi|no|wait|sorry|actually|matlab|balki|instead|ruko|नहीं|नही|मतलब|सॉरी|बल्कि|रुको)[,.]?\s+\S/iu;
const JOINING = /^(?:(?:aur|and|ki|that|और|कि|की)[\s,.।]*)+$/i; // the start of something still to come
const WORDS = /\S+/g;

const PERSON = "(?:father|mother|parent|guardian|husband|wife|spouse|son|daughter|child|student|pupil|applicant|nominee|witness|papa|mummy|pita|mata|पिता|माता|पति|पत्नी|अभिभावक|आवेदक|छात्र|छात्रा|विद्यार्थी)(?:'s|’s)?";
const ONLY_A_PERSON = new RegExp(`^${PERSON}(?:\\s*(?:/|,|or|and|या)\\s*${PERSON})*$`, 'i');

/** The safety rules follow a blank's kind, so they must not depend on a model, or a person, naming it well. */
const kindOf = (label) => (/\bsign|thumb|हस्ताक्षर|स्वाक्षरी|अंगूठ|கையொப்ப|கையெழுத்து|సంతక|ಸಹಿ(?!ತ)|ഒപ്പ്|স্বাক্ষর|দস্তখত|હસ્તાક્ષર|ସ୍ୱାକ୍ଷର|ଦସ୍ତଖତ|ਦਸਤਖਤ|ਹਸਤਾਖਰ/i.test(label) ? 'sign'
  : /photo(?!\s*id)|फोटो|फ़ोटो|புகைப்பட|ఫోటో|ಫೋಟೋ|ಭಾವಚಿತ್ರ|ഫോട്ടോ|ছবি|ফটো|ફોટો|ଫଟୋ|ਫੋਟੋ/i.test(label) ? 'photo'
    : /office use|कार्यालय|அலுவலக பயன்|அலுவலக உபயோக|కార్యాలయ|ಕಚೇರಿ ಉಪಯೋಗ|ഓഫീസ് ഉപയോഗ/i.test(label) ? 'office'
      : namesId(label) && !PHONE.test(label) ? 'id'
        : /name|naam|नाम|नाव|பெயர்|పేరు|ಹೆಸರು|പേര്|নাম|(?<!સર)નામ|ନାମ|ਨਾਮ|(?<!ਸਿਰ)ਨਾਂ/i.test(label) || ONLY_A_PERSON.test(label) ? 'name' : 'text');
const withRules = (field) => (['text', 'number'].includes(field.kind) && kindOf(field.label) !== 'text' ? { ...field, kind: kindOf(field.label) } : field);

/** Sarvam is down, slow or out of credit, so a better photo or saying it again will not help. */
const NO_PLACE = 'You said a number, but not what it is for. Say it again with its name, such as "phone number".';
const isSarvamDown = (error) => Boolean(error.status) || error.name === 'TimeoutError' || error.message === 'fetch failed';

/** Requests allowed in any one minute, shared by every visitor because Sarvam counts the whole account. */
export class Budget {
  #used = {};
  people = 1; // talking now
  constructor(limits, now = Date.now) { this.limits = limits; this.now = now; }
  left(kind) {
    this.#used[kind] = (this.#used[kind] ?? []).filter((at) => at > this.now() - 60_000);
    return this.limits[kind] - this.#used[kind].length;
  }
  take(kind) {
    const ok = this.left(kind) > 0;
    if (ok) this.#used[kind].push(this.now());
    return ok;
  }
}

export class Session {
  #base = emptyDesk(); // the desk at the last pause. Everything here is ink
  #shown = emptyDesk(); // what is on screen
  #numbers = new Numbers();
  #finals = []; // finished sentences not yet settled
  #partial = '';
  #finalAt = 0;
  #before = ''; // everything already settled, long numbers hidden
  #unplaced = ''; // the part of it said when no form was on the desk
  #carry = ''; // digits the last settled words ended in, in case the next words go on
  #last = { answer: '', changes: [] }; // and the words it answered
  #reading = null; // the one request in flight
  #startedAt = 0;
  #readText = '';
  #failures = 0;
  #drafts = new Map(); // email ID to { key, abort }
  #firstAt = new Map(); // paper ID to when it first changed
  #early = {};
  #asking = { text: '', field: undefined, times: 0, done: new Set() }; // the question said aloud, until it is answered
  #justSaid = ''; // the words settled last, for an ID or an email named just before a pause
  #timers = {};
  #forms = 0; // photos sent, so an old one finishing late is ignored
  #gone = new AbortController();
  #ear = null;
  #day = { today: '', language: 'hi-IN' };
  #speaker = ''; // who they said they are, for an email they ask for later
  #signedOff; // the email they last closed with "Regards, Aryaman"
  #page = 'form'; // or email, date or reply. The form page takes the first three
  #letter; // what the letter being answered says
  #hasLetter = false; // until a photo is given, the reply page writes an email like the email page
  #elsewhere; // what they were last told belongs on another page
  #isNumberLost = false; // the line on screen says that a number went nowhere
  #template; // the letter with blanks they chose: { type, knowsMe }
  #told = ''; // everything said for it, with the questions it was asked
  talking = false;
  tone = {}; // from their account: asksFormal, writesFormal

  constructor({ sarvam, send, sendAudio, budget, times, onStop }) {
    Object.assign(this, { sarvam, send, sendAudio, budget, onStop, times: { ...TIMES, ...times } });
  }

  #later(name, ms, run) {
    clearTimeout(this.#timers[name]);
    this.#timers[name] = setTimeout(run, Math.max(0, ms));
  }

  // --- talking ---

  talk({ today, language, typed = false, page = 'form' }) {
    if (this.talking) return;
    this.talking = true;
    this.#page = page;
    this.#elsewhere = undefined;
    this.#isNumberLost = false;
    this.#day = { today, language };
    this.#later('talk', TALK_MS, () => this.stop('time'));
    if (typed) return;
    this.#ear = this.sarvam.listen({
      language,
      onPartial: (text) => this.typing(text),
      onFinal: (text) => this.say(text, this.times.vad),
      onError: () => { this.#ear = null; this.stop('hearing'); },
    });
    this.#later('ask', this.times.ask, () => this.#ask()); // the first question, for someone who waits for it
  }

  audio(chunk) { this.#ear?.send(chunk); }

  async stop(why = 'asked') {
    if (!this.talking) return;
    this.talking = false;
    for (const name of ['talk', 'ask']) clearTimeout(this.#timers[name]);
    const ear = this.#ear;
    this.#ear = null;
    await ear?.end();
    if (this.#gone.signal.aborted) return;
    if (this.#partial.trim()) this.say(this.#partial); else this.#consider();
    this.send({ type: 'stopped', why });
    this.onStop?.();
  }

  close() {
    this.talking = false;
    this.#gone.abort();
    this.#ear?.close();
    this.#ear = null;
    for (const timer of Object.values(this.#timers)) clearTimeout(timer);
  }

  // --- words in ---

  /** Words so far in a sentence that is not finished. */
  typing(text) {
    if (text === this.#partial) return;
    this.#dropOldCarry();
    this.#partial = text;
    clearTimeout(this.#timers.ask);
    this.#echo();
    this.#consider();
    this.#later('idle', this.times.idle, () => this.#consider(true));
  }

  /** A finished sentence. `quiet` is how long ago it really ended. */
  say(text, quiet = 0) {
    this.#dropOldCarry();
    this.#partial = '';
    clearTimeout(this.#timers.idle);
    clearTimeout(this.#timers.ask);
    if (!text.trim()) return this.#consider();
    this.#finals.push(text.trim());
    this.#finalAt = Date.now() - quiet;
    this.#echo();
    this.#consider();
  }

  #dropOldCarry() {
    const { text, field } = this.#asking;
    if (text && field.kind === 'number' && this.#base.papers.form?.blanks[field.n]) return; // half of the number they were asked for, and they are still looking for the rest
    if (!this.#carry || this.#partial || this.#finals.length || Date.now() - this.#finalAt <= this.times.carry) return;
    this.#carry = '';
  }

  #raw() {
    let raw = [...this.#finals, this.#partial].join(' ').trim();
    const { text, field } = this.#asking;
    if (text) raw = withoutQuestion(raw, text, { open: Boolean(this.#partial), isChoice: field.kind === 'tick' });
    if (isNoise(raw)) raw = '';
    return this.#carry && startsWithDigit(raw) ? `${this.#carry}. ${raw}` : raw;
  }

  /** What to show of the words so far. `said` is a sentence that is over, for the page to keep. */
  #echo(said) {
    const hide = (text) => text?.replace(/NUM\d+/g, '••••');
    this.send({ type: 'words', said: hide(said), text: hide(this.#numbers.mask(this.#raw())) });
  }

  // --- reading ---

  /** Decides whether the words so far are worth a reading now, later, or not yet. */
  #consider(quiet = false) {
    if (this.#gone.signal.aborted) return;
    if (JOINING.test(this.#raw())) return;
    const isQuiet = this.#finals.length > 0 && !this.#partial;
    const held = isQuiet ? this.#pauseAt() - Date.now() : 0;
    if (held > 0) this.#later('settle', held, () => this.#consider());
    const settle = isQuiet && held <= 0;
    if (this.#reading) {
      if (this.#reading.settle || !settle) return; // it looks again when that one ends
      this.#reading.abort.abort();
      this.#reading = null;
    }
    if (settle && !this.#raw()) { // only a hum, or the app's own voice
      this.#finals = [];
      if (this.#ear && !this.#asking.text) this.#later('ask', this.times.ask, () => this.#ask()); // it stopped the clock
      return this.#echo();
    }
    if (settle) return this.#read(true);
    const words = this.#numbers.mask(this.#raw(), true);
    if (!words || words === this.#readText) return;
    let same = 0;
    while (same < words.length && words[same] === this.#readText[same]) same++;
    const fresh = words.slice(words.lastIndexOf(' ', same) + 1);
    if (!quiet && !isQuiet && (fresh.match(WORDS)?.length ?? 0) < NEW_WORDS && !CORRECTION.test(` ${fresh}`)) return;
    const { people } = this.budget;
    const early = this.#startedAt + this.times.gap * people - Date.now();
    if (early > 0) return this.#later('read', early, () => this.#consider(quiet));
    if (people > 1 && this.budget.left('read') <= 2 * (people - 1)) return this.#later('read', this.times.retry, () => this.#consider(quiet)); // finished sentences matter more
    this.#read(false);
  }

  /** When the finished sentences so far count as all they wanted to say. */
  #pauseAt() {
    if (this.#ear) return this.#finalAt + this.times.settle;
    const hanging = lastRun(this.#raw()); // Enter was pressed, so only a number may still go on
    return this.#finalAt + (hanging && digitsIn(hanging).length < FULL_NUMBER ? this.times.hold : 0);
  }

  /** What this page leaves to another one, by the name the person is told. */
  #notHere(change) { return NOT_HERE[this.#page === 'reply' && !this.#hasLetter ? 'email' : this.#page]?.[change.blank === 'attach' ? 'attach' : (change.id ?? change.drop).replace(/\d+$/, '')]; }

  async #read(settle) {
    if (this.#template) return this.#fill(settle);
    const isRead = settle && this.#last.words === this.#numbers.mask(this.#raw()); // while they caught their breath
    const isReply = this.#page === 'reply' && this.#hasLetter; // everything said is the answer, so there is nothing to work out
    const asked = this.#halfNumber() ?? (this.#asking.text && this.#asking.field.kind === 'number' && this.#asking.field);
    const isNumber = asked && /^[^\p{L}\p{M}\p{N}]*(?:NUM\d+|\d[\d\s,.-]*)[^\p{L}\p{M}\p{N}]*$/u.test(this.#numbers.mask(this.#raw(), !settle)); // the rest of a number, or the answer to a question about one, needs no model
    if (!isRead && !isReply && !isNumber && !this.budget.take('read')) return this.#later('read', this.times.retry, () => this.#consider(true));
    clearTimeout(this.#timers.read);
    const raw = this.#raw();
    const words = this.#numbers.mask(raw, !settle);
    const reading = { settle, count: this.#finals.length, abort: new AbortController(), shown: this.#shown };
    this.#reading = reading;
    this.#startedAt = Date.now();
    this.#readText = words;
    const isStale = () => this.#reading !== reading || this.#gone.signal.aborted;
    const isAway = (change) => this.#notHere(change) !== undefined;
    const isAwayMail = (change) => isAway(change) && !change.id?.startsWith('event'); // a date on the email page may still be part of the message
    const isSigned = this.#signedOff !== undefined && this.#signedOff === openLetter(this.#base);
    let isChecked = !isSigned; // what comes after "Regards, Aryaman" is not shown before we know it is no talk in the room
    const isUnasked = (change) => change.blank === 'about' && this.#base.papers.form && !openLetter(this.#base) && !asksToWrite(words);
    const { form, ...others } = this.#base.papers;
    const open = openLetter(this.#base);
    const isMailAsked = asksForMail(words) || (open ? saysNo(words) : asksForMail(this.#justSaid) && !Object.keys(others).some((id) => id.startsWith('mail')));
    const isNew = ({ id, blank }) => !others[id] && !(open && ['about', 'subject'].includes(blank)); // more of the message often comes as a second email, see `goOn`
    const isUninvited = (change) => form && ((change.id?.startsWith('mail') && !isMailAsked && (isNew(change) || (change.blank === 'to' && this.#asking.text)))
      || (change.id?.startsWith('event') && !others[change.id] && this.#asking.text && !asksForMail(words) && !CALENDAR.test(words)));
    let isLost = isRead && this.#last.isLost; // a number was said, and no blank fits it
    let isMoved = false; // the model chose the wrong blank or paper, so it must not see that answer again
    const wanted = (changes) => {
      changes = this.#answering(changes.filter((change) => !isUninvited(change)), words);
      if (!settle) changes = changes.filter((change) => !isUnasked(change)); // it may belong on the form, see #forForm
      const all = this.#signed(goOn(this.#base, changes.filter((change) => !isAwayMail(change)), words), words);
      return !isChecked && skipped(this.#base, all, words, true) ? [] : all;
    };
    const on = (changes) => apply(this.#base, withForm(wanted(changes).filter((change) => !isAway(change)), { desk: this.#base, words }));
    const earlier = on(this.#last.changes);
    const isWhole = !this.#partial; // a finished sentence is heard well enough to be believed at once
    const show = (desk, now) => this.#show(isWhole ? desk : steady(desk, reading.shown, earlier, now));
    try {
      const messages = !isReply && !isNumber && readingPrompt({ desk: this.#base, before: this.#before, words, last: this.#lastAnswer(words), asked: this.#asking.text, today: this.#day.today });
      const changes = [];
      let about = ''; // "usko", when a sentence about them was read as an email to them
      const take = (change) => {
        if (isStale()) return;
        if (change.blank === 'about' && isForm(change.value)) Object.assign(change, { blank: 'attach', value: 'form' });
        if (change.blank === 'attach' && !mayAttach({ desk: this.#base, before: this.#before, words })) return;
        if (change.blank === 'address' && !wasSaid(change.value, words)) return;
        if (change.blank === 'to' && (!/\p{L}/u.test(change.value) || isMyself(change.value))) return; // "attaees ka kaam" is no email to 28
        if (change.blank === 'to' && isPronoun(change.value)) return void (about = plain(change.value));
        if (change.blank === 'subject' && !isStillSaid(change.value, words)) return; // the model's own idea
        if (change.blank === 'me' && !maySign(words)) return;
        if (change.blank === 'language' && !namesLanguage(words)) return;
        if (change.blank === 'about' && !closing(words).said) return;
        if (change.value && isBorrowed(change.value, `${this.#before} ${words}`)) return;
        change = asHeard(change, { desk: this.#base, words });
        if (change.id === 'form') {
          if ((isOnlyRelation(change.value) || isAddress(change.value)) && form?.fields.some((f) => f.kind === 'name' && String(f.n) === change.blank)) return;
          const given = change;
          change = this.#fitting(change, words, changes);
          isMoved ||= change !== given;
          if (!change) return void (isLost = true);
        }
        changes.push(change);
        // The lines still to come are taken from the last reading, so nothing blinks out while this one streams in.
        show(mark(reading.shown, on([...this.#last.changes, ...changes])), on(changes));
      };
      if (isReply && !isRead) take({ id: 'mail1', blank: 'about', value: words });
      if (isNumber && !isRead) take({ id: 'form', blank: String(asked.n), value: words.replace(/[\s,.।]+$/, '') });
      const answer = isRead || isReply || isNumber ? this.#last.answer : await this.#lines(messages, reading.abort.signal, take);
      if (isStale()) return;
      const kept = isRead ? this.#last.changes : isReply ? [] : leftOut(this.#base, this.#last.changes, changes, words)
        .filter((change) => !['about', 'subject'].includes(change.blank) || isStillSaid(change.value, closing(words).said));
      changes.unshift(...kept);
      const unasked = settle && (changes.findLast(isUnasked)?.value ?? (about && this.#base.papers.form && closing(words).said.split(/(?<=[.!?।])\s+/).filter((sentence) => ` ${plain(sentence)} `.includes(` ${about} `)).join(' ')));
      if (unasked) {
        const { answers, message } = await this.#forForm(unasked, words, changes);
        if (isStale()) return;
        const isMade = ({ id, blank }) => id?.startsWith('mail') && !this.#base.papers[id] && !message.length && !MAIL_WORD.test(words)
          && blank !== 'attach' && !changes.some((c) => c.id === id && c.blank === 'attach'); // an email only the form answer had asked for
        if (answers.length) changes.splice(0, changes.length, ...changes.filter((change) => !isUnasked(change) && !isMade(change)), ...answers, ...message);
      }
      const letter = settle && !changes.some(isAwayMail) && skipped(this.#base, wanted(changes), words, isSigned);
      if (letter && await this.#isMessage(letter, words)) changes.push({ id: letter, blank: 'about', value: closing(words).said });
      else if (letter && isSigned) changes.length = 0;
      isChecked ||= settle;
      if (isStale()) return;
      this.#reading = null;
      this.#failures = 0;
      const placed = this.#answering(changes.filter((change) => !isUninvited(change)), words);
      isMoved ||= placed.length < changes.length || placed.some((change, i) => change !== changes[i]); // shown its email to Arun Kumar, it never wrote the name down
      this.#last = { answer: isRead ? answer : isMoved ? '' : [...kept.map((c) => `${c.id}.${c.blank}=${c.value}`), answer].join('\n'), changes, words, isLost };
      const next = mark(reading.shown, on(changes), settle);
      const elsewhere = [...changes.filter(isAwayMail), ...wanted(changes).filter(isAway)].map((change) => this.#notHere(change)).at(-1);
      if (settle) this.#speaker = changes.findLast((change) => change.blank === 'me')?.value ?? speaking(words) ?? this.#speaker;
      if (settle && closing(words).me) this.#signedOff = openLetter(next);
      if (settle) this.#settle(next, raw, words, reading.count);
      if (settle && isLost && !Object.values(next.papers.form?.blanks ?? {}).some(({ value }) => /NUM\d/.test(value) && words.includes(value.match(/NUM\d+/)[0]))) {
        this.#numberLost(true);
      } else if (settle && changes.some(({ id, value }) => id === 'form' && digitsIn(this.#numbers.restore(value)).length >= 3)) this.#numberLost(false);
      if (settle && elsewhere !== this.#elsewhere) {
        this.#elsewhere = elsewhere;
        this.send({ type: 'trouble', message: elsewhere ? `${elsewhere} have their own page. Open it from the front page.` : '' });
      }
      show(next, next);
      this.#work();
    } catch (error) {
      if (isStale()) return;
      const isWaiting = this.#failed(error, settle, () => {
        isChecked = true;
        const letter = openLetter(this.#base);
        const kept = mark(this.#shown, on(this.#last.changes.length || !letter ? this.#last.changes : [{ id: letter, blank: 'about', value: words }]), true);
        this.#settle(kept, raw, words, reading.count);
        this.#show(kept);
        this.#work();
      });
      if (isWaiting) return;
    }
    this.#consider();
  }

  /** A reading that failed at a pause is tried again. In the end `keep` makes what is on screen the answer, so one bad patch never loses the person's words. */
  #failed(error, settle, keep) {
    this.#reading = null;
    const isBusy = error.status === 429;
    if (isBusy) this.#startedAt = Date.now() + this.times.gap; // ease off
    if (!settle) return false;
    if (++this.#failures < (isBusy ? BUSY_TRIES : 2)) {
      if (isBusy) this.#later('read', this.times.gap * 2, () => this.#consider());
      return isBusy;
    }
    this.#failures = 0;
    keep();
    this.send({ type: 'trouble', message: isSarvamDown(error) ? 'Sarvam is not answering, so the last part may be missing. Try again in a minute, or type on the page.' : 'The last part may be missing. Check it, or say it again.' });
    return false;
  }

  // --- a letter with blanks ---

  template(type, { knowsMe = false } = {}) {
    if (this.#template) return;
    this.#template = { type, knowsMe };
    const paper = { kind: 'filled', type, blanks: {}, hand: [] };
    this.#base = { papers: { filled1: paper } };
    this.#show(structuredClone(this.#base));
  }

  /** Reads everything said for this letter so far, not just the new words: it is short, and "no, class six" then needs no rule of its own. */
  async #fill(settle) {
    const raw = this.#raw();
    const words = this.#numbers.mask(raw, !settle);
    const all = [this.#told, this.#asking.text && `(The app asked: ${this.#asking.text})`, words].filter(Boolean).join(' ').slice(-REMEMBERED);
    const isRead = settle && this.#last.words === all; // while they caught their breath
    if (!isRead && !this.budget.take('read')) return this.#later('read', this.times.retry, () => this.#consider(true));
    clearTimeout(this.#timers.read);
    const reading = { settle, abort: new AbortController() };
    const count = this.#finals.length;
    this.#reading = reading;
    this.#startedAt = Date.now();
    this.#readText = words;
    const isStale = () => this.#reading !== reading || this.#gone.signal.aborted;
    const desk = (found) => {
      const old = this.#base.papers.filled1;
      const blanks = { ...old.blanks, ...(!old.locked && { ...(!settle && this.#shown.papers.filled1.blanks), ...found }) }; // while they talk, nothing blinks out. Once handed over, nothing changes
      if (blanks.rel?.value === 'self') delete blanks.who;
      return mark(this.#shown, { papers: { filled1: { ...old, blanks } } }, settle);
    };
    const finish = (found) => {
      const next = desk(found);
      if (settle) {
        this.#told = all;
        this.#settle(next, raw, words, count);
      }
      this.#show(next);
    };
    try {
      let { found } = this.#last;
      if (!isRead) {
        let answer = '';
        for await (const piece of this.sarvam.write(fillPrompt(this.#template.type, all), { maxTokens: 800 }, AbortSignal.any([reading.abort.signal, this.#gone.signal, AbortSignal.timeout(this.times.read)]))) answer += piece;
        found = parseFill(this.#template.type, answer, { words: all, today: this.#day.today });
      }
      if (isStale()) return;
      this.#reading = null;
      this.#failures = 0;
      this.#last = { answer: '', changes: [], found, words: all };
      finish(found);
    } catch (error) {
      if (isStale()) return;
      if (this.#failed(error, settle, () => finish(this.#shown.papers.filled1.blanks))) return;
    }
    this.#consider();
  }

  /** The first empty blank not asked for yet: what the letter needs, then what it may leave out. */
  #nextBlank() {
    const { type, knowsMe } = this.#template;
    const { blanks, hand, locked } = this.#base.papers.filled1;
    if (locked || !(Object.keys(blanks).length || hand.length)) return undefined;
    const has = (name) => blanks[name] || hand.includes(name) || (name === 'me' && knowsMe);
    const n = [...needed(type, has, { isSelf: blanks.rel?.value === 'self' }), ...LETTERS[type].may.filter((name) => !has(name))].find((name) => !this.#asking.done.has(name));
    return n && { n, ask: BLANKS[type][n].ask[this.#day.language === 'en-IN' ? 0 : 1] };
  }

  /** "Main Rahul bol raha hoon", then the email, with or without a pause between: it is from Rahul. */
  #signed(changes, words) {
    const speaker = speaking(words) ?? this.#speaker;
    const id = changes.find((change) => change.id?.startsWith('mail') && !this.#base.papers[change.id])?.id;
    return !id || !speaker || changes.some((change) => change.id === id && change.blank === 'me') ? changes : [...changes, { id, blank: 'me', value: speaker }];
  }

  /** The blank that holds the digits they stopped at. The real model gave the rest of an Aadhaar number to the phone blank. */
  #halfNumber() {
    const { fields = [], blanks } = this.#base.papers.form ?? {};
    const half = digitsIn(this.#carry);
    return half.length < 3 ? undefined : fields.find((f) => (f.kind === 'id' || PHONE.test(f.label)) && digitsIn(this.#numbers.restore(blanks[f.n]?.value ?? '')) === half);
  }

  /** What they say to a question about a name or the class goes in that blank, unless they speak of another one.
   *  The real model gave "Arun Kumar" to the father 3 times in 3 when only the name was asked for. */
  #answering(changes, words) {
    const { text, field } = this.#asking;
    const { fields, blanks } = this.#base.papers.form ?? {};
    if (!text || !fields) return changes;
    const blankOf = (change) => (change.id === 'form' ? fields.find((f) => String(f.n) === change.blank) : undefined);
    const isMeant = (change) => speaksOf(blankOf(change).label, words) || (blankOf(change).kind === 'name' && blanks[change.blank] && saysNo(words)); // "no, Ajith" puts a name right
    const isAnswer = (change) => blankOf(change)?.n === field.n;
    if (field.kind === 'name' && !changes.some(isAnswer)) {
      const at = changes.findIndex((change) => blankOf(change)?.kind === 'name' && !isMeant(change));
      return at < 0 ? changes : changes.with(at, { ...changes[at], blank: String(field.n) });
    }
    if (!isClass(field)) return changes;
    const good = changes.filter((change) => !isAnswer(change) || looksLikeClass(change.value, words));
    return good.some((change) => isAnswer(change) || (blankOf(change) && isMeant(change))) ? good : good.filter((change) => !['text', 'name'].includes(blankOf(change)?.kind));
  }

  /** A change to the form that its blank can take, or nothing. The real model once gave half a phone number to the Aadhaar blank,
   *  and a phone number as a father's name. If a number was asked for, that is what it is. */
  #fitting(change, words, changes) {
    const { fields } = this.#base.papers.form ?? { fields: [] };
    const field = fields.find((f) => String(f.n) === change.blank);
    if (field?.kind === 'name' && field.letters === 'Latin' && /[\u0900-\u0d7f]/.test(change.value)) change = { ...change, value: inEnglish(change.value) }; // the real model leaves about half of them in Tamil
    const value = this.#numbers.restore(change.value);
    const said = this.#asking.text ? words : `${this.#justSaid} ${words}`; // "Aadhaar later" is not about the number asked for since
    const isFree = ({ n }) => !this.#base.papers.form.blanks[n] && !changes.some((c) => c.id === 'form' && c.blank === String(n));
    if (field?.kind === 'name' && !/\d/.test(value) && !this.#asking.text && isFree(field) && isUnspoken(field.label, said)) {
      const own = fields.find((f) => f.kind === 'name' && !isParent(f.label)); // a bare name at the start is whose form it is. The real model once chose the father, 4 times in 4
      if (own && own.n < field.n && isFree(own)) return { ...change, blank: String(own.n) };
    }
    const isNumber = /\d{3}/.test(value.replace(/[\s,.-]/g, ''));
    if (!field || !isNumber) return change;
    const isPan = /[a-z]{4}/i.test(value);
    const had = digitsIn(this.#numbers.restore(this.#base.papers.form.blanks[field.n]?.value ?? ''));
    const isMore = this.#carry && had && digitsIn(value).startsWith(had); // the next digits of a number they pause in
    const isNamed = namesId(said) || PHONE.test(field.label) || (!PHONE.test(words) && namesBlank(field.label, said));
    const fits = field.kind === 'id' ? isPan || isMore || isNamed : field.kind !== 'name';
    if (fits) return change;
    const named = fields.filter((f) => isFree(f) && (f.kind === 'id' ? namesBlank(f.label, said) : PHONE.test(f.label) && PHONE.test(said)));
    if (named.length === 1) return { ...change, blank: String(named[0].n) };
    const asked = this.#asking.text && this.#asking.field;
    const blank = String(asked?.n);
    return asked?.kind === 'number' && !changes.some((c) => c.id === 'form' && c.blank === blank) ? { ...change, blank } : undefined;
  }

  /** Says that a number went nowhere, and takes the note back once a number has its blank. */
  #numberLost(isLost) {
    if (isLost || this.#isNumberLost) this.send({ type: 'trouble', message: isLost ? NO_PLACE : '' });
    this.#isNumberLost = isLost;
  }

  /** Asks about a message nobody asked to have written once more, with only the form on the desk. The real model finds the blank then. */
  async #forForm(about, words, changes) {
    const none = { answers: [], message: [] };
    const { form } = this.#base.papers;
    const said = about.split(/(?<=[.!?।])\s+/).filter((sentence) => isStillSaid(sentence, words)).join(' '); // it may repeat older answers
    if (!said || !this.budget.take('read')) return none;
    const isOpen = ({ id, blank }) => id === 'form' && !form.blanks[blank] && !changes.some((c) => c.id === 'form' && c.blank === blank)
      && form.fields.some((f) => String(f.n) === blank && ['text', 'number', 'date'].includes(f.kind)); // names and ticks it found the first time
    const found = [];
    try {
      await this.#lines(readingPrompt({ desk: { papers: { form } }, before: '', words: said, last: '', today: this.#day.today }), this.#gone.signal, (change) => found.push(change));
    } catch { return none; }
    const id = changes.findLast((change) => change.blank === 'about')?.id;
    const kindOf = (blank) => form.fields.find((f) => String(f.n) === blank).kind;
    const parts = said.replace(/[.!?।]+$/, '').split(' ');
    const own = (isPronoun(parts[0]) ? parts.slice(1) : parts).join(' ');
    const isBare = ({ blank, value }) => kindOf(blank) === 'text' && /^(?:yes|haan|ha|हाँ|हां)$/i.test(value.trim()); // "yes" hides what the allergy is
    const answers = found.filter(isOpen).map((change) => (own && isBare(change) ? { ...change, value: own } : change));
    const holds = (text) => answers.some(({ value }) => isStillSaid(value.replace(/^yes, /i, ''), text));
    const beside = said.split(/(?<=[.!?।])\s+/).filter(holds).flatMap((sentence) => sentence.split(/,|\s(?:aur|and|और)\s/iu)).map((part) => part.trim())
      .filter((part) => part.split(' ').length > 2 && !holds(part)).join(', '); // "allergy hai aur bus nahi chahiye": nothing said may vanish
    const more = found.find((c) => c.blank === 'about')?.value ?? beside;
    return { answers, message: id && more ? [{ id, blank: 'about', value: more }] : [] };
  }

  /** The real model answers "none" to one real sentence in six, and to talk in the room. When nobody can tell, the words are kept. */
  async #isMessage(letter, words) {
    const { to, about } = this.#base.papers[letter].blanks;
    const [state, question] = roomTalk({ to: to?.value, about: about.value }, words);
    const { aside } = await this.sarvam.decide(state, question, [], AbortSignal.any([this.#gone.signal, AbortSignal.timeout(ASIDE_MS)])).catch(() => ({}));
    return !(aside > ASIDE);
  }

  /** The last answer, to keep its wording. Not once Saaras has put other words in place of those it answered: "machhli" stayed in a letter that way. */
  #lastAnswer(words) {
    const heard = this.#last.words?.replace(/\S+$/, '').trim() ?? '';
    return words.startsWith(heard) ? this.#last.answer : '';
  }

  /** Streams an answer and hands over each line that is a change. Returns the whole text. */
  async #lines(messages, signal, onChange) {
    let text = '';
    let seen = 0;
    const take = (end) => {
      const change = parseLine(text.slice(seen, end));
      seen = end + 1;
      if (!change || HIDDEN.test(change.id ?? change.drop)) return;
      if (change.blank === 'when') change.value = dayOf(change.value, this.#day.today) ?? '';
      for (const each of ticksIn(this.#base.papers.form, change)) onChange(each);
    };
    for await (const piece of this.sarvam.write(messages, { maxTokens: 3000 }, AbortSignal.any([signal, this.#gone.signal, AbortSignal.timeout(this.times.read)]))) {
      text += piece;
      for (let end; (end = text.indexOf('\n', seen)) >= 0;) take(end);
    }
    take(text.length);
    return text;
  }

  /** A pause: this reading becomes the new starting point. */
  #settle(desk, raw, words, count) {
    const { text, field, times } = this.#asking;
    const { blanks, hand } = desk.papers.form ?? {};
    const isMissed = text && blanks && isClass(field) && !blanks[field.n] && !hand.includes(String(field.n)) && !isPassed(words);
    const isWasted = isMissed && JSON.stringify(desk.papers) === JSON.stringify(this.#base.papers); // left in the background, Thenkasi came back later as the address
    this.#base = desk;
    if (!isWasted) this.#before = `${this.#before} ${words}`.trim().slice(-REMEMBERED);
    if (!desk.papers.form) this.#unplaced = `${this.#unplaced} ${words}`.trim().slice(-REMEMBERED);
    const end = lastRun(raw, 2);
    this.#carry = digitsIn(end).length >= FULL_NUMBER || YEAR.test(end) ? '' : end;
    this.#finals.splice(0, count);
    this.#echo(words);
    this.#last = { answer: '', changes: [] };
    this.#readText = '';
    this.#justSaid = words;
    if (isMissed && times < CLASS_TRIES) this.#asking.done.delete(field.n); // it goes on waiting. A stray sound once ended the question, and then "ten C", heard as Thenkasi, was an address
    else if (digitsIn(this.#carry).length < 3 || !blanks?.[field?.n]) this.#asking.text = ''; // or the rest of the number asked for is still to come
    for (const [id, at] of this.#firstAt) {
      if (id in this.#early || !at) continue;
      const seconds = Math.round((this.#finalAt - at) / 100) / 10;
      if (seconds > 0) this.#early[id] = seconds;
      this.#firstAt.set(id, 0); // measured once
    }
    if (this.#ear || this.#isTypedLetter) this.#later('ask', this.#finalAt + this.times.ask - Date.now(), () => this.#ask());
  }

  #show(desk) {
    this.#shown = desk;
    for (const [id, paper] of Object.entries(desk.papers)) {
      if (!this.#firstAt.has(id) && Object.keys(paper.blanks).length) this.#firstAt.set(id, Date.now());
    }
    for (const id of this.#firstAt.keys()) {
      if (!desk.papers[id]) { this.#firstAt.delete(id); delete this.#early[id]; }
    }
    const papers = structuredClone(desk.papers);
    for (const { blanks } of Object.values(papers)) {
      for (const blank of Object.values(blanks)) {
        for (const part of ['value', 'was', 'hi']) if (blank[part]) blank[part] = this.#numbers.restore(blank[part]);
      }
    }
    this.send({ type: 'desk', papers, early: this.#early });
  }

  // --- work on each paper ---

  /** Starts, restarts or stops email drafts to match the desk. */
  #work() {
    for (const [id, draft] of this.#drafts) {
      if (!this.#shown.papers[id]) { draft.abort.abort(); this.#drafts.delete(id); }
    }
    for (const [id, paper] of Object.entries(this.#shown.papers)) {
      if (paper.kind !== 'mail' || paper.dropped || paper.locked || paper.hand.includes('body')) continue;
      const { about, subject, attach, language } = paper.blanks;
      const used = [about, subject, attach, language].filter(Boolean);
      if (!(about || attach) || (used.some((b) => b.stage === 'pencil') && !this.#maySketch(id, paper.blanks))) continue;
      const key = JSON.stringify([this.#letter?.about, ...used.map((b) => b.value.replace(/[\s.,।]+/g, ' ').trim())]); // a full stop is no reason to write it again
      if (this.#drafts.get(id)?.key !== key) this.#draft(id, key, { about: about?.value, to: paper.blanks.to?.value, subject: subject?.value, attach: Boolean(attach), language: language?.value, letter: this.#letter });
    }
  }

  /** Whether a message still being said is worth writing out now, so that someone who never pauses sees the letter grow. */
  #maySketch(id, { about, to }) {
    const old = this.#drafts.get(id);
    return about && (withoutAsking(about.value, to?.value).match(WORDS)?.length ?? 0) >= SKETCH_WORDS
      && (!old || (old.done && Date.now() - old.at > this.times.sketch)) && this.budget.left('draft') > SPARE + this.budget.people - 1;
  }

  async #draft(id, key, facts) {
    this.#drafts.get(id)?.abort.abort();
    const draft = { key, at: Date.now(), abort: new AbortController() };
    this.#drafts.set(id, draft);
    this.send({ type: 'draft', id, again: true }); // what is on the card is out of date from now on
    for (let tries = 0, most = 2; tries < most; tries++) {
      try {
        const { people } = this.budget;
        const isKept = this.talking && people > 1 && this.budget.left('draft') <= people; // for those who have finished
        if (isKept || !this.budget.take('draft')) throw Object.assign(new Error('budget'), { status: 429 });
        let text = '';
        const letter = () => this.#numbers.restore(facts.language ? text : text.replace(/[\u0900-\u0963]+/g, latin)); // a "बेटा" left in an English one
        const isUntranslated = () => !facts.language && text.match(/[\u0900-\u0963\u0980-\u0d7f]+/g)?.length > 2; // any Indian script. Now and then the model just copies
        const signal = AbortSignal.any([draft.abort.signal, this.#gone.signal, AbortSignal.timeout(DRAFT_MS)]);
        for await (const piece of this.sarvam.write(draftPrompt({ ...facts, isFormal: this.tone.writesFormal }), { maxTokens: 2000 }, signal)) {
          text += piece;
          if (this.#drafts.get(id) === draft && !isUntranslated()) this.send({ type: 'draft', id, text: letter() });
        }
        if (this.#drafts.get(id) !== draft) return;
        if (isUntranslated() && !tries) continue;
        draft.done = true;
        return this.send({ type: 'draft', id, text: letter(), done: true });
      } catch (error) {
        if (error.status === 429) { // a long talk uses up most of the minute, and the letter at its end matters most
          most = DRAFT_TRIES;
          await new Promise((resolve) => setTimeout(resolve, this.times.gap * 2));
        }
        if (this.#drafts.get(id) !== draft || this.#gone.signal.aborted) return;
      }
    }
    this.send({ type: 'draft', id, failed: true });
  }

  redraft(id) {
    this.#drafts.get(id)?.abort.abort();
    this.#drafts.delete(id);
    this.#work();
  }

  // --- what the person does by hand ---

  /** Changes a paper on screen and at the last pause. A paper still in pencil is kept as it stands. */
  #touch(id, change) {
    if (!this.#shown.papers[id]) return;
    this.#base.papers[id] ??= mark(this.#shown, { papers: { [id]: this.#shown.papers[id] } }, true).papers[id];
    change(this.#base.papers[id]);
    if (this.#shown.papers[id] !== this.#base.papers[id]) change(this.#shown.papers[id]);
    this.#show(this.#shown);
  }

  /** The person typed in a blank. What they typed stays in the browser. */
  hand(id, blank) {
    this.#touch(id, (paper) => { if (!paper.hand.includes(blank)) paper.hand.push(blank); });
    if (id === 'form') this.#numberLost(false);
  }

  lock(id, on) {
    this.#touch(id, (paper) => { paper.locked = on; delete paper.dropped; });
    const draft = this.#drafts.get(id);
    if (on && draft && !draft.done) { draft.abort.abort(); this.#drafts.delete(id); } // an approved letter must not change
    if (!on) this.#work();
  }

  setAside(id, on) { this.#touch(id, (paper) => { if (on) paper.dropped = true; else delete paper.dropped; }); }

  /** Names a blank by hand, or adds one that was missed. The same name again means "yes, that is right". */
  field(n, label) {
    this.#touch('form', ({ fields }) => {
      const i = fields.findIndex((f) => f.n === n);
      if (fields[i]?.label === label) return void delete fields[i].doubt;
      const named = { n, label, kind: kindOf(label), letters: /\p{Script=Devanagari}/u.test(label) ? 'Devanagari' : 'Latin', required: false };
      if (named.kind === 'text' && fields[i]?.kind === 'name') named.kind = 'name'; // a new label never switches the spelling check off
      if (i < 0) fields.push(named); else fields[i] = named;
    });
  }

  // --- a letter to answer ---

  /** Reads a photographed letter, then starts the reply to whoever sent it, and a date for the last day to answer. */
  async letter({ photo, language, today }) {
    const within = (ms) => AbortSignal.any([this.#gone.signal, AbortSignal.timeout(ms)]);
    this.#hasLetter = true;
    this.send({ type: 'letter', state: 'reading' });
    try {
      const text = await this.sarvam.parse(Buffer.from(photo.split(',')[1], 'base64'), within(PRINT_MS)).catch(() => '');
      const facts = parseLetter(await this.sarvam.see(letterPrompt({ text: text.slice(0, 12_000), image: photo, language }), within(NAMING_MS)), text);
      if (this.#gone.signal.aborted) return;
      if (!facts.from && !facts.wants) throw new Error('nothing was read');
      const { from, email, about, short, reference, due } = facts;
      this.#letter = Object.fromEntries(Object.entries({ about, short }).filter(([, value]) => value).map(([name, value]) => [name, this.#numbers.mask(value)]));
      if (reference) this.#letter.reference = this.#numbers.keep(reference);
      const isWritten = Object.values(LANGUAGES).includes(facts.language) && facts.language !== 'English';
      const isAhead = due && due >= today;
      const changes = [
        from && { id: 'mail1', blank: 'to', value: from }, email && { id: 'mail1', blank: 'address', value: email },
        isWritten && { id: 'mail1', blank: 'language', value: facts.language },
        isAhead && { id: 'event1', blank: 'what', value: `Last day to answer ${from ?? 'the letter'}` }, isAhead && { id: 'event1', blank: 'when', value: due },
      ].filter(Boolean);
      this.#base = mark(this.#base, apply(this.#base, changes), true);
      const shown = mark(this.#shown, apply(this.#shown, changes));
      for (const { id, blank } of changes) if (shown.papers[id]?.blanks[blank]) shown.papers[id].blanks[blank].stage = 'ink'; // read, not still being said
      this.#show(shown);
      this.#firstAt.set('event1', 0); // it came from the letter, so it is no work done while they talk
      if (!shown.papers.mail1?.blanks.about) this.#firstAt.delete('mail1'); // that starts with their first words
      this.send({ type: 'letter', state: 'ready', facts });
      this.#work();
    } catch (error) {
      this.#hasLetter = false;
      if (!this.#gone.signal.aborted) this.send({ type: 'letter', state: 'failed', isDown: isSarvamDown(error) });
    }
  }

  // --- the form ---

  /** Takes the form off the desk, with every answer meant for it. */
  clearForm() {
    this.#forms++; // one still being read is ignored
    if (this.#base.papers.form) this.#unplaced = this.#before = this.#justSaid = ''; // the next form may be for someone else
    Object.assign(this.#asking, { text: '', field: undefined, times: 0 });
    this.#asking.done.clear();
    this.#firstAt.delete('form');
    delete this.#early.form;
    for (const desk of [this.#base, this.#shown]) delete desk.papers.form;
    this.#readAgain();
    this.#show(this.#shown);
  }

  /** The form came or went, so a reading that has not finished was asked about the wrong desk. */
  #readAgain() {
    this.#reading?.abort.abort();
    this.#reading = null;
    this.#readText = '';
    this.#last = { answer: this.#last.answer.replace(/^.*\bform\.\d.*$/gm, '').trim(), changes: this.#last.changes.filter((c) => c.id !== 'form') };
    this.#later('read', 0, () => this.#consider(true));
  }

  /** `marked` holds one picture of the numbered page, or two when it is crowded. Each blank says which `part` it is on. */
  async form({ marked, blanks, language = this.#day.language }) {
    this.clearForm();
    const run = this.#forms;
    const isStale = () => run !== this.#forms || this.#gone.signal.aborted;
    const within = (ms) => AbortSignal.any([this.#gone.signal, AbortSignal.timeout(ms)]);
    this.send({ type: 'form', state: 'reading' });
    try {
      const names = await Promise.all(marked.map(async (image, part) => {
        const here = blanks.filter((b) => (b.part ?? 0) === part);
        if (!here.length) return '';
        // The print comes with the numbers in it, each beside its words. Without it, Gemma can still read the picture, only less well.
        const text = await this.sarvam.parse(Buffer.from(image.split(',')[1], 'base64'), within(PRINT_MS)).catch(() => '');
        return this.sarvam.see(namingPrompt({ text: text.slice(0, 12_000), blanks: here, image, language, isFormal: this.tone.asksFormal }), within(NAMING_MS));
      }));
      const fields = parseNames(names.join('\n'), blanks).map(withRules);
      if (isStale()) return;
      if (!fields.some((f) => f.label)) throw new Error('nothing was named');
      this.#base = setForm(this.#base, fields);
      this.#show(setForm(this.#shown, fields));
      this.send({ type: 'form', state: 'ready' });
      this.#catchUp().then(() => { if (this.#ear) this.#later('ask', this.times.ask, () => this.#ask()); });
      this.#readAgain(); // words not yet settled now have somewhere to go
      const sure = await this.sarvam.decide('A paper form. Every place to fill has a red number.', doubts(fields), marked, within(NAMING_MS)).catch(() => ({}));
      if (isStale() || !Object.values(sure).some((p) => p < DOUBT)) return;
      this.#touch('form', (paper) => { for (const f of paper.fields) if (sure[`b${f.n}`] < DOUBT) f.doubt = true; });
    } catch (error) {
      if (!isStale()) this.send({ type: 'form', state: 'failed', isDown: isSarvamDown(error) });
    }
  }

  /** Reads what was said before the form arrived once more, now that it has somewhere to go. */
  async #catchUp() {
    if (!this.#unplaced || !this.budget.take('read')) return;
    const run = this.#forms;
    const words = this.#unplaced;
    let isLost = false;
    try {
      const changes = [];
      await this.#lines(readingPrompt({ desk: this.#base, before: '', words, last: '', today: this.#day.today }), this.#gone.signal, (change) => {
        if (change.id !== 'form') return;
        const fit = this.#fitting(change, words, changes);
        if (fit) changes.push(fit); else isLost = true;
      });
      if (run !== this.#forms) return;
      if (isLost) this.#numberLost(true);
      const empty = changes.filter((change) => !this.#base.papers.form.blanks[change.blank]); // never over something newer
      this.#base = mark(this.#base, apply(this.#base, empty), true);
      this.#show(mark(this.#shown, apply(this.#base, this.#last.changes)));
    } catch { /* they can say it again, or type it */ }
  }

  /** Someone who types is asked too, on screen: a letter with a blank left cannot go. */
  get #isTypedLetter() { return Boolean(this.#template) && this.talking && !this.#ear; }

  /** Asks aloud for one empty blank, once, or the class until it is one. The name comes first. */
  async #ask() {
    const form = this.#base.papers.form;
    if (!(this.#ear || this.#isTypedLetter) || this.#partial || (!this.#template && (!form || form.locked))) return;
    const isHanging = digitsIn(this.#carry).length >= 3 && this.#finalAt + this.times.carry - Date.now();
    if (isHanging > 0) return this.#later('ask', isHanging, () => this.#ask()); // they may be reading out the rest of a number
    const isOpen = (f) => f.ask && f.kind !== 'id' && squaresOf(form.fields, f).every(({ n }) => !form.blanks[n] && !form.hand.includes(String(n)) && !this.#asking.done.has(n));
    const name = !this.#template && !Object.keys(form.blanks).length && form.fields.find((f) => f.kind === 'name' && !isParent(f.label) && isOpen(f));
    const field = this.#template ? this.#nextBlank() : name || form.fields.find(isOpen);
    if (!field) return;
    this.#asking.done.add(field.n);
    Object.assign(this.#asking, { text: field.ask, field, times: this.#asking.field?.n === field.n ? this.#asking.times + 1 : 1 });
    this.send({ type: 'ask', n: field.n, text: field.ask });
    this.#isNumberLost = false; // the question took its place
    if (this.#ear) try {
      for await (const pcm of await this.sarvam.speak(field.ask, this.#day.language, AbortSignal.any([this.#gone.signal, AbortSignal.timeout(DRAFT_MS)]))) {
        if (this.#ear) this.sendAudio(pcm);
      }
    } catch { /* the question is also on screen */ }
    if (!this.#gone.signal.aborted) this.send({ type: 'asked' });
  }
}
