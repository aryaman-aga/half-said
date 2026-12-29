import test from 'node:test';
import assert from 'node:assert/strict';
import { cutOf, findBlanks, halvesOf } from '../public/blanks.js';
import { evenLight, unwarp } from '../public/page.js';

const W = 1000;
const H = 700;

/** A small drawing kit: light paper with dark print, no image files needed. */
function page() {
  const px = new Float32Array(W * H).fill(238);
  const fill = (x, y, w, h, v = 40) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px[Math.round(j) * W + Math.round(i)] = v; };
  const kit = {
    px,
    fill,
    box(x, y, w, h, t = 2, v = 40) { fill(x, y, w, t, v); fill(x, y + h - t, w, t, v); fill(x, y, t, h, v); fill(x + w - t, y, t, h, v); return kit; },
    line(x, y, w, t = 2) { fill(x, y, w, t); return kit; },
    dots(x, y, w) { for (let i = 0; i < w; i += 7) fill(x + i, y, 2, 2); return kit; },
    latin(x, y, letters) { for (let i = 0; i < letters; i++) { fill(x + i * 11, y, 2, 14); fill(x + i * 11, y + (i % 3) * 6, 7, 2); } return kit; },
    ring(cx, cy, r, t = 2) { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r && d > r - t) fill(x, y, 1, 1); } return kit; },
    hindi(x, y, letters) { fill(x, y, letters * 13, 2); for (let i = 0; i < letters; i++) { fill(x + i * 13 + 8, y, 2, 15); fill(x + i * 13 + 2, y + 7, 7, 2); } return kit; },
    find: () => findBlanks(Uint8Array.from(px), W, H),
    map(change) { const old = px.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px[y * W + x] = change(x, y, old); return kit; },
  };
  return kit;
}
const near = (a, b, by = 8) => Math.abs(a - b) <= by;
const at = (blank, x, y, w, h) => near(blank.x, x) && near(blank.y, y) && near(blank.w, w, 12) && near(blank.h, h, 12);

test('blank paper and plain print have nothing to fill', () => {
  assert.deepEqual(page().find(), []);
  assert.deepEqual(page().latin(80, 100, 30).hindi(80, 140, 8).hindi(210, 140, 5).latin(80, 180, 40).find(), []);
});

test('an empty box is found, a box with print in it is not', () => {
  const found = page().latin(60, 110, 8).box(200, 100, 300, 40).box(60, 200, 300, 40).latin(75, 212, 22).find();
  assert.equal(found.length, 1);
  assert.equal(found[0].type, 'box');
  assert.ok(at(found[0], 200, 100, 300, 40), JSON.stringify(found[0]));
});

test('table cells: the empty answer cells are found, the label cells are not', () => {
  const p = page();
  for (let r = 0; r < 3; r++) p.box(60, 100 + r * 48, 220, 50).box(278, 100 + r * 48, 500, 50).latin(75, 116 + r * 48, 9);
  const found = p.find();
  assert.deepEqual(found.map((b) => b.type), ['box', 'box', 'box']);
  assert.ok(found.every((b) => near(b.x, 278) && near(b.w, 500, 12)));
});

test('a cell with its label inside leaves the free part to write in', () => {
  const [blank, ...rest] = page().box(60, 100, 600, 44).latin(72, 114, 8).find();
  assert.equal(rest.length, 0);
  assert.ok(blank.x > 155 && blank.x + blank.w <= 662 && blank.w > 420, JSON.stringify(blank));
});

test('a line after a label, a line under a label and a dotted line are all places to write', () => {
  const found = page().latin(60, 100, 6).line(140, 116, 300).latin(60, 200, 6).line(60, 220, 400).latin(60, 300, 6).dots(140, 315, 320).find();
  assert.deepEqual(found.map((b) => b.type), ['line', 'line', 'line']);
  assert.ok(near(found[0].x, 140) && near(found[0].y + found[0].h, 116, 4));
  assert.ok(found[1].x >= 122, 'must start after the label');
  assert.ok(near(found[2].x, 140, 10) && near(found[2].w, 320, 14));
});

test('the bar on top of a Hindi word is not a line to write on', () => {
  const found = page().hindi(60, 100, 12).hindi(60, 150, 9).hindi(200, 150, 7).line(320, 166, 250).find();
  assert.equal(found.length, 1);
  assert.ok(near(found[0].x, 320));
});

test('a row of small squares is one blank with that many letters', () => {
  const p = page();
  for (let i = 0; i < 10; i++) p.box(200 + i * 28, 100, 30, 32);
  const [comb, ...rest] = p.find();
  assert.equal(rest.length, 0);
  assert.equal(comb.type, 'comb');
  assert.equal(comb.cells, 10);
  assert.ok(at(comb, 200, 100, 282, 32));
});

test('single squares are for ticking', () => {
  const found = page().box(100, 100, 24, 24).latin(134, 104, 5).box(260, 100, 24, 24).latin(294, 104, 7).find();
  assert.deepEqual(found.map((b) => b.type), ['tick', 'tick']);
});

test('a slight tilt and a shadow across the page change nothing', () => {
  const draw = () => page().latin(60, 110, 8).box(200, 100, 400, 40).box(200, 200, 200, 40).box(398, 200, 200, 40).latin(60, 310, 6).line(140, 330, 400);
  const straight = draw().find();
  const angle = Math.PI / 180;
  const tilted = draw()
    .map((x, y, old) => {
      const sx = 500 + (x - 500) * Math.cos(angle) + (y - 350) * Math.sin(angle);
      const sy = 350 - (x - 500) * Math.sin(angle) + (y - 350) * Math.cos(angle);
      const x0 = Math.floor(sx); const y0 = Math.floor(sy); const fx = sx - x0; const fy = sy - y0;
      if (x0 < 0 || y0 < 0 || x0 >= W - 1 || y0 >= H - 1) return 238;
      const v = (i, j) => old[(y0 + j) * W + x0 + i];
      return (v(0, 0) * (1 - fx) + v(1, 0) * fx) * (1 - fy) + (v(0, 1) * (1 - fx) + v(1, 1) * fx) * fy;
    })
    .map((x, y, old) => old[y * W + x] * (1 - 0.55 * (x / W)) + ((x * 7 + y * 13) % 9) - 4)
    .find();
  assert.deepEqual(tilted.map((b) => b.type), straight.map((b) => b.type));
  assert.equal(straight.length, 4);
  tilted.forEach((b, i) => assert.ok(near(b.x, straight[i].x, 14) && near(b.y, straight[i].y, 14), `${JSON.stringify(b)} vs ${JSON.stringify(straight[i])}`));
});

test('blanks are numbered the way people read, top to bottom and left to right', () => {
  const found = page().box(500, 98, 200, 40).box(100, 102, 200, 40).box(100, 200, 200, 40).find();
  assert.deepEqual(found.map((b) => [b.n, Math.round(b.x / 100)]), [[1, 1], [2, 5], [3, 1]]);
});

test('a frame around the whole form is not a blank, but what is inside still counts', () => {
  const found = page().box(20, 20, 960, 660, 3).latin(60, 110, 8).box(200, 100, 300, 40).latin(60, 220, 8).line(170, 236, 300).find();
  assert.deepEqual(found.map((b) => b.type), ['box', 'line']);
});

test('straightening maps the four corners of the page to the four corners of the picture', () => {
  const src = { width: 40, height: 40, data: new Uint8ClampedArray(40 * 40 * 4).fill(255) };
  const paint = (x, y, v) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) src.data[((y + j) * 40 + x + i) * 4] = v; };
  const corners = [[5, 4], [34, 7], [36, 33], [3, 35]];
  corners.forEach(([x, y], i) => paint(x, y, 10 + i * 50));
  const out = unwarp(src, corners, 60, 50);
  const red = (x, y) => out[(y * 60 + x) * 4];
  assert.deepEqual([red(1, 1), red(58, 1), red(58, 48), red(1, 48)], [10, 60, 110, 160]);
});

test('the edge of the paper is not a line to write on', () => {
  const p = page().latin(60, 110, 8).box(200, 100, 300, 40);
  p.fill(0, H - 9, 600, 9, 90);
  p.fill(300, 0, 700, 5, 90);
  assert.equal(p.find().length, 1);
});

test('shadow and yellow light come out as white paper, and print stays dark', () => {
  const p = page().latin(60, 110, 60).box(200, 300, 300, 80);
  const rgba = new Uint8ClampedArray(W * H * 4);
  const light = (x, y) => (x > 500 + y * 0.2 ? 0.55 : 1) * (1 - 0.2 * (y / H));
  for (let i = 0; i < W * H; i++) [1, 0.96, 0.82].forEach((tint, c) => { rgba[i * 4 + c] = p.px[i] * light(i % W, Math.floor(i / W)) * tint; });
  evenLight(rgba, W, H);
  const at = (x, y) => [...rgba.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];
  for (const [x, y] of [[20, 20], [950, 20], [950, 680], [40, 680], [350, 340]]) assert.ok(at(x, y).every((v) => v > 235), `paper at ${x},${y} is ${at(x, y)}`);
  assert.ok(at(300, 300).every((v) => v < 90), `print is ${at(300, 300)}`);
});

test('corners placed carelessly: a table tilted by 2.5 degrees still gives its answer cells, not its label cells', () => {
  const p = page();
  for (let r = 0; r < 4; r++) p.box(60, 150 + r * 64, 260, 66).box(318, 150 + r * 64, 620, 66).latin(75, 176 + r * 64, 9);
  const a = (2.5 * Math.PI) / 180;
  const found = p.map((x, y, old) => {
    const sx = Math.round(500 + (x - 500) * Math.cos(a) + (y - 350) * Math.sin(a));
    const sy = Math.round(350 - (x - 500) * Math.sin(a) + (y - 350) * Math.cos(a));
    return sx < 0 || sy < 0 || sx >= W || sy >= H ? 238 : old[sy * W + sx];
  }).find();
  assert.deepEqual(found.map((b) => b.type), ['box', 'box', 'box', 'box']);
  for (const b of found) assert.ok(b.x > 300 && b.w > 560 && near(b.h, 64, 6), JSON.stringify(b));
});

// --- what six real forms showed (29 Dec): a school admission, KYC, Aadhaar, a hospital claim, a caste certificate and a notice ---

test('several dotted gaps on one row are a blank each, though letters sit between them', () => {
  const found = page().latin(40, 100, 9).dots(145, 113, 180).latin(330, 100, 6).dots(400, 113, 180).latin(586, 100, 8).dots(680, 113, 180).find();
  assert.equal(found.length, 3);
  [145, 400, 680].forEach((x, i) => assert.ok(near(found[i].x, x, 14) && near(found[i].w, 180, 20), JSON.stringify(found[i])));
});

test('a short dotted gap, as for an age, is a place to write', () => {
  const found = page().latin(40, 100, 9).dots(145, 113, 48).latin(200, 100, 6).find();
  assert.equal(found.length, 1);
});

test('squares printed in pale grey count as much as black ones', () => {
  const p = page();
  for (let i = 0; i < 10; i++) p.box(200 + i * 17, 100, 19, 19, 2, 208);
  p.box(200, 200, 300, 40, 2, 214).latin(60, 212, 8);
  assert.deepEqual(p.find().map((b) => [b.type, b.cells]), [['comb', 10], ['box', undefined]]);
});

test('a square for ticking may be half as wide again as it is tall', () => {
  const found = page().box(100, 100, 27, 18).latin(134, 102, 5).box(260, 100, 27, 18).latin(294, 102, 7).find();
  assert.deepEqual(found.map((b) => b.type), ['tick', 'tick']);
});

const date = (p, size, gap, letters) => {
  const at = [];
  let x = 200;
  for (const group of [2, 2, 4]) {
    for (let i = 0; i < group; i++, x += size) { at.push(x); p.box(x, 100, size + 2, size + 2, 2, letters ? 190 : 40); if (letters) p.latin(x + size / 2 - 3, 100 + size / 2 - 7, 1); }
    x += gap;
  }
  return at;
};
test('squares for day, month and year are one blank, and each letter knows its square', () => {
  for (const [size, gap, letters] of [[18, 20, false], [48, 30, false], [24, 20, true]]) {
    const p = page().latin(60, 108, 8);
    const at = date(p, size, gap, letters);
    const [blank, ...rest] = p.find();
    assert.equal(rest.length, 0, JSON.stringify(rest));
    assert.deepEqual([blank.type, blank.cells], ['comb', 8]);
    assert.ok(blank.at.every((x, i) => near(x, at[i], 4)), `${blank.at} is not ${at}`);
  }
});

test('three groups of four squares, as for Aadhaar, are one blank of twelve', () => {
  const p = page();
  for (let g = 0; g < 3; g++) for (let i = 0; i < 4; i++) p.box(200 + g * 105 + i * 20, 100, 22, 22);
  const found = p.find();
  assert.deepEqual(found.map((b) => [b.type, b.cells]), [['comb', 12]]);
});

test('a tail hanging from the row above does not cut a line in two', () => {
  const p = page().latin(60, 100, 6).line(140, 116, 400);
  p.fill(330, 88, 6, 8);
  const found = p.find();
  assert.equal(found.length, 1);
  assert.ok(near(found[0].x, 140) && near(found[0].w, 400, 12), JSON.stringify(found[0]));
});

test('the box of a question with its own ticks is not one more blank', () => {
  const found = page().box(60, 100, 860, 34).latin(72, 110, 8).box(200, 106, 22, 22).latin(230, 110, 8).box(340, 106, 22, 22).latin(370, 110, 6).find();
  assert.deepEqual(found.map((b) => b.type), ['tick', 'tick']);
});

test('small ticking squares of three millimetres are found too, black or grey', () => {
  const found = page().box(100, 100, 16, 16, 1.5).latin(134, 102, 5).box(260, 100, 16, 16, 2, 205).latin(294, 102, 7).find();
  assert.deepEqual(found.map((b) => b.type), ['tick', 'tick']);
});

test('tiny print is not a dotted line', () => {
  const p = page();
  for (let i = 0; i < 60; i++) { p.fill(200 + i * 5, 100 + (i % 4 ? 2 : 0), 1, i % 4 ? 5 : 7, 120); p.fill(200 + i * 5, 104, 3, 1, 120); }
  assert.deepEqual(p.find(), []);
});

test('the rule under a heading is not a line to write on, a bare one is', () => {
  assert.deepEqual(page().latin(400, 100, 20).line(60, 122, 880, 3).find(), []);
  assert.deepEqual(page().latin(60, 60, 8).line(60, 122, 880).find().map((b) => b.type), ['line']);
});

test('a faint border inside a table is not a line to write on', () => {
  const p = page().box(60, 100, 860, 120).latin(72, 112, 14).latin(72, 152, 30);
  p.fill(62, 140, 856, 2, 214);
  assert.ok(p.find().every((b) => b.type !== 'line'));
});

test('rows of pale squares that almost touch are still two rows', () => {
  const p = page();
  for (const y of [100, 124]) for (let i = 0; i < 20; i++) p.box(200 + i * 17, y, 19, 20, 2, 205);
  assert.deepEqual(p.find().map((b) => [b.type, b.cells]), [['comb', 20], ['comb', 20]]);
});

test('a line with the next line or the next row of print close below it is still a place to write', () => {
  const found = page().latin(60, 100, 6).line(140, 116, 300).line(60, 124, 880, 3).latin(60, 200, 6).line(140, 216, 300).latin(60, 225, 70).find();
  assert.deepEqual(found.map((b) => [b.type, Math.round(b.x / 20)]), [['line', 7], ['line', 7]]);
});

test('white letters on a dark band hold no squares to tick', () => {
  const p = page();
  p.fill(60, 100, 500, 40, 40);
  p.box(80, 108, 24, 24, 3, 235).box(120, 108, 24, 24, 3, 235);
  assert.deepEqual(p.find(), []);
});

test('two questions in one cell: the room between them is for the first', () => {
  const p = page().box(60, 100, 880, 34).latin(72, 110, 6).latin(560, 110, 10);
  for (let i = 0; i < 10; i++) p.box(700 + i * 20, 104, 22, 24);
  const found = p.find();
  assert.deepEqual(found.map((b) => b.type), ['box', 'comb']);
  assert.ok(found[0].x > 130 && found[0].x + found[0].w < 562, JSON.stringify(found[0]));
});

test('a label with a note under it leaves the room beside the label', () => {
  const [blank, ...rest] = page().box(60, 100, 880, 50).latin(72, 106, 6).latin(72, 130, 62).find();
  assert.equal(rest.length, 0);
  assert.ok(blank.x > 130 && blank.w > 700 && blank.y + blank.h <= 130, JSON.stringify(blank));
});

test('a round letter is not a square to tick', () => {
  const p = page().box(300, 100, 20, 20);
  for (const [cx, cy] of [[110, 110], [160, 110]]) for (let y = cy - 14; y <= cy + 14; y++) for (let x = cx - 12; x <= cx + 12; x++) { const d = Math.hypot((x - cx) / 12, (y - cy) / 14); if (d <= 1 && d > 0.8) p.fill(x, y, 1, 1); }
  assert.deepEqual(p.find().map((b) => [b.type, b.x > 290]), [['tick', true]]);
});

test('tiny grey print, half too pale to be ink, is not a line to write on', () => {
  const p = page();
  for (let i = 0; i < 60; i++) { p.fill(200 + i * 5, 100, 1, 7, 205); p.fill(200 + i * 5, 103, 3, 1, 190); p.fill(200 + i * 5, 106, 4, 1, 212); }
  assert.deepEqual(p.find(), []);
});

test('two lines for an address, close together, are both places to write', () => {
  const found = page().latin(60, 100, 6).line(140, 116, 500).line(140, 132, 500).latin(660, 120, 9).find();
  assert.deepEqual(found.map((b) => b.type), ['line', 'line']);
  assert.ok(found[1].y >= 116, 'the second must not cover the first line');
});

test('a label with a note under it, on a page that is not quite straight', () => {
  const p = page().box(60, 100, 880, 50).latin(72, 108, 6).latin(72, 130, 62);
  const [blank, ...rest] = p.map((x, y, old) => old[Math.min(H - 1, Math.max(0, Math.round(y + (x - 500) * 0.012))) * W + x]).find();
  assert.equal(rest.length, 0);
  assert.ok(blank && blank.x > 130 && blank.w > 300, JSON.stringify(blank));
});

test('tiny black print, read as a thick row of dots, is not a line to write on', () => {
  const p = page();
  for (let i = 0; i < 40; i++) { p.fill(200 + i * 6, 100, 1, 6, 60); p.fill(200 + i * 6, 100, 4, 1, 60); p.fill(200 + i * 6, 102, 4, 2, 60); p.fill(200 + i * 6, 105, 4, 1, 60); }
  assert.deepEqual(p.find(), []);
});

test('groups of four with a closed gap between them are still one Aadhaar number', () => {
  const p = page();
  for (const g of [0, 1, 2]) for (let i = 0; i < 4; i++) p.box(200 + g * 112 + i * 20, 100, 22, 24);
  for (const g of [0, 1]) p.box(280 + g * 112, 100, 34, 24);
  assert.deepEqual(p.find().map((b) => [b.type, b.cells]), [['comb', 12]]);
});

test('a crowded page is cut between two rows, about halfway, and never through a blank', () => {
  const row = (y, h = 20) => [0, 1, 2].map((i) => ({ x: i * 300, y, w: 200, h }));
  const rows = (count) => Array.from({ length: count }, (_, i) => row(100 + i * 30)).flat();
  assert.equal(cutOf(rows(13)), undefined, '39 blanks fit on one picture');
  const cut = cutOf(rows(20));
  assert.equal(rows(20).filter((b) => b.y + b.h < cut).length, 30);
  assert.ok(!rows(20).some((b) => cut > b.y && cut < b.y + b.h));
  const photo = { x: 900, y: 300, w: 200, h: 200 };
  const beside = cutOf([...rows(20), photo]);
  assert.ok(beside <= 300 || beside >= 500, `${beside} goes through the photo box`);
  assert.equal(cutOf([...rows(20), { x: 900, y: 0, w: 100, h: 900 }]), undefined, 'no gap, so the page stays whole');
});

test('blanks side by side share a row, as on the page', () => {
  const found = page().box(60, 100, 200, 40).box(360, 103, 200, 40).box(660, 98, 200, 40).box(60, 300, 200, 40).box(60, 500, 200, 40).box(560, 500, 200, 40).find();
  assert.deepEqual(found.map((b) => [b.n, b.row]), [[1, 1], [2, 1], [3, 1], [4, 2], [5, 3], [6, 3]]);
});

test('round choices are for ticking, a round letter is not', () => {
  const found = page().latin(60, 104, 5).ring(160, 111, 12).latin(178, 104, 4).ring(300, 111, 12).latin(316, 104, 5).ring(68, 211, 8).latin(80, 204, 9).ring(300, 211, 8).latin(312, 204, 9).find();
  assert.deepEqual(found.map((b) => b.type), ['tick', 'tick']);
  assert.ok(near(found[0].x, 150) && near(found[1].x, 290), JSON.stringify(found));
});

test('a cell with round choices in it is not one more blank', () => {
  assert.deepEqual(page().box(60, 90, 600, 44).latin(72, 104, 5).ring(160, 111, 12).latin(178, 104, 3).ring(240, 111, 12).latin(258, 104, 3).find().map((b) => b.type), ['tick', 'tick']);
});

test('a long line right after its label is a place to write, not the rule under a heading', () => {
  const p = page().line(66, 122, 760);
  p.fill(50, 104, 12, 20);
  assert.deepEqual(p.find().map((b) => b.type), ['line']);
});

test('a small box standing at the end of a line does not make the line its border', () => {
  assert.deepEqual(page().latin(60, 126, 5).line(120, 138, 700).box(780, 100, 40, 40).find().map((b) => b.type).sort(), ['line', 'tick']);
});

test('a thick bar beside a line does not hide it', () => {
  const p = page().latin(60, 126, 5).line(120, 138, 500);
  p.fill(626, 60, 18, 200);
  assert.deepEqual(p.find().map((b) => b.type), ['line']);
});

test('a long table gives its first rows, so what is under it is still found', () => {
  const p = page();
  for (let r = 0; r < 24; r++) for (let c = 0; c < 5; c++) p.box(60 + c * 160, 40 + r * 24, 162, 26);
  const found = p.box(60, 640, 24, 24).latin(94, 644, 5).box(260, 640, 24, 24).latin(294, 644, 5).find();
  assert.deepEqual(found.slice(-2).map((b) => b.type), ['tick', 'tick']);
  assert.equal(found.length, 32);
});

test('tiny squares count when three or more stand in a row, as the holes of letters are no bigger', () => {
  const p = page();
  for (let i = 0; i < 4; i++) p.box(100 + i * 150, 100, 12, 12).latin(120 + i * 150, 99, 5);
  assert.deepEqual(p.box(100, 200, 12, 12).latin(120, 199, 5).find().map((b) => [b.type, b.y < 150]), Array(4).fill(['tick', true]));
});

test('both halves of a cut page keep the print between them, such as the headings of a table', () => {
  const blanks = [{ y: 40, h: 20 }, { y: 100, h: 20 }, { y: 200, h: 20 }, { y: 240, h: 20 }];
  assert.deepEqual(halvesOf(blanks, 160, 400), [[0, 200], [120, 400]]);
  assert.deepEqual(halvesOf(blanks, 230, 400), [[0, 230], [230, 400]], 'with no room for print between them, it is cut once');
});

test('a line that is thicker in one place is one place to write', () => {
  const p = page().latin(60, 106, 5).line(120, 120, 500);
  p.fill(300, 118, 40, 10);
  p.fill(300, 117, 9, 1);
  assert.deepEqual(p.find().map((b) => b.type), ['line']);
});

test('the outer columns of a table count, though they have no side of their own', () => {
  const p = page();
  for (let r = 0; r <= 4; r++) p.line(60, 100 + r * 30, 700);
  p.fill(160, 100, 4, 122); p.fill(400, 100, 2, 122); p.fill(660, 100, 4, 122);
  const found = p.find();
  assert.deepEqual(found.map((b) => b.type), Array(16).fill('box'));
  assert.ok(near(found[0].x, 60) && near(found[0].w, 100) && near(found[3].x, 664) && near(found[3].w, 96), JSON.stringify(found.slice(0, 4)));
});
