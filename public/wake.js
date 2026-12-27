// The live app, which sleeps when nobody is using it.
export const APP = 'https://half-said.onrender.com/';

/** Wakes the app and runs `then` once it is up. Asleep, it answers with a waiting page, so one of its pictures loads only when it is really there. */
export function wake(then) {
  const picture = new Image();
  picture.onload = then;
  picture.onerror = () => setTimeout(wake, 2000, then);
  picture.src = `${APP}icon.svg?${Date.now()}`;
}
