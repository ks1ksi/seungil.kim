// Shared drawing for the cel-shaded stage: ink outlines, halftone and lettering.
export const INK = '#1d1036'
// The Korean letters are a separate file, loaded with the artwork.
export const FONT = 'Letters,Hangul,sans-serif'
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a, b, k) => a + (b - a) * k
export const easeOut = (x) => 1 - (1 - clamp(x)) ** 3
export const pop = (x) => {
  const k = clamp(x) - 1
  return 1 + 2.7 * k ** 3 + 1.7 * k ** 2
}
export function random(seed) {
  let n = seed >>> 0
  return (a = 0, b = 1) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return a + (n / 4294967296) * (b - a)
  }
}
export function sheet(w, h) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(w))
  canvas.height = Math.max(1, Math.ceil(h))
  return canvas.getContext('2d')
}
export function star(c, x, y, r, inner = 0.5, points = 5, turn = -Math.PI / 2) {
  c.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const k = i % 2 ? r * inner : r
    const a = turn + (i * Math.PI) / points
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k)
  }
  c.closePath()
}
// A sticker: ink, white rim, colour.
export function sticker(c, fill, rim = 2, ink = 1.4) {
  c.lineJoin = 'round'
  c.strokeStyle = INK
  c.lineWidth = (rim + ink) * 2
  c.stroke()
  if (rim) {
    c.strokeStyle = '#fff'
    c.lineWidth = rim * 2
    c.stroke()
  }
  c.fillStyle = fill
  c.fill()
}
export function dots(c, w, h, color, step, size) {
  c.fillStyle = color
  c.beginPath()
  let row = 0
  for (let y = -step; y < h + step; y += step / 2, row++)
    for (let x = (row % 2) * step * 0.5; x < w + step; x += step) {
      const k = size(x, y)
      if (k < 0.05) continue
      c.moveTo(x + k * step * 0.52, y)
      c.arc(x, y, k * step * 0.52, 0, 7)
    }
  c.fill()
}
export function text(c, words, x, y, size, o = {}) {
  c.save()
  c.translate(x, y)
  c.rotate(o.turn || 0)
  c.transform(o.scale ?? 1, 0, (o.slant ?? -0.16) * (o.scale ?? 1), o.scale ?? 1, 0, 0)
  c.font = size + 'px ' + FONT
  c.textAlign = o.align || 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.globalAlpha = o.alpha ?? 1
  if (o.halo) {
    c.lineWidth = size * 0.38
    c.strokeStyle = o.halo
    c.strokeText(words, 0, 0, o.width)
  }
  c.lineWidth = size * 0.24
  c.strokeStyle = INK
  c.strokeText(words, 0, 0, o.width)
  if (o.shade) {
    c.fillStyle = o.shade
    c.fillText(words, size * 0.05, size * 0.06, o.width)
  }
  c.fillStyle = o.color || '#fff'
  c.fillText(words, 0, 0, o.width)
  c.restore()
}
export function starIcon(c) {
  const n = c.canvas.width
  c.clearRect(0, 0, n, n)
  star(c, n / 2, n * 0.53, n * 0.36, 0.52)
  sticker(c, '#ffd93b', 0, n * 0.07)
}
export function scarfIcon(c, flower) {
  const { width: w, height: h } = c.canvas
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.clearRect(0, 0, w, h)
  c.setTransform(w / 42, 0, 0, h / 36, 0, 0)
  const [main, dark, mark] = flower ? ['#ffcc33', '#e39a1c', '#fff'] : ['#ed213d', '#a50f35', '#ffd959']
  c.beginPath()
  c.moveTo(17, 14)
  c.lineTo(10, 31)
  c.lineTo(18, 33)
  c.lineTo(22, 18)
  c.lineTo(27, 32)
  c.lineTo(34, 29)
  c.lineTo(26, 13)
  c.closePath()
  sticker(c, dark, 1, 1.6)
  c.beginPath()
  c.ellipse(21, 11, 15, 7, 0, 0, 7)
  sticker(c, main, 1, 1.6)
  c.fillStyle = mark
  if (flower) for (const [x, y] of [[12, 11], [21, 13], [30, 10], [15, 25], [29, 25]]) star(c, x, y, 3, 0.5), c.fill()
  else {
    for (const x of [12, 20, 28]) c.fillRect(x, 5.5, 2, 11)
    c.fillRect(8, 10, 26, 1.8)
    c.fillRect(11, 26, 8, 2.4)
    c.fillRect(25, 25, 8, 2.4)
  }
}
