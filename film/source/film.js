// The Half-Said film. render(F) draws the picture at F seconds, from nothing but F.
// The app picture is a frame-by-frame replay of one real run. T is the time since the person began to speak.
const LEAD = 0.6, FPS = 60, APP_LAST = 1127, BAR = 200, W = 1920, H = 1080, VIEW = H - BAR;
export const LENGTH = 25.0;
const C = { mat: '#1f5a4a', deep: '#174538', on: '#eef5ee', pencil: '#565c64', ink: '#1b3a9e', red: '#e2574d', pale: '#cfe2ee' };
const SANS = '"Anek Devanagari"', HAND = 'Kalam', SIZE = 84;
const ctx = document.querySelector('#c').getContext('2d');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const part = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (p) => p * p * p * (10 + p * (6 * p - 15));
const out = (p) => 1 - (1 - p) ** 3;
const mix = (a, b, p) => a + (b - a) * p;

// --- where the camera looks: [T, centre x, centre y, zoom], in the page's own pixels
const CAMERA = [
  [-0.6, 288, 236, 2.72], [-0.25, 288, 236, 2.72], [0.95, 330, 232, 3.45], [2.0, 330, 236, 3.45], [3.0, 330, 256, 3.45], [4.1, 330, 262, 3.45], [5.0, 330, 284, 3.45], [6.85, 330, 288, 3.45],
  [7.62, 861, 196, 3.45], [9.0, 861, 196, 3.45], [10.4, 861, 202, 3.45], [12.62, 861, 200, 3.5],
  [13.4, 330, 306, 3.45], [16.45, 330, 309, 3.5], [17.55, 566, 318, 1.66], [30, 566, 318, 1.66],
];
function camera(T) {
  const i = Math.max(1, CAMERA.findIndex(([t]) => t > T));
  const [a, b] = [CAMERA[i - 1], CAMERA[i]], p = smooth(part(T, a[0], b[0]));
  const s = Math.exp(mix(Math.log(a[3]), Math.log(b[3]), p));
  return { s, x: mix(a[1], b[1], p), y: mix(a[2], b[2], p) };
}
const toScreen = (cam, x, y) => [W / 2 + (x - cam.x) * cam.s, VIEW / 2 + (y - cam.y) * cam.s];

// --- the spoken line: [word, when it starts]. A flight lifts words off it and lands them as ink.
const LINES = [
  { from: 0, to: 0.93, words: [['Aarav', 0], ['Sharma', .38]] },
  { from: 0.93, to: 2.98, words: [['class', .97], ['five,', 1.25], ['nahi,', 1.83], ['six.', 2.3]], strike: { word: 1, at: 1.95 } },
  { from: 2.98, to: 4.8, words: [['Papa', 3.03], ['ka', 3.36], ['naam', 3.5], ['Rakesh', 3.8], ['Sharma', 4.15], ['hai.', 4.42]] },
  { from: 4.8, to: 7.34, words: [['Aur', 4.83], ['yeh', 5.05], ['form', 5.25], ['Ravi', 5.75], ['sir', 6.05], ['ko', 6.25], ['email', 6.4], ['kar', 6.8], ['do,', 6.95]] },
  { from: 7.34, to: 10.7, words: [['no', 7.38], ['wait,', 7.6], ['Priya', 8.35], ['ma’am', 8.65], ['ko', 8.9], ['kar', 9.02], ['do.', 9.17]] },
  { from: 12.62, to: 14.32, app: true, words: [['मम्मी', 12.67], ['का', 13.05], ['नाम', 13.2], ['क्या', 13.45], ['है?', 13.68]] },
  { from: 14.32, to: 16.8, words: [['Sunita', 14.48], ['Sharma', 14.9]] },
];
const FLIGHTS = [
  { line: 0, words: [0, 1], ink: 'Aarav Sharma', leave: .82, land: 1.417, box: [244.33, 210.33, 321.33, 220.33] },
  { line: 1, words: [1], ink: '5', leave: 1.72, land: 2.633, box: [244.33, 247.67, 251.33, 256.67] },
  { line: 1, words: [3], ink: '6', leave: 2.84, land: 3.867, box: [244.33, 247.33, 250, 256.67] },
  { line: 2, words: [3, 4], ink: 'Rakesh Sharma', leave: 4.45, land: 5.033, box: [244.33, 283.33, 329.67, 293.67] },
  { line: 3, words: [3, 4], ink: 'Ravi sir', leave: 6.75, land: 7.45, box: null, to: 'ravi' },
  { line: 4, words: [2, 3], ink: "Priya ma'am", leave: 9.05, land: 9.883, box: null, to: 'priya' },
  { line: 6, words: [0, 1], ink: 'Sunita Sharma', leave: 15.4, land: 16.183, box: [244, 320, 326, 330] },
];
const BOXES = { ravi: [734, 121.33, 796, 135.33], priya: [804.33, 119, 905, 140.67] };
const LANGUAGES = ['हिन्दी', 'বাংলা', 'ગુજરાતી', 'ಕನ್ನಡ', 'മലയാളം', 'मराठी', 'ଓଡ଼ିଆ', 'ਪੰਜਾਬੀ', 'தமிழ்', 'తెలుగు', 'English'];

let voice;
const font = (size, face, weight = 500) => { ctx.font = `${weight} ${size}px ${face}`; };
const BASE = VIEW + 126; // baseline of the spoken line

function layout(line) {
  font(SIZE, SANS); const gap = ctx.measureText(' ').width * 1.08;
  const widths = line.words.map(([w]) => ctx.measureText(w).width);
  let x = (W - widths.reduce((a, b) => a + b + gap, -gap)) / 2;
  if (line.app) x += 62;
  return widths.map((w) => { const at = x; x += w + gap; return { x: at, w }; });
}
const bounds = (text) => { const m = ctx.measureText(text); return { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, t: -m.actualBoundingBoxAscent, b: m.actualBoundingBoxDescent }; };

function face(x, y, size, T) { // the app's own thinking logo, as the one who asks
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 32, size / 32); ctx.rotate(Math.sin(T * 5) * .05);
  ctx.fillStyle = C.mat; ctx.beginPath(); ctx.roundRect(-16, -16, 32, 32, 6); ctx.fill(); ctx.fillStyle = C.pale;
  const talk = voice.q[Math.round((T - 12.67) * FPS)] ?? 0;
  for (const ex of [-5, 5]) { ctx.beginPath(); ctx.arc(ex, -4, 2.4, 0, 7); ctx.fill(); }
  ctx.beginPath(); ctx.roundRect(-12, 5 - 2 - talk * 1.6, 12, 4 + talk * 3.2, 2); ctx.fill();
  for (const [i, dx] of [4.5, 10.5].entries()) { ctx.beginPath(); ctx.arc(dx, 5 - Math.max(0, Math.sin(T * 7 - i)) * 3, 2, 0, 7); ctx.fill(); }
  ctx.restore();
}

function spoken(T) {
  for (const [n, line] of LINES.entries()) {
    if (T < line.from || T > line.to + .08) continue;
    const spots = layout(line), leaving = out(part(T, line.to, line.to + .08));
    ctx.save(); ctx.globalAlpha = 1 - leaving; ctx.translate(0, -26 * leaving);
    if (line.app) face(spots[0].x - 92, BASE - 28, 92, T);
    line.words.forEach(([word, at], i) => {
      const p = out(part(T, at - .05, at + .13)); if (!p) return;
      const flight = FLIGHTS.find((f) => f.line === n && f.words.includes(i));
      const gone = flight ? part(T, flight.leave, flight.leave + .12) : 0;
      ctx.save(); ctx.globalAlpha *= p * mix(1, .3, gone);
      font(SIZE, SANS); ctx.fillStyle = line.app ? C.pale : C.on; ctx.fillText(word, spots[i].x, BASE + (1 - p) * 22); ctx.restore();
      if (line.strike?.word === i) { const q = out(part(T, line.strike.at, line.strike.at + .2)); if (q) { ctx.fillStyle = C.red; ctx.fillRect(spots[i].x - 8, BASE - 27, (spots[i].w - 4) * q, 6); } }
    });
    ctx.restore();
  }
}

function fly(T, cam) {
  for (const f of FLIGHTS) {
    if (T < f.leave || T > f.land + .1) continue;
    const spots = layout(LINES[f.line]), first = spots[f.words[0]], text = f.words.map((i) => LINES[f.line].words[i][0]).join(' ').replace(/[,.]$/, '');
    const box = f.box ?? BOXES[f.to], [bx, by] = toScreen(cam, box[0], box[1]), [bX, bY] = toScreen(cam, box[2], box[3]);
    font(SIZE, SANS); const a = bounds(text); font(100, HAND, 400); const k = bounds(f.ink);
    const p = part(T, f.leave, f.land), e = smooth(p), rise = smooth(clamp(p * 1.08));
    // The box the words fill: from their place in the line to the blank's own ink.
    const from = [first.x + a.l, BASE + a.t, first.x + a.r, BASE + a.b], to = [bx, by, bX, bY];
    const l = mix(from[0], to[0], e), r = mix(from[2], to[2], e), arc = -70 * Math.sin(Math.PI * e) * (1 - e);
    const mid = mix((from[1] + from[3]) / 2, (to[1] + to[3]) / 2, rise) + arc;
    const edge = mix(l - 20, r + 20, smooth(part(p, .3, .72))), fade = 1 - part(T, f.land, f.land + .07);
    const cut = (x, w, go) => { ctx.save(); ctx.beginPath(); ctx.rect(x, 0, w, H); ctx.clip(); go(); ctx.restore(); };
    const draw = (color) => {
      ctx.fillStyle = color; ctx.globalAlpha = fade;
      if (edge < r + 20) cut(edge, W * 2, () => { const s = f.ink.length > 1 ? (r - l) / (a.r - a.l) : mix(1, .8, e); ctx.translate(l, mid); ctx.scale(s, s); font(SIZE, SANS); ctx.fillText(text, -a.l, -(a.t + a.b) / 2); });
      if (edge > l - 20) cut(-W, edge + W, () => { const s = f.ink.length > 1 ? (r - l) / (k.r - k.l) : mix(1.1, (to[2] - to[0]) / (k.r - k.l), e); ctx.translate(l, mid); ctx.scale(s, s); font(100, HAND, 400); ctx.fillText(f.ink, -k.l, -(k.t + k.b) / 2); });
    };
    // Pencil where there is paper, white over the green.
    const papers = [[40, 0, 594, 800], ...(T > 7.48 ? [[630, 72, 1092, 544]] : [])].map(([x, y, X, Y]) => [...toScreen(cam, x, y), ...toScreen(cam, X, Y)]);
    const paper = new Path2D(), green = new Path2D(); green.rect(0, 0, W, H);
    for (const [x, y, X, Y] of papers) { const top = Math.max(0, y), low = Math.min(VIEW, Y); paper.rect(x, top, X - x, low - top); green.rect(x, top, X - x, low - top); }
    ctx.save(); ctx.clip(paper); draw(C.pencil); ctx.restore();
    ctx.save(); ctx.clip(green, 'evenodd'); draw(C.on); ctx.restore();
  }
}

function clock(T) { // the run is shown at its true speed, so its clock can be on screen
  const a = part(T, -.3, 0) * (1 - part(T, 16.7, 17)); if (!a) return;
  const level = voice.a[Math.round((T + .128) * FPS)] ?? voice.b[Math.round((T - 14.48) * FPS)] ?? 0;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(74, VIEW + 41, 9 + level * 7, 0, 7); ctx.fill();
  ctx.fillStyle = C.on; ctx.globalAlpha = a * .8; font(32, SANS, 400); ctx.fillText('Real time', 102, VIEW + 52);
  ctx.textAlign = 'right'; ctx.fillText(`${Math.max(0, T).toFixed(1)} s`, 320, VIEW + 52); ctx.restore();
}

function underline(T, cam) { // the app's own line, "Started 2.6 s before you finished"
  const p = smooth(part(T, 11.95, 12.35)), a = p && 1 - part(T, 12.75, 12.95); if (!a) return;
  const [x, y] = toScreen(cam, 702.6, 108.5), [X] = toScreen(cam, 898, 0);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, VIEW); ctx.clip(); ctx.globalAlpha = a; ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y);
  for (let i = 1; i <= 40 * p; i++) ctx.lineTo(mix(x, X, i / 40), y + Math.sin(i * .35) * 2.6); ctx.stroke(); ctx.restore();
}

// --- the ending. The last line of the film becomes the name: its full stop becomes the hyphen.
const end = document.querySelector('#end'), E = {}, RISE = 19.25;
for (const [id, text] of Object.entries({ half: 'Half', s: 's', S: 'S', aid: 'aid', rest: 'Already written.', speak: 'Speak ', lang: '', url: 'halfsaid.onrender.com', by: 'Powered by Sarvam. Voices by Bulbul.' })) { const el = document.createElement('span'); el.textContent = text; end.append(el); E[id] = el; }
E.dash = Object.assign(document.createElement('i'), { id: 'dash' }); end.append(E.dash);
const place = (el, x, y, o = 1) => { el.style.transform = `translate(${x}px,${y}px)`; el.style.opacity = o; };
const type = (el, size, weight, stretch) => { el.style.font = `${weight} ${size}px/1 "Anek Devanagari"`; el.style.fontStretch = `${stretch}%`; };
const width = (el) => el.getBoundingClientRect().width;
const glyph = (size, weight, stretch, t) => { ctx.save(); font(size, SANS, weight); ctx.fontStretch = stretch < 95 ? 'semi-condensed' : 'normal'; const b = bounds(t); b.w = ctx.measureText(t).width; ctx.restore(); return b; };
const ascent = (size, weight, stretch) => { ctx.save(); font(size, SANS, weight); ctx.fontStretch = stretch < 95 ? 'semi-condensed' : 'normal'; const m = ctx.measureText('H'); ctx.restore(); return (size + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2; }; // where the baseline falls in a line one em high
function ending(T) {
  const show = part(T, 17.35, 17.5); end.style.visibility = show ? 'visible' : 'hidden'; if (!show) return;
  const m = smooth(part(T, RISE + .1, RISE + .95)), size = mix(SIZE, 250, m), weight = mix(500, 700, m), stretch = mix(100, 85, m);
  for (const id of ['half', 's', 'S', 'aid']) type(E[id], size, weight, stretch); type(E.rest, SIZE, 500, 100);
  const w = { half: width(E.half), s: width(E.s), S: width(E.S), aid: width(E.aid), rest: width(E.rest) };
  const dot = glyph(size, weight, stretch, '.'), hyphen = glyph(size, weight, stretch, '-'), space = size * .23;
  const sw = mix(w.s, w.S, m), gap = mix(space, hyphen.w, m);
  const total = mix(w.half + gap + sw + w.aid + dot.w + space + w.rest, w.half + gap + sw + w.aid, m);
  const x = (W - total) / 2, asc = ascent(size, weight, stretch), base = mix(BASE, 520, m), y = base - asc;
  const half = out(part(T, 17.45, 17.65)), said = out(part(T, 17.62, 17.82)), rest = out(part(T, 18.1, 18.32));
  place(E.half, x, y + (1 - half) * 22, half);
  const sx = x + w.half + gap;
  place(E.s, sx, y + (1 - said) * 22, said * (1 - smooth(part(m, .3, .6)))); place(E.S, sx, y, smooth(part(m, .3, .6))); place(E.aid, sx + sw, y + (1 - said) * 22, said);
  // full stop to hyphen
  const from = { l: sx + sw + w.aid + dot.l, r: sx + sw + w.aid + dot.r, t: base + dot.t, b: base + dot.b }, to = { l: x + w.half + hyphen.l, r: x + w.half + hyphen.r, t: base + hyphen.t, b: base + hyphen.b };
  const q = smooth(part(m, .1, 1)), hop = Math.sin(Math.PI * q) * size * .95;
  const d = { l: mix(from.l, to.l, q), r: mix(from.r, to.r, q), t: mix(from.t, to.t, q) + hop * .45, b: mix(from.b, to.b, q) + hop * .45 };
  Object.assign(E.dash.style, { transform: `translate(${d.l}px,${d.t + (1 - said) * 22}px)`, width: `${d.r - d.l}px`, height: `${d.b - d.t}px`, opacity: said, borderRadius: `${mix(50, 0, part(q, 0, .5))}%` });
  place(E.rest, sx + sw + w.aid + dot.w + space, BASE - ascent(SIZE, 500, 100) + (1 - rest) * 22 + 60 * smooth(part(m, 0, .4)), rest * (1 - smooth(part(m, 0, .35))));

  // eleven languages at one fixed point, then where to find it
  const L = 20.5, step = .18, n = Math.floor((T - L) / step), lang = clamp(n, 0, LANGUAGES.length - 1), gone = smooth(part(T, 22.5, 22.8));
  E.lang.textContent = LANGUAGES[lang]; type(E.speak, 76, 400, 100); type(E.lang, 76, 600, 100); type(E.url, 76, 500, 100); type(E.by, 34, 400, 100);
  const inn = out(part(T, L - .25, L)), sp = width(E.speak), start = W / 2 - (sp + 250) / 2 + 0, yl = 668;
  place(E.speak, start, yl + (1 - inn) * 22 - 40 * gone, inn * (1 - gone));
  place(E.lang, start + sp, yl + (1 - inn) * 22 - 40 * gone, inn * (1 - gone));
  const u = out(part(T, 22.68, 22.98)); place(E.url, (W - width(E.url)) / 2, yl + (1 - u) * 40, u);
  const b = part(T, 22.95, 23.3) * .8; place(E.by, (W - width(E.by)) / 2, 960, b);
}

const pictures = new Map();
async function picture(n) {
  if (!pictures.has(n)) { pictures.clear(); pictures.set(n, await createImageBitmap(await (await fetch(`app/${String(n).padStart(5, '0')}.jpg`)).blob())); }
  return pictures.get(n);
}

window.render = async (F) => {
  const T = F - LEAD, cam = camera(T), up = smooth(part(T, RISE, RISE + .7)), top = mix(VIEW, 0, up);
  ctx.globalAlpha = 1; ctx.fillStyle = C.mat; ctx.fillRect(0, 0, W, H);
  if (up < 1) {
    const im = await picture(clamp(Math.round(F * FPS), 0, APP_LAST));
    ctx.imageSmoothingQuality = 'high'; const [x, y] = toScreen(cam, 0, 0); ctx.drawImage(im, x, y, 1128 * cam.s, 800 * cam.s);
    // The app shows an example to read out until an email exists. It is covered here, so it does not compete with the spoken line.
    if (T < 7.41) { const [l, t] = toScreen(cam, 612, 0); ctx.fillStyle = C.mat; ctx.fillRect(l, t, 540 * cam.s, 800 * cam.s); }
    underline(T, cam);
  }
  ctx.fillStyle = C.deep; ctx.fillRect(0, top, W, H - top);
  if (up > 0) { ctx.globalAlpha = up; ctx.fillStyle = C.mat; ctx.fillRect(0, top, W, H - top); ctx.globalAlpha = 1; }
  clock(T); spoken(T); fly(T, cam); ending(T);
};
window.ready = (async () => {
  voice = await (await fetch('env.json')).json();
  await Promise.all([400, 500, 600, 700].flatMap((w) => [document.fonts.load(`${w} 80px "Anek Devanagari"`, 'Half मम्मी'), document.fonts.load(`${w} 80px "Anek Devanagari"`, 'Half-Said')]).concat(document.fonts.load('400 80px Kalam', 'Aarav')));
  await document.fonts.ready; await render(0); return LENGTH;
})();
