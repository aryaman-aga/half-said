// The papers on the desk, and every rule about what speech may change. Pure functions, no network.

const BLANKS = {
  mail: ['to', 'about', 'attach', 'language'],
  event: ['what', 'when', 'time', 'place'],
  note: ['title', 'as'], // and numbered lines
};
const isLine = (blank) => /^\d{1,3}$/.test(blank);
const EMPTY_FOREVER = ['sign', 'photo', 'office']; // form areas nobody but the person may fill
const LONGEST = 300;
const MOST_PAPERS = 12;
const MOST_LINES = 60; // on one note

export const emptyDesk = () => ({ papers: {} });

/** One line from the model, or null when it is not a change we allow. */
export function parseLine(line) {
  const text = line.trim().replace(/^[-*]\s+/, '');
  const drop = text.match(/^drop\s+((?:mail|event|note)\d+)$/i) ?? text.match(/^drop\s+(note\d+)\.(\d{1,3})$/i);
  if (drop) return { drop: drop[1].toLowerCase(), ...(drop[2] && { line: drop[2] }) };
  const [, id, blank, value] = text.match(/^((?:mail|event|note)\d+|form)\.(\w+)\s*=\s*(.+)$/i)?.map((s) => s.trim()) ?? [];
  if (!value) return null;
  const kind = id.toLowerCase().replace(/\d+$/, '');
  if (!(['form', 'note'].includes(kind) && isLine(blank)) && !BLANKS[kind]?.includes(blank)) return null;
  return { id: id.toLowerCase(), blank, value: value.slice(0, LONGEST) };
}

/** Puts a form on the desk. `fields` are its named blanks. */
export function setForm(desk, fields) {
  return { papers: { ...desk.papers, form: { kind: 'form', blanks: {}, hand: [], fields } } };
}

const plain = (s) => s.normalize('NFC').toLowerCase().replace(/[\s.,!?।]+/g, ' ').trim();

function tidy(paper, blank, value) {
  if (blank === 'attach') return value.toLowerCase() === 'form' ? 'form' : null;
  if (blank === 'when') {
    const day = new Date(`${value}T00:00:00Z`);
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(+day) && day.toISOString().startsWith(value) ? value : null;
  }
  if (blank === 'time') {
    const [, h, m] = value.match(/^([01]?\d|2[0-3]):([0-5]\d)$/) ?? [];
    return m ? `${h.padStart(2, '0')}:${m}` : null;
  }
  if (blank === 'as') return ['list', 'note'].includes(value.toLowerCase()) ? value.toLowerCase() : null;
  if (paper.kind === 'note' && isLine(blank) && !paper.blanks[blank] && Object.keys(paper.blanks).filter(isLine).length >= MOST_LINES) return null;
  if (paper.kind !== 'form') return value;
  const field = paper.fields.find((f) => String(f.n) === blank);
  return field && !EMPTY_FOREVER.includes(field.kind) ? value : null;
}

/** The desk as it stood at the last pause, plus one reading's changes. The desk given is not touched. */
export function apply(base, changes) {
  const { papers } = structuredClone(base);
  const renamed = new Map(); // the model may skip numbers, so new papers are numbered here, in order
  const free = (kind) => { let n = 1; while (papers[kind + n]) n++; return kind + n; };

  for (const change of changes) {
    const said = change.id ?? change.drop;
    const id = base.papers[said] ? said : renamed.get(said) ?? said;
    if (change.line) {
      if (papers[id] && !papers[id].locked && !papers[id].hand.includes(change.line)) delete papers[id].blanks[change.line];
      continue;
    }
    if (change.drop) {
      if (!base.papers[id]) delete papers[id];
      else if (!papers[id].locked) papers[id].dropped = true;
      continue;
    }
    const kind = said.replace(/\d+$/, '');
    let paper = papers[id];
    if (!paper) {
      if (kind === 'form' || Object.keys(papers).length >= MOST_PAPERS) continue;
      paper = { kind, blanks: {}, hand: [] };
    }
    if (paper.locked || paper.hand.includes(change.blank)) continue;
    const value = tidy(paper, change.blank, change.value);
    if (value === null) continue;
    if (!papers[id]) {
      renamed.set(said, free(kind));
      papers[renamed.get(said)] = paper;
    }
    delete paper.dropped;
    const old = paper.blanks[change.blank];
    if (!old || plain(old.value) !== plain(value)) paper.blanks[change.blank] = { value };
  }
  return { papers };
}

/** What is left of a name once spelling choices are taken out: Arav and Aarav both give "arv". */
const sound = (s) => plain(s).normalize('NFD').replace(/\p{M}/gu, '')
  .replace(/ph/g, 'f').replace(/w/g, 'v').replace(/(?<=[^aeiou\s])h/g, '')
  .replace(/(?<=[a-z])[aeiouy]+/g, '').replace(/(.)\1+/g, '$1');
const soundsSame = (a, b) => /\p{L}/u.test(a) && a.replace(/\P{Nd}/gu, '') === b.replace(/\P{Nd}/gu, '') && sound(a) === sound(b);

/** Gives every blank its stage, by comparing with what is on screen now. */
export function mark(shown, next, settled = false) {
  const { papers } = structuredClone(next);
  for (const [id, paper] of Object.entries(papers)) {
    for (const [name, blank] of Object.entries(paper.blanks)) {
      if (blank.stage === 'ink') continue; // carried over untouched from an earlier pause
      const old = shown.papers[id]?.blanks[name];
      const same = old && plain(old.value) === plain(blank.value);
      blank.stage = settled ? 'ink' : same ? 'firm' : 'pencil';
      const grew = old && plain(blank.value).startsWith(`${plain(old.value)} `);
      const was = same || grew ? old.was : old && !soundsSame(old.value, blank.value) ? old.value : undefined;
      if (was) blank.was = was;
    }
  }
  return { papers };
}

/** The desk in words, for the model. */
export function describe(desk) {
  const lines = [];
  const next = { mail: 1, event: 1, note: 1 };
  for (const [id, paper] of Object.entries(desk.papers)) {
    if (paper.kind === 'form') {
      for (const { n, label, kind, letters } of paper.fields) {
        if (!label || EMPTY_FOREVER.includes(kind)) continue;
        const value = paper.blanks[n]?.value;
        const name = `(${label}${letters === 'Devanagari' ? ', in Hindi letters' : ''}${kind === 'tick' ? ', write yes to tick it' : ''})`;
        if (paper.locked || paper.hand.includes(String(n))) lines.push(`form.${n} ${name} is finished`);
        else lines.push(value ? `form.${n}=${value} ${name}` : `form.${n} ${name} is empty`);
      }
      continue;
    }
    next[paper.kind] = Math.max(next[paper.kind], Number(id.match(/\d+$/)[0]) + 1);
    if (paper.locked) { lines.push(`${id} is finished`); continue; }
    if (paper.dropped) lines.push(`${id} was dropped`);
    for (const name of BLANKS[paper.kind]) {
      if (paper.hand.includes(name)) lines.push(`${id}.${name} is finished`);
      else if (paper.blanks[name]) lines.push(`${id}.${name}=${paper.blanks[name].value}`);
    }
    if (paper.kind !== 'note') continue;
    const numbers = [...new Set([...Object.keys(paper.blanks), ...paper.hand].filter(isLine))].sort((a, b) => a - b);
    for (const n of numbers) lines.push(paper.hand.includes(n) ? `${id}.${n} is finished` : `${id}.${n}=${paper.blanks[n].value}`);
    lines.push(`Next new line: ${id}.${Number(numbers.at(-1) ?? 0) + 1}`);
  }
  lines.push(`Next new email: mail${next.mail}. Next new calendar entry: event${next.event}. Next new note or list: note${next.note}.`);
  return lines.join('\n');
}
