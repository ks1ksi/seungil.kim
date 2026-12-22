import { random } from './pixels.mjs'

export const BASE_SPEED = 139
export const GRAVITY = 555
export const JUMP = 246,
  DOUBLE = 218,
  SPRING = 324
// The top speed is set by how much road a phone can show, so the late game
// gets harder through the course itself rather than by going any faster.
export const speedAt = (x) => 1 + 1.15 * (1 - Math.exp(-x / 2300))
// 0 for the first few roofs, 1 from about half a minute into a run.
export const strainAt = (x) => {
  const k = Math.min(1, Math.max(0, (x - 900) / 5600))
  return k * k * (3 - 2 * k)
}
// Preserve the 95px opening arc and the timing of each paw against the
// ground as the course scrolls faster. Generation and physics share this rate.
const arcSpeed = (95 * GRAVITY) / (2 * JUMP)
export const verticalRate = (pace) => (BASE_SPEED / arcSpeed) * Math.pow(pace, 0.72)

// Plan jumps in the same units as the fixed-step simulation. The player can
// jump earlier or later than the reference line and still land on a ledge.
export const riseAt = (v, time) => v * time - GRAVITY * time * time * 0.5
export const flightTime = (v, rise) => (v + Math.sqrt(v * v - 2 * GRAVITY * rise)) / GRAVITY
const lead = 22
const places = ['steps', 'descent', 'market', 'signs']
const tricks = ['crossing', 'express', 'spring', 'fork']
const fullDeck = places.concat(tricks, 'lifts', 'zigzag', 'local')
// Back-to-back barriers, narrow stepping stones and consecutive long leaps.
const rush = ['gauntlet', 'stones', 'leaps']
const deckAt = (strain) =>
  strain < 0.2
    ? fullDeck
    : strain < 0.85
      ? fullDeck.concat(rush)
      : rush.concat(rush, tricks, 'lifts', 'zigzag', 'signs', 'local', 'steps')
const tile = (kind, width, elevation, options) => ({ kind, width, elevation, ...options })

// Each phrase ends on an ordinary landing. Shuffle without replacement so
// repeated attempts have different rhythms without throwing impossible dice.
export class Course {
  constructor(seed, previousOpener) {
    this.opener = previousOpener
    this.random = random(seed)
    this.index = 0
    this.start = -180
    this.deck = []
    this.history = []
    this.pending = [
      tile('roof', 203, 0, { section: 'start' }),
      tile('roof', this.pick([114, 128, 140, 155]), this.pick([5, 8, 11]), { section: 'start' }),
    ]
  }
  pick(array) {
    return array[Math.floor(this.random(0, array.length))]
  }
  refill() {
    const count = this.history.length
    const choices = count === 0 ? places : count === 1 ? tricks : deckAt(strainAt(this.start))
    if (!this.deck.length && count > 1) this.deck = choices.slice()
    const bag = count < 2 ? choices : this.deck
    const options = bag.filter((name) => (count ? !this.history.includes(name) : name !== this.opener))
    const section = this.pick(options.length ? options : bag)
    if (count === 0) this.opener = section
    if (count > 1) this.deck.splice(this.deck.indexOf(section), 1)
    this.history.push(section)
    if (this.history.length > 3) this.history.shift()
    const first = count === 0
    const size = () => this.pick([116, 124, 136, 152])
    const short = () => this.pick([72, 80, 92])
    const level = () => this.pick([2, 8, 14])
    const add = (kind, width, elevation, options) =>
      this.pending.push(tile(kind, width, elevation, { section, ...options }))
    const snack = () => this.pick(['fish', 'treat'])
    switch (section) {
      case 'steps':
        add('sign', short() + 10, 24)
        add('roof', size() + 14, 43, { food: 'treat' })
        add('market', size(), 16)
        break
      case 'descent':
        add('roof', size(), 29)
        add('market', 146, 2, { food: 'treat' })
        add('train', 136, -17, { arc: true })
        break
      case 'market':
        add('market', 160, -10, { food: 'treat' })
        add('sign', short(), 12)
        add('market', size(), 3, { arc: true })
        break
      case 'signs':
        add('sign', 96, level())
        add('sign', first ? 102 : short(), 26, { food: 'treat' })
        add('sign', short() + 4, first ? 12 : 38)
        add('roof', size(), 5)
        break
      case 'crossing':
        add('roof', size() + 12, 9, { wide: true })
        add('train', 184, 20, { food: 'fish' })
        break
      case 'express':
        add('train', this.pick([274, 300, 326]), level(), { barrier: true })
        add('market', size(), 17, { food: snack() })
        break
      case 'spring':
        add('spring', 144, level(), { pad: true })
        add('market', 176, 28, { food: 'fish' })
        add('sign', 98, 7)
        break
      case 'fork':
        add('roof', 124, level(), { fork: true })
        add('market', this.pick([254, 268]), 4, { upper: true })
        break
      case 'lifts':
        add('lift', 96, 10)
        add('lift', 98, 27)
        add('roof', size(), 13, { food: snack() })
        break
      case 'zigzag':
        add('market', size(), -9)
        add('sign', 82, 22, { arc: true })
        add('roof', size(), -6, { food: snack() })
        break
      case 'local':
        add('train', this.pick([134, 158]), 4, { arc: true })
        add('train', 158, 7, { food: snack() })
        add('roof', size(), 13)
        break
      case 'gauntlet':
        add('train', this.pick([274, 292]), level(), { barrier: true })
        add('market', this.pick([274, 296]), 12, { barrier: true, food: 'fish' })
        add('roof', size(), 4)
        break
      case 'stones':
        add('sign', this.pick([68, 76]), 14)
        add('sign', this.pick([66, 72]), 34, { food: 'treat' })
        add('sign', this.pick([66, 72]), 8)
        add('sign', this.pick([68, 76]), 30)
        add('market', size(), 6)
        break
      case 'leaps':
        add('roof', 132, 6, { wide: true })
        add('sign', 104, 22, { wide: true })
        add('train', 168, 4, { food: 'fish' })
        break
    }
  }
  next() {
    const current = this.pending.shift()
    if (!this.pending.length) this.refill()
    const next = this.pending[0]
    const index = this.index++,
      start = this.start,
      end = start + current.width
    const y = -current.elevation,
      rise = next.elevation - current.elevation
    const pace = speedAt(end)
    const horizontal = (BASE_SPEED * pace) / verticalRate(pace)
    const v = current.pad ? SPRING : JUMP
    const apex = v / GRAVITY
    const maxRise = riseAt(v, apex)
    const jumpTime = current.wide ? apex + flightTime(DOUBLE, rise - maxRise) : flightTime(v, rise)
    const distance = jumpTime * horizontal
    // Keep room before the next takeoff. The tighter ledges get a little
    // extra breathing room as the speed rises.
    const slack =
      current.kind === 'lift' || next.kind === 'lift'
        ? 30
        : current.wide || current.pad
          ? 28
          : next.width < 109
            ? this.pick([18, 22, 26])
            : this.pick([20, 25, 31, 36])
    // Late in a run the gaps stretch toward the end of the jump.
    const margin = slack - Math.round(18 * strainAt(end))
    const minimumGap = 12 + Math.ceil(Math.sqrt(Math.max(0, (-2 * rise) / GRAVITY)) * horizontal)
    const gap = !index ? 46 : Math.max(34, minimumGap, Math.round(distance - lead - margin))
    this.start = end + gap
    const style = index < 2 ? index : this.pick([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    const r = {
      index,
      start,
      end,
      y,
      baseY: y,
      kind: current.kind,
      section: current.section,
      style,
      gap,
      items: [],
      wide: !!current.wide,
      pad: !!current.pad,
      fork: !!current.fork,
    }
    const item = (x, py, kind = 'star') =>
      r.items.push({ kind, x: Math.round(x), y: Math.round(py), taken: false })
    if (current.food) item(start + current.width * 0.63, y - 20, current.food)
    if (current.barrier) {
      r.barrier = start + this.pick([120, 136, 149])
      item(r.barrier, y - 66)
    }
    if (current.upper) {
      // A second jump catches the neon catwalk and its golden fish.
      // Staying low collects the trail beneath. Both routes rejoin on foot.
      r.upper = {
        start: start - 6,
        end: start + 104,
        y: y - 73,
        index,
        kind: 'upper',
        section: current.section,
      }
      item(start + 88, y - 92, 'fish')
      for (const dx of [74, 111, 148]) item(start + dx, y - 16)
    }
    const points = current.wide || current.pad ? [0.22, 0.51, 0.79] : current.arc ? [0.26, 0.52, 0.78] : [0.5]
    for (const f of points) {
      const t = jumpTime * f
      const height = current.wide && t > apex ? maxRise + riseAt(DOUBLE, t - apex) : riseAt(v, t)
      item(end - lead + horizontal * t + 3, y - height - 15)
    }
    return r
  }
}
