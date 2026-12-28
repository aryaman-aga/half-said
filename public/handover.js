// Turns an approved paper into something the person's own apps understand. Nothing here sends anything.

export function mailLink({ to = '', subject, body }) {
  const address = encodeURIComponent(to.trim()).replace('%40', '@');
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`;
}

const GMAIL_MOST = 8000; // characters. Gmail answers a longer link with an error page
/** Opens Gmail with the letter written. One too long to fit goes without its text. */
export function gmailLink({ to = '', subject, body }) {
  const link = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to.trim())}&su=${encodeURIComponent(subject)}`;
  const whole = `${link}&body=${encodeURIComponent(body)}`;
  return whole.length > GMAIL_MOST ? link : whole;
}

/** Start and end in the shape calendars use. Times are the person's own, with no zone. */
function span({ when, time }) {
  const start = new Date(`${when}T${time || '00:00'}:00Z`);
  const end = new Date(+start + (time ? 3_600_000 : 86_400_000));
  const write = (d) => d.toISOString().replace(/[-:]|\.\d+Z/g, '').slice(0, time ? 15 : 8);
  return [write(start), write(end)];
}

export function calendarLink(event) {
  const query = new URLSearchParams({ action: 'TEMPLATE', text: event.what, dates: span(event).join('/') });
  if (event.place) query.set('location', event.place);
  return `https://calendar.google.com/calendar/render?${query}`;
}

export function calendarFile(event, now = new Date()) {
  const [start, end] = span(event);
  const clean = (s) => s.trim().replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const type = event.time ? '' : ';VALUE=DATE';
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Half-Said//EN', 'BEGIN:VEVENT',
    `UID:${+now}@half-said`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART${type}:${start}`, `DTEND${type}:${end}`, `SUMMARY:${clean(event.what)}`,
    ...(event.place ? [`LOCATION:${clean(event.place)}`] : []),
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Calendar files allow 75 bytes a line. A Hindi letter is three, and must not be split. */
function fold(line) {
  let out = '';
  let bytes = 0;
  for (const letter of line) {
    const size = new TextEncoder().encode(letter).length;
    if (bytes + size > 74) { out += '\r\n '; bytes = 1; }
    out += letter;
    bytes += size;
  }
  return out;
}

/** An A4 page that is one JPEG. The browser draws Hindi correctly and simple PDF text does not, so the page is a picture. */
export function onePagePdf(jpeg, width, height) {
  const [W, H] = width > height ? [842, 595] : [595, 842];
  const scale = Math.min(W / width, H / height);
  const [w, h] = [width * scale, height * scale];
  const draw = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((W - w) / 2).toFixed(2)} ${((H - h) / 2).toFixed(2)} cm /P Do Q`;
  const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  const parts = [];
  const offsets = [];
  let length = 0;
  const add = (bytes) => { parts.push(bytes); length += bytes.length; };
  const object = (...pieces) => { offsets.push(length); add(ascii(`${offsets.length} 0 obj\n`)); pieces.forEach(add); add(ascii('\nendobj\n')); };
  add(ascii('%PDF-1.4\n'));
  object(ascii('<< /Type /Catalog /Pages 2 0 R >>'));
  object(ascii('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  object(ascii(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /P 4 0 R >> >> /Contents 5 0 R >>`));
  object(ascii(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, ascii('\nendstream'));
  object(ascii(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  const start = length;
  add(ascii(`xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`));
  const pdf = new Uint8Array(length);
  let at = 0;
  for (const part of parts) { pdf.set(part, at); at += part.length; }
  return pdf;
}

/** Subject and body from a draft that may still be arriving. */
export function splitDraft(text) {
  const [, subject, body] = text.match(/^\s*\**subject:?\**:?[ \t]*([^\n]*)\n?([\s\S]*)$/i) ?? [];
  if (subject !== undefined) return { subject: subject.replace(/\*+$/, '').trim(), body: body.trim() };
  return 'subject:'.startsWith(text.trim().toLowerCase()) ? { subject: '', body: '' } : { subject: '', body: text.trim() };
}

export const withNames = (text, { name, me }) => text.replaceAll('{name}', () => name || '[name]').replaceAll('{me}', () => me || '[your name]');

/** Puts a person's own sign-off in place of the draft's closing word and name, once both have arrived. */
export const withSignOff = (body, signOff) => (signOff ? body.replace(/\n(?:[^\n.!?।]{1,40},\n+)?\{me\}\s*$/, () => `\n${signOff}`) : body);

/** A note or list as plain text, for the clipboard or a chat. */
export const noteText = ({ title, as, lines }) => [title, ...lines.map((line) => (as === 'list' ? `- ${line}` : line))].filter(Boolean).join('\n');

/** Opens WhatsApp with the text written. The person picks who gets it, and presses Send there. */
export const whatsAppLink = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** The reverse, for a body edited by hand: the first mention of the reader and the last of the writer. */
export function withGaps(text, { name, me }) {
  const swap = (whole, find, gap, at) => (at < 0 ? whole : whole.slice(0, at) + gap + whole.slice(at + find.length));
  const reader = name || '[name]';
  const writer = me || '[your name]';
  const half = swap(text, writer, '{me}', text.lastIndexOf(writer));
  return swap(half, reader, '{name}', half.indexOf(reader));
}
