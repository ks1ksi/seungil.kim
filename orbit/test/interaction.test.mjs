import test from 'node:test';
import assert from 'node:assert/strict';
import { createRotation } from '../source/scene/rotation.js';
import { depart, redirect, sampleJourney } from '../source/scene/journey.js';
import { worlds } from '../source/scene/worlds.js';
import { scores, envelopes, phrasing } from '../source/audio/score.js';

const close = (a, b) => assert(Math.abs(a - b) < 1e-7, a + ' vs ' + b);

test('the same drag and coast cover the same distance at different rates', () => {
  let baseline;
  for (const rate of [30, 60, 120, 144, 240, 1000]) {
    const body = createRotation();
    for (let i = 0; i < rate; i++) body.move(150 / rate, -36 / rate, 1 / rate, 120, 0.3, true);
    const velocity = body.velocity;
    for (let i = 0; i < rate; i++) body.coast(1 / rate, 0.25);
    baseline ??= { ...body, velocity };
    close(body.spin, baseline.spin);
    close(body.pitch, baseline.pitch);
    close(body.roll, baseline.roll);
    close(velocity, baseline.velocity);
    body.reset();
    assert.equal(body.turning, false);
    assert.equal(body.spin + body.roll + body.pitch, 0);
  }
});

test('extreme pointer jumps stay bounded and cannot invert the ring plane', () => {
  for (const world of worlds) {
    const body = createRotation();
    for (const sign of [1, -1]) {
      body.move(sign * 600, sign * 1200, 0.001, 0, world.incline, true);
      assert(Math.abs(body.velocity) <= 0.68 && Math.abs(body.rollVelocity) <= 1.6);
      assert(body.pitch + world.incline >= 0.0699 && body.pitch + world.incline <= 0.8901);
    }
  }
});

test('redirect before crossing preserves the visible radius and star phase', () => {
  const { flight, cue } = depart(400, 1, true, 1, null);
  close(cue.crossing, 1.44 * 0.43);
  const before = sampleJourney(flight, 620);
  redirect(flight, 2, 0, 620);
  assert.equal(flight.to, 2);
  assert(!flight.switched);
  redirect(flight, 0, 0, 620);
  const after = sampleJourney(flight, 620);
  assert(flight.switched);
  assert(!after.crossing);
  close(before.shrink, after.shrink);
  close(before.stage, after.stage);
});

test('an interrupted arrival starts the next departure at the correct time and size', () => {
  const previous = depart(0, 1, false, 0, null).flight;
  const before = sampleJourney(previous, 770);
  assert(before.crossing);
  previous.switched = true;
  const { flight, cue } = depart(770, 2, true, 0, previous);
  const after = sampleJourney(flight, 770);
  close(before.shrink, after.shrink);
  close(before.stage, after.stage);
  assert(cue.crossing > 0 && cue.crossing < 1.44 * 0.43);
  assert(sampleJourney(flight, 770 + 1000 * cue.crossing + 0.01).crossing);
  assert(sampleJourney(flight, 770 + 1000 * cue.duration + 0.01).done);
});

test('ambient parts match the visual picker and have silent loop boundaries', () => {
  assert.deepEqual(
    scores.map((s) => s.name),
    worlds.map((w) => w.name)
  );
  for (const score of scores) {
    assert.equal(score.scale.length, 6);
    assert.equal(score.notes.length, 4);
    const [bass, air] = phrasing(score);
    assert.equal(bass[0], 0);
    assert.equal(bass.at(-1), 0);
    assert.equal(Math.max(...bass), 1);
    assert(bass.every((v) => v >= 0 && v <= 1));
    assert(air.every((v) => Math.abs(v) <= 1));
    close(air[0], air.at(-1));
    for (const curve of envelopes(score)) {
      assert.equal(curve[0], 0);
      assert.equal(curve.at(-1), 0);
      assert(Math.max(...curve) > 0.01);
      assert(curve.every((v) => v >= 0 && v < 0.033));
    }
  }
});
