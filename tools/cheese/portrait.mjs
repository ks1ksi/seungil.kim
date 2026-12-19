import { spec, ears } from './catalog.mjs'

// Everything (the small site mark, share art and studio) uses integer pixels.
// An unfilled pixel is null. Horizontal offsets are relative to the center column.
export const W = 39,
  H = 28,
  CX = 19,
  CHIN = 25
const tones = {
  honey: ['#ffad47', '#ffd47a', '#ee8237', '#c85a28', '#402137'],
  toast: ['#f8a038', '#ffcb62', '#dc7025', '#ae4626', '#301a30'],
  apricot: ['#ffbb73', '#ffdb93', '#fa9056', '#d56c44', '#50283a'],
  milk: ['#ffbd62', '#ffe09c', '#ef8d41', '#c96337', '#462435'],
  peach: ['#ffa975', '#ffd294', '#f58359', '#d45738', '#4b273b'],
  copper: ['#ed913e', '#ffc270', '#d2722e', '#a74b29', '#321e29'],
  ginger: ['#ffa035', '#ffcd6c', '#e27226', '#bb4b24', '#352031'],
  pumpkin: ['#ff912c', '#ffc059', '#ed6621', '#bc3c27', '#3d1c32'],
  maple: ['#e88a3a', '#ffbe61', '#ca602b', '#964026', '#351932'],
  arcade: ['#ffa52d', '#ffd25b', '#ea7127', '#b84729', '#241b3b'],
}
export function colors(name) {
  const [h, t, a, b, ink] = tones[name] || tones.honey
  return {
    h,
    t,
    a,
    b,
    '#': ink,
    k: '#2a192b',
    u: '#854331',
    l: '#ffca60',
    g: '#9baf63',
    s: '#f5c393',
    w: '#fff9e6',
    c: '#ffebbc',
    x: '#fffffb',
    p: '#fb8581',
    f: '#ffb699',
    n: '#ec666a',
    d: '#652837',
    m: '#b54151',
  }
}
const marks = {
  bean: ['.bat...tab.', '.ba..b..ab.', '..a..b..a..', '.....a.....'],
  classic: ['.bb..b..bb.', '..b.aba.b..', '..a..b..a..', '...a.b.a...', '.....a.....'],
  dashes: ['..aa...aa..', '..bb.a.bb..', '...a.b.a...', '.....a.....'],
  split: ['..aa...aa..', '..ab...ba..', '...b.a.b...', '...a.b.a...'],
  m: ['.ba.tat.ab.', '..ba.b.ab..', '..b.tbt.b..', '...b.t.b...', '...at.ta...'],
  fine: ['.ba.b.b.ab.', '..b.btb.b..', '..b.btb.b..', '..atbtbta..', '...attta...', '...at.ta...'],
  square: ['.aa..a..aa.', '.bb..b..bb.', '.bb..b..bb.', '.....b.....'],
  drop: ['.ba..b..ab.', '..b.aba.b..', '..a.bbb.a..', '....aba....', '.....a.....'],
  mini: ['..b..b..b..', '..b..b..b..', '.....b.....'],
  heart: ['...aa.aa...', '...bbabb...', '....bbb....', '.....a.....'],
}
const curves = {
  w: ['..nnn..', '...d...', 'd..d..d', '.dd.dd.'],
  dot: ['..pnp..', '...d...', '.dd.dd.'],
  sweet: ['..ppp..', '...m...', '.d.d.d.', '..d.d..'],
  small: ['..pnp..', '...d...', '.dd.dd.'],
  happy: ['..pnp..', '...d...', '.kdkdk.', '..kpk..', '..ppp..'],
  blep: ['..pnp..', '...d...', '.ddpdd.', '..pnp..', '..mmm..'],
  o: ['..ppp..', '...n...', '..ddd..', '..dkd..', '..ddd..'],
  grin: ['..ppp..', '...n...', '.d...d.', '..ddd..'],
}
const blinkEye = ['k...k', '.kkk.']
const smileEye = ['.kkk.', 'k...k']
const halfEar = (name, dir, outer, top, put) => {
  const pattern = ears[name]
  const y0 = Math.max(1, top + 3 - pattern.length)
  pattern.forEach((row, i) => {
    for (let j = 0; j < row.length; j++) if (row[j] !== '.') put(dir * (outer - j), i + y0, row[j])
  })
}

function silhouette(cut, opts, top, put) {
  const lay = opts.ear === 2,
    lean = opts.ear === 1
  for (const dir of [-1, 1]) {
    const kind = lay ? 'flat' : lean ? 'lean' : (dir === 1 && cut.other) || cut.ear
    const outer = lay ? 17 : lean ? Math.min(cut.outer + 2, 16) : cut.outer
    halfEar(kind, dir, outer, top, put)
  }
  for (let i = 0; i < cut.r.length; i++) {
    const span = cut.r[i],
      y = top + i
    for (let x = -span; x <= span; x++) {
      const d = span - Math.abs(x)
      let color = 'h'
      if (i === 0 || (i === 1 && Math.abs(x) < span - 1) || (i < 5 && x < -span + 2)) color = 't'
      if ((i > 3 && d === 0) || (x > 0 && i > 6 && d === 1) || y === 24) color = 'a'
      put(x, y, color)
    }
  }
  if (cut.tuft === 1 || cut.tuft === 3) {
    for (const [x, dy, n] of [
      [-2, -1, 5],
      [-1, -2, 3],
      [-2, -3, 2],
    ])
      for (let j = 0; j < n; j++) put(x + j, top + dy, 't')
    if (cut.tuft === 3) for (let x = 2; x < 5; x++) put(x, top - 1, 'h')
  }
  if (cut.tuft === 2 || cut.tuft === 4) {
    for (const side of [-1, 1]) {
      for (const [y, x, n] of [
        [14, 13, 3],
        [15, 13, 2],
        [17, 13, 3],
        [18, 13, 2],
        [20, 12, 3],
        [21, 11, 2],
      ]) {
        for (let i = 0; i < n; i++) put(side * (x + i), y, i === n - 1 ? 'a' : 'h')
      }
      if (cut.tuft === 4) {
        for (let i = 0; i < 5; i++) put((14 - i) * side, 22 + (i > 1 ? 1 : 0), 'c')
        put(side * 11, 24, 's')
      }
    }
    put(-3, top - 1, 't')
    put(-2, top - 1, 't')
    put(-1, top - 1, 't')
    if (cut.tuft === 2) put(-4, top - 2, 'h')
  }
}

function drawMark(cut, top, put, get, drift) {
  const rows = marks[cut.brow]
  rows.forEach((row, y) => {
    for (let i = 0; i < row.length; i++) {
      const x = i - 5 + drift
      if (row[i] !== '.' && get(x, top + y)) put(x, top + y, row[i])
    }
  })
  for (const side of [-1, 1]) {
    for (let j = 0; j < 2; j++) {
      const y = cut.eyes - 2 + j * 3
      const radius = cut.r[y - top]
      const n = (cut.lines === 0 ? 2 : 3) + Number(!j) + Number(cut.brow === 'fine')
      for (let i = 0; i < n; i++) {
        const x = side * (radius - i)
        const dy = i >= 3 && cut.key !== 'H' ? 1 : 0
        if (get(x, y + dy)) put(x, y + dy, i === n - 1 ? 'a' : 'b')
        if (!j && i < 2 && cut.lines !== 0) put(x, y + 1, 'a')
      }
    }
  }
}

function jaw(cut, top, nose, center, put) {
  for (let y = top; y < 25; y++) {
    const radius = cut.r[y - top]
    const level = y - nose
    for (let x = -radius; x <= radius; x++) {
      const d = Math.abs(x - center)
      // Paired whisker pads, central blaze, warm ivory rim.
      let reach = level === -1 ? 4 : level === 0 ? 6 : level === 1 ? 8 : level === 2 ? 9 : level > 2 ? 12 : 0
      if (cut.bib === 1) reach = level === -2 ? 1 : level === -1 ? 5 : level === 0 ? 7 : level >= 1 ? 10 : 0
      if (cut.bib === 2)
        reach = level === -1 ? 2 : level === 0 ? 4 : level === 1 ? 5 : level === 2 ? 7 : level > 2 ? 11 : 0
      if (cut.bib === 3)
        reach = level === -3 ? 1 : level === -2 ? 2 : level === -1 ? 4 : level === 0 ? 7 : level >= 1 ? 10 : 0
      if (cut.bib === 4) reach = level === -1 ? 4 : level === 0 ? 8 : level === 1 ? 11 : level >= 2 ? 14 : 0
      if (cut.bib === 5)
        reach =
          level === -4
            ? 1
            : level === -3
              ? 1
              : level === -2
                ? 2
                : level === -1
                  ? 5
                  : level === 0
                    ? 6
                    : level >= 1
                      ? 8 + level
                      : 0
      if (!reach || d > reach) continue
      if (level === -1 && d === 0 && cut.bib === 0) continue
      const rim = Math.abs(x) >= radius - 1 || y === 24
      put(x, y, rim ? 's' : d === reach || level < -1 ? 'c' : 'w')
    }
  }
}

export function portrait(code, opts = {}) {
  const { cut, look } = spec(code)
  const px = Array.from({ length: H }, () => Array(W).fill(''))
  const put = (x, y, color) => {
    if (px[y] && Math.abs(x) <= CX) px[y][x + CX] = color
  }
  const get = (x, y) => px[y]?.[x + CX]
  const top = 25 - cut.r.length
  const center = opts.turn ? 3 : look.side ? 1 : 0
  const gap = cut.gap + (look.wide || 0) + (opts.gap || 0)
  const eyes = cut.eyes + (look.dy || 0) + (opts.eyeY || 0)
  const nose = Math.min(20, cut.eyes + 3) + (opts.noseY || 0)
  const bg = colors(opts.tone || cut.coat)
  silhouette(cut, opts, top, put)
  drawMark(cut, top, put, get, opts.turn ? 2 : 0)
  jaw(cut, top, nose, center, put)

  for (const dir of [-1, 1]) {
    const far = dir === 1 && opts.turn
    const wink = look.wink && dir === 1
    const pattern = opts.happy || wink ? smileEye : opts.blink ? blinkEye : look.eye
    const max = cut.r[eyes - top] || 11
    const w = pattern[0].length
    const dx = dir * Math.min(gap, max - 1 - Math.floor(w / 2) - (far ? 2 : 0)) + (opts.turn ? 2 : 0)
    const left = dx - Math.floor(w / 2) + (dir < 0 && w % 2 === 0 ? 1 : 0)
    const y0 = eyes - Math.floor(pattern.length / 2)
    if (look.blush || opts.happy) {
      const z = Math.min(gap + 3 + (opts.turn ? 2 * dir : 0), max - 2)
      for (let i = -1; i <= 1; i++) {
        put((z + i) * dir, eyes + 2, 'p')
        if (look.blush === 2) put((z + i) * dir, eyes + 3, i < 1 ? 'p' : 'f')
      }
    }
    for (let j = 0; j < pattern.length; j++)
      for (let i = 0; i < w; i++) {
        const isMirror = dir === 1 && look.mirror
        let color = pattern[j][isMirror ? w - 1 - i : i]
        if (color === '.' || (far && i === w - 1)) continue
        if (isMirror && !opts.blink && !wink && !opts.happy && j === 1) {
          if (i === 1) color = 'x'
          else if (color === 'x') color = 'k'
        }
        if (!get(left + i, y0 + j)) continue
        put(left + i, y0 + j, color)
      }
  }
  const mouth = curves[opts.happy ? 'happy' : look.mouth]
  mouth.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] !== '.') put(center + i - 3, nose + j, row[i])
  })
  const edge = []
  for (let y = 0; y < H; y++)
    for (let x = 1 - CX; x < CX; x++) {
      if (!get(x, y) && (get(x - 1, y) || get(x + 1, y) || get(x, y - 1) || get(x, y + 1))) edge.push([x, y])
    }
  for (const [x, y] of edge) put(x, y, '#')
  for (const dir of [-1, 1]) {
    if (cut.lines === 0) continue
    for (let j = 0; j < cut.lines; j++) {
      const y = nose + 2 * j,
        start = Math.max(cut.r[y - top] - 2, 6)
      const n = cut.lines === 2 ? 5 : 4
      for (let i = 0; i < n; i++) {
        const dy = j === 1 && i >= n - 2 ? 1 : 0
        put(dir * (start + i), y + dy, i === 0 ? 's' : j === 0 ? 'c' : 's')
      }
    }
  }
  return { rows: px.map((row) => row.map((v) => (v ? bg[v] : null))), w: W, h: H }
}

export function blit(c, sprite, x, y, scale = 1) {
  for (let j = 0; j < sprite.h; j++) {
    const row = sprite.rows[j]
    for (let i = 0; i < sprite.w; ) {
      const color = row[i]
      let n = i + 1
      while (n < sprite.w && row[n] === color) n++
      if (color) {
        c.fillStyle = color
        c.fillRect(x + i * scale, y + j * scale, (n - i) * scale, scale)
      }
      i = n
    }
  }
}
