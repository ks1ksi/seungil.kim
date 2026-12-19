// Compare a normal render with that same shader evaluated on a 3 by 3
// subpixel grid. Use the same HD images and poses for both versions so that
// changes in palette or textures are not counted as anti-aliasing gains.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { worlds } from '../source/scene/worlds.js';
import { launch } from './harness.mjs';
import { setup } from './surface.mjs';

const webp = async (path) =>
  'data:image/webp;base64,' + (await readFile('dist/assets/' + path + '.webp', 'base64'));
const rings = await webp('rings');

function measure({ index, world }) {
  const poses = [world];
  if (world.rings) {
    for (const [incline, roll, sun] of [
      [0.065, 1.34, 0.88],
      [0.765, -0.82, 0.91],
      [0.45, 2.97, 1.2],
    ]) {
      poses.push({ incline, roll, sun });
    }
  }
  const radius = 240,
    k = 3;
  let samples = 0,
    error = 0;
  for (const params of poses) {
    const width = world.rings ? 5 * radius : 3.2 * radius;
    const height = params === world ? 3.2 * radius : width;
    const frame = (scale) =>
      window.pixels({
        index,
        params,
        width: scale * width,
        height: scale * height,
        radius: scale * radius,
      });
    const actual = frame(1),
      reference = frame(k);
    const co = Math.cos(params.roll),
      si = Math.sin(params.roll),
      tilt = Math.sin(params.incline);
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const n = 4 * (j * width + i);
        if (actual[n + 3] < Math.max(actual[n], actual[n + 1], actual[n + 2]))
          throw Error('Invalid premultiplied alpha');
        const x = i + 0.5 - width / 2,
          y = j + 0.5 - height / 2;
        if (Math.abs(Math.hypot(x, y) - radius) > 0.7) continue;
        if (world.rings) {
          // Isolate the far ring crossing the limb. The near ring is in front.
          const a = x * co + y * si,
            b = y * co - x * si;
          const r = Math.hypot(a, b / tilt) / radius;
          if (b < 0 || r < 1.2 || r > 2.2) continue;
        }
        samples++;
        for (let c = 0; c < 4; c++) {
          let sum = 0;
          for (let row = 0; row < k; row++)
            for (let col = 0; col < k; col++) {
              sum += reference[4 * ((j * k + row) * width * k + i * k + col) + c];
            }
          error += Math.abs(actual[n + c] - sum / (k * k));
        }
      }
  }
  return { samples, error };
}

async function check(browser, path) {
  const page = await browser.newPage();
  try {
    const fragment = await readFile(path, 'utf8');
    let error = 0,
      pixels = 0;
    for (const [index, world] of worlds.entries()) {
      await page.evaluate(setup, '#define ORBIT_WORLD ' + index + '\n' + fragment);
      await page.evaluate((args) => window.upload(args), [1, rings]);
      await page.evaluate((args) => window.upload(args), [0, await webp('hd/' + world.key)]);
      const result = await page.evaluate(measure, { index, world });
      error += result.error;
      pixels += result.samples;
    }
    assert(pixels > 0);
    return { pixels, mae: error / (pixels * 4) };
  } finally {
    await page.close();
  }
}

for (const engine of (process.env.ENGINES || 'chromium,webkit,firefox').split(',')) {
  const browser = await launch(engine);
  try {
    const baseline = process.argv[2] ? await check(browser, process.argv[2]) : null;
    const current = await check(browser, 'dist/planet.frag');
    console.log(JSON.stringify({ engine, baseline, current }));
    assert(current.mae > 0 && current.mae < 3.5, 'Large limb error against the 9-sample reference');
  } finally {
    await browser.close();
  }
}
