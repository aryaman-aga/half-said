// The person's own name, phone and address: which blanks of a form ask for them, and what may be remembered. Pure functions.

const plain = (label) => label.toLowerCase().replace(/[^\p{L}\p{M}]+/gu, ' ').trim();

/** Someone else's, a workplace's, or an email address. When in doubt it is left for the person to say. */
const NOT_THEIRS = /mail|web|emergency|alternat|school|college|office|\bwork|employer|company|doctor|hospital|bank|nominee|witness|referee|reference|guarantor|landlord|relative|principal|teacher|father|mother|spouse|husband|wife|\bson\b|daughter|brother|sister|student|child/i;
const ENGLISH = { phone: /phone|mobile|contact n|whatsapp/i, address: /address/i };
const OWN_NAME = /^(?:(?:my|your|full|applicant|parent|guardian|customer|member|holder|account|name|of|the|and|or|s|in|block|capital|letters) ?)+$/;
/** In Indian letters only the plain word counts, since "whose" is written in too many ways to list. */
const INDIAN = {
  name: /^(?:(?:पूरा|आपका|आवेदक का) )?(?:नाम|नाव|பெயர்|పేరు|ಹೆಸರು|പേര്|নাম|નામ|ନାମ|ਨਾਮ|ਨਾਂ)$/u,
  phone: /^(?:फ़?ोन|मोबाइल|தொலைபேசி|கைபேசி|போன்|மொபைல்|ఫోన్|మొబైల్|ಫೋನ್|ಮೊಬೈಲ್|ഫോൺ|മൊബൈൽ|ফোন|মোবাইল|ફોન|મોબાઇલ|ଫୋନ୍?|ମୋବାଇଲ୍?|ਫ਼?ੋਨ|ਮੋਬਾਈਲ)(?: \S+)?$/u,
  address: /^(?:पता|पत्ता|முகவரி|చిరునామా|ವಿಳಾಸ|വിലാസം|ঠিকানা|સરનામું|ଠିକଣା|ਪਤਾ)$/u,
};
const KINDS = { name: 'name', phone: 'number', address: 'text' };

function isTheirs(what, { kind, label }) {
  if (kind !== KINDS[what]) return false;
  if (INDIAN[what].test(plain(label))) return true;
  return what === 'name' ? OWN_NAME.test(plain(label)) : ENGLISH[what].test(label) && !NOT_THEIRS.test(label);
}

/** The number of the first blank for each: { name, phone, address }, without those the form does not ask for. */
export function ownBlanks(fields) {
  const found = Object.keys(KINDS).map((what) => [what, fields.find((field) => isTheirs(what, field))?.n]);
  return Object.fromEntries(found.filter(([, n]) => n !== undefined));
}

const ID_WORD = /a\/c|\baccount|ifsc|aa?dha+r|\bpan\b|passport|खाता|आधार/i;
/** An Aadhaar or card number typed into the wrong blank must not be remembered, so a phone has to look like one. */
export const mayRemember = (what, value) => (what === 'phone' ? /^(?:\+91|0)?\d{10}$/.test(value.replace(/[\s()-]/g, '')) : !ID_WORD.test(value) && !/\d(?:[\s-]?\d){8}/.test(value));

/** What to remember after a form: what it says, and from before only what still belongs to the same person. */
export function merged(before, now) {
  const isSomeoneElse = now.name && before.name && now.name !== before.name;
  return { ...(!isSomeoneElse && before), ...now };
}
