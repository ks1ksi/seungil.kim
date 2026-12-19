// Time the renderer with both transfers, independently of requestAnimationFrame.
// Each build sees identical decoded pixels. Alternate the order on every frame
// so a load spike does not disproportionately affect one whole build.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { launch, serve } from './harness.mjs';
import { detailSize, normalSize } from '../source/software/limits.js';
import { worlds } from '../source/scene/worlds.js';

async function measure({ worlds, size, samples, normalSize, indices }) {
  async function image(path) {
    const img = new Image();
    img.src = 'assets/' + path + '.webp';
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    return () => ctx.getImageData(0, 0, img.width, img.height);
  }
  function client(index) {
    const worker = new Worker('bench-' + index + '.js');
    let receive, fail, fault;
    worker.onmessage = ({ data }) => receive(data);
    worker.onerror = worker.onmessageerror = () => {
      fault = Error('Worker ' + index + ' unavailable');
      fail?.(fault);
    };
    function request(fields, buffers) {
      if (fault) return Promise.reject(fault);
      return new Promise((resolve, reject) => {
        receive = resolve;
        fail = reject;
        worker.postMessage(fields, buffers);
      });
    }
    return { index, worker, request };
  }
  const clients = indices.map(client);
  const reverse = [...clients].reverse();
  const timings = [];
  const round = (x) => Math.round(x * 1000) / 1000;
  try {
    for (const [world, params] of worlds.entries()) {
      const { key, rings } = params;
      const surface = await image((size > normalSize ? 'hd/' : 'small/') + key);
      const ring = rings ? await image('rings') : null;
      const id = world + 1;
      const lowMemory = size <= 416;
      for (const run of clients) {
        const atlas = surface(),
          belt = ring?.();
        const start = performance.now();
        const first = await run.request(
          { key, world, id, size, params, atlas, belt, lowMemory, angle: 0 },
          [atlas.data.buffer, ...(belt ? [belt.data.buffer] : [])]
        );
        run.projectionMs = round(performance.now() - start);
        if (first.failed || !first.result) throw Error('Projection failed for ' + key);
        run.reuse = first.result;
        run.simd = first.simd === true;
        run.times = [];
      }
      for (let frame = -20; frame < samples; frame++) {
        const angle = (frame * 0.0173) % 1;
        for (const run of frame % 2 ? reverse : clients) {
          const { reuse } = run;
          const before = performance.now();
          const result = await run.request({ id, angle, reuse }, [reuse.buffer]);
          const elapsed = performance.now() - before;
          run.reuse = result.result;
          if (
            result.id !== id ||
            run.reuse?.length !== size * size * 4 ||
            !run.reuse[2 * size * (size + 1) + 3]
          )
            throw Error('Invalid frame for ' + key);
          if ((result.simd === true) !== run.simd) throw Error('Renderer switched mid-trial');
          if (frame >= 0) run.times.push(elapsed);
        }
      }
      for (const { index, times, projectionMs, simd } of clients) {
        times.sort((a, b) => a - b);
        timings.push({
          index,
          key,
          size,
          samples,
          simd,
          projectionMs,
          medianMs: round((times[Math.floor((samples - 1) / 2)] + times[Math.floor(samples / 2)]) / 2),
          p95Ms: round(times[Math.ceil(0.95 * samples) - 1]),
          meanMs: round(times.reduce((a, t) => a + t) / samples),
        });
      }
    }
    return timings;
  } finally {
    for (const run of clients) run.worker.terminate();
  }
}

const builds = process.argv.length > 2 ? process.argv.slice(2) : ['dist'];
const passes = Number(process.env.RUNS || 1);
const samples = Number(process.env.SAMPLES || 100);
const sizes = (process.env.SIZES || '600,416').split(',').map(Number);
assert(Number.isInteger(passes) && passes > 0);
assert(Number.isInteger(samples) && samples > 0);
assert(sizes.every((s) => s >= 296 && s <= detailSize && s % 2 === 0));
const origin = await serve(builds[0]);
try {
  for (const engine of (process.env.ENGINES || 'chromium,webkit,firefox').split(',')) {
    const browser = await launch(engine);
    try {
      const page = await browser.newPage();
      await page.route('**/bench.html', (route) =>
        route.fulfill({ body: '<!DOCTYPE html>', contentType: 'text/html' })
      );
      for (const [i, build] of builds.entries()) {
        await page.route('**/bench-' + i + '.js', (route) =>
          route.fulfill({ path: resolve(build, 'software.js'), contentType: 'text/javascript' })
        );
      }
      for (let pass = 1; pass <= passes; pass++) {
        const indices = [...builds.keys()];
        if (pass % 2 === 0) indices.reverse();
        for (const size of sizes) {
          await page.goto(origin.home + 'bench.html');
          const rows = await page.evaluate(measure, { worlds, size, samples, normalSize, indices });
          for (const { index, ...data } of rows)
            console.log(
              JSON.stringify({ engine, version: browser.version(), build: builds[index], pass, ...data })
            );
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  origin.close();
}
