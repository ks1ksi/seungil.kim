import test from 'node:test';
import assert from 'node:assert/strict';
import { saveData, skyTier } from '../source/scene/sky.js';

test('the narrow crop covers the whole visible sky and never upscales the original crop', () => {
  assert.equal(skyTier(412, 823, 1.75, false), 'compact');
  assert.equal(skyTier(390, 736, 2, false), 'compact');
  assert.equal(skyTier(390, 737, 2, false), 'phone');
  assert.equal(skyTier(320, 640, 3, false), 'phone');
  assert.equal(skyTier(540, 1000, 3, false), 'phone');
  assert(540 * 1.08 / (1000 * 0.88) <= 960 / 1440);
  assert.equal(skyTier(541, 1000, 3, false), 'portrait');
  assert.equal(skyTier(800, 1000, 2, false), 'portrait');
  assert.equal(skyTier(800, 600, 2, false), 'medium');
  assert.equal(skyTier(801, 600, 2, false), 'large');
});

test('data saving takes precedence over viewport and pixel density', () => {
  for (const connection of [{ saveData: true }, { effectiveType: 'slow-2g' }, { effectiveType: '2g' }]) {
    assert.equal(skyTier(390, 844, 3, saveData(connection)), 'lite');
    assert.equal(skyTier(2560, 1440, 2, saveData(connection)), 'lite');
  }
  assert.equal(saveData(undefined), false);
  assert.equal(saveData({ saveData: false, effectiveType: '4g' }), false);
});
