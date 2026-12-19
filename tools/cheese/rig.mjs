// Only bundled by the offline studio. Reuse the game's complete body and leg
// animation. Switching heads must never shift the chin relative to the scarf.
import { head as currentHead } from '../../src/face.mjs'
export { coat, collar } from '../../src/face.mjs'
import { surface } from '../../src/pixels.mjs'
import { drawProfile } from './profile.mjs'
import { portrait, blit, W, H, CX, CHIN } from './portrait.mjs'

let model = null
const layers = new WeakMap()
export function wear(choice) {
  model = choice
}

export function head(c, x, y, blink = false, happy = false, mode = 'front', ear = 0) {
  if (!model) return currentHead(c, x, y, blink, happy, mode, ear)
  let heads = layers.get(model)
  if (!heads) {
    heads = new Map()
    layers.set(model, heads)
  }
  const turn = mode !== 'front'
  const tilt = model.ear ?? (mode === 'air' ? 1 : ear)
  const key = [turn, blink, happy, tilt].join('/')
  let img = heads.get(key)
  if (!img) {
    const layer = surface(W, H)
    if (turn) {
      layer.translate(CX - 11, CHIN - 21)
      drawProfile(layer, model, blink, happy, tilt)
    } else blit(layer, portrait(model.id, { ...model, blink, happy, ear: tilt }), 0, 0)
    img = layer.canvas
    heads.set(key, img)
  }
  c.drawImage(img, Math.round(x) + 11 - CX, Math.round(y) + (turn ? 19 : 22) - CHIN)
}
