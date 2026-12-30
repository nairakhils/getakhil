// Draws the still figures of the post "Negative mass at the edge of a halo"
// from the saved results of the Euler solver, as SVG files in
// src/figures/halo/.
//
//   node checks/mp5.figures.mjs        (or: npm run figures:halo)
//
// The drawings carry no colours of their own. They use the classes that the
// post page styles, so they follow the theme. The moving figures of the same
// post are in src/scenes/halo.mjs.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fit } from '../src/scenes/kit.mjs';

const out = new URL('../src/figures/halo/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('mp5.results.json', import.meta.url), 'utf8'));

const W = 640;
const r = (v) => String(+v.toFixed(2));
const line = (x1, y1, x2, y2, cls = 'ln') =>
  `<line class="${cls}" x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"/>`;
const rect = (x, y, w, h, cls = 'ln') =>
  `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"/>`;
const circle = (x, y, radius, cls) => `<circle class="${cls}" cx="${r(x)}" cy="${r(y)}" r="${radius}"/>`;
const path = (points, cls = 'ln') =>
  `<path class="${cls}" d="${points.map(([x, y], i) => `${i ? 'L' : 'M'}${r(x)},${r(y)}`).join(' ')}"/>`;
const text = (x, y, s, cls = 't', anchor = 'start') =>
  `<text class="${cls}" x="${r(x)}" y="${r(y)}" text-anchor="${anchor}">${s}</text>`;

function svg(name, height, title, body) {
  const doc = `<svg class="fig__svg" viewBox="0 0 ${W} ${height}" role="img" aria-label="${title}">${body}</svg>\n`;
  writeFileSync(new URL(`${name}.svg`, out), doc);
  console.log(`${name}.svg  ${doc.length} bytes`);
}

function box({ x1, x2, y1, y2, xs, ys, xticks = [], yticks = [], xlabel = '', ylabel = '', fmt = (v) => `${v}` }) {
  const X = (v) => x1 + ((v - xs[0]) / (xs[1] - xs[0])) * (x2 - x1);
  const Y = (v) => y2 - ((v - ys[0]) / (ys[1] - ys[0])) * (y2 - y1);
  let s = line(x1, y1, x1, y2, 'ln-thin') + line(x1, y2, x2, y2, 'ln-thin');
  for (const v of xticks) s += line(X(v), y2, X(v), y2 + 4, 'ln-thin') + text(X(v), y2 + 16, `${v}`, 't t-m', 'middle');
  for (const v of yticks) s += line(x1 - 4, Y(v), x1, Y(v), 'ln-thin') + text(x1 - 7, Y(v) + 4, fmt(v), 't t-m', 'end');
  if (xlabel) s += text((x1 + x2) / 2, y2 + 32, xlabel, 't t-m', 'middle');
  if (ylabel) s += text(x1 + 6, y1 + 2, ylabel, 't t-m');
  return { X, Y, frame: s };
}

mkdirSync(out, { recursive: true });

// ------------------------------- 1. from a rotation curve to a negative mass

{
  // Speeds are measured at radii 6 to 11. The halo has a flat rotation curve
  // of speed 1 out to its edge at radius 8, and G = 1, so the mass inside r
  // is r up to the edge and 8 beyond it.
  const EDGE = 8;
  const mass = (x) => Math.min(x, EDGE);
  const speed = (x) => Math.sqrt(mass(x) / x);
  const radii = [6, 7, 8, 9, 10, 11];
  const shells = radii.slice(1).map((x, k) => mass(x) - mass(radii[k]));
  const q = fit(shells, 6); // the mass per unit radius that the fit gives
  const through = (x) => {
    let total = mass(6);
    const n = 60;
    for (let k = 0; k < n; k++) total += (q(6 + ((k + 0.5) * (x - 6)) / n) * (x - 6)) / n;
    return total;
  };
  const top = 26, bottom = 196;
  const A = box({ x1: 34, x2: 208, y1: top, y2: bottom, xs: [5.6, 11.4], ys: [0.7, 1.12], xticks: [6, 8, 10], yticks: [0.8, 1], ylabel: 'orbital speed' });
  const B = box({ x1: 252, x2: 426, y1: top, y2: bottom, xs: [5.6, 11.4], ys: [5.4, 8.9], xticks: [6, 8, 10], yticks: [6, 7, 8], ylabel: 'mass inside' });
  const C = box({ x1: 470, x2: 634, y1: top, y2: bottom, xs: [5.6, 11.4], ys: [-0.42, 1.45], xticks: [6, 8, 10], yticks: [0, 1], ylabel: 'mass per unit radius' });
  let s = A.frame + B.frame + C.frame;
  const sample = (f, P, x1 = 5.6, x2 = 11.4, n = 90) => Array.from({ length: n + 1 }, (_, k) => [P.X(x1 + ((x2 - x1) * k) / n), P.Y(f(x1 + ((x2 - x1) * k) / n))]);
  s += path(sample(speed, A), 'ln-thin') + path(sample(mass, B), 'ln-soft');
  s += path(sample(through, B, 6, 11), 'ln fit');
  // the stretch where the fitted mass falls as the radius grows
  let from = 9, to = 9;
  while (q(from - 0.02) < -0.004) from -= 0.02;
  while (q(to + 0.02) < -0.004) to += 0.02;
  const falling = sample(through, B, from, to, 24);
  s += path(falling, 'hl-ln') + path(falling, 'ln fit');
  for (const x of radii) s += circle(A.X(x), A.Y(speed(x)), 3, 'dot') + circle(B.X(x), B.Y(mass(x)), 3, x === 9 ? 'dot-hl' : 'dot');
  s += line(C.X(5.6), C.Y(0), C.X(11.4), C.Y(0), 'ln-thin');
  shells.forEach((m, k) => (s += line(C.X(6 + k) + 1.5, C.Y(m), C.X(7 + k) - 1.5, C.Y(m), 'ln bar')));
  s += path(sample(q, C, 6, 11), 'ln fit') + line(C.X(9), top + 14, C.X(9), bottom, 'ln-thin');
  s += circle(C.X(9), C.Y(q(9)), 4, 'dot-hl') + text(C.X(9) + 8, C.Y(q(9)) + 15, q(9).toFixed(2), 't t-b');
  for (const P of [A, B, C]) s += text((P.X(5.6) + P.X(11.4)) / 2, bottom + 32, 'radius', 't t-m', 'middle');
  for (const [x, a, b] of [[230, 'speed squared', 'times radius'], [448, 'slope', '']]) {
    s += line(x - 16, 112, x + 16, 112, 'ln-thin') + path([[x + 10, 107], [x + 16, 112], [x + 10, 117]], 'ln-thin');
    s += text(x, 102, a, 't t-m', 'middle') + text(x, 130, b, 't t-m', 'middle');
  }
  svg('curve', 234, 'Orbital speeds at six radii, the mass inside each radius, and the mass per unit radius from a fit, which is negative just outside the edge of the halo', s);
}

// ------------------------------------------------ contours and marked cells

function contour(f, level, X, Y) {
  const n = f.length;
  const list = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const v = corners.map(([a, b]) => f[a][b]);
      const points = [];
      for (let e = 0; e < 4; e++) {
        const a = v[e], b = v[(e + 1) % 4];
        if (a < level !== b < level) {
          const t = (level - a) / (b - a);
          const [pa, pb] = [corners[e], corners[(e + 1) % 4]];
          points.push([X(pa[0] + t * (pb[0] - pa[0])), Y(pa[1] + t * (pb[1] - pa[1]))]);
        }
      }
      if (points.length === 2) list.push([points[0], points[1]]);
      if (points.length === 4) list.push([points[0], points[1]], [points[2], points[3]]);
    }
  }
  return list;
}

const LEVELS = [0.6, 0.7, 0.8, 0.9, 0.97];

/** One square panel of a vortex: contours, the start in faint lines, and the cells the limiter changed. */
function panel({ x1, y1, size, span, n, field, start, changed }) {
  const h = 10 / n;
  const X = (i) => x1 + size / 2 + (((i + 0.5) * h - 5) / span) * (size / 2);
  const Y = (j) => y1 + size / 2 - (((j + 0.5) * h - 5) / span) * (size / 2);
  let s = `<svg x="${x1}" y="${y1}" width="${size}" height="${size}" viewBox="${x1} ${y1} ${size} ${size}">`;
  const r1 = (v) => String(+v.toFixed(1));
  if (changed) {
    // a small square in the middle of each marked cell, so the lines stay readable
    const side = r1(0.46 * (h / span) * (size / 2));
    let d = '';
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (changed[i][j] > 0) d += `M${r1(X(i - 0.23))},${r1(Y(j + 0.23))}h${side}v${side}h-${side}z`;
    if (d) s += `<path class="hl" d="${d}"/>`;
  }
  const lines = (list, cls) => (list.length ? `<path class="${cls}" d="${list.map(([a, b]) => `M${r1(a[0])},${r1(a[1])}L${r1(b[0])},${r1(b[1])}`).join('')}"/>` : '');
  if (start) s += lines(LEVELS.flatMap((level) => contour(start, level, X, Y)), 'ln-soft');
  s += lines(LEVELS.flatMap((level) => contour(field, level, X, Y)), 'ln');
  return s + '</svg>' + rect(x1, y1, size, size, 'ln-soft');
}

const at = (label, trip) => data.series[label].find((q) => q.trip === trip);
const sum = (grid) => grid.flat().reduce((a, b) => a + b, 0);

// ---------------------------------------- 2. what the stretch is worth

{
  const top = 24, size = 150;
  const start = data.fields['48 start'].density;
  const full = data.fields['48 mp5 trip 20'];
  const bare = data.fields['48 plain trip 20'];
  let s = '';
  const cols = [
    [8, 'at the start', start, null, null, null],
    [222, 'MP5', full.density, start, full.changed, at('48 mp5', 20)],
    [436, 'MP5 without the stretch', bare.density, start, bare.changed, at('48 plain', 20)],
  ];
  for (const [x1, name, field, faint, changed, row] of cols) {
    s += panel({ x1, y1: top, size, span: 2.6, n: 48, field, start: faint, changed });
    s += text(x1 + 2, top - 8, name, 't t-b');
    if (row) {
      s += text(x1 + 2, top + size + 16, `${Math.round(100 * row.depth)}% of the depth`, 't');
      s += text(x1 + 2, top + size + 31, `mean error ${row.error.toExponential(1).replace('e-', ' × 10⁻').replace('10⁻3', '10⁻³').replace('10⁻2', '10⁻²')}`, 't');
      s += text(x1 + 2, top + size + 46, `${sum(changed).toLocaleString('en-US')} of 18,432 values changed`, 't t-m');
    } else {
      s += text(x1 + 2, top + size + 16, 'density 0.6 to 0.97', 't t-m') + text(x1 + 2, top + size + 31, 'from the centre outward', 't t-m');
    }
  }
  svg('stretch', 232, 'A vortex after 20 trips on 48 by 48 cells with MP5 and with MP5 stripped of its allowance for curvature, with the cells where the limiter changed a value marked', s);
}

// --------------------------------------------- 3. where the limiter acts

{
  const top = 24, size = 250;
  const f = data.fields['32 mp5 trip 10'];
  const row = at('32 mp5', 10);
  let s = panel({ x1: 8, y1: top, size, span: 5, n: 32, field: f.density, start: null, changed: f.changed });
  s += text(10, top - 8, 'the whole box after 10 trips, 32 by 32 cells', 't t-b');
  const x = 290;
  const lines = [
    ['t t-b', `${row.changed} of 8,192 edge values changed`],
    ['t', `${row.changed_core} of them within 1.5 units of the centre`],
    ['t', `${row.changed_far} of them more than 3 units away`],
    ['t t-m', ''],
    ['t', `largest ripple more than 3 units away:`],
    ['t', `${(100 * row.ripple_far).toFixed(1)} percent of the density there`],
    ['t t-m', ''],
    ['t t-m', 'marked: a cell where MP5 changed at least one'],
    ['t t-m', 'of its eight edge values in this saved state'],
  ];
  lines.forEach(([cls, value], k) => (s += text(x, top + 30 + 19 * k, value, cls)));
  s += rect(x, top + 30 + 19 * 9, 12, 12, 'hl') + text(x + 20, top + 40 + 19 * 9, 'a marked cell', 't t-m');
  svg('where', top + size + 12, 'The cells where MP5 changed an edge value after 10 trips of the vortex on 32 by 32 cells: none of them in the core', s);
}

// ------------------------------------------------- 4. going out of round

{
  const top = 30, bottom = 210;
  const trips = [0, 5, 10, 15, 20];
  const A = box({ x1: 46, x2: 304, y1: top, y2: bottom, xs: [0, 20.5], ys: [0.45, 1.03], xticks: trips, yticks: [0.5, 0.75, 1], fmt: (v) => `${100 * v}%`, xlabel: 'trips across the box', ylabel: 'depth of the vortex' });
  const B = box({ x1: 376, x2: 630, y1: top, y2: bottom, xs: [0, 20.5], ys: [0.98, 1.24], xticks: trips, yticks: [1, 1.1, 1.2], xlabel: 'trips across the box', ylabel: 'long axis over short axis' });
  let s = A.frame + B.frame;
  const rows = [
    ['32 fifth wide box', 'ln-soft bar'], ['32 mp5 wide box', 'ln-soft bar'],
    ['32 fifth', 'ln-dash'], ['32 mp5', 'ln fit'],
  ];
  for (const [label, cls] of rows) {
    s += path(data.series[label].map((q) => [A.X(q.trip), A.Y(q.depth)]), cls);
    s += path(data.series[label].map((q) => [B.X(q.trip), B.Y(q.axis_ratio)]), cls);
  }
  for (const q of data.series['32 mp5']) s += circle(A.X(q.trip), A.Y(q.depth), 1.7, 'dot-f') + circle(B.X(q.trip), B.Y(q.axis_ratio), 1.7, 'dot-f');
  s += line(58, 10, 82, 10, 'ln fit') + text(88, 14, 'MP5', 't') + line(132, 10, 156, 10, 'ln-dash') + text(162, 14, 'no limiter', 't');
  s += line(246, 10, 270, 10, 'ln-soft bar') + text(276, 14, 'the same two in a box twice as wide', 't t-m');
  svg('round', 246, 'Depth and axis ratio of the vortex on 32 by 32 cells over 20 trips, with MP5 and with no limiter', s);
}
