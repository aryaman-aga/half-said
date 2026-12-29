// Finds the empty places on a blank form. Works on grey pixels only, so it can be tested without a browser.
// Sizes are fractions of the page width, so any resolution works. On A4, 0.01 is about 2 mm.

const MOST = 90;
const TABLE_ROWS = 6; // of a table too long to number whole

/** Ink is whatever is clearly darker than its own surroundings, so shadows do not count. In the map, 1 is ink and 2 is grey print too pale to be sure of. */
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
      const v = grey[y * w + x];
      if (v < mean * 0.94 - 2) ink[y * w + x] = v < mean * 0.86 - 4 ? 1 : 2;
    }
  }
  return ink;
}

/** Lines too pale to count as ink, such as the grey squares on a bank form: darker than the paper on both sides, for a few pixels along. */
function paleOf(grey, w, h, down) {
  const r = Math.max(3, Math.round(w * 0.0035));
  const along = down ? w : 1;
  const out = new Uint8Array(w * h);
  for (const far of [Math.round(w * 0.0022), r]) { // near too, as two rows of squares can be a millimetre apart
    const over = down ? far : far * w;
    for (let y = r; y < h - r; y++) {
      for (let x = r; x < w - r; x++) {
        const p = y * w + x;
        if (out[p] || Math.min(grey[p - over], grey[p + over]) - grey[p] < 6) continue;
        let line = 0; let before = 0; let after = 0;
        for (let q = p - 2 * along; q <= p + 2 * along; q += along) { line += grey[q]; before += grey[q - over]; after += grey[q + over]; }
        if (Math.min(before, after) - line >= 50) out[p] = 1; // 10 a pixel. Bare paper in a photo varies by about 2, a pale line is 20 or more
      }
    }
  }
  // Where two lines cross there is no paper beside them, so the crossing is filled in, if it is as dark as the line.
  const last = w * h - 1;
  for (let p = 0; p <= last; p++) {
    if (!out[p] || out[p + along]) continue;
    let q = p + along;
    while (q <= last && q - p <= 2 * r * along && !out[q] && grey[q] <= grey[p] + 8) q += along;
    if (q <= last && out[q]) for (let k = p + along; k < q; k += along) out[k] = 2;
  }
  return out.map((v) => (v ? 1 : 0));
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

/** Joins dots and dashes into one run, so a dotted line looks like a drawn one. */
function joinDots(ink, w, h, { gap, least }) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let start = -1; let end = -1; let count = 0; let inked = 0;
    const close = () => { if ((count >= 6 || inked * 2 >= end - start) && end - start >= least) for (let k = start; k < end; k++) out[y * w + k] = 1; count = 0; inked = 0; start = -1; };
    for (let x = 0; x < w;) {
      if (!ink[y * w + x]) { if (start >= 0 && x - end > gap) close(); x++; continue; }
      let to = x;
      while (to < w && ink[y * w + to]) to++;
      if (start < 0) start = x;
      end = to; count++; inked += to - x;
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

/** True for the hole of a letter such as O or Q: the rest of the word is close beside it, and as tall as the letter. */
function isLetter(ink, w, c, others = []) {
  const middle = Math.round(c.y + c.h / 2) * w;
  const gap = Math.max(4, Math.round(0.2 * c.w));
  let left = c.x - 1;
  while (left > 0 && ink[middle + left]) left--;
  if (inkIn(ink, w, { x: left - gap, y: c.y, w: gap, h: c.h }).count) return true;
  let from = c.x + c.w;
  while (from < w && ink[middle + from]) from++;
  if (!inkIn(ink, w, { x: from + 1, y: c.y, w: gap, h: c.h }).count) return false;
  const band = { y: Math.round(c.y - 0.2 * c.h), h: Math.round(1.4 * c.h) };
  let to = from + 1;
  for (let free = 0; to < w && free < c.w && !others.some((o) => o !== c && to >= o.x - gap && to < o.x + o.w && Math.abs(o.y - c.y) < c.h); to++) free = inkIn(ink, w, { ...band, x: to, w: 1 }).count ? 0 : free + 1;
  const word = inkIn(ink, w, { ...band, x: from + 1, w: to - from - 1 });
  return word.bottom - word.top >= 1.1 * c.h;
}

/** Round places to tick. A thin circle has no straight run of ink, so it is found as a round patch of paper with ink all around. */
function ringsIn(ink, w, h, u) {
  const round = areas(ink.map((v) => (v ? 0 : 1)), w, h).filter((a) => a.w >= u(0.012) && a.w <= u(0.04) && isLike(a.w, a.h, 0.12) && Math.abs(a.size / (a.w * a.h) - Math.PI / 4) < 0.09);
  const isThin = (c) => [[c.x - 1, -1], [c.x + c.w, 1]].every(([x, step]) => { let i = 0; while (ink[Math.round(c.y + c.h / 2) * w + x + i * step]) i++; return i <= Math.max(u(0.004), 0.2 * c.w); }); // unlike the letters of a title
  const rings = round.filter((c) => isThin(c) && !isLetter(ink, w, c, round));
  return rings.length > 1 ? rings : []; // a choice has at least two
}

export function findBlanks(grey, w, h) {
  const u = (part) => Math.max(1, Math.round(w * part));
  const all = inkOf(grey, w, h);
  const ink = all.map((v) => (v === 1 ? 1 : 0));
  const withPale = (isDown) => { const pale = paleOf(grey, w, h, isDown); return ink.map((v, p) => v | pale[p]); };
  const across = runs(withPale(false), w, h, u(0.011), false);
  const standing = withPale(true);
  const down = runs(standing, w, h, u(0.0105), true);
  const sides = runs(standing, w, h, u(0.02), true); // too tall for a letter

  // 1. Boxes and table cells are the areas of paper fully closed in by drawn lines.
  const open = new Uint8Array(w * h).fill(1);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (!across[p] && !down[p]) continue;
      open[p] = open[p - 1] = open[p + 1] = open[p - w] = open[p + w] = 0; // a little thicker, to close small gaps in the print
    }
  }
  const shut = areas(open, w, h).filter((a) => a.x > 0 && a.y > 0 && a.x + a.w < w && a.y + a.h < h
    && a.w >= u(0.0062) && a.h >= u(0.0062) && isFourSided(a));
  const isTiny = (a) => a.w < u(0.008) || a.h < u(0.008); // as small as the holes of letters, so only three in a row count
  const tiny = shut.filter((a) => isTiny(a) && isLike(a.w, a.h, 0.3) && !isLetter(ink, w, inset(a, -2)));
  const closed = shut.filter((a) => !isTiny(a) || (tiny.includes(a) && tiny.filter((b) => Math.abs(a.y - b.y) <= u(0.006) && isLike(a.w, b.w, 0.3)).length > 2));
  const isPaper = ({ x, y, w: bw, h: bh }) => { // and the paper around it too: white letters on a dark band hold no squares
    const look = (by) => {
      const got = { sum: 0, n: 0, most: 0 };
      for (let j = Math.max(0, y - by); j < Math.min(h, y + bh + by); j += 2) for (let i = Math.max(0, x - by); i < Math.min(w, x + bw + by); i += 2) { const v = grey[j * w + i]; got.sum += v; got.n++; if (v > got.most) got.most = v; }
      return got;
    };
    const near = look(u(0.006));
    return near.sum / near.n > 0.7 * look(u(0.04)).most; // against the paper close by, which may lie in a shadow
  };
  const grown = closed.filter(isPaper).map((a) => ({ ...inset(level(a), -2), isRound: a.size < 0.86 * a.w * a.h }));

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

  const isSmall = (c) => c.w <= u(0.056) && c.h <= u(0.056) && c.w / c.h > 0.4 && c.w / c.h < (c.w <= u(0.03) ? 2.1 : 1.7);
  const isIn = (c, cell) => c.x >= cell.x - 5 && c.y >= cell.y - 5 && c.x + c.w <= cell.x + cell.w + 5 && c.y + c.h <= cell.y + cell.h + 5;
  const rings = ringsIn(all, w, h, u).filter((r) => !grown.some((c) => !c.isRound && isSmall(c) && isIn(r, c))); // not the paper around a pale D in its square

  // A date often has pale letters in its squares, D D M M Y Y Y Y, so those with print inside may take part too.
  const printed = new Set(labelled.map(({ cell }) => cell).filter(isSmall));
  const small = [...cells.filter(isSmall), ...printed].sort((a, b) => a.x - b.x);

  /** The widest stretch of a cell with print or squares on both sides of it. */
  const widest = (inside, cell, squares) => {
    let best = null; let from = -1;
    for (let x = inside.left; x <= inside.right; x++) {
      const isTaken = squares.some((c) => x >= c.x && x <= c.x + c.w) || inkIn(print, w, { x, y: cell.y + 5, w: 1, h: cell.h - 10 }).count;
      if (!isTaken) { if (from < 0) from = x; continue; }
      if (from >= 0 && x - from > (best?.w ?? 0)) best = { x: from, y: cell.y, w: x - from, h: cell.h };
      from = -1;
    }
    return best && { ...best, x: best.x + u(0.008), w: best.w - 2 * u(0.008) };
  };

  // A cell that holds its own label still has room to write, unless the answer cell is right beside it or its squares are inside.
  const blanks = [];
  for (const { cell, inside } of labelled) {
    if (cell.h > u(0.11)) continue; // a frame around part of the form
    const squares = [...small, ...rings].filter((c) => c !== cell && isIn(c, cell));
    if (squares.length) { // "Email: ____ Mobile number: [][][]": the room between two questions
      const gap = cell.h <= u(0.045) && widest(inside, cell, squares);
      if (gap && gap.w >= u(0.12)) blanks.push({ ...gap, type: 'box' });
      continue;
    }
    const beside = cells.some((c) => Math.abs(c.x - (cell.x + cell.w)) < u(0.008) && Math.min(c.y + c.h, cell.y + cell.h) - Math.max(c.y, cell.y) > 0.6 * Math.min(c.h, cell.h));
    if (beside) continue;
    const right = { x: inside.right + u(0.008), y: cell.y, w: cell.x + cell.w - inside.right - u(0.008), h: cell.h };
    const below = { x: cell.x, y: inside.bottom + 3, w: cell.w, h: cell.y + cell.h - inside.bottom - 3 };
    if (below.h >= u(0.016) && below.w >= u(0.06) && below.w * below.h > right.w * right.h) blanks.push({ ...below, type: 'box' });
    else if (right.w >= Math.max(u(0.06), 0.35 * cell.w)) { if (right.h >= u(0.014)) blanks.push({ ...right, type: 'box' }); }
    else if (cell.h <= u(0.06)) { // "Name:" with a note under it. Followed from the left, as on a tilted page the note rises beside the label
      const start = inkIn(print, w, { x: inside.left, y: cell.y + 5, w: u(0.05), h: cell.h - 10 });
      const row = { y: start.top, h: u(0.009) };
      const isFree = (x) => !inkIn(print, w, { ...row, x, w: 1 }).count;
      let x = inside.left; let gap = 0;
      while (x < cell.x + cell.w && gap < u(0.012)) gap = isFree(x++) ? gap + 1 : 0;
      let end = x;
      while (end < cell.x + cell.w - 5 && isFree(end)) end++;
      const note = inkIn(print, w, { x: inside.left, y: row.y + u(0.013), w: u(0.05), h: cell.y + cell.h - 5 - row.y - u(0.013) });
      if (note.count && note.top - cell.y >= u(0.014) && end - x >= 0.25 * cell.w) blanks.push({ x, y: cell.y, w: end - x, h: note.top - cell.y, type: 'box' });
    }
  }

  for (const { x, y, w: one, h: tallness } of rings) blanks.push({ x, y, w: one, h: tallness, type: 'tick' });

  // 2. Small equal cells side by side take one letter each. A small square alone is for ticking.
  const isLevel = (a, b) => Math.abs(a.y - b.y) <= u(0.006) && isLike(a.w, b.w) && isLike(a.h, b.h);
  const used = new Set();
  const sets = [];
  for (const first of small) {
    if (used.has(first)) continue;
    const row = [first];
    for (const c of small) {
      const last = row.at(-1);
      if (c !== last && c.x > last.x && Math.abs(c.x - last.x - last.w) <= u(0.007) && isLevel(c, last)) row.push(c);
    }
    row.forEach((c) => used.add(c));
    sets.push(row);
  }
  // Day, month and year, or an Aadhaar number in fours, are one answer.
  const joined = new Set();
  for (const one of sets) {
    const next = (row) => sets.find((r) => r.length > 1 && !joined.has(r) && isLevel(r[0], row.at(-1)) && r[0].x > row.at(-1).x + row.at(-1).w && r[0].x - row.at(-1).x - row.at(-1).w <= 2.5 * row[0].w);
    const two = !joined.has(one) && next(one);
    const three = two && next(two);
    if (three && ['2,2,4', '2,2,2', '4,4,4'].includes([one, two, three].map((r) => r.length).join())) { [two, three].forEach((r) => joined.add(r)); one.isWhole = true; one.push(...two, ...three); sets.filter((r) => r.length === 1 && r[0].x > one[0].x && r[0].x < one.at(-1).x && Math.abs(r[0].y - one[0].y) <= u(0.006)).forEach((r) => joined.add(r)); }
  }
  for (const row of sets) {
    if (joined.has(row)) continue;
    const isDate = row.isWhole || ([6, 8].includes(row.length) && row.every((c) => printed.has(c)));
    if (!isDate && row.some((c) => printed.has(c))) continue;
    const { x, y, w: one, h: tallness } = row[0];
    if (row.length >= 3 || (row.length === 2 && one <= u(0.025))) blanks.push({ x, y, w: row.at(-1).x + row.at(-1).w - x, h: tallness, type: 'comb', cells: row.length, at: row.map((c) => c.x) });
    else for (const c of row) if (!c.isRound && isLike(c.w, c.h, 0.52)) blanks.push({ x: c.x, y: c.y, w: c.w, h: c.h, type: 'tick' });
  }
  const squares = blanks.filter((b) => b.type === 'tick' && b.w <= u(0.02) && !rings.some((r) => r.x === b.x && r.y === b.y));
  if (squares.length === 1 && isLetter(ink, w, squares[0])) blanks.splice(blanks.indexOf(squares[0]), 1); // the one hole of a Q
  const isUnder = (c, b) => Math.abs(c.y + c.h - b.y) < u(0.008) && Math.abs(c.x - b.x) < u(0.008) && isLike(c.w, b.w, 0.1);
  /** The cell beside an outer one in a table without outer sides: as far as the lines above and below it both go on. */
  const openCell = (c, step) => {
    const middle = Math.round(c.y + c.h / 2) * w;
    const edge = step > 0 ? c.x + c.w : c.x - 1;
    let from = edge;
    while (Math.abs(from - edge) < u(0.015) && ink[middle + from]) from += step;
    const isDrawn = (x, y) => { for (let j = Math.max(0, y - 5); j <= Math.min(h - 1, y + 5); j++) if (across[j * w + x]) return true; return false; };
    let to = from;
    while (to > 0 && to < w - 1 && isDrawn(to, c.y) && isDrawn(to, c.y + c.h)) to += step;
    const cell = { x: Math.min(from, to), y: c.y, w: Math.abs(to - from), h: c.h };
    const isTaken = grown.some((g) => Math.min(g.x + g.w, cell.x + cell.w) - Math.max(g.x, cell.x) > 5 && Math.min(g.y + g.h, cell.y + cell.h) - Math.max(g.y, cell.y) > 5);
    return cell.w >= u(0.035) && !isTaken && inkIn(print, w, inset(cell, 5)).count <= Math.min(0.004 * cell.w * cell.h, u(0.01) ** 2) && cell;
  };
  const wide = cells.filter((c) => !isSmall(c) && c.w >= u(0.035) && c.h >= u(0.014));
  const inTable = wide.filter((c) => wide.some((b) => isUnder(c, b)) || wide.some((b) => isUnder(b, c)));
  for (const { x, y, w: one, h: tallness } of [...wide, ...inTable.flatMap((c) => [openCell(c, -1), openCell(c, 1)]).filter(Boolean)]) blanks.push({ x, y, w: one, h: tallness, type: 'box' });

  // 3. A drawn or dotted line is a place to write if there is free paper above it and nothing hangs from it.
  // The bar on top of a Hindi word is also a line, but its letters hang from it.
  const least = u(0.03);
  const upright = runs(ink, w, h, u(0.0055) + 1, true);
  const stems = upright.map((v, p) => (v && !across[p - w] && !across[p] && !across[p + w] ? 1 : 0)); // not the thicker parts of a line
  const thin = ink.map((v, p) => (upright[p] ? 0 : v)); // no stems of letters, which look like dots where they stand
  const dotted = joinDots(thin, w, h, { gap: u(0.011), least });
  const lines = new Uint8Array(w * h);
  for (let p = 0; p < lines.length; p++) lines[p] = (across[p] && !sides[p]) | dotted[p]; // not a thick bar beside a line
  const hanging = ink.map((v, p) => (across[p] ? 0 : v)); // a second line close below hangs from nothing
  const inked = runs(ink, w, h, u(0.011), false);
  const beside = all.map((v, p) => (v && !lines[p] && !lines[p - w] && !lines[p + w] ? 1 : 0)); // print of any shade, without the line and its blurred rim
  const tall = u(0.024);
  const low = u(0.016); // the least room to write in, as tails hang down from the row above
  const lowest = u(0.012); // under another line, as in an address
  const isLabelled = (line) => inkIn(ink, w, { x: line.x - u(0.03), y: line.y - lowest, w: u(0.04), h: lowest - 1 }).count > 0; // print right before it, on the same row
  for (const line of areas(lines, w, h, { wide: u(0.008) })) {
    if (line.w < least || line.h > u(0.006) + 0.05 * line.w) continue;
    if (line.y < u(0.015) || line.y + line.h > h - u(0.015)) continue; // the edge of the paper
    const shared = (edge) => grown.reduce((sum, c) => (Math.abs(line.y - edge(c)) < u(0.012) ? sum + Math.max(0, Math.min(line.x + line.w, c.x + c.w) - Math.max(line.x, c.x)) : sum), 0);
    if (Math.max(shared((c) => c.y), shared((c) => c.y + c.h)) > 0.5 * line.w) continue; // the border of a box or of a row of cells
    const meets = (x) => { for (let y = line.y - 4; y < line.y + line.h + 4; y++) for (let i = Math.max(0, x - 4); i <= Math.min(w - 1, x + 4); i++) if (sides[y * w + i]) return true; return false; };
    const ends = meets(line.x) + meets(line.x + line.w - 1);
    let dark = 0;
    for (let x = line.x; x < line.x + line.w; x++) for (let y = line.y; y < line.y + line.h; y++) if (ink[y * w + x]) { dark++; break; }
    if (ends === 2 || (ends && dark < 0.5 * line.w)) continue; // a border inside a table
    // Looks along the line in narrow strips, following its slope, for the stretches that are free.
    const strip = u(0.004);
    const heightAt = (x) => { for (let y = line.y; y < line.y + line.h; y++) if (lines[y * w + x]) return y; return -1; };
    const free = [];
    let y = line.y;
    let hasPrint = false; // something stands on the line
    let isCut = false;
    let solid = 0;
    for (let x = line.x; x < line.x + line.w; x += strip) {
      const here = heightAt(x);
      if (here >= 0) { y = here; for (let j = here; j < line.y + line.h; j++) if (across[j * w + x]) { solid += strip; break; } }
      let bottom = y;
      while (bottom < h - 1 && bottom - y < u(0.006) && lines[bottom * w + x]) bottom++;
      if (y - tall <= 0 || inkIn(stems, w, { x: x - strip, y: y - 2, w: 3 * strip, h: u(0.006) }).count
        || inkIn(ink, w, { x, y: y - lowest, w: strip, h: lowest - 1 }).count || inkIn(hanging, w, { x, y: y - low, w: strip, h: low - 1 }).count || inkIn(hanging, w, { x, y: bottom + 2, w: strip, h: u(0.005) }).count) {
        hasPrint = true;
        if (inkIn(ink, w, { x, y: y - u(0.005), w: strip, h: u(0.005) - 1 }).count) isCut = true; // print standing on the line, not a tail from above
        continue;
      }
      const rim = inkIn(beside, w, { x, y: y - strip - 1, w: strip, h: strip }).count + inkIn(beside, w, { x, y: bottom + 2, w: strip, h: strip }).count;
      const drawn = inkIn(inked, w, { x, y, w: 1, h: Math.max(1, bottom - y) }).count ? strip : 0;
      const thick = (bottom - y) * strip;
      const last = free.at(-1);
      const end = Math.min(x + strip, line.x + line.w);
      if (last && !isCut && x - last.end <= u(0.012)) Object.assign(last, { end, y: Math.min(last.y, y), size: last.size + strip, rim: last.rim + rim, drawn: last.drawn + drawn, thick: last.thick + thick }); // one long tail, not a word
      else free.push({ x, end, y, size: strip, rim, drawn, thick });
      isCut = false;
    }
    if (hasPrint && solid > 0.65 * w && !(isLabelled(line) && free.some((part) => part.end - part.x > 0.6 * line.w))) continue; // the rule under a heading
    // Tiny print also looks like a row of dots, but it is thicker and has more print right above and below it.
    const sum = (key) => free.reduce((total, part) => total + part[key], 0);
    if (sum('drawn') < 0.5 * sum('size') && sum('rim') > 0.025 * strip * sum('size')) continue;
    for (const part of free) {
      if (part.end - part.x < least || part.size < 0.85 * (part.end - part.x)) continue;
      const size = part.end - part.x;
      if (part.rim > 0.15 * strip * size || (part.drawn < 0.9 * size && part.thick > u(0.0035) * size)) continue;
      const above = inkIn(ink, w, { x: part.x, y: part.y - tall, w: size, h: tall - lowest });
      const room = above.count ? Math.max(lowest, part.y - above.bottom - 1) : tall;
      blanks.push({ x: part.x, y: part.y - room, w: part.end - part.x, h: room, type: 'line' });
    }
  }

  // 4. Reading order: rows from the top, each from the left.
  const rows = [];
  blanks.sort((a, c) => a.y + a.h / 2 - c.y - c.h / 2);
  const depth = new Map(); // how far down its column of the table a cell is
  for (const b of blanks) depth.set(b, 1 + (depth.get(blanks.find((a) => a.type === 'box' && b.type === 'box' && isUnder(a, b))) ?? 0));
  for (const b of blanks.length > MOST ? blanks.filter((one) => depth.get(one) <= TABLE_ROWS) : blanks) {
    const middle = b.y + b.h / 2;
    const row = rows.at(-1);
    if (row && middle - row.middle < 0.5 * Math.min(b.h, row.h)) row.items.push(b);
    else rows.push({ middle, h: b.h, items: [b] });
  }
  return rows.flatMap((row, i) => row.items.sort((a, c) => a.x - c.x).map((b) => ({ ...b, row: i + 1 }))).slice(0, MOST).map((b, i) => ({ n: i + 1, ...b }));
}

const CROWDED = 40; // blanks. With more on one picture, both models that name them lose their place
/** Where to cut a crowded page, so that each half is read on its own: the gap between rows nearest the middle blank. */
export function cutOf(blanks) {
  if (blanks.length <= CROWDED) return undefined;
  const middle = blanks[Math.round(blanks.length / 2)].y - 3;
  const isFree = (y) => !blanks.some((b) => y > b.y - 3 && y < b.y + b.h + 3);
  for (let off = 0; off < middle; off++) for (const y of [middle - off, middle + off]) if (isFree(y) && blanks.some((b) => b.y > y)) return Math.round(y);
  return undefined;
}

/** The two pictures of a cut page. The print between them, such as the headings of a table, is in both. */
export function halvesOf(blanks, cut, height) {
  const isAbove = (b) => b.y + b.h / 2 <= cut;
  const above = Math.max(...blanks.filter(isAbove).map((b) => b.y + b.h));
  const below = Math.min(...blanks.filter((b) => !isAbove(b)).map((b) => b.y));
  return below - above < 40 ? [[0, cut], [cut, height]] : [[0, below], [above, height]]; // less than a line of print apart: a few more pixels only upset Document AI
}
