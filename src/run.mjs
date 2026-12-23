import { Course, GRAVITY, BASE_SPEED, JUMP, DOUBLE, SPRING, speedAt, verticalRate } from './course.mjs'

// Fixed world step keeps collision windows independent of display refresh.
export const STEP = 1 / 120
export const BOOST_TIME = 4.5
// Ten stars fill a special move and four seconds drain them. At a usual pace
// that is one special about every nine seconds (npm run balance).
export const LIGHTS = 10
export const BONUS_TIME = 4
// Leaving a roof this close to its edge, in seconds, counts as PERFECT.
export const PERFECT_TIME = 0.08
// The fish thief. Every star, perfect jump and full row of lights hurts it.
export const BOSS = { first: 2600, again: 5200, retry: 3200, time: 18, hp: 30, more: 10, row: 8, prize: 15 }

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
    this.combo = this.topCombo = this.perfects = this.rescued = 0
    this.boss = null
    this.nextBoss = BOSS.first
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
    // Just past the edge is still in time, as long as the first jump is allowed.
    const left = !first || spring ? Infinity : this.ground ? this.ground.end - this.x : 0
    const perfect = this.time > 0 && left <= PERFECT_TIME * this.speed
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
    if (perfect) {
      this.perfects++
      this.score++
      this.chain()
      this.emit('perfect')
      this.hurt(1)
    }
  }
  chain() {
    this.topCombo = Math.max(this.topCombo, ++this.combo)
  }
  hurt(points) {
    if (!this.boss) return
    this.boss.hp = Math.max(0, this.boss.hp - points)
    if (this.boss.hp) return
    this.score += BOSS.prize + 5 * this.rescued++
    this.boss = null
    this.nextBoss = this.x + BOSS.again
    this.emit('rescue')
  }
  chase(dt) {
    if (!this.boss) {
      if (this.x < this.nextBoss) return
      const max = BOSS.hp + BOSS.more * this.rescued
      this.boss = { hp: max, max, left: BOSS.time }
      this.emit('boss')
    } else if ((this.boss.left -= dt) <= 0) {
      this.boss = null
      this.nextBoss = this.x + BOSS.retry
      this.emit('escape')
    }
  }
  pickup(item) {
    if (item.taken) return
    const star = item.kind === 'star'
    const reach = star ? (this.magnet > 0 ? 64 : 20) : 18
    if (Math.abs(item.x - this.x - 4) >= reach || Math.abs(item.y - this.y + 15) >= reach) return
    item.taken = true
    this.chain()
    if (star) {
      // Only ordinary stars fill the row. A fish and the second point of a
      // paired star never count toward a new bonus.
      if (this.bonus) {
        this.score += 2
        this.emit('pair', item)
      } else {
        this.score++
        const full = ++this.lights === LIGHTS
        if (full) this.bonus = BONUS_TIME
        this.emit('collect', item)
        if (full) this.hurt(BOSS.row)
      }
      this.hurt(1)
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
      // Snap to the nearest physics tick to avoid an extra light or a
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
      for (const item of r.items) {
        this.pickup(item)
        // The two routes of a fork cannot both be collected.
        if (item.kind !== 'star' || item.taken || item.passed || r.upper || this.x - item.x < 30) continue
        item.passed = true
        this.combo = 0
      }
      if (this.ground || this.vy < 0) continue
      if (r.upper && this.canLand(r.upper, prevY, r.upper.y)) this.land(r.upper)
      else if (this.canLand(r, prevY, oldTop)) this.land(r)
    }
    if (this.y > 48) return this.fall('gap')
    this.chase(dt)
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
