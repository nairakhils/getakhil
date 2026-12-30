// Three ways to find the value at the edge of a cell from five cell averages:
// WENO5, PPM with the limiter of Colella and Sekora (PPMX), and MP5.
//
// Every function takes the averages a, b, c, d, e of five neighbouring cells
// and gives the value at the right edge of the middle cell, c. Passing the
// cells in the opposite order gives the value at its left edge. A function
// that is given a `detail` object also writes its intermediate numbers there,
// which is what the drawings on the page show.
//
// The page runs these functions in the browser, and checks/recon.check.mjs
// runs them in Node against the saved results of the Euler solver.

const { abs, min, max, sign } = Math;

const minmod2 = (p, q) => 0.5 * (sign(p) + sign(q)) * min(abs(p), abs(q));
const minmod4 = (p, q, r, s) =>
  0.125 * (sign(p) + sign(q)) * abs((sign(p) + sign(r)) * (sign(p) + sign(s))) * min(abs(p), abs(q), abs(r), abs(s));

/** The fifth-order value: the edge value of the quartic that has these five averages. */
export const fifth = (a, b, c, d, e) => (2 * a - 13 * b + 47 * c + 27 * d - 3 * e) / 60;

/** The fourth-order value at the edge between cells b and c, from two cells on each side. */
export const fourth = (a, b, c, d) => (7 * (b + c) - (a + d)) / 12;

// ------------------------------------------------------------------ WENO5

export const WENO_IDEAL = [0.1, 0.6, 0.3];

/** WENO5 of Jiang and Shu (1996). */
export function weno5(a, b, c, d, e, detail) {
  const p0 = (2 * a - 7 * b + 11 * c) / 6;
  const p1 = (-b + 5 * c + 2 * d) / 6;
  const p2 = (2 * c + 5 * d - e) / 6;
  const b0 = (13 / 12) * (a - 2 * b + c) ** 2 + 0.25 * (a - 4 * b + 3 * c) ** 2;
  const b1 = (13 / 12) * (b - 2 * c + d) ** 2 + 0.25 * (b - d) ** 2;
  const b2 = (13 / 12) * (c - 2 * d + e) ** 2 + 0.25 * (3 * c - 4 * d + e) ** 2;
  const a0 = 0.1 / (1e-6 + b0) ** 2;
  const a1 = 0.6 / (1e-6 + b1) ** 2;
  const a2 = 0.3 / (1e-6 + b2) ** 2;
  const sum = a0 + a1 + a2;
  const value = (a0 * p0 + a1 * p1 + a2 * p2) / sum;
  if (detail) {
    detail.candidates = [p0, p1, p2];
    detail.roughness = [b0, b1, b2];
    detail.weights = [a0 / sum, a1 / sum, a2 / sum];
    detail.value = value;
  }
  return value;
}

// -------------------------------------------------------------------- MP5

/**
 * MP5 of Suresh and Huynh (1997). `alpha` sets how far the upper limit `ul`
 * lies beyond cell c, as a multiple of the step from b to c. They use 4.
 *
 * The allowed interval is the overlap of two ranges. One spans c, d and the
 * median value `md`. The other spans c, the upper limit `ul` and the
 * large-curvature value `lc`. The curvature terms `d4` are zero unless the
 * second differences of neighbouring cells have the same sign and the larger
 * is less than four times the smaller. With both at zero the overlap is the
 * range from c to `mp`. `stretch: false` sets both to zero and changes
 * nothing else.
 *
 * The published scheme returns the estimate without building the interval
 * when (vor - c)(vor - vmp) is at most `tolerance`, which they set to 1e-10.
 * With a tolerance of zero that is the same as clipping to the overlap,
 * because the range from c to `mp` lies inside it. With 1e-10 an estimate
 * may pass while it lies outside the overlap by up to about 1e-5.
 */
export function mp5(a, b, c, d, e, detail, alpha = 4, { stretch = true, tolerance = 1e-10 } = {}) {
  const vor = fifth(a, b, c, d, e);
  const vmp = c + minmod2(d - c, alpha * (c - b));
  const dm = a - 2 * b + c;
  const d0 = b - 2 * c + d;
  const dp = c - 2 * d + e;
  const d4p = stretch ? minmod4(4 * d0 - dp, 4 * dp - d0, d0, dp) : 0;
  const d4m = stretch ? minmod4(4 * d0 - dm, 4 * dm - d0, d0, dm) : 0;
  const vul = c + alpha * (c - b);
  const vmd = 0.5 * (c + d) - 0.5 * d4p;
  const vlc = c + 0.5 * (c - b) + (4 / 3) * d4m;
  const vmin = max(min(c, d, vmd), min(c, vul, vlc));
  const vmax = min(max(c, d, vmd), max(c, vul, vlc));
  const passes = (vor - c) * (vor - vmp) <= tolerance;
  const value = passes ? vor : vor + minmod2(vmin - vor, vmax - vor);
  if (detail) {
    detail.estimate = vor;
    detail.lo = vmin;
    detail.hi = vmax;
    detail.mp = vmp;
    detail.ul = vul;
    detail.md = vmd;
    detail.lc = vlc;
    detail.bends = [dm, d0, dp];
    detail.agreed = [d4m, d4p];
    detail.near = [min(c, d, vmd), max(c, d, vmd)];
    detail.far = [min(c, vul, vlc), max(c, vul, vlc)];
    detail.passes = passes;
    detail.clipped = value !== vor;
    detail.value = value;
  }
  return value;
}

/** MP5 with both of its curvature terms set to zero and nothing else changed. */
export const mp5Plain = (a, b, c, d, e, alpha = 4) => mp5(a, b, c, d, e, null, alpha, { stretch: false });

// ------------------------------------------------------------------- PPMX

// A second difference kept only where its three estimates have one sign, and
// then no larger than 1.25 times the smallest of the neighbours' estimates.
function limitedBend(c, l, r, smallest) {
  if ((c > 0 && l > 0 && r > 0) || (c < 0 && l < 0 && r < 0)) return sign(c) * min(1.25 * smallest, abs(c));
  return 0;
}

/** The limited edge value between cells b and c (Colella and Sekora 2008). */
export function ppmEdge(a, b, c, d) {
  const f = fourth(a, b, c, d);
  if ((b - f) * (c - f) <= 0) return f;
  const d2c = 3 * (b + c - 2 * f);
  const d2l = a + c - 2 * b;
  const d2r = b + d - 2 * c;
  return 0.5 * (b + c) - limitedBend(d2c, d2l, d2r, min(abs(d2l), abs(d2r))) / 6;
}

/**
 * PPM with the extremum-preserving limiter of Colella and Sekora (2008) and
 * the constant 1.25 of McCorquodale and Colella (2011). Gives the values at
 * the left and right edges of cell c. With `classic` it uses the limiter of
 * Colella and Woodward (1984) in the cell instead, which flattens every
 * extremum.
 */
export function ppmx(a, b, c, d, e, detail, classic = false) {
  const l0 = classic ? clampBetween(fourth(a, b, c, d), b, c) : ppmEdge(a, b, c, d);
  const r0 = classic ? clampBetween(fourth(b, c, d, e), c, d) : ppmEdge(b, c, d, e);
  const extremum = (r0 - c) * (c - l0) <= 0 || (b - c) * (c - d) <= 0;
  let l = l0;
  let r = r0;
  let keep = 1;
  if (classic) {
    if ((r0 - c) * (c - l0) <= 0) {
      l = c;
      r = c;
      keep = 0;
    } else {
      if (abs(r0 - c) >= 2 * abs(l0 - c)) r = c - 2 * (l0 - c);
      if (abs(l0 - c) >= 2 * abs(r0 - c)) l = c - 2 * (r0 - c);
    }
  } else if (extremum) {
    const d2 = 6 * (l0 + r0 - 2 * c);
    const d2c = b + d - 2 * c;
    const d2l = a + c - 2 * b;
    const d2r = c + e - 2 * d;
    const smallest = min(abs(d2l), abs(d2r), abs(d2c));
    const agree = (d2 > 0 && d2c > 0 && d2l > 0 && d2r > 0) || (d2 < 0 && d2c < 0 && d2l < 0 && d2r < 0);
    const kept = agree ? sign(d2) * min(1.25 * smallest, abs(d2)) : 0;
    keep = abs(d2) > 1e-12 * max(abs(b), abs(c), abs(d)) ? kept / d2 : 0;
    l = c + (l0 - c) * keep;
    r = c + (r0 - c) * keep;
  } else {
    if (abs(r0 - c) >= 2 * abs(l0 - c)) r = c - 2 * (l0 - c);
    if (abs(l0 - c) >= 2 * abs(r0 - c)) l = c - 2 * (r0 - c);
  }
  if (detail) {
    detail.plain = [fourth(a, b, c, d), fourth(b, c, d, e)];
    detail.edges = [l0, r0];
    detail.extremum = extremum;
    detail.keep = keep;
    detail.left = l;
    detail.right = r;
  }
  return [l, r];
}

const clampBetween = (v, p, q) => min(max(v, min(p, q)), max(p, q));

/** The parabola in a cell with average c and edge values l and r, at t from 0 to 1 across the cell. */
export const parabola = (l, c, r, t) => l + t * (r - l + 6 * (c - 0.5 * (l + r)) * (1 - t));

// --------------------------------------------------------------- the three

/** Each scheme as a function of five averages that gives the right edge of the middle cell. */
export const SCHEMES = {
  weno5: (a, b, c, d, e) => weno5(a, b, c, d, e),
  ppmx: (a, b, c, d, e) => ppmx(a, b, c, d, e)[1],
  mp5: (a, b, c, d, e) => mp5(a, b, c, d, e),
  fifth,
  first: (a, b, c) => c,
};

/**
 * One time step for the averages `v` of a ring of cells whose contents move
 * to the right by `c` cells, with the third-order Runge-Kutta method of Shu
 * and Osher. Returns a new array.
 */
export function step(v, edge, c) {
  const n = v.length;
  const at = (w, i) => w[((i % n) + n) % n];
  const flux = new Float64Array(n);
  const stage = (w, mix, out) => {
    for (let i = 0; i < n; i++) flux[i] = edge(at(w, i - 2), at(w, i - 1), w[i], at(w, i + 1), at(w, i + 2));
    for (let i = 0; i < n; i++) out[i] = mix * v[i] + (1 - mix) * (w[i] - c * (flux[i] - at(flux, i - 1)));
  };
  const u1 = new Float64Array(n);
  const u2 = new Float64Array(n);
  const next = new Float64Array(n);
  stage(v, 0, u1);
  stage(u1, 0.75, u2);
  stage(u2, 1 / 3, next);
  return next;
}

/** `steps` time steps of `c` cells each. */
export function advect(u, edge, c, steps) {
  let v = Float64Array.from(u);
  for (let s = 0; s < steps; s++) v = step(v, edge, c);
  return v;
}
