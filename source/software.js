/*
 * Worker fallback for browsers without WebGL. The poster supplies the outer
 * atmosphere and rings. Inside the disc, cache the projection and lighting,
 * never the poster's original surface, so markings move with the longitude.
 */
import { mapWidth } from './software/limits.js';
import { build } from './software/projection.js';
import { rasterize } from './software/raster.js';

function render(sphere, angle, id, reuse) {
  const result = reuse || new Uint8ClampedArray(sphere.size * sphere.size * 4);
  const scroll = Math.round(angle * 65536);
  if (sphere.draw) {
    try {
      sphere.draw(scroll, result);
    } catch {
      // Keep the projection and retry this very frame in JS after a trap.
      sphere.draw = null;
    }
  }
  if (!sphere.draw) rasterize(sphere, scroll, result);
  self.postMessage({ id, result, simd: !!sphere.draw }, [result.buffer]);
}
function read(image, limit = image.width) {
  const width = Math.min(limit, image.width),
    height = (image.height * width) / image.width;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(image, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}
let active = null,
  previous = null,
  activeId = 0;
self.onmessage = ({ data }) => {
  try {
    if (data.key) {
      if (active?.key !== data.key) {
        if (previous?.key === data.key) {
          [active, previous] = [previous, active];
        } else {
          if (data.probe) {
            // Zoom and resize invalidate the projection, not its mip chain.
            const source = active?.world === data.world ? active : previous;
            if (!source || source.world !== data.world || !data.params || !data.size) {
              self.postMessage({ id: data.id, miss: true });
              return;
            }
            data.levels = source.levels;
            data.profile = source.profile;
          }
          previous = data.lowMemory ? null : active;
          active = null;
          if (data.assets) {
            data.atlas = read(data.assets[0], mapWidth(data.size, data.lowMemory));
            if (data.world === 0 || data.world === 3)
              data.belt = read(data.assets[data.assets.length - 1]);
          }
          active = build(data);
        }
      }
      if (data.lowMemory) previous = null;
      activeId = data.id;
    }
    if (active && activeId === data.id) render(active, data.angle, data.id, data.reuse);
  } catch {
    active = previous = null;
    self.postMessage({ id: data.id, failed: true });
  } finally {
    if (data.assets) data.assets.forEach((image) => image.close());
  }
};
