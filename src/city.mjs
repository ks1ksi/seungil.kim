import { backStreet } from './alley.mjs'
import { rect, ramp, halo, surface, random, clamp, repeat } from './pixels.mjs'

function namsan(c, x, y, scale) {
  const dot = (dx, dy, w, h, color) =>
    rect(c, x + dx * scale, y + dy * scale, Math.max(1, w * scale), Math.max(1, h * scale), color)
  const dark = '#47377a'
  dot(-6, -6, 13, 7, '#573a76')
  dot(-3, -31, 6, 30, dark)
  dot(-2, -30, 2, 28, '#ffa48b')
  dot(0, -29, 1, 27, '#cf5983')
  dot(-5, -35, 11, 5, '#502b66')
  dot(-6, -34, 13, 2, '#f88989')
  dot(-4, -43, 9, 9, '#6e4179')
  dot(-2, -39, 2, 4, '#ed83a1')
  dot(-8, -46, 17, 6, dark)
  dot(-7, -40, 15, 2, '#ee7c8a')
  dot(-8, -45, 17, 2, '#ffce8c')
  for (let i = -6; i <= 6; i += 3) dot(i, -45, 1, 2, dark)
  dot(-9, -47, 19, 2, dark)
  dot(-7, -48, 15, 1, '#ffd8b1')
  dot(-4, -51, 9, 4, dark)
  dot(-3, -54, 7, 4, '#9e477e')
  dot(-2, -65, 5, 12, dark)
  for (let i = 56; i < 67; i += 4) dot(-2, -i, 5, 2, '#ff757e')
  dot(0, -83, 1, 19, '#913c74')
  for (let i = 66; i < 83; i += 3) dot(0, -i, 1, 2, '#ffaea3')
  dot(-1, -74, 3, 2, '#ff8794')
  dot(-1, -82, 3, 2, '#ff8291')
  halo(c, x, y - 45 * scale, 11, '#ff9d64', 0.38)
  return [x, Math.round(y - 83 * scale)]
}

function taperedTower(c, x, base, height) {
  for (let i = 0; i < height; i++) {
    const t = i / height
    const half = Math.round(9 - t * t * 4 - t * 2)
    rect(c, x - half, base - i, half * 2 + 1, 1, '#433a83')
    rect(c, x - half, base - i, 2, 1, '#b463a5')
    rect(c, x + half - 1, base - i, 2, 1, '#fc8c99')
    if (i % 3 !== 1) {
      rect(c, x - half + 3, base - i, 1, 1, '#df7eae')
      rect(c, x + half - 3, base - i, 1, 1, '#dfa0b3')
      if (half > 5) rect(c, x, base - i, 2, 1, '#846bc0')
    }
  }
  for (let i = 0; i < 8; i++) {
    rect(c, x - 3, base - height - i, 1, 1, '#704990')
    rect(c, x + 2, base - height - i, 2, 1, '#eb8db4')
    if (i < 5) rect(c, x - 2, base - height - i, 1, 1, '#bd71ae')
  }
  return [x + 2, base - height - 8]
}

function ridge(c, w, x, y, height, seed) {
  const rnd = random(seed)
  let slope = 0
  for (let i = 0; i < w; i++) {
    slope = clamp(slope + rnd(-1, 1), -2.5, 2.5)
    const px = i / w
    const mountain = Math.exp(-(((i - x) / (w * 0.135)) ** 2)) * height
    const distant = y + Math.sin(px * 20) * 7 + Math.cos(px * 50) * 2 + slope - mountain * 0.52
    const near = y + Math.sin(px * 36) * 3 + rnd(-1, 1) + slope - mountain
    rect(c, i, distant, 1, 64, '#ad6498')
    rect(c, i, near, 1, 58, '#734d91')
    if (rnd() < 0.59) rect(c, i, near - rnd(0, 2), 1, 4, '#694589')
    if (rnd() < 0.44) rect(c, i, near + rnd(4, 13), rnd(1, 3), 1, '#f2a598')
  }
}

function skyline(c, w, base, layer, seed, beacons) {
  const rnd = random(seed)
  const paint = [
    ['#985a95', '#b36896', '#804e93', '#f39b98'],
    ['#553c88', '#694592', '#48377d', '#ad639b'],
    ['#2c2966', '#393078', '#2a245c', '#7e559d'],
    ['#191848', '#27205a', '#121638', '#594690'],
  ][layer]
  const windows = ['#ffb372', '#ffdc8e', '#ff9290', '#7ed7e9', '#b69dde']
  for (let x = -6; x < w; ) {
    const width = Math.round(rnd(6 + layer * 3, 15 + layer * 6))
    const height = Math.round(rnd(8, 21 + layer * 8) + (rnd() > 0.83 ? 12 + 3 * layer : 0))
    const y = base - height
    const shade = rnd() > 0.5 ? paint[0] : paint[1]
    const shadow = Math.floor(width * rnd(0.18, 0.37))
    rect(c, x, y, width, height, shade)
    rect(c, x + width - shadow, y, shadow, height, paint[2])
    rect(c, x, y, 1, height, paint[3])
    if (rnd() < 0.64) rect(c, x + 2, y - 3, Math.floor(width / 2), 3, shade)
    if (rnd() < 0.3) {
      const h = Math.round(rnd(5, 13))
      rect(c, x + 3, y - h, 1, h, paint[2])
      rect(c, x + 3, y - h, 1, 1, '#fc7480')
      if (layer >= 2) beacons.push([x + 3, y - h])
    }
    if (rnd() < 0.41) rect(c, x, y, width - shadow, 1, paint[3])
    const win = layer >= 2 ? 2 : 1
    const inset = layer < 2 ? 1 : 2
    const dx = win + 1 + (rnd() > 0.56 ? 1 : 0)
    const dy = layer >= 3 ? 5 : layer >= 2 ? 4 : 3
    const accent = windows[Math.floor(rnd(0, windows.length))]
    const vertical = rnd() > 0.84
    if (vertical && layer > 0) rect(c, x + width - 2, y + 1, 1, height - 2, accent)
    for (let j = y + 3; j <= base - dy + 1; j += dy) {
      if (rnd() < 0.13) continue
      const lit = rnd()
      for (let i = x + inset; i < x + width - inset; i += dx) {
        if (rnd() > lit * 0.63 + 0.2) continue
        const fac = rnd()
        c.globalAlpha = rnd(0.34, 0.99)
        const tint = fac < 0.12 ? '#ffe5a5' : fac < 0.53 ? paint[3] : accent
        rect(c, i, j, win, layer === 3 ? 2 : 1, tint)
      }
    }
    c.globalAlpha = 1
    x += width + Math.floor(rnd(0, layer * 2 + 1))
  }
}

function bridge(c, w, base, rnd, glints) {
  const shade = '#342965'
  rect(c, 0, base - 2, w, 3, shade)
  rect(c, 0, base - 2, w, 1, '#ffe1a0')
  const span = 44
  for (let x = -5; x < w; x += span) {
    rect(c, x - 2, base, 5, 9, '#493076')
    rect(c, x - 3, base, 7, 2, shade)
    rect(c, x - 2, base + 2, 1, 6, '#e67b91')
    for (let i = 0; i <= span; i++) {
      const u = i / span
      const arch = Math.round(7 * (1 - 4 * u * (1 - u)))
      rect(c, x + i, base + arch, 1, 1, '#f9948b')
      if (i % 5 === 0) rect(c, x + i, base + 1, 1, arch, shade)
    }
    for (let i = 0; i < span; i += 11) {
      rect(c, x + i, base - 6, 1, 4, shade)
      rect(c, x + i - 1, base - 7, 2, 1, '#fff8c2')
      halo(c, x + i, base - 7, 5, '#ffa354', 0.48)
      glints.push([x + i, base + 7, rnd(4, 15), '#ffc076'])
    }
  }
}

export function cityScene(w, h, horizon, street) {
  const scenery = surface(w, h)
  const rnd = random(902)
  const flicker = [],
    glints = []
  const compact = w < 342
  const hill = Math.round(w * (compact ? 0.905 : 0.885))
  const peak = horizon - Math.min(29, h * 0.1)
  ridge(scenery, w, hill, horizon + 5, horizon - peak + 5, 340)
  const nt = namsan(scenery, hill, peak + 2, compact ? 0.65 : 0.845)
  flicker.push(nt)
  skyline(scenery, w, horizon + 18, 0, 146, [])
  const lt = taperedTower(scenery, Math.round(w * 0.115), horizon + 19, compact ? 55 : 71)
  flicker.push(lt)
  skyline(scenery, w, horizon + 25, 1, 712, [])
  skyline(scenery, w, horizon + 30, 2, 9181, flicker)
  const river = Math.round(horizon + 29)
  const rail = river + 9
  const surfaceGlow = ramp(scenery, 0, river, 0, street + 6, [
    '#9655a7',
    '#6c4b9a',
    '#383579',
    '#272666',
    '#211d52',
  ])
  rect(scenery, 0, river, w, h - river, surfaceGlow)
  rect(scenery, 0, river, w, 1, '#eda7a9')
  for (let i = 0; i < w * 0.17; i++) {
    const x = rnd(0, w)
    const len = Math.round(rnd(3, 19))
    const col = ['#ff759c', '#ffa871', '#80c9fc', '#d099ed', '#ffc585'][Math.floor(rnd(0, 5))]
    for (let j = 0; j < len; j++) {
      if (rnd() < 0.27) continue
      scenery.globalAlpha = Math.max(0.25, rnd(0.5, 0.9) - j / len)
      rect(scenery, x + rnd(-2, 2), river + j, rnd(1, 5), 1, col)
    }
    scenery.globalAlpha = 1
    rect(scenery, x, river - 1, rnd(1, 3), 1, col)
    halo(scenery, x, river, rnd(2, 7), col, 0.32)
  }
  bridge(scenery, w, rail, rnd, glints)
  for (let i = 0; i < w * 0.72; i++)
    rect(scenery, rnd(0, w), rnd(rail + 8, street + 10), rnd(1, 9), 1, '#9882e633')
  // A foreground strip moves a little faster than the distant Seoul skyline.
  const alley = backStreet(h, street)
  const near = surface(768, h)
  skyline(near, 768, street + 31, 3, 72031, [])
  rect(near, 0, street + 30, 768, h - street, '#15132f')
  return function paint(c, t, scroll, night) {
    c.drawImage(scenery.canvas, 0, 0)
    if (night > 0) {
      const scale = compact ? 0.65 : 0.845
      const deck = peak + 2 - 44 * scale
      c.globalAlpha = night
      halo(c, hill, deck, 13, '#78e3fd', 0.5)
      rect(c, hill - 7 * scale, deck, 14 * scale, 2, '#a9f6fb')
      rect(c, hill - 2 * scale, deck + 6 * scale, scale, 27 * scale, '#70ccf3')
      c.globalAlpha = 1
    }
    for (const [x, y] of flicker) {
      if (Math.sin(t * 3.8 + 0.12 * x) > 0.05) {
        halo(c, x, y, 5, '#ff6e76', 0.68)
        rect(c, x, y, 1, 1, '#fff1bb')
      } else rect(c, x, y, 1, 1, '#ff5583')
    }
    for (const [x, y, length, col] of glints) {
      const phase = t * 2 + x
      const span = Math.round(length * (0.86 + 0.24 * Math.sin(phase)))
      for (let i = 0; i < 4; i++) {
        const offset = Math.round(i * span * 0.25)
        c.globalAlpha = 0.25 + (1 - i / 5) * 0.58 * Math.sin(t * 2 + x + i) ** 2
        rect(c, x + Math.sin(phase + i * 2) * 2, y + offset, i + 1, 1, col)
      }
    }
    c.globalAlpha = 1
    // A short train runs across the Han with lit windows.
    const left = Math.round(((t * 18 + w * 0.5) % (w + 190)) - 110)
    for (let j = 0; j < 4; j++) {
      const x = left + j * 18
      rect(c, x, rail - 6, 17, 4, '#525584')
      rect(c, x, rail - 6, 17, 1, '#c4a5cf')
      for (let k = 0; k < 4; k++) rect(c, x + 1 + k * 4, rail - 5, 3, 2, '#ffcd8b')
    }
    rect(c, left + 70, rail - 5, 2, 2, '#ffeead')
    repeat(c, near, scroll * 0.235, w)
    alley(c, scroll, w)
  }
}
