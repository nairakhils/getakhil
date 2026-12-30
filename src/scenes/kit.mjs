// Pieces shared by the moving drawings in this folder: small functions that
// write SVG, a profile built from simple parts with its exact running total,
// and the fit of a polynomial to cell averages.

// ------------------------------------------------------------ SVG pieces

export const r = (v) => String(+v.toFixed(2));
const attr = (o) => (o == null || o >= 0.995 ? '' : ` opacity="${r(Math.max(o, 0))}"`);
export const line = (x1, y1, x2, y2, cls = 'ln', o) =>
  `<line class="${cls}" x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}"${attr(o)}/>`;
export const rect = (x, y, w, h, cls = 'ln', o) =>
  `<rect class="${cls}" x="${r(x)}" y="${r(y)}" width="${r(Math.max(w, 0))}" height="${r(Math.max(h, 0))}"${attr(o)}/>`;
export const circle = (x, y, radius, cls, o) => `<circle class="${cls}" cx="${r(x)}" cy="${r(y)}" r="${radius}"${attr(o)}/>`;
export const path = (points, cls = 'ln', o) =>
  `<path class="${cls}" d="${points.map(([x, y], i) => `${i ? 'L' : 'M'}${r(x)},${r(y)}`).join(' ')}"${attr(o)}/>`;
export const text = (x, y, s, cls = 't', anchor = 'start', o) =>
  `<text class="${cls}" x="${r(x)}" y="${r(y)}" text-anchor="${anchor}"${attr(o)}>${s}</text>`;
export const group = (body, o) => (o <= 0.005 ? '' : `<g${attr(o)}>${body}</g>`);

export const clamp = (v, lo = 0, hi = 1) => Math.min(Math.max(v, lo), hi);
/** 0 before `from`, 1 after `to`, and a smooth rise between. */
export const ramp = (p, from, to) => {
  const t = clamp((p - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const fixed = (v, digits = 2) => v.toFixed(digits);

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
  const later = (shift) => {
    const moved = (x) => pace(x - shift);
    const average = (i) => clock(i + 1 - shift) - clock(i - shift);
    return { pace: moved, bar: average, value: moved, average, total: (x) => clock(x - shift) };
  };
  // `value` and `total` are the same two functions under names that fit any profile.
  return { pace, clock, later, value: pace, total: clock };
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

// A scene slides its phrase to the right by up to `bars` bars while p goes
// from `from` to `to`. `when(x0, x)` is the p at which the point of the
// phrase that starts at x0 reaches x, which is where a step of the text
// belongs.
export function slide(bars, from, to) {
  const shift = (p) => bars * clamp((p - from) / (to - from));
  const when = (x0, x) => from + ((to - from) * (x - x0)) / bars;
  return { shift, when };
}

