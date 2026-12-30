// Checks the three reconstructions in src/lib/recon.mjs, which the page runs
// in the browser, against the saved results of the Euler solver.
//
//   node checks/recon.check.mjs        (or: npm run check:recon)
//
// The solver's test carries a sine wave of density at a uniform speed above
// the speed of sound. Its flux is then the upwind flux, and the density obeys
// the advection equation that `step` solves here, so the two programs should
// agree to rounding error.

import { readFileSync } from 'node:fs';
import { SCHEMES, step } from '../src/lib/recon.mjs';

const saved = JSON.parse(readFileSync(new URL('recon.results.json', import.meta.url), 'utf8'));
const { amp, gamma, pressure } = saved.wave.setup;

// Exact averages of 1 + amp sin(2 pi k x) on n cells of the unit interval.
function wave(n, k) {
  const w = 2 * Math.PI * k;
  return Float64Array.from({ length: n }, (_, i) => 1 + (amp * (Math.cos((w * i) / n) - Math.cos((w * (i + 1)) / n))) / (w / n));
}

// The solver's time step: a fraction `cfl` of the fastest signal crossing a cell.
function run(scheme, n, k, cfl, tEnd) {
  let v = wave(n, k);
  let t = 0;
  let steps = 0;
  while (t < tEnd) {
    let fastest = 0;
    for (const rho of v) fastest = Math.max(fastest, 1 + Math.sqrt((gamma * pressure) / rho));
    const dt = Math.min(cfl / (fastest * n), tEnd - t);
    v = step(v, SCHEMES[scheme], dt * n);
    t += dt;
    steps += 1;
  }
  return { v, steps };
}

let worst = 0;
let failed = false;
// The solver carries momentum and energy too, and it rounds differently. So
// an error of 1e-10 in the density is itself known to about 1e-13, and where
// a limiter is busy on every wave (8 cells per wavelength) a different last
// digit can change a branch, which leaves a difference near the fifth digit.
const report = (label, mine, theirs, tolerance = 1e-6) => {
  const gap = Math.abs(mine - theirs);
  const ok = gap < tolerance * Math.abs(theirs) + 2e-13;
  if (Math.abs(theirs) > 1e-8) worst = Math.max(worst, gap / Math.abs(theirs));
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(34)} ${mine.toExponential(6)}  solver ${theirs.toExponential(6)}`);
};

for (const scheme of ['weno5', 'ppmx', 'mp5']) {
  for (const row of saved.wave.convergence[scheme]) {
    const start = wave(row.n, 1);
    const { v, steps } = run(scheme, row.n, 1, row.cfl, 1);
    let l1 = 0;
    for (let i = 0; i < row.n; i++) l1 += Math.abs(v[i] - start[i]) / row.n;
    report(`${scheme} error on ${row.n} cells`, l1, row.l1);
    if (steps !== row.steps) {
      failed = true;
      console.log(`FAIL ${scheme} on ${row.n} cells took ${steps} steps, solver ${row.steps}`);
    }
  }
  for (const row of saved.wave.response[scheme]) {
    if (row.cells_per_wave < 8 || row.n !== 480) continue;
    const k = Math.round(row.n / row.cells_per_wave);
    const { v } = run(scheme, row.n, k, saved.wave.setup.response_cfl, 1);
    let re = 0, im = 0, re0 = 0, im0 = 0;
    const start = wave(row.n, k);
    for (let i = 0; i < row.n; i++) {
      const phase = (2 * Math.PI * k * i) / row.n;
      re += v[i] * Math.cos(phase); im -= v[i] * Math.sin(phase);
      re0 += start[i] * Math.cos(phase); im0 -= start[i] * Math.sin(phase);
    }
    report(`${scheme} amplitude at ${row.cells_per_wave} cells`, Math.hypot(re, im) / Math.hypot(re0, im0), row.amplitude, 1e-4);
  }
}
console.log(failed ? 'some checks failed' : `all checks passed (largest relative difference ${worst.toExponential(1)}, among values above 1e-8)`);
process.exit(failed ? 1 : 0);
