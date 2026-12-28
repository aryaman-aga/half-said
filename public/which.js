// What this page is for, by its address: /form, /email, /date or /reply. It runs before anything is drawn, so the other papers never flash up.
{
  const TITLES = { form: 'Fill a form', email: 'Write an email', date: 'Add a date', reply: 'Letters' };
  const asked = location.pathname.slice(1);
  const page = Object.hasOwn(TITLES, asked) ? asked : 'form';
  document.documentElement.dataset.for = page;
  if (page === 'reply') document.documentElement.dataset.letters = 'pick'; // then photo, for a letter that came, or filled, for one with blanks
  document.title = `${TITLES[page]} | Half-Said`;
}
