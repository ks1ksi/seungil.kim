import { rect, line, stamp, halo, oval, surface, random, ramp } from './pixels.mjs'
import { makeRoof, signs, DEPTH, ROOF_TOP as top } from './roofs.mjs'

const edge = '#141031'
const paw = [
  '..##..##..',
  '..##..##..',
  '##......##',
  '##..##..##',
  '...####...',
  '..######..',
  '.########.',
  '.########.',
  '..##..##..',
]
const pointer = ['....##....', '...####...', '..######..', '.###..###.', '###....###']
// Recessed workshop walls sit in shadow beneath billboards and shops.
function lowerFloors(c, width, y, seed) {
  const end = DEPTH + top
  const rnd = random(1718 + seed * 77 + width)
  rect(c, 3, y, width - 2, end - y, edge)
  rect(c, 5, y + 2, width - 6, end - y, '#272041')
  for (let floor = y + 6; floor < end; floor += 27) {
    rect(c, 3, floor - 6, width - 2, 3, '#211936')
    rect(c, 4, floor - 4, width - 4, 1, '#473261')
    const count = Math.floor((width - 9) / 21)
    const left = Math.round((width - count * 21) / 2) + 5
    for (let j = 0; j < count; j++) {
      const x = left + j * 21
      rect(c, x - 2, floor - 1, 18, 16, '#42305c')
      rect(c, x - 1, floor, 16, 16, '#14112e')
      const on = rnd() > 0.5
      rect(c, x, floor + 1, 14, 12, on ? ramp(c, 0, floor, 0, floor + 12, ['#9b4875', '#fbad6c']) : '#393361')
      if (on) {
        rect(c, x, floor + 1, 3, 12, '#713451')
        rect(c, x + 10, floor + 1, 4, 12, '#813656')
        halo(c, x + 6, floor + 7, 13, '#fb7861', 0.13)
      } else {
        for (let a = 2; a < 11; a += 3) rect(c, x, floor + a, 14, 1, '#272452')
      }
      rect(c, x + 6, floor + 1, 2, 13, '#201632')
      rect(c, x, floor + 3, 14, 1, '#302146')
      rect(c, x - 2, floor + 15, 18, 2, '#18112f')
    }
  }
}

// A row of warmly lit stalls with fabric awnings. The walking surface is
// always the continuous, pale edge, even on the shorter stepped signs.
function market(c, width, style) {
  const x = 2,
    y = top,
    rnd = random(style * 531 + 90)
  rect(c, x + 3, y + 6, width - 6, DEPTH, edge)
  const red = style % 3 !== 0
  const dark = red ? '#a63d63' : '#18548a',
    light = red ? '#fa6e67' : '#52c4d1'
  for (let i = 6; i < width - 23; i += 28) {
    rect(c, i, y + 14, 25, 43, '#352350')
    rect(c, i + 2, y + 16, 21, 38, ramp(c, 0, y + 16, 0, y + 53, ['#ffdc8c', '#f48064', '#914371']))
    rect(c, i + 11, y + 16, 2, 39, '#56304e')
    rect(c, i + 1, y + 23, 23, 2, '#6c3e62')
    for (let j = 0; j < 6; j++) {
      const h = rnd(3, 10)
      rect(c, i + 2 + j * 3, y + 52 - h, 2, h, '#733654')
    }
    rect(c, i, y + 52, 25, 5, '#442349')
    rect(c, i, y + 52, 25, 1, '#efa476')
  }
  rect(c, 0, y, width + 4, 15, edge)
  const count = Math.ceil(width / 9)
  for (let i = 0; i < count; i++) {
    const a = x + Math.floor((width * i) / count),
      b = x + Math.floor((width * (i + 1)) / count)
    rect(c, a, y + 2, b - a, 9, i % 2 ? '#fbc392' : light)
    rect(c, a, y + 8, b - a, 5, i % 2 ? '#ca8074' : dark)
    rect(c, a + 1, y + 12, b - a - 2, 2, i % 2 ? '#ca8074' : dark)
    rect(c, a + 1, y + 3, 1, 4, '#ffe3aa8c')
  }
  rect(c, 1, y, width + 2, 2, '#fff1bb')
  rect(c, 2, y + 7, width, 1, '#fff1b659')
  for (let i = 18; i < width - 8; i += 52) {
    rect(c, i, y + 14, 1, 7, edge)
    rect(c, i - 3, y + 19, 7, 11, '#832548')
    rect(c, i - 4, y + 20, 9, 8, '#c53256')
    rect(c, i - 3, y + 20, 7, 7, '#ff8b52')
    rect(c, i - 2, y + 20, 2, 7, '#ffec9d')
    rect(c, i - 3, y + 23, 7, 1, '#eb5148')
    rect(c, i - 2, y + 29, 5, 2, '#432045')
    rect(c, i, y + 31, 1, 5, '#eb5551')
    halo(c, i, y + 23, 13, '#ff9857', 0.43)
  }
  lowerFloors(c, width, y + 59, style)
}

// Seoul commuter car, a striped line indicator and one curious passenger.
function train(c, width, style) {
  const rnd = random(style * 84 + 11),
    y = top
  const stripe = ['#26b18c', '#36a6cf', '#d65b55'][style % 3]
  const cars = width > 210 ? 2 : 1
  rect(c, 1, y + 42, width + 2, 10, edge)
  rect(c, 1, y + 42, width + 2, 1, '#746493')
  rect(c, 3, y + 46, width - 2, 2, '#423563')
  for (let i = 16; i < width - 30; i += 93) {
    rect(c, i, y + 52, 17, DEPTH, edge)
    rect(c, i + 2, y + 54, 8, DEPTH, '#332855')
    rect(c, i + 2, y + 54, 2, DEPTH, '#4b3d70')
    for (let j = 0; j < 10; j++) rect(c, i - 9 + j, y + 51 + j, 35 - 2 * j, 1, j < 3 ? '#372855' : edge)
    rect(c, i + 3, y + 62, 10, 2, '#483768')
    rect(c, i + 7, y + 53, 3, 1, '#ffc174')
    halo(c, i + 8, y + 54, 7, '#ff945c', 0.38)
  }
  for (let j = 0; j < cars; j++) {
    const x = 2 + Math.floor((j * width) / cars),
      w = Math.floor(((j + 1) * width) / cars) - x + 2
    rect(c, x, y + 3, w, 34, edge)
    rect(c, x + 2, y + 1, w - 4, 36, edge)
    rect(c, x + 3, y + 2, w - 6, 32, '#938cb3')
    rect(c, x + 3, y + 2, w - 6, 5, '#c1b8cf')
    rect(c, x + 2, y + 7, w - 4, 17, '#413f70')
    rect(c, x + 2, y + 24, w - 4, 5, stripe)
    rect(c, x + 2, y + 24, w - 4, 1, '#fffee15e')
    rect(c, x + 2, y + 33, w - 4, 2, '#474270')
    rect(c, x + 7, y + 3, w - 18, 1, '#fff2e1')
    for (let k = 0; k < 2; k++) {
      const axle = x + (k ? w - 32 : 14)
      rect(c, axle - 5, y + 35, 27, 5, edge)
      for (const dx of [0, 15]) {
        oval(c, axle + dx, y + 38, 4, 4, edge)
        oval(c, axle + dx, y + 38, 2, 2, '#494575')
      }
    }
    const sections = Math.max(3, Math.floor((w - 16) / 23))
    const space = Math.floor((w - 14) / sections)
    const fan = Math.floor(sections / 2)
    for (let i = 0; i < sections; i++) {
      const left = x + 7 + i * space,
        window = space - 4
      const door = i !== fan && i % 3 === 1
      if (door) {
        rect(c, left - 2, y + 5, window + 4, 29, '#3e355f')
        rect(c, left - 1, y + 6, window + 2, 27, '#9d96be')
        rect(c, left - 1, y + 24, window + 2, 5, stripe)
      }
      rect(c, left - 1, y + 8, window + 2, 15, '#201a42')
      rect(c, left, y + 9, window, 13, ramp(c, 0, y + 9, 0, y + 21, ['#ffefb2', '#ffbc80']))
      const mid = left + Math.floor(window / 2)
      if (door) {
        rect(c, mid - 1, y + 5, 2, 29, '#463653')
        rect(c, mid, y + 9, 1, 12, '#776187')
      } else if (i === fan) {
        const a = mid - 5,
          b = y + 14
        stamp(
          c,
          [
            '#.......#',
            '##.....##',
            '#########',
            '#########',
            '#.#####.#',
            '#########',
            '.#######.',
            '..#####..',
          ],
          a,
          b,
          { '#': '#452541' }
        )
        rect(c, a + 2, b + 4, 1, 1, '#ffe698')
        rect(c, a + 6, b + 4, 1, 1, '#ffe698')
      } else {
        for (let k = 0; k < 2; k++) {
          const px = left + rnd(2, window - 3),
            py = y + rnd(16, 20)
          oval(c, px, py, 2, 2, '#613758')
          rect(c, px - 3, py + 2, 7, y + 20 - py, '#613758')
        }
        rect(c, mid, y + 9, 1, 13, '#754a65')
      }
      rect(c, left, y + 9, window, 1, '#fff5cc')
    }
    rect(c, x + w - 4, y + 25, 3, 3, '#ffef94')
    halo(c, x + w - 2, y + 26, 8, '#ffed9f', 0.45)
    rect(c, x + 1, y + 25, 2, 3, '#ff6372')
  }
  rect(c, 0, y, width + 4, 2, edge)
  rect(c, 1, y, width + 2, 1, '#fff4ca')
}

function neon(c, width, style, kind) {
  const y = top,
    lift = kind === 'lift',
    high = kind === 'upper'
  const pink = style % 2 && !high && !lift
  const light = high ? '#ffdf75' : pink ? '#ffa0cc' : '#8bfaff'
  const ink = high ? '#e38946' : pink ? '#ce4686' : '#497eda'
  const h = high || lift ? 13 : 24
  if (!lift && !high) {
    for (const i of [12, width - 14]) {
      rect(c, i, y + 14, 5, 108, edge)
      rect(c, i + 1, y + 16, 2, 99, '#463264')
    }
    rect(c, 9, y + 29, width - 15, 3, edge)
    line(c, 13, y + 63, width - 12, y + 30, edge, 3)
    line(c, 13, y + 30, width - 12, y + 63, edge, 3)
    for (const xx of [14, width - 12]) {
      rect(c, xx - 2, y + 27, 5, 5, '#3c335e')
      rect(c, xx, y + 29, 1, 1, '#c9888c')
    }
    lowerFloors(c, width, y + 49, style)
  } else if (high) {
    for (const xx of [15, width - 9]) {
      rect(c, xx, y + 7, 4, 66, edge)
      rect(c, xx + 1, y + 7, 1, 66, '#624461')
      line(c, xx + 1, y + 28, xx + (xx < 20 ? 14 : -12), y + 9, edge, 2)
      rect(c, xx - 2, y + 68, 8, 5, edge)
    }
  } else {
    // Pistons slide inside the static cylinder mounted on the building.
    for (const xx of [20, width - 23]) {
      rect(c, xx, y + 12, 7, 50, edge)
      rect(c, xx + 2, y + 12, 3, 50, '#6a6993')
      rect(c, xx + 2, y + 12, 1, 50, '#aea1be')
    }
  }
  rect(c, 0, y, width + 4, h, edge)
  rect(c, 1, y + 1, width + 2, h - 3, ink)
  rect(c, 2, y + 2, width, h - 5, high ? '#68334b' : pink ? '#542657' : '#272659')
  rect(c, 1, y, width + 2, 1, '#fff3c9')
  rect(c, 1, y + 1, width + 2, 1, light)
  const mid = Math.floor(width / 2) + 2
  if (lift || high) {
    for (let i = 12; i < width - 2; i += 17) {
      stamp(c, pointer, i - 5, y + 4, { '#': light })
      if (lift) rect(c, i - 4, y + 11, 8, 2, ink)
    }
  } else {
    stamp(c, signs[pink ? 0 : 1], mid - 9, y + 6, { '#': light })
    for (const dx of [-1, 1]) stamp(c, paw, mid - 5 + dx * 23, y + 7, { '#': light })
    halo(c, mid, y + 11, 24, light, 0.16)
  }
}

export function makeTile(kind, style, width) {
  if (kind === 'roof' || kind === 'spring') return makeRoof(style, width)
  const c = surface(width + 4, top + DEPTH)
  if (kind === 'foundation') {
    for (const x of [20, width - 23]) {
      rect(c, x - 3, top, 13, 32, edge)
      rect(c, x - 1, top + 2, 9, 27, '#423862')
      rect(c, x, top + 2, 2, 27, '#5c527a')
      for (let j = 4; j < 22; j += 7) rect(c, x - 3, top + j, 13, 2, '#1c1538')
    }
    lowerFloors(c, width, top + 24, style)
    return c.canvas
  }
  if (kind === 'market') market(c, width, style)
  else if (kind === 'train') train(c, width, style)
  else neon(c, width, style, kind)
  return c.canvas
}

let barricade
export function warning(c, x, y, t) {
  if (!barricade) {
    const art = surface(35, 37)
    drawBarrier(art, 17, 37)
    barricade = art.canvas
  }
  halo(c, x, y - 21, 35, '#ff2036', 0.58 + 0.23 * Math.sin(t * 6))
  c.drawImage(barricade, x - 17, y - 37)
}

function drawBarrier(c, x, y) {
  // A solid silhouette, reflective tape and a steady white centre keep the
  // warning legible against both the sunset and illuminated train windows.
  for (const d of [-1, 1]) {
    rect(c, x + d * 9 - 4, y - 3, 9, 3, edge)
    rect(c, x + d * 9 - 3, y - 21, 7, 20, edge)
    rect(c, x + d * 9 - 1, y - 8, 3, 5, '#ffad27')
    rect(c, x + d * 13 - 3, y - 22, 7, 7, edge)
    rect(c, x + d * 13 - 1, y - 20, 3, 3, '#ffda49')
  }
  rect(c, x - 17, y - 17, 35, 13, edge)
  rect(c, x - 15, y - 15, 31, 9, '#fb183a')
  for (let j = 0; j < 9; j++) {
    const dx = Math.floor(j / 2)
    for (let i = -11; i < 15; i += 11) rect(c, x + i - dx, y - 15 + j, 5, 1, '#ffffee')
  }
  // Octagonal beacon with a fixed outline. Only its outer glow pulses.
  for (const [size, cut, col] of [
    [10, 5, edge],
    [8, 4, '#fffbe6'],
    [7, 3, '#ee1136'],
  ]) {
    for (let dy = -size; dy <= size; dy++) {
      const dx = size - Math.max(0, Math.abs(dy) - size + cut)
      rect(c, x - dx, y - 26 + dy, 2 * dx + 1, 1, col)
    }
  }
  rect(c, x - 1, y - 31, 3, 7, '#ffffff')
  rect(c, x - 1, y - 23, 3, 3, '#ffffff')
}

export function launchMark(c, end, y, t, spring = false) {
  const x = end - 43
  const sky = spring ? '#8effef' : '#fff1b0',
    shade = spring ? '#2483ba' : '#cf6163'
  rect(c, x - 1, y - 2, 43, 9, edge)
  rect(c, x, y - 1, 41, 6, shade)
  rect(c, x, y - 1, 41, 2, sky)
  for (let i = 0; i < 5; i++) rect(c, x + i * 8 + 1, y + 2, 4, 2, edge)
  const lift = 1 + Math.round(Math.sin(t * 5) * 1.5)
  const h = spring ? 1 : 2
  for (let i = 0; i < h; i++) {
    const pos = y - 11 - lift - 7 * i
    stamp(c, pointer, x + 17, pos + 1, { '#': edge })
    stamp(c, pointer, x + 17, pos, { '#': sky })
  }
  halo(c, x + 22, y - 3, 17, sky, 0.2)
}
