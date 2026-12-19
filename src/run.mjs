import { Course, GRAVITY, BASE_SPEED, JUMP, DOUBLE, SPRING, speedAt, verticalRate } from './course.mjs'

// Fixed world step keeps collision windows independent of display refresh.
export const STEP = 1 / 120
export const BOOST_TIME = 4.5
export const LIGHTS = 6
export const BONUS_TIME = 3.6

export class Rooftops {
  constructor(emit = () => {}, seed) {
    this.emit = emit
    this.reset(seed)
  }
  reset(seed) {
    const lastOpener = seed === undefined ? this.course?.opener : undefined
    this.course = new Course(seed ?? Math.floor(Math.random() * 4294967296), lastOpener)
    this.roofs = []
    this.status = 'ready'
    this.cause = ''
    this.x = this.y = this.vy = this.time = this.score = this.footfall = 0
    this.extend()
    this.takeoff = null
    this.current = this.ground = this.roofs[0]
    this.pace = 1
    this.speed = BASE_SPEED
    this.buffer = this.grace = this.jumps = this.landed = 0
    this.lights = this.bonus = 0
    this.magnet = this.treats = this.fish = 0
    this.paused = false
  }
  extend() {
    // Cover the widest camera (1260 pixels with a 164-pixel left margin).
    while (!this.roofs.length || this.roofs[this.roofs.length - 1].end < this.x + 1120)
      this.roofs.push(this.course.next())
  }
  // Screen motion is quantized to whole pixels. Use that same displacement
  // to move each planted foot independent of fractional world position.
  get strideX() {
    return Math.round(this.x) - this.footfall + 3
  }
  jump() {
    if (this.paused || this.status === 'over') return
    if (this.status === 'ready') {
      this.status = 'running'
      this.emit('start')
    }
    // A late pad tap must not shorten an automatic spring launch.
    if (this.takeoff?.start === -SPRING && this.vy < -JUMP) return
    const first = !!this.ground || this.grace > 0
    if (!first && this.jumps >= 2) {
      this.buffer = 0.1
      return
    }
    // A tap on the blue spring gets the same launch as an automatic bounce.
    const spring = first && this.current.pad && this.x >= this.current.end - 44
    const start = -(spring ? SPRING : first ? JUMP : DOUBLE)
    this.takeoff =
      this.time > 0
        ? {
            ground: !!this.ground,
            phase: this.strideX,
            vy: this.vy,
            start,
          }
        : null
    this.jumps = first ? 1 : 2
    this.vy = start
    this.ground = null
    this.buffer = this.grace = this.landed = 0
    this.emit(spring ? 'spring' : first ? 'jump' : 'double')
  }
  pickup(item) {
    if (item.taken) return
    const star = item.kind === 'star'
    const reach = star ? (this.magnet > 0 ? 64 : 20) : 18
    if (Math.abs(item.x - this.x - 4) >= reach || Math.abs(item.y - this.y + 15) >= reach) return
    item.taken = true
    if (star) {
      // Only ordinary stars fill the row. A fish and the second point of a
      // paired star never count toward a new bonus.
      if (this.bonus) {
        this.score += 2
        this.emit('pair', item)
      } else {
        this.score++
        if (++this.lights === LIGHTS) this.bonus = BONUS_TIME
        this.emit('collect', item)
      }
    } else if (item.kind === 'treat') {
      this.treats++
      this.magnet = BOOST_TIME
      this.emit('treat', item)
    } else {
      this.score += 3
      this.fish++
      this.emit('fish', item)
    }
  }
  fall(cause) {
    this.status = 'over'
    this.cause = cause
    this.buffer = this.grace = this.magnet = 0
    this.emit('fall')
  }
  step(dt) {
    if (this.status !== 'running' || this.paused) return
    this.time += dt
    this.landed = Math.max(0, this.landed - dt)
    this.buffer = Math.max(0, this.buffer - dt)
    this.magnet = Math.max(0, this.magnet - dt)
    if (this.bonus) {
      // Snap to the nearest physics tick to avoid a seventh light or a
      // one-frame extension at the edge of a countdown interval.
      const ticks = Math.max(0, Math.round((this.bonus - dt) / STEP))
      this.bonus = ticks * STEP
      const remaining = Math.ceil(ticks / (BONUS_TIME / STEP / LIGHTS))
      if (remaining !== this.lights) {
        this.lights = remaining
        this.emit('dim', remaining)
      }
    }
    this.pace = speedAt(this.x)
    this.speed = BASE_SPEED * this.pace
    this.x += this.speed * dt
    if (this.ground?.pad && this.x >= this.ground.end - 22) this.jump()
    if (this.ground && this.x > this.ground.end + 3) {
      this.grace = 0.095
      this.ground = null
      this.jumps = 1
    }
    const prevY = this.y
    if (!this.ground) {
      this.grace = Math.max(0, this.grace - dt)
      const stepY = dt * verticalRate(this.pace)
      this.y += this.vy * stepY + GRAVITY * stepY * stepY * 0.5
      this.vy += GRAVITY * stepY
    }
    for (const r of this.roofs) {
      const oldTop = r.y
      if (r.kind === 'lift') {
        r.y = r.baseY + 11 * Math.sin(this.time * 2.75 + r.index)
        if (this.ground === r) this.y = r.y
      }
      if (this.x < r.start - 90 || this.x > r.end + r.gap + 72) continue
      if (r.barrier && Math.abs(this.x + 2 - r.barrier) < 12 && this.y > r.y - 14 && this.y <= r.y + 3) {
        this.fall('barrier')
        return
      }
      for (const item of r.items) this.pickup(item)
      if (this.ground || this.vy < 0) continue
      if (r.upper && this.canLand(r.upper, prevY, r.upper.y)) this.land(r.upper)
      else if (this.canLand(r, prevY, oldTop)) this.land(r)
    }
    if (this.y > 48) return this.fall('gap')
    if (this.roofs[0].end + this.roofs[0].gap < this.x - 190) this.roofs.shift()
    this.extend()
  }
  canLand(roof, prevY, oldTop) {
    return this.x >= roof.start - 7 && this.x <= roof.end + 3 && prevY <= oldTop && this.y >= roof.y
  }
  land(roof) {
    this.y = roof.y
    this.footfall = Math.round(this.x)
    this.takeoff = null
    this.current = this.ground = roof
    this.vy = this.jumps = this.grace = 0
    this.landed = 0.092
    this.emit('land', roof)
    if (this.buffer > 0) this.jump()
  }
}
