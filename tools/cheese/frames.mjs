import { surface, oval, rect } from '../../src/pixels.mjs'
import { paintCat } from '../../src/cheese.mjs'
import { GRAVITY, JUMP, BASE_SPEED, riseAt, flightTime, verticalRate } from '../../src/course.mjs'
import { skyScene } from '../../src/sky.mjs'
import { cityScene } from '../../src/city.mjs'
import { makeRoof, ROOF_TOP } from '../../src/roofs.mjs'
import { wear, head } from './rig.mjs'
import { CX, CHIN, W, H } from './portrait.mjs'

// A fixed pivot makes frame-by-frame comparisons independent of each outline.
export const box = { w: 80, h: 56, x: 41, y: 48 }
const rate = verticalRate(1)
const flight = flightTime(JUMP, 0) / rate
export const cycles = {
  face: { n: 1, hz: 0 },
  sit: { n: 218, hz: 12 },
  run: { n: 36, hz: BASE_SPEED * 0.56 },
  jump: { n: 60, hz: 60 },
  rest: { n: 96, hz: 12 },
}

export function sample(pose, frame) {
  if (pose === 'run') return { pose, distance: frame, t: frame / BASE_SPEED }
  const t = frame / (cycles[pose].hz || 1)
  if (pose !== 'jump') return { pose, t }
  if (t < flight)
    return {
      pose,
      t,
      vy: GRAVITY * rate * t - JUMP,
      height: riseAt(JUMP, t * rate),
      takeoff: { start: -JUMP, ground: true, phase: 0, vy: 0 },
    }
  const grounded = t - flight
  return {
    pose: 'run',
    t,
    distance: Math.round(grounded * BASE_SPEED),
    landed: Math.max(0, 0.105 - grounded),
  }
}

function paint(c, model, pose, k, flower) {
  wear(model)
  const { t, vy = 0, distance = 0, landed = 0, takeoff = null, pose: action } = sample(pose, k)
  if (pose === 'face') head(c, CX - 11, CHIN - 22)
  else paintCat(c, box.x, box.y, t, action, vy, landed, flower, false, distance, takeoff)
}

export function sprite(model, pose, k = 0, flower = false) {
  const front = pose === 'face'
  const w = front ? W : box.w,
    h = front ? H : box.h
  const c = surface(w * 2, h * 2)
  c.scale(2, 2)
  paint(c, model, pose, k, flower)
  const reduced = surface(w, h)
  reduced.drawImage(c.canvas, 0, 0, w, h)
  return reduced.canvas
}
export function atlas(model, flower = false) {
  // 12 columns. Idle / run at 3px intervals / jump / rest.
  const c = surface(12 * box.w, 4 * box.h)
  for (const [i, pose] of ['sit', 'run', 'jump', 'rest'].entries()) {
    const frames = cycles[pose].n
    for (let j = 0; j < 12; j++) {
      const k =
        pose === 'sit'
          ? [0, 4, 12, 23, 39, 55, 69, 72, 76, 79, 96, 105][j]
          : pose === 'jump'
            ? Math.round((j * (frames - 1)) / 11)
            : Math.floor((j * frames) / 12)
      const pic = sprite(model, pose, k, flower)
      c.drawImage(pic, j * box.w, i * box.h)
    }
  }
  return c.canvas
}

const sw = 416,
  sh = 224,
  ground = 189
function backdrop() {
  const c = surface(sw, sh, false)
  skyScene(sw, sh, 132)(c, 3.93, 0.28)
  cityScene(sw, sh, 132, ground + 8)(c, 3.93, 0, 0.28)
  c.drawImage(makeRoof(4, sw + 8), -4, ground - ROOF_TOP)
  return c.canvas
}

export function stage(canvas) {
  canvas.width = sw
  canvas.height = sh
  const c = canvas.getContext('2d', { alpha: false })
  c.imageSmoothingEnabled = false
  const bg = backdrop()
  const actor = surface(box.w * 2, box.h * 2)
  const face = surface(W * 2, H * 2)
  actor.scale(2, 2)
  face.scale(2, 2)
  return function draw({ model, pose, frame, flower, compare, grid }) {
    c.drawImage(bg, 0, 0)
    const portrait = pose === 'face'
    const target = portrait ? face : actor
    const img = target.canvas
    const w = img.width / 2,
      h = img.height / 2
    const scale = portrait ? (compare ? 5 : 7) : pose === 'jump' ? 2 : compare ? 3 : 4
    const { height = 0 } = sample(pose, frame)
    function show(cat, center) {
      target.clearRect(0, 0, w, h)
      paint(target, cat, pose, frame, flower)
      const x = center - (portrait ? CX : box.x) * scale
      const y = portrait ? Math.floor((sh - H * scale) / 2) : ground - Math.round((box.y + height) * scale)
      if (!portrait) oval(c, center - 4, ground + 3, Math.round((13 - height * 0.08) * scale), 3, '#16102f88')
      c.drawImage(img, x, y, w * scale, h * scale)
      if (grid) {
        const top = portrait ? y : y + scale * 3
        const left = Math.max(compare ? center - sw / 4 : 0, x)
        const width = Math.min(compare ? sw / 2 : sw, w * scale)
        const bottom = Math.min(sh, y + scale * h)
        for (let xx = x; xx <= x + w * scale; xx += scale)
          if (xx >= left && xx <= left + width) rect(c, xx, top, 1, bottom - top, '#1b143944')
        for (let yy = top; yy <= bottom; yy += scale) rect(c, left, yy, width, 1, '#1b143944')
      }
    }
    if (compare) {
      show(null, sw / 4)
      rect(c, sw / 2, 0, 1, sh, '#fff1de47')
    }
    show(model, compare ? (3 * sw) / 4 : sw / 2)
  }
}
