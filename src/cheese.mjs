import { rect, line, oval, stamp, clamp } from './pixels.mjs'
import { head, coat, collar } from './face.mjs'
export { head }

// The moving limbs use the same colours as the baked poses.
const fur = {
  '#': '#3a1f2e',
  h: '#f9ab57',
  r: '#c9652f',
  g: '#fbb562',
  w: '#fffaf0',
  s: '#ecc9ae',
  o: '#cf7a3a',
  e: '#e5bd9d',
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
    const dx = rest ? Math.sin(u * 1.95) * 11 + Math.sin(t * 2.3) * u * 1.5 : (14 - Math.abs(rise) * 0.4) * u
    const dy = rest
      ? 1.5 * Math.sin(u * Math.PI) - u * u * (10 + 1.6 * Math.cos(t * 2.8))
      : -Math.sin(u * 5.3) + Math.sin(u * 5 + t * 7.3) * 1.3 * u - rise * 0.85 * u * u
    points.push([Math.round(2 * (x - dx)), Math.round(2 * (y + dy))])
  }
  for (const edge of [true, false]) {
    for (const [j, [px, py]] of points.entries()) {
      const r = (edge ? 5 : 4) - Number(j >= 16) - Number(j >= 29)
      const band = j >= 26 || j % 8 < 3
      const ink = edge ? fur['#'] : band ? fur.r : fur.h
      rect(c, px - r, py - r + 1, r * 2 + 1, r * 2 - 1, ink)
      rect(c, px - r + 1, py - r, r * 2 - 1, r * 2 + 1, ink)
      if (!edge && !band) rect(c, px, py - r, 2, 1, fur.g)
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
  if (airborne) {
    // Leave from behind the cheek so the streamer clears the larger head.
    for (let j = 14; j >= 0; j--) {
      const p = j / 14
      const dy = Math.round(-4 * p + p * 1.6 * Math.sin(t * 8 - j * 0.44))
      const band = j % 5 === 4
      rect(c, x - j, y + dy - 1, 1, 5, fur['#'])
      if (j === 14) continue
      rect(c, x - j, y + dy, 1, 3, flower ? (band ? '#ffbf2e' : '#fff2cd') : band ? '#35336a' : '#e93f4c')
      rect(c, x - j, y + dy + 2, 1, 1, flower ? '#f2c48c' : '#a52a48')
    }
  }
  collar(c, x, y - 1, flower, airborne)
}

function lieDown(c, x, y, t, blink, happy, flower) {
  tail(c, x - 13, y - 4, t)
  coat(c, x, y + 1, true)
  const lift = Number(Math.sin(t * 3) > 0)
  scarf(c, x + 4, y - 7 - lift, t, false, flower)
  head(c, x + 2, y - 27 - lift, blink, happy)
}

// One 36-pixel gallop. Four offset sets of paws move 3 pixels backwards for
// every 3 pixels travelled while planted. Distances, not the RAF clock, drive it.
// Rows: front paw x/y, rear paw x/y, chest height, extension, head lift, tail rise.
const gallop = [
  [11, 0, -13, -5, 10, 2, 0, 4],
  [8, 0, -11, -6, 9, 1, 0, 6],
  [5, 0, -7, -6, 8, 0, 0, 8],
  [2, 0, -3, -5, 8, -1, 1, 10],
  [-1, -1, 0, -3, 9, -2, 1, 11],
  [-2, -3, 1, -1, 10, -2, 1, 10],
  [-1, -5, -2, 0, 11, -2, 2, 8],
  [2, -6, -5, 0, 11, -1, 1, 5],
  [6, -6, -8, 0, 10, 0, 1, 3],
  [10, -6, -11, 0, 10, 1, 0, 1],
  [13, -5, -13, -1, 11, 2, 0, 1],
  [14, -1, -14, -4, 11, 2, 0, 2],
]
const jump = [
  [7, -4, -10, 0, 10, 0, 2, 1],
  [10, -6, -12, -2, 10, 1, 3, -2],
  [14, -7, -14, -4, 10, 2, 2, -4],
  [15, -6, -15, -6, 9, 2, 2, -2],
  [14, -5, -12, -6, 9, 2, 1, 3],
  [11, -3, -8, -5, 10, 1, 0, 7],
  [9, -2, -5, -3, 10, 0, 0, 10],
  [8, 0, -5, -2, 10, 0, -1, 11],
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
    const back = [fx - 5, Math.min(fy - 2, -4), bx + 4, Math.min(by - 2, -4)]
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
  // A short stroke of ginger and a round white sock. The last row of the
  // toe stays on the same world pixel for the whole contact interval.
  const upper = near ? fur.h : fur.o
  const sock = near ? fur.w : fur.e
  const jx = Math.round((sx + x) / 2) + (front ? -2 : 2)
  const jy = Math.round((sy + y - 5) / 2)
  for (const edge of [true, false]) {
    const r = edge ? 4 : 3
    line(c, sx - r, sy - r, jx - r, jy - r, edge ? fur['#'] : upper, 2 * r + 1)
    line(c, jx - r, jy - r, x - r, y - 4 - r, edge ? fur['#'] : sock, 2 * r + 1)
    oval(c, x + 2, y - 4, r + 2, r, edge ? fur['#'] : sock)
  }
  if (near) {
    rect(c, x + 2, y - 3, 1, 2, fur.s)
    rect(c, x + 5, y - 3, 1, 2, fur.s)
  }
}

function movingCheese(c, x, y, t, pose, vy, landed, flower, happy, distance, takeoff) {
  const flying = pose === 'jump'
  const { near, back } = stride(distance, flying, vy, landed, takeoff)
  const [fx, fy, bx, by, height, reach, lift, rise] = near
  const landing = landed > 0 ? Math.round(2 * Math.sin((Math.PI * landed) / 0.105)) : 0
  const Y = y - height + landing
  const hips = x - 8 - reach,
    shoulder = x + 4 + reach
  const headX = shoulder - 4
  const headY = flying
    ? Y - 18 - lift
    : y - 18 - Math.round((height + lift + 10) * 0.5) + Math.round(landing * 0.7)
  const hipY = Y + (flying ? Math.round(-clamp(vy / 105, -2, 2)) : Math.min(0, reach))
  const ink = fur['#']
  tail(c, hips - 4, hipY, t, rise)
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
  const center = 2 * x - 4,
    width = 22 + 2 * reach
  oval(c, center, spine, width + 1, 13, ink)
  oval(c, hip, rear, 13, 13, ink)
  oval(c, center, spine, width, 12, fur.h)
  oval(c, hip, rear, 12, 12, fur.h)
  oval(c, center - 2, spine - 8, width - 6, 2, fur.g)
  oval(c, center + 4, spine + 8, width - 6, 4, fur.w)
  for (const [j, n] of [6, 7, 6].entries()) rect(c, center - 9 + j * 7, spine - 12 + (j ? 0 : 1), 3, n, fur.r)
  paw(false, true, bx, by)
  paw(true, true, fx, fy)
  // Blend the thigh and shoulder back into the flank.
  oval(c, hip, rear + 3, 9, 7, fur.h)
  oval(c, chest, spine + 2, 7, 6, fur.h)
  rect(c, hip - 11, rear - 2, 7, 2, fur.r)
  rect(c, hip - 11, rear + 2, 6, 2, fur.r)
  c.restore()
  scarf(c, headX - 1, headY + 14, t, true, flower)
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
  const headX = x - 10,
    headY = bodyY - 26
  tail(c, x - 6, y - 3, t)
  coat(c, x, y + 1, false)
  scarf(c, x - 7, headY + 20, t, false, flower)
  const cycle = t % 18.2
  const ear = happy ? 0 : cycle > 5.86 && cycle < 6.48 ? 2 : cycle > 5.72 && cycle < 6.62 ? 1 : 0
  head(c, headX, headY, blink, happy, 'front', ear)
}
