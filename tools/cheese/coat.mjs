// Still poses are baked at the same resolution as the face. Keep the paws
// planted while the chest, scarf, ears and ringed tail move independently.
import { surface, stamp, line, rect, oval } from '../../src/pixels.mjs'
import { coat } from './tabby.mjs'

const paw = [
  '..#sccccccccs#..',
  '.#scwwwwwwwwcs#.',
  '#scwwwwwwwwwwcs#',
  '#cwwwwwwwwwwwwc#',
  '#cwwwswwwwswwwc#',
  '#scccscccscccsj#',
  '.#sssjsssjsssj#.',
  '..############..',
]
const shadow = coat['#']
const stripe = [
  'brrra....',
  '.brrra...',
  '..rbrra..',
  '...rrbra.',
  '....rbra.',
  '.....bra.',
  '......ra.',
  '.......a.',
]
function foreleg(c, x, spot) {
  stamp(
    c,
    [
      'ssccwwwwwwcsc',
      'sccwwwwwwwccs',
      'scwwwwwwwwwcs',
      'scwwwwwwwwwcs',
      'scwwwwwwwwwcs',
      'scwwwwwwwwwcs',
      'jswwwwwwwwwcj',
      '#swwwwwwwwwc#',
      '#swwwwwwwwwc#',
      '#scwwwwwwwwc#',
      '#scwwwwwwwcs#',
      '#scwwwwwwwcs#',
      '#scwwwwwwwcs#',
    ],
    x,
    22,
    coat
  )
  if (spot) stamp(c, ['..thhht', '.thaaahht', '.thhharrh', '...ttahht', '.....tt'], x, 25, coat)
  stamp(c, paw, x - 1, 32, coat)
}

export function sitting() {
  const c = surface(58, 40)
  // The rump sits to the left of the shoulders, the white bib falls between them.
  oval(c, 26, 19, 24, 18, shadow)
  oval(c, 26, 19, 22, 16, coat.a)
  oval(c, 24, 18, 19, 15, coat.h)
  oval(c, 37, 15, 16, 15, shadow)
  oval(c, 37, 15, 14, 14, coat.s)
  oval(c, 36, 16, 14, 12, coat.c)
  oval(c, 36, 17, 13, 11, coat.w)
  for (const [x, y] of [
    [9, 10],
    [13, 7],
    [17, 5],
  ])
    stamp(c, stripe, x, y, coat)
  oval(c, 14, 24, 14, 12, shadow)
  oval(c, 15, 23, 13, 11, coat.a)
  oval(c, 15, 21, 12, 10, coat.h)
  oval(c, 17, 17, 8, 4, coat.t)
  stamp(
    c,
    [
      '..brrrraa',
      '.abbbrrraaa',
      '..aaarrrraa',
      '......aaaaaa',
      '',
      'brrraa',
      'bbrrrrraa',
      'aaarrrraaa',
      '',
      '',
      '.arrrra',
      '..abrrraaa',
    ],
    3,
    17,
    coat
  )
  stamp(c, paw, 10, 30, coat)
  oval(c, 36, 30, 13, 5, coat.s)
  foreleg(c, 38, false)
  foreleg(c, 23, true)
  return c
}

export function resting() {
  const c = surface(104, 48)
  oval(c, 38, 21, 38, 18, shadow)
  oval(c, 38, 21, 36, 16, coat.a)
  oval(c, 38, 19, 34, 14, coat.h)
  oval(c, 43, 14, 30, 8, coat.t)
  oval(c, 50, 29, 26, 7, coat.c)
  oval(c, 61, 18, 14, 15, coat.w)
  for (const [x, y] of [
    [14, 10],
    [21, 7],
    [29, 6],
    [36, 6],
    [43, 6],
  ]) {
    stamp(c, stripe, x, y, coat)
    stamp(c, ['.rra', '..ra', '..ra', '...a'], x + 5, y + 6, coat)
  }
  oval(c, 19, 26, 16, 11, coat.a)
  oval(c, 18, 23, 14, 10, coat.h)
  for (let i = 0; i < 3; i++) {
    line(c, 5 + i, 18 + i * 4, 16 - i, 22 + i * 4, coat.r, 2)
    line(c, 6 + i, 19 + i * 4, 12 - i, 21 + i * 4, coat.b)
  }
  oval(c, 25, 34, 12, 5, shadow)
  oval(c, 25, 33, 10, 5, coat.s)
  oval(c, 24, 31, 9, 4, coat.c)
  stamp(c, paw, 26, 32, coat)
  // One forepaw tucked under the chin. The other hangs over the roof edge.
  oval(c, 64, 34, 16, 5, shadow)
  oval(c, 64, 34, 14, 3, coat.s)
  stamp(c, paw, 69, 32, coat)
  line(c, 65, 25, 87, 26, shadow, 13)
  line(c, 86, 27, 90, 35, shadow, 12)
  line(c, 65, 26, 88, 27, coat.c, 10)
  line(c, 87, 28, 91, 36, coat.w, 9)
  line(c, 75, 26, 88, 27, coat.w, 7)
  stamp(c, ['..ahhhht', '..thhaahh', '...taarra', '....tthht'], 79, 29, coat)
  stamp(c, ['#ccwwwwwws#', '#ccwwwwwws#', '#scwwwwwws#', '.#sscscsj#.', '..#######..'], 90, 42, coat)
  return c
}

const tartan = {
  r: '#e53947',
  h: '#ff7365',
  n: '#282748',
  a: '#9c2244',
  b: '#5d4867',
  g: '#ffad71',
}
export function kerchief(flower) {
  const c = surface(34, 16)
  for (let i = 0; i < 34; i++) {
    const x = Math.abs(i - 16.5)
    const top = 4 - Math.floor(x / 4)
    const end = top + 9 + Math.max(0, 2 - Math.floor(x / 2))
    rect(c, i, top, 1, end - top + 1, shadow)
    if (i === 0 || i === 33) continue
    for (let j = top + 1; j < end; j++) {
      const band = i % 10,
        cross = j - top
      const horizontal = cross === 4 || cross === 5
      const ink =
        band < 3
          ? horizontal
            ? 'n'
            : 'b'
          : horizontal
            ? 'n'
            : band === 4
              ? 'g'
              : cross === 2
                ? 'h'
                : cross >= 7
                  ? 'a'
                  : 'r'
      rect(c, i, j, 1, 1, flower ? (cross < 7 ? '#fff2cd' : '#fffcf1') : tartan[ink])
    }
  }
  if (flower) {
    for (const [x, y] of [
      [2, 2],
      [9, 4],
      [17, 5],
      [25, 3],
    ]) {
      stamp(c, ['..yy...', '.xyyx..', 'yyroy.g', 'yyoryg.', '.xyyx..', '..yy...'], x, y, {
        y: '#ffcd39',
        o: '#fb8817',
        r: '#e67326',
        g: '#5b9875',
        x: '#ffffff',
      })
    }
  }
  return c
}
