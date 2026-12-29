// The home-page figure: a pen drawing of one or two massless bodies in orbit
// around a binary, integrated in src/lib/threebody.ts and drawn in the fixed
// frame. Each plate is numbered by its seed, so a number always gives the
// same drawing. The pen draws it once, then stops.

import { makePlate, R_FAR, type Plate } from '../lib/threebody';
import { cssVar, fit, run } from './util';

const CHUNK = 48; // points per pen stroke
const DRAW_SECONDS = 22;
const PEN_WIDTH = 0.7; // CSS pixels
const PEN_ALPHA = 0.62;

export interface FigureInfo {
  seed: number;
  q: number;
  bodies: number;
}

interface Chunk {
  xy: Float32Array;
  from: number;
  to: number;
}

export function mountFigure(canvas: HTMLCanvasElement, onPlate?: (info: FigureInfo) => void) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  let plate: Plate;
  let chunks: Chunk[] = [];
  let reach = R_FAR;
  let drawn = 0;
  let started = -1;
  let dirty = true;
  let geom = { w: 0, h: 0, dpr: 1, s: 1, cx: 0, cy: 0 };

  const load = (seed: number) => {
    plate = makePlate(seed);
    chunks = [];
    let far = 1;
    for (const path of plate.paths) {
      const n = path.xy.length / 2;
      for (let from = 0; from < n - 1; from += CHUNK) chunks.push({ xy: path.xy, from, to: Math.min(n - 1, from + CHUNK) });
      for (let i = 0; i < path.xy.length; i += 2) far = Math.max(far, Math.hypot(path.xy[i], path.xy[i + 1]));
    }
    // the drawing is scaled so that its farthest point sits just inside the plate
    reach = far * 1.03;
    drawn = 0;
    started = -1;
    dirty = true;
    onPlate?.({ seed: plate.seed, q: plate.q, bodies: plate.paths.length });
  };
  const fromHash = parseInt(location.hash.slice(1), 10);
  load(fromHash >= 1 && fromHash <= 9999 ? fromHash : 1000 + Math.floor(Math.random() * 9000));

  const setPen = () => {
    ctx.strokeStyle = cssVar(canvas, '--fig-ink');
    ctx.lineWidth = PEN_WIDTH * geom.dpr;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.globalAlpha = PEN_ALPHA;
  };

  const stroke = (c: Chunk) => {
    const { s, cx, cy } = geom;
    ctx.beginPath();
    ctx.moveTo(cx + c.xy[2 * c.from] * s, cy - c.xy[2 * c.from + 1] * s);
    for (let i = c.from + 1; i <= c.to; i++) ctx.lineTo(cx + c.xy[2 * i] * s, cy - c.xy[2 * i + 1] * s);
    ctx.stroke();
  };

  /** The two circles that the masses of the binary travel on. */
  const binary = () => {
    const { s, cx, cy } = geom;
    for (const r of [plate.mu, 1 - plate.mu]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * s, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  const redraw = () => {
    ctx.clearRect(0, 0, geom.w, geom.h);
    setPen();
    binary();
    for (let i = 0; i < drawn; i++) stroke(chunks[i]);
  };

  window.addEventListener('themechange', () => (dirty = true));
  // A plate number typed into the address bar loads that plate.
  window.addEventListener('hashchange', () => {
    const n = parseInt(location.hash.slice(1), 10);
    if (n >= 1 && n <= 9999 && n !== plate.seed) load(n);
  });
  canvas.addEventListener('click', () => {
    load(1000 + Math.floor(Math.random() * 9000));
    history.replaceState(null, '', `#${plate.seed}`);
  });

  run(canvas, (t, _dt, still) => {
    const f = fit(canvas);
    if (f.changed || dirty) {
      // In a wide frame the headline holds the top left corner, so the plate keeps right of it.
      const x0 = f.w / f.dpr >= 900 && f.w > f.h * 1.25 ? f.w * 0.24 : 0;
      geom = {
        w: f.w,
        h: f.h,
        dpr: f.dpr,
        s: (0.9 * Math.min(f.w - x0, f.h)) / (2 * reach),
        cx: x0 + (f.w - x0) / 2,
        cy: f.h / 2,
      };
      dirty = false;
      redraw();
    }
    if (started < 0) started = t;
    const target = still ? chunks.length : Math.min(chunks.length, Math.floor((chunks.length * (t - started)) / DRAW_SECONDS));
    while (drawn < target) stroke(chunks[drawn++]);
    canvas.classList.add('is-live');
  });
  return true;
}
