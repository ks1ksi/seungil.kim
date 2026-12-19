import { rect, line, oval, stamp, clamp } from './pixels.mjs'
import { head } from './face.mjs'
export { head }

// Warm ginger body in the shade below the bright A01 face, and ivory socks.
const fur = {
  '#': '#321b2e',
  a: '#e67b2d',
  b: '#b45527',
  t: '#ffc260',
  w: '#fff7e0',
  s: '#efd5b1',
  h: '#f49c40',
}

function leg(c, a, b, x, y, col, spotted = false) {
  line(c, a - 2, b - 2, x - 2, y - 2, fur['#'], 5)
  rect(c, x - 1, y - 1, 5, 3, fur['#'])
  line(c, a - 1, b - 1, x - 1, y - 1, col, 3)
  if (spotted) rect(c, a - 1, b, 3, 3, fur.a)
  rect(c, x, y, 3, 1, col)
}
function tail(c, x, y, t, idle) {
  const ink = fur['#']
  const pts = []
  for (let i = 0; i <= 17; i++) {
    const u = i / 17
    const dx = idle ? Math.sin(u * Math.PI * 0.53) * 16 + Math.sin(t * 2.3) * u * 2 : 16 * u
    const dy = idle
      ? 2 * Math.sin(u * Math.PI) - u * u * (10 + 3.6 * Math.cos(t * 2.8))
      : u * (Math.sin(u * 4.1 + t * 9) * 3.2 - 6)
    pts.push([Math.round(x - dx), Math.round(y + dy)])
  }
  for (const border of [true, false]) {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1],
        [x1, y1] = pts[i]
      const thick = border ? 5 : 3
      const k = border ? 2 : 1
      const tint = i > 15 ? fur.b : i % 5 <= 1 ? fur.b : fur.h
      line(c, x0 - k, y0 - k, x1 - k, y1 - k, border ? ink : tint, thick)
    }
  }
}

export function drawScarfButton(c, flower) {
  c.clearRect(0, 0, 21, 18)
  const cols = flower
    ? { a: '#fff7da', b: '#ffbc31', c: '#f88732', d: '#4da576', h: '#ffffff', s: '#f2b980', '#': '#181234' }
    : { a: '#ed3c49', b: '#ff6571', c: '#ffba7c', d: '#363466', h: '#ffa19b', s: '#a31f46', '#': '#15102f' }
  stamp(
    c,
    [
      '.....###########.....',
      '...##sssssssssss##...',
      '..#ss###########ss#..',
      '..#ahhhddddddhhhhb#..',
      '..#baahhhhhhhhhaab#..',
      '..#daadbaadbaadbad#..',
      '..#daadbaadbaadbad#..',
      '..#daadbaadbaadbad#..',
      '..#aacdaaadaaaadaa#..',
      '...#sssssssssssss#...',
      '...#baada##daabb#....',
      '..#daaba#..#baad#....',
      '..#aaada#..#abba#....',
      '.#daada#...#dddd#....',
      '.#aaaaa#...#ccac#....',
      '.#h#h#h#...#s#s#s#...',
      '..#.#.#.....#.#.#....',
    ],
    0,
    0,
    { ...cols, d: flower ? '#ffefbf' : cols.d }
  )
  if (flower) {
    rect(c, 3, 4, 15, 5, cols.a)
    for (const u of [5, 10, 15]) {
      const v = u === 10 ? 7 : 6
      rect(c, u - 1, v, 3, 1, cols.b)
      rect(c, u, v - 1, 1, 3, cols.b)
      rect(c, u, v, 1, 1, cols.c)
      rect(c, u + 1, v + 1, 1, 1, cols.d)
    }
    rect(c, 4, 11, 1, 2, cols.d)
    rect(c, 13, 12, 1, 2, cols.d)
  } else {
    rect(c, 3, 6, 15, 1, cols.d)
    rect(c, 3, 14, 4, 1, cols.d)
  }
}

function scarf(c, x, y, t, airborne, flower) {
  const n = airborne ? 11 : 3
  if (!flower) {
    for (let j = n; j >= 0; j--) {
      const p = j / n
      const dy = Math.round(p * (airborne ? -5 : 1) + p * 1.4 * Math.sin(t * 8 - j * 0.44))
      rect(c, x - j, y + dy - 1, 1, 5, '#421735')
      rect(c, x - j, y + dy, 1, 3, j % 6 < 2 ? '#2b2855' : '#eb4251')
      rect(c, x - j, y + dy + 2, 1, 1, '#8f2647')
    }
  }
  for (let j = 0; j < 19; j++) {
    const dy = Math.round(3 - Math.abs(j - 9) * 0.355)
    const xx = x + j,
      yy = y + dy - 1
    rect(c, xx, yy, 1, 7, '#371737')
    if (flower) {
      rect(c, xx, yy, 1, 6, '#fff1b9')
      rect(c, xx, yy + 4, 1, 2, '#fff9ee')
      if (j % 6 === 2 || j % 6 === 4) rect(c, xx, yy + 2, 1, 2, '#ffb819')
      if (j % 6 === 3) {
        rect(c, xx, yy + 1, 1, 4, '#ffcf32')
        rect(c, xx, yy + 2, 1, 2, '#f67528')
      }
      if (j % 6 === 1) rect(c, xx, yy + 3, 1, 2, '#43a887')
      if (j % 3 === 0) rect(c, xx, yy + 5, 1, 2, '#ffe7cb')
    } else {
      rect(c, xx, yy, 1, 6, j % 6 < 2 ? '#282650' : '#da2840')
      rect(c, xx, yy + 1, 1, 1, j % 6 < 2 ? '#655177' : '#ff6060')
      rect(c, xx, yy + 3, 1, 1, '#3c2440')
      if (j % 6 === 2) rect(c, xx, yy, 1, 3, '#ffb27a')
    }
  }
}

function lieDown(c, x, y, t, blink, happy, flower) {
  tail(c, x - 16, y - 5, t, true)
  oval(c, x - 5, y - 8, 19, 9, fur['#'])
  oval(c, x - 5, y - 8, 18, 8, fur.h)
  oval(c, x, y - 4, 13, 4, fur.w)
  for (let i = 0; i < 5; i++) {
    const xx = x - 18 + i * 4,
      yy = y - 15 + (i < 2 ? 2 : 0)
    line(c, xx, yy, xx + 2, yy + 4, fur.b, 2)
  }
  leg(c, x - 12, y - 3, x - 6, y - 1, fur.s)
  // The cheek rests forward over the bib, leaving its fold visible at the neck.
  scarf(c, x - 4, y - 13, t, false, flower)
  leg(c, x + 4, y - 3, x + 14, y - 1, fur.s)
  leg(c, x + 10, y - 4, x + 22, y - 2, fur.w, true)
  leg(c, x + 22, y - 2, x + 23, y + 4, fur.w)
  head(c, x + 1, y - 26 - Number(Math.sin(t * 3) > 0), blink, happy)
}

// One 36-pixel gallop. Four offset sets of paws move 3 pixels backwards for
// every 3 pixels travelled while planted. Distances, not the RAF clock, drive it.
// Rows: front paw x/y, rear paw x/y, chest height, extension, head lift, tail rise.
const gallop = [
  [15, 0, -19, -5, 13, 2, 0, 4],
  [12, 0, -15, -6, 12, 1, 0, 6],
  [9, 0, -9, -7, 11, 0, 0, 8],
  [6, 0, -4, -6, 11, -1, 1, 10],
  [3, 0, -2, -4, 12, -2, 1, 11],
  [0, -1, -2, -1, 13, -2, 1, 10],
  [-2, -4, -4, 0, 14, -2, 2, 8],
  [0, -7, -7, 0, 14, -1, 1, 5],
  [5, -7, -10, 0, 13, 0, 1, 3],
  [11, -7, -13, 0, 13, 1, 0, 1],
  [16, -6, -16, 0, 14, 2, 0, 1],
  [18, -3, -18, -2, 14, 2, 0, 2],
]
const jump = [
  [9, -5, -15, 0, 12, 0, 2, 1],
  [14, -7, -18, -2, 13, 1, 3, -2],
  [20, -8, -21, -5, 13, 2, 2, -4],
  [22, -7, -22, -7, 12, 2, 2, -2],
  [20, -6, -17, -8, 12, 2, 1, 3],
  [15, -4, -10, -6, 13, 1, 0, 7],
  [13, -2, -6, -4, 13, 0, 0, 10],
  [12, 0, -6, -2, 13, 0, -1, 11],
]

function sample(frames, step) {
  const f = Math.floor(step)
  const a = frames[f],
    b = frames[(f + 1) % frames.length]
  if (step === f) return a
  const blend = a.map((value, i) => Math.round(value + (b[i] - value) * (step - f)))
  // Quantize the head's absolute height once, avoiding a 2px jump when
  // both the spine and the neck cross a pixel boundary on the same tick.
  const ha = a[4] + a[6],
    hb = b[4] + b[6]
  blend[6] = Math.round(ha + (hb - ha) * (step - f)) - blend[4]
  return blend
}
export function stride(distance, flying, vy, landed = 0, takeoff = null) {
  const frame = (Math.round(distance) % 36) / 3
  if (flying) {
    const near = sample(jump, clamp(((vy + 246) / 492) * 7, 0, 7))
    const [fx, fy, bx, by] = near
    const back = [fx - 7, Math.min(fy - 2, -4), bx + 6, Math.min(by - 2, -4)]
    if (takeoff && vy - takeoff.start < 38) {
      const prev = stride(takeoff.phase, !takeoff.ground, takeoff.vy)
      const mix = clamp((vy - takeoff.start) / 38, 0, 1)
      const blend = (a, b) => b.map((point, i) => Math.round(a[i] + (point - a[i]) * mix))
      return { near: blend(prev.near, near), back: blend(prev.back, back) }
    }
    return { near, back }
  }
  const near = sample(gallop, frame),
    back = sample(gallop, (frame + 2) % 12)
  if (landed && distance >= 3 && distance <= 12) {
    const lift = clamp((distance - 3) / 9, 0, 1)
    const pose = near.slice()
    pose[2] = Math.round(-6 + (near[2] + 6) * lift)
    pose[3] = Math.round(-2 + (near[3] + 2) * lift)
    pose[7] = Math.round(11 + (near[7] - 11) * lift)
    return { near: pose, back }
  }
  return { near, back }
}

function motionTail(c, x, y, rise, t) {
  const pts = [[x, y]]
  for (let j = 1; j <= 19; j++) {
    const u = j / 19
    const flick = Math.sin(u * Math.PI * 1.6 + t) * 1.8 * u
    const curve = u < 0.6 ? -2 * Math.sin(5.3 * u) : 0
    const px = x - Math.round((19 - Math.abs(rise) * 0.47) * u)
    const py = y + Math.round(curve + flick - rise * u * u)
    pts.push([px, py])
  }
  for (const outline of [true, false]) {
    const w = outline ? 5 : 3,
      d = outline ? 2 : 1
    for (let j = 1; j < pts.length; j++) {
      const [u, v] = pts[j - 1],
        [x1, y1] = pts[j]
      const band = j >= 18 || (j + 1) % 6 <= 1
      const ink = outline ? fur['#'] : band ? fur.b : fur.h
      line(c, u - d, v - d, x1 - d, y1 - d, ink, w)
      if (!outline && !band) rect(c, x1, y1 - 1, 1, 1, fur.t)
    }
  }
}

function runningLeg(c, sx, sy, x, y, front, near) {
  // The wrist stays above the toe. The front elbow folds backward and the
  // back leg folds forward, so the two pairs never look like straight sticks.
  const depth = near ? fur.w : '#dbaca0'
  const upper = front ? depth : near ? fur.a : '#ae552c'
  const jx = Math.round(sx * 0.56 + x * 0.44) + (front ? -2 : 2)
  const jy = Math.round((sy + y - 2) / 2)
  const ankle = Math.min(y - 2, Math.max(jy + 2, y - 4))
  const ax = front ? x : x - 2
  for (const edge of [true, false]) {
    const r = edge ? 2 : 1,
      thick = r * 2 + 1
    const top = edge ? fur['#'] : upper
    const end = edge ? fur['#'] : depth
    line(c, sx - r, sy - r, jx - r, jy - r, top, thick)
    line(c, jx - r, jy - r, ax - r, ankle - r, end, thick)
    line(c, ax - r, ankle - r, x - r, y - 2 - r, end, thick)
    rect(c, x - r, y - 2 - r, 4 + r, 2 + r, end)
  }
  if (near) {
    rect(c, x + 1, y - 3, 2, 1, '#ffdfb5')
    if (front) rect(c, ax - 1, ankle - 1, 2, 2, fur.h)
  }
}

function movingCheese(c, x, y, t, pose, vy, landed, flower, happy, distance, takeoff) {
  const flying = pose === 'jump'
  const { near, back } = stride(distance, flying, vy, landed, takeoff)
  const [fx, fy, bx, by, height, reach, lift, rise] = near
  const landing = landed > 0 ? Math.round(3 * Math.sin((Math.PI * landed) / 0.105)) : 0
  const Y = y - height + landing
  const hips = x - 10 - reach,
    shoulder = x + 5 + reach
  const headX = shoulder - 4
  const headY = flying
    ? Y - 18 - lift
    : y - 18 - Math.round((height + lift + 13) * 0.5) + Math.round(landing * 0.7)
  const hipY = Y + (flying ? Math.round(-clamp(vy / 105, -2, 2)) : Math.min(0, reach))
  const ink = fur['#']
  motionTail(c, hips - 5, hipY, rise, t * 7.3)
  runningLeg(c, hips, hipY + 2, x + back[2], y + back[3], false, false)
  runningLeg(c, shoulder, Y + 2, x + back[0], y + back[1], true, false)
  // A springy arched back and a white underside, with amber tabby stripes
  // that remain attached to the spine during compression and extension.
  const center = x - 3,
    width = 14 + reach
  oval(c, center, Y, width + 1, 8, ink)
  oval(c, center, Y, width, 7, fur.h)
  oval(c, hips, hipY, 7, 7, ink)
  oval(c, hips, hipY, 6, 6, fur.h)
  oval(c, center + 1, Y + 3, width - 2, 4, fur.w)
  for (let j = 0; j < 4; j++) {
    const xx = hips - 2 + j * (reach === 2 ? 5 : 4)
    const yy = Y - 6 + (j === 0 ? 2 : 0)
    line(c, xx, yy, xx + 1, yy + (j === 2 ? 4 : 3), fur.b, 2)
  }
  runningLeg(c, hips, hipY + 3, x + bx, y + by, false, true)
  runningLeg(c, shoulder, Y + 2, x + fx, y + fy, true, true)
  oval(c, hips, hipY + 2, 5, 4, fur.h)
  rect(c, hips - 4, hipY + 1, 4, 1, fur.b)
  rect(c, hips - 4, hipY + 3, 3, 1, fur.b)
  oval(c, shoulder, Y + 2, 5, 4, fur.w)
  rect(c, shoulder - 1, Y + 3, 3, 2, fur.h)
  scarf(c, headX - 4, headY + 15, t, true, flower)
  const blink = (t + 0.45) % 5.3 < 0.07
  head(c, headX, headY, blink, happy, flying && vy < 70 ? 'air' : 'side')
}

export function paintCat(
  c,
  px,
  py,
  t,
  pose,
  vy,
  landed,
  flower = false,
  happy = false,
  distance = 0,
  takeoff = null
) {
  const x = Math.round(px),
    y = Math.round(py) - 1
  const blink = (t + 1.2) % 4.4 < 0.125 || (t + 0.95) % 9.7 < 0.08
  if (pose === 'rest') return lieDown(c, x, y - 1, t, blink, happy, flower)
  if (pose !== 'sit') return movingCheese(c, x, y, t, pose, vy, landed, flower, happy, distance, takeoff)
  const bodyY = y - 10 + Number(Math.sin(t * 3.1) > 0.2)
  const headX = x - 11,
    headY = bodyY - 29
  tail(c, x - 11, bodyY + 3, t, true)
  oval(c, x - 1, bodyY - 2, 11, 11, fur['#'])
  oval(c, x - 1, bodyY - 2, 10, 10, fur.h)
  oval(c, x + 3, bodyY - 1, 6, 9, fur.w)
  oval(c, x - 7, bodyY + 1, 7, 7, fur['#'])
  oval(c, x - 7, bodyY + 1, 6, 6, fur.h)
  rect(c, x - 12, bodyY - 1, 5, 2, fur.b)
  rect(c, x - 13, bodyY + 2, 4, 1, fur.b)
  rect(c, x - 10, bodyY + 4, 4, 1, fur.b)
  for (const dx of [-8, -1, 6]) leg(c, x + dx, y - 5, x + dx, y - 2, fur.w, dx === -1)
  rect(c, x, y - 9, 7, 4, fur.w)
  scarf(c, headX + 2, headY + 19, t, false, flower)
  const cycle = t % 18.2
  const ear = happy ? 0 : cycle > 5.86 && cycle < 6.48 ? 2 : cycle > 5.72 && cycle < 6.62 ? 1 : 0
  head(c, headX, headY, blink, happy, 'front', ear)
}
