// What is on the desk right now, shared by the screens. What a person types stays here and is never sent.

const ADDRESSES = 'half-said.addresses';
const ME = 'half-said.me';
const NOTES = 'half-said.notes';
const recall = (key) => { try { return localStorage.getItem(key); } catch { return null; } }; // private windows may refuse
const keep = (key, value) => { try { localStorage.setItem(key, value); } catch { /* it still works until the page closes */ } };
const nameKey = (name) => name.trim().toLowerCase();

let socket;
const changed = new Set();
let addresses = {};
try { addresses = JSON.parse(recall(ADDRESSES)) ?? {}; } catch { /* start again */ }

export const desk = {
  papers: {},
  early: {},
  drafts: {}, // email ID to { text, done, failed }
  typed: {}, // paper ID to { blank: value }
  stamped: {}, // paper ID to what happened when it was approved
  ticked: {}, // note ID to { line: true }
  me: recall(ME) ?? '',
};

export const onChange = (run) => changed.add(run);
export const refresh = () => changed.forEach((run) => run());
export const tell = (message) => {
  const send = () => socket.send(JSON.stringify(message));
  if (socket?.readyState === WebSocket.OPEN) send();
  else if (socket?.readyState === WebSocket.CONNECTING) socket.addEventListener('open', send, { once: true }); // a quick tap on a slow connection
};
export const sendSound = (samples) => { if (socket?.readyState === WebSocket.OPEN) socket.send(samples); };

export function connect({ onMessage, onSound, onLost }) {
  socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/desk`);
  socket.binaryType = 'arraybuffer';
  socket.onmessage = ({ data }) => {
    if (typeof data !== 'string') return onSound(new Int16Array(data));
    const m = JSON.parse(data);
    if (m.type === 'desk') { desk.papers = m.papers; desk.early = m.early; }
    if (m.type === 'draft') desk.drafts[m.id] = m.again ? { ...desk.drafts[m.id], done: false, failed: false } : m.failed ? { text: '', failed: true } : { text: m.text, done: m.done };
    onMessage(m);
    refresh();
  };
  socket.onclose = onLost;
}

const heard = (id, blank) => desk.papers[id]?.blanks[blank];
export const isTyped = (id, blank) => desk.typed[id]?.[blank] !== undefined;
export const valueOf = (id, blank) => (isTyped(id, blank) ? desk.typed[id][blank] : heard(id, blank)?.value) ?? '';
export const stageOf = (id, blank) => (isTyped(id, blank) ? 'ink' : heard(id, blank)?.stage);
export const wasOf = (id, blank) => (isTyped(id, blank) ? undefined : heard(id, blank)?.was);
export const isLocked = (id) => desk.stamped[id] !== undefined;
/** Nothing on this paper can still be changed by the sentence being spoken. */
export const isSettled = (id) => Object.keys(desk.papers[id]?.blanks ?? {}).every((blank) => stageOf(id, blank) === 'ink');

export function type(id, blank, value) {
  if (!isTyped(id, blank)) tell({ type: 'hand', id, blank }); // only that it was filled by hand, not what was written
  (desk.typed[id] ??= {})[blank] = value;
  refresh();
}

export function stamp(id, note) {
  desk.stamped[id] = note;
  tell({ type: 'lock', id, on: true });
  refresh();
}

export function unstamp(id) {
  delete desk.stamped[id];
  tell({ type: 'lock', id, on: false });
  refresh();
}

// An address always follows the name on the letter, so Priya's letter can never go to Ravi's address.
export const addressOf = (name) => addresses[nameKey(name)] ?? '';
export function setAddress(name, address) {
  if (!name.trim()) return;
  addresses[nameKey(name)] = address.trim();
  keep(ADDRESSES, JSON.stringify(addresses));
}
/** The numbers of the lines on a note, in order. A line rubbed out by hand is typed as null. */
export const linesOf = (id) => [...new Set([...Object.keys(desk.papers[id]?.blanks ?? {}), ...Object.keys(desk.typed[id] ?? {})])]
  .filter((n) => /^\d+$/.test(n) && desk.typed[id]?.[n] !== null).sort((a, b) => a - b);

// Notes the person saved. They live in this browser only.
export const kept = { notes: [] };
try { kept.notes = JSON.parse(recall(NOTES)) ?? []; } catch { /* start again */ }
export const saveNotes = () => keep(NOTES, JSON.stringify(kept.notes));

export function setMe(name) { desk.me = name; keep(ME, name); refresh(); }

export function download(blob, name) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export const localDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Sets an input's value unless the person is in the middle of using it. */
export function fill(input, value) {
  if (document.activeElement !== input && input.value !== value) input.value = value;
}

export function make(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children.filter(Boolean));
  return element;
}
