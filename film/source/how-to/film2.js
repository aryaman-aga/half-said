// The how-to video. render(F) draws the picture at F seconds from cut.json: which recorded frame, where the hand is, what is said.
const W = 1920, H = 1080, APP = 960, K = W / 1440;
const C = { mat: '#1f5a4a', deep: '#0f3329', on: '#eef5ee', soft: '#a9c7ba', red: '#e2574d', pale: '#cfe2ee', ink: '#1b3a9e', paper: '#fbfcf8' };
let SANS = '"Anek Devanagari", "Anek Tamil"'; const HAND = 'Kalam, "Anek Tamil"';
const LANG = new URLSearchParams(location.search).get('lang') ?? '';
const ctx = document.querySelector('#c').getContext('2d');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), part = (t, a, b) => clamp((t - a) / (b - a));
const smooth = (p) => p * p * p * (10 + p * (6 * p - 15)), out = (p) => 1 - (1 - p) ** 3, mix = (a, b, p) => a + (b - a) * p;
const font = (size, face = SANS, weight = 500) => { ctx.font = `${weight} ${size}px ${face}`; };
let cut;
const before = (list, t) => { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m][0] <= t) a = m + 1; else b = m; } return a - 1; };

const MOVE = .95; // a camera move, in seconds
function camera(s, t) {
  let v = { x: 720, y: 360, z: 1 };
  for (const [at, x, y, z] of s.cams) { if (t <= at) break; const p = smooth(part(t, at, at + MOVE)); v = { x: mix(v.x, x, p), y: mix(v.y, y, p), z: Math.exp(mix(Math.log(v.z), Math.log(z), p)) }; }
  const [hw, hh] = [720 / v.z, 360 / v.z]; v.x = clamp(v.x, hw, 1440 - hw); v.y = clamp(v.y, hh, 720 - hh); return v;
}
const pictures = new Map();
async function picture(src) {
  if (!pictures.has(src)) { if (pictures.size > 3) pictures.delete(pictures.keys().next().value); pictures.set(src, await createImageBitmap(await (await fetch(src)).blob())); }
  return pictures.get(src);
}

function hand(s, t, cam) { // the pointer, drawn larger than life so it can be followed
  const i = before(s.cur, t); if (i < 0) return; const [a, b] = [s.cur[i], s.cur[i + 1] ?? s.cur[i]], q = b[0] - a[0] < .2 ? part(t, a[0], b[0] + 1e-6) : 0;
  const x = (mix(a[1], b[1], q) - cam.x) * cam.z * K + W / 2, y = (mix(a[2], b[2], q) - cam.y) * cam.z * K + APP / 2;
  const j = before(s.press, t), press = j < 0 ? null : s.press[j];
  if (press) { const p = part(t, press[0], press[0] + .5); if (p < 1) { ctx.save(); ctx.globalAlpha = .55 * (1 - p); ctx.strokeStyle = '#ffc94a'; ctx.lineWidth = 7 * (1 - p) + 1; ctx.beginPath(); ctx.arc(x, y, 12 + 44 * out(p), 0, 7); ctx.stroke(); ctx.restore(); } }
  const isDown = press && t < press[1], since = press ? (isDown ? part(t, press[0], press[0] + .06) : 1 - part(t, press[1], press[1] + .14)) : 0;
  ctx.save(); ctx.translate(x, y); const k = 2.05 * (1 - .16 * since); ctx.scale(k, k); ctx.shadowColor = '#0006'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  const arrow = new Path2D('M0 0V17.2L4 13.6L6.7 19.8L9.6 18.6L6.9 12.5H12.3Z'); ctx.fillStyle = '#111'; ctx.fill(arrow); ctx.shadowColor = 'transparent'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'; ctx.stroke(arrow); ctx.restore();
}

function face(x, y, size, t, talk) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 32, size / 32); ctx.rotate(Math.sin(t * 5) * .05); ctx.fillStyle = C.mat; ctx.beginPath(); ctx.roundRect(-16, -16, 32, 32, 6); ctx.fill(); ctx.fillStyle = C.pale;
  for (const ex of [-5, 5]) { ctx.beginPath(); ctx.arc(ex, -4, 2.4, 0, 7); ctx.fill(); } ctx.beginPath(); ctx.roundRect(-12, 3 - talk * 1.6, 12, 4 + talk * 3.2, 2); ctx.fill();
  for (const [i, dx] of [4.5, 10.5].entries()) { ctx.beginPath(); ctx.arc(dx, 5 - Math.max(0, Math.sin(t * 7 - i)) * 3, 2, 0, 7); ctx.fill(); } ctx.restore();
}

function band(F) {
  ctx.fillStyle = C.deep; ctx.fillRect(0, APP, W, H - APP);
  const chapter = cut.chapters.findLast((c) => F >= c.at); // which part of the video this is
  if (chapter) { const p = out(part(F, chapter.at, chapter.at + .4)); ctx.save(); ctx.globalAlpha = p; ctx.fillStyle = C.soft; font(30, SANS, 500); ctx.fillText(chapter.name, 54, APP + 71); ctx.restore(); }
  for (const l of cut.lines) {
    if (F < l.at - .02 || F > l.end) continue;
    const p = out(part(F, l.at, l.at + .16)) * (1 - part(F, l.end - .1, l.end)), isSaid = l.who === 'user';
    ctx.save(); ctx.globalAlpha = p; let size = 42; const face_ = () => font(size, isSaid ? HAND : SANS, isSaid ? 400 : 500); face_(); while (ctx.measureText(l.text).width > 1390) { size -= 1; face_(); }
    const w = ctx.measureText(l.text).width, sub = l.sub, by = sub ? APP + 56 : APP + 74; let left = Math.max(470, (W - w) / 2 + 60);
    if (left + w > W - 50) left = W - 50 - w;
    if (l.who === 'app') face(left - 46, APP + 60, 56, F, l.level[Math.round((F - l.at) * 60)] ?? 0);
    if (isSaid) { const lv = l.level[Math.round((F - l.at + l.skip) * 60)] ?? 0; ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(left - 40, by - 14, 10 + 8 * lv, 0, 7); ctx.fill(); }
    ctx.fillStyle = l.who === 'app' ? C.pale : isSaid ? '#fff' : C.on;
    if (isSaid) { // words appear as they are spoken
      const words = l.text.split(' '); let x = left, n = 0; const total = l.text.length, gap = ctx.measureText(' ').width;
      for (const word of words) { const at = l.at + (n / total) * (l.end - l.at) * .93, q = out(part(F, at - .05, at + .12)); ctx.globalAlpha = p * q; ctx.fillText(word, x, by + (1 - q) * 12); x += ctx.measureText(word).width + gap; n += word.length + 1; }
      ctx.globalAlpha = p;
    } else ctx.fillText(l.text, left, by);
    if (sub) { ctx.fillStyle = C.soft; font(28, SANS, 400); ctx.fillText(sub, left, APP + 98); }
    ctx.restore();
  }
}

async function paper(F) { // the PDF the app made, shown for a moment
  const { pdf } = cut; if (!pdf || F < pdf.at || F > pdf.end) return; const im = await picture('pdf.png');
  const p = smooth(part(F, pdf.at, pdf.at + .55)), q = smooth(part(F, pdf.end - .45, pdf.end)), h = 880, w = h * im.width / im.height;
  ctx.save(); ctx.globalAlpha = .55 * p * (1 - q); ctx.fillStyle = C.deep; ctx.fillRect(0, 0, W, APP); ctx.globalAlpha = 1; ctx.beginPath(); ctx.rect(0, 0, W, APP); ctx.clip();
  ctx.translate(W / 2, APP / 2 + (1 - p) * 980 + q * 980); ctx.rotate(mix(.05, -.012, p)); ctx.shadowColor = '#0008'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14; ctx.imageSmoothingQuality = 'high'; ctx.fillStyle = '#fff'; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.shadowColor = 'transparent'; ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
}

function ending(F) {
  const t = F - cut.end; if (t < 0) return; const p = smooth(part(t, 0, .6)), top = mix(APP, 0, p); ctx.fillStyle = C.mat; ctx.fillRect(0, top, W, H - top);
  const line = (text, y, size, weight, at, o = 1, stretch = 'normal') => { const q = out(part(t, at, at + .35)); ctx.save(); ctx.globalAlpha = q * o; ctx.fillStyle = C.on; ctx.textAlign = 'center'; font(size, SANS, weight); ctx.fontStretch = stretch; ctx.fillText(text, W / 2, y + (1 - q) * 26); ctx.restore(); };
  line('Half-Said', 520, 250, 700, .45, 1, 'semi-condensed'); line(cut.endText?.[0] ?? 'Say it once, and it is written.', 640, 60, 400, .95); line('halfsaid.onrender.com', 770, 76, 500, 1.6); line(cut.endText?.[1] ?? 'Powered by Sarvam. Voices by Bulbul. The form, names and numbers are made up.', 985, 32, 400, 2.1, .8);
}

window.render = async (F) => {
  ctx.globalAlpha = 1; const s = cut.scenes.findLast((x) => F >= x.at) ?? cut.scenes[0], t = F - s.at + s.from, cam = camera(s, t);
  const n = Math.max(0, before(s.frames, t)), im = await picture(`${s.dir}/f/${String(s.frames[n][1]).padStart(5, '0')}.jpg`);
  ctx.fillStyle = C.mat; ctx.fillRect(0, 0, W, H); ctx.imageSmoothingQuality = 'high';
  const k = cam.z * K; ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, APP); ctx.clip(); ctx.drawImage(im, W / 2 - cam.x * k, APP / 2 - cam.y * k, 1440 * k, 720 * k); hand(s, t, cam); ctx.restore();
  const edge = Math.min(s.fresh ? part(F, s.at, s.at + .22) : 1, !s.last || s === cut.scenes.at(-1) ? 1 : 1 - part(F, s.at + s.long - .22, s.at + s.long)); if (edge < 1) { ctx.globalAlpha = 1 - edge; ctx.fillStyle = C.mat; ctx.fillRect(0, 0, W, APP); ctx.globalAlpha = 1; }
  await paper(F); band(F); ending(F);
};
window.ready = (async () => {
  cut = await (await fetch(`cut${LANG && '-' + LANG}.json`)).json(); cut.scenes = cut.scenes.map((s) => ({ ...cut.takes[s.take], ...s }));
  if (cut.font) SANS = `"Anek Devanagari", "${cut.font}", "Anek Tamil"`;
  await Promise.all([400, 500, 700].flatMap((w) => ['अम', 'அம', 'అమ', 'অম'].map((x, i) => document.fonts.load(`${w} 40px "Anek ${['Devanagari', 'Tamil', 'Telugu', 'Bangla'][i]}"`, x))));
  await Promise.all([400, 500, 700].map((w) => document.fonts.load(`${w} 80px "Anek Devanagari"`, 'Half मम्मी')).concat(document.fonts.load('400 80px Kalam', 'Aarav'), [400, 500].map((w) => document.fonts.load(`${w} 40px "Anek Tamil"`, 'ரவி'))));
  await document.fonts.ready; await render(0); return cut.length;
})();

// For the other languages: only the strip under the app. Says whether it changed since the last call.
let last = '';
window.strip = (F, clean) => { ctx.globalAlpha = 1; const all = cut.lines; if (clean) cut.lines = []; band(F); cut.lines = all; const d = new Uint32Array(ctx.getImageData(0, APP, W, H - APP).data.buffer); let h = 7; for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i], 16777619); const is = String(h) !== last; last = String(h); return is; };
