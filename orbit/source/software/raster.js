// Portable scalar equivalent of raster.cpp. Keep the same packed buffers
// so a worker can resume in the middle of a gesture if Wasm becomes unusable.
import { clamp, smooth, verticalCoord } from './sampling.js';

function channel(a, b, c, d, x, y) {
  const top = a + (b - a) * x;
  const bottom = c + (d - c) * x;
  return top + (bottom - top) * y;
}
function tone(value) {
  const high = value - 183.6;
  return high > 0 ? 183.6 + (71.4 * high) / (71.4 + high) : value;
}
export function rasterize(sphere, scroll, result) {
  const { world, byWidth, u, vertical, light, overlay, effect, rows } = sphere;
  const ringed = world === 0 || world === 3;
  let k = 0;
  for (let j = 0; j < rows.length; j += 2)
    for (let out = rows[j]; out < rows[j + 1]; out += 4, k++) {
      const n = k * 4;
      if (!overlay[n + 3]) continue;
      const lookup = vertical[k];
      const w = (lookup >>> 26) * 64,
        p = byWidth[lookup >>> 26];
      // Fixed-point half-texel offset preserves the interpolation across the seam.
      const x = ((u[k] + scroll) & 65535) * w - 32768;
      const xi = x >> 16,
        yi = (lookup >>> 16) & 1023,
        fx = (x & 65535) / 65536;
      const ty = lookup & 65535;
      const fy = verticalCoord(ty, w) - yi;
      const a = yi * w + (xi & (w - 1)),
        b = yi * w + ((xi + 1) & (w - 1));
      const tl = p[a],
        tr = p[b],
        bl = p[a + w],
        br = p[b + w];
      let r = channel(tl & 255, tr & 255, bl & 255, br & 255, fx, fy);
      let g = channel((tl >> 8) & 255, (tr >> 8) & 255, (bl >> 8) & 255, (br >> 8) & 255, fx, fy);
      let blue = channel((tl >> 16) & 255, (tr >> 16) & 255, (bl >> 16) & 255, (br >> 16) & 255, fx, fy);
      const gain = light[n + 3] / 200;
      let redLight = light[n],
        greenLight = light[n + 1],
        blueLight = light[n + 2];
      if (world === 0) {
        r = Math.max(0, (r - 127.5) * 1.12 + 127.5) * 0.94;
        g = Math.max(0, (g - 127.5) * 1.12 + 127.5) * 1.02;
        blue = Math.max(0, (blue - 127.5) * 1.12 + 127.5) * 1.04;
      } else if (world === 3) {
        const pearl = smooth(0.83 * 255, 0.98 * 255, r);
        r *= 0.88 + 0.15 * pearl;
        g *= 0.88 + 0.16 * pearl;
        blue *= 1.04 - 0.15 * pearl;
      } else if (world === 2) {
        const polarDistance = Math.min(ty, 65535 - ty);
        if (polarDistance < 0.035 * 65535) {
          const polar = smooth(0.008, 0.035, polarDistance / 65535);
          r = 220 + (r - 220) * polar;
          g = 249 + (g - 249) * polar;
          blue = 245 + (blue - 245) * polar;
        }
        // Work in the same 0–255 channel units as the SIMD water shader.
        const water =
          smooth(0.03 * 255, 0.18 * 255, g - r) * smooth(-0.12 * 255, 0.06 * 255, blue - g);
        const specular = water * effect[k];
        const shelf = water * smooth(0.24 * 255, 0.58 * 255, g) * (38 + 33 * Math.min(1, gain));
        redLight += 0.82 * specular + 0.024 * shelf;
        greenLight += 0.98 * specular + 0.23 * shelf;
        blueLight += specular + 0.29 * shelf;
      } else {
        const heat = clamp((0.36 - r / 255) * 6.2),
          core = smooth(0.72, 1, heat);
        redLight = 0.94 * redLight + 255 * (0.68 * heat * heat + 0.423 * core);
        greenLight = 0.89 * greenLight + 255 * (0.085 * heat * heat + 0.461 * core);
        blueLight = 0.88 * blueLight + 255 * (0.013 * heat * heat + 0.108 * core);
        r *= 0.94;
        g *= 0.89;
        blue *= 0.88;
      }
      const transmission = ringed ? effect[k] / 255 : 1;
      result[out] = tone(redLight + r * gain) * transmission + overlay[n];
      result[out + 1] = tone(greenLight + g * gain) * transmission + overlay[n + 1];
      result[out + 2] = tone(blueLight + blue * gain) * transmission + overlay[n + 2];
      result[out + 3] = overlay[n + 3];
    }
}
