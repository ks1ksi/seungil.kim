// The regular WebGL page never downloads this module. Bundle it inside the
// worker so the offline Blob worker has the same fast path without a fetch.
import binary from './raster.wasm';
import { littleEndian, packedPixels } from './sampling.js';

let module;
try {
  if (littleEndian) module = new WebAssembly.Module(binary);
} catch {
  // WebAssembly, SIMD or runtime compilation may be unavailable.
}

export function createKernel(world, size, count, rows, levels, atlas) {
  if (!module) return null;
  try {
    const { memory, __heap_base, render, reduce } = new WebAssembly.Instance(module).exports;
    let cursor = __heap_base.value;
    // Keep the textures, packed projection and output in one fixed span.
    // Do not grow memory after creating views, even when another view is cached.
    const pixels = size * size * 4;
    const width = levels ? levels[0].width : atlas.width;
    if (width < 64 || width > 2048 || width & (width - 1)) return null;
    // The smaller mip levels preceding w contain floor(w²/6) pixels
    // in total (1/8 + 1/32 + ...). Reserve the unused levels below 64.
    const offset = (w) => Math.floor((w * w) / 6);
    const maps = (offset(width) + (width * width) / 2) * 4;
    // Per projected pixel: 4 bytes for latitude and mip, 4 each for
    // light and overlay, 2 for longitude, 1 for the material effect.
    const end = cursor + maps + rows.byteLength + count * 15 + pixels;
    memory.grow(Math.ceil((end - memory.buffer.byteLength) / 65536));
    function take(Type, n) {
      const view = new Type(memory.buffer, cursor, n);
      cursor += view.byteLength;
      return view;
    }
    const texture = take(Uint32Array, maps / 4);
    const stored = [];
    for (let w = width; w >= 64; w /= 2) {
      const first = offset(w);
      const data = texture.subarray(first, first + (w * w) / 2);
      if (levels) data.set(levels[stored.length].data);
      stored.push({ width: w, data });
    }
    if (!levels) {
      stored[0].data.set(packedPixels(atlas.data));
      reduce(texture.byteOffset, width);
    }
    const spans = take(Uint32Array, rows.length);
    spans.set(rows);
    const frame = take(Uint8ClampedArray, pixels);
    const vertical = take(Uint32Array, count);
    const light = take(Uint8ClampedArray, count * 4);
    const overlay = take(Uint8ClampedArray, count * 4);
    const u = take(Uint16Array, count);
    const effect = take(Uint8ClampedArray, count);
    function draw(scroll, target) {
      render(
        world,
        size,
        texture.byteOffset,
        spans.byteOffset,
        u.byteOffset,
        vertical.byteOffset,
        light.byteOffset,
        overlay.byteOffset,
        effect.byteOffset,
        frame.byteOffset,
        scroll
      );
      // WebAssembly.Memory cannot be transferred to the main thread.
      target.set(frame);
    }
    return { draw, levels: stored, u, vertical, light, overlay, effect };
  } catch {
    // Also tolerate allocation failures, e.g. on memory-constrained devices.
    return null;
  }
}
