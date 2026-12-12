/*
 * Worker fallback for browsers without WebGL. The poster supplies the outer
 * atmosphere and rings. Inside the disc, cache the projection and lighting,
 * never the poster's original surface, so markings move with the longitude.
 */
'use strict';
const clamp = (x) => Math.max(0, Math.min(1, x));
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
const rgb = [
  [
    [0.22, 0.53, 1],
    [0.81, 0.94, 1],
    [0.68, 0.82, 1],
  ],
  [
    [0.98, 0.29, 0.075],
    [1, 0.85, 0.62],
    [1, 0.69, 0.48],
  ],
  [
    [0.08, 0.62, 0.84],
    [0.82, 0.98, 1],
    [0.42, 0.91, 1],
  ],
  [
    [0.58, 0.29, 0.94],
    [1, 0.86, 0.94],
    [0.91, 0.62, 1],
  ],
];

// Read a full RGB texel in one load. Reuse canvas storage on little-endian hosts.
const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
function packedPixels(data) {
  if (littleEndian) return new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const pixels = new Uint32Array(data.length / 4);
  const bytes = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let i = 0; i < pixels.length; i++) pixels[i] = bytes.getUint32(i * 4, true);
  return pixels;
}

// The fallback disc is at most 600 pixels across. Keep a smaller mip chain
// for it and choose the footprint once, including the limb and the poles.
function surfaceLevels(image, limit) {
  let { width, data } = image;
  const levels = [];
  while (true) {
    if (width <= limit) levels.push({ width, data: packedPixels(data) });
    if (width <= 64) break;
    // The baked maps are power-of-two, 2:1 RGBA images.
    const next = new Uint8Array(data.length / 4),
      stride = width * 4;
    for (let y = 0, k = 0; y < width / 4; y++)
      for (let x = 0; x < width / 2; x++) {
        const n = 2 * y * stride + 8 * x;
        for (let c = n; c < n + 3; c++)
          next[k++] = (data[c] + data[c + 4] + data[c + stride] + data[c + stride + 4] + 2) >> 2;
        k++;
      }
    width >>= 1;
    data = next;
  }
  return levels;
}

// Integrals over the ring texture make a projected pixel a filtered interval
// instead of a single sample. This also filters the shadows cast by the rings.
function ringProfile(belt) {
  const w = belt.width,
    sum = new Uint32Array((w + 1) * 3);
  for (let i = 0; i < w; i++)
    for (let c = 0; c < 3; c++) sum[i * 3 + c + 3] = sum[i * 3 + c] + belt.data[i * 4 + c];
  return sum;
}
function ringSampler(sum, world, side, s) {
  const w = sum.length / 3 - 1;
  const half = Math.max(0.5, ((0.625 * w) / (side * s)) * (world === 3 ? 1.2 : 1));
  const sample = [0, 0, 0];
  return (r) => {
    if (world === 3) r = 1.82 + (r - 1.82) * 1.2;
    if (r < 1.09 || r > 2.45) return sample.fill(0);
    const mid = (r - 1) * 0.625 * w;
    const a = Math.max(0, Math.floor(mid - half)),
      b = Math.min(w, Math.ceil(mid + half));
    for (let c = 0; c < 3; c++) sample[c] = (sum[b * 3 + c] - sum[a * 3 + c]) / ((b - a) * 255);
    sample[0] *= smooth(1.09, 1.18, r) * (1 - smooth(2.26, 2.45, r));
    return sample;
  };
}

function verticalCoord(v, width) {
  return Math.max(0, Math.min(width / 2 - 1.0001, v * (width / 131070) - 0.5));
}

function build({ key, world, atlas, belt, params, size, lowMemory, levels, profile }) {
  const ringed = world === 0 || world === 3;
  const { sun, incline, roll } = params,
    pi = Math.PI;
  const si = Math.sin(roll),
    co = Math.cos(roll),
    c = Math.cos(incline),
    s = Math.sin(incline);
  const sunX = -Math.cos(sun),
    sunY = Math.sin(sun),
    sunZ = world === 2 ? 0.04 : -0.15;
  const norm = 1 / Math.sqrt(1 + sunZ * sunZ);
  const dx = sunX * norm,
    dy = sunY * norm,
    dz = sunZ * norm;
  const axisRay = (-si * dx + co * dy) * c + s * dz;
  const halfLength = 1 / Math.hypot(dx, dy, dz + 1);
  const [air, white, tint] = rgb[world];
  const skyLight = [0.004, 0.009, 0.019];
  const reflection = world === 3 ? [1, 0.54, 0.37] : [0.28, 0.61, 1];
  const diffraction = 1 / Math.sqrt(1 + (1396 / size) ** 2 / 6);
  const dustDark = world === 3 ? [0.67, 0.43, 0.53] : [0.4, 0.53, 0.74];
  const dustBright = world === 3 ? [1, 0.84, 0.62] : [0.85, 0.9, 1];
  const offset = [-0.054, 0, 0.135, 0.077][world];
  if (ringed && !profile) profile = ringProfile(belt);
  const ring = ringed ? ringSampler(profile, world, size, s) : null;
  if (!levels) levels = surfaceLevels(atlas, lowMemory ? 512 : 1024);
  const footprint = levels[0].width / (size * pi);
  // Store just the circular footprint. Keep output byte ranges per scanline
  // so a transfer buffer can be reused without shading the transparent corners.
  const rows = new Uint32Array(size * 2),
    half = size / 2;
  let count = 0;
  for (let j = 0; j < size; j++) {
    const y = half - j - 0.5;
    const start = Math.ceil(half - Math.sqrt(half * half - y * y) - 0.5);
    rows[j * 2] = (j * size + start) * 4;
    rows[j * 2 + 1] = ((j + 1) * size - start) * 4;
    count += size - 2 * start;
  }
  // Only the longitude scrolls. Pack each fixed lookup as mip index,
  // 9-bit row (at most 512 rows) and original 16-bit latitude.
  const u = new Uint16Array(count),
    vertical = new Uint32Array(count);
  // Base light + gain, then flare + coverage after tone mapping. The effect
  // channel holds ring transmittance or ocean specularity, never both.
  const light = new Uint8ClampedArray(count * 4),
    overlay = new Uint8ClampedArray(count * 4);
  const effect = new Uint8ClampedArray(world === 1 ? 0 : count);
  let k = 0;
  for (let j = 0; j < size; j++)
    for (let i = (rows[j * 2] >> 2) - j * size, end = size - i; i < end; i++, k++) {
      const x = (2 * i + 1) / size - 1,
        y = 1 - (2 * j + 1) / size,
        rad = x * x + y * y;
      const n = k * 4,
        z = Math.sqrt(1 - rad),
        d = Math.sqrt(rad);
      const a = x * co + y * si,
        b = y * co - x * si;
      const sinLat = Math.max(-0.99999, Math.min(0.99999, b * c + s * z));
      const lon = Math.atan2(a, z * c - b * s);
      let lat = 0.5 - Math.asin(sinLat) / pi;
      if (world === 3) lat -= 0.047 * Math.sin((lat - 0.5) * 2 * pi);
      u[k] = Math.round((0.5 + lon / (2 * pi) + offset) * 65536);
      const ty = Math.round(lat * 65535);
      // Powers of two have squared midpoint thresholds spaced by a factor of four.
      const stretch2 = Math.min(1 - rad, 1 - sinLat * sinLat);
      let mip = 0;
      for (
        let cutoff = 0.5 * footprint * footprint;
        mip < levels.length - 1 && stretch2 <= cutoff;
        cutoff *= 0.25
      )
        mip++;
      const w = levels[mip].width;
      const iy = Math.floor(verticalCoord(ty, w));
      vertical[k] = (mip << 25) | (iy << 16) | ty;
      const ndl = dx * x + dy * y + dz * z;
      const sha = smooth(-0.17, 0.29, ndl);
      const fall = (x * sunX + y * sunY) / Math.max(0.0001, d);
      const back = clamp(-fall),
        bounce = back * back * back * smooth(0, 0.38, d);
      const ambient = 0.054 + 0.067 * bounce + 0.016 * sha;
      const airLight = Math.pow(clamp(ndl + 0.12), 0.75);
      const edge = 1 - z;
      const depth = clamp(
        edge * edge * Math.sqrt(edge) * (0.84 + 0.16 * edge) * (0.85 * airLight + 0.09 * sha)
      );
      let shadow = 1,
        opacity = 0,
        ringLum = 0,
        ringTint = 0,
        hue = 0,
        sheen = 0;
      if (ringed) {
        const t = (-(b * c + z * s) * Math.sign(axisRay)) / Math.max(0.012, Math.abs(axisRay));
        if (t > 0) {
          const hit = Math.sqrt(1 + 2 * t * ndl + t * t);
          shadow -= 0.68 * ring(hit)[0] * smooth(0, 0.05, t) * smooth(0.025, 0.2, Math.abs(axisRay));
        }
        const h = (-b * c) / s;
        if (h > z) {
          const rr = Math.sqrt(rad + h * h);
          const material = ring(rr);
          const ray = Math.max(0, -(x * dx + y * dy + h * dz));
          const penumbra = smooth(0.91, 1.06, Math.sqrt(Math.max(0, rr * rr - ray * ray)));
          const side = clamp(((x * sunX + y * sunY) / rr) * 0.6 + 0.5);
          opacity = Math.pow(material[0], 0.92) * (0.8 + 0.17 * penumbra);
          ringLum = (0.27 + 0.6 * material[1]) * (0.2 + 0.94 * penumbra) * (0.53 + 0.6 * side);
          sheen = 0.126 * side ** 4 * material[1] * penumbra;
          ringTint = 0.025 + side * 0.034;
          hue = material[2];
        }
        effect[k] = 255 * (1 - opacity);
      } else if (world === 2) {
        const glint = Math.pow(Math.max(0, (ndl + z) * halfLength), 39);
        effect[k] = 255 * (0.39 + 0.18 * glint) * glint;
      }
      const incidence = Math.max(0, ndl);
      const gain =
        ((world === 2 ? 0.9 : 1.01) * Math.pow(incidence, 0.75) * (1.048 - 0.048 * incidence) +
          0.084 * sha) *
        shadow;
      const haze = (0.23 * edge * (0.835 + 0.165 * edge) * airLight + 0.044 * sha) * shadow;
      const side = clamp(0.47 + 0.53 * fall);
      const facing = side * side * (0.3 + 0.7 * side);
      const rim4 = edge ** 4;
      const rim = rim4 * rim4 * rim4 * (0.105 + facing * 0.68);
      const rimTint = (0.035 + 0.18 * bounce) * rim4;
      const r = Math.sqrt((x - 0.999 * sunX) ** 2 + (y - 0.999 * sunY) ** 2);
      const flare = 1.08 * Math.exp(-16 * r) + 0.46 * Math.exp(-5.6 * r) + 0.075 * Math.exp(-1.99 * r);
      const flareCore = 1.7 * Math.exp(-r * 59);
      const distY = (y - sunY) ** 2,
        distX = Math.abs(x - sunX);
      const streak =
        distY < 0.001
          ? diffraction * Math.exp(-distY * (698 * diffraction) ** 2 - distX * 7) * 0.36 +
            Math.exp(-distY * 132 * 132 - distX * 6) * 0.22
          : 0;
      // Approximate the dynamic reflected luminance with a mid-tone so the
      // per-frame loop can use the same packed light map as the bare planets.
      const reflected = ringed ? 0.063 * (1 - Math.abs(sinLat)) ** 2 * (1 - sha) : 0;
      const limb = (0.046 + 0.11 * bounce) * edge * edge * (1 - sha);
      for (let ch = 0; ch < 3; ch++) {
        const night = tint[ch] * 0.2 * ambient + skyLight[ch] + reflection[ch] * reflected;
        const base =
          (night + air[ch] * haze) * (1 - depth) +
          white[ch] * depth +
          tint[ch] * rimTint +
          air[ch] * limb;
        const sparkle =
          white[ch] * flareCore + (air[ch] * 0.88 + white[ch] * 0.3) * flare + tint[ch] * streak;
        const dust =
          (dustDark[ch] + (dustBright[ch] - dustDark[ch]) * hue) * ringLum +
          tint[ch] * ringTint +
          white[ch] * sheen;
        light[n + ch] = 255 * base;
        overlay[n + ch] =
          255 *
          (white[ch] * rim * (1 - opacity) + dust * opacity + sparkle * (world === 2 ? 0.57 : 0.79));
      }
      light[n + 3] = 200 * (gain + 0.8 * ambient) * (1 - depth);
      overlay[n + 3] = 255 * smooth(0, 4 / size, 1 - d);
    }
  return { key, world, levels, profile, size, u, vertical, light, overlay, effect, rows };
}

function channel(a, b, c, d, x, y) {
  const top = a + (b - a) * x;
  const bottom = c + (d - c) * x;
  return top + (bottom - top) * y;
}
function tone(value) {
  const high = value - 183.6;
  return high > 0 ? 183.6 + (71.4 * high) / (71.4 + high) : value;
}
function render(sphere, angle, id, reuse) {
  const { world, levels, size, u, vertical, light, overlay, effect, rows } = sphere;
  const result = reuse || new Uint8ClampedArray(size * size * 4);
  const scroll = Math.round(angle * 65536),
    ringed = world === 0 || world === 3;
  let k = 0;
  for (let j = 0; j < rows.length; j += 2)
    for (let out = rows[j]; out < rows[j + 1]; out += 4, k++) {
      const n = k * 4;
      if (!overlay[n + 3]) continue;
      const lookup = vertical[k];
      const { width: w, data: p } = levels[lookup >>> 25];
      // Fixed-point half-texel offset preserves the interpolation across the seam.
      const x = ((u[k] + scroll) & 65535) * w - 32768;
      const xi = x >> 16,
        yi = (lookup >>> 16) & 511,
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
        const water = smooth(0.03, 0.18, (g - r) / 255) * smooth(-0.12, 0.06, (blue - g) / 255);
        const specular = water * effect[k];
        const shelf = water * smooth(0.24 * 255, 0.58 * 255, g) * (38 + 33 * clamp(gain));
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
  self.postMessage({ id, result }, [result.buffer]);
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
            data.atlas = read(data.assets[0], data.lowMemory ? 512 : 1024);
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
