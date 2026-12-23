import { STEP } from './run.mjs'

// Quantize the accumulated time to the nearest tick. At 120 Hz consecutive
// timestamps often alternate between 8.3 and 8.4 ms. Comparing a single
// interval with 1/120 would incorrectly drop the 8.3 ms frames.
//
// Displays that are not a multiple of 120 Hz fall between two ticks. The
// remainder says how far, and drawing shifts the picture by as much.
export class Cadence {
  constructor() {
    this.reset()
  }
  reset() {
    this.remainder = 0
    this.elapsed = 0
    this.steps = 0
    this.resume()
  }
  resume() {
    this.last = null
  }
  update(now, playing) {
    const elapsed = this.last === null ? 0 : Math.min(0.1, Math.max(0, (now - this.last) * 0.001))
    const ticks = playing ? Math.round((this.remainder + elapsed) / STEP) : 0
    if (this.last !== null && (playing ? elapsed < 1 / 200 : elapsed < 1 / 30 - 0.001)) return false
    this.last = now
    this.elapsed = elapsed
    this.steps = ticks
    if (playing) this.remainder += elapsed - ticks * STEP
    return true
  }
}
