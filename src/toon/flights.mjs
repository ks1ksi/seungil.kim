import { star, sticker, starIcon, clamp, mix } from './ink.mjs'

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
    this.slots = links.map((link) => {
      const slot = document.createElement('canvas')
      slot.setAttribute('aria-hidden', 'true')
      slot.className = 'rk-slot'
      slot.width = slot.height = 48
      starIcon(slot.getContext('2d'))
      link.append(slot)
      return slot
    })
  }
  resize(scene, stage) {
    const box = this.root.getBoundingClientRect()
    const scale = scene.w / stage.width
    this.w = scene.w
    this.h = box.height * scale
    this.worldH = stage.height * scale
    this.targets = this.slots.map((slot) => {
      const b = slot.getBoundingClientRect()
      return {
        x: (b.left + b.width / 2 - box.left) * scale,
        y: (b.top + b.height / 2 - box.top) * scale,
        size: Math.max(4, b.width * scale * 0.45),
      }
    })
    const k = Math.min(scene.k, 3)
    this.canvas.width = Math.round(this.w * k)
    this.canvas.height = Math.round(this.h * k)
    this.c.setTransform(k, 0, 0, k, 0, 0)
  }
  wipe() {
    this.c.clearRect(0, 0, this.w || 1, this.h || 1)
  }
  clear() {
    this.jobs.length = 0
    this.wipe()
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
    const t = clamp(progress)
    const x = job.catX * this.w
    const y = job.catY * this.worldH
    if (t < 0.16) {
      const q = ease(t / 0.16)
      return [mix(job.x * this.w, x, q), mix(job.y * this.worldH, y, q)]
    }
    const q = ease((t - 0.16) / 0.84)
    // A swooping arc with a vertical approach to the selected link.
    const span = dest.x - x
    const rise = 14 + 0.045 * Math.abs(span)
    const side = span > 0 ? 26 : -22
    const u = 1 - q
    return [x + span * (1 - u * u) + 3 * u * u * q * side, y + (dest.y - y) * q * q - 3 * q * u * rise]
  }
  paint(t) {
    if (!this.jobs.length || !this.targets) return
    const c = this.c
    this.wipe()
    for (let n = this.jobs.length - 1; n >= 0; n--) {
      const job = this.jobs[n]
      const target = this.targets[job.index]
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
        c.strokeStyle = '#ffe95c'
        c.lineWidth = 3 * (1 - k)
        star(c, target.x, target.y, 7 + k * 14, 0.6, 9, k)
        c.stroke()
        continue
      }
      const p = age / flightTime
      for (let j = 9; j > 0; j--) {
        if (p - j * 0.02 < 0) continue
        const [x, y] = this.point(job, target, p - j * 0.02)
        c.globalAlpha = 1 - j / 10
        c.fillStyle = j > 4 ? '#ff7a3c' : '#ffe95c'
        c.beginPath()
        c.arc(x, y, 3.6 * (1 - j / 11), 0, 7)
        c.fill()
      }
      c.globalAlpha = 1
      const [x, y] = this.point(job, target, p)
      star(c, x, y, mix(7.4, target.size, p) + Math.sin(Math.PI * p), 0.5, 5, age * 9 - 1.57)
      sticker(c, '#ffd93b', 0.9, 0.9)
    }
  }
}
