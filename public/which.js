// What this page is for, by its address: /form, /email, /date or /reply. It runs before anything is drawn, so the other papers never flash up.
{
  const TITLES = { form: 'Fill a form', email: 'Write an email', date: 'Add a date', reply: 'Answer a letter' };
  const asked = location.pathname.slice(1);
  const page = Object.hasOwn(TITLES, asked) ? asked : 'form';
  document.documentElement.dataset.for = page;
  document.title = `${TITLES[page]} | Half-Said`;
}
