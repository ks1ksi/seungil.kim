import { rect, surface, halo, shine, clamp, lerp } from './pixels.mjs'
import { paintStar, starIcon } from './sprites.mjs'

// Arrive before the first of the six lights starts to fade.
const flightTime = 0.46
const impactTime = 0.22
const ease = (t) => t * t * (3 - 2 * t)

// Coordinates are measured from the common parent of the world and the links.
// Never read layout during a flight. Re-measure when a phone rotates or the
// navigation reflows; retain the normalized point where Cheese caught the star.
export class Flights {
  constructor(root, links, arrive) {
    this.root = root
    this.links = links
    this.arrive = arrive
    this.jobs = []
    this.canvas = root.querySelector('.rk-flights')
    this.c = this.canvas.getContext('2d')
    this.stamp = surface(36, 36)
    paintStar(this.stamp, 18, 18, 0)
    this.slots = links.map((link) => {
      const slot = document.createElement('canvas')
      slot.setAttribute('aria-hidden', 'true')
      slot.className = 'rk-slot'
      slot.width = slot.height = 18
      starIcon(slot.getContext('2d'), 9, 9)
      link.append(slot)
      return slot
    })
  }
  resize(scene, stage) {
    const box = this.root.getBoundingClientRect()
    const scale = scene.w / stage.width
    const w = scene.w
    const h = Math.round(box.height * scale)
    this.worldH = (stage.height / box.height) * h
    this.targets = this.slots.map((slot) => {
      const b = slot.getBoundingClientRect()
      return {
        x: ((b.left + b.width / 2 - box.left) * w) / box.width,
        y: ((b.top + b.height / 2 - box.top) * h) / box.height,
        size: Math.max(5, b.width * scale),
      }
    })
    this.canvas.width = w
    this.canvas.height = h
    this.c.imageSmoothingEnabled = false
  }
  clear() {
    this.jobs.length = 0
    this.c.clearRect(0, 0, this.canvas.width, this.canvas.height)
    for (const a of this.links) {
      a.removeAttribute('data-lit')
      a.removeAttribute('data-catch')
    }
  }
  start(index, at, scene, run, source, motion) {
    const job = {
      index,
      at,
      arrived: false,
      x: (scene.anchor + source.x - run.x) / scene.w,
      y: (scene.ground + source.y) / scene.h,
      catX: (scene.anchor + 6) / scene.w,
      catY: (scene.ground + run.y - 17) / scene.h,
    }
    if (!motion) return this.finish(job, false)
    this.jobs.push(job)
  }
  finish(job, animate) {
    job.arrived = true
    const link = this.links[job.index]
    link.setAttribute('data-lit', '')
    if (animate) link.setAttribute('data-catch', '')
    this.arrive(job.index)
  }
  point(job, dest, progress) {
    const t = clamp(progress, 0, 1)
    const w = this.canvas.width
    const x = job.catX * w,
      y = job.catY * this.worldH
    if (t < 0.16) {
      const q = ease(t / 0.16)
      return [lerp(job.x * w, x, q), lerp(job.y * this.worldH, y, q)]
    }
    const q = ease((t - 0.16) / 0.84)
    // A swooping arc with a vertical approach to the selected link.
    const span = dest.x - x,
      rise = 14 + 0.045 * Math.abs(span)
    const side = span > 0 ? 26 : -22
    const u = 1 - q
    return [x + span * (1 - u * u) + 3 * u * u * q * side, y + (dest.y - y) * q * q - 3 * q * u * rise]
  }
  paint(t) {
    if (!this.jobs.length || !this.targets) return
    const c = this.c
    c.clearRect(0, 0, this.canvas.width, this.canvas.height)
    for (let n = this.jobs.length - 1; n >= 0; n--) {
      const job = this.jobs[n],
        target = this.targets[job.index]
      const age = t - job.at
      if (age < 0) continue
      if (age >= flightTime) {
        if (!job.arrived) this.finish(job, true)
        const k = (age - flightTime) / impactTime
        if (k >= 1) {
          this.links[job.index].removeAttribute('data-catch')
          this.jobs.splice(n, 1)
          continue
        }
        c.globalAlpha = 1 - k
        const x = target.x,
          y = target.y,
          r = 7 + k * 16
        halo(c, x, y, 16, '#ffd74a', 0.65)
        for (let i = 0; i < 7; i++) {
          const a = (Math.PI * 2 * i) / 7
          shine(c, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, '#fff39c', '#ffc661')
        }
        c.globalAlpha = 1
        continue
      }
      const p = age / flightTime
      for (let j = 13; j > 0; j--) {
        const q = p - j * 0.014
        if (q < 0) continue
        const [x, y] = this.point(job, target, q)
        const f = 1 - j / 15
        c.globalAlpha = f * (q < 0.1 ? 0.4 : 0.83)
        if (j % 4 === 0)
          shine(c, x + Math.sin(11 * j + age * 14) * 4, y + 2, j === 12 ? 1 : 2, '#fff8bd', '#ffb250')
        else rect(c, x - 2 * f, y - 2 * f, 1 + f * 3, 1 + f * 3, j > 5 ? '#ffac36' : '#fff6ac')
      }
      c.globalAlpha = 1
      const [x, y] = this.point(job, target, p)
      const size = Math.round(2 * (lerp(13, target.size, p) + Math.sin(Math.PI * p)))
      c.drawImage(this.stamp.canvas, Math.round(x - size / 2), Math.round(y - size / 2), size, size)
    }
  }
}
