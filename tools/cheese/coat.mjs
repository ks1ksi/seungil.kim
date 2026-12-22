// Still poses are baked at the same resolution as the face. Keep the paws
// planted while the chest, scarf, ears and ringed tail move independently.
import { surface, stamp, rect } from '../../src/pixels.mjs'
import { coat, Tile } from './tabby.mjs'

// The last row of every still pose is the outline resting on the roof.
export const FLOOR = 39
function bake(tile) {
  const c = surface(tile.w, tile.h)
  tile.each((x, y, key) => rect(c, x, y, 1, 1, coat[key]))
  return c
}
function paw(body, x, rx, ry = 3.4) {
  const tile = new Tile(body.w, body.h).oval(x, FLOOR - 0.6 - ry, rx, ry, 'w').outline()
  tile.rect(x - 2, FLOOR - 3, 1, 2, 's').rect(x + 2, FLOOR - 3, 1, 2, 's')
  return body.over(tile)
}

export function sitting() {
  const w = 44,
    h = FLOOR + 1
  const body = new Tile(w, h)
  body.oval(17, 27, 15.4, 10.8, 'h').oval(25, 21, 12.6, 16, 'h').outline()
  body.mark((fur) => {
    fur.oval(17, 21, 9, 4, 'g')
    fur.oval(27, 24, 9, 14, 'w')
    for (const [x, y, n] of [
      [3, 23, 7],
      [2, 27, 8],
      [2, 31, 6],
    ])
      fur.rect(x, y, n, 2, 'r')
  })
  paw(body, 13, 5.8, 3)
  // Two short forelegs fall straight from the bib to the roof.
  for (const x of [22, 32]) {
    const leg = new Tile(w, h).rect(x - 3, 29, 7, 6, 'w').oval(x, FLOOR - 4.2, 4.5, 3.6, 'w').outline()
    leg.rect(x - 3, 27, 7, 3, 'w')
    leg.rect(x - 2, FLOOR - 3, 1, 2, 's').rect(x + 2, FLOOR - 3, 1, 2, 's')
    body.over(leg)
  }
  return bake(body)
}

export function resting() {
  const body = new Tile(100, FLOOR + 1)
  body.oval(48, 26, 29, 12, 'h', 2.3).oval(31, 27, 14, 11.4, 'h').outline()
  body.mark((fur) => {
    fur.oval(46, 17, 22, 3, 'g')
    fur.oval(58, 37, 24, 6, 'w')
    for (const [x, n] of [
      [38, 7],
      [46, 8],
      [54, 7],
    ])
      fur.rect(x, 13, 3, n, 'r')
    for (const [x, y, n] of [
      [16, 23, 7],
      [17, 27, 8],
      [18, 31, 6],
    ])
      fur.rect(x, y, n, 2, 'r')
  })
  paw(body, 38, 7, 3)
  // Both forepaws are stretched out below the chin.
  paw(body, 88, 7, 3)
  paw(body, 79, 7.5, 3.4)
  return bake(body)
}

const tartan = { R: '#e93f4c', H: '#ff7a7c', D: '#a52a48', N: '#35336a' }
const floral = { R: '#fff2cd', H: '#fffcf1', D: '#f2c48c', N: '#fff2cd' }
export function kerchief(flower) {
  const c = surface(34, 20)
  const cloth = new Tile(34, 20)
  // The loose end is outlined on its own and hangs over the bib.
  const end = new Tile(34, 20)
  end.polygon(
    [
      [18, 8],
      [26, 8],
      [27, 18.5],
      [20, 18.5],
    ],
    'R'
  )
  end.mark((ink) => ink.rect(0, 14, 34, 2, 'N').rect(0, 17, 34, 1, 'D'))
  cloth.over(end.outline())
  const band = new Tile(34, 20).oval(16.5, 6, 14.4, 4.4, 'R', 3).outline()
  band.mark((ink) => {
    ink.rect(0, 3, 34, 1, 'H')
    for (let x = 5; x < 34; x += 8) ink.rect(x, 0, 2, 20, 'N')
    ink.rect(0, 8, 34, 1, 'D')
  })
  cloth.over(band)
  const palette = { ...(flower ? floral : tartan), '#': coat['#'] }
  cloth.each((x, y, key) => rect(c, x, y, 1, 1, palette[key]))
  if (flower)
    for (const [x, y] of [
      [4, 4],
      [13, 5],
      [25, 4],
      [21, 12],
    ])
      stamp(c, ['.y.', 'yoy', '.yg'], x, y, { y: '#ffbf2e', o: '#f07a22', g: '#5b9875' })
  return c
}
