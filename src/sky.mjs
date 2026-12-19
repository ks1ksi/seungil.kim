import { surface, rect, ramp, halo, random, shine, lerp } from './pixels.mjs'

// Baked, stepped silhouettes, each built from lumpy heads and small trailing wisps.
function cloud(c, x, y, length, height, palette, rnd) {
  const puffs = [
    [0.18, 0.26],
    [0.34, 0.52],
    [0.51, 0.96],
    [0.64, 0.76],
    [0.79, 0.3],
  ]
  const shape = []
  for (const [px, scale] of puffs) {
    const center = px * length
    const r = scale * height * rnd(0.85, 1.18)
    const w = rnd(0.22, 0.32) * length * (0.5 + scale * 0.5)
    shape.push([center, w, r])
    for (let i = 0; i < 5; i++) {
      const shift = rnd(-0.93, 0.93)
      const rr = rnd(0.18, 0.45)
      shape.push([center + w * shift, w * rr, r * (Math.sqrt(1 - shift * shift) + rnd(-0.12, 0.17))])
    }
  }
  for (let i = 0; i < length; i++) {
    let top = 0
    for (const [cx, w, r] of shape) {
      const u = (i - cx) / w
      if (Math.abs(u) < 1) top = Math.max(top, r * Math.sqrt(1 - u * u))
    }
    if (top < 1) continue
    const a = Math.round(x + i)
    const b = Math.round(y - top)
    const span = Math.round(top)
    rect(c, a, b, 1, span, palette[0])
    const light = Math.round(0.35 + Math.sin(i * 0.033) * 0.7 + Math.cos(i * 0.2) * 0.62)
    if (light > 0) rect(c, a, b, 1, light, palette[1])
    const rim = Math.round(0.47 * span + 0.26 * top * Math.sin(i * 0.09))
    if (span > 2 && rim > 0) rect(c, a, y - rim, 1, rim, palette[2])
  }
  for (let i = 0; i < 14; i++) {
    const xx = rnd(-0.06, 0.99)
    const thickness = Math.min(3, Math.max(1, rnd(0.7, height * 0.15)))
    rect(
      c,
      x + length * xx,
      y + rnd(-height * 0.17, 2.5),
      rnd(3, 0.2 * length),
      thickness,
      i % 3 === 0 ? palette[1] : palette[0]
    )
  }
}

function backdrop(w, h, horizon, night) {
  const rnd = random(28549)
  const panel = surface(w, h, false)
  const g = ramp(
    panel,
    0,
    0,
    0,
    horizon + 6,
    night
      ? [
          [0, '#080c29'],
          [0.22, '#13184a'],
          [0.45, '#222575'],
          [0.6, '#323f91'],
          [0.77, '#435dac'],
          [0.9, '#7974be'],
          [1, '#ec8fab'],
        ]
      : [
          [0, '#0b1038'],
          [0.22, '#1d215d'],
          [0.45, '#37358c'],
          [0.6, '#674aab'],
          [0.77, '#be669f'],
          [0.89, '#fd988a'],
          [1, '#ffd390'],
        ]
  )
  rect(panel, 0, 0, w, h, g)
  halo(panel, w * 0.15, horizon * 0.25, w * 0.41, '#3256bd', 0.17)
  halo(panel, w * 0.32, horizon * 0.97, w * 0.6, night ? '#6bf3ff' : '#ff82bb', 0.18)
  // A diffuse diagonal band of stardust above the city.
  const flicker = []
  for (let i = 0; i < (w * horizon) / 215; i++) {
    const x = Math.round(rnd(2, w - 2)),
      y = Math.round(rnd(0, horizon * 0.84))
    const strength = rnd() ** 2
    panel.globalAlpha = Math.min(1, (0.18 + strength * 0.88) * (1.2 - y / horizon))
    if (strength > 0.91 && rnd() > 0.54) {
      const snowy = rnd() > 0.45
      halo(panel, x, y, rnd(4, 8), snowy ? '#77c9ff' : '#ffb975', 0.55)
      shine(panel, x, y, rnd() < 0.82 ? 1 : 2, '#fffcec', snowy ? '#bde4ff' : '#ffbe8f')
    } else rect(panel, x, y, 1, 1, rnd() > 0.24 ? '#f5f3ff' : '#76d9ff')
    if (strength > 0.72 && flicker.length < 30) flicker.push([x, y, rnd(0, 6.28), rnd(0.65, 2)])
  }
  panel.globalAlpha = 1
  for (let i = 0; i < w * 1.53; i++) {
    const x = rnd(0, w),
      y = horizon * (0.8 - (x / w) * 0.89 + rnd(-0.12, 0.12) + rnd(-0.12, 0.12))
    rect(panel, x, y, 1, 1, '#e1b0ff26')
  }
  const high = night ? ['#252b72', '#42468c', '#282568'] : ['#433e94', '#7961b8', '#38388d']
  const mid = night ? ['#383784', '#5467a8', '#2a2d75'] : ['#7654ac', '#d07dc0', '#634fa6']
  const low = night ? ['#494e9a', '#89a4db', '#393888'] : ['#bd68a4', '#ffac9b', '#a6559c']
  const edge = night ? ['#7372b6', '#c3a1ca', '#5751a0'] : ['#ffb284', '#ffd898', '#f1908e']
  const bank = [
    [-0.19, 0.46, 0.42, 0.12, high],
    [0.76, 0.55, 0.43, 0.108, high],
    [0.041, 0.57, 0.197, 0.032, high],
    [-0.167, 0.666, 0.458, 0.147, mid],
    [0.585, 0.695, 0.29, 0.059, mid],
    [0.738, 0.724, 0.54, 0.155, mid],
    [-0.21, 0.788, 0.55, 0.123, low],
    [0.14, 0.812, 0.212, 0.038, low],
    [0.63, 0.85, 0.55, 0.142, low],
    [-0.13, 0.9, 0.53, 0.09, edge],
    [0.35, 0.945, 0.27, 0.048, edge],
    [0.57, 0.939, 0.32, 0.061, edge],
  ]
  for (const [x, y, l, height, colors] of bank)
    cloud(panel, Math.round(x * w), Math.round(y * horizon), l * w, height * horizon, colors, rnd)

  // Small, horizontal streaks frame the playable area without obscuring the city.
  for (let i = 0; i < 44; i++) {
    const u = rnd(),
      v = 0.66 + rnd() * 0.28
    if (v > 0.71 || u < 0.24 || u > 0.74)
      rect(
        panel,
        u * w,
        v * horizon,
        rnd(2, 21),
        1,
        night ? '#a9cfff63' : v > 0.86 ? '#ffcd92ab' : '#ee96b566'
      )
  }
  return { panel, flicker }
}

export function skyScene(w, h, horizon) {
  const { panel, flicker } = backdrop(w, h, horizon, false)
  let midnight
  return function paint(c, t, night) {
    if (night < 1) c.drawImage(panel.canvas, 0, 0)
    if (night > 0) {
      midnight ??= backdrop(w, h, horizon, true).panel
      c.globalAlpha = night
      c.drawImage(midnight.canvas, 0, 0)
      c.globalAlpha = 1
    }
    for (const [x, y, phase, speed] of flicker) {
      const phaseT = Math.sin(t * speed + phase)
      c.globalAlpha = phaseT * phaseT * 0.92
      if (phaseT > 0.94) shine(c, x, y, 2, '#fffce1', '#9fcfff')
      else rect(c, x, y, 1, 1, '#fff8d9')
    }
    c.globalAlpha = 1
    const meteor = (t + 7.5) % 10.8
    if (meteor > 1.15) return
    const x = lerp(w * 0.78, w * 0.52, meteor / 1.15)
    const y = 0.46 * (w * 0.78 - x) + 8
    const weight = Math.sin((meteor / 1.15) * Math.PI)
    for (let i = 1; i <= 35; i++) {
      c.globalAlpha = weight * (1 - i / 36)
      rect(c, x + i, y - i * 0.46, 1, 1, '#c6eaff')
    }
    c.globalAlpha = weight
    shine(c, x, y, 2, '#fffce1', '#addfff')
    c.globalAlpha = 1
  }
}
