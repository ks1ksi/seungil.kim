// Cheese on the ledge, drawn live instead of from pictures. home.mjs decides
// what Cheese does; this file moves every joint there without a jump.
import { live } from '../live/live.mjs'
import { perch, camHome } from '../live/rig.mjs'

const look = { w: 880, h: 930, cam: camHome, day: 1, rim: [1, 0.95, 0.72], ink: 4, dot: 8 }
// The tail is the only part that moves while Cheese just sits there.
const TAIL = [62, 670, 178, 190]
// Slower than this for one whole Cheese, and the prepared pictures win.
const LIMIT = 20
const BREATH = 5
const rest = { yaw: 0, hp: 0, roll: 0, low: 0, reach: 0, px: 0.62, py: 0.95, pz: 0.34, mouth: 0, tongue: 0 }
const acts = {
  blink: { eyes: 2 },
  smile: { roll: -0.1, eyes: 1, mouth: 1 },
  purr0: { roll: -0.22, eyes: 1 },
  purr1: { roll: 0.16, hp: 0.1, eyes: 1 },
  reach: { reach: 1, roll: -0.1, mouth: 0.9 },
  chew: { hp: -0.07, eyes: 1, mouth: 0.45 },
  shock: { yaw: 0.27, hp: -0.06, eyes: 3, mouth: 0.5 },
  want: { hp: 0.05, mouth: 0.85, eyes: 0 },
  dip0: { low: 0.36, hp: -0.42, roll: 0.05, eyes: 1, mouth: 0.6 },
  dip1: { low: 0.3, hp: -0.34, roll: -0.07, eyes: 1, mouth: 0.1 },
  lick0: { hp: 0.05, roll: 0.09, eyes: 1, tongue: 1 },
  lick1: { hp: -0.02, roll: 0.04, eyes: 1, tongue: 0.25 },
  yawn: { hp: 0.14, roll: 0.06, eyes: 2, mouth: 1.35 },
  doze: { low: 0.2, hp: -0.22, roll: 0.12, eyes: 2 },
  wave0: { reach: 1, px: 0.56, py: 1, pz: 0.52, roll: -0.14, mouth: 0.6 },
  wave1: { reach: 1, px: 0.74, py: 0.84, pz: 0.6, roll: -0.06, mouth: 0.6 },
}
// How quickly each value follows, as a spring that never overshoots much.
const speed = { reach: 17, px: 20, py: 20, pz: 20, mouth: 26, tongue: 24, low: 9, yaw: 9, hp: 9, roll: 9 }

// Read tells what is going on: { act, aim: [x, y], tail, calm, asleep }.
window.cheeseLive = async (canvas, width, read, fail, { software } = {}) => {
  const gpu = await live(canvas, look, { software, patience: software ? 60000 : 2500 })
  if (!gpu) return null
  const now = { ...rest }
  const pull = Object.fromEntries(Object.keys(rest).map((key) => [key, 0]))
  let phase = 0
  let rate = 1.4
  let air = 0
  const shown = {}
  let last = 0
  let request = 0
  let slow = 0
  let odd = false
  let again = false

  const paint = (eyes, sway, lag, breath, time, box) =>
    gpu.draw(
      perch({ ...now, yaw: 1.15 + now.yaw, hp: 0.02 + now.hp, paw: [now.px, now.py, now.pz], sway, lag, breath, wind: breath ? 0.5 : 0, time }),
      { eyes, mouth: now.mouth, tongue: now.tongue },
      box,
    )
  if (!gpu.resize(width())) return (gpu.quit(), null)
  // A small piece first, so that a slow GPU is never asked for a whole Cheese.
  if (!software && (await gpu.cost(() => paint(0, 0, 0, 0, 0, TAIL), 2)) > LIMIT) return (gpu.quit(), null)
  const price = await gpu.cost(() => paint(0, 0, 0, 0, 0))
  if (!software && price > LIMIT) return (gpu.quit(), null)
  let breathing = price < BREATH
  paint(0, 0, 0, 0, 0)

  function stop() {
    canvas.removeEventListener('webglcontextlost', stop)
    cancelAnimationFrame(request)
    request = 0
    gpu.quit()
    fail()
  }
  function step(dt, act, aim, calm) {
    const goal = { ...rest, ...act }
    // The gaze leads. An expression keeps a little of it.
    const share = act.eyes === undefined || (act.eyes === 2 && !act.low && !act.mouth) ? 1 : 0.35
    goal.yaw += aim[0] * share
    goal.hp += aim[1] * share
    // A lifted paw keeps its place while it sinks back.
    if (!act.reach) for (const key of ['px', 'py', 'pz']) goal[key] = now[key]
    for (const key in rest) {
      if (calm) {
        now[key] = goal[key]
        pull[key] = 0
        continue
      }
      const w = speed[key]
      for (let left = dt; left > 1e-6; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120)
        pull[key] += ((goal[key] - now[key]) * w * w - pull[key] * 1.7 * w) * h
        now[key] += pull[key] * h
      }
      if (Math.abs(goal[key] - now[key]) < 4e-4 && Math.abs(pull[key]) < 4e-3) ((now[key] = goal[key]), (pull[key] = 0))
    }
  }
  function tick(t) {
    request = 0
    if (gpu.lost()) return stop()
    const state = read(t)
    if (!state) return (last = 0)
    const { act, aim, tail, calm, asleep } = state
    if (!calm) request = requestAnimationFrame(tick)
    const gap = last ? (t - last) / 1000 : 1 / 60
    // Two frames out of three are plenty for a sleeping cat.
    if (asleep && !calm && (odd = !odd) && gap < 0.03) return
    last = t
    const dt = Math.min(gap, 0.05)
    const pose = acts[act] || {}
    step(dt, pose, aim, calm)
    rate += (tail - rate) * Math.min(1, dt * 7)
    phase += rate * dt
    air += dt * (asleep ? 1.5 : 2.3)
    const sway = calm ? 0 : Math.sin(phase)
    const lag = calm ? 0 : Math.sin(phase - 0.55) * Math.min(1, phase)
    const breath = calm || !breathing ? 0 : Math.sin(air) * (asleep ? 1.6 : 1)
    const resized = gpu.resize(width())
    if (gpu.lost()) return stop()
    const eyes = pose.eyes || 0
    let moved = eyes !== shown.eyes || breath !== shown.breath || calm !== shown.calm
    for (const key in now) if (now[key] !== shown[key]) moved = true
    if (moved || resized || again) {
      // WebKit may keep back a drawing that no other follows.
      again = calm && !again
      if (again) request = requestAnimationFrame(tick)
      Object.assign(shown, now)
      shown.eyes = eyes
      shown.breath = breath
      shown.calm = calm
      paint(eyes, sway, lag, breath, air)
    } else if (!calm) paint(eyes, sway, lag, breath, air, TAIL)
    // A GPU that falls behind first stops breathing, then hands over.
    if (gap < 0.2 && !asleep) slow += ((gap > 0.024 ? 1 : 0) - slow) * 0.02
    if (slow > 0.6 && !software) {
      slow = 0
      if (breathing) breathing = false
      else stop()
    }
  }
  // A static cat has no queued frame to detect a lost context.
  canvas.addEventListener('webglcontextlost', stop)
  return {
    price,
    wake() {
      if (!request) request = requestAnimationFrame(tick)
    },
  }
}
