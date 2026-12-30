// Draws the figures of the post "A grid that outgrows the cache" from the
// saved benchmark results, as SVG files in src/figures/cache-tiles/.
//
//   node checks/tiles.figures.mjs        (or: npm run figures:tiles)
//
// The drawings carry no colours of their own. They use the classes that the
// post page styles (ink, muted, the highlighter), so they follow the theme.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const here = new URL('.', import.meta.url);
const out = new URL('../src/figures/cache-tiles/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(name, here), 'utf8'));

const main = load('tiles.results.json');
const packed = load('tiles.results-packed-2000.json');
const ways = load('ways.results.json');

const MB = 1048576;
const W = 640;
const r = (v) => String(+v.toFixed(2));

// ------------------------------------------------------------ SVG pieces

const line = (x1, y1, x2, y2, cls = 'ln') =>
  `<line class="${cls}" x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"/>`;
const rect = (x, y, w, h, cls = 'ln') =>
  `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"/>`;
const circle = (x, y, radius, cls) => `<circle class="${cls}" cx="${r(x)}" cy="${r(y)}" r="${radius}"/>`;
const path = (d, cls = 'ln') => `<path class="${cls}" d="${d}"/>`;
const text = (x, y, s, cls = 't', anchor = 'start') =>
  `<text class="${cls}" x="${r(x)}" y="${r(y)}" text-anchor="${anchor}">${s}</text>`;
const poly = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${r(x)},${r(y)}`).join(' ');

// An arrow from (x1, y1) to (x2, y2) with an open head.
function arrow(x1, y1, x2, y2, cls = 'ln') {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 6, spread = 0.45;
  const wing = (sign) => [x2 - h * Math.cos(a + sign * spread), y2 - h * Math.sin(a + sign * spread)];
  const [ax, ay] = wing(1), [bx, by] = wing(-1);
  return line(x1, y1, x2, y2, cls) + path(`M${r(ax)},${r(ay)} L${r(x2)},${r(y2)} L${r(bx)},${r(by)}`, cls);
}

function svg(name, height, title, body) {
  const doc =
    `<svg class="fig__svg" viewBox="0 0 ${W} ${height}" role="img" aria-label="${title}">` +
    body.join('') +
    '</svg>\n';
  writeFileSync(new URL(`${name}.svg`, out), doc);
  console.log(`${name}.svg`);
}

// ------------------------------------------------------------ the charts

// A frame with a left and a bottom axis. `x` and `y` map data to pixels.
function axes({ left, right, top, bottom, x, y, xticks, yticks, xlabel, ylabel }) {
  const parts = [line(left, bottom, right, bottom, 'ln'), line(left, bottom, left, top, 'ln')];
  for (const [value, label] of xticks) {
    parts.push(line(x(value), bottom, x(value), bottom + 4, 'ln'));
    parts.push(text(x(value), bottom + 17, label, 't t-m', 'middle'));
  }
  for (const value of yticks) {
    parts.push(line(left - 4, y(value), left, y(value), 'ln'));
    if (value > yticks[0]) parts.push(line(left, y(value), right, y(value), 'ln-soft'));
    parts.push(text(left - 8, y(value) + 4, String(value), 't t-m', 'end'));
  }
  parts.push(text(right, bottom + 34, xlabel, 't t-m', 'end'));
  parts.push(text(left - 8, top - 12, ylabel, 't t-m', 'start'));
  return parts;
}

// A measured series: a thin line with open dots, or a line under the
// highlighter with filled dots.
function series(points, marked) {
  const d = poly(points);
  if (!marked) return [path(d, 'ln'), ...points.map(([x, y]) => circle(x, y, 2.6, 'dot'))];
  return [path(d, 'hl-ln'), path(d, 'ln on-hl'), ...points.map(([x, y]) => circle(x, y, 2.6, 'dot-on-hl'))];
}

const scale = (d0, d1, p0, p1) => (v) => p0 + ((v - d0) / (d1 - d0)) * (p1 - p0);

// -------------------------------------------------- 1. the arrays of a step

function figureArrays() {
  const stack = (x, y, marked) => {
    const sheets = [];
    for (let i = 3; i >= 0; i--) {
      sheets.push(rect(x + 7 * i, y - 7 * i, 46, 46, marked ? 'sheet-hl' : 'sheet'));
    }
    return sheets.join('');
  };
  const body = [
    stack(30, 76, false),
    stack(186, 76, true),
    stack(352, 30, true),
    stack(352, 124, true),
    stack(534, 76, false),
    arrow(106, 99, 176, 99),
    text(141, 90, 'sweep 1', 't', 'middle'),
    arrow(264, 99, 330, 99),
    text(297, 90, 'sweeps 2, 3', 't', 'middle'),
    path('M346,9 h-7 v161 h7'),
    path('M425,9 h7 v161 h-7'),
    arrow(441, 99, 524, 99),
    text(482, 90, 'sweep 4', 't', 'middle'),
    text(63, 146, 'state now', 't', 'middle'),
    text(63, 161, '4 arrays', 't t-m', 'middle'),
    text(219, 146, 'velocity, pressure,', 't', 'middle'),
    text(219, 161, 'sound speed', 't', 'middle'),
    text(219, 176, '4 arrays', 't t-m', 'middle'),
    text(385, 94, 'x-face fluxes', 't', 'middle'),
    text(385, 188, 'y-face fluxes', 't', 'middle'),
    text(385, 203, '4 arrays each', 't t-m', 'middle'),
    text(567, 146, 'state after', 't', 'middle'),
    text(567, 161, 'the step', 't', 'middle'),
    text(567, 176, '4 arrays', 't t-m', 'middle'),
  ];
  svg('arrays', 212, 'The twenty arrays that one time step reads and writes', body);
}

// ------------------------------------------------------ 2. sizes to scale

function figureSizes() {
  const grid = main.grid_sweep.find((row) => row.n === 2048).bytes / MB;
  const tile = main.tile_sweep.rows.find((row) => row.kind === 'strip' && row.ty === 16).scratch_bytes / MB;
  const l2 = main.machine.l2 / MB, l1 = main.machine.l1d / MB;
  const side = (mb) => 300 * Math.sqrt(mb / grid);
  const x0 = 20, base = 320;
  const sL2 = side(l2), sTile = side(tile), sL1 = side(l1);
  const label = (y, head, size, tx, ty) => [
    path(`M${r(tx)},${r(ty)} L340,${y - 4} H352`, 'ln-thin'),
    text(358, y, head, 't'),
    text(358, y + 15, size, 't t-m'),
  ];
  const body = [
    rect(x0, base - 300, 300, 300),
    rect(x0, base - sL2, sL2, sL2),
    rect(x0, base - sTile, sTile, sTile, 'hl'),
    rect(x0 + sL2 - sL1 - 3, base - sL2 + 3, sL1, sL1, 'ink'),
    ...label(60, 'One step on a 2048 by 2048 grid', `${Math.round(grid)} MB read and written`, x0 + 300, 56),
    ...label(196, 'First-level cache', `${Math.round(l1 * 1024)} KB`, x0 + sL2 - 3, base - sL2 + 3 + sL1 / 2),
    ...label(246, 'Second-level cache', `${Math.round(l2)} MB`, x0 + sL2, base - sL2 / 2 - 6),
    ...label(296, 'Temporaries of one 16-row tile', `${tile.toFixed(1)} MB`, x0 + sTile, base - sTile / 2),
  ];
  svg('sizes', 340, 'The memory of one step, the two caches and one tile, drawn to scale by area', body);
}

// ----------------------------------------------- 3. memory against time

function figureOrders() {
  const top = 40, bottom = 210, h = bottom - top;
  const frame = (x, title) => [
    line(x, bottom, x + 240, bottom),
    line(x, bottom, x, top - 8),
    text(x + 240, bottom + 17, 'time', 't t-m', 'end'),
    `<text class="t t-m" transform="translate(${x - 9},${bottom}) rotate(-90)">position in the grid</text>`,
    text(x, 18, title, 't t-b'),
  ];
  const left = frame(40, 'No tiles');
  for (let i = 0; i < 4; i++) {
    left.push(line(40 + 60 * i, bottom, 100 + 60 * i, top));
    left.push(text(100 + 60 * i - 3, top - 7, String(i + 1), 't t-m', 'end'));
  }
  const yDot = 118, xDot = 40 + (60 * (bottom - yDot)) / h;
  left.push(line(xDot, yDot, xDot + 60, yDot, 'ln-dash'));
  left.push(circle(xDot, yDot, 3, 'dot-f'), circle(xDot + 60, yDot, 3, 'dot-f'));

  const right = frame(370, 'Tiles');
  const tiles = 8, tw = 240 / tiles, th = h / tiles;
  for (let k = 0; k < tiles; k++) {
    const x = 370 + tw * k, yb = bottom - th * k;
    right.push(rect(x, yb - th, tw, th, 'hl'));
    for (let j = 0; j < 4; j++) {
      right.push(line(x + (tw / 4) * j, yb, x + (tw / 4) * (j + 1), yb - th, 'ln on-hl'));
    }
  }
  right.push(path(`M${370 + tw * 5.5},${r(bottom - th * 5 + 6)} v22 h14`, 'ln-thin'));
  right.push(text(370 + tw * 5.5 + 18, bottom - th * 5 + 32, 'four sweeps', 't'));
  right.push(text(370 + tw * 5.5 + 18, bottom - th * 5 + 47, 'on one tile', 't'));
  svg('orders', 232, 'The part of the grid that the solver works on against time, without tiles and with tiles', [
    ...left,
    ...right,
  ]);
}

// ---------------------------------------------------- 4. tiles and rings

function figureTiles() {
  const cells = 24, c = 9, size = cells * c, top = 34;
  const lattice = (x) => {
    let d = '';
    for (let i = 0; i <= cells; i++) {
      d += `M${x + i * c},${top} v${size} M${x},${top + i * c} h${size} `;
    }
    return path(d.trim(), 'ln-soft');
  };
  const xa = 52, xb = 372;
  const squares = [text(xa, 18, 'Square tiles', 't t-b'), rect(xa + 8 * c, top + 8 * c, 8 * c, 8 * c, 'hl'), lattice(xa)];
  for (let i = 0; i <= 3; i++) {
    squares.push(line(xa + i * 8 * c, top, xa + i * 8 * c, top + size));
    squares.push(line(xa, top + i * 8 * c, xa + size, top + i * 8 * c));
  }
  squares.push(rect(xa + 7 * c, top + 7 * c, 10 * c, 10 * c, 'ln-dash'));

  const strips = [text(xb, 18, 'Tiles of whole rows', 't t-b'), rect(xb, top + 8 * c, size, 4 * c, 'hl'), lattice(xb)];
  strips.push(rect(xb, top, size, size));
  for (let i = 1; i < 6; i++) strips.push(line(xb, top + i * 4 * c, xb + size, top + i * 4 * c));
  strips.push(rect(xb - c, top + 7 * c, size + 2 * c, 6 * c, 'ln-dash'));
  svg('tiles', 262, 'A grid cut into square tiles and into tiles of whole rows, with the ring of cells one tile needs', [
    ...squares,
    ...strips,
  ]);
}

// ---------------------------------------- 5. cost against the grid size

function figureGrid() {
  const rows = main.grid_sweep;
  const box = { left: 52, right: 600, top: 36, bottom: 250 };
  const x = (n) => scale(6, 12, box.left + 14, box.right - 14)(Math.log2(n));
  const y = scale(4, 7, box.bottom, box.top);
  const body = axes({
    ...box, x, y,
    xticks: rows.map((row) => [row.n, String(row.n)]),
    yticks: [4, 5, 6, 7],
    xlabel: 'cells on a side',
    ylabel: 'nanoseconds for one cell to advance one step',
  });
  // Where the arrays of one step are as large as the second-level cache.
  const perCell = rows.at(-1).bytes / (rows.at(-1).n + 2) ** 2;
  const fits = Math.sqrt(main.machine.l2 / perCell) - 2;
  body.push(line(x(fits), box.bottom, x(fits), box.top + 6, 'ln-dash'));
  body.push(text(x(fits) + 7, box.top + 16, 'the arrays outgrow the', 't t-m'));
  body.push(text(x(fits) + 7, box.top + 31, `${Math.round(main.machine.l2 / MB)} MB cache`, 't t-m'));
  body.push(...series(rows.map((row) => [x(row.n), y(row.tile_min)]), true));
  body.push(...series(rows.map((row) => [x(row.n), y(row.none_min)]), false));
  const last = rows.at(-1);
  body.push(text(x(last.n) - 6, y(last.none_min) - 12, 'no tiles', 't', 'end'));
  body.push(text(x(last.n) - 6, y(last.tile_min) + 22, `${last.tile_rows}-row tiles`, 't', 'end'));
  svg('grid', 290, 'Time per cell against the size of the grid, with and without tiles, on one core', body);
}

// ------------------------------------- 6. cost against the tile height

function figureHeight() {
  const all = main.tile_sweep.rows, n = main.tile_sweep.n;
  const threads = [...new Set(all.map((row) => row.threads))];
  const box = { left: 52, right: 600, top: 36, bottom: 268 };
  const x = (rowsTall) => scale(0, 8, box.left + 14, box.right - 100)(Math.log2(rowsTall));
  const y = scale(0, 9, box.bottom, box.top);
  const heights = all.filter((row) => row.threads === 1 && row.kind === 'strip').map((row) => row.ty);
  const body = axes({
    ...box, x, y,
    xticks: heights.map((v) => [v, String(v)]),
    yticks: [0, 3, 6, 9],
    xlabel: `rows in a tile, on a grid of ${n} by ${n} cells`,
    ylabel: 'nanoseconds for one cell to advance one step',
  });
  threads.forEach((count, i) => {
    const strips = all.filter((row) => row.threads === count && row.kind === 'strip');
    const none = all.find((row) => row.threads === count && row.kind === 'none');
    const name = count === 1 ? '1 core' : `${count} cores`;
    const xEnd = x(strips.at(-1).ty);
    body.push(line(box.left, y(none.min), xEnd, y(none.min), 'ln-dash'));
    body.push(...series(strips.map((row) => [x(row.ty), y(row.min)]), i > 0));
    // The curve ends close to its dashed level without tiles, so one label
    // names both.
    body.push(text(xEnd + 12, y(none.min) + 4, name, 't'));
  });
  svg('height', 308, 'Time per cell against the height of the tiles, on one core and on four', body);
}

// --------------------------------------------- 7. eight places in a row

function figurePlaces() {
  const body = [];
  // Nine arrays, each with one line at the same distance from its start.
  const rowY = 118, n = 9;
  for (let i = 0; i < n; i++) {
    const y0 = 34 + 19 * i;
    body.push(rect(16, y0, 86, 10, 'ln'));
    body.push(rect(58, y0, 9, 10, 'ink'));
    body.push(path(`M67,${y0 + 5} C112,${y0 + 5} 128,${rowY + 6} 174,${rowY + 6}`, 'ln-thin'));
  }
  body.push(text(16, 22, '9 arrays, 16 KB apart', 't'));
  body.push(text(16, 34 + 19 * n + 12, 'one line of each', 't t-m'));
  // The cache: rows of eight places. One row is full.
  const cx = 176, cw = 11, ch = 12, firstRow = 46;
  for (let row = 0; row < 12; row++) {
    const y0 = firstRow + ch * row;
    const full = y0 === rowY;
    for (let k = 0; k < 8; k++) body.push(rect(cx + cw * k, y0, cw, ch, full ? 'cell-hl' : 'ln-soft'));
  }
  body.push(rect(cx, firstRow, cw * 8, ch * 12, 'ln'));
  body.push(text(cx, 22, 'rows of 8 places', 't'));
  body.push(text(cx, firstRow + ch * 12 + 18, 'one row, 8 places,', 't t-m'));
  body.push(text(cx, firstRow + ch * 12 + 33, '9 lines', 't t-m'));

  const rows = ways.by_streams.rows;
  const box = { left: 326, right: 628, top: 36, bottom: 196 };
  const x = scale(1, 16, box.left + 12, box.right - 12);
  const y = scale(0, 6, box.bottom, box.top);
  body.push(...axes({
    ...box, x, y,
    xticks: [1, 4, 8, 12, 16].map((v) => [v, String(v)]),
    yticks: [0, 2, 4, 6],
    xlabel: 'arrays read in step',
    ylabel: 'nanoseconds for one read',
  }));
  const kb = (bytes) => `${Math.round(bytes / 1024)} KB apart`;
  body.push(...series(rows.map((row) => [x(row.streams), y(row.apart)]), true));
  body.push(...series(rows.map((row) => [x(row.streams), y(row.same)]), false));
  body.push(text(x(16), y(rows.at(-1).same) - 10, kb(ways.by_streams.spacing), 't', 'end'));
  body.push(text(x(16), y(rows.at(-1).apart) + 22, kb(ways.by_streams.spacing_apart), 't', 'end'));
  svg('places', 236, 'Nine arrays whose lines share one row of the cache, and the time of a read against the number of arrays', body);
}

// --------------------------------------- 8. cost against the row length

function figureRows() {
  const rows = packed.stride_sweep.rows, n = packed.stride_sweep.n;
  const box = { left: 52, right: 600, top: 36, bottom: 250 };
  const x = scale(2000, 2180, box.left + 8, box.right - 8);
  const y = scale(4, 11, box.bottom, box.top);
  const body = axes({
    ...box, x, y,
    xticks: [2000, 2048, 2100, 2150].map((v) => [v, String(v)]),
    yticks: [4, 6, 8, 10],
    xlabel: `numbers in a row of the grid, for ${n} by ${n} cells`,
    ylabel: 'nanoseconds for one cell to advance one step',
  });
  body.push(...series(rows.map((row) => [x(row.row_length), y(row.strip_min)]), true));
  body.push(...series(rows.map((row) => [x(row.row_length), y(row.none_min)]), false));
  const spike = rows.find((row) => row.row_length === 2048);
  body.push(path(`M${r(x(2048) + 6)},${r(y(spike.strip_min))} h22`, 'ln-thin'));
  body.push(text(x(2048) + 32, y(spike.strip_min) + 4, 'a row of exactly 16 KB', 't'));
  const last = rows.at(-1);
  body.push(text(x(last.row_length), y(last.none_min) - 12, 'no tiles', 't', 'end'));
  body.push(text(x(last.row_length), y(last.strip_min) + 22, `${packed.stride_sweep.strip_rows}-row tiles`, 't', 'end'));
  svg('rows', 290, 'Time per cell against the length of a row, for fields laid end to end', body);
}

mkdirSync(out, { recursive: true });
figureArrays();
figureSizes();
figureOrders();
figureTiles();
figureGrid();
figureHeight();
figurePlaces();
figureRows();
