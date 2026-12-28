// The logo, awake and thinking. Shown wherever something is being read or written.
// It is only for the eye: the words beside it already tell a screen reader what is going on.
export const umm = () => document.querySelector('#umm').content.firstElementChild.cloneNode(true);

/** Puts it in a place or takes it away. Left alone in between, so it does not start over at every word. */
export function think(place, isThinking) {
  if (Boolean(place.firstChild) !== isThinking) place.replaceChildren(...(isThinking ? [umm()] : []));
}
