import frames from './treats.json'
import { mealDuration } from '../voice.mjs'
// What Cheese gets to eat. Each treat arrives in its own way, and Cheese eats
// it in its own way. The pictures come from tools/toon/treats.mjs: the same
// model, light and ink as Cheese, at the same scale. home.mjs lends the hands.
const SIZE = 440
const FULL = 880 // The width of Cheese at that scale.

window.cheeseTreats = ({ home, url, cry, eat, say, perform, spot, look, lookAhead, glad, moving }) => {
  const sheet = new Image()
  sheet.src = url
  const loaded = () => sheet.complete && sheet.naturalWidth > 0
  const width = () => spot(1, 0)[0] - spot(0, 0)[0]
  // Page pixels for one pixel of the pictures.
  const unit = () => width() / FULL

  // One treat on its own canvas, drawn again only when its picture changes.
  function paint(name, scale = 1) {
    const canvas = document.createElement('canvas')
    const side = SIZE * unit() * scale
    const sharp = Math.min(SIZE, Math.ceil(side * (window.devicePixelRatio || 1)))
    canvas.className = 'fx pic'
    canvas.width = canvas.height = sharp
    canvas.style.setProperty('--fx', side + 'px')
    const c = canvas.getContext('2d')
    c.imageSmoothingQuality = 'high'
    let shown
    canvas.show = (next) => {
      if (next === shown) return
      shown = next
      const [x, y, w, h, left, top] = frames[next]
      const k = sharp / SIZE
      c.clearRect(0, 0, sharp, sharp)
      c.drawImage(sheet, x, y, w, h, (left + SIZE / 2) * k, (top + SIZE / 2) * k, w * k, h * k)
    }
    canvas.put = (x, y, turn = 0, sx = 1, sy = sx) => (canvas.style.transform = `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${sx}, ${sy})`)
    canvas.show(name)
    canvas.put(-SIZE, -SIZE)
    home.append(canvas)
    return canvas
  }

  let bag = []
  let kind
  // Everything that belongs to the treat on show. A new one clears the table.
  let stage = []
  const clear = () => {
    for (const undo of stage) undo()
    stage = []
  }
  const at = (time, act) => {
    const timer = setTimeout(act, time)
    stage.push(() => clearTimeout(timer))
  }
  // Runs with the display, so that picture and place always change together.
  // A new move ends the one before, which could be late on a slow machine.
  const move = (actor, time, step) => {
    cancelAnimationFrame(actor.next)
    const from = performance.now()
    const go = (now) => {
      const p = Math.min(1, Math.max(0, (now - from) / time))
      step(p)
      if (p < 1) actor.next = requestAnimationFrame(go)
    }
    actor.next = requestAnimationFrame(go)
    stage.push(() => cancelAnimationFrame(actor.next))
  }
  const put = (name) => {
    const canvas = paint(name)
    stage.push(() => canvas.remove())
    return canvas
  }
  // Crumbs and the like. They fly off and fade.
  const burst = (name, x, y, { x: dx, y: dy, time, spin = 0, fall = 0 }) => {
    const bit = put(name)
    move(bit, time, (p) => {
      const out = 1 - (1 - p) ** 2
      bit.put(x + dx * out, y + dy * out + fall * p * p, spin * p, 0.5 + 0.5 * Math.min(1, p * 5))
      bit.style.opacity = Math.min(1, (1 - p) * 2.5)
      if (p === 1) bit.remove()
    })
  }
  const mix = (a, b, p) => a + (b - a) * p
  // A throw. Cheese follows it with the eyes.
  function toss(actor, [x, y], [tx, ty], time, height, step) {
    const top = Math.min(y, ty) - height - Math.abs(tx - x) * 0.12
    move(actor, time, (p) => {
      const place = [mix(x, tx, p), (1 - p) ** 2 * y + 2 * p * (1 - p) * top + p * p * ty]
      if (p < 0.9) look(...place)
      step(p, ...place)
    })
  }

  const table = {
    // A tin rolls in, pops open, and Cheese dives in head first.
    tuna(from) {
      const [x, y] = spot(0.6, 0.665)
      const k = unit()
      const tin = put('tin0')
      const way = from[0] > x ? 1 : -1
      toss(tin, from, [x, y], 760, 40, (p, px, py) => {
        // Eight pictures have the light right. The rest of the turn is a tilt.
        const turn = way * 720 * (1 - p)
        const step = Math.round(turn / 45)
        tin.show('tin' + (((step % 8) + 8) % 8))
        tin.put(px, py, turn - step * 45)
      })
      at(420, () => {
        perform(['want'], 700)
        cry({ clip: 'hello' })
      })
      at(770, () =>
        move(tin, 260, (p) => {
          const squash = Math.sin(p * Math.PI * 2) * (1 - p)
          tin.put(x, y + squash * 8 * k, 0, 1 + squash * 0.16, 1 - squash * 0.2)
        }),
      )
      at(1050, () => {
        tin.show('open')
        say('tuna!!', 900)
        burst('lid', x, y - 90 * k, { x: -200 * k, y: -330 * k, time: 800, spin: -560, fall: 120 * k })
        look(x, y + 60)
      })
      at(1350, () => {
        perform(['dip0', 'dip1'], 150, 1650)
        say('nom nom', 1600)
        eat('tuna')
        move(tin, 1500, (p) => tin.put(x + Math.sin(p * 31) * 3 * k, y, Math.sin(p * 31) * 3.5 * (1 - p * p)))
      })
      for (let i = 0; i < 7; i++)
        at(1450 + i * 210, () =>
          burst('chunk', x, y - 95 * k, { x: (i % 2 ? 1 : -1) * (100 + i * 14) * k, y: -70 * k, time: 520, spin: 200, fall: 130 * k }),
        )
      at(3000, () => {
        tin.show('empty')
        lookAhead()
        glad('so good!')
      })
      at(3500, () => move(tin, 300, (p) => (tin.style.opacity = 1 - p)))
      at(3820, clear)
    },
    // A fish that would rather not. One paw settles it, and a bone is left.
    mackerel(from) {
      const [x, y] = spot(0.69, 0.475)
      const k = unit()
      const fish = put('fish2')
      const wriggle = (time) => {
        const bend = Math.sin(time * 26)
        fish.show('fish' + Math.round((bend + 1) * 2))
        return bend
      }
      const lean = from[0] > x ? 30 : -30
      toss(fish, from, [x, y], 640, 90, (p, px, py) => fish.put(px, py, lean * (1 - p) + wriggle(p * 0.64) * 10))
      at(330, () => {
        perform(['reach'], 1100)
        cry({ clip: 'hey', loud: 0.32 })
      })
      at(650, () => {
        say('got it!', 750)
        move(fish, 790, (p) => {
          const bend = wriggle(p * 0.79)
          fish.put(x + bend * 3 * k, y - Math.abs(bend) * 8 * k, bend * 14)
        })
        for (const i of [-1, 0, 1]) burst('scale', x, y, { x: i * 130 * k, y: (-120 + 40 * Math.abs(i)) * k, time: 520, fall: 90 * k })
      })
      at(1450, () => {
        fish.show('bone')
        move(fish, 950, (p) => {
          fish.put(x + 330 * k * p, y - 620 * k * p + 1150 * k * p * p, 560 * p)
          fish.style.opacity = Math.min(1, (1 - p) * 6)
        })
        lookAhead()
        perform(['chew', 'smile'], 120, 950)
        say('crunch!', 900)
        eat('mackerel')
      })
      at(2420, () => {
        clear()
        glad('yum!')
      })
    },
    // Nobody throws this one. It is held out, licked, and rolled up to the end.
    churu(from) {
      const [tipX, tipY] = spot(0.592, 0.462)
      const k = unit()
      // From the cream to the middle of the picture.
      const [x, y] = [tipX - 88 * k, tipY + 150 * k]
      const tube = put('churu0')
      move(tube, 720, (p) => {
        const near = 1 - (1 - p) ** 3
        tube.put(mix(from[0], x, near), mix(from[1], y, near), mix(-50, 0, near))
        tube.style.opacity = Math.min(1, p * 5)
      })
      look(tipX, tipY + 30)
      at(160, () => {
        perform(['want'], 570)
        cry({ clip: 'ask', loud: 0.4 })
      })
      at(730, () => {
        lookAhead()
        // Four tongue strokes during the wet-food recording.
        perform(['lick0', 'lick1'], 250, 2050)
        say('churu~', 2000)
        eat('churu')
        move(tube, 2050, (p) => {
          tube.show('churu' + Math.min(4, Math.floor(p * 5)))
          // Squeeze with each lick, independently of the five fill levels.
          const push = Math.sin(((p * 4) % 1) * Math.PI)
          tube.put(x + push * 3 * k, y - push * 6 * k, push * 1.5)
        })
      })
      for (let i = 0; i < 6; i++)
        at(900 + i * 320, () => {
          if (i % 2) burst('cream', tipX, tipY, { x: (i * 16 - 46) * k, y: 20 * k, time: 460, fall: 90 * k })
          // Hearts rise beside the ears and leave the face alone.
          else burst('heart', ...spot(i % 4 ? 0.88 : 0.3, 0.24), { x: (i % 4 ? 60 : -60) * k, y: -190 * k, time: 1000 })
        })
      at(2790, () => {
        move(tube, 420, (p) => {
          tube.put(x - 60 * k * p, y - 60 * k * p + 380 * k * p * p, -200 * p)
          tube.style.opacity = 1 - p * p
        })
        glad('more?')
      })
      at(3220, clear)
    },
  }
  const words = { tuna: ['tuna!!', 'dip0'], mackerel: ['crunch!', 'chew'], churu: ['churu~', 'lick0'] }

  function serve(x, y) {
    // Every kind once before any comes back, and never the same twice in a row.
    if (!bag.length) {
      bag = Object.keys(table).sort(() => Math.random() - 0.5)
      if (bag[0] === kind) bag.push(bag.shift())
    }
    kind = bag.shift()
    clear()
    // With reduced motion, or no picture, the treat is only named and eaten.
    const [word, face] = words[kind]
    const plain = () => {
      const duration = Math.max(1300, mealDuration(kind))
      say(word, duration)
      eat(kind)
      perform([face], duration)
      at(duration, () => glad('yum!'))
    }
    if (!moving()) return plain()
    if (loaded()) return table[kind]([x, y])
    let waiting = true
    stage.push(() => (waiting = false))
    const scene = table[kind]
    sheet.decode().then(
      () => waiting && scene([x, y]),
      () => waiting && plain(),
    )
  }
  serve.cancel = clear
  // A heart for being petted, once the pictures are here.
  serve.heart = (scale) => (loaded() ? paint('heart', scale) : null)
  return serve
}
