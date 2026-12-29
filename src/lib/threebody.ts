// The circular restricted three-body problem. A massless body moves around
// two point masses on a circular orbit. The integration is done in the frame
// that rotates with the binary, where the masses sit still on the x axis and
// the Jacobi constant can be checked. Paths can be recorded in either frame.
//
// Units: G (M1 + M2) = 1, binary separation a = 1, binary orbital frequency
// Omega_B = 1, so one binary orbit takes 2 pi. With q = M2 / M1 <= 1 and
// mu = q / (1 + q), M1 = 1 - mu sits at (-mu, 0) and M2 = mu at (1 - mu, 0).

/** Roche potential: gravity of both masses plus the centrifugal term. */
export function roche(mu: number, x: number, y: number): number {
  const r1 = Math.hypot(x + mu, y);
  const r2 = Math.hypot(x - 1 + mu, y);
  return -(1 - mu) / r1 - mu / r2 - 0.5 * (x * x + y * y);
}

/** Jacobi constant, C = -2 Phi - v^2. It is conserved along every path. */
export function jacobi(mu: number, x: number, y: number, vx: number, vy: number): number {
  return -2 * roche(mu, x, y) - (vx * vx + vy * vy);
}

export type Ending = 'time' | 'reached a mass' | 'left the plot';

export interface Path {
  /** 1 if the body goes around the way the binary turns, -1 if against it. */
  sense: 1 | -1;
  /** Starting distance from the centre of mass, and the eccentricity of the ellipse that start would give around a single mass. */
  near: number;
  e: number;
  /** x, y pairs in the fixed frame. */
  xy: Float32Array;
  jacobi: number;
  /** Largest change in the Jacobi constant along the path, as a fraction of its value. */
  drift: number;
  ended: Ending;
}

/**
 * Integrate one body with fourth-order Runge-Kutta. The step is a fixed
 * fraction of the local free-fall time, so close passages are resolved.
 * A point is recorded every few hundredths of a separation of travel, in the
 * rotating frame, or in the fixed frame if `fixed` is set. The two frames
 * coincide at the start.
 */
export function integrate(
  mu: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  T: number,
  rOut: number,
  fixed = false,
  rIn = 0.01,
  eta = 0.01,
): Pick<Path, 'xy' | 'jacobi' | 'drift' | 'ended'> {
  const m1 = 1 - mu;
  const m2 = mu;
  const x1 = -mu;
  const x2 = 1 - mu;
  const k = new Float64Array(4);
  const acc = (px: number, py: number, pvx: number, pvy: number) => {
    const d1 = px - x1;
    const d2 = px - x2;
    const r1 = Math.hypot(d1, py);
    const r2 = Math.hypot(d2, py);
    const a1 = m1 / (r1 * r1 * r1);
    const a2 = m2 / (r2 * r2 * r2);
    k[0] = pvx;
    k[1] = pvy;
    // gravity, centrifugal force, Coriolis force
    k[2] = -a1 * d1 - a2 * d2 + px + 2 * pvy;
    k[3] = -(a1 + a2) * py + py - 2 * pvx;
  };

  const c0 = jacobi(mu, x, y, vx, vy);
  let drift = 0;
  let ended: Ending = 'time';
  const out: number[] = [x, y];
  let lastX = x;
  let lastY = y;
  let t = 0;
  let steps = 0;
  while (t < T) {
    const r1 = Math.hypot(x - x1, y);
    const r2 = Math.hypot(x - x2, y);
    if (r1 < rIn || r2 < rIn) {
      ended = 'reached a mass';
      break;
    }
    if (x * x + y * y > rOut * rOut) {
      ended = 'left the plot';
      break;
    }
    const dt = Math.min(T - t, eta * Math.min(1, Math.sqrt((r1 * r1 * r1) / m1), Math.sqrt((r2 * r2 * r2) / m2)));
    acc(x, y, vx, vy);
    const a0 = k[0], a1 = k[1], a2 = k[2], a3 = k[3];
    acc(x + 0.5 * dt * a0, y + 0.5 * dt * a1, vx + 0.5 * dt * a2, vy + 0.5 * dt * a3);
    const b0 = k[0], b1 = k[1], b2 = k[2], b3 = k[3];
    acc(x + 0.5 * dt * b0, y + 0.5 * dt * b1, vx + 0.5 * dt * b2, vy + 0.5 * dt * b3);
    const e0 = k[0], e1 = k[1], e2 = k[2], e3 = k[3];
    acc(x + dt * e0, y + dt * e1, vx + dt * e2, vy + dt * e3);
    x += (dt / 6) * (a0 + 2 * b0 + 2 * e0 + k[0]);
    y += (dt / 6) * (a1 + 2 * b1 + 2 * e1 + k[1]);
    vx += (dt / 6) * (a2 + 2 * b2 + 2 * e2 + k[2]);
    vy += (dt / 6) * (a3 + 2 * b3 + 2 * e3 + k[3]);
    t += dt;

    if ((++steps & 15) === 0) drift = Math.max(drift, Math.abs(jacobi(mu, x, y, vx, vy) - c0) / Math.abs(c0));
    let X = x;
    let Y = y;
    if (fixed) {
      const c = Math.cos(t);
      const s = Math.sin(t);
      X = x * c - y * s;
      Y = x * s + y * c;
    }
    const stride = Math.min(0.06, Math.max(0.006, 0.07 * Math.min(r1, r2)));
    if ((X - lastX) * (X - lastX) + (Y - lastY) * (Y - lastY) > stride * stride) {
      out.push(X, Y);
      lastX = X;
      lastY = Y;
    }
  }
  out.push(fixed ? x * Math.cos(t) - y * Math.sin(t) : x, fixed ? x * Math.sin(t) + y * Math.cos(t) : y);
  drift = Math.max(drift, Math.abs(jacobi(mu, x, y, vx, vy) - c0) / Math.abs(c0));
  return { xy: new Float32Array(out), jacobi: c0, drift, ended };
}

/** Small seeded generator, so a plate number always gives the same plate. */
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Time step for the plates, as a fraction of the local free-fall time or of 1 / Omega_B. */
export const STEP = 0.02;
/** The largest distance from the centre of mass that a body may reach, in binary separations. */
export const R_FAR = 8;

export interface Plate {
  seed: number;
  q: number;
  mu: number;
  paths: Path[];
}

/**
 * A plate is a mass ratio and one or two bodies on wide, eccentric orbits
 * around both masses. Each starts where an ellipse around a single mass
 * M1 + M2 would be closest to the centre of mass.
 */
export function makePlate(seed: number): Plate {
  const rnd = mulberry(seed);
  const TAU = 2 * Math.PI;
  const q = Math.round((0.2 + 0.8 * rnd()) * 100) / 100;
  const mu = q / (1 + q);
  const paths: Path[] = [];

  const bodies = 1 + (rnd() < 0.6 ? 1 : 0);
  for (let i = 0; i < bodies; i++) {
    // Near enough for the ellipse to turn visibly, far enough that the orbit
    // is regular. Bodies that start at 2.3 separations with e = 0.5 are
    // chaotic (checks/physics.ts, part E).
    const near = 3 + 0.6 * rnd();
    const e = ((R_FAR - near) / (R_FAR + near)) * (0.5 + 0.5 * rnd());
    const a = near / (1 - e);
    const sense = i === 0 || rnd() < 0.5 ? 1 : -1;
    const laps = 20 + 20 * rnd();
    const th = rnd() * TAU;
    // angular speed at closest approach, minus that of the rotating frame
    const w = (sense * Math.sqrt((1 + e) / near)) / near - 1;
    const p = integrate(
      mu,
      near * Math.cos(th),
      near * Math.sin(th),
      -Math.sin(th) * near * w,
      Math.cos(th) * near * w,
      TAU * a ** 1.5 * laps,
      R_FAR * 1.15,
      true,
      0.01,
      STEP,
    );
    paths.push({ sense, near, e, ...p });
  }

  return { seed, q, mu, paths };
}
