import { FONT, INK, dots, random, sheet, clamp } from './ink.mjs'

// Dusk, night and the bright world of a star fever.
const skies = {
  dusk: { ramp: ['#170d45', '#3d1b8a', '#a02fa0', '#ff7a5c'], dot: '#ff5fa255', rim: '#ffe07a', sun: ['#ffe45c', '#ff7a3c', '#ff4f7b'] },
  night: { ramp: ['#0b0730', '#28106b', '#6a1b9c', '#e0356f'], dot: '#ff2f7d66', rim: '#ff9ac0', sun: ['#ff9a4a', '#ff2f64', '#7a1b9c'] },
  fever: { ramp: ['#062a6e', '#0a63c9', '#18b7e8', '#9ff5ff'], dot: '#ffffff66', rim: '#ffffff', sun: ['#fff9b0', '#ffd22e', '#ff9d2e'] },
}
export function sky(name, w, h, ground, k) {
  const p = skies[name]
  // Match Scene.resize exactly. Ceil can turn 1960.0000000000002 into
  // an extra transparent column and force a full-screen resample.
  const c = sheet(Math.round(w * k), Math.round(h * k))
  c.setTransform(k, 0, 0, k, 0, 0)
  const ramp = c.createLinearGradient(0, 0, 0, ground)
  p.ramp.forEach((color, i) => ramp.addColorStop(i / (p.ramp.length - 1), color))
  c.fillStyle = ramp
  c.fillRect(0, 0, c.canvas.width / k, c.canvas.height / k)
  dots(c, w, ground, p.dot, 5, (x, y) => clamp((y - ground * 0.3) / (ground * 0.7)) * 0.75)
  const r = clamp(w * 0.17, 52, 74)
  const x = w * 0.68
  const y = ground - r - 14
  c.fillStyle = p.rim
  c.beginPath()
  c.arc(x, y, r + 3, 0, 7)
  c.fill()
  c.save()
  c.beginPath()
  c.arc(x, y, r, 0, 7)
  c.clip()
  const glow = c.createLinearGradient(0, y - r, 0, y + r)
  glow.addColorStop(0, p.sun[0])
  glow.addColorStop(1, p.sun[1])
  c.fillStyle = glow
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
  c.translate(x - r, y - r)
  dots(c, 2 * r, 2 * r, p.sun[2], 4.6, (_, v) => clamp((v - r * 0.6) / (r * 1.4)) * 0.8)
  c.restore()
  const dice = random(5)
  for (let i = 0; i < 80; i++) {
    c.fillStyle = i % 5 ? '#ffffffaa' : p.rim
    const size = dice(0.4, 1.1)
    c.fillRect(dice(0, w), dice(0, ground * 0.5), size, size)
  }
  return c.canvas
}

const paints = {
  far: { body: '#6a2fa8', edge: '#ff8fb0', lit: ['#ffd76a', '#ffb35c'] },
  near: { body: '#43208f', edge: '#46e6ff', lit: ['#46e6ff', '#ffe07a', '#ff6fae'] },
  farFever: { body: '#2f74e0', edge: '#eaffff', lit: ['#fff6a0', '#bdf6ff'] },
  nearFever: { body: '#1a45b8', edge: '#8ff4ff', lit: ['#ffffff', '#ffe95c', '#7df0ff'] },
}
// A strip that repeats sideways. Its height ends at the bottom of the stage.
export function skyline(kind, fever, depth, k) {
  const far = kind === 'far'
  const p = paints[kind + (fever ? 'Fever' : '')]
  const w = far ? 600 : 530
  const top = far ? 142 : 84
  const c = sheet(w * k, (top + depth) * k)
  c.setTransform(k, 0, 0, k, 0, top * k)
  const dice = random(far ? 11 : 23)
  const box = (x, y, bw, bh, color) => {
    c.fillStyle = color
    c.fillRect(x, y, bw, bh)
  }
  let x = 0
  while (x < w - 14) {
    let bw = Math.min(w - x, dice(16, 42))
    if (w - x - bw < 16) bw = w - x
    const bh = far ? dice(24, 66) : dice(18, 76)
    box(x, -bh, bw, bh + depth, p.body)
    box(x, -bh, bw, 1, p.edge)
    box(x, -bh, 1, bh, p.edge)
    if (dice() < 0.4) {
      box(x + bw * 0.4, -bh - 8, 1.2, 8, p.body)
      box(x + bw * 0.4 - 0.2, -bh - 9, 1.6, 1.6, p.edge)
    }
    for (let u = x + 4; u < x + bw - 3.5; u += 4.6)
      for (let v = -bh + 5; v < 0; v += 6) if (dice() < 0.33) box(u, v, 2.1, 2.8, p.lit[Math.floor(dice(0, p.lit.length))])
    x += bw
  }
  if (far) landmarks(c, w, p, box)
  return { image: c.canvas, w, top }
}
function landmarks(c, w, p, box) {
  // N Seoul Tower on Namsan.
  let x = w * 0.36
  const hill = () => {
    c.beginPath()
    c.moveTo(x - 82, 0)
    c.quadraticCurveTo(x - 21, -62, x, -61)
    c.quadraticCurveTo(x + 32, -58, x + 92, 0)
  }
  hill()
  c.fillStyle = p.body
  c.fill()
  hill()
  c.strokeStyle = p.edge
  c.lineWidth = 1
  c.stroke()
  box(x - 3, -95, 6, 36, p.body)
  box(x - 3, -95, 1, 35, p.edge)
  box(x - 7, -109, 14, 5, p.body)
  box(x - 9.5, -105, 19, 11, p.body)
  box(x - 9, -101.5, 18, 2.6, p.lit[0])
  box(x - 9.5, -105.4, 19, 1, p.edge)
  box(x - 1, -132, 2, 25, '#ff5c8a')
  c.fillStyle = '#ff5c8a'
  c.beginPath()
  c.arc(x, -133, 2.3, 0, 7)
  c.fill()
  // Lotte World Tower.
  x = w * 0.86
  c.beginPath()
  c.moveTo(x - 14, 0)
  c.quadraticCurveTo(x - 12, -88, x - 3, -136)
  c.lineTo(x - 1, -122)
  c.lineTo(x + 1, -122)
  c.lineTo(x + 3, -136)
  c.quadraticCurveTo(x + 12, -88, x + 14, 0)
  c.closePath()
  c.fillStyle = p.body
  c.fill()
  c.strokeStyle = p.edge
  c.stroke()
  for (let i = 0; i < 17; i++) box(x - 5, -115 + i * 6.7, 10, 1, p.lit[i % 2])
}

const signs = [['야옹', '#46e6ff'], ['서울', '#ff6fae'], ['치즈', '#ffe07a'], ['한강', '#8dffb0']]
export const TILE_TOP = 9
// One rooftop, drawn once at the resolution of the screen.
export function tile(kind, style, w, depth, k) {
  const c = sheet((w + 8) * k, (TILE_TOP + depth) * k)
  c.setTransform(k, 0, 0, k, 4 * k, TILE_TOP * k)
  const box = (x, y, bw, bh, color) => {
    c.fillStyle = color
    c.fillRect(x, y, bw, bh)
  }
  const ledge = (fill, stripe, h = 6) => {
    box(-1.4, -1.4, w + 2.8, h + 2.8, INK)
    box(0, 0, w, h, '#fff')
    box(0, 1.6, w, h - 1.6, fill)
    c.fillStyle = stripe
    c.save()
    c.beginPath()
    c.rect(0, 1.6, w, h - 1.6)
    c.clip()
    for (let x = 2; x < w; x += 12) {
      c.beginPath()
      c.moveTo(x + 3, 1.6)
      c.lineTo(x + 7, 1.6)
      c.lineTo(x + 4, h)
      c.lineTo(x, h)
      c.fill()
    }
    c.restore()
  }
  const kitty = (x, y, s) => {
    c.fillStyle = INK
    c.beginPath()
    c.ellipse(x, y, 4 * s, 4.6 * s, 0, 0, 7)
    c.ellipse(x, y - 5 * s, 3.2 * s, 2.9 * s, 0, 0, 7)
    c.fill()
    c.beginPath()
    for (const side of [-1, 1]) {
      c.moveTo(x + side * 3.1 * s, y - 5.4 * s)
      c.lineTo(x + side * 2.7 * s, y - 9.4 * s)
      c.lineTo(x + side * 0.6 * s, y - 7.4 * s)
    }
    c.fill()
  }
  const building = (from, x0, x1) => {
    box(x0, from, x1 - x0, depth, '#190a3a')
    const n = Math.max(1, Math.floor((x1 - x0 - 8) / 27))
    const gap = (x1 - x0 - n * 18) / (n + 1)
    for (let row = 0; from + 9 + row * 30 < depth; row++)
      for (let i = 0; i < n; i++) {
        const x = x0 + gap + i * (18 + gap)
        const y = from + 9 + row * 30
        const lit = (i * 7 + row * 5 + style * 3) % 5 < 3
        box(x, y, 18, 20, '#3d1a78')
        box(x + 1.6, y + 1.6, 14.8, 16.8, lit ? '#ff9d4a' : '#371571')
        if (lit) box(x + 1.6, y + 1.6, 14.8, 6.5, '#ffd76a')
        box(x + 8.3, y + 1.6, 1.4, 16.8, '#190a3a')
        if ((i + style + row) % 4 === 1) kitty(x + 5, y + 14.6, 0.85)
      }
  }
  const neon = (x, y, bw, bh, n) => {
    const [word, color] = signs[n % 4]
    box(x - 1.4, y - 1.4, bw + 2.8, bh + 2.8, INK)
    c.strokeStyle = color
    c.lineWidth = 1.3
    c.strokeRect(x + 0.6, y + 0.6, bw - 1.2, bh - 1.2)
    c.fillStyle = color
    c.font = bh * 0.68 + 'px ' + FONT
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(word, x + bw / 2, y + bh * 0.54)
  }
  if (kind === 'train') {
    box(4, 27, w - 8, 5, '#190a3a')
    for (let x = 22; x < w - 10; x += 46) box(x, 31, 9, depth, '#190a3a')
    const cars = w > 220 ? 2 : 1
    for (let i = 0; i < cars; i++) {
      const cw = (w - (cars - 1) * 3) / cars
      const x = i * (cw + 3)
      for (let wx = x + 15; wx < x + cw - 8; wx += (cw - 30) / 3) {
        c.beginPath()
        c.arc(wx, 25, 4, 0, 7)
        sticker2(c, '#8d7fc4')
      }
      box(x - 1.4, -1.4, cw + 2.8, 26.8, INK)
      box(x, 0, cw, 24, '#f4f7ff')
      box(x, 0, cw, 2, '#fff')
      box(x, 3, cw, 1.6, '#b9c4e8')
      box(x, 17, cw, 4, '#22b8e8')
      box(x, 21, cw, 3, '#b9c4e8')
      const n = Math.floor((cw - 8) / 17)
      const gap = (cw - n * 13) / (n + 1)
      for (let j = 0; j < n; j++) {
        const wx = x + gap + j * (13 + gap)
        box(wx - 0.8, 5.4, 14.6, 10.4, INK)
        box(wx, 6.2, 13, 8.8, '#ffd76a')
        box(wx, 6.2, 13, 3, '#fff0b0')
        if ((j + i + style) % 3 === 0) {
          c.save()
          c.beginPath()
          c.rect(wx, 6.2, 13, 8.8)
          c.clip()
          kitty(wx + 6.5, 16, 0.9)
          c.restore()
        }
      }
    }
    return c.canvas
  }
  if (kind === 'sign') {
    building(45, 8, w - 8)
    c.strokeStyle = INK
    c.lineWidth = 2.6
    c.beginPath()
    for (const x of [w * 0.2, w * 0.8]) {
      c.moveTo(x, 24)
      c.lineTo(x, 46)
    }
    c.moveTo(w * 0.2, 26)
    c.lineTo(w * 0.8, 44)
    c.moveTo(w * 0.8, 26)
    c.lineTo(w * 0.2, 44)
    c.stroke()
    const [, color] = signs[style % 4]
    box(-1.4, -1.4, w + 2.8, 27.8, INK)
    box(0, 0, w, 25, '#2a0f5c')
    c.save()
    c.translate(0, 4)
    dots(c, w, 21, color + '55', 4, (_, y) => clamp(y / 26) * 0.8)
    c.restore()
    box(0, 0, w, 3.4, color)
    box(0, 0, w, 1.4, '#fff')
    c.strokeStyle = color
    c.lineWidth = 1.3
    c.strokeRect(2, 5.4, w - 4, 17.6)
    c.fillStyle = color
    c.font = '13px ' + FONT
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(signs[style % 4][0], w / 2, 14.8)
    for (const x of [w / 2 - 24, w / 2 + 24]) paw(c, x, 15, color)
    return c.canvas
  }
  if (kind === 'upper') {
    box(-1.4, -1.4, w + 2.8, 8.8, INK)
    box(0, 0, w, 6, '#ff4f9a')
    box(0, 0, w, 1.8, '#ffd3e6')
    for (let x = 5; x < w - 4; x += 9) box(x, 3, 4.5, 1.6, '#ffe95c')
    box(w * 0.2, 7, 2, 66, INK)
    box(w * 0.8, 7, 2, 66, INK)
    return c.canvas
  }
  if (kind === 'lift') {
    box(-1.4, -1.4, w + 2.8, 15.8, INK)
    box(0, 0, w, 13, '#22b8e8')
    box(0, 0, w, 2, '#fff')
    box(0, 9, w, 4, '#1478b8')
    c.fillStyle = '#ffe95c'
    for (let x = w / 2 - 22; x < w / 2 + 24; x += 15) {
      c.beginPath()
      c.moveTo(x - 4, 8)
      c.lineTo(x, 3.6)
      c.lineTo(x + 4, 8)
      c.fill()
    }
    return c.canvas
  }
  if (kind === 'mast') {
    building(26, 10, w - 10)
    for (const x of [w * 0.28, w * 0.72]) {
      box(x - 3, -6, 6, 34, INK)
      box(x - 1.4, -6, 2.8, 34, '#8d7fc4')
    }
    return c.canvas
  }
  if (kind === 'market') {
    building(48, 4, w - 4)
    box(3, 8, w - 6, 40, '#5a1b3f')
    const n = Math.max(3, Math.round((w - 14) / 26))
    const step = (w - 14) / n
    for (let i = 0; i < n; i++) {
      const x = 7 + i * step
      box(x + 1, 15, step - 2, 33, '#ff9d4a')
      box(x + 1, 15, step - 2, 13, '#ffd76a')
      if ((i + style) % 3 === 0) kitty(x + step / 2, 42, 1.3)
      else {
        box(x + 3, 36, step - 6, 12, '#c93f4a')
        c.fillStyle = '#8dffb0'
        for (let q = x + 6; q < x + step - 5; q += 5) {
          c.beginPath()
          c.arc(q, 35.4, 2.3, 0, 7)
          c.fill()
        }
      }
    }
    // A scalloped awning.
    const m = Math.round(w / 11)
    const s = w / m
    const scallops = (grow) => {
      c.beginPath()
      c.rect(-grow, -grow, w + 2 * grow, 11 + grow)
      for (let i = 0; i < m; i++) c.moveTo((i + 1) * s, 11), c.arc((i + 0.5) * s, 11, s / 2 + grow, 0, Math.PI)
    }
    scallops(1.4)
    c.fillStyle = INK
    c.fill()
    for (let i = 0; i < m; i++) {
      c.fillStyle = i % 2 ? '#fff4e0' : style % 2 ? '#ff4f6a' : '#22b8c8'
      c.beginPath()
      c.rect(i * s, 0, s + 0.2, 11)
      c.arc((i + 0.5) * s, 11, s / 2, 0, Math.PI)
      c.fill()
    }
    box(0, 0, w, 2, '#fff')
    box(0, 2, w, 2.2, '#ffd93b')
    return c.canvas
  }
  building(8, 3, w - 3)
  ledge(kind === 'spring' ? '#46e6ff' : '#ffd93b', kind === 'spring' ? '#1478b8' : '#ff7a3c')
  if (kind === 'roof' && w > 112) neon(w * 0.5 - 20, 12, 40, 17, style)
  return c.canvas
}
function sticker2(c, fill) {
  c.fillStyle = INK
  c.fill()
  c.lineWidth = 1.4
  c.strokeStyle = fill
  c.stroke()
}
function paw(c, x, y, color) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y + 1.6, 3.4, 2.7, 0, 0, 7)
  for (const [dx, dy] of [[-3.6, -1.4], [-1.3, -3.4], [1.3, -3.4], [3.6, -1.4]]) c.moveTo(x + dx + 1.2, y + dy), c.arc(x + dx, y + dy, 1.2, 0, 7)
  c.fill()
}
// Where a second jump is needed, and the blue spring.
export function mark(c, end, y, t, spring) {
  const color = spring ? '#46e6ff' : '#ffe95c'
  for (let i = 0; i < 2; i++) {
    const lift = ((t * 1.6 + i * 0.5) % 1) * 7
    c.globalAlpha = 1 - lift / 9
    c.beginPath()
    const x = end - 15
    const v = y - 13 - i * 6 - lift
    c.moveTo(x - 7, v + 5)
    c.lineTo(x, v)
    c.lineTo(x + 7, v + 5)
    c.lineJoin = c.lineCap = 'round'
    c.strokeStyle = INK
    c.lineWidth = 5
    c.stroke()
    c.strokeStyle = color
    c.lineWidth = 2.6
    c.stroke()
  }
  c.globalAlpha = 1
  if (!spring) return
  c.fillStyle = INK
  c.fillRect(end - 31, y - 4.6, 31, 6)
  c.fillStyle = '#fff'
  c.fillRect(end - 29.6, y - 3.2, 28.2, 3.4)
  c.fillStyle = '#ff4f9a'
  for (let i = 0; i < 4; i++) c.fillRect(end - 28 + i * 7, y - 3.2, 3.5, 3.4)
}
export function barrier(c, x, y, t) {
  const blink = Math.sin(t * 9) > 0
  c.fillStyle = INK
  c.fillRect(x - 12.4, y - 12.4, 24.8, 12.8)
  c.save()
  c.beginPath()
  c.rect(x - 11, y - 11, 22, 8)
  c.clip()
  c.fillStyle = '#fff'
  c.fillRect(x - 11, y - 11, 22, 8)
  c.fillStyle = '#ff3355'
  for (let i = -1; i < 4; i++) {
    c.beginPath()
    c.moveTo(x - 9 + i * 8, y - 11)
    c.lineTo(x - 5 + i * 8, y - 11)
    c.lineTo(x - 9 + i * 8, y - 3)
    c.lineTo(x - 13 + i * 8, y - 3)
    c.fill()
  }
  c.restore()
  c.fillStyle = '#8d7fc4'
  c.fillRect(x - 9.5, y - 2.6, 4, 2.6)
  c.fillRect(x + 5.5, y - 2.6, 4, 2.6)
  c.beginPath()
  for (let i = 0; i < 8; i++) c.lineTo(x + Math.cos((i + 0.5) * 0.7854) * 8.6, y - 20 + Math.sin((i + 0.5) * 0.7854) * 8.6)
  c.closePath()
  c.lineJoin = 'round'
  c.strokeStyle = INK
  c.lineWidth = 5
  c.stroke()
  c.strokeStyle = '#fff'
  c.lineWidth = 2.4
  c.stroke()
  c.fillStyle = blink ? '#ff3355' : '#c4163c'
  c.fill()
  c.fillStyle = '#fff'
  c.fillRect(x - 1.5, y - 25, 3, 6.4)
  c.fillRect(x - 1.5, y - 17, 3, 2.8)
}
