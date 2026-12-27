// What this tab is for: a form, an email or a date. It runs before anything is drawn, so the other papers never flash up.
{
  const TITLES = { form: 'Fill a form', email: 'Write an email', date: 'Add a date' };
  const asked = new URLSearchParams(location.search).get('for');
  const page = Object.hasOwn(TITLES, asked) ? asked : 'form';
  document.documentElement.dataset.for = page;
  document.title = `${TITLES[page]} | Half-Said`;
}
