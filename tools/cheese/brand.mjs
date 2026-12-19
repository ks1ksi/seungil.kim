import { surface, rect, oval, stamp, ramp, halo, shine, random } from '../../src/pixels.mjs'
import { skyScene } from '../../src/sky.mjs'
import { cityScene } from '../../src/city.mjs'
import { label, drawTitle } from '../../src/lettering.mjs'
import { paintStar } from '../../src/sprites.mjs'
import { colors, blit, portrait, CX } from './portrait.mjs'
import { spec } from './catalog.mjs'
import { BRAND } from './mark.mjs'
import { tabby, coat } from './tabby.mjs'
import { kerchief } from './coat.mjs'

// The same face is visible at three scales: a tiny mark, an app icon,
// and a scarfed portrait peeking out over the roof of the social card.
const paw = [
  '...####...',
  '..#tthh#..',
  '.#ccwtah#.',
  '.#wwwcah#.',
  '#xwwwwwcs#',
  '#wwwwwwwc#',
  '#wwscwscs#',
  '.#csssss#.',
  '..######..',
]
const scarf = [
  '...#####################...',
  '..#RRRBRRRRRRBRRRRRRBRRR#..',
  '..#CCCBCCCCCCBCCCCCCBCCC#..',
  '.#dRRRBRRRRRRBRRRRRRBRRRd#.',
  '.#dRRRBRRRRRRBRRRRRRBRRRd#.',
  '..#BBBxBBBBBBxBBBBBBxBBB#..',
  '...#CCBCCCCCCBCCCCCCBCC#...',
  '....##BRRRRRRBRRRRRRB##....',
  '......###RRRRBRRRR###......',
  '.........###RBR###.........',
  '............###............',
]
const flowerPattern = ['..x..', '.xox.', 'xoyox', '.xox.', '..x..']
function drawBust(c, id, opts, paws) {
  const live = id === BRAND
  const brush = live ? coat : colors(opts.tone || spec(id).cut.coat)
  const dark = brush['#']
  const cx = 20
  if (paws) {
    stamp(c, paw, cx - 14, 32, brush)
    stamp(
      c,
      paw.map((row) => [...row].reverse().join('')),
      cx + 5,
      32,
      brush
    )
    return
  }
  if (live) {
    // Align the new portrait and neckerchief on the same 2x grid as the game.
    c.save()
    c.scale(0.5, 0.5)
    oval(c, 40, 74, 26, 34, dark)
    oval(c, 40, 74, 24, 32, coat.h)
    oval(c, 40, 74, 20, 30, coat.c)
    oval(c, 40, 74, 17, 27, coat.w)
    for (const x of [17, 59]) rect(c, x, 62, 5, 3, coat.r)
    c.drawImage(kerchief(opts.flower).canvas, 24, 43)
    blit(c, tabby(), 12, 9)
    c.restore()
    return
  }
  oval(c, cx, 36, 14, 15, dark)
  oval(c, cx, 36, 13, 14, brush.h)
  oval(c, cx, 37, 10, 13, brush.c)
  oval(c, cx, 37, 8, 12, brush.w)
  const cloth = opts.flower
    ? { R: '#fff5bf', B: '#f0b988', C: '#ffd98d', d: '#f3a36f', x: '#fcf8f3' }
    : { R: '#e93b51', B: '#422b55', C: '#ff8168', d: '#a12b45', x: '#f7bd68' }
  stamp(c, scarf, cx - 13, 21, { ...brush, ...cloth })
  if (!opts.flower) {
    for (const x of [cx - 7, cx + 7]) rect(c, x, 23, 1, 6, '#ffa56c')
    rect(c, cx - 5, 29, 11, 1, '#6c213d')
    rect(c, cx, 28, 1, 3, '#3a294f')
    rect(c, cx, 27, 1, 1, '#ffac78')
  }
  if (opts.flower) {
    for (const x of [cx - 8, cx, cx + 8])
      stamp(c, flowerPattern, x - 2, x === cx ? 25 : 23, { x: '#fffeea', o: '#ffcb62', y: '#d8722c' })
  }
  blit(c, portrait(id, opts), cx - CX, 0)
}

function bust(id, opts, paws = false) {
  const scale = id === BRAND ? 2 : 1
  const c = surface(41 * scale, 41 * scale)
  c.scale(scale, scale)
  drawBust(c, id, opts, paws)
  return c.canvas
}

export function appIcon(size, maskable = false, id = BRAND, opts = {}) {
  const c = surface(size, size, false)
  const span = id === BRAND ? (maskable ? 41 : 32) : maskable ? 49 : 39
  const s = Math.floor(size / span)
  const x = Math.floor((size - s * 41) / 2)
  const y = Math.floor((size - s * (id === BRAND ? 32 : 30)) / 2)
  const bg = surface(48, 48, false)
  rect(bg, 0, 0, 48, 48, ramp(bg, 0, 0, 0, 48, ['#121538', '#343778', '#925497']))
  halo(bg, 24, 30, 29, '#ffa383', 0.34)
  c.drawImage(bg.canvas, 0, 0, size, size)
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  for (const [xx, yy, n] of [
    [4, 5, 1],
    [2, 18, 1],
    [0, 11, 1],
    [36, 4, 2],
    [19, 0, 1],
    [38, 17, 1],
    [4, 28, 1],
    [36, 27, 1],
    [30, -3, 1],
  ]) {
    shine(c, xx, yy, n, '#fff4c2', '#fed373')
  }
  const rnd = random(3225)
  for (let i = 0; i < 40; i++) rect(c, rnd(-8, 48), rnd(-8, 39), 1, 1, '#ffedce66')
  c.drawImage(bust(id, opts), 0, 0, 41, 41)
  c.restore()
  return c.canvas
}

function parapet(c) {
  const rnd = random(177)
  const y = 178
  rect(c, 0, y, 400, 32, '#161535')
  for (let x = -15; x < 400; x += 34) {
    rect(c, x, y + 1, 33, 2, '#ffb792')
    rect(c, x, y + 3, 33, 2, '#dc7f96')
    rect(c, x, y + 5, 33, 1, '#895484')
    rect(c, x, y + 6, 33, 5, '#473870')
    rect(c, x, y + 7, 33, 1, '#5c4787')
    rect(c, x, y + 1, 2, 5, '#9c5487')
    rect(c, x + 1, y + 1, 2, 3, '#ffc796')
    rect(c, x + 3, y + 1, rnd(1, 19), 1, '#ffe8af')
    for (let i = 0; i < 6; i++) rect(c, x + rnd(0, 28), y + rnd(4, 10), rnd(1, 5), 1, '#39295e77')
  }
  for (let row = 0; row < 2; row++)
    for (let x = row ? -12 : 0; x < 400; x += 24) {
      rect(c, x, y + 14 + row * 8, 23, 7, rnd() < 0.6 ? '#2d2654' : '#28234a')
      rect(c, x + 1, y + 14 + row * 8, 22, 1, '#473466')
    }
}
function skyPlate() {
  const w = 400,
    h = 210
  const c = surface(w, h, false)
  skyScene(w, h, 121)(c, 3.82, 0.14)
  c.save()
  c.translate(-42, 0)
  cityScene(470, h, 121, 190)(c, 3.82, 0, 0.14)
  c.restore()
  for (const [x, y, n] of [
    [28, 22, 3],
    [45, 87, 2],
    [182, 19, 2],
    [389, 71, 2],
    [311, 24, 2],
    [271, 15, 2],
  ]) {
    halo(c, x, y, 9, '#ffd482', 0.27)
    shine(c, x, y, n)
  }
  paintStar(c, 233, 27, 1.1)
  return c.canvas
}
let plate, letters
export function drawCard(id = BRAND, opts = {}) {
  const c = surface(1200, 630, false)
  plate ??= skyPlate()
  if (!letters) {
    const name = surface(1, 1).canvas
    drawTitle(name)
    const sub = surface(1, 1).canvas
    label(sub, 'SOFTWARE ENGINEER', '#fff6d5')
    const shadow = surface(1, 1).canvas
    label(shadow, 'SOFTWARE ENGINEER', '#261541')
    letters = { name, sub, shadow }
  }
  c.drawImage(plate, 0, 0, 1200, 630)
  const { name, sub, shadow } = letters
  const x = 62,
    y = 107
  const mid = x + name.width * 2
  c.drawImage(name, x, y, name.width * 4, name.height * 4)
  const left = mid - sub.width * 2,
    top = y + 153
  for (const [dx, dy] of [
    [0, -2],
    [-2, 0],
    [2, 0],
    [0, 3],
    [0, 6],
  ])
    c.drawImage(shadow, left + dx, top + dy, sub.width * 4, 28)
  c.drawImage(sub, left, top, sub.width * 4, 28)
  const s = 12
  const bx = 911 - Math.floor((41 * s) / 2),
    by = 99
  c.drawImage(bust(id, opts), bx, by, 41 * s, 41 * s)
  c.save()
  c.scale(3, 3)
  parapet(c)
  oval(c, 304, 183, 62, 3, '#211741aa')
  c.restore()
  c.drawImage(bust(id, opts, true), bx, by, 41 * s, 41 * s)
  return c.canvas
}
