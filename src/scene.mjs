import { paintCat } from './cheese.mjs'
import { clamp, rect, oval, shine, random, surface } from './pixels.mjs'
import { skyScene } from './sky.mjs'
import { cityScene } from './city.mjs'
import { paintStar, drawSnack, drawHeart } from './sprites.mjs'
import { makeTile, launchMark, warning } from './platforms.mjs'
import { ROOF_TOP } from './roofs.mjs'

export class Scene {
  constructor(canvas) {
    this.canvas = canvas
    this.screen = canvas.getContext('2d', { alpha: false })
    this.c = surface(1, 1, false)
    // Retired platforms and their raster art can be collected together.
    this.roofs = new WeakMap()
    this.liftBases = new Map()
    this.bursts = []
    this.random = random(99)
    this.flower = false
    this.petAt = this.snackAt = -100
    this.dust = Array.from({ length: 22 }, () => [this.random(), this.random(), this.random()])
  }
  resize(width, height, density = 1) {
    if (!(width > 0 && height > 0)) return
    const shape = clamp(width / height, 0.32, 4.5)
    // A phone needs this much road to leave a reaction time at full speed.
    const w = Math.round(clamp(288 * shape, 272, 1260))
    const h = Math.round(w / shape)
    // A fractional zoom would show some art pixels wider than others. Enlarge
    // the finished frame by a whole number, then let the browser blend only
    // the last fraction, which stays under one device pixel.
    const zoom = (width * density) / (w * 2)
    const whole = Math.abs(zoom - Math.round(zoom)) < 0.004
    const enlarge = whole || zoom < 1 ? 1 : Math.max(2, Math.floor(zoom))
    this.canvas.style.imageRendering = whole ? '' : 'auto'
    if (w === this.w && h === this.h && enlarge === this.enlarge) return
    this.enlarge = enlarge
    this.canvas.width = w * 2 * enlarge
    this.canvas.height = h * 2 * enlarge
    this.screen.imageSmoothingEnabled = false
    if (w === this.w && h === this.h) return
    this.w = w
    this.h = h
    // The scenery and collision map share a logical grid. Only the actor
    // has half-pixel features, rendered directly to the larger backing store.
    this.c.canvas.width = w * 2
    this.c.canvas.height = h * 2
    this.c.setTransform(2, 0, 0, 2, 0, 0)
    this.c.imageSmoothingEnabled = false
    this.ground = h - Math.min(110, Math.round(h * 0.215))
    const horizon = this.ground - 64
    // On narrow screens Cheese also runs closer to the left edge.
    this.anchor = Math.round(clamp(w * 0.208 - Math.max(0, 420 - w) * 0.16, 33, 164))
    this.sky = skyScene(w, h, horizon)
    this.city = cityScene(w, h, horizon, this.ground)
  }
  fx(kind, run, roof, t) {
    const x = roof?.x ?? run.x
    const y = roof?.y ?? run.y
    switch (kind) {
      case 'jump':
      case 'land':
        this.burst(t, x, y, 6, 20, 0.24, ['#ffddb7', '#ffdfd3', '#ffbaa8'], true)
        break
      case 'spring':
        this.burst(t, x, y, 16, 64, 0.43, ['#f1fff6', '#87fff0', '#45cdeb'], true)
        break
      case 'double':
        this.burst(t, x, y, 10, 43, 0.33, ['#fcceb6', '#ffe678', '#fcfbeb'])
        break
      case 'pair':
        this.burst(t, x, y, 12, 38, 0.33, ['#93fff5', '#bbd9ff', '#fffddb'])
        break
      case 'collect':
        this.burst(t, x, y, 10, 36, 0.31, ['#ffbe46', '#ffea87', '#fffddc'])
        break
      case 'treat':
      case 'fish':
        this.snackAt = t
        this.burst(t, x, y, 16, 40, 0.6, kind === 'fish' ? ['#ffeb89', '#ffb350'] : ['#fe6189', '#ffcebc'])
        break
    }
  }
  burst(t, x, y, count, speed, life, colors, ground = false) {
    for (let i = 0; i < count; i++) {
      const a = this.random(0, 6.28)
      const v = this.random(speed * 0.3, speed * 1.1)
      this.bursts.push({
        t,
        x,
        y,
        dx: Math.cos(a) * v,
        dy: ground ? -Math.abs(Math.sin(a)) * v : Math.sin(a) * v - 10,
        life: this.random(life * 0.65, life),
        col: colors[i % colors.length],
        flash: !ground && i % 6 === 0,
      })
    }
  }
  tile(roof, scroll, y) {
    let sprite = this.roofs.get(roof)
    if (!sprite) {
      sprite = makeTile(roof.kind, roof.style, roof.end - roof.start)
      this.roofs.set(roof, sprite)
    }
    const x = roof.start - scroll - 2
    this.c.drawImage(sprite, x, y - ROOF_TOP)
    if (roof.kind === 'lift') {
      const width = roof.end - roof.start
      if (!this.liftBases.has(width)) this.liftBases.set(width, makeTile('foundation', 1, width))
      this.c.drawImage(this.liftBases.get(width), x, this.ground + roof.baseY + 33 - ROOF_TOP)
    }
  }
  paint(run, t, calm = false) {
    if (!this.w) return
    const { c, w, h, ground, anchor } = this
    const scroll = Math.round(run.x) - anchor
    const ready = run.status === 'ready'
    const cycle = run.x % 10800
    const phase = clamp(Math.min(cycle - 540, 10080 - cycle) / 2720, 0, 1)
    const night = phase * phase * (3 - 2 * phase)
    this.sky(c, t, night)
    this.city(c, t, run.x, night)
    // Tiny amber particles in the warmer air above the rooftops.
    for (const [x, y, u] of this.dust) {
      const px = (w + ((x * w - 2.5 * t - run.x * 0.5) % w)) % w
      const py = ground - 6 - y * 65 + 3 * Math.sin(t * 1.4 + u * 22)
      c.globalAlpha = 0.18 + Math.sin(t * 1.2 + 13 * u) ** 2 * 0.57
      rect(c, px, py, 1, 1, '#ffedac')
    }
    c.globalAlpha = 1
    for (const r of run.roofs) {
      const left = r.start - scroll,
        end = r.end - scroll
      if (left > w + 20) break
      if (end + r.gap < -20) continue
      const y = Math.round(ground + r.y)
      if (end >= -5) {
        this.tile(r, scroll, y)
        if (r.upper) this.tile(r.upper, scroll, ground + r.upper.y)
        if (r.pad || r.wide) launchMark(c, end, y, t, r.pad)
        if (r.barrier) warning(c, r.barrier - scroll, y, calm ? 0 : t)
      }
      for (const item of r.items) {
        const sx = item.x - scroll
        // Leave the result and the retry button on a clear sky.
        if (run.status === 'over' || item.taken || sx < -20 || sx > w + 20) continue
        if (ready && w / h > 1.92 && Math.abs(sx - w / 2) < w * 0.2) continue
        if (item.kind === 'star') paintStar(c, sx, ground + item.y, t + item.x * 0.056, run.bonus > 0)
        else drawSnack(c, item.kind, sx, ground + item.y, t)
      }
    }
    const bonk = run.cause === 'barrier'
    if (run.status !== 'over' || bonk) {
      const y = ground + run.y
      if (run.ground) oval(c, anchor - 2, y, 14, 1, '#2d133f91')
      const petted = t - this.petAt
      const rest =
        ready && !calm && ((petted > 1.7 && petted < 3.55) || (petted > 5 && t % 13 > 8.5 && t % 13 < 12.3))
      const pose = rest ? 'rest' : ready || bonk ? 'sit' : run.ground ? 'run' : 'jump'
      if (run.bonus && !calm && run.status === 'running') {
        for (let i = 0; i < 6; i++) {
          const k = (t * 2.5 + i / 6) % 1
          c.globalAlpha = 1 - k
          shine(c, anchor - 16 - k * 49, y - 13 + Math.sin(k * 7 + i) * 8, 2, '#f4fff6', '#67ffec')
        }
        c.globalAlpha = 1
      }
      if (run.magnet > 0 && !calm) {
        for (let i = 0; i < 4; i++) {
          const k = (t * 2.1 + i * 0.25) % 1
          c.globalAlpha = 1 - k
          drawHeart(c, anchor - 17 - k * 37, y - 13 - k * 18 + Math.sin(t * 8 + i * 2) * 4)
        }
        c.globalAlpha = 1
      }
      paintCat(
        c,
        anchor,
        y,
        t,
        pose,
        run.vy,
        run.landed,
        this.flower,
        ready ? petted < 1.7 : !calm && !bonk && t - this.snackAt < 0.23,
        run.strideX,
        run.takeoff
      )
      c.globalAlpha = 1
      if (bonk)
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 + t * 4
          shine(c, anchor + Math.cos(a) * 14, y - 42 + Math.sin(a) * 4, 2, '#fff9ac', '#ffbb54')
        }
      if (petted < 1.35 && ready) {
        const hx = Math.round(anchor + 23 + Math.sin(petted * 5) * 3)
        const hy = Math.round(y - 32 - petted * 12)
        drawHeart(c, hx, hy)
      }
    }
    if (!calm) {
      for (const p of this.bursts) {
        const life = t - p.t
        if (life < 0 || life > p.life) continue
        const x = p.x - scroll + p.dx * life,
          y = p.y + ground + p.dy * life + 30 * life * life
        c.globalAlpha = 1 - (life / p.life) ** 2
        if (p.flash) shine(c, x, y, 2, p.col)
        else rect(c, x, y, life > 0.25 ? 1 : 2, 2, p.col)
      }
      c.globalAlpha = 1
    }
    if (this.bursts.length) this.bursts = this.bursts.filter((p) => t - p.t <= p.life)
    this.screen.drawImage(c.canvas, 0, 0, this.canvas.width, this.canvas.height)
  }
}
