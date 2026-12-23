// What Cheese gets to eat. Each treat arrives in its own way, and Cheese eats
// it in its own way. home.mjs lends the hands: see what it passes to cheeseTreats().
const can =
  '<path fill="#2f6fdb" d="M2 9V18Q2 22 12 22Q22 22 22 18V9Z"/><path fill="#ffd33d" stroke="none" d="M3 12.6Q12 16.4 21 12.6V17.6Q12 21.2 3 17.6Z"/><path fill="#24103f" stroke="none" d="M6.6 16.2Q10.4 13.4 14.4 16.4L17.4 14.6V18.2L14.4 17.2Q10.4 19.6 6.6 16.2Z"/>'
const shapes = {
  tuna: can + '<ellipse fill="#dfe6f5" cx="12" cy="9" rx="10" ry="3.8"/><path fill="none" stroke-width="1.2" d="M9 9.2Q12 7 15 9.2"/>',
  open:
    can +
    '<ellipse fill="#dfe6f5" cx="12" cy="9" rx="10" ry="3.8"/><path fill="#ffa58f" stroke-width="1.2" d="M4.6 9Q5 6.2 8.4 7Q10.5 4.6 13 6.6Q16.6 5 19.4 9Q12 12.6 4.6 9Z"/>',
  empty: can + '<ellipse fill="#8fa0c8" cx="12" cy="9" rx="10" ry="3.8"/>',
  lid: '<ellipse fill="#dfe6f5" cx="12" cy="12" rx="10" ry="4.4"/><path fill="none" stroke-width="1.2" d="M9 12Q12 9.6 15 12"/>',
  mackerel:
    '<path fill="#2b8f9c" d="M18 12L23.4 6.6L22 12L23.4 17.4Z"/><path fill="#2b8f9c" d="M1 12.4Q7 6 13 7.6Q17 8.8 19.4 12Q17 15.4 13 16.6Q6 18 1 12.4Z"/><path fill="#eaf6f4" stroke="none" d="M2.4 12.8Q9 14.4 18 12.4Q15.6 15 12.8 15.6Q6.6 16.8 2.4 12.8Z"/><path fill="none" stroke-width="1.3" stroke-linecap="round" d="M8.6 8.8L9.6 11M11.6 8.6L12.6 11.2M14.6 9.4L15.4 11.6"/><circle cx="4.9" cy="11.4" r=".55"/>',
  bone: '<path fill="none" stroke-width="4.6" stroke-linecap="round" d="M7 12H20M11 8.6V15.4M14.4 9.2V14.8M20 9L22.4 7.4M20 15L22.4 16.6M20 9V15"/><path fill="none" stroke="#fff6e4" stroke-width="2" stroke-linecap="round" d="M7 12H20M11 8.6V15.4M14.4 9.2V14.8M20 9L22.4 7.4M20 15L22.4 16.6M20 9V15"/><path fill="#fff6e4" d="M1.4 12Q3 7.8 8 8.6V15.4Q3 16.2 1.4 12Z"/><circle cx="4.6" cy="11.2" r=".55"/>',
  churu:
    '<path fill="#ffd9e6" d="M10.4 1H13.6V5H10.4Z"/><path fill="#ff3d63" d="M8.6 5H15.4L17 8V23H7V8Z"/><path fill="#fff" stroke="none" d="M8 10.4H16V17.6H8Z"/><path fill="#ff8d4a" stroke="none" d="M9.4 14Q11.6 11.4 13.8 14L15.2 12.8V15.4L13.8 14.4Q11.6 16.8 9.4 14Z"/><path fill="none" stroke-width="1.2" d="M7 20.4H17"/>',
  chunk: '<path fill="#ffa58f" d="M5 13Q6 5 13 6Q20 7 19 14Q17 20 10 19Q5 18 5 13Z"/>',
  scale: '<circle fill="#7fd0d2" cx="12" cy="12" r="7"/>',
  cream: '<circle fill="#ffcf9e" cx="12" cy="12" r="7"/>',
}

window.cheeseTreats = ({ shape, say, perform, puff, spot, look, lookAhead, glad, moving }) => {
  Object.assign(shape.all, shapes)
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
  // Sizes are parts of the width of Cheese.
  const put = (name, size) => {
    const svg = shape(name, 0)
    svg.style.setProperty('--fx', size * (spot(1, 0)[0] - spot(0, 0)[0]) + 'px')
    stage.push(() => svg.remove())
    return svg
  }
  const place = (x, y, turn = 0, sx = 1, sy = sx) => `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${sx}, ${sy})`
  const keys = (...list) => list.map((transform) => ({ transform }))
  // A throw. Cheese follows it with the eyes.
  function toss(svg, [x, y], [tx, ty], { time, spin, wobble = 0, height = 60 }) {
    const top = Math.min(y, ty) - height - Math.abs(tx - x) * 0.12
    const path = Array.from({ length: 21 }, (_, i) => {
      const p = i / 20
      const a = (1 - p) ** 2
      const b = 2 * p * (1 - p)
      const spotNow = [a * x + b * ((x + tx) / 2) + p * p * tx, a * y + b * top + p * p * ty]
      if (i % 4 === 0) at(p * time, () => look(...spotNow))
      return { transform: place(...spotNow, spin * (1 - p) + wobble * Math.sin(p * 22)) }
    })
    svg.animate(path, { duration: time, easing: 'linear', fill: 'forwards' })
  }

  const table = {
    // A tin rolls in, pops open, and Cheese dives in head first.
    tuna(from) {
      const dish = spot(0.6, 0.66)
      const tin = put('tuna', 0.25)
      toss(tin, from, dish, { time: 760, spin: from[0] > dish[0] ? 720 : -720, height: 40 })
      at(420, () => perform(['want'], 700))
      at(760, () => {
        const [x, y] = dish
        tin.animate(keys(place(x, y), place(x, y + 5, 0, 1.16, 0.8), place(x, y - 5, 0, 0.95, 1.08), place(x, y)), {
          duration: 260,
          fill: 'forwards',
        })
      })
      at(1000, () => {
        tin.innerHTML = shapes.open
        say('tuna!!', 900)
        puff('lid', dish[0], dish[1] - 14, { x: -90, y: -130, size: 70, time: 800, spin: -500 })
        look(dish[0], dish[1] + 60)
      })
      at(1350, () => {
        perform(['dip0', 'dip1'], 150, 1650)
        say('nom nom', 1600)
        const [x, y] = dish
        tin.animate(keys(place(x, y, -4), place(x + 2, y + 1, 4), place(x, y, -4)), { duration: 300, iterations: 5, fill: 'forwards' })
      })
      for (let i = 0; i < 6; i++)
        at(1450 + i * 240, () => puff('chunk', dish[0], dish[1] - 18, { x: (i % 2 ? 1 : -1) * (34 + i * 5), y: -36, size: 11, time: 480 }))
      at(3000, () => {
        tin.innerHTML = shapes.empty
        lookAhead()
        glad('so good!')
      })
      at(3500, () => tin.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }))
      at(3820, clear)
    },
    // A fish that would rather not. One paw settles it, and a bone is left.
    mackerel(from) {
      const paw = spot(0.68, 0.475)
      const fish = put('mackerel', 0.25)
      toss(fish, from, paw, { time: 640, spin: from[0] > paw[0] ? 40 : -200, wobble: 28, height: 90 })
      at(330, () => perform(['reach'], 1100))
      at(640, () => {
        const [x, y] = paw
        say('got it!', 750)
        fish.animate(keys(place(x, y, -26), place(x, y - 2, 22), place(x, y, -26)), { duration: 170, iterations: 5, fill: 'forwards' })
        for (const i of [-1, 0, 1]) puff('scale', x, y, { x: i * 46, y: -40 + 14 * Math.abs(i), size: 8, time: 480 })
      })
      at(1450, () => {
        const [x, y] = paw
        fish.innerHTML = shapes.bone
        fish.animate(
          [
            { transform: place(x, y, 0) },
            { transform: place(x + 40, y - 74, 160), offset: 0.35 },
            { transform: place(x + 110, y + 190, 520), opacity: 1, offset: 0.9 },
            { transform: place(x + 116, y + 220, 580), opacity: 0 },
          ],
          { duration: 950, easing: 'ease-in', fill: 'forwards' },
        )
        lookAhead()
        perform(['chew', 'smile'], 120, 950)
        say('crunch!', 900)
      })
      at(2420, () => {
        clear()
        glad('yum!')
      })
    },
    // Nobody throws this one. It is held out, licked, and squeezed to the end.
    churu(from) {
      const [tipX, tipY] = spot(0.59, 0.462)
      const tube = put('churu', 0.25)
      // The nozzle meets the tongue, whichever side the tube comes from.
      const lean = from[0] > tipX ? -28 : 28
      const half = (spot(1, 0)[0] - spot(0, 0)[0]) * 0.115
      const x = tipX - half * Math.sin((lean * Math.PI) / 180)
      const y = tipY + half * Math.cos((lean * Math.PI) / 180)
      tube.animate(
        [
          { transform: place(...from, lean * 3, 0.5), opacity: 0 },
          { opacity: 1, offset: 0.2 },
          { transform: place(x, y, lean), opacity: 1 },
        ],
        { duration: 720, easing: 'cubic-bezier(.3,.9,.4,1)', fill: 'forwards' },
      )
      look(x, y - 40)
      at(300, () => perform(['want'], 500))
      at(720, () => {
        lookAhead()
        perform(['lick0', 'lick1'], 170, 2050)
        say('churu~', 2000)
        const path = Array.from({ length: 13 }, (_, i) => ({ transform: place(x + (i % 2 ? 2 : 0), y - (i % 2 ? 4 : 0), lean, 1 - i * 0.04, 1) }))
        tube.animate(path, { duration: 2050, easing: 'linear', fill: 'forwards' })
      })
      for (let i = 0; i < 6; i++)
        at(900 + i * 320, () => {
          if (i % 2) puff('cream', tipX, tipY, { x: i * 7 - 20, y: 22, size: 8, time: 420 })
          // Hearts rise beside the ears and leave the face alone.
          else puff('heart', ...spot(i % 4 ? 0.88 : 0.3, 0.24), { x: i % 4 ? 26 : -26, y: -80, size: 24, time: 1000 })
        })
      at(2780, () => {
        tube.animate(
          [
            { transform: place(x, y, lean, 0.52, 1), opacity: 1 },
            { transform: place(x - lean, y + 90, lean * 4, 0.45, 0.9), opacity: 0 },
          ],
          { duration: 420, easing: 'ease-in', fill: 'forwards' },
        )
        glad('more?')
      })
      at(3220, clear)
    },
  }
  const words = { tuna: ['tuna!!', 'dip0'], mackerel: ['crunch!', 'chew'], churu: ['churu~', 'lick0'] }

  return (x, y) => {
    // Every kind once before any comes back, and never the same twice in a row.
    if (!bag.length) {
      bag = Object.keys(table).sort(() => Math.random() - 0.5)
      if (bag[0] === kind) bag.push(bag.shift())
    }
    kind = bag.shift()
    clear()
    if (moving()) return table[kind]([x, y])
    // With reduced motion the treat is only named and eaten.
    const [word, face] = words[kind]
    say(word, 1300)
    perform([face], 1300)
    at(1300, () => glad('yum!'))
  }
}
