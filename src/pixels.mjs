export function surface(width, height, alpha = true) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d', { alpha })
  ctx.imageSmoothingEnabled = false
  return ctx
}
export function random(seed) {
  let v = seed >>> 0
  return (lo = 0, hi = 1) => {
    v = (Math.imul(1664525, v) + 1013904223) >>> 0
    return lo + (hi - lo) * (v / 4294967296)
  }
}
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
export const lerp = (a, b, t) => a + (b - a) * t

export function rect(c, x, y, w, h, color) {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

export function ramp(c, x1, y1, x2, y2, colors) {
  const g = c.createLinearGradient(x1, y1, x2, y2)
  for (let i = 0; i < colors.length; i++) {
    const col = colors[i]
    if (Array.isArray(col)) g.addColorStop(col[0], col[1])
    else g.addColorStop(i / (colors.length - 1), col)
  }
  return g
}

export function halo(c, x, y, size, color, alpha = 1) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, size)
  gradient.addColorStop(0, color)
  gradient.addColorStop(1, color + '00')
  const prev = c.globalAlpha
  c.globalAlpha = prev * alpha
  rect(c, x - size, y - size, size * 2, size * 2, gradient)
  c.globalAlpha = prev
}

export function oval(c, cx, cy, rx, ry, col) {
  if (rx < 0 || ry < 0) return
  const y0 = Math.round(cy)
  const y1 = Math.round(ry)
  c.fillStyle = col
  for (let y = -y1; y <= y1; y++) {
    const x = Math.round(rx * Math.sqrt(1 - (y / (ry + 0.45)) ** 2))
    c.fillRect(Math.round(cx) - x, y0 + y, x * 2 + 1, 1)
  }
}

// Bresenham segments keep oblique lines crisp at the scene's native pixel size.
export function line(c, x0, y0, x1, y1, col, width = 1) {
  let x = Math.round(x0),
    y = Math.round(y0)
  const tx = Math.round(x1),
    ty = Math.round(y1)
  const dx = Math.abs(tx - x),
    dy = -Math.abs(ty - y)
  const sx = x < tx ? 1 : -1,
    sy = y < ty ? 1 : -1
  let e = dx + dy
  c.fillStyle = col
  for (;;) {
    c.fillRect(x, y, width, width)
    if (x === tx && y === ty) break
    const e2 = 2 * e
    if (e2 >= dy) {
      e += dy
      x += sx
    }
    if (e2 <= dx) {
      e += dx
      y += sy
    }
  }
}

export function shine(c, x, y, size, center = '#fff9da', glow = '#ffbb81') {
  rect(c, x, y - size, 1, size * 2 + 1, glow)
  rect(c, x - size, y, size * 2 + 1, 1, glow)
  rect(c, x - 1, y, 3, 1, center)
  rect(c, x, y - 1, 1, 3, center)
}

export function stamp(c, image, x, y, palette) {
  for (let j = 0; j < image.length; j++) {
    const row = image[j]
    for (let i = 0; i < row.length; i++) {
      const color = palette[row[i]]
      if (color) rect(c, x + i, y + j, 1, 1, color)
    }
  }
}

export function repeat(c, tile, offset, width, y = 0) {
  const t = tile.canvas,
    w = t.width
  const start = ((Math.round(-offset) % w) + w) % w
  for (let x = start === 0 ? 0 : start - w; x < width; x += w) c.drawImage(t, x, y)
}
