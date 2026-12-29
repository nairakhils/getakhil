/**
 * Every post gets its own mark: a precessing ellipse,
 * r(θ) = p / (1 + e cos(κθ)), with κ = a/b chosen from the post's slug.
 * This is the orbit under an inverse-square attraction with an added
 * inverse-cube force (Newton's theorem of revolving orbits). The added force
 * is repulsive when κ > 1, which holds for every ratio below. A rational κ
 * closes the curve after b turns. The marks are drawn from the formula, not
 * integrated.
 */

const RATIOS: Array<[number, number]> = [
  [3, 2], [4, 3], [5, 3], [5, 4], [7, 4], [7, 5], [8, 5], [7, 6], [9, 7], [11, 8], [5, 2], [7, 3],
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function orbitPath(seed: string, size = 100): string {
  const h = hash(seed);
  const [a, b] = RATIOS[h % RATIOS.length];
  const e = 0.32 + (((h >>> 8) % 1000) / 1000) * 0.4;
  const turn = (((h >>> 18) % 360) * Math.PI) / 180;
  const kappa = a / b;
  const steps = 90 * b;
  const rMax = 1 / (1 - e);
  const scale = (size / 2 - 1.5) / rMax;
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2 * b;
    const r = 1 / (1 + e * Math.cos(kappa * t));
    const x = size / 2 + scale * r * Math.cos(t + turn);
    const y = size / 2 + scale * r * Math.sin(t + turn);
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d + 'Z';
}

export function readingTime(body = ''): number {
  return Math.max(1, Math.round(body.trim().split(/\s+/).length / 220));
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}
