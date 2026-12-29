// Shared plumbing for the home-page figure: sizing, colours, and a frame
// loop that sleeps when the figure is off screen or the tab is hidden.

export const prefersReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Fit {
  w: number;
  h: number;
  dpr: number;
  changed: boolean;
}

/** Match the canvas backing store to its CSS box. */
export function fit(canvas: HTMLCanvasElement, maxDpr = 2): Fit {
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * dpr));
  const h = Math.max(1, Math.round(r.height * dpr));
  const changed = canvas.width !== w || canvas.height !== h;
  if (changed) {
    canvas.width = w;
    canvas.height = h;
  }
  return { w, h, dpr, changed };
}

/** A CSS custom property as a colour string, read from the element. */
export function cssVar(el: Element, name: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || '#888';
}

/**
 * Run `frame(t, dt, still)` every animation frame while the canvas is visible.
 * With reduced motion it runs once, and again on theme change or resize, with
 * `still` set so the figure can draw its finished state.
 */
export function run(canvas: HTMLCanvasElement, frame: (t: number, dt: number, still: boolean) => void, t0 = 0) {
  const still = prefersReduced();
  let t = t0;
  let last = 0;
  let raf = 0;
  let visible = true;

  const tick = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    t += dt;
    frame(t, dt, still);
    if (!still && visible && !document.hidden) raf = requestAnimationFrame(tick);
  };
  const wake = () => {
    if (!raf && visible && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (!still) wake();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => !still && wake());
  if (still) {
    window.addEventListener('themechange', () => frame(t, 0, true));
    window.addEventListener('resize', () => frame(t, 0, true));
  }
  wake();

  if (import.meta.env.DEV) {
    // Lets a figure be stepped by hand when no frames are being scheduled.
    (window as any).__art = {
      at(s: number, isStill = false) {
        t = s;
        frame(t, 0, isStill);
        return t;
      },
      step(n = 1, dt = 1 / 60) {
        for (let i = 0; i < n; i++) {
          t += dt;
          frame(t, dt, false);
        }
        return t;
      },
    };
  }
}
