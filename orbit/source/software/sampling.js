export const clamp = (x) => Math.max(0, Math.min(1, x));
export function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Read a full RGB texel in one load. Reuse canvas storage on little-endian hosts.
export const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
export function packedPixels(data) {
  if (littleEndian) return new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const pixels = new Uint32Array(data.length / 4);
  const bytes = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let i = 0; i < pixels.length; i++) pixels[i] = bytes.getUint32(i * 4, true);
  return pixels;
}

// Build only the levels the selected disc can sample. The projection chooses
// the footprint once, including the limb and the poles.
export function surfaceLevels(image, limit) {
  let width = image.width,
    data = packedPixels(image.data);
  const levels = [];
  while (true) {
    if (width <= limit) levels.push({ width, data });
    if (width <= 64) break;
    // The delivery maps are opaque. Sum red and blue in two independent
    // 16-bit halves, then round and divide the four texels by four.
    const next = new Uint32Array(data.length / 4);
    for (let y = 0, k = 0; y < width / 4; y++)
      for (let x = 0; x < width; x += 2) {
        const n = y * 2 * width + x;
        const a = data[n],
          b = data[n + 1],
          c = data[n + width],
          d = data[n + width + 1];
        const rb = (a & 0xff00ff) + (b & 0xff00ff) + (c & 0xff00ff) + (d & 0xff00ff);
        const g = (a & 0xff00) + (b & 0xff00) + (c & 0xff00) + (d & 0xff00);
        next[k++] = (((rb + 0x020002) >> 2) & 0xff00ff) | (((g + 0x0200) >> 2) & 0xff00);
      }
    width >>= 1;
    data = next;
  }
  return levels;
}

// Integrals over the ring texture make a projected pixel a filtered interval
// instead of a single sample. This also filters the shadows cast by the rings.
export function ringProfile(belt) {
  const w = belt.width,
    sum = new Uint32Array((w + 1) * 3);
  for (let i = 0; i < w; i++)
    for (let c = 0; c < 3; c++) sum[i * 3 + c + 3] = sum[i * 3 + c] + belt.data[i * 4 + c];
  return sum;
}
export function ringSampler(sum, world, side, s) {
  const w = sum.length / 3 - 1;
  const half = Math.max(0.5, ((0.625 * w) / (side * s)) * (world === 3 ? 1.2 : 1));
  const sample = [0, 0, 0];
  return (r) => {
    if (world === 3) r = 1.82 + (r - 1.82) * 1.2;
    if (r < 1.09 || r > 2.45) return null;
    const mid = (r - 1) * 0.625 * w;
    const a = Math.max(0, Math.floor(mid - half)),
      b = Math.min(w, Math.ceil(mid + half));
    for (let c = 0; c < 3; c++) sample[c] = (sum[b * 3 + c] - sum[a * 3 + c]) / ((b - a) * 255);
    sample[0] *= smooth(1.09, 1.18, r) * (1 - smooth(2.26, 2.45, r));
    return sample;
  };
}

export function verticalCoord(v, width) {
  return Math.max(0, Math.min(width / 2 - 1.0001, v * (width / 131070) - 0.5));
}
