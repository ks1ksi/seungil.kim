import { tabby, CHIN, CX, HERO, UNIT } from './tabby.mjs'
import { sitting, resting, kerchief } from './coat.mjs'

// Read the finished artwork once at build time. No canvas readback at runtime.
function raster(context) {
  const { width, height } = context.canvas
  const { data } = context.getImageData(0, 0, width, height)
  return Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (_, x) => {
      const i = 4 * (y * width + x)
      if (!data[i + 3]) return null
      return '#' + ((1 << 24) + (data[i] << 16) + (data[i + 1] << 8) + data[i + 2]).toString(16).slice(1)
    })
  )
}

// Identical pixel rows are stored just once across poses and expressions.
export function faceAtlas() {
  const palette = {}
  const symbols = new Map()
  const lines = []
  const frames = []
  function encode(rows) {
    return rows.map((pixels) => {
      const row = pixels
        .map((rgb) => {
          if (!rgb) return '.'
          if (!symbols.has(rgb)) {
            const key = String.fromCharCode(65 + symbols.size)
            symbols.set(rgb, key)
            palette[key] = rgb
          }
          return symbols.get(rgb)
        })
        .join('')
      const index = lines.indexOf(row)
      return index === -1 ? lines.push(row) - 1 : index
    })
  }
  for (const [mode, ear] of [
    ['front', 0],
    ['front', 1],
    ['front', 2],
    ['side', 0],
    ['air', 0],
  ]) {
    for (const emotion of ['normal', 'blink', 'smile']) {
      frames.push(encode(tabby(mode, ear, emotion).rows))
    }
  }
  const parts = {
    sit: encode(raster(sitting())),
    rest: encode(raster(resting())),
    plaid: encode(raster(kerchief(false))),
    flower: encode(raster(kerchief(true))),
  }
  return { id: HERO, unit: UNIT, cx: CX, chin: CHIN, palette, lines, frames, parts }
}
