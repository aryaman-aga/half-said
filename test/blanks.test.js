import test from 'node:test';
import assert from 'node:assert/strict';
import { findBlanks } from '../public/blanks.js';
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
    box(x, y, w, h, t = 2) { fill(x, y, w, t); fill(x, y + h - t, w, t); fill(x, y, t, h); fill(x + w - t, y, t, h); return kit; },
    line(x, y, w, t = 2) { fill(x, y, w, t); return kit; },
    dots(x, y, w) { for (let i = 0; i < w; i += 7) fill(x + i, y, 2, 2); return kit; },
    latin(x, y, letters) { for (let i = 0; i < letters; i++) { fill(x + i * 11, y, 2, 14); fill(x + i * 11, y + (i % 3) * 6, 7, 2); } return kit; },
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
