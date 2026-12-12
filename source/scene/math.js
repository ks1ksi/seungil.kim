export const pi = Math.PI,
  tau = pi * 2;
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export const mix = (a, b, k) => a + (b - a) * k;
export const approach = (a, b, k) => (Math.abs(a - b) < 0.0001 ? b : mix(a, b, k));
export const easing = (t) => t * t * (3 - 2 * t);

// Preserve phase on refresh rates that are not multiples of the target.
export const early = (deadline, now, step) => now + 1 < deadline && deadline - now <= step;
export const advance = (deadline, now, step) =>
  now - deadline >= step || deadline > now + 1 ? now + step : deadline + step;

export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
