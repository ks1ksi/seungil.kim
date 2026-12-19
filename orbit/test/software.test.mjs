import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { worlds } from '../source/scene/worlds.js';
import { verifyKernel } from '../tools/wasm.mjs';

// Execute the exact shipped bundle and observe actual kernel calls. A silent
// fallback to the reference in both workers must not pass the parity check.
const worker = new Script(
  '(function(self,WebAssembly){' + readFileSync('dist/software.js', 'utf8') + '\n})'
);
function launch(mode = 'simd') {
  let response;
  const stats = { frames: 0, instances: 0, mipChains: 0 };
  function Instance(module) {
    stats.instances++;
    if (mode === 'oom') throw new RangeError('No memory available');
    const { exports } = new WebAssembly.Instance(module);
    return {
      exports: {
        ...exports,
        reduce(...args) {
          stats.mipChains++;
          exports.reduce(...args);
        },
        render(...args) {
          stats.frames++;
          if (mode === 'trap' && stats.frames === 2) throw new WebAssembly.RuntimeError('Interrupted');
          exports.render(...args);
        },
      },
    };
  }
  function Module(bytes) {
    if (mode === 'blocked') throw new WebAssembly.CompileError('SIMD not available');
    return new WebAssembly.Module(bytes);
  }
  const self = {
    postMessage(data, transfer) {
      response = structuredClone(data, { transfer });
    },
  };
  worker.runInThisContext()(self, mode === 'js' ? undefined : { Module, Instance });
  return {
    stats,
    send(data) {
      response = undefined;
      self.onmessage({
        data: structuredClone(data, { transfer: data.reuse ? [data.reuse.buffer] : [] }),
      });
      return response;
    },
  };
}

function texture(width, height) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % width,
      y = Math.floor(i / 4 / width);
    // Include abrupt edges at the seam and high-frequency detail at the poles.
    data[i] = (x * 31 + y * 73) & 255;
    data[i + 1] = (x * 113 + y * 13) & 255;
    data[i + 2] = (x ^ y) & 8 ? 255 : 0;
    data[i + 3] = 255;
  }
  return { width, height, data };
}
const atlas = texture(1024, 512),
  hd = texture(2048, 1024),
  belt = texture(2048, 8);
function select(id, world, size, probe = false, lowMemory = false) {
  return {
    id,
    key: world + '/' + size,
    world,
    params: worlds[world],
    size,
    angle: 0,
    lowMemory,
    ...(probe ? { probe } : { atlas: size > 600 ? hd : atlas, belt }),
  };
}

function compare(a, b, size) {
  assert.equal(a.length, size * size * 4);
  assert.equal(a.length, b.length);
  assert.equal(a[3], 0);
  assert.equal(a[2 * size * (size + 1) + 3], 255);
  let max = 0,
    sum = 0,
    alpha = 0;
  for (let i = 0; i < a.length; i++) {
    const delta = Math.abs(a[i] - b[i]);
    if (i % 4 === 3) alpha = Math.max(alpha, delta);
    else max = Math.max(max, delta);
    sum += delta;
  }
  assert.equal(alpha, 0, 'Coverage changed');
  assert(max <= 1, 'Colour error above one 8-bit step');
  assert(sum / a.length < 0.001, 'Widespread rounding differences');
}

test('the shipped SIMD module matches its source and rejects a stale fingerprint', () => {
  const module = readFileSync('source/software/raster.wasm');
  verifyKernel(module);
  module[module.length - 1] ^= 1;
  assert.throws(() => verifyKernel(module), /stale/);
});

test('SIMD and JS agree on all four materials, all three mip limits and wrapping in both directions', () => {
  const simd = launch(),
    js = launch('js');
  const angles = [0, -1 / 65536, 0.5, 1, -0.8703, 1.234567];
  let id = 0;
  for (const [world] of worlds.entries()) {
    for (const size of [896, 600, 416, 298]) {
      let a, b;
      id++;
      for (const [i, angle] of angles.entries()) {
        const request = i ? { id, angle } : select(id, world, size, false, size <= 416);
        a = simd.send({ ...request, reuse: a }).result;
        b = js.send({ ...request, reuse: b }).result;
        compare(a, b, size);
      }
    }
  }
  assert.equal(simd.stats.frames, id * angles.length);
  assert.equal(js.stats.frames, 0);
});

test('the scalar renderer reads packed RGB from the correct texture subview', () => {
  const request = select(1, 2, 600);
  const full = launch('js').send(request);
  const padded = new Uint8ClampedArray(atlas.data.length + 32);
  padded.fill(0xa5);
  const data = padded.subarray(16, 16 + atlas.data.length);
  data.set(atlas.data);
  // The upper bit of an opaque texel changes the signed word, never its RGB.
  for (let i = 3; i < data.length; i += 8) data[i] = 127;
  const offset = launch('js').send({ ...request, atlas: { ...atlas, data } });
  assert.equal(full.simd, false);
  assert.equal(offset.simd, false);
  assert.equal(full.result.length, 600 * 600 * 4);
  assert.deepEqual(offset.result, full.result);
});

test('resizing reuses the mip chain, switching restores cached projections and drops stale requests', () => {
  const w = launch();
  assert.deepEqual(w.send(select(1, 0, 296, true)), { id: 1, miss: true });
  const first = w.send(select(1, 0, 296)).result;
  const large = w.send(select(2, 0, 600, true)).result;
  assert.deepEqual(large, launch().send(select(1, 0, 600)).result);
  assert.equal(w.send({ id: 1, angle: 1 }), undefined);
  assert.deepEqual(w.send(select(3, 0, 296, true)).result, first);
  assert.equal(w.stats.instances, 2);
  assert.equal(w.stats.mipChains, 1);
  w.send(select(4, 1, 416, false, true));
  assert.deepEqual(w.send(select(5, 0, 296, true, true)), { id: 5, miss: true });
});

test('unavailable SIMD, allocation failure and a mid-gesture trap keep rendering in JS', () => {
  const js = launch('js');
  const workers = ['blocked', 'oom', 'trap'].map((mode) => launch(mode));
  const buffers = [];
  let expected;
  for (let i = 0; i < 4; i++) {
    const request = i ? { id: 1, angle: -i * 0.127 } : select(1, 3, 318);
    expected = js.send({ ...request, reuse: expected }).result;
    for (const [n, w] of workers.entries()) {
      const actual = w.send({ ...request, reuse: buffers[n] });
      assert.equal(actual.id, 1);
      if (i === 0 && n === 2) compare(actual.result, expected, request.size);
      else assert.deepEqual(actual.result, expected);
      buffers[n] = actual.result;
    }
  }
  assert.deepEqual(
    workers.map((w) => w.stats.frames),
    [0, 0, 2]
  );
});
