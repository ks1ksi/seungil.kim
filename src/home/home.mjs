import frames from './frames.json'

const home = document.querySelector('.home')
const cat = home.querySelector('.cat')
const button = cat.querySelector('button')
const canvas = cat.querySelector('canvas')
// The picture is put together at full size, then drawn once at the size shown.
const full = document.createElement('canvas')
const half = document.createElement('canvas')
full.width = canvas.width
full.height = canvas.height
half.width = full.width / 2
half.height = full.height / 2
const c = full.getContext('2d')
const calm = window.matchMedia('(prefers-reduced-motion:reduce)')
const files = JSON.parse(home.dataset.files)

function picture(url) {
  const img = new Image()
  img.src = url
  return img
}
const loaded = (img) => img?.complete && img.naturalWidth > 0

// ---- Cheese on the ledge -------------------------------------------------
// A GPU draws Cheese live. Where it cannot, two sheets of pictures do.
let moves, looks, alive
const ready = () => alive || loaded(moves)
let head = '',
  tail = '',
  smiling = false,
  timer = 0,
  tick = 0,
  phase = 0,
  shownAt = 0
// Column and row of the head turn. 3,1 looks straight out of the page.
const at = [3, 1]
const goal = [3, 1]
// The same, for the live Cheese: how far to turn from the front, and up.
let gaze = [0, 0]
const sway = ['tail-1', 'tail-0.75', 'tail-0.5', 'tail-0.25', '', 'tail0.25', 'tail0.5', 'tail0.75', 'tail1']

function patch(sheet, name) {
  if (!name || !loaded(sheet)) return
  const [x, y, l, t, w, h] = frames[name]
  c.clearRect(l, t, w, h)
  c.drawImage(sheet, x, y, w, h, l, t, w, h)
}
// Every tail frame occupies the same rectangle. Keep the rest of Cheese
// intact unless the head has moved or overlaps it (sleeping or eating).
function compose(still, nextHead, nextTail, sameSize) {
  if (sameSize && nextHead === head && nextTail !== tail) {
    const [, , l, t, w, h] = frames[nextTail || tail]
    if (!head || frames[head][3] + frames[head][5] <= t) {
      if (nextTail) patch(moves, nextTail)
      else {
        c.clearRect(l, t, w, h)
        c.drawImage(still, l, t, w, h, l, t, w, h)
      }
      return
    }
  }
  c.clearRect(0, 0, full.width, full.height)
  c.drawImage(still, 0, 0, full.width, full.height)
  patch(moves, nextTail)
  patch(nextHead[0] === 'g' ? looks : moves, nextHead)
}
function redraw(nextHead, nextTail) {
  const width = Math.min(full.width, Math.round(cat.clientWidth * (window.devicePixelRatio || 1)))
  if (nextHead === head && nextTail === tail && width === shownAt) return
  const still = cat.querySelector('img')
  if (!width || !loaded(still) || !loaded(moves)) return
  compose(still, nextHead, nextTail, width === shownAt)
  head = nextHead
  tail = nextTail
  shownAt = width
  // Safari keeps outlines smooth only when it never shrinks by more than half.
  let from = full
  if (width < half.width) {
    from = half
    scale(full, half)
  }
  if (canvas.width !== width) {
    canvas.width = width
    canvas.height = Math.round((width * full.height) / full.width)
  }
  scale(from, canvas)
  still.style.visibility = 'hidden'
}
function scale(from, to) {
  const d = to.getContext('2d')
  d.imageSmoothingQuality = 'high'
  d.clearRect(0, 0, to.width, to.height)
  d.drawImage(from, 0, 0, to.width, to.height)
}

// ---- What Cheese does ----------------------------------------------------
// Later entries win: a doze ends for a treat, and petting beats everything.
const now = () => performance.now()
const words = cat.querySelector('span')
let act = { frames: [], step: 1, from: 0, until: 0 }
let speech = { text: '', until: 0 }
let petted = 0,
  purring = 0,
  flicking = 0,
  dozing = false,
  busy = now(),
  meals = 0
function perform(names, step, length = names.length * step) {
  act = { frames: names, step, from: now(), until: now() + length }
  live()
}
function say(text, length = 1100) {
  speech = { text, until: now() + length }
}
function face(t) {
  if (t < purring) return 'purr' + (Math.floor(t / 420) % 2)
  if (t < act.until) return act.frames[Math.floor((t - act.from) / act.step) % act.frames.length]
  if (dozing) return 'doze'
  if (smiling) return 'smile'
  if (alive) return tick % 64 > 61 ? 'blink' : ''
  const front = at[0] === 3 && at[1] === 1
  if (front || !loaded(looks)) return tick % 64 > 61 ? 'blink' : ''
  return 'g' + at[1] + at[0]
}
function live() {
  clearTimeout(timer)
  if (home.hidden || document.hidden) return
  const t = now()
  if (++tick === 36) stock()
  for (const i of [0, 1]) at[i] += Math.sign(goal[i] - at[i])
  // A slow sway, slower still asleep, and a quick swish when it is touched.
  phase += t < flicking ? 0.95 : dozing ? 0.03 : 0.077
  const k = Math.sin(phase) * 0.5 + 0.5
  if (alive) alive.wake()
  else redraw(face(t), calm.matches ? '' : sway[Math.round(k * 8)])
  const text = t < purring ? 'purr~' : t < speech.until ? speech.text : smiling && !dozing ? 'meow?' : ''
  if (text && text !== words.textContent) words.textContent = text
  words.classList.toggle('on', !!text)
  if (!calm.matches) {
    if (dozing && tick % 22 === 0) puff('z', ...spot(0.5, 0.12), { x: -30, y: -70, size: 22, time: 1900 })
    if (!dozing && !smiling && ready() && t - busy > 24000) {
      dozing = true
      perform(['yawn'], 1100)
    }
    timer = setTimeout(live, 55)
  } else {
    // With reduced motion, wake only for the end of what is on show.
    const next = [purring, act.until, speech.until].filter((end) => end > t)
    if (next.length) timer = setTimeout(live, Math.min(...next) - t + 20)
  }
}
// A place on the picture of Cheese, in page pixels.
function spot(x, y) {
  const box = cat.getBoundingClientRect()
  return [box.left + box.width * x, box.top + box.height * y]
}
const shapes = {
  heart: '<path fill="#f74f86" d="M12 21L3.5 12.5Q0 7 5 4Q9.5 2 12 7Q14.5 2 19 4Q24 7 20.5 12.5Z"/>',
  z: '<path fill="none" stroke-width="4" stroke-linecap="round" d="M6 5H18L6 19H18"/>',
}
function sprite(kind, size) {
  const heart = kind === 'heart' && serve?.heart(size / 24)
  if (heart) return heart
  const holder = document.createElement('div')
  holder.innerHTML = '<svg class="fx" viewBox="0 0 24 24" aria-hidden="true">' + shapes[kind] + '</svg>'
  const svg = holder.firstChild
  svg.style.setProperty('--fx', size * Math.max(0.9, cat.clientWidth / 420) + 'px')
  home.append(svg)
  return svg
}
function puff(kind, x, y, { x: dx = 0, y: dy = -60, size = 24, time = 900, spin = 0 } = {}) {
  if (calm.matches || !home.animate || home.querySelectorAll('.fx').length > 24) return
  const svg = sprite(kind, size)
  const from = `translate(${x}px, ${y}px)`
  svg.animate(
    [
      { transform: from + ' scale(.3)', opacity: 0 },
      { transform: `translate(${x + dx * 0.3}px, ${y + dy * 0.3}px) rotate(${spin * 0.3}deg) scale(1)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${x + dx}px, ${y + dy}px) rotate(${spin}deg) scale(.9)`, opacity: 0 },
    ],
    { duration: time, easing: 'ease-out' }
  ).onfinish = () => svg.remove()
}
// Anything the visitor does counts. A sleeping cat wakes with a start.
function stir(gently) {
  busy = now()
  if (!dozing) return
  dozing = false
  if (!gently) perform(['shock'], 420)
}
function look(x, y) {
  const box = cat.getBoundingClientRect()
  const dx = (x - (box.left + box.width * 0.6)) / window.innerWidth
  const dy = (y - (box.top + box.height * 0.3)) / window.innerHeight
  goal[0] = Math.max(0, Math.min(6, Math.round(3 - dx * 9)))
  goal[1] = dy < -0.12 ? 0 : dy > 0.2 ? 2 : 1
  gaze = [Math.max(-0.65, Math.min(0.63, -dx * 1.9)), Math.max(-0.28, Math.min(0.24, -dy * 0.9))]
}
function lookAhead() {
  goal.splice(0, 2, 3, 1)
  gaze = [0, 0]
}
function smile(value) {
  smiling = value
  live()
}

// Stroke Cheese, with a mouse or a finger, and Cheese purrs.
let voice
let last,
  stroke,
  onTail,
  hearted = 0
function pet(e) {
  const t = now()
  if (last && t - last.t < 250) {
    const far = Math.hypot(e.clientX - last.x, e.clientY - last.y) / cat.clientWidth
    petted = Math.max(0, petted - (t - last.t) / 3500) + far
    if (petted > 0.6) {
      purring = t + 1100
      voice?.purr(1.1)
      petted = Math.min(petted, 1.5)
      if (t - hearted > 190) {
        hearted = t
        puff('heart', e.clientX, e.clientY, { x: Math.random() * 60 - 30, y: -70 - Math.random() * 40, size: 20 + Math.random() * 12 })
      }
      if (calm.matches) live()
    }
  } else petted = 0
  last = { x: e.clientX, y: e.clientY, t }
}
button.addEventListener('pointerdown', (e) => {
  stroke = { x: e.clientX, y: e.clientY, far: false }
  stir(true)
})
button.addEventListener('pointermove', (e) => {
  if (stroke && Math.hypot(e.clientX - stroke.x, e.clientY - stroke.y) > 12) stroke.far = true
  pet(e)
})
button.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && smile(true))
button.addEventListener('pointerleave', () => smile(false))
button.addEventListener('focus', () => button.matches(':focus-visible') && smile(true))
button.addEventListener('blur', () => smile(false))

// The tail, as points on the picture. It hangs over links, so it only watches
// the pointer and never takes a click from them.
const tailLine = [[0.33, 0.6], [0.23, 0.65], [0.17, 0.74], [0.15, 0.83], [0.17, 0.88]]
function touchTail(x, y, reach = 0.075) {
  const t = now()
  if (t < flicking + 900) return false
  const box = cat.getBoundingClientRect()
  // The first point is the hip, which a finger would hit by accident.
  const line = reach > 0.1 ? tailLine.slice(1) : tailLine
  if (!line.some(([u, v]) => Math.hypot(x - box.left - u * box.width, y - box.top - v * box.height) < box.width * reach)) return false
  flicking = t + 900
  say('hey!', 900)
  perform(['shock'], 900)
  return true
}

// Throw a treat from anywhere on the yellow part.
const header = home.querySelector('header')
// Treats and the volume control arrive together after the links.
let serve
const hands = {
  home,
  url: files.treats,
  cry: (how) => voice?.say(how),
  eat: (kind) => voice?.eat(kind),
  say,
  perform,
  spot,
  look,
  lookAhead,
  moving: () => !calm.matches && !!home.animate,
  // The end of every meal. After the sixth, Cheese needs a nap.
  glad(text) {
    meals++
    busy = now()
    const full = meals % 6 === 0
    say(full ? 'full!' : text, full ? 1800 : 1000)
    // Content, and only now: nobody purrs with a full mouth.
    voice?.purr(full ? 2.4 : 1.5)
    if (text === 'more?' && !full) voice?.say({ clip: 'ask', loud: 0.36 })
    perform(['smile'], full ? 1500 : 900)
    if (full) setTimeout(() => now() > act.until && (busy = now() - 1e6), 1700)
  },
}
// Fetches the pictures of the treats and the voice, once the page itself has settled.
function stock() {
  serve ??= window.cheeseTreats?.(hands)
  voice?.stock()
}
function feed(x, y) {
  stir(true)
  stock()
  voice?.interrupt()
  serve?.(x, y)
}
header.addEventListener('click', (e) => {
  if (button.contains(e.target) || e.target.closest('.cheese-audio') || onTail || !ready() || String(window.getSelection())) return
  feed(e.clientX, e.clientY)
})

document.addEventListener('visibilitychange', () => {
  busy = now()
  live()
})
window.addEventListener('resize', live)
window.addEventListener('keydown', () => stir())
// Browsers move an imprecise tap to the nearest button, so the tail looks at
// where the finger really was.
window.addEventListener(
  'pointerdown',
  (e) => {
    stir()
    onTail = !home.hidden && !e.target.closest?.('a, .cheese-audio') && ready() && touchTail(e.clientX, e.clientY, e.pointerType === 'mouse' ? undefined : 0.11)
    voice?.hear(e)
    if (onTail) voice?.say({ clip: 'hey' })
  },
  { passive: true }
)
window.addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType !== 'mouse' || home.hidden) return
    stir()
    if (calm.matches) return
    look(e.clientX, e.clientY)
    if (ready() && touchTail(e.clientX, e.clientY)) voice?.say({ clip: 'hey' })
  },
  { passive: true }
)
document.documentElement.addEventListener('pointerleave', lookAhead)
for (const a of home.querySelectorAll('a'))
  a.addEventListener('focus', () => {
    const box = a.getBoundingClientRect()
    if (!calm.matches) look(box.left, box.top + box.height / 2)
  })

// ---- The way into the night ----------------------------------------------
const theme = document.querySelector('meta[name=theme-color]')
let night, script, app, opened, moving
let visit = 0,
  retries = 0
function fetchGame() {
  if (script) return script
  return (script = new Promise((done, fail) => {
    const s = document.createElement('script')
    const failed = () => {
      s.remove()
      script = null
      retries++
      fail(new Error('The game did not load'))
    }
    // An empty response can be cached as a successful script. Retry with
    // a fresh URL, keeping the build's version parameter.
    s.onload = () => (typeof window.mountCheese === 'function' ? done(window.mountCheese) : failed())
    s.onerror = failed
    s.src = files.game + (retries ? '&retry=' + retries : '')
    document.head.append(s)
  }))
}
function iris(from, to) {
  moving?.cancel()
  if (calm.matches || !night.animate) return Promise.resolve()
  const box = button.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height * 0.45
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const circle = (k) => `circle(${k * far}px at ${x}px ${y}px)`
  moving = night.animate({ clipPath: [circle(from), circle(to)] }, { duration: 620, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'both' })
  return moving.finished.catch(() => {})
}
async function open(quick) {
  if (opened) return
  const id = ++visit
  opened = true
  serve?.cancel()
  voice?.interrupt()
  const game = fetchGame()
  smile(true)
  if (!night) {
    night = document.createElement('div')
    night.className = 'night'
    document.body.append(night)
  }
  night.hidden = false
  theme.content = '#0b0730'
  const shown = quick ? Promise.resolve() : iris(0, 1)
  try {
    const mount = await game
    if (id !== visit) return
    app ??= mount(night)
    // Play is tappable before the opening circle has finished expanding.
    app.show(true)
    await shown
    if (id !== visit) return
    home.hidden = true
    moving?.cancel()
    app.focus()
  } catch {
    // Offline: the links are what matters, so come straight back to them.
    if (id !== visit) return
    opened = false
    moving?.cancel()
    night.remove()
    night = null
    home.hidden = false
    voice?.show()
    if (location.hash === '#cheese') history.replaceState(null, '', location.pathname + location.search)
    theme.content = '#ffd33d'
    idle()
    smile(false)
  }
}
async function close() {
  if (!opened) return
  const id = ++visit
  opened = false
  busy = now()
  app?.show(false)
  home.hidden = false
  voice?.show()
  theme.content = '#ffd33d'
  idle()
  smile(false)
  await iris(1, 0)
  if (id !== visit) return
  night.hidden = true
  app?.release?.()
  moving?.cancel()
  button.focus({ preventScroll: true })
}
const follow = () => (location.hash === '#cheese' ? open() : close())
window.addEventListener('popstate', follow)
window.leaveCheese = () => {
  if (history.state?.cheese) return history.back()
  history.replaceState(null, '', location.pathname + location.search)
  close()
}
button.addEventListener('click', (e) => {
  // The end of a stroke is not a press. Enter and Space have no stroke.
  const petting = e.detail > 0 && (stroke?.far || onTail)
  stroke = null
  if (opened || petting) return
  history.pushState({ cheese: true }, '', '#cheese')
  open()
  voice?.say()
})
for (const name of ['pointerenter', 'touchstart', 'focus']) button.addEventListener(name, () => fetchGame().catch(() => {}), { passive: true, once: true })
if (location.hash === '#cheese') open(true)

// Links and the still cat first. Movement arrives when the page is idle.
function begin() {
  home.classList.add('playful')
  live()
  if (calm.matches || opened) return
  // Hello, once, so that people on a phone also notice that Cheese is awake.
  setTimeout(() => {
    if (opened || calm.matches || smiling || now() < act.until || now() < purring) return
    say('hi!', 1500)
    perform(['wave0', 'wave1'], 190, 1500)
  }, 700)
}
function pictures() {
  const greeted = home.classList.contains('playful')
  if (alive) {
    stage.replaceWith(canvas)
    cat.querySelector('img').style.visibility = ''
  }
  alive = null
  moves = picture(files.moves)
  moves.onload = greeted ? live : begin
  loadLooks()
}
function loadLooks() {
  if (moves && !calm.matches && window.matchMedia('(hover: hover)').matches) looks ??= picture(files.looks)
}
calm.addEventListener?.('change', () => {
  if (calm.matches) {
    lookAhead()
    serve?.cancel()
    for (const effect of home.querySelectorAll('.fx')) effect.remove()
  } else loadLooks()
  if (ready()) live()
})
const stage = canvas.cloneNode()
const width = () => Math.max(120, Math.min(1000, Math.round(cat.clientWidth * (window.devicePixelRatio || 1))))
const read = (t) =>
  home.hidden || document.hidden
    ? null
    : { act: face(t), aim: gaze, tail: t < flicking ? 17 : dozing ? 0.55 : 1.4, calm: calm.matches, asleep: dozing && t > act.until }
// A direct #cheese visit doesn't need a second renderer behind the game.
let started = false
async function idle() {
  if (started || opened || document.readyState !== 'complete') return
  started = true
  if (!voice) {
    const care = document.createElement('script')
    care.src = files.care
    care.onload = () => {
      voice ??= window.cheeseCare?.(home, files, () => onTail)
      if (!opened) voice?.show()
    }
    document.head.append(care)
  }
  try {
    await (window.cheeseScript ??= new Promise((done, fail) => {
      const script = document.createElement('script')
      script.onload = done
      script.onerror = fail
      script.src = files.live
      document.head.append(script)
    }))
    if (opened) {
      started = false
      return
    }
    alive = await window.cheeseLive(stage, width, read, pictures, { software: 'software' in document.documentElement.dataset })
  } catch {}
  if (!alive) return pictures()
  canvas.replaceWith(stage)
  cat.querySelector('img').style.visibility = 'hidden'
  begin()
}
if (document.readyState === 'complete') idle()
else window.addEventListener('load', () => setTimeout(idle, 60))
