import { surface, random, rect, line, halo, repeat, ramp } from './pixels.mjs'

// The player can only stand on the bright edges of the foreground. Shapes
// below them are intentionally smaller, darker, and scroll at a slower rate.
function block(c, x, y, w, end, rng) {
  const warm = rng() < 0.5
  const wall = warm ? '#302450' : '#222350',
    shade = warm ? '#221b41' : '#181939'
  const trim = warm ? '#4a3260' : '#373266'
  const shadeWidth = Math.floor(w * 0.18)
  rect(c, x, y, w, end - y, shade)
  rect(c, x + shadeWidth, y, w - shadeWidth - 1, end - y, wall)
  rect(c, x + shadeWidth + 1, y + 2, 1, end - y, trim)
  rect(c, x - 1, y - 1, w + 2, 3, '#181632')
  rect(c, x - 1, y - 1, w + 2, 1, trim)
  const roof = x + Math.floor(w * 0.48)
  if (rng() > 0.46) {
    rect(c, roof, y - 5, 10, 5, shade)
    rect(c, roof + 1, y - 5, 7, 1, trim)
    for (let i = 1; i < 4; i++) rect(c, roof + 2, y - i, 6, 1, wall)
  } else {
    line(c, roof, y, roof, y - 8, '#1b173c')
    line(c, roof - 4, y - 6, roof + 5, y - 8, '#241e45')
  }
  for (let v = y + 6; v < end; v += 15) {
    for (let u = x + shadeWidth + 4; u < x + w - 7; u += 9) {
      const lit = rng() < 0.38
      const glow = rng() < 0.6 ? '#f6906b' : '#72acd9'
      rect(c, u - 1, v - 1, 8, 9, trim)
      rect(c, u, v, 6, 8, '#12132f')
      rect(c, u, v, 5, 6, lit ? glow : '#42375f')
      if (lit) {
        rect(c, u, v, 5, 2, '#6e4163')
        halo(c, u + 2, v + 3, 7, glow, 0.18)
      }
      rect(c, u + 2, v, 1, 7, shade)
      rect(c, u, v + 4, 5, 1, shade)
      rect(c, u - 1, v + 7, 8, 1, '#15132e')
    }
    rect(c, x, v + 10, w - 1, 1, shade)
  }
  if (w > 35 && rng() < 0.42) {
    const ink = warm ? '#ee6788' : '#61c0cd'
    rect(c, x + 1, y + 6, 7, 16, '#171430')
    rect(c, x + 2, y + 7, 5, 14, ink)
    rect(c, x + 3, y + 8, 3, 12, '#36234c')
    for (let j = 0; j < 3; j++) rect(c, x + 4, y + 9 + j * 4, 1, 2, ink)
    halo(c, x + 4, y + 14, 8, ink, 0.25)
  }
}

function cables(c, w, top, h) {
  const count = 8,
    span = w / count,
    ink = '#181333'
  for (let j = 0; j < count; j++) {
    const x = j * span,
      y = top + (j % 2) * 5
    rect(c, x, y - 4, 2, h - y + 5, ink)
    rect(c, x - 5, y - 1, 12, 2, ink)
    rect(c, x - 3, y + 8, 8, 1, ink)
    for (let k = 0; k < span; k++) {
      const u = k / span
      const height = y + Math.round((j % 2 ? -5 : 5) * u + 32 * u * (1 - u))
      rect(c, x + k, height, 1, 1, ink)
      rect(c, x + k, height + Math.round(3 + 8 * u * (1 - u)), 1, 1, '#191335a8')
    }
    if (j % 2) {
      rect(c, x - 5, y + 1, 4, 2, '#ffbc77')
      halo(c, x - 3, y + 3, 10, '#ff7c52', 0.46)
    }
  }
}

export function backStreet(h, ground) {
  const w = 768,
    rng = random(4411)
  const depth = h - ground
  const mid = ground + Math.round(depth * 0.4)
  const layer = surface(w, h)
  rect(layer, 0, mid, w, h - mid, '#1c183a')
  for (let x = 0; x < w; ) {
    const width = Math.floor(rng(29, 50))
    block(layer, x, mid + Math.floor(rng(-10, 12)), width, h, rng)
    x += width + Math.floor(rng(2, 6))
  }
  cables(layer, w, mid - 4, h)
  rect(
    layer,
    0,
    mid - 10,
    w,
    h - mid + 10,
    ramp(layer, 0, mid - 10, 0, h, ['#201d5400', '#17113535', '#0a092377'])
  )
  return (c, scroll, width) => repeat(c, layer, scroll * 0.46, width)
}
