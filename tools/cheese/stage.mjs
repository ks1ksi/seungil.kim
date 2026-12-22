import { Scene as Pixels } from '../../src/scene.mjs'

// The studio previews pixel cats, so its game keeps the pixel rooftops.
export class Scene extends Pixels {
  ready = true
  load() {}
  prepare() {}
  busy() {
    return false
  }
  setFlower(value) {
    this.flower = value
  }
  clear() {
    this.bursts.length = 0
  }
}
