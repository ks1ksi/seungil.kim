import { rect, ramp, line, halo, oval, surface, random, stamp } from './pixels.mjs'

function condenser(c, x, y) {
  rect(c, x - 1, y - 14, 23, 14, '#151536')
  rect(c, x, y - 13, 21, 11, '#555080')
  rect(c, x + 1, y - 12, 18, 10, '#393969')
  rect(c, x - 1, y - 14, 23, 1, '#9282b8')
  rect(c, x + 1, y - 12, 1, 9, '#666491')
  oval(c, x + 8, y - 8, 4, 4, '#242451')
  for (let i = 0; i < 5; i++) rect(c, x + 4, y - 12 + i * 2, 10, 1, '#4b4d78')
  rect(c, x + 15, y - 11, 3, 2, '#92819f')
  rect(c, x + 3, y - 1, 15, 1, '#50466b')
}

function bush(c, x, y, rnd) {
  rect(c, x - 3, y - 6, 7, 6, '#87446f')
  rect(c, x - 4, y - 7, 9, 2, '#c16579')
  rect(c, x - 2, y - 5, 1, 5, '#b76079')
  for (let i = 0; i < 8; i++) {
    const xx = x + rnd(-5, 6),
      yy = y - rnd(9, 16)
    line(c, x, y - 8, xx, yy, '#154762', 2)
    rect(c, xx, yy - 1, 3, 3, '#357377')
    rect(c, xx, yy - 1, 2, 1, '#71a68f')
  }
}

function mast(c, x, y) {
  rect(c, x - 1, y - 37, 2, 37, '#212049')
  rect(c, x - 4, y - 4, 7, 4, '#25204e')
  line(c, x - 13, y - 34, x + 10, y - 30, '#222048')
  for (let i = 0; i < 5; i++) line(c, x - 12 + i * 5, y - 31 + i, x - 9 + i * 5, y - 38 + i, '#2e2858')
  line(c, x - 1, y - 14, x - 9, y - 1, '#2b245f')
  line(c, x + 1, y - 14, x + 8, y - 2, '#2b245f')
}

// Compact 8-pixel storefront lettering, 서울 and 야옹.
export const signs = [
  [
    '.......#....###...',
    '..#....#...#...#..',
    '..#..###....###...',
    '.#.#...#..#######.',
    '#...#..#.....#....',
    '.......#...#####..',
    '.......#.......#..',
    '.......#...#####..',
    '.......#...#......',
    '.......#...#####..',
  ],
  [
    '......#.....###...',
    '.###..###..#...#..',
    '#...#.#....#...#..',
    '#...#.#.....###...',
    '#...#.###....#....',
    '.###..#...#######.',
    '......#.....###...',
    '......#....#...#..',
    '......#....#...#..',
    '......#.....###...',
  ],
]

function sign(c, x, y, variant) {
  const col = variant ? '#81f5ee' : '#ff92af'
  rect(c, x, y, 28, 19, '#101331')
  rect(c, x + 1, y + 1, 26, 17, variant ? '#367f94' : '#cc4d9a')
  rect(c, x + 2, y + 2, 24, 15, variant ? '#1d2554' : '#5c2367')
  stamp(c, signs[variant], x + 5, y + 4, { '#': col })
  halo(c, x + 14, y + 9, 24, variant ? '#54f4eb' : '#ff5da6', 0.19)
}

// The deepest portrait frame shows 110 px below street level, plus
// 43 px for the tallest apartment. Leave a few more pixels for trim.
export const ROOF_TOP = 48,
  DEPTH = 160
export function makeRoof(index, width) {
  const c = surface(width + 4, ROOF_TOP + DEPTH)
  const rnd = random(8227 + index * 54),
    top = ROOF_TOP
  const variant = index % 5
  const hue = ['#28204d', '#1f204a', '#2a1c49', '#201943', '#182148'][variant]
  const lip = ['#cb91b4', '#8c9cd6', '#e09999', '#b994de', '#76a9d1'][variant]
  const inset = variant % 2 ? '#454375' : '#563768'
  // Features behind the walkable edge.
  if (index % 3 === 0) {
    for (let i = 7; i < width - 8; i += 15) rect(c, i, top - 13, 1, 13, '#282054')
    rect(c, 7, top - 13, width - 14, 1, '#302862')
    rect(c, 7, top - 8, width - 14, 1, '#363066')
  } else if (index % 3 === 1) {
    for (let i = width - 58; i < width - 3; i += 12) rect(c, i, top - 10, 1, 10, '#2a2450')
    rect(c, width - 58, top - 10, 51, 1, '#2b2556')
  }
  if (index % 2 === 0) mast(c, 26, top)
  if (variant === 1 || variant === 4) {
    condenser(c, width - 45, top)
    bush(c, width - 16, top, rnd)
  } else {
    condenser(c, width - 104, top)
    bush(c, width - 74, top, rnd)
  }
  if (variant === 2) {
    rect(c, width - 41, top - 6, 4, 6, '#3d3362')
    rect(c, width - 22, top - 6, 4, 6, '#3d3362')
    rect(c, width - 42, top - 23, 28, 20, '#342a5b')
    rect(c, width - 43, top - 23, 30, 2, '#cc7d9c')
    rect(c, width - 43, top - 9, 30, 2, '#5b4470')
    rect(c, width - 38, top - 21, 2, 12, '#745279')
  }
  rect(c, 3, top + 3, width - 2, DEPTH, '#100e2d')
  rect(c, 5, top + 7, width - 6, DEPTH, hue)
  for (let j = 0; j < 120; j++) {
    const x = rnd(6, width - 13),
      y = top + 8 + 4 * Math.floor(rnd(0, 24))
    rect(c, x, y, rnd(3, 10), 3, rnd() > 0.6 ? '#7e649227' : '#110e301a')
  }
  for (let row = 0; row < 5; row++) {
    const wy = top + 18 + row * 34
    for (let x = 11; x <= width - 26; x += 25) {
      const lit = rnd() < 0.56
      rect(c, x - 2, wy - 2, 19, 21, inset)
      rect(c, x - 1, wy - 1, 17, 19, '#12132f')
      const light = rnd() > 0.6 ? ['#fb936e', '#ffe889'] : ['#d75574', '#ffb161']
      const fill = lit ? ramp(c, 0, wy, 0, wy + 17, light) : '#353164'
      rect(c, x, wy, 15, 17, fill)
      if (lit) {
        if (rnd() > 0.52) {
          rect(c, x, wy, 15, 6, '#834371')
          for (let i = 0; i <= 6; i += 2) rect(c, x, wy + i, 15, 1, '#c66976')
        } else {
          rect(c, x, wy, 4, 17, '#a55368')
          rect(c, x + 12, wy, 3, 17, '#b65168')
        }
        for (let i = 0; i < 3; i++) {
          const base = rnd(1, 6)
          rect(c, x + rnd(0, 12), wy + 17 - base, 3, base, '#633556')
        }
        halo(c, x + 7, wy + 8, 19, '#ff7c5e', 0.22)
      } else {
        rect(c, x + 1, wy + 1, 6, 6, '#524577')
        rect(c, x, wy + 13, 15, 4, '#1d1b43')
      }
      rect(c, x + 7, wy, 2, 18, '#251638')
      rect(c, x, wy + 6, 15, 1, '#331e44')
      rect(c, x - 2, wy + 18, 19, 2, '#50376d')
      rect(c, x - 1, wy + 20, 17, 1, '#141230')
    }
    rect(c, 4, wy + 25, width - 6, 2, '#161331')
  }
  const drain = width - 11
  rect(c, drain - 1, top + 6, 6, DEPTH, '#10102d')
  rect(c, drain, top + 6, 3, DEPTH, '#473464')
  rect(c, drain + 1, top + 6, 1, DEPTH, '#624074')
  for (let i = 0; i < 6; i++) rect(c, drain - 1, top + 16 + i * 26, 5, 3, '#2f2951')
  if (index % 3 !== 2) sign(c, index === 0 ? width - 51 : 27, top + 14, index % 2)
  rect(c, 2, top + 6, width, 4, '#100e29')
  rect(c, 0, top, width + 4, 8, '#110d2d')
  rect(c, 1, top, width + 2, 1, '#ffe0ac')
  rect(c, 1, top + 1, width + 2, 2, lip)
  rect(c, 1, top + 3, width + 2, 3, '#584470')
  for (let x = 6; x < width; x += 16) {
    rect(c, x, top, 1, 6, '#392c5b')
    rect(c, x + 3, top + 1, rnd(1, 9), 1, '#ffe8ae73')
    rect(c, x + 2, top + 5, rnd(1, 10), 1, '#9d7191')
  }
  return c.canvas
}
