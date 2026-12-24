import frames from './frames.json'
import first from './cheese-first.webp'
import { INK, clamp, mix, easeOut, pop, random, sheet, star, sticker, dots, text } from './ink.mjs'
import { sky, skyline, tile, mark, barrier, TILE_TOP } from './city.mjs'

// Every cat frame was rendered on a 440 x 340 canvas with the paws at y 282.
const FOOT = 282
const MIDDLE = 220
const CAT = 0.185
// The first special move and those against the pigeon get the full close-up.
const CUT = 1.15
const SHORT = 0.75
// Canvas pixels. A device that cannot keep up steps down the list.
const budgets = [2.4e6, 1.3e6, 7.5e5]

function picture(url) {
  const entry = { image: null }
  const img = new Image()
  img.onload = () => {
    entry.image = img
    if (window.createImageBitmap) createImageBitmap(img).then((b) => (entry.image = b)).catch(() => {})
  }
  img.src = url
  return entry
}

export class Scene {
  constructor(canvas, art = {}, korean = false) {
    this.canvas = canvas
    this.c = canvas.getContext('2d', { alpha: false })
    this.art = art
    this.korean = korean
    this.first = picture(first)
    this.sheets = {}
    this.roofs = new WeakMap()
    this.flower = false
    this.petAt = this.snackAt = -100
    this.top = 20
    this.level = 0
    this.pace = 0
    this.heat = this.last = 0
    this.clear()
  }
  clear() {
    this.pows = []
    this.shots = []
    this.pops = []
    this.cutAt = this.bossAt = this.beatenAt = this.escapeAt = this.comboAt = this.hitAt = -100
    this.shown = 1
    this.cut = 0
    this.combo = 0
    this.heat = 0
  }
  // The title comes first. The art follows once it is painted.
  load() {
    const get = (name) => {
      if (this.art[name] && !this.sheets[name]) this.sheets[name] = picture(this.art[name])
    }
    const look = this.flower ? 'flower' : 'plaid'
    this.wanted = true
    if (this.runner === undefined) this.wakeUp()
    else if (!this.runner && !this.waiting) get(look)
    get('props')
    get('cut-' + look)
    if (this.lettered || !window.FontFace) return
    this.lettered = true
    // Roofs with signs were drawn without these letters. Draw them again.
    const redo = () => (this.roofs = new WeakMap())
    document.fonts.load('20px Letters').then(redo, redo)
    if (this.art.letters)
      new FontFace('Hangul', 'url(' + this.art.letters + ')').load().then((face) => {
        document.fonts.add(face)
        redo()
      }, redo)
  }
  // Ask the GPU for a live Cheese. The sheet of pictures is the way back.
  async wakeUp() {
    this.runner = null
    this.waiting = true
    try {
      // The link page may have asked for the same script already.
      if (this.art.live)
        await (window.cheeseScript ??= new Promise((done, fail) => {
          const script = document.createElement('script')
          script.onload = done
          script.onerror = fail
          script.src = this.art.live
          document.head.append(script)
        }))
      this.runner = (await window.cheeseRuns?.({ software: 'software' in document.documentElement.dataset })) ?? null
    } catch {}
    this.waiting = false
    if (!this.runner) this.load()
  }
  get ready() {
    return !!((this.runner || this.sheet(this.flower ? 'flower' : 'plaid')) && this.sheet('props'))
  }
  sheet(name) {
    return this.sheets[name]?.image
  }
  setFlower(value) {
    this.flower = value
    if (this.wanted) this.load()
  }
  resize(width, height, density = 1) {
    if (!(width > 0 && height > 0)) return
    const shape = clamp(width / height, 0.32, 4.5)
    // A phone needs this much road to leave a reaction time at full speed.
    const w = Math.round(clamp(250 * shape, 272, 1100))
    const h = w / shape
    const detail = Math.min(density, 2.5, Math.sqrt(budgets[this.level] / (width * height)))
    const pw = Math.round(width * detail)
    if (w === this.w && h === this.h && pw === this.canvas.width) return
    this.w = w
    this.h = h
    this.k = pw / w
    this.canvas.width = pw
    this.canvas.height = Math.round(h * this.k)
    this.ground = Math.round(h - Math.min(110, h * 0.215))
    // On narrow screens Cheese also runs closer to the left edge.
    this.anchor = Math.round(clamp(w * 0.208 - Math.max(0, 420 - w) * 0.16, 33, 164))
    this.roofs = new WeakMap()
    this.skies = {}
    this.strips = {}
    this.blended = null
    this.panel = null
  }
  // Called with the time between two frames of a run. True asks for a resize.
  measure(gap) {
    if (gap > 0.2 || (this.level === budgets.length - 1 && !this.runner)) return false
    this.pace += ((gap > 0.024 ? 1 : 0) - this.pace) * 0.02
    if (this.pace < 0.6) return false
    this.pace = 0
    // The live Cheese goes first, then resolution.
    if (this.runner) {
      this.runner.quit()
      this.runner = null
      this.load()
      return false
    }
    this.level++
    return true
  }
  view(name) {
    return (this.skies[name] ??= sky(name, this.w, this.h, this.ground, this.k))
  }
  strip(kind, fever) {
    return (this.strips[kind + fever] ??= skyline(kind, fever, this.h - this.ground + 12, this.k))
  }
  // Drawing the bright world takes a moment, so prepare it before a run needs it.
  prepare() {
    if (!this.w) return
    for (const name of ['night', 'fever']) this.view(name)
    for (const kind of ['far', 'near']) this.strip(kind, true)
    this.backdrop()
  }
  busy(t) {
    return t >= this.cutAt && t < this.cutAt + this.cut
  }
  words(ko, en) {
    return this.korean ? ko : en
  }
  fx(kind, run, item, t) {
    const x = item?.x ?? run.x
    const y = item?.y ?? run.y
    const boss = run.boss
    if (kind === 'jump' || kind === 'land') this.pows.push({ t, x, y, kind: 'dust', life: 0.3 })
    else if (kind === 'spring' || kind === 'double') this.pows.push({ t, x, y: y - 4, kind: 'ring', life: 0.32, color: kind === 'spring' ? '#46e6ff' : '#fff' })
    else if (kind === 'collect' || kind === 'pair' || kind === 'fish' || kind === 'treat') {
      this.pows.push({ t, x, y, kind: 'pow', life: 0.34, r: kind === 'collect' || kind === 'pair' ? 13 : 16, color: { collect: '#ff4f9a', pair: '#ffd93b', fish: '#22b8e8', treat: '#ff3355' }[kind], turn: x })
      if (kind === 'fish' || kind === 'treat') this.snackAt = t
      if (boss) this.shots.push({ t, x: x - run.x, y, life: 0.3 })
    } else if (kind === 'perfect') {
      this.pops.push({ t, y: run.y - 88 })
      if (boss) this.shots.push({ t, x: 8, y: run.y - 16, life: 0.3 })
    } else if (kind === 'special') {
      this.cut = boss || !this.cut ? CUT : SHORT
      this.cutAt = t
      if (boss)
        for (let i = 0; i < 6; i++) this.shots.push({ t: t + 0.5 + i * 0.15, paw: true, life: 0.3, dx: [0, 14, -12, 8, -6, 0][i], dy: [0, 10, 6, -12, -4, 0][i] })
    } else if (kind === 'boss') {
      this.bossAt = t
      this.shown = 1
    } else if (kind === 'rescue') this.beatenAt = Math.max(t + 0.3, this.cutAt + 1.35)
    else if (kind === 'escape') this.escapeAt = t
  }
  sprite(name, x, y, scale, turn = 0, squash = 1, live = null) {
    const c = this.c
    const look = this.flower ? 'flower' : 'plaid'
    const image = this.sheet(look) ?? this.sheet(this.flower ? 'plaid' : 'flower')
    c.save()
    c.translate(x, y)
    c.rotate(turn)
    c.scale(scale / squash, scale * squash)
    if (live) c.drawImage(live, -MIDDLE, -FOOT, 440, 340)
    else if (image) {
      const [sx, sy, w, h, ox, oy] = frames[name]
      c.drawImage(image, sx, sy, w, h, ox - MIDDLE, oy - FOOT, w, h)
    } else if (this.first.image) c.drawImage(this.first.image, -MIDDLE, -FOOT, 440, 340)
    c.restore()
  }
  // Null when there is no live Cheese, and then a picture is used.
  pose(kind, phase, t) {
    if (this.runner?.lost) {
      this.runner = null
      this.load()
    }
    return this.runner ? this.runner.paint(kind, phase - Math.floor(phase), t, 440 * CAT * this.k, this.flower) : null
  }
  prop(name, x, y, scale, cx, cy, turn = 0) {
    const image = this.sheet('props')
    if (!image) return false
    const c = this.c
    const [sx, sy, w, h, ox, oy] = frames[name]
    c.save()
    c.translate(x, y)
    c.rotate(turn)
    c.scale(scale, scale)
    c.drawImage(image, sx, sy, w, h, ox - cx, oy - cy, w, h)
    c.restore()
    return true
  }
  star(x, y, t, double, r = 7.4) {
    const c = this.c
    // The edge-on frame reads as a splinter at this size, so it is skipped.
    const frame = [1, 2, 3, 4, 3, 2][Math.floor((((t * 8) % 6) + 6) % 6)]
    if (double) {
      star(c, x + 6, y - 5, r * 0.8)
      sticker(c, '#46e6ff', 0.9, 0.9)
    }
    if (this.prop('coin' + frame, x, y, r / 41, 58, 58)) return
    star(c, x, y, r)
    sticker(c, '#ffd93b', 0.9, 0.9)
  }
  // Seed is the place on the road. The place on the screen moves too fast.
  snack(kind, x, y, t, seed) {
    const c = this.c
    c.save()
    c.translate(x, y - 2 + Math.sin(t * 4 + seed) * 1.6)
    c.rotate(Math.sin(t * 3) * 0.12 - 0.15)
    c.fillStyle = kind === 'fish' ? '#ffe95c66' : '#ff9ac066'
    star(c, 0, 0, 15, 0.72, 10, t)
    c.fill()
    // The fish wags, and the stick turns to show both of its edges.
    const step = [0, 1, 2, 3, 2, 1][Math.floor((((t * 9 + seed) % 6) + 6) % 6)]
    const shown = kind === 'fish' ? this.prop('fish' + [0, 1, 2, 1][Math.floor((((t * 11 + seed) % 4) + 4) % 4)], 0, 0, 0.25, 75, 65) : this.prop('churu' + step, 0, 0, 0.25, 65, 75)
    if (shown) return c.restore()
    c.beginPath()
    if (kind === 'fish') {
      c.moveTo(-10, 0)
      c.quadraticCurveTo(-3, -8, 5, -1)
      c.lineTo(11, -6)
      c.lineTo(9.5, 0)
      c.lineTo(11, 6)
      c.lineTo(5, 1)
      c.quadraticCurveTo(-3, 8, -10, 0)
      c.closePath()
      sticker(c, '#ffc02e', 1, 1)
      c.fillStyle = '#fff3b0'
      c.fillRect(-6, 1.4, 8, 1.4)
      c.fillStyle = INK
      c.beginPath()
      c.arc(-5.6, -1, 1.1, 0, 7)
      c.fill()
    } else {
      // A stick of churu, sealed at the bottom and torn open at the top. It
      // has the shape of the one in home/treats.mjs.
      c.rotate(0.42)
      c.moveTo(-4.4, -10)
      c.lineTo(4.4, -10)
      c.lineTo(4.4, -8)
      c.quadraticCurveTo(2.9, -6, 3.6, 0)
      c.quadraticCurveTo(2.9, 8, 4.4, 9.4)
      c.lineTo(4.4, 12)
      for (let i = 1; i <= 6; i++) c.lineTo(4.4 - i * 1.467, i % 2 ? 10.9 : 12)
      c.lineTo(-4.4, 9.4)
      c.quadraticCurveTo(-2.9, 8, -3.6, 0)
      c.quadraticCurveTo(-2.9, -6, -4.4, -8)
      c.closePath()
      sticker(c, '#fffaf0', 1, 1)
      c.fillStyle = '#ff3f86'
      c.fillRect(-3.3, -5.4, 6.6, 12)
      c.fillStyle = '#fffaf0'
      c.fillRect(-3.4, -2.4, 6.8, 5.6)
      c.fillStyle = '#17798a'
      c.beginPath()
      c.ellipse(-0.6, 0.4, 2, 1.4, 0, 0, 7)
      c.moveTo(0.6, 0.4)
      c.lineTo(2.7, -1.2)
      c.lineTo(2.7, 2)
      c.fill()
      // The cream wells up and one drop runs down.
      c.beginPath()
      c.moveTo(-3, -9.4)
      c.bezierCurveTo(-4.6, -12.6, -2.4, -13.4, -1.6, -13.2)
      c.bezierCurveTo(-0.8, -15.6, 2.4, -15, 2.4, -13)
      c.bezierCurveTo(4.4, -12.4, 3.8, -10, 3.2, -9.4)
      c.bezierCurveTo(3.2, -6.4, 1.4, -6.4, 1.4, -8.8)
      c.quadraticCurveTo(-1, -7.8, -3, -9.4)
      c.closePath()
      c.fillStyle = '#ffb876'
      c.strokeStyle = INK
      c.lineWidth = 1
      c.stroke()
      c.fill()
    }
    c.restore()
  }
  heart(x, y, r) {
    const c = this.c
    c.beginPath()
    c.moveTo(x, y + r)
    c.bezierCurveTo(x - r * 2, y - r * 0.3, x - r, y - r * 1.5, x, y - r * 0.4)
    c.bezierCurveTo(x + r, y - r * 1.5, x + r * 2, y - r * 0.3, x, y + r)
  }
  blast(x, y, r, k, color, turn = 0, points = 11) {
    if (k < 0 || k > 1) return
    const c = this.c
    const size = r * (0.45 + 0.75 * easeOut(k * 1.6))
    c.save()
    c.translate(x, y)
    c.rotate(turn + k * 0.35)
    star(c, 0, 0, size, 0.58, points)
    if (k < 0.5) {
      sticker(c, color, r * 0.07, r * 0.07)
      star(c, 0, 0, size * 0.62 * (1 - k * 1.2), 0.5, points)
      c.fillStyle = '#fff'
      c.fill()
    } else {
      c.strokeStyle = color
      c.lineWidth = r * 0.24 * (1 - k)
      c.stroke()
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.898 + turn
      const d = r * (0.7 + 1.4 * easeOut(k)) * (1 + 0.2 * (i % 3))
      star(c, Math.cos(a) * d, Math.sin(a) * d, (1 - k) * r * 0.17, 0.45, i % 2 ? 5 : 3, a)
      c.fillStyle = i % 2 ? '#ffe95c' : '#fff'
      c.fill()
    }
    c.restore()
  }
  backdrop() {
    if (this.panel) return this.panel
    const c = sheet(720, 400)
    c.fillStyle = '#ff9d2e'
    c.fillRect(0, 0, 720, 400)
    dots(c, 720, 400, '#ff5c8a', 13, (x, y) => clamp(Math.hypot(x - 420, y - 200) / 430 - 0.12))
    for (const [r, color] of [[330, '#fff'], [306, '#ffd93b'], [230, '#fff4b8'], [160, '#ffd93b']]) {
      star(c, 420, 210, r, 0.52)
      if (color === '#fff') {
        c.strokeStyle = INK
        c.lineWidth = 12
        c.lineJoin = 'round'
        c.stroke()
      }
      c.fillStyle = color
      c.fill()
    }
    return (this.panel = c.canvas)
  }
  get beat() {
    return this.cut < CUT ? 0.22 : 0.42
  }
  // Seconds into the special move when the paw is there.
  get landing() {
    return this.beat + 0.22
  }
  // The special move fills the sky above the course. The run never stops and
  // no ledge is ever hidden behind it.
  cutscene(t) {
    const age = t - this.cutAt
    const life = this.cut
    if (age < 0 || age > life) return
    const { c, w } = this
    const enter = easeOut(age / 0.16)
    const leave = clamp((age - life + 0.16) / 0.16)
    const bottom = this.ground - 116
    const edge = (y) => {
      c.beginPath()
      c.moveTo(0, -4)
      c.lineTo(w * enter, -4)
      c.lineTo(w * enter, y - 9)
      c.lineTo(0, y + 9)
      c.closePath()
    }
    c.save()
    c.translate(0, -leave * (bottom + 24))
    edge(bottom + 5)
    c.fillStyle = INK
    c.fill()
    edge(bottom + 3)
    c.fillStyle = '#fff'
    c.fill()
    edge(bottom)
    c.clip()
    const focus = w * 0.7
    const zoom = Math.max(focus / 415, bottom / 330) * (1.02 + age * 0.08)
    c.drawImage(this.backdrop(), focus - 420 * zoom, bottom * 0.52 - 210 * zoom, 720 * zoom, 400 * zoom)
    const dice = random(Math.floor(t * 24))
    for (let i = 0; i < 16; i++) {
      c.fillStyle = i % 3 ? '#fff' : '#ff7a3c'
      c.fillRect(dice(-20, w), dice(0, bottom), dice(20, 70), dice(0.6, 2))
    }
    const beat = this.beat
    const wink = age > beat
    const image = this.sheet((this.flower ? 'cut-flower' : 'cut-plaid')) ?? this.sheet('cut-plaid') ?? this.sheet('cut-flower')
    if (image) {
      const [sx, sy, fw, fh, ox, oy] = frames[wink ? 'cut1' : 'cut0']
      const s = (bottom / 470) * (wink ? 1.04 + 0.05 * (1 - clamp((age - beat) * 5)) : 1)
      c.save()
      c.translate(mix(w + 160, focus, pop(age / 0.3)), bottom * 0.56)
      c.scale(s, s)
      c.drawImage(image, sx, sy, fw, fh, ox - 590, oy - 275, fw, fh)
      c.restore()
    }
    if (age > beat + 0.13) {
      const k = pop((age - beat - 0.13) / 0.22)
      const s = (bottom / 535) * 0.95 * k
      this.prop('bigpaw', w * 0.2, bottom * 0.72, s, 280, 268, -0.18)
    }
    c.restore()
    c.save()
    c.translate(0, -leave * (bottom + 24))
    const size = Math.min(bottom * 0.27, w * 0.105)
    text(c, this.words('별똥별 냥펀치!!', 'METEOR PAW!!'), mix(-w * 0.5, w * 0.47, pop(age / 0.34)), bottom - size * 0.36, size, { turn: -0.06, shade: '#ff7a3c', halo: null })
    c.restore()
    if (age < 0.12) {
      c.fillStyle = '#fff'
      c.globalAlpha = 1 - age / 0.12
      c.fillRect(0, 0, w, this.h)
      c.globalAlpha = 1
    }
  }
  thief(run, t, calm) {
    const { c, w, ground } = this
    const beaten = t - this.beatenAt
    const escaped = t - this.escapeAt
    const waiting = !run.boss && beaten < 0 && beaten > -3
    const leaving = (beaten >= 0 && beaten < 1.2) || (escaped >= 0 && escaped < 1.2)
    const size = w < 330 ? 0.155 : 0.2
    const home = { x: w - (w < 330 ? 40 : w * 0.19), y: ground - 122 }
    this.nest = home
    if (!run.boss && !waiting && !leaving) return
    let { x, y } = home
    if (!calm) y += Math.sin(t * 3.2) * 5
    x += (1 - easeOut((t - this.bossAt) / 1.1)) * 130 * (calm ? 0 : 1)
    const hurt = clamp(1 - (t - this.hitAt) / 0.16)
    x += hurt * 5
    let turn = hurt * 0.1
    let scale = size
    if (beaten >= 0 && beaten < 1.2) {
      const u = beaten / 1.2
      x += u * 90
      y -= easeOut(u) * 130
      turn = u * 13
      scale *= 1 - 0.85 * u
    } else if (escaped >= 0 && escaped < 1.2) {
      x += escaped * 160
      y -= escaped * 60
    }
    const flap = calm ? 1 : [0, 1, 2, 1][Math.floor(t * 11) % 4]
    if (!this.prop('bird' + flap, x, y, scale, 185, 170, turn)) {
      c.beginPath()
      c.ellipse(x, y, 24, 20, 0, 0, 7)
      sticker(c, '#8088bd', 1, 1.2)
    }
  }
  projectiles(run, t) {
    const { c } = this
    const to = this.nest
    if (!to) return
    for (const s of this.shots) {
      const k = (t - s.t) / s.life
      if (k < 0) continue
      if (k >= 1) {
        if (!s.done) {
          s.done = true
          this.hitAt = t
        }
        const b = (t - s.t - s.life) / 0.3
        this.blast(to.x + (s.dx || 0), to.y + (s.dy || 0), s.paw ? 24 : 13, b, s.paw ? '#ff4f9a' : '#ffd93b', s.t)
        continue
      }
      if (s.paw) {
        const q = k * k * 0.5 + k * 0.5
        const x = mix(to.x - 150, to.x + s.dx, q)
        const y = mix(to.y - 170, to.y + s.dy, q)
        c.save()
        c.translate(x, y)
        c.rotate(0.85)
        for (const [width, color] of [[17, INK], [14.5, '#fff'], [11, '#ffd93b'], [5.5, '#ff7a3c']]) {
          c.fillStyle = color
          c.beginPath()
          c.moveTo(6, -width)
          c.lineTo(6, width)
          c.lineTo(-120, 0)
          c.fill()
        }
        c.restore()
        this.prop('paw', x, y, 0.21, 175, 120, 0.7)
      } else {
        const q = k * k
        star(c, mix(this.anchor + s.x, to.x, q), mix(this.ground + s.y, to.y, q) - Math.sin(k * 3.14) * 22, 5.4, 0.5, 5, t * 14)
        sticker(c, '#ffe95c', 0.8, 0.8)
      }
    }
    this.shots = this.shots.filter((s) => t < s.t + s.life + 0.3)
  }
  overlay(run, t) {
    const { c, w, top } = this
    const busy = this.busy(t)
    const small = w < 330
    if (run.boss && !busy) {
      this.shown += (run.boss.hp / run.boss.max - this.shown) * 0.2
      const bw = Math.min(150, w * 0.42)
      const x = w - bw - 8
      const y = top + 13
      const bar = (grow, color, part = 1) => {
        c.fillStyle = color
        c.beginPath()
        c.moveTo(x + 3 - grow, y - grow)
        c.lineTo(x + 3 + bw * part + grow, y - grow)
        c.lineTo(x + bw * part + grow, y + 5 + grow)
        c.lineTo(x - grow, y + 5 + grow)
        c.fill()
      }
      bar(1.6, INK)
      bar(0, '#5a1b52')
      bar(0, '#ff4f6a', clamp(this.shown))
      // Time left before the pigeon gets away.
      c.fillStyle = '#ffe95c'
      c.fillRect(x, y + 7.4, bw * clamp(run.boss.left / 18), 1.6)
      text(c, this.words('생선 도둑 비둘기', 'FISH THIEF'), x + bw, y - 6, small ? 9 : 10, { align: 'right', color: '#ffb35c' })
    }
    if (run.combo !== this.combo) {
      if (run.combo > this.combo) this.comboAt = t
      this.combo = run.combo
    }
    if (run.combo >= 5 && !busy && run.status === 'running') {
      const beat = 1 + 0.25 * (1 - clamp((t - this.comboAt) / 0.18))
      text(c, String(run.combo), 12, top + 16, small ? 19 : 23, { align: 'left', scale: beat, shade: '#ff4f9a', color: run.bonus ? '#ffe95c' : '#fff' })
      text(c, 'COMBO', 12, top + (small ? 30 : 33), small ? 8 : 9, { align: 'left', color: '#ffe07a' })
    }
    const strip = (age, life, words, color) => {
      if (age < 0 || age > life || busy) return
      const k = easeOut(age * 7) * (1 - easeOut((age - life + 0.2) * 5))
      if (k < 0.03) return
      const y = Math.max(top + 48, this.ground - 176)
      c.save()
      c.translate(0, y)
      c.transform(1, -0.05, 0, 1, 0, w * 0.025)
      c.fillStyle = INK
      c.fillRect(-2, -15 * k, w + 4, 30 * k)
      c.fillStyle = color
      c.fillRect(-2, -13 * k, w + 4, 26 * k)
      c.fillStyle = INK
      for (let x = -12 + ((t * 45) % 12); x < w + 12; x += 12)
        for (const edge of [-13, 9.6]) {
          c.beginPath()
          c.moveTo(x, edge * k)
          c.lineTo(x + 5.5, edge * k)
          c.lineTo(x + 2.5, (edge + 3.4) * k)
          c.lineTo(x - 3, (edge + 3.4) * k)
          c.fill()
        }
      c.restore()
      if (k > 0.6) text(c, words, w / 2, y, Math.min(19, w * 0.068), { turn: -0.05, shade: '#ff7a3c' })
    }
    strip(t - this.bossAt, 1.5, this.words('경고! 생선 도둑 출현', 'WARNING! FISH THIEF'), '#ff4f6a')
    strip(t - this.escapeAt, 1.4, this.words('비둘기 도망갔다', 'IT GOT AWAY'), '#6a5fb4')
    const won = t - this.beatenAt
    if (won >= 0 && won < 1.9 && !busy)
      text(c, this.words('생선 되찾았다옹!', 'FISH RESCUED!'), w / 2, Math.max(top + 46, this.ground - 172), Math.min(30, w * 0.095), {
        turn: -0.05,
        scale: pop(won / 0.3),
        alpha: clamp((1.9 - won) * 5),
        shade: '#ff7a3c',
        halo: '#ffd93b',
      })
  }
  actor(run, t, calm) {
    const { c, anchor, ground } = this
    const bonk = run.cause === 'barrier'
    if (run.status === 'over' && !bonk) return
    const ready = run.status === 'ready'
    const y = ground + run.y
    if (run.ground || ready || bonk) {
      c.fillStyle = '#12083088'
      c.beginPath()
      c.ellipse(anchor + 1, y + 1, ready || bonk ? 15 : 22, 1.8, 0, 0, 7)
      c.fill()
    }
    if (ready || bonk) {
      const petted = t - this.petAt
      const happy = ready && petted < 1.7
      const blink = !calm && t % 4.2 > 4.05
      const name = bonk ? 'hit' : happy ? 'happy' : blink ? 'blink' : 'sit' + (calm ? 0 : Math.floor((t * 5) % 6))
      const hop = happy && !calm ? Math.abs(Math.sin(petted * 9)) * 4 * clamp(1 - petted / 0.8) : 0
      const kind = name.replace(/\d/, '')
      this.sprite(name, anchor, y - hop, CAT, 0, 1, this.pose(kind, kind === 'sit' && !calm ? (t * 5) / 6 : 0, t))
      if (happy && petted < 1.35) {
        this.heart(anchor + 24 + Math.sin(petted * 5) * 2, y - 34 - petted * 12, 4)
        sticker(c, '#ff4f7b', 0.8, 0.8)
      }
      if (bonk)
        for (let i = 0; i < 3; i++) {
          const a = i * 2.094 + (calm ? 0 : t * 4)
          star(c, anchor + 6 + Math.cos(a) * 17, y - 46 + Math.sin(a) * 4, 3.6)
          sticker(c, '#ffe95c', 0.6, 0.7)
        }
      return
    }
    const fever = run.bonus > 0
    const air = !run.ground
    const turn = air ? clamp(run.vy / 1500, -0.16, 0.16) : 0
    // Kind of movement, how many pictures it has, and which one is due.
    const [kind, count, at] = fever ? ['dash', 4, t * 12] : air ? [run.vy < 40 ? 'up' : 'down', 3, t * 9] : ['run', 12, run.x / 5.6]
    const name = kind + (Math.floor(at) % count)
    const pose = this.pose(kind, at / count, t)
    if (fever && !calm)
      for (let i = 3; i > 0; i--) {
        c.globalAlpha = 0.16
        this.sprite(name, anchor - i * 9, y, CAT, turn, 1, pose)
      }
    c.globalAlpha = 1
    if (run.magnet > 0 && !calm)
      for (let i = 0; i < 4; i++) {
        const k = (t * 2 + i * 0.25) % 1
        c.globalAlpha = 1 - k
        this.heart(anchor - 20 - k * 34, y - 16 - k * 16 + Math.sin(t * 8 + i * 2) * 4, 3)
        c.fillStyle = '#ff5c8a'
        c.fill()
      }
    c.globalAlpha = 1
    this.sprite(name, anchor, y, CAT, turn, run.landed > 0 ? 0.93 : 1, pose)
  }
  paint(run, t, calm = false) {
    if (!this.w) return
    const { c, w, h, k, ground, anchor } = this
    const dt = clamp(t - this.last, 0, 0.1)
    this.last = t
    const fever = run.bonus > 0 && run.status === 'running'
    this.heat = calm ? +fever : clamp(this.heat + (fever ? 7 : -4) * dt)
    const scroll = run.x - anchor
    const cycle = run.x % 10800
    const phase = clamp(Math.min(cycle - 540, 10080 - cycle) / 2720)
    const night = phase * phase * (3 - 2 * phase)
    c.setTransform(k, 0, 0, k, 0, 0)
    c.globalAlpha = 1
    const backdrop = (name, alpha) => {
      if (alpha <= 0) return
      c.globalAlpha = alpha
      c.drawImage(this.view(name), 0, 0, w, h)
      c.globalAlpha = 1
    }
    if (this.heat < 1) {
      // Dusk turns into night in small steps, so most frames copy one picture.
      const step = Math.round(night * 24) / 24
      if (this.blended !== step) {
        this.blended = step
        this.dome ??= sheet(1, 1)
        const d = this.dome
        const dusk = this.view('dusk')
        d.canvas.width = dusk.width
        d.canvas.height = dusk.height
        if (step < 1) d.drawImage(dusk, 0, 0)
        d.globalAlpha = step
        if (step) d.drawImage(this.view('night'), 0, 0)
      }
      c.drawImage(this.dome.canvas, 0, 0, w, h)
    }
    backdrop('fever', this.heat)
    if (this.heat > 0.4 && !calm)
      for (let i = 0; i < 14; i++) {
        const dice = random(i * 97 + 3)
        dice()
        const length = dice(40, 150)
        c.fillStyle = ['#fff', '#ffe95c', '#7df0ff'][i % 3]
        c.fillRect(w + 70 - ((t * dice(520, 1100) + dice(0, 900)) % (w + 230)), dice(8, ground - 40), length, dice(0.6, 2.2))
      }
    const strips = (hot, alpha) => {
      if (alpha <= 0) return
      c.globalAlpha = alpha
      for (const [kind, rate] of [['far', 0.16], ['near', 0.42]]) {
        const s = this.strip(kind, hot)
        const shift = (run.x * rate) % s.w
        const y = Math.round((ground - s.top - (kind === 'far' ? 10 : 0)) * k) / k
        for (let x = -shift; x < w; x += s.w) c.drawImage(s.image, Math.round(x * k) / k, y, s.image.width / k, s.image.height / k)
      }
      c.globalAlpha = 1
    }
    strips(false, this.heat < 1 ? 1 : 0)
    strips(true, this.heat)
    // Things that stand on a roof share its pixel grid, or they would tremble.
    const snap = (v) => Math.round(v * k) / k
    const running = run.status === 'running'
    const depth = h - ground + 54
    const tk = Math.min(k, 6)
    for (const r of run.roofs) {
      const left = r.start - scroll
      if (left > w + 20) break
      if (r.end + r.gap - scroll < -20) continue
      const width = r.end - r.start
      const y = ground + r.y
      if (r.end - scroll >= -6) {
        let art = this.roofs.get(r)
        if (!art) {
          art = { top: tile(r.pad ? 'spring' : r.kind, r.style, width, depth, tk) }
          if (r.kind === 'lift') art.mast = tile('mast', r.style, width, depth, tk)
          if (r.upper) art.upper = tile('upper', 0, r.upper.end - r.upper.start, 80, tk)
          this.roofs.set(r, art)
        }
        const put = (image, x, v) => c.drawImage(image, Math.round((x - 4) * k) / k, Math.round((v - TILE_TOP) * k) / k, image.width / tk, image.height / tk)
        if (art.mast) put(art.mast, left, ground + r.baseY + 14)
        if (art.upper) put(art.upper, r.upper.start - scroll, ground + r.upper.y)
        put(art.top, left, y)
        if (r.pad || r.wide) mark(c, snap(r.end - scroll), y, calm ? 0.2 : t, r.pad)
        if (r.barrier) barrier(c, snap(r.barrier - scroll), y, calm ? 0 : t)
      }
    }
    if (running) this.thief(run, t, calm)
    // Stars can hang above the roofs, so they are drawn over the close-up.
    if (running && !calm) this.cutscene(t)
    for (const r of run.roofs)
      for (const item of r.items) {
        const x = item.x - scroll
        // Leave the title, the result and their button on a clear sky.
        if (run.status === 'over' || item.taken || x < -20 || x > w + 20) continue
        if (run.status === 'ready' && Math.abs(x - w / 2) < Math.max(62, w * 0.2)) continue
        const y = ground + item.y
        if (item.kind === 'star') this.star(x, y + (calm ? 0 : Math.sin(t * 4 + item.x) * 1.2), calm ? 0.45 : t + item.x * 0.056, run.bonus > 0)
        else this.snack(item.kind, x, y, calm ? 0 : t, item.x)
      }
    // Bursts stay behind Cheese, whose face they would hide.
    if (!calm) for (const p of this.pows) if (p.kind === 'pow') this.blast(p.x - scroll + 14, ground + p.y, p.r, (t - p.t) / p.life, p.color, p.turn)
    this.actor(run, t, calm)
    if (!calm) {
      for (const p of this.pows) {
        const age = (t - p.t) / p.life
        const x = p.x - scroll
        const y = ground + p.y
        if (p.kind === 'ring') {
          c.strokeStyle = p.color
          c.lineWidth = 3 * (1 - age)
          c.beginPath()
          c.ellipse(x, y, 8 + age * 18, 3 + age * 5, 0, 0, 7)
          c.stroke()
        } else if (p.kind === 'dust') {
          c.fillStyle = '#fff'
          c.globalAlpha = 0.85 * (1 - age)
          for (const [dx, r] of [[-7, 3.4], [0, 4.2], [7, 3]]) {
            c.beginPath()
            c.arc(x + dx * (1 + age), y - 2 - age * 5, r * (1 - age * 0.5), 0, 7)
            c.fill()
          }
          c.globalAlpha = 1
        }
      }
      this.pows = this.pows.filter((p) => t - p.t < p.life)
      if (running) this.projectiles(run, t)
      for (const p of this.pops) {
        const age = (t - p.t) / 0.5
        if (age >= 1) continue
        // Float above the jump arc. A double jump can rise past that arc.
        const y = ground + Math.min(p.y - 28 * easeOut(age), run.y - 58)
        // Choose a side from the takeoff height so it never jumps sideways.
        const beside = ground + p.y - 28 < this.top + 52
        text(c, 'PERFECT', anchor + (beside ? 78 : 10), beside ? this.top + 52 : y, 13, {
          scale: pop(age * 3.2),
          alpha: 1 - age ** 5,
          color: '#ffe95c',
          shade: '#ff7a3c',
        })
      }
      this.pops = this.pops.filter((p) => t - p.t < 0.5)
    }
    if (running) this.overlay(run, t)
  }
}
