// Cheese is drawn on a half-world-pixel grid. The chin, not the tips of
// the ears, is the pivot shared by the three ear positions and both profiles.
export const HERO = 'Cheese'
export const W = 56,
  H = 40,
  CX = 28,
  CHIN = 38,
  UNIT = 2
export const coat = {
  '#': '#351d2d',
  k: '#23172a',
  d: '#713033',
  b: '#a44e2e',
  r: '#c56430',
  a: '#e1873f',
  h: '#f7a553',
  t: '#ffc474',
  l: '#ffdb94',
  c: '#ffebc5',
  w: '#fffae7',
  x: '#ffffff',
  s: '#eac1a3',
  j: '#cd8e73',
  p: '#f4857d',
  f: '#ffb18f',
  n: '#d85e62',
  u: '#9baf68',
  g: '#e9ce70',
}

// Rows start on the bridge of the nose and work out toward the ear.
// Short cinnamon streaks lean inward around the pale stripe above the nose.
const mask = [
  '######', // 8
  '############',
  'lttraaahhtttta',
  'thrrhtharrhhttha',
  'hhrbthharrhhhttth',
  'hthrthhhrrhhhtthhha',
  'thtahtthhrahhaathha',
  'tlhhtllhtaaahhhaaaa#',
  'ththllllthhhhaaarrh#',
  'hhtlltllttthhhharrah#',
  'tthllccccclltthhraah#',
  'thhtlltttllllthahhha#',
  'thttttttttthhttaahra#',
  'thhttttttthhhtarrraa#',
  'thhtttttttthhtthhaaha#',
  'hhtltttttttthtlttthha#',
  'ahtlccclllclltthharra#',
  'httllccclcllthharrrha#',
  'tthtllllllttttttthhaa#',
  'hhltcllltttffffttthaa#',
  'tthlcllccllfffttarrra#',
  'tllcccclcllltttharra#',
  'cccwwwwwwccclllthtaa#',
  'wwwwwwwwwccccllttha#',
  'wwwwwwwwwcclllttaa#',
  'wwwwwwwwccllltts##',
  'wwwwwwwwccllssh#',
  'wwwwwwwcccssj##',
  'wwwwwwccssj##',
  'cccssssj###',
  '########',
]
const ears = [
  [
    7,
    0,
    [
      '..........###',
      '.........#####',
      '........##thh#',
      '.......##tllh#',
      '......##tllth#',
      '.....##tllfth#',
      '....##tlfppth#',
      '...##tlfpppth#',
      '..##tlffpppth#',
      '.##tlffpppfth#',
      '#htlfppppslha#',
      'hhhtffppsccha#',
      'hhhhttffclha#',
      'hhhhttcllhha#',
      'hhhhaattthaa#',
      'hhhaahhaa##',
    ],
  ],
  [
    7,
    4,
    [
      '...........######',
      '........###tlllh#',
      '......##htllctta#',
      '....##htllcffphh#',
      '..##htlcfffpppth#',
      '##htllffppppfth#',
      '#htlfffppppflha#',
      'hhttffpppsccth#',
      'hhttfffpccltha#',
      'hhhttccclthaa#',
      'hhhhaattha###',
      'hhhaaaa###',
    ],
  ],
  [
    7,
    10,
    [
      '.....########',
      '...##hhhtttth#####',
      '..#ttllcllltttttth##',
      '.#tlcccllcclltllta#',
      'hhtlffffpppppffah#',
      'hhhtlfppppppftta#',
      'hhhhtccffppfta##',
      'hhhhhttcltlha#',
      'hhhaahhaaa###',
    ],
  ],
]
const eyes = {
  normal: [
    '..ddddd..',
    '.#######d',
    '#ukkkkkk#',
    '#ukkkkkk#',
    '#ukkkkkk#',
    '.gkkkkku.',
    '..ggugg..',
    '...ccs...',
  ],
  blink: [
    '...........',
    '...........',
    '...........',
    '..........d',
    '.d.......##',
    '..#######..',
    '....sss....',
  ],
  smile: [
    '...........',
    '...........',
    '...#####...',
    '..#######..',
    '.##.....##.',
    '.#.......#.',
    '....lll....',
  ],
}
const smile = ['..fpppf..', '..dnnnd..', '...dnd...', '....d....', 'd..d.d..d', '.dd...dd.']
const tongue = [
  '..fpppf..',
  '..dnnnd..',
  '...dnd...',
  '....d....',
  '.d.d.d.d.',
  '..ddddd..',
  '...dpd...',
  '...ppp...',
]
function front(put, ear, emotion) {
  for (const sign of [-1, 1]) {
    const [x, y, art] = ears[ear]
    put(x, y, art, sign)
    put(0, 8, mask, sign)
    put(4, 19, eyes[emotion], sign)
    // The light comes from the same direction in both eyes.
    if (emotion === 'normal') {
      put(sign * 8 - 1, 20, ['xx', 'xx'])
    }
    put(6, 28, ['.s.s', '..s'], sign)
    put(13, 28, ['.......ccccc', '..ccccc', '', '...cccc', '.......cc'], sign)
  }
  put(-4, 27, emotion === 'smile' ? tongue : smile)
}

// Three-quarter view. A forward wedge of white fur wraps round the jaw.
function profile(put, airborne, emotion) {
  put(
    2,
    airborne ? 8 : 5,
    airborne
      ? ['..######', '##tthhh##', '#afttttha#', '.#ppfftta#', '..#ppppha#', '...#phha#', '...hhha#']
      : [
          '......###',
          '.....#ht#',
          '....#hlta#',
          '...#hlfth#',
          '..#hlfpah#',
          '.#hlfppah#',
          '#hlfppaah#',
          'hhhafphaa#',
          'hhhaaaha#',
          'hhhhaah#',
        ]
  )
  put(-16, 11, [
    '..........#############',
    '.......####hhttrahtarrah##',
    '.....###hhttllaarahharbbah#',
    '....##hhtthhhhthrahhhtaarah#',
    '...#ahhahhttthtttbahttlcctah#',
    '..#ahhhhaaaahhhttahhlccccllah#',
    '..#raahhhaaaahhhhtllcllltttth#',
    '.#hrrrahhhhttttttlllllttthhhah#',
    '.#hhaarraaahhhhttttttttttthhha#',
    '.#hhhaaarrrrahhhhhhhhhhhhhthhaa#',
    '#aahhhhaarrbbrhhhhhhttttttthhta#',
    '#brraahhhhhhaaaaaahhttthttttttt#',
    '#hrrrraahhhhtttttthhhhtttttttttl#',
    '#aahharrrrahhttttttthttttttttttl#',
    '#aahhhhhhaaaaahhhhhtttttttttlllc##',
    '#arrrrahhhhttthhhttttttttlccccwwah#',
    '#aarrbbrrahhttttfttfftllccwwwwwwnn#',
    '.#hhaaaahhhtttttfffftllccwwwwwwwnd#',
    '.#hhhhhhttttttttttttlccwwwwwwwwwd#',
    '..#ahhhhhttttttlllcccwwwwwwwwwwdd#',
    '...#aahhhhtlllcccccwwwwwwwwddddd#',
    '....#aahhhlcccccwwwwwwwwwwwcwcd#',
    '.....#aahtccwwwwwwwwwwwwwwwwwc#',
    '......##hscwwwwwwwwwwwwwwwwwc#',
    '........##ssccwwwwwwwwwwwwcs#',
    '..........##ssscccccccssss##',
    '............#############',
    '................######',
  ])
  put(
    -14,
    airborne ? 7 : 4,
    airborne
      ? [
          '#########',
          '#httttthh#####',
          '.#htclltttttha##',
          '..#htffcccclltha#',
          '...#htpppffffttah#',
          '....#htpppppfftaa#',
          '.....#athffffctha#',
          '......#ahtcllthha#',
          '.......#aahhtthhha',
          '........#aahhhhhh',
        ]
      : [
          '...####',
          '...#tth##',
          '...#tllth##',
          '...#tcllthh#',
          '...#tcfflthh#',
          '...#hlfppftth#',
          '...#hlfpppftth#',
          '...#hlfppppftha#',
          '...#ahlfppppftha#',
          '....#hllfpppptha#',
          '....#ahclfffcthaa',
          '.....#ahlcclthhaa',
          '......#aahtthhha',
          '.......#ahhhhh',
        ]
  )
  put(-13, 19, eyes[emotion], -1)
  if (emotion === 'normal') {
    put(8, 20, ['xx', 'xx'])
  }
  put(9, 28, ['j.s', '.s'])
  put(12, 30, ['...d', 'd.d', '.d'])
  put(-1, 28, ['ccccc', '.....ccc', '', '...cccc', 'ccc'])
  if (emotion === 'smile') put(12, 31, ['..ddd', '..dpd', '..pp.'])
}

export function tabby(mode = 'front', ear = 0, emotion = 'normal') {
  const rows = Array.from({ length: H }, () => Array(W).fill(null))
  const put = (x, y, tiles, direction = 1) => {
    for (const [j, row] of tiles.entries())
      for (const [i, key] of [...row].entries()) {
        if (key === '.') continue
        if (!coat[key]) throw new Error('Unmapped ink ' + key)
        rows[y + j][CX + direction * (x + i)] = coat[key]
      }
  }
  if (mode === 'front') front(put, ear, emotion)
  else profile(put, mode === 'air', emotion)
  return { w: W, h: H, rows }
}
