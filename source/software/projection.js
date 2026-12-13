import { mapWidth } from './limits.js';
import { createKernel } from './kernel.js';
import { clamp, smooth, ringProfile, ringSampler, surfaceLevels, verticalCoord } from './sampling.js';

// The same x^.75 falloff as the fragment shader. Both inputs are non-negative.
function diffuse(x) {
  return Math.sqrt(x * Math.sqrt(x));
}
// Reuse radial falloff for every pose. The distance to the light is
// at most two radii. Interpolate to keep the glare smooth at the limb.
const slices = 8192;
const flares = new Float64Array(slices * 2 + 1);
for (let i = 0; i < flares.length; i++) {
  const r = i / slices;
  flares[i] = 1.08 * Math.exp(-16 * r) + 0.46 * Math.exp(-5.6 * r) + 0.075 * Math.exp(-1.99 * r);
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

export function build({ key, world, atlas, belt, params, size, lowMemory, levels, profile }) {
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
  const streakFalloff = (698 * diffraction) ** 2;
  const shadowSlope = -Math.sign(axisRay) / Math.max(0.012, Math.abs(axisRay));
  const shadowStrength = 0.68 * smooth(0.025, 0.2, Math.abs(axisRay));
  const dustDark = world === 3 ? [0.67, 0.43, 0.53] : [0.4, 0.53, 0.74];
  const dustBright = world === 3 ? [1, 0.84, 0.62] : [0.85, 0.9, 1];
  const flareScale = world === 2 ? 0.57 : 0.79;
  const offset = [-0.054, 0, 0.135, 0.077][world];
  if (ringed && !profile) profile = ringProfile(belt);
  const ring = ringed ? ringSampler(profile, world, size, s) : null;
  const limit = mapWidth(size, lowMemory);
  if (!levels && atlas.width > limit) levels = surfaceLevels(atlas, limit);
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
  // Pack width/64 (6 bits), row (10) and latitude (16).
  const kernel = createKernel(world, size, count, rows, levels, atlas);
  if (kernel) levels = kernel.levels;
  else if (!levels) levels = surfaceLevels(atlas, limit);
  const footprint = levels[0].width / (size * pi);
  const mipThreshold = 0.5 * footprint * footprint;
  const u = kernel?.u ?? new Uint16Array(count),
    vertical = kernel?.vertical ?? new Uint32Array(count);
  // Base light + gain, then flare + coverage after tone mapping. The effect
  // channel holds ring transmittance or ocean specularity, never both.
  const light = kernel?.light ?? new Uint8ClampedArray(count * 4),
    overlay = kernel?.overlay ?? new Uint8ClampedArray(count * 4);
  const effect = kernel?.effect ?? new Uint8ClampedArray(world === 1 ? 0 : count);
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
      const axis = b * c + s * z;
      const sinLat = Math.max(-0.99999, Math.min(0.99999, axis));
      const lon = Math.atan2(a, z * c - b * s);
      let lat = 0.5 - Math.asin(sinLat) / pi;
      // sin(2 asin(x)) = 2x sqrt(1 - x²) for Vesper's latitude warp.
      const polarScale = 1 - sinLat * sinLat;
      if (world === 3) lat += 0.094 * sinLat * Math.sqrt(polarScale);
      u[k] = Math.round((0.5 + lon / (2 * pi) + offset) * 65536);
      const ty = Math.round(lat * 65535);
      // Powers of two have squared midpoint thresholds spaced by a factor of four.
      const stretch2 = Math.min(1 - rad, polarScale);
      let mip = 0;
      for (let cutoff = mipThreshold; mip < levels.length - 1 && stretch2 <= cutoff; cutoff *= 0.25)
        mip++;
      const w = levels[mip].width;
      const iy = Math.floor(verticalCoord(ty, w));
      vertical[k] = ((w / 64) << 26) | (iy << 16) | ty;
      const ndl = dx * x + dy * y + dz * z;
      const sha = smooth(-0.17, 0.29, ndl);
      const toward = x * sunX + y * sunY;
      const fall = toward / Math.max(0.0001, d);
      const back = clamp(-fall),
        bounce = back * back * back * smooth(0, 0.38, d);
      const ambient = 0.054 + 0.067 * bounce + 0.016 * sha;
      const airLight = diffuse(clamp(ndl + 0.12));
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
        const t = axis * shadowSlope;
        if (t > 0) {
          const hit = Math.sqrt(1 + 2 * t * ndl + t * t);
          const blocker = ring(hit);
          if (blocker) shadow -= shadowStrength * blocker[0] * smooth(0, 0.05, t);
        }
        const h = (-b * c) / s;
        if (h > z) {
          const rr = Math.sqrt(rad + h * h);
          const material = ring(rr);
          if (material && material[0] > 0) {
            const ray = Math.max(0, -(x * dx + y * dy + h * dz));
            const penumbra = smooth(0.91, 1.06, Math.sqrt(Math.max(0, rr * rr - ray * ray)));
            const side = clamp((toward / rr) * 0.6 + 0.5);
            opacity = Math.pow(material[0], 0.92) * (0.8 + 0.17 * penumbra);
            ringLum = (0.27 + 0.6 * material[1]) * (0.2 + 0.94 * penumbra) * (0.53 + 0.6 * side);
            sheen = 0.126 * (side * side) ** 2 * material[1] * penumbra;
            ringTint = 0.025 + side * 0.034;
            hue = material[2];
          }
        }
        effect[k] = 255 * (1 - opacity);
      } else if (world === 2) {
        const h = Math.max(0, (ndl + z) * halfLength);
        const h3 = h * h * h;
        const h9 = h3 * h3 * h3;
        const glint = (h9 * h9) ** 2 * h3;
        effect[k] = 255 * (0.39 + 0.18 * glint) * glint;
      }
      const incidence = Math.max(0, ndl);
      const gain =
        ((world === 2 ? 0.9 : 1.01) * diffuse(incidence) * (1.048 - 0.048 * incidence) + 0.084 * sha) *
        shadow;
      const haze = (0.23 * edge * (0.835 + 0.165 * edge) * airLight + 0.044 * sha) * shadow;
      const side = clamp(0.47 + 0.53 * fall);
      const facing = side * side * (0.3 + 0.7 * side);
      const rim4 = (edge * edge) ** 2;
      const rim = rim4 * rim4 * rim4 * (0.105 + facing * 0.68);
      const rimTint = (0.035 + 0.18 * bounce) * rim4;
      const r = Math.sqrt((x - 0.999 * sunX) ** 2 + (y - 0.999 * sunY) ** 2);
      const slice = r * slices;
      const lo = Math.floor(slice);
      const flare = flares[lo] + (flares[lo + 1] - flares[lo]) * (slice - lo);
      const flareCore = r < 0.7 ? 1.7 * Math.exp(-r * 59) : 0;
      const distY = (y - sunY) ** 2,
        distX = Math.abs(x - sunX);
      const streak =
        distY < 0.001
          ? diffraction * Math.exp(-distY * streakFalloff - distX * 7) * 0.36 +
            Math.exp(-distY * 132 * 132 - distX * 6) * 0.22
          : 0;
      // Approximate the dynamic reflected luminance with a mid-tone so the
      // per-frame loop can use the same packed light map as the bare planets.
      const reflected = ringed ? 0.063 * (1 - Math.abs(sinLat)) ** 2 * (1 - sha) : 0;
      const limb = (0.046 + 0.11 * bounce) * edge * edge * (1 - sha);
      // Factor out the shared coefficients before projecting onto RGB.
      const clear = 1 - depth;
      const baseTint = 0.2 * ambient * clear + rimTint;
      const baseAir = haze * clear + limb;
      const edgeLight = rim * (1 - opacity) + sheen * opacity + (flareCore + 0.3 * flare) * flareScale;
      const edgeTint = ringTint * opacity + streak * flareScale;
      const edgeAir = 0.88 * flare * flareScale;
      const dust = ringLum * opacity;
      for (let ch = 0; ch < 3; ch++) {
        light[n + ch] =
          255 *
          ((skyLight[ch] + reflection[ch] * reflected) * clear +
            tint[ch] * baseTint +
            white[ch] * depth +
            air[ch] * baseAir);
        overlay[n + ch] =
          255 *
          (white[ch] * edgeLight +
            tint[ch] * edgeTint +
            air[ch] * edgeAir +
            (dustDark[ch] + (dustBright[ch] - dustDark[ch]) * hue) * dust);
      }
      light[n + 3] = 200 * (gain + 0.8 * ambient) * clear;
      overlay[n + 3] = 255 * smooth(0, 4 / size, 1 - d);
    }
  // JS reads the RGB channels with bitwise operators. Signed views keep
  // opaque RGBA texels in the int32 range without copying the mip chain.
  // Preserve each view's offset, including when falling back from Wasm.
  const byWidth = [];
  for (const level of levels)
    byWidth[level.width / 64] = new Int32Array(
      level.data.buffer,
      level.data.byteOffset,
      level.data.length
    );
  return {
    key,
    world,
    levels,
    byWidth,
    profile,
    size,
    u,
    vertical,
    light,
    overlay,
    effect,
    rows,
    draw: kernel?.draw,
  };
}
