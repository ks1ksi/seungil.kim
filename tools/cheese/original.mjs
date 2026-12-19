import { rect, stamp, surface } from '../../src/pixels.mjs'

// Reference features: the pale M between four fine ginger strokes, a dark
// line from the outside of each eye, two cheek bars and a cream lower jaw.
const coat = {
  '#': '#271729',
  d: '#683028',
  b: '#a04b25',
  a: '#cc6829',
  h: '#e8913d',
  t: '#ffb95e',
  r: '#ffda91',
  s: '#e7b687',
  c: '#ffe6b5',
  w: '#fff5da',
  p: '#e78c78',
  f: '#ffb392',
  n: '#b74f53',
  k: '#211c27',
  i: '#80834d',
  l: '#ced582',
  g: '#b5b960',
  x: '#fffceb',
}

// The last column of the half sprite is the centerline, through the nose.
const mirror = (rows) => rows.map((s) => s + [...s.slice(0, -1)].reverse().join(''))
const brow = mirror([
  '.......#####',
  '.....##hahtb',
  '....#hhtbhab',
  '...#ahhabtrh',
  '..#aahhbttbt',
  '..#ahttbhrbh',
  '.#ahaatbhtra',
  '.#hbdbttrtcr',
  '#hbaahtrrctt',
  '#aahthrrcrth',
  '#htahhtcrrah',
  '#abbbahtrtah',
  '.#ahhttcrhaa',
  '.#tbbahccrth',
  '..#shtcccwwn',
  '...#ccwwwcdd',
  '....#scwwdww',
  '.....##swwww',
  '.......#####',
])
const ears = [
  ['.#.....', '.#t#...', '.#th#..', '.#tpt#.', '.#aptth', '.#appth', '.#bpaaa', '..#aahh', '...ahht'],
  ['.......', '##.....', '#tt#...', '#hpt##.', '#hppth#', '.#appth', '.#bppaa', '..#aahh', '...#aht'],
  [
    '.......',
    '.......',
    '.......',
    '###....',
    '#htt###',
    '.#tppth',
    '..#bpfh',
    '...#bpa',
    '....##a',
    '......#',
  ],
]
const pupil = ['..ddd.', '.ikxkk', 'igkkkg', '.igklg', '..clc.']
const happyEye = ['......', '.kkkk.', 'k....k']
const shutEye = ['......', 'd....d', '.kkkk.']

function looking(c, blink, happy, ear) {
  stamp(c, brow, 5, 4, coat)
  const v = ears[ear]
  const offset = ear === 2 ? 0 : ear === 1 ? 3 : 5
  if (ear === 2) {
    for (const a of [6, 23]) {
      rect(c, a, 6, 4, 4, coat.a)
      rect(c, a, 5, 4, 1, coat['#'])
    }
  }
  stamp(c, v, offset, 0, coat)
  stamp(
    c,
    v.map((row) => [...row].reverse().join('')),
    26 - offset,
    0,
    coat
  )
  const eyes = happy ? happyEye : blink ? shutEye : pupil
  stamp(c, eyes, 8, 11, coat)
  stamp(
    c,
    eyes.map((row) => [...row].reverse().join('')),
    19,
    11,
    coat
  )
  if (!blink && !happy) {
    rect(c, 21, 12, 1, 1, coat.k)
    rect(c, 22, 12, 1, 1, coat.x)
  }
  // Narrow ginger bridge, a dusty pink triangle and a cream, split muzzle.
  rect(c, 15, 16, 3, 1, coat.h)
  rect(c, 15, 17, 3, 1, coat.p)
  rect(c, 16, 18, 1, 1, coat.n)
  rect(c, 16, 19, 1, 1, coat.d)
  rect(c, 15, 19, 1, 1, coat.w)
  rect(c, 17, 19, 1, 1, coat.w)
  rect(c, 14, 20, 2, 1, coat.d)
  rect(c, 17, 20, 2, 1, coat.d)
  if (happy) {
    rect(c, 15, 20, 3, 2, coat.k)
    rect(c, 15, 21, 3, 1, coat.p)
  }
  for (const dir of [-1, 1]) {
    const whisker = (start, len, y, col) => rect(c, dir < 0 ? 17 - start - len : 16 + start, y, len, 1, col)
    whisker(8, 5, 17, coat.s)
    whisker(7, 3, 19, coat.c)
    whisker(10, 3, 20, coat.s)
  }
}

// Profile is drawn from scratch. The dark temple stripe follows the eye,
// and the two shorter marks sit on the rounded ginger cheek.
const cheek = [
  '.......#######......',
  '....###tthahht#.....',
  '...#hhthaatbthb#....',
  '..#ahhhahtthbtrh#...',
  '.#aabhahhhhttrrt#...',
  '.#hhabbaahtrrrrth#..',
  '#ahhtahbbdddhhhtah#.',
  '#aabthhhatrrccttha#.',
  '#haabbaahtccrrahht#.',
  '.#hhhhthhrrrctahhh#.',
  '.#hbbbahhtrcttraafn#',
  '..#ahtttcrcccwwwwnd#',
  '...#hrcccswwwwwwkd#.',
  '....#swwwwwwwwdww#..',
  '.....#swwwwwwwww#...',
  '.......#########....',
]
const upright = [
  ['..##.....', '..#t###..', '..#atth#.', '..#hpfth#', '..#apppah', '...#aphah', '...#baahh', '....#ahta'],
  ['##.......', '#t##.....', '#att###..', '.#apfth#.', '.#happtah', '..#aapbah', '...#baahh', '....#ahta'],
]
function running(c, blink, air) {
  stamp(
    c,
    air
      ? ['.......', '###....', '#tt##..', '.#aat##', '.#aahb#', '..#abb#']
      : ['...##..', '..#ht#.', '.#thh#.', '.#hahb#', '.#ahab#', '..#abb#'],
    13,
    0,
    coat
  )
  stamp(c, cheek, 5, 4, coat)
  rect(c, air ? 14 : 15, 4, air ? 4 : 3, 1, coat.a)
  rect(c, 15, 5, 2, 1, coat.h)
  stamp(c, upright[Number(air)], 5, air ? 2 : 0, coat)
  stamp(
    c,
    blink ? ['......', 'd....d', '.kkkk.'] : ['..ddd.', '.ikxkk', 'igkkkg', '.igklg', '..clc.'],
    15,
    9,
    coat
  )
  rect(c, 17, 14, 4, 1, coat.c)
  rect(c, 22, 14, 2, 1, coat.p)
  rect(c, 23, 15, 1, 1, coat.n)
  rect(c, 21, 16, 2, 1, coat.d)
  rect(c, 19, 17, 2, 1, coat.d)
  rect(c, 8, 12, 4, 1, coat.b)
  rect(c, 10, 13, 3, 1, coat.b)
  rect(c, 9, 14, 3, 1, coat.a)
  rect(c, 14, 15, 4, 1, coat.s)
  rect(c, 10, 16, 5, 1, coat.c)
  rect(c, 15, 17, 3, 1, coat.s)
  rect(c, 12, 18, 3, 1, coat.c)
}

const cache = new Map()
export function head(c, x, y, blink = false, happy = false, mode = 'front', ear = 0) {
  const side = mode !== 'front'
  const key = mode + ':' + Number(blink) + Number(happy) + ear
  let layer = cache.get(key)
  if (!layer) {
    const temp = surface(33, 23)
    if (side) running(temp, blink, mode === 'air')
    else looking(temp, blink, happy, ear)
    layer = temp.canvas
    cache.set(key, layer)
  }
  c.drawImage(layer, Math.round(x) - 5, Math.round(y))
}
