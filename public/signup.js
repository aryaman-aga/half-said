// What an ID and a password must be like. Shared with the server, which checks again.
export const LEAST = 10;
const MOST = 200;
const COMMON = ['', 'password', 'passwd', 'passcode', 'qwerty', 'qwertyuiop', 'asdfghjkl', 'iloveyou', 'welcome', 'admin', 'india', 'letmein', 'abcdefghij']; // what is left of an easy one without its numbers. '' is a phone number or a birthday

export const tidyId = (id) => (typeof id === 'string' ? id.trim().toLowerCase() : '');

/** What to change, in words for the page, or null. */
export function idProblem(id) {
  return /^[a-z0-9._@+-]{3,60}$/.test(id) ? null : 'An ID is 3 to 60 English letters or numbers, with no spaces.';
}

export function passwordProblem(id, password) {
  if (typeof password !== 'string' || password.length < LEAST) return `Use at least ${LEAST} characters.`;
  if (password.length > MOST) return `Use at most ${MOST} characters.`;
  const small = password.toLowerCase();
  const isEasy = COMMON.includes(small.replace(/^\P{L}+|\P{L}+$/gu, '')) || new Set(small).size < 5 || small.includes(id);
  return isEasy ? 'That one is easy to guess. Try three or four words in a row.' : null;
}
