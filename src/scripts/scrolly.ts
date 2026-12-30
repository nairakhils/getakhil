// Drawings that move as the reader scrolls. The build leaves one still frame
// and a list of steps for each (src/lib/remark-figures.mjs). Here the frame
// is pinned while its tall track scrolls past, and the distance scrolled
// becomes the progress p, from 0 to 1, that the scene draws.
//
// A reader who asks for reduced motion gets no pinning: one frame per step,
// each with its text, set out down the page.

type Scene = {
  screens: number;
  steps: { at: number; text: string }[];
  draw: (p: number, compact: boolean) => string;
};

const files = import.meta.glob<{ scenes: Record<string, Scene> }>('../scenes/*.mjs');
const clamp = (v: number) => Math.min(Math.max(v, 0), 1);

function still(fig: HTMLElement, scene: Scene) {
  const art = fig.querySelector<HTMLElement>('.scrolly__art')!;
  const compact = art.clientWidth < 520;
  const frames = scene.steps.map((step, i) => {
    const next = scene.steps[i + 1]?.at ?? 1;
    const p = i === scene.steps.length - 1 ? 0.5 * (step.at + 1) : step.at + 0.75 * (next - step.at);
    return `<div class="fig__art scrolly__art">${scene.draw(p, compact)}</div><p class="scrolly__note">${step.text}</p>`;
  });
  fig.querySelector('.scrolly__track')!.innerHTML = frames.join('');
  fig.querySelector('.scrolly__steps')!.remove();
}

function live(fig: HTMLElement, scene: Scene) {
  const track = fig.querySelector<HTMLElement>('.scrolly__track')!;
  const pin = fig.querySelector<HTMLElement>('.scrolly__pin')!;
  const art = fig.querySelector<HTMLElement>('.scrolly__art')!;
  const note = fig.querySelector<HTMLElement>('.scrolly__note')!;
  const gauge = fig.querySelector<HTMLElement>('.scrolly__gauge')!;
  note.hidden = false;
  gauge.hidden = false;
  fig.classList.add('is-live');

  let shown = -1;
  let shownCompact: boolean | null = null;
  let shownStep = -1;
  let queued = false;

  const draw = () => {
    queued = false;
    const top = Math.max(12, (window.innerHeight - pin.offsetHeight) / 2);
    pin.style.top = `${top}px`;
    const box = track.getBoundingClientRect();
    const span = box.height - pin.offsetHeight;
    const p = span > 0 ? clamp((top - box.top) / span) : 0;
    const compact = art.clientWidth < 520;
    if (Math.abs(p - shown) < 0.0004 && compact === shownCompact) return;
    shown = p;
    shownCompact = compact;
    art.innerHTML = scene.draw(p, compact);
    gauge.style.setProperty('--p', p.toFixed(4));
    let step = 0;
    scene.steps.forEach((s, i) => {
      if (p >= s.at) step = i;
    });
    if (step !== shownStep) {
      shownStep = step;
      note.textContent = scene.steps[step].text;
    }
  };
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };

  // Listen only while the track is near the window.
  let listening = false;
  new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting && !listening) {
        window.addEventListener('scroll', queue, { passive: true });
        listening = true;
      } else if (!entry.isIntersecting && listening) {
        window.removeEventListener('scroll', queue);
        listening = false;
      }
      queue();
    },
    { rootMargin: '50% 0px' },
  ).observe(track);
  window.addEventListener('resize', queue);
  queue();
}

export async function start() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const fig of document.querySelectorAll<HTMLElement>('.scrolly')) {
    const [file, key] = (fig.dataset.scene ?? '').split('/');
    const load = files[`../scenes/${file}.mjs`];
    if (!load) continue;
    const scene = (await load()).scenes[key];
    if (!scene) continue;
    if (reduce) still(fig, scene);
    else live(fig, scene);
  }
}
