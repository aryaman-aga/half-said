// Finds the empty places on a blank form. Works on grey pixels only, so it can be tested without a browser.
// Sizes are fractions of the page width, so any resolution works. On A4, 0.01 is about 2 mm.

const MOST = 90;

/** Ink is whatever is clearly darker than its own surroundings, so shadows do not count. */
function inkOf(grey, w, h) {
  const r = Math.round(w * 0.025);
  const sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += grey[y * w + x];
      sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row;
    }
  }
  const ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r); const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r); const x1 = Math.min(w, x + r + 1);
      const mean = (sums[y1 * (w + 1) + x1] - sums[y0 * (w + 1) + x1] - sums[y1 * (w + 1) + x0] + sums[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      if (grey[y * w + x] < mean * 0.86 - 4) ink[y * w + x] = 1;
    }
  }
  return ink;
}

/** Marks every pixel that sits in an unbroken run of ink at least `least` long, along rows or columns. */
function runs(ink, w, h, least, down) {
  const out = new Uint8Array(w * h);
  const [outer, inner, step, skip] = down ? [w, h, w, 1] : [h, w, 1, w];
  for (let i = 0; i < outer; i++) {
    let from = 0;
    for (let j = 0; j <= inner; j++) {
      if (j < inner && ink[i * skip + j * step]) continue;
      if (j - from >= least) for (let k = from; k < j; k++) out[i * skip + k * step] = 1;
      from = j + 1;
    }
  }
  return out;
}

/** Joins evenly spaced dots and dashes into one run, so a dotted line looks like a drawn one. */
function joinDots(ink, w, h, { dot, gap, least }) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let start = -1; let end = -1; let count = 0;
    const close = () => { if (count >= 6 && end - start >= least) for (let k = start; k < end; k++) out[y * w + k] = 1; count = 0; start = -1; };
    for (let x = 0; x < w;) {
      if (!ink[y * w + x]) { if (start >= 0 && x - end > gap) close(); x++; continue; }
      let to = x;
      while (to < w && ink[y * w + to]) to++;
      if (to - x > dot) close();
      else { if (start < 0) start = x; end = to; count++; }
      x = to;
    }
    if (start >= 0) close();
  }
  return out;
}

/** Connected areas where `take` holds: the box and pixel count of each, or with `mark`, a map of the pixels of those it picks. */
function areas(take, w, h, { wide = 1, mark } = {}) {
  const seen = new Uint8Array(w * h);
  const marked = mark && new Uint8Array(w * h);
  const found = [];
  const stack = [];
  for (let start = 0; start < take.length; start++) {
    if (!take[start] || seen[start]) continue;
    let x0 = w; let x1 = 0; let y0 = h; let y1 = 0; let size = 0;
    const tip = [[0, 0, Infinity], [0, 0, Infinity], [0, 0, Infinity], [0, 0, Infinity]]; // its own corners, clockwise from top left
    seen[start] = 1;
    stack.push(start);
    const members = [];
    while (stack.length) {
      const p = stack.pop();
      if (mark) members.push(p);
      const x = p % w; const y = (p - x) / w;
      size++;
      if (x + y < tip[0][2]) tip[0] = [x, y, x + y];
      if (y - x < tip[1][2]) tip[1] = [x, y, y - x];
      if (-x - y < tip[2][2]) tip[2] = [x, y, -x - y];
      if (x - y < tip[3][2]) tip[3] = [x, y, x - y];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      const near = (nx, ny) => { const q = ny * w + nx; if (nx >= 0 && ny >= 0 && nx < w && ny < h && take[q] && !seen[q]) { seen[q] = 1; stack.push(q); } };
      near(x, y - 1); near(x, y + 1);
      for (let d = 1; d <= wide; d++) { near(x - d, y); near(x + d, y); if (wide > 1) { near(x - d, y - 1); near(x + d, y - 1); near(x - d, y + 1); near(x + d, y + 1); } }
    }
    const area = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, size, tip };
    found.push(area);
    if (mark?.(area)) for (const p of members) marked[p] = 1;
  }
  return marked ?? found;
}

/** Where the ink inside an area begins and ends, and how much there is. */
function inkIn(ink, w, { x, y, w: bw, h: bh }) {
  const got = { left: Infinity, right: -1, top: Infinity, bottom: -1, count: 0 };
  for (let j = Math.max(0, y); j < y + bh; j++) {
    for (let i = Math.max(0, x); i < x + bw; i++) {
      if (!ink[j * w + i]) continue;
      got.count++;
      got.left = Math.min(got.left, i); got.right = Math.max(got.right, i);
      got.top = Math.min(got.top, j); got.bottom = Math.max(got.bottom, j);
    }
  }
  return got;
}

const inset = (b, by) => ({ x: b.x + by, y: b.y + by, w: b.w - 2 * by, h: b.h - 2 * by });
/** True when an area fills the shape between its own four corners, at whatever tilt. */
function isFourSided({ tip, size }) {
  const twice = tip.reduce((sum, [x, y], i) => { const [nx, ny] = tip[(i + 1) % 4]; return sum + x * ny - nx * y; }, 0);
  return size / (Math.abs(twice) / 2) > 0.75 && size / (Math.abs(twice) / 2) < 1.6;
}

/** A tilted cell as an upright one of its real height, lined up near its left end, where writing starts. */
function level({ tip: [a, b, c, d], x, w }) {
  const y = a[1] * 0.75 + b[1] * 0.25;
  return { x, w, y: Math.round(y), h: Math.round(d[1] * 0.75 + c[1] * 0.25 - y) + 1 };
}

const isLike = (a, b, by = 0.25) => Math.abs(a - b) <= by * Math.max(a, b);

export function findBlanks(grey, w, h) {
  const u = (part) => Math.max(1, Math.round(w * part));
  const ink = inkOf(grey, w, h);
  const across = runs(ink, w, h, u(0.02), false);
  const down = runs(ink, w, h, u(0.0125), true);

  // 1. Boxes and table cells are the areas of paper fully closed in by drawn lines.
  const open = new Uint8Array(w * h).fill(1);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (!across[p] && !down[p]) continue;
      open[p] = open[p - 1] = open[p + 1] = open[p - w] = open[p + w] = 0; // a little thicker, to close small gaps in the print
    }
  }
  const closed = areas(open, w, h).filter((a) => a.x > 0 && a.y > 0 && a.x + a.w < w && a.y + a.h < h
    && a.w >= u(0.011) && a.h >= u(0.011) && isFourSided(a));
  const grown = closed.map((a) => inset(level(a), -2));

  // Long drawn lines are not print. On a tilted page a box's own border crosses its corners.
  const drawn = areas(across.map((v, p) => v | down[p]), w, h, { mark: (a) => Math.max(a.w, a.h) >= u(0.03) });
  const print = ink.map((v, p) => (drawn[p] || drawn[p - 1] || drawn[p + 1] || drawn[p - w] || drawn[p + w] ? 0 : v));
  const cells = [];
  const labelled = [];
  for (const cell of grown) {
    const inside = inkIn(print, w, inset(cell, 5));
    if (inside.count <= Math.min(0.004 * cell.w * cell.h, u(0.01) ** 2)) cells.push(cell); // a few specks are only dirt
    else labelled.push({ cell, inside });
  }

  // A cell that holds its own label still has room to write, unless the answer cell is right beside it.
  const blanks = [];
  for (const { cell, inside } of labelled) {
    if (cell.h > u(0.11)) continue; // a frame around part of the form
    const beside = cells.some((c) => Math.abs(c.x - (cell.x + cell.w)) < u(0.008) && Math.min(c.y + c.h, cell.y + cell.h) - Math.max(c.y, cell.y) > 0.6 * Math.min(c.h, cell.h));
    if (beside) continue;
    const right = { x: inside.right + u(0.008), y: cell.y, w: cell.x + cell.w - inside.right - u(0.008), h: cell.h };
    const below = { x: cell.x, y: inside.bottom + 3, w: cell.w, h: cell.y + cell.h - inside.bottom - 3 };
    if (below.h >= u(0.016) && below.w * below.h > right.w * right.h) blanks.push({ ...below, type: 'box' });
    else if (right.w >= Math.max(u(0.06), 0.35 * cell.w)) blanks.push({ ...right, type: 'box' });
  }

  // 2. Small equal cells side by side take one letter each. A small square alone is for ticking.
  const isSmall = (c) => c.w <= u(0.045) && c.h <= u(0.045) && c.w / c.h > 0.4 && c.w / c.h < 1.7;
  const small = cells.filter(isSmall).sort((a, b) => a.x - b.x);
  const used = new Set();
  for (const first of small) {
    if (used.has(first)) continue;
    const row = [first];
    for (const c of small) {
      const last = row.at(-1);
      if (c !== last && c.x > last.x && Math.abs(c.x - last.x - last.w) <= u(0.007) && Math.abs(c.y - last.y) <= u(0.006) && isLike(c.w, last.w) && isLike(c.h, last.h)) row.push(c);
    }
    row.forEach((c) => used.add(c));
    const { x, y } = first;
    if (row.length >= 3) blanks.push({ x, y, w: row.at(-1).x + row.at(-1).w - x, h: first.h, type: 'comb', cells: row.length });
    else for (const c of row) if (isLike(c.w, c.h, 0.35)) blanks.push({ x: c.x, y: c.y, w: c.w, h: c.h, type: 'tick' });
  }
  for (const c of cells) if (!isSmall(c) && c.w >= u(0.035) && c.h >= u(0.014)) blanks.push({ x: c.x, y: c.y, w: c.w, h: c.h, type: 'box' });

  // 3. A drawn or dotted line is a place to write if there is free paper above it and nothing hangs from it.
  // The bar on top of a Hindi word is also a line, but its letters hang from it.
  const least = u(0.055);
  const dotted = joinDots(ink, w, h, { dot: u(0.009), gap: u(0.011), least });
  const lines = new Uint8Array(w * h);
  for (let p = 0; p < lines.length; p++) lines[p] = across[p] | dotted[p];
  const tall = u(0.024);
  for (const line of areas(lines, w, h, { wide: u(0.008) })) {
    if (line.w < least || line.h > u(0.006) + 0.05 * line.w) continue;
    if (line.y < u(0.015) || line.y + line.h > h - u(0.015)) continue; // the edge of the paper
    const isEdge = grown.some((c) => (Math.abs(line.y - c.y) < u(0.012) || Math.abs(line.y - c.y - c.h) < u(0.012)) && Math.min(line.x + line.w, c.x + c.w) - Math.max(line.x, c.x) > 0.5 * Math.min(line.w, c.w));
    if (isEdge) continue;
    // Looks along the line in narrow strips, following its slope, for the longest stretch that is free.
    const strip = u(0.004);
    const heightAt = (x) => { for (let y = line.y; y < line.y + line.h; y++) if (lines[y * w + x]) return y; return -1; };
    let best = null; let from = null; let y = line.y;
    for (let x = line.x; x <= line.x + line.w; x += strip) {
      const here = x < line.x + line.w ? heightAt(x) : -1;
      if (here >= 0) y = here;
      let bottom = y;
      while (bottom < h - 1 && bottom - y < u(0.006) && lines[bottom * w + Math.min(x, w - 1)]) bottom++;
      const isFree = x < line.x + line.w && y - tall > 0
        && !inkIn(ink, w, { x, y: y - tall, w: strip, h: tall - 3 }).count
        && inkIn(ink, w, { x, y: bottom + 2, w: strip, h: u(0.007) }).count === 0;
      if (isFree) from ??= { x, y };
      if ((!isFree || x + strip > line.x + line.w) && from) {
        const end = isFree ? line.x + line.w : x;
        if (!best || end - from.x > best.w) best = { x: from.x, w: end - from.x, y: Math.min(from.y, y) };
        from = null;
      }
    }
    if (best && best.w >= least) blanks.push({ x: best.x, y: best.y - tall, w: best.w, h: tall, type: 'line' });
  }

  // 4. Reading order: rows from the top, each from the left.
  const rows = [];
  for (const b of blanks.sort((a, c) => a.y + a.h / 2 - c.y - c.h / 2)) {
    const middle = b.y + b.h / 2;
    const row = rows.at(-1);
    if (row && middle - row.middle < 0.5 * Math.min(b.h, row.h)) row.items.push(b);
    else rows.push({ middle, h: b.h, items: [b] });
  }
  return rows.flatMap((row) => row.items.sort((a, c) => a.x - c.x)).slice(0, MOST).map((b, i) => ({ n: i + 1, ...b }));
}
