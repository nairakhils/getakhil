// The moving drawings of the post "Negative mass at the edge of a halo".
//
// The picture is a round halo measured by its rotation curve. The speed of a
// circular orbit at radius r gives the mass inside r, so a set of measured
// radii divides the halo into shells whose masses are known exactly. The
// horizontal axis counts shells. The height of a stroke is the mass of a
// shell divided by its thickness, which is the average over the shell of the
// mass per unit radius. The radius at x = 0 is the one where that quantity is
// wanted, and the five shells around it are numbered 1 to 5.
//
// As in src/scenes/tempo.mjs, a scene is a function of the reader's progress
// p, from 0 to 1, that returns one SVG, and every number in a drawing is
// computed from the shell masses on screen by src/lib/recon.mjs.

import { mp5, step } from '../lib/recon.mjs';
import { circle, clamp, fit, fixed, group, line, path, phrase, ramp, rect, slide, text } from './kit.mjs';

// ---------------------------------------------------------------- the halo

/**
 * A halo whose mass per unit radius follows `parts` out to an edge and is
 * zero beyond it. `moved(shift)` is the same halo with every feature, the
 * edge included, `shift` shells closer to the centre.
 */
function halo(parts, edge) {
  const inside = phrase(parts);
  const moved = (shift) => {
    const at = edge - shift;
    const mass = (x) => inside.total(Math.min(x, at) + shift); // the mass inside x, up to a constant
    return {
      edge: at,
      value: (x) => (x < at ? inside.value(x + shift) : 0),
      mass,
      shell: (i) => mass(i + 1) - mass(i),
    };
  };
  return { moved };
}

const five = (h) => [h.shell(-3), h.shell(-2), h.shell(-1), h.shell(0), h.shell(1)];

// -------------------------------------------------------------- the layout

function layout(compact, { side = 0, top = 18, height } = {}) {
  const W = compact ? 400 : 640;
  const H = height ?? (compact ? 292 : 330);
  const left = compact ? 30 : 38;
  const right = W - 8 - side;
  const bottom = H - 34;
  const from = compact ? -3.6 : -4.6; // the shells in view, counted from the radius at 0
  const to = compact ? 2.4 : 3.4;
  const lo = -0.42; // mass per unit radius at the bottom and the top, in units of the flat part
  const hi = 1.75;
  const X = (x) => left + ((x - from) / (to - from)) * (right - left);
  const Y = (v) => bottom - ((clamp(v, lo - 0.15, hi + 0.15) - lo) / (hi - lo)) * (bottom - top);
  return { W, H, left, right, top, bottom, from, to, X, Y, compact };
}

const open = (L, label) => `<svg class="fig__svg" viewBox="0 0 ${L.W} ${L.H}" role="img" aria-label="${label}">`;

/** Axes, the zero line, the shell boundaries and the marked radius. */
function frame(L, { numbers = 1, mark = 1, label = 1 } = {}) {
  let s = '';
  for (let i = Math.ceil(L.from); i <= Math.floor(L.to); i++) {
    if (i !== 0) s += line(L.X(i), L.top, L.X(i), L.bottom, 'ln-soft');
  }
  for (const v of [0, 1]) {
    s += line(L.left - 4, L.Y(v), L.left, L.Y(v), 'ln-thin');
    s += text(L.left - 7, L.Y(v) + 4, `${v}`, 't t-m', 'end');
  }
  s += line(L.left, L.Y(0), L.right, L.Y(0), 'ln-thin') + line(L.left, L.top, L.left, L.bottom, 'ln-thin');
  if (label) s += text(L.left + 5, L.top + 3, L.compact ? 'mass per radius' : 'mass per unit radius', 't t-m');
  if (numbers > 0) {
    let n = '';
    for (let k = 0; k < 5; k++) n += text(L.X(k - 2.5), L.bottom + 15, String(k + 1), 't t-m', 'middle');
    n += text(L.X(-3) - 6, L.bottom + 15, 'shell', 't t-m', 'end');
    s += group(n, numbers);
  }
  if (mark > 0) {
    const x = L.X(0);
    s += group(
      line(x, L.top + 8, x, L.bottom, 'ln-thin') +
        path([[x - 4, L.top + 2], [x, L.top + 8], [x + 4, L.top + 2]], 'ln') +
        text(x, L.bottom + 28, 'the radius', 't', 'middle'),
      mark,
    );
  }
  return s;
}

function strokes(L, shell, o = 1) {
  let s = '';
  for (let i = Math.floor(L.from); i < L.to; i++) {
    const x1 = Math.max(L.X(i), L.left);
    const x2 = Math.min(L.X(i + 1), L.right);
    if (x2 - x1 >= 2) s += line(x1 + 1.5, L.Y(shell(i)), x2 - 1.5, L.Y(shell(i)), 'ln bar');
  }
  return group(s, o);
}

function curve(L, f, x1, x2, cls = 'ln', o, Y = L.Y) {
  const a = Math.max(x1, L.from);
  const b = Math.min(x2, L.to);
  if (b <= a) return '';
  const n = Math.max(8, Math.round((b - a) * 14));
  const points = [];
  for (let k = 0; k <= n; k++) {
    const x = a + ((b - a) * k) / n;
    points.push([L.X(x), Y(f(x))]);
  }
  return path(points, cls, o);
}

/** The true mass per unit radius, with its edge drawn as a gap. */
function truth(L, h, cls = 'ln-soft', o) {
  if (h.edge <= L.from || h.edge >= L.to) return curve(L, h.value, L.from, L.to, cls, o);
  return curve(L, h.value, L.from, h.edge - 1e-9, cls, o) + curve(L, h.value, h.edge, L.to, cls, o);
}

// ------------------------------------------------- 1. the edge of the halo

// A flat rotation curve out to the edge: the mass per unit radius is 1.
const EDGE_1 = 7.6;
const flat = halo([{ kind: 'base', size: 1 }], EDGE_1);
const move1 = slide(11.4, 0.34, 0.97);
// `slide` counts a move to the right, and the edge moves to the left.
const arrive = (x) => move1.when(x, EDGE_1);

const edge = {
  label: 'The mass inside six radii, the curve fitted to them, and the mass per unit radius that the fit gives at one radius',
  screens: 4.6,
  still: arrive(-1.02),
  steps: [
    { at: 0, text: 'In this halo every exact speed gives the mass inside its radius. The dots are six of those masses. The difference of two neighbours is the mass of the shell between them, and the strokes below are each shell\'s mass divided by its thickness.' },
    { at: 0.14, text: 'One polynomial of degree at most five passes through the six dots. I take its slope as the estimate of the mass per unit radius, and the circle marks the slope at the radius between shells 3 and 4. Inside a halo with a flat rotation curve the mass grows in proportion to the radius, and the fit is exact.' },
    { at: 0.34, text: 'Now I move the cutoff in through the shells and fit again at every position. Beyond the edge the exact mass inside stays constant. Between the dots the fitted mass is too high at some radii and too low at others.' },
    { at: arrive(-0.4), text: 'With the edge one shell inside the radius, the fitted curve slopes downward there, so that a larger sphere holds less mass than a smaller one. The slope is about 18 percent of the value inside the halo, with the wrong sign.' },
  ],
  draw(p, compact) {
    const H = compact ? 360 : 372;
    const L = layout(compact, { top: compact ? 148 : 156, height: H });
    const h = flat.moved(move1.shift(p));
    const data = five(h);
    const q = fit(data, -3);
    const showFit = ramp(p, 0.14, 0.22);
    // the upper panel: the mass inside each radius
    const T = { top: 16, bottom: compact ? 118 : 126 };
    const m0 = h.mass(-3.4);
    const YM = (v) => T.bottom - (clamp((v - m0) / 6, -0.1, 1.05) * (T.bottom - T.top)) / 1.05;
    let s = open(L, edge.label);
    s += line(L.left, T.top, L.left, T.bottom, 'ln-thin') + line(L.left, T.bottom, L.right, T.bottom, 'ln-thin');
    s += text(L.left + 5, T.top + 3, 'mass inside the radius', 't t-m');
    for (let i = Math.ceil(L.from); i <= Math.floor(L.to); i++) s += line(L.X(i), T.top, L.X(i), T.bottom, i === 0 ? 'ln-thin' : 'ln-soft');
    s += curve(L, h.mass, L.from, L.to, 'ln-soft', 1, YM);
    if (showFit > 0) {
      // the polynomial through the six masses: its slope is q, so sum q from the first radius
      const through = (x) => {
        let total = h.mass(-3);
        const n = 40;
        for (let k = 0; k < n; k++) total += (q(-3 + ((k + 0.5) * (x + 3)) / n) * (x + 3)) / n;
        return total;
      };
      s += curve(L, through, -3, 2, 'ln fit', showFit, YM);
      // the stretch around the marked radius where the fitted mass falls as the radius grows
      if (q(0) < -0.004) {
        let a = 0;
        let b = 0;
        while (a > -3 && q(a - 0.02) < -0.004) a -= 0.02;
        while (b < 2 && q(b + 0.02) < -0.004) b += 0.02;
        const falling = [];
        for (let k = 0; k <= 24; k++) falling.push([L.X(a + ((b - a) * k) / 24), YM(through(a + ((b - a) * k) / 24))]);
        s += path(falling, 'hl-ln', showFit) + path(falling, 'ln fit', showFit);
      }
    }
    for (let k = -3; k <= 2; k++) s += circle(L.X(k), YM(h.mass(k)), 3, k === 0 ? 'dot-hl' : 'dot');
    // the lower panel: the mass per unit radius
    s += frame(L, { mark: ramp(p, 0.1, 0.18) });
    s += truth(L, h);
    s += strokes(L, h.shell, ramp(p, 0.02, 0.1));
    if (showFit > 0) {
      const value = q(0);
      s += curve(L, q, -3, 2, 'ln fit', showFit);
      s += circle(L.X(0), L.Y(value), 4, value < -0.004 ? 'dot-hl' : 'dot-f', showFit);
      const actual = fixed(h.value(-1e-9));
      const note = compact
        ? value < -0.004 ? `${fixed(value)}: negative mass` : `fit ${fixed(value)}, halo ${actual}`
        : value < -0.004 ? `the fit gives ${fixed(value)}: negative mass` : `the fit gives ${fixed(value)}, the halo has ${actual}`;
      s += text(L.right, compact ? L.bottom + 28 : L.top + 3, note, value < -0.004 ? 't t-b' : 't', 'end', showFit);
    }
    return s + '</svg>';
  },
};

// -------------------------------------------------------- 2. two ranges

// Moving inward past the radius: a broad shell of extra mass, a narrow one,
// and then the edge, on a mass per unit radius that falls gently outward.
const BROAD = 3.5;
const NARROW = 9.5;
const EDGE_2 = 15.5;
const layered = halo(
  [
    { kind: 'base', size: 1.12 },
    { kind: 'slope', size: -0.36, at: 7, width: 9 },
    { kind: 'hump', size: 0.5, at: BROAD, width: 3.4 },
    { kind: 'hump', size: 0.5, at: NARROW, width: 1.2 },
  ],
  EDGE_2,
);
const move2 = slide(19.5, 0.08, 0.97);
// `slide` counts a move to the right, and these features move to the left.
const reach = (x0, x) => move2.when(-x0, -x);

const ranges = {
  label: 'MP5 at one radius: the near range, the far range, their overlap, the five-shell estimate and the result',
  screens: 6.4,
  still: reach(BROAD, 0.3),
  steps: [
    { at: 0, text: 'MP5 builds two ranges at the radius. The panel on the right shows them with the height stretched. The near range spans shell 3, shell 4 and the value marked MD. The far range spans shell 3 and the two values marked UL and LC, which carry the step from shell 2 to shell 3 outward. The blue band is where the two ranges overlap, and the estimate, the open circle, is kept if it lies inside.' },
    { at: 0.1, text: 'Where the halo thins steadily the near range runs from shell 3 to shell 4, the far range covers it, and the overlap is the near range. The estimate lies inside and passes unchanged.' },
    { at: reach(BROAD, 2.4), text: 'A broad shell of extra mass arrives. At its peak the true value is above both neighbouring shells. The bends of shells 2, 3 and 4 are all negative here and within a factor of four of each other, so the agreed bends are not zero. MD moves above both shells and takes the near range with it. The far range already reaches up to UL, and the peak lies in the overlap.' },
    { at: reach(NARROW, 2.4), text: 'A shell of extra mass two cells wide is different. From one cell to the next the bend changes sign, the agreed bend is zero, and the near range ends at the shells. As the peak crosses the radius the estimate is clipped by a few hundredths.' },
    { at: reach(EDGE_2, 2.6), text: 'At the edge of the halo the estimate swings below zero. Shells 3 and 4 are both empty and their agreed bend is zero, so the near range is the single value 0. MP5 returns 0 in place of negative mass.' },
  ],
  draw(p, compact) {
    const L = layout(compact, { side: compact ? 96 : 170 });
    const h = layered.moved(move2.shift(p));
    const data = five(h);
    const d = {};
    mp5(...data, d);
    let s = open(L, ranges.label) + frame(L);
    const x = L.X(0);
    s += rect(x - 6, L.Y(d.hi) - 1, 12, L.Y(d.lo) - L.Y(d.hi) + 2, 'hl');
    s += truth(L, h);
    s += strokes(L, h.shell);
    s += curve(L, fit(data, -3), -3, 2, 'ln-thin');
    s += circle(x, L.Y(d.estimate), 4.5, 'dot');
    s += circle(x, L.Y(d.value), 2.4, 'dot-f');
    if (!compact) s += text(L.right, L.top + 3, d.clipped ? `${fixed(d.estimate)} clipped to ${fixed(d.value)}` : `${fixed(d.estimate)} kept`, d.clipped ? 't t-b' : 't', 'end');

    // the same radius again, with the height stretched so the two ranges can be told apart
    const x1 = L.right + (compact ? 18 : 30);
    const x2 = L.W - (compact ? 6 : 52);
    const y1 = L.top + 34;
    const y2 = L.bottom - 4;
    const mid = (x1 + x2) / 2;
    let low = Math.min(d.near[0], d.lo, d.estimate, data[2], data[3]);
    let high = Math.max(d.near[1], d.hi, d.estimate, data[2], data[3]);
    const pad = Math.max(0.3 * (high - low), 0.02);
    low -= pad;
    high += pad;
    const Ys = (v) => y2 - ((clamp(v, low, high) - low) / (high - low)) * (y2 - y1);
    s += text(x1, L.top + 3, compact ? 'the radius,' : 'at the radius,', 't t-m') + text(x1, L.top + 17, 'stretched', 't t-m');
    s += rect(x1, y1, x2 - x1, y2 - y1, 'ln-soft');
    s += rect(mid - 7, Ys(d.hi) - 1, 14, Ys(d.lo) - Ys(d.hi) + 2, 'hl');
    // a bracket for each range, left open where the range runs off the panel
    const bracket = (x0, dir, [a, b]) => {
      const points = [];
      if (b <= high) points.push([x0 + dir * 6, Ys(b)]);
      points.push([x0, Ys(b)], [x0, Ys(a)]);
      if (a >= low) points.push([x0 + dir * 6, Ys(a)]);
      return path(points, 'ln');
    };
    const xn = mid - (compact ? 20 : 26);
    const xf = mid + (compact ? 20 : 26);
    s += bracket(xn, 1, d.near) + bracket(xf, -1, d.far);
    s += text(xn, y1 - 6, 'near', 't', 'middle') + text(xf, y1 - 6, 'far', 't', 'middle');
    // the values that the two ranges span, with names that share a height written once
    const marks = (x0, dir, list) => {
      let out = '';
      const seen = list.filter(([v]) => v >= low && v <= high).sort((m, n) => m[0] - n[0]);
      const groups = [];
      for (const [v, name] of seen) {
        out += line(x0 - 3, Ys(v), x0 + 3, Ys(v), 'ln');
        const last = groups[groups.length - 1];
        if (last && Math.abs(Ys(v) - last.y) < 11) last.names.push(name);
        else groups.push({ y: Ys(v), names: [name] });
      }
      if (!compact) for (const g of groups) out += text(x0 + dir * 8, g.y + 4, g.names.join(', '), 't t-m', dir < 0 ? 'end' : 'start');
      return out;
    };
    s += marks(xn, -1, [[data[2], '3'], [data[3], '4'], [d.md, 'MD']]);
    s += marks(xf, 1, [[d.ul, 'UL'], [d.lc, 'LC']]);
    s += circle(mid, Ys(d.estimate), 4.5, 'dot') + circle(mid, Ys(d.value), 2.4, 'dot-f');
    const agree = d.agreed[0] !== 0 || d.agreed[1] !== 0;
    s += text(x1, L.bottom + 15, agree ? 'bends agree' : compact ? 'none agreed' : 'no agreed bend', 't');
    s += compact
      ? text(x1, L.bottom + 28, d.clipped ? `clipped: ${fixed(d.value)}` : `kept: ${fixed(d.value)}`, d.clipped ? 't t-b' : 't')
      : text(x1, L.bottom + 28, `overlap ${fixed(d.lo)} to ${fixed(d.hi)}`, 't t-m');
    return s + '</svg>';
  },
};

// ------------------------------------------------ 3. the size of the step

const RING = 80; // cells in the ring
const FIRST = 20; // the pulse covers cells 20 to 39
const pulse = Float64Array.from({ length: RING }, (_, i) => (i >= FIRST && i < FIRST + 20 ? 1 : 0));
const STEPS = Array.from({ length: 19 }, (_, k) => 0.1 + 0.05 * k); // the fraction of a cell moved in one time step
const ALPHAS = [4, 2];

/** One trip of the pulse around the ring for one step size: the largest overshoot on the way and the cells at that moment. */
function lap(alpha, c) {
  const edgeValue = (a, b, cc, dd, e) => mp5(a, b, cc, dd, e, null, alpha);
  let v = pulse;
  let worst = 0;
  let moved = 0;
  let at = { cells: v, moved: 0 };
  const count = Math.round(RING / c);
  for (let n = 1; n <= count; n++) {
    v = step(v, edgeValue, c);
    moved += c;
    let over = 0;
    for (const value of v) over = Math.max(over, value - 1, -value);
    if (over > worst) {
      worst = over;
      at = { cells: v, moved };
    }
  }
  return { worst, ...at };
}

let table = null;
function laps() {
  if (!table) table = Object.fromEntries(ALPHAS.map((alpha) => [alpha, STEPS.map((c) => lap(alpha, c))]));
  return table;
}

const stride = {
  label: 'A square pulse carried once around a ring by MP5 with time steps of different sizes, and the largest overshoot for each size',
  screens: 4.2,
  still: 0.5,
  steps: [
    { at: 0, text: 'MP5 sets its upper limit four steps beyond shell 3, where a step is the difference between shells 2 and 3. That 4 comes with a condition on the time step. In the simple case I derive in the text, a profile that only rises or only falls stays that way if it moves no more than a fifth of a cell per time step. Here a square pulse goes once around a ring of 80 cells, and the scroll sets how far it moves in one time step.' },
    { at: 0.2, text: 'Up to 0.3 of a cell per time step the pulse comes round with an overshoot near a thousandth of a percent of its height. That residue comes from a tolerance in the published rule. In one dimension the fastest wave in my solver moves 0.4 of a cell, and at 0.4 the overshoot here is 0.2 percent.' },
    { at: 0.5, text: 'Beyond that the overshoot grows: 1 percent at half a cell per time step and 4.6 percent at a whole cell. The dashed line is the same test with 2 in place of 4. Its bound is a third of a cell, and its overshoot stays near a thousandth of a percent up to half a cell.' },
  ],
  draw(p, compact) {
    const W = compact ? 400 : 640;
    const H = compact ? 446 : 330;
    const all = laps();
    const k = Math.round(clamp((p - 0.06) / 0.88) * (STEPS.length - 1));
    const c = STEPS[k];
    const now = all[4][k];
    const A = compact ? { x1: 34, x2: W - 8, y1: 22, y2: 176 } : { x1: 38, x2: 318, y1: 22, y2: 268 };
    const B = compact ? { x1: 52, x2: W - 8, y1: 236, y2: 380 } : { x1: 392, x2: W - 8, y1: 22, y2: 268 };
    let s = `<svg class="fig__svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${stride.label}">`;
    // left: the front of the pulse at the moment of the largest overshoot, in the frame that moves with it
    {
      const from = FIRST + 20 - 9;
      const to = FIRST + 20 + 5;
      const X = (x) => A.x1 + ((x - from) / (to - from)) * (A.x2 - A.x1);
      const Y = (v) => A.y2 - ((v + 0.12) / 1.24) * (A.y2 - A.y1);
      s += line(A.x1, A.y1, A.x1, A.y2, 'ln-thin') + line(A.x1, Y(0), A.x2, Y(0), 'ln-thin') + line(A.x1, Y(1), A.x2, Y(1), 'ln-soft');
      for (const v of [0, 1]) s += text(A.x1 - 6, Y(v) + 4, `${v}`, 't t-m', 'end');
      s += path([[X(from), Y(1)], [X(FIRST + 20), Y(1)], [X(FIRST + 20), Y(0)], [X(to), Y(0)]], 'ln-soft bar');
      const points = [];
      for (let j = from; j < to; j++) {
        const x = j + now.moved; // where the cell that sits at j in the moving frame is on the ring
        const i = Math.floor(x);
        const f = x - i;
        const cell = (n) => now.cells[((n % RING) + RING) % RING];
        points.push([X(j + 0.5), Y((1 - f) * cell(i) + f * cell(i + 1))]);
      }
      s += path(points, 'ln fit');
      for (const [x, y] of points) s += circle(x, y, 1.6, 'dot-f');
      s += text(A.x1 + 6, A.y1 - 8, 'the back of the pulse at its worst moment', 't t-b');
    }
    // right: the largest overshoot against the size of the step
    {
      const X = (v) => B.x1 + ((v - 0.05) / 1.0) * (B.x2 - B.x1);
      const Y = (v) => B.y2 - ((Math.log10(Math.max(v, 1e-6)) + 6) / 5) * (B.y2 - B.y1);
      s += line(B.x1, B.y1, B.x1, B.y2, 'ln-thin') + line(B.x1, B.y2, B.x2, B.y2, 'ln-thin');
      for (const [v, name] of [[1e-5, '0.001%'], [1e-3, '0.1%'], [1e-1, '10%']]) s += line(B.x1 - 4, Y(v), B.x1, Y(v), 'ln-thin') + text(B.x1 - 7, Y(v) + 4, name, 't t-m', 'end');
      for (const v of [0.2, 0.4, 0.6, 0.8, 1]) s += line(X(v), B.y2, X(v), B.y2 + 4, 'ln-thin') + text(X(v), B.y2 + 16, `${v}`, 't t-m', 'middle');
      s += text((B.x1 + B.x2) / 2, B.y2 + 32, 'cells moved in one time step', 't t-m', 'middle');
      s += text(B.x1 + 6, B.y1 - 8, 'largest overshoot', 't t-b');
      s += line(X(0.2), B.y1, X(0.2), B.y2, 'ln-soft') + text(X(0.2) + 4, B.y1 + 10, '1/5', 't t-m');
      s += path(STEPS.map((v, i) => [X(v), Y(all[2][i].worst)]), 'ln-dash') + path(STEPS.map((v, i) => [X(v), Y(all[4][i].worst)]), 'ln');
      s += circle(X(c), Y(now.worst), 4.5, 'dot-hl');
    }
    const percent = 100 * now.worst;
    s += text(W - 8, H - 8, `${fixed(c)} of a cell per step: overshoot ${percent < 0.01 ? percent.toFixed(4) : percent < 1 ? percent.toFixed(2) : percent.toFixed(1)}% of the height`, 't', 'end');
    return s + '</svg>';
  },
};

export const scenes = { edge, ranges, stride };
