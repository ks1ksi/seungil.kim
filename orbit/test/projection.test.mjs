import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coverage,
  limitsFor,
  planProjection,
  atlasTier,
  createPacer,
} from '../source/scene/projection.js';
import { randomSequence, early, advance } from '../source/scene/math.js';

const desktop = {
  width: 1440,
  height: 900,
  x: 1051,
  y: 441,
  radius: 263.52,
  pixelRadius: 527,
  rings: true,
  angle: 0.391,
  tilt: 0.275,
  transition: false,
};
const retina = limitsFor(16384, false);

test('zoom fills the viewport at physical resolution while respecting the pixel budget', () => {
  const initial = planProjection(desktop, retina);
  const zoom = { ...desktop, x: 720, radius: 671.22, pixelRadius: 1342 };
  const enlarged = planProjection(zoom, retina);
  assert.equal(initial.radius, 527);
  assert.equal(enlarged.radius, 1342);
  assert(enlarged.width * enlarged.height <= retina.pixels);
  assert(enlarged.left < initial.left && enlarged.right < initial.right);
  assert(coverage(enlarged, desktop) > 0, 'zooming back out must expose the full scene');
  assert(coverage(enlarged, { ...zoom, transition: true }) > 0, 'a warp needs the entire silhouette');
});

test('viewport clipping encloses the atmosphere and tilted ring at every sampled orientation', () => {
  const rng = randomSequence(2563);
  for (let i = 0; i < 6000; i++) {
    const width = 220 + 5000 * rng(),
      height = 240 + 2900 * rng(),
      radius = Math.min(width, height) * (0.1 + 0.7 * rng());
    const x = width * (0.4 + 0.39 * rng()),
      y = height * (0.16 + 0.48 * rng());
    const angle = 2 * Math.PI * rng(),
      tilt = 0.065 + 0.925 * rng(),
      rings = i % 3 !== 1;
    const view = {
      width,
      height,
      radius,
      x,
      y,
      angle,
      tilt,
      rings,
      pixelRadius: radius * (1 + 3 * rng()),
      transition: i % 5 === 0,
    };
    const limits = limitsFor([2048, 4096, 16384][i % 3], i % 4 === 0);
    const plan = planProjection(view, limits);
    assert(plan.width <= limits.dimension && plan.height <= limits.dimension);
    assert(plan.width * plan.height <= limits.pixels);
    assert.equal(coverage(plan, view), 0);
    const { cx, cy, radius: r } = plan;
    for (let j = 0; j < 24; j++) {
      const theta = (Math.PI * j) / 12;
      const a = Math.cos(theta),
        b = Math.sin(theta);
      const px = rings ? 2.45 * (a * Math.cos(angle) - b * Math.sin(angle) * Math.sin(tilt)) : 1.53 * a;
      const py = rings ? 2.45 * (a * Math.sin(angle) + b * Math.cos(angle) * Math.sin(tilt)) : 1.53 * b;
      const visible =
        x + radius * px >= 0 &&
        x + radius * px <= width &&
        y - radius * py >= 0 &&
        y - radius * py <= height;
      if (visible || view.transition) {
        assert(cx + r * px >= 0 && cx + r * px <= plan.width);
        assert(cy + r * py >= 0 && cy + r * py <= plan.height);
      }
    }
  }
});

test('map selection respects data, memory, texture limits and offline exports', () => {
  assert.equal(atlasTier(190, {}), 'small');
  assert.equal(atlasTier(191, { offline: true }), 'hd');
  assert.equal(atlasTier(530, {}), 'hd');
  assert.equal(atlasTier(840, {}), 'detail');
  assert.equal(atlasTier(840, { lowMemory: true }), 'hd');
  assert.equal(atlasTier(840, { maxTexture: 2048 }), 'hd');
  assert.equal(atlasTier(840, { maxTexture: 1024 }), 'small');
  assert.equal(atlasTier(840, { reducedData: true }), 'small');
});

test('frame pressure is sustained, reversible and never learned from a hidden or idle tab', () => {
  const p = createPacer();
  let time = 0;
  function step(gap, active = true) {
    time += gap;
    p.observe(time);
    return p.quality(time, active);
  }
  for (let i = 0; i < 30; i++) assert.equal(step(1000 / 120), 1);
  assert.equal(step(1000), 1);
  assert.equal(step(40), 1);
  for (let i = 0; i < 20; i++) step(34);
  assert(step(34) < 1);
  assert.equal(step(1000 / 15, false), 1);
  for (let i = 0; i < 40; i++) assert.equal(step(1000 / 15, false), 1);
  p.reset();
  assert.equal(step(16.67), 1);
});

test('idle rate stays phase locked across display refresh rates', () => {
  for (const hz of [30, 50, 60, 75, 90, 120, 144, 165, 240]) {
    const step = 1000 / 15;
    let deadline = 0,
      count = 0;
    for (let n = 1; n <= hz * 4; n++) {
      const time = (n * 1000) / hz;
      if (early(deadline, time, step)) continue;
      deadline = advance(deadline, time, step);
      count++;
    }
    assert(Math.abs(count - 60) <= 1, hz + ' Hz produced ' + count + ' frames');
  }
});

test('long software frames adapt while stills keep the full available pixels', () => {
  const p = createPacer();
  let now = 0;
  const step = (active, paused = false, gap = 212) => {
    now += gap;
    p.observe(now);
    return p.quality(now, active, paused, 1342);
  };
  assert.equal(step(true), 1);
  assert.equal(step(true), 1, 'one stalled frame must not lower resolution');
  assert(step(true) < 0.6);
  for (let i = 0; i < 25; i++) assert(step(true) >= 0.3);
  for (let i = 0; i < 10; i++) step(false);
  assert.equal(step(false) * 1342, 512);
  assert.equal(step(false, true), 1);
  for (let i = 0; i < 330; i++) step(false, false, 1000 / 15);
  assert.equal(step(false, false, 1000 / 15), 1);
  p.reset();
  assert.equal(step(true), 1);
});

test('pausing while zoomed restores detail without forgetting the last sustainable motion budget', () => {
  const p = createPacer();
  let now = 0;
  function paint(radius, active, paused = false) {
    now += 172;
    p.observe(now);
    return p.quality(now, active, paused, radius);
  }
  paint(527, false);
  for (let i = 0; i < 8; i++) paint(527, true);
  assert.equal(paint(527, true) * 527, 180);
  p.reset(true);
  assert.equal(paint(1342, false, true), 1);
  now += 5000;
  p.reset(true);
  assert.equal(paint(1342, false) * 1342, 512);
  assert.equal(paint(1342, true), 0.3);
  p.reset();
  assert.equal(paint(1342, true), 1);
});

test('one zoom buffer covers every pointer extreme without sacrificing physical resolution', () => {
  // 1440 x 900 at DPR 2, 2.2x immersive. Layout rounds the anchor and diameter.
  const radius = 900 * 0.339 * 2.2;
  const driftX = desktop.radius * 0.055,
    driftY = desktop.radius * 0.042;
  const view = {
    ...desktop,
    x: 720 + driftX,
    y: 441 + driftY,
    width: 1440 + 2 * driftX,
    height: 900 + 2 * driftY,
    radius,
    pixelRadius: radius * 2,
  };
  const p = planProjection(view, retina);
  assert.equal(p.radius, 1342);
  assert(p.width * p.height < 5600000);
  for (const h of [-1, 1])
    for (const v of [-1, 1])
      for (const scale of [1, 1.012, 1.055]) {
        const x = 720 + h * driftX,
          y = 441 + v * driftY;
        const pixels = p.radius / (radius * scale);
        assert(p.cx - x * pixels >= 2);
        assert(p.width - p.cx - (1440 - x) * pixels >= 2);
        assert(p.cy - (900 - y) * pixels >= 2);
        assert(p.height - p.cy - y * pixels >= 2);
      }
});
