// Render covers, picker icons and no-network previews using the shipped
// fragment shader and world configuration in an offscreen browser.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { worlds } from '../source/scene/worlds.js';
import { setup } from './surface.mjs';

const dir = process.argv[2];
if (!dir) throw Error('Pass the material output directory');
const image = async (name) =>
  'data:image/webp;base64,' + (await readFile(join(dir, name + '.webp'), 'base64'));
const shader = await readFile('source/planet.frag', 'utf8');

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.evaluate(setup, shader);
  await page.evaluate((args) => window.upload(args), [1, await image('rings')]);
  async function render(name, index, params, width, height, radius, quality) {
    const result = await page.evaluate((args) => window.still(args), {
      index,
      params,
      width,
      height,
      radius,
      quality,
    });
    if (!result.startsWith('data:image/webp;base64,')) throw Error('WebP encoder unavailable');
    const data = Buffer.from(result.split(',')[1], 'base64');
    await writeFile(join(dir, name + '.webp'), data);
    console.log(name, data.length);
  }
  for (const [i, world] of worlds.entries()) {
    const { key, rings } = world;
    const w = rings ? 1740 : 1230,
      h = rings ? (key === 'caelum' ? 1083 : 1114) : 1230;
    const pw = rings ? (key === 'caelum' ? 540 : 250) : 160,
      ph = key === 'caelum' ? 336 : 160;
    const span = rings ? 5 : 3.2;
    await page.evaluate((args) => window.upload(args), [0, await image(key)]);
    await render(key + '-cover', i, world, w, h, w / span, 0.87);
    // Preserve a little headroom for hover motion at a 192px device radius.
    const sw = rings ? 1000 : 640;
    await render(key + '-cover-small', i, world, sw, Math.round(sw * h / w), 200, 0.87);
    await render(key + '-preview', i, world, pw, ph, pw / span, 0.68);
    await render(key + '-thumb', i, world, 160, 160, rings ? 56 : 68, 0.91);
    // The picker grows from 36 to 41.4 CSS pixels on hover. Cover 2× at
    // this size, retaining the original render and quality for denser screens.
    await render(key + '-thumb-small', i, world, 88, 88, 88 * (rings ? 0.35 : 0.425), 0.91);
  }
  await page.evaluate((args) => window.upload(args), [0, await image('ember')]);
  await render('satellite', 4, { incline: 0.27, roll: 0.18, sun: 0.91 }, 240, 240, 119, 0.93);
} finally {
  await browser.close();
}
