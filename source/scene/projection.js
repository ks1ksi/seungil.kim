import { clamp } from './math.js';

// Project the outer ring into the image plane. The halo alone needs 1.53
// radii. The circumscribed mesh adds a little conservative overdraw.
const HALO = 1.6,
  EDGE = 2.47,
  MAX = 2.5;
export function ringExtent(n) {
  return Math.max(HALO, EDGE * Math.sqrt(Math.max(0, 1 - n * n)));
}
const extent = (n) => Math.min(MAX, Math.ceil(10 * ringExtent(n) + 0.5) / 10);

// Bounds are measured in planet radii, before CSS transforms. Don't trim
// during a flight: the whole planet needs to be present as it shrinks.
// The supplied viewport already includes the full parallax excursion.
// Allow for CSS layout, texture filtering and rounding the buffer down.
function visible(distance, r) {
  return (distance + 4) / r + 0.005;
}
export function planProjection(view, limits, scale = 1, expand = 0) {
  const { width, height, x, y, radius, pixelRadius, rings, angle, tilt, transition } = view;
  const c = Math.cos(tilt);
  const rx = rings ? (expand & 1 ? MAX : extent(c * Math.sin(angle))) : HALO;
  const ry = rings ? (expand & 2 ? MAX : extent(c * Math.cos(angle))) : HALO;
  const left = transition ? rx : Math.min(rx, visible(x, radius));
  const right = transition ? rx : Math.min(rx, visible(width - x, radius));
  const top = transition ? ry : Math.min(ry, visible(y, radius));
  const bottom = transition ? ry : Math.min(ry, visible(height - y, radius));
  const w = left + right,
    h = top + bottom;
  const cap = Math.min(
    limits.dimension / Math.max(w, h),
    Math.sqrt(limits.pixels / (w * h)),
    limits.radius,
    transition ? 512 : Infinity
  );
  const r = Math.max(1, Math.floor(Math.min(cap, pixelRadius) * scale));
  const cx = Math.round(left * r),
    cy = Math.round(bottom * r);
  return {
    radius: r,
    cx,
    cy,
    // Round the combined extents down. Rounding both halves up separately
    // could push an otherwise valid buffer past a device limit.
    width: Math.floor(w * r),
    height: Math.floor(h * r),
    rx,
    ry,
    left,
    right,
    top,
    bottom,
    expand,
    transition,
  };
}

// Check only the visible part of the ring. A clipped side outside the
// viewport must not trigger reallocations while the planet is turning.
export function coverage(plan, view) {
  const { radius: r, x, y, width, height, angle, tilt, rings, transition } = view;
  const c = Math.cos(tilt);
  const rx = rings ? ringExtent(c * Math.sin(angle)) : HALO;
  const ry = rings ? ringExtent(c * Math.cos(angle)) : HALO;
  const exceeds = (edge, limit, pixels) => edge > limit + 1e-6 && (transition || limit * r < pixels + 2);
  let expand = 0;
  if (exceeds(rx, plan.left, x) || exceeds(rx, plan.right, width - x)) expand |= 1;
  if (exceeds(ry, plan.top, y) || exceeds(ry, plan.bottom, height - y)) expand |= 2;
  return expand;
}

export function limitsFor(maxDimension, lowMemory) {
  // Canvas, textures and compositor copies all count against GPU memory.
  if (lowMemory) return { dimension: maxDimension, pixels: 2700000, radius: 576 };
  return { dimension: maxDimension, pixels: 7200000, radius: 1800 };
}

export function atlasTier(radius, { reducedData, lowMemory, maxTexture = 4096, offline = false }) {
  if (!offline && (reducedData || maxTexture < 2048 || radius <= 192)) return 'small';
  return !lowMemory && maxTexture >= 4096 && radius >= 620 ? 'detail' : 'hd';
}

// Idle animation and direct manipulation have different budgets. Keep the
// histories separate so a deliberate 15 Hz orbit never looks like a missed
// input frame. Paused frames always use the full supported resolution.
export const idleInterval = 1000 / 15;
export const constrainedScale = 0.74;
const history = () => ({ scale: 1, late: 0, stable: 0, radius: 0 });
export function createPacer() {
  let last = 0,
    fast = 0,
    budget = 1000 / 60,
    lastDraw = 0,
    previous = null;
  const drag = history(),
    idle = history();
  function reset(keepQuality = false) {
    last = fast = lastDraw = 0;
    previous = null;
    budget = 1000 / 60;
    if (keepQuality) return;
    Object.assign(drag, history());
    Object.assign(idle, history());
  }
  function observe(now) {
    const delta = now - last;
    last = now;
    if (delta >= 3 && delta < 14) {
      if (++fast >= 6) budget += 0.12 * (delta - budget);
    } else {
      fast = 0;
      if (previous !== drag && delta >= 14 && delta < 19) budget += 0.12 * (1000 / 60 - budget);
    }
  }
  function quality(now, active, paused = false, radius = 512) {
    const dt = now - lastDraw;
    lastDraw = now;
    if (paused) {
      previous = null;
      return 1;
    }
    const state = active ? drag : idle;
    const changed = previous !== state || dt <= 0 || dt >= 900;
    previous = state;
    const minimum = active ? clamp(180 / radius, 0.3, 0.66) : clamp(512 / radius, 0.36, 0.55);
    const larger = state.radius > 0 && radius > state.radius * 1.1;
    // Reuse the pixel budget on a resize. A display that has sustained full
    // resolution should still get a chance to render a close-up at full size.
    if (state.radius > radius * 1.1 || (larger && state.scale < 1))
      state.scale = clamp((state.scale * state.radius) / radius, minimum, 1);
    // Start an unfamiliar close-up at up to four times the measured drag
    // area on slow renderers. Idle has roughly four times the frame budget.
    if (!active && larger && drag.scale < constrainedScale) {
      const estimated = (2 * drag.radius * drag.scale) / radius;
      state.scale = Math.min(state.scale, Math.max(minimum, estimated));
    }
    state.radius = radius;
    if (changed) {
      state.late = state.stable = 0;
      if (active) state.scale = Math.max(minimum, Math.min(idle.scale, state.scale));
      return state.scale;
    }
    const target = active ? clamp(budget, 1000 / 165, 1000 / 60) : idleInterval;
    if (dt > target * 1.3) {
      state.late += Math.min(100, dt);
      state.stable = 0;
    } else {
      state.late = Math.max(0, state.late - dt * 0.8);
      state.stable += dt;
    }
    // Work scales roughly with the area. Drop quickly when software GL
    // takes hundreds of ms, but never let a single late frame cause churn.
    if (state.late >= (active ? 150 : 330) && state.scale > minimum) {
      const ratio = clamp(Math.sqrt(target / dt), 0.48, 0.9);
      state.scale = Math.max(minimum, state.scale * ratio);
    } else if (state.stable > (active ? 1700 : 2400) && state.scale < 1) {
      state.scale = Math.min(1, state.scale + (active ? 0.06 : 0.08));
    } else return state.scale;
    state.late = state.stable = 0;
    return state.scale;
  }
  return { observe, quality, reset };
}
