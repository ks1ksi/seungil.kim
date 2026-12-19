import { rect, line, oval, stamp, clamp } from './pixels.mjs'
import { head, coat, collar } from './face.mjs'
export { head }

// The moving limbs use the same ginger, cream and cinnamon as the baked poses.
const fur = {
  '#': '#351d2d',
  a: '#e1873f',
  b: '#b5572b',
  t: '#ffc474',
  w: '#fffae7',
  s: '#eac1a3',
  h: '#f7a553',
}

// Lay the rings along a curve at the face's resolution. The tip curls back
// slightly when seated and follows the pelvis through each running stride.
function tail(c, x, y, t, rise) {
  const rest = rise === undefined
  c.save()
  c.scale(0.5, 0.5)
  const points = []
  for (let j = 0; j <= 30; j++) {
    const u = j / 30
    const dx = rest ? Math.sin(u * 1.82) * 16 + Math.sin(t * 2.3) * u * 2 : (19 - Math.abs(rise) * 0.47) * u
    const dy = rest
      ? 3 * Math.sin(u * Math.PI) - u * u * (8 + 3.6 * Math.cos(t * 2.8))
      : -2 * Math.sin(u * 5.3) + Math.sin(u * 5 + t * 7.3) * 1.8 * u - rise * u * u
    points.push([Math.round(2 * (x - dx)), Math.round(2 * (y + dy))])
  }
  for (const edge of [true, false]) {
    for (const [j, [px, py]] of points.entries()) {
      const r = (edge ? 5 : 4) - Number(j >= 16) - Number(j >= 29)
      const band = j >= 26 || j % 8 < 3
      const ink = edge ? fur['#'] : band ? fur.b : fur.h
      rect(c, px - r, py - r + 1, r * 2 + 1, r * 2 - 1, ink)
      rect(c, px - r + 1, py - r, r * 2 - 1, r * 2 + 1, ink)
      if (!edge && !band) rect(c, px, py - r, 2, 1, fur.t)
    }
  }
  c.restore()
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
  collar(c, x, y - 1, flower)
}

function lieDown(c, x, y, t, blink, happy, flower) {
  tail(c, x - 16, y - 5, t)
  coat(c, x, y + 1, true)
  const lift = Number(Math.sin(t * 3) > 0)
  scarf(c, x - 3, y - 14 - lift, t, false, flower)
  head(c, x + 2, y - 27 - lift, blink, happy)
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

function runningLeg(c, sx, sy, x, y, front, near) {
  // Shoulder, elbow, ankle and the rounded white toe. The last row of the
  // toe stays on the same world pixel for the whole contact interval.
  const depth = near ? fur.w : '#e1b3a0'
  const upper = front ? depth : near ? fur.a : '#ae552c'
  const jx = Math.round(sx * 0.56 + x * 0.44) + (front ? -4 : 4)
  const jy = Math.round((sy + y - 5) / 2)
  const ankle = Math.min(y - 5, Math.max(jy + 3, y - 9))
  const ax = front ? x : x - 4
  for (const edge of [true, false]) {
    const r = edge ? 4 : 3
    const top = edge ? fur['#'] : upper
    const end = edge ? fur['#'] : depth
    line(c, sx - r, sy - r, jx - r, jy - r, top, 2 * r + 1)
    line(c, jx - r, jy - r, ax - r, ankle - r, end, 2 * r + 1)
    line(c, ax - r, ankle - r, x - r, y - 4 - r, end, 2 * r + 1)
    oval(c, x + 2, y - 4, r + 2, r, end)
  }
  if (near) {
    rect(c, x + 4, y - 2, 1, 2, fur.s)
    rect(c, x + 1, y - 1, 1, 1, fur.s)
    if (front) rect(c, ax - 2, ankle - 1, 4, 3, fur.h)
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
  tail(c, hips - 5, hipY, t, rise)
  c.save()
  c.scale(0.5, 0.5)
  const hip = 2 * hips,
    chest = 2 * shoulder
  const rear = 2 * hipY,
    spine = 2 * Y
  const paw = (fore, near, dx, dy) =>
    runningLeg(c, fore ? chest : hip, (fore ? spine : rear) + 5, 2 * (x + dx), 2 * (y + dy) + 1, fore, near)
  paw(false, false, back[2], back[3])
  paw(true, false, back[0], back[1])
  const center = 2 * x - 6,
    width = 28 + 2 * reach
  oval(c, center, spine, width + 2, 16, ink)
  oval(c, hip, rear, 15, 15, ink)
  oval(c, center, spine, width, 14, fur.h)
  oval(c, hip, rear, 13, 13, fur.h)
  oval(c, center, spine - 8, width - 4, 5, fur.t)
  oval(c, center + 2, spine + 7, width - 3, 7, fur.w)
  for (let j = 0; j < 5; j++) {
    const xx = hip - 6 + j * (8 + reach)
    const yy = spine - 12 + (j === 0 ? 4 : j === 1 ? 1 : 0)
    line(c, xx, yy, xx + 4, yy + 5, fur.b, 3)
    line(c, xx + 5, yy + 6, xx + 6, yy + 10 - (j % 2) * 3, fur.a, 2)
  }
  paw(false, true, bx, by)
  paw(true, true, fx, fy)
  oval(c, hip, rear + 4, 11, 8, fur.h)
  line(c, hip - 10, rear, hip, rear + 3, fur.b, 2)
  line(c, hip - 10, rear + 5, hip - 2, rear + 7, fur.b, 2)
  oval(c, chest, spine + 4, 10, 9, fur.w)
  oval(c, chest, spine + 7, 3, 2, fur.h)
  c.restore()
  scarf(c, headX - 3, headY + 15, t, true, flower)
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
  if (pose === 'rest') return lieDown(c, x, y, t, blink, happy, flower)
  if (pose !== 'sit') return movingCheese(c, x, y, t, pose, vy, landed, flower, happy, distance, takeoff)
  const bodyY = y - 10 + Number(Math.sin(t * 3.1) > 0.2)
  const headX = x - 11,
    headY = bodyY - 29
  tail(c, x - 11, bodyY + 3, t)
  coat(c, x, y + 1, false)
  scarf(c, x - 8, headY + 20, t, false, flower)
  const cycle = t % 18.2
  const ear = happy ? 0 : cycle > 5.86 && cycle < 6.48 ? 2 : cycle > 5.72 && cycle < 6.62 ? 1 : 0
  head(c, headX, headY, blink, happy, 'front', ear)
}
