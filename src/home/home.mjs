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
let moves, looks
let head = '',
  tail = '',
  smiling = false,
  timer = 0,
  tick = 0,
  shownAt = 0
// Column and row of the head turn. 3,1 looks straight out of the page.
const at = [3, 1]
const goal = [3, 1]
const sway = ['tail-1', 'tail-0.75', 'tail-0.5', 'tail-0.25', '', 'tail0.25', 'tail0.5', 'tail0.75', 'tail1']

function patch(sheet, name) {
  if (!name || !loaded(sheet)) return
  const [x, y, l, t, w, h] = frames[name]
  c.drawImage(sheet, x, y, w, h, l, t, w, h)
}
// The still picture stays underneath. Only the box that changes is repainted.
function redraw(nextHead, nextTail) {
  const width = Math.min(full.width, Math.round(cat.clientWidth * (window.devicePixelRatio || 1)))
  if (nextHead === head && nextTail === tail && width === shownAt) return
  head = nextHead
  tail = nextTail
  const still = cat.querySelector('img')
  if (!loaded(still) || !loaded(moves)) return
  shownAt = width
  c.clearRect(0, 0, full.width, full.height)
  c.drawImage(still, 0, 0, full.width, full.height)
  for (const [sheet, name] of [[moves, tail], [head[0] === 'g' ? looks : moves, head]]) {
    if (!name || !loaded(sheet)) continue
    const [, , l, t, w, h] = frames[name]
    c.clearRect(l, t, w, h)
    patch(sheet, name)
  }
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
function live() {
  clearTimeout(timer)
  if (home.hidden || document.hidden) return
  tick++
  for (const i of [0, 1]) at[i] += Math.sign(goal[i] - at[i])
  const front = at[0] === 3 && at[1] === 1
  const blink = front && tick % 64 > 61
  const face = smiling ? 'smile' : front || !loaded(looks) ? (blink ? 'blink' : '') : 'g' + at[1] + at[0]
  const k = Math.sin(tick / 13) * 0.5 + 0.5
  redraw(face, calm.matches ? '' : sway[Math.round(k * 8)])
  // With reduced motion there is nothing left to animate until a hover.
  if (!calm.matches) timer = setTimeout(live, 55)
}
function look(x, y) {
  const box = cat.getBoundingClientRect()
  const dx = (x - (box.left + box.width * 0.6)) / window.innerWidth
  const dy = (y - (box.top + box.height * 0.3)) / window.innerHeight
  goal[0] = Math.max(0, Math.min(6, Math.round(3 - dx * 9)))
  goal[1] = dy < -0.12 ? 0 : dy > 0.2 ? 2 : 1
}
function smile(value) {
  smiling = value
  live()
}
button.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && smile(true))
button.addEventListener('pointerleave', () => smile(false))
button.addEventListener('focus', () => button.matches(':focus-visible') && smile(true))
button.addEventListener('blur', () => smile(false))
document.addEventListener('visibilitychange', live)
window.addEventListener('resize', live)
if (!calm.matches && window.matchMedia('(hover: hover)').matches) {
  window.addEventListener('pointermove', (e) => look(e.clientX, e.clientY), { passive: true })
  document.documentElement.addEventListener('pointerleave', () => goal.splice(0, 2, 3, 1))
}
for (const a of home.querySelectorAll('a'))
  a.addEventListener('focus', () => {
    const box = a.getBoundingClientRect()
    if (!calm.matches) look(box.left, box.top + box.height / 2)
  })

// ---- The way into the night ----------------------------------------------
const theme = document.querySelector('meta[name=theme-color]')
let night, script, opened, moving
function fetchGame() {
  if (script) return script
  night = document.createElement('div')
  night.className = 'night'
  night.hidden = true
  document.body.append(night)
  return (script = new Promise((done, fail) => {
    const s = document.createElement('script')
    s.onload = () => done(window.cheeseRush)
    s.onerror = () => {
      s.remove()
      night.remove()
      script = null
      fail(new Error('The game did not load'))
    }
    s.src = files.game
    // The markup needs its container first, and its size once it is shown.
    document.head.append(s)
  }))
}
function iris(from, to) {
  const box = button.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height * 0.45
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const circle = (k) => `circle(${k * far}px at ${x}px ${y}px)`
  if (calm.matches || !night.animate) return Promise.resolve()
  moving = night.animate({ clipPath: [circle(from), circle(to)] }, { duration: 620, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'both' })
  return moving.finished.catch(() => {})
}
async function open(quick) {
  if (opened) return
  opened = true
  const game = fetchGame()
  smile(true)
  night.hidden = false
  theme.content = '#0b0730'
  const shown = quick ? Promise.resolve() : iris(0, 1)
  try {
    const app = await game
    if (!opened) return
    await shown
    if (!opened) return
    home.hidden = true
    moving?.cancel()
    app.show(true)
  } catch {
    // Offline: the links are what matters, so come straight back to them.
    opened = false
    if (location.hash) history.replaceState(null, '', location.pathname)
    theme.content = '#ffd33d'
    smile(false)
  }
}
async function close() {
  if (!opened) return
  opened = false
  window.cheeseRush?.show(false)
  home.hidden = false
  theme.content = '#ffd33d'
  smile(false)
  await iris(1, 0)
  if (opened) return
  night.hidden = true
  moving?.cancel()
  button.focus({ preventScroll: true })
}
const follow = () => (location.hash === '#cheese' ? open() : close())
window.addEventListener('popstate', follow)
window.leaveCheese = () => {
  if (history.state?.cheese) return history.back()
  history.replaceState(null, '', location.pathname)
  close()
}
button.addEventListener('click', () => {
  if (opened) return
  history.pushState({ cheese: true }, '', '#cheese')
  open()
})
for (const name of ['pointerenter', 'touchstart', 'focus']) button.addEventListener(name, () => fetchGame().catch(() => {}), { passive: true, once: true })
if (location.hash === '#cheese') open(true)

// Links and the still cat first. Movement arrives when the page is idle.
const idle = () => {
  moves = picture(files.moves)
  moves.onload = live
  if (!calm.matches && window.matchMedia('(hover: hover)').matches) looks = picture(files.looks)
}
if (document.readyState === 'complete') idle()
else window.addEventListener('load', () => setTimeout(idle, 60))
