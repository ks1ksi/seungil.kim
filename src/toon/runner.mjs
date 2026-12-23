// The running Cheese, drawn live. Frame names are those of the sprite sheet,
// but the phase between two frames counts too, and so does the way from one
// movement to the next.
import { live } from '../live/live.mjs'
import { V, gallop, UP, DOWN, DASH, sit, camRun } from '../live/rig.mjs'

// One drawing slower than this would cost the run its frame rate.
const LIMIT = 6
const MIX = 0.09
const moves = {
  run: (p) => [gallop(p), { mouth: 0.5 * Math.max(0, Math.sin((p + 0.04) * 6.283)) }],
  up: (p) => [UP(p), { mouth: 0.8 }],
  down: (p) => [DOWN(p), {}],
  dash: (p) => [DASH(p), { mouth: 1, glow: [1, 0.9, 0.4] }],
  sit: (p) => [sit(p), {}],
  blink: () => [sit(0), { eyes: 2 }],
  happy: () => [sit(0.2, { roll: -0.12 }), { eyes: 1, mouth: 1 }],
  hit: () => [sit(0.6, { roll: 0.2, hp: -0.08 }), { eyes: 2, mouth: 0.7 }],
}
const blend = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => blend(v, b[i], k)) : a + (b - a) * k)
const upright = ([f, u]) => {
  f = V.nrm(f)
  u = V.nrm(V.sub(u, V.mul(f, f[0] * u[0] + f[1] * u[1] + f[2] * u[2])))
  return [f, u, [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]]
}

window.cheeseRuns = async ({ software } = {}) => {
  const canvas = document.createElement('canvas')
  const look = { w: 440, h: 340, cam: camRun, rim: [0.45, 0.95, 1], ink: 2.2, dot: 5, halo: 5, outfit: 0 }
  const gpu = await live(canvas, look, { software, patience: software ? 60000 : 2500 })
  if (!gpu) return null
  let kind = ''
  let pose, from, since
  const runner = {
    canvas,
    get lost() {
      return gpu.lost()
    },
    // Width in real pixels. Phase runs from 0 to 1 and around again.
    paint(next, phase, time, width, flower) {
      const [now, face] = moves[next](phase)
      if (next !== kind) {
        const seated = moves[kind] && 'run up down dash'.includes(kind) && 'run up down dash'.includes(next)
        from = seated ? pose : null
        kind = next
        since = time
      }
      const k = from ? (time - since) / MIX : 1
      if (k >= 0 && k < 1) {
        const soft = k * k * (3 - 2 * k)
        for (const key in now) now[key] = blend(from[key], now[key], soft)
        now.HM = upright(now.HM)
      } else from = null
      pose = now
      look.outfit = flower ? 1 : 0
      look.halo = face.glow ? 7 : 5
      gpu.resize(Math.max(120, Math.min(960, Math.ceil(width / 8) * 8)))
      gpu.draw(pose, face)
      return canvas
    },
    quit: gpu.quit,
  }
  gpu.resize(440)
  const price = await gpu.cost(() => gpu.draw(gallop(0.3)))
  if (!software && price > LIMIT) return (gpu.quit(), null)
  return runner
}
