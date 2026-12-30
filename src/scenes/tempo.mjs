// The moving drawings of the post "The tempo between barlines".
//
// Each scene is a function of the reader's progress p through it, from 0 to 1,
// that returns one SVG drawing. The page calls it as the reader scrolls, and
// the build calls it once for the still picture that a page without scripts
// shows. Nothing here is stored: every number in a drawing is computed from
// the bar lengths on screen by the functions in src/lib/recon.mjs.
//
// The picture is a performance timed with a stopwatch. The horizontal axis
// counts bars of the score. The height of a bar is its length in seconds,
// which is the average of the pace over the bar. The barline at x = 0 is the
// one whose pace is wanted, and the five bars around it are numbered 1 to 5.

import { SCHEMES, WENO_IDEAL, mp5, parabola, ppmx, step, weno5 } from '../lib/recon.mjs';

// ------------------------------------------------------------ SVG pieces

const r = (v) => String(+v.toFixed(2));
const attr = (o) => (o == null || o >= 0.995 ? '' : ` opacity="${r(Math.max(o, 0))}"`);
const line = (x1, y1, x2, y2, cls = 'ln', o) =>
  `<line class="${cls}" x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"${attr(o)}/>`;
const rect = (x, y, w, h, cls = 'ln', o) =>
  `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(Math.max(w, 0))}" height="${r(Math.max(h, 0))}"${attr(o)}/>`;
const circle = (x, y, radius, cls, o) => `<circle class="${cls}" cx="${r(x)}" cy="${r(y)}" r="${radius}"${attr(o)}/>`;
const path = (points, cls = 'ln', o) =>
  `<path class="${cls}" d="${points.map(([x, y], i) => `${i ? 'L' : 'M'}${r(x)},${r(y)}`).join(' ')}"${attr(o)}/>`;
const text = (x, y, s, cls = 't', anchor = 'start', o) =>
  `<text class="${cls}" x="${r(x)}" y="${r(y)}" text-anchor="${anchor}"${attr(o)}>${s}</text>`;
const group = (body, o) => (o <= 0.005 ? '' : `<g${attr(o)}>${body}</g>`);

const clamp = (v, lo = 0, hi = 1) => Math.min(Math.max(v, lo), hi);
/** 0 before `from`, 1 after `to`, and a smooth rise between. */
const ramp = (p, from, to) => {
  const t = clamp((p - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const fixed = (v, digits = 2) => v.toFixed(digits);

// ------------------------------------------------------------- the phrase

const logCosh = (z) => Math.abs(z) + Math.log1p(Math.exp(-2 * Math.abs(z))) - Math.LN2;

/**
 * A pace curve built from parts, with its running total. `pace(x)` is in
 * seconds per bar. `clock(x)` is the stopwatch reading at x, so the length of
 * the bar from x to x + 1 is clock(x + 1) - clock(x), with no approximation.
 */
export function phrase(parts) {
  const pace = (x) =>
    parts.reduce((sum, q) => {
      if (q.kind === 'hump') return sum + q.size / Math.cosh((x - q.at) / q.width) ** 2;
      if (q.kind === 'slope') return sum + 0.5 * q.size * (1 + Math.tanh((x - q.at) / q.width));
      if (q.kind === 'jump') return sum + (x >= q.at ? q.size : 0);
      return sum + q.size;
    }, 0);
  const clock = (x) =>
    parts.reduce((sum, q) => {
      if (q.kind === 'hump') return sum + q.size * q.width * Math.tanh((x - q.at) / q.width);
      if (q.kind === 'slope') return sum + 0.5 * q.size * (x + q.width * logCosh((x - q.at) / q.width));
      if (q.kind === 'jump') return sum + q.size * Math.max(0, x - q.at);
      return sum + q.size * x;
    }, 0);
  /** The same phrase played `shift` bars later. */
  const later = (shift) => ({
    pace: (x) => pace(x - shift),
    bar: (i) => clock(i + 1 - shift) - clock(i - shift),
  });
  return { pace, clock, later };
}

/**
 * The slope at x of the polynomial through the stopwatch readings at the
 * barlines first, first + 1, and so on. It is the polynomial pace curve whose
 * averages over those bars are `lengths`.
 */
export function fit(lengths, first) {
  const xs = [first];
  const ys = [0];
  lengths.forEach((d, k) => {
    xs.push(first + k + 1);
    ys.push(ys[k] + d);
  });
  return (x) => {
    let slope = 0;
    for (let k = 0; k < xs.length; k++) {
      let term = 0;
      for (let m = 0; m < xs.length; m++) {
        if (m === k) continue;
        let product = 1 / (xs[k] - xs[m]);
        for (let l = 0; l < xs.length; l++) if (l !== k && l !== m) product *= (x - xs[l]) / (xs[k] - xs[l]);
        term += product;
      }
      slope += ys[k] * term;
    }
    return slope;
  };
}

// ------------------------------------------------------------- the layout

/** The strip of bars: where things go, for a wide page and for a narrow one. */
function layout(compact, side = 0) {
  const W = compact ? 400 : 640;
  const H = compact ? 292 : 330;
  const left = compact ? 30 : 38;
  const right = W - 8 - side;
  const top = 18;
  const bottom = H - 34;
  const from = compact ? -3.6 : -4.6; // the bars in view, counted from the barline at 0
  const to = compact ? 2.4 : 3.4;
  const lo = 1.55; // seconds per bar at the bottom and the top
  const hi = 3.3;
  const X = (x) => left + ((x - from) / (to - from)) * (right - left);
  const Y = (v) => bottom - ((clamp(v, lo - 0.2, hi + 0.2) - lo) / (hi - lo)) * (bottom - top);
  return { W, H, left, right, top, bottom, from, to, X, Y, compact, side };
}

const open = (L, label) => `<svg class="fig__svg" viewBox="0 0 ${L.W} ${L.H}" role="img" aria-label="${label}">`;

/** Axes, barlines and the marked barline. */
function frame(L, { numbers = 1, mark = 1 } = {}) {
  let s = '';
  for (let i = Math.ceil(L.from); i <= Math.floor(L.to); i++) {
    if (i !== 0) s += line(L.X(i), L.top, L.X(i), L.bottom, 'ln-soft');
  }
  for (const v of [2, 3]) {
    s += line(L.left - 4, L.Y(v), L.left, L.Y(v), 'ln-thin');
    s += text(L.left - 7, L.Y(v) + 4, `${v} s`, 't t-m', 'end');
  }
  s += line(L.left, L.top, L.left, L.bottom, 'ln-thin') + line(L.left, L.bottom, L.right, L.bottom, 'ln-thin');
  s += text(L.left + 5, L.top + 3, L.compact ? 'seconds per bar' : 'length of a bar, in seconds', 't t-m');
  if (numbers > 0) {
    let n = '';
    for (let k = 0; k < 5; k++) n += text(L.X(k - 2.5), L.bottom + 15, String(k + 1), 't t-m', 'middle');
    n += text(L.X(-3) - 6, L.bottom + 15, 'bar', 't t-m', 'end');
    s += group(n, numbers);
  }
  if (mark > 0) {
    const x = L.X(0);
    s += group(
      line(x, L.top + 8, x, L.bottom, 'ln') +
        path([[x - 4, L.top + 2], [x, L.top + 8], [x + 4, L.top + 2]], 'ln') +
        text(x, L.bottom + 28, 'the barline', 't', 'middle'),
      mark,
    );
  }
  return s;
}

/** One horizontal stroke per bar, at the height of its length. */
function bars(L, bar, o = 1, cls = 'ln bar') {
  let s = '';
  for (let i = Math.floor(L.from); i < L.to; i++) {
    const x1 = Math.max(L.X(i), L.left);
    const x2 = Math.min(L.X(i + 1), L.right);
    if (x2 - x1 < 2) continue;
    s += line(x1 + 1.5, L.Y(bar(i)), x2 - 1.5, L.Y(bar(i)), cls);
  }
  return group(s, o);
}

/** A curve y = f(x) from x1 to x2. */
function curve(L, f, x1, x2, cls = 'ln', o) {
  const a = Math.max(x1, L.from);
  const b = Math.min(x2, L.to);
  if (b <= a) return '';
  const n = Math.max(8, Math.round((b - a) * 14));
  const points = [];
  for (let k = 0; k <= n; k++) {
    const x = a + ((b - a) * k) / n;
    points.push([L.X(x), L.Y(f(x))]);
  }
  return path(points, cls, o);
}

/** The true pace, drawn with its jump as a gap instead of a vertical stroke. */
function truth(L, played, jumpAt, cls = 'ln-thin', o) {
  if (jumpAt == null || jumpAt <= L.from || jumpAt >= L.to) return curve(L, played.pace, L.from, L.to, cls, o);
  return curve(L, played.pace, L.from, jumpAt - 1e-9, cls, o) + curve(L, played.pace, jumpAt, L.to, cls, o);
}

const stencil = (bar) => [bar(-3), bar(-2), bar(-1), bar(0), bar(1)];

// A scene slides its phrase to the right by up to `bars` bars while p goes
// from `from` to `to`. `when(x0, x)` is the p at which the point of the
// phrase that starts at x0 reaches x, which is where a step of the text
// belongs.
function slide(bars, from, to) {
  const shift = (p) => bars * clamp((p - from) / (to - from));
  const when = (x0, x) => from + ((to - from) * (x - x0)) / bars;
  return { shift, when };
}

// ---------------------------------------------- 1. five bars and a barline

// A slow opening at 2.9 seconds a bar, a sudden change to 2.0, and later a
// slowing that recovers.
const CHANGE_1 = -8.4;
const steady = phrase([
  { kind: 'base', size: 2.9 },
  { kind: 'jump', size: -0.9, at: CHANGE_1 },
  { kind: 'hump', size: 0.55, at: -0.7, width: 2.1 },
]);
const move1 = slide(10.6, 0.6, 0.99);

const estimate = {
  label: 'Five bar lengths around a barline, the curve fitted to them, and its value at the barline',
  screens: 4.2,
  still: 0.5,
  steps: [
    { at: 0, text: 'A pianist slows down and recovers. The thin line is the pace, in seconds per bar. A stopwatch pressed at every barline records only the length of each bar, which is the average of the pace over that bar.' },
    { at: 0.2, text: 'Now take the pace away, because the stopwatch did not record it. To estimate the pace at one barline, I have only the lengths of the five bars around it.' },
    { at: 0.38, text: 'One curve of fourth degree has exactly these five averages, bar by bar. Its value at the barline is the estimate. For a phrase this smooth it lands within a hundredth of a second of the true pace.' },
    { at: 0.6, text: 'Now I move a sudden change of tempo through the five bars. The fitted curve swings above and below the bars. With the change one bar before the barline, the estimate drops to 1.84 seconds, in a stretch where no bar is shorter than 2.00.' },
  ],
  draw(p, compact) {
    const L = layout(compact);
    const shift = move1.shift(p);
    const played = steady.later(shift);
    const five = stencil(played.bar);
    const q = fit(five, -3);
    const showCurve = 1 - ramp(p, 0.2, 0.3) + 0.9 * ramp(p, 0.44, 0.52);
    const showFit = ramp(p, 0.38, 0.46);
    const showStencil = ramp(p, 0.2, 0.3);
    let s = open(L, estimate.label) + frame(L, { numbers: showStencil, mark: showStencil });
    s += truth(L, played, CHANGE_1 + shift, p < 0.4 ? 'ln-thin' : 'ln-dash', showCurve);
    s += bars(L, played.bar, ramp(p, 0.03, 0.12));
    if (showFit > 0) {
      const value = q(0);
      const low = Math.min(...five);
      const high = Math.max(...five);
      const actual = played.pace(-1e-9);
      const wild = Math.abs(value - actual) > 0.03 && (value < low || value > high);
      s += curve(L, q, -3, 2, 'ln fit', showFit);
      s += circle(L.X(0), L.Y(value), 4, wild ? 'dot-hl' : 'dot-f', showFit);
      const note = wild
        ? `estimate ${fixed(value)} s, but no bar is ${value < low ? `under ${fixed(low)}` : `over ${fixed(high)}`} s`
        : `estimate ${fixed(value)} s, true pace ${fixed(actual)} s`;
      s += text(L.right, L.top + 3, note, 't', 'end', showFit);
    }
    return s + '</svg>';
  },
};

// ---------------------------------------------------------------- 2. WENO5

// The same change of tempo, and after it a long even slowing.
const CHANGE_2 = -7;
const eased = phrase([
  { kind: 'base', size: 2.9 },
  { kind: 'jump', size: -0.9, at: CHANGE_2 },
  { kind: 'slope', size: 0.5, at: 0, width: 3.5 },
]);
const move2 = slide(11, 0.14, 0.96);

const weno = {
  label: 'WENO5: three curves, each fitted to three bars, and the weights that blend their values at the barline',
  screens: 5.2,
  still: 0.3,
  steps: [
    { at: 0, text: 'WENO5 fits three small curves in place of one large one. Curve A uses bars 1 to 3, B uses bars 2 to 4 and C uses bars 3 to 5. Each gives its own value at the barline, and the result is a blend of the three.' },
    { at: 0.14, text: 'The ticks on the three sliders mark the weights 1/10, 6/10 and 3/10. With exactly those weights the blend equals the five-bar estimate. On an even slowing the weights sit near the ticks, and they drift as the phrase flattens.' },
    { at: move2.when(CHANGE_2, -3), text: 'The change of tempo enters bar 1 and then bar 2. For each curve WENO5 computes a roughness from its slope and bend inside bar 3, the thick part. It divides the weight of the curve by the square of the roughness plus a tiny constant. The weight of A falls to almost nothing, then the weight of B, and the value comes almost wholly from C.' },
    { at: move2.when(CHANGE_2, -1), text: 'With the change inside bar 3 every curve contains it and all three are rough. The blend lands between the two tempos.' },
    { at: move2.when(CHANGE_2, 0), text: 'Once the change has crossed the barline, A is the only curve that lies wholly on one side of it, and A has nearly all the weight. The weights return to the ticks as the change leaves bar 5.' },
  ],
  draw(p, compact) {
    const L = layout(compact, compact ? 86 : 132);
    const shift = move2.shift(p);
    const played = eased.later(shift);
    const five = stencil(played.bar);
    const d = {};
    weno5(...five, d);
    let s = open(L, weno.label) + frame(L);
    s += truth(L, played, CHANGE_2 + shift, 'ln-soft');
    s += bars(L, played.bar);
    const styles = ['ln-dash', 'ln', 'ln-dot'];
    const names = ['A', 'B', 'C'];
    for (let k = 0; k < 3; k++) {
      const q = fit(five.slice(k, k + 3), -3 + k);
      const o = 0.25 + 0.75 * Math.sqrt(d.weights[k]);
      s += curve(L, q, -3 + k, k, styles[k], o);
      s += curve(L, q, -1, 0, 'ln-wide', 0.35 + 0.65 * Math.sqrt(d.weights[k])); // the part inside bar 3
      s += circle(L.X(0), L.Y(d.candidates[k]), 3, 'dot', o);
      s += text(L.X(-3 + k + 0.5), L.top + 22, names[k], 't t-b', 'middle', Math.max(o, 0.45));
      s += line(L.X(-3 + k) + 6, L.top + 27 + 5 * k, L.X(k) - 6, L.top + 27 + 5 * k, styles[k], Math.max(o, 0.45));
    }
    s += circle(L.X(0), L.Y(d.value), 4.5, 'dot-hl');
    s += text(L.X(0) + 9, L.Y(d.value) + (d.value > 2.5 ? 17 : -9), `${fixed(d.value)} s`, 't');
    // the sliders
    const x0 = L.right + (compact ? 22 : 38);
    const gap = compact ? 24 : 32;
    const top = L.top + 30;
    const bottom = L.bottom - 8;
    const yw = (w) => bottom - w * (bottom - top);
    s += text(x0 + gap, L.top + 3, 'weight', 't t-m', 'middle');
    for (let k = 0; k < 3; k++) {
      const x = x0 + k * gap;
      s += line(x, top, x, bottom, 'ln-soft');
      s += line(x - 7, yw(WENO_IDEAL[k]), x + 7, yw(WENO_IDEAL[k]), 'ln-thin');
      s += rect(x - 8, yw(d.weights[k]) - 4, 16, 8, 'sheet-hl');
      s += text(x, bottom + 15, names[k], 't t-b', 'middle');
      s += text(x, top - 9, compact ? fixed(d.weights[k]).replace(/^0/, '') : fixed(d.weights[k]), 't', 'middle');
    }
    return s + '</svg>';
  },
};

// ---------------------------------------------------------- 3 and 4. tops

// The opening and its change of tempo, then a narrow slowing about two bars
// wide and a broad one about five bars wide. The broad one reaches the
// barline first.
const CHANGE_3 = -15.5;
const NARROW = -9.5;
const BROAD = -3.5;
const turned = phrase([
  { kind: 'base', size: 2.9 },
  { kind: 'jump', size: -0.9, at: CHANGE_3 },
  { kind: 'hump', size: 0.62, at: NARROW, width: 1.2 },
  { kind: 'hump', size: 0.6, at: BROAD, width: 3.4 },
]);
const move3 = slide(19.5, 0.08, 0.97);

const mp = {
  label: 'MP5: the five-bar estimate at the barline and the interval it is clipped to',
  screens: 6,
  still: move3.when(BROAD, -0.2),
  steps: [
    { at: 0, text: 'MP5 keeps the five-bar estimate, the open circle, and adds one comparison. From the same five bars it computes an interval of allowed values, the blue band. The estimate is changed only if it falls outside the band.' },
    { at: move3.when(BROAD, -2.2), text: 'A slowing that recovers has a top, and at the top the correct pace is above both neighbouring bars. A band that ended at the bars would cut it off. Where the bars on both sides bend the same way, MP5 extends the band by that bend, so this top, six bars wide, passes unchanged.' },
    { at: move3.when(NARROW, -2.2), text: 'For a top two bars wide the band is narrower. Its bars bend one way at the top and the other way one bar to the side, which is the pattern a sudden change makes. As the top crosses the barline the band closes around bar 3 and the estimate is clipped by a few hundredths of a second.' },
    { at: move3.when(CHANGE_3, -2.6), text: 'At the change of tempo the band runs from one bar to the next and no further. The estimate overshoots, and MP5 replaces it with the nearest end of the band.' },
  ],
  draw(p, compact) {
    const L = layout(compact);
    const shift = move3.shift(p);
    const played = turned.later(shift);
    const five = stencil(played.bar);
    const d = {};
    mp5(...five, d);
    let s = open(L, mp.label) + frame(L);
    const x = L.X(0);
    s += rect(x - 7, L.Y(d.hi) - 1, 14, L.Y(d.lo) - L.Y(d.hi) + 2, 'hl');
    s += line(x - 7, L.Y(d.hi) - 1, x + 7, L.Y(d.hi) - 1, 'ln on-hl') + line(x - 7, L.Y(d.lo) + 1, x + 7, L.Y(d.lo) + 1, 'ln on-hl');
    s += truth(L, played, CHANGE_3 + shift, 'ln-soft');
    s += bars(L, played.bar);
    s += curve(L, fit(five, -3), -3, 2, 'ln-thin');
    s += line(x, L.top + 8, x, L.bottom, 'ln-thin');
    s += circle(x, L.Y(d.estimate), 4.5, 'dot');
    s += circle(x, L.Y(d.value), 2.4, 'dot-f');
    const range = `${fixed(d.lo)} to ${fixed(d.hi)} s`;
    const note = d.clipped
      ? compact ? `${fixed(d.estimate)} s clipped to ${fixed(d.value)} s` : `estimate ${fixed(d.estimate)} s, band ${range}: clipped to ${fixed(d.value)} s`
      : compact ? `${fixed(d.estimate)} s kept` : `estimate ${fixed(d.estimate)} s, band ${range}: kept`;
    s += text(L.right, L.top + 3, note, d.clipped ? 't t-b' : 't', 'end');
    return s + '</svg>';
  },
};

const ppm = {
  label: 'PPMX: one parabola in each bar, with the 1984 limiter dashed where it differs',
  screens: 6,
  still: move3.when(BROAD, -0.5),
  steps: [
    { at: 0, text: 'PPM draws a curve inside every bar. It first estimates the pace at each barline from the two bars on either side. A bar then has three numbers, the pace at its two ends and its own length, and exactly one parabola fits them. If a straight line between the ends would make the bar shorter than its measured length, the parabola bows upward to make up the time.' },
    { at: move3.when(BROAD, -2.2), text: 'The limiter of 1984 allows no parabola to rise above both of its ends, so it draws the bar that holds the top of a phrase flat, dashed in the small panel. PPMX compares the bend in that bar with the bends of its neighbours. If all of them bend the same way, the parabola keeps its bend up to 1.25 times the gentlest of the three bends of the bars. For this top, six bars wide, about half of the bend remains.' },
    { at: move3.when(NARROW, -2.2), text: 'Around a top two bars wide the neighbours bend the opposite way, as they do around a sudden change. PPMX keeps a quarter of the bend at most, and at some positions of the top it draws the bar flat, as the old limiter does.' },
    { at: move3.when(CHANGE_3, -2.6), text: 'At the change of tempo the bars on either side are drawn flat. The parabola in the bar that holds the change runs from one tempo towards the other and stays between them, so the curve has no swing.' },
  ],
  draw(p, compact) {
    const L = layout(compact, compact ? 104 : 150);
    const shift = move3.shift(p);
    const played = turned.later(shift);
    let s = open(L, ppm.label) + frame(L, { numbers: 0, mark: 0 });
    s += truth(L, played, CHANGE_3 + shift, 'ln-soft');
    let marked = null;
    for (let i = Math.floor(L.from); i < L.to; i++) {
      const five = [played.bar(i - 2), played.bar(i - 1), played.bar(i), played.bar(i + 1), played.bar(i + 2)];
      const d = {};
      const [l, rr] = ppmx(...five, d);
      const [cl, cr] = ppmx(...five, null, true);
      const x1 = Math.max(i, L.from);
      const x2 = Math.min(i + 1, L.to);
      if (Math.abs(cl - l) + Math.abs(cr - rr) > 0.012) s += curve(L, (x) => parabola(cl, five[2], cr, x - i), x1, x2, 'ln-dash');
      s += curve(L, (x) => parabola(l, five[2], rr, x - i), x1, x2, 'ln fit');
      if (i >= L.from) s += circle(L.X(i), L.Y(l), 1.8, 'dot-f');
      if (i + 1 <= L.to) s += circle(L.X(i + 1), L.Y(rr), 1.8, 'dot-f');
      // the bar nearest the middle that holds a top or a change
      const bend = Math.abs(d.plain[0] + d.plain[1] - 2 * five[2]);
      const whole = i >= L.from && i + 1 <= L.to;
      if (whole && d.extremum && bend > 0.004 && (!marked || Math.abs(i + 1) < Math.abs(marked.i + 1))) {
        marked = { i, mean: five[2], plain: d.plain, kept: [l, rr], old: [cl, cr], keep: d.keep };
      }
    }
    // the marked bar again, with its height stretched so the bend shows
    const x1 = L.right + (compact ? 20 : 30);
    const x2 = L.W - 8;
    const y1 = L.top + 34;
    const y2 = L.bottom - 30;
    s += text(x1, L.top + 3, compact ? 'marked bar' : 'the marked bar,', 't t-m') + text(x1, L.top + 17, compact ? 'stretched' : 'stretched upward', 't t-m');
    s += rect(x1, y1, x2 - x1, y2 - y1, 'ln-soft');
    if (marked) {
      s += rect(L.X(marked.i) + 1, L.bottom - 5, L.X(marked.i + 1) - L.X(marked.i) - 2, 5, 'hl');
      const shapes = [
        [marked.plain, 'ln-dot'],
        [marked.old, 'ln-dash'],
        [marked.kept, 'ln fit'],
      ];
      let low = marked.mean;
      let high = marked.mean;
      for (const [[l, rr]] of shapes) {
        for (let k = 0; k <= 10; k++) {
          const v = parabola(l, marked.mean, rr, k / 10);
          low = Math.min(low, v);
          high = Math.max(high, v);
        }
      }
      const pad = Math.max(0.15 * (high - low), 0.002);
      const Yb = (v) => y2 - 6 - ((v - low + pad) / (high - low + 2 * pad)) * (y2 - y1 - 12);
      for (const [[l, rr], cls] of shapes) {
        const points = [];
        for (let k = 0; k <= 20; k++) points.push([x1 + 5 + ((x2 - x1 - 10) * k) / 20, Yb(parabola(l, marked.mean, rr, k / 20))]);
        s += path(points, cls);
      }
      s += text(x1, y2 + 16, `bend kept: ${Math.round(100 * clamp(marked.keep))}%`, 't');
    }
    const key = L.bottom + 28;
    s += line(L.left + 4, key - 4, L.left + 26, key - 4, 'ln fit') + text(L.left + 31, key, 'PPMX', 't t-m');
    s += line(L.left + 76, key - 4, L.left + 98, key - 4, 'ln-dash') + text(L.left + 103, key, compact ? '1984' : 'limiter of 1984', 't t-m');
    s += line(L.left + (compact ? 142 : 204), key - 4, L.left + (compact ? 164 : 226), key - 4, 'ln-dot') + text(L.left + (compact ? 169 : 231), key, compact ? 'no limiter' : 'no limiter', 't t-m');
    return s + '</svg>';
  },
};

// ------------------------------------------------------- 5. the same phrase

const RING = 80; // bars in the ring
const COURANT = 0.4; // bars moved in one time step
const EVERY = 5; // steps between stored frames, so a frame is a whole number of bars from the last
const TRAVEL = 480; // bars
const EDGE = 20; // where the sudden change is
const TOP = 56; // where the smooth top is

const ringPhrase = phrase([
  { kind: 'base', size: 2 },
  { kind: 'jump', size: 0.9, at: EDGE },
  { kind: 'jump', size: -0.9, at: EDGE + 18 },
  { kind: 'hump', size: 0.9, at: TOP + 0.5, width: 2 },
]);
const ringStart = Float64Array.from({ length: RING }, (_, i) => ringPhrase.clock(i + 1) - ringPhrase.clock(i));
const ORDER = ['weno5', 'ppmx', 'mp5'];
const NAMES = { weno5: 'WENO5', ppmx: 'PPMX', mp5: 'MP5' };
const STYLES = { weno5: 'ln-dash', ppmx: 'ln-dot', mp5: 'ln' };

let film = null;
function frames() {
  if (film) return film;
  film = {};
  for (const name of ORDER) {
    let v = ringStart;
    const list = [v];
    for (let n = 1; n <= TRAVEL / COURANT; n++) {
      v = step(v, SCHEMES[name], COURANT);
      if (n % EVERY === 0) list.push(v);
    }
    film[name] = list;
  }
  return film;
}

const race = {
  label: 'A sudden change and a smooth top after travelling around a ring of bars, for WENO5, PPMX and MP5',
  screens: 5,
  still: 0.7,
  steps: [
    { at: 0, text: 'Now each scheme carries the same phrase around a ring of 80 bars. Both panels move with the phrase, so an exact scheme would leave the lines on the grey steps at every distance. On the left is a sudden change of tempo. On the right is a slowing that is three and a half bars wide at half its height.' },
    { at: 0.1, text: 'The sudden change spreads over a few bars in the first lap, and after that it widens slowly. With all three schemes the pace stays within the range between the two tempos.' },
    { at: 0.4, text: 'The three differ most at the smooth top. It loses height on every lap, and it loses the most with WENO5.' },
    { at: 0.8, text: 'After six laps, 480 bars of travel, the change is spread over 8 bars with WENO5, 7 with PPMX and 6 with MP5. The top has 50 percent of its height left with WENO5, 56 with PPMX and 64 with MP5.' },
  ],
  draw(p, compact) {
    const W = compact ? 400 : 640;
    const H = compact ? 446 : 330;
    const all = frames();
    const index = Math.round(clamp((p - 0.05) / 0.87) * (all.weno5.length - 1));
    const moved = index * EVERY * COURANT; // bars travelled, a whole number
    const span = 9; // bars shown on each side of the feature
    const panels = compact
      ? [{ x1: 34, x2: W - 8, y1: 20, y2: 150, mid: EDGE }, { x1: 34, x2: W - 8, y1: 250, y2: 380, mid: TOP + 0.5 }]
      : [{ x1: 38, x2: 306, y1: 20, y2: 250, mid: EDGE }, { x1: 362, x2: W - 8, y1: 20, y2: 250, mid: TOP + 0.5 }];
    let s = `<svg class="fig__svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${race.label}">`;
    const cell = (v, j) => v[(((j + moved) % RING) + RING) % RING]; // bar j of the frame that moves with the phrase
    panels.forEach((P, k) => {
      const X = (x) => P.x1 + ((x - (P.mid - span)) / (2 * span)) * (P.x2 - P.x1);
      const Y = (v) => P.y2 - ((v - 1.85) / 1.2) * (P.y2 - P.y1);
      const first = Math.ceil(P.mid - span - 0.5);
      const last = Math.floor(P.mid + span - 0.5);
      s += line(P.x1, P.y1, P.x1, P.y2, 'ln-thin') + line(P.x1, P.y2, P.x2, P.y2, 'ln-thin');
      for (const v of [2, 2.9]) s += line(P.x1 - 4, Y(v), P.x1, Y(v), 'ln-thin') + text(P.x1 - 6, Y(v) + 4, `${v}`, 't t-m', 'end');
      const steps = [];
      for (let j = first; j <= last; j++) steps.push([X(j), Y(ringStart[j])], [X(j + 1), Y(ringStart[j])]);
      s += path(steps, 'ln-soft bar');
      for (const name of ORDER) {
        const points = [];
        for (let j = first; j <= last; j++) points.push([X(j + 0.5), Y(cell(all[name][index], j))]);
        s += path(points, STYLES[name]);
      }
      s += text(P.x1 + 6, P.y1 - 6, k === 0 ? 'a sudden change' : 'a smooth top', 't t-b');
      // the numbers that compare the three
      ORDER.forEach((name, n) => {
        const v = all[name][index];
        let value;
        if (k === 0) {
          let count = 0;
          for (let j = EDGE - 12; j < EDGE + 9; j++) {
            const f = (cell(v, j) - 2) / 0.9;
            if (f > 0.05 && f < 0.95) count += 1;
          }
          value = `${count} bars`;
        } else {
          let top = -Infinity;
          let top0 = -Infinity;
          for (let j = TOP - 8; j <= TOP + 8; j++) {
            top = Math.max(top, cell(v, j));
            top0 = Math.max(top0, ringStart[j]);
          }
          value = `${Math.round((100 * (top - 2)) / (top0 - 2))}%`;
        }
        const y = P.y2 + 22 + 15 * n;
        s += line(P.x1 + 4, y - 4, P.x1 + 34, y - 4, STYLES[name]);
        s += text(P.x1 + 42, y, NAMES[name], 't');
        s += text(P.x1 + 96, y, k === 0 ? `spread over ${value}` : `${value} of the height`, 't t-m');
      });
    });
    s += text(W - 8, 12, `${Math.round(moved)} bars travelled, ${fixed(moved / RING, 1)} laps`, 't', 'end');
    return s + '</svg>';
  },
};

export const scenes = { estimate, weno, mp, ppm, race };
