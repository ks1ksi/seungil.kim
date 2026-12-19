import { paintCat, stride } from '../src/cheese.mjs'
import { BASE_SPEED, verticalRate, GRAVITY, JUMP, DOUBLE, SPRING } from '../src/course.mjs'
const c = document.querySelector('canvas').getContext('2d', { willReadFrequently: true })
// The game paints at 2x. For a 1x preview reduce the completed frame with
// nearest-neighbour sampling, never individual subpixel strokes.
const native = document.createElement('canvas').getContext('2d')
native.canvas.width = 192
native.canvas.height = 128
native.scale(2, 2)
native.imageSmoothingEnabled = false
window.renderFrames = (scale) => {
  const failures = [],
    feet = [],
    contacts = [],
    stray = [],
    top = [],
    weak = [],
    blurred = []
  const width = (c.canvas.width = 96 * scale)
  const height = (c.canvas.height = 64 * scale)
  const count = width * height
  c.scale(scale, scale)
  c.imageSmoothingEnabled = false
  let total = 0
  const check = (f, t, pose, velocity, landed, scarf, distance, takeoff = null, happy = false) => {
    c.clearRect(0, 0, 96, 64)
    const baseX = 51 * scale,
      baseY = 54 * scale
    const actor = scale === 1 ? native : c
    if (scale === 1) native.clearRect(0, 0, 96, 64)
    paintCat(actor, 51, 54, t, pose, velocity, landed, scarf, happy, distance, takeoff)
    if (scale === 1) c.drawImage(native.canvas, 0, 0, 96, 64)
    total++
    const data = c.getImageData(0, 0, width, height).data
    let left = width,
      right = 0,
      bottom = 0,
      hi = height
    const clusters = [],
      visited = new Set()
    function inside(i) {
      return i >= 0 && i < count && data[4 * i + 3] > 0
    }
    for (let i = 0; i < count; i++) {
      if (!inside(i)) continue
      const x = i % width,
        y = (i / width) | 0
      if (data[4 * i + 3] !== 255 && blurred.length < 5) blurred.push([pose, f, x, y, data[4 * i + 3]])
      left = Math.min(left, x)
      right = Math.max(right, x)
      hi = Math.min(hi, y)
      bottom = Math.max(bottom, y)
      if (visited.has(i)) continue
      const q = [i]
      let len = 0
      while (q.length) {
        const a = q.pop()
        if (!inside(a) || visited.has(a)) continue
        visited.add(a)
        len++
        q.push(a - width - 1, a - width, a - width + 1, a + 1, a - 1, a + width - 1, a + width, a + width + 1)
      }
      clusters.push({ len, x: x - baseX, y: y - baseY })
    }
    clusters.sort((a, b) => b.len - a.len)
    if (clusters.length > 1) stray.push([pose, f, scarf, clusters.slice(1, 3)])
    const min = pose === 'rest' ? 5 * scale : 0
    if (!clusters.length || left === 0 || right === width - 1 || hi === 0 || bottom > baseY - 1 + min)
      failures.push([pose, f, { left, right, hi, bottom: bottom - baseY }])
    if (pose === 'run') {
      const { near, back } = stride(distance, false, 0, landed)
      if (!landed && !scarf && !happy) top.push(hi)
      let on = 0
      for (const [fx, fy, bx, by] of [near, back])
        for (const [x, h] of [
          [fx, fy],
          [bx, by],
        ]) {
          if (h !== 0) continue
          on++
          const edge = baseX + x * scale + width * (baseY - 1)
          if (!inside(edge)) contacts.push([f, x, h, scarf, landed, bottom - baseY])
          if (!inside(edge - width)) weak.push([f, x, h, scarf, landed, bottom - baseY])
        }
      if (!on && !scarf && !landed) feet.push(f)
    }
  }
  for (let i = 0; i < 2; i++) {
    for (let j = 0; j < 36; j++) {
      check(j, j / BASE_SPEED, 'run', 0, 0, !!i, j)
      check(j, j / BASE_SPEED, 'run', 0, 0, !!i, j, null, true)
      check(j, j / BASE_SPEED, 'jump', -200 + j * 12, 0, !!i, j, null, true)
      for (const start of [-JUMP, -SPRING, -DOUBLE]) {
        const takeoff = {
          phase: j,
          start,
          ground: start !== -DOUBLE,
          vy: start === -DOUBLE ? -60 + 5 * j : 0,
        }
        for (let tick = 0; tick <= 8; tick++)
          check(
            j,
            j / BASE_SPEED + tick / 120,
            'jump',
            start + (tick * GRAVITY * verticalRate(1)) / 120,
            0,
            !!i,
            j,
            takeoff
          )
      }
      for (let k = 0; k <= 10; k++) check(j, j / 156, 'run', 0, 0.092 - k * 0.008333, !!i, j)
    }
    for (let j = 0; j < 120; j++)
      check(j, j / 120, 'jump', -JUMP + (j * GRAVITY * verticalRate(1)) / 120, 0, !!i, j)
    for (let j = 0; j < 120; j++) {
      check(j, j * 0.1, 'sit', 0, 0, !!i, 0)
      check(j, j * 0.1, 'rest', 0, 0, !!i, 0)
      check(j, j * 0.1, 'sit', 0, 0, !!i, 0, null, true)
      check(j, j * 0.1, 'rest', 0, 0, !!i, 0, null, true)
    }
  }
  return { total, failures, stray, feet, top, contacts, weak, blurred }
}
