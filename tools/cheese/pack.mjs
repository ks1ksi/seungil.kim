import { surface } from '../../src/pixels.mjs'
import { head, wear } from './rig.mjs'
import { BRAND } from './mark.mjs'
import { W, H, CHIN, CX } from './portrait.mjs'

// Build the chosen look into a small indexed sprite set. Identical pixel rows
// are stored just once across the five poses and three expressions.
export function faceAtlas() {
  const palette = {}
  const symbols = new Map()
  const lines = []
  const frames = []
  const c = surface(W, H)
  wear({ id: BRAND })
  for (const [mode, ear] of [
    ['front', 0],
    ['front', 1],
    ['front', 2],
    ['side', 0],
    ['air', 0],
  ]) {
    for (const emotion of ['normal', 'blink', 'smile']) {
      c.clearRect(0, 0, W, H)
      head(
        c,
        CX - 11,
        CHIN - (mode === 'front' ? 22 : 19),
        emotion === 'blink',
        emotion === 'smile',
        mode,
        ear
      )
      const px = c.getImageData(0, 0, W, H).data
      const frame = []
      for (let y = 0; y < H; y++) {
        let row = ''
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4
          if (!px[i + 3]) {
            row += '.'
            continue
          }
          const rgb = '#' + ((1 << 24) + (px[i] << 16) + (px[i + 1] << 8) + px[i + 2]).toString(16).slice(1)
          if (!symbols.has(rgb)) {
            const key = String.fromCharCode(65 + symbols.size)
            symbols.set(rgb, key)
            palette[key] = rgb
          }
          row += symbols.get(rgb)
        }
        let index = lines.indexOf(row)
        if (index === -1) index = lines.push(row) - 1
        frame.push(index)
      }
      frames.push(frame)
    }
  }
  return { id: BRAND, w: W, h: H, cx: CX, chin: CHIN, palette, lines, frames }
}
