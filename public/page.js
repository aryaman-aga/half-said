// Straightens a photographed page. `unwarp` is pure, the rest needs a browser.
import { halvesOf } from './blanks.js';

/** Solves the eight numbers that carry the unit square onto four corners (Gaussian elimination). */
function homography(corners, w, h) {
  const to = [[0, 0], [w, 0], [w, h], [0, h]];
  const m = to.flatMap(([x, y], i) => {
    const [u, v] = corners[i];
    return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]];
  });
  for (let c = 0; c < 8; c++) {
    const best = m.slice(c).reduce((b, row, i) => (Math.abs(row[c]) > Math.abs(m[b][c]) ? c + i : b), c);
    [m[c], m[best]] = [m[best], m[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const by = m[r][c] / m[c][c];
      for (let k = c; k < 9; k++) m[r][k] -= by * m[c][k];
    }
  }
  return m.map((row, i) => row[8] / row[i]);
}

/** The page inside four corners (clockwise from top left), as RGBA pixels of a w by h picture. */
export function unwarp({ data, width, height }, corners, w, h) {
  const [a, b, c, d, e, f, g, k] = homography(corners, w - 1, h - 1);
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, o = 0; y < h; y++) {
    for (let x = 0; x < w; x++, o += 4) {
      const z = g * x + k * y + 1;
      const u = Math.min(width - 1.001, Math.max(0, (a * x + b * y + c) / z));
      const v = Math.min(height - 1.001, Math.max(0, (d * x + e * y + f) / z));
      const x0 = Math.floor(u); const y0 = Math.floor(v); const fx = u - x0; const fy = v - y0;
      const p = (y0 * width + x0) * 4; const q = p + width * 4;
      for (let i = 0; i < 3; i++) {
        out[o + i] = (data[p + i] * (1 - fx) + data[p + 4 + i] * fx) * (1 - fy) + (data[q + i] * (1 - fx) + data[q + 4 + i] * fx) * fy;
      }
      out[o + 3] = 255;
    }
  }
  return out;
}

const TILE = 40;
const WHITE = 250;

/** Takes shadows and yellow light off a page, in place, so it prints as black on white. */
export function evenLight(data, w, h) {
  const across = Math.ceil(w / TILE);
  const down = Math.ceil(h / TILE);
  const paper = new Float32Array(across * down * 3); // the colour of bare paper in each tile
  for (let ty = 0; ty < down; ty++) {
    for (let tx = 0; tx < across; tx++) {
      const each = (run) => { for (let y = ty * TILE; y < Math.min(h, (ty + 1) * TILE); y += 2) for (let x = tx * TILE; x < Math.min(w, (tx + 1) * TILE); x += 2) run((y * w + x) * 4); };
      let sum = 0; let count = 0;
      each((i) => { sum += data[i + 1]; count++; });
      const mean = sum / count;
      const bright = [0, 0, 0]; count = 0;
      each((i) => { if (data[i + 1] >= mean) { for (let c = 0; c < 3; c++) bright[c] += data[i + c]; count++; } });
      for (let c = 0; c < 3; c++) paper[(ty * across + tx) * 3 + c] = Math.max(80, bright[c] / count); // never lift a truly dark patch to white
    }
  }
  for (let y = 0; y < h; y++) {
    const fy = Math.min(down - 1, Math.max(0, y / TILE - 0.5)); const y0 = Math.floor(fy); const y1 = Math.min(down - 1, y0 + 1);
    for (let x = 0; x < w; x++) {
      const fx = Math.min(across - 1, Math.max(0, x / TILE - 0.5)); const x0 = Math.floor(fx); const x1 = Math.min(across - 1, x0 + 1);
      const i = (y * w + x) * 4; const dx = fx - x0; const dy = fy - y0;
      for (let c = 0; c < 3; c++) {
        const top = paper[(y0 * across + x0) * 3 + c] * (1 - dx) + paper[(y0 * across + x1) * 3 + c] * dx;
        const low = paper[(y1 * across + x0) * 3 + c] * (1 - dx) + paper[(y1 * across + x1) * 3 + c] * dx;
        data[i + c] = (data[i + c] * WHITE) / (top * (1 - dy) + low * dy);
      }
    }
  }
}

// --- below here needs a browser ---

const PAGE_WIDTH = 1400;
const MOST_SIDE = 2400;

const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width: Math.round(width), height: Math.round(height) });

/** A photo or picture file as a canvas, the right way up. Rejects if it is not a picture. */
export async function loadPhoto(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, MOST_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = canvasOf(image.naturalWidth * scale, image.naturalHeight * scale);
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** The page inside four corners, flat and `PAGE_WIDTH` wide. */
export function straighten(photo, corners) {
  const side = (a, b) => Math.hypot(corners[a][0] - corners[b][0], corners[a][1] - corners[b][1]);
  const across = (side(0, 1) + side(3, 2)) / 2;
  const down = (side(0, 3) + side(1, 2)) / 2;
  const page = canvasOf(PAGE_WIDTH, Math.min(PAGE_WIDTH * 2, (PAGE_WIDTH * down) / across));
  const pixels = unwarp(photo.getContext('2d').getImageData(0, 0, photo.width, photo.height), corners, page.width, page.height);
  evenLight(pixels, page.width, page.height);
  page.getContext('2d').putImageData(new ImageData(pixels, page.width, page.height), 0, 0);
  return page;
}

export function greyOf(page) {
  const { data } = page.getContext('2d').getImageData(0, 0, page.width, page.height);
  const grey = new Uint8Array(data.length / 4);
  for (let p = 0, i = 0; p < grey.length; p++, i += 4) grey[p] = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
  return grey;
}

/** Copies of the page, one or two, with each blank's number on a red tag, for the models that name them. In "[12]" the hooks keep it apart from the print. */
export function numbered(page, blanks, cut = page.height) {
  const copy = canvasOf(page.width, page.height);
  const context = copy.getContext('2d');
  context.drawImage(page, 0, 0);
  context.textBaseline = 'middle';
  for (const { n, x, y, w, h, type } of blanks) {
    const size = Math.max(18, Math.min(30, h * 0.8));
    const tag = `[${n}]`;
    context.font = `bold ${size * 0.9}px Arial, sans-serif`;
    const wide = context.measureText(tag).width;
    const left = type === 'tick' ? x + (w - wide) / 2 : x + 6;
    context.fillStyle = '#d00000';
    context.fillRect(left - 3, y + h / 2 - size * 0.6, wide + 6, size * 1.2);
    context.fillStyle = '#fff';
    context.fillText(tag, left, y + h / 2 + 1);
  }
  if (cut === page.height) return [copy];
  return halvesOf(blanks, cut, page.height).map(([from, to]) => {
    const half = canvasOf(page.width, to - from);
    half.getContext('2d').drawImage(copy, 0, -from);
    return half;
  });
}

export const jpegOf = (canvas, quality = 0.8) => canvas.toDataURL('image/jpeg', quality);
