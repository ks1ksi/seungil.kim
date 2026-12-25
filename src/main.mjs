import { Flights } from './toon/flights.mjs'
import { Rooftops, STEP } from './run.mjs'
import { Cadence } from './cadence.mjs'
import { Scene } from './toon/scene.mjs'
import { scarfIcon, starIcon } from './toon/ink.mjs'
import { createSound } from './sound.mjs'
import { muted } from './mute.mjs'
import { volumeControl } from './volume.mjs'

export function mount({ record, outfit, novice = false, onBest, onOutfit, onLearned = () => {}, onLeave }) {
  const root = document.getElementById('skyline-cat')
  const $ = (selector) => root.querySelector(selector)
  const gauge = $('.rk-lights')
  const stage = $('.rk-stage')
  const action = $('.rk-action')
  const cheese = $('.rk-cheese')
  const scarf = $('.rk-scarf')
  const home = $('.rk-home')
  const speaker = $('.rk-sound')
  const pause = $('.rk-pause')
  const speed = $('.rk-speed')
  const score = $('.rk-score b')
  const ko = /^ko/i.test(navigator.language)
  if (ko) {
    $('.rk-finish p').lang = 'ko'
    $('#rk-manual').lang = 'ko'
    $('#rk-manual').textContent =
      '화면을 누르거나 스페이스로 점프하고 공중에서 한 번 더 뛰어보세요. 별 열 개를 모으면 필살기가 나가고 아래 별이 다 꺼질 때까지 별 점수가 두 배가 돼요. 끝에서 아슬아슬하게 뛰면 PERFECT로 1점을 더 얻어요. 생선 도둑 비둘기가 나타나면 별을 모아 물리치세요. 떨어지거나 부딪히면 게임이 끝나요. 화면을 누르거나 R로 재시작, C로 목도리 교체, P로 일시정지, Esc로 처음으로 돌아갈 수 있어요.'
  }
  const words = (kr, en) => (ko ? kr : en)
  const notice = $('[role=status]')
  if (ko) notice.lang = 'ko'
  const course = $('.rk-course')
  const menu = $('.rk-menu')
  const finish = $('.rk-finish')
  const tip = $('.rk-tip')
  const art = JSON.parse(root.dataset.art || '{}')
  const scene = new Scene($('.rk-sky'), art, ko, refresh)
  const sound = createSound(art.song, art.meow)
  const reduced = window.matchMedia('(prefers-reduced-motion:reduce)')
  const run = new Rooftops(event)
  let motion = !reduced.matches
  let shown = true,
    inView = true,
    visible = !document.hidden,
    dirty = false,
    frame = 0
  const frameClock = new Cadence()
  let clock = 0
  // Where Cheese was one tick earlier, to draw between two ticks.
  const before = { x: 0, y: 0 }
  // Only the interpolated coordinates differ from the live game. Keep
  // the view object and its prototype stable throughout the run.
  const view = Object.create(run)
  let best = 0,
    bestChanged = false,
    outfitTimer
  let lostAt = -Infinity
  let target = 0,
    lessons = 0
  const valid = (n) => Number.isFinite(n) && n > 0
  const flights = new Flights(root, gauge, (i) => {
    if (motion) sound.effect('arrive', i + 1)
  })
  const active = () => run.status === 'running'
  const touch = window.matchMedia('(pointer: coarse)').matches
  if (ko) tip.lang = 'ko'
  tip.textContent = touch
    ? words('탭해서 점프 · 공중에서 한 번 더!', 'Tap to jump · again in midair!')
    : words('Space로 점프 · 공중에서 한 번 더!', 'Space to jump · again in midair!')
  // Show the controls to a newcomer for the first seconds of a run, until
  // the first double jump or the third attempt.
  const teaching = () => novice && active() && !run.paused && run.time < 5
  function learned() {
    if (!novice) return
    novice = false
    tip.hidden = true
    onLearned()
  }
  const quiet = () => !shown || !inView || !visible
  function setBest(n) {
    if (valid(n) && Number.isSafeInteger(n)) best = Math.max(best, n)
  }
  function saveBest() {
    if (!bestChanged) return
    bestChanged = false
    onBest(best)
  }
  setBest(record)
  function setOutfit(value) {
    scene.setFlower(value === 'flower')
    const next = scene.flower ? '빨간 체크' : '노란 꽃무늬'
    root.dataset.scarf = scene.flower ? 'flower' : 'plaid'
    scarf.setAttribute('aria-pressed', String(scene.flower))
    scarf.setAttribute('aria-label', next + ' 목도리로 바꾸기')
    scarfIcon(scarf.querySelector('canvas').getContext('2d'), scene.flower)
    draw()
  }
  function changeOutfit() {
    scene.petAt = clock
    sound.effect('pet')
    setOutfit(scene.flower ? 'plaid' : 'flower')
    onOutfit(root.dataset.scarf)
    notice.textContent = words(
      '치즈가 ' + (scene.flower ? '노란 꽃무늬' : '빨간 체크') + ' 목도리를 맸어요.',
      scene.flower ? 'Cheese is wearing a floral scarf.' : 'Cheese is wearing a plaid scarf.'
    )
    clearTimeout(outfitTimer)
    outfitTimer = setTimeout(() => {
      if (!motion || run.paused) {
        scene.petAt = -99
        draw()
      }
    }, 1550)
  }
  setOutfit(outfit)
  starIcon($('.rk-score canvas').getContext('2d'))

  let local, clockTimer
  const showTime = window.matchMedia('(min-width: 790px) and (min-height: 501px)')
  const time = $('time')
  function tickClock() {
    clearTimeout(clockTimer)
    if (!showTime.matches || quiet()) return
    local ??= new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Seoul',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    const now = new Date()
    time.textContent = local.format(now)
    time.dateTime = now.toISOString()
    clockTimer = setTimeout(tickClock, 60000 - (now.getTime() % 60000))
  }
  tickClock()
  showTime.addEventListener?.('change', tickClock)

  // Start loading only after a visible title has had its first paint.
  // Resize and visibility changes retry if the visitor left before then.
  let loading = false
  function loadArt() {
    if (loading || scene.wanted || !scene.w || quiet()) return
    loading = true
    requestAnimationFrame(() =>
      setTimeout(() => {
        loading = false
        if (quiet()) return
        scene.load()
        setTimeout(() => {
          if (!quiet()) scene.prepare()
        }, 250)
      }, 0)
    )
  }

  // Measure in the first ResizeObserver delivery, after CSS layout and before
  // paint. Avoid a synchronous layout in the parser's startup task.
  let lastWidth = 0,
    lastHeight = 0,
    lastPageHeight = 0,
    lastDensity = 0
  function resize() {
    const bounds = stage.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const heightOfPage = root.clientHeight
    const density = window.devicePixelRatio || 1
    if (
      bounds.width === lastWidth &&
      bounds.height === lastHeight &&
      heightOfPage === lastPageHeight &&
      density === lastDensity
    )
      return
    lastDensity = density
    lastWidth = bounds.width
    lastHeight = bounds.height
    lastPageHeight = heightOfPage
    scene.resize(bounds.width, bounds.height, density)
    scene.top = ((home.getBoundingClientRect().bottom - bounds.top) * scene.w) / bounds.width
    flights.resize(scene, bounds)
    const ratio = bounds.height / scene.h
    // Leave room for the sitting pose, the name and its pointer.
    const height = Math.round(43 * ratio + 27)
    cheese.style.left = (scene.anchor / scene.w) * 100 + '%'
    cheese.style.top = Math.round(scene.ground * ratio - height) + 'px'
    cheese.style.width = Math.round(Math.max(62, 46 * ratio)) + 'px'
    cheese.style.height = height + 'px'
    cheese.style.visibility = 'visible'
    draw()
    loadArt()
    wake()
  }
  function applyPause() {
    const stop = run.paused || (!active() && !motion)
    pause.setAttribute('aria-pressed', String(stop))
    // Keep keyboard focus here; a disabled button would also swallow Space and R.
    pause.setAttribute('aria-disabled', String(run.status === 'over'))
    pause.setAttribute('aria-label', stop ? 'Resume' : active() ? 'Pause game' : 'Pause motion')
    sound.hold(quiet() || run.paused)
  }
  function panels() {
    const title = run.status === 'ready'
    const play = active() && !run.paused
    const over = run.status === 'over'
    root.dataset.mode = run.paused ? 'paused' : run.status
    course.hidden = !active()
    gauge.hidden = title
    menu.hidden = play
    $('h1').hidden = !title
    $('.rk-job').hidden = !title
    finish.hidden = title || play
    cheese.hidden = !title
    course.toggleAttribute('data-double', run.bonus > 0)
    tip.hidden = !teaching()
    score.textContent = run.score
    speed.textContent = run.pace.toFixed(2) + '×'
    action.setAttribute('aria-label', title ? 'Play' : over ? 'Retry' : run.paused ? 'Resume' : 'Jump')
    $('.rk-face b').textContent = title ? 'PLAY' : over ? 'RETRY' : 'RESUME'
    if (run.paused || over) {
      finish.querySelector('b').textContent = over ? 'GAME OVER' : 'PAUSE'
      // The first score of all is not a record worth announcing.
      const beaten = over && target > 0 && run.score > target && run.score === best
      const result = finish.querySelector('p')
      result.toggleAttribute('data-record', beaten)
      result.textContent = beaten
        ? words('신기록! ★ ', 'NEW BEST! ★ ') + best
        : '★ ' + run.score + '  ·  ' + words('최고 점수 ', 'BEST ') + best
      if (over && run.topCombo >= 5) result.textContent += '  ·  ' + run.topCombo + ' COMBO'
    }
    applyPause()
  }
  function award() {
    score.textContent = run.score
    if (run.score > best) {
      best = run.score
      bestChanged = true
    }
    notice.textContent = words(run.score + '점', run.score + ' points')
  }
  function event(name, point) {
    if (name === 'dim') {
      flights.dim(point)
      if (!point) course.removeAttribute('data-double')
      return
    }
    if (motion) scene.fx(name, run, point, clock)
    sound.effect(name, run.lights)
    if (name === 'double') learned()
    if (name === 'start') {
      target = best
      if (novice && ++lessons > 3) learned()
      panels()
      flights.measure()
      notice.textContent = words('출발!', 'Go!')
    } else if (name === 'collect') {
      award()
      flights.start(run.lights - 1, clock, scene, run, point, motion)
      if (run.bonus) {
        course.setAttribute('data-double', '')
        notice.textContent = words('별 점수 두 배!', 'Double star points!')
        sound.effect('lap')
        if (motion) scene.fx('special', run, null, clock)
        sound.effect('punch', motion ? scene.landing : 0.3)
      }
    } else if (name === 'pair' || name === 'fish' || name === 'perfect') {
      award()
    } else if (name === 'boss') {
      notice.textContent = words('생선 도둑 비둘기가 나타났어요. 별을 모아 물리치세요!', 'The fish thief is here. Collect stars to beat it!')
    } else if (name === 'rescue') {
      award()
      notice.textContent = words('생선을 되찾았어요!', 'Fish rescued!')
    } else if (name === 'fall') {
      lostAt = performance.now()
      saveBest()
      panels()
      notice.textContent = words(
        '게임 끝. ' + run.score + '점. 탭해서 다시 시작!',
        'Game over. ' + run.score + ' points. Tap to retry.'
      )
    }
  }
  function reset() {
    saveBest()
    run.reset()
    sound.calm()
    flights.sync(run.lights)
    scene.clear()
    scene.petAt = scene.snackAt = -99
    frameClock.reset()
    panels()
    notice.textContent = words('시작 준비 완료', 'Ready to play')
    draw()
    wake()
  }
  function togglePause() {
    // The motion setting belongs to the start screen, not the result of a run.
    if (run.status === 'over') return
    if (active()) {
      run.paused = !run.paused
      if (run.paused) saveBest()
      notice.textContent = run.paused
        ? words('일시정지', 'Game paused')
        : words('다시 달리기', 'Game resumed')
    } else motion = !motion
    panels()
    frameClock.resume()
    draw()
    wake()
  }
  function play() {
    if (!shown || document.hidden) return
    if (!scene.w) resize()
    // A pointer event can precede the first intersection update in an iframe.
    if (!inView) {
      const bounds = stage.getBoundingClientRect()
      if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return
      inView = true
    }
    visible = true
    if (run.paused) {
      togglePause()
      return
    }
    if (run.status === 'over') {
      // Ignore the last burst of jump taps. A deliberate R still restarts.
      if (performance.now() - lostAt < 300) return
      reset()
    }
    if (!active()) {
      controls.close()
      frameClock.resume()
    }
    run.jump()
    wake()
  }
  function draw() {
    dirty = false
    view.x = run.x
    view.y = run.y
    const part = active() ? frameClock.remainder / STEP : 0
    if (part && Math.abs(run.x - before.x) < 20) {
      view.x += (run.x - before.x) * part
      // Looking ahead could sink the paws into a roof.
      if (part < 0) view.y += (run.y - before.y) * part
    }
    scene.paint(view, clock, !motion)
    course.toggleAttribute('data-cut', scene.busy(clock))
    flights.paint(clock)
    if (active()) {
      const pace = run.pace.toFixed(2) + '×'
      if (speed.textContent !== pace) speed.textContent = pace
      if (!tip.hidden && !teaching()) tip.hidden = true
    }
  }
  function animate(now) {
    frame = 0
    if (quiet()) return frameClock.resume()
    if (run.paused || (!active() && !motion)) {
      if (dirty) draw()
      return frameClock.resume()
    }
    if (!frameClock.update(now, active())) return wake()
    clock += frameClock.elapsed
    for (let i = 0; i < frameClock.steps && active(); i++) {
      before.x = run.x
      before.y = run.y
      run.step(STEP)
    }
    if (active() && scene.measure?.(frameClock.elapsed)) {
      lastWidth = 0
      resize()
    } else draw()
    wake()
  }
  function wake() {
    if (!frame && !quiet() && (dirty || (!run.paused && (active() || motion)))) frame = requestAnimationFrame(animate)
  }
  // Coalesce asset arrivals into the next normal frame, or a single
  // repaint if the title or game is paused.
  function refresh() {
    dirty = true
    wake()
  }
  function visibility() {
    frameClock.resume()
    tickClock()
    loadArt()
    if (quiet()) saveBest()
    if (quiet() && active() && !run.paused) togglePause()
    applyPause()
    wake()
  }
  // A tap begun during a run can end after game over. Never count its
  // release as a second tap on RETRY.
  let consumed = false
  action.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) consumed = false
    // Browsers send no click for a second finger, so every contact jumps here.
    if (e.button === 0 && active() && !run.paused) {
      consumed = true
      e.preventDefault()
      play()
    }
  })
  action.addEventListener('click', (e) => {
    if (!consumed || e.detail === 0) play()
    consumed = false
  })
  pause.addEventListener('click', togglePause)
  // Without a page around it (in the cat studio) this only returns to the start.
  const leave = () => {
    reset()
    onLeave?.()
  }
  home.addEventListener('click', leave)
  cheese.addEventListener('click', changeOutfit)
  scarf.addEventListener('click', changeOutfit)
  // Arrows adjust a focused slider, so hand the keyboard back after a drag.
  const controls = volumeControl(
    speaker,
    () => {
      sound.want(!muted())
      sound.wake()
    },
    () => {
      if (shown && document.activeElement?.matches('.rk-hud input[type=range]')) action.focus({ preventScroll: true })
    },
  )
  sound.want(!muted())
  if (!root.closest('.night')) controls.show()
  // A press on the mute button itself must not start a sound first.
  const listen = (e) => {
    if (quiet() || root.closest('[hidden]') || e?.target?.closest?.('.cheese-audio, .rk-home')) return
    if (e?.type === 'keydown') {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.repeat) return
      if (!['Space', 'Enter', 'ArrowUp', 'KeyW', 'KeyR', 'KeyC', 'KeyP'].includes(e.code)) return
    }
    sound.wake()
  }
  for (const name of ['pointerup', 'keydown', 'click']) window.addEventListener(name, listen, true)
  // A mouse click on a setting must not consume the next spacebar jump.
  // Deliberate keyboard focus still activates each native button normally.
  for (const button of [cheese, speaker, scarf, pause, home]) {
    button.addEventListener('click', (e) => {
      if (e.detail > 0 && document.activeElement === button) action.focus({ preventScroll: true })
    })
  }
  document.addEventListener('keydown', (ev) => {
    if (ev.defaultPrevented || ev.altKey || ev.metaKey || ev.ctrlKey || ev.isComposing || quiet()) return
    if (ev.target.matches?.('input[type=range]')) {
      // Space does nothing on a slider. Here it always means jump.
      if (ev.code !== 'Space') return
      ev.preventDefault()
      if (ev.repeat) return
      controls.close()
      action.focus({ preventScroll: true })
      return play()
    }
    // A held Enter repeats native clicks. One press is one jump, as with Space.
    if (ev.key === 'Enter' && ev.repeat && ev.target === action) return ev.preventDefault()
    const keys = ['Space', 'ArrowUp', 'KeyW', 'KeyP', 'Escape', 'KeyR', 'KeyC']
    if (!keys.includes(ev.code)) return
    if (ev.code === 'Space' && ev.target !== document.body && ev.target !== action) return
    ev.preventDefault()
    if (ev.repeat) return
    if (ev.code === 'Escape') return run.status === 'ready' && !run.time ? leave() : reset()
    if (ev.code === 'KeyP') return togglePause()
    if (ev.code === 'KeyC') return changeOutfit()
    if (ev.code === 'KeyR') {
      reset()
      return play()
    }
    play()
  })
  document.addEventListener('visibilitychange', () => {
    visible = !document.hidden
    visibility()
  })
  window.addEventListener('pagehide', () => {
    visible = false
    visibility()
  })
  window.addEventListener('pageshow', () => {
    visible = !document.hidden
    visibility()
  })
  if (window.IntersectionObserver)
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting
      visibility()
    }).observe(stage)
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(resize)
    observer.observe(stage)
    observer.observe(root)
  } else window.addEventListener('resize', resize)
  reduced.addEventListener?.('change', (e) => {
    motion = !e.matches
    if (!motion) {
      scene.clearEffects()
      flights.sync(run.lights)
    }
    applyPause()
    refresh()
  })
  panels()
  if (!window.ResizeObserver) resize()
  return {
    setBest,
    setOutfit,
    // The link page hides the game without removing it.
    show(value) {
      shown = value
      if (value) {
        inView = true
        // Reset before Play is exposed. A tap during the opening animation
        // must survive the handoff of keyboard focus.
        if (run.time || run.status !== 'ready') reset()
        sound.want(!muted())
        controls.show()
      } else controls.close()
      visibility()
    },
    // Called after the closing animation, once its last frame is hidden.
    release() {
      if (!shown && scene.release?.()) dirty = true
    },
    focus() {
      // A setting may already have keyboard focus during the opening iris.
      if (!root.contains(document.activeElement)) action.focus({ preventScroll: true })
      sound.ready()
      if (navigator.userActivation?.hasBeenActive) listen()
    },
  }
}
