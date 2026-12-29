// Checks behind the numbers quoted on the home page and in the post
// "The figure on the front page". Run with `npm run check:physics`
// (Node 23.6 or newer, which runs TypeScript directly). Takes about a minute.
//
// A  the equations of motion and the change of frame, against a second integrator
// B  the orbit-averaged potential of the binary
// C  the turn of the ellipse per lap, against the leading-order formula
// D  the ranges of the plates: distances, eccentricities, laps, turn per lap
// E  bodies that start closer in do not converge as the time step shrinks
// J  the post marks: r = p / (1 + e cos(kappa theta)) under an added inverse-cube force

import { integrate, makePlate, STEP, R_FAR } from '../src/lib/threebody.ts';
const TAU = 2 * Math.PI;
const deg = (x: number) => (x * 180) / Math.PI;

// ---------- A. equations of motion and frame change, against an independent fixed-frame integrator
function inertial(mu: number, x: number, y: number, vx: number, vy: number, T: number, dt: number) {
  const m1 = 1 - mu, m2 = mu; let t = 0;
  const acc = (px: number, py: number, tt: number) => {
    const c = Math.cos(tt), s = Math.sin(tt);
    const d1x = px + mu * c, d1y = py + mu * s, d2x = px - (1 - mu) * c, d2y = py - (1 - mu) * s;
    const r1 = Math.hypot(d1x, d1y), r2 = Math.hypot(d2x, d2y);
    return [-m1 * d1x / r1 ** 3 - m2 * d2x / r2 ** 3, -m1 * d1y / r1 ** 3 - m2 * d2y / r2 ** 3];
  };
  const n = Math.round(T / dt); dt = T / n;
  for (let i = 0; i < n; i++) {
    const [a1x, a1y] = acc(x, y, t);
    const [a2x, a2y] = acc(x + 0.5 * dt * vx, y + 0.5 * dt * vy, t + 0.5 * dt);
    const v2x = vx + 0.5 * dt * a1x, v2y = vy + 0.5 * dt * a1y;
    const [a3x, a3y] = acc(x + 0.5 * dt * v2x, y + 0.5 * dt * v2y, t + 0.5 * dt);
    const v3x = vx + 0.5 * dt * a2x, v3y = vy + 0.5 * dt * a2y;
    const [a4x, a4y] = acc(x + dt * v3x, y + dt * v3y, t + dt);
    const v4x = vx + dt * a3x, v4y = vy + dt * a3y;
    x += (dt / 6) * (vx + 2 * v2x + 2 * v3x + v4x); y += (dt / 6) * (vy + 2 * v2y + 2 * v3y + v4y);
    vx += (dt / 6) * (a1x + 2 * a2x + 2 * a3x + a4x); vy += (dt / 6) * (a1y + 2 * a2y + 2 * a3y + a4y);
    t += dt;
  }
  return [x, y];
}
console.log('A. site integrator (rotating frame, turned to the fixed frame) vs an independent fixed-frame integrator');
for (const [q, near, e, sense] of [[1, 3.0, 0.4, 1], [0.3, 3.3, 0.25, 1], [0.6, 3.0, 0.45, -1]] as number[][]) {
  const mu = q / (1 + q); const a = near / (1 - e); const w = (sense * Math.sqrt((1 + e) / near)) / near - 1; const T = TAU * a ** 1.5 * 10;
  const P = integrate(mu, near, 0, 0, near * w, T, 60, true, 0.01, 0.005);
  const [X, Y] = inertial(mu, near, 0, 0, sense * Math.sqrt((1 + e) / near), T, 0.002);
  console.log(`   q=${q} near=${near} e=${e} sense=${sense}: end points differ by ${Math.hypot(P.xy[P.xy.length - 2] - X, P.xy[P.xy.length - 1] - Y).toExponential(1)} separations after 10 laps`);
}

// ---------- B. orbit-averaged potential in the plane, against -1/r - eta/(4 r^3)
console.log('B. orbit-averaged potential of the binary in its plane');
for (const q of [1, 0.2]) for (const r of [3, 5, 10, 20]) {
  const mu = q / (1 + q), eta = mu * (1 - mu); let s = 0; const N = 20000;
  for (let k = 0; k < N; k++) { const ph = (k / N) * TAU; s += -(1 - mu) / Math.hypot(r + mu * Math.cos(ph), mu * Math.sin(ph)) - mu / Math.hypot(r - (1 - mu) * Math.cos(ph), -(1 - mu) * Math.sin(ph)); }
  const avg = s / N; console.log(`   q=${q} r=${r}: (average + 1/r) / (-eta / 4r^3) = ${((avg + 1 / r) / (-eta / (4 * r ** 3))).toFixed(4)}`);
}

// ---------- C. turn of the ellipse per lap, with the closest point found by interpolation
function turn(xy: Float32Array) {
  const n = xy.length / 2; const r2 = (i: number) => xy[2 * i] ** 2 + xy[2 * i + 1] ** 2; const ang: number[] = []; let rmin = Infinity, rmax = 0;
  for (let i = 0; i < n; i++) { const d = Math.sqrt(r2(i)); rmin = Math.min(rmin, d); rmax = Math.max(rmax, d); }
  for (let i = 3; i < n - 3; i++) if (r2(i) < r2(i - 1) && r2(i) <= r2(i + 1) && r2(i) < r2(i - 3) && r2(i) < r2(i + 3)) {
    const f0 = r2(i - 1), f1 = r2(i), f2 = r2(i + 1); const off = 0.5 * (f0 - f2) / (f0 - 2 * f1 + f2);
    const j = off >= 0 ? i : i - 1, fr = off >= 0 ? off : 1 + off;
    ang.push(Math.atan2(xy[2 * j + 1] + fr * (xy[2 * j + 3] - xy[2 * j + 1]), xy[2 * j] + fr * (xy[2 * j + 2] - xy[2 * j])));
  }
  let tot = 0; for (let k = 1; k < ang.length; k++) { let d = ang[k] - ang[k - 1]; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; tot += d; }
  return { per: tot / (ang.length - 1), laps: ang.length - 1, rmin, rmax };
}
console.log('C. turn per lap against (3 pi / 2) eta (a / p)^2, moving outward');
for (const [q, near, e, sense] of [[1, 3, 0.3, 1], [1, 5, 0.3, 1], [1, 8, 0.3, 1], [1, 14, 0.3, 1], [1, 8, 0.3, -1], [0.2, 8, 0.3, 1]] as number[][]) {
  const mu = q / (1 + q); const a = near / (1 - e); const w = (sense * Math.sqrt((1 + e) / near)) / near - 1;
  const P = integrate(mu, near, 0, 0, near * w, TAU * a ** 1.5 * 30.5, 200, true, 0.01, 0.01); const m = turn(P.xy);
  const p = near * (1 + e); const f = sense * 1.5 * Math.PI * mu * (1 - mu) / (p * p);
  console.log(`   q=${q} near=${near} sense=${sense}: measured ${deg(m.per).toFixed(4)} deg/lap, formula ${deg(f).toFixed(4)}, ratio ${(m.per / f).toFixed(3)}`);
}

// ---------- D, F, I. the plates: closest and farthest distance, laps, turn per lap
let fanLo = 999, fanHi = 0;
let ratLo = 9, ratHi = 0, tLo = 9, tHi = 0, lapLo = 999, lapHi = 0, minOverNear = 9, maxR = 0, eLo = 9, eHi = 0, nLo = 9, nHi = 0, bodies = 0, two = 0, retro = 0, second = 0, drift = 0, fLo = 9, fHi = 0, qLo = 9, qHi = 0;
const NP = 600;
for (let seed = 1000; seed < 1000 + NP; seed++) {
  const pl = makePlate(seed); if (pl.paths.length === 2) two++; qLo = Math.min(qLo, pl.q); qHi = Math.max(qHi, pl.q);
  pl.paths.forEach((p, i) => {
    bodies++; const m = turn(p.xy); const pp = p.near * (1 + p.e); const f = 1.5 * Math.PI * pl.mu * (1 - pl.mu) / (pp * pp);
    const rat = (p.sense * m.per) / f; ratLo = Math.min(ratLo, rat); ratHi = Math.max(ratHi, rat);
    tLo = Math.min(tLo, deg(Math.abs(m.per))); tHi = Math.max(tHi, deg(Math.abs(m.per))); fLo = Math.min(fLo, deg(f)); fHi = Math.max(fHi, deg(f));
    fanLo = Math.min(fanLo, deg(Math.abs(m.per)) * m.laps); fanHi = Math.max(fanHi, deg(Math.abs(m.per)) * m.laps);
    lapLo = Math.min(lapLo, m.laps); lapHi = Math.max(lapHi, m.laps); minOverNear = Math.min(minOverNear, m.rmin / p.near); maxR = Math.max(maxR, m.rmax);
    eLo = Math.min(eLo, p.e); eHi = Math.max(eHi, p.e); nLo = Math.min(nLo, p.near); nHi = Math.max(nHi, p.near); drift = Math.max(drift, p.drift);
    if (i === 1) { second++; if (p.sense < 0) retro++; } else if (p.sense < 0) console.log('first body retrograde?!', seed);
  });
}
console.log(`D. ${NP} plates, ${bodies} bodies: mass ratio ${qLo} to ${qHi}; two bodies in ${(100 * two / NP).toFixed(0)}%; second body retrograde in ${(100 * retro / second).toFixed(0)}%`);
console.log(`   start distance ${nLo.toFixed(2)} to ${nHi.toFixed(2)}; eccentricity ${eLo.toFixed(3)} to ${eHi.toFixed(3)}; closest distance reached / start distance >= ${minOverNear.toFixed(4)}; farthest ${maxR.toFixed(3)} (limit ${R_FAR})`);
console.log(`   total turn of the ellipse over a run ${fanLo.toFixed(0)} to ${fanHi.toFixed(0)} deg`);
console.log(`   laps completed ${lapLo} to ${lapHi}; turn per lap measured ${tLo.toFixed(2)} to ${tHi.toFixed(2)} deg, formula ${fLo.toFixed(2)} to ${fHi.toFixed(2)} deg; measured / formula ${ratLo.toFixed(3)} to ${ratHi.toFixed(3)}; Jacobi drift <= ${drift.toExponential(1)} at step ${STEP}`);

// ---------- E. chaos closer in: same start, four step sizes
console.log('E. end point after 30 laps at steps 0.02, 0.01, 0.005, 0.0025 (distance from the finest)');
for (const [q, near, e] of [[1, 2.3, 0.5], [0.5, 2.3, 0.5], [0.2, 2.3, 0.5], [1, 3.0, 0.45], [0.2, 3.0, 0.45]] as number[][]) {
  const mu = q / (1 + q); const a = near / (1 - e); const w = Math.sqrt((1 + e) / near) / near - 1; const T = TAU * a ** 1.5 * 30;
  const ends = [0.02, 0.01, 0.005, 0.0025].map((eta) => { const P = integrate(mu, near, 0, 0, near * w, T, 500, true, 0.01, eta); return [P.xy[P.xy.length - 2], P.xy[P.xy.length - 1]]; });
  console.log(`   q=${q} near=${near} e=${e}: ` + ends.slice(0, 3).map((p) => Math.hypot(p[0] - ends[3][0], p[1] - ends[3][1]).toExponential(1)).join(', '));
}

// ---------- J. the post marks: r = p / (1 + e cos(kappa theta)) under an inverse-square plus inverse-cube force
{ const kappa = 5 / 4, e = 0.5, h = 1; const C = h * h * (1 - kappa * kappa); // attractive if C > 0
  const pOrb = (h * h * kappa * kappa); let r = pOrb / (1 + e), th = 0, vr = 0; const dt = 1e-5; let worst = 0;
  const f = (rr: number) => -1 / (rr * rr) - C / (rr * rr * rr) + (h * h) / (rr * rr * rr);
  for (let i = 0; i < 3_000_000; i++) { const k1 = f(r); const rm = r + 0.5 * dt * vr + 0.125 * dt * dt * k1; const k2 = f(rm); const r1 = r + dt * vr + 0.5 * dt * dt * k2;
    th += dt * h / (rm * rm); vr += dt * k2; r = r1; if (i % 1000 === 0) worst = Math.max(worst, Math.abs(r - pOrb / (1 + e * Math.cos(kappa * th))) / r); }
  console.log(`J. kappa = 5/4 needs an inverse-cube force of strength C = h^2 (1 - kappa^2) = ${C} (negative: repulsive). Orbit follows p / (1 + e cos(kappa theta)) to ${worst.toExponential(1)} over ${(th / TAU).toFixed(1)} turns`); }
