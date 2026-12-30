// Draws the still figures of the post "The tempo between barlines" from the
// saved results of the Euler solver, as SVG files in src/figures/tempo/.
//
//   node checks/recon.figures.mjs        (or: npm run figures:tempo)
//
// The drawings carry no colours of their own. They use the classes that the
// post page styles (ink, muted, the highlighter), so they follow the theme.
// The moving figures of the same post are in src/scenes/tempo.mjs.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fit, phrase } from '../src/scenes/tempo.mjs';

const out = new URL('../src/figures/tempo/', import.meta.url);
const data = JSON.parse(readFileSync(new URL('recon.results.json', import.meta.url), 'utf8'));

const W = 640;
const ORDER = ['weno5', 'ppmx', 'mp5'];
const NAMES = { weno5: 'WENO5', ppmx: 'PPMX', mp5: 'MP5' };
const STYLES = { weno5: 'ln-dash', ppmx: 'ln-dot', mp5: 'ln' };
const r = (v) => String(+v.toFixed(2));

// ------------------------------------------------------------ SVG pieces

const line = (x1, y1, x2, y2, cls = 'ln') =>
  `<line class="${cls}" x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"/>`;
const rect = (x, y, w, h, cls = 'ln') =>
  `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}"/>`;
const circle = (x, y, radius, cls) => `<circle class="${cls}" cx="${r(x)}" cy="${r(y)}" r="${radius}"/>`;
const path = (points, cls = 'ln') =>
  `<path class="${cls}" d="${points.map(([x, y], i) => `${i ? 'L' : 'M'}${r(x)},${r(y)}`).join(' ')}"/>`;
const segments = (list, cls = 'ln') =>
  list.length ? `<path class="${cls}" d="${list.map(([a, b]) => `M${r(a[0])},${r(a[1])} L${r(b[0])},${r(b[1])}`).join(' ')}"/>` : '';
const text = (x, y, s, cls = 't', anchor = 'start') =>
  `<text class="${cls}" x="${r(x)}" y="${r(y)}" text-anchor="${anchor}">${s}</text>`;

function svg(name, height, title, body) {
  const doc = `<svg class="fig__svg" viewBox="0 0 ${W} ${height}" role="img" aria-label="${title}">${body}</svg>\n`;
  writeFileSync(new URL(`${name}.svg`, out), doc);
  console.log(`${name}.svg  ${doc.length} bytes`);
}

/** A plot box with a linear or logarithmic x axis. Returns the two scales and the frame. */
function box({ x1, x2, y1, y2, xs, ys, log = false, xticks = [], yticks = [], xlabel = '', ylabel = '', fmt = (v) => `${v}` }) {
  const fx = log ? Math.log : (v) => v;
  const X = (v) => x1 + ((fx(v) - fx(xs[0])) / (fx(xs[1]) - fx(xs[0]))) * (x2 - x1);
  const Y = (v) => y2 - ((v - ys[0]) / (ys[1] - ys[0])) * (y2 - y1);
  let s = line(x1, y1, x1, y2, 'ln-thin') + line(x1, y2, x2, y2, 'ln-thin');
  for (const v of xticks) s += line(X(v), y2, X(v), y2 + 4, 'ln-thin') + text(X(v), y2 + 16, `${v}`, 't t-m', 'middle');
  for (const v of yticks) s += line(x1 - 4, Y(v), x1, Y(v), 'ln-thin') + text(x1 - 7, Y(v) + 4, fmt(v), 't t-m', 'end');
  if (xlabel) s += text((x1 + x2) / 2, y2 + 32, xlabel, 't t-m', 'middle');
  if (ylabel) s += text(x1 + 6, y1 + 2, ylabel, 't t-m');
  return { X, Y, frame: s };
}

/** A key: one sample of each scheme's line with its name. */
function key(x, y, gap = 86) {
  return ORDER.map((name, k) => line(x + k * gap, y - 4, x + k * gap + 24, y - 4, STYLES[name]) + text(x + k * gap + 30, y, NAMES[name], 't')).join('');
}

mkdirSync(out, { recursive: true });

// ------------------------------------------------ 1. the stopwatch readings

{
  // A slowing that recovers, timed over the five bars around a barline.
  const played = phrase([{ kind: 'base', size: 2 }, { kind: 'hump', size: 1.3, at: -0.2, width: 1.6 }]);
  const lengths = [-3, -2, -1, 0, 1].map((i) => played.clock(i + 1) - played.clock(i));
  const readings = [0];
  for (const d of lengths) readings.push(readings[readings.length - 1] + d);
  const pace = fit(lengths, -3);
  // the polynomial through the readings, by summing its slope
  const through = (x) => {
    let total = 0;
    const n = 60;
    for (let k = 0; k < n; k++) total += (pace(-3 + ((k + 0.5) * (x + 3)) / n) * (x + 3)) / n;
    return total;
  };
  const top = 26, bottom = 214;
  const A = box({ x1: 46, x2: 292, y1: top, y2: bottom, xs: [-3.25, 2.25], ys: [0, 13.5], yticks: [0, 4, 8, 12], fmt: (v) => `${v} s`, ylabel: 'stopwatch reading' });
  const B = box({ x1: 384, x2: 630, y1: top, y2: bottom, xs: [-3.25, 2.25], ys: [1.6, 3.6], yticks: [2, 3], fmt: (v) => `${v} s`, ylabel: 'length of each bar' });
  let s = A.frame + B.frame;
  for (let i = -3; i <= 2; i++) {
    s += line(A.X(i), bottom, A.X(i), bottom + 4, 'ln-thin') + line(B.X(i), top + 14, B.X(i), bottom, i === 0 ? 'ln-thin' : 'ln-soft');
  }
  for (let k = 0; k < 5; k++) {
    s += text(A.X(k - 2.5), bottom + 16, `${k + 1}`, 't t-m', 'middle') + text(B.X(k - 2.5), bottom + 16, `${k + 1}`, 't t-m', 'middle');
    s += line(B.X(k - 3) + 1.5, B.Y(lengths[k]), B.X(k - 2) - 1.5, B.Y(lengths[k]), 'ln bar');
  }
  s += text(A.X(-0.5), bottom + 32, 'bar', 't t-m', 'middle') + text(B.X(-0.5), bottom + 32, 'bar', 't t-m', 'middle');
  const curveA = [], curveB = [];
  for (let k = 0; k <= 80; k++) {
    const x = -3 + (5 * k) / 80;
    curveA.push([A.X(x), A.Y(through(x))]);
    curveB.push([B.X(x), B.Y(pace(x))]);
  }
  s += path(curveA, 'ln-thin') + path(curveB, 'ln fit');
  // the tangent at the barline
  const slope = pace(0), here = readings[3];
  s += line(A.X(-1.15), A.Y(here - 1.15 * slope), A.X(1.15), A.Y(here + 1.15 * slope), 'ln fit');
  readings.forEach((t, k) => (s += circle(A.X(k - 3), A.Y(t), 3, k === 3 ? 'dot-hl' : 'dot')));
  s += circle(B.X(0), B.Y(slope), 4, 'dot-hl');
  s += text(A.X(0) - 10, A.Y(here) - 12, `slope ${slope.toFixed(2)} s per bar`, 't', 'end');
  s += text(B.X(0) + 9, B.Y(slope) - 9, `${slope.toFixed(2)} s`, 't');
  // the arrow between the panels
  s += line(306, 120, 366, 120, 'ln-thin') + path([[360, 115], [366, 120], [360, 125]], 'ln-thin');
  s += text(336, 110, 'slope', 't t-m', 'middle') + text(336, 138, 'of the curve', 't t-m', 'middle');
  svg('clock', 252, 'Six stopwatch readings, the curve through them, and its slope at one barline, which is the pace there', s);
}

// ---------------------------------------------------- 2. the density wave

{
  const rows = data.wave.response;
  const ticks = [8, 12, 16, 24, 32, 48];
  const top = 30, bottom = 220;
  const A = box({ x1: 46, x2: 304, y1: top, y2: bottom, xs: [7.3, 52], ys: [0, 1.04], log: true, xticks: ticks, yticks: [0, 0.5, 1], fmt: (v) => `${100 * v}%`, xlabel: 'cells per wavelength', ylabel: 'height of the wave that is left' });
  const B = box({ x1: 376, x2: 630, y1: top, y2: bottom, xs: [7.3, 52], ys: [0, 1.25], log: true, xticks: ticks, yticks: [0, 0.5, 1], fmt: (v) => `${v}`, xlabel: 'cells per wavelength', ylabel: 'cells behind' });
  let s = A.frame + B.frame + line(46, A.Y(1), 304, A.Y(1), 'ln-soft');
  for (const name of ORDER) {
    const seen = rows[name].filter((q) => q.cells_per_wave >= 8);
    const kept = seen.map((q) => [A.X(q.cells_per_wave), A.Y(q.amplitude)]);
    // the lag means nothing once the wave has all but gone
    const late = seen.filter((q) => q.amplitude > 0.1).map((q) => [B.X(q.cells_per_wave), B.Y(q.lag_cells)]);
    s += path(kept, STYLES[name]) + path(late, STYLES[name]);
    for (const [x, y] of [...kept, ...late]) s += circle(x, y, 1.9, 'dot-f');
  }
  s += key(58, 14);
  svg('response', 256, 'Height left and distance behind for a density wave after it has crossed 480 cells, against the number of cells in one wavelength', s);
}

// -------------------------------------------------------- 3. the shock tube

function panels(count, { x1 = 40, x2 = W - 6, gap = 18 } = {}) {
  const width = (x2 - x1 - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, k) => [x1 + k * (width + gap), x1 + k * (width + gap) + width]);
}

{
  const sod = data.sod;
  const E = sod.exact;
  const top = 26, bottom = 190;
  let s = '';
  panels(3).forEach(([x1, x2], k) => {
    const name = ORDER[k];
    const P = box({ x1, x2, y1: top, y2: bottom, xs: [0.63, 0.895], ys: [0.09, 0.46], xticks: [0.7, 0.8], yticks: k === 0 ? [0.125, 0.25, 0.4] : [], fmt: (v) => `${v}` });
    s += P.frame;
    s += path([[P.X(0.63), P.Y(E.rho_left)], [P.X(E.contact), P.Y(E.rho_left)], [P.X(E.contact), P.Y(E.rho_right)], [P.X(E.shock), P.Y(E.rho_right)], [P.X(E.shock), P.Y(0.125)], [P.X(0.895), P.Y(0.125)]], 'ln-thin');
    E.x.forEach((x, i) => {
      if (x > 0.63 && x < 0.895) s += circle(P.X(x), P.Y(sod[name].rho[i]), 1.7, 'dot-f');
    });
    s += text(x1 + 6, top + 2, NAMES[name], 't t-b');
    s += text(P.X(E.contact) + 5, P.Y(0.39), `${sod[name].contact_cells} cells`, 't') + text(P.X(E.shock) - 5, P.Y(0.165), `${sod[name].shock_cells} cells`, 't', 'end');
    if (k === 1) s += text((x1 + x2) / 2, bottom + 32, 'position', 't t-m', 'middle');
  });
  s += text(40, 12, 'density', 't t-m');
  svg('sod', 226, 'Density across the contact and the shock of the shock tube on 200 cells, for the three schemes, with the exact solution', s);
}

// -------------------------------------------------- 4. Shu and Osher's test

{
  const shu = data.shu_osher;
  const coarse = shu['200'];
  const top = 26, bottom = 206;
  let s = '';
  panels(3).forEach(([x1, x2], k) => {
    const name = ORDER[k];
    const P = box({ x1, x2, y1: top, y2: bottom, xs: [0.35, 2.62], ys: [2.9, 4.95], xticks: [1, 2], yticks: k === 0 ? [3, 4] : [], fmt: (v) => `${v}` });
    s += P.frame;
    const ref = [];
    shu.reference.x.forEach((x, i) => {
      if (x > 0.35 && x < 2.62) ref.push([P.X(x), P.Y(shu.reference.rho[i])]);
    });
    s += path(ref, 'ln-thin');
    const got = [];
    coarse.x.forEach((x, i) => {
      if (x > 0.35 && x < 2.62) got.push([P.X(x), P.Y(coarse[name].rho[i])]);
    });
    s += path(got, 'ln fit');
    for (const [x, y] of got) s += circle(x, y, 1.6, 'dot-f');
    const kept = Math.round((100 * coarse[name].swing) / coarse[name].swing_ref);
    s += text(x1 + 6, top + 2, NAMES[name], 't t-b') + text(x2, top + 2, `${kept}% of the swing`, 't', 'end');
    if (k === 1) s += text((x1 + x2) / 2, bottom + 32, 'position', 't t-m', 'middle');
  });
  s += text(40, 12, 'density', 't t-m');
  svg('shu', 242, 'Density behind the shock in the test of Shu and Osher on 200 cells, for the three schemes, with a reference solution', s);
}

// ---------------------------------------------------------- 5. the vortex

/** Line segments of the contour f = level on a square grid of values, by marching squares. */
function contour(f, level, X, Y) {
  const n = f.length;
  const cut = (a, b, pa, pb) => {
    const t = (level - a) / (b - a);
    return [pa[0] + t * (pb[0] - pa[0]), pa[1] + t * (pb[1] - pa[1])];
  };
  const list = [];
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < n - 1; j++) {
      const corners = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const v = corners.map(([a, b]) => f[a][b]);
      const points = [];
      for (let e = 0; e < 4; e++) {
        const a = v[e], b = v[(e + 1) % 4];
        if (a < level !== b < level) {
          const [pa, pb] = [corners[e], corners[(e + 1) % 4]];
          points.push(cut(a, b, [X(pa[0]), Y(pa[1])], [X(pb[0]), Y(pb[1])]));
        }
      }
      if (points.length === 2) list.push([points[0], points[1]]);
      if (points.length === 4) list.push([points[0], points[1]], [points[2], points[3]]);
    }
  }
  return list;
}

{
  const V = data.vortex;
  const n = 48, h = 10 / n;
  const levels = [0.6, 0.7, 0.8, 0.9, 0.97];
  const top = 24, size = 140, span = 2.6; // each panel shows 2.6 units either side of the centre
  let s = '';
  const names = ['start', ...ORDER];
  const lefts = [8, 170, 332, 494];
  names.forEach((name, k) => {
    const x1 = lefts[k];
    const X = (i) => x1 + size / 2 + (((i + 0.5) * h - 5) / span) * (size / 2);
    const Y = (j) => top + size / 2 - (((j + 0.5) * h - 5) / span) * (size / 2);
    s += `<svg x="${x1}" y="${top}" width="${size}" height="${size}" viewBox="${x1} ${top} ${size} ${size}">`;
    for (const level of levels) {
      if (name !== 'start') s += segments(contour(V.fields.start, level, X, Y), 'ln-soft');
      s += segments(contour(V.fields[name], level, X, Y), name === 'start' ? 'ln-thin' : 'ln');
    }
    s += '</svg>' + rect(x1, top, size, size, 'ln-soft');
    s += text(x1 + 2, top - 8, name === 'start' ? 'at the start' : NAMES[name], 't t-b');
    if (name === 'start') {
      s += text(x1 + 2, top + size + 16, 'density 0.6 to 0.97', 't t-m') + text(x1 + 2, top + size + 31, 'from the centre outward', 't t-m');
    } else {
      const row = V.laps['48'][name].find((q) => q.laps === 20);
      const wrap = (d) => (d > n / 2 ? d - n : d);
      const off = Math.hypot(wrap(row.shift_cells[0]), wrap(row.shift_cells[1]));
      s += text(x1 + 2, top + size + 16, `${Math.round(100 * row.depth)}% of the depth`, 't');
      s += text(x1 + 2, top + size + 31, `${off.toFixed(1)} cells off centre`, 't');
    }
  });
  svg('vortex', 206, 'Lines of equal density in a vortex at the start and after 20 trips across a box of 48 by 48 cells, for the three schemes', s);
}

// ------------------------------------------------------------- 6. the cost

{
  const rows = data.timing.rows;
  const groups = [
    ['wave', 1, 'one dimension, one core'],
    ['vortex', 1, 'two dimensions, one core'],
    ['vortex', 4, 'two dimensions, four cores'],
  ];
  const x1 = 70, x2 = W - 70;
  const most = Math.max(...rows.filter((q) => groups.some(([p, t]) => q.problem === p && q.threads === t)).map((q) => q.ns_per_cell_step));
  const X = (v) => x1 + (v / most) * (x2 - x1);
  let s = '';
  let y = 14;
  for (const [problem, threads, label] of groups) {
    s += text(x1, y, label, 't t-m');
    y += 17;
    for (const name of ORDER) {
      const q = rows.find((row) => row.problem === problem && row.threads === threads && row.scheme === name);
      s += text(x1 - 8, y + 4, NAMES[name], 't', 'end');
      s += rect(x1, y - 6, X(q.ns_per_cell_step) - x1, 11, name === 'mp5' ? 'sheet-hl' : 'sheet');
      s += text(X(q.ns_per_cell_step) + 6, y + 4, `${Math.round(q.ns_per_cell_step)} ns`, 't');
      y += 17;
    }
    y += 12;
  }
  svg('cost', y - 14, 'Time to advance one cell by one time step, for the three schemes, in one and two dimensions', s);
}
