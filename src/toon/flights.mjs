import { star, sticker, starIcon, clamp, mix } from './ink.mjs'

// Arrive before the first of the ten lights starts to fade.
const flightTime = 0.38
const impactTime = 0.22
const ease = (t) => t * t * (3 - 2 * t)

// Coordinates are measured from the common parent of the world and the gauge.
// Never read layout during a flight. Re-measure when a phone rotates or the
// gauge reflows; retain the normalized point where Cheese caught the star.
export class Flights {
  constructor(root, gauge, arrive) {
    this.root = root
    this.gauge = gauge
    this.lights = [...gauge.children]
    this.arrive = arrive
    this.jobs = []
    this.cursor = { x: 0, y: 0 }
    this.canvas = root.querySelector('.rk-flights')
    this.c = this.canvas.getContext('2d')
    this.slots = this.lights.map((light) => {
      const slot = document.createElement('canvas')
      slot.width = slot.height = 48
      starIcon(slot.getContext('2d'))
      light.append(slot)
      return slot
    })
  }
  resize(scene, stage) {
    const box = this.root.getBoundingClientRect()
    const scale = scene.w / stage.width
    this.w = scene.w
    this.h = box.height * scale
    this.worldH = stage.height * scale
    if (!this.gauge.hidden) this.measure(box)
    const k = Math.min(scene.k, 3)
    this.canvas.width = Math.round(this.w * k)
    this.canvas.height = Math.round(this.h * k)
    this.c.setTransform(k, 0, 0, k, 0, 0)
    this.dirty = false
  }
  // On the title screen the gauge has display:none. Its first real boxes
  // are available when Play reveals it, even if the viewport never changes.
  measure(box = this.root.getBoundingClientRect()) {
    if (!this.w || !box.width) return
    const scale = this.w / box.width
    this.targets = this.slots.map((slot) => {
      const b = slot.getBoundingClientRect()
      return {
        x: (b.left + b.width / 2 - box.left) * scale,
        y: (b.top + b.height / 2 - box.top) * scale,
        size: Math.max(4, b.width * scale * 0.45),
      }
    })
  }
  // The gauge trail occupies a small fraction of a phone-sized canvas.
  // Include the previous frame's strokes, round joins and antialiased edges.
  cover(x, y, r) {
    if (!this.dirty) {
      this.left = this.right = x
      this.top = this.bottom = y
      this.dirty = true
    }
    this.left = Math.min(this.left, x - r)
    this.right = Math.max(this.right, x + r)
    this.top = Math.min(this.top, y - r)
    this.bottom = Math.max(this.bottom, y + r)
  }
  wipe() {
    if (!this.dirty) return
    this.c.clearRect(this.left, this.top, this.right - this.left, this.bottom - this.top)
    this.dirty = false
  }
  sync(count) {
    this.jobs.length = 0
    this.wipe()
    this.lights.forEach((light, index) => {
      light.toggleAttribute('data-lit', index < count)
      light.removeAttribute('data-catch')
    })
  }
  dim(index) {
    this.lights[index].removeAttribute('data-lit')
    // At low refresh rates the flight and first countdown tick can end in
    // the same frame. The later paint must not turn the spent light back on.
    for (const job of this.jobs) if (job.index === index) job.dimmed = true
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
    const light = this.lights[job.index]
    if (!job.dimmed) light.setAttribute('data-lit', '')
    if (animate) light.setAttribute('data-catch', '')
    this.arrive(job.index)
  }
  point(job, dest, progress) {
    const t = clamp(progress)
    const x = job.catX * this.w
    const y = job.catY * this.worldH
    if (t < 0.16) {
      const q = ease(t / 0.16)
      this.cursor.x = mix(job.x * this.w, x, q)
      this.cursor.y = mix(job.y * this.worldH, y, q)
      return this.cursor
    }
    const q = ease((t - 0.16) / 0.84)
    // A swooping arc with a vertical approach to the chosen star.
    const span = dest.x - x
    const rise = 14 + 0.045 * Math.abs(span)
    const side = span > 0 ? 26 : -22
    const u = 1 - q
    this.cursor.x = x + span * (1 - u * u) + 3 * u * u * q * side
    this.cursor.y = y + (dest.y - y) * q * q - 3 * q * u * rise
    return this.cursor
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
          this.lights[job.index].removeAttribute('data-catch')
          this.jobs.splice(n, 1)
          continue
        }
        this.cover(target.x, target.y, 26)
        c.strokeStyle = '#ffe95c'
        c.lineWidth = 3 * (1 - k)
        star(c, target.x, target.y, 7 + k * 14, 0.6, 9, k)
        c.stroke()
        continue
      }
      const p = age / flightTime
      for (let j = 9; j > 0; j--) {
        if (p - j * 0.02 < 0) continue
        const { x, y } = this.point(job, target, p - j * 0.02)
        this.cover(x, y, 6)
        c.globalAlpha = 1 - j / 10
        c.fillStyle = j > 4 ? '#ff7a3c' : '#ffe95c'
        c.beginPath()
        c.arc(x, y, 3.6 * (1 - j / 11), 0, 7)
        c.fill()
      }
      c.globalAlpha = 1
      const { x, y } = this.point(job, target, p)
      this.cover(x, y, Math.max(8, target.size) + 5)
      star(c, x, y, mix(7.4, target.size, p) + Math.sin(Math.PI * p), 0.5, 5, age * 9 - 1.57)
      sticker(c, '#ffd93b', 0.9, 0.9)
    }
  }
}
