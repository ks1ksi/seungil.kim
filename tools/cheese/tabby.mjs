// Cheese is drawn on a half-world-pixel grid. The chin, not the tips of
// the ears, is the pivot shared by the three ear positions and both turns.
export const HERO = 'Cheese'
export const W = 56,
  H = 46,
  CX = 28,
  CHIN = 42,
  UNIT = 2
export const coat = {
  '#': '#3a1f2e',
  k: '#24172b',
  d: '#7a3438',
  r: '#c9652f',
  a: '#e58a40',
  h: '#f9ab57',
  g: '#fbb562',
  t: '#fcbc6b',
  c: '#ffeccb',
  w: '#fffaf0',
  x: '#ffffff',
  s: '#ecc9ae',
  p: '#f58a86',
  f: '#ffb09c',
  n: '#dd6468',
  i: '#6b3a3c',
  q: '#a85f43',
  // The two paws on the far side of a running cat.
  o: '#cf7a3a',
  e: '#e5bd9d',
}

// A small raster of palette keys. Shapes are laid down back to front, then
// outlined together, so an ear never has a seam where it meets the head.
export class Tile {
  constructor(w, h) {
    this.w = w
    this.h = h
    this.rows = Array.from({ length: h }, () => Array(w).fill(null))
  }
  set(x, y, key) {
    if (this.rows[y]?.[x] !== undefined) this.rows[y][x] = key
  }
  each(paint) {
    for (const [y, row] of this.rows.entries()) for (const [x, key] of row.entries()) if (key) paint(x, y, key)
    return this
  }
  fill(key, inside) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (inside(x, y)) this.set(x, y, key)
    return this
  }
  // Centres are pixel centres. A power above 2 squares the shoulders off.
  oval(cx, cy, rx, ry, key, power = 2) {
    return this.fill(key, (x, y) => Math.abs((x - cx) / rx) ** power + Math.abs((y - cy) / ry) ** power <= 1)
  }
  rect(x, y, w, h, key) {
    return this.fill(key, (i, j) => i >= x && i < x + w && j >= y && j < y + h)
  }
  polygon(points, key) {
    return this.fill(key, (x, y) => {
      let hit = false
      for (const [i, [ax, ay]] of points.entries()) {
        const [bx, by] = points[(i || points.length) - 1]
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
      }
      return hit
    })
  }
  stamp(x, y, art) {
    for (const [j, row] of art.entries())
      for (const [i, key] of [...row].entries()) if (key !== '.') this.set(x + i, y + j, key)
    return this
  }
  outline() {
    const edge = []
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++)
        if (!this.rows[y][x] && [0, 1, 2, 3].some((n) => this.rows[y + [0, 0, 1, -1][n]]?.[x + [1, -1, 0, 0][n]]))
          edge.push([x, y])
    for (const [x, y] of edge) this.set(x, y, '#')
    return this
  }
  over(tile) {
    tile.each((x, y, key) => this.set(x, y, key))
    return this
  }
  // Paint markings on the fur without touching the outline.
  mark(draw) {
    const tile = new Tile(this.w, this.h)
    draw(tile)
    tile.each((x, y, key) => {
      if (this.rows[y][x] && this.rows[y][x] !== '#') this.rows[y][x] = key
    })
    return this
  }
  colors() {
    return this.rows.map((row) => row.map((key) => (key ? coat[key] : null)))
  }
}

// Stamp both eyes unmirrored so the gleam stays on the same side in every pose.
export const EYE = 22
const eyes = {
  normal: [
    '..kkkk..',
    '.kkkkkk.',
    'kxxxkkkk',
    'kxxxkkkk',
    'kxxxkkkk',
    'kkkkkxkk',
    'kkkkkxkk',
    'kiiiiiik',
    '.iqqqqi.',
    '..iiii..',
  ],
  // The far eye is one pixel narrower when Cheese looks toward the next roof.
  far: [
    '..kkk..',
    '.kkkkk.',
    'kxxkkkk',
    'kxxkkkk',
    'kxxkkkk',
    'kkkkxkk',
    'kkkkxkk',
    'kiiiiik',
    '.iqqqi.',
    '..iii..',
  ],
  blink: ['', '', '', '', '', 'k......k', 'kk....kk', '.kkkkkk.'],
  smile: ['', '', '', '..kkkk..', '.kkkkkk.', 'kk....kk', 'k......k'],
}
const mouth = {
  normal: ['.fpppf.', '..nnn..', '...d...', 'd..d..d', '.dd.dd.'],
  smile: ['.fpppf.', '..nnn..', 'd..d..d', '.ddddd.', '..dpd..', '...p...'],
}

function face(turn, tips, emotion) {
  const size = turn ? 0.91 : 1
  const rx = 20.4 * size,
    ry = 16.4 * size
  const cy = CHIN - 0.6 - ry,
    look = turn ? 5 : 0
  const g = new Tile(W, H)
  for (const [side, [lean, drop]] of tips.entries()) {
    const sign = side ? 1 : -1
    const at = CX + sign * 12 * size - (turn ? 2 : 0)
    const base = Math.round(cy - ry * 0.5)
    const tip = Math.round(cy - ry - 6.4 * size) + drop
    const ear = (key, points) => g.polygon(points.map(([x, y]) => [at + sign * x, y]), key)
    const top = 3 * size + lean
    ear(turn && side ? 'a' : 'h', [
      [-7.7 * size, base],
      [top - 0.6, tip - 0.5],
      [top + 2.6, tip - 0.5],
      [7.9 * size, base + 5],
    ])
    if (drop < 6) {
      ear('p', [
        [-3.6 * size, base],
        [top, tip + 4],
        [top + 1.8, tip + 4],
        [5 * size, base + 3],
      ])
      ear('f', [
        [-3.6 * size, base],
        [top - 1.6, tip + 8 - drop / 2],
        [1.6, base + 3],
      ])
    } else ear('f', [
      [-3 * size, base - 1],
      [top - 1, tip + 2],
      [top, base],
    ])
  }
  g.oval(CX, cy, rx, ry, 'h', 2.3).outline()
  g.mark((fur) => {
    fur.oval(CX + look * 0.4, cy - 6, rx * 0.8, 8, 'g').oval(CX + look * 0.4, cy - 7, rx * 0.62, 5.5, 't')
    fur.fill('a', (x, y) => ((x - CX) / (rx - 2)) ** 2 + ((y - cy + 2) / (ry - 0.6)) ** 2 > 1 && y > cy)
    const crown = Math.round(cy - ry),
      middle = CX + (turn ? 4 : 0)
    fur.rect(middle - 1, crown, 3, 8, 'r').rect(middle, crown + 8, 1, 2, 'r')
    for (const sign of [-1, 1]) {
      fur.rect(middle + sign * 6 - 1, crown, 3, 5, 'r')
      fur.rect(middle + sign * 6 - (sign < 0 ? 0 : 1), crown + 5, 2, 2, 'r')
      if (sign > 0 && turn) continue
      for (const [y, n] of [
        [1, 5],
        [5, 4],
      ])
        fur.fill('r', (i, j) => (i - CX) * sign > rx - n && (j === Math.round(cy) + y || j === Math.round(cy) + y + 1))
    }
    fur.oval(CX + look, CHIN - 7, 12.6 * size, 8 * size, 'c')
    fur.oval(CX + look, CHIN - 6, 11.4 * size, 7.2 * size, 'w')
    fur.oval(CX + look, CHIN - 14, 2.4, 6, 'c')
  })
  const left = turn ? CX - 7 : CX - 13,
    right = turn ? CX + 10 : CX + 6
  g.mark((fur) => {
    for (const [x, r] of [
      [left - 0.5, 3],
      [right + (turn ? 6 : 7.5), turn ? 2 : 3],
    ])
      fur.oval(x, EYE + 11, r, 1.9, 'f').oval(x, EYE + 11, r * 0.5, 0.9, 'p')
  })
  g.stamp(left, EYE, eyes[emotion])
  g.stamp(right, EYE, emotion === 'normal' && turn ? eyes.far : eyes[emotion])
  g.stamp(CX + look - 3, EYE + 10, mouth[emotion] ?? mouth.normal)
  if (!turn)
    for (const sign of [-1, 1])
      for (const [y, n] of [
        [EYE + 11, 5],
        [EYE + 15, 4],
      ]) {
        // Root each whisker in the cheek so none floats beside the narrow jaw.
        const cheek = g.rows[y].lastIndexOf('#') - CX
        for (let i = 0; i < n; i++) g.set(CX + sign * (cheek + i), y, 'w')
      }
  return g
}

// Each pair holds the outward lean and the drop of the left and right ear.
const poses = {
  front: [
    [0, 0],
    [2, 3],
    [4, 7],
  ],
  side: [0, 0],
  air: [
    [5, 4],
    [-4, 3],
  ],
}
export function tabby(mode = 'front', ear = 0, emotion = 'normal') {
  const front = mode === 'front'
  const tips = front ? [poses.front[ear], poses.front[ear]] : mode === 'air' ? poses.air : [poses.side, poses.side]
  return { w: W, h: H, rows: face(!front, tips, emotion).colors() }
}
