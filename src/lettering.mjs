import { rect, surface, ramp } from './pixels.mjs'

// Original, deliberately wide display face. The wordmark is drawn on a pixel grid
// while the text it replaces remains in the h1 for text selection and readers.
const alphabet = {
  S: [
    '.######.',
    '########',
    '###...##',
    '###.....',
    '.######.',
    '..######',
    '.....###',
    '##...###',
    '########',
    '.######.',
  ],
  e: [
    '.......',
    '.......',
    '.......',
    '.#####.',
    '#######',
    '##...##',
    '#######',
    '##.....',
    '#######',
    '.#####.',
  ],
  u: [
    '.......',
    '.......',
    '.......',
    '###..##',
    '###..##',
    '###..##',
    '###..##',
    '###..##',
    '#######',
    '.###.##',
  ],
  n: [
    '.......',
    '.......',
    '.......',
    '##.###.',
    '#######',
    '##..###',
    '##..###',
    '##..###',
    '##..###',
    '##..###',
  ],
  g: [
    '.......',
    '.......',
    '.......',
    '.###.##',
    '#######',
    '##...##',
    '##...##',
    '#######',
    '.######',
    '.....##',
    '.######',
    '.#####.',
  ],
  i: ['###', '###', '...', '###', '###', '###', '###', '###', '###', '###'],
  l: ['###.', '###.', '###.', '###.', '###.', '###.', '###.', '###.', '####', '.###'],
  K: [
    '###...###',
    '###..###.',
    '###.###..',
    '######...',
    '#####....',
    '######...',
    '###.###..',
    '###..###.',
    '###...###',
    '###...###',
  ],
  m: [
    '...........',
    '...........',
    '...........',
    '##.###.###.',
    '###########',
    '##..###.###',
    '##..###.###',
    '##..###.###',
    '##..###.###',
    '##..###.###',
  ],
  ' ': ['....'],
}

export function drawTitle(canvas) {
  const mask = surface(200, 42)
  let cursor = 0
  for (const ch of 'Seungil Kim') {
    const glyph = alphabet[ch]
    for (let j = 0; j < glyph.length; j++)
      for (let i = 0; i < glyph[j].length; i++)
        if (glyph[j][i] === '#') rect(mask, (cursor + i) * 2, j * 2, 2, 2, '#ffffff')
    cursor += glyph[0].length + 1
  }
  const width = (cursor - 1) * 2
  const paint = canvas.getContext('2d')
  canvas.width = width + 8
  canvas.height = 34
  const layer = surface(width, 24)
  function ink(col) {
    layer.globalCompositeOperation = 'source-over'
    layer.drawImage(mask.canvas, 0, 0)
    layer.globalCompositeOperation = 'source-in'
    rect(layer, 0, 0, width, 24, col)
  }
  const use = (x, y) => paint.drawImage(layer.canvas, x + 4, y + 3)
  ink('#130e34')
  for (let y = -2; y <= 7; y++) for (let x = -2; x <= 2; x++) use(x, y)
  ink('#6f376a')
  use(0, 5)
  ink('#b75277')
  use(0, 4)
  ink('#f58a61')
  use(0, 3)
  ink('#ffc07a')
  use(0, 2)
  // Keep the enclosed spaces of the letters open above the extruded edge.
  const shape = mask.getImageData(0, 0, width, 24).data
  for (let x = 0; x < width; x++) {
    let overLetter = false
    for (let y = 23; y >= 0; y--) {
      if (shape[4 * (y * width + x) + 3]) overLetter = true
      else if (overLetter && y > 0 && shape[4 * ((y - 1) * width + x) + 3]) {
        rect(paint, x + 4, y + 3, 1, 2, '#26123f')
      }
    }
  }
  ink(
    ramp(layer, 0, 0, 0, 24, [
      [0, '#fffef2'],
      [0.49, '#fffeee'],
      [0.5, '#fff6ce'],
      [1, '#ffe7ab'],
    ])
  )
  use(0, 0)
}
const font = {
  A: ['01110', '11011', '11011', '11111', '11011', '11011', '11011'],
  C: ['01111', '11000', '11000', '11000', '11000', '11000', '01111'],
  E: ['11111', '11000', '11000', '11110', '11000', '11000', '11111'],
  F: ['11111', '11000', '11000', '11110', '11000', '11000', '11000'],
  G: ['01111', '11000', '11000', '11011', '11001', '11001', '01111'],
  I: ['1111', '0110', '0110', '0110', '0110', '0110', '1111'],
  L: ['11000', '11000', '11000', '11000', '11000', '11000', '11111'],
  M: ['1100011', '1110111', '1111111', '1101011', '1100011', '1100011', '1100011'],
  N: ['110011', '111011', '111011', '110111', '110111', '110011', '110011'],
  O: ['01110', '11011', '11011', '11011', '11011', '11011', '01110'],
  P: ['11110', '11011', '11011', '11110', '11000', '11000', '11000'],
  R: ['11110', '11011', '11011', '11110', '11110', '11011', '11011'],
  S: ['01111', '11000', '11000', '01110', '00011', '00011', '11110'],
  T: ['111111', '001100', '001100', '001100', '001100', '001100', '001100'],
  U: ['11011', '11011', '11011', '11011', '11011', '11011', '01110'],
  V: ['1100011', '1100011', '1100011', '1100011', '0110110', '0111110', '0011100'],
  W: ['1100011', '1100011', '1100011', '1101011', '1111111', '1110111', '1100011'],
  Y: ['110011', '110011', '011110', '001100', '001100', '001100', '001100'],
  '!': ['11', '11', '11', '11', '11', '00', '11'],
  ' ': ['00'],
}
export function label(canvas, word, color) {
  canvas.width = [...word].reduce((x, letter) => x + font[letter][0].length + 1, -1)
  canvas.height = 7
  const c = canvas.getContext('2d')
  let x = 0
  for (const letter of word) {
    const g = font[letter]
    for (let j = 0; j < g.length; j++)
      for (let i = 0; i < g[j].length; i++) if (g[j][i] === '1') rect(c, x + i, j, 1, 1, color)
    x += g[0].length + 1
  }
}
