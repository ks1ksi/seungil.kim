// Build-only, lossless PNGs for the generated canvas art. Use a palette
// only if *every* RGBA value fits, including transparent pixels. Large
// backgrounds use RGBA scanlines with an exact horizontal difference filter.
import { deflateSync } from 'node:zlib'

function chunk(type, payload = Buffer.alloc(0)) {
  const out = Buffer.alloc(payload.length + 12)
  out.writeUInt32BE(payload.length)
  out.write(type, 4)
  payload.copy(out, 8)
  // PNG's CRC covers the tag and payload. Also works on Node 20.
  let crc = -1
  for (const byte of out.subarray(4, -4)) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  out.writeUInt32BE(~crc >>> 0, out.length - 4)
  return out
}

export function png({ width, height, data }) {
  const pixels = Buffer.from(data, 'base64')
  if (pixels.length !== width * height * 4) throw new Error('Incomplete canvas pixels')
  const palette = new Map()
  for (let i = 0; i < pixels.length && palette.size <= 256; i += 4) {
    const color = pixels.readUInt32BE(i)
    if (!palette.has(color)) palette.set(color, palette.size)
  }
  const indexed = palette.size <= 256
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = indexed ? 3 : 6
  const chunks = [Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header)]
  if (indexed) {
    const rgb = Buffer.alloc(3 * palette.size)
    const alpha = Buffer.alloc(palette.size)
    for (const [color, index] of palette) {
      rgb.writeUIntBE(color >>> 8, index * 3, 3)
      alpha[index] = color & 255
    }
    chunks.push(chunk('PLTE', rgb), chunk('tRNS', alpha))
  }
  const rows = Buffer.alloc((width * (indexed ? 1 : 4) + 1) * height)
  let pos = 0
  for (let y = 0; y < height; y++) {
    rows[pos++] = indexed ? 0 : 1
    const start = y * width * 4
    const end = start + width * 4
    if (indexed) {
      for (let i = start; i < end; i += 4) rows[pos++] = palette.get(pixels.readUInt32BE(i))
    } else {
      for (let i = start; i < end; i++) rows[pos++] = pixels[i] - (i < start + 4 ? 0 : pixels[i - 4])
    }
  }
  chunks.push(chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND'))
  return Buffer.concat(chunks)
}
