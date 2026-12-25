import { mute, muted, saveSound, setVolume, volume } from './mute.mjs'
import { audioContextType } from './output.mjs'
import style from './volume.css'

// One switch, an adjustable range, and an unobtrusive first-visit notice.
// A native slider keeps touch, keyboard and assistive technology in sync.
// Released runs once a pointer lets go of the slider.
export function volumeControl(button, change, released) {
  const game = button.classList.contains('rk-sound')
  const ko = /^ko/i.test(navigator.language)
  const words = (kr, en) => (ko ? kr : en)
  const scope = game ? 'game' : 'home'
  const id = 'volume-' + scope
  if (!document.getElementById('cheese-volume-css')) {
    const css = document.createElement('style')
    css.id = 'cheese-volume-css'
    css.textContent = style
    document.head.append(css)
  }
  const box = document.createElement('div')
  box.className = 'cheese-audio'
  box.lang = ko ? 'ko' : 'en'
  box.innerHTML =
    '<button type="button" class="volume-hint" hidden></button>' +
    '<div class="volume-panel" hidden><input type="range" min="0" max="100" step="1"><span aria-hidden="true"></span></div>'
  button.before(box)
  box.prepend(button)
  button.hidden = false
  button.setAttribute('aria-label', words('소리', 'Sound'))
  button.title = words('음소거 또는 음량 조절', 'Mute or adjust volume')
  button.setAttribute('aria-controls', id)
  const hint = box.querySelector('.volume-hint')
  const panel = box.querySelector('.volume-panel')
  const input = panel.querySelector('input')
  const value = panel.querySelector('span')
  input.setAttribute('aria-label', words('음량', 'Volume'))
  panel.id = id
  if (game) {
    const landscape = window.matchMedia('(max-height:500px) and (orientation:landscape)')
    const orient = () => input.setAttribute('aria-orientation', landscape.matches ? 'vertical' : 'horizontal')
    orient()
    landscape.addEventListener?.('change', orient)
  }
  let timer,
    dragLevel,
    keyLevel,
    keyedAt = -Infinity,
    restoring = false,
    pending = false
  function sync() {
    const n = muted() ? 0 : volume()
    button.setAttribute('aria-pressed', String(n > 0))
    input.value = n
    value.textContent = n + '%'
    input.setAttribute('aria-valuetext', value.textContent)
    if (muted()) hint.hidden = true
  }
  function close() {
    if (dragLevel) saveSound()
    dragLevel = 0
    pending = false
    clearTimeout(timer)
    panel.hidden = hint.hidden = true
    button.setAttribute('aria-expanded', 'false')
  }
  function later(ms = 3200) {
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (dragLevel || (box.contains(document.activeElement) && document.activeElement.matches(':focus-visible')))
        return
      close()
    }, ms)
  }
  function open() {
    if (restoring || box.hidden) return
    hint.hidden = true
    panel.hidden = false
    button.setAttribute('aria-expanded', 'true')
    later()
  }
  function show() {
    close()
    sync()
    if (muted() || box.hidden) return
    if (document.hidden) {
      pending = true
      return
    }
    const key = 'cheese-notice-' + scope
    if (window[key]) return
    window[key] = true
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch {}
    hint.textContent = game ? words('음악이 나와요', 'Music on') : words('소리가 나요', 'Sound on')
    hint.setAttribute('aria-label', hint.textContent + words('. 음량 조절', '. Adjust volume'))
    hint.hidden = false
    later(3700)
  }
  document.addEventListener('visibilitychange', () => {
    if (pending && !document.hidden) show()
  })
  box.hidden = !audioContextType()
  button.addEventListener('click', () => {
    mute(!muted())
    sync()
    change(true)
    open()
  })
  button.addEventListener('focus', () => {
    if (button.matches(':focus-visible')) open()
  })
  button.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') open()
  })
  box.addEventListener('pointerleave', () => {
    if (!panel.hidden) later(750)
  })
  hint.addEventListener('click', () => {
    open()
    input.focus({ preventScroll: true })
  })
  input.addEventListener('input', () => {
    const n = input.valueAsNumber
    if (!dragLevel) {
      // Arrow keys reach zero one step at a time. Remember where this
      // descent began, unless the visitor paused at a level on the way.
      const now = performance.now()
      if (n > (muted() ? 0 : volume()) || now - keyedAt > 1500) keyLevel = volume()
      if (n > keyLevel) keyLevel = n
      keyedAt = now
    }
    if (!n) setVolume(dragLevel || keyLevel)
    setVolume(n)
    sync()
    change(false)
    later()
  })
  input.addEventListener('change', saveSound)
  input.addEventListener('pointerdown', () => {
    dragLevel = volume()
  })
  function release() {
    if (!dragLevel) return
    dragLevel = 0
    keyedAt = -Infinity
    later()
    // The slider still has to commit its value after this event.
    if (released) setTimeout(released)
  }
  window.addEventListener('pointerup', release)
  window.addEventListener('pointercancel', release)
  document.addEventListener(
    'pointerdown',
    (e) => {
      if ((!hint.hidden || !panel.hidden) && !box.contains(e.target)) close()
    },
    true,
  )
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Tab')
      requestAnimationFrame(() => {
        if (!box.contains(document.activeElement)) close()
      })
  })
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || panel.hidden) return
      e.preventDefault()
      if (box.contains(document.activeElement)) {
        restoring = true
        button.focus({ preventScroll: true })
        restoring = false
      }
      close()
    },
    true,
  )
  sync()
  close()
  return { show, sync, close }
}
